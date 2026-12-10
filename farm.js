'use strict';
/* =========================================================================
   Bauernhof: Tiere (Kuh, Esel, Hase), Heu-Wiesen, Säen & Ernten, Füttern
   - wild (Standard): laufen weg, wenn man näher kommt
   - hält man passendes Futter in der Hand, kommen Kuh/Esel (Hase: Rübe)
     langsam her und fressen aus der Hand; nach 3× Fressen → freundlich
   ========================================================================= */

/* --------------------------------------------------------- Gegenstände */
Object.assign(ITEMS, {
  heu: {
    name: 'Heu', stack: 50, hint: 'Halte Heu in der Hand – Kühe und Esel kommen dann langsam zu dir.',
    draw(c) {
      rrect(c, -12, -6, 24, 15, 5, '#d9b54a');
      c.strokeStyle = '#b8932e'; c.lineWidth = 1.2; c.beginPath();
      for (let i = -9; i <= 9; i += 4) { c.moveTo(i, -5); c.lineTo(i + 2, 8); }
      c.stroke();
      rrect(c, -12, -1, 24, 3, 1, '#8d6643');
      c.strokeStyle = '#e8cc6a'; c.lineWidth = 1.5; c.beginPath();
      for (const [a, b] of [[-8, -6], [-3, -6], [2, -6], [7, -6]]) { c.moveTo(a, b); c.lineTo(a - 2, b - 7); }
      c.stroke();
    },
  },
  samen: {
    name: 'Heusamen', stack: 50, seed: true,
    draw(c) {
      poly(c, [-9, -2, 9, -2, 11, 12, -11, 12], '#c9a978');
      poly(c, [-7, -2, 7, -2, 4, -8, -4, -8], '#b8956a');
      rrect(c, -5, -6, 10, 2.5, 1, '#8d6643');
      for (const [a, b] of [[-4, 4], [1, 6], [5, 3], [-1, 9], [4, 9]]) ellipse(c, a, b, 1.6, 1, '#7a6a2a');
    },
  },
});
GATHER.hay = { heu: 2, samen: 1 };
REGROW.hay = 90000;
if (typeof ROBOT_TARGETS !== 'undefined') ROBOT_TARGETS.hay = 'nächsten Heu';

/* --------------------------------------------------------- Heu-Wiese */
function hayBlades(c, x, y, n, h, col, sway) {
  c.strokeStyle = col; c.lineWidth = 2; c.lineCap = 'round'; c.beginPath();
  for (let i = 0; i < n; i++) {
    const bx = x + (i - (n - 1) / 2) * 3.2, hh = h * (0.7 + ((i * 37) % 10) / 30);
    c.moveTo(bx, y); c.quadraticCurveTo(bx + sway * 0.5, y - hh * 0.6, bx + sway + (i % 2 ? 2 : -2), y - hh);
  }
  c.stroke();
}
DEFS.hay = {
  label: 'Heu', collider: () => null,
  bounds: o => ({ x: o.x - 18, y: o.y - 30, w: 36, h: 34 }),
  draw(c, o) {
    ellipse(c, o.x, o.y - 1, 15, 4, 'rgba(40,60,30,0.16)');
    if (isHarvested(o)) { hayBlades(c, o.x, o.y, 8, 6, '#b8a05a', 0); return; }
    const sway = Math.sin(time * 1.6 + o.id) * 2;
    hayBlades(c, o.x - 4, o.y, 6, 24, '#c9a840', sway);
    hayBlades(c, o.x + 4, o.y, 6, 20, '#e0c25a', sway);
  },
};

