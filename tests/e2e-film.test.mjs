import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

import { launchBrowser, openPage, sleep, startStaticServer, distDir } from './e2e-helpers.mjs';

function loadData() {
  const code = fs.readFileSync(path.join(distDir, 'data/photos.js'), 'utf8');
  const ctx = { window: {} };
  vm.runInNewContext(code, ctx);
  return ctx.window.__MEMORY_DATA__;
}
const data = loadData();
const N = data.photos.length;

let server;
let browser;
test.before(async () => {
  server = await startStaticServer(distDir);
  browser = await launchBrowser();
});
test.after(async () => {
  await browser.close();
  await server.close();
});

const trackStyle = (page, row) =>
  page.$eval(`.film-row--${row} .film-track`, (el) => {
    const cs = getComputedStyle(el);
    return { name: cs.animationName, duration: parseFloat(cs.animationDuration), state: cs.animationPlayState };
  });

test('film strip: two rows, each with an original and a hidden duplicate group', async () => {
  const { context, page, diag } = await openPage(browser, server.url);
  for (const row of ['a', 'b']) {
    const groups = page.locator(`.film-row--${row} .film-group`);
    assert.equal(await groups.count(), 2);
    assert.equal(await groups.nth(0).locator('.film-item').count(), N);
    assert.equal(await groups.nth(1).getAttribute('aria-hidden'), 'true');
    assert.equal(await groups.nth(1).locator('.film-item').count(), N);
    assert.equal(await groups.nth(1).locator('.film-item[tabindex="-1"]').count(), N);
  }
  assert.deepEqual(diag.consoleErrors, []);
  assert.deepEqual(diag.pageErrors, []);
  assert.deepEqual(diag.external, []);
  await context.close();
});

test('film tracks animate slowly in opposite directions', async () => {
  const { context, page } = await openPage(browser, server.url);
  const a = await trackStyle(page, 'a');
  const b = await trackStyle(page, 'b');
  assert.notEqual(a.name, 'none');
  assert.notEqual(b.name, 'none');
  assert.notEqual(a.name, b.name);
  assert.ok(a.duration >= 60, `row a duration ${a.duration}s < 60s`);
  assert.ok(b.duration >= 60, `row b duration ${b.duration}s < 60s`);
  await context.close();
});

test('toggle button pauses and resumes the film strip', async () => {
  const { context, page } = await openPage(browser, server.url);
  const toggle = page.locator('#film-toggle');
  assert.equal((await toggle.textContent()).trim(), '暂停');
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
  assert.ok(!(await page.$eval('#film', (el) => el.classList.contains('is-paused'))));

  await toggle.click();
  assert.equal((await toggle.textContent()).trim(), '播放');
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
  assert.ok(await page.$eval('#film', (el) => el.classList.contains('is-paused')));
  assert.equal((await trackStyle(page, 'a')).state, 'paused');
  assert.equal((await trackStyle(page, 'b')).state, 'paused');

  await toggle.click();
  assert.equal((await toggle.textContent()).trim(), '暂停');
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
  assert.equal((await trackStyle(page, 'a')).state, 'running');
  await context.close();
});

test('hovering a film row pauses it until the pointer leaves', async () => {
  const { context, page } = await openPage(browser, server.url);
  // The strip is permanently animating, so Playwright's stability wait would never finish: force the pointer move.
  await page.hover('.film-row--a .film-group:first-child .film-item >> nth=2', { force: true });
  await sleep(120);
  assert.equal((await trackStyle(page, 'a')).state, 'paused');
  await page.mouse.move(4, 4);
  await sleep(120);
  assert.equal((await trackStyle(page, 'a')).state, 'running');
  await context.close();
});

test('reduced motion starts paused but manual play still works', async () => {
  const { context, page } = await openPage(browser, server.url, { reducedMotion: 'reduce' });
  const toggle = page.locator('#film-toggle');
  assert.ok(await page.$eval('#film', (el) => el.classList.contains('is-paused')));
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
  assert.equal((await toggle.textContent()).trim(), '播放');
  assert.equal((await trackStyle(page, 'a')).state, 'paused');

  await toggle.click();
  assert.equal((await trackStyle(page, 'a')).state, 'running');
  assert.equal((await toggle.textContent()).trim(), '暂停');
  await context.close();
});
