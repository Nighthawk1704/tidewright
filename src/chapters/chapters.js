import { gsap } from 'gsap';

// Each chapter: { enter(ctx), update(ctx, dt), exit(ctx), complete? }
// ctx = { world, audio, ui, input, stats, done(), reducedMotion }
// Chapters own their subscriptions; `ctx.track(unsub)` registers cleanups run on exit.

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** Shared camera move helper. Reduced motion → short crossfade-like moves. */
function moveRig(ctx, pos, look, dur = 4) {
  const r = ctx.world.rig, d = ctx.reducedMotion ? 0.01 : dur;
  gsap.to(r.pos, { ...pos, duration: d, ease: 'power2.inOut' });
  gsap.to(r.look, { ...look, duration: d, ease: 'power2.inOut' });
}

// ───────────────────────── I · THE STILL WATER ─────────────────────────
export const still = {
  enter(ctx) {
    const { world, audio } = ctx;
    this.energy = 0; this.goal = 14; this.finished = false; this.lastDrop = 0;
    moveRig(ctx, { x: 0, y: 2.4, z: 9 }, { x: 0, y: 0.6, z: -30 }, 3.5);
    gsap.to(world.u.uWaveAmp, { value: 0.02, duration: 3 });
    gsap.to(world.u.uBiolum, { value: 1.25, duration: 2 });
    gsap.to(world.motesU.uBright, { value: 0.35, duration: 4 });
    audio.setStems({ breath: 0.25, glass: 0, choir: 0, pulse: 0 }, 3);
    audio.setAmbience(0.35);
    ctx.ui.setCursor({ label: 'Draw', active: true });
    const drag = ({ x, y, down, speed }) => {
      if (!down) return;
      const p = world.pickWater(x, y); if (!p) return;
      const now = world.time;
      if (now - this.lastDrop < 0.035) return;
      this.lastDrop = now;
      const s = Math.min(1, 0.25 + (speed || 0) * 0.25);
      if (world.drop(p.x, p.z, 0.6 + s * 0.5, 0.22 + s * 0.3)) {
        this.energy += 0.05 + s * 0.08; ctx.stats.ripples += 1;
        audio.ripple(x, s);
      }
    };
    const tap = ({ x, y, keyboard }) => {
      // keyboard / tap: a single deliberate drop (random spot for keyboard users)
      const nx = keyboard ? (Math.random() - 0.5) * 1.4 : x, ny = keyboard ? -0.15 - Math.random() * 0.5 : y;
      const p = world.pickWater(nx, ny); if (!p) return;
      if (world.drop(p.x, p.z, 1.2, 0.8)) { this.energy += 0.9; ctx.stats.ripples += 1; audio.ripple(nx, 0.9); }
    };
    ctx.track(ctx.input.on('move', drag), ctx.input.on('down', (e) => drag({ ...e, down: true, speed: 1 })), ctx.input.on('tap', tap));
  },
  update(ctx, dt) {
    const p = clamp01(this.energy / this.goal);
    ctx.ui.setProgress(p);
    // the sea wakes in proportion to the user's touch
    ctx.world.u.uWaveAmp.value = lerp(ctx.world.u.uWaveAmp.value, 0.02 + p * 0.28, dt * 1.5);
    ctx.audio.setStems({ breath: 0.25 + p * 0.55 }, 1);
    // ambient drops so the water never feels dead
    if (Math.random() < dt * 0.25) { const w = ctx.world; w.drop((Math.random() - 0.5) * 24, -8 - Math.random() * 20, 0.6, 0.06); }
    if (p >= 1 && !this.finished) { this.finished = true; ctx.done(); }
  },
  exit(ctx) { ctx.ui.setProgress(null); },
};