/* ------------------------------------------------------------ Säen */
const GROW_TIME = 60000;   // 1 Minute bis reif
const BUSH_GROW = 90000;   // Busch braucht 1,5 Minuten
const cropGrowth = cp => clamp((gameNow() - cp.t) / (cp.kind === 'bush' ? BUSH_GROW : GROW_TIME), 0, 1);
// fertig gewachsene Büsche werden zu richtigen Büschen (mit Beeren)
function updateCrops() {
  let changed = false;
  for (let i = rt.crops.length - 1; i >= 0; i--) {
    const cp = rt.crops[i];
    if (cp.kind !== 'bush' || cropGrowth(cp) < 1) continue;
    rt.crops.splice(i, 1);
    rt.placed.push({ id: 1000000 + rt.dropId++, map: cp.map, type: 'bush', x: (cp.tx + 0.5) * T, y: (cp.ty + 0.75) * T, v: 0.8 });
    changed = true;
  }
  if (changed) { syncPlaced(); saveGameSoon(); }
}
const cropAt = (tx, ty) => rt.crops.find(c => c.map === viewId && c.tx === tx && c.ty === ty);
// freies Feld vor der Spielfigur (Gras oder Weg)
function plantTarget() {
  const p = world.player, d = p._dir || { x: 0, y: 1 };
  const tx = Math.floor((p.x + d.x * 30) / T), ty = Math.floor((p.y + d.y * 30) / T);
  if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) return null;
  const t = tileAt(tx, ty);
  if (t !== 0 && t !== 1) return null;
  if (cropAt(tx, ty)) return null;
  const cx = (tx + 0.5) * T, cy = (ty + 0.5) * T;
  if (blocked(cx, cy, 14, null, true)) return null;
  if (map.objects.some(o => !isTaken(o) && Math.abs(o.x - cx) < 22 && Math.abs(o.y - cy) < 22)) return null;
  return { tx, ty };
}
function plantSeed(pt) {
  const s = rt.inv[rt.sel];
  if (!s || !ITEMS[s.item].seed) return;
  const kind = s.item === 'buschsamen' ? 'bush' : 'hay';
  s.n--; if (!s.n) rt.inv[rt.sel] = null;
  invChanged();
  rt.crops.push({ id: rt.dropId++, map: viewId, tx: pt.tx, ty: pt.ty, t: gameNow(), kind });
  world.player._swing = 0.25;
  saveGameSoon();
}
function harvestCrop(cp) {
  const x = (cp.tx + 0.5) * T, y = (cp.ty + 0.5) * T;
  startWork(2, x, cp.ty * T - 8, () => {
    const i = rt.crops.indexOf(cp);
    if (i < 0) return;
    rt.crops.splice(i, 1);
    questTask('harvest');
    giveToPlayer({ heu: 2, samen: 1 + (Math.random() < 0.5 ? 1 : 0) }, x, cp.ty * T);
    saveGameSoon();
  }, { x, y }, 'c' + cp.id, true);
}
function drawCrops() {
  const p = world.player;
  for (const cp of rt.crops) {
    if (cp.map !== viewId) continue;
    const x = (cp.tx + 0.5) * T, y = (cp.ty + 0.75) * T, g = cropGrowth(cp);
    if (cp.kind === 'bush') {
      // junger Busch: wächst von klein heran, Beeren erst wenn fertig
      const k = 0.3 + 0.7 * g;
      ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.translate(-x, -y);
      DEFS.bush.draw(ctx, { x, y, v: 0.5, id: cp.id });
      ctx.restore();
      continue;
    }
    // dieselbe Darstellung wie ein platziertes Heu – wächst nur langsam heran
    const k = 0.25 + 0.75 * g, sway = Math.sin(time * 1.6 + cp.id) * 2 * k;
    ellipse(ctx, x, y - 1, 15 * (0.6 + 0.4 * k), 4, 'rgba(40,60,30,0.16)');
    hayBlades(ctx, x - 4, y, 6, 24 * k, '#c9a840', sway);
    hayBlades(ctx, x + 4, y, 6, 20 * k, '#e0c25a', sway);
  }
  if (interact && interact.kind === 'plant') {
    const { tx, ty } = interact.pt;
    ctx.setLineDash([5, 4]); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.strokeRect(tx * T + 4, ty * T + 4, T - 8, T - 8); ctx.setLineDash([]);
  }
}

