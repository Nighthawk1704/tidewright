// Shared test helpers. `window.__tidewright` is a read-only QA surface exposed by main.js.
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function watchErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url()}`); });
  return errors;
}

/** Real press-and-hold on the breath button (trusted events → genuine audio unlock). */
export async function breathe(page, { touch = false } = {}) {
  const btn = page.locator('#breath');
  await btn.waitFor({ state: 'visible' });
  await page.waitForFunction(() => !document.getElementById('breath').disabled, null, { timeout: 60_000 });
  const box = await btn.boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  if (touch) {
    // CDP touch: press, hold, release
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await sleep(2200);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await sleep(2200);
    await page.mouse.up();
  }
  await page.waitForFunction(() => window.__tidewright?.ready === true);
}

export const state = (page) => page.evaluate(() => {
  const t = window.__tidewright, d = t.director;
  return {
    index: d?.index, completed: d?._completed, stats: d && { ...d.stats },
    ctx: t.audio.ctx?.state, unlocked: t.audio.unlocked, muted: t.audio.muted, speaking: t.audio.speaking,
    master: t.audio.master?.gain.value, filter: t.audio.musicFilter?.frequency.value, stems: { ...t.audio.stemTargets },
    caption: document.getElementById('captions').textContent.trim(), fps: t.world?.fps,
  };
});

export const jump = (page, i) => page.evaluate((i) => window.__tidewright.director.go(i, { jump: true }), i);
export const waitIndex = (page, i, timeout = 60_000) => page.waitForFunction((i) => window.__tidewright.director?.index === i && !window.__tidewright.director.busy, i, { timeout });
