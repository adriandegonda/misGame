'use strict';
/* =========================================================================
   Roboter: Zeichnung, Scratch-ähnliche Block-Programme, Interpreter
   (Generator-Funktionen = ein Schritt pro Frame), Wegfindung (A*), Editor.
   ========================================================================= */

DEFS.robot = {
  label: 'Roboter',
  collider: o => ({ c: [o.x, o.y, 11] }),
  bounds: o => ({ x: o.x - 17, y: o.y - 64, w: 34, h: 70 }),
  draw: drawRobot,
};
function drawRobot(c, o) {
  const x = o.x, y = o.y, col = o.color || '#8fa3b8';
  const run = !!o._gen && mode === 'play';
  const dir = o._dir || { x: 0, y: 1 };
  const bob = o._moving ? Math.sin((o._phase || 0) * 2) * 0.8 : 0;
  const work = o._work > 0 ? Math.sin(o._work * 25) : 0;
  shadow(c, x, y, 14, 5);
  rrect(c, x - 12, y - 9, 24, 9, 4, '#3b4250');
  for (const wx of [-7, 0, 7]) circle(c, x + wx, y - 4.5, 2.6, '#5d6676');
  const by = y - 9 + bob;
  rrect(c, x - 16, by - 18 + work * 4, 5, 13, 2.5, shade(col, -0.25));
  rrect(c, x + 11, by - 18 - work * 4, 5, 13, 2.5, shade(col, -0.25));
  rrect(c, x - 11, by - 22, 22, 22, 5, col);
  rrect(c, x - 7, by - 17, 14, 8, 2, '#2f3742');
  const blink = Math.floor(time * 3 + (o.id || 0)) % 3;
  for (let i = 0; i < 3; i++) circle(c, x - 4 + i * 4, by - 13, 1.4, run && i === blink ? '#7cf2a0' : '#56606e');
  const hy = by - 40;
  c.strokeStyle = '#4a5263'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, hy); c.lineTo(x, hy - 8); c.stroke();
  circle(c, x, hy - 9, 3, run ? (Math.sin(time * 8) > 0 ? '#ff5d5d' : '#ffb3b3') : '#c8ced8');
  rrect(c, x - 12, hy, 24, 17, 6, shade(col, 0.18));
  rrect(c, x - 9, hy + 4, 18, 9, 4, '#1f2730');
  if (dir.y >= -0.4) {
    const ex = x + dir.x * 3, eye = run ? '#7cf2a0' : '#6aa8ff';
    rrect(c, ex - 6, hy + 6.5, 4, 4, 1.5, eye);
    rrect(c, ex + 2, hy + 6.5, 4, 4, 1.5, eye);
  }
}

/* ------------------------------------------------------------- Blöcke */
const BLOCK_CATS = {
  bewegung: { label: 'Bewegung', color: '#4c97ff' },
  aktion: { label: 'Aktionen', color: '#3fb34f' },
  aussehen: { label: 'Aussehen', color: '#9966ff' },
  steuerung: { label: 'Steuerung', color: '#ffab19' },
  variablen: { label: 'Variablen', color: '#ff8c1a' },
};
const ROBOT_TARGETS = {
  tree: 'nächsten Baum', log: 'nächsten Holzstamm', pebbles: 'nächsten Steinen', berrybush: 'nächsten Erdbeerstrauch',
  turnip: 'nächsten Rübe', mushroom: 'nächsten Pilz', flowers: 'nächsten Blumen', item: 'nächsten Gegenstand',
  workbench: 'Werkbank', player: 'Spieler', home: 'Startpunkt',
};
const BLOCKS = {
  goto: { cat: 'bewegung', parts: ['gehe zum', { k: 'target', t: 'sel', opts: ROBOT_TARGETS, d: 'tree' }, 'im Bereich', { k: 'region', t: 'region' }] },
  step: { cat: 'bewegung', parts: ['gehe', { k: 'n', t: 'num', d: '2' }, 'Schritte nach', { k: 'dir', t: 'sel', opts: { up: 'oben', down: 'unten', left: 'links', right: 'rechts' }, d: 'right' }] },
  chop: { cat: 'aktion', parts: ['fälle Baum'] },
  collect: { cat: 'aktion', parts: ['sammle ein / ernte'] },
  deliver: { cat: 'aktion', parts: ['bringe alles zum Spieler'] },
  say: { cat: 'aussehen', parts: ['sage', { k: 'text', t: 'text', d: 'Hallo!' }] },
  wait: { cat: 'steuerung', parts: ['warte', { k: 's', t: 'num', d: '1' }, 'Sekunden'] },
  repeat: { cat: 'steuerung', parts: ['wiederhole', { k: 'n', t: 'num', d: '3' }, 'mal'], body: true },
  forever: { cat: 'steuerung', parts: ['wiederhole fortlaufend'], body: true },
  until: { cat: 'steuerung', parts: ['wiederhole bis', { k: 'cond', t: 'expr', d: '#holz >= 9' }], body: true },
  if: { cat: 'steuerung', parts: ['falls', { k: 'cond', t: 'expr', d: '#holz >= 6' }, 'dann'], body: true },   // + sonst falls / sonst
  stop: { cat: 'steuerung', parts: ['stoppe Programm'] },
  set: { cat: 'variablen', parts: ['setze', { k: 'name', t: 'text', d: 'zaehler' }, 'auf', { k: 'val', t: 'expr', d: '0' }] },
  change: { cat: 'variablen', parts: ['ändere', { k: 'name', t: 'text', d: 'zaehler' }, 'um', { k: 'val', t: 'expr', d: '1' }] },
};
const newUid = () => 'b' + Math.random().toString(36).slice(2, 10);
function newBlock(op) {
  const def = BLOCKS[op], b = { op, uid: newUid() };
  for (const p of def.parts) if (typeof p === 'object') b[p.k] = p.t === 'region' ? (progRobot && rstate(progRobot).areas[0] || {}).id || '' : p.d;
  if (def.body) b.body = [];
  if (op === 'if') { b.elifs = []; b.else = null; }
  return b;
}
// alle Unterlisten eines Blocks (Rumpf, sonst-falls-Rümpfe, sonst)
function childLists(b) {
  const out = [];
  if (b.body) out.push(b.body);
  for (const e of b.elifs || []) out.push(e.body);
  if (Array.isArray(b.else)) out.push(b.else);
  return out;
}
function normalizeProgram(list) {
  return (list || []).map(b => {
    if (b.op === 'ifelse') { b.op = 'if'; b.elifs = []; }            // altes "falls/sonst"
    return b;
  }).filter(b => BLOCKS[b.op]).map(b => {
    b.uid = b.uid || newUid();
    if (BLOCKS[b.op].body) b.body = normalizeProgram(b.body);
    if (b.op === 'if') {
      b.elifs = (b.elifs || []).map(e => ({ cond: e.cond || '', body: normalizeProgram(e.body) }));
      b.else = Array.isArray(b.else) ? normalizeProgram(b.else) : null;
    }
    return b;
  });
}
function countBlocks(list) { let n = 0; for (const b of list || []) { n++; for (const l of childLists(b)) n += countBlocks(l); } return n; }

/* ------------------------------------------------------------ Interpreter */
let frameDt = 1 / 60;
const STOP = { stop: true };
function evalNum(r, src) {
  try { const v = Number(compileExpr(String(src))(envOf(r))); return isFinite(v) ? v : 0; } catch (e) { return 0; }
}
function* waitS(s) { let t = 0; while (t < s) { t += frameDt; yield; } }
function robotSay(r, text, secs = 2.5) { r._say = { text: String(text), t: secs }; }

