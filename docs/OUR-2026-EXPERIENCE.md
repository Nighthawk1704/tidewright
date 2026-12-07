# TIDEWRIGHT — a nocturne in five tides

> *Every night, the sea breathes in… and breathes out. But tonight, the moon has forgotten its song,
> and the water has gone still.*

## 1. Concept
You are the last apprentice of the tidewright, the keeper who makes the tides. The sea has stopped breathing.
Over five tides you wake it with your own hands: you draw on still water, wake a choir of lanterns, lift the
moon, follow the current down to where light is made, and surface into the first dawn.

The whole piece is **one continuous world and one continuous piece of music**. Nothing loads between scenes.
Everything you touch changes the picture, the sound and the story at the same time.

**What we kept from the 2019 reference, as principles only:** narration as the spine, one gesture per scene
taught by the cursor, adaptive layered music, and patient pacing.
**What is new:** a real-time water simulation as the primary interface, a score you conduct with your hand,
a sound world synthesised live and always in key, a personal ending made from your own session data,
replay and rail navigation, full keyboard and caption accessibility, and zero image, model or video assets.

## 2. Audience & goals
- **Audience**: people who open a link on a quiet evening (desktop with headphones, or a phone in bed),
  creative-industry peers, and anyone who enjoys interactive fiction. 4–6 minutes.
- **Goals**: (1) feel different from a website within 3 seconds; (2) make every action audibly and visibly
  matter; (3) leave a calm, memorable afterglow, with a personal stats card worth screenshotting;
  (4) be fully completable by keyboard, touch, or mouse, and with sound off.

## 3. Visual direction
- **Language**: nocturne luminism. Deep ink-blue darkness, a few precious light sources (moon, lanterns,
  plankton, dawn), and light carried by water. Film grain and a soft vignette give it a photographic surface.
  No illustration, no stock imagery, no gradient wallpaper.
- **Palette**: Abyss `#070b14` · Tide ink `#0f1b2d` · Moon bone `#f1e8d6` · Lantern ember `#ffb35c` ·
  Sea-glass `#5fd3c0` (bioluminescence) · Dawn coral `#ff8a6b`, with dawn sky `#f4c3a4 → #6f93b8`.
  Strict rule: cool light comes from the sea, warm light from human things (lanterns, dawn).
- **Typography**: *Fraunces Variable* (SOFT 100, WONK 1, optical size 144) for the voice of the story, with
  italic for the "breath" word in each title (*water*, *choir*, *moon*, *is made*). *IBM Plex Mono* in wide
  tracked caps for instruments: numerals, hints and controls. Captions are set in light italic serif with a
  word-by-word breath reveal.
- **Composition**: horizon at ~45–58 % of height and always level, except when banking in the current.
  Chapter cards sit top-left like a book's chapter opener; captions sit bottom-centre; controls are kept to
  the corners.

## 4. Story & narration (original script)
| Tide | Narration | Answer when completed |
|---|---|---|
| Prologue | "Every night, the sea breathes in… and breathes out." / "But tonight, the moon has forgotten its song, and the water has gone still." / "You are the last apprentice of the tidewright. Let us wake it, together." | — |
| I · The Still Water | "Listen. Still water remembers every touch." / "Draw across the surface, and let it ring." | "There. The sea is listening." |
| II · The Lantern Choir | "Beneath the surface, the old lanterns are sleeping. Each one keeps a single note." / "Wake them, one by one, and they will remember how to sing." | "A choir of small lights. Now the moon can hear us." |
| III · The Moon's Pull | "The moon has been resting at the edge of the world." / "Press and hold to lift it. Feel the tide rise to meet it." | "The tide is turning." |
| IV · The Night Current | "Follow the current down, to where the light is made." / "Guide it gently. Everything here is moving toward the morning." | — |
| V · The Tide Returns | "The sea is breathing again." / "Every ripple you drew, every lantern you woke, is part of its song now." / "Come back, whenever the water goes still." | — |

Voice: Kokoro-82M `af_heart` at 0.88× speed, close and unhurried, with 0.8–0.9 s breaths between lines.

