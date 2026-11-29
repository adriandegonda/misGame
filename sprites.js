'use strict';
/* =========================================================================
   Eigene Figuren (Sprites)
   - Vektor-Editor: Rechteck, Ellipse, Linie, Vieleck, Freihand, Bilder
   - Bilder laden, weissen Hintergrund entfernen
   - Animationen "Stehen" / "Laufen" aus einzelnen Bildern, mit Vorschau
   Sprite: { id, name, w, h, fps, flip, anims: { idle: [frame], walk: [frame…] } }
   Frame:  { shapes: [ { id, t, x,y,w,h | pts, closed, fill, stroke, sw, r, src } ] }
   Koordinaten in Sprite-Pixeln (doppelte Auflösung: 96×128 → 48×64 in der Welt).
   ========================================================================= */
const SPR_W = 96, SPR_H = 128, SPR_SCALE = 0.5, SPR_ZOOM = 4;
const ANIMS = { idle: 'Stehen', walk: 'Laufen' };
const sid = () => 's' + Math.random().toString(36).slice(2, 9);
function sprites() { return world.sprites || (world.sprites = {}); }
const getSprite = id => (id && world && world.sprites && world.sprites[id]) || null;

/* -------------------------------------------------------------- Zeichnen */
let sprVersion = 0;                 // bei jeder Änderung hochzählen → Bilder neu rendern
const sprImgs = new Map();
function sprImg(src) {
  let im = sprImgs.get(src);
  if (!im) { im = new Image(); im.onload = () => { sprVersion++; if (spEd) drawSpriteEditor(); }; im.src = src; sprImgs.set(src, im); }
  return im;
}
function drawShape(c, s) {
  c.save();
  c.lineJoin = 'round'; c.lineCap = 'round';
  if (s.t === 'image') {
    const im = sprImg(s.src);
    if (im.complete && im.naturalWidth) c.drawImage(im, s.x, s.y, s.w, s.h);
    c.restore(); return;
  }
  c.beginPath();
  if (s.t === 'rect') c.roundRect(s.x, s.y, s.w, s.h, Math.max(0, Math.min(s.r || 0, Math.abs(s.w) / 2, Math.abs(s.h) / 2)));
  else if (s.t === 'ellipse') c.ellipse(s.x + s.w / 2, s.y + s.h / 2, Math.abs(s.w / 2), Math.abs(s.h / 2), 0, 0, Math.PI * 2);
  else {
    const p = s.pts || [];
    if (!p.length) { c.restore(); return; }
    c.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length; i++) c.lineTo(p[i][0], p[i][1]);
    if (s.closed) c.closePath();
  }
  if (s.fill && (s.t === 'rect' || s.t === 'ellipse' || s.closed)) { c.fillStyle = s.fill; c.fill(); }
  if (s.stroke && s.sw > 0) { c.strokeStyle = s.stroke; c.lineWidth = s.sw; c.stroke(); }
  c.restore();
}
function drawFrame(c, frame) { for (const s of (frame && frame.shapes) || []) drawShape(c, s); }

const frameCache = new Map();
let frameCacheVer = -1;
function frameCanvas(sp, anim, i) {
  if (frameCacheVer !== sprVersion) { frameCache.clear(); frameCacheVer = sprVersion; }
  const key = sp.id + ':' + anim + ':' + i;
  let cv = frameCache.get(key);
  if (!cv) {
    cv = document.createElement('canvas');
    cv.width = sp.w; cv.height = sp.h;
    drawFrame(cv.getContext('2d'), sp.anims[anim][i]);
    frameCache.set(key, cv);
  }
  return cv;
}
// Figur im Spiel mit eigenem Sprite zeichnen (Füsse = Unterkante)
function drawSpriteChar(c, o) {
  const sp = getSprite(o.sprite);
  const walk = !!o._moving && sp.anims.walk.length > 0;
  const list = walk ? sp.anims.walk : sp.anims.idle;
  if (!list.length) return;
  const i = Math.floor((time + (o.id || 0) * 0.37) * (sp.fps || 6)) % list.length;
  const fc = frameCanvas(sp, walk ? 'walk' : 'idle', i);
  const w = sp.w * SPR_SCALE, h = sp.h * SPR_SCALE;
  shadow(c, o.x, o.y, 13, 5);
  const left = sp.flip !== false && o._dir && o._dir.x < -0.3;
  c.save(); c.translate(o.x, o.y); if (left) c.scale(-1, 1);
  c.drawImage(fc, -w / 2, -h, w, h);
  c.restore();
  if (o.type === 'player' && mode === 'play') drawHeld(c, o, o.y - 11);
}

