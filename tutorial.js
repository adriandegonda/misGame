'use strict';
/* =========================================================================
   Tutorial (pro Welt einschaltbar: Welt · Einstellungen)
   - Neue Tutorial-Quest → Fenster mit Anleitung; kurz E = verstanden (minimiert oben rechts)
   - Klick auf die Anzeige oben rechts öffnet das Fenster wieder
   - Erfüllt → Anzeige pulsiert; Klick → Fenster „erfüllt“; E = weiter zur nächsten Quest
   - Kreise oben im Fenster: zu erreichten Schritten zurück- und wieder vorspringen
   Stand im Spielstand: rt.tut = { max: aktuelle Quest, i: angezeigte Quest, open, done (aktuelle erfüllt), fin, p: Fortschritt }
   ========================================================================= */
const TUT_DIRS = [['up', '↑'], ['right', '→'], ['down', '↓'], ['left', '←']];
const TUT_QUESTS = [
  {
    // Quest 0: nur Begrüssung – gilt sofort als erfüllt, startet minimiert (pulsiert)
    id: 'welcome', title: 'Tutorial', auto: true,
    text: 'Hier lernst du Schritt für Schritt, was du alles in der Welt machen kannst.',
  },
  {
    id: 'walk', title: 'Laufe herum',
    text: 'Benutze WASD oder die Pfeiltasten, um in alle Richtungen zu laufen.',
    textTouch: 'Drücke irgendwo auf den Bildschirm und ziehe in die Richtung, in die du laufen willst. Lauf in alle Richtungen.',
    // Balken: jede Richtung trägt bis 2.5 s bei → voll nach ca. 10 s, aber nur, wenn alle vier dabei sind
    textPad: 'Benutze den Stick oder das Steuerkreuz, um in alle Richtungen zu laufen.',
    per: 2.5,
    prog: p => TUT_DIRS.reduce((s, [d]) => s + Math.min(1, (p[d] || 0) / 2.5), 0) / 4,
    dirs: true,
  },
  {
    id: 'sign', title: 'Lies eine Tafel', on: o => o.type === 'sign',
    text: 'Geh zu einer Tafel. Wenn über ihr ein E erscheint, drücke E, um sie zu lesen.',
    textTouch: 'Geh zu einer Tafel. Wenn über ihr ein E erscheint, drücke A, um sie zu lesen.',
  },
  {
    id: 'talk', title: 'Sprich mit einer Figur', on: o => o.type === 'npc',
    text: 'Geh zu einer Person und drücke E. Mit der Leertaste geht das Gespräch weiter.',
    textPad: 'Geh zu einer Person und drücke ✕. Mit ✕ geht das Gespräch weiter.',
    textTouch: 'Geh zu einer Person und drücke A. Mit A geht das Gespräch weiter.',
  },
  {
    id: 'chop', title: 'Fälle einen Baum',
    text: 'Stell dich vor einen Baum und halte E gedrückt, bis er umfällt.',
    textTouch: 'Stell dich vor einen Baum und halte A gedrückt, bis er umfällt.',
  },
  {
    // nur, wenn die Welt den Bearbeitungsmodus erlaubt
    id: 'edit', title: 'Bearbeite eine Person', avail: () => modOn('edit'),
    text: 'Drücke P, um den Bearbeitungsmodus zu öffnen, und klicke dann eine Person an.',
    textTouch: 'Tippe oben links auf „Bearbeiten“, um den Bearbeitungsmodus zu öffnen, und tippe dann eine Person an.',
  },
];
// Quests, die in dieser Welt vorkommen
const tutList = () => TUT_QUESTS.filter(q => !q.avail || q.avail());
const tutProg = (q, p) => (q.prog ? q.prog(p) : p.ok ? 1 : 0);

const tutOn = () => !!(world && world.settings && world.settings.tutorial) && (mode === 'play' || (rt && rt.tut && !rt.tut.fin && (tutList()[rt.tut.max] || {}).id === 'edit'));
function tutState() {
  if (!rt.tut) rt.tut = { max: 0, i: 0, open: false, done: true, fin: false, p: {} };
  const t = rt.tut;
  if (t.max === undefined) t.max = t.i || 0;   // älterer Spielstand
  return t;
}
const tutQuest = () => tutList()[tutState().max] || null;      // die, an der man gerade ist
const tutShown = () => tutList()[tutState().i] || tutQuest();   // die, die im Fenster steht
const tutDoneAt = (s, i) => i < s.max || (i === s.max && s.done);
const tutActive = () => tutOn() && !tutState().fin && !!tutQuest();
// Fenster offen: Spielfigur bleibt stehen
function tutBlocking() { return (tutActive() && tutState().open || tutByeOn()) && !menuOpen; }
// Abschlussmeldung nach dem letzten Schritt (bis sie mit E/OK geschlossen wird)
const tutByeOn = () => tutOn() && !!rt && !!rt.tut && rt.tut.fin && !!rt.tut.bye;
function tutBye() { if (rt && rt.tut) delete rt.tut.bye; saveGameSoon(); tutRender(true); }