/* Roboter-Zustand im Spielstand: Programm, Energie, Auslöser.
   Die Werte des Editors (o.program, o.energy, o.trigger) sind nur die Startwerte. */
const ENERGY_MAX = 100;
const FUEL = { holz: 20, heu: 8 };            // womit man den Roboter auflädt
// Energiekosten: feste Kosten pro Block, Schleifen pro Runde, Bewegung pro Feld, Suchen je nach Bereichsgrösse
const BLOCK_COST = { goto: 0, step: 0, chop: 8, collect: 3, deliver: 2, say: 1, wait: 1, repeat: 3, forever: 7, until: 3, if: 2, stop: 1, set: 1, change: 1 };
const LOOPS = new Set(['repeat', 'forever', 'until']);
const PER_TILE = 1;
const searchCost = g => (g ? Math.max(1, Math.round((g.x1 - g.x0 + 1) * (g.y1 - g.y0 + 1) / 25)) : 0);
function costText(b) {
  if (b.op === 'goto') {
    if (b.target === 'player' || b.target === 'home') return '⚡1/Feld';
    const g = progRobot && robotArea(progRobot, b.region);
    return g ? `🔍${searchCost(g)} + ⚡1/Feld` : '⚡1/Feld + Suche';
  }
  if (b.op === 'step') return '⚡1/Feld';
  if (b.op === 'deliver') return '⚡2 + 1/Feld';
  return '⚡' + (BLOCK_COST[b.op] ?? 1) + (LOOPS.has(b.op) ? '/Runde' : '');
}
// angezeigte Kosten über dem Roboter (sammelt Bruchteile, z. B. beim Fahren)
function showCost(r, n) {
  if (!rstate(r).showCosts) return;
  r._costAcc = (r._costAcc || 0) + n;
  if (r._costAcc >= 1) {
    const k = Math.floor(r._costAcc); r._costAcc -= k;
    addFloater(`−${k} ⚡`, r.x + 14, r.y - 74, '#ffe07a');
  }
}
// Symbole über dem Kopf: 'error' (steckt fest) · 'search' (nichts gefunden)
function robotIcon(r, k, secs = 3) { r._icon = { k, t: secs }; }
function drawRobotIcons(list) {
  for (const r of list) if (r.type === 'robot' && r._bar && r._gen) bar(r.x, r.y - 90, r._bar.f, 1);   // Arbeitsbalken über dem Namen
  for (const r of list) {
    if (r.type !== 'robot' || !r._icon) continue;
    const bob = Math.sin(time * 5) * 2;
    ctx.save();
    ctx.globalAlpha = Math.min(1, r._icon.t / 0.4);
    ctx.font = '24px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(r._icon.k === 'error' ? '⚠️' : '🔍', r.x, r.y - 96 + bob);
    ctx.restore();
  }
}
const normedStates = new WeakSet();
function rstate(r) {
  const s = rt.robots[r.id] || (rt.robots[r.id] = { inv: {} });
  if (s.energy == null) s.energy = clamp(Number(r.energy ?? 60), 0, ENERGY_MAX);
  if (!s.program) s.program = JSON.parse(JSON.stringify(r.program || []));
  if (s.trigger === undefined) s.trigger = r.trigger || 'tap';
  if (s.showCosts === undefined) s.showCosts = true;
  if (!s.areas) {
    // Startbereich aus dem Editor übernehmen (falls gesetzt)
    s.areas = [];
    for (const m of Object.values(world.maps)) {
      const g = (m.regions || []).find(g => g.id === r.region);
      if (g) s.areas.push({ id: newAreaId(), name: g.name, x0: g.x0, y0: g.y0, x1: g.x1, y1: g.y1, color: g.color });
    }
  }
  if (!normedStates.has(s)) {
    // nur einmal angleichen – sonst entstehen ständig neue Listen und Verschiebungen gehen verloren
    s.program = normalizeProgram(s.program);
    s.loose = (s.loose || []).map(l => ({ ...l, blocks: normalizeProgram(l.blocks) })).filter(l => l.blocks.length);   // lose Blockstapel (werden nicht ausgeführt)
    normedStates.add(s);
  }
  return s;
}
// verbraucht Energie; ist keine da, wartet der Roboter (bleibt stehen), bis er aufgeladen wird
function* useEnergy(r, n) {
  const s = rstate(r);
  while (s.energy < n) {
    if (!r._noEnergy) robotSay(r, 'Keine Energie mehr …', 2.5);
    r._noEnergy = true; r._moving = false;
    yield;
  }
  r._noEnergy = false;
  s.energy = Math.max(0, s.energy - n);
  if (n > 0) showCost(r, n);
}
function* execList(r, list) { for (const b of list || []) yield* execBlock(r, b); }
function* execBlock(r, b) {
  if (!LOOPS.has(b.op)) yield* useEnergy(r, BLOCK_COST[b.op] ?? 1);   // jede Aktion kostet Energie (Schleifen: pro Runde)
  switch (b.op) {
    case 'goto': yield* robotGoto(r, b.target, b.region); break;
    case 'step': yield* robotStep(r, b.dir, evalNum(r, b.n)); break;
    case 'chop': yield* robotChop(r); break;
    case 'collect': yield* robotCollect(r); break;
    case 'deliver': yield* robotDeliver(r); break;
    case 'say': { const t = interp(r, String(b.text || '')); robotSay(r, t, 1.2 + t.length * 0.05); yield* waitS(1 + t.length * 0.04); break; }
    case 'wait': yield* waitS(evalNum(r, b.s)); break;
    case 'repeat': { const n = Math.min(100000, Math.floor(evalNum(r, b.n))); for (let i = 0; i < n; i++) { yield* useEnergy(r, BLOCK_COST.repeat); yield* execList(r, b.body); yield; } break; }
    case 'forever': while (true) { yield* useEnergy(r, BLOCK_COST.forever); yield* execList(r, b.body); yield; }
    case 'until': while (true) { yield* useEnergy(r, BLOCK_COST.until); if (evalCond(r, b.cond)) break; yield* execList(r, b.body); yield; } break;
    case 'if': {
      if (evalCond(r, b.cond)) { yield* execList(r, b.body); break; }
      let done = false;
      for (const e of b.elifs || []) { if (evalCond(r, e.cond)) { yield* execList(r, e.body); done = true; break; } }
      if (!done && Array.isArray(b.else)) yield* execList(r, b.else);
      break;
    }
    case 'stop': throw STOP;
    case 'set': case 'change': {
      const name = String(b.name || '').trim().toLowerCase();
      if (!name) break;
      let v; try { v = compileExpr(String(b.val))(envOf(r)); } catch (e) { v = 0; }
      setVar(r, name, b.op === 'set' ? v : addVals(getVar(r, name), v));
      break;
    }
  }
}

