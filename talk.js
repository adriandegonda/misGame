'use strict';
/* =========================================================================
   Gespräche als Ablaufplan: Knoten + Linien
   Start ─(wenn zustand = 1)─> Person sagt ─> Auswahl ─(Option)─> …
   Bedingungen & Änderungen werden per Auswahlfeld zusammengestellt.
   ========================================================================= */
const NODE_TYPES = {
  start: { label: 'Beim Ansprechen', color: '#e0a800', icon: '⚑' },
  idle: { label: 'Wenn untätig', color: '#e0a800', icon: '☁' },
  wait: { label: 'Warten', color: '#5c7cfa', icon: '⏱' },
  random: { label: 'Zufällig', color: '#c2255c', icon: '🎲' },
  say: { label: 'Person sagt', color: '#4c97ff', icon: '💬' },
  choice: { label: 'Auswahl', color: '#9966ff', icon: '☰' },
  branch: { label: 'Bedingung', color: '#f08c00', icon: '⑂' },
  set: { label: 'Variable ändern', color: '#3fa87a', icon: '✎' },
  emoji: { label: 'Emoji zeigen', color: '#e0609a', icon: '☺' },
  face: { label: 'Sprites ändern', color: '#b5651d', icon: '🙂' },
  leave: { label: 'Diskussion verlassen', color: '#868e96', icon: '↩' },
  walk: { label: 'Gehe zu Punkt', color: '#0ca678', icon: '🚶' },
  obj: { label: 'Objekt', color: '#7950f2', icon: '📦' },
  quest: { label: 'Quest', color: '#d9480f', icon: '❗' },
  trade: { label: 'Handel', color: '#2b8a3e', icon: '⚖' },
  end: { label: 'Ende', color: '#8a8f98', icon: '■' },
};
// Knoten, die man hinzufügen kann (Werkzeugleiste und Menü beim Ziehen einer Linie ins Leere)
const ADD_TYPES = ['say', 'choice', 'branch', 'random', 'set', 'wait', 'emoji', 'face', 'leave', 'walk', 'obj', 'quest', 'trade', 'end'];
const CMP_OPS = [['==', 'ist'], ['!=', 'ist nicht'], ['>', 'grösser als'], ['<', 'kleiner als'], ['>=', 'mindestens'], ['<=', 'höchstens']];
const SET_OPS = [['=', 'setzen auf'], ['+=', 'erhöhen um'], ['-=', 'verringern um']];
const OP_SYM = { '==': '=', '!=': '≠', '>': '>', '<': '<', '>=': '≥', '<=': '≤' };
const EMOJIS = ['😊', '😄', '😂', '😍', '🥰', '😮', '😢', '😡', '😴', '🤔', '😎', '🙄', '❤️', '💔', '⭐', '❗', '❓', '💡', '🎉', '👍', '👋', '🍎', '🐄', '💰'];
const gid = () => 'n' + Math.random().toString(36).slice(2, 9);

/* ------------------------------------------------------------- Daten */
function newTalk(lines) {
  const s = { id: gid(), type: 'say', x: 330, y: 40, lines: lines || ['Hallo!'] };
  return { nodes: [{ id: 'start', type: 'start', x: 40, y: 40, cases: [] }, s], links: [{ from: 'start', port: 'else', to: s.id }], view: { x: 30, y: 30, z: 1 } };
}
function normalizeTalk(t) {
  if (!t || !Array.isArray(t.nodes)) return newTalk();
  t.nodes = t.nodes.filter(n => n && n.id && n.type);              // kaputte Knoten ohne Typ entfernen
  if (!t.nodes.some(n => n.id === 'start')) t.nodes.unshift({ id: 'start', type: 'start', x: 40, y: 40, cases: [] });
  // zweiter fester Start „Wenn untätig“ (frühere „Zufällig nebenbei“-Knoten werden zu „Warten“)
  const oldIdle = t.nodes.filter(n => n.type === 'idle' && n.id !== 'idle');
  for (const n of oldIdle) n.type = 'wait';
  if (!t.nodes.some(n => n.id === 'idle')) {
    const maxY = Math.max(0, ...t.nodes.map(n => n.y || 0));
    t.nodes.push({ id: 'idle', type: 'idle', x: 40, y: maxY + 160 });
    if (oldIdle[0]) (t.links = t.links || []).push({ from: 'idle', port: 'out', to: oldIdle[0].id });
  }
  for (const n of t.nodes) {
    if (n.type === 'start' || n.type === 'branch') n.cases = n.cases || [];
    if (n.type === 'say') n.lines = n.lines || [];
    if (n.type === 'choice') n.options = n.options || [];
    if (n.type === 'set') n.actions = n.actions || [];
    if (n.type === 'trade') n.offers = (n.offers || []).filter(f => f && f.id);
    if (n.type === 'random') { n.ways = (n.ways || []).filter(w => w && w.id); if (!n.ways.length) n.ways = [{ id: gid(), w: 50 }, { id: gid(), w: 50 }]; }
    if (n.type === 'wait') { n.min = Math.max(0, +n.min || 0); n.max = Math.max(n.min, +n.max || 0); if (!n.max) { n.min = 10; n.max = 30; } }
    if (n.type === 'face') { n.f = Math.max(1, Math.round(+n.f || 1)); n.e = Math.max(1, Math.round(+n.e || 1)); }
    if (n.type === 'walk' || n.type === 'obj') { n.tx = Math.round(+n.tx || 0); n.ty = Math.round(+n.ty || 0); }
    if (n.type === 'walk') n.busy = !!n.busy;
    if (n.type === 'obj') { n.act = n.act === 'remove' ? 'remove' : 'place'; if (!DEFS[n.kind]) n.kind = 'strauss'; }
    n.x = n.x || 0; n.y = n.y || 0;
  }
  t.links = (t.links || []).filter(l => t.nodes.some(n => n.id === l.from) && t.nodes.some(n => n.id === l.to));
  t.view = t.view || { x: 30, y: 30, z: 1 };
  return t;
}
const VAR_RE = '[$#@]?[A-Za-zÄÖÜäöüß_][\\wÄÖÜäöüß]*';
function normVar(v) {
  v = String(v).toLowerCase();
  if (v[0] === '#') { const k = itemKey(v.slice(1)); return k ? '#' + k : v; }
  return v;
}
function litVal(s) {
  s = s.trim();
  if (isNum(s)) return s;
  const m = s.match(/^"(.*)"$|^'(.*)'$/);
  return m ? (m[1] ?? m[2]) : null;
}
// "zustand == 1 && $gold >= 5" → [{v,op,val}, …]  (sonst: freier Ausdruck)
function parseCond(expr) {
  if (!expr || !expr.trim()) return [];
  const out = [];
  for (const p of expr.split('&&')) {
    const m = p.match(new RegExp('^\\s*(' + VAR_RE + ')\\s*(==|!=|<=|>=|<|>|=)\\s*(.+?)\\s*$'));
    const lv = m && litVal(m[3]);
    if (!m || lv == null) return [{ expr: expr.trim() }];
    out.push({ v: normVar(m[1]), op: m[2] === '=' ? '==' : m[2], val: lv });
  }
  return out;
}
function parseActions(expr) {
  if (!expr || !expr.trim()) return [];
  const out = [];
  for (const p of expr.split(/[;,\n]/)) {
    if (!p.trim()) continue;
    const m = p.match(new RegExp('^\\s*(' + VAR_RE + ')\\s*(\\+=|-=|=)\\s*(.+?)\\s*$'));
    const lv = m && litVal(m[3]);
    out.push(m && lv != null ? { v: normVar(m[1]), op: m[2], val: lv } : { expr: p.trim() });
  }
  return out;
}
// altes Listen-Format (Gespräche mit Antworten) → Ablaufplan
function dialogsToGraph(list) {
  const nodes = [{ id: 'start', type: 'start', x: 40, y: 60, cases: [] }], links = [];
  const start = nodes[0];
  const link = (from, port, to) => { if (!links.some(l => l.from === from && l.port === port)) links.push({ from, port, to }); };
  let y = 40;
  for (const d of list || []) {
    const say = { id: gid(), type: 'say', x: 340, y, lines: d.lines || [], audio: d.audio };
    nodes.push(say);
    const cond = parseCond(d.cond);
    if (cond.length) { const c = { id: gid(), cond }; start.cases.push(c); link('start', 'case:' + c.id, say.id); }
    else link('start', 'else', say.id);
    let last = say, x = 620;
    if (d.effect && d.effect.trim()) { const s = { id: gid(), type: 'set', x, y, actions: parseActions(d.effect) }; nodes.push(s); link(last.id, 'out', s.id); last = s; x += 280; }
    const answers = d.answers || [];
    if (answers.length) {
      const ch = { id: gid(), type: 'choice', x, y, options: [] };
      nodes.push(ch); link(last.id, 'out', ch.id);
      answers.forEach((a, j) => {
        const op = { id: gid(), text: a.text || '', cond: parseCond(a.cond) };
        ch.options.push(op);
        let from = ch.id, port = 'opt:' + op.id, ax = x + 290;
        const ay = y + j * 150;
        if (a.effect && a.effect.trim()) { const s = { id: gid(), type: 'set', x: ax, y: ay, actions: parseActions(a.effect) }; nodes.push(s); link(from, port, s.id); from = s.id; port = 'out'; ax += 280; }
        if ((a.reply || []).some(l => String(l).trim())) { const r = { id: gid(), type: 'say', x: ax, y: ay, lines: a.reply, audio: a.replyAudio }; nodes.push(r); link(from, port, r.id); from = r.id; port = 'out'; }
        if (a.next) link(from, port, 'start');
      });
      y += Math.max(1, answers.length) * 150 + 40;
    } else y += 190;
  }
  return { nodes, links, view: { x: 30, y: 20, z: 0.85 } };
}

