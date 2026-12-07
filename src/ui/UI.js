import { gsap } from 'gsap';
import captions from '../content/captions.json';
import { store } from '../core/storage.js';
import { CHAPTERS, TRANSCRIPT_ORDER } from '../content/story.js';

const $ = (id) => document.getElementById(id);
const EASE = 'power3.out';

/** DOM layer: captions, chapter cards, rail navigation, sound controls, cursor, ending. */
export class UI {
  constructor({ audio, reducedMotion }) {
    this.audio = audio;
    this.rm = reducedMotion;
    this.el = {
      captions: $('captions'), card: $('card'), cardNum: $('card-num'), cardTitle: $('card-title'), cardHint: $('card-hint'),
      rail: $('rail'), cont: $('continue'), contLabel: $('continue-label'), progress: $('progress'), progressFill: $('progress-fill'),
      mute: $('mute'), volume: $('volume'), cc: $('cc'), transcript: $('transcript'), transcriptBody: $('transcript-body'),
      cursor: $('cursor'), cursorLabel: $('cursor-label'), cursorProg: $('cursor-prog'), ending: $('ending'), stats: $('ending-stats'),
      hudTop: $('hud-top'), hudBottom: $('hud-bottom'), eq: [...document.querySelectorAll('.eq i')],
    };
    this.captionsOn = store.get('tw:cc') !== '0';
    this._buildRail();
    this._buildTranscript();
    this._bindSound();
    this._bindCursor();
    audio.on('cue', (cue) => this.showCaption(cue));
    this.el.cc.setAttribute('aria-pressed', String(this.captionsOn));
    this.el.captions.classList.toggle('off', !this.captionsOn);
  }

  // ---------- rail navigation ----------
  _buildRail() {
    this.railButtons = CHAPTERS.map((ch, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = ch.numeral; b.disabled = true;
      b.setAttribute('aria-label', `Tide ${ch.numeral}: ${ch.name}`);
      b.addEventListener('click', () => { this.audio.click(); this.onNavigate?.(i); });
      b.addEventListener('pointerenter', () => !b.disabled && this.audio.hover());
      li.append(b); this.el.rail.append(li);
      return b;
    });
  }
  setRail(current, unlocked) {
    this.railButtons.forEach((b, i) => {
      b.disabled = i > unlocked;
      b.classList.toggle('done', i < unlocked);
      if (i === current) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    });
  }

  // ---------- captions ----------
  showCaption(cue) {
    const el = this.el.captions;
    gsap.killTweensOf(el.children);
    if (!cue) {
      if (el.children.length) gsap.to(el.children, { opacity: 0, filter: 'blur(4px)', duration: 0.5, stagger: 0.01, onComplete: () => { if (!this.audio.speaking) el.textContent = ''; } });
      return;
    }
    el.textContent = '';
    const words = cue.text.split(' ');
    for (const w of words) { const s = document.createElement('span'); s.className = 'w'; s.textContent = w; el.append(s, ' '); }
    // reveal words across ~60% of the cue's spoken duration — reads like breath, not a teleprompter
    const span = Math.max(0.4, (cue.end - cue.start) * 0.6);
    gsap.to(el.querySelectorAll('.w'), { opacity: 1, filter: 'blur(0px)', y: 0, duration: this.rm ? 0.01 : 0.7, ease: EASE, stagger: this.rm ? 0 : span / words.length });
  }
  toggleCaptions(on = !this.captionsOn) {
    this.captionsOn = on; store.set('tw:cc', on ? '1' : '0');
    this.el.cc.setAttribute('aria-pressed', String(on));
    this.el.captions.classList.toggle('off', !on);
  }

  // ---------- chapter card ----------
  showCard(ch) {
    const { card, cardNum, cardTitle, cardHint } = this.el;
    cardNum.textContent = `${ch.numeral} — ${ch.kicker}`;
    cardTitle.innerHTML = ch.title;
    cardHint.textContent = this._hintFor(ch);
    card.hidden = false;
    gsap.killTweensOf([card, cardNum, cardTitle, cardHint]);
    if (this.rm) { gsap.set([cardNum, cardTitle, cardHint], { opacity: 1, y: 0 }); gsap.set(card, { opacity: 1 }); return; }
    gsap.set(card, { opacity: 1 });
    gsap.fromTo(cardNum, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 1.1, ease: EASE, delay: 0.2 });
    gsap.fromTo(cardTitle, { opacity: 0, y: 30, filter: 'blur(10px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.6, ease: EASE, delay: 0.35 });
    gsap.fromTo(cardHint, { opacity: 0, x: -10 }, { opacity: 1, x: 0, duration: 1, ease: EASE, delay: 1.1 });
  }
  _hintFor(ch) { return this.coarse ? ch.hintTouch || ch.hint : ch.hint; }
  dimCard(level = 0.35) { gsap.to(this.el.card, { opacity: level, duration: 1.2 }); }
  hideCard() { const c = this.el.card; gsap.to(c, { opacity: 0, duration: 0.8, onComplete: () => { c.hidden = true; } }); }

  // ---------- progress / continue ----------
  setProgress(p) {
    if (p == null) { this.el.progress.hidden = true; return; }
    this.el.progress.hidden = false;
    this.el.progressFill.style.transform = `scaleX(${Math.max(0, Math.min(1, p))})`;
  }
  showContinue(label = 'Continue', skip = false) {
    const b = this.el.cont;
    this.el.contLabel.textContent = label;
    b.classList.toggle('is-skip', skip);
    if (!b.hidden) return;
    b.hidden = false; gsap.fromTo(b, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.8, ease: EASE });
  }
  hideContinue() { this.el.cont.hidden = true; }

