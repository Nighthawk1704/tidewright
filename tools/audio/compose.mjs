// TIDEWRIGHT — offline score renderer. Pure JS DSP, no samples: everything here is original.
// Renders 4 key-locked, tempo-locked, seamlessly looping stems + a sea ambience bed.
//   stem1 "breath"  — warm detuned pad (always on once the sea wakes)
//   stem2 "glass"   — FM glass-bell arpeggio (scene: lanterns)
//   stem3 "choir"   — formant vowel pad (scene: moon)
//   stem4 "pulse"   — heartbeat sub + bass + brush (scene: hold / current)
// Usage: node tools/audio/compose.mjs  → public/audio/music/*.mp3, public/audio/amb/sea.mp3
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SR = 44100;
const BPM = 64;
const BEAT = 60 / BPM;
const BARS = 16;
const LOOP = BARS * 4 * BEAT; // 60 s
const TAIL = 8; // reverb tail folded back onto the loop start

// deterministic PRNG so renders are reproducible
let seed = 1;
function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
function resetSeed(s) { seed = s; }

const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
// D dorian progression, 4 bars each: Dm9 – Bbmaj7 – Fmaj7/A – Csus2
const CHORDS = [
  [38, 50, 53, 57, 60, 64], // D2 D3 F3 A3 C4 E4
  [34, 46, 50, 53, 57, 62], // Bb1 Bb2 D3 F3 A3 D4
  [33, 45, 48, 53, 57, 64], // A1 A2 C3 F3 A3 E4
  [36, 48, 50, 55, 60, 62], // C2 C3 D3 G3 C4 D4
];
const PENTA = [62, 64, 67, 69, 72, 74, 76, 79, 81]; // D-pentatonic-ish (no F/B) for bells

const N = Math.ceil((LOOP + TAIL) * SR);
const buf = () => [new Float32Array(N), new Float32Array(N)];

// ---------- primitives ----------
function adsr(t, dur, a, d, s, r) {
  if (t < 0) return 0;
  if (t < a) return t / a;
  if (t < a + d) return 1 - (1 - s) * ((t - a) / d);
  if (t < dur) return s;
  if (t < dur + r) return s * (1 - (t - dur) / r);
  return 0;
}
class OnePole { constructor() { this.z = 0; } lp(x, c) { this.z += c * (x - this.z); return this.z; } }
// TPT state-variable filter (stable when modulated)
class SVF {
  constructor() { this.ic1 = 0; this.ic2 = 0; }
  run(x, fc, q) {
    const g = Math.tan(Math.PI * Math.min(fc, SR * 0.45) / SR), k = 1 / q;
    const a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2;
    const v3 = x - this.ic2, v1 = a1 * this.ic1 + a2 * v3, v2 = this.ic2 + a2 * this.ic1 + a3 * v3;
    this.ic1 = 2 * v1 - this.ic1; this.ic2 = 2 * v2 - this.ic2;
    return { lp: v2, bp: v1, hp: x - k * v1 - v2 };
  }
}
// Freeverb-style stereo reverb
function reverb([L, R], { mix = 0.35, room = 0.86, damp = 0.35, pre = 0.02 } = {}) {
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
  const aps = [556, 441, 341, 225];
  const mk = (spread) => ({
    c: combs.map(l => ({ b: new Float32Array(l + spread), i: 0, f: 0 })),
    a: aps.map(l => ({ b: new Float32Array(l + spread), i: 0 })),
  });
  const ch = [mk(0), mk(23)];
  const pd = Math.round(pre * SR);
  const outL = new Float32Array(N), outR = new Float32Array(N);
  for (let n = 0; n < N; n++) {
    const inp = 0.5 * ((L[n - pd] || 0) + (R[n - pd] || 0)) * 0.03;
    for (let c = 0; c < 2; c++) {
      let acc = 0;
      for (const cb of ch[c].c) {
        const y = cb.b[cb.i]; cb.f = y * (1 - damp) + cb.f * damp;
        cb.b[cb.i] = inp + cb.f * room; cb.i = (cb.i + 1) % cb.b.length; acc += y;
      }
      for (const ap of ch[c].a) {
        const bo = ap.b[ap.i]; const y = -acc + bo; ap.b[ap.i] = acc + bo * 0.5; ap.i = (ap.i + 1) % ap.b.length; acc = y;
      }
      (c ? outR : outL)[n] = acc;
    }
  }
  for (let n = 0; n < N; n++) { L[n] = L[n] * (1 - mix) + outL[n] * mix * 3; R[n] = R[n] * (1 - mix) + outR[n] * mix * 3; }
}
function pingpong([L, R], time, fb, mix) {
  // classic ping-pong: L-line feeds R-line, R-line feeds back into L-line
  const d = Math.round(time * SR); const dl = new Float32Array(N), dr = new Float32Array(N);
  for (let n = 0; n < N; n++) {
    const outL = n >= d ? dl[n - d] : 0, outR = n >= d ? dr[n - d] : 0;
    dl[n] = 0.5 * (L[n] + R[n]) + outR * fb; dr[n] = outL;
    L[n] += outL * mix; R[n] += outR * mix;
  }
}
// fold the tail (beyond LOOP) back to the start so the loop is seamless
function fold([L, R]) {
  const l = Math.round(LOOP * SR); const out = [new Float32Array(l), new Float32Array(l)];
  for (let n = 0; n < l; n++) { out[0][n] = L[n]; out[1][n] = R[n]; }
  for (let n = l; n < N; n++) { out[0][n - l] += L[n]; out[1][n - l] += R[n]; }
  return out;
}
function writeWav(file, [L, R]) {
  const n = L.length, b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24);
  b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4);
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4);
  }
  writeFileSync(file, b);
}
const barT = b => b * 4 * BEAT;

