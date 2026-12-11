'use strict';
/* =========================================================================
   Gegenstände, Inventar (8 Schnellzugriff + 5×5), Sammeln, Fällen, Angeln,
   Werkbank. Der Spielstand (rt) wird getrennt von der Welt gespeichert.
   ========================================================================= */
const GAME_KEY = 'lindenhain-save-v1';
const HOTBAR = 8, INV_SLOTS = 33;          // 0–7 Schnellzugriff, 8–32 Inventar
const TREE_REGROW = 120000;                 // Baum wächst nach 2 min nach
const REGROW = { berrybush: 60000, bush: 60000 };        // Erdbeeren nach 1 min

/* ---------------------------------------------------------- Gegenstände */
function flowerAt(c, x, y, col, r = 4) {
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; circle(c, x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.85, col); }
  circle(c, x, y, r * 0.65, '#ffd54f');
}
function logShape(c, x, y, w, col, end) {
  rrect(c, x - w / 2, y - 5, w, 10, 5, col);
  ellipse(c, x + w / 2 - 3, y, 4, 5, end);
  ellipse(c, x + w / 2 - 3, y, 1.8, 2.3, col);
}
const axeDraw = (head, edge) => c => {
  c.rotate(0.55);
  rrect(c, -2, -14, 4, 29, 2, '#8d6643');
  poly(c, [-1, -14, 9, -17, 12, -5, -1, -6], head);
  poly(c, [9, -17, 12, -5, 14, -11], edge);
};
function flameShape(c, x, y, s, f) {
  poly(c, [x - 7 * s, y, x - 4 * s, y - 11 * s - f, x - 1 * s, y - 6 * s, x + 2 * s, y - 14 * s + f, x + 7 * s, y], '#f39c34');
  poly(c, [x - 4 * s, y, x - 1 * s, y - 7 * s + f, x + 1.5 * s, y - 4 * s, x + 4 * s, y - 8 * s - f, x + 5 * s, y], '#ffd25a');
}
const ITEMS = {
  feuer: {
    name: 'Lagerfeuer', stack: 5, place: 'campfire', draw(c) {
      for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; ellipse(c, Math.cos(a) * 11, 8 + Math.sin(a) * 4, 3.5, 2.6, '#8e8b84'); }
      c.save(); c.translate(0, 5); c.rotate(0.4); rrect(c, -10, -2, 20, 4, 2, '#7b5636'); c.rotate(-0.8); rrect(c, -10, -2, 20, 4, 2, '#8d6643'); c.restore();
      flameShape(c, 0, 5, 1, 0);
    },
  },
  truhe: {
    name: 'Truhe', stack: 5, place: 'chest', draw(c) {
      rrect(c, -12, -4, 24, 14, 2, '#9a6b3c');
      rrect(c, -13, -9, 26, 7, [5, 5, 1, 1], '#b0814c');
      c.fillStyle = '#d6b45a'; c.fillRect(-9, -9, 3, 19); c.fillRect(6, -9, 3, 19);
      rrect(c, -2, -3, 4, 4, 1, '#e8c66a');
    },
  },
  werkbank: {
    name: 'Werkbank', stack: 5, place: 'workbench', draw(c) {
      rrect(c, -12, 0, 3, 11, 1, '#7b5636'); rrect(c, 9, 0, 3, 11, 1, '#7b5636');
      rrect(c, -14, -6, 28, 8, 2, '#c99f6e'); rrect(c, -14, 0, 28, 3, 1, '#a57c50');
      c.save(); c.translate(-4, -9); c.rotate(-0.5); rrect(c, -1, -5, 2, 9, 1, '#7b5636'); rrect(c, -4, -6, 8, 3, 1, '#8e8b84'); c.restore();
      poly(c, [2, -6, 12, -6, 12, -9, 5, -8], '#c9c6bf');
    },
  },
  // Radio: trägt seine Lieder mit (Fach: { item, n: 1, data: { songs, dist, st: { on, i } } })
  radio: {
    name: 'Radio', stack: 1, place: 'radio', equip: 'radio', draw(c) {
      c.strokeStyle = '#4a5263'; c.lineWidth = 1.6; c.lineCap = 'round';
      c.beginPath(); c.moveTo(6, -5); c.lineTo(11, -14); c.stroke();
      rrect(c, -13, -6, 26, 17, 4, '#b5543a');
      rrect(c, -10, -3, 11, 11, 3, '#3b3530');
      rrect(c, 4, -3, 7, 4, 1.5, '#ffe08a');
      circle(c, 5.5, 5, 1.8, '#e8dcc0'); circle(c, 9.5, 5, 1.8, '#e8dcc0');
    },
  },
  beere: {
    name: 'Rote Beeren', stack: 30, food: true, draw(c) {
      c.strokeStyle = '#4f8a3c'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, -12); c.lineTo(0, -6); c.moveTo(0, -9); c.lineTo(6, -12); c.stroke();
      for (const [a, b] of [[-5, -2], [4, -3], [0, 4], [-6, 7], [6, 6], [0, -5]]) { circle(c, a, b, 4.6, '#d94a4a'); circle(c, a - 1.3, b - 1.3, 1.3, 'rgba(255,255,255,0.55)'); }
    },
  },
  buschsamen: {
    name: 'Buschsamen', stack: 30, seed: true, draw(c) {
      poly(c, [-9, -2, 9, -2, 11, 12, -11, 12], '#a9c47a');
      poly(c, [-7, -2, 7, -2, 4, -8, -4, -8], '#8fae62');
      rrect(c, -5, -6, 10, 2.5, 1, '#5a7a3a');
      for (const [a, b] of [[-4, 4], [1, 6], [5, 3], [-1, 9], [4, 9]]) circle(c, a, b, 1.4, '#7a3a2a');
    },
  },
  saft: {
    name: 'Beerensaft', stack: 20, food: true, draw(c) {
      rrect(c, -7, -10, 14, 22, 4, 'rgba(220,235,245,0.9)');
      rrect(c, -6, -3, 12, 14, 3, '#c0283a');
      rrect(c, -6, -3, 12, 3, 1.5, '#e04a5a');
      rrect(c, -4, -8, 2.5, 16, 1, 'rgba(255,255,255,0.6)');
      c.strokeStyle = '#3fa87a'; c.lineWidth = 2; c.beginPath(); c.moveTo(3, 8); c.lineTo(6, -14); c.stroke();
      circle(c, -8, -10, 3, '#d94a4a');
    },
  },
  bratfisch: { name: 'Gebratener Fisch', stack: 20, food: true, draw(c) { poly(c, [-9, 0, -16, -7, -16, 7], '#8a5a2c'); ellipse(c, 1, 0, 12, 7, '#c98a4a'); c.strokeStyle = '#7a4a22'; c.lineWidth = 1.5; c.beginPath(); for (const x of [-5, 0, 5]) { c.moveTo(x - 2, -5); c.lineTo(x + 2, 5); } c.stroke(); circle(c, 8, -2, 1.5, '#3a2a1a'); } },
  bratfleisch: { name: 'Gebratenes Fleisch', stack: 20, food: true, draw(c) { rrect(c, 2, -3, 13, 5, 2.5, '#f3ece0'); circle(c, 15, -3.5, 3, '#f3ece0'); circle(c, 15, 1.5, 3, '#f3ece0'); ellipse(c, -4, 0, 11, 9, '#8a4a2a'); ellipse(c, -5, -1, 8, 6, '#a8603a'); c.strokeStyle = '#6a3618'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-10, -3); c.lineTo(-2, 3); c.moveTo(-6, -6); c.lineTo(1, 0); c.stroke(); } },
  gold: { name: 'Goldmünze', stack: 99, draw(c) {
    for (const [x, y] of [[-5, 5], [4, 2], [-1, -4]]) {
      ellipse(c, x, y + 2, 10, 7, '#b8860b'); ellipse(c, x, y, 10, 7, '#f2c230'); ellipse(c, x, y, 6.5, 4.4, '#ffd95a');
      c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.ellipse(x - 3, y - 2, 2.5, 1.2, -0.4, 0, Math.PI * 2); c.fill();
    }
  } },
  holz: { name: 'Holz', stack: 50, draw(c) { c.rotate(-0.3); logShape(c, -1, 5, 26, '#8d6643', '#e0bb85'); logShape(c, 2, -5, 24, '#9a7148', '#e8c793'); } },
  stein: { name: 'Stein', stack: 50, draw(c) { poly(c, [-12, 6, -13, -3, -5, -11, 7, -10, 13, -1, 11, 8, -2, 11], '#8e8b84'); poly(c, [-9, -3, -4, -8, 6, -8, 9, -1, 1, 1], '#b4b1aa'); } },
  brett: { name: 'Brett', stack: 50, draw(c) {
    c.rotate(-0.35);
    for (const [y, col, hi] of [[5, '#a77a4c', '#c99f6e'], [-4, '#b98b5a', '#dcb582']]) {
      rrect(c, -14, y - 3.5, 28, 7, 1.5, col); rrect(c, -14, y - 3.5, 28, 2, 1, hi);
      c.fillStyle = '#7b5636'; c.fillRect(-8, y - 1, 5, 1); c.fillRect(4, y + 1, 6, 1);
    }
  } },
  edelstein: { name: 'Edelstein', stack: 20, hint: 'Besondere Währung: Händler Guido im Laden tauscht Edelsteine gegen Seile.', draw(c) {
    poly(c, [-12, -4, -6, -11, 6, -11, 12, -4, 0, 12], '#2f9e8f');
    poly(c, [-12, -4, 12, -4, 0, 12], '#1f7a6e');
    poly(c, [-6, -11, 6, -11, 3, -4, -3, -4], '#7fe0d0');
    poly(c, [-12, -4, -6, -11, -3, -4], '#4cc2b0'); poly(c, [12, -4, 6, -11, 3, -4], '#4cc2b0');
    poly(c, [-3, -4, 3, -4, 0, 12], '#2f9e8f');
    c.fillStyle = 'rgba(255,255,255,0.8)'; c.beginPath(); c.ellipse(-2, -8, 2.2, 1, -0.3, 0, Math.PI * 2); c.fill();
  } },
  seil: { name: 'Seil', stack: 10, draw(c) {
    c.lineCap = 'round';
    for (const [r, col] of [[11, '#a8864f'], [7.5, '#c4a265'], [4, '#a8864f']]) { c.strokeStyle = col; c.lineWidth = 3.4; c.beginPath(); c.ellipse(0, 1, r, r * 0.78, 0, 0, Math.PI * 2); c.stroke(); }
    c.strokeStyle = '#d9bd84'; c.lineWidth = 3.4; c.beginPath(); c.moveTo(9, 6); c.quadraticCurveTo(15, 10, 12, 14); c.stroke();
    c.strokeStyle = 'rgba(90,64,30,0.5)'; c.lineWidth = 1; c.beginPath();
    for (let a = 0; a < 6.2; a += 0.7) { c.moveTo(Math.cos(a) * 9.5, 1 + Math.sin(a) * 7.4); c.lineTo(Math.cos(a + 0.2) * 12.5, 1 + Math.sin(a + 0.2) * 9.8); }
    c.stroke();
  } },
  holzaxt: { name: 'Holzaxt', stack: 1, tool: 'axe', power: 1, draw: axeDraw('#c79c66', '#e3c08c') },
  steinaxt: { name: 'Steinaxt', stack: 1, tool: 'axe', power: 2, draw: axeDraw('#8e8b84', '#d2cfc8') },
  angel: {
    name: 'Angel', stack: 1, tool: 'rod', draw(c) {
      c.lineCap = 'round';
      c.strokeStyle = '#7b5636'; c.lineWidth = 3; c.beginPath(); c.moveTo(-12, 13); c.lineTo(11, -13); c.stroke();
      c.strokeStyle = '#e8e8e8'; c.lineWidth = 1; c.beginPath(); c.moveTo(11, -13); c.lineTo(13, 6); c.stroke();
      c.strokeStyle = '#777'; c.lineWidth = 1.5; c.beginPath(); c.arc(11.5, 7.5, 2, 0, Math.PI); c.stroke();
      circle(c, -6, 6, 3, '#4a5263');
    },
  },
  fisch: { name: 'Fisch', stack: 20, food: true, draw(c) { poly(c, [-9, 0, -16, -7, -16, 7], '#4f88a8'); poly(c, [-3, -5, 3, -11, 6, -5], '#4f88a8'); ellipse(c, 1, 0, 12, 7, '#6fa8c9'); ellipse(c, 2, 2.5, 9, 3, '#a9d0e4'); circle(c, 8, -2, 1.6, '#1d2a33'); } },
  fleisch: { name: 'Fleisch', stack: 20, food: true, draw(c) { rrect(c, 2, -3, 13, 5, 2.5, '#f3ece0'); circle(c, 15, -3.5, 3, '#f3ece0'); circle(c, 15, 1.5, 3, '#f3ece0'); ellipse(c, -4, 0, 11, 9, '#b8483f'); ellipse(c, -5, -1, 8, 6, '#d9685d'); } },
  erdbeere: {
    name: 'Erdbeere', stack: 30, food: true, draw(c) {
      c.fillStyle = '#e0383e'; c.beginPath(); c.moveTo(0, 13); c.bezierCurveTo(-15, 2, -11, -10, 0, -7); c.bezierCurveTo(11, -10, 15, 2, 0, 13); c.fill();
      for (const [a, b] of [[-5, -1], [3, -2], [-2, 4], [4, 4], [0, 9], [-6, 4]]) circle(c, a, b, 0.9, '#ffe07a');
      poly(c, [-7, -8, -2, -5, 0, -9, 2, -5, 7, -8, 3, -11, 0, -10, -3, -11], '#3f8a3c');
    },
  },
  ruebe: {
    name: 'Rübe', stack: 30, food: true, draw(c) {
      for (const a of [-0.5, 0, 0.5]) { c.fillStyle = '#4f8a3c'; c.beginPath(); c.ellipse(Math.sin(a) * 6, -9, 3, 7, a, 0, Math.PI * 2); c.fill(); }
      poly(c, [-9, -3, 9, -3, 1, 15], '#efe6f0'); poly(c, [-9, -3, 9, -3, 6, 3, -6, 3], '#b04a8e');
    },
  },
  apfel: { name: 'Apfel', stack: 30, food: true, draw(c) { circle(c, -4, 2, 9, '#d63b35'); circle(c, 4, 2, 9, '#d63b35'); circle(c, -5, -1, 3, 'rgba(255,255,255,0.35)'); rrect(c, -1, -12, 2, 7, 1, '#6b4a2d'); c.fillStyle = '#4f8a3c'; c.beginPath(); c.ellipse(5, -10, 5, 2.5, -0.5, 0, Math.PI * 2); c.fill(); } },
  pilz: { name: 'Pilz', stack: 30, food: true, draw(c) { rrect(c, -4, -2, 8, 14, 3, '#efe6d3'); c.fillStyle = '#d64a3a'; c.beginPath(); c.ellipse(0, -2, 13, 10, 0, Math.PI, 0); c.closePath(); c.fill(); circle(c, -6, -6, 2, '#fff'); circle(c, 2, -9, 2.2, '#fff'); circle(c, 7, -4, 1.6, '#fff'); } },
  blume: { name: 'Blume', stack: 30, draw(c) { c.strokeStyle = '#4f8a3c'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 14); c.lineTo(0, -2); c.stroke(); c.fillStyle = '#4f8a3c'; c.beginPath(); c.ellipse(4, 7, 4, 2, -0.5, 0, Math.PI * 2); c.fill(); flowerAt(c, 0, -5, '#f06292', 4.5); } },
  strauss: {
    name: 'Blumenstrauss', stack: 5, draw(c) {
      c.strokeStyle = '#4f8a3c'; c.lineWidth = 2; c.beginPath();
      c.moveTo(0, 10); c.lineTo(-7, -5); c.moveTo(0, 10); c.lineTo(0, -8); c.moveTo(0, 10); c.lineTo(7, -5); c.stroke();
      flowerAt(c, -7, -6, '#f06292', 3.5); flowerAt(c, 7, -6, '#ba68c8', 3.5); flowerAt(c, 0, -10, '#ff8a65', 3.5);
      poly(c, [-8, 3, 8, 3, 3, 15, -3, 15], '#e9dcc3');
    },
  },
};
// station: wo man es herstellen kann · time: Sekunden (F gedrückt halten)
const RECIPES = [
  { out: 'feuer', n: 1, need: { stein: 3, holz: 3 }, station: 'hand', time: 4 },
  { out: 'werkbank', n: 1, need: { holz: 5 }, station: 'hand', time: 5 },
  { out: 'strauss', n: 1, need: { blume: 3 }, station: 'werkbank', time: 2 },
  { out: 'brett', n: 2, need: { holz: 1 }, station: 'werkbank', time: 1.5 },
  { out: 'holzaxt', n: 1, need: { holz: 3 }, station: 'werkbank', time: 3 },
  { out: 'truhe', n: 1, need: { holz: 6 }, station: 'werkbank', time: 4 },
  { out: 'steinaxt', n: 1, need: { holz: 2, stein: 3 }, station: 'werkbank', time: 4 },
  { out: 'angel', n: 1, need: { holz: 3 }, station: 'werkbank', time: 3 },
  { out: 'saft', n: 1, need: { beere: 3 }, station: 'werkbank', time: 3 },
  { out: 'bratfisch', n: 1, need: { fisch: 1, holz: 1 }, station: 'feuer', time: 3 },
  { out: 'bratfleisch', n: 1, need: { fleisch: 1, holz: 1 }, station: 'feuer', time: 3 },
];
const STATIONS = { hand: 'Herstellen', werkbank: 'Werkbank', feuer: 'Lagerfeuer' };

