# Reference analysis — 2019.makemepulse.com ("Nomadic Tribe")

Investigated 2026-12-06 in a real Chrome session (Claude in Chrome), plus static analysis of the public
bundle (`main.js`, 2.07 MB decoded, fetched with `curl --compressed`). Evidence: a screen recording of
chapters II→ending and a contact sheet of its frames were captured during research. They show makemepulse's
copyrighted artwork, so they are kept locally (`evidence/reference/`, git-ignored) and not published here.

Legend: **[V]** verified (seen in browser, network or code) · **[P]** probable · **[I]** inferred.

## 1. What it is
A New-Year greeting from the studio makemepulse: a narrated, illustrated, interactive fable about a
nomadic tribe that leaves its island at year's end, flies on giant birds across the ocean, and lands on a
new arid island to start again. Five states after the landing: four chapters + ending card ("HAPPY 2019"). **[V]**
The credit "Tribute to Moebius" appears on the ending — the ligne-claire comic style is an explicit homage. **[V]**

## 2. Journey (observed)
| # | State | What you see | What you do |
|---|---|---|---|
| 0 | Loader | Slate-blue paper texture; a thin vertical line draws in centre; bottom-right "Best experienced with sound" with an audio-bars icon **[V]** | wait (~8 s) |
| 1 | Landing circle | A cream paper disc grows from the line, title "NOMADIC TRIBE" in a heavy geometric display face **[V]** | hover the title → cursor becomes an "Enter" disc; click **[V]** |
| 2 | Triptych | Art-nouveau framed triptych (jungle · crystals rising from sea · forest); narration starts with subtitles in a paper "cartel" box ("Today is a big day for our tribe…") **[V]** | wait; START button appears after VO **[V]** |
| 3 | Ch.1 "Last Touches" | 3D illustrated meadow, ink outlines, vines, floating dust. Cursor shows "Drag" with an up-arrow **[V]** | drag → a plant grows along the drag path; NEXT appears top-centre after interaction **[V]** |
| 4 | Ch.2 "Goodbye Words" | Crystals in a lagoon, hooded priests, waterfall, pink sky; 3 pulsing ring hotspots **[V]** | click hotspots (waterfall / flowers / rock) → sounds + animation; NEXT **[V]** |
| 5 | Ch.3 "The Journey" | Top-down: riders on giant birds over a night ocean, yellow speed streaks, curved coastline mask **[V]** | press & hold (cursor "Hold" fills) → birds tuck wings and dive, streaks accelerate, camera shake; NEXT **[V]** |
| 6 | Ch.4 "A New Adventure" | Sunrise on an arid island, tribe silhouettes on the shore **[V]** | drag → flowers grow from the sand; NEXT **[V]** |
| 7 | Ending | "HAPPY 2019" with the "1" replaced by a tall illustrated crystal vignette; studio logo, social links, sound toggle **[V]** | no replay button; only external links (reload to replay) **[V]** |

Each chapter title ("LAST TOUCHES", "GOODBYE WORDS", …) is a textured paper label that slides in on the
left, rendered *inside* WebGL (title textures `common/title-1..4.png`) **[V]**.

## 3. Experience flow (observed)
```mermaid
stateDiagram-v2
  [*] --> Loading: page load (line draws, "Best experienced with sound")
  Loading --> Landing: assets ready, paper circle grows
  Landing --> Triptych: click "Enter" (AudioContext resumed on pointer-down)
  Triptych --> Ch1_LastTouches: START (after landing VO, 11 s)
  state Ch1_LastTouches {
    [*] --> Narrating1: VO 01 + SRT
    Narrating1 --> CanDrag: +3 s, cursor "Drag"
    CanDrag --> Grown: drag → flower grows (plant_growth/plant_grown sfx)
  }
  Ch1_LastTouches --> Ch2_GoodbyeWords: NEXT (shown after XP_INTERACTED)
  state Ch2_GoodbyeWords {
    [*] --> Hotspots: 3 pulsing hotspots, soundtrack.setStep(1)
    Hotspots --> Interacted: click any / auto after 24 s
  }
  Ch2_GoodbyeWords --> Ch3_Journey: NEXT
  state Ch3_Journey {
    [*] --> Gliding: soundtrack.setStep(2)
    Gliding --> Diving: hold (only after VO completes) → setStep(3)
    Diving --> Gliding: release → setStep(2)
    Diving --> Interacted: held 2.5 s / speed > 0.3
  }
  Ch3_Journey --> Ch4_NewAdventure: NEXT
  Ch4_NewAdventure --> Ending: NEXT after drag
  Ending --> [*]: external links only (no in-app replay)
  note right of Triptych: Mute toggle available in every state; tab hidden → master gain 0
```

