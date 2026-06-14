import './style.css';
import * as THREE from 'three';
import { Scene } from './scene.js';
import { SolarScene } from './solarScene.js';
import { buildFreeReturn, sampleAt } from './orbital.js';
import { buildVoyager, sampleAtAU } from './voyager.js';
import {
  eventTimes, formatMET, formatUTC, formatKm,
} from './mission.js';
import { drawMinimap } from './minimap.js';

// ---- Shared renderer (one GL context, reused across mission swaps) ----
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

// ---- DOM refs ----
const $ = (id) => document.getElementById(id);
const els = {
  appTitle: $('appTitle'), mission: $('mission'),
  met: $('met'), utc: $('utc'),
  primaryLabel: $('primaryLabel'), primaryDist: $('primaryDist'),
  secondaryLabel: $('secondaryLabel'), secondaryDist: $('secondaryDist'),
  phase: $('phase'), eventCode: $('eventCode'), eventTitle: $('eventTitle'),
  eventDesc: $('eventDesc'), stat1Label: $('stat1Label'), stat1Val: $('stat1Val'),
  stat2Label: $('stat2Label'), stat2Val: $('stat2Val'),
  queue: $('queue'), metSmall: $('metSmall'), scrub: $('scrub'), mapTitle: $('mapTitle'),
  playBtn: $('playBtn'), resetBtn: $('resetBtn'), mode: $('mode'),
  trueScale: $('trueScale'), trails: $('trails'), guides: $('guides'),
  minimap: $('minimap'), method: $('method'), vecTitle: $('vecTitle'),
};

// ---- Simulation clock (persists across mission swaps; reset on load) ----
const state = {
  t: 0,
  playing: true,
  speed: 5,
  duration: 1,
};

// Per-mission context, rebuilt by loadMission().
let scene = null;     // active Scene | SolarScene
let traj = null;      // active trajectory
let events = [];      // [{t, code, phase, title, desc}]
let queueItems = [];  // <li> nodes
let sampleFn = null;  // position sampler for this mission
let BASE = 1;         // sim-sec advanced per real-sec at 5x

// The full mission should play in ~46s at 5x (matches the Artemis reference clip);
// the long Voyager tours reuse the same wall-clock budget.
function basePlayback(duration) { return duration / (46 * 5); }

function loadMission(key) {
  if (scene) scene.dispose();

  if (key === 'artemis') {
    traj = buildFreeReturn();
    events = eventTimes(traj.duration);
    sampleFn = sampleAt;
    scene = new Scene(renderer, canvas, traj);
  } else {
    traj = buildVoyager(key);          // 'voyager1' | 'voyager2'
    events = traj.events;              // already absolute-time
    sampleFn = sampleAtAU;
    scene = new SolarScene(renderer, canvas, traj);
  }

  state.t = 0;
  state.playing = true;
  state.duration = traj.duration;
  BASE = basePlayback(traj.duration);
  els.playBtn.textContent = 'Pause';

  // ---- Titles & static readouts ----
  els.mission.value = key;
  els.appTitle.textContent = traj.label + ' / TRAJECTORY VISUALIZER';

  if (traj.kind === 'artemis') {
    els.stat1Label.textContent = 'MOON PC';
    els.stat1Val.textContent = `${Math.round(traj.minMoon).toLocaleString()} km center`;
    els.stat2Label.textContent = 'MAX EARTH';
    els.stat2Val.textContent = formatKm(traj.maxEarth);
    els.vecTitle.textContent = 'Propagated State Vectors';
    els.method.textContent = 'RK4 (Earth+Moon)';
    els.mode.style.display = '';
    els.minimap.parentElement.style.display = '';
  } else {
    els.stat1Label.textContent = 'PLANETS';
    els.stat1Val.textContent = `${traj.events.filter((e) => /flyby/i.test(e.phase)).length} flybys`;
    els.stat2Label.textContent = 'MAX SUN';
    els.stat2Val.textContent = traj.maxDist.toFixed(1) + ' AU';
    els.vecTitle.textContent = 'Propagated State Vectors';
    els.method.textContent = 'RK4 + gravity assist';
    els.mode.style.display = 'none';   // Full/Outbound/Return is Artemis-only
    els.minimap.parentElement.style.display = '';
  }
  els.mapTitle.textContent = traj.kind === 'artemis' ? 'PRE-RETURN OVERVIEW' : 'HELIOCENTRIC OVERVIEW';

  buildQueue();
  scene.applyScale(els.trueScale.checked);
  scene.setTrails(els.trails.checked);
  scene.setGuides(els.guides.checked);
  sync();
}