/* -------------------------------------------------------- Neue Figur */
const toHex = col => {
  if (!col) return '#000000';
  if (col[0] === '#') return col.length === 4 ? '#' + [...col.slice(1)].map(x => x + x).join('') : col.slice(0, 7);
  const m = col.match(/\d+/g);
  return m ? '#' + m.slice(0, 3).map(v => (+v).toString(16).padStart(2, '0')).join('') : '#000000';
};
// Startbilder: Vektor-Kopie der gezeichneten Standard-Figur (k = Laufphase 0–4)
function defaultFrame(o, k) {
  const col = toHex(o.color || '#5b8dd9'), hair = toHex(o.hair || '#3b2a20'), skin = toHex(o.skin || '#f2cfae');
  const arm = toHex(shade(col, -0.18)), leg = '#4a4552';
  const dl = k === 1 ? 5 : 0, dr = k === 3 ? 5 : 0, sw = k === 1 ? 4 : k === 3 ? -4 : 0;
  const R = (x, y, w, h, r, fill) => ({ id: sid(), t: 'rect', x, y, w, h, r, fill, stroke: null, sw: 0 });
  const E = (x, y, w, h, fill) => ({ id: sid(), t: 'ellipse', x, y, w, h, fill, stroke: null, sw: 0 });
  const hairPts = [];
  for (let a = Math.PI; a <= Math.PI * 2 + 0.001; a += Math.PI / 12) hairPts.push([48 + Math.cos(a) * 21, 43 + Math.sin(a) * 21]);
  return {
    shapes: [
      R(34, 100 - dl, 12, 24, 6, leg), R(50, 100 - dr, 12, 24, 6, leg),
      R(22, 68 + sw, 10, 24, 5, arm), R(64, 68 - sw, 10, 24, 5, arm),
      R(30, 62, 36, 40, 12, col), R(30, 90, 36, 6, 0, '#3a3a3a'),
      E(28, 26, 40, 40, skin),
      { id: sid(), t: 'path', pts: hairPts, closed: true, fill: hair, stroke: null, sw: 0 },
      E(38, 46, 6, 6, '#2b2b33'), E(52, 46, 6, 6, '#2b2b33'),
    ],
  };
}
function newSprite(name, o) {
  const sp = {
    id: sid(), name: name || 'Figur', w: SPR_W, h: SPR_H, fps: 6, flip: true,
    anims: { idle: [defaultFrame(o || {}, 0)], walk: [1, 2, 3, 4].map(k => defaultFrame(o || {}, k)) },
  };
  sp.anims.walk[0].shapes[5].fill = sp.anims.walk[1].shapes[5].fill;
  sprites()[sp.id] = sp;
  return sp;
}

/* -------------------------------------------------- Hintergrund entfernen */
// weisse Flächen vom Bildrand aus durchsichtig machen (Weiss innerhalb der Figur bleibt)
function removeWhiteBg(src, tol) {
  return new Promise(res => {
    const im = new Image();
    im.onload = () => {
      const W = im.naturalWidth, H = im.naturalHeight;
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const c = cv.getContext('2d'); c.drawImage(im, 0, 0);
      const d = c.getImageData(0, 0, W, H), a = d.data;
      const bg = p => { const i = p * 4; return a[i + 3] > 0 && a[i] >= 255 - tol && a[i + 1] >= 255 - tol && a[i + 2] >= 255 - tol; };
      const seen = new Uint8Array(W * H), stack = [];
      for (let x = 0; x < W; x++) stack.push(x, (H - 1) * W + x);
      for (let y = 0; y < H; y++) stack.push(y * W, y * W + W - 1);
      while (stack.length) {
        const p = stack.pop();
        if (seen[p]) continue;
        seen[p] = 1;
        if (!bg(p) && a[p * 4 + 3] !== 0) continue;
        a[p * 4 + 3] = 0;
        const x = p % W, y = (p / W) | 0;
        if (x > 0) stack.push(p - 1);
        if (x < W - 1) stack.push(p + 1);
        if (y > 0) stack.push(p - W);
        if (y < H - 1) stack.push(p + W);
      }
      c.putImageData(d, 0, 0);
      res(cv.toDataURL('image/png'));
    };
    im.src = src;
  });
}
// Bild aus Datei laden und auf Figurgrösse verkleinern
function loadImageFile(file) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onerror = () => rej(fr.error);
    fr.onload = () => {
      const im = new Image();
      im.onerror = () => rej(new Error('Bild konnte nicht gelesen werden'));
      im.onload = () => {
        const k = Math.min(1, SPR_W / im.naturalWidth, SPR_H / im.naturalHeight);
        const w = Math.max(1, Math.round(im.naturalWidth * k)), h = Math.max(1, Math.round(im.naturalHeight * k));
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        cv.getContext('2d').drawImage(im, 0, 0, w, h);
        res({ src: cv.toDataURL('image/png'), w, h });
      };
      im.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}

