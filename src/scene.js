// The WebGL scene: starfield, Earth, Moon, reference grid, glowing free-return
// trajectory, animated trail, orbit guides, and the Orion spacecraft.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { makeEarthTexture, makeMoonTexture } from './textures.js';
import {
  SCENE_KM, R_EARTH, R_MOON, EARTH_MOON_DIST,
  STYLE_EARTH_MULT, STYLE_MOON_MULT,
} from './constants.js';
import { moonPosition } from './orbital.js';

// km -> world units
const toWorld = (km) => km / SCENE_KM;
// km vector [x,y,z] -> THREE.Vector3 (we map sim Z(up) -> three Y)
function vec(km) {
  return new THREE.Vector3(toWorld(km[0]), toWorld(km[2]), -toWorld(km[1]));
}

export class Scene {
  constructor(renderer, canvas, traj) {
    this.traj = traj;
    this.trueScale = false;
    this.renderer = renderer;
    this.canvas = canvas;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x04060c);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.01, 5000);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = toWorld(15000);
    this.controls.maxDistance = toWorld(900000);

    this._lights();
    this._stars();
    this._grid();
    this.earth = this._earth();
    this.moon = this._moon();
    this._trajectory();
    this._guides();
    this.craft = this._craft();

    this.applyScale(false);
    this.frameView();
    this.onResize();
    this._onResize = () => this.onResize();
    window.addEventListener('resize', this._onResize);
  }

  // Frame the camera so Earth sits lower-left and the free-return path sweeps
  // up and to the right toward the Moon — matching the reference composition.
  frameView() {
    const box = new THREE.Box3().setFromPoints(this.fullPath);
    const center = box.getCenter(new THREE.Vector3());
    const radius = box.getSize(new THREE.Vector3()).length() * 0.5;

    // Look slightly down from the +Y/-Z quadrant; bias target toward Earth so the
    // globe anchors the lower-left of the frame.
    this.controls.target.copy(center).multiplyScalar(0.55);
    const dist = radius * 1.55;
    this.camera.position.set(
      center.x * 0.4 + dist * 0.15,
      dist * 0.62,
      dist * 0.95
    );
    this.camera.lookAt(this.controls.target);
    this.controls.update();
  }

  _lights() {
    this.scene.add(new THREE.AmbientLight(0x223344, 1.1));
    this.sun = new THREE.DirectionalLight(0xfff4e0, 1.4);
    this.sun.position.set(1, 0.4, 0.6);
    this.scene.add(this.sun);
  }

  _stars() {
    const N = 3500;
    const pos = new Float32Array(N * 3);
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let i = 0; i < N; i++) {
      // distribute on a far sphere
      const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, r = 1500 + rnd() * 1500;
      const s = Math.sqrt(1 - u * u);
      pos[i * 3] = r * s * Math.cos(th);
      pos[i * 3 + 1] = r * u;
      pos[i * 3 + 2] = r * s * Math.sin(th);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xafc4e0, size: 1.1, sizeAttenuation: false, transparent: true, opacity: 0.8 });
    this.scene.add(new THREE.Points(geo, mat));
  }

  _grid() {
    // Reference plane grid, like the screenshot's perspective floor.
    const size = toWorld(EARTH_MOON_DIST * 1.6);
    this.grid = new THREE.GridHelper(size, 40, 0x1a3a55, 0x12273a);
    this.grid.material.transparent = true;
    this.grid.material.opacity = 0.5;
    this.grid.position.y = toWorld(-30000);
    this.scene.add(this.grid);
  }

  _earth() {
    const geo = new THREE.SphereGeometry(1, 64, 48);
    const mat = new THREE.MeshPhongMaterial({
      map: makeEarthTexture(),
      emissive: 0x0a2238,
      emissiveIntensity: 0.55,
      shininess: 12,
      specular: 0x0a2a44,
    });
    const mesh = new THREE.Mesh(geo, mat);
    this.scene.add(mesh);

    // soft atmospheric rim glow
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(1.04, 48, 32),
      new THREE.MeshBasicMaterial({ color: 0x3fa0d8, transparent: true, opacity: 0.12, side: THREE.BackSide })
    );
    mesh.add(glow);
    this.earthGlow = glow;
    return mesh;
  }

  _moon() {
    const geo = new THREE.SphereGeometry(1, 48, 32);
    const mat = new THREE.MeshPhongMaterial({ map: makeMoonTexture(), shininess: 4 });
    const mesh = new THREE.Mesh(geo, mat);
    this.scene.add(mesh);
    return mesh;
  }

  _trajectory() {
    // Full free-return path as a glowing cyan tube/line.
    const pts = this.traj.samples.map((s) => vec(s.pos));
    this.fullPath = pts;
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    this.pathLine = new THREE.Line(geo, new THREE.LineBasicMaterial({
      color: 0x45e0ee, transparent: true, opacity: 0.32,
    }));
    this.scene.add(this.pathLine);

    // Animated trail (the portion already flown) drawn brighter.
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts.length * 3), 3));
    this.trailGeo = trailGeo;
    this.trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({
      color: 0x6ff0ff, transparent: true, opacity: 0.95,
    }));
    this.scene.add(this.trail);
  }

  _guides() {
    // Moon orbit guide ring.
    const seg = 128;
    const pts = [];
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      pts.push(vec([EARTH_MOON_DIST * Math.cos(a), EARTH_MOON_DIST * Math.sin(a), 0]));
    }
    this.guides = new THREE.Group();
    const ring = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineDashedMaterial({ color: 0x2a5a7a, dashSize: toWorld(8000), gapSize: toWorld(6000), transparent: true, opacity: 0.6 })
    );
    ring.computeLineDistances();
    this.guides.add(ring);
    this.scene.add(this.guides);
  }

  _craft() {
    // Stylized Orion stack: crew capsule (cone) + service module (cylinder) + panels.
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.5, 1.4, 12),
      new THREE.MeshStandardMaterial({ color: 0x9fb3c8, metalness: 0.6, roughness: 0.4 })
    );
    body.rotation.z = Math.PI / 2;
    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(0.5, 0.7, 12),
      new THREE.MeshStandardMaterial({ color: 0xd8e2ee, metalness: 0.3, roughness: 0.5 })
    );
    cap.rotation.z = -Math.PI / 2;
    cap.position.x = 1.05;
    const panelMat = new THREE.MeshStandardMaterial({ color: 0x1d3a6b, metalness: 0.2, roughness: 0.6, emissive: 0x0a1830, side: THREE.DoubleSide });
    const pL = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.9), panelMat); pL.position.z = 1.3;
    const pR = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.9), panelMat); pR.position.z = -1.3;
    g.add(body, cap, pL, pR);

    // marker ring so the craft is findable when zoomed out
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.4, 2.7, 32),
      new THREE.MeshBasicMaterial({ color: 0x45e0ee, transparent: true, opacity: 0.5, side: THREE.DoubleSide })
    );
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    this.craftRing = ring;

    g.scale.setScalar(toWorld(6000));
    this.scene.add(g);
    return g;
  }

  applyScale(trueScale) {
    this.trueScale = trueScale;
    const eMult = trueScale ? 1 : STYLE_EARTH_MULT;
    const mMult = trueScale ? 1 : STYLE_MOON_MULT;
    this.earth.scale.setScalar(toWorld(R_EARTH) * eMult);
    this.moon.scale.setScalar(toWorld(R_MOON) * mMult);
  }

  setTrails(on) { this.trail.visible = on; this.pathLine.visible = on; }
  setGuides(on) { this.guides.visible = on; }

  // Update craft position, trail, and Moon for sim-time t (seconds) and craft world pos.
  update(t, craftWorld, trailCount) {
    // Moon world position
    const mw = vec(moonPosition(t, this.traj.phase0));
    this.moon.position.copy(mw);

    // Craft
    this.craft.position.copy(craftWorld);
    // keep marker ring facing camera
    this.craftRing.lookAt(this.camera.position);

    // Trail: copy flown portion of the path
    const arr = this.trailGeo.attributes.position.array;
    const n = Math.max(2, Math.min(trailCount, this.fullPath.length));
    for (let i = 0; i < n; i++) {
      const p = this.fullPath[i];
      arr[i * 3] = p.x; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z;
    }
    this.trailGeo.setDrawRange(0, n);
    this.trailGeo.attributes.position.needsUpdate = true;

    // gentle rotations
    this.earth.rotation.y += 0.0006;
    this.moon.rotation.y += 0.0003;
  }

  onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render() {
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  worldPos(km) { return vec(km); }

  // Distance readouts for the HUD (km). Returns { primary, secondary } labels+values.
  readouts(t, pos) {
    const earthDist = Math.hypot(pos[0], pos[1], pos[2]);
    const mp = moonPosition(t, this.traj.phase0);
    const moonDist = Math.hypot(pos[0] - mp[0], pos[1] - mp[1], pos[2] - mp[2]);
    return {
      primary: { label: 'EARTH', value: formatKm(earthDist) },
      secondary: { label: 'MOON', value: formatKm(moonDist) },
    };
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this.controls.dispose();
    this.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
      }
    });
  }
}

function formatKm(km) { return Math.round(km).toLocaleString('en-US') + ' km'; }
