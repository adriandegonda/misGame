'use strict';
/* =========================================================================
   Kontroller (Gamepad) und Touch-Steuerung (iPad)
   - Beides erzeugt dieselben Tastendrücke wie die Tastatur (Pfeile, Enter, Esc, Tab, F, Shift).
   - Nur im Spielmodus; der Bearbeitungsmodus bleibt Maus/Tastatur vorbehalten.
   - Kontroller-Belegung (Standard-Layout, z. B. Xbox / PlayStation / Switch Pro):
       Stick / Steuerkreuz = bewegen · A = Aktion / weiter · B = zurück · X = Gegenstand benutzen
       Y = Inventar · LB / RB = Schnellzugriff wechseln · RT = rennen · Start = Pause
   ========================================================================= */
const PAD_KEYS = {
  ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight',
  Enter: 'Enter', Escape: 'Escape', Tab: 'Tab', KeyF: 'f', ShiftLeft: 'Shift',
};
const vDown = new Set();   // virtuell gedrückte Tasten (Kontroller + Touch zusammen)
function vKey(code, down) {
  if (down === vDown.has(code)) return;
  if (down) vDown.add(code); else vDown.delete(code);
  const key = PAD_KEYS[code] || code;
  // Pausenmenü: Richtungen bewegen den Fokus, A/Enter klickt
  if (down && menuOpen) {
    const dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[code];
    if (dir) { menuNav(dir[0], dir[1]); return; }
    if (code === 'Enter') { const a = document.activeElement; if (a && a.closest && a.closest('#menu')) { a.click(); return; } menuNav(0, 1); return; }
  }
  dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key, bubbles: true }));
}
// Fokus im Pausenmenü räumlich verschieben (nächster sichtbarer Knopf in der Richtung)
function menuNav(dx, dy) {
  const card = document.querySelector('#menu .menu-card');
  if (!card) return;
  const els = [...card.querySelectorAll('button, input, a[href], [role="button"]')].filter(e => e.offsetParent && !e.disabled && !e.classList.contains('off'));
  if (!els.length) return;
  const cur = document.activeElement;
  if (!els.includes(cur)) { (els.find(e => e.classList.contains('primary')) || els[0]).focus(); return; }
  const c = cur.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2;
  // hoch/runter: nächste Reihe, darin das Element mit dem kleinsten seitlichen Versatz
  const cand = [];
  for (const e of els) {
    if (e === cur) continue;
    const r = e.getBoundingClientRect(), ex = r.left + r.width / 2, ey = r.top + r.height / 2;
    const ax = (ex - cx) * dx + (ey - cy) * dy;            // Abstand in Richtung
    if (ax > 4) cand.push({ e, ax, off: Math.abs((ex - cx) * dy) + Math.abs((ey - cy) * dx) });
  }
  let best = null, bd = Infinity;
  if (dx) {   // links/rechts: nur in derselben Reihe
    for (const c of cand) if (c.off < 12 && c.ax < bd) { bd = c.ax; best = c.e; }
  } else {
    const near = Math.min(...cand.map(c => c.ax));
    for (const c of cand) if (c.ax <= near + 12 && c.off < bd) { bd = c.off; best = c.e; }
  }
  if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); }
}

/* ---------- Kontroller ---------- */
const PAD_BTN = { 0: 'Enter', 1: 'Escape', 2: 'KeyF', 3: 'Tab', 7: 'ShiftLeft', 9: 'Escape', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' };
const padPrev = {};
let padRepeat = 0;
function padPoll() {
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
  if (!pads.length) return;
  const want = {};
  let any = false;
  for (const gp of pads) {
    gp.buttons.forEach((b, i) => {
      const on = b.pressed || b.value > 0.5;
      if (on) any = true;
      const code = PAD_BTN[i];
      if (code && on) want[code] = true;
      // LB / RB: Schnellzugriff wechseln (nur beim Drücken)
      const k = gp.index + ':' + i;
      if (on && !padPrev[k] && (i === 4 || i === 5) && mode === 'play' && !dialog && !menuOpen && modOn('inv') && typeof selectHot === 'function')
        selectHot((rt.sel + (i === 5 ? 1 : HOTBAR - 1)) % HOTBAR);
      padPrev[k] = on;
    });
    const [x, y] = [gp.axes[0] || 0, gp.axes[1] || 0];
    if (Math.hypot(x, y) > 0.35) {
      any = true;
      if (x < -0.4) want.ArrowLeft = true; if (x > 0.4) want.ArrowRight = true;
      if (y < -0.4) want.ArrowUp = true; if (y > 0.4) want.ArrowDown = true;
    }
  }
  if (any) document.documentElement.classList.add('pad');   // Kontroller benutzt: Touch-Knöpfe ausblenden
  // Bearbeitungsmodus: nur Start/B (Pausenmenü) – sonst nichts
  const allowed = c => mode === 'play' || menuOpen || c === 'Escape';
  for (const c of Object.values(PAD_BTN)) padSet(c, !!want[c] && allowed(c));
  // Richtungen im Menü/Gespräch wiederholen, wenn gehalten
  const dirs = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].filter(c => want[c]);
  if ((menuOpen || dialog) && dirs.length) {
    if (performance.now() > padRepeat) { padRepeat = performance.now() + 220; for (const c of dirs) { vKey(c, false); vKey(c, true); } }
  } else padRepeat = 0;
}
const padHeld = new Set();
function padSet(code, on) {
  if (on === padHeld.has(code)) return;
  if (on) padHeld.add(code); else padHeld.delete(code);
  if (on && (menuOpen || dialog) && code.startsWith('Arrow')) padRepeat = performance.now() + 380;
  if (!touchHeld.has(code)) vKey(code, on);
}
(function padLoop() { try { padPoll(); } catch (e) { /* Kontroller getrennt */ } requestAnimationFrame(padLoop); })();
addEventListener('gamepadconnected', () => document.documentElement.classList.add('pad'));