/* ------------------------------------------------------------ Auswerten */
// Zufall: Gewichte (z. B. 20 / 20 / 60) → ein Ausgang
const randSum = n => (n.ways || []).reduce((a, w) => a + Math.max(0, +w.w || 0), 0) || 1;
function randomRoute(g, n) {
  let r = Math.random() * randSum(n);
  for (const w of n.ways) { r -= Math.max(0, +w.w || 0); if (r < 0) return gLink(g, n.id, 'way:' + w.id); }
  return n.ways.length ? gLink(g, n.id, 'way:' + n.ways[n.ways.length - 1].id) : null;
}
const gNode = (g, id) => g.nodes.find(n => n.id === id);
const gLink = (g, from, port) => { const l = g.links.find(l => l.from === from && l.port === port); return l ? l.to : null; };
function litOf(v) { v = String(v ?? '').trim(); if (v === '') return '0'; return isNum(v) ? v : JSON.stringify(v); }
function condExpr(list) { return (list || []).map(c => (c.expr != null ? '(' + c.expr + ')' : `${c.v} ${c.op} ${litOf(c.val)}`)).join(' && '); }
const condOk = (o, list) => evalCond(o, condExpr(list));
function runActions(o, list) { for (const a of list || []) applyEffects(o, a.expr != null ? a.expr : `${a.v} ${a.op} ${litOf(a.val)}`); }
function routeSwitch(o, g, n) {
  if (!n) return null;
  for (const c of n.cases || []) if (condOk(o, c.cond)) return gLink(g, n.id, 'case:' + c.id);
  return gLink(g, n.id, 'else');
}
function signGraph(o) {
  return { nodes: [{ id: 'start', type: 'start', cases: [] }, { id: 's', type: 'say', lines: o.lines || [] }], links: [{ from: 'start', port: 'else', to: 's' }] };
}

/* --------------------------------------------------------------- Texte */
function varLabel(v) {
  if (!v) return '?';
  if (v[0] === '#') { const k = v.slice(1); return (ITEMS[k] ? ITEMS[k].name : k) + ' (Inventar)'; }
  if (v[0] === '@') { const q = allQuestNodes().find(x => x.n.id === v.slice(1)); return (q ? questLabel(q.n, q.o) : v) + ' (Quest)'; }
  return v;
}
function condText(list) {
  if (!list || !list.length) return '';
  return list.map(c => (c.expr != null ? c.expr : `${varLabel(c.v)} ${OP_SYM[c.op] || c.op} ${c.val}`)).join(' und ');
}
function actionText(a) {
  if (a.expr != null) return a.expr;
  return a.op === '=' ? `${varLabel(a.v)} = ${a.val}` : `${varLabel(a.v)} ${a.op === '+=' ? '+' : '−'} ${a.val}`;
}