/* ---------------------------------------------------------------- Editor */
let spEd = null;   // { sp, anim, fi, tool, sel, drag, poly, hist, fill, stroke, sw, r, onion, tol, raf, prevAnim, onClose }
const spriteOpen = () => !!spEd;
const curFrame = () => spEd.sp.anims[spEd.anim][spEd.fi];
const selShape = () => (spEd.sel && curFrame().shapes.find(s => s.id === spEd.sel)) || null;
function spSnap() {
  spEd.hist.push(JSON.stringify(spEd.sp));
  if (spEd.hist.length > 80) spEd.hist.shift();
}
function spUndo() {
  const h = spEd.hist.pop();
  if (!h) return;
  const d = JSON.parse(h);
  Object.assign(spEd.sp, d);
  spEd.fi = Math.min(spEd.fi, spEd.sp.anims[spEd.anim].length - 1);
  spEd.sel = null;
  spChanged(true);
}
// nach jeder Änderung: neu zeichnen, speichern
function spChanged(full) {
  sprVersion++;
  scheduleSave();
  drawSpriteEditor();
  if (full) { renderSpriteStrip(); renderSpriteProps(); }
}

function openSpriteEditor(id, onClose) {
  const sp = getSprite(id);
  if (!sp) return;
  closeSpriteEditor();
  spEd = { sp, anim: 'idle', fi: 0, tool: 'select', sel: null, drag: null, poly: null, hist: [], fill: '#5b8dd9', stroke: '#2b2b33', sw: 0, r: 6, onion: true, tol: 40, prevAnim: 'walk', onClose };
  const name = el('input', { type: 'text', class: 'sp-name', value: sp.name, placeholder: 'Name der Figur' });
  name.addEventListener('input', () => { sp.name = name.value; scheduleSave(); });
  const file = el('input', { type: 'file', accept: 'image/*', hidden: true, id: 'spFile' });
  file.addEventListener('change', async () => {
    const f = file.files[0]; file.value = '';
    if (!f) return;
    try {
      const im = await loadImageFile(f);
      spSnap();
      const s = { id: sid(), t: 'image', src: im.src, x: Math.round((sp.w - im.w) / 2), y: sp.h - im.h, w: im.w, h: im.h };
      curFrame().shapes.push(s);
      spEd.sel = s.id; spEd.tool = 'select';
      spChanged(true); renderSpriteTools();
    } catch (e) { alert(e.message); }
  });
  const m = el('div', { class: 'modal', id: 'spriteModal' },
    el('div', { class: 'card sprite-ed' },
      el('div', { class: 'prog-head' },
        el('b', { text: '🎨 Figur' }), name,
        el('p', { class: 'hint', text: 'Formen zeichnen oder Bilder laden. Unten die Bilder der Bewegungsabläufe – jedes kann einzeln bearbeitet werden.' }),
        el('button', { class: 'btn solid', text: '↶ Zurück', title: 'Strg/Cmd+Z', onclick: spUndo }),
        el('button', { class: 'btn solid danger', text: 'Figur löschen', onclick: () => {
          if (!confirm(`Figur „${sp.name}“ löschen? Personen, die sie verwenden, bekommen wieder die Standard-Figur.`)) return;
          delete sprites()[sp.id]; scheduleSave(); closeSpriteEditor();
        } }),
        el('button', { class: 'btn primary', text: 'Fertig', onclick: closeSpriteEditor })),
      el('div', { class: 'sp-body' },
        el('div', { class: 'sp-tools', id: 'spTools' }),
        el('div', { class: 'sp-center' },
          el('div', { class: 'sp-stage' }, el('canvas', { id: 'spCanvas' })),
          el('div', { class: 'sp-frames', id: 'spFrames' })),
        el('div', { class: 'sp-side' },
          el('div', { class: 'sp-sec' }, el('div', { class: 'gt-title', text: 'Vorschau' }), el('canvas', { id: 'spPreview', width: 320, height: 300 }), el('div', { id: 'spPrevCtl' })),
          el('div', { class: 'sp-sec', id: 'spProps' }))),
      file));
  document.body.append(m);
  const cv = $('spCanvas');
  cv.width = sp.w * SPR_ZOOM; cv.height = sp.h * SPR_ZOOM;
  bindSpriteCanvas(cv);
  renderSpriteTools(); renderSpriteStrip(); renderSpriteProps(); renderPreviewCtl();
  drawSpriteEditor();
  const loop = () => { if (!spEd) return; drawSpritePreview(); spEd.raf = requestAnimationFrame(loop); };
  loop();
}
function closeSpriteEditor() {
  if (!spEd) return;
  cancelAnimationFrame(spEd.raf);
  const cb = spEd.onClose;
  spEd = null;
  const m = $('spriteModal'); if (m) m.remove();
  sprVersion++;
  buildPanel(true);
  if (typeof buildPalette === 'function' && mode === 'edit') buildPalette();
  if (cb) cb();
}