// Laufen zählen (aus update(), nur wenn die Figur wirklich laufen darf)
function tutWalk(dt, ix, iy) {
  if (!tutActive()) return;
  const s = tutState(), q = tutQuest();
  if (s.open || s.done || q.id !== 'walk') return;
  if (iy < 0) s.p.up = (s.p.up || 0) + dt;
  if (iy > 0) s.p.down = (s.p.down || 0) + dt;
  if (ix < 0) s.p.left = (s.p.left || 0) + dt;
  if (ix > 0) s.p.right = (s.p.right || 0) + dt;
  if (tutProg(q, s.p) >= 1) { s.done = true; if (typeof sfx === 'function') sfx('craft'); saveGameSoon(); }
}

// Stand für die Einstellungen
function tutStatus() {
  const t = rt && rt.tut;
  if (!t) return 'noch nicht begonnen';
  if (t.fin) return 'beendet';
  return `Schritt ${(t.max ?? t.i) + 1} von ${tutList().length}` + (t.done ? ' (erfüllt)' : '');
}
// Ereignis aus dem Spiel: 'talk' (Tafel/Person angesprochen), 'chop' (Baum gefällt), 'edit' (Bearbeitungsmodus), 'select' (im Editor angeklickt)
function tutEvent(kind, o) {
  if (!tutActive()) return;
  const s = tutState(), q = tutQuest();
  if (s.done || q.id === 'walk') return;
  // P geht auch direkt aus dem Fenster: Fenster zu, damit man klicken kann
  if (kind === 'edit') { if (q.id === 'edit' && s.open) tutClose(); return; }
  if (s.open) return;
  const hit = kind === 'chop' ? q.id === 'chop' : kind === 'select' ? q.id === 'edit' && o && o.type === 'npc' : kind === 'talk' && q.on && q.on(o);
  if (!hit) return;
  s.p.ok = true; s.done = true; s.open = false;
  if (typeof sfx === 'function') sfx('craft');
  saveGameSoon();
}
/* ---------- Bedienung ---------- */
// „Tutorial beenden“: für diesen Spielstand fertig (in den Einstellungen neu startbar)
function tutEnd() { const s = tutState(); s.fin = true; s.open = false; saveGameSoon(); tutRender(true); }
function tutOpen() { const s = tutState(); s.i = s.max; s.open = true; tutRender(true); saveGameSoon(); }
function tutClose() { const s = tutState(); s.open = false; s.i = s.max; saveGameSoon(); tutRender(true); }
// zu einem erreichten Schritt springen (zurück oder wieder vor)
function tutGo(i) { const s = tutState(); if (i < 0 || i > s.max) return; s.i = i; tutRender(true); }
// kurz E im Fenster: erfüllt → nächster Schritt (Fenster bleibt offen) · sonst minimieren
function tutConfirm() {
  const s = tutState();
  if (s.i < s.max) { s.i++; tutRender(true); return; }   // früherer Schritt angeschaut → weiter
  if (s.done) {
    s.max++; s.i = s.max; s.p = {};
    const q = tutQuest();
    if (!q) { s.fin = true; s.open = false; s.bye = true; }
    else { s.done = !!q.auto; s.open = true; }
    saveGameSoon(); tutRender(true);
  } else tutClose();
}
addEventListener('keydown', e => {
  if (!tutBlocking() || e.repeat) return;
  if (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Escape') {
    e.preventDefault(); e.stopImmediatePropagation();
    if (tutByeOn()) { tutBye(); return; }
    if (e.code === 'Escape') tutClose();
    else tutConfirm();
  }
}, true);

