// Central audio system. Every sound in the piece goes through here — no component
// creates its own AudioContext or plays media directly.
//
//   sources ─► [music bus ─► underwater lowpass] ─┐
//              [ambience bus] ─────────────────────┤
//              [voice bus] ────────────────────────┼─► master ─► glue compressor ─► out
//              [sfx bus ─► shared reverb send] ────┘                └► analyser (visual reactivity)
//
// - Narration is single-channel: starting a line stops the previous one (no overlap, ever).
// - Music is 4 key-locked stems started sample-synchronously; scenes set stem *levels*.
// - Music & ambience duck under narration.
// - Context is created early (suspended) so assets decode before the user gesture; it is
//   resumed only inside the gesture. Suspension/interruption (iOS, tab hidden) is recovered.
import captions from '../content/captions.json';
import { store } from '../core/storage.js';

const MUSIC = ['breath', 'glass', 'choir', 'pulse'];
const FILES = {
  'stem:breath': 'audio/music/stem1-breath.mp3',
  'stem:glass': 'audio/music/stem2-glass.mp3',
  'stem:choir': 'audio/music/stem3-choir.mp3',
  'stem:pulse': 'audio/music/stem4-pulse.mp3',
  'amb:sea': 'audio/amb/sea.mp3',
};
for (const id of Object.keys(captions.tracks)) FILES[`vo:${id}`] = `audio/vo/${id}.mp3`;