const SP_TOOLS = [
  ['select', '↖', 'Auswählen (verschieben, Grösse ändern)'],
  ['rect', '▭', 'Rechteck'],
  ['ellipse', '◯', 'Ellipse'],
  ['line', '╱', 'Linie'],
  ['poly', '⬠', 'Vieleck (klicken, Doppelklick beendet)'],
  ['free', '✎', 'Freihand'],
];
function renderSpriteTools() {
  const box = $('spTools');
  box.innerHTML = '';
  box.append(el('div', { class: 'gt-title', text: 'Werkzeuge' }));
  for (const [id, icon, label] of SP_TOOLS) {
    box.append(el('button', { class: 'sp-tool' + (spEd.tool === id ? ' on' : ''), title: label, onclick: () => { finishPoly(); spEd.tool = id; renderSpriteTools(); } },
      el('i', { text: icon }), el('span', { text: label.split(' (')[0] })));
  }
  box.append(el('button', { class: 'sp-tool', title: 'Bild aus Datei laden', onclick: () => $('spFile').click() }, el('i', { text: '🖼' }), el('span', { text: 'Bild laden' })));
}

/* ---------- Bilder der Bewegungsabläufe ---------- */
function renderSpriteStrip() {
  const box = $('spFrames'), sp = spEd.sp;
  if (!box) return;
  box.innerHTML = '';
  const tabs = el('div', { class: 'sp-tabs' }, Object.entries(ANIMS).map(([k, l]) => el('button', {
    class: 'ptab' + (spEd.anim === k ? ' active' : ''), text: `${l} (${sp.anims[k].length})`,
    onclick: () => { finishPoly(); spEd.anim = k; spEd.fi = 0; spEd.sel = null; spEd.prevAnim = k; renderSpriteStrip(); renderSpriteProps(); renderPreviewCtl(); drawSpriteEditor(); },
  })));
  const strip = el('div', { class: 'sp-strip' });
  sp.anims[spEd.anim].forEach((f, i) => {
    const cv = el('canvas', { width: sp.w, height: sp.h });
    drawFrame(cv.getContext('2d'), f);
    strip.append(el('button', { class: 'sp-thumb' + (i === spEd.fi ? ' on' : ''), title: 'Bild ' + (i + 1), onclick: () => { finishPoly(); spEd.fi = i; spEd.sel = null; renderSpriteStrip(); renderSpriteProps(); drawSpriteEditor(); } },
      cv, el('span', { text: String(i + 1) })));
  });
  const list = sp.anims[spEd.anim];
  const btns = el('div', { class: 'sp-fbtns' },
    el('button', { class: 'btn solid', text: '＋ Bild', title: 'Kopie des aktuellen Bildes dahinter einfügen', onclick: () => {
      spSnap();
      const copy = JSON.parse(JSON.stringify(list[spEd.fi] || { shapes: [] }));
      for (const s of copy.shapes) s.id = sid();
      list.splice(spEd.fi + 1, 0, copy); spEd.fi++; spEd.sel = null; spChanged(true);
    } }),
    el('button', { class: 'btn solid', text: '◀', title: 'Bild nach vorne', disabled: spEd.fi === 0, onclick: () => { spSnap(); [list[spEd.fi - 1], list[spEd.fi]] = [list[spEd.fi], list[spEd.fi - 1]]; spEd.fi--; spChanged(true); } }),
    el('button', { class: 'btn solid', text: '▶', title: 'Bild nach hinten', disabled: spEd.fi >= list.length - 1, onclick: () => { spSnap(); [list[spEd.fi + 1], list[spEd.fi]] = [list[spEd.fi], list[spEd.fi + 1]]; spEd.fi++; spChanged(true); } }),
    el('button', { class: 'btn solid danger', text: '✕ Bild', title: 'Dieses Bild löschen', disabled: list.length <= 1, onclick: () => { spSnap(); list.splice(spEd.fi, 1); spEd.fi = Math.max(0, spEd.fi - 1); spEd.sel = null; spChanged(true); } }),
    el('label', { class: 'rs-check' }, el('input', { type: 'checkbox', checked: spEd.onion, onchange: e => { spEd.onion = e.target.checked; drawSpriteEditor(); } }), 'vorheriges Bild durchscheinen'));
  box.append(tabs, strip, btns);
}

