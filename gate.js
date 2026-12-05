'use strict';
/* =========================================================================
   Zauntor – passt in eine Zaunreihe (waagrecht, eine Kachel breit)
   o.open = offen beim Spielstart · o.code = Zahlencode zum Öffnen (leer = ohne Code)
   Spiel: E = öffnen (mit Code: Eingabefeld) / schliessen · Stand: rt.gates[id] = offen?
   ========================================================================= */
function gateOpen(o) {
  if (mode === 'play' && rt && rt.gates && rt.gates[o.id] !== undefined) return rt.gates[o.id];
  return !!o.open;
}
function gateSet(o, open) {
  (rt.gates = rt.gates || {})[o.id] = open;
  sfx('door');
  saveGameSoon();
}
DEFS.gate = {
  label: 'Zauntor',
  collider: o => (gateOpen(o) ? null : { r: [o.x - 24, o.y - 5, 48, 8] }),
  bounds: o => ({ x: o.x - 28, y: o.y - 27, w: 56, h: 32 }),
  draw(c, o) {
    const x = o.x, y = o.y, cap = '#c49a6c';
    const post = (px, py) => { rrect(c, px - 3.5, py - 25, 7, 26, 2, WOOD); rrect(c, px - 3.5, py - 25, 7, 4, 2, cap); };
    c.fillStyle = 'rgba(40,60,30,0.16)'; c.fillRect(x - 24, y - 2, 48, 5);
    if (gateOpen(o)) {
      // aufgeschwungen: Flügel steht nach hinten (oben) am linken Pfosten
      rrect(c, x - 23, y - 40, 5, 38, 2, WOOD_D);
      rrect(c, x - 22, y - 38, 3, 4, 1, cap);
    } else {
      for (const by of [-19, -11]) rrect(c, x - 21, y + by, 42, 4, 1.5, WOOD_D);
      for (const bx of [-12, 0, 12]) rrect(c, x + bx - 1.5, y - 21, 3, 15, 1, WOOD_D);
      c.strokeStyle = WOOD_D; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x - 20, y - 6); c.lineTo(x + 20, y - 19); c.stroke();
      if (o.code) { rrect(c, x - 4, y - 18, 8, 8, 2, '#d6b45a'); c.fillStyle = '#6b4a2d'; c.fillRect(x - 0.8, y - 15.5, 1.6, 3.5); }   // Schloss
    }
    post(x - 24, y); post(x + 24, y);
  },
};

/* ---------- Spiel: E beim Tor ---------- */
function gateUse(o) {
  if (gateOpen(o)) { gateSet(o, false); return; }
  if (!o.code) { gateSet(o, true); return; }
  openCodePad(o);
}
// Code-Eingabe: Ziffernfeld (Tastatur, Maus, Touch); Enter = prüfen, Esc = abbrechen
let codeClose = null;
function openCodePad(o) {
  if (codeClose) codeClose();
  const len = String(o.code).length;
  const inp = el('input', { class: 'code-in', type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: String(len), placeholder: '•'.repeat(len) });
  const card = el('div', { class: 'card code-card' });
  const close = () => { m.remove(); codeClose = null; };
  const check = () => {
    if (inp.value === String(o.code)) { close(); gateSet(o, true); addPuff(o.x, o.y - 10); return; }
    sfx('error'); inp.value = '';
    card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
    inp.focus();
  };
  const digit = d => { if (inp.value.length < len) inp.value += d; if (inp.value.length === len) setTimeout(check, 120); inp.focus(); };
  inp.addEventListener('input', () => { inp.value = inp.value.replace(/\D/g, '').slice(0, len); if (inp.value.length === len) setTimeout(check, 120); });
  inp.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') check();
    if (e.key === 'Escape') close();
  });
  const keysEl = el('div', { class: 'code-keys' },
    [1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => el('button', { class: 'btn solid', text: String(d), onclick: () => digit(d) })),
    el('button', { class: 'btn solid', text: '⌫', onclick: () => { inp.value = inp.value.slice(0, -1); inp.focus(); } }),
    el('button', { class: 'btn solid', text: '0', onclick: () => digit(0) }),
    el('button', { class: 'btn solid', text: '✕', title: 'Abbrechen (Esc)', onclick: close }));
  card.append(el('div', { class: 'code-title', text: '🔒 Code' }), inp, keysEl);
  const m = el('div', { class: 'modal', onmousedown: e => { if (e.target === m) close(); } }, card);
  document.body.append(m);
  codeClose = close;
  setTimeout(() => inp.focus(), 0);
}

/* ---------- Editor ---------- */
function gateEditor(o) {
  return el('div', {},
    checkIn('offen beim Spielstart', !!o.open, v => { o.open = v; }),
    field('Code zum Öffnen', textIn(o.code || '', v => { o.code = v.replace(/\D/g, '') || undefined; }, { ph: 'leer = ohne Code', validate: v => (/^\d*$/.test(v) ? '' : 'Nur Ziffern') })),
    el('p', { class: 'hint', text: 'Im Spiel mit E öffnen und schliessen. Mit Code muss man ihn zuerst eingeben.' }));
}