/* ---------- Touch (iPad, Tablet) ---------- */
const touchHeld = new Set();
function touchSet(code, on) {
  if (on === touchHeld.has(code)) return;
  if (on) touchHeld.add(code); else touchHeld.delete(code);
  if (!padHeld.has(code)) vKey(code, on);
}
function buildTouch() {
  const h = document.documentElement;
  const isTouch = () => matchMedia('(any-pointer: coarse)').matches || navigator.maxTouchPoints > 1;
  if (isTouch()) h.classList.add('touch');
  addEventListener('touchstart', () => { h.classList.add('touch'); h.classList.remove('pad'); }, { passive: true });

  // Steuerkreuz: entsteht dort, wo man den Bildschirm drückt (sonst ruht es unten links)
  const cross = el('div', { class: 'tc-cross' },
    ...['up', 'right', 'down', 'left'].map(d => el('span', { class: 'tc-arm tc-' + d })), el('span', { class: 'tc-hub' }));
  const R = 78;   // halbe Grösse des Steuerkreuzes
  let crossId = null, ox = 0, oy = 0;
  const place = (x, y) => { ox = x; oy = y; cross.style.left = (x - R) + 'px'; cross.style.top = (y - R) + 'px'; cross.style.bottom = 'auto'; };
  const crossMove = ev => {
    let x = ev.clientX - ox, y = ev.clientY - oy;
    // weit weggezogen: Kreuz folgt dem Finger, damit Richtungswechsel schnell gehen
    const d = Math.hypot(x, y);
    if (d > R) { place(ox + x * (1 - R / d), oy + y * (1 - R / d)); x = ev.clientX - ox; y = ev.clientY - oy; }
    x /= 2 * R; y /= 2 * R;
    const dz = 0.12, on = { ArrowLeft: x < -dz, ArrowRight: x > dz, ArrowUp: y < -dz, ArrowDown: y > dz };
    // fast gerade: nur eine Richtung
    if (Math.abs(x) > Math.abs(y) * 2.2) on.ArrowUp = on.ArrowDown = false;
    if (Math.abs(y) > Math.abs(x) * 2.2) on.ArrowLeft = on.ArrowRight = false;
    for (const c in on) touchSet(c, on[c]);
    for (const d of ['up', 'down', 'left', 'right']) cross.querySelector('.tc-' + d).classList.toggle('on', on['Arrow' + d[0].toUpperCase() + d.slice(1)]);
  };
  const crossEnd = ev => {
    if (ev.pointerId !== crossId) return;
    crossId = null; cross.classList.remove('live'); cross.style.left = cross.style.top = cross.style.bottom = '';
    for (const c of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) touchSet(c, false);
    cross.querySelectorAll('.on').forEach(e => e.classList.remove('on'));
  };
  const crossStart = (ev, center) => {
    if (crossId !== null) return;
    ev.preventDefault();
    crossId = ev.pointerId; try { ev.currentTarget.setPointerCapture(ev.pointerId); } catch (e) { /* ohne Capture */ }
    if (center) place(ev.clientX, ev.clientY);
    else { const r = cross.getBoundingClientRect(); place(r.left + R, r.top + R); }
    cross.classList.add('live');
    crossMove(ev);
  };
  for (const t of [cross, canvas]) {
    t.addEventListener('pointerdown', ev => {
      if (t === canvas && (ev.pointerType === 'mouse' || mode !== 'play' || dialog || invOpen || menuOpen || areaEdit)) return;
      crossStart(ev, t === canvas);
    });
    t.addEventListener('pointermove', ev => { if (ev.pointerId === crossId) crossMove(ev); });
    t.addEventListener('pointerup', crossEnd);
    t.addEventListener('pointercancel', crossEnd);
  }

  const btn = (cls, label, code, title) => {
    const b = el('button', { class: 'tc-btn ' + cls, title, text: label });
    const up = () => { b.classList.remove('on'); touchSet(code, false); };
    b.addEventListener('pointerdown', ev => { ev.preventDefault(); b.setPointerCapture(ev.pointerId); b.classList.add('on'); touchSet(code, true); });
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('contextmenu', ev => ev.preventDefault());
    return b;
  };
  const box = el('div', { id: 'touchCtl' },
    cross,
    el('div', { class: 'tc-pad' },
      btn('tc-b', 'B', 'Escape', 'Zurück'),
      btn('tc-a', 'A', 'Enter', 'Aktion'),
      btn('tc-inv', '', 'Tab', 'Inventar')),
    btn('tc-menu', '', 'Escape', 'Pause'));
  box.querySelector('.tc-inv').innerHTML = '<svg viewBox="0 0 24 24"><rect x="4" y="7" width="16" height="13" rx="3"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M4 12h16"/></svg>';
  box.querySelector('.tc-menu').innerHTML = '<svg viewBox="0 0 24 24"><path d="M9 6v12M15 6v12"/></svg>';
  document.body.append(box);
}
buildTouch();
