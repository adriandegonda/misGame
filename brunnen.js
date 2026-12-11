'use strict';
/* =========================================================================
   Dorfbrunnen (Abschluss der Demo)
   kaputt   → wie eine Person mit Quest: E = Gespräch, Sachen anklicken = abgeben
   Bauplan  → Quest erledigt: E gedrückt halten (WELL_BUILD_TIME Sekunden) = bauen
   fertig   → neuer Brunnen; bei o.demoEnd nach 3 Sekunden „Demo geschafft“
   Objekt:     { type:'well', broken:true, name, talk, questMarker, demoEnd }
   Spielstand: rt.wellBuilt[id] = 1
   ========================================================================= */
const WELL_BUILD_TIME = 10;
const wellQuest = o => ((o.talk && o.talk.nodes) || []).find(n => n.type === 'quest') || null;
function wellStage(o) {
  if (!o.broken) return 'done';
  if (mode !== 'play' || !rt) return 'broken';   // im Editor: so, wie die Welt beginnt
  if (rt.wellBuilt && rt.wellBuilt[o.id]) return 'done';
  const q = wellQuest(o);
  return q && questState(q.id) === 2 ? 'plan' : 'broken';
}
// Anteil 0–1 der Bauarbeit (läuft gerade oder angefangen und unterbrochen)
function wellProgress(o) {
  if (work && work.target === o) return work.t / work.dur;
  const e = rt && rt.workProg && rt.workProg['o' + o.id];
  return e ? e.f : 0;
}