/* ---------- Eigenschaften (Farben, Linie, Ebene) ---------- */
function renderSpriteProps() {
  const box = $('spProps');
  if (!box) return;
  box.innerHTML = '';
  const s = selShape();
  const apply = (k, v) => { if (k !== 'tol') spEd[k] = v; if (s) { spSnap(); s[k] = v; spChanged(false); renderSpriteStrip(); } };
  box.append(el('div', { class: 'gt-title', text: s ? 'Ausgewählte Form' : 'Neue Formen' }));
  if (!s || s.t !== 'image') {
    const fillOn = s ? !!s.fill : !!spEd.fill;
    const strokeOn = s ? !!s.stroke && s.sw > 0 : spEd.sw > 0;
    const fc = el('input', { type: 'color', value: toHex((s && s.fill) || spEd.fill || '#5b8dd9') });
    fc.addEventListener('change', () => apply('fill', fc.value));
    const sc = el('input', { type: 'color', value: toHex((s && s.stroke) || spEd.stroke || '#2b2b33') });
    sc.addEventListener('change', () => { apply('stroke', sc.value); if ((s ? s.sw : spEd.sw) <= 0) { apply('sw', 3); renderSpriteProps(); } });
    const swR = el('input', { type: 'range', min: '0', max: '16', step: '1', value: String(s ? s.sw || 0 : spEd.sw) });
    swR.addEventListener('change', () => apply('sw', +swR.value));
    box.append(
      el('div', { class: 'sp-prop' }, el('span', { text: 'Füllung' }), fc,
        el('label', { class: 'rs-check' }, el('input', { type: 'checkbox', checked: !fillOn, onchange: e => apply('fill', e.target.checked ? null : fc.value) }), 'keine')),
      el('div', { class: 'sp-prop' }, el('span', { text: 'Linie' }), sc),
      el('div', { class: 'sp-prop' }, el('span', { text: 'Linienbreite' }), swR));
    if (!s || s.t === 'rect') {
      const rr = el('input', { type: 'range', min: '0', max: '30', step: '1', value: String(s ? s.r || 0 : spEd.r) });
      rr.addEventListener('change', () => apply('r', +rr.value));
      box.append(el('div', { class: 'sp-prop' }, el('span', { text: 'Ecken rund' }), rr));
    }
  }
  if (s && s.t === 'image') {
    const tol = el('input', { type: 'range', min: '5', max: '120', step: '5', value: String(spEd.tol) });
    tol.addEventListener('input', () => { spEd.tol = +tol.value; });
    box.append(
      el('div', { class: 'sp-prop' }, el('span', { text: 'Toleranz' }), tol),
      el('button', { class: 'btn solid', text: '🪄 Weissen Hintergrund entfernen', style: 'width:100%;margin-bottom:6px', onclick: async () => {
        spSnap();
        s.src = await removeWhiteBg(s.src, spEd.tol);
        spChanged(true);
      } }));
  }
  if (s) {
    const shapes = curFrame().shapes, i = shapes.indexOf(s);
    box.append(el('div', { class: 'sp-btnrow' },
      el('button', { class: 'btn solid', text: '⬆ vor', title: 'Nach vorne', onclick: () => { if (i < shapes.length - 1) { spSnap(); shapes.splice(i, 1); shapes.splice(i + 1, 0, s); spChanged(true); } } }),
      el('button', { class: 'btn solid', text: '⬇ zurück', title: 'Nach hinten', onclick: () => { if (i > 0) { spSnap(); shapes.splice(i, 1); shapes.splice(i - 1, 0, s); spChanged(true); } } }),
      el('button', { class: 'btn solid', text: '⧉', title: 'Duplizieren', onclick: () => {
        spSnap(); const c = JSON.parse(JSON.stringify(s)); c.id = sid(); moveShape(c, 6, 6); shapes.splice(i + 1, 0, c); spEd.sel = c.id; spChanged(true);
      } }),
      el('button', { class: 'btn solid danger', text: '✕', title: 'Löschen (Entf)', onclick: () => { spSnap(); shapes.splice(i, 1); spEd.sel = null; spChanged(true); } })),
      el('button', { class: 'btn solid', text: 'In alle Bilder dieses Ablaufs kopieren', style: 'width:100%;margin-top:6px', onclick: () => {
        spSnap();
        spEd.sp.anims[spEd.anim].forEach((f, k) => { if (k !== spEd.fi) { const c = JSON.parse(JSON.stringify(s)); c.id = sid(); f.shapes.push(c); } });
        spChanged(true);
      } }));
  }
  box.append(el('p', { class: 'hint', text: 'Entf löscht · Pfeiltasten verschieben (Shift: 5) · Ecke unten rechts ziehen = Grösse (Shift: gleiche Proportionen).' }));
}