// "#rübe", "#Ruebe", "#Blumenstrauss" … → Schlüssel in ITEMS
const itemNorm = s => String(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, '');
function itemKey(name) {
  const n = itemNorm(name);
  if (ITEMS[n]) return n;
  for (const k in ITEMS) if (itemNorm(ITEMS[k].name) === n) return k;
  return null;
}
function drawItem(c, key, x, y, s) {
  const it = ITEMS[key];
  if (!it) return;
  c.save(); c.translate(x, y); c.scale(s, s); it.draw(c); c.restore();
}
const iconCache = {};
function itemIcon(key) {
  if (!iconCache[key]) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const c = cv.getContext('2d'); c.scale(2, 2);
    drawItem(c, key, 16, 16, 0.92);
    iconCache[key] = cv.toDataURL();
  }
  return iconCache[key];
}

/* -------------------------------------------------------------- Inventar */
const itemStack = k => (ITEMS[k] ? ITEMS[k].stack : 1);
function countItem(k) { let n = 0; for (const s of rt.inv) if (s && s.item === k) n += s.n; return n; }
// fügt hinzu (erst bestehende Stapel, dann freie Plätze); gibt den Rest zurück, der nicht passte
// Fixierte Fächer: rt.fixed[fach] = Gegenstand – dort landet nur dieser Gegenstand (auch wenn gerade leer)
const fixedAt = i => (rt.fixed && rt.fixed[i]) || null;
const slotFree = (i, item) => !rt.inv[i] && (!fixedAt(i) || fixedAt(i) === item);
function addItem(k, n) {
  if (!ITEMS[k] || n <= 0) return 0;
  const st = itemStack(k);
  for (const s of rt.inv) if (n > 0 && s && s.item === k && s.n < st) { const a = Math.min(n, st - s.n); s.n += a; n -= a; }
  for (let i = 0; i < rt.inv.length && n > 0; i++) if (!rt.inv[i] && fixedAt(i) === k) { const a = Math.min(n, st); rt.inv[i] = { item: k, n: a }; n -= a; }   // erst die eigenen fixierten Fächer
  for (let i = 0; i < rt.inv.length && n > 0; i++) if (slotFree(i, k)) { const a = Math.min(n, st); rt.inv[i] = { item: k, n: a }; n -= a; }
  invChanged();
  return n;
}
// Gegenstand mit eigenen Daten (z. B. Radio) als Ganzes ablegen: erst Schnellzugriff, dann Inventar
function putWhole(arr, from, to, s) {
  for (let j = from; j < to; j++) if (!arr[j] && (arr !== rt.inv || slotFree(j, s.item))) { arr[j] = s; return true; }
  return false;
}
function addStack(s) {
  if (!s.data) return addItem(s.item, s.n) === 0;
  const ok = putWhole(rt.inv, 0, INV_SLOTS, s);
  if (ok) invChanged();
  return ok;
}
function removeItem(k, n) {
  let removed = 0;
  for (let i = rt.inv.length - 1; i >= 0 && n > 0; i--) {
    const s = rt.inv[i];
    if (s && s.item === k) { const a = Math.min(n, s.n); s.n -= a; n -= a; removed += a; if (!s.n) rt.inv[i] = null; }
  }
  invChanged();
  return removed;
}
// für Dialog-Wirkungen wie  #fisch -= 1
function setItemCount(k, v) {
  v = Math.max(0, Math.floor(Number(v) || 0));
  const cur = countItem(k);
  if (v > cur) {
    const left = addItem(k, v - cur);
    if (left) spawnDrop(k, left, world.player.x, world.player.y + 12);
    itemPop(k, v - cur);   // „+5 🪙“ über dem Kopf, wie bei Belohnungen
    if (typeof sfx === 'function') sfx('pickup');
  } else if (v < cur) removeItem(k, cur - v);
}
const handItem = () => (rt.inv[rt.sel] ? rt.inv[rt.sel].item : null);
const handDef = () => (modOn('inv') && ITEMS[handItem()]) || null;   // Inventar aus: nichts in der Hand