/* ------------------------------------------------------------- Tiere */
const SPECIES = {
  kuh: { label: 'Kuh', food: ['heu'], r: 15, wander: 26, flee: 80, scared: 105, h: 46, names: ['Berta', 'Liesel', 'Rosi', 'Elsa'] },
  esel: { label: 'Esel', food: ['heu', 'apfel'], r: 14, wander: 30, flee: 92, scared: 115, h: 58, names: ['Fridolin', 'Grauchen', 'Benno'] },
  hase: { label: 'Hase', food: ['ruebe', 'beere'], r: 7, wander: 38, flee: 150, scared: 140, h: 26, names: ['Hoppel', 'Flocke', 'Mümmel'] },
  katze: { label: 'Katze', food: ['fisch', 'fleisch'], r: 8, wander: 34, flee: 120, scared: 95, h: 30, names: ['Mila', 'Kit', 'Minka', 'Tiger'] },
};
const ANIMAL_ALIAS = { cow: 'kuh', donkey: 'esel', rabbit: 'hase', cat: 'katze' };
const SMALL_ANIMAL = new Set(['hase', 'katze']);
const CAT_COLORS = ['#e39a4f', '#5d5d66', '#a4a5ad', '#3a3438', '#f2ede4', '#b9875a'];
const specOf = o => SPECIES[o.species] || SPECIES.kuh;
function animalState(o) {
  let s = rt.animals[o.id];
  if (!s) s = rt.animals[o.id] = { hunger: clamp(Number(o.hunger ?? 60), 0, 100), fed: 0, friendly: !!o.tame };
  return s;
}
const likesHand = o => specOf(o).food.includes(handItem());
// frisst gerade? Wilde Tiere fressen immer (bis sie zahm sind), zahme nur bei Hunger
const wantsFood = o => likesHand(o) && (animalState(o).hunger > 5 || !animalState(o).friendly);