/* ---------- Vorschau ---------- */
function renderPreviewCtl() {
  const box = $('spPrevCtl'), sp = spEd.sp;
  if (!box) return;
  box.innerHTML = '';
  const fps = el('input', { type: 'range', min: '1', max: '16', step: '1', value: String(sp.fps || 6) });
  fps.addEventListener('input', () => { sp.fps = +fps.value; lbl.textContent = sp.fps + ' Bilder/s'; scheduleSave(); });
  const lbl = el('span', { text: (sp.fps || 6) + ' Bilder/s' });
  box.append(
    el('div', { class: 'sp-tabs' }, Object.entries(ANIMS).map(([k, l]) => el('button', { class: 'ptab' + (spEd.prevAnim === k ? ' active' : ''), text: l, onclick: () => { spEd.prevAnim = k; renderPreviewCtl(); } }))),
    el('div', { class: 'sp-prop' }, el('span', { text: 'Tempo' }), fps, lbl),
    el('label', { class: 'rs-check' }, el('input', { type: 'checkbox', checked: sp.flip !== false, onchange: e => { sp.flip = e.target.checked; scheduleSave(); } }), 'nach links gespiegelt laufen'));
}
function drawSpritePreview() {
  const cv = $('spPreview');
  if (!cv) return;
  const c = cv.getContext('2d'), sp = spEd.sp, W = cv.width, H = cv.height;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = '#8cc46c'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#78ae5a'; for (let i = 0; i < 9; i++) c.fillRect(20 + i * 34, 210 + (i % 3) * 22, 3, 8);
  const list = sp.anims[spEd.prevAnim];
  if (!list.length) return;
  const t = performance.now() / 1000;
  const i = Math.floor(t * (sp.fps || 6)) % list.length;
  const fc = frameCanvas(sp, spEd.prevAnim, i);
  const k = 2;   // Vorschau doppelt so gross wie im Spiel
  const w = sp.w * SPR_SCALE * k, h = sp.h * SPR_SCALE * k;
  c.fillStyle = 'rgba(40,60,30,0.22)'; c.beginPath(); c.ellipse(W / 2, 250, 26, 10, 0, 0, Math.PI * 2); c.fill();
  c.drawImage(fc, W / 2 - w / 2, 250 - h, w, h);
  c.fillStyle = 'rgba(0,0,0,0.45)'; c.font = '700 12px system-ui'; c.fillText(`Bild ${i + 1}/${list.length}`, 10, 18);
}

