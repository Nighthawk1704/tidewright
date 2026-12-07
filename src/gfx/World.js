import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import {
  SKY_VERT, SKY_FRAG, SEA_VERT, SEA_FRAG, SIM_VERT, SIM_FRAG, LANTERN_VERT, LANTERN_FRAG,
  HALO_FRAG, BILLBOARD_VERT, MOTE_VERT, MOTE_FRAG, SHAFT_FRAG, FINAL_FRAG, THREAD_VERT, THREAD_FRAG,
} from './shaders.js';

const C = (hex) => new THREE.Color(hex); // sRGB hex → linear working colour
export const PALETTE = {
  zenithN: C('#03060d'), horizonN: C('#16243b'), zenithD: C('#6f93b8'), horizonD: C('#f4c3a4'),
  moon: C('#f6ecd8'), sun: C('#ffb37a'), deepN: C('#02050b'), deepD: C('#1f4b63'),
  glass: C('#3fe0c5'), ember: C('#ffad55'), paper: C('#f3dfc1'), abyss: C('#020a14'),
};

const RIPPLE_BOUNDS = new THREE.Vector4(-24, -38, 48, 48); // covers the water up to just under the camera // world minX, minZ, sizeX, sizeZ

/** Persistent 3D world. Chapters drive its parameters; nothing here knows the story. */
export class World {
  constructor(canvas, { quality = 'high', reducedMotion = false } = {}) {
    this.quality = quality;
    this.reducedMotion = reducedMotion;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false }));
    this.maxDpr = quality === 'high' ? 1.75 : 1.25;
    r.setPixelRatio(Math.min(devicePixelRatio, this.maxDpr));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    r.setClearColor(PALETTE.abyss);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1200);
    this.camera.position.set(0, 2.2, 9);
    this.rig = { pos: new THREE.Vector3(0, 2.2, 9), look: new THREE.Vector3(0, 1.2, -30), parallax: 1, shake: 0, roll: 0 };
    this._look = this.rig.look.clone();

    // shared uniforms
    this.u = {
      uTime: { value: 0 }, uNight: { value: 1 }, uMoonGlow: { value: 0.35 }, uStars: { value: 1 },
      uMoonDir: { value: new THREE.Vector3() }, uSunDir: { value: new THREE.Vector3(0.35, -0.02, -1).normalize() },
      uZenithN: { value: PALETTE.zenithN }, uHorizonN: { value: PALETTE.horizonN }, uZenithD: { value: PALETTE.zenithD },
      uHorizonD: { value: PALETTE.horizonD }, uMoonCol: { value: PALETTE.moon }, uSunCol: { value: PALETTE.sun },
      uWaveAmp: { value: 0.0 }, uTide: { value: 0 }, uBiolum: { value: 1 }, uAudio: { value: 0 },
      uRippleBounds: { value: RIPPLE_BOUNDS }, uRipple: { value: null },
      uDeepN: { value: PALETTE.deepN }, uDeepD: { value: PALETTE.deepD }, uGlass: { value: PALETTE.glass }, uEmber: { value: PALETTE.ember },
      uLanternPos: { value: Array.from({ length: 8 }, () => new THREE.Vector3(0, -50, 0)) },
      uLanternI: { value: new Array(8).fill(0) },
    };
    this.params = { moonElev: 0.0, moonAz: 0.06, sunElev: -0.12 };

    this._buildSky();
    this._buildSim();
    this._buildSea();
    this._buildLanterns();
    this._buildMotes();
    this._buildAbyss();
    this._buildPost();

    this.raycaster = new THREE.Raycaster();
    this.waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._last = performance.now();
    this.time = 0;
    this._fpsSamples = [];
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  // ---------- builders ----------
  _buildSky() {
    const m = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 24), m);
    this.sky.renderOrder = -10; this.sky.frustumCulled = false;
    this.scene.add(this.sky);
  }
  _buildSim() {
    const size = this.quality === 'high' ? 256 : 160;
    const opts = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.sim = { size, a: new THREE.WebGLRenderTarget(size, size, opts), b: new THREE.WebGLRenderTarget(size, size, opts), drops: [] };
    this.sim.mat = new THREE.ShaderMaterial({
      vertexShader: SIM_VERT, fragmentShader: SIM_FRAG,
      uniforms: { uPrev: { value: null }, uTexel: { value: new THREE.Vector2(1 / size, 1 / size) }, uDrops: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uDropCount: { value: 0 }, uDamping: { value: 0.986 } },
    });
    this.sim.scene = new THREE.Scene();
    this.sim.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.sim.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.sim.mat));
    this.u.uRipple.value = this.sim.a.texture;
  }
  _buildSea() {
    const seg = this.quality === 'high' ? 360 : 200;
    const g = new THREE.PlaneGeometry(640, 640, seg, seg); g.rotateX(-Math.PI / 2);
    // concentrate vertices near the camera: remap z so detail is dense up close
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) / 320, z = pos.getZ(i) / 320; // -1..1
      const sx = Math.sign(x) * Math.pow(Math.abs(x), 2.2) * 320, sz = Math.sign(z) * Math.pow(Math.abs(z), 2.2) * 320;
      pos.setXYZ(i, sx, 0, sz - 40);
    }
    g.computeBoundingSphere();
    this.sea = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: SEA_VERT, fragmentShader: SEA_FRAG }));
    this.sea.frustumCulled = false;
    this.scene.add(this.sea);
  }
  _buildLanterns() {
    // paper lantern profile (lathe)
    const pts = [];
    for (let i = 0; i <= 24; i++) { const t = i / 24; const y = t * 1.0 - 0.5; const r = 0.06 + Math.sin(Math.PI * t) * 0.3 * (1 - 0.15 * Math.abs(t - 0.5)); pts.push(new THREE.Vector2(r, y)); }
    const geo = new THREE.LatheGeometry(pts, 28);
    const haloGeo = new THREE.PlaneGeometry(1, 1);
    this.lanterns = [];
    const layout = [[-6.2, -9], [-3.8, -13], [-1.6, -7.5], [0.9, -15], [2.8, -9.5], [5.0, -12.5], [7.0, -8.2]];
    this.lanternGroup = new THREE.Group(); this.scene.add(this.lanternGroup);
    layout.forEach(([x, z], i) => {
      const mat = new THREE.ShaderMaterial({
        vertexShader: LANTERN_VERT, fragmentShader: LANTERN_FRAG,
        uniforms: { uGlow: { value: 0 }, uTime: this.u.uTime, uSeed: { value: Math.random() }, uHover: { value: 0 }, uPaper: { value: PALETTE.paper }, uEmber: { value: PALETTE.ember } },
      });
      const mesh = new THREE.Mesh(geo, mat);
      const halo = new THREE.Mesh(haloGeo, new THREE.ShaderMaterial({
        vertexShader: BILLBOARD_VERT, fragmentShader: HALO_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uColor: { value: PALETTE.ember }, uI: { value: 0 } },
      }));
      halo.scale.setScalar(3.2);
      const hit = new THREE.Mesh(new THREE.SphereGeometry(0.85, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
      const grp = new THREE.Group(); grp.add(mesh, halo, hit); mesh.scale.setScalar(1.35);
      grp.position.set(x, -2.5, z);
      hit.userData.index = i;
      this.lanternGroup.add(grp);
      this.lanterns.push({ grp, mesh, halo, hit, mat, base: new THREE.Vector3(x, 0, z), rise: 0, glow: 0, hover: 0, seed: Math.random() * 10, float: 0 });
    });
  }
  _buildMotes() {
    // drifting sparks above the water (cheap ambient life)
    const n = this.quality === 'high' ? 600 : 260;
    const g = new THREE.BufferGeometry(); const p = new Float32Array(n * 3), s = new Float32Array(n);
    for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - 0.5) * 60; p[i * 3 + 1] = 0.3 + Math.random() * 6; p[i * 3 + 2] = (Math.random() - 0.5) * 60; s[i] = Math.random(); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(s, 1));
    this.motesU = { uTime: this.u.uTime, uTravel: { value: 0 }, uSize: { value: 26 }, uAudio: this.u.uAudio, uSpan: { value: 60 }, uPix: { value: 1 }, uA: { value: PALETTE.glass }, uB: { value: PALETTE.ember }, uBright: { value: 0 } };
    this.motes = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.motesU, vertexShader: MOTE_VERT, fragmentShader: MOTE_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.motes.position.z = -18; this.motes.frustumCulled = false;
    this.scene.add(this.motes);
  }
  _buildAbyss() {
    this.abyss = new THREE.Group(); this.abyss.visible = false; this.scene.add(this.abyss);
    const n = this.quality === 'high' ? 14000 : 5000;
    const g = new THREE.BufferGeometry(); const p = new Float32Array(n * 3), s = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, rad = 1.2 + Math.pow(Math.random(), 0.7) * 16;
      p[i * 3] = Math.cos(a) * rad; p[i * 3 + 1] = Math.sin(a) * rad * 0.7; p[i * 3 + 2] = (Math.random() - 0.5) * 160; s[i] = Math.random();
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(s, 1));
    this.abyssU = { uTime: this.u.uTime, uTravel: { value: 0 }, uSize: { value: 52 }, uAudio: this.u.uAudio, uSpan: { value: 160 }, uPix: { value: 1 }, uA: { value: PALETTE.glass }, uB: { value: PALETTE.ember }, uBright: { value: 1.2 } };
    this.plankton = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.abyssU, vertexShader: MOTE_VERT, fragmentShader: MOTE_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.plankton.frustumCulled = false;
    this.abyss.add(this.plankton);
    // light shafts from the far-away surface
    this.shaftU = { uTime: this.u.uTime, uI: { value: 0.6 }, uColor: { value: C('#7fe8d8') } };
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.ShaderMaterial({ uniforms: this.shaftU, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: SHAFT_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    shaft.position.set(0, 6, -40);
    this.shaft = shaft; this.abyss.add(shaft);
    // speed threads
    const tn = this.quality === 'high' ? 1400 : 600;
    const tg = new THREE.BufferGeometry(); const tp = new Float32Array(tn * 6), ts = new Float32Array(tn * 2), te = new Float32Array(tn * 2);
    for (let i = 0; i < tn; i++) {
      const a = Math.random() * Math.PI * 2, rad = 2 + Math.random() * 14, z = (Math.random() - 0.5) * 160, sd = Math.random();
      for (let k = 0; k < 2; k++) { tp.set([Math.cos(a) * rad, Math.sin(a) * rad * 0.7, z], (i * 2 + k) * 3); ts[i * 2 + k] = sd; te[i * 2 + k] = k; }
    }
    tg.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg.setAttribute('aSeed', new THREE.BufferAttribute(ts, 1)); tg.setAttribute('aEnd', new THREE.BufferAttribute(te, 1));
    this.threadU = { uTime: this.u.uTime, uTravel: this.abyssU.uTravel, uSpan: { value: 160 }, uStreak: { value: 2 }, uColor: { value: C('#5ff2dc') }, uBright: { value: 0.9 } };
    this.threads = new THREE.LineSegments(tg, new THREE.ShaderMaterial({ uniforms: this.threadU, vertexShader: THREAD_VERT, fragmentShader: THREAD_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.threads.frustumCulled = false; this.abyss.add(this.threads);
    // the morning, waiting at the end of the current
    this.morning = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      vertexShader: BILLBOARD_VERT, fragmentShader: HALO_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uColor: { value: C('#ffd9a8') }, uI: { value: 0.3 } },
    }));
    this.morning.position.set(0, 2, -70); this.morning.scale.setScalar(30); this.abyss.add(this.morning);
    this.abyssColor = C('#031522');
  }
  _buildPost() {
    const r = this.renderer;
    this.composer = new EffectComposer(r);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.4, 0.86);
    this.bloom.enabled = true; // auto-disabled by _adapt() if the device can't keep up
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.final = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uTime: this.u.uTime, uGrain: { value: 0.045 }, uVignette: { value: 0.55 }, uVeil: { value: 0 }, uAberr: { value: 0.012 }, uVeilColor: { value: C('#070b14') }, uRes: { value: new THREE.Vector2(1, 1) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: FINAL_FRAG,
    });
    this.composer.addPass(this.final);
  }

  // ---------- public API ----------
  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    // keep the horizon composition on portrait screens: widen vertical FOV as aspect narrows
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1 ? THREE.MathUtils.clamp(50 / Math.pow(aspect, 0.62), 50, 82) : 50;
    this.camera.updateProjectionMatrix();
    const dpr = this.renderer.getPixelRatio();
    this.motesU.uPix.value = this.abyssU.uPix.value = dpr * (h / 900);
    this.final.uniforms.uRes.value.set(w * dpr, h * dpr);
    this.bloom.resolution.set(w / 2, h / 2);
    this.portrait = aspect < 1;
  }
  /** add a ripple impulse at a world-space point on the water */
  drop(x, z, radius = 0.9, strength = 0.9) {
    const b = RIPPLE_BOUNDS, u = (x - b.x) / b.z, v = (z - b.y) / b.w;
    if (u < 0 || v < 0 || u > 1 || v > 1) return false;
    if (this.sim.drops.length < 8) this.sim.drops.push([u, v, radius / b.z, strength]);
    return true;
  }
  /** screen NDC → point on the (flat) water plane, or null */
  pickWater(nx, ny) {
    this.raycaster.setFromCamera({ x: nx, y: ny }, this.camera);
    const p = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.waterPlane, p) ? p : null;
  }
  pickLantern(nx, ny) {
    this.raycaster.setFromCamera({ x: nx, y: ny }, this.camera);
    const hits = this.raycaster.intersectObjects(this.lanterns.map(l => l.hit), false);
    return hits.length ? hits[0].object.userData.index : -1;
  }
  lanternScreen(i) {
    const v = this.lanterns[i].grp.position.clone().project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight, visible: v.z < 1 };
  }
  setUnderwater(on) {
    this.underwater = on;
    this.abyss.visible = on;
    this.sky.visible = this.sea.visible = this.lanternGroup.visible = this.motes.visible = !on;
    this.scene.background = on ? this.abyssColor : null;
    this.scene.fog = on ? new THREE.FogExp2(this.abyssColor, 0.028) : null;
  }

  // ---------- frame ----------
  _stepSim() {
    const s = this.sim, mat = s.mat, r = this.renderer;
    mat.uniforms.uDropCount.value = s.drops.length;
    s.drops.forEach((d, i) => mat.uniforms.uDrops.value[i].set(d[0], d[1], d[2], d[3]));
    s.drops.length = 0;
    mat.uniforms.uPrev.value = s.a.texture;
    r.setRenderTarget(s.b); r.render(s.scene, s.cam); r.setRenderTarget(null);
    [s.a, s.b] = [s.b, s.a];
    this.u.uRipple.value = s.a.texture;
  }
  render(input, audioLevel = 0) {
    const now = performance.now(); const dt = Math.min((now - this._last) / 1000, 1 / 20); this._last = now;
    this.time += dt; this.dt = dt;
    this.u.uTime.value = this.time;
    this.u.uAudio.value += (audioLevel - this.u.uAudio.value) * 0.2;

    // celestial bodies
    const { moonElev, moonAz, sunElev } = this.params;
    this.u.uMoonDir.value.set(Math.sin(moonAz) * Math.cos(moonElev), Math.sin(moonElev), -Math.cos(moonAz) * Math.cos(moonElev)).normalize();
    this.u.uSunDir.value.set(Math.sin(-0.18) * Math.cos(sunElev), Math.sin(sunElev), -Math.cos(0.18) * Math.cos(sunElev)).normalize();

    // lanterns
    this.lanterns.forEach((l, i) => {
      const bob = Math.sin(this.time * 0.9 + l.seed) * 0.12 * l.rise;
      l.grp.position.set(l.base.x + Math.sin(this.time * 0.3 + l.seed) * 0.15 * l.rise, -2.6 + l.rise * 3.6 + bob + l.float, l.base.z);
      l.grp.rotation.z = Math.sin(this.time * 0.7 + l.seed) * 0.06;
      l.mat.uniforms.uGlow.value = l.glow; l.mat.uniforms.uHover.value = l.hover;
      l.halo.material.uniforms.uI.value = l.glow * (0.85 + 0.15 * Math.sin(this.time * 7 + l.seed)) + l.hover * 0.15;
      this.u.uLanternPos.value[i].copy(l.grp.position);
      this.u.uLanternI.value[i] = l.glow * Math.min(1, l.rise);
    });

    // camera rig with pointer parallax
    const par = this.reducedMotion ? 0 : this.rig.parallax;
    const tx = this.rig.pos.x + input.x * 0.6 * par, ty = this.rig.pos.y + input.y * 0.25 * par;
    const cam = this.camera;
    cam.position.x += (tx - cam.position.x) * 0.05; cam.position.y += (ty - cam.position.y) * 0.05; cam.position.z += (this.rig.pos.z - cam.position.z) * 0.05;
    if (this.rig.shake > 0 && !this.reducedMotion) { cam.position.x += (Math.random() - 0.5) * this.rig.shake; cam.position.y += (Math.random() - 0.5) * this.rig.shake; }
    this._look.lerp(this.rig.look, 0.06);
    cam.lookAt(this._look);
    cam.rotateZ(this.rig.roll);
    this.sky.position.copy(cam.position);

    if (this.sea.visible) this._stepSim();
    this.composer.render(dt);
    this._adapt(dt);
  }
  // adaptive resolution: if we are consistently slow, lower DPR (never below 1)
  _adapt(dt) {
    this._fpsSamples.push(dt);
    if (this._fpsSamples.length < 90) return;
    const avg = this._fpsSamples.reduce((a, b) => a + b, 0) / this._fpsSamples.length; this._fpsSamples.length = 0;
    this.fps = 1 / avg;
    const dpr = this.renderer.getPixelRatio();
    // one-way: step down while slow; never climb back (avoids oscillating on vsync-capped displays)
    if (this.fps < 45 && dpr > 1) { this.renderer.setPixelRatio(Math.max(1, dpr - 0.25)); this.resize(); this.downgrades = (this.downgrades || 0) + 1; }
    if (this.fps < 30 && this.bloom.enabled && this.downgrades > 2) this.bloom.enabled = false;
  }
}
