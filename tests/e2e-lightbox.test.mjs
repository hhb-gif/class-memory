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
const byId = (id) => data.photos.find((p) => p.id === id);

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

const isOpen = (page) => page.$eval('#lightbox', (d) => d.open);

test('clicking a card opens the lightbox with matching photo info and download', async () => {
  const p = byId('p02');
  const { context, page, diag } = await openPage(browser, server.url);
  await page.click('.card[data-id="p02"] .card-btn');
  await page.waitForSelector('#lightbox[open]');
  assert.ok(await isOpen(page));
  assert.ok(await page.$eval('html', (el) => el.classList.contains('lb-open')));
  assert.equal((await page.textContent('#lb-no')).trim(), 'NO.02');
  assert.equal((await page.textContent('#lb-chapter')).trim(), `${p.chapterNo} ${p.chapterName}`);
  const info = await page.$eval('#lb-img', (img) => ({ src: img.getAttribute('src'), alt: img.alt, nw: img.naturalWidth }));
  assert.ok(info.src.includes('assets/photos/p02-'), info.src);
  assert.equal(info.alt, p.alt);
  assert.ok(info.nw > 0);
  const dl = await page.$eval('#lb-download', (a) => ({ href: a.getAttribute('href'), download: a.getAttribute('download'), text: a.textContent.trim() }));
  assert.match(dl.href, new RegExp(`(^|/)originals/p02\\.${p.ext}$`));
  assert.equal(dl.download, `回忆册-NO.02-p02.${p.ext}`);
  assert.equal(dl.text, '下载原图');
  assert.deepEqual(diag.pageErrors, []);
  assert.deepEqual(diag.external, []);
  await context.close();
});

test('arrow keys navigate and wrap around both ends', async () => {
  const { context, page } = await openPage(browser, server.url);
  await page.click('.card[data-id="p02"] .card-btn');
  await page.waitForSelector('#lightbox[open]');
  await page.keyboard.press('ArrowRight');
  assert.equal((await page.textContent('#lb-no')).trim(), 'NO.03');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  assert.equal((await page.textContent('#lb-no')).trim(), 'NO.01');
  await page.keyboard.press('ArrowLeft');
  assert.equal((await page.textContent('#lb-no')).trim(), `NO.${String(N).padStart(2, '0')}`);
  await context.close();
});

test('rapid ArrowRight presses advance exactly that many photos', async () => {
  const { context, page } = await openPage(browser, server.url);
  await page.click('.card[data-id="p01"] .card-btn');
  await page.waitForSelector('#lightbox[open]');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.equal((await page.textContent('#lb-no')).trim(), 'NO.04');
  await context.close();
});

test('Escape closes, restores focus to the trigger and unlocks scrolling', async () => {
  const { context, page } = await openPage(browser, server.url);
  await page.focus('.card[data-id="p02"] .card-btn');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#lightbox[open]');
  await page.keyboard.press('Escape');
  // The native dialog fires its `close` event one task after `open` flips; our cleanup runs there.
  await page.waitForFunction(
    () => !document.querySelector('#lightbox').open && !document.documentElement.classList.contains('lb-open')
  );
  assert.ok(!(await page.$eval('html', (el) => el.classList.contains('lb-open'))));
  const active = await page.evaluate(() => {
    const el = document.activeElement;
    return el ? el.className + '|' + (el.closest('.card')?.dataset.id || '') : 'none';
  });
  assert.match(active, /card-btn\|p02/);

  const before = await page.evaluate(() => window.scrollY);
  await page.mouse.move(400, 400);
  await page.mouse.wheel(0, 700);
  await sleep(400);
  const after = await page.evaluate(() => window.scrollY);
  assert.notEqual(after, before, 'page should scroll again after the lightbox closes');
  await context.close();
});

test('backdrop click closes; clicking the photo itself keeps it open', async () => {
  const { context, page } = await openPage(browser, server.url);
  await page.click('.card[data-id="p02"] .card-btn');
  await page.waitForSelector('#lightbox[open]');
  await page.click('#lb-img');
  await sleep(150);
  assert.ok(await isOpen(page), 'clicking the image must not close the lightbox');
  await page.mouse.click(6, 6);
  await page.waitForFunction(() => !document.querySelector('#lightbox').open);
  assert.ok(!(await isOpen(page)));
  await context.close();
});

test('tallest and widest photos fit inside a 390x844 viewport', async () => {
  const tallest = data.photos.reduce((a, b) => (b.h / b.w > a.h / a.w ? b : a), data.photos[0]);
  const widest = data.photos.reduce((a, b) => (b.w / b.h > a.w / a.h ? b : a), data.photos[0]);
  const { context, page } = await openPage(browser, server.url, { width: 390, height: 844 });
  for (const photo of [tallest, widest]) {
    await page.evaluate((id) => {
      document.querySelector(`.card[data-id="${id}"] .card-btn`).click();
    }, photo.id);
    await page.waitForSelector('#lightbox[open]');
    await page.waitForFunction(() => {
      const img = document.querySelector('#lb-img');
      return img.complete && img.naturalWidth > 0;
    });
    const box = await page.locator('#lb-img').boundingBox();
    assert.ok(box.width <= 390 + 0.5, `${photo.id} width ${box.width} overflows`);
    assert.ok(box.height <= 844 + 0.5, `${photo.id} height ${box.height} overflows`);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('#lightbox').open);
  }
  await context.close();
});

test('clicking a film strip photo opens the same photo in the lightbox', async () => {
  const { context, page } = await openPage(browser, server.url);
  await page.click('#film-toggle'); // pause so the strip is stable to click
  await page.click('.film-row--a .film-group:first-child .film-item[data-id="p03"]');
  await page.waitForSelector('#lightbox[open]');
  assert.equal((await page.textContent('#lb-no')).trim(), 'NO.03');
  assert.equal((await page.textContent('#lb-chapter')).trim(), `${byId('p03').chapterNo} ${byId('p03').chapterName}`);
  await context.close();
});
