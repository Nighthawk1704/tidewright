import { test, expect } from '@playwright/test';
import { breathe, state, sleep, watchErrors, waitIndex, jump } from './helpers.js';

test.use({ viewport: { width: 1440, height: 900 } });

test('full journey with real pointer input: threshold → I → II → III → IV → V → replay', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./');
  await expect(page.locator('#breath')).toBeEnabled({ timeout: 60_000 });
  await breathe(page);

  // prologue: audio genuinely running, narration + captions
  await sleep(2500);
  let s = await state(page);
  expect(s.ctx).toBe('running');
  expect(s.unlocked).toBe(true);
  expect(s.speaking).toBe(true);
  expect(s.caption.length).toBeGreaterThan(5);
  expect(s.master).toBeGreaterThan(0.5);

  // skip prologue appears and works
  await page.locator('#continue').waitFor({ state: 'visible', timeout: 10_000 });
  await page.locator('#continue').click();
  await waitIndex(page, 0);

  // I — drag across the water until the sea wakes
  for (let k = 0; k < 40 && !(await state(page)).completed; k++) {
    const y = 560 + (k % 5) * 50;
    await page.mouse.move(200, y); await page.mouse.down();
    for (let x = 200; x <= 1240; x += 40) await page.mouse.move(x, y - (x - 200) * 0.05);
    await page.mouse.up();
  }
  s = await state(page);
  expect(s.completed).toBe(true);
  expect(s.stats.ripples).toBeGreaterThan(10);
  await waitIndex(page, 1, 45_000);

  // II — hover + click each lantern
  await sleep(6500);
  const pos = await page.evaluate(() => window.__tidewright.world.lanterns.map((_, i) => window.__tidewright.world.lanternScreen(i)));
  await page.mouse.move(pos[0].x, pos[0].y); await sleep(400);
  await expect(page.locator('#cursor')).toHaveClass(/is-hover/);
  for (const p of pos) { await page.mouse.click(p.x, p.y); await sleep(250); }
  await page.waitForFunction(() => window.__tidewright.director._completed === true);
  expect((await state(page)).stats.lanterns).toBe(7);
  await waitIndex(page, 2, 45_000);

  // III — press and hold lifts the moon; the pulse stem follows the hand
  await page.mouse.move(720, 500); await page.mouse.down();
  await sleep(2500);
  expect((await state(page)).stems.pulse).toBeGreaterThan(0.3);
  await page.waitForFunction(() => window.__tidewright.director._completed === true, null, { timeout: 15_000 });
  await page.mouse.up();
  await waitIndex(page, 3, 45_000);

  // IV — underwater: music low-passed; hold to swim to the morning
  await sleep(2500);
  expect((await state(page)).filter).toBeLessThan(1500);
  await page.mouse.move(900, 380); await page.mouse.down();
  await page.waitForFunction(() => window.__tidewright.director._completed === true, null, { timeout: 60_000 });
  await page.mouse.up();
  await waitIndex(page, 4, 45_000);

  // V — dawn + personal summary, filter re-opened
  await expect(page.locator('#ending')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('#ending-stats')).toContainText('7/7');
  await sleep(2500);
  expect((await state(page)).filter).toBeGreaterThan(5000);
  await page.screenshot({ path: 'docs/interactive-experience/evidence/screens/journey-ending.png' });

  // replay
  await page.locator('#replay').click();
  await waitIndex(page, 0);
  await expect(page.locator('#ending')).toBeHidden({ timeout: 5000 });
  const after = await state(page);
  expect(after.stats.ripples).toBe(0);

  expect(errors, errors.join('\n')).toEqual([]);
});

