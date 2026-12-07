'use strict';
/* =========================================================================
   Eigene Figuren (Sprites)
   - Vektor-Editor: Rechteck, Ellipse, Linie, Vieleck, Freihand, Bilder
   - Bilder laden, weissen Hintergrund entfernen
   - Animationen "Stehen" / "Laufen" aus einzelnen Bildern, mit Vorschau
   Sprite: { id, name, w, h, fps, flip, anims: { idle: [frame], walk: [frame…] } }
   oder Baukasten: { id, name, w, h, parts: { torso, leg, arm, headF, headB, eye: frame } }
   Frame:  { shapes: [ { id, t, x,y,w,h | pts, closed, fill, stroke, sw, r, src } ] }
   Koordinaten in Sprite-Pixeln (doppelte Auflösung: 96×128 → 48×64 in der Welt).
   ========================================================================= */
const SPR_W = 96, SPR_H = 128, SPR_SCALE = 0.5, SPR_ZOOM = 4;
const ANIMS = { idle: 'Stehen', walk: 'Laufen' };
const sid = () => 's' + Math.random().toString(36).slice(2, 9);
function sprites() { return world.sprites || (world.sprites = {}); }
// Verfahren (Modelle), nach denen ein Spriteset aufgebaut ist
const SPRITE_METHODS = { v1: 'Spriteverfahren 1', frames: 'Bildfolge', scan: 'Zeichnen & Scannen' };
const methodOf = sp => (sp && sp.parts ? (sp.scan ? 'scan' : 'v1') : 'frames');   // scan: Teile als Bilder (scan.js), sonst wie Spriteverfahren 1
const methodName = sp => SPRITE_METHODS[methodOf(sp)];
// Spritesets gehören einer Person (Spielfigur = 'player'); alte Sets ohne Besitzer sehen alle
const ownerKey = o => (o.type === 'player' || o === (world && world.player) ? 'player' : o.id);
const setsOf = o => Object.values(sprites()).filter(sp => !sp.owner || sp.owner === ownerKey(o) || sp.id === o.sprite);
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
  if (s.hidden) return;   // in den Ebenen ausgeblendet
  c.save();
  c.lineJoin = 'round'; c.lineCap = 'round';
  if (s.t === 'group') { for (const k of s.shapes) drawShape(c, k); c.restore(); return; }
  if (s.rot && !s.pts) {   // gedreht um die eigene Mitte
    const cx = s.x + s.w / 2, cy = s.y + s.h / 2;
    c.translate(cx, cy); c.rotate(s.rot); c.translate(-cx, -cy);
  }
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
  // Freihand: Innenraum füllen, auch wenn die Form nicht ganz geschlossen ist
  if (s.fill && (s.t === 'rect' || s.t === 'ellipse' || s.closed || s.t === 'path')) { c.fillStyle = s.fill; c.fill(); }
  if (s.stroke && s.sw > 0) { c.strokeStyle = s.stroke; c.lineWidth = s.sw; c.stroke(); }
  c.restore();
}
function drawFrame(c, frame) { for (const s of (frame && frame.shapes) || []) drawShape(c, s); }

// Bilder der Figuren zwischenspeichern (neu bei jeder Änderung: sprVersion); res = Bildpunkte pro Sprite-Pixel
const frameCache = new Map();
let frameCacheVer = -1;
function cachedCanvas(key, sp, res, draw) {
  if (frameCacheVer !== sprVersion || frameCache.size > 600) { frameCache.clear(); frameCacheVer = sprVersion; }
  let cv = frameCache.get(key);
  if (!cv) {
    cv = document.createElement('canvas');
    cv.width = sp.w * res; cv.height = sp.h * res;
    const c = cv.getContext('2d'); c.scale(res, res);
    draw(c);
    frameCache.set(key, cv);
  }
  return cv;
}
const frameCanvas = (sp, anim, i, res = 1) => cachedCanvas(sp.id + ':' + anim + ':' + i + ':' + res, sp, res, c => drawFrame(c, sp.anims[anim][i]));
/* ---------- Baukasten-Figur: Teile werden im Spiel zusammengesetzt ----------
   Jedes Teil wird in der ganzen Figurfläche (96×128) an seinem Platz gezeichnet.
   Bein, Arm und Auge zeichnet man links (vom Betrachter aus); rechts wird gespiegelt (an der Mittellinie). */
const PARTS = [
  ['torso', 'Torso'], ['leg', 'Bein'], ['arm', 'Arm'], ['headF', 'Kopf vorne'], ['headB', 'Kopf hinten'], ['eye', 'Auge'],
];
const PART_MIRROR = { leg: 1, arm: 1, eye: 1 };
// res = Auflösung (Bildpunkte pro Sprite-Pixel) – im Editor höher, damit es beim Zoomen scharf bleibt
// Gesichter (Kopf vorne) und Augen: mehrere Varianten pro Figur; 1 = sp.parts[k], 2… = sp.alt[k][v-2]
const PART_VARS = { headF: 'Gesicht', eye: 'Auge' };
const varCount = (sp, k) => 1 + ((sp.alt && sp.alt[k]) || []).length;
function partFrame(sp, k, v) {
  if (!PART_VARS[k] || !v || v <= 1) return sp.parts[k];
  return (sp.alt && sp.alt[k] && sp.alt[k][v - 2]) || sp.parts[k];
}
function partCanvas(sp, k, res = 1, v = 1) {
  if (!PART_VARS[k] || v > varCount(sp, k)) v = 1;
  return cachedCanvas(sp.id + ':p:' + k + ':' + v + ':' + res, sp, res, c => drawFrame(c, partFrame(sp, k, v)));
}
// Figur aus Teilen zusammensetzen (in Sprite-Pixeln, 0/0 = oben links)
// dir = Blickrichtung, ph = Laufphase, moving, t = Zeit (fürs Atmen), face = { f: Gesicht, e: Auge } (Nummern ab 1)
function drawPartsFigure(c, sp, dir, ph, moving, t, only, res = 1, face, opt = { arm: 1, eye: 1 }) {
  const sw = moving ? Math.sin(ph) : 0;
  const bob = moving ? -Math.abs(Math.cos(ph)) * 3 : Math.sin(t * 2) * 0.8;
  const back = dir.y < -0.4;
  const put = (k, x, y, mirror, inner) => {
    if (!sp.parts[k] || (only && !only(k, mirror))) return;
    c.save(); c.translate(x, y);
    if (mirror) { c.translate(sp.w, 0); c.scale(-1, 1); }
    if (inner) c.translate(inner, 0);
    c.drawImage(partCanvas(sp, k, res, !face ? 1 : k === 'headF' ? face.f : k === 'eye' ? face.e : 1), 0, 0, sp.w, sp.h);
    c.restore();
  };
  put('leg', 0, -Math.max(0, sw) * 5, false);
  put('leg', 0, -Math.max(0, -sw) * 5, true);
  put('arm', 0, bob + sw * 4 * opt.arm, false);
  put('arm', 0, bob - sw * 4 * opt.arm, true);
  put('torso', 0, bob, false);
  const hx = dir.x * 3;
  put(back ? 'headB' : 'headF', hx, bob, false);
  if (!back) {
    // seitlich: Augen rücken in Blickrichtung und näher zusammen; von vorne genau dort, wo gezeichnet (nur schräg nach oben etwas höher)
    const ex = hx + dir.x * 8, ey = bob + Math.min(0, dir.y) * 2.4, inner = Math.abs(dir.x) * 3.2 * opt.eye;
    put('eye', ex, ey, false, inner);
    put('eye', ex, ey, true, inner);
  }
}
// Figur im Spiel mit eigenem Sprite zeichnen (Füsse = Unterkante)
// Auflösung passend zum Zoom (im Gespräch nah heran → schärfer)
// aktuelles Gesicht / Auge (im Gespräch per Block „Gesicht“ gesetzt, bleibt im Spielstand)
const faceOf = o => (mode === 'play' && rt && rt.faces && rt.faces[ownerKey(o)]) || null;
const sprRes = () => Math.max(1, Math.min(8, Math.ceil(SPR_SCALE * cam.zoom * DPR)));
function drawSpriteChar(c, o) {
  const sp = getSprite(o.sprite);
  if (sp.parts) {
    const k = charSize(o), w = sp.w * SPR_SCALE * k, h = sp.h * SPR_SCALE * k;
    shadow(c, o.x, o.y, 13 * k, 5 * k);
    c.save(); c.translate(o.x - w / 2, o.y - h); c.scale(SPR_SCALE * k, SPR_SCALE * k);
    drawPartsFigure(c, sp, o._dir || { x: 0, y: 1 }, o._phase || 0, !!o._moving, time + (o.id || 0), null, sprRes(), faceOf(o), charOpt(o));
    c.restore();
    if (o.type === 'player' && mode === 'play') drawHeld(c, o, o.y - 11);
    return;
  }
  const walk = !!o._moving && sp.anims.walk.length > 0;
  const list = walk ? sp.anims.walk : sp.anims.idle;
  if (!list.length) return;
  const i = Math.floor((time + (o.id || 0) * 0.37) * (sp.fps || 6)) % list.length;
  const fc = frameCanvas(sp, walk ? 'walk' : 'idle', i, sprRes());
  const k = charSize(o), w = sp.w * SPR_SCALE * k, h = sp.h * SPR_SCALE * k;
  shadow(c, o.x, o.y, 13 * k, 5 * k);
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
    id: sid(), name: name || 'Figur', w: SPR_W, h: SPR_H, fps: 6, flip: true, owner: o ? ownerKey(o) : undefined,
    anims: { idle: [defaultFrame(o || {}, 0)], walk: [1, 2, 3, 4].map(k => defaultFrame(o || {}, k)) },
  };
  sp.anims.walk[0].shapes[5].fill = sp.anims.walk[1].shapes[5].fill;
  sprites()[sp.id] = sp;
  return sp;
}