  // ---------- HUD ----------
  showHud() {
    this.el.hudTop.hidden = this.el.hudBottom.hidden = false;
    gsap.fromTo([this.el.hudTop, this.el.hudBottom], { opacity: 0 }, { opacity: 1, duration: 2, delay: 0.5 });
  }
  setDawn(on) { document.body.classList.toggle('is-dawn', on); }

  // ---------- sound controls ----------
  _bindSound() {
    const { mute, volume, cc } = this.el;
    const sync = () => {
      mute.setAttribute('aria-pressed', String(this.audio.muted));
      mute.setAttribute('aria-label', this.audio.muted ? 'Unmute sound' : 'Mute sound');
    };
    mute.addEventListener('click', () => { this.audio.toggleMute(); });
    this.audio.on('mute', sync); sync();
    volume.value = String(this.audio.volume);
    volume.addEventListener('input', () => this.audio.setVolume(parseFloat(volume.value)));
    cc.addEventListener('click', () => this.toggleCaptions());
    for (const id of ['transcript-btn', 'transcript-btn-2']) $(id).addEventListener('click', () => this.openTranscript());
    addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'm') this.audio.toggleMute();
      if (k === 'c') this.toggleCaptions();
      if (k === 't') this.openTranscript();
    });
  }
  /** animate the equaliser icon from the real master level */
  tickMeter(level) {
    const t = performance.now() / 1000;
    this.el.eq.forEach((b, i) => { const v = 0.2 + Math.min(0.8, level * (0.9 + 0.5 * Math.sin(t * (5 + i * 1.7) + i))); b.style.transform = `scaleY(${v.toFixed(3)})`; });
  }

  // ---------- transcript ----------
  _buildTranscript() {
    const body = this.el.transcriptBody;
    for (const [label, ids] of TRANSCRIPT_ORDER) {
      const h = document.createElement('h3'); h.textContent = label; body.append(h);
      for (const id of ids) for (const c of captions.tracks[id].cues) { const p = document.createElement('p'); p.textContent = c.text; body.append(p); }
    }
  }
  openTranscript() { if (!this.el.transcript.open) this.el.transcript.showModal(); }

  // ---------- cursor ----------
  _bindCursor() {
    this.coarse = matchMedia('(pointer: coarse)').matches;
    if (this.coarse) return;
    document.body.classList.add('has-cursor');
    const c = this.el.cursor;
    const xTo = gsap.quickTo(c, 'x', { duration: 0.35, ease: 'power3' });
    const yTo = gsap.quickTo(c, 'y', { duration: 0.35, ease: 'power3' });
    addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { xTo(e.clientX); yTo(e.clientY); } }, { passive: true });
    addEventListener('pointerdown', () => c.classList.add('is-down'));
    addEventListener('pointerup', () => c.classList.remove('is-down'));
    // UI elements get a hover state on the cursor
    document.addEventListener('pointerover', (e) => c.classList.toggle('is-hover', !!e.target.closest('button, input, a')));
  }
  setCursor({ label = '', active = false, hover, progress } = {}) {
    const c = this.el.cursor;
    if (label !== this._cursorLabel) { this.el.cursorLabel.textContent = label; this._cursorLabel = label; }
    c.classList.toggle('is-active', active);
    if (hover !== undefined) c.classList.toggle('is-hover', hover);
    this.el.cursorProg.style.strokeDashoffset = String(213.6 * (1 - (progress ?? 0)));
  }

  // ---------- ending ----------
  showEnding(stats) {
    const { ending, stats: dl } = this.el;
    dl.innerHTML = '';
    for (const [k, v] of stats) { const d = document.createElement('div'); d.innerHTML = `<dt>${k}</dt><dd>${v}</dd>`; dl.append(d); }
    ending.hidden = false;
    const kids = [...ending.children];
    gsap.fromTo(kids, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: this.rm ? 0.01 : 1.6, ease: EASE, stagger: this.rm ? 0 : 0.35, delay: 0.4 });
    setTimeout(() => $('replay').focus({ preventScroll: true }), 1500);
  }
  hideEnding() { const e = this.el.ending; gsap.to(e, { opacity: 0, duration: 0.6, onComplete: () => { e.hidden = true; e.style.opacity = ''; } }); }
}
