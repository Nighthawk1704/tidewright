# TIDEWRIGHT — a nocturne in five tides

An original, narrated, interactive WebGL experience (2026). Wake a still sea: draw ripples, wake the lantern
choir, lift the moon, swim the night current, surface into dawn.

Live: https://nighthawk1704.github.io/tidewright/ (deployed by GitHub Actions on every push to `main`).

```bash
npm install
npm run dev                      # http://127.0.0.1:5173  (?q=low forces the mobile quality tier)
npm run build && npm run preview # production build on :4173
npx playwright test              # 12 tests, uses locally installed Google Chrome
```

Controls: hold to breathe · drag / tap / hold / steer as each tide asks · **Space** acts · **←/→** steer ·
**M** mute · **C** captions · **T** transcript.

Asset generation (all local, no paid APIs):
- `npm run audio:music` re-renders the original score and sea ambience (`tools/audio/compose.mjs`)
- `cd tools/voice && npm install && cd ../.. && npm run audio:voice` regenerates narration and captions with
  Kokoro-82M; `node tools/voice/verify-asr.mjs` transcribes it back with Whisper

Docs: `docs/FINAL-REPORT.md`, `docs/OUR-2026-EXPERIENCE.md`, `docs/interactive-experience/*`.
