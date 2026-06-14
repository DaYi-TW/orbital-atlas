// Artemis II mission event timeline (free-return profile).
//
// Artemis II is the first crewed Artemis flight: a ~10-day free-return around the
// Moon aboard Orion. The real plan begins with two Earth orbits, a translunar
// injection (TLI) burn, an outbound coast of ~4 days, a lunar far-side flyby
// (~9,200+ km altitude), and a free-return coast home to splashdown.
//
// Times here are expressed as fractions of the simulated time-of-flight so they
// stay aligned with the propagated trajectory in orbital.js. The labels, codes,
// and descriptions mirror NASA's published flight sequence.

export const EPOCH_UTC = Date.UTC(2026, 3, 2, 0, 0, 0); // launch reference: 2026-04-02 00:00 UTC

// frac: 0..1 of total time-of-flight. code: short tag. phase: telemetry phase name.
export const EVENTS = [
  {
    frac: 0.00, code: 'SEP', phase: 'Orbital insertion',
    title: 'Orion/ICPS separation',
    desc: 'Orion separates from the interim cryogenic propulsion stage in high Earth orbit.',
  },
  {
    frac: 0.04, code: 'TLI', phase: 'Translunar injection',
    title: 'Translunar injection',
    desc: 'Five minute fifty five second burn placed Integrity on the free-return path.',
  },
  {
    frac: 0.22, code: 'OCB-1', phase: 'Outbound coast',
    title: 'Outbound correction burn',
    desc: 'First outbound trajectory correction refines the lunar approach corridor.',
  },
  {
    frac: 0.40, code: 'LSOI', phase: 'Lunar approach',
    title: 'Lunar SOI entry',
    desc: 'Orion crosses into the Moon’s sphere of influence; lunar gravity now dominates.',
  },
  {
    frac: 0.50, code: 'PERILUNE', phase: 'Lunar flyby',
    title: 'Closest lunar approach',
    desc: 'Far-side perilune passage; the free-return geometry slingshots Integrity homeward.',
  },
  {
    frac: 0.62, code: 'MAXE', phase: 'Return coast',
    title: 'Maximum Earth distance',
    desc: 'Apogee of the return arc — the farthest Orion travels from Earth this mission.',
  },
  {
    frac: 0.80, code: 'RCB-1', phase: 'Return coast',
    title: 'Return correction burn 1',
    desc: 'Inbound correction tightens the entry corridor for atmospheric interface.',
  },
  {
    frac: 0.97, code: 'EI', phase: 'Entry',
    title: 'Entry interface',
    desc: 'Orion reaches the atmospheric interface for a skip-entry and Pacific splashdown.',
  },
];

// Resolve event frac -> seconds for a given total duration.
export function eventTimes(duration) {
  return EVENTS.map((e) => ({ ...e, t: e.frac * duration }));
}

// Format MET as "T+D/HH:MM:SS".
export function formatMET(seconds) {
  const sign = seconds < 0 ? '-' : '+';
  let s = Math.abs(Math.floor(seconds));
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  return `T${sign}${d}/${pad(h)}:${pad(m)}:${pad(s)}`;
}

// Format UTC wall clock from MET seconds.
export function formatUTC(seconds) {
  const d = new Date(EPOCH_UTC + seconds * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} `
       + `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} UTC`;
}

function pad(n) { return String(n).padStart(2, '0'); }

export function formatKm(km) {
  return Math.round(km).toLocaleString('en-US') + ' km';
}