/* ---------------------------------------------------------- Roboter-Inventar */
function robotInv(o) { const s = rt.robots[o.id] || (rt.robots[o.id] = { inv: {} }); return s.inv; }
const robotInvCount = (o, k) => robotInv(o)[k] || 0;
function robotInvAdd(o, k, n) { const inv = robotInv(o); inv[k] = (inv[k] || 0) + n; if (inv[k] <= 0) delete inv[k]; }
function robotInvSet(o, k, v) { const inv = robotInv(o); v = Math.max(0, Math.floor(Number(v) || 0)); if (v) inv[k] = v; else delete inv[k]; }

/* --------------------------------------------------------- Spielstand */
function saveGame() { try { localStorage.setItem(GAME_KEY, JSON.stringify(rt)); } catch (e) { /* voll */ } }
let gameSaveTimer = 0;
function saveGameSoon() { clearTimeout(gameSaveTimer); gameSaveTimer = setTimeout(saveGame, 500); }
function loadGame() {
  try {
    const d = JSON.parse(localStorage.getItem(GAME_KEY));
    if (!d) return null;
    const r = Object.assign(freshRuntime(), d);
    if (!Array.isArray(r.inv) || r.inv.length !== INV_SLOTS) r.inv = Array.from({ length: INV_SLOTS }, (_, i) => (r.inv && r.inv[i]) || null);
    return r;
  } catch (e) { return null; }
}

/* ------------------------------------------------- Sammelbare Objekte */
// fester Zufallswert 0–1 je Objekt (aus der Lage) – z. B. Anzahl Erdbeeren, Beeren-Trauben
const objRand = (o, k = 0) => { const v = Math.sin(o.x * 12.9898 + o.y * 78.233 + k * 37.719) * 43758.5453; return v - Math.floor(v); };
const strawberries = o => 1 + Math.floor(objRand(o) * 3);   // Erdbeerpflanze: 1–3 Erdbeeren
const STRAWBERRY_SPOTS = [[-5, -4], [5, -3], [0, -8]];
const GATHER = { log: { holz: 3 }, pebbles: { stein: 2 }, berrybush: { erdbeere: 3 }, turnip: { ruebe: 1 }, mushroom: { pilz: 1 }, flowers: { blume: 1 } };
function gatherYield(o) {
  if (o.type === 'bush') return o.v > 0.55 ? { beere: 2 } : null;   // nur Büsche mit roten Beeren
  if (o.type === 'item') return ITEMS[o.item] ? { [o.item]: Math.max(1, o.count | 0) } : null;
  if (o.type === 'berrybush') return { erdbeere: strawberries(o) };   // so viele, wie man sieht
  return GATHER[o.type] || null;
}
// im Spiel ausgeblendet: eingesammelt – oder Roboter, wenn das Modul „Roboter“ aus ist
function isTaken(o) { return mode === 'play' && (!!rt.taken[o.id] || (o.type === 'robot' && !modOn('robo'))); }
function isHarvested(o) {
  const t = rt.harvest[o.id];
  if (!t) return false;
  if (gameNow() - t > (REGROW[o.type] || 0)) { delete rt.harvest[o.id]; return false; }
  return mode === 'play';
}
function isChopped(o) {
  const t = rt.chopped[o.id];
  if (!t) return false;
  if (gameNow() - t > TREE_REGROW) { delete rt.chopped[o.id]; return false; }
  return mode === 'play';
}
const isTreeObj = o => o.type === 'tree' || o.type === 'pine';
function canGather(o) { return !!gatherYield(o) && !rt.taken[o.id] && !(REGROW[o.type] && isHarvested(o)); }
function takeGather(o) {
  const y = gatherYield(o);
  if (REGROW[o.type]) rt.harvest[o.id] = gameNow(); else rt.taken[o.id] = true;
  saveGameSoon();
  return y;
}

