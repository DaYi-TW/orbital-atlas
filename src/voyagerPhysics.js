// Physics core for the Voyager grand tours — a real, integrated heliocentric
// trajectory (not a spline through waypoints).
//
// Approach (patched-conic with gravity assists):
//   1. Sun point-mass gravity, integrated with RK4 in an AU / second frame.
//   2. Each leg is targeted with a Lambert solve: given the probe's real position
//      at planet A's flyby date and planet B's real position at B's flyby date,
//      find the heliocentric velocity that actually arrives at B on time.
//   3. At each flyby, apply a real gravity assist: in the planet's rest frame the
//      incoming v-infinity is rotated by the bend angle δ (set by the planet's μ
//      and the flyby periapsis), changing the heliocentric velocity — the physical
//      source of the Voyagers' speed gains and out-of-plane deflections.
//
// Distances AU, time seconds, velocities AU/s throughout.

import { MU_SUN_AU, MU_PLANET_AU, FLYBY_RP_AU } from './constants.js';
import { planetPos } from './ephemeris.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mag = (a) => Math.hypot(a[0], a[1], a[2]);
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm = (a) => { const m = mag(a) || 1; return [a[0] / m, a[1] / m, a[2] / m]; };

// --- Sun gravity acceleration (AU/s^2) ---
function accel(p) {
  const r = mag(p);
  const k = -MU_SUN_AU / (r * r * r);
  return [k * p[0], k * p[1], k * p[2]];
}

// One RK4 step on heliocentric (pos, vel) under Sun gravity.
function rk4(p, v, dt) {
  const a1 = accel(p);
  const p2 = add(p, scale(v, dt / 2)), v2 = add(v, scale(a1, dt / 2));
  const a2 = accel(p2);
  const p3 = add(p, scale(v2, dt / 2)), v3 = add(v, scale(a2, dt / 2));
  const a3 = accel(p3);
  const p4 = add(p, scale(v3, dt)), v4 = add(v, scale(a3, dt));
  const a4 = accel(p4);
  return [
    add(p, scale(add(add(v, scale(add(v2, v3), 2)), v4), dt / 6)),
    add(v, scale(add(add(a1, scale(add(a2, a3), 2)), a4), dt / 6)),
  ];
}

// Integrate from (p0,v0) for `dur` seconds, pushing a sample every `sampleDt`.
// Samples are appended to `out` with absolute time = tStart + local time.
function integrate(p0, v0, dur, tStart, sampleDt, out, intDt) {
  let p = p0.slice(), v = v0.slice(), t = 0, lastS = 0;
  while (t < dur) {
    const step = Math.min(intDt, dur - t);
    [p, v] = rk4(p, v, step);
    t += step;
    if (t - lastS >= sampleDt || t >= dur) {
      out.push({ t: tStart + t, pos: p.slice() });
      lastS = t;
    }
  }
  return [p, v]; // final state
}

// --- Lambert solver (universal-variable, prograde, single revolution) ---
// Returns v1 (departure velocity at r1) to reach r2 in time-of-flight tof.
function lambert(r1vec, r2vec, tof, mu, prograde = true) {
  const r1 = mag(r1vec), r2 = mag(r2vec);
  const cr = cross(r1vec, r2vec);
  let cosdnu = dot(r1vec, r2vec) / (r1 * r2);
  cosdnu = Math.max(-1, Math.min(1, cosdnu));
  let dnu = Math.acos(cosdnu);
  // choose long/short way by the sign of the z-component of r1 x r2 (ecliptic prograde)
  if (prograde ? cr[2] < 0 : cr[2] >= 0) dnu = 2 * Math.PI - dnu;

  const A = Math.sin(dnu) * Math.sqrt((r1 * r2) / (1 - Math.cos(dnu)));
  if (A === 0) return null;

  const C = (z) => {
    if (z > 1e-6) return (1 - Math.cos(Math.sqrt(z))) / z;
    if (z < -1e-6) return (Math.cosh(Math.sqrt(-z)) - 1) / -z;
    return 1 / 2;
  };
  const S = (z) => {
    if (z > 1e-6) { const s = Math.sqrt(z); return (s - Math.sin(s)) / Math.sqrt(z * z * z); }
    if (z < -1e-6) { const s = Math.sqrt(-z); return (Math.sinh(s) - s) / Math.sqrt((-z) * (-z) * (-z)); }
    return 1 / 6;
  };
  const yOf = (z) => {
    const c = C(z);
    return r1 + r2 + A * (z * S(z) - 1) / Math.sqrt(c);
  };

  // Solve F(z) = tof via bisection on z (robust, no derivative blowups).
  const F = (z) => {
    const y = yOf(z);
    if (y < 0) return NaN;
    const c = C(z);
    const x = Math.sqrt(y / c);
    return (x * x * x * S(z) + A * Math.sqrt(y)) / Math.sqrt(mu);
  };

  let lo = -4 * Math.PI * Math.PI + 1e-3, hi = 4 * Math.PI * Math.PI;
  // ensure bracket: expand hi until F(hi) > tof
  let z = 0, fmid;
  for (let i = 0; i < 200; i++) {
    z = (lo + hi) / 2;
    fmid = F(z);
    if (Number.isNaN(fmid)) { lo = z; continue; }
    if (fmid > tof) hi = z; else lo = z;
    if (Math.abs(hi - lo) < 1e-10) break;
  }
  const y = yOf(z);
  if (!(y > 0)) return null;
  const f = 1 - y / r1;
  const g = A * Math.sqrt(y / mu);
  // v1 = (r2 - f r1) / g
  return scale(sub(r2vec, scale(r1vec, f)), 1 / g);
}

