'use strict';
/* =========================================================================
   Radio – spielt eigene Lieder (mp3 im Editor hochladen; gespeichert wie die
   Sprachaufnahmen im Browser, beim Export in die Datei eingebettet)
   o.songs = [{ id, name }] (hochgeladen) · [{ src, name }] (Datei beim Spiel, z. B. music/…)
             · [{ syn, name }] (eingebaute Hintergrundmusik, siehe TRACKS in sound.js)
   Die Welt selbst hat keine Hintergrundmusik mehr – die kommt aus dem Radio.
   Aufgestellt: nur in der Nähe zu hören (o.dist = Hörweite in Feldern, o.vol = Lautstärke 0–1)
   o.on = false → läuft beim Spielstart noch nicht
   Spiel: kurz E = an/aus · E lange drücken = aufnehmen (kommt ins Inventar, mit seinen Liedern)
   Im Inventar: in der Schnellleiste gewählt → Vorschau zum Aufstellen (danach zuerst aus)
                im Ausrüstungsplatz → Musik für die ganze Welt (an/aus, nächstes Lied im Inventar)
   Stand: aufgestellt rt.radios[id] = { on, i } · getragen im Gegenstand data.st = { on, i }
   ========================================================================= */
const radioDist = o => clamp(Number(o.dist) || 7, 2, 30);   // Hörweite in Kacheln („nur in der Nähe“)
const radioVol = o => clamp(o.vol ?? 1, 0, 1);               // Lautstärke 0–1 (Editor; beim Aufnehmen übernommen)
// Radio auf Tisch/Theke: steht direkt vor deren Fusspunkt und wird um die Tischhöhe angehoben
const RADIO_STANDS = { table: { w: 28, lift: 20 }, counter: { w: 46, lift: 33 } };
function radioStandAt(o, dy0, dy1) {
  if (!map) return null;
  for (const t of map.objects) {
    const s = RADIO_STANDS[t.type];
    if (s && Math.abs(o.x - t.x) <= s.w && o.y - t.y >= dy0 && o.y - t.y <= dy1) return { t, lift: s.lift };
  }
  return null;
}
const radioLift = o => { const s = radioStandAt(o, -1, 4); return s ? s.lift : 0; };
// Editor: auf einem Tisch abgesetzt → einrasten (zeichnet dann über dem Tisch)
function radioSnap(o) {
  if (!o || o.type !== 'radio') return;
  const s = radioStandAt(o, -32, 8);
  if (s) o.y = s.t.y + 1;
}
const songKey = s => s.id || s.src || 'syn:' + s.syn;
const radioSongs = o => (o.songs || []).filter(s => s && (s.id || s.src || (s.syn && TRACKS[s.syn])));
function radioSt(o) {
  if (o.st) return o.st;   // getragen / im Inventar
  const R = rt.radios || (rt.radios = {});
  return R[o.id] || (R[o.id] = { on: o.on !== false, i: 0 });
}
const radioKey = o => (o.st ? 'eq' : o.id);
const radioOn = o => { const st = o.st || (rt.radios && rt.radios[o.id]); return (st ? st.on : o.on !== false) && radioSongs(o).length > 0; };
const radioSong = o => { const l = radioSongs(o), st = radioSt(o); return l[st.i % l.length] || null; };