Object.assign(DEFS, {
  log: {
    label: 'Holzstamm', collider: () => null,
    bounds: o => ({ x: o.x - 30, y: o.y - 22, w: 60, h: 26 }),
    draw(c, o) {
      const x = o.x, y = o.y;
      shadow(c, x, y, 30, 6);
      rrect(c, x - 28, y - 16, 52, 15, 7, '#8d6643');
      c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(x - 24, y - 6, 44, 2);
      ellipse(c, x + 22, y - 8.5, 6, 7.5, '#d9b07a'); ellipse(c, x + 22, y - 8.5, 3, 3.8, '#c49a6c');
      circle(c, x - 12, y - 15, 3, '#6fae55'); circle(c, x - 6, y - 16, 2.4, '#6fae55');
    },
  },
  pebbles: {
    label: 'Steine', collider: () => null,
    bounds: o => ({ x: o.x - 20, y: o.y - 16, w: 40, h: 20 }),
    draw(c, o) {
      for (const [a, b, s] of [[-9, -2, 1], [6, -4, 0.8], [0, 2, 0.7], [11, 2, 0.6]]) {
        ellipse(c, o.x + a, o.y + b + 2, 7 * s, 2.5 * s, 'rgba(40,60,30,0.2)');
        ellipse(c, o.x + a, o.y + b - 2 * s, 7 * s, 5 * s, '#9a978f');
        ellipse(c, o.x + a - 1, o.y + b - 3.5 * s, 4 * s, 2.5 * s, '#bdbab2');
      }
    },
  },
  berrybush: {
    label: 'Erdbeerstrauch', collider: o => ({ c: [o.x, o.y - 4, 11] }),
    bounds: o => ({ x: o.x - 20, y: o.y - 19, w: 40, h: 23 }),
    draw(c, o) {   // flache Pflanze mit 1–3 Erdbeeren
      const x = o.x, y = o.y;
      shadow(c, x, y, 17, 4);
      for (const [a, b, rx, ry, rot, col] of [[-10, -4, 7, 4, -0.4, '#4d8a3d'], [10, -4, 7, 4, 0.4, '#4d8a3d'], [-5, -9, 6.5, 4, -0.2, '#5c9c48'], [5, -9, 6.5, 4, 0.2, '#5c9c48'], [0, -5, 7, 4.5, 0, '#68a852']]) {
        c.fillStyle = col; c.beginPath(); c.ellipse(x + a, y + b, rx, ry, rot, 0, Math.PI * 2); c.fill();
      }
      if (!isHarvested(o)) for (const [a, b] of STRAWBERRY_SPOTS.slice(0, strawberries(o))) {
        const sx = x + a, sy = y + b;
        c.fillStyle = '#e0383e'; c.beginPath();
        c.moveTo(sx - 3.2, sy - 1.5); c.quadraticCurveTo(sx - 3.4, sy + 2.5, sx, sy + 4.5); c.quadraticCurveTo(sx + 3.4, sy + 2.5, sx + 3.2, sy - 1.5); c.quadraticCurveTo(sx, sy - 3, sx - 3.2, sy - 1.5); c.fill();
        c.fillStyle = '#ffe08a'; c.fillRect(sx - 1.4, sy + 0.4, 0.8, 0.8); c.fillRect(sx + 0.8, sy + 1.2, 0.8, 0.8); c.fillRect(sx - 0.3, sy + 2.6, 0.8, 0.8);
        c.fillStyle = '#3f7a32'; c.beginPath(); c.ellipse(sx, sy - 2, 3, 1.3, 0, 0, Math.PI * 2); c.fill();
      }
    },
  },
  turnip: {
    label: 'Rübe', collider: () => null,
    bounds: o => ({ x: o.x - 14, y: o.y - 26, w: 28, h: 30 }),
    draw(c, o) {
      const x = o.x, y = o.y;
      ellipse(c, x, y - 2, 11, 4, '#8a6a4a');
      ellipse(c, x, y - 4, 6, 4, '#b04a8e');
      for (const a of [-0.6, -0.2, 0.2, 0.6]) { c.fillStyle = '#4f8a3c'; c.beginPath(); c.ellipse(x + Math.sin(a) * 8, y - 14, 3.2, 9, a, 0, Math.PI * 2); c.fill(); }
    },
  },
  mushroom: {
    label: 'Pilz', collider: () => null,
    bounds: o => ({ x: o.x - 16, y: o.y - 24, w: 32, h: 28 }),
    draw(c, o) {
      const x = o.x, y = o.y;
      shadow(c, x, y, 14, 4);
      for (const [a, s] of [[-6, 1], [7, 0.75]]) {
        rrect(c, x + a - 3 * s, y - 10 * s, 6 * s, 10 * s, 2, '#efe6d3');
        c.fillStyle = '#d64a3a'; c.beginPath(); c.ellipse(x + a, y - 10 * s, 10 * s, 8 * s, 0, Math.PI, 0); c.closePath(); c.fill();
        circle(c, x + a - 4 * s, y - 14 * s, 1.6 * s, '#fff'); circle(c, x + a + 3 * s, y - 15 * s, 1.8 * s, '#fff');
      }
    },
  },
  item: {
    label: 'Gegenstand', collider: () => null,
    bounds: o => ({ x: o.x - 16, y: o.y - 30, w: 32, h: 34 }),
    draw(c, o) {
      shadow(c, o.x, o.y, 11, 4);
      drawItem(c, ITEMS[o.item] ? o.item : 'apfel', o.x, o.y - 14 + Math.sin(time * 3 + o.id) * 1.5, 0.75);
      if ((o.count | 0) > 1) {
        c.font = '800 10px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,0.5)'; c.strokeText('×' + o.count, o.x + 11, o.y - 3);
        c.fillStyle = '#fff'; c.fillText('×' + o.count, o.x + 11, o.y - 3);
      }
    },
  },
  workbench: {
    label: 'Werkbank', collider: o => ({ r: [o.x - 28, o.y - 20, 56, 18] }),
    bounds: o => ({ x: o.x - 32, y: o.y - 46, w: 64, h: 50 }),
    draw(c, o) {
      const x = o.x, y = o.y;
      shadow(c, x, y - 2, 32, 7);
      rrect(c, x - 27, y - 18, 5, 18, 2, WOOD_DD); rrect(c, x + 22, y - 18, 5, 18, 2, WOOD_DD);
      rrect(c, x - 30, y - 36, 60, 20, 3, WOOD_L);
      rrect(c, x - 30, y - 20, 60, 6, [0, 0, 3, 3], '#a57c50');
      c.save(); c.translate(x - 12, y - 30); c.rotate(-0.4);
      rrect(c, -2, -10, 4, 16, 2, WOOD_DD); rrect(c, -6, -12, 12, 5, 1.5, '#8e8b84');
      c.restore();
      poly(c, [x + 2, y - 24, x + 20, y - 24, x + 20, y - 30, x + 6, y - 28], '#c9c6bf');
      rrect(c, x + 16, y - 31, 8, 5, 2, WOOD_DD);
    },
  },
});

const FALL_TIME = 0.8;
function drawStump(c, o) {
  shadow(c, o.x, o.y, 13, 4);
  rrect(c, o.x - 8, o.y - 14, 16, 14, 3, WOOD_DD);
  ellipse(c, o.x, o.y - 14, 8, 3.5, '#d9b07a');
  ellipse(c, o.x, o.y - 14, 4, 1.8, '#c49a6c');
}
// Steine zerbröseln beim Abbauen
{
  const rd = DEFS.rock.draw;
  DEFS.rock.draw = function (c, o) {
    if (o._fall && mode === 'play') {
      const k = clamp(o._fall.t / 0.5, 0, 1);
      c.save(); c.globalAlpha *= 1 - k;
      c.translate(o.x, o.y); c.scale(1 + 0.2 * k, 1 - 0.7 * k); c.translate(-o.x, -o.y);
      rd.call(this, c, o); c.restore();
      return;
    }
    rd.call(this, c, o);
  };
}
// Blumenstrauss als Objekt (z. B. von einer Person per Block „Objekt“ hingestellt)
DEFS.strauss = {
  label: 'Blumenstrauss',
  collider: () => null,
  bounds: o => ({ x: o.x - 12, y: o.y - 26, w: 24, h: 30 }),
  draw(c, o) { shadow(c, o.x, o.y, 9, 3); drawItem(c, 'strauss', o.x, o.y - 12, 1.05); },
};
DEFS.campfire = {
  label: 'Lagerfeuer',
  collider: o => ({ c: [o.x, o.y - 6, 14] }),
  bounds: o => ({ x: o.x - 26, y: o.y - 48, w: 52, h: 54 }),
  draw(c, o) {
    const x = o.x, y = o.y - 6;
    const g = c.createRadialGradient(x, y - 8, 2, x, y - 8, 60);
    g.addColorStop(0, 'rgba(255,170,80,0.35)'); g.addColorStop(1, 'rgba(255,170,80,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y - 8, 60, 0, Math.PI * 2); c.fill();
    ellipse(c, x, y + 2, 20, 8, 'rgba(40,30,20,0.25)');
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; ellipse(c, x + Math.cos(a) * 17, y + Math.sin(a) * 7, 5, 3.6, i % 2 ? '#8e8b84' : '#a3a09a'); }
    c.save(); c.translate(x, y - 2); c.rotate(0.35); rrect(c, -13, -3, 26, 6, 3, '#6b4a2d'); c.rotate(-0.7); rrect(c, -13, -3, 26, 6, 3, '#7b5636'); c.restore();
    const f = Math.sin(time * 12 + o.id) * 2.5;
    flameShape(c, x, y - 2, 1.8, f);
  },
};
// Aufgestellte Sachen (Lagerfeuer, Werkbank) gehören zum Spielstand, nicht zur Welt:
// sie werden aus rt.placed in die Karten eingefügt und sind im Editor unsichtbar.
function syncPlaced() {
  if (!world) return;
  for (const m of Object.values(world.maps)) m.objects = m.objects.filter(o => !o._rt);
  for (const e of rt.placed || []) {
    const m = world.maps[e.map], { map: _m, ...o } = e;   // Radio: mit Liedern und Hörweite
    if (m) m.objects.push({ v: 0.5, ...o, _rt: true });
  }
}
// Platz vor der Spielfigur für den Gegenstand in der Hand
function placeTarget() {
  const h = handDef();
  if (!h || !h.place) return null;
  const p = world.player, d = p._dir || { x: 0, y: 1 };
  const tx = Math.floor((p.x + d.x * 42) / T), ty = Math.floor((p.y + d.y * 42 - 4) / T);
  const o = { id: -5, type: h.place, x: (tx + 0.5) * T, y: (ty + 0.75) * T, v: 0.5 };
  if (typeof radioSnap === 'function') radioSnap(o);   // Radio: auch auf einen Tisch
  return inWorld(o.x, o.y) && canPlace(o) ? o : null;
}
function placeHand(o) {
  const s = rt.inv[rt.sel];
  if (!s || !ITEMS[s.item].place) return;
  s.n--; if (!s.n) rt.inv[rt.sel] = null;
  invChanged();
  const e = { id: 1000000 + rt.dropId++, map: viewId, type: o.type, x: o.x, y: o.y };
  if (s.data) {   // Radio: Lieder mitnehmen; aufgestellt ist es zuerst aus
    e.songs = s.data.songs || []; if (s.data.dist) e.dist = s.data.dist;
    if (s.data.st && s.data.st.vol != null) e.vol = s.data.st.vol;   // Lautstärke bleibt beim Wiederaufstellen
    (rt.radios = rt.radios || {})[e.id] = { on: false, i: (s.data.st && s.data.st.i) || 0 };
    if (typeof addPuff === 'function') addPuff(o.x, o.y);
  }
  rt.placed.push(e);
  sfx('place');
  syncPlaced();
  world.player._swing = 0.25;
  saveGameSoon();
}
// Bäume: im Spiel fällbar (Baumstumpf) und wackeln beim Schlagen
for (const t of ['tree', 'pine']) {
  const def = DEFS[t], draw = def.draw, bounds = def.bounds;
  def.bounds = o => (isChopped(o) ? { x: o.x - 15, y: o.y - 22, w: 30, h: 28 } : bounds(o));
  def.draw = function (c, o) {
    if (o._fall && o._fall.t < FALL_TIME && mode === 'play') {
      // Baum fällt in sich zusammen: staucht, neigt sich leicht und verblasst
      const k = o._fall.t / FALL_TIME, e = k * k;
      drawStump(c, o);
      c.save();
      c.globalAlpha *= 1 - clamp((k - 0.55) / 0.45, 0, 1);
      c.translate(o.x, o.y); c.rotate(o._fall.dir * 0.35 * e); c.scale(1 + 0.25 * e, 1 - 0.85 * e); c.translate(-o.x, -o.y);
      draw.call(this, c, o);
      c.restore();
      return;
    }
    if (isChopped(o)) {
      shadow(c, o.x, o.y, 13, 4);
      rrect(c, o.x - 8, o.y - 14, 16, 14, 3, WOOD_DD);
      ellipse(c, o.x, o.y - 14, 8, 3.5, '#d9b07a');
      ellipse(c, o.x, o.y - 14, 4, 1.8, '#c49a6c');
      return;
    }
    if (o._shake > 0) {
      c.save(); c.translate(Math.sin(time * 70) * 2.5 * Math.min(1, o._shake / 0.2), 0);
      draw.call(this, c, o); c.restore();
    } else draw.call(this, c, o);
  };
}