function rotEllipse(c, x, y, rx, ry, rot, col) { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); c.fill(); }
function drawCow(c, mv, ph) {
  const sw = mv ? Math.sin(ph) * 2.5 : 0, W = '#f6f2ea', P = '#3a3434';
  shadow(c, 0, 0, 24, 6);
  const leg = (x, d, col) => { rrect(c, x + d - 2, -15, 4.5, 15, 2, col); c.fillStyle = '#4a4040'; c.fillRect(x + d - 2, -3, 4.5, 3); };
  leg(-13, -sw, '#ddd6ca'); leg(8, sw, '#ddd6ca');
  c.strokeStyle = '#d8d0c4'; c.lineWidth = 2; c.beginPath(); c.moveTo(-18, -27); c.quadraticCurveTo(-24, -22, -22, -14); c.stroke();
  circle(c, -22, -13, 2.5, P);
  rrect(c, -20, -34, 36, 21, 10, W);
  ellipse(c, -9, -28, 6.5, 4.5, P); ellipse(c, 5, -20, 5, 3.5, P); ellipse(c, -15, -19, 3, 2.5, P);
  ellipse(c, 2, -13, 4.5, 2.5, '#f2b5b5');
  leg(-8, sw, W); leg(12, -sw, W);
  poly(c, [13, -41, 15, -47, 17, -41], '#e8dcc0'); poly(c, [22, -41, 25, -47, 25, -40], '#e8dcc0');
  rotEllipse(c, 11, -38, 5, 2.3, -0.3, W);
  rrect(c, 12, -43, 15, 16, 6, W);
  ellipse(c, 21, -39, 4, 2.6, P);
  rrect(c, 20, -33, 10, 8, 3.5, '#f2b5b5');
  circle(c, 24, -29, 0.9, '#a86a6a'); circle(c, 27.5, -29, 0.9, '#a86a6a');
  circle(c, 17, -37, 1.5, '#222');
}
function drawDonkey(c, mv, ph) {
  const sw = mv ? Math.sin(ph) * 2.5 : 0, C = '#9a8f86', D = '#6f655e', L = '#d3cbc2';
  shadow(c, 0, 0, 22, 6);
  const leg = (x, d) => { rrect(c, x + d - 2, -15, 4, 15, 2, C); c.fillStyle = '#3d3632'; c.fillRect(x + d - 2, -3, 4, 3); };
  leg(-12, -sw); leg(8, sw);
  c.strokeStyle = C; c.lineWidth = 2; c.beginPath(); c.moveTo(-17, -28); c.quadraticCurveTo(-23, -24, -22, -15); c.stroke();
  circle(c, -22, -14, 2.5, D);
  rrect(c, -18, -33, 32, 19, 9, C);
  ellipse(c, -2, -16, 12, 3, L);
  leg(-7, sw); leg(11, -sw);
  poly(c, [7, -31, 13, -46, 21, -43, 15, -26], C);
  c.strokeStyle = D; c.lineWidth = 3; c.beginPath(); c.moveTo(9, -32); c.lineTo(14, -46); c.stroke();
  rotEllipse(c, 14, -55, 2.6, 8, -0.25, C); rotEllipse(c, 19.5, -56, 2.6, 8, 0.2, C);
  rotEllipse(c, 14, -55, 1.1, 5.5, -0.25, D); rotEllipse(c, 19.5, -56, 1.1, 5.5, 0.2, D);
  ellipse(c, 19, -45, 7, 5.5, C);
  ellipse(c, 25, -41, 5, 4, L);
  circle(c, 18, -46, 1.4, '#222');
  circle(c, 27.5, -41, 0.8, D);
}
function drawRabbit(c, mv, ph) {
  const bob = mv ? -Math.abs(Math.sin(ph)) * 4 : 0, C = '#c8b49a';
  shadow(c, 0, 0, 9, 3);
  ellipse(c, -1, -7 + bob, 8, 6, C);
  circle(c, -8, -8 + bob, 3, '#fff');
  ellipse(c, 3, -2 + bob * 0.3, 4, 1.8, '#b8a48a');
  rotEllipse(c, 4, -21 + bob, 1.9, 6, -0.25, C); rotEllipse(c, 7.5, -21 + bob, 1.9, 6, 0.2, C);
  rotEllipse(c, 4, -21 + bob, 0.8, 4, -0.25, '#f0b8b8'); rotEllipse(c, 7.5, -21 + bob, 0.8, 4, 0.2, '#f0b8b8');
  circle(c, 6, -13 + bob, 5, C);
  circle(c, 8, -14 + bob, 1, '#222');
  circle(c, 11, -12 + bob, 1, '#e08a8a');
}
// Katze (Seitenansicht, schaut nach rechts); Fellfarbe je Katze
function drawCat(c, mv, ph, col, long) {
  col = col || '#e39a4f';
  const sw = mv ? Math.sin(ph) * 2.2 : 0, bob = mv ? -Math.abs(Math.sin(ph)) * 1.2 : 0;
  const D = shade(col, -0.28), L = shade(col, 0.25);
  const wag = Math.sin(time * 2.2 + (mv ? ph : 0)) * 3;
  shadow(c, 0, 0, 12, 3.5);
  rrect(c, -8 - sw, -8, 3, 8, 1.5, D); rrect(c, 5 + sw, -8, 3, 8, 1.5, D);                // hintere Beine
  c.strokeStyle = col; c.lineWidth = long ? 7 : 3.4; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-9, -12 + bob); c.quadraticCurveTo(-19, -12, -17 + wag * 0.4, -24 + bob); c.stroke();   // Schwanz (Langhaar: buschig)
  if (long) {
    // Langhaar: flauschiger Körper aus Büscheln, ohne Streifen
    for (const [x, y, r] of [[-9, -11, 5], [-5, -16.5, 5], [1, -17.5, 5], [6, -15.5, 4.6], [-6, -8.5, 4.2], [4, -8.8, 4.2]]) circle(c, x, y + bob, r, col);
    ellipse(c, -1, -12 + bob, 11.5, 7, col);
    c.strokeStyle = L; c.lineWidth = 1; c.beginPath();
    for (const x of [-7, -3, 1, 5]) { c.moveTo(x, -18 + bob); c.lineTo(x + 1.5, -15.5 + bob); }
    c.stroke();
  } else {
    ellipse(c, -1, -12 + bob, 11, 6.2, col);                                                  // Körper
    c.strokeStyle = D; c.lineWidth = 1.4; c.beginPath();
    for (const x of [-6, -2, 2]) { c.moveTo(x - 1, -17.5 + bob); c.quadraticCurveTo(x + 1, -14 + bob, x, -11 + bob); }
    c.stroke();
  }
  ellipse(c, 1, -8.5 + bob, 6, 2.2, L);                                                       // Bauch
  rrect(c, -5 + sw, -8, 3, 8, 1.5, col); rrect(c, 7 - sw, -8, 3, 8, 1.5, col);               // vordere Beine
  const hx = 10, hy = -19 + bob;
  poly(c, [hx - 5.5, hy - 3, hx - 4.5, hy - 11, hx - 0.5, hy - 5], col);                     // Ohren
  poly(c, [hx + 1, hy - 5, hx + 5, hy - 11, hx + 5.8, hy - 2.5], col);
  poly(c, [hx - 4.4, hy - 4.5, hx - 3.9, hy - 8.8, hx - 1.8, hy - 5.4], '#f0b8b8');
  poly(c, [hx + 2.2, hy - 5.3, hx + 4.6, hy - 8.8, hx + 4.9, hy - 4], '#f0b8b8');
  if (long) for (const [x, y, r] of [[-4.5, 2.5, 3.4], [-1.5, 5, 3.4], [2.5, 5.2, 3], [-5, -1.5, 2.8]]) circle(c, hx + x, hy + y, r, L);   // Halskrause
  circle(c, hx, hy, 6.4, col);                                                                // Kopf
  ellipse(c, hx + 3.2, hy + 2.2, 3.2, 2.2, L);                                                // Schnauze
  circle(c, hx - 1, hy - 1, 1.15, '#222'); circle(c, hx + 3.6, hy - 1, 1.15, '#222');        // Augen
  circle(c, hx + 4, hy + 1.2, 0.9, '#e08a8a');                                                // Nase
  c.strokeStyle = 'rgba(40,30,30,0.45)'; c.lineWidth = 0.6; c.beginPath();
  c.moveTo(hx + 5, hy + 2); c.lineTo(hx + 10, hy + 1); c.moveTo(hx + 5, hy + 2.8); c.lineTo(hx + 10, hy + 3.6); c.stroke();
}
function drawAnimal(c, o) {
  const mv = !!o._moving, ph = o._phase || 0;
  c.save(); c.translate(o.x, o.y);
  if (o._left) c.scale(-1, 1);
  if (o.species === 'esel') drawDonkey(c, mv, ph);
  else if (o.species === 'hase') drawRabbit(c, mv, ph);
  else if (o.species === 'katze') drawCat(c, mv, ph, o.color, o.long);
  else drawCow(c, mv, ph);
  c.restore();
}
DEFS.animal = {
  label: 'Tier',
  collider: o => ({ c: [o.x, o.y - 3, specOf(o).r] }),
  bounds: o => {
    const sp = specOf(o);
    return SMALL_ANIMAL.has(o.species) ? { x: o.x - 22, y: o.y - 34, w: 44, h: 38 } : { x: o.x - 30, y: o.y - sp.h - 4, w: 60, h: sp.h + 10 };
  },
  draw: drawAnimal,
};
DEFS.cow = { label: 'Kuh' }; DEFS.donkey = { label: 'Esel' }; DEFS.rabbit = { label: 'Hase' }; DEFS.cat = { label: 'Katze' };
for (const k in ANIMAL_ALIAS) Object.assign(DEFS[k], { collider: DEFS.animal.collider, bounds: DEFS.animal.bounds, draw: drawAnimal });