DEFS.radio = {
  label: 'Radio',
  collider: o => (radioLift(o) ? null : { c: [o.x, o.y - 4, 9] }),   // auf dem Tisch: der Tisch blockiert
  bounds: o => ({ x: o.x - 16, y: o.y - 36 - radioLift(o), w: 32, h: 40 }),
  draw(c, o) {
    const x = o.x, on = mode === 'play' && radioOn(o), L = radioLift(o);
    const y = o.y - L - (on ? Math.abs(Math.sin(time * 7)) * 0.9 : 0);   // läuft: wippt leicht im Takt
    if (L) shadow(c, o.x, o.y - L, 13, 2.5); else shadow(c, o.x, o.y, 14, 4);
    c.strokeStyle = '#4a5263'; c.lineWidth = 1.5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x + 7, y - 21); c.lineTo(x + 13, y - 33); c.stroke();          // Antenne
    circle(c, x + 13, y - 33, 1.7, '#4a5263');
    c.beginPath(); c.arc(x, y - 21, 8, Math.PI, 0); c.stroke();                           // Griff
    rrect(c, x - 14, y - 22, 28, 20, 4, '#b5543a');                                        // Gehäuse
    rrect(c, x - 14, y - 6, 28, 4, 2, '#8f3f2a');
    rrect(c, x - 11, y - 19, 13, 13, 3, '#3b3530');                                        // Lautsprecher
    c.fillStyle = '#6b6058';
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) c.fillRect(x - 9 + i * 4, y - 17 + j * 4, 1.6, 1.6);
    rrect(c, x + 4, y - 19, 8, 5, 1.5, on ? '#ffe08a' : '#e8dcc0');                         // Skala (leuchtet)
    circle(c, x + 5.5, y - 9, 2, '#e8dcc0');
    circle(c, x + 10.5, y - 9, 2, '#e8dcc0');
  },
};

/* ---------- Bedienung im Spiel ---------- */
// Meldung über dem Radio (getragen: kurz unten eingeblendet)
function radioMsg(o, text) { if (o.st) toast(text, 1200); else o._msg = { text, until: time + 2.5 }; }
function radioToggle(o) {
  const st = radioSt(o), song = radioSong(o);
  if (!song) { radioMsg(o, 'Keine Lieder'); sfx('error'); return; }
  st.on = !st.on;
  radioMsg(o, st.on ? '♪ ' + song.name : '■');
  sfx('place');
  saveGameSoon();
}
// nächstes Lied (lang E oder Lied fertig)
function radioNext(o, auto) {
  const st = radioSt(o), n = radioSongs(o).length;
  if (!n) { if (!auto) { radioMsg(o, 'Keine Lieder'); sfx('error'); } return; }
  st.i = (st.i + 1) % n;
  const pl = radioPlayers.get(radioKey(o));
  if (pl) pl.song = null;   // neu laden (auch bei nur einem Lied: von vorne)
  if (!auto) { st.on = true; radioMsg(o, '♪ ' + radioSong(o).name); sfx('up'); }
  saveGameSoon();
}
// lang E: aufnehmen (ohne Inventar in dieser Welt: nächstes Lied)
function radioHold(o) {
  if (!modOn('inv')) { radioNext(o); return; }
  const st = radioSt(o);
  const stack = { item: 'radio', n: 1, data: { songs: JSON.parse(JSON.stringify(o.songs || [])), st: { on: st.on, i: st.i, vol: radioVol(o) } } };
  if (o.dist) stack.data.dist = o.dist;
  if (!equipOf().radio) {   // noch keins getragen: direkt in die Ausrüstung – das Lied läuft an derselben Stelle weiter
    equipOf().radio = stack;
    const pl = radioPlayers.get(o.id), old = radioPlayers.get('eq');
    if (pl) {
      if (old && old !== pl) { old.a.pause(); if (old.g) old.g.disconnect(); }
      radioPlayers.delete(o.id); radioPlayers.set('eq', pl); pl.o = stack.data;
    }
    invChanged();
  }
  else if (!addStack(stack)) { radioMsg(o, 'Inventar voll'); sfx('error'); return; }
  if (o._rt) rt.placed = rt.placed.filter(e => e.id !== o.id); else rt.taken[o.id] = true;
  delete rt.radios[o.id];
  addPuff(o.x, o.y - radioLift(o));
  itemPop('radio', 1);
  sfx('pickup');
  syncPlaced(); saveGameSoon();
}
// Hinweis über dem Radio: kurz E = an/aus · lang E = aufnehmen
function drawRadioHint(x, y, o, hold) {
  const on = radioOn(o), inv = modOn('inv');
  if (inv || radioSongs(o).length > 1) drawHoldHint(x, y, on ? '■' : '♪', inv ? 'radio' : '»', hold);
  else drawKeyHint(x, y, on ? '■' : '♪', false, 0);
}
// Ausrüstung: getragenes Radio = Musik für die ganze Welt
const equipRadio = () => { const s = rt.equip && rt.equip.radio; return s && s.data ? s.data : null; };
function equipRadioToggle() {
  const d = equipRadio(); if (!d) return;
  if (!d.st) d.st = { on: false, i: 0 };
  unlockAudio(); radioToggle(d); renderInv();
}
function equipRadioNext() {
  const d = equipRadio(); if (!d) return;
  if (!d.st) d.st = { on: false, i: 0 };
  unlockAudio(); radioNext(d); renderInv();
}
// Noten über laufenden Radios + kurz der Name des Lieds
function drawRadioFx(list) {
  for (const o of list) {
    if (o.type !== 'radio') continue;
    if (radioOn(o)) {
      ctx.save();
      ctx.font = '800 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      for (let k = 0; k < 2; k++) {
        const ph = (time * 0.55 + k * 0.5) % 1, nx = o.x - 19 + Math.sin(ph * 6 + k * 2) * 4, ny = o.y - radioLift(o) - 22 - ph * 22;
        ctx.globalAlpha = Math.sin(ph * Math.PI) * 0.85;
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.strokeText(k ? '♫' : '♪', nx, ny);
        ctx.fillStyle = '#3b4a33'; ctx.fillText(k ? '♫' : '♪', nx, ny);
      }
      ctx.restore();
    }
    if (o._msg) {
      if (time > o._msg.until) o._msg = null;
      else { ctx.save(); ctx.globalAlpha = clamp((o._msg.until - time) / 0.4, 0, 1); label(o._msg.text, o.x, o.y - radioLift(o) - 74); ctx.restore(); }
    }
  }
}