// D dorian pentatonic-ish set shared with the score (keeps interaction sounds in key)
const SCALE = [62, 64, 67, 69, 72, 74, 76, 79, 81, 84];
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.buffers = new Map();
    this.pending = new Map();
    this.listeners = {};
    this.unlocked = false;
    this.muted = store.get('tw:muted') === '1';
    this.volume = parseFloat(store.get('tw:volume', '0.85'));
    this.stemGains = {};
    this.stemTargets = { breath: 0, glass: 0, choir: 0, pulse: 0 };
    this.voice = null; // { src, gain, id, startedAt, cues, resolve }
    this.cueIndex = -1;
    this.level = 0;
    this._duck = 1;
  }

  on(evt, fn) { (this.listeners[evt] ||= new Set()).add(fn); return () => this.listeners[evt].delete(fn); }
  emit(evt, data) { this.listeners[evt]?.forEach(fn => fn(data)); }

  // ---------- setup ----------
  init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.disabled = true; return; }
    this.ctx = new AC({ latencyHint: 'interactive' });
    const c = this.ctx;
    this.out = c.createDynamicsCompressor();
    this.out.threshold.value = -14; this.out.knee.value = 12; this.out.ratio.value = 2.5;
    this.out.attack.value = 0.02; this.out.release.value = 0.35;
    this.master = c.createGain(); this.master.gain.value = 0;
    this.analyser = c.createAnalyser(); this.analyser.fftSize = 512; this.analyser.smoothingTimeConstant = 0.82;
    this.master.connect(this.out); this.out.connect(c.destination); this.out.connect(this.analyser);
    this._fft = new Uint8Array(this.analyser.frequencyBinCount);

    this.musicBus = c.createGain(); this.musicBus.gain.value = 0.9;
    this.musicFilter = c.createBiquadFilter(); this.musicFilter.type = 'lowpass'; this.musicFilter.frequency.value = 20000; this.musicFilter.Q.value = 0.5;
    this.musicBus.connect(this.musicFilter).connect(this.master);
    this.ambBus = c.createGain(); this.ambBus.gain.value = 0; this.ambBus.connect(this.musicFilter);
    this.voiceBus = c.createGain(); this.voiceBus.gain.value = 1.0; this.voiceBus.connect(this.master);
    this.sfxBus = c.createGain(); this.sfxBus.gain.value = 0.8; this.sfxBus.connect(this.master);
    this.reverb = c.createConvolver(); this.reverb.buffer = this._impulse(3.2, 2.6);
    this.reverbSend = c.createGain(); this.reverbSend.gain.value = 0.55;
    this.sfxBus.connect(this.reverbSend).connect(this.reverb).connect(this.master);

    c.onstatechange = () => this.emit('state', c.state);
    // Tab hidden → suspend the whole graph (narration clock pauses too, so captions stay in sync).
    document.addEventListener('visibilitychange', () => {
      if (!this.unlocked) return;
      if (document.hidden) c.suspend(); else this.resume();
    });
    // Playback recovery: any later gesture revives an interrupted/suspended context (iOS calls, Bluetooth swaps)
    const revive = () => { if (this.unlocked && c.state !== 'running' && !document.hidden) this.resume(); };
    // (touch: pointerdown is not a user activation in WebKit, pointerup/touchend are)
    for (const ev of ['pointerdown', 'pointerup', 'touchend', 'keydown']) window.addEventListener(ev, revive, { passive: true });
  }

  _impulse(seconds, decay) {
    const c = this.ctx, len = Math.floor(c.sampleRate * seconds), b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay) * (i < 200 ? i / 200 : 1);
    }
    return b;
  }

  // ---------- loading ----------
  load(keys, onProgress) {
    if (this.disabled) return Promise.resolve();
    let done = 0;
    return Promise.all(keys.map(k => this._load(k).then(() => onProgress?.(++done / keys.length))));
  }
  _load(key) {
    if (this.buffers.has(key)) return Promise.resolve(this.buffers.get(key));
    if (this.pending.has(key)) return this.pending.get(key);
    const p = fetch(FILES[key])
      .then(r => { if (!r.ok) throw new Error(`${key}: HTTP ${r.status}`); return r.arrayBuffer(); })
      .then(ab => new Promise((res, rej) => this.ctx.decodeAudioData(ab, res, rej)))
      .then(buf => { this.buffers.set(key, buf); return buf; })
      .catch(err => { console.warn('[audio] failed to load', key, err); this.pending.delete(key); return null; });
    this.pending.set(key, p);
    return p;
  }
  loadAll(onProgress) { return this.load(Object.keys(FILES), onProgress); }

  // ---------- unlock (must be called inside a user gesture) ----------
  async unlock() {
    if (this.disabled || this.unlocked) return;
    this.unlocked = true;
    await this.resume();
    this._applyMaster(1.2);
  }
  async resume() { try { await this.ctx.resume(); } catch { /* recovered on next gesture */ } }

  // ---------- music ----------
  async startScore() {
    if (this.disabled || this.scoreStarted) return;
    this.scoreStarted = true;
    const bufs = await Promise.all([...MUSIC.map(m => this._load(`stem:${m}`)), this._load('amb:sea')]);
    const c = this.ctx, t = c.currentTime + 0.12; // one shared start time = sample-locked stems
    MUSIC.forEach((name, i) => {
      const g = c.createGain(); g.gain.value = 0; g.connect(this.musicBus);
      if (bufs[i]) { const s = c.createBufferSource(); s.buffer = bufs[i]; s.loop = true; s.connect(g); s.start(t); }
      this.stemGains[name] = g;
      g.gain.setTargetAtTime(this.stemTargets[name] * this._duck, t, 1.5);
    });
    if (bufs[4]) { const s = c.createBufferSource(); s.buffer = bufs[4]; s.loop = true; s.connect(this.ambBus); s.start(t); }
  }
  /** levels: { breath, glass, choir, pulse } in 0..1; tc = time constant (s) */
  setStems(levels, tc = 1.6) {
    this._lastTc ||= {};
    for (const [k, v] of Object.entries(levels)) {
      // skip redundant automation (chapters call this per-frame)
      if (Math.abs(this.stemTargets[k] - v) < 0.004 && this._lastTc[k] === tc) continue;
      this.stemTargets[k] = v; this._lastTc[k] = tc;
      if (this.ctx) this.stemGains[k]?.gain.setTargetAtTime(v * this._duckFor(k), this.ctx.currentTime, tc);
    }
  }
  _duckFor(k) { return k === 'pulse' ? Math.max(this._duck, 0.8) : this._duck; }
  setAmbience(v, tc = 2) { this.ambTarget = v; this.ambBus?.gain.setTargetAtTime(v * (0.5 + 0.5 * this._duck), this.ctx.currentTime, tc); }
  underwater(on) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.musicFilter.frequency.cancelScheduledValues(t);
    this.musicFilter.frequency.setValueAtTime(this.musicFilter.frequency.value, t);
    this.musicFilter.frequency.exponentialRampToValueAtTime(on ? 640 : 20000, t + (on ? 1.4 : 2.2));
    this.musicFilter.Q.setTargetAtTime(on ? 4 : 0.5, t, 0.5);
  }
  _setDuck(d, tc) {
    this._duck = d;
    if (!this.ctx) return;
    for (const k of MUSIC) this.stemGains[k]?.gain.setTargetAtTime(this.stemTargets[k] * this._duckFor(k), this.ctx.currentTime, tc);
    if (this.ambTarget != null) this.ambBus.gain.setTargetAtTime(this.ambTarget * (0.5 + 0.5 * d), this.ctx.currentTime, tc);
  }

  // ---------- narration (single channel, captioned) ----------
  /** Plays a narration track; resolves when it ends naturally (or immediately if interrupted). */
  async narrate(id) {
    this.stopNarration();
    const meta = captions.tracks[id];
    const token = (this._voiceToken = Symbol(id));
    const buf = this.disabled ? null : await this._load(`vo:${id}`);
    if (token !== this._voiceToken) return false; // superseded while loading
    if (!buf || !this.unlocked) return this._silentNarration(id, meta, token); // still show captions
    const c = this.ctx, g = c.createGain(), s = c.createBufferSource();
    s.buffer = buf; s.connect(g).connect(this.voiceBus);
    const startAt = c.currentTime + 0.05;
    s.start(startAt);
    this._setDuck(0.45, 0.4);
    return new Promise(resolve => {
      this.voice = { src: s, gain: g, id, startedAt: startAt, cues: meta.cues, resolve, token };
      this.cueIndex = -1;
      s.onended = () => {
        if (this.voice?.token !== token) return;
        this._endVoice(true);
      };
    });
  }
  // Muted/no-audio fallback: captions still advance on a wall clock.
  _silentNarration(id, meta, token) {
    return new Promise(resolve => {
      const t0 = performance.now();
      this.voice = { silent: true, id, t0, cues: meta.cues, resolve, token, duration: meta.duration };
      this.cueIndex = -1;
    });
  }
  stopNarration() {
    if (!this.voice) return;
    const v = this.voice; this.voice = null;
    if (v.src) {
      try { v.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08); v.src.stop(this.ctx.currentTime + 0.4); } catch { /* already stopped */ }
    }
    this.emit('cue', null);
    this._setDuck(1, 1.2);
    v.resolve(false);
  }
  _endVoice(natural) {
    const v = this.voice; if (!v) return;
    this.voice = null; this.emit('cue', null); this._setDuck(1, 1.6); v.resolve(natural);
  }
  get speaking() { return !!this.voice; }

  // ---------- per-frame ----------
  update() {
    const v = this.voice;
    if (v) {
      const t = v.silent ? (performance.now() - v.t0) / 1000 : this.ctx.currentTime - v.startedAt;
      let idx = -1;
      for (let i = 0; i < v.cues.length; i++) if (t >= v.cues[i].start - 0.05) idx = i;
      const cur = idx >= 0 && t <= v.cues[idx].end + 0.6 ? idx : -1;
      if (cur !== this.cueIndex) { this.cueIndex = cur; this.emit('cue', cur >= 0 ? { ...v.cues[cur], track: v.id } : null); }
      if (v.silent && t > v.duration + 0.3) this._endVoice(true);
    }
    if (this.analyser && this.unlocked) {
      this.analyser.getByteFrequencyData(this._fft);
      let lo = 0, all = 0; const n = this._fft.length;
      for (let i = 0; i < n; i++) { all += this._fft[i]; if (i < 12) lo += this._fft[i]; }
      const target = Math.min(1, all / n / 90);
      this.level += (target - this.level) * 0.15;
      this.low = Math.min(1, lo / 12 / 200);
    }
  }

  // ---------- master / user controls ----------
  _applyMaster(tc = 0.15) {
    if (!this.ctx) return;
    const v = this.unlocked && !this.muted ? this.volume : 0;
    this.master.gain.setTargetAtTime(v, this.ctx.currentTime, tc * 0.3);
  }
  setMuted(m) { this.muted = m; store.set('tw:muted', m ? '1' : '0'); this._applyMaster(); this.emit('mute', m); }
  toggleMute() { this.setMuted(!this.muted); }
  setVolume(v) { this.volume = v; store.set('tw:volume', v); if (v > 0 && this.muted) this.setMuted(false); this._applyMaster(); }

  // ---------- synthesised interaction sounds (always in key) ----------
  _ready() { return this.ctx && this.unlocked && this.ctx.state === 'running'; }
  _voiceOsc({ freq, type = 'sine', at, attack = 0.005, decay = 1.5, gain = 0.2, pan = 0, detune = 0, send = 1, filter }) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner();
    o.type = type; o.frequency.value = freq; o.detune.value = detune;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    p.pan.value = Math.max(-1, Math.min(1, pan));
    let node = o;
    if (filter) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter; node.connect(f); node = f; }
    node.connect(g).connect(p).connect(send ? this.sfxBus : this.master);
    o.start(at); o.stop(at + attack + decay + 0.05);
  }
  /** water chime — x in -1..1 picks the pitch, strength 0..1 */
  ripple(x, strength = 0.6) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    if (now - (this._lastRipple || 0) < 0.09) return; // rate-limit while dragging
    this._lastRipple = now;
    const idx = Math.max(0, Math.min(SCALE.length - 1, Math.round((x * 0.5 + 0.5) * (SCALE.length - 1))));
    const f = mtof(SCALE[idx]);
    const g = 0.05 + 0.09 * strength;
    this._voiceOsc({ freq: f, at: now, decay: 2.2, gain: g, pan: x * 0.7 });
    this._voiceOsc({ freq: f * 2.76, at: now, decay: 0.5, gain: g * 0.25, pan: x * 0.7 }); // glassy partial
    this._voiceOsc({ freq: f * 0.5, type: 'triangle', at: now, attack: 0.03, decay: 1.4, gain: g * 0.35, pan: x * 0.5, filter: 900 });
  }
  /** lantern ignition — index picks a chord tone; returns nothing */
  lantern(i, pan = 0) {
    if (!this._ready()) return;
    const tones = [57, 62, 64, 65, 69, 72, 74, 76]; // A3 D4 E4 F4 A4 C5 D5 E5 — Dm9 colours
    const f = mtof(tones[i % tones.length]), now = this.ctx.currentTime;
    // soft "breath" swell + bell strike + a held choral fifth
    this._voiceOsc({ freq: f, at: now, attack: 0.004, decay: 3.2, gain: 0.12, pan });
    this._voiceOsc({ freq: f * 3.01, at: now, decay: 0.9, gain: 0.03, pan });
    for (const [mul, det] of [[1, -6], [1.5, 5], [2, 3]]) this._voiceOsc({ freq: f * mul, type: 'sawtooth', at: now, attack: 0.9, decay: 3.4, gain: 0.018, pan, detune: det, filter: 1200 });
    navigator.vibrate?.(12);
  }
  hover() { if (this._ready()) this._voiceOsc({ freq: 1568, at: this.ctx.currentTime, decay: 0.25, gain: 0.018, send: 1 }); }
  click() {
    if (!this._ready()) return; const t = this.ctx.currentTime;
    this._voiceOsc({ freq: 784, at: t, decay: 0.5, gain: 0.05 }); this._voiceOsc({ freq: 1175, at: t + 0.06, decay: 0.6, gain: 0.035 });
  }
  /** continuous swell used while holding the moon; level 0..1 */
  swell(level) {
    if (!this._ready()) return;
    const c = this.ctx;
    if (!this._swell) {
      const n = c.createBufferSource(); const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      n.buffer = b; n.loop = true;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.value = 200;
      const sub = c.createOscillator(); sub.frequency.value = mtof(38); const subG = c.createGain(); subG.gain.value = 0;
      const g = c.createGain(); g.gain.value = 0;
      n.connect(f).connect(g).connect(this.sfxBus); sub.connect(subG).connect(this.master);
      n.start(); sub.start();
      this._swell = { f, g, subG };
    }
    if (Math.abs((this._swellLevel ?? -1) - level) < 0.01) return;
    this._swellLevel = level;
    const t = c.currentTime;
    this._swell.g.gain.setTargetAtTime(level * 0.22, t, 0.12);
    this._swell.f.frequency.setTargetAtTime(160 + level * 1600, t, 0.2);
    this._swell.subG.gain.setTargetAtTime(level * 0.16, t, 0.2);
  }
  /** one-shot whoosh used by dive/surface transitions */
  whoosh(up = false) {
    if (!this._ready()) return;
    const c = this.ctx, t = c.currentTime, n = c.createBufferSource(), b = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    n.buffer = b; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(up ? 300 : 2400, t); f.frequency.exponentialRampToValueAtTime(up ? 3000 : 220, t + 2.2);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.28, t + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
    n.connect(f).connect(g).connect(this.sfxBus); n.start(t); n.stop(t + 3);
  }
  /** dawn chord at the ending */
  dawn() {
    if (!this._ready()) return; const t = this.ctx.currentTime;
    [50, 57, 62, 66, 69, 74].forEach((m, i) => this._voiceOsc({ freq: mtof(m), type: i < 2 ? 'triangle' : 'sine', at: t + i * 0.18, attack: 1.2, decay: 6, gain: 0.05, pan: (i / 5) * 1.2 - 0.6, filter: 2400 }));
  }
}

export const audio = new AudioEngine();