/* --------------------------------------------------- Aktionen der Spielfigur */
const floaters = [];
function addFloater(text, x, y, color = '#fff') { floaters.push({ map: viewId, x, y, text, t: 0, color }); }

// Symbole, die vom Fundort zur Spielfigur fliegen; danach kurz "+n" mit Symbol über der Figur
const flyers = [];
const timers = [];
function later(s, fn) { timers.push({ t: s, fn }); }
function itemPop(item, n, delay = 0) { floaters.push({ map: viewId, item, n, t: -delay, follow: true }); }
function giveToPlayer(y, x, yy) {
  const p = world.player;
  let k = 0;
  if (typeof sfx === 'function') setTimeout(() => sfx('pickup'), x != null ? 450 : 0);
  for (const it in y) {
    const left = addItem(it, y[it]);
    if (left > 0) { spawnDrop(it, left, p.x, p.y + 12); toast('Inventar voll – liegt auf dem Boden', 1200); }
    if (x != null) {
      // ein paar Stück fliegen sichtbar zur Figur
      for (let i = 0; i < Math.min(3, y[it]); i++) flyers.push({ map: viewId, item: it, x0: x + (i - 1) * 8, y0: (yy ?? p.y) + (i % 2) * 4, t: -(k * 0.12 + i * 0.07), dur: 0.55 });
      itemPop(it, y[it], 0.5 + k * 0.12);
    } else itemPop(it, y[it], k * 0.12);
    k++;
  }
}
/* ---------- Arbeiten mit Fortschrittsbalken (Ernten, Fällen, Abbauen) ---------- */
let work = null;   // { t, dur, ax, ay, done, target }
const GATHER_TIME = { bush: 2, berrybush: 2.5, hay: 2, log: 2.5, pebbles: 1.2, turnip: 1, mushroom: 0.6, flowers: 0.6, item: 0.3 };
const axePower = () => { const h = handDef(); return h && h.tool === 'axe' ? h.power : 0; };
// angefangene Arbeit merkt sich ihren Anteil (0–1) pro Ziel in rt.workProg
// small: kleine Sachen (Äpfel, Blumen, Ernte …) – unterbrochen (E los / Laufen) beginnt es beim nächsten Mal von vorne
function startWork(dur, ax, ay, done, target, key, small) {
  const p = world.player;
  if (target) { const dx = target.x - p.x, dy = target.y - p.y, d = Math.hypot(dx, dy) || 1; p._dir = { x: dx / d, y: dy / d }; }
  key = key || (target && target.id != null ? 'o' + target.id : null);
  if (small && key) delete rt.workProg[key];
  const saved = !small && key && rt.workProg[key];
  // Fortschritt erscheint als Strich über dem E – dort, wo vorher der Hinweis stand
  const a = interact && typeof interactAnchor === 'function' ? interactAnchor(interact) : { x: ax, y: ay };
  work = { t: saved ? Math.min(0.99, saved.f) * dur : 0, dur, ax: a.x, ay: a.y, done, target, key, age: 0, small: !!small };
}
function pauseWork() {
  if (!work) return;
  if (work.key && work.t > 0 && !work.small) { rt.workProg[work.key] = { f: work.t / work.dur, ax: work.ax, ay: work.ay, map: viewId }; saveGameSoon(); }
  work = null;
  world.player._swing = 0;
}
// gehört ein gespeicherter Fortschritt noch zu etwas Vorhandenem?
function progValid(key) {
  const id = key.slice(1);
  if (key[0] === 'c') return rt.crops.some(c => String(c.id) === id);
  return !rt.taken[id] && !rt.chopped[id];
}
function updateWork(dt, moving) {
  if (!work) return;
  const p = world.player;
  if (moving || dialog) { pauseWork(); return; }                     // Laufen unterbricht – Stand bleibt gespeichert
  if (!(keys.KeyE || keys.KeyF)) {                                  // nur arbeiten, solange E gedrückt ist
    if (work.small) work = null;                                     // kleine Sachen: losgelassen = abgebrochen
    p._swing = 0; return;
  }
  work.t += dt; work.age = (work.age || 0) + dt;
  p._swing = 0.15 + 0.15 * Math.sin(time * 11);                     // Arbeitsbewegung
  // Arbeitsgeräusch im Takt der Bewegung
  work.snd = (work.snd || 0) + dt;
  if (work.snd > 0.57) {
    work.snd = 0;
    const tg = work.target;
    if (typeof sfx === 'function') sfx(tg && isTreeObj(tg) ? 'hit' : tg && tg.type === 'rock' ? 'stone' : 'rustle');
  }
  if (work.target && isTreeObj(work.target) && Math.sin(time * 11) > 0.85) work.target._shake = 0.2;
  if (work.t >= work.dur) {
    const d = work.done;
    if (work.key) delete rt.workProg[work.key];
    work = null; p._swing = 0; d();
  }
}
// Fortschritt = Strich über dem E (grow: E wird beim Arbeiten langsam grösser)
function bar(x0, y, f, alpha, grow = 0) {
  ctx.save(); ctx.globalAlpha = alpha;
  drawEKey(x0, y, 12, true, Math.max(0.001, f), grow);
  ctx.restore();
}
function drawWorkBar() {
  if (!playerHere()) return;
  const p = world.player;
  // angefangene, unterbrochene Arbeiten in der Nähe blass anzeigen
  for (const k in rt.workProg) {
    const e = rt.workProg[k];
    if (!progValid(k)) { delete rt.workProg[k]; continue; }
    if (e.map !== viewId || (work && work.key === k) || Math.hypot(p.x - e.ax, p.y - e.ay) > 170) continue;
    if (interact && !work && HOLD_KINDS.has(interact.kind) && interactProg(interact) === e.f) continue;   // steht schon im E-Hinweis
    bar(e.ax, e.ay, e.f, 0.55);
  }
  if (work && !work.hinted) { const g = Math.min(1, (work.age || 0) / 0.8); bar(work.ax, work.ay + Math.sin(time * 4) * 1, work.t / work.dur, 1, g * g * (3 - 2 * g)); }
}
function playerGather(o) {
  startWork(GATHER_TIME[o.type] ?? 0.6, o.x, boundsOf(o).y - 12, () => { if (canGather(o)) giveToPlayer(takeGather(o), o.x, o.y - 40); }, o, null, true);
}
// Bäume: mit leerer Hand sehr langsam, mit Axt schneller
function playerChop(o) {
  startWork([12, 4, 2][axePower()] || 2, o.x, o.y - 66, () => {
    if (isChopped(o)) return;
    rt.chopped[o.id] = gameNow();
    questTask('chop', o);
    if (typeof tutEvent === 'function') tutEvent('chop', o);
    const p = world.player;
    o._fall = { t: 0, dir: p.x < o.x ? 1 : -1 };          // erst zusammenfallen …
    if (typeof sfx === 'function') sfx('fall');
    later(FALL_TIME, () => giveToPlayer({ holz: 3 }, o.x, o.y - 20));   // … dann zur Figur
    saveGameSoon();
  }, o);
}
// Baumstumpf mit der Axt entfernen: 1 Holz
function playerStump(o) {
  startWork(axePower() >= 2 ? 1.5 : 3, o.x, o.y - 30, () => {
    if (rt.taken[o.id]) return;
    rt.taken[o.id] = true; delete rt.chopped[o.id];
    sfx('hit');
    giveToPlayer({ holz: 1 }, o.x, o.y - 12);
    saveGameSoon();
  }, o);
}
// Busch mit der Axt abholzen: 1 Holz, mit 50 % ein Buschsamen
function playerChopBush(o) {
  startWork(axePower() >= 2 ? 1.5 : 2.5, o.x, boundsOf(o).y - 12, () => {
    if (rt.taken[o.id]) return;
    rt.taken[o.id] = true;
    sfx('rustle');
    const y = { holz: 1 };
    if (Math.random() < 0.5) y.buschsamen = 1;
    giveToPlayer(y, o.x, o.y - 12);
    saveGameSoon();
  }, o);
}
// grosse Steine abbauen
function playerMine(o) {
  startWork([14, 7, 4][axePower()] || 4, o.x, boundsOf(o).y - 12, () => {
    if (rt.taken[o.id] || o._fall) return;
    o._fall = { t: 0 };
    questTask('mine', o);
    later(0.5, () => { rt.taken[o.id] = true; o._fall = null; giveToPlayer({ stein: 3 }, o.x, o.y - 12); saveGameSoon(); });
  }, o);
}
function findWaterNear(x, y, r) {
  let best = null, bd = r;
  const tx0 = Math.floor((x - r) / T), tx1 = Math.floor((x + r) / T), ty0 = Math.floor((y - r) / T), ty1 = Math.floor((y + r) / T);
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    if (tileAt(tx, ty) !== 3) continue;
    const nx = clamp(x, tx * T, tx * T + T), ny = clamp(y, ty * T, ty * T + T), d = Math.hypot(nx - x, ny - y);
    if (d < bd) { bd = d; best = { x: clamp(x, tx * T + 10, tx * T + T - 10), y: clamp(y, ty * T + 10, ty * T + T - 10) }; }
  }
  return best;
}
function startFishing() {
  const p = world.player, w = findWaterNear(p.x, p.y, 44);
  if (!w) return;
  const dir = { x: Math.sign(w.x - p.x) * (Math.abs(w.x - p.x) > Math.abs(w.y - p.y) ? 1 : 0), y: Math.abs(w.y - p.y) >= Math.abs(w.x - p.x) ? Math.sign(w.y - p.y) : 0 };
  // Schwimmer bis zu zwei Felder weiter rauswerfen – nur so weit, wie durchgehend Wasser ist
  let bx = w.x, by = w.y;
  for (let k = 1; k <= 2; k++) {
    const nx = w.x + dir.x * T * k, ny = w.y + dir.y * T * k;
    if (tileAt(Math.floor(nx / T), Math.floor(ny / T)) !== 3) break;
    bx = nx; by = ny;
  }
  p._fish = { t: 1.6 + Math.random() * 2.2, bx, by };
  p._dir = dir;
}
function updatePlayerExtras(dt, moving) {
  const p = world.player;
  if (p._swing > 0 && !work) p._swing -= dt;
  updateWork(dt, moving);
  updateCrafting(dt);
  if (typeof updateCrops === 'function') updateCrops();
  if (p._fish) {
    if (moving) { p._fish = null; addFloater('Angeln abgebrochen', p.x, p.y - 60); }
    else if ((p._fish.t -= dt) <= 0) {
      p._fish = null;
      sfx('splash');
      if (Math.random() < 0.8) { giveToPlayer({ fisch: 1 }); questTask('fish'); }
      else addFloater('Nichts hat angebissen …', p.x, p.y - 60);
    }
  }
  for (const o of map.objects) {
    if (o._shake > 0) o._shake -= dt;
    if (o._fall && (o._fall.t += dt) > 3) o._fall = null;
  }
  for (let i = timers.length - 1; i >= 0; i--) if ((timers[i].t -= dt) <= 0) { const f = timers[i].fn; timers.splice(i, 1); f(); }
  for (let i = flyers.length - 1; i >= 0; i--) if ((flyers[i].t += dt) > flyers[i].dur) flyers.splice(i, 1);
  for (let i = floaters.length - 1; i >= 0; i--) if ((floaters[i].t += dt) > 1.4) floaters.splice(i, 1);
}
function useHand() {
  const def = handDef();
  if (!def) return;
  if (def.food) {
    const s = rt.inv[rt.sel];
    s.n--; if (!s.n) rt.inv[rt.sel] = null;
    invChanged();
    const p = world.player;
    p._swing = 0.2;
    sfx('eat');
  } else if (def.tool) {
    if (interact && ['chop', 'mine', 'fish'].includes(interact.kind)) doInteract();
    else toast(def.tool === 'axe' ? 'Stell dich vor einen Baum und drücke E' : 'Stell dich ans Wasser und drücke E', 1400);
  } else if (def.seed) {
    if (interact && interact.kind === 'plant') doInteract();
    else toast('Schau auf ein freies Gras- oder Wegfeld und drücke E zum Säen', 1600);
  } else if (def.hint) toast(def.hint, 1800);
  else toast(`${def.name} kann man nicht benutzen – aber vielleicht jemandem schenken?`, 1600);
}

