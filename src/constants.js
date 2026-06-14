// Physical constants (SI-ish, distances in km, time in seconds).
export const MU_EARTH = 398600.4418;   // km^3/s^2  Earth gravitational parameter
export const MU_MOON  = 4902.800066;   // km^3/s^2  Moon gravitational parameter
export const R_EARTH  = 6371;          // km  mean radius
export const R_MOON   = 1737.4;        // km  mean radius
export const EARTH_MOON_DIST = 384400; // km  mean semi-major axis of Moon's orbit
export const MOON_PERIOD = 27.321661 * 86400; // s  sidereal month

// --- Heliocentric (Voyager) constants, AU + seconds ---
export const AU_KM = 1.495978707e8;            // km per astronomical unit
// Solar gravitational parameter expressed in AU^3/s^2 (= 1.327e11 km^3/s^2 / AU^3).
// Verified: circular v at 1 AU = 29.78 km/s, Jupiter period = 11.87 yr.
export const MU_SUN_AU = 1.32712440018e11 / (AU_KM ** 3); // ≈ 3.964e-14 AU^3/s^2
// Planetary gravitational parameters in AU^3/s^2 (for flyby gravity-assist turning).
export const MU_PLANET_AU = {
  jupiter: 1.26686534e8 / (AU_KM ** 3),
  saturn:  3.7931187e7  / (AU_KM ** 3),
  uranus:  5.793939e6   / (AU_KM ** 3),
  neptune: 6.836529e6   / (AU_KM ** 3),
};
// Approx flyby periapsis radius (AU) — sets how hard each assist bends the path.
export const FLYBY_RP_AU = {
  jupiter: 350000 / AU_KM,   // V1 ~349,000 km
  saturn:  160000 / AU_KM,
  uranus:  82000  / AU_KM,
  neptune: 30000  / AU_KM,   // V2 close polar pass
};

// Scene scaling: km -> world units. 1 world unit = SCENE_KM km.
// Tuned so the Earth-Moon system fits the viewport comfortably (non-true-scale).
export const SCENE_KM = 8000;

// In non-true-scale ("stylized") mode the bodies are drawn larger than reality
// so they read on screen. These are radius multipliers applied on top of SCENE_KM.
export const STYLE_EARTH_MULT = 3.2;
export const STYLE_MOON_MULT = 4.5;
