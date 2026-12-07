// Unified input: mouse, pen, touch and keyboard collapse into one vocabulary
//   'down' | 'move' | 'up' | 'tap' | 'holdstart' | 'holdend' | 'steer'
// Chapters subscribe via `input.on()` and dispose subscriptions on exit.
export class Input {
  constructor(el) {
    this.el = el;
    this.x = 0; this.y = 0; // NDC -1..1 (y up)
    this.px = innerWidth / 2; this.py = innerHeight / 2;
    this.vx = 0; this.vy = 0; // NDC per second
    this.down = false;
    this.holding = false; // pointer OR key held
    this.steer = 0; // keyboard steering -1..1
    this.coarse = matchMedia('(pointer: coarse)').matches;
    this.listeners = {};
    this.enabled = false;
    this._keys = new Set();
    this._t = performance.now();

    el.addEventListener('pointerdown', e => this._down(e));
    window.addEventListener('pointermove', e => this._move(e), { passive: true });
    window.addEventListener('pointerup', e => this._up(e));
    window.addEventListener('pointercancel', e => this._up(e, true));
    window.addEventListener('blur', () => this._releaseAll());
    window.addEventListener('keydown', e => this._key(e, true));
    window.addEventListener('keyup', e => this._key(e, false));
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  on(evt, fn) { (this.listeners[evt] ||= new Set()).add(fn); return () => this.listeners[evt]?.delete(fn); }
  emit(evt, d) { this.listeners[evt]?.forEach(fn => fn(d)); }

  _ndc(e) { return { x: (e.clientX / innerWidth) * 2 - 1, y: -(e.clientY / innerHeight) * 2 + 1 }; }
  _down(e) {
    if (!this.enabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
    this.el.setPointerCapture?.(e.pointerId);
    this._pointerId = e.pointerId;
    const p = this._ndc(e); this.x = p.x; this.y = p.y; this.px = e.clientX; this.py = e.clientY;
    this.down = true; this._downAt = performance.now(); this._downX = e.clientX; this._downY = e.clientY;
    this.emit('down', { x: p.x, y: p.y, cx: e.clientX, cy: e.clientY });
    this._setHold(true, 'pointer');
  }
  _move(e) {
    const now = performance.now(), dt = Math.max(1, now - this._t) / 1000; this._t = now;
    const p = this._ndc(e);
    this.vx = this.vx * 0.6 + ((p.x - this.x) / dt) * 0.4; this.vy = this.vy * 0.6 + ((p.y - this.y) / dt) * 0.4;
    this.x = p.x; this.y = p.y; this.px = e.clientX; this.py = e.clientY;
    if (!this.enabled) return;
    this.emit('move', { x: p.x, y: p.y, cx: e.clientX, cy: e.clientY, down: this.down, speed: Math.hypot(this.vx, this.vy) });
  }
  _up(e, cancelled = false) {
    if (!this.down || (this._pointerId != null && e.pointerId !== this._pointerId)) return;
    this.down = false; this._pointerId = null;
    const p = this._ndc(e);
    const isTap = !cancelled && performance.now() - this._downAt < 320 && Math.hypot(e.clientX - this._downX, e.clientY - this._downY) < 14;
    this.emit('up', { x: p.x, y: p.y });
    if (isTap && this.enabled) this.emit('tap', { x: p.x, y: p.y, cx: e.clientX, cy: e.clientY });
    this._setHold(false, 'pointer');
  }
  _key(e, isDown) {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    const k = e.key;
    if (k === ' ' || k === 'Enter') {
      // let real buttons handle Enter/Space themselves
      if (t && t.tagName === 'BUTTON' && t.id !== 'breath') return;
      if (!this.enabled) return;
      e.preventDefault();
      if (isDown && !e.repeat) { this._keys.add('act'); this.emit('tap', { x: 0, y: 0, keyboard: true }); this._setHold(true, 'key'); }
      if (!isDown) { this._keys.delete('act'); this._setHold(false, 'key'); }
    }
    if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') {
      if (!this.enabled) return;
      if (isDown) this._keys.add(k); else this._keys.delete(k);
      this.steer = (this._keys.has('ArrowRight') ? 1 : 0) - (this._keys.has('ArrowLeft') ? 1 : 0);
      this.boost = this._keys.has('ArrowUp') ? 1 : this._keys.has('ArrowDown') ? -1 : 0;
      this.emit('steer', { steer: this.steer, boost: this.boost });
      e.preventDefault();
    }
  }
  _setHold(on, src) {
    this._holdSrc ||= new Set();
    if (on) this._holdSrc.add(src); else this._holdSrc.delete(src);
    const h = this._holdSrc.size > 0;
    if (h !== this.holding) { this.holding = h; if (this.enabled || !h) this.emit(h ? 'holdstart' : 'holdend'); }
  }
  _releaseAll() { this._keys.clear(); this.steer = 0; this.boost = 0; if (this.down) this.down = false; this._holdSrc?.clear(); if (this.holding) { this.holding = false; this.emit('holdend'); } }
  tick() { this.vx *= 0.9; this.vy *= 0.9; }
}