/* ------------------------------------------------------------ Abgelegtes */
function spawnDrop(item, n, x, y) {
  rt.drops.push({ id: rt.dropId++, map: viewId, x: clamp(x, 10, map.w * T - 10), y: clamp(y, 10, map.h * T - 10), item, n });
  saveGameSoon();
}
function dropHand(all) {
  const s = rt.inv[rt.sel];
  if (!s) return;
  if (s.data) { sfx('error'); return; }   // Radio: nur aufstellen (E), nicht fallen lassen
  const p = world.player, d = p._dir || { x: 0, y: 1 };
  const n = all ? s.n : 1;
  spawnDrop(s.item, n, p.x + d.x * 26, p.y + d.y * 26 + 4);
  s.n -= n; if (!s.n) rt.inv[rt.sel] = null;
  invChanged();
}
function pickupDrop(d) {
  const left = addItem(d.item, d.n);
  flyers.push({ map: viewId, item: d.item, x0: d.x, y0: d.y - 10, t: 0, dur: 0.4 });
  itemPop(d.item, d.n - left, 0.35);
  if (left > 0) { d.n = left; toast('Inventar voll', 900); }
  else rt.drops.splice(rt.drops.indexOf(d), 1);
  saveGameSoon();
}
function drawDrops() {
  for (const d of rt.drops) {
    if (d.map !== viewId) continue;
    shadow(ctx, d.x, d.y, 9, 3.5);
    drawItem(ctx, d.item, d.x, d.y - 12 + Math.sin(time * 3 + d.id) * 1.5, 0.6);
  }
}
function drawFloaters() {
  const p = world.player;
  // fliegende Symbole (Bogen zur Spielfigur, werden kleiner)
  for (const f of flyers) {
    if (f.map !== viewId || f.t < 0) continue;
    const k = f.t / f.dur, e = k * k * (3 - 2 * k);
    const x = f.x0 + (p.x - f.x0) * e, y = f.y0 + (p.y - 30 - f.y0) * e - Math.sin(Math.PI * k) * 40;
    drawItem(ctx, f.item, x, y, 0.55 - 0.25 * k);
  }
  ctx.font = '800 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  // "+n" mit Symbol über der Spielfigur
  let slot = 0;
  const slots = new Map();   // eigene Reihe pro Roboter
  for (const f of floaters) {
    if (!f.item || f.map !== viewId || f.t < 0) continue;
    const o = f.at || p, s = f.at ? (slots.get(o) || 0) : slot;
    if (f.at) slots.set(o, s + 1); else slot++;
    const a = clamp(1.4 - f.t, 0, 1), y = o.y - (f.at ? 106 : 70) - s * 20 - f.t * 14, x = o.x;
    ctx.globalAlpha = a;
    ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(30,45,25,0.7)'; ctx.strokeText('+' + f.n, x - 8, y);
    ctx.fillStyle = '#fff'; ctx.fillText('+' + f.n, x - 8, y);
    drawItem(ctx, f.item, x + 12, y, 0.45);
  }
  for (const f of floaters) {
    if (f.item || f.map !== viewId) continue;
    const a = clamp(1.4 - f.t, 0, 1), y = f.y - f.t * 26;
    ctx.globalAlpha = a;
    ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(30,45,25,0.75)'; ctx.strokeText(f.text, f.x, y);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, y);
  }
  ctx.globalAlpha = 1;
}
// Gegenstand in der Hand der Spielfigur
function drawHeld(c, o, by) {
  const k = handItem();
  if (!k) return;
  const dir = o._dir || { x: 0, y: 1 }, left = dir.x < -0.3;
  const hx = o.x + (left ? -11 : 11), hy = by - 9;
  const sw = o._swing > 0 ? Math.sin((o._swing / 0.3) * Math.PI) : 0;
  c.save(); c.translate(hx, hy);
  if (left) c.scale(-1, 1);
  c.rotate(-0.35 + sw * 1.3);
  drawItem(c, k, 4, -7, 0.55);
  c.restore();
}
function drawFishingLine() {
  const p = world.player;
  if (!p._fish || !playerHere()) return;
  const f = p._fish, left = (p._dir || { x: 0 }).x < -0.3;
  const tipX = p.x + (left ? -20 : 20), tipY = p.y - 36;
  const bob = Math.sin(time * 6) * 1.5 + (f.t < 0.5 ? Math.sin(time * 40) * 2 : 0);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(tipX, tipY); ctx.quadraticCurveTo((tipX + f.bx) / 2, Math.max(tipY, f.by) + 8, f.bx, f.by + bob); ctx.stroke();
  circle(ctx, f.bx, f.by + bob, 3.5, '#e5484d');
  circle(ctx, f.bx, f.by + bob - 2, 2, '#fff');
}