function startRobot(r) {
  const s = rstate(r);
  if (!s.program.length) { robotSay(r, 'Ich habe noch kein Programm. Drück E und programmiere mich!', 3); return; }
  r._gen = execList(r, s.program);
  robotSay(r, 'Los geht\'s!', 1.2);
}
/* ---------- Bereiche pro Roboter (im Spiel anlegen, bearbeiten, löschen) ---------- */
const newAreaId = () => 'a' + Math.random().toString(36).slice(2, 8);
function robotArea(r, id) { const a = rstate(r).areas; return (id && a.find(g => g.id === id)) || null; }
// Blöcke ohne (gültigen) Bereich bekommen den ersten Bereich des Roboters
function fillBlockAreas(r) {
  const s = rstate(r);
  const walk = list => { for (const b of list || []) { if (b.op === 'goto' && !robotArea(r, b.region) && s.areas[0]) b.region = s.areas[0].id; childLists(b).forEach(walk); } };
  walk(s.program);
  for (const l of s.loose) walk(l.blocks);
}
let areaEdit = null;   // { r, id } – Bereich wird gerade auf der Karte gezeichnet
function startAreaDraw(r, id) {
  closeProgram();
  areaEdit = { r, id, drag: null };
  cam.x = r.x; cam.y = r.y; cam.zoom = Math.min(cam.zoom, 0.8);
  document.body.append(el('div', { id: 'areaBar', class: 'card' },
    el('b', { text: id ? '✎ Bereich neu einzeichnen' : '＋ Neuer Bereich' }),
    el('span', { text: 'Mit der Maus ein Rechteck auf der Karte aufziehen. WASD/Mausrad: Ansicht bewegen.' }),
    el('button', { class: 'btn solid', text: 'Abbrechen (Esc)', onclick: cancelAreaDraw })));
}
function endAreaDraw() {
  const r = areaEdit && areaEdit.r;
  const bar = $('areaBar'); if (bar) bar.remove();
  areaEdit = null;
  if (r) { cam.zoom = cam.base; openProgram(r); }
}
function cancelAreaDraw() { endAreaDraw(); }
function finishAreaDraw(x0, y0, x1, y1) {
  const r = areaEdit.r, s = rstate(r);
  const box = { x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1) };
  const a = robotArea(r, areaEdit.id);
  if (a) Object.assign(a, box);
  else s.areas.push({ id: newAreaId(), name: 'Bereich ' + (s.areas.length + 1), color: REGION_COLORS[s.areas.length % REGION_COLORS.length], ...box });
  saveGameSoon();
  endAreaDraw();
}
function areaMouse(kind, wx, wy) {
  if (!areaEdit) return false;
  const tx = clamp(Math.floor(wx / T), 0, map.w - 1), ty = clamp(Math.floor(wy / T), 0, map.h - 1);
  if (kind === 'down') areaEdit.drag = { x0: tx, y0: ty, x1: tx, y1: ty };
  else if (kind === 'move' && areaEdit.drag) { areaEdit.drag.x1 = tx; areaEdit.drag.y1 = ty; }
  else if (kind === 'up' && areaEdit.drag) { const d = areaEdit.drag; finishAreaDraw(d.x0, d.y0, d.x1, d.y1); }
  return true;
}
// Bereiche eines Roboters auf der Karte (blass beim Anschauen, deutlich beim Zeichnen)
function drawRobotAreas(r, strong) {
  const z = cam.zoom;
  for (const g of rstate(r).areas) {
    if (areaEdit && areaEdit.id === g.id && areaEdit.drag) continue;
    const q = regionRect(g), hi = areaEdit && areaEdit.id === g.id;
    ctx.fillStyle = hexA(g.color, strong ? (hi ? 0.25 : 0.12) : 0.07);
    ctx.fillRect(q.x, q.y, q.w, q.h);
    ctx.setLineDash(hi ? [] : [8 / z, 5 / z]); ctx.lineWidth = 2 / z;
    ctx.strokeStyle = hexA(g.color, strong ? 0.9 : 0.5); ctx.strokeRect(q.x, q.y, q.w, q.h); ctx.setLineDash([]);
    ctx.font = '700 12px system-ui, sans-serif';
    const w = ctx.measureText(g.name).width + 16;
    rrect(ctx, q.x + 5, q.y + 5, w, 18, 9, hexA(g.color, strong ? 1 : 0.6));
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(g.name, q.x + 13, q.y + 14.5);
  }
  if (areaEdit && areaEdit.drag) {
    const d = areaEdit.drag, x0 = Math.min(d.x0, d.x1), y0 = Math.min(d.y0, d.y1);
    const w = (Math.abs(d.x1 - d.x0) + 1), h = (Math.abs(d.y1 - d.y0) + 1);
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(x0 * T, y0 * T, w * T, h * T);
    ctx.setLineDash([8 / z, 5 / z]); ctx.lineWidth = 2.5 / z; ctx.strokeStyle = '#fff'; ctx.strokeRect(x0 * T, y0 * T, w * T, h * T); ctx.setLineDash([]);
    label(`${w} × ${h} Felder · Suche ⚡${searchCost({ x0: 0, y0: 0, x1: w - 1, y1: h - 1 })}`, x0 * T + w * T / 2, y0 * T + h * T / 2);
  }
}
// langes E beim Roboter: Start-Auslöser (falls so programmiert), sonst Stopp
function robotHold(r) {
  const s = rstate(r);
  if (r._gen) { stopRobot(r, 'Angehalten.'); return; }
  if (s.trigger === 'tap') startRobot(r);
  else if (s.trigger === 'start') robotSay(r, 'Starte mich im Fenster mit „Starten“.', 2.4);
  else robotSay(r, `Ich starte, wenn ich ${ITEMS[s.trigger] ? ITEMS[s.trigger].name : 'etwas'} bekomme.`, 2.4);
}
// Hinweis beim Anschauen: kurz E (öffnen) · lang E (starten/stoppen)
function drawRobotHint(x, y, r, hold) {
  const s = rstate(r), tap = r._gen ? '■' : s.trigger === 'tap' ? '▶' : null;
  ctx.save();
  ctx.globalAlpha = 0.9;
  // kurz: E ⚙ (öffnen)
  const sx = tap ? x - 17 : x - 6;
  drawEKey(sx - 6, y, 12, false); hintIcon('⚙', sx + 7, y);
  // lang: E mit Strich (füllt sich beim Halten) + ▶ / ■
  if (tap) { drawEKey(x + 6, y, 12, true, hold); hintIcon(tap, x + 21, y); }
  ctx.restore();
}
// Spieler gibt dem Roboter etwas: Auslöser prüfen
function giveToRobot(r, k, n) {
  const got = removeItem(k, n);
  if (!got) return;
  robotInvAdd(r, k, got);
  robotPop(r, { [k]: got }, 0);
  sfx('pickup');
  const s = rstate(r);
  if (s.trigger === k && !r._gen) startRobot(r);
}
function fuelRobot(r, k) {
  const s = rstate(r);
  if (s.energy >= ENERGY_MAX - 1 || !removeItem(k, 1)) return;
  s.energy = Math.min(ENERGY_MAX, s.energy + FUEL[k]);
  r._noEnergy = false;
  sfx('place');
}
function takeFromRobot(r) {
  const inv = robotInv(r), y = { ...inv };
  for (const k in inv) delete inv[k];
  if (Object.keys(y).length) giveToPlayer(y, r.x, r.y - 30);
}
function stopRobot(r, msg) {
  r._gen = null; r._moving = false;
  if (msg) robotSay(r, msg, 2);
}
function updateRobots(dt) {
  if (!modOn('robo')) return;   // Modul „Roboter“ aus
  frameDt = dt;
  const p = world.player;
  for (const r of map.objects) {
    if (r.type !== 'robot') continue;
    if (r._say && (r._say.t -= dt) <= 0) r._say = null;
    if (r._work > 0) r._work -= dt;
    if (r._icon && (r._icon.t -= dt) <= 0) r._icon = null;
    if (progRobot === r) updateRobotStatus();
    if (r._gen) {
      try { if (r._gen.next().done) stopRobot(r, 'Fertig!'); }
      catch (e) {
        if (e === STOP) stopRobot(r, 'Programm gestoppt.');
        else { console.error(e); stopRobot(r, 'Fehler im Programm.'); }
      }
    } else {
      r._moving = false;
      const d = Math.hypot(p.x - r.x, p.y - r.y);
      if (d < 140 && d > 0) r._dir = { x: (p.x - r.x) / d, y: (p.y - r.y) / d };
    }
  }
}

