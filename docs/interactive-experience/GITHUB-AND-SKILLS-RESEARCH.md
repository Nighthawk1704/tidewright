# GitHub, packages & Claude Code skills research

Stars / licence / last push fetched live with `gh api` on 2026-12-06.

## Repositories evaluated
| Repo | ★ | Licence | Last push | Relevant technique | Decision |
|---|---|---|---|---|---|
| mrdoob/three.js | 120k | MIT | 2026-12-05 | renderer, `EffectComposer`, `UnrealBloomPass`, `OutputPass`, `ShaderPass` | **Used** (r187) |
| greensock/GSAP | 31.9k | GSAP Standard (free, incl. plugins) | 2026-11-04 | timelines, `quickTo` for cursor | **Used** (3.15) |
| hexgrad/kokoro | 10.6k | Apache-2.0 | 2025-08-06 | 82M TTS model + voice packs | **Used** (via `kokoro-js`) |
| thewh1teagle/kokoro-onnx | 3.0k | MIT | 2026-09-01 | Python ONNX runner | Rejected: system Python 3.9 too old; JS runner avoids a Python toolchain |
| microsoft/playwright | 102k | Apache-2.0 | 2026-12-05 | trusted input, viewports, touch, reduced motion | **Used** (1.65, local Chrome channel) |
| plepers/nanogl (+ nanogl-pbr) | 867 | **GPL-2.0** | 2023-12-05 | the reference's engine: minimal WebGL, NPR outlines | Studied architecture only — GPL is incompatible with reuse here |
| evanw/webgl-water | 1.3k | none stated | 2022-12-31 | classic GPU height-field wave sim (`new = avg·2 − prev`) | Technique re-implemented from first principles (standard wave equation); **no code copied** (no licence) |
| pmndrs/postprocessing | 3.0k | Zlib | 2026-11-22 | merged effect passes, better bloom | Not used: two effects didn't justify the dependency; recommended if the post chain grows |
| pmndrs/react-three-fiber | 34.2k | MIT | 2026-12-05 | declarative scenes | Not used: no React UI; imperative world is simpler here |
| goldfire/howler.js | 25.5k | MIT | 2025-11-23 | audio sprites, HTML5 fallback | Not used: hides the Web Audio graph (filters, analyser, sample-locked stems) |
| Tonejs/Tone.js | 15.0k | MIT | 2026-12-05 | scheduling, synths | Not used: our synthesis needs ≈200 lines; Tone adds ~100 KB+ |
| martinlaxenaire/curtainsjs | 1.8k | MIT | 2025-04-03 | DOM-plane WebGL | Not used: no DOM images to distort |
| 0beqz/realism-effects | 1.8k | MIT | 2024-02-04 | SSGI/TRAA | Not used: physically-based realism is off-brief; stale |
| rive-app/rive-wasm | 1.1k | MIT | 2026-12-05 | state-machine vector animation | Not used: no vector characters in our concept |
| airbnb/lottie-web | 32.8k | MIT | 2025-09-01 | AE animation playback | Not used: same reason |

`gh search` for "immersive webgl storytelling" / "audio reactive three.js" returned only small personal projects
(0–1★, no licence) — nothing reusable; noted as a signal that the best references in this genre are closed
studio work rather than open repos.

## Techniques adopted (all re-implemented, none copied)
1. **Sample-locked stems** started at one `AudioContext` time with live level control (reference idea, our code).
2. **Single narration channel with a supersession token** (reference `playUnique` pattern, extended with ducking
   and suspended-clock captions).
3. **GPU ripple height field** with ping-pong half-float targets (textbook wave equation).
4. **Sky function shared between sky dome and water reflections** so the horizon is seamless.
5. **Folding the reverb tail onto the loop head** for seamless offline-rendered loops.
6. **Noise-threshold veil** in the final pass for scene cuts (replaces the reference's painted transition masks).

## Claude Code skills
| Source | Found | Assessment | Action |
|---|---|---|---|
| Global `~/.claude/skills` | `reverse-engineer-anything` (REA) | relevant to binary/bundle RE; plain grep + browser inspection was sufficient for one public bundle | not invoked |
| Plugin skills | `andrej-karpathy-skills:karpathy-guidelines`, `brag`, `dataviz`, … | guidelines overlap with normal practice; none creative-dev specific | not needed |
| `Nice-Wolf-Studio/claude-skills-threejs-ecs-ts` (36★, MIT, pushed 2026-11-27) | 58 reference skills (21 Three.js: post-processing, particles, raycasting, …) | Read `skills/threejs/post-processing.md` (679 lines): sound but generic, game/ECS-oriented TypeScript snippets, and it would load 58 skills of mostly-irrelevant context | **Not installed** (overlap, noise) |
| skills.sh / topic search | no creative-dev + audio + narration skill found | — | — |

**Created** `.claude/skills/immersive-creative-development/SKILL.md`. It captures the workflow actually used
here: evidence-graded reverse engineering, concept rules, a proven module layout, local voice and music
generation with objective verification, and the Playwright QA matrix. It was written during the build and
followed for the QA phase (local Chrome channel, trusted-input audio unlock, contact sheets, objective audio
checks).