// Startteile: Vektor-Kopie der Standard-Figur, aufgeteilt in Teile – passend zur Figur (Mann, Frau, Mädchen, Junge)
// Umrechnung von der gezeichneten Standard-Figur: Sprite = Füsse (48/124) + 2 × Spielpixel; Kinder werden um die Füsse verkleinert
const SPR_BODIES = ['mann', 'frau', 'maedchen', 'junge'];
const spBody = sp => (BODY[sp && sp.body] ? sp.body : 'mann');
function defaultParts(o, body) {
  const b = BODY[body] || BODY[o.body] || BODY.mann;
  const col = toHex(o.color || '#5b8dd9'), hair = toHex(o.hair || '#3b2a20'), skin = toHex(o.skin || '#f2cfae');
  const R = (x, y, w, h, r, fill) => ({ id: sid(), t: 'rect', x, y, w, h, r, fill, stroke: null, sw: 0 });
  const E = (x, y, w, h, fill) => ({ id: sid(), t: 'ellipse', x, y, w, h, fill, stroke: null, sw: 0 });
  const P = (pts, fill) => ({ id: sid(), t: 'path', pts, closed: true, fill, stroke: null, sw: 0 });
  const H = pts => pts.map(([x, y]) => [48 + 2 * x, 46 + 2 * y]);   // relativ zur Kopfmitte (Spielpixel)
  const hairPts = [];
  for (let a = Math.PI; a <= Math.PI * 2 + 0.001; a += Math.PI / 12) hairPts.push([48 + Math.cos(a) * 21, 43 + Math.sin(a) * 21]);
  const tails = () => (b.tails ? [E(15, 39, 18, 18, hair), E(63, 39, 18, 18, hair)] : []);   // je Teil eigene Formen
  const longBack = H([[-10, -3], [-13, 8], [-12.5, 18], [-11, 25], [-6, 27], [-2, 25], [3, 27], [7, 25], [11, 26], [11.5, 23], [13, 16], [13.5, 8], [10, -3]]);
  const parts = {
    torso: { shapes: b.dress
      ? [R(32, 62, 32, 22, 10, col), P([[32, 80], [64, 80], [72, 106], [24, 106]], col), R(32, 80, 32, 4, 0, toHex(shade(col, 0.18)))]
      : [R(30, 62, 36, 40, 12, col), R(30, 90, 36, 6, 0, '#3a3a3a')] },
    leg: { shapes: [R(34, 100, 12, 24, 6, '#4a4552')] },
    arm: { shapes: [R(20, 66, 10, 24, 5, toHex(shade(col, -0.18)))] },
    headF: { shapes: [...tails(), E(28, 26, 40, 40, skin), P(hairPts, hair),
      ...(b.long ? [P(H([[-10.4, -2], [-2, -11], [6, -10], [-4, -5], [-8, 1]]), hair), R(25, 40, 8, 34, 4, hair), R(63, 40, 8, 34, 4, hair)] : [])] },
    headB: { shapes: [...tails(), E(28, 26, 40, 40, skin), E(27, 24, 42, 42, hair), ...(b.long ? [P(longBack, hair)] : [])] },
    eye: { shapes: [E(38, 46, 6, 6, '#2b2b33')] },
  };
  if (b.s !== 1) {   // Kinder: um die Füsse verkleinern
    const k = b.s, sx = x => 48 + (x - 48) * k, sy = y => 124 + (y - 124) * k;
    const scale = sh => { if (sh.pts) sh.pts = sh.pts.map(([x, y]) => [sx(x), sy(y)]); else { sh.x = sx(sh.x); sh.y = sy(sh.y); sh.w *= k; sh.h *= k; if (sh.r) sh.r *= k; } };
    for (const f of Object.values(parts)) f.shapes.forEach(scale);
  }
  return parts;
}
function newPartsSprite(name, o) {
  const body = (o && BODY[o.body]) ? o.body : 'mann';
  const sp = { id: sid(), name: name || 'Figur', w: SPR_W, h: SPR_H, fps: 6, body, parts: defaultParts(o || {}, body), owner: o ? ownerKey(o) : undefined };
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
        // Grösse in der Figur: höchstens so gross wie das Sprite-Bild; gespeichert mit bis zu 5-facher Auflösung (scharf beim Zoomen)
        const k = Math.min(1, SPR_W / im.naturalWidth, SPR_H / im.naturalHeight);
        const w = im.naturalWidth * k, h = im.naturalHeight * k;
        const q = Math.min(im.naturalWidth / w, 5);
        const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w * q)); cv.height = Math.max(1, Math.round(h * q));
        const c = cv.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(im, 0, 0, cv.width, cv.height);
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
const curFrame = () => spEd.sp.parts ? partFrame(spEd.sp, spEd.part, curVar(spEd.part)) : spEd.sp.anims[spEd.anim][spEd.fi];
// gewählte Variante (Gesicht / Auge) im Editor
const curVar = k => (PART_VARS[k] ? Math.min(spEd.var[k] || 1, varCount(spEd.sp, k)) : 1);
const edFace = () => ({ f: curVar('headF'), e: curVar('eye') });
// Auswahl: spEd.sel = Hauptform, spEd.more = weitere (Mehrfachauswahl mit Shift oder Rahmen ziehen)
function spSel(id) { spEd.sel = id; spEd.more = []; }
const selIds = () => (spEd.sel ? [spEd.sel, ...(spEd.more || [])] : []);
// Form suchen – auch in Gruppen: { s, arr } (arr = Liste, in der sie liegt)
function spFind(id, arr = curFrame().shapes) {
  for (const s of arr) {
    if (s.id === id) return { s, arr };
    if (s.t === 'group') { const r = spFind(id, s.shapes); if (r) return r; }
  }
  return null;
}
const selList = () => selIds().map(id => spFind(id)).filter(Boolean).map(r => r.s);
const selShape = () => (spEd.sel && !(spEd.more && spEd.more.length) && (spFind(spEd.sel) || {}).s) || null;
// Formen entfernen (auch aus Gruppen); leere Gruppen verschwinden
function spRemove(list) {
  for (const k of list) { const r = spFind(k.id); if (r) r.arr.splice(r.arr.indexOf(r.s), 1); }
  const prune = arr => { for (let i = arr.length - 1; i >= 0; i--) if (arr[i].t === 'group') { prune(arr[i].shapes); if (!arr[i].shapes.length) arr.splice(i, 1); } };
  prune(curFrame().shapes);
}
function spToggleSel(id) {
  const ids = selIds();
  const next = ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id];
  spEd.sel = next[0] || null; spEd.more = next.slice(1);
}
function spSnap() {
  spEd.hist.push(JSON.stringify(spEd.sp));
  if (spEd.hist.length > 80) spEd.hist.shift();
}
function spUndo() {
  const h = spEd.hist.pop();
  if (!h) return;
  const d = JSON.parse(h);
  if (!d.alt) delete spEd.sp.alt;
  Object.assign(spEd.sp, d);
  if (!spEd.sp.parts) spEd.fi = Math.min(spEd.fi, spEd.sp.anims[spEd.anim].length - 1);
  spSel(null);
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
  if (sp.parts) { sp.parts = JSON.parse(JSON.stringify(sp.parts)); if (sp.alt) sp.alt = JSON.parse(JSON.stringify(sp.alt)); }   // keine verknüpften Formen zwischen Teilen
  spEd = { sp, anim: 'idle', fi: 0, tool: 'select', sel: null, drag: null, poly: null, hist: [], fill: '#5b8dd9', stroke: '#2b2b33', sw: 0, r: 6, onion: true, guides: true, tol: 40, prevAnim: 'walk', part: 'torso', var: { headF: 1, eye: 1 }, onClose };
  const name = el('input', { type: 'text', class: 'sp-name', value: sp.name, placeholder: 'Name des Spritesets' });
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
      spSel(s.id); spEd.tool = 'select';
      spChanged(true); renderSpriteTools();
    } catch (e) { alert(e.message); }
  });
  const file1 = el('input', { type: 'file', accept: 'image/*', hidden: true, id: 'spFile1' });
  file1.addEventListener('change', async () => {
    const f = file1.files[0]; file1.value = '';
    if (!f) return;
    try {
      openSheetImport(await scanLoadImage(f), $('spriteModal'), imgs => {
        const lib = world.spriteLib || (world.spriteLib = []);
        for (const im of imgs) lib.unshift(im);
        scheduleSave();
        if (imgs.length === 1) { insertOwnImage(imgs[0]); toast('„' + imgs[0].name + '“ importiert und eingefügt', 1400); }
        else openOwnImages(imgs.map(x => x.src));
      });
    } catch (e) { alert(e.message); }
  });
  const m = el('div', { class: 'modal', id: 'spriteModal' },
    el('div', { class: 'card sprite-ed' },
      el('div', { class: 'prog-head' },
        el('b', { text: '🎨 Spriteset' }), name, el('span', { class: 'sp-method', text: methodName(sp) }),
        el('p', { class: 'hint', text: sp.parts
          ? 'Jedes Teil an seinem Platz zeichnen. Bein, Arm und Auge links zeichnen – rechts wird gespiegelt. Bewegt wird die Figur automatisch.'
          : 'Formen zeichnen oder Bilder laden. Unten die Bilder der Bewegungsabläufe – jedes kann einzeln bearbeitet werden.' }),
        el('button', { class: 'btn solid', text: '↶ Zurück', title: 'Strg/Cmd+Z', onclick: spUndo }),
        el('button', { class: 'btn solid danger', text: 'Set löschen', onclick: () => {
          if (!confirm(`Spriteset „${sp.name}“ löschen? Wer es verwendet, bekommt wieder die Standard-Figur.`)) return;
          delete sprites()[sp.id]; scheduleSave(); closeSpriteEditor();
        } }),
        el('button', { class: 'btn primary', text: 'Fertig', onclick: closeSpriteEditor })),
      el('div', { class: 'sp-body' },
        el('div', { class: 'sp-tools', id: 'spTools' }),
        el('div', { class: 'sp-center' },
          el('div', { class: 'sp-stagewrap' },
            el('div', { class: 'sp-stage', id: 'spStage' }, el('canvas', { id: 'spCanvas' })),
            el('div', { class: 'sp-zoom' },
              el('button', { class: 'sp-zbtn', text: '−', title: 'Verkleinern', onclick: () => setZoom(spEd.z / 1.5) }),
              el('button', { class: 'sp-zlbl', id: 'spZoomLbl', text: '100 %', title: 'Auf 100 % zurücksetzen', onclick: () => setZoom(1) }),
              el('button', { class: 'sp-zbtn', text: '+', title: 'Vergrössern (auch Strg/Cmd + Mausrad)', onclick: () => setZoom(spEd.z * 1.5) }))),
          el('div', { class: 'sp-frames', id: 'spFrames' })),
        el('div', { class: 'sp-side' },
          el('div', { class: 'sp-sec' }, el('div', { class: 'gt-title', text: 'Vorschau' }), el('canvas', { id: 'spPreview', width: 320, height: 150 }), el('div', { id: 'spPrevCtl' })),
          el('div', { class: 'sp-sec', id: 'spProps' }),
          el('div', { class: 'sp-sec', id: 'spLayers' }))),
      file, file1));
  document.body.append(m);
  const cv = $('spCanvas');
  cv.width = sp.w * SPR_ZOOM; cv.height = sp.h * SPR_ZOOM;
  bindSpriteCanvas(cv);
  renderSpriteTools(); renderSpriteStrip(); renderSpriteProps(); renderPreviewCtl();
  bindZoom(cv);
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
  box.append(el('div', { class: 'sp-own-grp' },
    el('button', { class: 'sp-tool', title: 'Ein Bild einfügen, das schon einmal hochgeladen, eingescannt oder importiert wurde', onclick: openOwnImages }, el('i', { text: '🗂' }), el('span', { text: 'Eigener Sprite' })),
    el('div', { class: 'sp-own-row' },
      el('button', { class: 'sp-tool sp-ico', title: 'Export: Vorlage für einzelne Sprites herunterladen (A4) – ausdrucken und zeichnen', onclick: scanDownloadSingle }, el('i', { text: '⬇' })),
      el('button', { class: 'sp-tool', title: 'Blatt einlesen (Foto oder Scan): Sprites markieren, benennen und importieren', onclick: () => $('spFile1').click() }, el('i', { text: '📷' }), el('span', { text: 'Import' })))));
  box.append(el('div', { class: 'gt-title', text: 'Ablage' }));
  box.append(el('button', { class: 'sp-tool', title: 'Ausgewählte Formen/Bilder kopieren (Strg/Cmd+C)', onclick: spCopy }, el('i', { text: '⧉' }), el('span', { text: 'Kopieren' })));
  box.append(el('button', { class: 'sp-tool', title: 'In das aktuelle Teil/Bild einfügen – auch in ein anderes Teil oder Set (Strg/Cmd+V)', disabled: !spClip, onclick: spPaste }, el('i', { text: '📋' }), el('span', { text: 'Einfügen' + (spClip ? ' (' + spClip.length + ')' : '') })));
}