/* ------------------------------------------------------------ Wegfindung */
// Hindernisse einmal pro Suche nach Kacheln einsortieren → schnelle Prüfung beliebiger Punkte
// (auch zwischen zwei Kacheln: Zäune liegen oft genau auf der Kachelgrenze)
function obstacleGrid(self) {
  const w = map.w, h = map.h, cells = new Map(), M = 16;
  for (const o of map.objects) {
    if (o === self) continue;
    const cl = colliderOf(o);
    if (!cl) continue;
    const [x0, y0, x1, y1] = cl.c ? [cl.c[0] - cl.c[2], cl.c[1] - cl.c[2], cl.c[0] + cl.c[2], cl.c[1] + cl.c[2]] : [cl.r[0], cl.r[1], cl.r[0] + cl.r[2], cl.r[1] + cl.r[3]];
    for (let ty = Math.max(0, Math.floor((y0 - M) / T)); ty <= Math.min(h - 1, Math.floor((y1 + M) / T)); ty++)
      for (let tx = Math.max(0, Math.floor((x0 - M) / T)); tx <= Math.min(w - 1, Math.floor((x1 + M) / T)); tx++) {
        const k = ty * w + tx; let a = cells.get(k); if (!a) cells.set(k, a = []); a.push(cl);
      }
  }
  // frei? Punkt mit Radius rad (≤ 16)
  return (x, y, rad) => {
    if (x - rad < 0 || y - rad < 0 || x + rad > w * T || y + rad > h * T) return false;
    for (let ty = Math.floor((y - rad) / T); ty <= Math.floor((y + rad) / T); ty++)
      for (let tx = Math.floor((x - rad) / T); tx <= Math.floor((x + rad) / T); tx++) {
        const t = tileAt(tx, ty);
        if (t >= 0 && TILES[t].block && circleRect(x, y, rad, tx * T, ty * T, T, T)) return false;
      }
    const a = cells.get(Math.floor(y / T) * w + Math.floor(x / T));
    if (a) for (const cl of a) {
      if (cl.c) { const dx = x - cl.c[0], dy = y - cl.c[1], rr = rad + cl.c[2]; if (dx * dx + dy * dy < rr * rr) return false; }
      else if (circleRect(x, y, rad, cl.r[0], cl.r[1], cl.r[2], cl.r[3])) return false;
    }
    return true;
  };
}
// A* auf dem Kachelraster; Ziel = jede begehbare Kachel, deren Mitte nahe genug am Zielpunkt liegt.
// Schritte zwischen Kacheln werden unterwegs geprüft (Zaun auf der Grenze = kein Durchgang). Kein Weg → null
function findPath(r, gx, gy, near, passFn) {
  const w = map.w, h = map.h, N = w * h;
  const sx = clamp(Math.floor(r.x / T), 0, w - 1), sy = clamp(Math.floor(r.y / T), 0, h - 1), s = sy * w + sx;
  const free = obstacleGrid(r), RAD = passFn ? 11 : 10;
  const pass = new Int8Array(N).fill(-1);
  const ok = i => {
    if (i === s) return true;
    if (pass[i] < 0) {
      const cx = ((i % w) + 0.5) * T, cy = (((i / w) | 0) + 0.5) * T;
      pass[i] = free(cx, cy, RAD) && (!passFn || passFn(cx, cy)) ? 1 : 0;
    }
    return pass[i] === 1;
  };
  // Übergang i → j frei? (Punkte auf der Strecke zwischen den Kachelmitten)
  const step = (i, j) => {
    const ax = ((i % w) + 0.5) * T, ay = (((i / w) | 0) + 0.5) * T, bx = ((j % w) + 0.5) * T, by = (((j / w) | 0) + 0.5) * T;
    for (const f of [0.25, 0.5, 0.75]) if (!free(ax + (bx - ax) * f, ay + (by - ay) * f, RAD - 2)) return false;
    return true;
  };
  const isGoal = i => Math.hypot(((i % w) + 0.5) * T - gx, (((i / w) | 0) + 0.5) * T - gy) <= near;
  const hcost = i => { const dx = Math.abs(((i % w) + 0.5) * T - gx) / T, dy = Math.abs((((i / w) | 0) + 0.5) * T - gy) / T; return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
  const g = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const heap = [];
  const push = (i, f) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const pk = (k - 1) >> 1; if (heap[pk][0] <= heap[k][0]) break; [heap[pk], heap[k]] = [heap[k], heap[pk]]; k = pk; } };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last; let k = 0;
      while (true) { const l = 2 * k + 1, rr = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (rr < heap.length && heap[rr][0] < heap[m][0]) m = rr; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; }
    }
    return top[1];
  };
  g[s] = 0; push(s, hcost(s));
  let expanded = 0;
  while (heap.length) {
    const i = pop();
    if (closed[i]) continue;
    closed[i] = 1;
    if (isGoal(i)) {
      const pts = [];
      for (let k = i; k !== s && k >= 0; k = from[k]) pts.push({ x: ((k % w) + 0.5) * T, y: (((k / w) | 0) + 0.5) * T });
      return pts.reverse();
    }
    if (++expanded > 8000) break;
    const ix = i % w, iy = (i / w) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = ix + dx, ny = iy + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      if (closed[ni] || !ok(ni)) continue;
      if (dx && dy && (!ok(iy * w + nx) || !ok(ny * w + ix))) continue;
      if (i !== s && !step(i, ni)) continue;   // von der Startkachel aus nicht (Figur steht evtl. nicht in der Mitte)
      const ng = g[i] + (dx && dy ? 1.414 : 1);
      if (ng < g[ni]) { g[ni] = ng; from[ni] = i; push(ni, ng + hcost(ni)); }
    }
  }
  return null;
}
function* moveTo(r, tx, ty, speed = 85) {
  let stuck = 0;
  while (true) {
    const dx = tx - r.x, dy = ty - r.y, d = Math.hypot(dx, dy);
    if (d < 2) { r._moving = false; return true; }
    const st = Math.min(d, speed * frameDt), mx = dx / d * st, my = dy / d * st;
    const need = st / T * PER_TILE, es = rstate(r);
    if (es.energy < need) {
      if (!r._noEnergy) robotSay(r, 'Keine Energie mehr …', 2.5);
      r._noEnergy = true; r._moving = false; yield; continue;
    }
    es.energy -= need; r._noEnergy = false; showCost(r, need);
    let moved = false;
    if (!blocked(r.x + mx, r.y, 11, r)) { r.x += mx; moved = true; }
    if (!blocked(r.x, r.y + my, 11, r)) { r.y += my; moved = true; }
    r._dir = { x: dx / d, y: dy / d }; r._moving = moved; r._phase = (r._phase || 0) + frameDt * 9;
    if (!moved) { stuck += frameDt; if (stuck > 1.2) { r._moving = false; robotIcon(r, 'error'); return false; } } else { stuck = 0; if (r._icon && r._icon.k === 'error') r._icon = null; }
    yield;
  }
}
function inRegionRect(g, x, y) { const q = regionRect(g); return x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h; }
function robotTargetOk(r, o, target, g) {
  if (target === 'tree') { if (!isTreeObj(o) || isChopped(o)) return false; }
  else if (target === 'workbench') { if (o.type !== 'workbench') return false; }
  else if (o.type !== target || !canGather(o)) return false;
  return !(o._unreach > time) && inRegionRect(g, o.x, o.y);
}
function robotGoal(r, target, g) {
  const p = world.player;
  if (target === 'player') return playerHere() ? { x: p.x, y: p.y, near: 1.4 * T } : null;
  if (target === 'home') return { x: r.hx, y: r.hy, near: 0.6 * T };
  let best = null, bd = Infinity;
  for (const o of map.objects) {
    if (!robotTargetOk(r, o, target, g)) continue;
    const d = Math.hypot(o.x - r.x, o.y - r.y);
    if (d < bd) { bd = d; best = o; }
  }
  return best ? { x: best.x, y: best.y, near: 1.5 * T, o: best } : null;
}
function* robotGoto(r, target, regionId) {
  const free = target === 'player' || target === 'home';
  // Suchen geht nur in einem Bereich – je grösser, desto teurer
  const g = free ? null : robotArea(r, regionId);
  if (!free && !g) { robotIcon(r, 'error', 4); robotSay(r, 'Kein Bereich gewählt!', 2.5); yield* waitS(1.5); return false; }
  if (g) yield* useEnergy(r, searchCost(g));
  let noWay = false;   // ein Ziel war da, aber kein Weg dorthin
  for (let attempt = 0; attempt < 4; attempt++) {
    const goal = robotGoal(r, target, g);
    if (!goal) {
      robotIcon(r, free || noWay ? 'error' : 'search');
      if (noWay) robotSay(r, 'Kein Weg gefunden!', 2.5);
      yield* waitS(1.5);
      return false;
    }
    if (r._icon && r._icon.k === 'search') r._icon = null;
    if (Math.hypot(goal.x - r.x, goal.y - r.y) <= goal.near) return true;
    const path = findPath(r, goal.x, goal.y, goal.near);
    if (!path) { noWay = true; if (goal.o) goal.o._unreach = time + 20; else break; continue; }
    let ok = true;
    for (const pt of path) if (!(yield* moveTo(r, pt.x, pt.y))) { ok = false; break; }
    if (ok) {
      if (target === 'home') yield* moveTo(r, r.hx, r.hy);
      const d = Math.hypot(goal.x - r.x, goal.y - r.y) || 1;
      r._dir = { x: (goal.x - r.x) / d, y: (goal.y - r.y) / d };
      return true;
    }
  }
  robotIcon(r, 'error');
  robotSay(r, 'Kein Weg gefunden!', 2.5);
  yield* waitS(1);
  return false;
}
function* robotStep(r, dir, n) {
  const v = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir] || [1, 0];
  yield* moveTo(r, r.x + v[0] * n * T, r.y + v[1] * n * T, 85);
}
function nearestWithin(r, test, maxD) {
  let best = null, bd = maxD;
  for (const o of map.objects) { if (!test(o)) continue; const d = Math.hypot(o.x - r.x, o.y - r.y); if (d < bd) { bd = d; best = o; } }
  return best;
}
const ROBOT_CHOP_TIME = 8;   // Sekunden pro Baum
// „+3 [Holz]“ über dem Roboter
function robotPop(r, y, delay) {
  let k = 0;
  for (const it in y) floaters.push({ map: viewId, item: it, n: y[it], t: -(delay + k++ * 0.12), at: r });
}
function* robotChop(r) {
  const tree = nearestWithin(r, o => isTreeObj(o) && !isChopped(o), 1.9 * T);
  if (!tree) { robotSay(r, 'Hier ist kein Baum.', 1.8); yield* waitS(1); return; }
  const d = Math.hypot(tree.x - r.x, tree.y - r.y) || 1;
  r._dir = { x: (tree.x - r.x) / d, y: (tree.y - r.y) / d };
  // Fällen dauert lange – mit Arbeitsbalken über dem Baum
  const bx = tree.x, by = tree.y - 66;
  for (let t = 0; t < ROBOT_CHOP_TIME; t += 0.8) {
    if (isChopped(tree)) { r._bar = null; return; }   // jemand war schneller
    r._work = 0.4; tree._shake = 0.35; sfx('hit');
    r._bar = { x: bx, y: by, f: t / ROBOT_CHOP_TIME };
    yield* waitS(0.8);
  }
  r._bar = null;
  if (isChopped(tree)) return;
  rt.chopped[tree.id] = gameNow();
  tree._fall = { t: 0, dir: r.x < tree.x ? 1 : -1 };
  sfx('fall');
  robotInvAdd(r, 'holz', 3);
  robotPop(r, { holz: 3 }, FALL_TIME);
  saveGameSoon();
}
function* robotCollect(r) {
  const o = nearestWithin(r, canGather, 1.9 * T);
  if (!o) { robotSay(r, 'Hier gibt es nichts zu sammeln.', 1.8); yield* waitS(1); return; }
  const dur = (GATHER_TIME[o.type] ?? 0.6) * 1.5, bx = o.x, by = boundsOf(o).y - 12;
  for (let t = 0; t < dur; t += 0.2) { r._work = 0.3; r._bar = { x: bx, y: by, f: t / dur }; yield* waitS(0.2); }
  r._bar = null;
  if (!canGather(o)) return;
  const y = takeGather(o);
  for (const k in y) robotInvAdd(r, k, y[k]);
  robotPop(r, y, 0);
}
function* robotDeliver(r) {
  const inv = robotInv(r);
  if (!Object.keys(inv).length) { robotSay(r, 'Ich habe nichts dabei.', 1.8); yield* waitS(1); return; }
  yield* robotGoto(r, 'player');
  const p = world.player;
  if (!playerHere() || Math.hypot(p.x - r.x, p.y - r.y) > 2.2 * T) return;
  const y = { ...inv };
  for (const k in inv) delete inv[k];
  giveToPlayer(y);
  robotSay(r, 'Hier, bitte!', 1.8);
  yield* waitS(1);
}

