'use strict';
/* =========================================================================
   Himmel: ab und zu fliegen Vögel (2–3 in Formation) über die Karte,
   manchmal ziehen Wolken vorbei. Bei Tag werfen beide Schatten auf den Boden.
   Steht die Spielfigur unter einer Wolke, wird diese durchsichtig.
   Nur draussen und nur im Spiel.
   ========================================================================= */
const sky = { birds: [], clouds: [], tBird: 12 + Math.random() * 20, tCloud: 4 + Math.random() * 10, map: null };
const SKY_SHADOW = { x: 46, y: 170 };     // Sonne oben links: Schatten fällt nach unten rechts
const skyOn = () => mode === 'play' && !!map && map.kind !== 'room';

// sichtbarer Ausschnitt in Weltkoordinaten
function skyView() {
  const w = canvas.width / DPR / cam.zoom, h = canvas.height / DPR / cam.zoom;
  return { x0: cam.x - w / 2, y0: cam.y - h / 2, w, h };
}
// Startpunkt am Rand ausserhalb der Ansicht, Richtung quer durch die Ansicht
function skyPath(margin) {
  const v = skyView(), a = Math.random() * Math.PI * 2;
  const cx = v.x0 + v.w / 2, cy = v.y0 + v.h / 2, R = Math.hypot(v.w, v.h) / 2 + margin;
  const tx = cx + (Math.random() - 0.5) * v.w * 0.6, ty = cy + (Math.random() - 0.5) * v.h * 0.6;   // Ziel irgendwo in der Mitte
  const sx = cx + Math.cos(a) * R, sy = cy + Math.sin(a) * R;
  const d = Math.hypot(tx - sx, ty - sy) || 1;
  return { x: sx, y: sy, dx: (tx - sx) / d, dy: (ty - sy) / d, life: (R * 2 + margin) };
}

function spawnBirds() {
  const p = skyPath(120), n = 2 + (Math.random() < 0.5 ? 1 : 0), sp = 120 + Math.random() * 40;
  // V-Formation: Anführer vorne, die anderen schräg dahinter
  const slots = [[0, 0], [-38, -32], [-38, 32]].slice(0, n);
  if (n === 2 && Math.random() < 0.5) slots[1][1] = 32;
  sky.birds.push({ ...p, sp, dist: 0, members: slots.map(([b, s]) => ({ b, s, ph: Math.random() * 6, k: 0.9 + Math.random() * 0.2 })) });
}
function spawnCloud() {
  const p = skyPath(320), W = 150 + Math.random() * 130, H = W * (0.42 + Math.random() * 0.12);
  const puffs = [];
  const m = 4 + Math.floor(Math.random() * 3);
  for (let i = 0; i < m; i++) {
    const t = m === 1 ? 0.5 : i / (m - 1);
    const rx = W * (0.2 + Math.random() * 0.1) * (1 - Math.abs(t - 0.5) * 0.6);
    puffs.push({ dx: (t - 0.5) * W * 0.75, dy: -Math.sin(t * Math.PI) * H * 0.35 + (Math.random() - 0.5) * 8, rx, ry: rx * (0.75 + Math.random() * 0.15) });
  }
  puffs.push({ dx: 0, dy: H * 0.05, rx: W * 0.5, ry: H * 0.32 });   // flacher Boden der Wolke
  sky.clouds.push({ ...p, sp: 16 + Math.random() * 10, dist: 0, W, H, puffs, a: 0, shade: 0.9 + Math.random() * 0.1 });
}

function updateSky(dt) {
  if (!skyOn()) return;
  if (sky.map !== map) { sky.birds = []; sky.clouds = []; sky.map = map; }
  const night = typeof nightLevel === 'function' && typeof dayOn === 'function' && dayOn() ? nightLevel() : 0;
  if ((sky.tBird -= dt) <= 0) { sky.tBird = 25 + Math.random() * 45; if (night < 0.6) spawnBirds(); }   // nachts schlafen die Vögel
  if ((sky.tCloud -= dt) <= 0) { sky.tCloud = 30 + Math.random() * 50; if (sky.clouds.length < 2) spawnCloud(); }
  const p = world.player, pHere = playerHere();
  for (const f of [...sky.birds, ...sky.clouds]) { const s = f.sp * dt; f.x += f.dx * s; f.y += f.dy * s; f.dist += s; }
  sky.birds = sky.birds.filter(f => f.dist < f.life);
  sky.clouds = sky.clouds.filter(f => f.dist < f.life);
  // Wolke über der Figur (oder ihrem Schatten-Platz) → durchsichtig
  for (const c of sky.clouds) {
    let near = false;
    if (pHere) {
      const nx = (p.x - c.x) / (c.W / 2 + 70), ny = (p.y - 30 - c.y) / (c.H / 2 + 80);
      near = nx * nx + ny * ny < 1;
    }
    const target = near ? 0 : 0.5;   // immer mindestens halb durchsichtig
    c.a += (target - c.a) * Math.min(1, dt * (near ? 4 : 1.5));
  }
}

