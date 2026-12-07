# Audio specification

## A. Reference audio — inventory & behaviour

### Implementation (verified in `main.js`)
- **Architecture**: custom Web Audio module (`audio`, `audio/source`, `audio/subtitles`, `audio/soundtrack`,
  `audio/sound-ui`). No Howler/Tone. One `AudioContext` → `masterNode` (gain) → destination.
- **Loading**: `net.loadBytes(url)` → `ctx.decodeAudioData` → one `AudioBufferSourceNode` + `GainNode` per play.
  Subtitles loaded in parallel (`Promise.all([audio, srt])`).
- **Unlock**: `mouse.onDown` → `ctx.resume()` if suspended; ready promise resolves on `statechange → running`.
- **Narration**: `playUnique(source)` disposes the previous unique sound *and* its subtitle player, then starts
  the new one and forwards subtitle events (`onSubtitles`) to the Vue subtitles component → **narration can
  never overlap**.
- **Soundtrack**: 4 stems (`UI_MUSIC_STEM-1..4`, 158 s) started together; `volume = .45`;
  `setStep(n, tc = 1.4)` sets stem *i* to `.45` if `n ≥ i` else 0 via `setTargetAtTime`. Chapters:
  Ch.1 → 0, Ch.2 → 1, Ch.3 → 2, while holding → 3 (`tc .5`), release → 2.
- **Mute**: `masterNode.gain.setTargetAtTime(0|1, 0, .15)`.
- **Tab hidden**: `visibilitychange` → master gain 0/1 (instant; the clock keeps running).
- **Interaction loop gain** follows the dive speed in Ch.3 (`holdSound.gain = progressSpeed`).
- **Ducking**: not found — music keeps its level under VO (inferred from absence of any voice-driven gain code).

### Assets (measured in-page with `OfflineAudioContext.decodeAudioData`)
| Asset | Use | Duration | Format | Rate / ch | Size (decoded body) | Trigger |
|---|---|---|---|---|---|---|
| `00_Landing_page_Voiceover.mp3` + `.srt` | landing narration | 11.15 s | MP3 | 44.1 k / 2 | — | after Enter |
| `01_Scene_01_Voiceover.mp3` + `.srt` | Ch.1 | 20.48 s | MP3 | 44.1 k / 2 | 279 KB | chapter enter |
| `02_Scene_02_Voiceover` | Ch.2 | 23.61 s | MP3 | 44.1 k / 2 | — | chapter enter |
| `03_Scene_03_Voiceover` | Ch.3 | 16.59 s | MP3 | 44.1 k / 2 | — | chapter enter (hold gated on completion) |
| `04_Scene_04_Voiceover` | Ch.4 | 25.57 s | MP3 | 44.1 k / 2 | — | chapter enter |
| `UI_MUSIC_STEM-1..4` | adaptive score | 158.0 s each | MP3 | 44.1 k / 2 | 1235 KB each | after unlock, all together |
| `SCENE_n/BG-Loop` | per-scene bed | 12.02 s (S1) | MP3 | 44.1 k / 2 | 171 KB (S1) | chapter enter, loop |
| `SCENE_1/IT-Bird-01..03, IT-Grass, IT-Leaves, IT-Liana` | ambient one-shots | — | MP3 | — | 26–62 KB | random / interaction |
| `SCENE_2/CLK-*` (Butterflies, Crystal-transform, Priest-0..03_LOOP, Scepter), `IT-Waterfall_LOOP` (3.06 s), `IT-Wave-01..03` | hotspot responses | — | MP3 | — | — | hotspot click |
| `SCENE_3/CLK-Speed_LOOP` | dive whoosh loop | 3.36 s | MP3 | 44.1 k / **1** | — | gain follows hold speed |
| `plant_growth` / `plant_grown` | drag growth | 2.52 s / 2.27 s | MP3 | 44.1 k / 1, 2 | — | drag start / end |
| `UI-Clic` / `UI-Hover` | UI | 1.04 s / 1.36 s | MP3 | 44.1 k / 2 | 14 / 19 KB | buttons |
| `05_Ending_Voiceover` | — | (could not decode / not shipped) | — | — | — | — |
Totals: 46 MP3 requests ≈ 8.1 MB, 6 SRT.

### Narration behaviour (verified)
Starts automatically per chapter after the unlock gesture; scene-specific; SRT-synchronised; one at a time;
cannot be skipped by the user except by advancing; Ch.3 interaction is gated on VO completion
(`isVoiceComplete`); captions always shown in a textured paper box; pauses of ~1–2 s between cues; music
continues at full level. Pacing: 2–3 cues/VO, ~9–12 chars/s.

## B. TIDEWRIGHT audio design

### Direction
"A nocturne for one listener." Warm, slow, D-dorian, 64 BPM. The sea is the rhythm section; the user's hand
is the conductor. Narration is intimate (close, dry, −18 LUFS) and the score bows out of its way.

### Graph (`src/audio/AudioEngine.js`)
```
stems ×4 ─► stemGain ─► musicBus ─► musicFilter (LPF: 20 kHz ⇄ 640 Hz underwater) ─┐
sea loop ─────────────► ambBus ──────────────────┘                                  │
narration ────────────► voiceBus ───────────────────────────────────────────────────┼─► master ─► compressor ─► out
synth SFX ─► panner ─► sfxBus ─┬────────────────────────────────────────────────────┤             └► analyser
                               └► reverbSend ─► convolver (generated 3.2 s IR) ─────┘
```
- **One context**, created at boot in the suspended state so audio decodes behind the threshold; resumed inside
  the hold gesture (keydown / mouse pointerdown), with `pointerup`/`touchend` as recovery events for touch
  (WebKit activation rules).