/* -------------------------------------------------------- Zeichnen (Spiel) */
function robotEnergy(r) { return Math.round(rstate(r).energy); }
function robotCarryText(r) {
  const inv = rt.robots[r.id] && rt.robots[r.id].inv;
  if (!inv) return '';
  return Object.entries(inv).map(([k, n]) => `${n} ${ITEMS[k] ? ITEMS[k].name : k}`).join(', ');
}
// Ladung als Zahl + Symbol (für das Namensschild in der Welt)
function robotCarryParts(r) {
  const inv = rt.robots[r.id] && rt.robots[r.id].inv;
  if (!inv) return [];
  return Object.entries(inv).filter(([k, n]) => n > 0 && ITEMS[k]).map(([item, n]) => ({ n, item }));
}
function drawSpeech(x, y, text, alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha;
  ctx.font = '600 12px system-ui, sans-serif';
  const words = String(text).split(/\s+/), lines = [];
  let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > 170 && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur);
  const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 18, h = lines.length * 15 + 10;
  // Blase + Spitze als eine Form (sonst doppelt deckend, wenn durchsichtig); Spitze rechts der Mitte, zeigt auf den Kopf
  ctx.fillStyle = '#fff'; ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h, w, h, 8);
  ctx.moveTo(x - 1, y); ctx.lineTo(x + 9.5, y); ctx.lineTo(x - 0.5, y + 7.5); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#33402c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, x, y - h + 12 + i * 15));
  ctx.restore();
}

