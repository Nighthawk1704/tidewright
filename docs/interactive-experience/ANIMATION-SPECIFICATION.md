# Animation specification

## A. Reference findings (from code + observation)
| Animation | Trigger | Duration / timing | Easing | Properties | Sound link | Exit |
|---|---|---|---|---|---|---|
| Loader line → paper circle | load | ~8 s total | TweenLite | stroke draw, circle scale | — | circle persists |
| "Enter" reveal | hover title | ~0.4 s | ease-out | letters part, disc scales in | UI-Hover | click |
| Chapter title label | `entered()` | show at 0 s, hide at +7 s | — | WebGL title plane slides/fades | — | hidden |
| Cursor states | `+3 s` after enter | instant | — | text "Drag/Hold/Click", fill ring | — | next chapter |
| Hotspot pulse | `XP_CAN_INTERACT` | 0.9 s each, staggered 0 / 0.8 / 1.6 s | TweenLite | scale → 1.05 | — | on click |
| Bird dive (hold) | mouse down | continuous; `easeInOutQuart(progressSpeed)` | quart in-out | feather morph speed, streak z speed (`150·dt + 30·e`), cloud z-scale 1→2, camera push +5, shake `0.05·cos(1000t)` | stem 4 via `setTargetAtTime(…, .5)`; hold loop gain = speed | release reverses |
| Chapter transition | NEXT | ~1–2 s | — | camera translate Y `20·offsetProgress` + painted mask texture | transition audio | new chapter |
| Pointer parallax | mousemove | per-frame lerp 0.04 | exponential | camera position ±2 / ±1 | — | — |
| Music layering | `beforeEnter` | time constant 1.4 s | exponential (`setTargetAtTime`) | stem gains | is the sound | — |

## B. TIDEWRIGHT — motion language
**Principle: everything moves like water.** Long exponential settles (`power2/3.out`, `sine.inOut`),
nothing bounces, nothing snaps. Shared easing token `--ease-tide: cubic-bezier(.22,.61,.18,1)` in CSS and
`power3.out` in GSAP. Camera always lerps (0.05/frame position, 0.06 look) so cuts never jar.

| Animation | Trigger | Duration | Easing | Properties | Sound relationship | Exit / interrupt |
|---|---|---|---|---|---|---|
| Threshold breath glow | idle | 4.8 s loop | ease-in-out | radial glow scale .82↔1.12 | — | removed on reduced motion |
| Breath ring fill | hold | 1.6 s (0.6 s RM) linear | none | `stroke-dashoffset` | — | release → drains 0.6 s `power2.out` |
| Threshold dissolve | hold complete | 2.2 s | `power2.inOut` | opacity | master fade-in TC 0.36 s | — |
| Prologue reveal | after threshold | veil 4.5 s; camera rise 14 s | `power2.inOut`, `sine.inOut` | ink-tide veil 1→0, camera y .9→2.2, z 12→9, moon glow .2→.4 (8 s) | ambience + breath stem fade TC 3–4 s; intro VO | skip |
| Chapter card | tide enter | kicker 1.1 s (+0.2), title 1.6 s (+0.35) with blur 10→0 px, hint 1 s (+1.1) | `power3.out` | y, opacity, filter | in sync with VO start | dims to .35 when VO ends; hides on completion |
| Captions | each cue | words stagger over 60 % of cue duration, 0.7 s each | `power3.out` | opacity, blur 6→0, y 6→0 | driven by `AudioContext.currentTime` → always in sync, pauses when context suspends | fade 0.5 s at cue end |
| Ripples | drag / tap | GPU sim, damping .986/frame (~3 s life) | physical | height field → vertex displacement + normals + teal crest glow | chime per drop (rate-limited 90 ms) | decays |
| Sea awakening | Tide I progress | continuous lerp | — | wave amplitude .02→.30 | breath stem .25→.80 | — |
| Lantern rise | Tide II enter | 3.5 s + 0.35 s/lantern, stagger .25 s | `power2.out` | y −2.6→+1.0, bob ±.12, sway | — | — |
| Lantern ignite | click | 2.2 s glow, 3 s float +.5 | `power2.out` | shader glow, halo, water reflection | ignition sound + glass stem step | — |
| Moon lift | hold | 6.5 s of holding to full; decays at 1/14 per s | smoothstep | moon elevation .015→.36 rad, glow .55→1.25, tide 0→.35, waves .32→.62, look-at y 2.2→7.5, shake .012–.032 | swell + pulse stem with 0.4 s TC while holding, 1.2 s on release | release eases back |
| Dive | Tide IV enter | veil in 1.6 s `power2.in`, out 1.8 s `power2.out` | — | ink-tide noise threshold wipe | whoosh down (2.4 kHz→220 Hz), music low-pass 20 kHz→640 Hz in 1.4 s | — |
| Current | continuous | speed lerp (1.4/s boost, 0.8/s coast) | exponential | travel, thread length `0.5+0.32·speed`, plankton size, aberration .012→.042, camera roll −.12·steer | pulse stem .45→.90 on boost | surfacing veil |
| Dawn | Tide V | night→dawn 9 s, sun/moon 12 s, lanterns ascend 22 s + i | `sine.inOut / sine.out / sine.in` | sky uniforms, celestial elevation, lantern float 9–17 | dawn chord (6 staggered voices, 1.2 s attacks), filter re-opens over 2.2 s | ending card |
| Ending card | +7 s | 1.6 s, stagger .35 s | `power3.out` | y 24→0, opacity | ending VO | replay fades 0.6 s |
| Cursor | pointer | `quickTo` 0.35 s | `power3` | position; ring scale .3/.65/.88/.18 per state | hover tick on interactive | hidden on touch |

### Reduced motion (`prefers-reduced-motion: reduce`)
Camera moves become 10 ms cuts, pointer parallax and shake are off, veils shorten to 0.3 s, lanterns appear
risen immediately, captions appear whole, breath hold shortens to 0.6 s. Verified by Playwright
(`reduced motion is respected`).

### Glitch prevention
- No layout-driven animation: transforms/opacity/filter only; HUD is fixed-position; `touch-action: none`.
- All per-frame audio parameter updates are thresholded (no automation-event pile-up).
- Director ignores navigation while a transition is running (`busy`) and every async step re-checks the
  chapter index before acting (fast clicking cannot double-advance).
