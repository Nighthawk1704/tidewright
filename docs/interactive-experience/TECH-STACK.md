# Technology stack — reference (2019) vs ours (2026)

## A. Reference: verified / probable / inferred

| Technology | Status | Evidence |
|---|---|---|
| **Vue.js 2** (components, templates) | Verified | `window.Vue` global; inline Vue templates in bundle (`chapter-instruction.html` with `:class` bindings) |
| **TweenLite (GSAP 2)** | Verified | `window.TweenLite`, `TweenPlugin`; 108 references |
| **nanogl, nanogl-pbr, nanogl-camera, nanogl-node, nanogl-state, nanogl-primitives-2d** | Verified | 250 / 136 / 8 / 28 references; module ids in bundle. Author: Pierre Lepers (github.com/plepers/nanogl, **GPL-2.0**, 867★) |
| **WebGL 1** | Verified | `getContext` → "WebGL 1.0 (OpenGL ES 2.0 Chromium)" |
| glTF (GLB) scenes, custom `gltf-scene` loader | Verified | 11 `.glb` files; `assets/gltf-scene` module |
| DDS / S3TC compressed textures | Verified | 15 `.dds`; `WEBGL_compressed_texture_s3tc` |
| IBL lighting (cubemaps `posx…negz.jpg`) | Verified | 66 "IBL" refs + cubemap filenames |
| NPR outlines + grain shader | Verified | `renderOutlines`, `glsl/outline`, `glsl/effects/grain` |
| Custom **Web Audio** layer (no Howler) | Verified | `AudioContext`, `decodeAudioData`, `createBufferSource`, `createGain`; no Howl symbols |
| SRT subtitles parser | Verified | `subtitles` module, `.srt` assets |
| `when` promises, custom `Signal`, notification centre | Verified | module names `when`, `lib/signal`, `lib/notification-center` |
| Browserify-style bundle | Probable | `function(a,b,c){…}` numeric module map |
| Google Analytics | Verified | `analytics.js` request |
| Three.js / Babylon / Pixi / Howler / Lottie / Rive | **Not used** | 0 references |
| Maya → custom camera export | Inferred | `camera/max-controler` module name; baked camera matrices |

## B. Ours: what we chose and why

| Need | Choice (version) | Why | Rejected alternatives |
|---|---|---|---|
| Build | **Vite 8.4** (Rolldown) | instant dev, code-splitting, zero config | webpack (heavier) |
| 3D / shaders | **Three.js r187**, `WebGLRenderer` (WebGL 2) + custom `ShaderMaterial`s | mature, MIT, huge ecosystem; our world is ~all custom GLSL so a scene graph + post chain is all we need | **WebGPURenderer/TSL** (considered: still adds risk on older mobile Safari/Android GPUs and gives no visual win for this shader set); React Three Fiber (no React UI needed); Babylon (heavier); nanogl (GPL-2.0) |
| Post | three `EffectComposer` + `UnrealBloomPass` + custom final pass (grain, vignette, aberration, ink-tide veil) | bloom is central to lanterns/moon; final pass is 1 full-screen draw | pmndrs/postprocessing (excellent, but one extra dep for 2 effects) |
| Animation | **GSAP 3.15** (now free incl. plugins) + shader uniforms | timelines, `quickTo` cursor, robust easing | Motion (fine, but GSAP already covers DOM + object tweening) ; ScrollTrigger not needed (no scroll narrative) |
| Audio | **Native Web Audio API**, one `AudioEngine` | sample-locked stems, filters, analyser, synthesis — all needed; zero bytes | Howler (abstracts away the graph we need); Tone.js (great but 100+ KB for what ~400 lines do) |
| Narration | **Kokoro-82M via kokoro-js 1.2.1** (Apache-2.0), run locally | natural voice, free, offline, licence allows commercial use | macOS `say` (robotic, licensing unclear for redistribution); paid TTS (forbidden without approval) |
| Narration QA | **Whisper base.en via @huggingface/transformers** (local) | ASR round-trip proves intelligibility | — |
| Music & ambience | **Original offline DSP in Node** (`tools/audio/compose.mjs`) | 100 % original, reproducible, seamless loops | sample libraries (licence + originality concerns) |
| Fonts | Fraunces Variable (OFL) + IBM Plex Mono (OFL) via Fontsource, self-hosted | expressive axes (SOFT/WONK/opsz) for a nocturne voice | Google Fonts CDN (privacy, extra connection) |
| Testing | **Playwright 1.65** with local Chrome channel | trusted input (real audio unlock), viewports, touch, reduced motion | Puppeteer |
| GLTF/Draco/KTX2/Meshopt | **Not needed** | the world is procedural — no meshes or textures to ship | — |
| Rive / Lottie | **Not needed** | no vector character animation in this concept | — |
| Physics | **Not needed** | the wave-equation ripple sim on the GPU is the only "physics" | — |
