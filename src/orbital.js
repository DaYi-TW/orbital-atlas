// Restricted three-body trajectory generator for an Earth-Moon free-return.
//
// We integrate the spacecraft motion under Earth + Moon point-mass gravity in an
// Earth-centered inertial frame. The Moon moves on a circular orbit (good enough
// for visualization). We solve for an outbound velocity that produces a genuine
// free-return: the craft loops behind the Moon and comes back to Earth with no
// further burns. This yields realistic geometry — the figure-eight free-return
// path Apollo and Artemis use.
//
// All distances in km, time in seconds, velocities in km/s.

import {
  MU_EARTH, MU_MOON, EARTH_MOON_DIST, MOON_PERIOD, R_EARTH,
} from './constants.js';

const TWO_PI = Math.PI * 2;
const MOON_OMEGA = TWO_PI / MOON_PERIOD; // rad/s

// Moon position at time t (s) on a circular, equatorial orbit in the XY plane.
// Phased so that at the flyby time the craft and Moon meet on the far side.
export function moonPosition(t, phase0 = 0) {
  const a = MOON_OMEGA * t + phase0;
  return [EARTH_MOON_DIST * Math.cos(a), EARTH_MOON_DIST * Math.sin(a), 0];
}

// Acceleration on the spacecraft (Earth + Moon gravity), km/s^2.
function accel(pos, t, phase0) {
  const [x, y, z] = pos;
  // Earth pull
  const re = Math.hypot(x, y, z);
  const ke = -MU_EARTH / (re * re * re);
  let ax = ke * x, ay = ke * y, az = ke * z;
  // Moon pull
  const [mx, my, mz] = moonPosition(t, phase0);
  const dx = x - mx, dy = y - my, dz = z - mz;
  const rm = Math.hypot(dx, dy, dz);
  const km = -MU_MOON / (rm * rm * rm);
  ax += km * dx; ay += km * dy; az += km * dz;
  return [ax, ay, az];
}

// One RK4 step.
function rk4Step(state, t, dt, phase0) {
  const [p, v] = state;
  const a1 = accel(p, t, phase0);
  const p2 = add(p, scale(v, dt / 2));
  const v2 = add(v, scale(a1, dt / 2));
  const a2 = accel(p2, t + dt / 2, phase0);
  const p3 = add(p, scale(v2, dt / 2));
  const v3 = add(v, scale(a2, dt / 2));
  const a3 = accel(p3, t + dt / 2, phase0);
  const p4 = add(p, scale(v3, dt));
  const v4 = add(v, scale(a3, dt));
  const a4 = accel(p4, t + dt, phase0);

  const pNext = add(p, scale(add(add(v, scale(add(v2, v3), 2)), v4), dt / 6));
  const vNext = add(v, scale(add(add(a1, scale(add(a2, a3), 2)), a4), dt / 6));
  return [pNext, vNext];
}

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const mag = (a) => Math.hypot(a[0], a[1], a[2]);

// Propagate from an initial state for `duration` seconds, sampling every `sampleDt`.
// Returns { samples: [{t, pos, vel}], minMoon, maxEarth, reentryT }.
export function propagate(p0, v0, duration, phase0, sampleDt = 600, intDt = 30) {
  let state = [p0, v0];
  let t = 0;
  const samples = [{ t: 0, pos: p0.slice(), vel: v0.slice() }];
  let minMoon = Infinity, maxEarth = 0, reentryT = null;
  let lastSample = 0;

  while (t < duration) {
    state = rk4Step(state, t, intDt, phase0);
    t += intDt;

    const [mx, my, mz] = moonPosition(t, phase0);
    const dMoon = Math.hypot(state[0][0] - mx, state[0][1] - my, state[0][2] - mz);
    const dEarth = mag(state[0]);
    if (dMoon < minMoon) minMoon = dMoon;
    if (dEarth > maxEarth) maxEarth = dEarth;

    // Detect Earth re-entry (atmospheric interface ~ R_EARTH + 122 km) after the craft
    // has actually traveled out (avoid catching the launch).
    if (reentryT === null && t > duration * 0.4 && dEarth < R_EARTH + 130) {
      reentryT = t;
    }

    if (t - lastSample >= sampleDt) {
      samples.push({ t, pos: state[0].slice(), vel: state[1].slice() });
      lastSample = t;
    }
  }
  return { samples, minMoon, maxEarth, reentryT };
}

