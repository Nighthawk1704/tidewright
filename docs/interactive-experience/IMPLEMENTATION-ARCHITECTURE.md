# Implementation architecture

```
tidewright/
├─ index.html                 DOM shell: threshold, HUD, card, captions, controls, ending, transcript, cursor
├─ src/
│  ├─ main.js                 boot: capability/quality detection, preload, lazy World, render loop, threshold
│  ├─ styles.css              tokens + UI layer (responsive, reduced motion)
│  ├─ audio/AudioEngine.js    the only audio entry point (see AUDIO-SPECIFICATION.md)
│  ├─ core/Input.js           pointer/touch/keyboard → semantic events
│  ├─ core/Director.js        state machine, transitions, narration sequencing, completion, skip, rail, replay
│  ├─ chapters/chapters.js    still · lanterns · moon · current · dawn (enter/update/exit)
│  ├─ gfx/World.js            renderer, sky, sea, ripple sim, lanterns, motes, abyss, post, camera rig, picking
│  ├─ gfx/shaders.js          GLSL: shared sky fn, sea, ripple sim, lantern, halo, motes, threads, shafts, final
│  ├─ ui/UI.js                captions, cards, rail, progress, continue, sound controls, cursor, ending, transcript
│  └─ content/                story.js (structure + transcript order), captions.json (generated), score.json
├─ public/audio/              generated narration, stems, ambience
├─ tools/voice/               Kokoro narration generator + Whisper verifier (isolated package)
├─ tools/audio/compose.mjs    offline score/ambience renderer
├─ tests/                     Playwright: journey, controls, keyboard, reduced motion, mobile, visual, perf
└─ .claude/skills/immersive-creative-development/SKILL.md
```

## 8.1 Scene architecture
- **One persistent world.** Scenes are *states of the world* (uniform values, camera targets, visibility),
  not separate scenes, so transitions are continuous and there is no per-scene loading or disposal churn.
- **Director** (`core/Director.js`): `prologue → go(0..4) → ending → replay`. `go(i)` does the following:
  hide UI → stop narration → (veil + whoosh for dive/surface/jumps) → `exit()` the old chapter → run its
  registered cleanups → apply the `_baseline(i)` world state for jumps → toggle underwater → `enter()` the new
  chapter → reveal → card + narration → skip timer.
  Completion (`ctx.done()`) waits for the chapter narration to finish (capped at 12 s), then plays the answer
  line, shows Continue and auto-advances. Every async step re-checks `this.index`, so stale promises can never
  act on a later chapter.
- **Chapters** (`chapters/chapters.js`) own their interaction logic and subscriptions (`ctx.track(unsub)`) and
  tween world parameters with GSAP. `update(ctx, dt)` runs every frame from the render loop.
- **Cleanup**: all input subscriptions are removed on exit; GSAP tweens on world parameters are killed on rail
  jumps; audio voices are disposable one-shots; persistent nodes (stems, swell) are reused.

## 8.2 Graphics architecture
| Element | Layer | Technique |
|---|---|---|
| Threshold, HUD, cards, captions, controls, ending, transcript, cursor | DOM | CSS + GSAP; SVG rings |
| Sky (gradient, stars, clouds, moon disc + maria, sun, dawn band) | WebGL | back-face sphere pinned to the far plane, procedural GLSL |
| Sea | WebGL | 640 m plane, radially densified grid (360² high / 200² low); vertex waves + ripple displacement; fragment analytic normals, Schlick Fresnel, sky reflection via the shared sky function, moon/sun glitter, lantern reflections and pools (8 uniform lights), bioluminescent ripple crests, horizon haze |
| Ripples | WebGL (GPU sim) | 256² / 160² half-float ping-pong render targets, wave equation, 8 drops/frame |
| Lanterns ×7 | WebGL | lathe geometry, rib/flicker emissive shader, additive billboard halo, invisible hit spheres for picking |
| Motes / plankton / threads / shafts / morning | WebGL | `Points` with infinite-stream wrap shader, `LineSegments` speed threads, additive shaft plane, billboard glow |
| Post | WebGL | RenderPass → UnrealBloom (half-res) → OutputPass (ACES, sRGB) → final (grain, vignette, aberration, ink-tide veil) |
| 3D models, image sequences, video | — | none (procedural by design) |

## 8.3 Audio architecture
One `AudioEngine` singleton. Buses: music (with LPF), ambience (through the same LPF), voice, sfx (+ reverb
send) → master → compressor → output and analyser. It provides the narration channel with captions and
ducking, continuous stem levels, synthesised SFX, mute/volume persistence, and suspend/resume recovery.
Details and level tables are in `AUDIO-SPECIFICATION.md`.

## 8.4 Interaction architecture
`Input` emits `down / move / up / tap / holdstart / holdend / steer` from mouse, pen, touch and keys.
Space/Enter produce both a `tap` and a hold. Arrows produce `steer` and `boost`. Pointer capture keeps drags
alive outside the canvas, and blur releases everything. World picking uses a raycast against the water plane
(for ripples) and against lantern hit-spheres. The cursor (desktop only) shows the verb, the hover state and
hold progress. Accessibility equivalents are listed in `INTERACTION-MAP.md`.

## 8.5 Asset pipeline
See `ASSET-INVENTORY.md §C`. Commands: `npm run audio:voice`, `npm run audio:music`, `npm run build`.

## Quality tiers
| | high (desktop) | low (touch / small / ≤4 cores, or `?q=low`) |
|---|---|---|
| max DPR | 1.75 | 1.25 |
| ripple sim | 256² | 160² |
| sea grid | 360² | 200² |
| motes / plankton / threads | 600 / 14 000 / 1 400 | 260 / 5 000 / 600 |
| adaptive | DPR −0.25 per 1.5 s window under 45 fps (one-way); bloom off under 30 fps after 3 steps | same |

## QA surface
`window.__tidewright` exposes `{ ready, audio, ui, input, world, director, enter() }` for Playwright
(state reads and chapter jumps). It contains no secrets and has no side effects unless called.