/* ---------- Zeichenfläche ---------- */
function shapeBox(s) {
  if (s.pts) {
    const xs = s.pts.map(p => p[0]), ys = s.pts.map(p => p[1]);
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }
  return { x: Math.min(s.x, s.x + s.w), y: Math.min(s.y, s.y + s.h), w: Math.abs(s.w), h: Math.abs(s.h) };
}
function moveShape(s, dx, dy) {
  if (s.pts) s.pts = s.pts.map(([x, y]) => [x + dx, y + dy]);
  else { s.x += dx; s.y += dy; }
}
function normShape(s) {
  if (s.pts) return;
  if (s.w < 0) { s.x += s.w; s.w = -s.w; }
  if (s.h < 0) { s.y += s.h; s.h = -s.h; }
}
function drawSpriteEditor() {
  const cv = $('spCanvas');
  if (!cv || !spEd) return;
  const c = cv.getContext('2d'), sp = spEd.sp, Z = SPR_ZOOM;
  c.setTransform(1, 0, 0, 1, 0, 0);
  // Schachbrett = durchsichtig
  for (let y = 0; y < cv.height; y += 16) for (let x = 0; x < cv.width; x += 16) { c.fillStyle = ((x + y) / 16) % 2 ? '#efefef' : '#ffffff'; c.fillRect(x, y, 16, 16); }
  c.setTransform(Z, 0, 0, Z, 0, 0);
  // Hilfslinien: Mitte und Boden (Füsse)
  c.strokeStyle = 'rgba(63,107,53,0.35)'; c.lineWidth = 1 / Z; c.setLineDash([4 / Z, 3 / Z]);
  c.beginPath(); c.moveTo(sp.w / 2, 0); c.lineTo(sp.w / 2, sp.h); c.moveTo(0, sp.h - 4); c.lineTo(sp.w, sp.h - 4); c.stroke(); c.setLineDash([]);
  const list = sp.anims[spEd.anim];
  if (spEd.onion && spEd.fi > 0) { c.save(); c.globalAlpha = 0.22; drawFrame(c, list[spEd.fi - 1]); c.restore(); }
  drawFrame(c, curFrame());
  // Vieleck im Entstehen
  if (spEd.poly) {
    const p = spEd.poly;
    c.strokeStyle = '#e5484d'; c.lineWidth = 1.5 / Z; c.beginPath();
    p.pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    if (p.hover) c.lineTo(p.hover[0], p.hover[1]);
    c.stroke();
    for (const [x, y] of p.pts) { c.fillStyle = '#e5484d'; c.fillRect(x - 2 / Z * 2, y - 2 / Z * 2, 4 / Z * 2, 4 / Z * 2); }
  }
  const s = selShape();
  if (s) {
    const b = shapeBox(s);
    c.strokeStyle = '#3f6b35'; c.lineWidth = 2 / Z; c.setLineDash([5 / Z, 3 / Z]);
    c.strokeRect(b.x - 1, b.y - 1, b.w + 2, b.h + 2); c.setLineDash([]);
    c.fillStyle = '#3f6b35'; c.fillRect(b.x + b.w - 2, b.y + b.h - 2, 4, 4);
  }
}
function spPos(cv, e) { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * (cv.width / r.width) / SPR_ZOOM, (e.clientY - r.top) * (cv.height / r.height) / SPR_ZOOM]; }
function hitShape(x, y) {
  const shapes = curFrame().shapes;
  for (let i = shapes.length - 1; i >= 0; i--) {
    const b = shapeBox(shapes[i]);
    if (x >= b.x - 2 && x <= b.x + b.w + 2 && y >= b.y - 2 && y <= b.y + b.h + 2) return shapes[i];
  }
  return null;
}
function newStyle() { return { fill: spEd.fill, stroke: spEd.sw > 0 ? spEd.stroke : null, sw: spEd.sw }; }
function finishPoly() {
  const p = spEd && spEd.poly;
  if (!p) return;
  spEd.poly = null;
  if (p.pts.length >= 3) {
    spSnap();
    const s = { id: sid(), t: 'path', pts: p.pts, closed: true, ...newStyle() };
    curFrame().shapes.push(s); spEd.sel = s.id; spChanged(true);
  } else drawSpriteEditor();
}
function bindSpriteCanvas(cv) {
  cv.addEventListener('pointerdown', e => {
    const [x, y] = spPos(cv, e), t = spEd.tool;
    cv.setPointerCapture(e.pointerId);
    if (t === 'select') {
      const s = selShape();
      if (s) {
        const b = shapeBox(s);
        if (Math.abs(x - (b.x + b.w)) < 4 && Math.abs(y - (b.y + b.h)) < 4) {   // Grösse ändern
          spSnap(); spEd.drag = { kind: 'scale', s, b, orig: JSON.parse(JSON.stringify(s)) }; return;
        }
      }
      const h = hitShape(x, y);
      spEd.sel = h ? h.id : null;
      if (h) { spSnap(); spEd.drag = { kind: 'move', s: h, x, y, moved: false }; }
      renderSpriteProps(); drawSpriteEditor();
      return;
    }
    if (t === 'poly') {
      if (!spEd.poly) spEd.poly = { pts: [] };
      const p = spEd.poly;
      if (p.pts.length >= 3 && Math.hypot(x - p.pts[0][0], y - p.pts[0][1]) < 4) { finishPoly(); return; }
      p.pts.push([Math.round(x), Math.round(y)]);
      drawSpriteEditor();
      return;
    }
    spSnap();
    let s;
    if (t === 'rect') s = { id: sid(), t: 'rect', x, y, w: 0, h: 0, r: spEd.r, ...newStyle() };
    if (t === 'ellipse') s = { id: sid(), t: 'ellipse', x, y, w: 0, h: 0, ...newStyle() };
    if (t === 'line') s = { id: sid(), t: 'line', pts: [[x, y], [x, y]], closed: false, fill: null, stroke: spEd.stroke, sw: Math.max(2, spEd.sw) };
    if (t === 'free') s = { id: sid(), t: 'path', pts: [[x, y]], closed: false, fill: null, stroke: spEd.stroke, sw: Math.max(2, spEd.sw) };
    curFrame().shapes.push(s);
    spEd.sel = s.id;
    spEd.drag = { kind: 'create', s, x0: x, y0: y };
    drawSpriteEditor();
  });
  cv.addEventListener('pointermove', e => {
    const [x, y] = spPos(cv, e);
    if (spEd.poly) { spEd.poly.hover = [x, y]; drawSpriteEditor(); }
    const d = spEd.drag;
    if (!d) return;
    if (d.kind === 'move') { moveShape(d.s, x - d.x, y - d.y); d.x = x; d.y = y; d.moved = true; }
    else if (d.kind === 'scale') {
      let sx = Math.max(2, x - d.b.x) / Math.max(1, d.b.w), sy = Math.max(2, y - d.b.y) / Math.max(1, d.b.h);
      if (e.shiftKey) sx = sy = Math.max(sx, sy);
      const o = d.orig, s = d.s;
      if (s.pts) s.pts = o.pts.map(([px, py]) => [d.b.x + (px - d.b.x) * sx, d.b.y + (py - d.b.y) * sy]);
      else { s.x = d.b.x + (o.x - d.b.x) * sx; s.y = d.b.y + (o.y - d.b.y) * sy; s.w = o.w * sx; s.h = o.h * sy; }
    } else if (d.kind === 'create') {
      const s = d.s;
      if (s.t === 'rect' || s.t === 'ellipse') {
        let w = x - d.x0, h = y - d.y0;
        if (e.shiftKey) { const m = Math.max(Math.abs(w), Math.abs(h)); w = Math.sign(w || 1) * m; h = Math.sign(h || 1) * m; }
        s.w = w; s.h = h;
      } else if (s.t === 'line') s.pts[1] = [x, y];
      else { const l = s.pts[s.pts.length - 1]; if (Math.hypot(x - l[0], y - l[1]) > 1.5) s.pts.push([x, y]); }
    }
    drawSpriteEditor();
  });
  const up = () => {
    const d = spEd && spEd.drag;
    if (!d) return;
    spEd.drag = null;
    if (d.kind === 'move' && !d.moved) { spEd.hist.pop(); return; }
    if (d.kind === 'create') {
      const s = d.s, b = shapeBox(s);
      normShape(s);
      if (b.w < 1.5 && b.h < 1.5) { curFrame().shapes.splice(curFrame().shapes.indexOf(s), 1); spEd.sel = null; spEd.hist.pop(); drawSpriteEditor(); return; }
    }
    spChanged(true);
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('dblclick', () => { if (spEd.tool === 'poly') finishPoly(); });
}
addEventListener('keydown', e => {
  if (!spEd) return;
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if ((e.metaKey || e.ctrlKey) && e.code === 'KeyZ') { e.preventDefault(); spUndo(); return; }
  if (e.key === 'Escape') { if (spEd.poly) finishPoly(); else if (spEd.sel) { spEd.sel = null; renderSpriteProps(); drawSpriteEditor(); } else closeSpriteEditor(); return; }
  if (e.key === 'Enter' && spEd.poly) { finishPoly(); return; }
  const s = selShape();
  if (!s) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); spSnap(); curFrame().shapes.splice(curFrame().shapes.indexOf(s), 1); spEd.sel = null; spChanged(true); return; }
  const st = e.shiftKey ? 5 : 1, mv = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
  if (mv) { e.preventDefault(); spSnap(); moveShape(s, mv[0], mv[1]); spChanged(false); }
});