/* ------------------------------------------------------------ Zeichnen */
function drawWell(c, o) {
  const x = o.x, y = o.y;
  shadow(c, x, y, 27, 8);
  c.fillStyle = '#8f8c85'; c.fillRect(x - 22, y - 18, 44, 14);
  ellipse(c, x, y - 4, 22, 8, '#8f8c85');
  c.fillStyle = 'rgba(0,0,0,0.1)'; c.fillRect(x - 22, y - 11, 44, 2);
  ellipse(c, x, y - 18, 22, 9, '#b4b1aa');
  ellipse(c, x, y - 18, 16, 6, '#3f7fa8');
  rrect(c, x - 22, y - 58, 4, 42, 2, WOOD_DD);
  rrect(c, x + 18, y - 58, 4, 42, 2, WOOD_DD);
  c.strokeStyle = '#5a4030'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y - 54); c.lineTo(x, y - 34); c.stroke();
  rrect(c, x - 4, y - 36, 8, 7, 2, '#8f6642');
  poly(c, [x - 30, y - 52, x + 30, y - 52, x + 22, y - 68, x - 22, y - 68], '#c4603f');
  poly(c, [x - 31, y - 53, x + 31, y - 53, x + 31, y - 48, x - 31, y - 48], '#9c4630');
}
// kaputt: Mauer bröckelt, kein Wasser, Pfosten gebrochen, Dach liegt am Boden, kein Seil
function drawBrokenWell(c, o) {
  const x = o.x, y = o.y;
  shadow(c, x, y, 30, 8);
  // umgefallenes Dach (links hinten am Boden)
  c.save(); c.translate(x - 27, y - 3); c.rotate(-0.22);
  poly(c, [-15, 0, 17, 0, 12, -9, -10, -9], '#a8553a');
  poly(c, [-16, 0, 18, 0, 18, 3, -16, 3], '#7f3a26');
  c.strokeStyle = 'rgba(60,25,15,0.6)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-2, -9); c.lineTo(1, -4); c.lineTo(-1, 0); c.stroke();
  c.restore();
  // Mauerring
  c.fillStyle = '#86837c'; c.fillRect(x - 22, y - 16, 44, 12);
  ellipse(c, x, y - 4, 22, 8, '#86837c');
  ellipse(c, x, y - 16, 22, 9, '#a6a39c');
  ellipse(c, x, y - 16, 16, 6, '#2b2724');                         // leer: kein Wasser
  // herausgebrochene Steine im Rand
  poly(c, [x + 9, y - 23, x + 19, y - 20, x + 18, y - 13, x + 10, y - 15], '#2b2724');
  poly(c, [x - 16, y - 10, x - 7, y - 8, x - 8, y - 2, x - 15, y - 4], '#5f5c56');
  c.strokeStyle = '#4f4c47'; c.lineWidth = 1.2; c.beginPath();
  c.moveTo(x + 3, y - 8); c.lineTo(x + 6, y - 4); c.lineTo(x + 4, y); c.moveTo(x - 19, y - 14); c.lineTo(x - 17, y - 10); c.stroke();
  // linker Pfosten: abgebrochener Stumpf
  poly(c, [x - 22, y - 16, x - 18, y - 16, x - 18, y - 34, x - 19.5, y - 30, x - 21, y - 36, x - 22, y - 31], WOOD_DD);
  // rechter Pfosten: umgefallen, liegt schräg am Boden
  c.save(); c.translate(x + 20, y + 3); c.rotate(-0.35); rrect(c, 0, -2, 34, 4, 2, WOOD_DD); c.restore();
  // umgekippter Eimer vorne
  c.save(); c.translate(x + 12, y + 6); c.rotate(1.25); rrect(c, -4, -3.5, 8, 7, 2, '#8f6642'); ellipse(c, 4, 0, 1.6, 3.5, '#5a4030'); c.restore();
  // verstreute Steine
  for (const [dx, dy, r] of [[-31, 7, 3.5], [27, -4, 3], [-8, 10, 2.6], [34, 8, 2.4], [-36, -2, 2.2]]) { ellipse(c, x + dx, y + dy, r * 1.3, r, '#8e8b84'); ellipse(c, x + dx - 0.6, y + dy - 0.8, r * 0.7, r * 0.5, '#b4b1aa'); }
}
// Bauplan: blaue Skizze des Brunnens, daneben die abgegebenen Sachen; beim Bauen wächst der Brunnen von unten
function drawWellPlan(c, o) {
  const x = o.x, y = o.y, f = Math.min(1, wellProgress(o));
  // Planblatt am Boden
  c.save();
  c.fillStyle = 'rgba(70,130,210,0.28)'; c.beginPath(); c.ellipse(x, y - 4, 38, 13, 0, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1; c.beginPath();
  for (let i = -30; i <= 30; i += 10) { c.moveTo(x + i, y - 15); c.lineTo(x + i, y + 7); }
  c.stroke();
  c.restore();
  if (f > 0) {   // schon gebaut: echter Brunnen bis zur Höhe f
    const h = 80 * f;
    c.save(); c.beginPath(); c.rect(x - 40, y + 10 - h, 80, h); c.clip(); drawWell(c, o); c.restore();
  }
  // gestrichelte Umrisse des fertigen Brunnens
  c.save();
  c.globalAlpha = 0.9 - 0.5 * f;
  c.strokeStyle = '#2f6fd0'; c.lineWidth = 1.6; c.setLineDash([4, 3]); c.lineJoin = 'round';
  const line = pts => { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.stroke(); };
  c.beginPath(); c.ellipse(x, y - 18, 22, 9, 0, 0, Math.PI * 2); c.stroke();
  c.beginPath(); c.ellipse(x, y - 4, 22, 8, 0, 0, Math.PI); c.stroke();
  line([x - 22, y - 18, x - 22, y - 4]); line([x + 22, y - 18, x + 22, y - 4]);
  line([x - 20, y - 18, x - 20, y - 52]); line([x + 20, y - 18, x + 20, y - 52]);
  line([x - 31, y - 50, x + 31, y - 50, x + 22, y - 68, x - 22, y - 68, x - 31, y - 50]);
  line([x, y - 52, x, y - 34]);
  c.setLineDash([]);
  c.restore();
  // Material daneben (wird beim Bauen aufgebraucht)
  c.save(); c.globalAlpha = 1 - f;
  drawItem(c, 'brett', x - 40, y - 2, 0.85); drawItem(c, 'brett', x - 36, y - 7, 0.85);
  drawItem(c, 'stein', x + 38, y - 2, 0.7); drawItem(c, 'stein', x + 33, y + 4, 0.6);
  drawItem(c, 'seil', x + 28, y + 9, 0.6);
  c.restore();
}

/* ------------------------------------------------------------ Bauen */
function wellBuild(o) {
  startWork(WELL_BUILD_TIME, o.x, o.y - 80, () => {
    if (wellStage(o) !== 'plan') return;
    (rt.wellBuilt = rt.wellBuilt || {})[o.id] = 1;
    for (const [dx, dy] of [[0, -24], [-20, -8], [20, -8], [0, -50]]) addPuff(o.x + dx, o.y + dy);
    if (typeof sfx === 'function') sfx('quest');
    addFloater('Der Brunnen ist repariert!', o.x, o.y - 84, '#3fa34d');
    saveGameSoon();
    if (o.demoEnd) later(3, showDemoEnd);
  }, o);
}

/* ------------------------------------------------------------ Demo geschafft */
function showDemoEnd() {
  if ($('demoEnd')) return;
  if (typeof sfx === 'function') sfx('quest');
  const close = () => box.remove();
  const box = el('div', { id: 'demoEnd', onclick: e => { if (e.target === box) close(); } },
    el('div', { class: 'de-card card' },
      el('div', { class: 'de-star', text: '🎉' }),
      el('h2', { text: 'Du hast die Demo erfolgreich geschafft.' }),
      el('p', { text: 'Jetzt fängt die Reise erst richtig an.' }),
      el('p', { class: 'de-hint', text: 'Erstelle dein eigenes Spiel (Klick im Menü auf „Neue Welt“).' }),
      el('p', { class: 'de-pass' }, 'Das Passwort lautet: ', el('b', { text: 'Bonnie' })),
      el('div', { class: 'de-btns' },
        el('button', { class: 'btn', text: 'Weiterspielen', onclick: close }),
        el('button', { class: 'btn primary', text: 'Neue Welt', onclick: () => { close(); $('btnNew').click(); } }))));
  document.body.append(box);
}
