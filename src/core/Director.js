import { gsap } from 'gsap';
import { CHAPTERS } from '../content/story.js';
import { CHAPTER_IMPL } from '../chapters/chapters.js';

const SKIP_AFTER = 40; // s without completing → offer a skip (accessibility & impatience)
const AUTO_ADVANCE = 3.2; // s after completion narration before moving on by itself

/**
 * Scene state machine.  prologue → I → II → III → IV → V(ending) → replay
 * Owns transitions (camera + ink-veil + audio), narration sequencing, completion,
 * skip/continue affordances and rail navigation.
 */
export class Director {
  constructor({ world, audio, ui, input, reducedMotion }) {
    Object.assign(this, { world, audio, ui, input, reducedMotion });
    this.index = -1; this.unlocked = -1; this.busy = false;
    this.stats = this._freshStats();
    this._cleanups = [];
    this.ctx = {
      world, audio, ui, input, reducedMotion, stats: this.stats,
      track: (...fns) => this._cleanups.push(...fns),
      done: () => this._complete(),
    };
    ui.onNavigate = (i) => this.go(i, { jump: true });
    ui.el.cont.addEventListener('click', () => { audio.click(); this.next(); });
    document.getElementById('replay').addEventListener('click', () => { audio.click(); this.replay(); });
  }
  /** per-frame: drive the active chapter (skipped mid-transition) */
  update(dt) {
    if (this.index < 0 || this.busy) return;
    this.chapter?.update(this.ctx, dt);
  }
  _freshStats() { return { ripples: 0, lanterns: 0, held: 0, depth: 0, started: performance.now() }; }
  get chapter() { return CHAPTER_IMPL[CHAPTERS[this.index]?.id]; }

  // ---------- prologue ----------
  async prologue() {
    const { world, audio, ui } = this;
    world.params.moonElev = 0.0; world.u.uMoonGlow.value = 0.2; world.u.uWaveAmp.value = 0;
    world.rig.pos.set(0, 0.9, 12); world.rig.look.set(0, 0.6, -60); world.camera.position.set(0, 0.6, 14);
    gsap.to(world.final.uniforms.uVeil, { value: 0, duration: this.reducedMotion ? 0.5 : 4.5, ease: 'power2.inOut' });
    gsap.to(world.u.uMoonGlow, { value: 0.4, duration: 8 });
    gsap.to(world.rig.pos, { y: 2.2, z: 9, duration: this.reducedMotion ? 0.01 : 14, ease: 'sine.inOut' });
    audio.setAmbience(0.55, 3);
    audio.setStems({ breath: 0.18 }, 4);
    ui.showHud();
    this.input.enabled = true;
    // the prologue is listen-only, but you may skip it
    ui.setRail(-1, -1);
    const skipT = setTimeout(() => ui.showContinue('Skip prologue', true), 4000);
    this._prologueSkip = () => { clearTimeout(skipT); };
    await audio.narrate('intro');
    clearTimeout(skipT);
    if (this.index === -1) this.go(0);
  }

  // ---------- navigation ----------
  next() {
    if (this.index === -1) { this._prologueSkip?.(); this.audio.stopNarration(); return this.go(0); }
    if (this._completed || this._skipOffered) return this.go(Math.min(this.index + 1, CHAPTERS.length - 1));
  }
  replay() {
    this.stats = this.ctx.stats = this._freshStats();
    this.ui.hideEnding();
    this.go(0, { jump: true, replay: true });
  }