/* ---------------------------------------------------------------- UI */
let invOpen = false, craftOpen = false, cursorStack = null;
/* ---------- Truhen: rt.chests[id] = Fächer; Inhalt beim Start aus dem Editor (o.items) */
const CHEST_SLOTS = 15, CHEST_BASE = 100;
let openChestObj = null;
function chestSlots(o) {
  const all = rt.chests || (rt.chests = {});
  let a = all[o.id];
  if (!Array.isArray(a)) {
    a = all[o.id] = new Array(CHEST_SLOTS).fill(null);
    let j = 0;
    for (const r of o.items || []) {
      if (!ITEMS[r.item]) continue;
      let n = Math.max(1, Math.floor(r.n) || 1);
      while (n > 0 && j < CHEST_SLOTS) { const k = Math.min(n, itemStack(r.item)); a[j++] = { item: r.item, n: k }; n -= k; }
    }
  }
  return a;
}
// Fach → [Liste, Index]
const EQUIP_RADIO = 400;   // Ausrüstung: Platz fürs Radio (später: Rüstung …)
const equipOf = () => rt.equip || (rt.equip = {});
const slotRef = i => (i === EQUIP_RADIO ? [equipOf(), 'radio'] : i === TRASH_I ? [[trash ? trash.stack : null], 0] : i >= CHEST_BASE ? [openChestObj ? chestSlots(openChestObj) : [], i - CHEST_BASE] : [rt.inv, i]);
/* ---------- Löschen-Feld: abgelegte Sachen verschwinden nach 5 s (radial ablaufend) oder wenn etwas anderes darauf kommt */
const TRASH_I = 300, TRASH_TIME = 5000;
let trash = null;   // { stack, until }
function trashPut(stack) {
  trash = { stack, until: performance.now() + TRASH_TIME };   // altes wird überschrieben = gelöscht
  const mine = trash;
  setTimeout(() => { if (trash === mine) { trash = null; renderInv(); } }, TRASH_TIME + 30);   // löscht sicher, auch ohne Animation
  if (typeof sfx === 'function') sfx('place');
  requestAnimationFrame(trashTick);
}
function trashTick() {
  const ring = document.querySelector('#invTrash .trash-ring');
  if (!trash) { if (ring) ring.style.background = ''; return; }
  const left = (trash.until - performance.now()) / TRASH_TIME;
  if (left <= 0) { trash = null; renderInv(); return; }
  if (ring) ring.style.background = `conic-gradient(rgba(214,72,60,0.38) ${left * 360}deg, transparent 0)`;
  requestAnimationFrame(trashTick);
}
// Stapel in einen Bereich legen (erst auffüllen, dann freie Fächer); gibt den Rest zurück
function stackInto(arr, from, to, item, n) {
  for (let j = from; j < to && n > 0; j++) { const t = arr[j]; if (t && t.item === item && t.n < itemStack(item)) { const a = Math.min(n, itemStack(item) - t.n); t.n += a; n -= a; } }
  for (let j = from; j < to && n > 0; j++) if (!arr[j] && (arr !== rt.inv || slotFree(j, item))) { const a = Math.min(n, itemStack(item)); arr[j] = { item, n: a }; n -= a; }
  return n;
}
function openChest(o) {
  openChestObj = o;
  chestSlots(o);
  openInventory(null);
  sfx('door');
}
const invSlots = [];   // [{el, i}]
function slotEl(i, withKey) {
  const s = el('div', { class: 'slot' });
  s.dataset.i = i;
  if (withKey) s.append(el('span', { class: 'key', text: String(i + 1) }));
  s.addEventListener('mousedown', e => onSlotDown(i, e));
  s.addEventListener('contextmenu', e => e.preventDefault());
  invSlots.push({ el: s, i });
  return s;
}
function buildInvUI() {
  const hb = $('hotbar'), grid = $('invGrid'), hot = $('invHot');
  hb.innerHTML = ''; grid.innerHTML = ''; hot.innerHTML = ''; invSlots.length = 0;
  for (let i = 0; i < HOTBAR; i++) hb.append(slotEl(i, true));
  // nur mit Kontroller sichtbar: ▲ = Inventar öffnen
  hb.append(el('button', { class: 'hb-pad', title: 'Inventar (▲)', onclick: () => { if (mode === 'play' && !dialog) toggleInventory(); } }, el('span', { class: 'pad-tri' }), el('span', { class: 'hb-pad-lbl', text: 'Inventar' })));
  for (let i = HOTBAR; i < INV_SLOTS; i++) grid.append(slotEl(i, false));
  for (let i = 0; i < HOTBAR; i++) hot.append(slotEl(i, true));
  const ts = slotEl(TRASH_I, false); ts.classList.add('trash'); ts.append(el('span', { class: 'trash-ring' }), el('span', { class: 'trash-ico', text: '🗑' }));
  $('invTrash').prepend(ts);
  // Ausrüstung: Radio (läuft dort als Musik für die ganze Welt) + Knöpfe an/aus, nächstes Lied
  const eq = $('invEquip'); eq.innerHTML = '';
  const es = slotEl(EQUIP_RADIO, false); es.classList.add('equip');
  eq.append(es, el('div', { class: 'eq-ctl' },
    el('button', { class: 'mini', id: 'eqOn', title: 'Ein / aus', onclick: () => equipRadioToggle() }),
    el('button', { class: 'mini', id: 'eqNext', title: 'Nächstes Lied', text: '»', onclick: () => equipRadioNext() })),
    el('input', { type: 'range', class: 'eq-vol', id: 'eqVol', min: '0', max: '1', step: '0.05', title: 'Lautstärke',
      oninput: e => { const d = equipOf().radio && equipOf().radio.data; if (d && d.st) { d.st.vol = +e.target.value; saveGameSoon(); } } }));
  const cg = $('chestGrid'); cg.innerHTML = '';
  for (let j = 0; j < CHEST_SLOTS; j++) cg.append(slotEl(CHEST_BASE + j, false));
  $('invClose').addEventListener('click', closeInventory);
  $('invOverlay').addEventListener('mousedown', e => { if (e.target.id === 'invOverlay' || e.target.classList.contains('inv-wrap')) closeInventory(); });
  addEventListener('mousemove', e => { const c = $('cursorItem'); c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; });
  renderInv();
}
function renderInv() {
  if (!invSlots.length) return;
  for (const { el: s, i } of invSlots) {
    const [A, k] = slotRef(i), st = A[k] || null, fx = i < CHEST_BASE ? fixedAt(i) : null;
    for (const ch of [...s.querySelectorAll('img,.cnt,.pin')]) ch.remove();
    s.classList.toggle('fixed', !!fx);
    if (fx) s.append(el('span', { class: 'pin', text: '📌' }));
    if (fx && !st && ITEMS[fx]) s.append(el('img', { class: 'ghost', src: itemIcon(fx), alt: '' }));
    if (i === EQUIP_RADIO && !st) s.append(el('img', { class: 'ghost', src: itemIcon('radio'), alt: '' }));
    if (st) {
      s.append(el('img', { src: itemIcon(st.item), alt: '' }));
      if (st.n > 1) s.append(el('span', { class: 'cnt', text: String(st.n) }));
    }
    s.title = st ? ITEMS[st.item].name : '';
    s.classList.toggle('sel', i === rt.sel && i < HOTBAR);
  }
  const er = equipOf().radio, eOn = $('eqOn'), eNx = $('eqNext');
  if (eOn) {
    const on = er && typeof radioOn === 'function' && radioOn(er.data || {});
    eOn.textContent = on ? '■' : '▶'; eOn.disabled = !er; eNx.disabled = !er;
    const ev = $('eqVol'), st = er && er.data && er.data.st;
    if (ev) { ev.disabled = !st; ev.value = String(st ? st.vol ?? 1 : 1); }
  }
  const cur = $('cursorItem');
  cur.innerHTML = '';
  cur.style.display = cursorStack ? 'block' : 'none';
  if (cursorStack) {
    cur.append(el('img', { src: itemIcon(cursorStack.item), alt: '' }));
    if (cursorStack.n > 1) cur.append(el('span', { class: 'cnt', text: String(cursorStack.n) }));
  }
  if (craftOpen) renderCraft();
  if (typeof renderQuestLog === 'function') renderQuestLog();
}
function invChanged() { renderInv(); saveGameSoon(); }