/* ------------------------------------------------------ Tier-Verhalten */
// Schritt in Richtung (ux,uy); weicht bei Hindernissen seitlich aus
function animalStep(o, ux, uy, speed, dt) {
  const r = specOf(o).r, st = speed * dt;
  for (const a of [0, 0.6, -0.6, 1.2, -1.2]) {
    const ca = Math.cos(a), sa = Math.sin(a), vx = ux * ca - uy * sa, vy = ux * sa + uy * ca;
    const nx = o.x + vx * st, ny = o.y + vy * st;
    if (!blocked(nx, ny, r, o) && nx > r && ny > r && nx < map.w * T - r && ny < map.h * T - r) {
      o.x = nx; o.y = ny;
      o._dir = { x: vx, y: vy }; o._moving = true; o._phase = (o._phase || 0) + dt * (speed > 60 ? 16 : 9);
      if (Math.abs(vx) > 0.15) o._left = vx < 0;
      return true;
    }
  }
  return false;
}
function updateAnimal(o, dt) {
  const st = animalState(o), sp = specOf(o), p = world.player;
  st.hunger = Math.min(100, st.hunger + dt / 6);          // wird langsam hungrig
  if (o._info > 0) o._info -= dt;
  if (o._petCd > 0) o._petCd -= dt;
  if (o._feedCd > 0) o._feedCd -= dt;
  o._moving = false;
  const dx = p.x - o.x, dy = p.y - o.y, d = Math.hypot(dx, dy) || 1;
  const food = !dialog && likesHand(o);

  // Futter in der Hand lockt an: langsam herkommen und warten (gefüttert wird mit E)
  if (food && d < 230 && (st.hunger > 5 || !st.friendly)) {
    o._path = null;
    if (d > sp.r + PR + 12) animalStep(o, dx / d, dy / d, sp.wander * 1.1, dt);
    else if (Math.abs(dx) > 3) o._left = dx < 0;
    return;
  }
  // wild: weglaufen, wenn man zu nahe kommt
  const scared = sp.scared * (keys.ShiftLeft || keys.ShiftRight ? 1.4 : 1);
  if (!st.friendly && d < scared) {
    o._path = null;
    animalStep(o, -dx / d, -dy / d, sp.flee, dt);
    return;
  }
  // gemütlich herumlaufen (wie Personen, mit Wegfindung)
  o._t = (o._t || 0) - dt;
  if (!o._path && o._t <= 0) {
    if (Math.random() < 0.5) o._t = 1.5 + Math.random() * 3;
    else {
      const pt = pickWanderTarget(o);
      const path = pt && findPath(o, pt.x, pt.y, T * 0.4, (x, y) => npcWalkable(o, x, y));
      if (path && path.length) { o._path = path; o._t = 4 + path.length * 2; } else o._t = 1;
    }
  }
  if (o._path) {
    const wp = o._path[0], ex = wp.x - o.x, ey = wp.y - o.y, el = Math.hypot(ex, ey);
    if (el < 3) { o._path.shift(); if (!o._path.length) { o._path = null; o._t = 1.5 + Math.random() * 3; } return; }
    if (o._t <= 0 || !animalStep(o, ex / el, ey / el, sp.wander, dt)) { o._path = null; o._t = 1; }
  }
}
function feedAnimal(o) {
  const st = animalState(o), s = rt.inv[rt.sel];
  if (!s || !likesHand(o)) return;
  o._gift = { item: s.item, t: 0 };   // Gegenstand + Herz über dem Tier
  questTask('feed', o, s.item);
  s.n--; if (!s.n) rt.inv[rt.sel] = null;
  invChanged();
  st.hunger = Math.max(0, st.hunger - 20);
  st.fed++;
  sfx('eat');
  if (!st.friendly && st.fed >= 3) {
    st.friendly = true;
    addFloater('♥ Freundlich!', o.x, o.y - specOf(o).h - 28, '#ff9ac4');
    toast(`${o.name} ist jetzt dein Freund!`, 1600);
  }
  saveGameSoon();
}
// kurz E beim Tier: füttern (passendes Futter in der Hand) oder streicheln (mit Abklingzeit)
const PET_COOLDOWN = 8, FEED_COOLDOWN = 3;
function animalShortIcon(o) {
  if (wantsFood(o)) return o._feedCd > 0 ? null : handItem();   // während der Abklingzeit kein Futter-Symbol
  if (animalState(o).friendly && !(o._petCd > 0)) return '♥';
  return null;
}
function animalShort(o) {
  if (wantsFood(o)) { if (!(o._feedCd > 0)) { o._feedCd = FEED_COOLDOWN; feedAnimal(o); } }
  else if (animalState(o).friendly && !(o._petCd > 0)) { o._petCd = PET_COOLDOWN; petAnimal(o); }
}
function petAnimal(o) {
  questTask('pet', o);
  addFloater('♥', o.x, o.y - specOf(o).h - 10, '#ff9ac4');
}
// Info-Karte nur für angeklickte Tiere und das nächste Tier, das das Futter in der Hand mag
let focusCache = { t: -1, o: null };
function focusAnimal() {
  if (focusCache.t === time) return focusCache.o;
  if (interact && (interact.kind === 'feed' || interact.kind === 'pet')) { focusCache = { t: time, o: interact.o }; return interact.o; }
  const p = world.player;
  let best = null, bd = 230;
  for (const o of map.objects) {
    if (o.type !== 'animal' || !likesHand(o)) continue;
    const d = Math.hypot(p.x - o.x, p.y - o.y);
    if (d < bd) { bd = d; best = o; }
  }
  focusCache = { t: time, o: best };
  return best;
}
const animalInfoVisible = o => mode === 'play' && o._info > 0;
const infoTop = o => o.y - specOf(o).h - 16 - 42;   // Oberkante der Info-Karte
function animalAt(wx, wy) {
  for (const o of map.objects) {
    if (o.type !== 'animal') continue;
    const b = boundsOf(o);
    if (wx >= b.x && wx <= b.x + b.w && wy >= b.y && wy <= b.y + b.h) return o;
  }
  return null;
}
// Info-Karte über dem Tier: Name, wild/freundlich, Hunger
function drawAnimalInfo(o) {
  const st = animalState(o), sp = specOf(o);
  const w = 136, h = 42, x = o.x - w / 2, y = infoTop(o);
  rrect(ctx, x, y, w, h, 9, 'rgba(255,253,247,0.95)');
  poly(ctx, [o.x - 5, y + h, o.x + 5, y + h, o.x, y + h + 6], 'rgba(255,253,247,0.95)');
  ctx.textBaseline = 'middle';
  ctx.font = '800 11.5px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#33402c';
  ctx.fillText(o.name || sp.label, x + 9, y + 12);
  ctx.font = '700 10.5px system-ui, sans-serif'; ctx.textAlign = 'right';
  ctx.fillStyle = st.friendly ? '#d95b9a' : '#8a6400';
  ctx.fillText(st.friendly ? '♥ freundlich' : `wild · ${st.fed}/3`, x + w - 9, y + 12);
  ctx.textAlign = 'left'; ctx.fillStyle = '#33402c';
  ctx.fillText('Hunger', x + 9, y + 29);
  const bx = x + 52, bw = w - 61, f = st.hunger / 100;
  rrect(ctx, bx, y + 24, bw, 10, 5, 'rgba(0,0,0,0.1)');
  rrect(ctx, bx, y + 24, Math.max(10, bw * f), 10, 5, f > 0.66 ? '#e5484d' : f > 0.33 ? '#e0a03c' : '#3fa87a');
  ctx.font = '800 9px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
  ctx.fillText(Math.round(st.hunger) + ' %', bx + bw / 2, y + 29.5);
}

