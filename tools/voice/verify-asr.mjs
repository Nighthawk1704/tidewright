// QA: transcribe generated narration with Whisper (local, transformers.js) and compare to script.
import { pipeline } from '@huggingface/transformers';
import { execFileSync } from 'node:child_process';
import { TRACKS } from './script.mjs';
const asr = await pipeline('automatic-speech-recognition', 'onnx-community/whisper-base.en', { dtype: 'fp32' });
const norm = s => s.toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean);
let worst = 1;
for (const id of Object.keys(TRACKS).filter(k => !process.argv[2] || k === process.argv[2])) {
  const raw = execFileSync('ffmpeg', ['-loglevel','error','-i', `../../public/audio/vo/${id}.mp3`, '-ar','16000','-ac','1','-f','f32le','-']);
  const pcm = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
  const { text } = await asr(pcm, { chunk_length_s: 30 });
  const want = norm(TRACKS[id].map(l => l.text).join(' ')), got = new Set(norm(text));
  const hit = want.filter(w => got.has(w)).length / want.length; worst = Math.min(worst, hit);
  console.log(`${id.padEnd(14)} match ${(hit*100).toFixed(0)}% | "${text.trim()}"`);
}
console.log('worst word-match:', (worst*100).toFixed(0)+'%');