/* ---------- Wiedergabe ----------
   Pro Radio ein <audio> (streamt, statt das ganze Lied zu entpacken) über Web Audio,
   damit die Lautstärke auch auf dem iPad geregelt werden kann. */
const radioPlayers = new Map();   // Objekt-ID → { a, g, v, song, loading }
let radioPrev = null;             // Vorhören im Editor: { a, o, id }
function radioPlayer(id) {
  let pl = radioPlayers.get(id);
  if (!pl) {
    const c = buses(), a = new Audio();
    a.preload = 'auto';
    let g = null;
    // direkt geöffnet (file://): Web Audio bliebe bei Dateien stumm → Lautstärke direkt am <audio>
    if (location.protocol === 'file:') a.volume = 0;
    else { g = c.createGain(); g.gain.value = 0; c.createMediaElementSource(a).connect(g); g.connect(busMaster); }
    pl = { a, g, v: 0, song: null, loading: false, o: null };
    a.addEventListener('ended', () => { if (pl.o) radioNext(pl.o, true); });
    radioPlayers.set(id, pl);
  }
  return pl;
}
async function radioLoad(pl, song) {
  const key = songKey(song);
  pl.song = key; pl.loading = true; pl.bad = false;
  const url = song.src || await clipUrl(song.id);
  if (pl.song !== key) return;
  pl.loading = false;
  if (!url) { pl.bad = true; return; }
  pl.a.src = url;
}
// Figur spricht (Sprachaufnahme oder Text mit Sprech-Geräusch): Musik sofort leiser, danach langsam wieder lauter
const DUCK = 0.35, DUCK_HOLD = 700;
let duckUntil = 0;
function updateDuck() {
  const typing = dialog && dialog.lines && dialog.stage !== 'wait' && dialog.chars < (dialog.lines[dialog.i] || '').length;
  if (curSrc || typing) duckUntil = performance.now() + DUCK_HOLD;
  const target = performance.now() < duckUntil ? DUCK : 1;
  musicDuck = target < musicDuck ? target : musicDuck + (target - musicDuck) * 0.12;
}
function radioTick() {
  if (!audioUnlocked || !actx) return;
  updateDuck();
  const want = new Map();
  if (mode === 'play' && world && rt && !document.hidden) {
    const p = world.player;
    for (const [mid, m] of Object.entries(world.maps)) for (const o of m.objects) {
      if (o.type !== 'radio' || isTaken(o) || !radioOn(o)) continue;
      if (mid !== viewId) continue;   // nur in der Nähe: leiser mit dem Abstand
      let v = clamp(1 - (Math.hypot(p.x - o.x, p.y - o.y) - T) / ((radioDist(o) - 1) * T), 0, 1);
      v *= v * radioVol(o);
      if (v > 0.002) want.set(o.id, { o, v });
    }
    const d = equipRadio();   // getragen: überall
    if (d && d.st && radioOn(d)) want.set('eq', { o: d, v: d.st.vol ?? 1 });   // Lautstärke: Regler in der Ausrüstung
  }
  const pr = prefs(), base = pr.music ? 0.9 * pr.musicVol : 0;   // Gerät: Musik an/aus + Regler
  // eingebaute Musik (synthetisch): das lauteste Radio bestimmt Stück und Lautstärke
  let syn = null, synV = 0;
  for (const [id, w] of want) {
    const song = radioSong(w.o);
    if (song.syn) { if (w.v > synV) { syn = song.syn; synV = w.v; } want.delete(id); }
  }
  if (radioPrev && radioPrev.syn) { syn = radioPrev.syn; synV = 1; }
  if (syn) radioSyn = syn;
  radioSynV += ((syn ? synV : 0) - radioSynV) * 0.25;
  if (radioSynV < 0.003 && !syn) { radioSynV = 0; radioSyn = null; }
  for (const [id, w] of want) {
    const pl = radioPlayer(id), song = radioSong(w.o);
    pl.o = w.o;
    if (pl.song !== songKey(song)) radioLoad(pl, song);
    if (!pl.loading && !pl.bad && pl.a.src && pl.a.paused && !pl.req) {
      pl.req = true;
      pl.a.play().then(() => { pl.req = false; }, () => setTimeout(() => { pl.req = false; }, 1000));
    }
  }
  for (const [id, pl] of radioPlayers) {
    const w = want.get(id), target = w ? w.v * base * musicDuck : 0;
    pl.v += (target - pl.v) * (target < pl.v * 0.8 ? 0.7 : 0.25);   // leiser werden: schnell
    if (!w && pl.v < 0.003) { pl.v = 0; if (!pl.a.paused) pl.a.pause(); }
    if (pl.g) pl.g.gain.value = pl.v; else pl.a.volume = clamp(pl.v, 0, 1);
  }
  applyVolumes();
  if (radioPrev && (mode !== 'edit' || selected !== radioPrev.o)) radioPreview(null);
}
setInterval(radioTick, 60);