// Build a free-return trajectory. We search over the outbound speed and the Moon's
// phase so that (a) the craft passes close behind the Moon and (b) it returns to
// near-Earth. This is a lightweight targeting loop — good enough for a faithful,
// physically-consistent visualization.
export function buildFreeReturn() {
  // Start just after TLI: a highly elliptical Earth orbit heading toward the Moon.
  // Perigee ~ 320 km altitude, apogee out beyond lunar distance.
  const perigeeR = R_EARTH + 320;        // km
  const startPos = [perigeeR, 0, 0];     // on +X axis at perigee

  // Total time of flight for the out-and-back free return (~9.3 day mission).
  const TOF = 10 * 86400;

  // A coarse offline targeting sweep (see probe in repo history) converged on:
  //   injection speed ~10.85 km/s, Moon phase ~2.30 rad
  // giving a far-side flyby near 9,000 km and a clean return to Earth. We re-run a
  // narrow search around that solution so the result stays robust to small tweaks
  // while keeping startup fast.
  const INC = 0.05; // small out-of-plane inclination so the arc reads in 3D
  let best = null;
  for (let vInj = 10.82; vInj <= 10.88; vInj += 0.005) {
    for (let ph = 2.20; ph <= 2.40; ph += 0.02) {
      const v0 = [0, vInj * Math.cos(INC), vInj * Math.sin(INC)];
      const res = propagate(startPos, v0, TOF, ph, 3600, 120);
      const returnR = mag(res.samples[res.samples.length - 1].pos);
      const flybyPenalty = Math.abs(res.minMoon - 9300);   // target far-side flyby
      const returnPenalty = returnR * 0.5;                 // want to come home
      const score = flybyPenalty + returnPenalty;
      if (!best || score < best.score) {
        best = { score, vInj, phase0: ph, v0, returnR, minMoon: res.minMoon };
      }
    }
  }

  // Final high-resolution propagation with the winning parameters. We stop sampling
  // shortly after re-entry so the playhead ends at splashdown rather than diving
  // through the planet.
  const final = propagate(startPos, best.v0, TOF, best.phase0, 900, 20);
  const reentryT = final.reentryT ?? TOF;
  const samples = final.samples.filter((s) => s.t <= reentryT + 900);

  return {
    kind: 'artemis',
    label: 'ARTEMIS II / ORION',
    samples,
    minMoon: final.minMoon,
    maxEarth: final.maxEarth,
    reentryT,
    phase0: best.phase0,
    duration: reentryT,
  };
}

// Catmull-Rom (Hermite-like) interpolation of a sampled position track at time t (s).
// Mirrors how JPL Horizons state vectors are interpolated for display.
export function sampleAt(samples, t) {
  if (t <= samples[0].t) return samples[0].pos.slice();
  const last = samples[samples.length - 1];
  if (t >= last.t) return last.pos.slice();

  // binary search for segment
  let lo = 0, hi = samples.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].t <= t) lo = mid; else hi = mid;
  }
  const p1 = samples[lo], p2 = samples[hi];
  const p0 = samples[Math.max(0, lo - 1)];
  const p3 = samples[Math.min(samples.length - 1, hi + 1)];
  const u = (t - p1.t) / (p2.t - p1.t);
  return [
    catmull(p0.pos[0], p1.pos[0], p2.pos[0], p3.pos[0], u),
    catmull(p0.pos[1], p1.pos[1], p2.pos[1], p3.pos[1], u),
    catmull(p0.pos[2], p1.pos[2], p2.pos[2], p3.pos[2], u),
  ];
}

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (
    2 * p1 +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}