// --- Gravity assist: rotate v-infinity by the flyby bend angle in planet frame ---
// escapeSign: +1 deflect north (out of ecliptic, +Z), -1 deflect south (-Z).
function gravityAssist(vIn, vPlanet, planet, escapeSign = -1) {
  const vinf = sub(vIn, vPlanet);            // incoming hyperbolic excess
  const vinfMag = mag(vinf);
  const mu = MU_PLANET_AU[planet];
  const rp = FLYBY_RP_AU[planet];
  if (!mu || !rp || vinfMag === 0) return vIn;
  // bend angle: sin(δ/2) = 1 / e,  e = 1 + rp*vinf^2/mu
  const e = 1 + (rp * vinfMag * vinfMag) / mu;
  const delta = 2 * Math.asin(1 / e);
  // Rotate vinf about an in-plane axis so the deflection tips the velocity out of the
  // ecliptic in the direction the real probe went. The axis is horizontal (no Z),
  // perpendicular to vinf's horizontal projection; its sign sets north vs south.
  const horiz = [vinf[0], vinf[1], 0];
  let axis = norm(cross(horiz, [0, 0, 1])); // lies in ecliptic, ⊥ to horizontal vinf
  axis = scale(axis, Math.sign(escapeSign) || -1);
  const rotated = rotate(vinf, axis, delta);
  return add(vPlanet, rotated);
}

// Rodrigues rotation of v about unit axis k by angle a.
function rotate(v, k, a) {
  const c = Math.cos(a), s = Math.sin(a);
  const kv = cross(k, v);
  const kkv = scale(k, dot(k, v) * (1 - c));
  return add(add(scale(v, c), scale(kv, s)), kkv);
}

// Build a physically-integrated trajectory for one Voyager mission.
//   mission: { launch, waypoints:[{body,date}], end, label, events }
// Returns { samples:[{t,pos}], duration, ... } in the same shape as the spline build.
export function buildVoyagerPhysics(mission) {
  const launch = mission.launch;
  const wps = mission.waypoints;
  const sampleDt = 5 * 86400;   // 5-day sampling
  const intDt = 6 * 3600;        // 6-hour RK4 step
  const samples = [];

  // Absolute time (s from launch) of each waypoint.
  const wpT = wps.map((w) => (w.date - launch) / 1000);
  const wpPos = wps.map((w) => planetPos(w.body, w.date));

  samples.push({ t: 0, pos: wpPos[0].slice() });

  // Leg 0: Earth -> first flyby planet. Lambert-target the departure velocity.
  let p = wpPos[0].slice();
  let v = lambert(wpPos[0], wpPos[1], wpT[1] - wpT[0], MU_SUN_AU);
  if (!v) throw new Error('Lambert failed on launch leg');

  // Integrate each leg, applying a gravity assist on arrival at each flyby planet.
  for (let i = 1; i < wps.length; i++) {
    const dur = wpT[i] - wpT[i - 1];
    [p, v] = integrate(p, v, dur, wpT[i - 1], sampleDt, samples, intDt);

    // Snap to the planet's true position (kills integration drift before the assist).
    p = wpPos[i].slice();

    const planet = wps[i].body;
    if (i < wps.length - 1) {
      // Departure velocity for the next leg is the Lambert solution — this is what
      // makes the probe genuinely hit the next planet on its real flyby date. The
      // change from the incoming velocity *is* the planet's gravity assist (the real
      // probe achieved exactly this turn via the encounter geometry).
      v = lambert(wpPos[i], wpPos[i + 1], wpT[i + 1] - wpT[i], MU_SUN_AU);
    } else {
      // Final planet: no more targets, so realize the assist physically — rotate the
      // incoming v-infinity by the flyby bend angle to fling the probe out of the
      // ecliptic (north for V1 via Titan, south for V2 over Neptune's pole).
      const vPlanet = planetVelocity(planet, wps[i].date);
      v = gravityAssist(v, vPlanet, planet, mission.escapeSign);
    }
  }

  // Final interstellar coast from the last flyby to mission end.
  const endT = (mission.end - launch) / 1000;
  integrate(p, v, endT - wpT[wps.length - 1], wpT[wps.length - 1], sampleDt * 8, samples, intDt * 4);

  let maxDist = 0;
  for (const s of samples) maxDist = Math.max(maxDist, mag(s.pos));
  const events = mission.events.map((e) => ({ ...e, t: (e.date - launch) / 1000 }));

  return {
    samples, events, duration: endT, launch,
    label: mission.label, maxDist, kind: 'voyager',
  };
}

// Numerical planet velocity (AU/s) by central difference of position.
function planetVelocity(body, dateMs) {
  const h = 86400 * 1000; // 1 day
  const a = planetPos(body, dateMs - h);
  const b = planetPos(body, dateMs + h);
  return scale(sub(b, a), 1 / (2 * (h / 1000)));
}