/* ---------- Editor ---------- */
function radioPreview(o, song) {
  if (radioPrev) { radioPrev.a.pause(); radioPrev = null; }
  if (!o || !song) return;
  const a = new Audio();
  radioPrev = { a, o, id: songKey(song), syn: song.syn || null };
  if (song.syn) { unlockAudio(); return; }
  (song.src ? Promise.resolve(song.src) : clipUrl(song.id)).then(url => {
    if (!radioPrev || radioPrev.a !== a) return;
    if (!url) { toast('Lied nicht gefunden', 1000); radioPrev = null; return; }
    a.src = url; a.play().catch(() => {});
  });
  a.addEventListener('ended', () => { if (radioPrev && radioPrev.a === a) { radioPrev = null; buildPanel(true); } });
}
async function radioAddFiles(o, files) {
  const add = [];
  for (const f of files) {
    const id = newClipId();
    try { await AudioStore.put(id, f); } catch (e) { alert('Lied konnte nicht gespeichert werden: ' + e.message); continue; }
    add.push({ id, name: f.name.replace(/\.[^.]+$/, '') });
  }
  if (!add.length) return;
  pushUndo();
  o.songs = [...(o.songs || []), ...add];
  scheduleSave(); buildPanel(true);
  toast(add.length > 1 ? `${add.length} Lieder hinzugefügt` : 'Lied hinzugefügt', 900);
}
function radioEditor(o) {
  const songs = o.songs || [];
  const file = el('input', { type: 'file', accept: 'audio/*,.mp3', multiple: true, class: 'hidden', onchange: e => { radioAddFiles(o, [...e.target.files]); e.target.value = ''; } });
  const rows = songs.map((s, i) => {
    const playing = radioPrev && radioPrev.o === o && radioPrev.id === songKey(s);
    return el('div', { class: 'radio-song' },
      el('span', { class: 'radio-n', text: i + 1 + '.' }),
      textIn(s.name, v => { s.name = v.trim() || 'Lied'; }),
      miniBtn(playing ? '■' : '▶', playing ? 'Stopp' : 'Anhören', () => { radioPreview(playing ? null : o, s); buildPanel(true); }, 'has'),
      i > 0 ? miniBtn('↑', 'Nach oben', structural(() => { songs.splice(i - 1, 0, songs.splice(i, 1)[0]); })) : el('span', { class: 'radio-sp' }),
      miniBtn('✕', 'Lied entfernen', structural(() => { songs.splice(i, 1); }), 'x'));
  });
  // eingebaute Hintergrundmusik als „Lied“
  const synAdd = el('select', {
    onchange: e => { const k = e.target.value; if (!k) return; pushUndo(); o.songs = [...songs, { syn: k, name: TRACKS[k].name }]; scheduleSave(); buildPanel(true); },
  }, el('option', { value: '', text: '＋ Hintergrundmusik …' }),
    Object.entries(TRACKS).filter(([k]) => k !== 'aus').map(([k, t]) => el('option', { value: k, text: t.name })));
  // Hörweite
  const distLbl = el('b', { text: radioDist(o) + ' Felder' });
  const dist = el('input', { type: 'range', min: '2', max: '30', step: '1', value: String(radioDist(o)) });
  dist.addEventListener('pointerdown', () => pushUndo());
  dist.addEventListener('input', () => { o.dist = +dist.value; distLbl.textContent = dist.value + ' Felder'; scheduleSave(); });
  const distF = el('label', { class: 'f' }, 'Hörweite ', distLbl, dist);
  // Lautstärke (geht beim Aufnehmen mit in den Gegenstand)
  const volLbl = el('b', { text: Math.round(radioVol(o) * 100) + ' %' });
  const vol = el('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(radioVol(o)) });
  vol.addEventListener('pointerdown', () => pushUndo());
  vol.addEventListener('input', () => { o.vol = +vol.value; volLbl.textContent = Math.round(o.vol * 100) + ' %'; scheduleSave(); });
  const volF = el('label', { class: 'f' }, 'Lautstärke ', volLbl, vol);
  return el('div', {},
    el('div', { class: 'sec-title', text: '♪ Lieder' }),
    rows.length ? el('div', { class: 'radio-list' }, rows) : el('p', { class: 'hint', text: 'Noch keine Lieder.' }),
    file,
    el('div', { class: 'row' },
      el('button', { class: 'btn solid', text: '＋ mp3', title: 'Lieder hinzufügen (mp3)', onclick: () => file.click() }),
      synAdd),
    distF,
    volF,
    checkIn('läuft beim Spielstart', o.on !== false, v => { o.on = v; }),
    el('p', { class: 'hint', text: 'Im Spiel: E = an/aus · E lange drücken = aufnehmen. Im Ausrüstungsplatz getragen, läuft es überall.' }));
}