// ---------- stem 1: breath pad ----------
function stemBreath() {
  resetSeed(11); const out = buf();
  CHORDS.forEach((chord, ci) => {
    const t0 = barT(ci * 4), dur = barT(4);
    chord.forEach((m, vi) => {
      const voices = 3; const f = mtof(m); const pan = (vi / (chord.length - 1)) * 1.2 - 0.6;
      const filt = new SVF(); const ph = [rnd(), rnd(), rnd()];
      const s0 = Math.floor(t0 * SR), s1 = Math.min(N, Math.floor((t0 + dur + 4) * SR));
      for (let n = s0; n < s1; n++) {
        const t = n / SR - t0;
        const env = adsr(t, dur - 0.5, 2.8, 1.5, 0.85, 4.0);
        if (env <= 0 && t > 1) continue;
        let x = 0;
        for (let v = 0; v < voices; v++) {
          const det = 1 + (v - 1) * 0.0045 + 0.0012 * Math.sin(2 * Math.PI * 0.13 * t + v);
          ph[v] = (ph[v] + f * det / SR) % 1;
          x += (2 * ph[v] - 1) * 0.6 + Math.sin(2 * Math.PI * ph[v]) * 0.6; // saw + sine body
        }
        const cutoff = 380 + 900 * (0.5 + 0.5 * Math.sin(2 * Math.PI * (t / 15) - 1.2)) + (m < 45 ? -150 : 0);
        const y = filt.run(x / voices, cutoff, 0.8).lp * env * (m < 45 ? 0.16 : 0.085);
        out[0][n] += y * (1 - pan) * 0.7; out[1][n] += y * (1 + pan) * 0.7;
      }
    });
  });
  reverb(out, { mix: 0.45, room: 0.9, damp: 0.45 });
  return fold(out);
}

// ---------- stem 2: glass bells ----------
function stemGlass() {
  resetSeed(23); const out = buf();
  const notes = [];
  for (let b = 0; b < BARS; b++) {
    const ci = Math.floor(b / 4);
    for (let s = 0; s < 8; s++) {
      if (rnd() < (s % 2 === 0 ? 0.55 : 0.22)) {
        // prefer chord tones an octave+ up, else pentatonic
        const pool = rnd() < 0.6 ? CHORDS[ci].slice(2).map(m => m + 12) : PENTA;
        notes.push({ t: Math.max(0.006, barT(b) + s * BEAT / 2 + (rnd() - 0.5) * 0.02), m: pool[Math.floor(rnd() * pool.length)], v: 0.5 + rnd() * 0.5 });
      }
    }
  }
  for (const nt of notes) { // onsets ramp from zero so the loop seam never clicks
    const f = mtof(nt.m), pan = rnd() * 1.4 - 0.7; const dec = 2.6 + rnd() * 1.5;
    const s0 = Math.floor(nt.t * SR), s1 = Math.min(N, s0 + Math.floor((dec + 0.2) * SR));
    for (let n = Math.max(0, s0); n < s1; n++) {
      const t = n / SR - nt.t;
      const env = Math.exp(-t * 3 / dec) * Math.min(1, t / 0.002);
      const modI = 2.2 * Math.exp(-t * 6);
      const y = Math.sin(2 * Math.PI * f * t + modI * Math.sin(2 * Math.PI * f * 3.5 * t)) * env * 0.06 * nt.v
        + Math.sin(2 * Math.PI * f * 2.01 * t) * Math.exp(-t * 5) * 0.012 * nt.v;
      out[0][n] += y * (1 - pan); out[1][n] += y * (1 + pan);
    }
  }
  pingpong(out, BEAT * 0.75, 0.42, 0.35);
  reverb(out, { mix: 0.5, room: 0.88, damp: 0.25 });
  return fold(out);
}