/* ------------------------------------------------------------ Editor */
let progRobot = null, dragData = null;
const progList = () => rstate(progRobot).program;
function openProgram(r) {
  progRobot = r;
  rstate(r);
  fillBlockAreas(r);
  let m = $('progModal');
  if (m) m.remove();
  m = el('div', { id: 'progModal', class: 'modal', onmousedown: e => { if (e.target === m) closeProgram(); } },
    el('div', { class: 'card prog' },
      el('div', { class: 'prog-head' },
        el('b', { text: '🤖' }),
        (() => {   // Name im Spiel änderbar
          const n = el('input', { type: 'text', class: 'rob-name', value: r.name || 'Roboter', placeholder: 'Name', maxlength: '24', title: 'Name des Roboters ändern' });
          n.addEventListener('input', () => { r.name = n.value.trim() || 'Roboter'; scheduleSave(); });
          n.addEventListener('keydown', e => { if (e.key === 'Enter') n.blur(); e.stopPropagation(); });
          return n;
        })(),
        el('span', { class: 'rob-run', id: 'robRunText' }),
        el('span', { class: 'hint' }),
        el('label', { class: 'rs-check' }, el('input', { type: 'checkbox', checked: rstate(r).showCosts, onchange: e => { rstate(r).showCosts = e.target.checked; saveGameSoon(); renderPalette(); renderWorkspace(); } }), 'Energiekosten anzeigen'),
        el('button', { class: 'btn solid', id: 'progUndoBtn', text: '↶ Zurück', title: 'Schritt zurück (Strg/Cmd+Z)', onclick: undoProg }),
        el('button', { class: 'btn solid', text: '🌲 Vorlage: Bäume fällen', title: 'Standardprogramm einsetzen (Bäume suchen, fällen, abliefern)', onclick: insertTreeTemplate }),
        el('button', { class: 'btn primary', id: 'progRunBtn', onclick: () => {
          if (r._gen) { stopRobot(r, 'Angehalten.'); renderRobotStatus(); }
          else { startRobot(r); closeProgram(); }   // Fenster zu, damit man den Roboter arbeiten sieht
        } }),
        el('button', { class: 'btn solid', text: 'Fertig', onclick: closeProgram })),
      el('div', { class: 'rob-status', id: 'robStatus' }),
      el('div', { class: 'prog-body' },
        el('div', { class: 'prog-pal', id: 'progPal' }),
        el('div', { class: 'prog-ws', id: 'progWs' }))));
  progHist = [];
  document.body.append(m);
  renderPalette();
  renderWorkspace();
  renderRobotStatus();
}
// Statusleiste: Energie + Aufladen, Geben, Abholen, Start/Stopp
function renderRobotStatus() {
  const box = $('robStatus'), r = progRobot;
  if (!box || !r) return;
  const s = rstate(r);
  box.innerHTML = '';
  const fuelBtns = Object.keys(FUEL).map(k => {
    const b = el('button', { class: 'rs-item', title: `${ITEMS[k].name} einwerfen: +${FUEL[k]} Energie`, disabled: !countItem(k) || s.energy >= ENERGY_MAX - 1, onclick: () => { fuelRobot(r, k); renderRobotStatus(); } },
      el('img', { src: itemIcon(k), alt: '' }), el('span', { text: '+' + FUEL[k] + ' ⚡' }));
    return b;
  });
  const have = Object.keys(ITEMS).filter(k => countItem(k) > 0);
  const inv = robotInv(r);
  box.append(
    el('div', { class: 'rs-group' },
      el('div', { class: 'rs-title', text: 'Energie' }),
      el('div', { class: 'rs-energy' }, el('div', { class: 'rs-fill', id: 'robEnergyFill' }), el('span', { id: 'robEnergyText' })),
      el('div', { class: 'rs-row' }, el('span', { class: 'rs-lbl', text: 'Aufladen:' }), fuelBtns)),
    el('div', { class: 'rs-group' },
      el('div', { class: 'rs-title', text: 'Geben' }),
      el('div', { class: 'rs-row' }, have.length ? have.map(k => el('button', {
        class: 'rs-item' + (s.trigger === k ? ' trig' : ''), title: `${ITEMS[k].name} geben (Shift: alle)` + (s.trigger === k ? ' – startet das Programm!' : ''),
        onclick: e => { giveToRobot(r, k, e.shiftKey ? countItem(k) : 1); renderRobotStatus(); },
      }, el('img', { src: itemIcon(k), alt: '' }), el('span', { text: String(countItem(k)) }))) : el('span', { class: 'rs-lbl', text: 'Du hast nichts dabei.' }))),
    el('div', { class: 'rs-group' },
      el('div', { class: 'rs-title', text: 'Roboter trägt' }),
      el('div', { class: 'rs-row' }, Object.keys(inv).length ? Object.entries(inv).map(([k, n]) => el('span', { class: 'rs-item static' }, el('img', { src: itemIcon(k), alt: '' }), el('span', { text: String(n) }))) : el('span', { class: 'rs-lbl', text: 'nichts' }),
        Object.keys(inv).length ? el('button', { class: 'btn solid', text: 'Abholen', onclick: () => { takeFromRobot(r); renderRobotStatus(); } }) : null)),
    el('div', { class: 'rs-group' },
      el('div', { class: 'rs-title', text: 'Bereiche' }),
      el('div', { class: 'rs-row' },
        s.areas.map(g => el('span', { class: 'rs-area' },
          el('i', { style: `background:${g.color}` }),
          el('button', { class: 'rs-aname', text: `${g.name} (${g.x1 - g.x0 + 1}×${g.y1 - g.y0 + 1})`, title: 'Umbenennen', onclick: () => { const n = prompt('Name des Bereichs:', g.name); if (n && n.trim()) { g.name = n.trim(); saveGameSoon(); renderRobotStatus(); renderPalette(); renderWorkspace(); } } }),
          el('button', { class: 'mini', text: '✎', title: 'Auf der Karte neu einzeichnen', onclick: () => startAreaDraw(r, g.id) }),
          el('button', { class: 'mini x', text: '✕', title: 'Bereich löschen', onclick: () => { if (!confirm(`Bereich „${g.name}“ löschen?`)) return; s.areas.splice(s.areas.indexOf(g), 1); saveGameSoon(); renderRobotStatus(); renderPalette(); renderWorkspace(); } }))),
        el('button', { class: 'btn solid', text: '+ Neu', onclick: () => startAreaDraw(r, null) }))),
  );
  updateRobotStatus();
}
function updateRobotStatus() {
  const r = progRobot, f = $('robEnergyFill');
  if (!r || !f) return;
  const e = rstate(r).energy;
  f.style.width = (100 * e / ENERGY_MAX) + '%';
  f.style.background = e < 15 ? '#e5484d' : e < 40 ? '#e0a03c' : '#3fa87a';
  $('robEnergyText').textContent = Math.round(e) + ' / ' + ENERGY_MAX;
  $('robRunText').textContent = r._noEnergy ? '🔋 Keine Energie' : r._gen ? '▶ arbeitet' : '■ wartet';
  const rb = $('progRunBtn');
  if (rb) { rb.textContent = r._gen ? '■ Stoppen' : '▶ Starten'; rb.className = 'btn ' + (r._gen ? 'solid danger' : 'primary'); }
}
function closeProgram() {
  hideBlockMenu();
  const m = $('progModal');
  if (m) m.remove();
  progRobot = null;
  buildPanel(true);
}
const progOpen = () => !!progRobot;

/* ---------- Schritt zurück (nur für das Roboter-Programm) ---------- */
let progHist = [];
function progSnap() {
  const st = rstate(progRobot);
  progHist.push(JSON.stringify({ program: st.program, loose: st.loose }));
  if (progHist.length > 60) progHist.shift();
  const b = $('progUndoBtn'); if (b) b.disabled = false;
}
function undoProg() {
  if (!progRobot || !progHist.length) return;
  const st = rstate(progRobot), d = JSON.parse(progHist.pop());
  st.program = normalizeProgram(d.program);
  st.loose = (d.loose || []).map(l => ({ ...l, blocks: normalizeProgram(l.blocks) }));
  if (progRobot._gen) stopRobot(progRobot, 'Programm geändert.');
  afterProgChange();
}
function insertTreeTemplate() {
  const st = rstate(progRobot);
  if (st.program.length && !confirm('Vorlage einsetzen? Das bisherige Programm wird als grauer Stapel daneben aufbewahrt.')) return;
  progSnap();
  if (st.program.length) st.loose.push({ uid: newUid(), x: 520, y: 30, blocks: st.program });
  st.program = sampleProgram();
  afterProgChange();
}