/* ---------- Ablage: Formen und Bilder kopieren / in ein anderes Teil (oder Set) einfügen ---------- */
let spClip = null;
const spReid = list => list.forEach(x => { x.id = sid(); if (x.shapes) spReid(x.shapes); });
function spCopy() {
  const list = selList();
  if (!list.length) { toast('Zuerst Formen oder Bilder auswählen', 1200); return; }
  spClip = JSON.parse(JSON.stringify(list));
  toast(list.length === 1 ? 'Kopiert' : list.length + ' Formen kopiert', 900);
  renderSpriteTools();
}
function spPaste() {
  if (!spClip || !spClip.length) return;
  spSnap();
  const add = JSON.parse(JSON.stringify(spClip));
  spReid(add);
  curFrame().shapes.push(...add);
  spEd.sel = add[0].id; spEd.more = add.slice(1).map(x => x.id); spEd.tool = 'select';
  spChanged(true); renderSpriteTools();
}
// alle Bilder, die in dieser Welt schon hochgeladen / eingescannt wurden (aus allen Spritesets)
function ownImages() {
  const seen = new Map();
  const walk = v => {
    if (!v || typeof v !== 'object') return;
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (v.t === 'image' && v.src && !seen.has(v.src)) seen.set(v.src, v);
    for (const k in v) if (k !== 'src') walk(v[k]);
  };
  for (const im of (world && world.spriteLib) || []) if (im && im.src && !seen.has(im.src)) seen.set(im.src, im);   // eingelesen (Import), zuerst
  walk(sprites());
  return [...seen.values()];
}
function insertOwnImage(im) {
  spSnap();
  const r = im.fit ? scanFitInto(spEd.sp, spEd.part, im) : im;
  const s = { id: sid(), t: 'image', src: im.src, x: r.x, y: r.y, w: r.w, h: r.h };
  curFrame().shapes.push(s);
  spSel(s.id); spEd.tool = 'select';
  spChanged(true); renderSpriteTools();
}
// fresh: eben eingelesene Bilder (werden hervorgehoben)
function openOwnImages(fresh) {
  const old = $('spriteModal') && $('spriteModal').querySelector('.sp-own'); if (old) old.remove();
  const imgs = ownImages(), isNew = src => Array.isArray(fresh) && fresh.includes(src);
  const close = () => ov.remove();
  const lib = () => world.spriteLib || (world.spriteLib = []);
  const reopen = () => { close(); openOwnImages(fresh); };
  // Bild überall ersetzen bzw. entfernen (eigene Sprites und alle Spritesets)
  const eachImg = fn => {
    const walk = arr => { for (let i = arr.length - 1; i >= 0; i--) { const v = arr[i]; if (v.t === 'group') walk(v.shapes); else if (v.t === 'image') fn(v, arr, i); } };
    for (const sp of Object.values(sprites())) {
      if (sp.parts) { for (const f of Object.values(sp.parts)) walk(f.shapes); for (const l of Object.values(sp.alt || {})) l.forEach(f => walk(f.shapes)); }
      else for (const l of Object.values(sp.anims || {})) l.forEach(f => walk(f.shapes));
    }
  };
  const act = (ev, fn) => { ev.stopPropagation(); fn(); };
  const edit = im => openImageEdit(im.src, src => {
    spSnap();
    const was = im.src;
    for (const x of lib()) if (x.src === was) x.src = src;
    eachImg(v => { if (v.src === was) v.src = src; });
    if (Array.isArray(fresh)) fresh = fresh.map(x => (x === was ? src : x));
    spChanged(true); reopen();
  });
  const dup = im => { lib().unshift({ t: 'image', src: im.src, x: im.x, y: im.y, w: im.w, h: im.h, fit: im.fit, name: (im.name || 'Bild') + ' Kopie' }); scheduleSave(); reopen(); };
  const del = im => {
    let n = 0; eachImg(v => { if (v.src === im.src) n++; });
    if (!confirm(n ? `Dieses Bild wird in ${n} Ebene${n > 1 ? 'n' : ''} verwendet und dort auch gelöscht. Trotzdem löschen?` : `„${im.name || 'Bild'}“ löschen?`)) return;
    spSnap();
    world.spriteLib = lib().filter(x => x.src !== im.src);
    eachImg((v, arr, i) => { if (v.src === im.src) arr.splice(i, 1); });
    spSel(null); spChanged(true); reopen();
  };
  const ov = el('div', { class: 'sp-own' },
    el('div', { class: 'card sp-own-card' },
      el('div', { class: 'prog-head' }, el('b', { text: '🗂 Eigene Sprites' }),
        el('p', { class: 'hint', text: Array.isArray(fresh) ? fresh.length + ' Sprites eingelesen (markiert). Bild anklicken, um es einzufügen.' : imgs.length ? 'Bild anklicken, um es einzufügen.' : 'Noch keine Bilder hochgeladen, eingescannt oder importiert.' }),
        el('button', { class: 'btn solid', text: 'Schliessen', onclick: close })),
      el('div', { class: 'sp-own-grid' }, imgs.map(im => el('div', { class: 'sp-own-item' + (isNew(im.src) ? ' new' : ''), role: 'button', title: im.name || (Math.round(im.w) + ' × ' + Math.round(im.h)), onclick: () => { close(); insertOwnImage(im); } },
        el('img', { src: im.src }), im.name ? el('span', { class: 'sp-own-name', text: im.name }) : '',
        el('div', { class: 'sp-own-acts' },
          el('button', { class: 'sp-lbtn', text: '✎', title: 'Bearbeiten (überall, wo es verwendet wird)', onclick: ev => act(ev, () => edit(im)) }),
          el('button', { class: 'sp-lbtn', text: '⧉', title: 'Duplizieren', onclick: ev => act(ev, () => dup(im)) }),
          el('button', { class: 'sp-lbtn danger', text: '✕', title: 'Löschen', onclick: ev => act(ev, () => del(im)) })))))));
  ov.addEventListener('mousedown', e => { if (e.target === ov) close(); });
  $('spriteModal').append(ov);
}