// ---- Build mission queue list ----
function buildQueue() {
  els.queue.innerHTML = '';
  events.forEach((e) => {
    const li = document.createElement('li');
    li.dataset.t = e.t;
    li.innerHTML = `<div class="q-title">${e.title}</div>`
      + `<div class="q-time">${queueTime(e.t)}</div>`;
    li.addEventListener('click', () => { state.t = e.t; sync(); });
    els.queue.appendChild(li);
  });
  queueItems = [...els.queue.children];
}

function queueTime(t) {
  // Artemis: T+D/HH; Voyager: years are clearer than day count.
  if (traj.kind === 'artemis') return `T+${(t / 86400).toFixed(2).replace('.', '/')}`;
  const yrs = t / (365.25 * 86400);
  return `T+${yrs.toFixed(1)}y`;
}

// ---- Current event lookup ----
function currentEvent(t) {
  let cur = events[0];
  for (const e of events) if (t >= e.t) cur = e; else break;
  return cur;
}

// ---- Sync all UI + scene to state.t ----
function sync() {
  const t = state.t;
  const pos = sampleFn(traj.samples, t);

  els.met.textContent = formatMET(t);
  els.metSmall.textContent = 'MET ' + formatMET(t);
  els.utc.textContent = traj.kind === 'artemis'
    ? formatUTC(t)
    : new Date(traj.launch + t * 1000).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

  const r = scene.readouts(t, pos);
  els.primaryLabel.textContent = r.primary.label;
  els.primaryDist.textContent = r.primary.value;
  els.secondaryLabel.textContent = r.secondary.label;
  els.secondaryDist.textContent = r.secondary.value;

  const ev = currentEvent(t);
  els.phase.textContent = ev.phase;
  els.eventCode.textContent = ev.code;
  els.eventTitle.textContent = ev.title;
  els.eventDesc.textContent = ev.desc;

  // queue highlight
  queueItems.forEach((li, i) => {
    const et = Number(li.dataset.t);
    li.classList.toggle('active', events[i] === ev);
    li.classList.toggle('past', et < t && events[i] !== ev);
  });

  // scrubber
  els.scrub.value = String((t / state.duration) * 1000);
  els.scrub.style.setProperty('--fill', `${(t / state.duration) * 100}%`);

  // scene
  const trailCount = traj.samples.findIndex((s) => s.t > t);
  scene.update(t, scene.worldPos(pos), trailCount < 0 ? traj.samples.length : trailCount);

  drawMinimap(els.minimap, traj, t);
}

// ---- Controls ----
els.mission.addEventListener('change', () => loadMission(els.mission.value));
els.playBtn.addEventListener('click', () => {
  state.playing = !state.playing;
  els.playBtn.textContent = state.playing ? 'Pause' : 'Play';
});
els.resetBtn.addEventListener('click', () => {
  state.t = 0; state.playing = true; els.playBtn.textContent = 'Pause';
});
document.querySelectorAll('.spd').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.spd').forEach((x) => x.classList.remove('active'));
  b.classList.add('active');
  state.speed = Number(b.dataset.spd);
}));
els.scrub.addEventListener('input', () => {
  state.t = (Number(els.scrub.value) / 1000) * state.duration;
  state.playing = false; els.playBtn.textContent = 'Play';
  sync();
});
els.trueScale.addEventListener('change', () => scene.applyScale(els.trueScale.checked));
els.trails.addEventListener('change', () => scene.setTrails(els.trails.checked));
els.guides.addEventListener('change', () => scene.setGuides(els.guides.checked));
els.mode.addEventListener('change', () => {
  // Constrain the playable window to the selected phase (Artemis only).
  if (traj.kind !== 'artemis') return;
  const flyT = traj.duration * 0.5;
  if (els.mode.value === 'outbound') state.t = Math.min(state.t, flyT);
  else if (els.mode.value === 'return') state.t = Math.max(state.t, flyT);
  sync();
});

// ---- Animation loop ----
let last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (state.playing) {
    state.t += dt * BASE * state.speed;
    if (state.t >= state.duration) {
      state.t = state.duration; state.playing = false; els.playBtn.textContent = 'Play';
    }
  }
  sync();
  scene.render();
  requestAnimationFrame(loop);
}

// ---- Boot ----
loadMission('artemis');
requestAnimationFrame(loop);

// expose for debugging / verification
window.__sim = { state, get traj() { return traj; }, get scene() { return scene; }, loadMission };