// ───────────────────────── II · THE LANTERN CHOIR ─────────────────────────
export const lanterns = {
  enter(ctx) {
    const { world, audio, ui } = ctx;
    this.lit = new Set(world.lanterns.map((l, i) => (l.glow > 0.5 ? i : -1)).filter(i => i >= 0));
    this.finished = false; this.hoverIdx = -1;
    moveRig(ctx, { x: 0, y: 3.1, z: 7 }, { x: 0, y: 0.4, z: -14 }, 4.5);
    gsap.to(world.u.uWaveAmp, { value: 0.32, duration: 3 });
    gsap.to(world.params, { moonElev: 0.015, duration: 6 });
    audio.setStems({ breath: 0.8, glass: 0.15, choir: 0, pulse: 0 }, 3);
    world.lanterns.forEach((l, i) => gsap.to(l, { rise: 1, duration: ctx.reducedMotion ? 0.01 : 3.5 + i * 0.35, delay: ctx.reducedMotion ? 0 : 0.6 + i * 0.25, ease: 'power2.out' }));
    ui.setCursor({ label: 'Wake', active: false });
    const light = (i) => {
      if (i < 0 || this.lit.has(i)) return;
      const l = world.lanterns[i];
      if (l.rise < 0.5) return;
      this.lit.add(i); ctx.stats.lanterns = this.lit.size;
      gsap.to(l, { glow: 1, duration: 2.2, ease: 'power2.out' });
      gsap.fromTo(l, { float: 0 }, { float: 0.5, duration: 3, ease: 'power2.out' });
      world.drop(l.base.x, l.base.z, 1.6, 0.4);
      audio.lantern(this.lit.size - 1, l.base.x / 8);
      audio.setStems({ glass: 0.15 + 0.75 * (this.lit.size / world.lanterns.length) }, 1.2);
    };
    const tap = ({ x, y, keyboard }) => {
      if (keyboard) { const next = world.lanterns.findIndex((_, i) => !this.lit.has(i)); light(next); return; }
      light(world.pickLantern(x, y));
    };
    const move = ({ x, y }) => {
      const i = world.pickLantern(x, y);
      if (i !== this.hoverIdx) {
        if (this.hoverIdx >= 0) gsap.to(world.lanterns[this.hoverIdx], { hover: 0, duration: 0.4 });
        this.hoverIdx = i;
        if (i >= 0 && !this.lit.has(i)) { gsap.to(world.lanterns[i], { hover: 1, duration: 0.3 }); audio.hover(); }
        ui.setCursor({ label: i >= 0 && !this.lit.has(i) ? 'Wake' : '', active: i >= 0, hover: i >= 0 && !this.lit.has(i) });
      }
    };
    ctx.track(ctx.input.on('tap', tap), ctx.input.on('move', move));
  },
  update(ctx) {
    const n = ctx.world.lanterns.length;
    ctx.ui.setProgress(this.lit.size / n);
    if (this.lit.size >= n && !this.finished) { this.finished = true; ctx.done(); }
  },
  exit(ctx) { ctx.ui.setProgress(null); ctx.ui.setCursor({}); },
};

// ───────────────────────── III · THE MOON'S PULL ─────────────────────────
export const moon = {
  enter(ctx) {
    const { world, audio } = ctx;
    this.p = 0; this.finished = false; this.held = 0;
    moveRig(ctx, { x: 0, y: 1.4, z: 10 }, { x: 0.4, y: 2.2, z: -40 }, 4);
    // lanterns step back (rise + dim) so the moon becomes the subject
    world.lanterns.forEach((l, i) => gsap.to(l, { float: 1.4 + (i % 3) * 0.5, glow: 0.45, duration: 6, ease: 'sine.inOut' }));
    gsap.to(world.u.uMoonGlow, { value: 0.55, duration: 3 });
    audio.setStems({ breath: 0.8, glass: 0.55, choir: 0.25, pulse: 0 }, 2.5);
    ctx.ui.setCursor({ label: 'Hold', active: true, progress: 0 });
  },
  update(ctx, dt) {
    const { world, input, audio, ui } = ctx;
    const holding = input.holding && !this.finished;
    if (holding) { this.p = Math.min(1, this.p + dt / 6.5); this.held += dt; ctx.stats.held += dt; }
    else if (!this.finished) this.p = Math.max(0, this.p - dt / 14);
    const e = this.finished ? 1 : this.p;
    const ease = e * e * (3 - 2 * e);
    world.params.moonElev = lerp(0.015, 0.36, ease);
    world.u.uMoonGlow.value = lerp(0.55, 1.25, ease);
    world.u.uTide.value = lerp(0, 0.35, ease);
    world.u.uWaveAmp.value = lerp(0.32, 0.62, ease) + (holding ? 0.08 : 0);
    world.rig.look.y = lerp(2.2, 7.5, ease);
    world.rig.shake = holding ? 0.012 + ease * 0.02 : 0;
    // holding pulls the pulse stem in; releasing lets it ebb — music breathes with your hand
    audio.setStems({ choir: 0.25 + ease * 0.6, pulse: holding ? 0.35 + ease * 0.5 : ease * 0.2 }, holding ? 0.4 : 1.2);
    audio.swell(holding ? 0.35 + ease * 0.65 : 0);
    ui.setProgress(e);
    ui.setCursor({ label: this.finished ? '' : 'Hold', active: !this.finished, progress: e });
    if (this.p >= 1 && !this.finished) { this.finished = true; world.rig.shake = 0; audio.swell(0); ctx.done(); }
  },
  exit(ctx) { ctx.world.rig.shake = 0; ctx.audio.swell(0); ctx.ui.setProgress(null); ctx.ui.setCursor({}); },
};