  async go(i, { jump = false } = {}) {
    if (this.busy || i === this.index && !jump) return;
    this.busy = true;
    const { world, audio, ui } = this;
    const from = this.index;
    ui.hideContinue(); clearTimeout(this._skipT); clearTimeout(this._autoT);
    audio.stopNarration();
    if (from === CHAPTERS.length - 1) ui.hideEnding();
    // big cuts (into/out of the water, the dawn, rail jumps) use the ink-tide veil
    const veil = jump || i === 3 || from === 3 || i === 4;
    if (veil) {
      if (i === 3) audio.whoosh(false); else if (from === 3) audio.whoosh(true);
      await this._veil(1, i === 3 ? 1.6 : 1.2);
    } else ui.hideCard();
    // tear down
    this.chapter?.exit(this.ctx);
    this._cleanups.forEach(fn => fn()); this._cleanups.length = 0;
    if (jump) this._baseline(i);
    world.setUnderwater(i === 3);
    this.index = i; this.unlocked = Math.max(this.unlocked, i);
    this._completed = false; this._skipOffered = false;
    ui.setRail(i, this.unlocked);
    this.chapter.enter(this.ctx);
    if (veil) this._veil(0, 1.8);
    const ch = CHAPTERS[i];
    this.busy = false;
    if (i === CHAPTERS.length - 1) return this._ending();
    ui.showCard(ch);
    this._voice = audio.narrate(ch.vo).then(() => { if (this.index === i) ui.dimCard(); });
    this._skipT = setTimeout(() => { if (this.index === i && !this._completed) { this._skipOffered = true; ui.showContinue('Skip this tide', true); } }, SKIP_AFTER * 1000);
  }

  async _complete() {
    const i = this.index, ch = CHAPTERS[i];
    this._completed = true; clearTimeout(this._skipT);
    this.ui.setCursor({});
    // let the chapter's narration finish (never cut the voice off mid-thought), then answer
    await Promise.race([this._voice, new Promise(r => setTimeout(r, 12000))]);
    if (this.index !== i) return;
    this.ui.hideCard();
    this.ui.showContinue('Continue');
    if (ch.done) await this.audio.narrate(ch.done);
    if (this.index !== i) return;
    this._autoT = setTimeout(() => { if (this.index === i && !this.busy) this.next(); }, AUTO_ADVANCE * 1000);
  }

  async _ending() {
    const i = this.index;
    this.ui.hideCard();
    await new Promise(r => setTimeout(r, this.reducedMotion ? 300 : 2600));
    const voice = this.audio.narrate('ending');
    await new Promise(r => setTimeout(r, this.reducedMotion ? 500 : 7000));
    if (this.index !== i) return;
    const s = this.stats, mins = (performance.now() - s.started) / 60000;
    this.ui.showEnding([
      ['Ripples drawn', String(s.ripples)],
      ['Lanterns woken', `${s.lanterns}/7`],
      ['Moon held', `${s.held.toFixed(1)}s`],
      ['Fathoms swum', String(Math.round(s.depth / 1.83))],
    ]);
    void voice; void mins;
  }

  _veil(to, dur) {
    return new Promise(res => gsap.to(this.world.final.uniforms.uVeil, { value: to, duration: this.reducedMotion ? 0.3 : dur, ease: to ? 'power2.in' : 'power2.out', onComplete: res }));
  }

  /** world state as if the user arrived at chapter i sequentially (used by rail jumps & replay) */
  _baseline(i) {
    const w = this.world;
    gsap.killTweensOf([w.u.uNight, w.u.uMoonGlow, w.u.uWaveAmp, w.u.uTide, w.params, w.rig.pos, w.rig.look, ...w.lanterns]);
    w.u.uNight.value = 1; w.params.sunElev = -0.12; w.u.uTide.value = 0;
    w.params.moonElev = i >= 3 ? 0.36 : 0.0; w.u.uMoonGlow.value = i >= 3 ? 1.2 : 0.4;
    w.u.uWaveAmp.value = i === 0 ? 0.02 : 0.3;
    const lit = i >= 2;
    w.lanterns.forEach(l => { l.rise = i >= 2 ? 1 : 0; l.glow = lit ? 1 : 0; l.float = 0; l.hover = 0; });
    if (i < 2) this.stats.lanterns = 0;
    w.motesU.uBright.value = 0.35;
  }
}
