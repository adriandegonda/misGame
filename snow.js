'use strict';
/* =========================================================================
   Schnee – Winterlandschaft: Kalender (Möbel, an der Wand) wechselt Sommer ↔ Winter
   - Welt · Einstellungen „Winter“ = Jahreszeit beim Start; im Spiel gilt rt.winter (Kalender)
   - Boden: weisse Wiese, verschneite Wege, Eis auf dem Wasser (Winterfarben in TILES_SNOW)
   - Bäume, Tannen, Büsche, Steine, Dächer, Zäune, Laternen, Brunnen: Schneekappen
   - leichter Schneefall; drinnen kein Schnee
   Stand: rt.winter (Spielstand), sonst world.settings.snow
   ========================================================================= */
const seasonWinter = () => (mode === 'play' && rt && rt.winter != null ? rt.winter : !!(world && world.settings && world.settings.snow));
const snowy = () => seasonWinter() && !!map && map.kind !== 'room';
const TILES_SNOW = TILES.map((t, i) => ({ ...t, ...[
  { fill: '#eef3f8', edge: '#eef3f8' },   // Gras → Schnee
  { fill: '#ddd8ce', edge: '#c9c0b0' },   // Weg → festgetretener Schnee
  { fill: '#f2f0ea', edge: '#e0dbcf' },   // Sand
  { fill: '#a9d3e8', edge: '#e2f2fa' },   // Wasser → Eis
  { fill: '#d9dad8', edge: '#b8b7b1' },   // Pflaster
][i] }));
const SNOW = '#f8fbfd', SNOW_SH = '#dbe6ef';
function calendarToggle() {
  rt.winter = !seasonWinter();
  saveGameSoon();
  toast(rt.winter ? '❄ Winter' : '☀ Sommer', 1000);
}
/* ---------- Kalender (hängt an der Wand): E = Sommer ↔ Winter ---------- */
DEFS.calendar = {
  label: 'Kalender',
  flat: true,
  collider: () => null,
  bounds: o => ({ x: o.x - 13, y: o.y - 66, w: 26, h: 36 }),
  draw(c, o) {
    const x = o.x, y = o.y, w = mode === 'play' && rt ? seasonWinter() : false;
    rrect(c, x - 12, y - 62, 24, 31, 2, 'rgba(0,0,0,0.12)');
    rrect(c, x - 12, y - 63, 24, 31, 2, '#fbf8f0');
    rrect(c, x - 12, y - 63, 24, 8, [2, 2, 0, 0], w ? '#5b8dd9' : '#d9534f');
    for (const rx of [x - 6, x + 6]) { circle(c, rx, y - 63, 1.8, '#6b6b6b'); }
    if (w) {   // Schneeflocke
      c.strokeStyle = '#5b8dd9'; c.lineWidth = 1.3; c.lineCap = 'round'; c.beginPath();
      for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; c.moveTo(x - Math.cos(a) * 6, y - 44 - Math.sin(a) * 6); c.lineTo(x + Math.cos(a) * 6, y - 44 + Math.sin(a) * 6); }
      c.stroke();
    } else {   // Sonne
      circle(c, x, y - 44, 3.6, '#f2b632');
      c.strokeStyle = '#f2b632'; c.lineWidth = 1.2; c.lineCap = 'round'; c.beginPath();
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; c.moveTo(x + Math.cos(a) * 5, y - 44 + Math.sin(a) * 5); c.lineTo(x + Math.cos(a) * 7, y - 44 + Math.sin(a) * 7); }
      c.stroke();
    }
    c.fillStyle = '#c9c2b0';
    for (let r = 0; r < 2; r++) for (let k = 0; k < 5; k++) c.fillRect(x - 9 + k * 4, y - 37 + r * 2.6, 2.4, 1.3);
  },
};
// Schneekappe oben auf einem Kreis (Baumkrone, Busch): Anteil k von oben bleibt weiss, unten Klümpchen
function snowCapCircle(c, cx, cy, r, k) {
  c.save();
  c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.clip();
  const yb = cy - r + 2 * r * k;
  c.fillStyle = SNOW_SH; c.fillRect(cx - r, cy - r - 1, 2 * r, yb - (cy - r) + 1 + r * 0.08);
  c.fillStyle = SNOW; c.fillRect(cx - r, cy - r - 1, 2 * r, yb - (cy - r) + 1);
  for (let i = 0; i < 5; i++) { const lx = cx - r + (i + 0.5) * (2 * r / 5); circle(c, lx, yb + (i % 2 ? r * 0.06 : 0), r * (i % 2 ? 0.17 : 0.13), SNOW); }
  c.restore();
}
const SNOW_CAPS = {
  tree(c, o) {
    const s = treeS(o);
    snowCapCircle(c, o.x, o.y - 64 * s, 28 * s, 0.32);
  },
  pine(c, o) {
    const s = pineS(o), x = o.x, y = o.y;
    for (let i = 0; i < 3; i++) {   // Schnee auf den Ästen (unterer Rand jeder Stufe)
      const w = (26 - i * 6) * s, b = y - (12 + i * 20) * s;
      poly(c, [x - w - 1, b + 1, x + w + 1, b + 1, x + w * 0.7, b - 4 * s, x - w * 0.7, b - 4 * s], SNOW);
    }
    const w = 14 * s, b = y - 52 * s, t = b - 34 * s;   // Spitze
    poly(c, [x, t - 1, x + w * 0.42, t + 34 * s * 0.42, x - w * 0.42, t + 34 * s * 0.42], SNOW);
  },
  bush(c, o) {
    const s = bushS(o);
    snowCapCircle(c, o.x, o.y - 18 * s, 14 * s, 0.3);
  },
  rock(c, o) {
    const s = rockS(o);
    poly(c, ROCKTOP.map((v, i) => (i % 2 ? o.y + v * s - 1 : o.x + v * s)), SNOW);
  },
  house(c, o) {
    const x = o.x, y = o.y;
    poly(c, [x - 79, y - 76, x + 79, y - 76, x + 64, y - 141, x - 64, y - 141], SNOW_SH);
    poly(c, [x - 77, y - 79, x + 77, y - 79, x + 64, y - 142, x - 64, y - 142], SNOW);
    for (let i = 0; i < 9; i++) circle(c, x - 72 + i * 18, y - 78 + (i % 2 ? 2 : 0), i % 2 ? 6 : 5, SNOW);
    // Kamin wieder darüber, mit Schnee obendrauf
    rrect(c, x + 30, y - 132, 16, 28, 2, '#a39d91');
    rrect(c, x + 28, y - 136, 20, 6, 2, '#8c867b');
    rrect(c, x + 27, y - 140, 22, 5, 2.5, SNOW);
  },
  fence(c, o) {
    const x = o.x, y = o.y, cap = (px, py) => rrect(c, px - 3.5, py - 24.5, 7, 3.5, 1.7, SNOW);
    if (!o.rot) {
      rrect(c, x - 24, y - 19.5, 48, 2.2, 1, SNOW); rrect(c, x - 24, y - 11.5, 48, 2.2, 1, SNOW);
      cap(x - 24, y); cap(x + 24, y);
    } else {
      rrect(c, x - 1.5, y - 61, 3, 48, 1.5, SNOW);
      cap(x, y - 48); cap(x, y);
    }
  },
  gate(c, o) {
    for (const px of [o.x - 24, o.x + 24]) rrect(c, px - 4, o.y - 27.5, 8, 3.5, 1.7, SNOW);
  },
  log(c, o) {   // dünne Schneeschicht oben auf dem Stamm
    const x = o.x, y = o.y;
    rrect(c, x - 25, y - 17, 44, 4, 2, SNOW);
    circle(c, x - 14, y - 16.5, 3, SNOW); circle(c, x + 4, y - 16.8, 2.6, SNOW);
    ellipse(c, x + 22, y - 14.5, 4, 1.6, SNOW);
  },
  lamp(c, o) {
    poly(c, [o.x - 11, o.y - 75, o.x + 11, o.y - 75, o.x, o.y - 84.5], SNOW);
  },
  well(c, o) {
    const x = o.x, y = o.y;
    poly(c, [x - 27, y - 57, x + 27, y - 57, x + 22, y - 69, x - 22, y - 69], SNOW);
  },
};
for (const [k, cap] of Object.entries(SNOW_CAPS)) {
  const d = DEFS[k];
  if (!d) continue;
  const draw = d.draw;
  d.draw = function (c, o) { draw.call(this, c, o); if (snowy()) cap(c, o); };
}
// Schneefall (Bildschirm-Koordinaten), vor der Nacht-Schicht
function drawSnowfall() {
  if (!snowy() || mode !== 'play') return;
  const W = canvas.width, H = canvas.height, n = Math.round(W * H / 9000);
  // Flocken bewegen sich grösstenteils mit der Welt (nur wenig Parallaxe beim Laufen)
  const k = 0.8 * cam.zoom * DPR, ox = cam.x * k, oy = cam.y * k, mod = (v, m) => ((v % m) + m) % m;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = hash2(i, 7), b = hash2(i, 13), sp = 30 + a * 40, r = (1 + b * 1.8) * DPR;
    const y = mod(b * H + time * sp * DPR - oy, H + 10) - 5;
    const x = mod(a * W + Math.sin(time * 0.8 + i) * 14 * DPR + time * 8 * DPR - ox, W + 10) - 5;
    ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();
}