/* ---------------------------------------------------------- Variablen */
function usedVarNames(t, out) {
  for (const n of (t && t.nodes) || []) {
    for (const c of n.cases || []) for (const x of c.cond || []) out.push(x.v || '', ...(x.expr || '').match(/[$#@]?[A-Za-zÄÖÜäöüß_][\wÄÖÜäöüß]*/g) || []);
    for (const op of n.options || []) for (const x of op.cond || []) out.push(x.v || '', ...(x.expr || '').match(/[$#@]?[A-Za-zÄÖÜäöüß_][\wÄÖÜäöüß]*/g) || []);
    for (const a of n.actions || []) out.push(a.v || '', ...(a.expr || '').match(/[$#@]?[A-Za-zÄÖÜäöüß_][\wÄÖÜäöüß]*/g) || []);
  }
  return out;
}
const KEYWORDS = new Set(['und', 'oder', 'nicht', 'and', 'or', 'not', 'wahr', 'falsch', 'true', 'false']);
function localVars(o) {
  const s = new Set((o.vars || []).map(v => v.name.trim().toLowerCase()).filter(Boolean));
  for (const n of usedVarNames(o.talk, [])) if (n && n[0] !== '$' && n[0] !== '#' && n[0] !== '@' && !KEYWORDS.has(n.toLowerCase())) s.add(n.toLowerCase());
  return [...s].sort();
}
function globalVars() {
  const s = new Set(world.globals || []);
  for (const m of Object.values(world.maps)) for (const o of m.objects) {
    if (o.talk) for (const n of usedVarNames(o.talk, [])) if (n[0] === '$') s.add(n.toLowerCase());
    for (const v of o.vars || []) if (v.name.trim()[0] === '$') s.add(v.name.trim().toLowerCase());
  }
  for (const k in rt.global) s.add(k);
  return [...s].sort();
}
function newVarPrompt(o) {
  const raw = prompt('Name der neuen Variable:\n\n• nur für diese Person: z. B. zustand\n• gemeinsam für alle Personen: mit $ davor, z. B. $gold');
  if (!raw) return null;
  let n = raw.trim().toLowerCase().replace(/\s+/g, '_').replace(/[^\w$äöüß]/g, '');
  if (!n || n === '$') return null;
  if (n[0] === '$') { world.globals = world.globals || []; if (!world.globals.includes(n)) world.globals.push(n); return n; }
  if (!/^[a-zäöüß_]/.test(n)) n = 'v_' + n;
  if (!o.vars.some(v => v.name.toLowerCase() === n)) o.vars.push({ name: n, value: '0' });
  return n;
}
function varSelect(o, value, onChange) {
  const s = el('select', { class: 'vsel' });
  const all = new Set();
  const group = (label, items) => {
    if (!items.length) return;
    const g = document.createElement('optgroup'); g.label = label;
    for (const [v, t] of items) { g.append(el('option', { value: v, text: t })); all.add(v); }
    s.append(g);
  };
  group('Diese Person', localVars(o).map(n => [n, n]));
  group('Gemeinsam für alle ($)', globalVars().map(n => [n, n]));
  group('Inventar der Spielfigur', Object.keys(ITEMS).map(k => ['#' + k, ITEMS[k].name + ' (Anzahl)']));
  group('Quests (0 = nicht begonnen · 1 = aktiv · 2 = erledigt)', allQuestNodes().map(({ n, o }) => ['@' + n.id, questLabel(n, o) + ' (Quest)']));
  if (value && !all.has(value)) s.prepend(el('option', { value, text: value }));
  s.append(el('option', { value: '__new', text: '＋ Neue Variable …' }));
  s.value = value || '';
  s.addEventListener('change', () => {
    if (s.value === '__new') {
      pushUndo();
      const n = newVarPrompt(o);
      if (n) { onChange(n); renderInspector(); } else s.value = value || '';
    } else { pushUndo(); onChange(s.value); }
  });
  return s;
}
function opSelect(ops, value, onChange) {
  const s = el('select', { class: 'osel', onchange: e => { pushUndo(); onChange(e.target.value); } }, ops.map(([v, t]) => el('option', { value: v, text: t })));
  s.value = value;
  return s;
}
function defaultVar(o) { return localVars(o)[0] || globalVars()[0] || '#holz'; }

/* ------------------------------------------------------- Editor-Zustand */
let gEd = null;  // { o, g, sel: {node}|{link}, drag, menu }
const talkOpen = () => !!gEd;
function openTalkEditor(o) {
  closeTalkEditor();
  o.talk = normalizeTalk(o.talk);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'glinks'); svg.setAttribute('width', '1'); svg.setAttribute('height', '1');
  const m = el('div', { class: 'modal', id: 'talkModal' },
    el('div', { class: 'card gedit' },
      el('div', { class: 'prog-head' },
        el('b', { text: '💬 Gespräche: ' + (o.name || 'Person') }),
        el('p', { class: 'hint', text: 'Vom Punkt ● rechts an einem Knoten eine Linie zum nächsten Knoten ziehen. Linie im Leeren loslassen = neuen Knoten anlegen. Knoten anklicken zum Bearbeiten (rechts). Entf löscht.' }),
        el('button', { class: 'btn solid', text: '⤢ Alles zeigen', onclick: () => fitView() }),
        el('button', { class: 'btn primary', text: 'Fertig', onclick: closeTalkEditor })),
      el('div', { class: 'gmain' },
        el('div', { class: 'gtools', id: 'gTools' }),
        el('div', { class: 'gcanvas', id: 'gCanvas' }, el('div', { class: 'gworld', id: 'gWorld' }, svg)),
        el('div', { class: 'ginsp', id: 'gInsp' }))));
  document.body.append(m);
  gEd = { o, g: o.talk, sel: null, drag: null };
  buildTalkTools();
  renderGraph();
  if (!o.talk.view.fitted) fitView();
  renderInspector();
  bindGraphEvents();
}
// Ansicht so einstellen, dass alle Knoten sichtbar sind
function fitView() {
  const c = $('gCanvas'), w = $('gWorld'), v = gEd.g.view;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const ne of w.querySelectorAll('.gnode')) {
    const n = gNode(gEd.g, ne.dataset.id);
    x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y);
    x1 = Math.max(x1, n.x + ne.offsetWidth); y1 = Math.max(y1, n.y + ne.offsetHeight);
  }
  if (!isFinite(x0)) return;
  v.z = clamp(Math.min((c.clientWidth - 80) / (x1 - x0), (c.clientHeight - 80) / (y1 - y0)), 0.4, 1);
  v.x = (c.clientWidth - (x1 - x0) * v.z) / 2 - x0 * v.z;
  v.y = Math.max(30, (c.clientHeight - (y1 - y0) * v.z) / 2) - y0 * v.z;
  v.fitted = true;
  applyView(); drawLinks();
}
function closeTalkEditor() {
  hideNodeMenu();
  const m = $('talkModal');
  if (m) m.remove();
  if (gEd) { gEd = null; scheduleSave(); buildPanel(true); }
}

function buildTalkTools() {
  const box = $('gTools');
  box.innerHTML = '';
  box.append(el('div', { class: 'gt-title', text: 'Knoten hinzufügen' }));
  for (const t of ADD_TYPES) {
    const d = NODE_TYPES[t];
    const b = el('button', { class: 'gt-btn', onclick: () => { const v = gEd.g.view, c = $('gCanvas'); addNode(t, (-v.x + c.clientWidth / 2 - 110) / v.z, (-v.y + c.clientHeight / 2 - 40) / v.z); } },
      el('i', { text: d.icon }), d.label);
    b.style.setProperty('--c', d.color);
    box.append(b);
  }
  const o = gEd.o;
  box.append(el('div', { class: 'gt-title', text: 'Variablen dieser Person' }));
  for (const v of o.vars) {
    box.append(el('div', { class: 'gt-var' },
      el('span', { class: 'code', text: v.name }),
      el('span', { text: '= ' }),
      (() => { const i = el('input', { type: 'text', class: 'code', value: v.value, title: 'Startwert' }); bindInput(i, x => { v.value = x; delete rt.npc[o.id]; }); return i; })(),
      miniBtn('✕', 'Variable löschen', () => { pushUndo(); o.vars.splice(o.vars.indexOf(v), 1); delete rt.npc[o.id]; buildTalkTools(); renderInspector(); }, 'x')));
  }
  box.append(el('button', { class: 'add', text: '+ Variable', onclick: () => { pushUndo(); const n = newVarPrompt(o); if (n) { buildTalkTools(); renderInspector(); } } }));
  const gl = globalVars();
  box.append(el('div', { class: 'gt-title', text: 'Gemeinsame Variablen' }),
    el('p', { class: 'hint', text: gl.length ? gl.join(', ') : 'noch keine' }));
}

/* ------------------------------------------------------------- Zeichnen */
function nodeOutputs(n) {
  if (n.type === 'start' || n.type === 'branch') {
    const outs = n.cases.map((c, i) => ['case:' + c.id, 'wenn ' + (condText(c.cond) || 'immer'), 'case']);
    outs.push(['else', n.cases.length ? 'sonst' : 'immer', 'else']);
    return outs;
  }
  if (n.type === 'random') { const sum = randSum(n); return n.ways.map((w, i) => ['way:' + w.id, `Weg ${i + 1} · ${Math.round(100 * (+w.w || 0) / sum)} %`, 'way']); }
  if (n.type === 'choice') return n.options.map(op => ['opt:' + op.id, (op.text || '(ohne Text)') + (op.cond && op.cond.length ? '  · nur wenn ' + condText(op.cond) : ''), 'opt', op]);
  if (n.type === 'quest') return [['out', 'wenn alles erledigt ✔', 'out']];
  if (n.type === 'trade') return [['out', 'fertig', 'out']];
  if (n.type === 'end') return [];
  return [['out', 'weiter', 'out']];
}
// unbekannte Knotentypen (z. B. aus älteren Versionen) nicht abstürzen lassen
const nodeType = n => NODE_TYPES[n.type] || { label: 'Unbekannter Knoten (' + (n.type || '?') + ')', color: '#9aa0a6', icon: '?' };
function nodeEl(n) {
  const t = nodeType(n), sel = gEd.sel && gEd.sel.node === n.id;
  const d = el('div', { class: 'gnode' + (sel ? ' sel' : '') + ' t-' + n.type });
  d.dataset.id = n.id;
  d.style.left = n.x + 'px'; d.style.top = n.y + 'px';
  d.style.setProperty('--c', t.color);
  const inline = gEd.inline === n.id;
  const head = el('div', { class: 'ghead' }, el('span', { text: t.icon + '  ' + t.label }),
    n.type === 'start' || n.type === 'idle' ? null : el('span', { class: 'gpen' + (inline ? ' on' : ''), text: '✎', title: 'Direkt bearbeiten (Doppelklick)' }));
  if (n.type !== 'start' && n.type !== 'idle') { const pin = el('span', { class: 'port in' }); pin.dataset.node = n.id; head.prepend(pin); }
  d.append(head);
  const body = el('div', { class: 'gbody' });
  if (gEd.idleBad && gEd.idleBad.has(n.id)) body.append(el('div', { class: 'gwarn', title: 'Bei „Wenn untätig“ (Sprechblase) gibt es keine Antworten, Quests oder Gespräche – der Ablauf hört hier auf. Beim Ansprechen funktioniert der Knoten normal.', text: '⚠ läuft nicht bei „Wenn untätig“' }));
  if (n.type === 'say' && inline) {
    const ta = el('textarea', { class: 'ginline', rows: Math.max(2, n.lines.length + 1), value: n.lines.join('\n'), placeholder: 'Jede Zeile eine Sprechblase' });
    bindInput(ta, v => { n.lines = v.split('\n'); ta.rows = Math.max(2, n.lines.length + 1); drawLinks(); });
    body.append(ta);
  } else if (n.type === 'say') {
    const ls = cleanLines(n.lines);
    body.append(el('div', { class: 'gtext', text: ls.length ? ls.map(l => '„' + l + '“').join('\n') : '(noch kein Text)' }));
    if (Object.keys(n.audio || {}).length) body.append(el('div', { class: 'gmeta', text: '🎙 ' + Object.keys(n.audio).length + ' Aufnahme(n)' }));
  }
  if (n.type === 'idle') body.append(el('div', { class: 'gmeta', text: 'wenn niemand mit der Person spricht · Text als Sprechblase' }));
  if (n.type === 'wait') body.append(el('div', { class: 'gtext', text: n.min === n.max ? `${n.min} Sekunden` : `${n.min} bis ${n.max} Sekunden` }));
  if (n.type === 'set') body.append(el('div', { class: 'gtext', text: n.actions.length ? n.actions.map(actionText).join('\n') : '(noch nichts)' }));
  if (n.type === 'end') body.append(el('div', { class: 'gmeta', text: 'Gespräch endet hier' }));
  if (n.type === 'leave') body.append(el('div', { class: 'gmeta', text: 'Fenster schliesst · weiter als Sprechblase' }));
  if (n.type === 'emoji') body.append(el('div', { class: 'gemoji', text: n.emoji || '😊' }));
  if (n.type === 'face') body.append(el('div', { class: 'gtext', text: `Gesicht ${n.f || 1} · Auge ${n.e || 1}` }));
  if (n.type === 'walk') body.append(el('div', { class: 'gtext', text: `zu ${n.tx} / ${n.ty}` }), n.busy ? el('div', { class: 'gmeta', text: 'unterwegs nicht ansprechbar' }) : '');
  if (n.type === 'obj') body.append(el('div', { class: 'gtext', text: `${n.act === 'remove' ? 'lösche' : 'platziere'} ${objKindLabel(n.kind)}\nbei ${n.tx} / ${n.ty}` }));
  if (n.type === 'quest') {
    if (n.name) body.append(el('div', { class: 'gmeta', text: n.name }));
    body.append(el('div', { class: 'gtext', text: '„' + (n.text || 'Kannst du mir das bringen?') + '“' }));
    if (questRows(n.items).length || !questTasks(n).length) body.append(el('div', { class: 'gmeta', text: 'möchte: ' + (questItemsText(n.items) || '—') }));
    for (const t of questTasks(n)) body.append(el('div', { class: 'gmeta', text: `☐ ${qNum(t.n)}× ${questTaskText(t)}` }));
    if (questRows(n.reward).length) body.append(el('div', { class: 'gmeta', text: '🎁 ' + questItemsText(n.reward) }));
    body.append(questNodeStatus(n));
  }
  if (n.type === 'trade') {
    body.append(el('div', { class: 'gtext', text: '„' + (n.text || 'Was darf es sein?') + '“' }));
    body.append(el('div', { class: 'gmeta', text: tradeOffers(n).map(tradeOfferText).join('\n') || '(noch keine Angebote)' }));
  }
  if (n.type === 'choice' && !n.options.length) body.append(el('div', { class: 'gmeta', text: '(noch keine Optionen)' }));
  for (const [port, label, kind, op] of nodeOutputs(n)) {
    const p = el('span', { class: 'port out' });
    p.dataset.node = n.id; p.dataset.port = port;
    let lab;
    if (inline && op) {
      lab = el('input', { type: 'text', class: 'ginline-opt', value: op.text, placeholder: 'Antworttext' });
      bindInput(lab, v => { op.text = v; });
    } else lab = el('span', { class: 'glabel', text: label });
    body.append(el('div', { class: 'gout ' + kind }, lab, p));
  }
  if (inline && n.type === 'choice') body.append(el('button', { class: 'ginline-add', text: '+ Antwort', 'data-act': 'addopt' }));
  if (inline) {
    // Bearbeitung endet, sobald der Fokus den Knoten verlässt
    d.addEventListener('focusout', () => setTimeout(() => {
      if (gEd && gEd.inline === n.id && !d.contains(document.activeElement)) { gEd.inline = null; renderGraph(); renderInspector(); }
    }, 0));
  }
  d.append(body);
  return d;
}
function startInline(id) {
  const n = gNode(gEd.g, id);
  if (!n) return;
  gEd.sel = { node: id };
  if (n.type !== 'say' && n.type !== 'choice') {
    // Bedingungen/Änderungen werden rechts per Auswahlfeld bearbeitet
    renderGraph(); renderInspector();
    const f = $('gInsp').querySelector('select, input, textarea');
    if (f) f.focus();
    return;
  }
  gEd.inline = id;
  renderGraph(); renderInspector();
  const f = $('gWorld').querySelector(`.gnode[data-id="${id}"] textarea, .gnode[data-id="${id}"] input`);
  if (f) { f.focus(); if (f.setSelectionRange) f.setSelectionRange(f.value.length, f.value.length); }
}
// Knoten, die von „Wenn untätig“ aus erreicht werden, dort aber nicht laufen (Auswahl, Quest, Beim Ansprechen)
const IDLE_SKIP = { choice: 'Auswahl', quest: 'Quest', trade: 'Handel', start: 'Beim Ansprechen' };
function idleBlocked(g) {
  const seen = new Set(), bad = new Set(), todo = ['idle'];
  while (todo.length) {
    const id = todo.pop();
    if (seen.has(id)) continue;
    seen.add(id);
    const n = gNode(g, id);
    if (!n) continue;
    if (id !== 'idle' && IDLE_SKIP[n.type]) { bad.add(id); continue; }   // hier hört „Wenn untätig“ auf
    for (const l of g.links) if (l.from === id) todo.push(l.to);
  }
  return bad;
}
function renderGraph() {
  const w = $('gWorld');
  if (!w) return;
  gEd.idleBad = idleBlocked(gEd.g);
  w.querySelectorAll('.gnode, .gllabel, .glx, .gend').forEach(x => x.remove());
  for (const n of gEd.g.nodes) w.append(nodeEl(n));
  applyView();
  drawLinks();
}
function applyView() {
  const v = gEd.g.view;
  $('gWorld').style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.z})`;
}
function portPos(elm) {
  const wr = $('gWorld').getBoundingClientRect(), r = elm.getBoundingClientRect(), z = gEd.g.view.z;
  return { x: (r.left + r.width / 2 - wr.left) / z, y: (r.top + r.height / 2 - wr.top) / z };
}
function curve(a, b) {
  const dx = Math.max(50, Math.abs(b.x - a.x) * 0.5);
  return `M${a.x},${a.y} C${a.x + dx},${a.y} ${b.x - dx},${b.y} ${b.x},${b.y}`;
}
function drawLinks() {
  const w = $('gWorld'), svg = w.querySelector('svg');
  svg.innerHTML = '';
  w.querySelectorAll('.gllabel, .glx, .gend').forEach(x => x.remove());
  const NS = 'http://www.w3.org/2000/svg';
  for (const l of gEd.g.links) {
    if (gEd.drag && gEd.drag.kind === 'relink' && gEd.drag.link === l) continue;
    const pe = w.querySelector(`.port.out[data-node="${l.from}"][data-port="${CSS.escape(l.port)}"]`);
    const ie = w.querySelector(`.port.in[data-node="${l.to}"]`);
    if (!pe || !ie) continue;
    const a = portPos(pe), b = portPos(ie), dpath = curve(a, b);
    const sel = gEd.sel && gEd.sel.link === l;
    const from = gNode(gEd.g, l.from);
    const col = sel ? '#e5484d' : nodeType(from).color;
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', dpath); p.setAttribute('class', 'gline'); p.setAttribute('stroke', col);
    const hit = document.createElementNS(NS, 'path');
    hit.setAttribute('d', dpath); hit.setAttribute('class', 'ghit');
    hit.addEventListener('pointerdown', e => { e.stopPropagation(); gEd.sel = { link: l }; renderGraph(); renderInspector(); });
    svg.append(p, hit);
    // Griff am Linienende: ziehen = Linie an einen anderen Knoten hängen
    const grip = el('div', { class: 'gend', title: 'Linienende ziehen zum Umhängen' });
    grip.style.left = (b.x - 11) + 'px'; grip.style.top = b.y + 'px'; grip.style.borderColor = col;
    grip.dataset.li = String(gEd.g.links.indexOf(l));
    w.append(grip);
    if (sel) {
      const dx = Math.max(50, Math.abs(b.x - a.x) * 0.5);
      const mx = (a.x + 3 * (a.x + dx) + 3 * (b.x - dx) + b.x) / 8, my = (a.y + b.y) / 2;
      const x = el('button', { class: 'glx', title: 'Verbindung trennen', text: '✕' });
      x.style.left = mx + 'px'; x.style.top = my + 'px';
      w.append(x);
    }
    // Bedingung als Beschriftung auf der Linie
    if (l.port.startsWith('case:')) {
      const c = from.cases.find(c => 'case:' + c.id === l.port);
      const lab = el('div', { class: 'gllabel', text: 'wenn ' + condText(c.cond) });
      lab.style.left = (a.x + b.x) / 2 + 'px'; lab.style.top = (a.y + b.y) / 2 + 'px';
      lab.style.borderColor = col;
      w.append(lab);
    }
  }
  if (gEd.drag && (gEd.drag.kind === 'link' || gEd.drag.kind === 'relink') && gEd.drag.to) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', curve(gEd.drag.a, gEd.drag.to)); p.setAttribute('class', 'gline temp');
    svg.append(p);
  }
}

/* ---------------------------------------------------------- Bearbeiten */
function addNode(type, x, y, linkFrom) {
  pushUndo();
  const n = { id: gid(), type, x: Math.round(x), y: Math.round(y) };
  if (type === 'say') n.lines = [''];
  if (type === 'choice') n.options = [{ id: gid(), text: 'Ja', cond: [] }, { id: gid(), text: 'Nein', cond: [] }];
  if (type === 'branch') n.cases = [{ id: gid(), cond: [{ v: defaultVar(gEd.o), op: '==', val: '0' }] }];
  if (type === 'set') n.actions = [{ v: defaultVar(gEd.o), op: '=', val: '1' }];
  if (type === 'emoji') n.emoji = '😊';
  if (type === 'face') { n.f = 1; n.e = 1; }
  if (type === 'walk' || type === 'obj') { const o = gEd.o; n.tx = Math.floor(o.x / T); n.ty = Math.floor(o.y / T); }
  if (type === 'walk') n.busy = false;
  if (type === 'obj') { n.act = 'place'; n.kind = 'strauss'; }
  if (type === 'wait') { n.min = 10; n.max = 30; }
  if (type === 'random') n.ways = [{ id: gid(), w: 50 }, { id: gid(), w: 50 }];
  if (type === 'trade') { n.text = 'Was darf es sein?'; n.offers = [{ id: gid(), item: ITEMS.apfel ? 'apfel' : Object.keys(ITEMS)[0], n: 1, pay: ITEMS.gold ? 'gold' : Object.keys(ITEMS)[0], cost: 2 }]; }
  if (type === 'quest') { n.name = ''; n.text = 'Kannst du mir das bringen?'; n.items = [{ item: ITEMS.holz ? 'holz' : Object.keys(ITEMS)[0], n: 3 }]; n.reward = []; n.rewardText = 'Danke! Hier ist deine Belohnung:'; }
  gEd.g.nodes.push(n);
  if (linkFrom) setLink(linkFrom.node, linkFrom.port, n.id, true);
  gEd.sel = { node: n.id };
  renderGraph(); renderInspector(); scheduleSave();
  return n;
}
function setLink(from, port, to, noUndo) {
  if (from === to) return;
  const tn = gNode(gEd.g, to);
  if (tn && tn.type === 'idle') return;   // „Wenn untätig“ ist ein Start – hat keinen Eingang
  if (!noUndo) pushUndo();
  const g = gEd.g;
  g.links = g.links.filter(l => !(l.from === from && l.port === port));   // pro Ausgang nur eine Linie
  g.links.push({ from, port, to });
  scheduleSave();
}
function deleteSelection() {
  const g = gEd.g, s = gEd.sel;
  if (!s) return;
  pushUndo();
  if (s.link) g.links = g.links.filter(l => l !== s.link);
  if (s.node && s.node !== 'start' && s.node !== 'idle') {
    g.nodes = g.nodes.filter(n => n.id !== s.node);
    g.links = g.links.filter(l => l.from !== s.node && l.to !== s.node);
  }
  gEd.sel = null;
  renderGraph(); renderInspector(); scheduleSave();
}
// Ausgänge entfernen → zugehörige Linien mit entfernen
function dropPortLinks(nodeId, port) { gEd.g.links = gEd.g.links.filter(l => !(l.from === nodeId && l.port === port)); }

/* ---------- Rechtsklick-Menü für Knoten ---------- */
function hideNodeMenu() { const m = $('nodeMenu'); if (m) m.remove(); }
function showNodeMenu(x, y, id) {
  hideNodeMenu();
  const m = el('div', { id: 'nodeMenu', class: 'card ctx-menu' },
    el('button', { text: '⧉ Duplizieren', onclick: () => { hideNodeMenu(); duplicateNode(id); } }),
    el('button', { class: 'danger', text: '✕ Löschen', onclick: () => { hideNodeMenu(); gEd.sel = { node: id }; deleteSelection(); } }));
  m.style.left = x + 'px'; m.style.top = y + 'px';
  document.body.append(m);
  const r = m.getBoundingClientRect();
  if (r.right > innerWidth - 8) m.style.left = (innerWidth - r.width - 8) + 'px';
  if (r.bottom > innerHeight - 8) m.style.top = (innerHeight - r.height - 8) + 'px';
}
addEventListener('mousedown', e => { if (!e.target.closest('#nodeMenu')) hideNodeMenu(); }, true);
addEventListener('keydown', e => { if (e.key === 'Escape' && $('nodeMenu')) { hideNodeMenu(); e.stopImmediatePropagation(); } }, true);
// Kopie eines Knotens (ohne Verbindungen) leicht versetzt daneben
function duplicateNode(id) {
  const n = gNode(gEd.g, id);
  if (!n || n.type === 'start' || n.type === 'idle') return;
  pushUndo();
  const c = JSON.parse(JSON.stringify(n));
  c.id = gid(); c.x += 30; c.y += 30;
  for (const cs of c.cases || []) cs.id = gid();
  for (const op of c.options || []) op.id = gid();
  for (const w of c.ways || []) w.id = gid();
  gEd.g.nodes.push(c);
  gEd.sel = { node: c.id };
  renderGraph(); renderInspector(); scheduleSave();
}
function showAddMenu(cx, cy, wx, wy, linkFrom) {
  hideAddMenu();
  const c = $('gCanvas'), r = c.getBoundingClientRect();
  const menu = el('div', { class: 'gmenu', id: 'gMenu' }, el('div', { class: 'gt-title', text: 'Neuer Knoten' }),
    ADD_TYPES.map(t => {
      const b = el('button', { class: 'gt-btn', onclick: () => { hideAddMenu(); addNode(t, wx, wy - 20, linkFrom); } }, el('i', { text: NODE_TYPES[t].icon }), NODE_TYPES[t].label);
      b.style.setProperty('--c', NODE_TYPES[t].color);
      return b;
    }));
  menu.style.left = (cx - r.left) + 'px'; menu.style.top = (cy - r.top) + 'px';
  c.append(menu);
}
function hideAddMenu() { const m = $('gMenu'); if (m) m.remove(); }

function bindGraphEvents() {
  const c = $('gCanvas');
  const toWorld = (cx, cy) => { const r = c.getBoundingClientRect(), v = gEd.g.view; return { x: (cx - r.left - v.x) / v.z, y: (cy - r.top - v.y) / v.z }; };
  c.addEventListener('pointerdown', e => {
    if (e.target.closest('#gMenu')) return;
    hideAddMenu();
    if (e.target.closest('.glx')) { e.preventDefault(); deleteSelection(); return; }
    const grip = e.target.closest('.gend');
    if (grip) {
      const l = gEd.g.links[+grip.dataset.li];
      const pe = $('gWorld').querySelector(`.port.out[data-node="${l.from}"][data-port="${CSS.escape(l.port)}"]`);
      gEd.drag = { kind: 'relink', link: l, node: l.from, port: l.port, a: portPos(pe), to: null };
      c.setPointerCapture(e.pointerId);
      return;
    }
    if (e.target.closest('textarea, input')) return;                    // Text im Knoten bearbeiten
    if (e.target.closest('[data-act="addopt"]')) {
      const n = gNode(gEd.g, e.target.closest('.gnode').dataset.id);
      pushUndo(); n.options.push({ id: gid(), text: '', cond: [] });
      renderGraph(); renderInspector(); scheduleSave();
      const ins = $('gWorld').querySelectorAll(`.gnode[data-id="${n.id}"] .ginline-opt`);
      if (ins.length) ins[ins.length - 1].focus();
      e.preventDefault(); return;
    }
    if (e.target.closest('.gpen')) {
      const id = e.target.closest('.gnode').dataset.id;
      e.preventDefault();
      if (gEd.inline === id) { gEd.inline = null; renderGraph(); renderInspector(); } else startInline(id);
      return;
    }
    const port = e.target.closest('.port.out');
    const node = e.target.closest('.gnode');
    if (port) {
      gEd.drag = { kind: 'link', node: port.dataset.node, port: port.dataset.port, a: portPos(port), to: null };
    } else if (node) {
      const n = gNode(gEd.g, node.dataset.id);
      gEd.sel = { node: n.id };
      gEd.drag = { kind: 'node', n, sx: e.clientX, sy: e.clientY, ox: n.x, oy: n.y, moved: false };
      document.querySelectorAll('.gnode.sel').forEach(x => x.classList.remove('sel'));
      node.classList.add('sel');
      renderInspector();
    } else {
      gEd.drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, ox: gEd.g.view.x, oy: gEd.g.view.y, moved: false };
    }
    c.setPointerCapture(e.pointerId);
  });
  c.addEventListener('pointermove', e => {
    const d = gEd && gEd.drag;
    if (!d) return;
    const z = gEd.g.view.z;
    if (d.kind === 'node') {
      if (!d.moved) { pushUndo(); d.moved = true; }
      d.n.x = Math.round(d.ox + (e.clientX - d.sx) / z); d.n.y = Math.round(d.oy + (e.clientY - d.sy) / z);
      const ne = $('gWorld').querySelector(`.gnode[data-id="${d.n.id}"]`);
      ne.style.left = d.n.x + 'px'; ne.style.top = d.n.y + 'px';
      drawLinks();
    } else if (d.kind === 'pan') {
      d.moved = d.moved || Math.abs(e.clientX - d.sx) + Math.abs(e.clientY - d.sy) > 3;
      gEd.g.view.x = d.ox + e.clientX - d.sx; gEd.g.view.y = d.oy + e.clientY - d.sy;
      applyView();
    } else if (d.kind === 'link' || d.kind === 'relink') {
      d.to = toWorld(e.clientX, e.clientY);
      drawLinks();
    }
  });
  c.addEventListener('pointerup', e => {
    const d = gEd && gEd.drag;
    if (!d) return;
    gEd.drag = null;
    if (d.kind === 'link') {
      const target = document.elementFromPoint(e.clientX, e.clientY);
      const ne = target && target.closest('.gnode');
      if (ne && ne.dataset.id !== d.node) { setLink(d.node, d.port, ne.dataset.id); renderGraph(); renderInspector(); }
      else if (!ne && d.to) { drawLinks(); const w = toWorld(e.clientX, e.clientY); showAddMenu(e.clientX, e.clientY, w.x, w.y, { node: d.node, port: d.port }); }
      else drawLinks();
    } else if (d.kind === 'relink') {
      const target = document.elementFromPoint(e.clientX, e.clientY);
      const ne = target && target.closest('.gnode');
      if (ne && ne.dataset.id !== d.node) {
        if (ne.dataset.id !== d.link.to) { pushUndo(); d.link.to = ne.dataset.id; scheduleSave(); }
        gEd.sel = { link: d.link }; renderGraph(); renderInspector();
      } else if (!ne && d.to) {
        // im Leeren losgelassen: neuen Knoten an dieser Stelle anlegen (ersetzt die Linie)
        drawLinks(); const w = toWorld(e.clientX, e.clientY);
        showAddMenu(e.clientX, e.clientY, w.x, w.y, { node: d.node, port: d.port });
      } else drawLinks();
    } else if (d.kind === 'node') { if (d.moved) scheduleSave(); }
    else if (d.kind === 'pan' && !d.moved) { gEd.sel = null; renderGraph(); renderInspector(); }
    else if (d.kind === 'pan') scheduleSave();
  });
  // Rechtsklick auf einen Knoten: Duplizieren / Löschen
  c.addEventListener('contextmenu', e => {
    e.preventDefault();
    const ne = e.target.closest('.gnode');
    if (!ne || ne.dataset.id === 'start' || ne.dataset.id === 'idle') return;
    showNodeMenu(e.clientX, e.clientY, ne.dataset.id);
  });
  c.addEventListener('dblclick', e => {
    const ne = e.target.closest('.gnode');
    if (ne) { if (!e.target.closest('textarea, input')) startInline(ne.dataset.id); return; }
    const w = toWorld(e.clientX, e.clientY);
    showAddMenu(e.clientX, e.clientY, w.x, w.y, null);
  });
  c.addEventListener('wheel', e => {
    e.preventDefault();
    const v = gEd.g.view, r = c.getBoundingClientRect();
    const before = toWorld(e.clientX, e.clientY);
    v.z = clamp(v.z * Math.exp(-e.deltaY * 0.0012), 0.35, 1.6);
    v.x = e.clientX - r.left - before.x * v.z; v.y = e.clientY - r.top - before.y * v.z;
    applyView(); drawLinks();
  }, { passive: false });
}
addEventListener('keydown', e => {
  if (!gEd) return;
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.key === 'Escape') { if ($('gMenu')) hideAddMenu(); else closeTalkEditor(); }
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelection(); }
});

/* ---------------------------------------------------------- Inspektor */
function condEditor(o, list) {
  const box = el('div', { class: 'cond' });
  const render = () => {
    box.innerHTML = '';
    if (!list.length) box.append(el('div', { class: 'cond-none', text: 'immer (keine Bedingung)' }));
    list.forEach((c, i) => {
      const row = el('div', { class: 'cond-row' });
      if (i > 0) row.append(el('span', { class: 'cond-und', text: 'und' }));
      if (c.expr != null) {
        const inp = el('input', { type: 'text', class: 'code', value: c.expr });
        bindInput(inp, v => { c.expr = v; renderGraph(); }, validCond);
        row.append(inp);
      } else {
        row.append(
          varSelect(o, c.v, v => { c.v = v; renderGraph(); scheduleSave(); }),
          opSelect(CMP_OPS, c.op, v => { c.op = v; renderGraph(); scheduleSave(); }),
          (() => { const inp = el('input', { type: 'text', class: 'val', value: c.val, placeholder: 'Wert' }); bindInput(inp, v => { c.val = v; renderGraph(); }); return inp; })());
      }
      row.append(miniBtn('✕', 'Bedingung entfernen', () => { pushUndo(); list.splice(i, 1); render(); renderGraph(); scheduleSave(); }, 'x'));
      box.append(row);
    });
    box.append(el('button', { class: 'add', text: list.length ? '+ und …' : '+ Bedingung', onclick: () => { pushUndo(); list.push({ v: defaultVar(o), op: '==', val: '0' }); render(); renderGraph(); scheduleSave(); } }));
  };
  render();
  return box;
}
function actionsEditor(o, list) {
  const box = el('div', { class: 'cond' });
  const render = () => {
    box.innerHTML = '';
    list.forEach((a, i) => {
      const row = el('div', { class: 'cond-row' });
      if (a.expr != null) {
        const inp = el('input', { type: 'text', class: 'code', value: a.expr });
        bindInput(inp, v => { a.expr = v; renderGraph(); }, validEffect);
        row.append(inp);
      } else {
        row.append(
          varSelect(o, a.v, v => { a.v = v; renderGraph(); scheduleSave(); }),
          opSelect(SET_OPS, a.op, v => { a.op = v; renderGraph(); scheduleSave(); }),
          (() => { const inp = el('input', { type: 'text', class: 'val', value: a.val, placeholder: 'Wert' }); bindInput(inp, v => { a.val = v; renderGraph(); }); return inp; })());
      }
      row.append(miniBtn('✕', 'entfernen', () => { pushUndo(); list.splice(i, 1); render(); renderGraph(); scheduleSave(); }, 'x'));
      box.append(row);
    });
    box.append(el('button', { class: 'add', text: '+ Änderung', onclick: () => { pushUndo(); list.push({ v: defaultVar(o), op: '=', val: '1' }); render(); renderGraph(); scheduleSave(); } }));
  };
  render();
  return box;
}
// verschieben in einer Liste
const moveIn = (list, i, d) => { const j = i + d; if (j < 0 || j >= list.length) return; pushUndo(); [list[i], list[j]] = [list[j], list[i]]; };

function renderInspector() {
  const box = $('gInsp');
  if (!box || !gEd) return;
  box.innerHTML = '';
  const o = gEd.o, s = gEd.sel;
  if (!s) {
    box.append(el('h4', { text: 'So geht’s' }),
      el('p', { class: 'hint', html: '' }));
    box.lastChild.innerHTML = '<b>⚑ Beim Ansprechen</b> ist der Start. Dort legst du <b>Fälle</b> an, z. B. „wenn zustand = 1“ – jeder Fall bekommt einen eigenen Ausgang.<br>'
      + '<b>☁ Wenn untätig</b> ist der zweite Start: läuft immer wieder, solange niemand mit der Person spricht – Text erscheint als Sprechblase. Mit <b>⏱ Warten</b> (x bis y Sekunden) dazwischen.<br><br>'
      + '<b>💬 Person sagt</b>: Text (jede Zeile eine Sprechblase).<br><b>☰ Auswahl</b>: Antworten der Spielfigur, jede mit eigenem Ausgang.<br>'
      + '<b>⑂ Bedingung</b>: verzweigt mitten im Gespräch.<br><b>🎲 Zufällig</b>: nimmt zufällig einen Weg, z. B. 20 % / 20 % / 60 %.<br><b>✎ Variable ändern</b>: z. B. Gold erhöhen, Gegenstände geben/nehmen.<br>'
      + '<b>❗ Quest</b>: die Person möchte Sachen (z. B. 3 Holz) oder Aufgaben (z. B. eine Katze mit Fisch füttern). Sachen klickt man im Gespräch an, jeder Klick gibt 1 ab. Danach Belohnung abholen, erst dann geht es weiter.<br><br>'
      + 'Ein Ausgang ohne Linie beendet das Gespräch. Eine Linie zurück zum Start lässt die Person weiterreden.';
    return;
  }
  if (s.link) {
    const from = gNode(gEd.g, s.link.from), to = gNode(gEd.g, s.link.to);
    box.append(el('h4', { text: 'Verbindung' }),
      el('p', { class: 'hint', text: `${nodeType(from).label} → ${nodeType(to).label}` }),
      el('button', { class: 'btn solid danger', text: 'Verbindung löschen (Entf)', style: 'width:100%', onclick: deleteSelection }));
    return;
  }
  const n = gNode(gEd.g, s.node);
  if (!n) return;
  const t = nodeType(n);
  const h = el('h4', { text: t.icon + '  ' + t.label });
  h.style.color = t.color;
  box.append(h);
  if (idleBlocked(gEd.g).has(n.id)) box.append(el('p', { class: 'iwarn', text: `⚠ Dieser Knoten hängt an „Wenn untätig“. Dort wird ${IDLE_SKIP[n.type] === 'Beim Ansprechen' ? 'nicht zu „Beim Ansprechen“ gesprungen' : 'keine ' + IDLE_SKIP[n.type] + ' ausgeführt'} – der Untätig-Ablauf hört hier auf und beginnt von vorn. (Beim Ansprechen funktioniert er normal.)` }));
  if (n.type === 'start' || n.type === 'branch') {
    box.append(el('p', { class: 'hint', text: n.type === 'start'
      ? 'Wird beim Ansprechen (E) geprüft – von oben nach unten. Der erste zutreffende Fall gewinnt, sonst geht es bei „sonst“ weiter.'
      : 'Verzweigt das Gespräch. Der erste zutreffende Fall gewinnt, sonst „sonst“.' }));
    n.cases.forEach((c, i) => box.append(el('div', { class: 'ibox' },
      el('div', { class: 'ibox-head' }, el('span', { text: 'Fall ' + (i + 1) }),
        miniBtn('↑', 'nach oben', () => { moveIn(n.cases, i, -1); renderGraph(); renderInspector(); scheduleSave(); }),
        miniBtn('↓', 'nach unten', () => { moveIn(n.cases, i, 1); renderGraph(); renderInspector(); scheduleSave(); }),
        miniBtn('✕', 'Fall löschen', () => { pushUndo(); n.cases.splice(i, 1); dropPortLinks(n.id, 'case:' + c.id); renderGraph(); renderInspector(); scheduleSave(); }, 'x')),
      el('div', { class: 'ilabel', text: 'wenn' }),
      condEditor(o, c.cond))));
    box.append(el('button', { class: 'add', text: '+ Fall', onclick: () => { pushUndo(); n.cases.push({ id: gid(), cond: [{ v: defaultVar(o), op: '==', val: '0' }] }); renderGraph(); renderInspector(); scheduleSave(); } }));
  }
  if (n.type === 'say') {
    const rec = audioEditor(n, 'lines', 'audio');
    box.append(el('div', { class: 'ilabel', text: 'Text – jede Zeile ist eine Sprechblase' }),
      areaIn(n.lines, v => { n.lines = v; rec.refresh(); renderGraph(); }, 5, 'Hallo!'),
      el('p', { class: 'hint', text: 'Werte anzeigen: {zustand}, {$gold}, {#holz}' }),
      rec.el);
  }
  if (n.type === 'choice') {
    box.append(el('p', { class: 'hint', text: 'Antworten der Spielfigur. Jede Antwort hat rechts einen eigenen Ausgang.' }));
    n.options.forEach((op, i) => {
      const txt = el('input', { type: 'text', value: op.text, placeholder: 'Antworttext' });
      bindInput(txt, v => { op.text = v; renderGraph(); });
      box.append(el('div', { class: 'ibox' },
        el('div', { class: 'ibox-head' }, el('span', { text: 'Antwort ' + (i + 1) }),
          miniBtn('↑', 'nach oben', () => { moveIn(n.options, i, -1); renderGraph(); renderInspector(); scheduleSave(); }),
          miniBtn('↓', 'nach unten', () => { moveIn(n.options, i, 1); renderGraph(); renderInspector(); scheduleSave(); }),
          miniBtn('✕', 'Antwort löschen', () => { pushUndo(); n.options.splice(i, 1); dropPortLinks(n.id, 'opt:' + op.id); renderGraph(); renderInspector(); scheduleSave(); }, 'x')),
        txt,
        el('div', { class: 'ilabel', text: 'nur zeigen, wenn' }),
        condEditor(o, op.cond)));
    });
    box.append(el('button', { class: 'add', text: '+ Antwort', onclick: () => { pushUndo(); n.options.push({ id: gid(), text: '', cond: [] }); renderGraph(); renderInspector(); scheduleSave(); } }));
  }
  if (n.type === 'set') {
    box.append(el('p', { class: 'hint', text: 'Ändert Variablen. Mit „Inventar“-Einträgen gibst oder nimmst du der Spielfigur Gegenstände.' }), actionsEditor(o, n.actions));
  }
  if (n.type === 'quest') box.append(questInspector(n, () => renderGraph()));
  if (n.type === 'trade') box.append(tradeInspector(n, () => renderGraph()));
  if (n.type === 'idle') box.append(el('p', { class: 'hint', text: 'Zweiter Start: Läuft immer wieder, solange niemand mit der Person spricht. Texte von „Person sagt“ erscheinen als Sprechblase über dem Kopf (ohne Gesprächsfenster); Aufnahmen hört man in der Nähe. Typisch: Wenn untätig → Warten 10–30 s → Person sagt „So ein schöner Tag heute!“. Am Ende beginnt es wieder von vorn.' }));
  if (n.type === 'random') {
    const sum = randSum(n);
    box.append(el('p', { class: 'hint', text: 'Nimmt zufällig einen der Wege. Die Zahl ist die Gewichtung, z. B. 20 / 20 / 60 – rechts steht, wie viel Prozent das ergibt. Jeder Weg hat rechts am Knoten einen eigenen Ausgang.' }));
    n.ways.forEach((w, i) => {
      const inp = el('input', { type: 'text', class: 'val qnum', value: String(w.w) });
      bindInput(inp, v => { w.w = Math.max(0, +String(v).replace(',', '.') || 0); renderGraph(); const p = $('rw' + w.id); if (p) p.textContent = Math.round(100 * w.w / randSum(n)) + ' %'; });
      box.append(el('div', { class: 'rand-row' },
        el('span', { class: 'rand-lbl', text: 'Weg ' + (i + 1) }), inp,
        el('span', { class: 'rand-pct', id: 'rw' + w.id, text: Math.round(100 * (+w.w || 0) / sum) + ' %' }),
        n.ways.length > 2 ? miniBtn('✕', 'Weg löschen', () => { pushUndo(); n.ways.splice(i, 1); dropPortLinks(n.id, 'way:' + w.id); renderGraph(); renderInspector(); scheduleSave(); }, 'x') : null));
    });
    box.append(el('button', { class: 'add', text: '+ Weg', onclick: () => { pushUndo(); n.ways.push({ id: gid(), w: 20 }); renderGraph(); renderInspector(); scheduleSave(); } }));
  }
  if (n.type === 'wait') {
    const num = (key, label) => {
      const i = el('input', { type: 'text', class: 'val qnum', value: String(n[key]) });
      bindInput(i, v => { n[key] = Math.max(0, Math.round((+v || 0) * 10) / 10); if (key === 'min' && n.max < n.min) n.max = n.min; if (key === 'max' && n.min > n.max) n.min = n.max; renderGraph(); });
      return el('label', { class: 'idle-num' }, label, i);
    };
    box.append(el('p', { class: 'hint', text: 'Wartet eine zufällige Zeit zwischen den beiden Werten (gleiche Zahl = genau so lange), dann geht es weiter.' }),
      el('div', { class: 'idle-row' }, num('min', 'zwischen'), num('max', 'und'), el('span', { text: 'Sekunden' })));
  }
  if (n.type === 'face') {
    const sp = typeof getSprite === 'function' ? getSprite(o.sprite) : null;
    const max = k => (sp && sp.parts ? varCount(sp, k) : 1);
    const num = (key, part, label) => {
      const i = el('input', { type: 'number', class: 'val qnum', min: '1', max: String(max(part)), step: '1', value: String(n[key] || 1) });
      bindInput(i, v => { n[key] = Math.max(1, Math.round(+v || 1)); renderGraph(); });
      return el('label', { class: 'idle-num' }, label, i, el('span', { class: 'hint', text: `(${max(part)} vorhanden)` }));
    };
    box.append(el('p', { class: 'hint', text: 'Wechselt Gesicht und Augen der Person (z. B. verärgert). Die Varianten zeichnet man im Spriteset-Editor (Spriteverfahren 1) bei „Kopf vorne“ und „Auge“. 1 = normal. Gilt, bis ein anderer Gesicht-Block es ändert.' }),
      el('div', { class: 'idle-row' }, num('f', 'headF', 'Gesicht'), num('e', 'eye', 'Auge')));
  }
  if (n.type === 'walk' || n.type === 'obj') {
    const num = (key, label) => {
      const i = el('input', { type: 'number', class: 'val qnum', step: '1', value: String(n[key]) });
      bindInput(i, v => { n[key] = Math.round(+v || 0); renderGraph(); });
      return el('label', { class: 'idle-num' }, label, i);
    };
    const here = el('button', { class: 'btn solid', text: '📍 wo die Spielfigur steht', title: 'X/Y = Kachel, auf der die Spielfigur gerade steht (im Bearbeitungsmodus hinziehen)', onclick: () => {
      pushUndo(); const p = world.player; n.tx = Math.floor(p.x / T); n.ty = Math.floor(p.y / T); scheduleSave(); renderGraph(); renderInspector();
    } });
    if (n.type === 'walk') box.append(el('p', { class: 'hint', text: 'Die Person versucht, zum Punkt (Kachel X / Y) zu gehen. Das Gespräch endet dabei (am besten vorher „Diskussion verlassen“ einfügen). Es geht weiter, sobald sie angekommen ist oder nicht mehr weiterkommt – Texte danach erscheinen als Sprechblase.' }));
    else box.append(el('p', { class: 'hint', text: 'Platziert ein Objekt am Punkt (Kachel X / Y) oder löscht das nächste Objekt dieser Art dort – mit einer kleinen Wolke. Gilt für diesen Spielstand.' }),
      el('div', { class: 'idle-row' },
        (() => { const sel = el('select', {}, el('option', { value: 'place', text: 'platzieren', selected: n.act !== 'remove' }), el('option', { value: 'remove', text: 'löschen', selected: n.act === 'remove' })); sel.addEventListener('change', () => { pushUndo(); n.act = sel.value; scheduleSave(); renderGraph(); }); return sel; })(),
        (() => { const sel = el('select', {}, OBJ_KINDS().map(k => el('option', { value: k, text: objKindLabel(k), selected: n.kind === k }))); sel.addEventListener('change', () => { pushUndo(); n.kind = sel.value; scheduleSave(); renderGraph(); }); return sel; })()));
    box.append(el('div', { class: 'idle-row' }, num('tx', 'X'), num('ty', 'Y')), here);
    if (n.type === 'walk') box.append(el('label', { class: 'rs-check', style: 'margin-top:8px' },
      el('input', { type: 'checkbox', checked: n.busy, onchange: e => { pushUndo(); n.busy = e.target.checked; scheduleSave(); renderGraph(); } }), 'kann während dem Laufen nicht angesprochen werden'));
  }
  if (n.type === 'end') box.append(el('p', { class: 'hint', text: 'Hier endet das Gespräch. (Ein Ausgang ohne Linie beendet es ebenfalls.)' }));
  if (n.type === 'leave') box.append(el('p', { class: 'hint', text: 'Das Gesprächsfenster schliesst, die Spielfigur kann weitergehen. Die Person macht aber weiter: Texte danach erscheinen als Sprechblase, „Gehe zu Punkt“ und „Objekt“ laufen weiter. Gut vor „Gehe zu Punkt“.' }));
  if (n.type === 'emoji') {
    const custom = el('input', { type: 'text', value: n.emoji || '', placeholder: 'eigenes Emoji', style: 'width:100%' });
    bindInput(custom, v => { n.emoji = v.trim(); renderGraph(); });
    box.append(el('p', { class: 'hint', text: 'Erscheint im Spiel über der Person und kurz animiert im Dialogfenster. Danach geht es sofort weiter.' }),
      el('div', { class: 'emoji-grid' }, EMOJIS.map(e => el('button', {
        class: 'emoji-btn' + (n.emoji === e ? ' on' : ''), text: e,
        onclick: () => { pushUndo(); n.emoji = e; scheduleSave(); renderGraph(); renderInspector(); },
      }))),
      el('div', { class: 'ilabel', text: 'oder eigenes' }), custom);
  }
  if (n.type !== 'start' && n.type !== 'idle') box.append(el('button', { class: 'btn solid danger', text: 'Knoten löschen (Entf)', style: 'width:100%;margin-top:12px', onclick: deleteSelection }));
}

/* ------------------------------------------------------- Personen-Panel */
function talkPanel(s) {
  const g = s.talk = normalizeTalk(s.talk);
  const start = gNode(g, 'start');
  const outs = nodeOutputs(start);
  return el('div', {},
    el('p', { class: 'hint', text: 'Gespräche werden als Ablaufplan mit Knoten und Linien gebaut: Start → Bedingung → Text → Auswahl …' }),
    el('button', { class: 'btn primary', text: '💬 Gesprächs-Editor öffnen', style: 'width:100%;margin-bottom:12px', onclick: () => openTalkEditor(s) }),
    el('div', { class: 'sub-title', text: 'Beim Ansprechen' }),
    outs.map(([port, label]) => {
      const to = gNode(g, gLink(g, 'start', port) || '');
      const first = to && to.type === 'say' ? cleanLines(to.lines)[0] : to ? nodeType(to).label : '— (kein Gespräch)';
      return el('div', { class: 'tp-row' }, el('span', { class: 'tp-cond', text: label }), el('span', { class: 'tp-to', text: first || '…' }));
    }),
    el('p', { class: 'hint', text: `${g.nodes.length} Knoten · ${g.links.length} Verbindungen` }));
}

/* ------------------------------------------------------------ Gehen und Objekte (Blöcke „Gehe zu Punkt“, „Objekt“) */
// Objekte, die ein Block platzieren/löschen kann
const OBJ_KIND_LIST = ['strauss', 'flowers', 'tree', 'pine', 'bush', 'rock', 'log', 'pebbles', 'mushroom', 'berrybush', 'hay', 'fence', 'lamp', 'sign', 'workbench', 'campfire', 'table', 'chair', 'barrel', 'chest', 'plant', 'rug'];
const OBJ_KINDS = () => OBJ_KIND_LIST.filter(k => DEFS[k]);
const objKindLabel = k => (DEFS[k] ? DEFS[k].label : k);
const tilePt = n => ({ x: (n.tx + 0.5) * T, y: (n.ty + 0.75) * T });   // tx/ty: x/y sind die Lage im Ablaufplan   // wie beim Platzieren im Editor
function npcGoto(o, n) { const p = tilePt(n); o._goto = { x: p.x, y: p.y, busy: !!n.busy }; o._path = null; }
// gilt für den Spielstand: Platziertes kommt in rt.placed, Gelöschtes in rt.taken (bzw. aus rt.placed)
function runObjNode(o, n) {
  const p = tilePt(n);
  if (n.act === 'remove') {
    let best = null, bd = T * 1.3;
    for (const x of map.objects) {
      if (x.type !== n.kind || isTaken(x)) continue;
      const d = Math.hypot(x.x - p.x, x.y - p.y);
      if (d < bd) { bd = d; best = x; }
    }
    if (!best) return;
    addPuff(best.x, best.y - 10);
    if (best._rt) { rt.placed = rt.placed.filter(e => e.id !== best.id); syncPlaced(); } else rt.taken[best.id] = true;
  } else {
    rt.placed.push({ id: 1000000 + rt.dropId++, map: viewId, type: n.kind, x: p.x, y: p.y });
    syncPlaced();
    addPuff(p.x, p.y - 10);
  }
  if (typeof sfx === 'function') sfx('place');
  saveGameSoon();
}

/* ------------------------------------------------------------ „Wenn untätig“: nebenbei reden (Sprechblase) */
const IDLE_HEAR = 260;   // so nah muss man sein, um die Aufnahme zu hören
const waitTime = n => n.min + Math.random() * Math.max(0, n.max - n.min);
// o._idleRun = { id: nächster Knoten, t: Wartezeit }
function updateIdleTalk(dt) {
  if (mode !== 'play') return;
  for (const o of map.objects) {
    if (o.type !== 'npc' || !o.talk) continue;
    if (dialog && dialog.o === o) { o._say = null; o._sayQ = null; o._idleRun = null; o._goto = null; continue; }   // im Gespräch: von vorn beginnen
    if (o._say) {   // Sprechblase läuft: nächste Zeile oder weiter im Ablauf
      if ((o._say.t -= dt) <= 0) { const q = o._sayQ; o._say = null; if (q && q.length) idleShow(o, q.shift(), q); }
      continue;
    }
    const run = o._idleRun || (o._idleRun = { id: gLink(o.talk, 'idle', 'out'), t: 0 });
    if (o._goto) continue;   // „Gehe zu Punkt“: erst ankommen (oder steckenbleiben)
    if (run.t > 0) { run.t -= dt; continue; }
    idleStep(o, run);
  }
}
// dem Ablauf folgen bis Warten / Text; am Ende wieder bei „Wenn untätig“ beginnen
function idleStep(o, run) {
  const g = o.talk;
  for (let guard = 0; guard < 50; guard++) {
    const n = run.id ? gNode(g, run.id) : null;
    if (!n || ['choice', 'quest', 'trade', 'end', 'start'].includes(n.type)) {   // Ende des Ablaufs
      run.id = gLink(g, 'idle', 'out'); run.t = 1;   // kurze Pause, dann von vorn
      return;
    }
    if (n.type === 'wait') { run.t = waitTime(n); run.id = gLink(g, n.id, 'out'); return; }
    if (n.type === 'walk') { npcGoto(o, n); run.id = gLink(g, n.id, 'out'); return; }
    if (n.type === 'say') {
      run.id = gLink(g, n.id, 'out');
      const e = lineEntries(n.lines, n.audio).map(x => ({ ...x, text: interp(o, x.text) }));
      if (e.length) { idleShow(o, e.shift(), e); return; }
      continue;
    }
    if (n.type === 'set') runActions(o, n.actions);
    else if (n.type === 'emoji') showEmoji(o, n.emoji || '😊');
    else if (n.type === 'face') setFace(o, n);
    else if (n.type === 'obj') runObjNode(o, n);
    if (n.type === 'branch') { run.id = routeSwitch(o, g, n); continue; }
    if (n.type === 'random') { run.id = randomRoute(g, n); continue; }
    run.id = gLink(g, n.id, 'out');
  }
  run.t = 1;
}
function idleShow(o, entry, rest) {
  o._say = { text: entry.text, t: 2.2 + entry.text.length * 0.06 };
  o._sayQ = rest;
  const p = world.player;
  if (entry.audio && !dialog && Math.hypot(p.x - o.x, p.y - o.y) < IDLE_HEAR) playClip(entry.audio);
}