/* ---------- Bild bearbeiten: radieren, weissen Hintergrund wegrechnen, heller / dunkler ---------- */
function openImageEdit(src, onSave) {
  const im = new Image();
  im.onload = () => {
    const W = im.naturalWidth, H = im.naturalHeight;
    const work = document.createElement('canvas'); work.width = W; work.height = H;
    const wc = work.getContext('2d', { willReadFrequently: true }); wc.drawImage(im, 0, 0);
    const view = el('canvas', { class: 'ie-cv', width: W, height: H });
    const vc = view.getContext('2d');
    const st = { tool: 'erase', r: Math.max(3, Math.round(Math.max(W, H) / 30)), tol: 40, light: 0, hist: [], drag: null };
    const snap = () => { st.hist.push(wc.getImageData(0, 0, W, H)); if (st.hist.length > 30) st.hist.shift(); };
    // Helligkeit: -100 (dunkler) … +100 (heller), Durchsichtigkeit bleibt
    const output = () => {
      const out = document.createElement('canvas'); out.width = W; out.height = H;
      const oc = out.getContext('2d'); oc.drawImage(work, 0, 0);
      if (st.light) {
        const d = oc.getImageData(0, 0, W, H), a = d.data, k = st.light / 100;
        for (let i = 0; i < a.length; i += 4) for (let ch = 0; ch < 3; ch++) a[i + ch] = k > 0 ? a[i + ch] + (255 - a[i + ch]) * k : a[i + ch] * (1 + k);
        oc.putImageData(d, 0, 0);
      }
      return out;
    };
    const draw = () => { vc.clearRect(0, 0, W, H); vc.drawImage(output(), 0, 0); };
    const pos = e => { const r = view.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
    const dot = (x0, y0, x1, y1) => {
      wc.save(); wc.globalCompositeOperation = 'destination-out';
      wc.lineCap = 'round'; wc.lineWidth = st.r * 2; wc.beginPath(); wc.moveTo(x0, y0); wc.lineTo(x1, y1); wc.stroke();
      wc.restore(); draw();
    };
    view.addEventListener('pointerdown', e => { const [x, y] = pos(e); snap(); st.drag = [x, y]; dot(x, y, x, y); view.setPointerCapture(e.pointerId); });
    view.addEventListener('pointermove', e => { if (!st.drag) return; const [x, y] = pos(e); dot(st.drag[0], st.drag[1], x, y); st.drag = [x, y]; });
    view.addEventListener('pointerup', () => { st.drag = null; });
    const rng = (min, max, val, on, step = 1) => { const r = el('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(val) }); r.addEventListener('input', () => on(+r.value)); return r; };
    const lv = el('span', { class: 'sheet-tolv', text: '0' });
    const tv = el('span', { class: 'sheet-tolv', text: String(st.tol) });
    const rv = el('span', { class: 'sheet-tolv', text: String(st.r) });
    const close = () => { removeEventListener('keydown', onKey, true); ov.remove(); };
    const undo = () => { const h = st.hist.pop(); if (h) { wc.putImageData(h, 0, 0); draw(); } };
    const onKey = e => {
      const tag = e.target && e.target.tagName;
      e.stopImmediatePropagation();
      if (tag === 'INPUT') return;
      if ((e.metaKey || e.ctrlKey) && e.code === 'KeyZ') { e.preventDefault(); undo(); }
      else if (e.key === 'Escape') close();
    };
    addEventListener('keydown', onKey, true);
    const ov = el('div', { class: 'sp-own ie-ov' },
      el('div', { class: 'card ie-card' },
        el('div', { class: 'prog-head' }, el('b', { text: '✎ Bild bearbeiten' }),
          el('p', { class: 'hint', text: 'Mit der Maus wegradieren.' }),
          el('button', { class: 'btn solid', text: '↶ Zurück', title: 'Strg/Cmd+Z', onclick: undo }),
          el('button', { class: 'btn solid', text: 'Abbrechen', onclick: close }),
          el('button', { class: 'btn primary', text: 'Übernehmen', onclick: () => { const s = output().toDataURL('image/png'); close(); onSave(s); } })),
        el('div', { class: 'ie-body' },
          el('div', { class: 'ie-wrap' }, view),
          el('div', { class: 'ie-side' },
            el('div', { class: 'gt-title', text: 'Radieren' }),
            el('label', { class: 'sheet-row sheet-tol' }, el('span', { text: 'Grösse' }), rng(1, Math.max(20, Math.round(Math.max(W, H) / 4)), st.r, v => { st.r = v; rv.textContent = v; }), rv),
            el('div', { class: 'gt-title', text: 'Weisser Hintergrund' }),
            el('label', { class: 'sheet-row sheet-tol' }, el('span', { text: 'Toleranz' }), rng(5, 120, st.tol, v => { st.tol = v; tv.textContent = v; }, 5), tv),
            el('button', { class: 'btn solid', text: '🪄 Wegrechnen', onclick: async () => {
              snap();
              const im2 = new Image();
              im2.onload = () => { wc.clearRect(0, 0, W, H); wc.drawImage(im2, 0, 0); draw(); };
              im2.src = await removeWhiteBg(work.toDataURL('image/png'), st.tol);
            } }),
            el('div', { class: 'gt-title', text: 'Helligkeit' }),
            el('label', { class: 'sheet-row sheet-tol' }, el('span', { text: 'dunkler' }), rng(-100, 100, 0, v => { st.light = v; lv.textContent = (v > 0 ? '+' : '') + v; draw(); }, 5), el('span', { text: 'heller' })),
            el('p', { class: 'hint ie-lv' }, 'Helligkeit: ', lv)))));
    ov.addEventListener('mousedown', e => { if (e.target === ov) close(); });
    $('spriteModal').append(ov);
    const wrap = view.parentElement, fit = () => { const r = wrap.getBoundingClientRect(), k = Math.min((r.width - 20) / W, (r.height - 20) / H); view.style.width = W * k + 'px'; view.style.height = H * k + 'px'; };
    fit();
    draw();
  };
  im.src = src;
}

/* ---------- Bilder der Bewegungsabläufe ---------- */
function renderSpriteStrip() {
  const box = $('spFrames'), sp = spEd.sp;
  if (!box) return;
  box.innerHTML = '';
  if (sp.parts) {
    const strip = el('div', { class: 'sp-strip' });
    for (const [k, l] of PARTS) {
      const cv = el('canvas', { width: sp.w, height: sp.h });
      const c = cv.getContext('2d');
      c.globalAlpha = 0.18; drawPartsFigure(c, sp, { x: 0, y: k === 'headB' ? -1 : 1 }, 0, false, 0, null, 1, edFace()); c.globalAlpha = 1;
      drawFrame(c, partFrame(sp, k, curVar(k)));
      const choose = () => { finishPoly(); spEd.part = k; spSel(null); renderSpriteStrip(); renderSpriteProps(); drawSpriteEditor(); };
      const tile = el('div', { class: 'sp-thumb sp-part' + (spEd.part === k ? ' on' : ''), title: l, role: 'button', onclick: choose }, cv, el('span', { class: 'sp-plbl', text: l }));
      if (PART_VARS[k]) tile.append(...varCtl(k));
      strip.append(tile);
    }
    box.append(strip, el('div', { class: 'sp-fbtns' },
      el('label', { class: 'rs-check' }, el('input', { type: 'checkbox', checked: spEd.onion, onchange: e => { spEd.onion = e.target.checked; drawSpriteEditor(); } }), 'übrige Teile durchscheinen'),
      el('label', { class: 'rs-check', title: 'Umrisse der Standard-Figur zur Orientierung (nur ein- und ausblenden, nicht veränderbar)' }, el('input', { type: 'checkbox', checked: spEd.guides, onchange: e => { spEd.guides = e.target.checked; drawSpriteEditor(); } }), 'Hilfskonturen'),
      el('div', { id: 'spBody' })));
    renderBodyPick();
    return;
  }
  const tabs = el('div', { class: 'sp-tabs' }, Object.entries(ANIMS).map(([k, l]) => el('button', {
    class: 'ptab' + (spEd.anim === k ? ' active' : ''), text: `${l} (${sp.anims[k].length})`,
    onclick: () => { finishPoly(); spEd.anim = k; spEd.fi = 0; spSel(null); spEd.prevAnim = k; renderSpriteStrip(); renderSpriteProps(); renderPreviewCtl(); drawSpriteEditor(); },
  })));
  const strip = el('div', { class: 'sp-strip' });
  sp.anims[spEd.anim].forEach((f, i) => {
    const cv = el('canvas', { width: sp.w, height: sp.h });
    drawFrame(cv.getContext('2d'), f);
    strip.append(el('button', { class: 'sp-thumb' + (i === spEd.fi ? ' on' : ''), title: 'Bild ' + (i + 1), onclick: () => { finishPoly(); spEd.fi = i; spSel(null); renderSpriteStrip(); renderSpriteProps(); drawSpriteEditor(); } },
      cv, el('span', { text: String(i + 1) })));
  });
  const list = sp.anims[spEd.anim];
  const btns = el('div', { class: 'sp-fbtns' },
    el('button', { class: 'btn solid', text: '＋ Bild', title: 'Kopie des aktuellen Bildes dahinter einfügen', onclick: () => {
      spSnap();
      const copy = JSON.parse(JSON.stringify(list[spEd.fi] || { shapes: [] }));
      for (const s of copy.shapes) s.id = sid();
      list.splice(spEd.fi + 1, 0, copy); spEd.fi++; spSel(null); spChanged(true);
    } }),
    el('button', { class: 'btn solid', text: '◀', title: 'Bild nach vorne', disabled: spEd.fi === 0, onclick: () => { spSnap(); [list[spEd.fi - 1], list[spEd.fi]] = [list[spEd.fi], list[spEd.fi - 1]]; spEd.fi--; spChanged(true); } }),
    el('button', { class: 'btn solid', text: '▶', title: 'Bild nach hinten', disabled: spEd.fi >= list.length - 1, onclick: () => { spSnap(); [list[spEd.fi + 1], list[spEd.fi]] = [list[spEd.fi], list[spEd.fi + 1]]; spEd.fi++; spChanged(true); } }),
    el('button', { class: 'btn solid danger', text: '✕ Bild', title: 'Dieses Bild löschen', disabled: list.length <= 1, onclick: () => { spSnap(); list.splice(spEd.fi, 1); spEd.fi = Math.max(0, spEd.fi - 1); spSel(null); spChanged(true); } }),
    el('label', { class: 'rs-check' }, el('input', { type: 'checkbox', checked: spEd.onion, onchange: e => { spEd.onion = e.target.checked; drawSpriteEditor(); } }), 'vorheriges Bild durchscheinen'));
  box.append(tabs, strip, btns);
}

// Varianten von Gesicht / Auge direkt in der Kachel: ‹ 1/3 › ＋ (Kopie der aktuellen) · ✕ in der Ecke löscht (ab 2)
// im Gespräch per Block „Gesicht“ wählbar
function varCtl(k) {
  const sp = spEd.sp, n = varCount(sp, k), cur = curVar(k);
  const act = (ev, fn) => { ev.stopPropagation(); finishPoly(); spEd.part = k; spSel(null); fn(); };
  const pick = v => { spEd.var[k] = v; renderSpriteStrip(); renderSpriteProps(); drawSpriteEditor(); };
  const b = (cls, text, title, fn, off) => el('span', { class: 'sp-vb ' + cls + (off ? ' off' : ''), text, title, onclick: ev => { if (!off) act(ev, fn); else ev.stopPropagation(); } });
  const row = el('div', { class: 'sp-vctl' },
    b('prev', '‹', 'vorherige', () => pick(cur > 1 ? cur - 1 : n), n < 2),
    el('span', { class: 'sp-vn', text: `${cur}/${n}` }),
    b('next', '›', 'nächste', () => pick(cur < n ? cur + 1 : 1), n < 2),
    b('add', '＋', `Neues ${PART_VARS[k]} (Kopie von ${cur})`, () => {
      spSnap();
      const copy = JSON.parse(JSON.stringify(partFrame(sp, k, cur)));
      const reid = list => list.forEach(x => { x.id = sid(); if (x.shapes) reid(x.shapes); });
      reid(copy.shapes);
      ((sp.alt || (sp.alt = {}))[k] || (sp.alt[k] = [])).push(copy);
      spEd.var[k] = varCount(sp, k); spChanged(true);
    }));
  const del = cur > 1 ? b('del', '✕', `${PART_VARS[k]} ${cur} löschen`, () => {
    if (!confirm(`${PART_VARS[k]} ${cur} löschen? Die Nummern danach rücken nach.`)) return;
    spSnap(); sp.alt[k].splice(cur - 2, 1); spEd.var[k] = cur - 1; spChanged(true);
  }) : '';
  return [row, del];
}

/* ---------- Eigenschaften (Farben, Linie, Ebene) ---------- */
function renderSpriteProps() {
  const box = $('spProps');
  if (!box) return;
  box.innerHTML = '';
  renderLayers();
  const many = selList();
  if (many.length > 1) {   // Mehrfachauswahl: gruppieren oder löschen
    box.append(el('div', { class: 'gt-title', text: many.length + ' Formen ausgewählt' }),
      el('button', { class: 'btn primary', text: 'Gruppieren', style: 'width:100%;margin-bottom:6px', title: 'Zu einer Gruppe zusammenfassen (lässt sich wieder auflösen)', onclick: mergeSel }),
      el('button', { class: 'btn solid danger', text: '✕ Löschen', style: 'width:100%', onclick: () => { spSnap(); spRemove(many); spSel(null); spChanged(true); } }),
      el('p', { class: 'hint', text: 'Shift+Klick = Form dazunehmen oder weglassen · Rahmen ziehen = mehrere auswählen.' }));
    return;
  }
  const s = selShape();
  // nichts ausgewählt: keine Werkzeuge, nur ein Hinweis
  if (!s) { box.append(el('p', { class: 'hint', text: 'Form oder Ebene anklicken, um sie zu bearbeiten. Shift+Klick oder Rahmen ziehen = mehrere auswählen.' })); return; }
  // bei Gruppen gelten Farben für alle Teile; angezeigt wird die erste Form
  const setDeep = (o, k, v) => { if (o.t === 'group') o.shapes.forEach(c => setDeep(c, k, v)); else o[k] = v; };
  const leaf = o => (o.t === 'group' ? (o.shapes.map(leaf).find(Boolean) || null) : o);
  const L = leaf(s) || {};
  const apply = (k, v) => { spEd[k] = v; spSnap(); setDeep(s, k, v); spChanged(false); renderSpriteStrip(); renderLayers(); };
  if (s.t === 'group') {   // Gruppen selbst werden nicht bearbeitet – nur aufgelöst; ihre Formen einzeln anklicken
    box.append(el('div', { class: 'gt-title', text: shapeName(s) }),
      el('button', { class: 'btn solid', text: 'Gruppe auflösen', style: 'width:100%;margin-bottom:6px', title: 'Wieder in die einzelnen Formen aufteilen', onclick: splitSel }),
      el('p', { class: 'hint', text: 'Zum Bearbeiten eine Form der Gruppe anklicken – auf der Zeichenfläche oder in den Ebenen.' }));
    return;
  }
  box.append(el('div', { class: 'gt-title', text: shapeName(s) }));
  if (s.t !== 'image') {
    // Farbwähler: sofort sichtbar beim Ziehen im Picker; gespeichert beim Schliessen
    let snapped = false;
    const live = (k, v) => { spEd[k] = v; if (!snapped) { spSnap(); snapped = true; } setDeep(s, k, v); sprVersion++; drawSpriteEditor(); };
    const done = () => { snapped = false; scheduleSave(); renderSpriteStrip(); renderLayers(); };
    const fillOn = !!L.fill, strokeOn = !!L.stroke && L.sw > 0;
    const fc = el('input', { type: 'color', value: toHex(L.fill || spEd.fill || '#5b8dd9'), disabled: !fillOn });
    fc.addEventListener('input', () => live('fill', fc.value));
    fc.addEventListener('change', () => { live('fill', fc.value); done(); });
    const sc = el('input', { type: 'color', value: toHex(L.stroke || spEd.stroke || '#2b2b33'), disabled: !strokeOn });
    sc.addEventListener('input', () => live('stroke', sc.value));
    sc.addEventListener('change', () => { live('stroke', sc.value); done(); });
    // Linienbreite 0.25–4 px in Viertelschritten
    const swVal = el('span', { class: 'sp-val', text: '' });
    const swR = el('input', { type: 'range', class: 'slot-range', min: '0.25', max: '4', step: '0.25', value: String(Math.min(4, Math.max(0.25, L.sw || spEd.lastSw || 1))), disabled: !strokeOn });
    const swShow = () => { swVal.textContent = (+swR.value).toLocaleString('de-CH') + ' px'; swR.style.setProperty('--v', ((swR.value - 0.25) / 3.75 * 100) + '%'); };
    swShow();
    swR.addEventListener('input', () => { swShow(); spEd.lastSw = +swR.value; live('sw', +swR.value); });
    swR.addEventListener('change', done);
    const check = (on, label, onchange) => el('label', { class: 'sp-onoff' + (on ? '' : ' off') }, el('input', { type: 'checkbox', checked: on, onchange }), el('span', { text: label }));
    if (s.t !== 'line') box.append(el('div', { class: 'sp-prop' },
      check(fillOn, 'Füllung', e => { apply('fill', e.target.checked ? fc.value : null); renderSpriteProps(); }), fc));
    box.append(
      el('div', { class: 'sp-prop' },
        check(strokeOn, 'Linie', e => { if (e.target.checked) { setDeep(s, 'sw', +swR.value); apply('stroke', sc.value); } else apply('stroke', null); renderSpriteProps(); }), sc),
      el('div', { class: 'sp-prop' + (strokeOn ? '' : ' off') }, el('span', { text: 'Linienbreite' }), swR, swVal));
    if (s.t === 'rect') {
      const rr = el('input', { type: 'range', class: 'slot-range', min: '0', max: '30', step: '1', value: String(s.r || 0) });
      rr.style.setProperty('--v', ((s.r || 0) / 30 * 100) + '%');
      rr.addEventListener('input', () => { rr.style.setProperty('--v', (rr.value / 30 * 100) + '%'); live('r', +rr.value); });
      rr.addEventListener('change', done);
      box.append(el('div', { class: 'sp-prop' }, el('span', { text: 'Ecken rund' }), rr));
    }
  }
  if (s.t === 'image') box.append(el('button', { class: 'btn solid', text: '✎ Bild bearbeiten', style: 'width:100%;margin-bottom:6px', title: 'Radieren, weissen Hintergrund wegrechnen, heller oder dunkler', onclick: () => editLayerImage(s) }));
  box.append(
    spEd.sp.parts ? '' : el('button', { class: 'btn solid', text: 'In alle Bilder dieses Ablaufs kopieren', style: 'width:100%;margin-top:6px', onclick: () => {
      spSnap();
      spEd.sp.anims[spEd.anim].forEach((f, k) => { if (k !== spEd.fi) { const c = JSON.parse(JSON.stringify(s)); c.id = sid(); f.shapes.push(c); } });
      spChanged(true);
    } }));
  box.append(el('p', { class: 'hint', text: 'Duplizieren und Löschen bei den Ebenen · Entf löscht · Pfeiltasten verschieben (Shift: 5) · an Ecken oder Seiten ziehen = Grösse (Ecke mit Shift: gleiche Proportionen) · Kreis oben ziehen = drehen (Shift: 15°) · Shift+Klick = mehrere auswählen.' }));
}
// Gruppieren: ausgewählte Formen → eine Gruppe (Reihenfolge bleibt), an der Stelle der vordersten
function mergeSel() {
  const list = selList();
  if (list.length < 2) return;
  const sh = spFind(list[0].id).arr;
  if (!list.every(k => sh.includes(k))) { toast('Nur Formen aus derselben Ebene gruppieren', 1600); return; }
  spSnap();
  const at = Math.max(...list.map(k => sh.indexOf(k))) - (list.length - 1);
  for (const k of list) sh.splice(sh.indexOf(k), 1);
  const g = { id: sid(), t: 'group', shapes: list };
  sh.splice(at, 0, g);
  spSel(g.id); spChanged(true);
}
function splitSel() {
  const s = selShape();
  if (!s || s.t !== 'group') return;
  const sh = spFind(s.id).arr;
  spSnap();
  const i = sh.indexOf(s);
  sh.splice(i, 1, ...s.shapes);
  spEd.sel = s.shapes[0] ? s.shapes[0].id : null; spEd.more = s.shapes.slice(1).map(k => k.id);
  spChanged(true);
}

/* ---------- Ebenen: alle Formen des Teils/Bildes, oben = vorne; ziehen = Reihenfolge ---------- */
const SHAPE_NAMES = { rect: 'Rechteck', ellipse: 'Ellipse', line: 'Linie', image: 'Bild' };
const shapeName = k => k.t === 'group' ? `Gruppe (${k.shapes.length})` : k.t === 'path' ? (k.closed ? 'Vieleck' : 'Freihand') : SHAPE_NAMES[k.t] || 'Form';
function shapeThumb(k) {
  const cv = el('canvas', { width: 28, height: 28 }), c = cv.getContext('2d'), b = shapeBox(k);
  const z = Math.min(24 / Math.max(1, b.w), 24 / Math.max(1, b.h), 3);
  c.translate(14 - (b.x + b.w / 2) * z, 14 - (b.y + b.h / 2) * z); c.scale(z, z);
  drawShape(c, k.hidden ? { ...k, hidden: false } : k);
  return cv;
}
// Auge: Ebene ein-/ausblenden (ausgeblendet = auch im Spiel unsichtbar)
const EYE_ON = '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><path d="M4 4l16 16"/></svg>';
function eyeBtn(k) {
  const b = el('button', { class: 'sp-eye' + (k.hidden ? ' off' : ''), title: k.hidden ? 'Einblenden' : 'Ausblenden', onclick: e => {
    e.stopPropagation(); spSnap();
    if (k.hidden) delete k.hidden; else k.hidden = true;
    spChanged(true);
  } });
  b.innerHTML = k.hidden ? EYE_OFF : EYE_ON;
  return b;
}
// Ebene: bearbeiten (nur Bilder), duplizieren, löschen
function layerBtns(k, arr) {
  const b = (text, title, fn, cls) => el('button', { class: 'sp-lbtn' + (cls ? ' ' + cls : ''), text, title, onclick: e => { e.stopPropagation(); fn(); } });
  return [
    k.t === 'image' ? b('✎', 'Bild bearbeiten (radieren, Hintergrund, Helligkeit)', () => editLayerImage(k)) : el('span', { class: 'sp-lbtn sp-lgap' }),
    b('⧉', 'Duplizieren', () => { spSnap(); const c = JSON.parse(JSON.stringify(k)); spReid([c]); moveShape(c, 6, 6); arr.splice(arr.indexOf(k) + 1, 0, c); spSel(c.id); spChanged(true); }),
    b('✕', 'Löschen', () => { spSnap(); spRemove([k]); spSel(null); spChanged(true); }, 'danger'),
  ];
}
function editLayerImage(k) {
  openImageEdit(k.src, src => { spSnap(); k.src = src; spChanged(true); });
}
function renderLayers() {
  const box = $('spLayers');
  if (!box) return;
  box.innerHTML = '';
  const sh = curFrame().shapes, ids = selIds();
  // neu ausgewählte Form in einer Gruppe: Gruppe einmal automatisch aufklappen
  const key = ids.join();
  if (key && spEd.autoOpen !== key) {
    spEd.autoOpen = key;
    for (const k of sh) if (k.t === 'group' && k.shapes.some(c => ids.includes(c.id))) (spEd.open || (spEd.open = {}))[k.id] = true;
  }
  box.append(el('div', { class: 'gt-title', text: 'Ebenen' }));
  if (!sh.length) { box.append(el('p', { class: 'hint', text: 'Noch keine Formen.' })); return; }
  const list = el('div', { class: 'sp-layers' });
  let dragI = null;
  [...sh].reverse().forEach(k => {
    const i = sh.indexOf(k);
    const row = el('div', { class: 'sp-layer' + (ids.includes(k.id) ? ' on' : '') + (k.hidden ? ' hid' : ''), draggable: 'true',
      onclick: e => { if (e.shiftKey) spToggleSel(k.id); else spSel(k.id); renderSpriteProps(); drawSpriteEditor(); } },
      el('span', { class: 'sp-grip', text: '⋮⋮' }),
      k.t === 'group' ? el('button', { class: 'sp-fold', text: spEd.open && spEd.open[k.id] ? '▾' : '▸', title: 'Aus- oder einklappen', onclick: e => { e.stopPropagation(); (spEd.open || (spEd.open = {}))[k.id] = !(spEd.open[k.id]); renderLayers(); } }) : '',
      shapeThumb(k), el('span', { class: 'sp-lname', text: shapeName(k) }),
      eyeBtn(k), ...layerBtns(k, sh),
      el('button', { class: 'sp-lbtn', text: '▲', title: 'Nach vorne', disabled: i === sh.length - 1, onclick: e => { e.stopPropagation(); spSnap(); sh.splice(i, 1); sh.splice(i + 1, 0, k); spChanged(true); } }),
      el('button', { class: 'sp-lbtn', text: '▼', title: 'Nach hinten', disabled: i === 0, onclick: e => { e.stopPropagation(); spSnap(); sh.splice(i, 1); sh.splice(i - 1, 0, k); spChanged(true); } }));
    // Ziehen: Linie zeigt, wo die Ebene hinfällt (obere Hälfte = davor, untere = dahinter)
    row.addEventListener('dragstart', e => { dragI = i; row.classList.add('drag'); list.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); });
    row.addEventListener('dragend', () => { row.classList.remove('drag'); list.classList.remove('dragging'); list.querySelectorAll('.over-top,.over-bot').forEach(r => r.classList.remove('over-top', 'over-bot')); });
    const half = e => { const r = row.getBoundingClientRect(); return e.clientY < r.top + r.height / 2 ? 'top' : 'bot'; };
    row.addEventListener('dragover', e => {
      if (dragI === null) return;
      e.preventDefault();
      list.querySelectorAll('.over-top,.over-bot').forEach(r => r !== row && r.classList.remove('over-top', 'over-bot'));
      const h = half(e);
      row.classList.toggle('over-top', h === 'top'); row.classList.toggle('over-bot', h === 'bot');
    });
    row.addEventListener('drop', e => {
      e.preventDefault();
      const h = half(e);
      row.classList.remove('over-top', 'over-bot');
      if (dragI === null) return;
      // in der Anzeige (oben = vorne) einsetzen, dann zurück in die Zeichenreihenfolge
      const vis = [...sh].reverse(), m = sh[dragI];
      vis.splice(vis.indexOf(m), 1);
      let at = vis.indexOf(k); if (h === 'bot') at++;
      vis.splice(at, 0, m);
      const next = vis.reverse();
      dragI = null;
      if (next.every((x, j) => x === sh[j])) return;
      spSnap(); sh.splice(0, sh.length, ...next); spChanged(true);
    });
    list.append(row);
    // aufgeklappte Gruppe: ihre Formen eingerückt darunter (oben = vorne), mit Auge
    if (k.t === 'group' && spEd.open && spEd.open[k.id]) {
      const kids = el('div', { class: 'sp-kids' });
      for (const c of [...k.shapes].reverse()) kids.append(el('div', { class: 'sp-layer sp-kid' + (c.hidden ? ' hid' : '') + (ids.includes(c.id) ? ' on' : ''), onclick: e => { if (e.shiftKey) spToggleSel(c.id); else spSel(c.id); renderSpriteProps(); drawSpriteEditor(); } },
        shapeThumb(c), el('span', { class: 'sp-lname', text: shapeName(c) }), eyeBtn(c), ...layerBtns(c, k.shapes)));
      list.append(kids);
    }
  });
  box.append(list);
}

/* ---------- Vorschau ---------- */
// Figur (Kind / Erwachsen, m / w): bestimmt die Hilfskonturen
function renderBodyPick() {
  const box = $('spBody'), sp = spEd.sp;
  if (!box) return;
  box.innerHTML = '';
  box.className = 'sp-tabs sp-body-pick';
  for (const k of SPR_BODIES) box.append(el('button', { class: 'ptab' + (spBody(sp) === k ? ' active' : ''), text: BODY[k].label, title: 'Hilfskonturen für ' + BODY[k].label, onclick: () => {
    spSnap(); sp.body = k; scheduleSave(); renderBodyPick(); drawSpriteEditor();
  } }));
}
function renderPreviewCtl() {
  const box = $('spPrevCtl'), sp = spEd.sp;
  if (!box) return;
  box.innerHTML = '';
  const fps = el('input', { type: 'range', min: '1', max: '16', step: '1', value: String(sp.fps || 6) });
  fps.addEventListener('input', () => { sp.fps = +fps.value; lbl.textContent = sp.fps + ' Bilder/s'; scheduleSave(); });
  const lbl = el('span', { text: (sp.fps || 6) + ' Bilder/s' });
  const tabs = el('div', { class: 'sp-tabs' }, Object.entries(ANIMS).map(([k, l]) => el('button', { class: 'ptab' + (spEd.prevAnim === k ? ' active' : ''), text: l, onclick: () => { spEd.prevAnim = k; renderPreviewCtl(); } })));
  const look = [el('div', { class: 'gt-title', text: 'Figur im Spiel' }), ...sizeRow(sp, () => sprVersion++)];
  if (sp.parts) { box.append(tabs, ...look); return; }
  box.append(
    tabs, ...look,
    el('div', { class: 'sp-prop' }, el('span', { text: 'Tempo' }), fps, lbl),
    el('label', { class: 'rs-check' }, el('input', { type: 'checkbox', checked: sp.flip !== false, onchange: e => { sp.flip = e.target.checked; scheduleSave(); } }), 'nach links gespiegelt laufen'));
}
function drawSpritePreview() {
  const cv = $('spPreview');
  if (!cv) return;
  const c = cv.getContext('2d'), sp = spEd.sp, W = cv.width, H = cv.height;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = '#8cc46c'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#78ae5a'; for (let i = 0; i < 9; i++) c.fillRect(20 + i * 34, 128 + (i % 3) * 7, 3, 7);
  if (sp.parts) {
    // vier Richtungen nebeneinander: vorne, rechts, hinten, links – die fünfte läuft und dreht sich alle 2 s im Gegenuhrzeigersinn weiter
    const t = performance.now() / 1000, k = 1.5, w = sp.w * SPR_SCALE * k, h = sp.h * SPR_SCALE * k, moving = spEd.prevAnim === 'walk';
    const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];
    [...DIRS, DIRS[Math.floor(t / 2) % 4]].forEach(([dx, dy], i) => {
      const x = 32 + i * 64, y = 140;
      if (i === 4) { c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(x - 30, 8, 60, 140); }
      c.fillStyle = 'rgba(40,60,30,0.22)'; c.beginPath(); c.ellipse(x, y, 20, 7, 0, 0, Math.PI * 2); c.fill();
      c.save(); c.translate(x - w / 2, y - h); c.scale(SPR_SCALE * k, SPR_SCALE * k);
      drawPartsFigure(c, sp, { x: dx, y: dy }, t * 9, moving || i === 4, t, null, 1, edFace(), { arm: sp.arms ?? 1, eye: sp.eyes ?? 1 });
      c.restore();
    });
    return;
  }
  const list = sp.anims[spEd.prevAnim];
  if (!list.length) return;
  const t = performance.now() / 1000;
  const i = Math.floor(t * (sp.fps || 6)) % list.length;
  const fc = frameCanvas(sp, spEd.prevAnim, i);
  const k = 2;   // Vorschau doppelt so gross wie im Spiel
  const w = sp.w * SPR_SCALE * k, h = sp.h * SPR_SCALE * k;
  c.fillStyle = 'rgba(40,60,30,0.22)'; c.beginPath(); c.ellipse(W / 2, 143, 26, 8, 0, 0, Math.PI * 2); c.fill();
  c.drawImage(fc, W / 2 - w / 2, 143 - h, w, h);
  c.fillStyle = 'rgba(0,0,0,0.45)'; c.font = '700 12px system-ui'; c.fillText(`Bild ${i + 1}/${list.length}`, 10, 18);
}

/* ---------- Zeichenfläche ---------- */
function shapeBox(s) {
  if (s.t === 'group') {
    const bs = s.shapes.map(shapeBox);
    if (!bs.length) return { x: 0, y: 0, w: 0, h: 0 };
    const x = Math.min(...bs.map(b => b.x)), y = Math.min(...bs.map(b => b.y));
    return { x, y, w: Math.max(...bs.map(b => b.x + b.w)) - x, h: Math.max(...bs.map(b => b.y + b.h)) - y };
  }
  if (s.pts) {
    const xs = s.pts.map(p => p[0]), ys = s.pts.map(p => p[1]);
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }
  if (s.rot) {   // gedrehte Form: umschliessendes Rechteck der Ecken
    const cx = s.x + s.w / 2, cy = s.y + s.h / 2, co = Math.cos(s.rot), si = Math.sin(s.rot);
    const hw = Math.abs(s.w) / 2, hh = Math.abs(s.h) / 2;
    const ew = Math.abs(hw * co) + Math.abs(hh * si), eh = Math.abs(hw * si) + Math.abs(hh * co);
    return { x: cx - ew, y: cy - eh, w: 2 * ew, h: 2 * eh };
  }
  return { x: Math.min(s.x, s.x + s.w), y: Math.min(s.y, s.y + s.h), w: Math.abs(s.w), h: Math.abs(s.h) };
}
function moveShape(s, dx, dy) {
  if (s.t === 'group') { for (const k of s.shapes) moveShape(k, dx, dy); return; }
  if (s.pts) s.pts = s.pts.map(([x, y]) => [x + dx, y + dy]);
  else { s.x += dx; s.y += dy; }
}
// Form um (cx, cy) drehen: Punkte werden gedreht, Rechteck/Ellipse/Bild bekommen einen Winkel
function rotateShape(s, cx, cy, a) {
  const co = Math.cos(a), si = Math.sin(a), rp = (x, y) => [cx + (x - cx) * co - (y - cy) * si, cy + (x - cx) * si + (y - cy) * co];
  if (s.t === 'group') { for (const k of s.shapes) rotateShape(k, cx, cy, a); return; }
  if (s.pts) { s.pts = s.pts.map(([x, y]) => rp(x, y)); return; }
  const [nx, ny] = rp(s.x + s.w / 2, s.y + s.h / 2);
  s.x = nx - s.w / 2; s.y = ny - s.h / 2;
  s.rot = ((s.rot || 0) + a) % (Math.PI * 2);
  if (Math.abs(s.rot) < 1e-6) delete s.rot;
}
function normShape(s) {
  if (s.pts || s.t === 'group') return;
  if (s.w < 0) { s.x += s.w; s.w = -s.w; }
  if (s.h < 0) { s.y += s.h; s.h = -s.h; }
}
function drawSpriteEditor() {
  const cv = $('spCanvas');
  if (!cv || !spEd) return;
  const c = cv.getContext('2d'), sp = spEd.sp, Z = cv.width / sp.w;   // Pixel pro Sprite-Pixel (wächst mit dem Zoom)
  c.setTransform(1, 0, 0, 1, 0, 0);
  // Schachbrett = durchsichtig
  for (let y = 0; y < cv.height; y += 16) for (let x = 0; x < cv.width; x += 16) { c.fillStyle = ((x + y) / 16) % 2 ? '#efefef' : '#ffffff'; c.fillRect(x, y, 16, 16); }
  c.setTransform(Z, 0, 0, Z, 0, 0);
  // Hilfslinien: Mitte und Boden (Füsse)
  c.strokeStyle = 'rgba(63,107,53,0.35)'; c.lineWidth = 1 / Z; c.setLineDash([4 / Z, 3 / Z]);
  c.beginPath(); c.moveTo(sp.w / 2, 0); c.lineTo(sp.w / 2, sp.h); c.moveTo(0, sp.h - 4); c.lineTo(sp.w, sp.h - 4); c.stroke(); c.setLineDash([]);
  if (sp.parts) {
    // übrige Teile blass, gespiegeltes Gegenstück etwas deutlicher
    const k = spEd.part, dir = { x: 0, y: k === 'headB' ? -1 : 1 };
    const res = Math.min(16, Math.round(Z));
    if (spEd.onion) { c.save(); c.globalAlpha = 0.22; drawPartsFigure(c, sp, dir, 0, false, 0, (p, m) => p !== k, res, edFace()); c.restore(); }
    if (PART_MIRROR[k]) { c.save(); c.globalAlpha = 0.4; drawPartsFigure(c, sp, dir, 0, false, 0, (p, m) => p === k && m, res, edFace()); c.restore(); }
    if (spEd.guides) drawGuides(c, k, Z);
  } else {
    const list = sp.anims[spEd.anim];
    if (spEd.onion && spEd.fi > 0) { c.save(); c.globalAlpha = 0.22; drawFrame(c, list[spEd.fi - 1]); c.restore(); }
  }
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
  const many = selList();
  if (many.length > 1) {
    c.strokeStyle = 'rgba(63,107,53,0.55)'; c.lineWidth = 1 / Z; c.setLineDash([3 / Z, 3 / Z]);
    for (const k of many) { const b = shapeBox(k); c.strokeRect(b.x, b.y, b.w, b.h); }
    c.setLineDash([]);
  }
  const dm = spEd.drag && spEd.drag.kind === 'marquee' ? spEd.drag : null;
  if (dm) {
    c.fillStyle = 'rgba(63,107,53,0.08)'; c.strokeStyle = 'rgba(63,107,53,0.6)'; c.lineWidth = 1 / Z;
    c.fillRect(Math.min(dm.x0, dm.x), Math.min(dm.y0, dm.y), Math.abs(dm.x - dm.x0), Math.abs(dm.y - dm.y0));
    c.strokeRect(Math.min(dm.x0, dm.x), Math.min(dm.y0, dm.y), Math.abs(dm.x - dm.x0), Math.abs(dm.y - dm.y0));
  }
  const s = selShape();
  if (s) {
    // dezenter Rahmen + 8 Griffe (Ecken und Seiten)
    const b = shapeBox(s);
    c.strokeStyle = 'rgba(63,107,53,0.45)'; c.lineWidth = 1 / Z; c.setLineDash([3 / Z, 3 / Z]);
    c.strokeRect(b.x, b.y, b.w, b.h); c.setLineDash([]);
    if (s.t === 'group') return;   // Gruppe: nur Rahmen, keine Griffe
    const hs = 7 / Z;
    const [rx, ry] = rotHandle(b);
    c.strokeStyle = 'rgba(63,107,53,0.45)'; c.lineWidth = 1 / Z;
    c.beginPath(); c.moveTo(b.x + b.w / 2, b.y); c.lineTo(rx, ry); c.stroke();
    c.beginPath(); c.arc(rx, ry, 4.5 / Z * 1.4, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill();
    c.strokeStyle = 'rgba(63,107,53,0.8)'; c.lineWidth = 1.2 / Z; c.stroke();
    // kleiner Drehpfeil im Kreis
    c.beginPath(); c.arc(rx, ry, 2.4 / Z * 1.4, -Math.PI * 0.9, Math.PI * 0.5); c.stroke();
    for (const [, hx, hy] of handlePts(b)) {
      c.fillStyle = '#fff'; c.fillRect(hx - hs / 2, hy - hs / 2, hs, hs);
      c.strokeStyle = 'rgba(63,107,53,0.8)'; c.lineWidth = 1.2 / Z; c.strokeRect(hx - hs / 2, hy - hs / 2, hs, hs);
    }
  }
}
// Hilfskonturen: Umrisse der Standard-Figur (fest, nur zur Orientierung); aktuelles Teil deutlicher
const guideCache = {};
const guideParts = body => guideCache[body] || (guideCache[body] = defaultParts({}, body));
function drawGuides(c, k, Z) {
  const GUIDE_PARTS = guideParts(spBody(spEd.sp));
  const back = k === 'headB';
  const order = ['leg', 'arm', 'torso', back ? 'headB' : 'headF'].concat(back ? [] : ['eye']);
  c.save(); c.setLineDash([2.5 / Z, 2 / Z]);
  for (const part of order) {
    const strong = part === k;
    const col = strong ? 'rgba(40,100,190,0.8)' : 'rgba(40,100,190,0.32)', sw = (strong ? 1.6 : 1.1) / Z;
    const draw = () => { for (const g of GUIDE_PARTS[part].shapes) drawShape(c, { ...g, fill: null, stroke: col, sw, closed: true }); };
    draw();
    if (PART_MIRROR[part]) { c.save(); c.translate(SPR_W, 0); c.scale(-1, 1); draw(); c.restore(); }
  }
  c.restore();
}
// Griffe: [Name, x, y] – n/s/e/w = Seiten, Kombinationen = Ecken
function handlePts(b) {
  const x0 = b.x, x1 = b.x + b.w, y0 = b.y, y1 = b.y + b.h, xm = (x0 + x1) / 2, ym = (y0 + y1) / 2;
  return [['nw', x0, y0], ['n', xm, y0], ['ne', x1, y0], ['e', x1, ym], ['se', x1, y1], ['s', xm, y1], ['sw', x0, y1], ['w', x0, ym]];
}
const ROT_OFF = 8;   // Abstand des Dreh-Griffs über der Form (Sprite-Pixel)
const rotHandle = b => [b.x + b.w / 2, b.y - ROT_OFF * zk()];
function handleAt(s, x, y) {
  if (!s || s.t === 'group') return null;
  const tol = 3.5 * zk();
  const [rx, ry] = rotHandle(shapeBox(s));
  if (Math.hypot(x - rx, y - ry) <= tol) return 'rot';
  for (const [h, hx, hy] of handlePts(shapeBox(s))) if (Math.abs(x - hx) <= tol && Math.abs(y - hy) <= tol) return h;
  return null;
}
const HANDLE_CURSOR = { rot: 'grab', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize' };
function spPos(cv, e) { const r = cv.getBoundingClientRect(), sp = spEd.sp; return [(e.clientX - r.left) / r.width * sp.w, (e.clientY - r.top) / r.height * sp.h]; }
// Griff-Grössen bleiben auf dem Bildschirm gleich, egal wie stark gezoomt
const zk = () => 1 / (spEd && spEd.z || 1);
/* ---------- Malfläche zoomen: + / −, Strg/Cmd + Mausrad; eingezoomt mit Scrollen verschieben ---------- */
function setZoom(z, ax, ay) {
  const cv = $('spCanvas'), st = $('spStage'), sp = spEd.sp;
  if (!cv || !st) return;
  z = Math.min(8, Math.max(1, Math.round(z * 100) / 100));
  // Punkt unter der Maus (oder Mitte) soll an derselben Stelle bleiben
  const r = cv.getBoundingClientRect(), sr = st.getBoundingClientRect();
  const fx = ax === undefined ? 0.5 : (ax - r.left) / r.width, fy = ay === undefined ? 0.5 : (ay - r.top) / r.height;
  const vx = ax === undefined ? sr.width / 2 : ax - sr.left, vy = ay === undefined ? sr.height / 2 : ay - sr.top;
  spEd.z = z;
  st.classList.toggle('zoomed', z > 1);
  if (z === 1) { cv.style.width = cv.style.height = ''; }
  else {
    const W = st.clientWidth - 24, H = st.clientHeight - 24, fw = Math.min(W, H * sp.w / sp.h);
    cv.style.width = Math.round(fw * z) + 'px'; cv.style.height = Math.round(fw * z * sp.h / sp.w) + 'px';
  }
  const k = Math.min(z, 4);   // schärfer zeichnen, wenn gezoomt
  cv.width = Math.round(sp.w * SPR_ZOOM * k); cv.height = Math.round(sp.h * SPR_ZOOM * k);
  const nr = cv.getBoundingClientRect();
  st.scrollLeft += (nr.left + fx * nr.width) - (sr.left + vx);
  st.scrollTop += (nr.top + fy * nr.height) - (sr.top + vy);
  const l = $('spZoomLbl'); if (l) l.textContent = Math.round(z * 100) + ' %';
  drawSpriteEditor();
}
function bindZoom(cv) {
  spEd.z = 1;
  $('spStage').addEventListener('wheel', e => {
    if (!(e.ctrlKey || e.metaKey)) return;   // ohne Taste: normal scrollen
    e.preventDefault();
    setZoom(spEd.z * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
  }, { passive: false });
}
// Treffer: oberste sichtbare Form – in Gruppen die Form darin (Gruppen selbst werden nicht bearbeitet)
function hitShape(x, y, shapes = curFrame().shapes) {
  for (let i = shapes.length - 1; i >= 0; i--) {
    const k = shapes[i];
    if (k.hidden) continue;
    if (k.t === 'group') { const h = hitShape(x, y, k.shapes); if (h) return h; continue; }
    const b = shapeBox(k);
    if (x >= b.x - 2 && x <= b.x + b.w + 2 && y >= b.y - 2 && y <= b.y + b.h + 2) return k;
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
    curFrame().shapes.push(s); spSel(s.id); spChanged(true);
  } else drawSpriteEditor();
}
function bindSpriteCanvas(cv) {
  cv.addEventListener('pointerdown', e => {
    const [x, y] = spPos(cv, e), t = spEd.tool;
    cv.setPointerCapture(e.pointerId);
    if (t === 'select') {
      const s = selShape();
      if (s) {
        const h = handleAt(s, x, y);
        if (h === 'rot') {   // drehen: Kreis über der Form ziehen
          const b = shapeBox(s), cx = b.x + b.w / 2, cy = b.y + b.h / 2;
          spSnap(); spEd.drag = { kind: 'rotate', s, cx, cy, a0: Math.atan2(y - cy, x - cx), orig: JSON.parse(JSON.stringify(s)) };
          cv.style.cursor = 'grabbing'; return;
        }
        if (h) {   // Grösse ändern: an Ecke oder Seite ziehen
          spSnap(); spEd.drag = { kind: 'scale', s, b: shapeBox(s), h, orig: JSON.parse(JSON.stringify(s)) }; return;
        }
      }
      const h = hitShape(x, y);
      if (e.shiftKey) { if (h) spToggleSel(h.id); else spEd.drag = { kind: 'marquee', x0: x, y0: y, x, y, add: true }; }
      else if (h) {
        if (!selIds().includes(h.id)) spSel(h.id);
        spSnap(); spEd.drag = { kind: 'move', list: selList(), x, y, moved: false };
      } else { spSel(null); spEd.drag = { kind: 'marquee', x0: x, y0: y, x, y }; }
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
    if (t === 'line') s = { id: sid(), t: 'line', pts: [[x, y], [x, y]], closed: false, fill: null, stroke: spEd.stroke || '#2b2b33', sw: Math.min(4, spEd.lastSw || 2) };
    if (t === 'free') s = { id: sid(), t: 'path', pts: [[x, y]], closed: false, fill: spEd.fill, stroke: spEd.stroke || '#2b2b33', sw: Math.min(4, spEd.lastSw || 2) };
    curFrame().shapes.push(s);
    spSel(s.id);
    spEd.drag = { kind: 'create', s, x0: x, y0: y };
    drawSpriteEditor();
  });
  cv.addEventListener('pointermove', e => {
    const [x, y] = spPos(cv, e);
    if (spEd.poly) { spEd.poly.hover = [x, y]; drawSpriteEditor(); }
    const d = spEd.drag;
    if (!d) {   // Mauszeiger über Griffen anpassen
      const h = spEd.tool === 'select' && handleAt(selShape(), x, y);
      cv.style.cursor = h ? HANDLE_CURSOR[h] : spEd.tool === 'select' ? (hitShape(x, y) ? 'move' : 'default') : 'crosshair';
      return;
    }
    if (d.kind === 'move') { for (const k of d.list) moveShape(k, x - d.x, y - d.y); d.x = x; d.y = y; d.moved = true; }
    else if (d.kind === 'marquee') { d.x = x; d.y = y; }
    else if (d.kind === 'rotate') {
      let a = Math.atan2(y - d.cy, x - d.cx) - d.a0;
      if (e.shiftKey) a = Math.round(a / (Math.PI / 12)) * (Math.PI / 12);   // Shift: 15°-Schritte
      const o = JSON.parse(JSON.stringify(d.orig));
      rotateShape(o, d.cx, d.cy, a);
      Object.assign(d.s, o); if (!o.rot) delete d.s.rot;
    }
    else if (d.kind === 'scale') {
      // gezogene Seiten bewegen, gegenüberliegende bleiben stehen
      const b = d.b, h = d.h;
      let x0 = b.x, y0 = b.y, x1 = b.x + b.w, y1 = b.y + b.h;
      if (h.includes('w')) x0 = Math.min(x, x1 - 2);
      if (h.includes('e')) x1 = Math.max(x, x0 + 2);
      if (h.includes('n')) y0 = Math.min(y, y1 - 2);
      if (h.includes('s')) y1 = Math.max(y, y0 + 2);
      if (e.shiftKey && h.length === 2 && b.w > 0 && b.h > 0) {   // Ecke mit Shift: Proportionen behalten
        const k = Math.max((x1 - x0) / b.w, (y1 - y0) / b.h);
        if (h.includes('w')) x0 = x1 - b.w * k; else x1 = x0 + b.w * k;
        if (h.includes('n')) y0 = y1 - b.h * k; else y1 = y0 + b.h * k;
      }
      const sx = b.w ? (x1 - x0) / b.w : 1, sy = b.h ? (y1 - y0) / b.h : 1;
      const mx = px => x0 + (px - b.x) * sx, my = py => y0 + (py - b.y) * sy;
      const map = (s, o) => {
        if (s.t === 'group') s.shapes.forEach((k, i) => map(k, o.shapes[i]));
        else if (s.pts) s.pts = o.pts.map(([px, py]) => [mx(px), my(py)]);
        else if (o.rot) {   // gedreht: Mitte verschieben, Grösse entlang der eigenen Achsen
          const co = Math.abs(Math.cos(o.rot)), si = Math.abs(Math.sin(o.rot));
          const w = o.w * Math.hypot(sx * co, sy * si), h = o.h * Math.hypot(sx * si, sy * co);
          const cx = mx(o.x + o.w / 2), cy = my(o.y + o.h / 2);
          s.x = cx - w / 2; s.y = cy - h / 2; s.w = w; s.h = h;
        }
        else { s.x = mx(o.x); s.y = my(o.y); s.w = o.w * sx; s.h = o.h * sy; }
      };
      map(d.s, d.orig);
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
    if (d.kind === 'marquee') {   // alle Formen, die der Rahmen berührt
      const x0 = Math.min(d.x0, d.x), x1 = Math.max(d.x0, d.x), y0 = Math.min(d.y0, d.y), y1 = Math.max(d.y0, d.y);
      if (x1 - x0 > 1 || y1 - y0 > 1) {
        const hit = curFrame().shapes.filter(k => { const b = shapeBox(k); return b.x <= x1 && b.x + b.w >= x0 && b.y <= y1 && b.y + b.h >= y0; }).map(k => k.id);
        const ids = d.add ? [...new Set([...selIds(), ...hit])] : hit;
        spEd.sel = ids[0] || null; spEd.more = ids.slice(1);
      }
      renderSpriteProps(); drawSpriteEditor(); return;
    }
    if (d.kind === 'create') {
      const s = d.s, b = shapeBox(s);
      normShape(s);
      if (b.w < 1.5 && b.h < 1.5) { curFrame().shapes.splice(curFrame().shapes.indexOf(s), 1); spSel(null); spEd.hist.pop(); drawSpriteEditor(); return; }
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
  if (e.key === 'Escape') { if (spEd.poly) finishPoly(); else if (spEd.sel) { spSel(null); renderSpriteProps(); drawSpriteEditor(); } else closeSpriteEditor(); return; }
  if (e.key === 'Enter' && spEd.poly) { finishPoly(); return; }
  if ((e.metaKey || e.ctrlKey) && e.code === 'KeyV') { e.preventDefault(); spPaste(); return; }
  if ((e.metaKey || e.ctrlKey) && e.code === 'KeyC') { e.preventDefault(); spCopy(); return; }
  const list = selList();
  if (!list.length) return;
    if (list.length === 1 && list[0].t === 'group') return;   // Gruppen nur auflösen
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); spSnap(); spRemove(list); spSel(null); spChanged(true); return; }
  const st = e.shiftKey ? 5 : 1, mv = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
  if (mv) { e.preventDefault(); spSnap(); for (const k of list) moveShape(k, mv[0], mv[1]); spChanged(false); }
});

/* ------------------------------------------------- Neues Set: Verfahren im Editor wählen */
const METHOD_INFO = {
  v1: 'Torso, Bein, Arm, Kopf und Auge einzeln zeichnen. Die Figur bewegt sich automatisch.',
  frames: 'Jedes Bild der Bewegung selber zeichnen (Stehen und Laufen, Bild für Bild).',
  scan: 'Vorlage ausdrucken, auf Papier zeichnen, dann Foto oder Scan einlesen. Die Figur bewegt sich automatisch.',
};
function openNewSetChooser(o, onChange) {
  closeSpriteEditor();
  const mine = Object.values(sprites()).filter(sp => sp.owner === ownerKey(o)).length;
  const name = el('input', { type: 'text', class: 'sp-name', value: 'Set ' + (mine + 1), placeholder: 'Name des Spritesets' });
  const close = () => { const m = $('spriteModal'); if (m) m.remove(); };
  const pick = k => {
    if (k === 'scan') { const nm = name.value.trim() || 'Set ' + (mine + 1); close(); openScanDialog(o, nm, onChange); return; }
    pushUndo();
    const nm = name.value.trim() || 'Set ' + (mine + 1);
    const sp = k === 'v1' ? newPartsSprite(nm, o) : newSprite(nm, o);
    o.sprite = sp.id; scheduleSave();
    close();
    openSpriteEditor(sp.id, onChange);
  };
  const m = el('div', { class: 'modal', id: 'spriteModal' },
    el('div', { class: 'card sprite-ed sp-choose-card' },
      el('div', { class: 'prog-head' },
        el('b', { text: '🎨 Neues Spriteset' }), name,
        el('p', { class: 'hint', text: 'Wähle, nach welchem Verfahren das Set gezeichnet wird.' }),
        el('button', { class: 'btn solid', text: 'Abbrechen', onclick: close })),
      el('div', { class: 'sp-choose' }, Object.entries(SPRITE_METHODS).map(([k, l]) =>
        el('button', { class: 'sp-choice', onclick: () => pick(k) },
          el('b', { text: l }), el('span', { text: METHOD_INFO[k] }))))));
  m.addEventListener('mousedown', e => { if (e.target === m) close(); });
  document.body.append(m);
  name.focus(); name.select();
}

/* ------------------------------------------------- Auswahl im Panel */
// Spritesets der Person: Standard (ohne Editor) oder eines der eigenen Sets (Verfahren klein und grau dabei)
function spriteRow(o, onChange) {
  const has = !!getSprite(o.sprite);
  const sets = setsOf(o);
  const choose = id => { pushUndo(); o.sprite = id || null; scheduleSave(); onChange(); };
  const label = sp => sp
    ? [el('span', { class: 'sp-dd-name', text: sp.name || 'Set' }), el('span', { class: 'sp-dd-meth', text: methodName(sp) })]
    : [el('span', { class: 'sp-dd-name', text: 'Standard' })];
  const cur = has ? getSprite(o.sprite) : null;
  const list = el('div', { class: 'sp-dd-list hidden' },
    [null, ...sets].map(sp => el('button', { class: 'sp-dd-item' + ((sp ? sp.id : null) === (cur ? cur.id : null) ? ' on' : ''), onclick: () => choose(sp && sp.id) }, ...label(sp))));
  const btn = el('button', { class: 'sp-dd-btn', onclick: e => {
    e.stopPropagation();
    const open = list.classList.contains('hidden');
    list.classList.toggle('hidden', !open);
    if (open) setTimeout(() => addEventListener('mousedown', function off(ev) { if (!dd.contains(ev.target)) { list.classList.add('hidden'); removeEventListener('mousedown', off); } }), 0);
  } }, ...label(cur), el('span', { class: 'sp-dd-arrow', text: '▾' }));
  const dd = el('div', { class: 'sp-dd' }, btn, list);
  return el('div', { class: 'f' }, 'Spriteset',
    el('div', { class: 'sp-pick' }, dd,
      has ? el('button', { class: 'btn primary', text: '✎', title: 'Spriteset bearbeiten', onclick: () => openSpriteEditor(o.sprite, onChange) }) : null,
      el('button', { class: 'btn solid', text: '＋ Neu', title: 'Neues Spriteset anlegen – das Verfahren wählst du im Editor', onclick: () => openNewSetChooser(o, onChange) })));
}
