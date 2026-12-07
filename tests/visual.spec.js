import { test } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';
import { breathe, sleep, jump, waitIndex, watchErrors } from './helpers.js';

const OUT = 'docs/interactive-experience/evidence/screens';
const VIEWPORTS = [[1440, 900], [1280, 800], [768, 1024], [390, 844], [360, 800]];
mkdirSync(OUT, { recursive: true });

for (const [w, h] of VIEWPORTS) {
  test(`visual pass ${w}x${h}`, async ({ browser }) => {
    const mobile = w < 800;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: mobile ? 2 : 1, hasTouch: mobile, isMobile: w < 500 });
    const page = await ctx.newPage();
    const errors = watchErrors(page);
    const shot = (name) => page.screenshot({ path: `${OUT}/${w}x${h}-${name}.png` });
    await page.goto('./');
    await page.waitForFunction(() => !document.getElementById('breath').disabled, null, { timeout: 60_000 });
    await shot('00-threshold');
    await breathe(page, { touch: mobile });
    await sleep(5500); await shot('01-prologue');
    await jump(page, 0); await waitIndex(page, 0); await sleep(3500);
    // draw ripples
    await page.evaluate(async ([w, h]) => {
      const c = document.getElementById('gl');
      const fire = (t, x, y) => (t === 'pointerdown' ? c : window).dispatchEvent(new PointerEvent(t, { bubbles: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: 0 }));
      for (const fy of [0.7, 0.8]) { fire('pointerdown', w * 0.1, h * fy); for (let x = 0.1; x < 0.9; x += 0.02) { fire('pointermove', w * x, h * fy); await new Promise(r => setTimeout(r, 30)); } fire('pointerup', w * 0.9, h * fy); }
    }, [w, h]);
    await sleep(700); await shot('02-still-water');
    await jump(page, 1); await waitIndex(page, 1); await sleep(7000); await shot('03-lanterns-dim');
    await page.evaluate(() => { const d = window.__tidewright.director; for (let i = 0; i < 7; i++) window.__tidewright.input.emit('tap', { keyboard: true }); return d.index; });
    await sleep(3000); await shot('04-lanterns-lit');
    await jump(page, 2); await waitIndex(page, 2); await sleep(4000);
    await page.evaluate(() => window.__tidewright.input._setHold(true, 'qa'));
    await sleep(7500); await page.evaluate(() => window.__tidewright.input._setHold(false, 'qa'));
    await sleep(500); await shot('05-moon-lifted');
    await jump(page, 3); await waitIndex(page, 3); await sleep(3000);
    await page.evaluate(() => window.__tidewright.input._setHold(true, 'qa'));
    await sleep(4000); await shot('06-current');
    await page.evaluate(() => window.__tidewright.input._setHold(false, 'qa'));
    await jump(page, 4); await waitIndex(page, 4); await sleep(4000); await shot('07-dawn');
    await sleep(8000); await shot('08-ending');
    writeFileSync(`${OUT}/${w}x${h}-errors.json`, JSON.stringify(errors, null, 2));
    await ctx.close();
  });
}