// Rechtsklick auf ein Fach im Inventar: Löschen / Fixieren
function hideSlotMenu() { const m = $('slotMenu'); if (m) m.remove(); }
function showSlotMenu(x, y, i) {
  hideSlotMenu();
  const s = rt.inv[i], fx = fixedAt(i);
  const m = el('div', { id: 'slotMenu', class: 'card ctx-menu' },
    fx ? el('button', { text: '📌 Lösen', onclick: () => { delete rt.fixed[i]; hideSlotMenu(); invChanged(); } })
      : el('button', { text: '📌 Fixieren', title: 'Dieses Fach bleibt für diesen Gegenstand reserviert', onclick: () => { (rt.fixed = rt.fixed || {})[i] = s.item; hideSlotMenu(); invChanged(); } }),
  );
  m.style.left = x + 'px'; m.style.top = y + 'px';
  document.body.append(m);
  const r = m.getBoundingClientRect();
  if (r.right > innerWidth - 6) m.style.left = (innerWidth - r.width - 6) + 'px';
  if (r.bottom > innerHeight - 6) m.style.top = (innerHeight - r.height - 6) + 'px';
}
addEventListener('mousedown', e => { if (!e.target.closest('#slotMenu')) hideSlotMenu(); }, true);
function onSlotDown(i, e) {
  e.preventDefault();
  if (!invOpen) { selectHot(i); return; }
  if (i === TRASH_I) {   // Löschen-Feld: ablegen (überschreibt) oder wieder herausnehmen
    if (cursorStack) { trashPut(cursorStack); cursorStack = null; }
    else if (trash) { cursorStack = trash.stack; trash = null; }
    invChanged(); return;
  }
  const [A, k] = slotRef(i), s = A[k];
  // fixiertes Fach nimmt nur seinen eigenen Gegenstand an
  const blocked = item => (i === EQUIP_RADIO ? !(ITEMS[item] && ITEMS[item].equip === 'radio') : i < CHEST_BASE && fixedAt(i) && fixedAt(i) !== item);
  if (e.button === 2 && !cursorStack && i < CHEST_BASE && (s || fixedAt(i)) && !(s && s.data)) { showSlotMenu(e.clientX, e.clientY, i); return; }
  if (cursorStack && blocked(cursorStack.item)) return;
  if (e.shiftKey && s && !cursorStack && s.data) {
    // Gegenstand mit Daten (Radio) als Ganzes verschieben
    A[k] = null;
    const ok = openChestObj && i >= CHEST_BASE ? putWhole(rt.inv, 0, INV_SLOTS, s)
      : openChestObj ? putWhole(chestSlots(openChestObj), 0, CHEST_SLOTS, s)
      : i === EQUIP_RADIO ? putWhole(rt.inv, 0, INV_SLOTS, s)
      : !equipOf().radio && ITEMS[s.item].equip === 'radio' ? (equipOf().radio = s, true)
      : putWhole(rt.inv, ...(i < HOTBAR ? [HOTBAR, INV_SLOTS] : [0, HOTBAR]), s);
    if (!ok) A[k] = s;
  } else if (e.shiftKey && s && !cursorStack) {
    // Shift: Truhe ↔ Inventar, sonst Schnellzugriff ↔ Inventar
    A[k] = null;
    let n;
    if (openChestObj && i >= CHEST_BASE) { n = stackInto(rt.inv, 0, HOTBAR, s.item, s.n); n = stackInto(rt.inv, HOTBAR, INV_SLOTS, s.item, n); }
    else if (openChestObj) n = stackInto(chestSlots(openChestObj), 0, CHEST_SLOTS, s.item, s.n);
    else { const range = i < HOTBAR ? [HOTBAR, INV_SLOTS] : [0, HOTBAR]; n = stackInto(rt.inv, range[0], range[1], s.item, s.n); }
    if (n > 0) A[k] = { item: s.item, n };
  } else if (e.button === 2) {
    if (!cursorStack && s) { const h = Math.ceil(s.n / 2); cursorStack = { ...s, n: h }; s.n -= h; if (!s.n) A[k] = null; }
    else if (cursorStack && (!s || (s.item === cursorStack.item && s.n < itemStack(s.item)))) {
      if (cursorStack.data) { if (!s) { A[k] = cursorStack; cursorStack = null; } invChanged(); return; }
      if (s) s.n++; else A[k] = { item: cursorStack.item, n: 1 };
      if (!--cursorStack.n) cursorStack = null;
    }
  } else {
    if (!cursorStack) { if (s) { cursorStack = s; A[k] = null; } }
    else if (!s) { A[k] = cursorStack; cursorStack = null; }
    else if (s.item === cursorStack.item && s.n < itemStack(s.item)) {
      const a = Math.min(cursorStack.n, itemStack(s.item) - s.n); s.n += a; cursorStack.n -= a; if (!cursorStack.n) cursorStack = null;
    } else { A[k] = cursorStack; cursorStack = s; }
  }
  invChanged();
}
let handNameTimer = 0;
function selectHot(i) {
  rt.sel = clamp(i, 0, HOTBAR - 1);
  const h = $('handName'), d = handDef();
  h.textContent = d ? d.name : 'Leere Hand';
  h.classList.add('show');
  clearTimeout(handNameTimer);
  handNameTimer = setTimeout(() => h.classList.remove('show'), 1200);
  renderInv();
}
function openInventory(station) {
  if (station !== null) openChestObj = null;
  invOpen = true; craftOpen = station === null ? false : station || 'hand'; craftKey = false;
  craftSel = -1;
  $('invOverlay').classList.remove('hidden');
  $('craft').classList.toggle('hidden', !craftOpen);
  $('chestCard').classList.toggle('hidden', !openChestObj);
  renderInv();
}
function closeInventory() {
  if (!invOpen) return;
  if (cursorStack && cursorStack.data) { if (!addStack(cursorStack) && !equipOf().radio) equipOf().radio = cursorStack; cursorStack = null; }
  if (cursorStack) { const left = addItem(cursorStack.item, cursorStack.n); if (left) spawnDrop(cursorStack.item, left, world.player.x, world.player.y + 12); cursorStack = null; }
  if (openChestObj) sfx('door');
  invOpen = false; craftOpen = false; openChestObj = null;
  hideSlotMenu();
  for (const k in craftProg) craftProg[k] = 0;   // Herstellen abgebrochen
  $('invOverlay').classList.add('hidden');
  renderInv();
}
function toggleInventory() { if (invOpen) closeInventory(); else openInventory('hand'); }

// Herstellen braucht Zeit: Rezept wählen (W/S, Pfeile, Klick), dann E lange drücken (oder den Knopf)
let craftSel = -1, craftHold = false, craftBars = [], craftKey = false;
const craftProg = {};
const canCraft = r => Object.entries(r.need).every(([k, n]) => countItem(k) >= n);
function stationRecipes() {
  return RECIPES.filter(r => r.station === craftOpen);   // an Werkbank / Feuer nur, was es nur dort gibt
}
function markCraftSel() { document.querySelectorAll('#craft .recipe').forEach((e, i) => e.classList.toggle('sel', i === craftSel)); }
function renderCraft() {
  const box = $('craft');
  box.innerHTML = '';
  craftBars = [];
  const list = stationRecipes();
  if (craftSel < 0 || craftSel >= list.length) craftSel = Math.max(0, list.findIndex(canCraft));
  box.append(el('h4', { text: STATIONS[craftOpen] }));
  list.forEach((r, i) => {
    const can = canCraft(r);
    const bar = el('div', { class: 'r-bar' });
    bar.style.width = (100 * (craftProg[r.out] || 0) / r.time) + '%';
    craftBars[i] = bar;
    const hold = el('button', { class: 'btn primary r-hold', disabled: !can, title: 'E lange drücken (oder Knopf gedrückt halten)' }, el('span', { class: 'ekey long', text: 'E' }));
    hold.addEventListener('pointerdown', e => { e.preventDefault(); craftSel = i; craftHold = true; markCraftSel(); });
    box.append(el('div', { class: 'recipe' + (i === craftSel ? ' sel' : '') + (can ? '' : ' no'), onclick: () => { craftSel = i; markCraftSel(); } },
      bar,
      el('img', { src: itemIcon(r.out), alt: '' }),
      el('div', { class: 'r-main' },
        el('div', { class: 'r-name', text: ITEMS[r.out].name + (r.n > 1 ? ' ×' + r.n : '') }),
        el('div', { class: 'r-need' },
          Object.entries(r.need).map(([k, n]) => el('span', { class: countItem(k) >= n ? '' : 'miss', title: ITEMS[k].name },
            el('img', { src: itemIcon(k), alt: '' }), `${countItem(k)}/${n}`)))),
      hold));
  });
}
addEventListener('pointerup', () => { craftHold = false; });
// an Werkbank / Feuer: W/S oder Pfeile wählen das Rezept, E lange drücken stellt her
// (capture: läuft vor dem Spiel-Handler, damit das E, das die Werkbank öffnet, nicht gleich herstellt)
addEventListener('keydown', e => {
  if (!invOpen || !craftOpen || mode !== 'play') return;
  const code = e.code === 'Enter' || e.code === 'NumpadEnter' ? 'KeyE' : e.code;
  if (code === 'KeyE' && !e.repeat) craftKey = true;
  const step = { ArrowUp: -1, KeyW: -1, ArrowDown: 1, KeyS: 1 }[code];
  if (step) {
    const n = stationRecipes().length;
    if (n) { craftSel = (craftSel + step + n) % n; markCraftSel(); }
    e.preventDefault();
  }
}, true);
addEventListener('keyup', e => { if (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'NumpadEnter') craftKey = false; }, true);
function updateCrafting(dt) {
  if (!invOpen || !craftOpen) return;
  const list = stationRecipes(), r = list[craftSel];
  // losgelassen oder anderes Rezept: Fortschritt zurück auf 0
  const held = (craftKey && keys.KeyE) || keys.KeyF || craftHold;
  for (const k in craftProg) if (craftProg[k] && (!r || k !== r.out || !held)) {
    craftProg[k] = 0;
    list.forEach((x, i) => { if (x.out === k && craftBars[i]) craftBars[i].style.width = '0%'; });
  }
  if (!r || !held || !canCraft(r)) return;
  craftProg[r.out] = (craftProg[r.out] || 0) + dt;
  if (craftProg[r.out] >= r.time) {
    craftProg[r.out] = 0;
    for (const [k, n] of Object.entries(r.need)) removeItem(k, n);
    const left = addItem(r.out, r.n);
    if (left) spawnDrop(r.out, left, world.player.x, world.player.y + 12);
    if (typeof sfx === 'function') sfx('craft');
    toast(`${ITEMS[r.out].name} hergestellt!`, 900);
    return;
  }
  const bar = craftBars[craftSel];
  if (bar) bar.style.width = (100 * craftProg[r.out] / r.time) + '%';
}

// Auswahlfeld für Gegenstände (Editor)
function itemSelect(value, onChange) {
  const s = el('select', { onchange: e => onChange(e.target.value) }, Object.entries(ITEMS).map(([k, d]) => el('option', { value: k, text: d.name })));
  s.value = ITEMS[value] ? value : 'apfel';
  return s;
}
