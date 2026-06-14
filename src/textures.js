// Procedural canvas textures so the build has no external asset dependencies.
import * as THREE from 'three';

// Dark blue Earth with faint continents and a latitude/longitude grid baked in —
// matches the "wireframe globe" look in the reference.
export function makeEarthTexture(size = 1024) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size / 2;
  const ctx = c.getContext('2d');
  const w = c.width, h = c.height;

  // ocean gradient
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#06182e');
  g.addColorStop(0.5, '#0a2746');
  g.addColorStop(1, '#06182e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // pseudo-random continents (value-noise blobs)
  ctx.fillStyle = 'rgba(28, 86, 120, 0.55)';
  let seed = 1337;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 90; i++) {
    const cx = rnd() * w, cy = h * 0.18 + rnd() * h * 0.64;
    const r = 14 + rnd() * 70;
    ctx.beginPath();
    for (let a = 0; a <= Math.PI * 2; a += 0.4) {
      const rr = r * (0.6 + rnd() * 0.7);
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr * 0.7;
      a === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }

  // lat/long grid
  ctx.strokeStyle = 'rgba(90, 160, 200, 0.30)';
  ctx.lineWidth = 1;
  for (let lon = 0; lon <= w; lon += w / 24) {
    ctx.beginPath(); ctx.moveTo(lon, 0); ctx.lineTo(lon, h); ctx.stroke();
  }
  for (let lat = 0; lat <= h; lat += h / 12) {
    ctx.beginPath(); ctx.moveTo(0, lat); ctx.lineTo(w, lat); ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Grey cratered Moon.
export function makeMoonTexture(size = 512) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size / 2;
  const ctx = c.getContext('2d');
  const w = c.width, h = c.height;
  ctx.fillStyle = '#7d8086';
  ctx.fillRect(0, 0, w, h);
  let seed = 99;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 240; i++) {
    const cx = rnd() * w, cy = rnd() * h, r = 2 + rnd() * 16;
    const shade = rnd() > 0.5 ? 'rgba(60,62,68,0.5)' : 'rgba(150,152,158,0.5)';
    ctx.fillStyle = shade;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
