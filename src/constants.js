// Physical constants (SI-ish, distances in km, time in seconds).
export const MU_EARTH = 398600.4418;   // km^3/s^2  Earth gravitational parameter
export const MU_MOON  = 4902.800066;   // km^3/s^2  Moon gravitational parameter
export const R_EARTH  = 6371;          // km  mean radius
export const R_MOON   = 1737.4;        // km  mean radius
export const EARTH_MOON_DIST = 384400; // km  mean semi-major axis of Moon's orbit
export const MOON_PERIOD = 27.321661 * 86400; // s  sidereal month

// Scene scaling: km -> world units. 1 world unit = SCENE_KM km.
// Tuned so the Earth-Moon system fits the viewport comfortably (non-true-scale).
export const SCENE_KM = 8000;

// In non-true-scale ("stylized") mode the bodies are drawn larger than reality
// so they read on screen. These are radius multipliers applied on top of SCENE_KM.
export const STYLE_EARTH_MULT = 3.2;
export const STYLE_MOON_MULT = 4.5;
