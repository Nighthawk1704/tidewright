import { test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { breathe, sleep, jump, waitIndex } from './helpers.js';

// Performance evidence: load timing, transferred bytes by type, frame rate per chapter, JS heap.
test('performance profile (desktop 1440x900)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto('./');
  await page.waitForFunction(() => !document.getElementById('breath').disabled, null, { timeout: 60_000 });
  const load = await page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0];
    const paint = Object.fromEntries(performance.getEntriesByType('paint').map(p => [p.name, Math.round(p.startTime)]));
    return { domContentLoaded: Math.round(n.domContentLoadedEventEnd), loadEvent: Math.round(n.loadEventEnd), ...paint, thresholdReady: Math.round(performance.now()) };
  });
  await breathe(page);
  const fps = {};
  const sample = async (name) => { await page.evaluate(() => { window.__tidewright.world._fpsSamples.length = 0; }); await sleep(3200); fps[name] = Math.round(await page.evaluate(() => window.__tidewright.world.fps)); };
  await sleep(1500); await sample('prologue');
  for (const [i, name] of [[0, 'still'], [1, 'lanterns'], [2, 'moon'], [3, 'current'], [4, 'dawn']]) { await jump(page, i); await waitIndex(page, i); await sleep(2500); await sample(name); }
  const res = await page.evaluate(() => {
    const by = {};
    for (const e of performance.getEntriesByType('resource')) {
      const ext = (e.name.split('?')[0].match(/\.(\w+)$/) || [, 'other'])[1];
      by[ext] ||= { count: 0, transferKB: 0, decodedKB: 0 };
      by[ext].count++; by[ext].transferKB += e.transferSize / 1024; by[ext].decodedKB += e.decodedBodySize / 1024;
    }
    for (const v of Object.values(by)) { v.transferKB = Math.round(v.transferKB); v.decodedKB = Math.round(v.decodedKB); }
    const gl = window.__tidewright.world.renderer;
    return { byType: by, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
      dpr: gl.getPixelRatio(), drawCalls: gl.info.render.calls, triangles: gl.info.render.triangles, textures: gl.info.memory.textures, geometries: gl.info.memory.geometries,
      gpu: (() => { const c = gl.getContext(); const e = c.getExtension('WEBGL_debug_renderer_info'); return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'n/a'; })() };
  });
  const out = { date: new Date().toISOString(), viewport: '1440x900', load, fps, ...res };
  writeFileSync('docs/interactive-experience/evidence/perf.json', JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await ctx.close();
});
