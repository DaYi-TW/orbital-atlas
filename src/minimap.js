// Small 2D top-down overview map, drawn on a canvas. Mission-agnostic: it
// autoscales from the trajectory's own X/Y extent so it works for both the
// Earth-Moon free return (km) and the heliocentric Voyager tours (AU).
import { EARTH_MOON_DIST } from './constants.js';

export function drawMinimap(canvas, traj, t) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  if (traj.kind === 'voyager') return drawVoyagerMap(ctx, w, h, traj, t);
  return drawArtemisMap(ctx, w, h, traj, t);
}

function drawArtemisMap(ctx, w, h, traj, t) {
  const pad = 16;
  const span = EARTH_MOON_DIST * 1.15;
  // project sim X/Y (top-down) into canvas; Earth at center-left.
  const cx = pad + 18, cy = h / 2;
  const sc = (w - pad * 2) / span;

  // moon orbit guide
  ctx.strokeStyle = 'rgba(60,110,150,0.4)';
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.arc(cx, cy, EARTH_MOON_DIST * sc, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // trajectory
  ctx.strokeStyle = '#45e0ee';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  traj.samples.forEach((s, i) => {
    const x = cx + s.pos[0] * sc, y = cy - s.pos[1] * sc;
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  });
  ctx.stroke();

  // Earth
  ctx.fillStyle = '#3fa0d8';
  ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#9fb0c8'; ctx.font = '9px monospace';
  ctx.fillText('EARTH', cx + 8, cy - 6);

  // Moon (at flyby — roughly mid mission)
  const fly = traj.samples[Math.floor(traj.samples.length * 0.5)];
  const mx = cx + fly.pos[0] * sc, my = cy - fly.pos[1] * sc;
  ctx.fillStyle = '#cfd3da';
  ctx.beginPath(); ctx.arc(mx, my, 3, 0, Math.PI * 2); ctx.fill();
  ctx.fillText('MOON', mx - 28, my + 4);

  drawCraftMarker(ctx, traj, t, cx, cy, sc, sc, true);
}

// Heliocentric top-down: Sun at center, trajectory autoscaled to the canvas.
function drawVoyagerMap(ctx, w, h, traj, t) {
  const pad = 14;
  const cx = w / 2, cy = h / 2;
  // symmetric autoscale around the Sun from the path extent
  let ext = 1;
  for (const s of traj.samples) ext = Math.max(ext, Math.abs(s.pos[0]), Math.abs(s.pos[1]));
  const sc = (Math.min(w, h) / 2 - pad) / ext;

  // a couple of reference rings (Jupiter ~5.2, Neptune ~30 AU) for scale
  ctx.strokeStyle = 'rgba(60,110,150,0.35)';
  ctx.setLineDash([3, 3]);
  for (const a of [5.2, 30.07]) {
    if (a * sc > 4) { ctx.beginPath(); ctx.arc(cx, cy, a * sc, 0, Math.PI * 2); ctx.stroke(); }
  }
  ctx.setLineDash([]);

  // trajectory
  ctx.strokeStyle = '#45e0ee';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  traj.samples.forEach((s, i) => {
    const x = cx + s.pos[0] * sc, y = cy - s.pos[1] * sc;
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  });
  ctx.stroke();

  // Sun
  ctx.fillStyle = '#ffe08a';
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#9fb0c8'; ctx.font = '9px monospace';
  ctx.fillText('SUN', cx + 7, cy - 5);

  drawCraftMarker(ctx, traj, t, cx, cy, sc, sc, false);
}

function drawCraftMarker(ctx, traj, t, cx, cy, scx, scy) {
  let lo = 0, hi = traj.samples.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (traj.samples[m].t <= t) lo = m; else hi = m; }
  const cur = traj.samples[lo];
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(cx + cur.pos[0] * scx, cy - cur.pos[1] * scy, 2.5, 0, Math.PI * 2);
  ctx.fill();
}
