'use strict';
/* =========================================================================
   Bereiche (Regionen): rechteckige Gebiete auf einer Karte.
   Personen laufen darin herum, Roboter suchen dort nach Zielen.
   Koordinaten in Kacheln (inklusive).
   ========================================================================= */
const REGION_COLORS = ['#e0a03c', '#5b8dd9', '#3fa87a', '#d95b9a', '#8e5bd9', '#d9534f'];
let selRegion = null;

function regionsOf(m = map) { return m.regions || (m.regions = []); }
function findRegion(id, m = map) { return id ? regionsOf(m).find(g => g.id === id) || null : null; }
function regionRect(g) { return { x: g.x0 * T, y: g.y0 * T, w: (g.x1 - g.x0 + 1) * T, h: (g.y1 - g.y0 + 1) * T }; }
// Liegt (x,y) im Bereich des Objekts? Ohne Bereich: überall.
function inRegion(o, x, y) {
  const g = findRegion(o.region);
  if (!g) return true;
  const r = regionRect(g);
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}
function randomPointIn(g) {
  const r = regionRect(g);
  return { x: r.x + T * 0.5 + Math.random() * Math.max(0, r.w - T), y: r.y + T * 0.5 + Math.random() * Math.max(0, r.h - T) };
}
function makeRegion(x0, y0, x1, y1, name) {
  const list = regionsOf();
  const g = {
    id: 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    name: name || 'Bereich ' + (list.length + 1),
    x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1),
    color: REGION_COLORS[list.length % REGION_COLORS.length],
  };
  list.push(g);
  return g;
}
function deleteRegion(g) {
  const list = regionsOf();
  const i = list.indexOf(g);
  if (i >= 0) list.splice(i, 1);
  if (selRegion === g) selRegion = null;
}
function selectRegion(g) {
  selRegion = g;
  selected = null;
  buildPanel();
}

function regionLabelRect(g) {
  ctx.font = '700 12px system-ui, sans-serif';
  const w = ctx.measureText(g.name).width + 18;
  return { x: g.x0 * T + 5, y: g.y0 * T + 5, w, h: 20 };
}
function regionLabelHit(wx, wy) {
  const list = regionsOf();
  for (let i = list.length - 1; i >= 0; i--) {
    const r = regionLabelRect(list[i]);
    if (wx >= r.x && wx <= r.x + r.w && wy >= r.y && wy <= r.y + r.h) return list[i];
  }
  return null;
}
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}
function drawRegions(z) {
  // Bereiche des gewählten Objekts hervorheben
  const focus = selected && selected.region;
  for (const g of regionsOf()) {
    const r = regionRect(g), sel = g === selRegion || g.id === focus;
    ctx.fillStyle = hexA(g.color, sel ? 0.18 : 0.08);
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.setLineDash(sel ? [] : [8 / z, 5 / z]);
    ctx.lineWidth = (sel ? 3 : 2) / z; ctx.strokeStyle = hexA(g.color, 0.9);
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.setLineDash([]);
    const l = regionLabelRect(g);
    rrect(ctx, l.x, l.y, l.w, l.h, 10, g.color);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(g.name, l.x + 9, l.y + l.h / 2 + 0.5);
  }
  if (drag && drag.kind === 'region') {
    const x0 = Math.min(drag.x0, drag.x1), y0 = Math.min(drag.y0, drag.y1);
    const w = (Math.abs(drag.x1 - drag.x0) + 1) * T, h = (Math.abs(drag.y1 - drag.y0) + 1) * T;
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(x0 * T, y0 * T, w, h);
    ctx.setLineDash([8 / z, 5 / z]); ctx.lineWidth = 2 / z; ctx.strokeStyle = '#fff';
    ctx.strokeRect(x0 * T, y0 * T, w, h); ctx.setLineDash([]);
  }
}

// Auswahlfeld "Bereich" für Personen/Roboter
function regionSelect(o, noneLabel) {
  const sel = el('select', {
    onchange: e => { pushUndo(); o.region = e.target.value || null; o._path = null; scheduleSave(); },
  }, el('option', { value: '', text: noneLabel }), regionsOf().map(g => el('option', { value: g.id, text: g.name })));
  sel.value = findRegion(o.region) ? o.region : '';
  return sel;
}

function regionPanel(g) {
  panel.append(
    el('h3', { text: 'Bereich' }),
    el('p', { class: 'hint', text: 'Personen und Roboter können diesen Bereich in ihren Einstellungen auswählen: Personen laufen dann nur hier herum, Roboter suchen nur hier nach Zielen (Bäume, Steine …).' }),
    field('Name', textIn(g.name, v => { g.name = v; })),
    el('div', { class: 'f' }, 'Farbe',
      el('div', { style: 'display:flex;gap:6px;margin-top:4px' }, REGION_COLORS.map(c => el('button', {
        class: 'mini', style: `background:${c};width:28px;height:24px;${c === g.color ? 'box-shadow:0 0 0 2px #33402c' : ''}`,
        title: c, onclick: () => { pushUndo(); g.color = c; scheduleSave(); buildPanel(true); },
      })))),
    el('p', { class: 'hint', text: `Grösse: ${g.x1 - g.x0 + 1} × ${g.y1 - g.y0 + 1} Felder · Zum Verschieben das Namensschild ziehen.` }),
    el('div', { class: 'row' }, el('button', { class: 'btn solid danger', text: 'Bereich löschen (Entf)', onclick: () => { pushUndo(); deleteRegion(g); scheduleSave(); buildPanel(); } })),
  );
}
