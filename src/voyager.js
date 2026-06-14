// Voyager 1 & 2 grand-tour trajectories, built from real launch and planetary
// flyby dates. Each waypoint's position is the actual heliocentric location of the
// flyby planet on that date (via ephemeris.js); between waypoints we interpolate
// with a Catmull-Rom spline. After the last planet the probe coasts radially
// outward into interstellar space along its real asymptotic direction. Distances
// are in AU, time in seconds from launch.

import { planetPos } from './ephemeris.js';

const DAY = 86400_000; // ms

// Real mission milestones. dist = published closest-approach / heliocentric distance.
const MISSIONS = {
  voyager1: {
    label: 'VOYAGER 1',
    launch: Date.UTC(1977, 8, 5),                 // 1977-09-05
    waypoints: [
      { name: 'launch',  body: 'earth',   date: Date.UTC(1977, 8, 5) },
      { name: 'jupiter', body: 'jupiter', date: Date.UTC(1979, 2, 5) },   // 1979-03-05
      { name: 'saturn',  body: 'saturn',  date: Date.UTC(1980, 10, 12) }, // 1980-11-12
    ],
    // after Saturn, V1 was deflected ~35 deg above the ecliptic, heading outward.
    escapeDir: [0.30, -0.62, 0.72],
    end: Date.UTC(2025, 0, 1),
    events: [
      { date: Date.UTC(1977, 8, 5),   code: 'LCH', phase: 'Launch',         title: 'Launch from Cape Canaveral', desc: 'Titan IIIE / Centaur lifts Voyager 1 onto a fast Jupiter trajectory.' },
      { date: Date.UTC(1979, 2, 5),   code: 'JUP', phase: 'Jupiter flyby',  title: 'Jupiter closest approach',   desc: 'Passed ~349,000 km from Jupiter; gravity assist bends the path toward Saturn.' },
      { date: Date.UTC(1980, 10, 12), code: 'SAT', phase: 'Saturn flyby',   title: 'Saturn closest approach',    desc: 'Close Titan pass flung Voyager 1 up and out of the ecliptic plane.' },
      { date: Date.UTC(1990, 1, 14),  code: 'PBD', phase: 'Cruise',         title: 'Pale Blue Dot portrait',     desc: 'Turned back to photograph Earth from ~6 billion km — the family portrait.' },
      { date: Date.UTC(2012, 7, 25),  code: 'HP',  phase: 'Interstellar',   title: 'Heliopause crossing',        desc: 'First human-made object to enter interstellar space (~121 AU).' },
      { date: Date.UTC(2025, 0, 1),   code: 'ISM', phase: 'Interstellar',   title: 'Interstellar medium',        desc: 'Still transmitting from beyond the heliosphere, ~165+ AU from the Sun.' },
    ],
  },
  voyager2: {
    label: 'VOYAGER 2',
    launch: Date.UTC(1977, 7, 20),                // 1977-08-20
    waypoints: [
      { name: 'launch',  body: 'earth',   date: Date.UTC(1977, 7, 20) },
      { name: 'jupiter', body: 'jupiter', date: Date.UTC(1979, 6, 9) },   // 1979-07-09
      { name: 'saturn',  body: 'saturn',  date: Date.UTC(1981, 7, 25) },  // 1981-08-25
      { name: 'uranus',  body: 'uranus',  date: Date.UTC(1986, 0, 24) },  // 1986-01-24
      { name: 'neptune', body: 'neptune', date: Date.UTC(1989, 7, 25) },  // 1989-08-25
    ],
    // after Neptune, V2 dipped ~48 deg below the ecliptic.
    escapeDir: [-0.45, -0.30, -0.84],
    end: Date.UTC(2025, 0, 1),
    events: [
      { date: Date.UTC(1977, 7, 20),  code: 'LCH', phase: 'Launch',        title: 'Launch from Cape Canaveral', desc: 'Launched 16 days before Voyager 1 onto the slower grand-tour path.' },
      { date: Date.UTC(1979, 6, 9),   code: 'JUP', phase: 'Jupiter flyby', title: 'Jupiter closest approach',   desc: 'Gravity assist at Jupiter accelerates Voyager 2 toward Saturn.' },
      { date: Date.UTC(1981, 7, 25),  code: 'SAT', phase: 'Saturn flyby',  title: 'Saturn closest approach',    desc: 'Saturn assist sets up the only spacecraft visit to Uranus and Neptune.' },
      { date: Date.UTC(1986, 0, 24),  code: 'URA', phase: 'Uranus flyby',  title: 'Uranus closest approach',    desc: 'Only spacecraft ever to fly by Uranus (~81,500 km).' },
      { date: Date.UTC(1989, 7, 25),  code: 'NEP', phase: 'Neptune flyby', title: 'Neptune closest approach',   desc: 'Final planetary encounter; deflected below the ecliptic toward interstellar space.' },
      { date: Date.UTC(2018, 10, 5),  code: 'HP',  phase: 'Interstellar',  title: 'Heliopause crossing',        desc: 'Crossed into interstellar space (~119 AU), the second craft to do so.' },
      { date: Date.UTC(2025, 0, 1),   code: 'ISM', phase: 'Interstellar',  title: 'Interstellar medium',        desc: 'Still operating, ~135+ AU from the Sun on its outbound trajectory.' },
    ],
  },
};

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

