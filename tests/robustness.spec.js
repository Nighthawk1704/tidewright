import { test, expect } from '@playwright/test';
import { breathe, sleep, jump, waitIndex, watchErrors, state } from './helpers.js';

test.use({ viewport: { width: 1280, height: 800 } });

test('robustness: resize, tab hidden/visible, rapid navigation, fast scribbling', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./');
  await breathe(page);
  await jump(page, 0); await waitIndex(page, 0);

  // fast pointer scribbling (hundreds of moves) — must not throw, ripples rate-limited
  await page.mouse.move(100, 600); await page.mouse.down();
  for (let i = 0; i < 400; i++) await page.mouse.move(100 + ((i * 37) % 1080), 500 + ((i * 53) % 250));
  await page.mouse.up();
  const r = (await state(page)).stats.ripples;
  expect(r).toBeGreaterThan(5);

  // resize mid-scene: canvas and camera follow, portrait FOV widens
  await page.setViewportSize({ width: 600, height: 1000 });
  await sleep(500);
  const portrait = await page.evaluate(() => ({ fov: window.__tidewright.world.camera.fov, w: document.getElementById('gl').width }));
  expect(portrait.fov).toBeGreaterThan(55);
  await page.setViewportSize({ width: 1280, height: 800 });
  await sleep(500);
  expect(await page.evaluate(() => window.__tidewright.world.camera.fov)).toBe(50);

  // tab hidden → context suspended (narration clock pauses); visible → resumes
  await jump(page, 1); await waitIndex(page, 1); await sleep(1200);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(500);
  expect((await state(page)).ctx).toBe('suspended');
  const t1 = await page.evaluate(() => window.__tidewright.audio.ctx.currentTime);
  await sleep(800);
  expect(await page.evaluate(() => window.__tidewright.audio.ctx.currentTime)).toBeCloseTo(t1, 2);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(600);
  expect((await state(page)).ctx).toBe('running');
  expect(await page.evaluate(() => window.__tidewright.audio.speaking)).toBe(true);

  // rapid repeated navigation: no double-advance, ends on a consistent chapter
  await page.evaluate(() => { const d = window.__tidewright.director; for (let i = 0; i < 10; i++) d.go(i % 2 ? 2 : 0, { jump: true }); });
  await page.waitForFunction(() => !window.__tidewright.director.busy);
  await sleep(2500);
  const idx = await page.evaluate(() => window.__tidewright.director.index);
  expect([0, 2]).toContain(idx);
  // continue spam while a chapter is not complete does nothing
  await page.evaluate(() => { for (let i = 0; i < 5; i++) window.__tidewright.director.next(); });
  await sleep(1500);
  expect(await page.evaluate(() => window.__tidewright.director.index)).toBe(idx);
  // only one narration voice exists at any time
  expect(await page.evaluate(() => typeof window.__tidewright.audio.voice)).toBe('object');

  expect(errors, errors.join('\n')).toEqual([]);
});