/* ---------- Anzeige ---------- */
let tutKey = '';
// Stationen: Linie mit Kreisen – erledigt (gefüllt), aktuell (Ring), offen (leer)
function tutSteps(s) {
  return el('div', { class: 'tut-steps' }, tutList().map((q, i) => {
    const can = i <= s.max;
    return el('button', {
      class: 'tut-step' + (tutDoneAt(s, i) ? ' ok' : '') + (i === s.i ? ' cur' : '') + (can ? ' can' : ''),
      title: q.title, disabled: !can, onclick: () => tutGo(i),
    });
  }));
}
function tutProgEl(q, s, big, full) {
  if (!q.prog) return null;
  const p = full ? Object.fromEntries(TUT_DIRS.map(([d]) => [d, 99])) : s.p;   // erledigter Schritt: voll
  s = { p };
  const f = Math.min(1, tutProg(q, p));
  const bar = el('div', { class: 'tut-bar' }, el('i', { style: `width:${(f * 100).toFixed(1)}%` }));
  if (!q.dirs) return bar;
  return el('div', { class: 'tut-prog' + (big ? ' big' : '') }, bar,
    el('div', { class: 'tut-dirs' }, TUT_DIRS.map(([d, a]) => el('span', { class: (s.p[d] || 0) >= q.per ? 'on' : (s.p[d] || 0) > 0 ? 'half' : '', text: a }))));
}
function tutRender(force) {
  const pop = $('tutPop'), mini = $('tutMini');
  if (tutByeOn() && !menuOpen) {
    mini.classList.add('hidden');
    if (tutKey === 'bye' && !force) return;
    tutKey = 'bye'; pop.classList.remove('hidden'); pop.innerHTML = '';
    pop.append(el('div', { class: 'tut-card card done' },
      el('div', { class: 'tut-tag', text: 'Tutorial' }),
      el('div', { class: 'tut-title', text: 'Tutorial geschafft!' }),
      el('p', { class: 'tut-text', text: 'Probiere jetzt aus, erkunde das Spiel. Viel Spass!' }),
      el('div', { class: 'tut-foot' }, el('span'),
        el('button', { class: 'tut-ok', onclick: tutBye }, el('span', { class: 'ekey', text: 'E' }), el('span', { text: 'OK' })))));
    return;
  }
  const show = tutActive() && !menuOpen;
  if (!show) { pop.classList.add('hidden'); mini.classList.add('hidden'); tutKey = ''; return; }
  const s = tutState(), q = tutQuest(), v = tutShown(), vDone = tutDoneAt(s, s.i);
  // nur neu aufbauen, wenn sich etwas sichtbar ändert
  const key = [s.i, s.max, s.open, s.done, q.dirs ? TUT_DIRS.map(([d]) => Math.min(q.per, s.p[d] || 0).toFixed(1)).join() : Math.round(tutProg(q, s.p) * 100), document.documentElement.classList.contains('touch'), document.documentElement.classList.contains('pad')].join('|');
  if (key === tutKey && !force) return;
  tutKey = key;
  const n = `${s.max + 1}/${tutList().length}`;
  const pad = document.documentElement.classList.contains('pad');
  const touch = document.documentElement.classList.contains('touch') && !pad;
  pop.classList.toggle('hidden', !s.open);
  mini.classList.toggle('hidden', s.open);
  mini.classList.toggle('done', s.done);
  if (s.open) {
    pop.innerHTML = '';
    pop.append(el('div', { class: 'tut-card card' + (vDone ? ' done' : '') },
      el('div', { class: 'tut-tag', text: 'Tutorial' }),
      tutSteps(s),
      el('div', { class: 'tut-title', text: v.title }),
      el('p', { class: 'tut-text', text: touch && v.textTouch ? v.textTouch : pad ? (v.textPad || v.text.replace(/\bE\b/g, '✕')) : v.text }),
      tutProgEl(v, s, true, s.i < s.max),
      vDone && !v.auto ? el('div', { class: 'tut-stamp', text: '✔ Erfüllt' }) : null,
      el('div', { class: 'tut-foot' },
        el('button', { class: 'tut-end', onclick: tutEnd }, 'Tutorial beenden'),
        el('button', { class: 'tut-ok', onclick: tutConfirm }, el('span', { class: 'ekey', text: 'E' }), el('span', { class: vDone ? '' : 'tut-ok-lbl', text: vDone ? 'Weiter' : 'OK' })))));
  } else {
    mini.innerHTML = '';
    mini.append(el('div', { class: 'tut-mtitle' }, el('span', { text: s.done && !q.auto ? '✔' : n }), el('b', { text: q.title })), tutProgEl(q, s, false) || '');
  }
}
function buildTutorial() {
  const mini = el('button', { id: 'tutMini', class: 'card hidden', title: 'Anleitung anzeigen (T)', onclick: tutOpen });
  const pop = el('div', { id: 'tutPop', class: 'hidden' });
  ($('hudRight') || document.body).append(mini); document.body.append(pop);
  (function loop() { try { tutRender(false); } catch (e) { /* Welt lädt */ } requestAnimationFrame(loop); })();
}
buildTutorial();