test('controls: mute, M key, volume, captions, transcript, rail navigation', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./');
  await breathe(page);
  await sleep(2500);
  // real signal at the master output (analyser after the compressor) while narration + score play
  const peak = await page.evaluate(async () => { let m = 0; for (let i = 0; i < 20; i++) { m = Math.max(m, window.__tidewright.audio.level); await new Promise(r => setTimeout(r, 100)); } return m; });
  expect(peak).toBeGreaterThan(0.02);
  await page.locator('#mute').click();
  await sleep(600);
  let s = await state(page);
  expect(s.muted).toBe(true);
  expect(s.master).toBeLessThan(0.02);
  await expect(page.locator('#mute')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('m');
  await sleep(600);
  s = await state(page);
  expect(s.muted).toBe(false);
  expect(s.master).toBeGreaterThan(0.5);
  await page.locator('#volume').fill('0.3');
  await sleep(600);
  expect(await page.evaluate(() => window.__tidewright.audio.volume)).toBeCloseTo(0.3, 2);
  expect((await state(page)).master).toBeLessThan(0.35);
  // captions toggle
  await page.locator('#cc').click();
  await expect(page.locator('#captions')).toHaveClass(/off/);
  await page.keyboard.press('c');
  await expect(page.locator('#captions')).not.toHaveClass(/off/);
  // transcript
  await page.keyboard.press('t');
  await expect(page.locator('#transcript')).toBeVisible();
  await expect(page.locator('#transcript-body')).toContainText('Every night, the sea breathes in');
  await page.keyboard.press('Escape');
  await expect(page.locator('#transcript')).toBeHidden();
  // narration never overlaps: jumping mid-sentence replaces the voice
  await jump(page, 2);
  await waitIndex(page, 2);
  await sleep(1500);
  expect(await page.evaluate(() => window.__tidewright.audio.voice?.id)).toBe('moon');
  // rail: unlocked tides are reachable, locked ones are disabled
  const rail = page.locator('#rail button');
  await expect(rail.nth(3)).toBeDisabled();
  await rail.nth(0).click();
  await waitIndex(page, 0);
  await expect(rail.nth(0)).toHaveAttribute('aria-current', 'step');
  expect(errors, errors.join('\n')).toEqual([]);
});

test('keyboard-only: hold Space to breathe, Space to ripple, Space to wake lanterns', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./');
  await expect(page.locator('#breath')).toBeEnabled({ timeout: 60_000 });
  await page.locator('#breath').focus();
  await page.keyboard.down('Space'); await sleep(2200); await page.keyboard.up('Space');
  await page.waitForFunction(() => window.__tidewright.ready);
  await page.locator('#continue').waitFor({ state: 'visible', timeout: 10_000 });
  await page.locator('#continue').focus();
  await page.keyboard.press('Enter');
  await waitIndex(page, 0);
  await page.evaluate(() => document.activeElement.blur());
  for (let k = 0; k < 18; k++) { await page.keyboard.press('Space'); await sleep(120); }
  await page.waitForFunction(() => window.__tidewright.director._completed === true);
  await waitIndex(page, 1, 45_000);
  await sleep(6000);
  for (let k = 0; k < 7; k++) { await page.keyboard.press('Space'); await sleep(200); }
  await page.waitForFunction(() => window.__tidewright.director._completed === true);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('reduced motion is respected', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errors = watchErrors(page);
  await page.goto('./');
  await breathe(page);
  expect(await page.evaluate(() => window.__tidewright.world.reducedMotion)).toBe(true);
  await jump(page, 1);
  await waitIndex(page, 1);
  await sleep(800);
  // lanterns are fully risen almost immediately (no long choreography)
  expect(await page.evaluate(() => Math.min(...window.__tidewright.world.lanterns.map(l => l.rise)))).toBeGreaterThan(0.95);
  expect(errors, errors.join('\n')).toEqual([]);
  await ctx.close();
});

test('mobile: touch hold unlocks, touch taps wake lanterns', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
  const page = await ctx.newPage();
  const errors = watchErrors(page);
  await page.goto('./');
  await breathe(page, { touch: true });
  expect(await page.evaluate(() => window.__tidewright.world.quality)).toBe('low');
  await jump(page, 1);
  await waitIndex(page, 1);
  await sleep(6500);
  const pos = await page.evaluate(() => window.__tidewright.world.lanterns.map((_, i) => window.__tidewright.world.lanternScreen(i)));
  let tapped = 0;
  for (const p of pos) if (p.x > 0 && p.x < 390) { await page.touchscreen.tap(p.x, p.y); tapped++; await sleep(250); }
  expect(tapped).toBeGreaterThan(3);
  expect((await state(page)).stats.lanterns).toBe(tapped);
  await expect(page.locator('#card-hint')).toContainText('Tap');
  expect(errors, errors.join('\n')).toEqual([]);
  await ctx.close();
});