// Schatten (auf dem Boden, nur bei Tag) und Vögel/Wolken darüber – nach den Objekten, vor der Nacht-Schicht
function drawSky() {
  if (!skyOn() || (!sky.birds.length && !sky.clouds.length)) return;
  const day = typeof dayOn === 'function' && dayOn() ? 1 - nightLevel() : 1;
  const c = ctx;
  if (day > 0.02) {
    c.save();
    c.fillStyle = `rgba(20,40,20,${0.16 * day})`;
    for (const cl of sky.clouds) {
      c.beginPath();
      for (const q of cl.puffs) { c.moveTo(cl.x + SKY_SHADOW.x * 2 + q.dx + q.rx, cl.y + SKY_SHADOW.y * 2 + q.dy); c.ellipse(cl.x + SKY_SHADOW.x * 2 + q.dx, cl.y + SKY_SHADOW.y * 2 + q.dy, q.rx, q.ry * 0.8, 0, 0, Math.PI * 2); }
      c.fill();   // ein Pfad → überlappende Teile werden nicht dunkler
    }
    c.fillStyle = `rgba(20,40,20,${0.22 * day})`;
    for (const f of sky.birds) for (const m of f.members) {
      const [x, y] = birdPos(f, m);
      drawBird(c, x + SKY_SHADOW.x, y + SKY_SHADOW.y, f, m, true);
    }
    c.restore();
  }
  for (const f of sky.birds) for (const m of f.members) { const [x, y] = birdPos(f, m); drawBird(c, x, y, f, m, false); }
  for (const cl of sky.clouds) {
    if (cl.a < 0.01) continue;
    // als ein Bild zeichnen, damit sich überlappende Teile nicht verdichten (Deckkraft bleibt ≤ cl.a)
    const im = cl.img || (cl.img = cloudImage(cl));
    c.save();
    c.globalAlpha = cl.a;
    c.drawImage(im, cl.x - im.ox, cl.y - im.oy, im.width / 2, im.height / 2);
    c.restore();
  }
}
function cloudImage(cl) {
  const pad = 10;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of cl.puffs) { x0 = Math.min(x0, q.dx - q.rx); x1 = Math.max(x1, q.dx + q.rx); y0 = Math.min(y0, q.dy - q.ry); y1 = Math.max(y1, q.dy + q.ry + 5); }
  const cv = document.createElement('canvas');
  cv.width = Math.ceil((x1 - x0 + pad * 2) * 2); cv.height = Math.ceil((y1 - y0 + pad * 2) * 2);
  cv.ox = -x0 + pad; cv.oy = -y0 + pad;
  const c = cv.getContext('2d');
  c.scale(2, 2); c.translate(cv.ox, cv.oy);
  const g = Math.round(255 * cl.shade);
  // Unterseite leicht grau, oben weiss
  c.fillStyle = `rgb(${g - 22},${g - 20},${g - 14})`;
  c.beginPath();
  for (const q of cl.puffs) { c.moveTo(q.dx + q.rx, q.dy + 5); c.ellipse(q.dx, q.dy + 5, q.rx, q.ry, 0, 0, Math.PI * 2); }
  c.fill();
  c.fillStyle = `rgb(${g},${g},${g})`;
  c.beginPath();
  for (const q of cl.puffs) { c.moveTo(q.dx + q.rx, q.dy); c.ellipse(q.dx, q.dy, q.rx, q.ry, 0, 0, Math.PI * 2); }
  c.fill();
  return cv;
}
function birdPos(f, m) {
  // b: entlang der Flugrichtung, s: seitlich
  return [f.x + f.dx * m.b - f.dy * m.s, f.y + f.dy * m.b + f.dx * m.s];
}
// Vogel als einfache „Möwe“ (zwei Bögen), Flügel schlagen
function drawBird(c, x, y, f, m, shadow) {
  const flap = Math.sin(time * 8 * m.k + m.ph), w = 11 * m.k, tip = -flap * 6;
  c.save();
  c.translate(x, y);
  if (f.dx < 0) c.scale(-1, 1);
  c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = 2.6;
  c.strokeStyle = shadow ? c.fillStyle : '#3b3f46';
  c.beginPath();
  c.moveTo(-w, tip);
  c.quadraticCurveTo(-w * 0.5, -6 - flap * 1.5, 0, 0);
  c.quadraticCurveTo(w * 0.5, -6 - flap * 1.5, w, tip);
  c.stroke();
  c.restore();
}