// ---------- stem 3: formant choir ----------
function stemChoir() {
  resetSeed(37); const out = buf();
  const VOWELS = { a: [800, 1150, 2900], o: [450, 800, 2830], u: [325, 700, 2530], e: [400, 1600, 2700] };
  const seq = ['o', 'a', 'u', 'e'];
  CHORDS.forEach((chord, ci) => {
    const t0 = barT(ci * 4), dur = barT(4);
    const tones = chord.slice(2, 6); // upper voices
    tones.forEach((m, vi) => {
      const f = mtof(m), pan = (vi - 1.5) * 0.35;
      const fm = [new SVF(), new SVF(), new SVF()]; let ph = rnd(), ph2 = rnd();
      const vA = VOWELS[seq[ci]], vB = VOWELS[seq[(ci + 1) % 4]];
      const s0 = Math.floor(t0 * SR), s1 = Math.min(N, Math.floor((t0 + dur + 4) * SR));
      for (let n = s0; n < s1; n++) {
        const t = n / SR - t0; const env = adsr(t, dur - 0.8, 3.5, 1, 0.9, 3.5);
        if (env <= 0 && t > 1) continue;
        const vib = 1 + 0.004 * Math.sin(2 * Math.PI * 5.1 * t + vi) * Math.min(1, t / 3);
        ph = (ph + f * vib / SR) % 1; ph2 = (ph2 + f * 1.003 * vib / SR) % 1;
        const src = (ph < 0.18 ? 1 : -0.22) + (ph2 < 0.18 ? 1 : -0.22); // narrow pulses = glottal-ish
        const k = Math.min(1, t / dur);
        let y = 0;
        for (let i = 0; i < 3; i++) {
          const fc = vA[i] + (vB[i] - vA[i]) * k * 0.5;
          y += fm[i].run(src, fc, 7 + i * 3).bp * [1, 0.5, 0.18][i];
        }
        y *= env * 0.05;
        out[0][n] += y * (1 - pan); out[1][n] += y * (1 + pan);
      }
    });
  });
  reverb(out, { mix: 0.55, room: 0.92, damp: 0.5, pre: 0.04 });
  return fold(out);
}

// ---------- stem 4: pulse ----------
function stemPulse() {
  resetSeed(41); const out = buf();
  const kick = (t0, v) => {
    const s0 = Math.floor(t0 * SR); for (let n = s0; n < Math.min(N, s0 + SR * 0.9); n++) {
      const t = n / SR - t0; const f = 42 + 60 * Math.exp(-t * 28);
      const y = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 5.5) * 0.42 * v; out[0][n] += y; out[1][n] += y;
    }
  };
  const brush = (t0, v, pan) => {
    const s0 = Math.floor(t0 * SR); const f = new SVF(); for (let n = s0; n < Math.min(N, s0 + SR * 0.35); n++) {
      const t = n / SR - t0; const y = f.run(rnd() * 2 - 1, 7000, 0.7).hp * Math.exp(-t * 18) * Math.min(1, t / 0.002) * 0.05 * v;
      out[0][n] += y * (1 - pan); out[1][n] += y * (1 + pan);
    }
  };
  for (let b = 0; b < BARS; b++) {
    // heartbeat: lub-dub on beat 1, soft on beat 3
    kick(barT(b) + 0.004, 1); kick(barT(b) + BEAT * 0.38, 0.55); kick(barT(b) + BEAT * 2, 0.6);
    for (let s = 0; s < 8; s++) brush(barT(b) + s * BEAT / 2 + 0.01 * rnd(), s % 2 ? 0.55 : 1, s % 2 ? 0.4 : -0.4);
    // bass: root on 1, fifth on beat 3 (sub-octave sine + soft saw)
    const root = CHORDS[Math.floor(b / 4)][0];
    for (const [beat, m, len] of [[0, root, 1.6], [2, root + 7, 0.9], [3.25, root + 12, 0.5]]) {
      const t0 = barT(b) + beat * BEAT, f = mtof(m); const lp = new OnePole(); let ph = 0;
      const s0 = Math.floor(t0 * SR); for (let n = s0; n < Math.min(N, s0 + Math.floor((len * BEAT + 0.4) * SR)); n++) {
        const t = n / SR - t0; ph = (ph + f / SR) % 1; const env = adsr(t, len * BEAT, 0.01, 0.2, 0.7, 0.3);
        const y = lp.lp(Math.sin(2 * Math.PI * ph) + 0.25 * (2 * ph - 1), 0.08) * env * 0.22; out[0][n] += y; out[1][n] += y;
      }
    }
  }
  reverb(out, { mix: 0.18, room: 0.75, damp: 0.6 });
  return fold(out);
}