/* ------------------------------------------------- Auswahl im Panel */
// "Eigene Figur": Standard-Figur oder ein eigenes Sprite wählen / anlegen / bearbeiten
function spriteRow(o, onChange) {
  const has = !!getSprite(o.sprite);
  const sel = el('select', {
    onchange: e => { pushUndo(); o.sprite = e.target.value || null; scheduleSave(); onChange(); },
  }, el('option', { value: '', text: '— gezeichnete Standard-Figur —' }), Object.values(sprites()).map(sp => el('option', { value: sp.id, text: sp.name || 'Figur' })));
  sel.value = has ? o.sprite : '';
  return el('div', { class: 'f' }, 'Eigene Figur',
    el('div', { class: 'sp-pick' }, sel,
      el('button', { class: 'btn solid', text: '＋ Neu', title: 'Neue eigene Figur anlegen (startet als Kopie der Standard-Figur)', onclick: () => {
        pushUndo();
        const sp = newSprite(o.name ? o.name : 'Figur', o);
        o.sprite = sp.id; scheduleSave();
        openSpriteEditor(sp.id, onChange);
      } }),
      has ? el('button', { class: 'btn primary', text: '🎨 Bearbeiten', onclick: () => openSpriteEditor(o.sprite, onChange) }) : null));
}