// ───────────────────────── IV · THE NIGHT CURRENT ─────────────────────────
export const current = {
  enter(ctx) {
    const { world, audio } = ctx;
    this.dist = 0; this.goal = 900; this.speed = 0; this.finished = false; this.steerX = 0;
    const r = world.rig;
    r.pos.set(0, 0, 6); r.look.set(0, 0, -20); world.camera.position.set(0, 0, 6); world._look.set(0, 0, -20);
    world.abyssU.uTravel.value = 0;
    world.shaftU.uI.value = 0.35;
    audio.underwater(true);
    audio.setStems({ breath: 0.7, glass: 0.5, choir: 0.5, pulse: 0.55 }, 2);
    audio.setAmbience(0.15);
    ctx.ui.setCursor({ label: 'Steer', active: true });
  },
  update(ctx, dt) {
    const { world, input, audio, ui } = ctx;
    const boost = input.holding || input.boost > 0 ? 1 : 0;
    const target = 16 + boost * 30; // m/s
    this.speed = lerp(this.speed, target, dt * (boost ? 1.4 : 0.8));
    this.dist += this.speed * dt;
    ctx.stats.depth = this.dist;
    world.abyssU.uTravel.value += this.speed * dt;
    const steer = input.steer || input.x;
    this.steerX = lerp(this.steerX, steer, dt * 2);
    world.rig.pos.x = this.steerX * 3; world.rig.pos.y = input.y * 1.6;
    world.rig.look.set(this.steerX * 6, input.y * 3, -20);
    world.rig.roll = -this.steerX * 0.12;
    world.rig.parallax = 0;
    const p = clamp01(this.dist / this.goal);
    // the deeper you go, the closer the morning: light gathers ahead
    world.shaftU.uI.value = 0.35 + p * 1.6;
    world.abyssU.uBright.value = 1.1 + p * 0.8 + boost * 0.4;
    world.abyssU.uSize.value = 46 + boost * 18;
    world.threadU.uStreak.value = 0.5 + this.speed * 0.32;
    world.threadU.uBright.value = 0.5 + boost * 0.6 + p * 0.4;
    world.morning.material.uniforms.uI.value = 0.25 + p * p * 2.2;
    world.morning.scale.setScalar(26 + p * 50);
    world.final.uniforms.uAberr.value = 0.012 + boost * 0.03;
    world.abyssColor.lerpColors(this._c0 ||= world.abyssColor.clone(), this._c1 ||= world.abyssColor.clone().offsetHSL(-0.02, 0.08, 0.06), p);
    if (world.scene.fog) world.scene.fog.color.copy(world.abyssColor);
    audio.setStems({ pulse: 0.45 + boost * 0.45 }, 0.6);
    ui.setProgress(p);
    if (p >= 1 && !this.finished) { this.finished = true; ctx.done(); }
  },
  exit(ctx) {
    const w = ctx.world; w.rig.roll = 0; w.rig.parallax = 1; w.final.uniforms.uAberr.value = 0.012;
    if (this._c0) w.abyssColor.copy(this._c0);
    ctx.audio.underwater(false); ctx.ui.setProgress(null); ctx.ui.setCursor({});
  },
};

// ───────────────────────── V · DAWN ─────────────────────────
export const dawn = {
  enter(ctx) {
    const { world, audio, ui } = ctx;
    const d = ctx.reducedMotion ? 0.01 : 1;
    world.rig.pos.set(0, 1.2, 9); world.camera.position.set(0, 0.2, 9);
    world.rig.look.set(0, 1.5, -40); world._look.set(0, -2, -40);
    moveRig(ctx, { x: 0, y: 2.6, z: 9 }, { x: 0, y: 3.2, z: -40 }, 7);
    world.params.moonElev = 0.36; world.u.uMoonGlow.value = 1.25; world.u.uWaveAmp.value = 0.45;
    gsap.to(world.u.uNight, { value: 0, duration: 9 * d, ease: 'sine.inOut' });
    gsap.to(world.u.uMoonGlow, { value: 0.2, duration: 9 * d });
    gsap.to(world.params, { sunElev: 0.05, moonElev: 0.62, duration: 12 * d, ease: 'sine.out' });
    gsap.to(world.u.uWaveAmp, { value: 0.3, duration: 8 * d });
    gsap.to(world.u.uTide, { value: 0, duration: 8 * d });
    gsap.to(world.motesU.uBright, { value: 0.15, duration: 6 });
    // lanterns drift up and away into the morning
    world.lanterns.forEach((l, i) => { l.rise = 1; gsap.to(l, { float: 9 + i * 1.3, glow: 0.4, duration: 22 * d + i, ease: 'sine.in', delay: 1 + i * 0.4 }); });
    audio.setStems({ breath: 0.9, glass: 0.65, choir: 0.55, pulse: 0 }, 3);
    audio.setAmbience(0.4);
    audio.dawn();
    ui.setDawn(true);
    world.final.uniforms.uVeilColor.value.set('#fff2e2');
  },
  update() {},
  exit(ctx) { ctx.ui.setDawn(false); ctx.world.final.uniforms.uVeilColor.value.set('#070b14'); },
};

export const CHAPTER_IMPL = { still, lanterns, moon, current, dawn };
