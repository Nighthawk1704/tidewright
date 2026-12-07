// Generates narration with Kokoro-82M (Apache-2.0) locally — no network API, no cost.
// Usage: node tools/voice/narrate.mjs   (run from tools/voice or project root)
// Output: public/audio/vo/<track>.mp3 + src/content/captions.json (exact cue timings)
import { KokoroTTS } from 'kokoro-js';
import { writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { TRACKS, VOICE, SPEED } from './script.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const outDir = path.join(root, 'public/audio/vo');
const tmpDir = path.join(here, '.tmp');
mkdirSync(outDir, { recursive: true });
mkdirSync(tmpDir, { recursive: true });

const LEAD_IN = 0.25; // seconds of silence before first word

function writeWav(file, samples, sr) {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + samples.length * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  writeFileSync(file, buf);
}

// trim leading/trailing near-silence so cue timings hug the actual speech
function trim(a, sr) {
  const th = 0.008; let s = 0, e = a.length - 1;
  while (s < a.length && Math.abs(a[s]) < th) s++;
  while (e > s && Math.abs(a[e]) < th) e--;
  const pad = Math.round(0.04 * sr);
  return a.subarray(Math.max(0, s - pad), Math.min(a.length, e + pad));
}

const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'fp32', device: 'cpu' });
const captions = {};

for (const [id, lines] of Object.entries(TRACKS)) {
  let sr = 24000; const parts = []; const cues = []; let t = LEAD_IN;
  parts.push(new Float32Array(Math.round(LEAD_IN * sr)));
  for (const line of lines) {
    const out = await tts.generate(line.say ?? line.text, { voice: VOICE, speed: SPEED });
    sr = out.sampling_rate;
    const speech = trim(out.audio, sr);
    const dur = speech.length / sr;
    cues.push({ start: +t.toFixed(3), end: +(t + dur).toFixed(3), text: line.text });
    parts.push(speech, new Float32Array(Math.round(line.pause * sr)));
    t += dur + line.pause;
  }
  const total = parts.reduce((n, p) => n + p.length, 0);
  const all = new Float32Array(total); let o = 0;
  for (const p of parts) { all.set(p, o); o += p.length; }
  // peak-normalise to -1 dBFS before loudness normalisation
  let pk = 0; for (const v of all) pk = Math.max(pk, Math.abs(v));
  const g = 0.89 / (pk || 1); for (let i = 0; i < all.length; i++) all[i] *= g;
  const wav = path.join(tmpDir, `${id}.wav`);
  writeWav(wav, all, sr);
  // EBU R128 loudness normalise (-18 LUFS speech), gentle de-ess shelf, 44.1k mono mp3
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav,
    '-af', 'highpass=f=70,equalizer=f=6500:t=q:w=1.2:g=-2.5,loudnorm=I=-18:TP=-1.5:LRA=7',
    '-ar', '44100', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '96k', path.join(outDir, `${id}.mp3`)]);
  captions[id] = { duration: +(t).toFixed(3), cues };
  console.log(`${id}: ${t.toFixed(2)}s, ${cues.length} cues`);
}

writeFileSync(path.join(root, 'src/content/captions.json'), JSON.stringify({ voice: `Kokoro-82M / ${VOICE}`, tracks: captions }, null, 2));
console.log('captions → src/content/captions.json');
