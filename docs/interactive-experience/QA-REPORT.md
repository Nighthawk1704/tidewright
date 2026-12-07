# QA report — TIDEWRIGHT

Date: 2026-12-06 · Build: Vite 8.4 production build served by `vite preview` · Browser: Google Chrome (local,
Playwright `channel: 'chrome'`), ANGLE Metal on Apple M5 · Live inspection also done in Chrome via Claude in Chrome
on the dev server.

## Summary
| Suite | File | Result |
|---|---|---|
| Full journey, real pointer input (threshold → I → II → III → IV → V → replay) | `tests/journey.spec.js` | ✅ pass (1.5 min) |
| Controls: mute, M key, volume, CC/C, transcript/T/Esc, narration replacement, rail enabled/disabled + navigation, real master signal | `tests/journey.spec.js` | ✅ pass |
| Keyboard-only: hold Space to breathe, Enter on Skip, Space ripples, Space lanterns | `tests/journey.spec.js` | ✅ pass |
| Reduced motion (`prefers-reduced-motion: reduce`) | `tests/journey.spec.js` | ✅ pass |
| Mobile touch 390×844 @3×, CDP touch-hold unlock, touchscreen taps on lanterns, touch hint copy, low tier | `tests/journey.spec.js` | ✅ pass |
| Robustness: 400-move scribble, resize to portrait and back, tab hidden/visible (suspend/resume, clock frozen), 10 rapid rail jumps, Continue spam | `tests/robustness.spec.js` | ✅ pass |
| Visual pass at 1440×900, 1280×800, 768×1024, 390×844, 360×800 (9 states each) | `tests/visual.spec.js` | ✅ pass, 0 errors per viewport |
| Performance profile | `tests/perf.spec.js` | ✅ pass |

**All 12 Playwright tests pass. Every functional test asserts zero `pageerror`, zero console errors, zero failed
requests and zero HTTP ≥ 400.**

## 10.1 Visual QA
Screenshots: `evidence/screens/{viewport}-{00…08}-{state}.png` (45 files) plus contact sheets
`evidence/contact-1440x900.png` and `evidence/contact-390x844.png`. Every sheet was inspected by eye. Issues found
and fixed during QA:
| Issue | Fix |
|---|---|
| Moon + bloom blew out into a huge white disc | bloom 0.85→0.42, threshold 0.72→0.86; moon disc and halo dimmed |
| Ripple bioluminescence flooded the foreground teal | lower impulse strength; glow = squared crest gradient; then rebalanced (too subtle) to the final middle ground |
| Dark band at the bottom where ripples ended | ripple field extended to just under the camera |
| Lit lanterns overexposed; golden wash over the whole sea | lantern emissive ×0.5, pools tighter (exp 1.3), broad specular 0.25→0.07; lanterns 1.35× larger |
| Moon chapter dominated by lantern glare | lanterns dim to 0.45 and rise during Tide III |
| Current felt static (tiny dots) | speed threads stretching with velocity, bigger plankton, growing "morning" glow |
| Dawn sky washed to white | sun lobes 0.55→0.22 and 0.6→0.4, cooler dawn palette, lantern glow 0.4 |
| Mobile hint copy wrapped awkwardly | shorter touch hints |
| Fading threshold swallowed early input | `pointer-events: none` as soon as the breath completes (found by the robustness test) |

## 10.2 Animation QA
Timeline progression, chapter transitions (veil + camera), interruption (rail jumps mid-narration, rapid jumps),
repeated interactions (scribble, re-clicking lit lanterns is a no-op), resize (FOV 50° → >55° in portrait and back)
and reduced motion are all covered by tests. The Director's `busy` guard and index re-checks prevented every
double-advance in the rapid-navigation test.

## 10.3 Audio QA
| Check | Method | Result |
|---|---|---|
| Narration intelligibility | Local Whisper base.en transcription of all 9 files vs script | 100 % word match on 8/9; intro 97 % (spelling of "tidewright" only; pronounced correctly) |
| Narration loudness | EBU R128 | −18.2 to −19.3 LUFS integrated, true peak −1.9 dBFS |
| Music / ambience loudness | EBU R128 | stems −20.4 / −23.4 / −22.5 / −21.5 LUFS; sea −26.4 LUFS; peaks ≤ −6.6 dBFS |
| Loop seams | sample continuity at loop point vs max step in last 0.2 s | all 5 loops OK (initially 2 clicked → fixed with onset ramps; dynamic loudnorm removed) |
| No dropouts / silence | `silencedetect` −50 dB / 1.5 s | 0 silent gaps in any loop |
| Spectral content | spectrograms | `evidence/audio/spectrum-*.png`: chord changes every 15 s, bells, pulse transients as designed |
| Unlock inside gesture | Playwright trusted input | context `running`, `unlocked` after hold (mouse, keyboard, touch) |
| Real output signal | analyser after compressor during narration | peak level > 0.02 ✅ |
| Narration never overlaps | tests jump mid-sentence → active voice id is the new track | ✅ |
| Caption sync | captions driven by `AudioContext.currentTime`; tab-hidden test shows the clock frozen while suspended | ✅ |
| Mute / volume / restore | master gain < 0.02 when muted; > 0.5 on unmute; ≈ volume after slider | ✅ |
| Adaptive score | pulse stem > 0.3 while holding the moon; LPF < 1500 Hz underwater, > 5000 Hz after surfacing | ✅ |
| Playback recovery | visibility suspend → resume, narration still active | ✅ |

**Limitation:** I cannot hear audio. Mix balance, timbre and voice warmth are verified only by the objective
measurements above and need a human listening pass (headphones and phone speaker).

## 10.4 Functional QA
Every visible control was exercised: breath ring, Skip prologue, Continue, Skip this tide (timer path: shown
after 40 s, which the code covers but no test waits for), rail I–V, mute, volume, CC, Transcript (×2), dialog
close, Breathe again. There is no search, form or filter by design. The only error state is the WebGL-2 fallback
(shows a message and opens the transcript): code-reviewed but not exercised, because no non-WebGL2 browser was
available.

## 10.5 Performance QA (`evidence/perf.json`, desktop 1440×900)
| Metric | Value |
|---|---|
| First (contentful) paint | 272 ms |
| DOMContentLoaded / load | 230 / 249 ms |
| Threshold interactive (audio core decoded) | 423 ms (local server) |
| JS transferred | 180 KB gz (index 41 KB + lazy World/three 144 KB) |
| CSS / fonts | 4 KB / 280 KB |
| Audio transferred (full piece) | 5.2 MB (2.0 MB before start) |
| Images / models / video | 0 |
| FPS per scene | 60 / 60 / 60 / 60 / 60 / 60 (prologue, I–V) |
| JS heap | 16 MB |
| GPU resources | 15 textures (render targets), 18 geometries |
| Console errors / failed requests | 0 / 0 |

Not measured on real phones: mobile performance was exercised only with desktop Chrome emulation (touch, DPR,
viewport, low tier). Adaptive DPR and bloom fallback are in place but are untested on low-end hardware.

## Remaining limitations / follow-ups
1. Human listening pass on headphones and phone speakers (mix, voice warmth, chime loudness under narration).
2. Real-device testing: iOS Safari (audio unlock on `touchend`, half-float render targets), mid-range Android.
3. The reference's mobile layout was verified from code only (the window couldn't be resized in that session).
4. Playwright headless/visual runs use desktop Chrome GPU; Safari and Firefox are untested.
5. An optional premium licensed voice could replace Kokoro; the pipeline regenerates captions automatically.