## 5. Scene by scene
**0 · Threshold (hook).** A dark screen with one horizon line. The wordmark TIDEWRIGHT is set wide in Fraunces.
A breathing ring waits: "Hold to breathe". Holding fills the ring (this is also the audio-unlock gesture). On
release, the interface dissolves into the world.
**Prologue (introduction).** The ink veil drains away to reveal stars and a moon resting on a black mirror of a sea.
The camera rises over 14 s while the sea bed and a faint pad come in, and the narrator sets the stakes.
**I · Still water (main visual / first participation).** Dragging creates real wave-equation ripples that glow
sea-glass teal along their crests and break up the moon's path. Each drop rings a pentatonic chime whose pitch
follows your hand, left to right. As your energy accumulates, the whole sea starts to swell and the pad opens up.
**II · The lantern choir (interactive exploration).** Seven paper lanterns rise out of the water. Hovering warms one;
clicking ignites it, with a bell, a choral swell, a column of reflected light and a ripple at its base. Each lantern
adds a voice to the glass-bell layer of the score until the choir is complete.
**III · The moon's pull (key interactive moment).** Press and hold anywhere. The moon rises, the camera tilts to
follow, the tide lifts and the waves grow, and a heartbeat enters the music. Let go and everything ebbs back.
This is the emotional peak.
**IV · The night current (major visual transition).** An ink-tide veil and a downward whoosh take you under; the
music becomes muffled through a 640 Hz low-pass. You steer through streams of plankton and stretching light-threads;
holding makes you dive faster (chromatic fringing, a stronger pulse). A warm glow grows ahead: the morning.
**V · The tide returns (resolution and ending).** You surface into dawn. The sky warms over 9 s, the lanterns drift
up into the morning, a dawn chord blooms, and the narrator closes. A card then shows *your* tide: ripples drawn,
lanterns woken, seconds you held the moon, fathoms swum. "Breathe again" replays.

## 6. User journey & controls
Average 4–6 min. Each tide auto-advances 3.2 s after its answer line, or immediately on **Continue**. After 40 s
without completion a quiet "Skip this tide" appears. The rail (I–V) jumps to any tide already reached. The
persistent controls are mute, volume, CC and transcript, with keys M / C / T and Space / Enter / arrows.

## 7. Interaction specification
See `interactive-experience/INTERACTION-MAP.md` (Part B) for the full table of 17 verified interactions.

## 8. Animation direction
Motion behaves like water: long exponential settles, no bounces, nothing snaps. See
`interactive-experience/ANIMATION-SPECIFICATION.md`.

## 9. Audio direction
D dorian, 64 BPM, four stems (breath, glass, choir, pulse) whose levels follow the story and your hand, plus
live in-key interaction sounds, a sea bed, an underwater filter and ducking under the voice. See
`interactive-experience/AUDIO-SPECIFICATION.md`.

## 10. Technical approach
Vite 8 + Three.js r187 (WebGL 2, custom GLSL) + GSAP 3.15 + native Web Audio. The world is one persistent scene
whose uniforms are tweened by chapter modules under a Director state machine. Assets are generated locally (TTS
and DSP). See `interactive-experience/IMPLEMENTATION-ARCHITECTURE.md`.

## 11. Asset requirements
5.1 MB of audio (generated) and ~280 KB of OFL fonts. No images, models, textures or video, so the visuals are
resolution-independent and cost nothing to download.

## 12. Mobile experience
This is not a shrunk desktop. The portrait camera widens its vertical FOV (up to 82°) to keep the horizon
composed. Touch hints say "Tap / Touch and hold / Steer". Hit-spheres around lanterns are larger than the
visuals. The custom cursor is off, and the HUD collapses to centred sound/CC/transcript with the volume slider
hidden (hardware volume is used instead). Continue sits centred above the controls. The low tier uses a
160² ripple sim, a 200² sea mesh, fewer particles and a DPR ≤ 1.25. Audio resumes on `pointerup`/`touchend`.
Lantern ignition triggers a 12 ms haptic tick where supported.

## 13. Accessibility
Every tide can be completed with the keyboard (Space acts, arrows steer) and every interaction has an
equivalent. Captions are on by default. There is a full transcript dialog, `aria-live` captions and chapter
cards, a labelled rail with `aria-current`, a mute toggle with `aria-pressed`, visible focus rings, and
prefers-reduced-motion support (cuts instead of camera moves, no shake or parallax). A WebGL-2 fallback opens
the transcript. The story still reads with sound off, because captions run on a wall clock when muted or
blocked.

## 14. Performance strategy
Three.js is lazy-loaded behind the threshold (FCP 272 ms). Only the opening audio (2 MB) is preloaded and the
rest streams during the prologue. There are no textures or models. A one-way adaptive DPR steps down below
45 fps and disables bloom below 30 fps. Bloom runs at half resolution, and the sea mesh is radially densified
so detail sits near the camera. The ripple sim is skipped while underwater.
