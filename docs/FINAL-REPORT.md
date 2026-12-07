# Final report — TIDEWRIGHT (2026)

## What was asked
Reverse-engineer the 2019 makemepulse experience, research modern tools, then design, build and QA an
**original** 2026 narrated, interactive web experience.

## Environment (Phase 1)
The working directory was the home folder (not a git repo) and had no related project, so a new project was
created at `~/development/tidewright`. No existing files were touched. Nothing was committed, pushed or
published. Tools available: Node 24, ffmpeg/ffprobe, gh, Chrome with Claude in Chrome, and an Apple M5 GPU.

## What we discovered (Phases 2–4) → `interactive-experience/REFERENCE-ANALYSIS.md`, `TECH-STACK.md`, `INTERACTION-MAP.md`, `ANIMATION-SPECIFICATION.md`, `AUDIO-SPECIFICATION.md`
- "Nomadic Tribe": a Moebius-homage illustrated fable in four chapters (drag, click, hold, drag) plus an ending
  card. Built with **Vue 2 + TweenLite + nanogl/nanogl-pbr (GPL-2.0)** on WebGL 1, with glTF scenes, S3TC
  textures, an NPR outline pass and roughly 48 MB of media.
- Audio uses a custom Web Audio layer: a single narration slot with SRT subtitles, 4 synchronised music stems
  layered by `setStep()`, holding in Ch.3 adds the 4th stem, mute uses a 150 ms time-constant, and there is no
  ducking.
- Each finding is graded as verified, probable or inferred. The states are mapped as a Mermaid diagram.

## What we designed (Phase 7) → `OUR-2026-EXPERIENCE.md`
**TIDEWRIGHT — a nocturne in five tides.** You wake a still sea: draw ripples, wake seven lanterns, lift the
moon, swim the night current, and surface into dawn. It ends with a personal stats card and a replay. It has
its own name, story, palette, typography (Fraunces / Plex Mono), motion language ("everything moves like
water"), and a fully original score and narration.

## What we built (Phases 8–9)
- Vite 8 + Three.js r187 (WebGL 2, all-custom GLSL) + GSAP 3.15 + native Web Audio. There are **no image,
  model or video assets**; the world is procedural.
- A GPU wave-equation water interface, a sky/sea shared-reflection model, lantern lighting on water,
  bioluminescence, an underwater particle current with speed threads, and an ink-tide veil transition.
- A central `AudioEngine`: buses, sample-locked adaptive stems with continuous levels driven by the story and
  your hand, single-channel captioned narration with ducking, an underwater low-pass, live in-key synthesised
  SFX, mute/volume/captions persistence, and suspend/recovery handling.
- Original narration generated **locally** with Kokoro-82M (Apache-2.0) and verified by a Whisper round-trip.
  The original score and ambience are rendered by our own DSP script as seamless, loudness-targeted loops.
- Full keyboard path, captions on by default, a transcript, reduced motion, a touch-specific design, and
  adaptive quality.
- The project skill `.claude/skills/immersive-creative-development/SKILL.md` captures the workflow.

## What we verified (Phase 10) → `interactive-experience/QA-REPORT.md`
12/12 Playwright tests pass against the production build: the full real-input journey, controls,
keyboard-only, reduced motion, mobile touch, robustness, a 5-viewport visual pass (45 screenshots, inspected by
eye) and performance. Results: FCP 272 ms, 60 fps in every scene on an M5, 180 KB of gzipped JS, 0 console
errors. QA found and fixed 9 visual issues and 2 functional bugs (chapter `update()` not wired into the loop,
and the fading threshold swallowing input).

## Honest limitations
- **The audio has not been listened to by a human.** It was verified objectively (LUFS, peaks, seams,
  spectrograms, ASR, runtime gain assertions). A headphone and phone-speaker listening pass is the top follow-up.
- No real-device testing yet (iOS Safari, Android); Safari and Firefox are untested.
- The reference walkthrough recording kept only its last 50 frames (chapter II onward). Earlier states are
  documented from live screenshots and notes.
- The Kokoro voice is natural but not studio-actor quality. Swapping in a licensed premium voice would need
  your approval for paid usage; the pipeline supports it.

## How to run
```bash
cd ~/development/tidewright
npm install
npm run dev            # http://127.0.0.1:5173
npm run build && npm run preview
npx playwright test    # uses your installed Chrome
npm run audio:music    # re-render score   ·   npm run audio:voice  (needs: cd tools/voice && npm install)
```