/* ------------------------------------------------------- Editor-Panel */
function animalIcon(species) {
  const cv = el('canvas');
  cv.width = 88; cv.height = 100; cv.style.width = '44px'; cv.style.height = '50px';
  const c = cv.getContext('2d'); c.scale(2, 2);
  const o = { species, x: SMALL_ANIMAL.has(species) ? 22 : 20, y: 44 };
  if (!SMALL_ANIMAL.has(species)) { c.translate(22, 44); c.scale(0.62, 0.62); c.translate(-20, -44); }
  drawAnimal(c, o);
  return cv;
}
function animalEditor(s) {
  const st = rt.animals[s.id];
  return el('div', {},
    field('Name', textIn(s.name, v => { s.name = v; })),
    el('div', { class: 'f' }, 'Tier', el('div', { class: 'figs' }, Object.entries(SPECIES).map(([k, sp]) => {
      const b = el('button', { class: 'fig' + (s.species === k ? ' active' : ''), onclick: () => { pushUndo(); s.species = k; scheduleSave(); buildPanel(true); } });
      b.append(animalIcon(k), el('span', { text: sp.label }));
      return b;
    }))),
    s.species === 'katze' ? el('div', { class: 'f' }, 'Fell', el('div', { class: 'swatches' }, CAT_COLORS.map(c => el('button', {
      class: 'sw' + ((s.color || CAT_COLORS[0]) === c ? ' active' : ''), style: `background:${c}`, title: c,
      onclick: () => { pushUndo(); s.color = c; scheduleSave(); buildPanel(true); },
    })))) : null,
    s.species === 'katze' ? checkIn('Langhaar', s.long, v => { s.long = v || undefined; }) : null,
    checkIn('freundlich (zahm) – läuft nicht weg', s.tame, v => { s.tame = v; delete rt.animals[s.id]; }),
    field('Hunger beim Start (0 = satt, 100 = sehr hungrig)', textIn(String(s.hunger ?? 60), v => { s.hunger = clamp(parseInt(v, 10) || 0, 0, 100); delete rt.animals[s.id]; }, { ph: '60' })),
    field('Bereich', regionSelect(s, '— rund um den Startpunkt'), '– wo das Tier herumläuft'),
    el('p', { class: 'hint', text: `Frisst: ${specOf(s).food.map(k => ITEMS[k].name).join(', ')}. Wilde Tiere laufen weg. Mit Futter in der Hand kommen sie langsam her und fressen aus der Hand – nach 3× sind sie freundlich.`
      + (st ? ` Im Spiel gerade: Hunger ${Math.round(st.hunger)} %, ${st.friendly ? 'freundlich' : `wild (${st.fed}/3 gefüttert)`}.` : '') }),
  );
}
