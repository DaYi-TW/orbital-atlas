// Heliocentric scene for the Voyager grand tours: the Sun, planet orbit rings and
// bodies, a starfield, the probe's real flyby-anchored trajectory + animated trail,
// and the probe model. Same interface as Scene (Artemis) so main.js can swap them.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { planetPos, PLANET_A } from './ephemeris.js';

const AU = 10;                       // world units per AU (linear)
const toW = (au) => au * AU;
// ecliptic [x,y,z] (AU) -> three (x, z, -y) so the ecliptic lies on the XZ plane.
function vec(au) { return new THREE.Vector3(toW(au[0]), toW(au[2]), -toW(au[1])); }

const PLANETS = [
  { key: 'mercury', color: 0x9c8a7a, r: 0.4 },
  { key: 'venus',   color: 0xd8b878, r: 0.7 },
  { key: 'earth',   color: 0x3fa0d8, r: 0.7 },
  { key: 'mars',    color: 0xc1502e, r: 0.5 },
  { key: 'jupiter', color: 0xd9a066, r: 2.2 },
  { key: 'saturn',  color: 0xe0c896, r: 1.9 },
  { key: 'uranus',  color: 0x9fe0e6, r: 1.3 },
  { key: 'neptune', color: 0x4060c8, r: 1.3 },
];

