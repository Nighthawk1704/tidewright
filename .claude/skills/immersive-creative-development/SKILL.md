---
name: immersive-creative-development
description: Workflow for researching, designing, building and QA-ing narrated, interactive, WebGL-driven web experiences (scene-based storytelling with audio). Use when reverse-engineering an interactive site for inspiration, designing an original scene-based concept, implementing a Three.js + Web Audio experience, generating narration/music locally, or running visual/audio/functional QA on such a piece.
---

# Immersive creative development

A field-tested workflow (written while building TIDEWRIGHT, 2026). Follow the phases in order;
each ends with evidence, not assumptions.

## 1. Reverse-engineer the reference (observe → verify → infer)
- Experience it in a real browser from a fresh session; screenshot every state; record a GIF.
- Fingerprint with evidence, not popularity: `performance.getEntriesByType('resource')`, globals
  (`Object.keys(window)`), then fetch the public bundle **with `curl --compressed`** and grep/quote it.
- Classify every finding as **Verified** (seen in code/network/runtime), **Probable** or **Inferred**.
- Audio: list mp3/srt/etc. from resource timing; measure with `OfflineAudioContext.decodeAudioData`
  in-page (ffprobe over HTTP can hang); read caption files for pacing (chars/sec, cues per scene).
- Check the licence of any engine you find before borrowing ideas (e.g. GPL engines → no code reuse).
- Never reuse the reference's assets, copy, scene order or identity — extract *principles*.

## 2. Concept
- Name, one-sentence premise, 4–6 scenes each with ONE verb (draw / tap / hold / steer…).
- Every interaction must change picture **and** sound **and** story state.
- Write narration as short lines (≤ 90 chars) with explicit pauses; add a short "answer" line per
  completed scene so the piece acknowledges the user.

## 3. Architecture (proven layout)
```
src/audio/AudioEngine.js   single context, buses (music/amb/voice/sfx), stems, narration channel, captions, ducking
src/core/Input.js          pointer+touch+keyboard → down/move/up/tap/holdstart/holdend/steer
src/core/Director.js       state machine, transitions (veil), narration sequencing, completion, skip, rail
src/chapters/*.js          enter/update/exit per scene; register cleanups via ctx.track()
src/gfx/World.js           one persistent Three.js world; scenes tween its uniforms
src/ui/UI.js               DOM: captions, cards, rail, controls, cursor, ending
```
Rules: one AudioContext; narration is single-channel (new line stops old); create the context early
(suspended) to decode before the gesture, resume inside the gesture; on touch, `pointerup`/`touchend`
are the activation events, not `pointerdown`; suspend on `visibilitychange`.
Wire `director.update(dt)` into the render loop (easy to forget — completion silently never fires).

## 4. Local asset generation (no paid APIs)
- Voice: `kokoro-js` (Apache-2.0, Kokoro-82M) in an isolated `tools/voice` package. Generate per line,
  trim silence, concatenate with pauses → exact caption timings. Loudness-normalise to −18 LUFS.
  Verify intelligibility by transcribing back with Whisper via `@huggingface/transformers`; fix
  invented words with a phonetic `say:` field.
- Music: offline DSP in Node; render loop + reverb tail, **fold tail onto the start** for seamless loops;
  use a *static* gain (dynamic `loudnorm` breaks loop seams); give every onset a ≥2 ms attack.
  Verify seams numerically (|last−first| ≤ max sample step) and inspect spectrograms (`showspectrumpic`).

## 5. QA (mandatory)
- Playwright with `channel: 'chrome'` (no browser download). Trusted mouse/keyboard events give a real
  audio unlock. Expose a read-only `window.__app` QA surface (state + jump) for deterministic tests.
- Suites: full journey with real input · controls (mute/volume/CC/transcript/rail) · keyboard-only ·
  reduced motion · mobile touch · screenshots at 1440×900, 1280×800, 768×1024, 390×844, 360×800 ·
  performance (paint timings, bytes by type, fps per scene, heap). Fail on any console error/4xx.
- Look at every screenshot (build ffmpeg contact sheets: `tile=3x3`). Tune bloom/glow by eye —
  first passes are almost always over-exposed.
- You cannot listen: say so, and substitute objective checks (LUFS, true peak, silence detection,
  ASR round-trip, seam analysis, spectrograms, AudioParam state in tests).
