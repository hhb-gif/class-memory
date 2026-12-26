import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(import.meta.dirname, '..');
const sources = fs.readFileSync(path.join(root, 'content/sources.txt'), 'utf8').trim().split(/\r?\n/);

test('sources.txt: unique docimg originals, no query strings', () => {
  assert.ok(sources.length >= 45 && sources.length <= 60, `got ${sources.length}`);
  assert.equal(new Set(sources).size, sources.length);
  for (const u of sources) assert.match(u, /^https:\/\/docimg\d+\.docs\.qq\.com\/image\/[\w.-]+\.(jpe?g|png)$/);
});

test('raw files match sources, valid JPEG/PNG, sha256 recorded', () => {
  const meta = JSON.parse(fs.readFileSync(path.join(root, 'raw/raw-meta.json'), 'utf8'));
  assert.equal(meta.length, sources.length);
  assert.deepEqual(meta.map(m => m.url).sort(), [...sources].sort());
  for (const m of meta) {
    const buf = fs.readFileSync(path.join(root, m.file));
    assert.equal(buf.length, m.bytes);
    assert.ok(m.w > 0 && m.h > 0);
    assert.equal(crypto.createHash('sha256').update(buf).digest('hex'), m.sha256);
    const jpg = buf[0] === 0xff && buf[1] === 0xd8;
    const png = buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    assert.ok(jpg || png, `${m.file} not an image`);
  }
});
