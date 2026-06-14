// Voyager 1 & 2 grand-tour trajectories, built from real launch and planetary
// flyby dates. The trajectory is *physically integrated* (Sun point-mass gravity,
// RK4) with each leg Lambert-targeted to hit the next planet on its real flyby
// date, and a real gravity assist at the final planet flinging the probe out of
// the ecliptic (V1 north, V2 south). See voyagerPhysics.js. Distances are in AU,
// time in seconds from launch.

import { buildVoyagerPhysics } from './voyagerPhysics.js';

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
    // after Saturn (Titan flyby) V1 was deflected north, out of the ecliptic.
    escapeDir: [0.30, -0.62, 0.72],
    escapeSign: +1, // deflect north (+Z) at the final flyby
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
    // after Neptune (north-pole pass to reach Triton) V2 dipped south, below the ecliptic.
    escapeDir: [-0.45, -0.30, -0.84],
    escapeSign: -1, // deflect south (-Z) at the final flyby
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

// Build a physically-integrated trajectory ({t, pos} in AU) for a Voyager mission.
// The heavy lifting (RK4 Sun-gravity integration, Lambert leg targeting, final
// gravity assist) lives in voyagerPhysics.js; here we just pass the mission data.
export function buildVoyager(which) {
  const m = MISSIONS[which];
  return buildVoyagerPhysics(m);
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