export class SolarScene {
  constructor(renderer, canvas, traj) {
    this.traj = traj;          // { samples (AU), launch, ... }
    this.renderer = renderer;
    this.canvas = canvas;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x03040a);
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100000);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = toW(0.5);
    this.controls.maxDistance = toW(800);

    this._lights();
    this._stars();
    this._sun();
    this._planets();
    this._trajectory();
    this.craft = this._craft();

    this.applyScale(false);
    this.frameView();
    this.onResize();
    this._onResize = () => this.onResize();
    window.addEventListener('resize', this._onResize);
  }

  _lights() {
    this.scene.add(new THREE.AmbientLight(0x556070, 0.6));
    this.sunLight = new THREE.PointLight(0xfff0d0, 3.2, 0, 0.0);
    this.scene.add(this.sunLight);
  }

  _stars() {
    const N = 4000;
    const pos = new Float32Array(N * 3);
    let seed = 11;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let i = 0; i < N; i++) {
      const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, r = 3000 + rnd() * 3000;
      const s = Math.sqrt(1 - u * u);
      pos[i * 3] = r * s * Math.cos(th); pos[i * 3 + 1] = r * u; pos[i * 3 + 2] = r * s * Math.sin(th);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xaec2e0, size: 1.0, sizeAttenuation: false, transparent: true, opacity: 0.8 })));
  }

  _sun() {
    // Kept well inside Earth's 1 AU (=10 world-unit) orbit so the launch point
    // at Earth reads as separate from the Sun rather than buried in its glow.
    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(toW(0.25), 32, 24),
      new THREE.MeshBasicMaterial({ color: 0xffe08a })
    );
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(toW(0.5), 32, 24),
      new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.18, side: THREE.BackSide })
    );
    sun.add(glow);
    this.scene.add(sun);
    this.sun = sun;
  }

  _planets() {
    this.guides = new THREE.Group();
    this.planetMeshes = [];
    const seg = 160;
    for (const p of PLANETS) {
      const a = PLANET_A[p.key];
      // orbit ring (circular guide at mean distance)
      const pts = [];
      for (let i = 0; i <= seg; i++) {
        const ang = (i / seg) * Math.PI * 2;
        pts.push(new THREE.Vector3(toW(a * Math.cos(ang)), 0, toW(a * Math.sin(ang))));
      }
      const ring = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0x2a4a6a, transparent: true, opacity: 0.5 })
      );
      this.guides.add(ring);

      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(1, 24, 16),
        new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.8, metalness: 0.1, emissive: new THREE.Color(p.color).multiplyScalar(0.12) })
      );
      this.scene.add(mesh);
      this.planetMeshes.push({ ...p, mesh });
    }
    this.scene.add(this.guides);
  }

  _trajectory() {
    const pts = this.traj.samples.map((s) => vec(s.pos));
    this.fullPath = pts;
    this.pathLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x45e0ee, transparent: true, opacity: 0.3 })
    );
    this.scene.add(this.pathLine);

    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts.length * 3), 3));
    this.trailGeo = trailGeo;
    this.trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0x7ff0ff, transparent: true, opacity: 0.95 }));
    this.scene.add(this.trail);
  }

  _craft() {
    const g = new THREE.Group();
    // high-gain dish + bus, evoking the Voyager spacecraft
    const dish = new THREE.Mesh(
      new THREE.CircleGeometry(1.4, 24),
      new THREE.MeshStandardMaterial({ color: 0xe8eef6, metalness: 0.3, roughness: 0.5, side: THREE.DoubleSide })
    );
    const bus = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.5, 0.5, 10),
      new THREE.MeshStandardMaterial({ color: 0xb0bccc, metalness: 0.5, roughness: 0.4 })
    );
    bus.position.y = -0.6;
    const boom = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 4, 6),
      new THREE.MeshStandardMaterial({ color: 0x888f9a })
    );
    boom.rotation.z = Math.PI / 2; boom.position.x = 2;
    g.add(dish, bus, boom);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(3, 3.4, 32),
      new THREE.MeshBasicMaterial({ color: 0x45e0ee, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    this.craftRing = ring;
    g.add(ring);
    // The probe is physically a speck at solar-system scale; keep it tiny but
    // leave the marker ring so it stays findable when zoomed out.
    g.scale.setScalar(0.6);
    this.scene.add(g);
    return g;
  }

  applyScale(trueScale) {
    // "True scale" shrinks planets to ~real size relative to AU (tiny);
    // stylized mode enlarges them so they read.
    this.trueScale = trueScale;
    for (const p of this.planetMeshes) {
      const base = trueScale ? p.r * 0.15 : p.r;
      p.mesh.scale.setScalar(base * 0.6);
    }
  }

  setTrails(on) { this.trail.visible = on; this.pathLine.visible = on; }
  setGuides(on) { this.guides.visible = on; }

  frameView() {
    // Open framed on the inner solar system (out to ~Saturn) so the Earth launch
    // point and the early flybys read clearly, rather than zooming straight out
    // to the ~163 AU interstellar leg where the whole planetary system is a dot.
    // The user can drag out to see the full grand tour (maxDistance allows it).
    this.controls.target.set(0, 0, 0);
    const dist = toW(12); // ~12 AU framing — covers Sun, Earth, Jupiter, Saturn
    this.camera.position.set(dist * 0.25, dist * 0.7, dist * 0.85);
    this.camera.lookAt(0, 0, 0);
    this.controls.update();
  }

  // place planets at their real position for sim time t (s after launch)
  update(t, craftWorld, trailCount) {
    const ms = this.traj.launch + t * 1000;
    for (const p of this.planetMeshes) {
      p.mesh.position.copy(vec(planetPos(p.key, ms)));
      p.mesh.rotation.y += 0.01;
    }
    this.sun.rotation.y += 0.002;

    this.craft.position.copy(craftWorld);
    this.craftRing.lookAt(this.camera.position);

    const arr = this.trailGeo.attributes.position.array;
    const n = Math.max(2, Math.min(trailCount, this.fullPath.length));
    for (let i = 0; i < n; i++) {
      const p = this.fullPath[i];
      arr[i * 3] = p.x; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z;
    }
    this.trailGeo.setDrawRange(0, n);
    this.trailGeo.attributes.position.needsUpdate = true;
  }

  readouts(t, pos) {
    const sunDist = Math.hypot(pos[0], pos[1], pos[2]);
    // distance to Earth (Voyager downlink range)
    const ms = this.traj.launch + t * 1000;
    const e = planetPos('earth', ms);
    const earthDist = Math.hypot(pos[0] - e[0], pos[1] - e[1], pos[2] - e[2]);
    return {
      primary: { label: 'SUN', value: sunDist.toFixed(2) + ' AU' },
      secondary: { label: 'EARTH', value: earthDist.toFixed(2) + ' AU' },
    };
  }

  worldPos(au) { return vec(au); }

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