function argEl(b, p, pal) {
  if (p.t === 'region') {
    const areas = rstate(progRobot).areas;
    if (pal) return el('span', { class: 'arg', text: (areas[0] || {}).name || 'Bereich' });
    const s = el('select', { onchange: e => { progSnap(); b[p.k] = e.target.value; saveGameSoon(); renderWorkspace(); } },
      el('option', { value: '', text: areas.length ? '— Bereich wählen —' : '— erst Bereich anlegen —' }),
      areas.map(g => el('option', { value: g.id, text: `${g.name} (${g.x1 - g.x0 + 1}×${g.y1 - g.y0 + 1})` })));
    s.value = robotArea(progRobot, b[p.k]) ? b[p.k] : '';
    if (!s.value) s.classList.add('invalid');
    return s;
  }
  if (pal) return el('span', { class: 'arg', text: p.t === 'sel' ? p.opts[p.d] : p.d });
  if (p.t === 'sel') {
    const s = el('select', { onchange: e => { progSnap(); b[p.k] = e.target.value; saveGameSoon(); } }, Object.entries(p.opts).map(([k, v]) => el('option', { value: k, text: v })));
    s.value = b[p.k];
    return s;
  }
  return textArg(b, p.k, p.t);
}
function textArg(obj, key, t) {
  const cls = t === 'num' ? 'num' : t === 'expr' ? 'expr' : 'txt';
  const inp = el('input', { type: 'text', class: cls, value: obj[key] ?? '' });
  const check = () => { const err = t === 'txt' ? '' : validCond(inp.value); inp.classList.toggle('invalid', !!err); inp.title = err || ''; };
  let snapped = false;
  inp.addEventListener('input', () => { if (!snapped) { progSnap(); snapped = true; } obj[key] = inp.value; check(); saveGameSoon(); });
  inp.addEventListener('focus', () => { snapped = false; inp.closest('.blk').draggable = false; });   // Text markieren statt Block ziehen
  inp.addEventListener('blur', () => { inp.closest('.blk').draggable = true; });
  check();
  return inp;
}
function blockEl(b, pal) {
  const def = BLOCKS[b.op];
  const wrap = el('div', { class: 'blk', draggable: 'true' });
  wrap.dataset.uid = b.uid;
  wrap.style.setProperty('--c', BLOCK_CATS[def.cat].color);
  const row = el('div', { class: 'blk-row' }, def.parts.map(p => (typeof p === 'string' ? el('span', { text: p }) : argEl(b, p, pal))));
  if (!progRobot || rstate(progRobot).showCosts) row.append(el('span', { class: 'blk-cost', text: costText(b), title: 'Energiekosten' }));
  if (!pal) row.append(el('button', { class: 'blk-x', text: '✕', title: 'Block löschen', onclick: () => { progSnap(); removeBlock(b.uid); afterProgChange(); } }));
  wrap.append(row);
  if (def.body) {
    wrap.append(bodyEl(b.body, pal));
    if (b.op === 'if' && !pal) {
      b.elifs.forEach((e, k) => {
        wrap.append(el('div', { class: 'blk-row' }, el('span', { text: 'sonst falls' }), textArg(e, 'cond', 'expr'), el('span', { text: 'dann' })));
        wrap.append(bodyEl(e.body, false));
      });
      if (Array.isArray(b.else)) { wrap.append(el('div', { class: 'blk-row' }, el('span', { text: 'sonst' }))); wrap.append(bodyEl(b.else, false)); }
    }
    const foot = el('div', { class: 'blk-foot' });
    if (b.op === 'if' && !pal) {
      // ＋ fügt erst "sonst", dann weitere "sonst falls" hinzu · − entfernt den letzten Teil
      foot.append(el('button', { class: 'blk-pm', text: '＋', title: Array.isArray(b.else) ? '„sonst falls“ hinzufügen' : '„sonst“ hinzufügen', onclick: () => {
        progSnap();
        if (!Array.isArray(b.else)) b.else = []; else b.elifs.push({ cond: '#holz >= 3', body: [] });
        afterProgChange();
      } }));
      if (Array.isArray(b.else) || b.elifs.length) foot.append(el('button', { class: 'blk-pm', text: '−', title: 'letzten Teil entfernen', onclick: () => {
        progSnap();
        if (b.elifs.length) b.elifs.pop(); else b.else = null;
        afterProgChange();
      } }));
    }
    wrap.append(foot);
  }
  wrap.addEventListener('dragstart', e => {
    e.stopPropagation();
    dragData = pal ? { neu: b.op } : { uid: b.uid };
    e.dataTransfer.setData('text/plain', pal ? b.op : b.uid);
    e.dataTransfer.effectAllowed = 'copyMove';
    if (!pal) setTimeout(() => wrap.classList.add('dragging'), 0);
  });
  wrap.addEventListener('dragend', () => { dragData = null; hideGap(); wrap.classList.remove('dragging'); });
  // Rechtsklick: eigenes Menü (Duplizieren / Löschen) statt Browser-Menü
  wrap.addEventListener('contextmenu', e => {
    e.preventDefault(); e.stopPropagation();
    if (!pal) showBlockMenu(e.clientX, e.clientY, b);
  });
  if (!pal) dropTarget(row, () => { const f = findAny(b.uid); return f && { list: f.list, idx: f.i + 1 }; }, gap => wrap.after(gap));
  return wrap;
}
function bodyEl(list, pal) {
  const body = el('div', { class: 'blk-body' });
  const slot = el('div', { class: 'blk-slot' });
  body.append(slot);
  if (!pal) {
    dropTarget(slot, () => ({ list, idx: 0 }), gap => slot.after(gap));
    for (const c of list) body.append(blockEl(c, false));
  }
  return body;
}

/* ---------- Rechtsklick-Menü ---------- */
function cloneBlock(b) {
  const c = JSON.parse(JSON.stringify(b));
  const renew = x => { x.uid = newUid(); for (const l of childLists(x)) l.forEach(renew); };
  renew(c);
  return c;
}
function hideBlockMenu() { const m = $('blkMenu'); if (m) m.remove(); }
function showBlockMenu(x, y, b) {
  hideBlockMenu();
  const m = el('div', { id: 'blkMenu', class: 'card ctx-menu' },
    el('button', { text: '⧉ Duplizieren', onclick: () => {
      hideBlockMenu();
      const f = findAny(b.uid);
      if (!f) return;
      progSnap();
      f.list.splice(f.i + 1, 0, cloneBlock(b));       // Kopie direkt darunter
      afterProgChange();
    } }),
    el('button', { class: 'danger', text: '✕ Löschen', onclick: () => { hideBlockMenu(); progSnap(); removeBlock(b.uid); afterProgChange(); } }));
  m.style.left = x + 'px'; m.style.top = y + 'px';
  document.body.append(m);
  // im Fenster halten
  const r = m.getBoundingClientRect();
  if (r.right > innerWidth - 8) m.style.left = (innerWidth - r.width - 8) + 'px';
  if (r.bottom > innerHeight - 8) m.style.top = (innerHeight - r.height - 8) + 'px';
}
addEventListener('mousedown', e => { if (!e.target.closest('#blkMenu')) hideBlockMenu(); }, true);
addEventListener('keydown', e => { if (e.key === 'Escape' && $('blkMenu')) { hideBlockMenu(); e.stopImmediatePropagation(); } }, true);