// Build a sampled trajectory ({t, pos} in AU) for a Voyager mission.
export function buildVoyager(which) {
  const m = MISSIONS[which];
  const launch = m.launch;

  // Control points: each flyby planet's real position on the flyby date.
  const ctrl = m.waypoints.map((w) => ({
    t: (w.date - launch) / 1000,
    pos: planetPos(w.body, w.date),
  }));

  // Append an interstellar coast point: continue outward from the last flyby along
  // the published escape direction, out to where the probe is by `end`.
  const lastWp = m.waypoints[m.waypoints.length - 1];
  const endDist = which === 'voyager1' ? 165 : 136; // AU at ~2025
  const lp = ctrl[ctrl.length - 1].pos;
  const d = m.escapeDir;
  const dn = Math.hypot(d[0], d[1], d[2]);
  const escape = [
    lp[0] + (d[0] / dn) * endDist,
    lp[1] + (d[1] / dn) * endDist,
    lp[2] + (d[2] / dn) * endDist,
  ];
  ctrl.push({ t: (m.end - launch) / 1000, pos: escape });

  // Sample the Catmull-Rom spline through the control points.
  const samples = [];
  const SEG = 90;
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)].pos;
    const p1 = ctrl[i].pos;
    const p2 = ctrl[i + 1].pos;
    const p3 = ctrl[Math.min(ctrl.length - 1, i + 2)].pos;
    const t1 = ctrl[i].t, t2 = ctrl[i + 1].t;
    for (let s = 0; s < SEG; s++) {
      const u = s / SEG;
      samples.push({
        t: t1 + (t2 - t1) * u,
        pos: [
          catmull(p0[0], p1[0], p2[0], p3[0], u),
          catmull(p0[1], p1[1], p2[1], p3[1], u),
          catmull(p0[2], p1[2], p2[2], p3[2], u),
        ],
      });
    }
  }
  samples.push({ t: ctrl[ctrl.length - 1].t, pos: ctrl[ctrl.length - 1].pos });

  const duration = (m.end - launch) / 1000;
  const events = m.events.map((e) => ({ ...e, t: (e.date - launch) / 1000 }));

  let maxDist = 0;
  for (const s of samples) maxDist = Math.max(maxDist, Math.hypot(...s.pos));

  return { samples, events, duration, launch, label: m.label, maxDist, kind: 'voyager' };
}

// AU sample interpolation at time t (s).
export function sampleAtAU(samples, t) {
  if (t <= samples[0].t) return samples[0].pos.slice();
  const last = samples[samples.length - 1];
  if (t >= last.t) return last.pos.slice();
  let lo = 0, hi = samples.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (samples[mid].t <= t) lo = mid; else hi = mid; }
  const a = samples[lo], b = samples[hi];
  const u = (t - a.t) / (b.t - a.t);
  return [
    a.pos[0] + (b.pos[0] - a.pos[0]) * u,
    a.pos[1] + (b.pos[1] - a.pos[1]) * u,
    a.pos[2] + (b.pos[2] - a.pos[2]) * u,
  ];
}
