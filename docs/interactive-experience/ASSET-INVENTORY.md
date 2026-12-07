# Asset inventory & licences

## A. Reference assets (studied, **not** reused)
All reference assets are © makemepulse. None were copied into this project. They were only listed via resource
timing and measured in-page. The reference bundle was downloaded to a scratch folder for static analysis only.

| Type | Count | Decoded size | Notes |
|---|---|---|---|
| JS | 1 (`main.js`) | 2,017 KB | Vue + TweenLite + nanogl (GPL-2.0) |
| CSS | 1 | 28 KB | |
| PNG | 80 | 7,402 KB | frames, borders, sprite atlases, title labels, cursor/cartel cards |
| JPG | 6 + cubemaps | 521 KB+ | paper patterns, IBL faces |
| DDS (S3TC) | 15 | 18,125 KB | GPU-compressed albedo textures |
| GLB | 11 | 11,919 KB | chapter scenes, flower, characters |
| MP3 | 46 | 8,090 KB | 4 stems, 5 VOs, beds, SFX |
| SRT | 6 | <1 KB | subtitles |
| WOFF2 | 3 | 56 KB | display + text faces |
| BIN/JSON | 2 | 33 KB | camera splines |

## B. TIDEWRIGHT assets (all shipped files)
| Asset | Path | Size | Source | Licence |
|---|---|---|---|---|
| Narration ×9 | `public/audio/vo/*.mp3` | 756 KB total | Generated locally with Kokoro-82M (`af_heart`) from our original script | Model & voice: Apache-2.0. Script & recordings: project-owned |
| Captions | `src/content/captions.json` | 4 KB | generated with narration (exact cue timings) | project-owned |
| Music stems ×4 | `public/audio/music/*.mp3` | 4 × 940 KB | Original, rendered by `tools/audio/compose.mjs` (pure DSP, no samples) | project-owned |
| Sea ambience | `public/audio/amb/sea.mp3` | 704 KB | Original, same renderer | project-owned |
| Interaction SFX | — (synthesised at runtime) | 0 KB | `AudioEngine` oscillators/noise | project-owned |
| Reverb impulse | — (generated at runtime) | 0 KB | decaying noise IR | project-owned |
| 3D world | — (procedural GLSL + Three.js geometry) | 0 KB | `src/gfx/*` | project-owned; Three.js MIT |
| Favicon | `public/favicon.svg` | <1 KB | hand-written SVG | project-owned |
| Fonts | Fraunces Variable (full axes, roman + italic), IBM Plex Mono 400 | ≈280 KB woff2 transferred (latin) | Fontsource npm packages, self-hosted | SIL OFL 1.1 |
| Code deps | three 0.187, gsap 3.15 | 180 KB gz total JS | npm | MIT / GSAP Standard "no-charge" licence |
| Dev/tooling | vite 8.4, @playwright/test 1.65, kokoro-js 1.2.1 (+ @huggingface/transformers, onnxruntime-node) | not shipped | npm | MIT / Apache-2.0 |

**Totals shipped**: JS 180 KB transferred (gz) · CSS 4 KB · fonts ≈280 KB · audio 5.1 MB (2.0 MB needed before the
experience can start; the rest streams during the prologue). No images, textures, models or video at all.

## C. Asset pipeline
- **Voice**: `npm run audio:voice` → regenerates narration and captions from `tools/voice/script.mjs`.
  Verify: `node tools/voice/verify-asr.mjs [trackId]`.
- **Music/ambience**: `npm run audio:music` → deterministic render (seeded PRNG); static-gain loudness targets;
  seamless loops (tail folded onto the head, all onsets ramped).
- **Fonts**: Fontsource CSS imports → Vite fingerprints and serves woff2 with `unicode-range` subsetting.
- **Not needed / documented for future**: images (would use AVIF/WebP via `vite-imagetools`), glTF (glTF-Transform
  with Meshopt + KTX2/Basis), video (AV1/H.265 + H.264 fallback).