/* ---------- Ziehen: Lücke zeigen, wo der Block landen würde ---------- */
let dropGap = null, dropWhere = null;
function showGap(place, where) {
  if (!dropGap) {
    dropGap = el('div', { class: 'blk-gap' });
    dropGap.addEventListener('dragover', e => { e.preventDefault(); e.stopPropagation(); });
    dropGap.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); doDrop(); });
  }
  dropWhere = where;
  place(dropGap);
}
function hideGap() { if (dropGap) dropGap.remove(); dropWhere = null; }
function doDrop() {
  const w = dropWhere && dropWhere();
  const data = dragData;
  hideGap(); dragData = null;
  if (w && data) moveBlocks(data, w.list, w.idx);
}
function dropTarget(zone, where, place) {
  zone.addEventListener('dragover', e => {
    if (!dragData) return;
    e.preventDefault(); e.stopPropagation();
    if (dropWhere !== where || !dropGap || !dropGap.isConnected) showGap(place, where);
  });
  zone.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); dropWhere = where; doDrop(); });
}

/* ---------- Blöcke finden / verschieben (Hauptprogramm + lose Stapel) ---------- */
function findBlock(list, uid) {
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (b.uid === uid) return { list, i, b };
    for (const l of childLists(b)) { const f = findBlock(l, uid); if (f) return f; }
  }
  return null;
}
function findAny(uid) {
  const st = rstate(progRobot);
  return findBlock(st.program, uid) || st.loose.map(l => findBlock(l.blocks, uid)).find(Boolean) || null;
}
function listInside(b, list) {
  for (const l of childLists(b)) {
    if (l === list) return true;
    for (const c of l) if (listInside(c, list)) return true;
  }
  return false;
}
function cleanLoose() { const st = rstate(progRobot); st.loose = st.loose.filter(l => l.blocks.length); }
function removeBlock(uid) { const f = findAny(uid); if (f) f.list.splice(f.i, 1); cleanLoose(); }
// nimmt den gezogenen Block samt allen Blöcken darunter (wie bei Scratch)
function takeStack(data) {
  if (data.neu) return [newBlock(data.neu)];
  const f = findAny(data.uid);
  if (!f) return null;
  return { f, blocks: f.list.slice(f.i) };
}
function moveBlocks(data, list, idx) {
  if (data.neu) { progSnap(); list.splice(idx, 0, newBlock(data.neu)); afterProgChange(); return; }
  const t = takeStack(data);
  if (!t) return;
  if (t.blocks.some(b => listInside(b, list))) return;           // nicht in sich selbst schieben
  if (t.f.list === list && idx > t.f.i && idx <= t.f.i + t.blocks.length) return;   // an gleicher Stelle
  progSnap();
  t.f.list.splice(t.f.i, t.blocks.length);
  if (t.f.list === list && t.f.i < idx) idx -= t.blocks.length;
  list.splice(idx, 0, ...t.blocks);
  cleanLoose();
  afterProgChange();
}
// irgendwo im Arbeitsbereich ablegen → loser Stapel (wird nicht ausgeführt)
function dropLoose(data, x, y) {
  const st = rstate(progRobot);
  let blocks;
  if (data.neu) { progSnap(); blocks = [newBlock(data.neu)]; }
  else {
    const t = takeStack(data);
    if (!t) return;
    progSnap();
    t.f.list.splice(t.f.i, t.blocks.length);
    blocks = t.blocks;
  }
  st.loose.push({ uid: newUid(), x: Math.max(0, Math.round(x)), y: Math.max(0, Math.round(y)), blocks });
  cleanLoose();
  afterProgChange();
}
function afterProgChange() { renderWorkspace(); saveGameSoon(); }

function renderPalette() {
  const pal = $('progPal');
  pal.innerHTML = '';
  for (const [ck, cat] of Object.entries(BLOCK_CATS)) {
    const h = el('div', { class: 'pal-cat' }, el('i'), cat.label);
    h.style.setProperty('--c', cat.color);
    pal.append(h);
    for (const op of Object.keys(BLOCKS)) if (BLOCKS[op].cat === ck) pal.append(blockEl(newBlock(op), true));
  }
  if (pal._bound) return;
  pal._bound = true;
  // zurück in die Palette ziehen = löschen
  pal.addEventListener('dragover', e => { if (dragData && dragData.uid) { e.preventDefault(); hideGap(); pal.classList.add('over'); } });
  pal.addEventListener('dragleave', () => pal.classList.remove('over'));
  pal.addEventListener('drop', e => {
    e.preventDefault(); pal.classList.remove('over');
    if (dragData && dragData.uid) { progSnap(); const t = takeStack(dragData); if (t) t.f.list.splice(t.f.i, t.blocks.length); cleanLoose(); afterProgChange(); }
    dragData = null;
  });
}
function renderWorkspace() {
  const ws = $('progWs');
  if (!ws || !progRobot) return;
  const sx = ws.scrollLeft, sy = ws.scrollTop;
  ws.innerHTML = '';
  hideGap();
  const st = rstate(progRobot);
  const inner = el('div', { class: 'ws-inner' });
  // Hauptprogramm am ⚑-Startblock
  const trig = el('select', { onchange: e => { progSnap(); st.trigger = e.target.value; saveGameSoon(); renderRobotStatus(); } },
    el('option', { value: 'tap', text: 'lange mit E gedrückt werde' }),
    el('option', { value: 'start', text: 'per Knopf „Starten“ gestartet werde' }),
    Object.entries(ITEMS).map(([k, d]) => el('option', { value: k, text: d.name + ' bekomme' })));
  trig.value = st.trigger;
  const main = el('div', { class: 'ws-main' });
  const hat = el('div', { class: 'blk hat' }, el('div', { class: 'blk-row' }, el('span', { text: '⚑ Wenn ich' }), trig));
  dropTarget(hat, () => ({ list: st.program, idx: 0 }), gap => hat.after(gap));
  main.append(hat);
  for (const b of st.program) main.append(blockEl(b, false));
  const end = el('div', { class: 'ws-end' });
  dropTarget(end, () => ({ list: st.program, idx: st.program.length }), gap => end.before(gap));
  main.append(end);
  inner.append(main);
  // lose Stapel: grau, werden nie ausgeführt
  for (const l of st.loose) {
    const box = el('div', { class: 'ws-loose', title: 'Nicht mit ⚑ verbunden – wird nicht ausgeführt' });
    box.style.left = l.x + 'px'; box.style.top = l.y + 'px';
    const top = el('div', { class: 'blk-slot' });
    dropTarget(top, () => ({ list: l.blocks, idx: 0 }), gap => top.after(gap));
    box.append(top);
    for (const b of l.blocks) box.append(blockEl(b, false));
    inner.append(box);
  }
  ws.append(inner);
  if (!ws._bound) {
    ws._bound = true;
    // freie Fläche: als losen Stapel ablegen
    ws.addEventListener('dragover', e => { if (dragData) { e.preventDefault(); hideGap(); } });
    ws.addEventListener('drop', e => {
      e.preventDefault();
      if (!dragData) return;
      const r = ws.querySelector('.ws-inner').getBoundingClientRect();
      const d = dragData; dragData = null; hideGap();
      dropLoose(d, e.clientX - r.left - 20, e.clientY - r.top - 14);
    });
  }
  ws.scrollLeft = sx; ws.scrollTop = sy;
  const ub = $('progUndoBtn'); if (ub) ub.disabled = !progHist.length;
}

// Beispielprogramm für neue Roboter
function sampleProgram() {
  const f = newBlock('forever');
  const g = newBlock('goto'); g.target = 'tree';
  const ch = newBlock('chop');
  const i = newBlock('if'); i.cond = '#holz >= 6';
  i.body.push(newBlock('deliver'));
  f.body.push(g, ch, i);
  return [f];
}