// ---------- ambience: the sea ----------
function sea() {
  resetSeed(59); const out = buf(); const fl = [new SVF(), new SVF()], fh = [new SVF(), new SVF()];
  let brown = [0, 0];
  for (let n = 0; n < N; n++) {
    const t = n / SR;
    // overlapping wave swells (periods divide the 60 s loop → seamless)
    const sw = 0.5 + 0.5 * Math.sin(2 * Math.PI * t / 7.5) * Math.sin(2 * Math.PI * t / 12 + 1)
      + 0.25 * Math.max(0, Math.sin(2 * Math.PI * t / 10 + 2)) ** 4;
    for (let c = 0; c < 2; c++) {
      const w = rnd() * 2 - 1; brown[c] = (brown[c] + 0.02 * w) / 1.02;
      const body = fl[c].run(brown[c] * 6, 300 + 500 * sw, 0.6).lp;
      const foam = fh[c].run(w, 2500 + 2000 * sw, 0.5).bp * Math.pow(Math.max(0, sw - 0.45), 2) * 0.9;
      out[c][Math.min(n + (c ? 331 : 0), N - 1)] += (body * 0.35 + foam * 0.25) * (0.55 + 0.45 * sw);
    }
  }
  return fold(out);
}

// ---------- render ----------
const tmp = path.join(root, 'tools/audio/.tmp'); mkdirSync(tmp, { recursive: true });
mkdirSync(path.join(root, 'public/audio/music'), { recursive: true });
mkdirSync(path.join(root, 'public/audio/amb'), { recursive: true });
const jobs = [
  ['music/stem1-breath', stemBreath, -20], ['music/stem2-glass', stemGlass, -23],
  ['music/stem3-choir', stemChoir, -22], ['music/stem4-pulse', stemPulse, -21], ['amb/sea', sea, -26],
];
for (const [name, fn, lufs] of jobs) {
  const t = Date.now(); const st = fn();
  const wav = path.join(tmp, path.basename(name) + '.wav'); writeWav(wav, st);
  // static gain only (dynamic loudnorm would break the loop seam): measure, then offset to target
  const log = (() => { try { return execFileSync('sh', ['-c', `ffmpeg -hide_banner -nostats -i "${wav}" -af ebur128 -f null - 2>&1`]).toString(); } catch (e) { return String(e.stdout); } })();
  const I = parseFloat(log.match(/I:\s+(-?[\d.]+) LUFS/g).pop().split(/\s+/)[1]);
  const gainDb = (lufs - I).toFixed(2);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-af', `volume=${gainDb}dB`,
    '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', name.startsWith('amb') ? '96k' : '128k', path.join(root, 'public/audio', name + '.mp3')]);
  const seam = Math.abs(st[0][st[0].length - 1] - st[0][0]);
  console.log(`${name}: gain ${gainDb}dB, wav seam ${seam.toFixed(4)}, ${(st[0].length / SR).toFixed(2)}s rendered in ${((Date.now() - t) / 1000).toFixed(1)}s`);
}
rmSync(tmp, { recursive: true, force: true });
writeFileSync(path.join(root, 'src/content/score.json'), JSON.stringify({ bpm: BPM, loopSeconds: LOOP, key: 'D dorian', stems: ['breath', 'glass', 'choir', 'pulse'] }, null, 2));
