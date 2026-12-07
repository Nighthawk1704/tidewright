// TIDEWRIGHT — original narration script (written for this project).
// Each track is a list of lines; every line becomes one caption cue.
// `say` = optional phonetic spelling sent to TTS (caption keeps `text`).
// `pause` = silence (seconds) inserted AFTER the line.
export const VOICE = 'af_heart'; // Kokoro-82M, Apache-2.0 voice pack
export const SPEED = 0.88; // unhurried, nocturne pacing

export const TRACKS = {
  intro: [
    { text: 'Every night, the sea breathes in… and breathes out.', pause: 0.9 },
    { text: 'But tonight, the moon has forgotten its song, and the water has gone still.', pause: 0.9 },
    { text: 'You are the last apprentice of the tidewright. Let us wake it, together.', say: 'You are the last apprentice of the tide right. Let us wake it, together.', pause: 0.4 },
  ],
  still: [
    { text: 'Listen. Still water remembers every touch.', pause: 0.8 },
    { text: 'Draw across the surface, and let it ring.', pause: 0.3 },
  ],
  still_done: [{ text: 'There. The sea is listening.', pause: 0.2 }],
  lanterns: [
    { text: 'Beneath the surface, the old lanterns are sleeping. Each one keeps a single note.', pause: 0.8 },
    { text: 'Wake them, one by one, and they will remember how to sing.', pause: 0.3 },
  ],
  lanterns_done: [{ text: 'A choir of small lights. Now the moon can hear us.', pause: 0.2 }],
  moon: [
    { text: 'The moon has been resting at the edge of the world.', pause: 0.8 },
    { text: 'Press and hold to lift it. Feel the tide rise to meet it.', pause: 0.3 },
  ],
  moon_done: [{ text: 'The tide is turning.', pause: 0.2 }],
  current: [
    { text: 'Follow the current down, to where the light is made.', pause: 0.8 },
    { text: 'Guide it gently. Everything here is moving toward the morning.', pause: 0.3 },
  ],
  ending: [
    { text: 'The sea is breathing again.', pause: 0.9 },
    { text: 'Every ripple you drew, every lantern you woke, is part of its song now.', pause: 0.9 },
    { text: 'Come back, whenever the water goes still.', pause: 0.2 },
  ],
};
