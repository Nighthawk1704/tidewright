import '@fontsource-variable/fraunces/full.css';
import '@fontsource-variable/fraunces/full-italic.css';
import '@fontsource/ibm-plex-mono/400.css';
import './styles.css';
import { gsap } from 'gsap';
import { audio } from './audio/AudioEngine.js';
import { Input } from './core/Input.js';
import { UI } from './ui/UI.js';
import { Director } from './core/Director.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const lowEnd = coarse || Math.min(innerWidth, innerHeight) < 600 || (navigator.hardwareConcurrency || 8) <= 4;
const quality = new URLSearchParams(location.search).get('q') || (lowEnd ? 'low' : 'high');

const $ = (id) => document.getElementById(id);
const canvas = $('gl');

function webgl2() { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } }

audio.init();
const ui = new UI({ audio, reducedMotion });
const input = new Input(canvas);

// expose a tiny debug/QA surface (read-only state + navigation), used by Playwright tests
const qa = (window.__tidewright = { ready: false, audio, ui, input });

async function boot() {
  // 1) start fetching/decoding the opening's sound while the threshold shows
  const loadBar = $('load-bar'), pct = $('load-pct');
  const core = ['amb:sea', 'stem:breath', 'vo:intro', 'vo:still'];
  const coreLoad = audio.load(core, p => { pct.textContent = `${Math.round(p * 100)}%`; loadBar.style.width = `${p * 60}%`; });

  // 2) graphics (lazy-loaded chunk: keeps the threshold instant)
  let world = null;
  if (webgl2()) {
    try {
      const { World } = await import('./gfx/World.js');
      world = new World(canvas, { quality, reducedMotion });
      world.final.uniforms.uVeil.value = 1;
    } catch (err) { console.error('[gfx]', err); }
  }
  if (!world) { $('fallback').hidden = false; ui.openTranscript(); }
  qa.world = world;

  await coreLoad;
  loadBar.style.width = '100%';
  audio.loadAll(); // everything else streams in behind the prologue

  // 3) render loop
  if (world) {
    const loop = () => {
      audio.update();
      input.tick();
      qa.director?.update(world.dt || 1 / 60);
      world.render(input, audio.level || 0);
      ui.tickMeter(audio.muted ? 0 : audio.level || 0);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
  armThreshold(world);
}

// ---------- the threshold: press-and-hold to breathe in (unlocks audio inside the gesture) ----------
function armThreshold(world) {
  const btn = $('breath'), fill = $('breath-fill'), label = $('breath-label');
  btn.disabled = false;
  label.textContent = 'Hold to breathe';
  const HOLD = reducedMotion ? 0.6 : 1.6;
  let tween = null, done = false;
  const start = (e) => {
    if (done) return;
    e?.preventDefault?.();
    audio.resume(); // inside the gesture (keydown / mouse pointerdown); touch resumes on release
    tween?.kill();
    tween = gsap.to(fill, { strokeDashoffset: 0, duration: HOLD * (parseFloat(getComputedStyle(fill).strokeDashoffset) / 339.3), ease: 'none', onComplete: finish });
    label.textContent = 'Breathe in…';
  };
  const stop = () => {
    if (done) return;
    tween?.kill();
    tween = gsap.to(fill, { strokeDashoffset: 339.3, duration: 0.6, ease: 'power2.out' });
    label.textContent = 'Hold to breathe';
  };
  const finish = async () => {
    done = true;
    label.textContent = 'Breathe out';
    await audio.unlock();
    await audio.startScore();
    const th = $('threshold');
    th.style.pointerEvents = 'none'; // never swallow input while it fades
    gsap.to(th, { opacity: 0, duration: reducedMotion ? 0.3 : 2.2, ease: 'power2.inOut', delay: 0.3, onComplete: () => { th.hidden = true; } });
    qa.ready = true;
    if (!world) return;
    const director = new Director({ world, audio, ui, input, reducedMotion });
    qa.director = director;
    director.prologue();
  };
  qa.enter = () => { if (!done) { tween?.kill(); finish(); } }; // QA shortcut (tests); real users must hold
  btn.addEventListener('pointerdown', start);
  btn.addEventListener('pointerup', stop);
  btn.addEventListener('pointerleave', stop);
  btn.addEventListener('pointercancel', stop);
  btn.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) start(e); });
  btn.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') stop(); });
  btn.focus({ preventScroll: true });
}

boot();
