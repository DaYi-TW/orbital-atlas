# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A WebGL **deep-space trajectory visualizer** with a mission-control HUD, built with Vite + Three.js (no backend, no external runtime assets — textures are generated procedurally on canvas). A top-bar mission selector swaps between three trajectories, sharing one GL renderer and HUD:
- **Artemis II free return** — a physics-propagated path around the Moon and back (`buildFreeReturn` + `Scene`, Earth-Moon frame, km).
- **Voyager 1 / Voyager 2 grand tours** — real flyby-date waypoints anchored to actual planetary positions, splined into a heliocentric path coasting into interstellar space (`buildVoyager` + `SolarScene`, Sun-centered, AU).

## Commands

- `npm run dev` — start the Vite dev server (defaults to port 5173; **5173 may be taken by another local app**, so prefer `npx vite --port <free-port> --strictPort` when verifying).
- `npm run build` — production build to `dist/` (also the fastest way to catch import/syntax errors across modules).
- `npm run preview` — serve the built bundle.

### Visual verification (no manual browser step)
Playwright (chromium) is installed as a dev dependency. To screenshot/drive the running app, write a throwaway `*.mjs` that imports `playwright`, navigates to the dev-server URL, and uses `window.__sim` (exposed by `main.js`) to jump the clock: `window.__sim.state.t = window.__sim.traj.duration * 0.5`. Mouse-drag in the canvas to confirm OrbitControls. Delete the script when done.

## Architecture

The data flows in one direction: **trajectory is computed once at startup**, then the sim clock drives both the scene and the HUD each frame.

- **`src/orbital.js`** — the physics core. `buildFreeReturn()` runs an RK4 integration of the spacecraft under Earth + Moon point-mass gravity (restricted three-body, Moon on a circular orbit) and does a narrow targeting sweep over injection speed and Moon phase to find a real free-return (close far-side flyby **and** return to Earth). Returns sampled state vectors. `sampleAt()` does Catmull-Rom interpolation between samples (mirrors JPL Horizons Hermite interpolation). **Distances are km, time is seconds, velocities km/s throughout.** Changing the targeting seeds/ranges here is delicate — re-verify `minMoon` (~9–12k km), `maxEarth` (>384,400 km), and that the path returns near Earth.
- **`src/constants.js`** — physical constants (μ, radii, Earth-Moon distance) and **scene scaling**. `SCENE_KM` is the km-per-world-unit factor; `STYLE_*_MULT` enlarge the bodies in non-true-scale mode so they read on screen.
- **`src/mission.js`** — the event timeline (`EVENTS`, keyed by `frac` of total flight), phase names, and MET/UTC/distance formatters. Event/phase shown in the HUD is whichever event's time the clock has most recently passed.
- **`src/scene.js`** — the `Scene` class: starfield, Earth (procedural texture + atmosphere glow), Moon, grid plane, the glowing trajectory line + animated flown-trail, dashed Moon-orbit guide, and the Orion model. `frameView()` positions the camera from the path's bounding box (Earth anchored low, path sweeping toward the Moon). Coordinate mapping: sim `[x,y,z]` → world `(x, z, -y)` via `vec()`, so the sim's Z-up plane becomes Three's Y-up.
- **`src/textures.js`** — procedural canvas textures (Earth grid+continents, cratered Moon). No image files to load.
- **`src/ephemeris.js`** — low-precision Keplerian planet positions (JPL "Keplerian Elements 1800–2050", all 8 planets) used to anchor the Voyager flyby waypoints where the planets actually were, and to place/animate planet bodies in `SolarScene`. Heliocentric ecliptic [x,y,z] in **AU**. **`ELEM` must contain every planet `SolarScene` draws** — a missing entry crashes `planetPos`.
- **`src/voyager.js`** — mission data (`MISSIONS`: real launch/flyby dates, events, `escapeSign` for the final out-of-ecliptic deflection). `buildVoyager('voyager1'|'voyager2')` delegates to `voyagerPhysics.js`. Returns `{samples (AU), events, duration, launch, label, maxDist, kind:'voyager'}`. `sampleAtAU()` is its position interpolant.
- **`src/voyagerPhysics.js`** — the Voyager physics core: a real RK4 integration under **Sun point-mass gravity** (AU/second frame, `MU_SUN_AU`). Each leg is **Lambert-targeted** (universal-variable solver) so the probe genuinely arrives at the next planet on its true flyby date; the final flyby applies a real **gravity assist** (rotate the incoming v-infinity by the bend angle δ from `MU_PLANET_AU`/`FLYBY_RP_AU`) to fling the probe out of the ecliptic — **north for V1 (Titan), south for V2 (Neptune pole), per `escapeSign`**. No Catmull-Rom spline (the old spline overshot the out-of-plane axis, faking a "rises then dives" path). Verified: all flybys hit (miss≈0), V1 escapes to Z≈+103 AU, V2 to Z≈−91 AU, no overshoot.
- **`src/solarScene.js`** — the `SolarScene` class: Sun, planet orbit rings + animated bodies, starfield, the probe's flyby-anchored trajectory + trail, and a Voyager-style probe model. **Mirrors the `Scene` interface** so `main.js` can swap them: same `(renderer, canvas, traj)` ctor, `update`/`render`/`applyScale`/`setTrails`/`setGuides`/`frameView`/`worldPos`/`readouts`/`dispose`. AU→world via `AU=10`, ecliptic [x,y,z]→three `(x, z, -y)`.
- **`src/minimap.js`** — mission-agnostic top-down 2D overview to a `<canvas>`; branches on `traj.kind` (Earth-Moon km map vs. Sun-centered autoscaled AU map).
- **`src/main.js`** — wiring. Creates **one shared `WebGLRenderer`** on `#scene`; `loadMission(key)` disposes the old scene, builds the selected trajectory + scene (`Scene` for Artemis, `SolarScene` for Voyager), picks the sampler (`sampleAt`/`sampleAtAU`), rebuilds the mission queue, and retitles/relabels the HUD. `sync()` is mission-agnostic: it reads `traj.kind` and `scene.readouts(t,pos)` (`{primary,secondary}` label+value pairs) so the same DOM drives km or AU. Owns the sim `state` (`t`, `playing`, `speed`), runs the rAF loop. The bottom `#mode` (Full/Outbound/Return) is Artemis-only and hidden for Voyager. Exposes `window.__sim` (`state`, `traj`, `scene`, `loadMission`) for debugging/verification.

`index.html` holds the full HUD layout (top bar, left telemetry, right mission-data panels, bottom playback bar); `src/style.css` is the dark mission-control theme.

## Gotchas

- `three/addons/*` is aliased to `three/examples/jsm/*` in `vite.config.js` — keep that alias if you add addon imports (e.g. controls, loaders).
- The sim-time-to-real-time mapping lives in `main.js` (`BASE`, set per-mission by `basePlayback`): every mission plays in ~46s at 5×, regardless of real duration. Adjust there, not in the scene.
- Procedural textures and `frameView()` depend on `traj` being built first; the constructor order in `Scene`/`SolarScene` matters.
- `Scene` and `SolarScene` are interface-compatible by contract, not by a shared base class — if you add a method `main.js` calls on the active scene, add it to **both**.
- `window.__sim.traj`/`.scene` are getters (they change on mission swap); read them fresh, don't cache. To verify a Voyager view, `window.__sim.loadMission('voyager1')` then set `state.t`.
