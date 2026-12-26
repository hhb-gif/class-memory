import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));

const site = readJson('content/site.json');
const chapters = readJson('content/chapters.json');
const photos = readJson('content/photos.json');
const rawMeta = readJson('raw/raw-meta.json');
const rawByFile = new Map(rawMeta.map((m) => [m.file, m]));

const SLUGS = ['classroom', 'sports', 'stage', 'labor', 'graduation', 'misc'];
const visible = photos.filter((p) => !p.hidden);
const cjkLength = (s) => [...s].length;

test('site.json carries the agreed identity and copy', () => {
  assert.equal(site.class_name, '高三（3）班');
  assert.equal(site.year, '2025 级');
  assert.equal(site.issue, '回忆册 NO.01');
  assert.deepEqual(site.title_lines, ['山水一程', '后会仍有期']);
  assert.equal(site.subtitle, '—— 我们的小三年');
  assert.equal(site.ending_title, '未完待续');
  assert.ok(site.ending_text.includes('{count}'));
  assert.equal(site.privacy_note, '仅限同学之间留念，请勿外传。');
  for (const line of site.title_lines) assert.ok(cjkLength(line) >= 2 && cjkLength(line) <= 8, line);
  const hero = visible.find((p) => p.id === site.hero_photo);
  assert.ok(hero, 'hero_photo must point to a visible photo');
  assert.ok(site.hero_caption.length >= 6);
});

test('chapters.json has the six chapters in order', () => {
  assert.equal(chapters.length, 6);
  assert.deepEqual(chapters.map((c) => c.slug), SLUGS);
  assert.deepEqual(chapters.map((c) => c.no), ['01', '02', '03', '04', '05', '06']);
  for (const c of chapters) {
    assert.ok(c.name && c.en && c.blurb, `chapter ${c.slug} incomplete`);
  }
});

test('photos.json references every raw file and only known chapters', () => {
  const referenced = new Set(photos.map((p) => p.raw));
  assert.equal(referenced.size, rawMeta.length, 'every raw file must be referenced at least once');
  assert.equal(photos.length, rawMeta.length, 'one manifest entry per raw file');
  for (const raw of rawByFile.keys()) assert.ok(referenced.has(raw), `missing raw ${raw}`);
  assert.equal(new Set(photos.map((p) => p.id)).size, photos.length, 'ids unique');
  for (const p of photos) {
    assert.match(p.id, /^p\d{2}$/);
    assert.ok(SLUGS.includes(p.chapter), `${p.id} bad chapter ${p.chapter}`);
    assert.equal(typeof p.hidden, 'boolean');
  }
});

test('visible photos are unique, captioned, and cover every chapter', () => {
  const hashes = new Set();
  const perChapter = Object.fromEntries(SLUGS.map((s) => [s, 0]));
  assert.ok(visible.length >= 35 && visible.length <= 60, `visible ${visible.length}`);

  for (const p of visible) {
    const meta = rawByFile.get(p.raw);
    assert.ok(meta, `${p.id} raw not downloaded`);
    assert.ok(cjkLength(p.caption) >= 6 && cjkLength(p.caption) <= 24, `${p.id} caption length ${cjkLength(p.caption)}`);
    assert.ok(cjkLength(p.alt) >= 12 && cjkLength(p.alt) <= 60, `${p.id} alt length ${cjkLength(p.alt)}`);
    for (const text of [p.caption, p.alt]) {
      assert.doesNotMatch(text, /\d{4}\s*年|\d{1,2}\s*月\s*\d{1,2}\s*日/, `${p.id} must not invent dates`);
      assert.doesNotMatch(text, /\d{1,2}:\d{2}/, `${p.id} must not invent times`);
    }
    assert.ok(!hashes.has(meta.sha256), `${p.id} duplicates another visible photo`);
    hashes.add(meta.sha256);
    perChapter[p.chapter] += 1;
  }
  for (const slug of SLUGS) assert.ok(perChapter[slug] >= 1, `chapter ${slug} has no visible photo`);
});

test('hidden entries keep valid chapters and raw references', () => {
  for (const p of photos.filter((x) => x.hidden)) {
    assert.ok(SLUGS.includes(p.chapter));
    assert.ok(rawByFile.has(p.raw));
    assert.equal(typeof p.caption, 'string');
    assert.equal(typeof p.alt, 'string');
  }
  // the exact duplicate pair (doc-11/doc-43) must not both be visible
  const visibleRaw = new Set(visible.map((p) => p.raw));
  assert.ok(!(visibleRaw.has('raw/doc-11.png') && visibleRaw.has('raw/doc-43.png')));
  assert.ok(visibleRaw.has('raw/doc-11.png'), 'doc-11 is the hero and must stay visible');
});
