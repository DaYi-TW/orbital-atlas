// Low-precision planetary positions in the ecliptic plane, good enough to place
// the Voyager flyby waypoints where the planets actually were. Based on Standish's
// mean Keplerian elements (J2000) with linear rates; we only use the in-plane
// (heliocentric ecliptic X/Y) projection since the Voyager tour stayed near the
// ecliptic. Distances in AU.

const DEG = Math.PI / 180;

// a(AU), e, i(deg), L(deg meanLongitude), wbar(deg longOfPeri), Omega(deg ascNode)
// and their per-century rates. Source: JPL "Keplerian Elements 1800-2050".
const ELEM = {
  mercury: [0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593,
            0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
  venus:   [0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255,
            0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418],
  earth:   [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0,
            0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0],
  mars:    [1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891,
            0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
  jupiter: [5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909,
            -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  saturn:  [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448,
            -0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
  uranus:  [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.95427630, 74.01692503,
            -0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
  neptune: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574,
            0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664],
};

function solveKepler(M, e) {
  let E = M;
  for (let i = 0; i < 8; i++) E = E - (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  return E;
}

// Julian centuries past J2000 from a JS Date (UTC ms).
function centuries(ms) {
  const J2000 = Date.UTC(2000, 0, 1, 12, 0, 0);
  return (ms - J2000) / (86400000 * 36525);
}

// Heliocentric ecliptic position [x, y, z] in AU for a planet at time `ms`.
export function planetPos(name, ms) {
  const T = centuries(ms);
  const e0 = ELEM[name];
  const a = e0[0] + e0[6] * T;
  const e = e0[1] + e0[7] * T;
  const I = (e0[2] + e0[8] * T) * DEG;
  const L = (e0[3] + e0[9] * T) * DEG;
  const wbar = (e0[4] + e0[10] * T) * DEG;
  const Omega = (e0[5] + e0[11] * T) * DEG;

  const w = wbar - Omega;          // argument of perihelion
  let M = L - wbar;
  M = ((M + Math.PI) % (2 * Math.PI)) - Math.PI;
  const E = solveKepler(M, e);

  // position in orbital plane
  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);

  // rotate into ecliptic
  const cw = Math.cos(w), sw = Math.sin(w);
  const cO = Math.cos(Omega), sO = Math.sin(Omega);
  const cI = Math.cos(I), sI = Math.sin(I);

  const x = (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp;
  const y = (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp;
  const z = (sw * sI) * xp + (cw * sI) * yp;
  return [x, y, z];
}

// Mean heliocentric distance (AU) used to draw orbit guide rings.
export const PLANET_A = {
  mercury: 0.387, venus: 0.723, earth: 1.0, mars: 1.524,
  jupiter: 5.203, saturn: 9.537, uranus: 19.189, neptune: 30.07,
};
