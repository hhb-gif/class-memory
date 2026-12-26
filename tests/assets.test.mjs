import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));

const photos = readJson('content/photos.json').filter((p) => !p.hidden);
const rawMeta = readJson('raw/raw-meta.json');
const rawByFile = new Map(rawMeta.map((m) => [m.file, m]));
const meta = readJson('assets/photo-meta.json');

const CAPS = [480, 960, 1600];
const SIZE_CAP = { 480: 200 * 1024, 960: 400 * 1024, 1600: 800 * 1024 };

test('photo-meta covers every visible photo with the right variants', () => {
  assert.equal(Object.keys(meta).length, photos.length);
  for (const p of photos) {
    const raw = rawByFile.get(p.raw);
    const m = meta[p.id];
    assert.ok(m, `${p.id} missing in photo-meta.json`);
    assert.equal(m.raw, p.raw);
    assert.equal(m.origW, raw.w);
    assert.equal(m.origH, raw.h);
    assert.match(m.sha256, /^[0-9a-f]{64}$/);
    for (const cap of CAPS) {
      const variant = m.variants[String(cap)];
      if (cap === 480) assert.ok(variant, `${p.id} must have a 480 variant`);
      if (cap === 960) assert.equal(Boolean(variant), raw.w > 480, `${p.id} 960 iff origW > 480`);
      if (cap === 1600) assert.equal(Boolean(variant), raw.w > 960, `${p.id} 1600 iff origW > 960`);
      if (!variant) continue;
      const expectedW = Math.min(raw.w, cap);
      assert.equal(variant.w, expectedW, `${p.id} ${cap} w`);
      assert.equal(variant.h, Math.round((raw.h * expectedW) / raw.w), `${p.id} ${cap} h`);
      const file = path.join(root, 'dist', variant.src);
      assert.ok(fs.existsSync(file), `missing ${variant.src}`);
      const buf = fs.readFileSync(file);
      assert.equal(buf.subarray(0, 4).toString('latin1'), 'RIFF');
      assert.equal(buf.subarray(8, 12).toString('latin1'), 'WEBP');
      assert.equal(buf.length, variant.bytes, `${p.id} ${cap} bytes mismatch`);
      assert.ok(buf.length <= SIZE_CAP[cap], `${p.id} ${cap} too large: ${buf.length}`);
    }
    assert.match(m.lqip, /^data:image\/webp;base64,/);
    assert.ok(m.lqip.length < 1600, `${p.id} lqip too long`);
  }
});

test('originals exist, keep extension, and JPEG originals carry no EXIF', () => {
  for (const p of photos) {
    const m = meta[p.id];
    const raw = rawByFile.get(p.raw);
    const srcExt = p.raw.rsplit ? p.raw.split('.').pop() : path.extname(p.raw).slice(1);
    assert.equal(m.ext, srcExt, `${p.id} ext`);
    assert.equal(m.original, `originals/${p.id}.${srcExt}`);
    const file = path.join(root, 'dist', m.original);
    assert.ok(fs.existsSync(file), `missing ${m.original}`);
    const buf = fs.readFileSync(file);
    assert.ok(buf.length > 0);
    if (srcExt === 'jpg' || srcExt === 'jpeg') {
      assert.ok(!buf.includes(Buffer.from('Exif\0\0', 'latin1')), `${p.id} still has EXIF`);
    }
    assert.ok(raw.bytes > 0);
  }
});

test('fonts are subset woff2 files within the total budget', () => {
  const dir = path.join(root, 'assets/fonts');
  const files = ['cm-serif-heavy.woff2', 'cm-sans-regular.woff2', 'cm-sans-bold.woff2', 'cm-hand-regular.woff2'];
  let total = 0;
  for (const name of files) {
    const file = path.join(dir, name);
    assert.ok(fs.existsSync(file), `missing font ${name}`);
    const buf = fs.readFileSync(file);
    assert.equal(buf.subarray(0, 4).toString('latin1'), 'wOF2');
    assert.ok(buf.length > 1000, `${name} suspiciously small`);
    total += buf.length;
  }
  assert.ok(total <= 614400, `fonts total ${total} bytes exceeds 600KB`);
});

test('vendor libraries are copied locally', () => {
  const dir = path.join(root, 'vendor');
  const files = ['gsap.min.js', 'ScrollTrigger.min.js', 'Flip.min.js', 'lenis.min.js', 'lenis.css'];
  for (const name of files) assert.ok(fs.existsSync(path.join(dir, name)), `missing vendor/${name}`);
  assert.match(fs.readFileSync(path.join(dir, 'gsap.min.js'), 'utf8'), /gsap/i);
  assert.match(fs.readFileSync(path.join(dir, 'lenis.min.js'), 'utf8'), /Lenis/);
  assert.match(fs.readFileSync(path.join(dir, 'lenis.css'), 'utf8'), /\.lenis/);
});
