# Interaction map

## Part A — Reference (verified in browser and/or code)

| # | Interaction | Initial state | Trigger / action | Visual response | Audio response | Resulting state | Repeatable | Mobile equivalent |
|---|---|---|---|---|---|---|---|---|
| R1 | Enter | Landing disc with title | hover title → click | title splits, "Enter" cursor disc; triptych reveal | AudioContext resumed on pointer-down; landing VO starts | Triptych | once | tap |
| R2 | START | Triptych after VO | click button | chapter transition | UI-Clic; UI-Hover on hover | Ch.1 | once | tap |
| R3 | Drag to grow | Ch.1 (cursor "Drag" after 3 s) | press-drag on meadow | plant mesh grows along path, flower blooms | `plant_growth` then `plant_grown`; music step 0 | NEXT shown | yes (more plants) | drag (instruction card "drag") |
| R4 | Hotspots | Ch.2, 3 pulsing rings | click a hotspot | element animates (waterfall, butterflies, crystal transform, priest loops) | `CLK-*` one-shots/loops; step 1 | NEXT after any click, or auto after 24 s | yes | tap ("tap" card) |
| R5 | Hold to dive | Ch.3, after VO completes | press & hold | birds tuck wings, streaks speed, camera push + shake; cursor ring fills | stem 4 enters (`setStep(3, .5)`), `CLK-Speed_LOOP` gain = speed; release → step 2 | interacted after 2.5 s hold or speed > 0.3 | yes | touch-hold ("hold" card) |
| R6 | Drag to grow | Ch.4 | press-drag on sand | flowers grow | growth sfx | NEXT | yes | drag |
| R7 | NEXT | after interaction | click top-centre button | camera slides vertically with painted transition mask | UI-Clic, transition audio | next chapter | — | tap |
| R8 | Pointer parallax | any chapter | move pointer | camera offset ±2 / ±1 units | — | — | continuous | — |
| R9 | Mute | all states | click bottom-right icon | icon swap | master `setTargetAtTime(0, …, .15)` | muted | toggle | tap |
| R10 | Tab hidden | any | visibilitychange | — | master gain 0 / restore | — | — | — |
| R11 | Ending links | Ending | click | opens makemepulse.com / social | — | external | — | tap |
| — | Search / forms / menus / scroll / keyboard | — | **Not present** (verified: no inputs, no `keydown` handler, `wheel` 0 refs) | | | | | |
| — | Replay | — | **Not present** in-app (reload required) | | | | | |

## Part B — TIDEWRIGHT (our design; all verified by Playwright, see QA-REPORT.md)

| # | Interaction | Initial state | Trigger | Visual response | Audio response | Result | Repeatable | Mobile / keyboard equivalent |
|---|---|---|---|---|---|---|---|---|
| T1 | **Breathe** (threshold) | ring empty, loading % | press & hold 1.6 s on ring | ring fills; on release early it drains; on complete the threshold dissolves into the world (veil) | context resumed inside gesture; master fades in; score + sea start sample-locked | Prologue | once per load | touch-hold (audio resumes on release) · hold Space/Enter |
| T2 | Skip prologue | prologue VO playing (after 4 s) | button | — | narration stops (no overlap) | Tide I | — | tap · Enter |
| T3 | **Draw ripples** | Tide I | press-drag on water | GPU wave-equation ripples, teal bioluminescent crest lines, moon path breaks up | in-key chime per drop, pitch = x position, pan = x, velocity → loudness; "breath" stem grows with progress; sea swell grows | progress bar → completion | yes | finger drag · Space drops a ripple at a random spot |
| T4 | **Wake lanterns** | 7 lanterns rise from the water | hover → lantern warms, cursor "Wake"; click | lantern ignites (2.2 s), floats up, reflection column + warm pool on water, ripple at its base | hover tick; ignition = bell + choral swell, chord tone per order; "glass" stem rises 1/7 per lantern; haptic 12 ms (Android) | all 7 → completion | each lantern once | tap · Space wakes the next lantern |
| T5 | **Lift the moon** | moon on the horizon | press & hold anywhere | moon rises, camera tilts up, tide & waves rise, subtle shake, cursor ring + progress fill; release → it slowly sinks back | swell (band-passed noise + sub) follows hold; "pulse" stem enters while holding and ebbs on release; "choir" grows with height | progress 1 (≈6.5 s held) → completion | hold/release freely | touch-hold · hold Space |
| T6 | **Swim the current** | underwater (veil + whoosh) | pointer position steers (camera bank/roll); hold = boost | plankton stream, speed threads stretch with velocity, chromatic aberration on boost, "morning" glow grows ahead | music low-passed to 640 Hz underwater; pulse stem follows boost | 900 m → surfacing | continuous | finger position + hold · ←/→ steer, ↑ or Space boost |
| T7 | Continue | after completion narration | button / auto after 3.2 s | card hides | click sfx | next tide | — | tap · Enter |
| T8 | Skip this tide | 40 s without completion | button | — | — | next tide | — | tap · Enter |
| T9 | **Rail navigation** (I–V) | any unlocked tide | click numeral | ink-tide veil transition, world reset to that tide's baseline | hover/click sfx, narration replaced | chosen tide | yes | tap · Tab + Enter |
| T10 | Mute | always | button / **M** | eq icon flattens | master to 0 (150 ms TC); captions keep running | muted (persisted) | toggle | tap |
| T11 | Volume | always (hidden < 760 px) | slider | — | master gain | persisted | — | system volume on mobile |
| T12 | Captions | always | **CC** button / **C** | captions hidden/shown | — | persisted | toggle | tap |
| T13 | Transcript | always + ending | button / **T** | modal dialog with full script by tide | — | Esc closes | — | tap |
| T14 | Ending | Tide V | — | dawn, lanterns drift into the sky, personal stats (ripples, lanterns, seconds held, fathoms) | dawn chord, ending VO | — | — | — |
| T15 | **Breathe again** (replay) | ending | button | ending fades, veil to Tide I | — | Tide I, stats reset | yes | tap · Enter |
| T16 | Pointer parallax | above-water tides | move pointer | camera drifts ±0.6/±0.25 | — | — | continuous | off on reduced-motion |
| T17 | Tab hidden / call / BT switch | any | visibility / interruption | — | context suspended; resumed on visibility or next gesture (narration clock pauses → captions stay in sync) | — | — | — |

### State diagram (ours)
```mermaid
stateDiagram-v2
  [*] --> Threshold: load (core audio 2 MB decodes behind it)
  Threshold --> Prologue: hold 1.6 s (unlock audio)
  Prologue --> I_Still: VO ends / Skip
  I_Still --> II_Lanterns: energy ≥ goal → "There. The sea is listening." → Continue/auto
  II_Lanterns --> III_Moon: 7/7 lit → answer VO → Continue/auto
  III_Moon --> IV_Current: moon lifted → "The tide is turning." (veil + whoosh, dive)
  IV_Current --> V_Dawn: 900 m → surface (veil)
  V_Dawn --> Ending: ending VO + stats
  Ending --> I_Still: Breathe again (replay)
  I_Still --> I_Still: Skip after 40 s → next
  state "Rail jump (any unlocked tide)" as Rail
  I_Still --> Rail
  II_Lanterns --> Rail
  III_Moon --> Rail
  IV_Current --> Rail
  Ending --> Rail
```
