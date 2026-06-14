# Orbital Atlas

An interactive WebGL visualizer of real deep-space trajectories, with a
mission-control HUD. Switch between three missions from one interface — each
trajectory is physically grounded, not hand-drawn.

![Artemis II free-return view](docs/screenshot-artemis.png)

## Missions

| Mission | What it shows | Frame |
|---------|---------------|-------|
| **Artemis II — Free Return** | An RK4-propagated free-return path around the Moon and back, under Earth + Moon point-mass gravity. A narrow targeting sweep finds a real far-side flyby (~9–12k km) that returns to Earth. | Earth-Moon, km |
| **Voyager 1 — Grand Tour** | The real Jupiter → Saturn flybys, each waypoint anchored to the planet's actual heliocentric position on the flyby date, then coasting into interstellar space. | Heliocentric, AU |
| **Voyager 2 — Grand Tour** | The full Jupiter → Saturn → Uranus → Neptune grand tour — the only spacecraft to visit all four — deflected below the ecliptic toward interstellar space. | Heliocentric, AU |

The HUD tracks MET/UTC, distances, the current mission phase/event, a clickable
event queue, and a top-down minimap — all driven by a single sim clock with
play / scrub / speed controls.

## Tech

- **Vite + Three.js**, no backend, no external runtime assets — Earth/Moon
  textures are generated procedurally on canvas, planet positions come from
  low-precision Keplerian elements (JPL "Keplerian Elements 1800–2050").
- One-directional data flow: the trajectory is computed once at startup, then
  the sim clock drives both the 3D scene and the HUD each frame.

## Run locally

```bash
npm install
npm run dev      # Vite dev server (defaults to :5173)
```

Then open the printed URL. Use the top-bar selector to switch missions.

```bash
npm run build    # production build to dist/
npm run preview  # serve the built bundle
```

## Deploy

This is a static site (Vite builds to `dist/`). `zbpack.json` pins it as a
static deployment for [Zeabur](https://zeabur.com):

```bash
npx zeabur@latest deploy
```

Any static host works — point it at `npm run build` with output dir `dist`.

## Architecture

See [`CLAUDE.md`](CLAUDE.md) for a full module-by-module breakdown. In short:

- `src/orbital.js` — Artemis free-return physics (RK4 propagation + targeting).
- `src/ephemeris.js` — Keplerian planet positions (AU).
- `src/voyager.js` — Voyager grand-tour trajectories from real flyby dates.
- `src/scene.js` / `src/solarScene.js` — the two interchangeable 3D scenes
  (Earth-Moon vs. heliocentric), sharing one interface.
- `src/main.js` — wiring: one shared renderer, `loadMission()` swaps scenes,
  a mission-agnostic `sync()` drives the HUD.