- **Narration**: single channel with a supersession token; `narrate(id)` stops the previous voice (80 ms fade),
  returns a promise; captions are emitted from `AudioContext.currentTime` against cue timings generated at
  synthesis time → sample-accurate, and automatically paused while the context is suspended.
  Muted / no-audio fallback: captions advance on a wall clock so the story still reads.
- **Ducking**: during narration music ×0.45 (pulse ≥ 0.8 to keep the heartbeat), ambience ×0.73; restore TC 1.2–1.6 s.
- **Adaptive score**: `setStems({breath, glass, choir, pulse})` — continuous levels, not steps:
  | Moment | breath | glass | choir | pulse |
  |---|---|---|---|---|
  | Prologue | .18 | 0 | 0 | 0 |
  | I Still water | .25 → .80 with progress | 0 | 0 | 0 |
  | II Lanterns | .80 | .15 + .75·lit/7 | 0 | 0 |
  | III Moon | .80 | .55 | .25 → .85 with height | holding: .35 → .85 · released: ebbs |
  | IV Current (low-passed) | .70 | .50 | .50 | .45 → .90 on boost |
  | V Dawn | .90 | .65 | .55 | 0 (+ dawn chord) |
- **Interaction sound (synthesised live, always in key)**: ripple chime (pitch from x on a D pentatonic set,
  pan from x, velocity → level, glassy 2.76× partial, sub triangle; rate-limited 90 ms) · lantern ignition (bell +
  three detuned saw voices through LPF; Dm9 colour tones in lighting order) · hover tick · click two-note ·
  moon swell (band-passed noise 160→1760 Hz + D1 sub) · whoosh down/up for dive/surface · dawn chord.
- **Controls**: mute (button/M, 150 ms ramp, persisted), volume (persisted), captions (CC/C, persisted), transcript.
- **Recovery**: `visibilitychange` → `ctx.suspend()/resume()`; any later gesture revives an interrupted
  context (iOS calls, AirPods swap). Stems are started once at a shared time → they never drift.
- **Reactive visuals**: analyser RMS drives bioluminescence intensity, plankton size and the HUD equaliser.

### Our assets (all generated for this project — see ASSET-INVENTORY.md)
| File | Content | Duration | Format | Loudness |
|---|---|---|---|---|
| `audio/music/stem1-breath.mp3` | detuned saw/sine pad, breathing filter | 60.000 s loop | MP3 128k, 44.1 k stereo | −20.4 LUFS |
| `audio/music/stem2-glass.mp3` | FM glass bells, ping-pong delay | 60.000 s loop | 〃 | −23.4 LUFS |
| `audio/music/stem3-choir.mp3` | formant "vowel" choir (o→a→u→e) | 60.000 s loop | 〃 | −22.5 LUFS |
| `audio/music/stem4-pulse.mp3` | heartbeat sub, bass, brushes | 60.000 s loop | 〃 | −21.5 LUFS |
| `audio/amb/sea.mp3` | brown-noise swells + foam | 60.000 s loop | MP3 96k stereo | −26.4 LUFS |
| `audio/vo/*.mp3` (9) | narration (Kokoro `af_heart`, speed .88) | 1.7–13.5 s | MP3 96k mono | −18.2 … −19.3 LUFS, TP −1.9 dBFS |

### Voice-generation research summary
| Option | Naturalness | Emotion | Cost | Licence | Offline | Verdict |
|---|---|---|---|---|---|---|
| **Kokoro-82M** (`kokoro-js`, ONNX) | high (ranked near the top of public TTS arenas in 2025 despite 82 M params) | moderate (voice choice + speed) | free | Apache-2.0 weights & voices | yes | **chosen** |
| Piper (rhasspy) | medium | low | free | MIT code; per-voice licences vary (some CC-BY-NC) | yes | rejected (voice licence per model, less natural) |
| macOS `say` (Daniel, Samantha…) | low–medium | low | free | Apple voices: redistribution terms unclear | yes | rejected |
| ElevenLabs / OpenAI TTS / Azure Neural | very high | high | paid per char | commercial ToS | no | not used (no paid usage without approval) — drop-in path documented |
| Coqui XTTS-v2 | high, cloning | high | free | **CPML (non-commercial)** | yes | rejected (licence; cloning not wanted) |

Pipeline: `tools/voice/script.mjs` (original script, optional phonetic `say:`) → `narrate.mjs` (per-line synthesis,
silence trim, pauses, cue timing, EBU R128 normalisation, MP3) → `src/content/captions.json`.
Verification: `verify-asr.mjs` transcribes every file with local Whisper base.en — 100 % word match on 8/9
tracks; the 9th differs only in the spelling of the invented word "tidewright" (heard "tide right" = correct).
To swap in a licensed premium voice later, replace the generate call; captions regenerate automatically.

### Honest limitation
I (the AI) cannot hear. Audio quality was verified objectively — loudness (EBU R128), true peak, silence
detection, loop-seam continuity, spectrograms (`evidence/audio/*.png`), ASR round-trip, and runtime AudioParam
assertions in Playwright — but **subjective listening (mix balance, timbre, voice warmth) still needs a human ear.**