## 4. Visual system
- **Style**: ligne-claire comic illustration (Moebius homage): flat cel colours, ink outlines, hatching,
  paper grain. Achieved in real-time 3D with an NPR pipeline: outline pass (`renderOutlines`, polygon-offset
  inverted hull) + `grain` shader chunk + painted albedo textures on glTF scenes **[V]** (code).
- **Palette**: dusty slate blue, cream paper (#efebe3-ish), coral/terracotta rocks, mint greens,
  periwinkle — low-contrast, pastel, warm paper base **[V]** (screens).
- **Typography**: heavy rounded geometric display caps for titles; small sans for subtitles **[V]**.
- **Layering**: DOM landing (CSS masks, PNG borders, clip-path SVG) → WebGL chapters → DOM overlays
  (subtitles cartel, NEXT button, instruction cards, cursor) **[V]**.
- **Depth**: real 3D cameras with pointer parallax (`targetCamPos = initial + 2*ncoords.x …`) **[V]**,
  sprite-sheet clouds, instanced proxies (birds, fish, grass) **[V]**.

## 5. Motion
- Landing: line draw → circle scale reveal → hover title splits to reveal "Enter" disc **[V]**.
- Chapter transitions: vertical camera offset (`translate(0, 20 * offsetProgress)`) with painted
  transition masks (`transitions/bush_transition.png`, `clouds_transition.png`, `sand_transition.png`) **[V]**.
- Hold in Ch.3 eases (`easeInOutQuart(progressSpeed)`) into feather morph speed, streak speed, cloud
  stretch, camera push and high-frequency shake **[V]**.
- Easing via TweenLite throughout (108 references) **[V]**.

## 6. Audio & narration (summary — full detail in AUDIO-SPECIFICATION.md)
- 46 MP3s (~8.1 MB decoded), 6 SRT files. 4 synchronised music stems (158 s each) layered by chapter
  via `setStep(n)`; per-chapter BG loops; interaction SFX; one voice-over per chapter **[V]**.
- Narration plays through a single "unique" slot with SRT subtitles; holding in Ch.3 adds stem 4 **[V]**.
- Pacing: 2–3 subtitle cues per VO, ≈ 9–12 characters/second — slow, storybook delivery **[V]**.

## 7. Performance profile (observed)
- `main.js` 2.07 MB decoded, 15 DDS (S3TC) textures 18.1 MB, 11 GLB 11.9 MB, 80 PNG 7.4 MB, 46 MP3 8.1 MB
  → ≈ 48 MB decoded media for the full piece **[V]** (resource timing).
- WebGL 1.0, compressed textures via `WEBGL_compressed_texture_s3tc` (desktop-oriented; S3TC is not
  available on most mobile GPUs) **[V]**/**[I]**.
- Frame-rate could not be measured reliably: the automation tab was throttled (0.5 fps reading) — recorded
  as **unmeasurable** rather than guessed.
- Mobile: dedicated code paths (orientation overlay with `phone.gif`, touch handlers, tap/swipe instruction
  cards, `--app-height` fix) **[V]** (code). The Chrome window could not be resized in this session, so mobile
  was not visually verified.

## 8. Principles we extracted (and kept)
1. One verb per scene, taught by the cursor itself (cursor text "Drag/Hold/Click").
2. Narration is the spine; interactions answer it; subtitles always on screen.
3. Music is adaptive — stems layer in as the story progresses, and the user's hand can modulate the mix.
4. A single illustrated world-language carried across DOM and WebGL.
5. Generous waiting: NEXT only appears after participation, with timed fallbacks.

## 9. What we deliberately did *not* take
Content, story, characters, illustration style, palette, typography, scene order, assets, audio, title
treatment. The reference engine (nanogl / nanogl-pbr, GPL-2.0) was studied for architecture only.
