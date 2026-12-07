'use strict';
/* =========================================================================
   Zeichnen & Scannen – eigene Figur auf Papier zeichnen
   1. Vorlage (A4 quer, je Figur: Mädchen, Junge, Mann, Frau) als Bild herunterladen und drucken
      oben: Beispielfigur + je Körperteil eine Vorlage, unten: grosse Zeichenfelder
      vier schwarze Ecken-Marker (oben links mit Loch = Ausrichtung)
   2. Auf Papier zeichnen
   3. Foto / Scan laden → Marker finden, Blatt entzerren, Felder ausschneiden,
      weisses Papier durchsichtig machen → Spriteset (Spriteverfahren 1, Teile als Bilder)
   Alle Masse der Vorlage in Millimetern.
   ========================================================================= */
const SCAN_PAGE = { w: 297, h: 210 };
const SCAN_MK = { size: 12, hole: 5, pts: [[14, 14], [283, 14], [283, 196], [14, 196]] };   // Mitte der Marker: oben links, oben rechts, unten rechts, unten links
const SCAN_COLS = [['ex', 36], ['torso', 46], ['leg', 30], ['arm', 30], ['headF', 46], ['headB', 46], ['eye', 24]];
const SCAN_GAP = 3;
const SCAN_ROW_T = { y: 26, h: 44 }, SCAN_ROW_D = { y: 74, h: 112 };   // Vorlagen · Zeichenfelder
const SCAN_TXT = {
  torso: ['Körper', 'Kleider'], leg: ['Bein', 'nur das linke'], arm: ['Arm', 'nur der linke'],
  headF: ['Kopf vorne', 'ohne Augen'], headB: ['Kopf hinten', 'Haare von hinten'], eye: ['Auge', 'nur eines, gross'],
};
const SCAN_RES = 6;   // Bildpunkte pro Sprite-Pixel für die eingelesenen Teile
const SCAN_FONT = '"Avenir Next", "Helvetica Neue", Helvetica, Arial, sans-serif';
const SCAN_EXAMPLE = { color: '#5b8dd9', hair: '#8a5a32', skin: '#f2cfae' };

function scanBounds(frame) {
  const bs = ((frame && frame.shapes) || []).map(shapeBox);
  const x = Math.min(...bs.map(b => b.x)), y = Math.min(...bs.map(b => b.y));
  return { x, y, w: Math.max(...bs.map(b => b.x + b.w)) - x, h: Math.max(...bs.map(b => b.y + b.h)) - y };
}
// Spalten der Vorlage; je Körperteil: Zeichenfeld (mm) ↔ Bereich in Sprite-Pixeln (rect), Massstab s = mm pro Sprite-Pixel
function scanLayout(body) {
  const G = guideParts(body);
  const total = SCAN_COLS.reduce((a, [, w]) => a + w, 0) + SCAN_GAP * (SCAN_COLS.length - 1);
  let x = (SCAN_PAGE.w - total) / 2;
  return SCAN_COLS.map(([k, w]) => {
    const col = { k, t: { x, y: SCAN_ROW_T.y, w, h: SCAN_ROW_T.h }, d: { x, y: SCAN_ROW_D.y, w, h: SCAN_ROW_D.h } };
    if (k !== 'ex') {
      const b = scanBounds(G[k]), pad = 0.12 * Math.max(b.w, b.h) + 1;
      const inner = { x: x + 2, y: SCAN_ROW_D.y + 2, w: w - 4, h: SCAN_ROW_D.h - 4 };
      const s = Math.min(inner.w / (b.w + 2 * pad), inner.h / (b.h + 2 * pad));
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      Object.assign(col, { inner, s, rect: { x: cx - inner.w / 2 / s, y: cy - inner.h / 2 / s, w: inner.w / s, h: inner.h / s } });
    }
    x += w + SCAN_GAP;
    return col;
  });
}

/* ------------------------------------------------------------ Vorlage zeichnen */
const SCAN_PX = 7;   // Bildpunkte pro mm (≈ 180 dpi)
function scanRR(c, r, rad, fill, stroke, lw) {
  c.beginPath(); c.roundRect(r.x, r.y, r.w, r.h, rad);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 0.35; c.stroke(); }
}
// ganze Figur (Sprite-Pixel) in ein Feld einpassen; style(k, mirror) → { fill, stroke } oder null
function scanFigure(c, parts, box, style, back) {
  const keys = ['leg', 'arm', 'torso', back ? 'headB' : 'headF', 'eye'];
  const all = scanBounds({ shapes: keys.flatMap(k => parts[k].shapes) });
  const ux = Math.min(all.x, 96 - all.x - all.w), uw = 96 - 2 * ux;   // symmetrisch um die Mitte
  const s = Math.min(box.w / uw, box.h / all.h);
  c.save();
  c.translate(box.x + box.w / 2 - 48 * s, box.y + box.h - (all.y + all.h) * s);
  c.scale(s, s);
  const put = (k, mirror) => {
    const st = style(k, mirror);
    if (!st) return;
    c.save();
    if (mirror) { c.translate(96, 0); c.scale(-1, 1); }
    for (const sh of parts[k].shapes) drawShape(c, { ...sh, fill: st.fill === undefined ? sh.fill : st.fill, stroke: st.stroke || null, sw: st.stroke ? (st.lw || 0.35) / s : 0 });
    c.restore();
  };
  put('leg', false); put('leg', true); put('arm', false); put('arm', true); put('torso', false);
  if (back) put('headB', false); else { put('headF', false); put('eye', false); put('eye', true); }
  c.restore();
}
function scanTemplateCanvas(body) {
  const cv = document.createElement('canvas');
  cv.width = SCAN_PAGE.w * SCAN_PX; cv.height = SCAN_PAGE.h * SCAN_PX;
  const c = cv.getContext('2d');
  c.scale(SCAN_PX, SCAN_PX);
  c.fillStyle = '#fff'; c.fillRect(0, 0, SCAN_PAGE.w, SCAN_PAGE.h);
  // Ecken-Marker (oben links mit Loch)
  SCAN_MK.pts.forEach(([x, y], i) => {
    const h = SCAN_MK.size / 2;
    c.fillStyle = '#000'; c.fillRect(x - h, y - h, SCAN_MK.size, SCAN_MK.size);
    if (i === 0) { c.fillStyle = '#fff'; c.fillRect(x - SCAN_MK.hole / 2, y - SCAN_MK.hole / 2, SCAN_MK.hole, SCAN_MK.hole); }
  });
  c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.fillStyle = '#2f3a29'; c.font = `bold 6px ${SCAN_FONT}`;
  c.fillText('misGame · Figur zeichnen: ' + BODY[body].label, SCAN_PAGE.w / 2, 14);
  c.fillStyle = '#7a7f73'; c.font = `3.1px ${SCAN_FONT}`;
  c.fillText('Oben siehst du, welches Teil wohin gehört. Zeichne jedes Teil gross und farbig in das Feld darunter. Die schwarzen Ecken nicht übermalen.', SCAN_PAGE.w / 2, 20.5);
  const G = guideParts(body), EX = defaultParts(SCAN_EXAMPLE, body);
  for (const col of scanLayout(body)) {
    const t = col.t, d = col.d;
    // obere Reihe: Beispiel bzw. Vorlage
    scanRR(c, t, 2.5, '#f7f4ec', '#ddd6c4');
    const fig = { x: t.x + 2, y: t.y + 2.5, w: t.w - 4, h: t.h - (col.k === 'ex' ? 9 : 12) };
    if (col.k === 'ex') scanFigure(c, EX, fig, () => ({}));
    else scanFigure(c, EX, fig, (k, mirror) => (k === col.k && !mirror ? { stroke: '#2f3a29', lw: 0.3 } : { fill: '#e6e1d4' }), col.k === 'headB');
    c.fillStyle = '#2f3a29'; c.font = `bold 3.4px ${SCAN_FONT}`;
    const [title, sub] = col.k === 'ex' ? ['Beispiel', ''] : SCAN_TXT[col.k];
    c.fillText(title, t.x + t.w / 2, t.y + t.h - (sub ? 5.2 : 2.8));
    if (sub) { c.fillStyle = '#7a7f73'; c.font = `2.6px ${SCAN_FONT}`; c.fillText(sub, t.x + t.w / 2, t.y + t.h - 2.2); }
    // untere Reihe: Zeichenfeld mit feiner Hilfslinie (wird beim Einlesen weggefiltert)
    if (col.k === 'ex') {
      scanRR(c, d, 2.5, '#fbfaf6', '#e6e1d4');
      c.textAlign = 'left'; c.fillStyle = '#7a7f73'; c.font = `bold 3px ${SCAN_FONT}`;
      const tx = d.x + 3; let ty = d.y + 8;
      c.fillText('So gehts:', tx, ty);
      c.font = `2.7px ${SCAN_FONT}`;
      for (const line of ['1. Jedes Teil in sein', '   Feld zeichnen –', '   gross ist gut!', '', '2. Kräftige Farben,', '   dicker Stift.', '', '3. Blatt scannen oder', '   fotografieren und', '   im Spiel laden.', '', 'Weisses Papier wird', 'durchsichtig.']) { ty += 4.3; c.fillText(line, tx, ty); }
      c.font = `bold 3px ${SCAN_FONT}`; c.fillText('Name:', tx, d.y + d.h - 12);
      c.strokeStyle = '#c9c2b0'; c.lineWidth = 0.3; c.beginPath(); c.moveTo(tx, d.y + d.h - 5); c.lineTo(d.x + d.w - 3, d.y + d.h - 5); c.stroke();
      c.textAlign = 'center';
      continue;
    }
    scanRR(c, d, 2.5, '#fff', '#cfcfcf', 0.35);
    c.save();
    c.beginPath(); c.rect(col.inner.x, col.inner.y, col.inner.w, col.inner.h); c.clip();
    c.translate(col.inner.x, col.inner.y); c.scale(col.s, col.s); c.translate(-col.rect.x, -col.rect.y);
    c.setLineDash([1.2 / col.s, 1.2 / col.s]);
    for (const sh of G[col.k].shapes) drawShape(c, { ...sh, fill: null, stroke: '#e3e3e3', sw: 0.45 / col.s });
    c.restore();
  }
  return cv;
}
function scanDownloadTemplate(body) {
  scanTemplateCanvas(body).toBlob(b => {
    const a = el('a', { href: URL.createObjectURL(b), download: 'misGame-Vorlage-' + BODY[body].label + '.png' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, 'image/png');
}

/* ------------------------------------------------------------ Einlesen */
// 4 Ecken-Marker im Graubild finden → Mittelpunkte in der Reihenfolge des Blatts (oben links mit Loch zuerst)
function scanFindMarkers(gray, w, h) {
  const hist = new Uint32Array(256);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  let acc = 0, med = 128;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= gray.length / 2) { med = v; break; } }
  const thr = Math.min(120, med * 0.5);
  const lab = new Int32Array(w * h).fill(-1), comps = [], stack = [];
  for (let i = 0; i < w * h; i++) {
    if (lab[i] !== -1 || gray[i] > thr) continue;
    const c = { n: 0, x0: w, y0: h, x1: 0, y1: 0, sx: 0, sy: 0 }, id = comps.length;
    comps.push(c); lab[i] = id; stack.push(i);
    while (stack.length) {
      const j = stack.pop(), x = j % w, y = (j - x) / w;
      c.n++; c.sx += x; c.sy += y;
      if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
      for (const k of [j - 1, j + 1, j - w, j + w]) {
        if (k < 0 || k >= w * h || lab[k] !== -1 || gray[k] > thr) continue;
        if ((k === j - 1 && x === 0) || (k === j + 1 && x === w - 1)) continue;
        lab[k] = id; stack.push(k);
      }
    }
  }
  const L = Math.max(w, h);
  const cand = comps.filter(c => {
    const bw = c.x1 - c.x0 + 1, bh = c.y1 - c.y0 + 1, side = Math.max(bw, bh);
    return c.n >= 30 && side >= 0.012 * L && side <= 0.1 * L && bw / bh > 0.55 && bw / bh < 1.8 && c.n / (bw * bh) > 0.35;
  });
  if (cand.length < 4) return null;
  const corners = [[0, 0], [w, 0], [w, h], [0, h]], picked = [];
  for (const [cx, cy] of corners) {
    let best = null, bd = Infinity;
    for (const c of cand) {
      if (picked.includes(c)) continue;
      const d = Math.hypot(c.sx / c.n - cx, c.sy / c.n - cy);
      if (d < bd) { bd = d; best = c; }
    }
    if (!best) return null;
    picked.push(best);
  }
  const pts = picked.map(c => [c.sx / c.n, c.sy / c.n]);
  // Fläche des Vierecks: Marker müssen weit auseinander liegen
  let area = 0;
  for (let i = 0; i < 4; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % 4]; area += x0 * y1 - x1 * y0; }
  if (Math.abs(area) / 2 < 0.15 * w * h) return null;
  // Marker mit Loch (Mitte hell) = oben links des Blatts → Reihenfolge drehen (Bild kann gedreht sein)
  const ring = pts.map(([x, y]) => gray[Math.round(y) * w + Math.round(x)] > thr);
  const ri = ring.indexOf(true);
  const rot = ring.filter(Boolean).length === 1 ? ri : 0;
  return [0, 1, 2, 3].map(i => pts[(i + rot) % 4]);
}
// Homographie: bildet src (4 Punkte) auf dst ab
function scanHomography(src, dst) {
  const A = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let col = 0; col < 8; col++) {   // Gauss mit Pivot
    let p = col;
    for (let r = col + 1; r < 8; r++) if (Math.abs(A[r][col]) > Math.abs(A[p][col])) p = r;
    [A[col], A[p]] = [A[p], A[col]];
    for (let r = 0; r < 8; r++) {
      if (r === col) continue;
      const f = A[r][col] / A[col][col];
      for (let k = col; k < 9; k++) A[r][k] -= f * A[col][k];
    }
  }
  return [...A.map((r, i) => r[8] / r[i]), 1];
}
const scanApply = (H, x, y) => { const q = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / q, (H[3] * x + H[4] * y + H[5]) / q]; };
// weisses Papier vom Rand her durchsichtig machen (geschlossene weisse Flächen in der Zeichnung bleiben), Farben aufhellen
function scanCutout(img, w, h, tol = 42) {
  const d = img.data, N = w * h;
  const border = [];
  for (let x = 0; x < w; x++) for (const y of [0, 1, h - 2, h - 1]) border.push((y * w + x) * 4);
  for (let y = 0; y < h; y++) for (const x of [0, 1, w - 2, w - 1]) border.push((y * w + x) * 4);
  const med = ch => { const v = border.map(i => d[i + ch]).sort((a, b) => a - b); return v[v.length >> 1]; };
  const paper = [med(0), med(1), med(2)];
   // tol: so viel dunkler / farbiger als das Papier = Zeichnung
  const diff = i => Math.max(paper[0] - d[i], paper[1] - d[i + 1], paper[2] - d[i + 2], Math.abs(d[i] - d[i + 1]) - 20, Math.abs(d[i + 1] - d[i + 2]) - 20);
  const bg = new Uint8Array(N), st = [];
  const tryPush = j => { if (!bg[j] && diff(j * 4) < tol) { bg[j] = 1; st.push(j); } };
  for (let x = 0; x < w; x++) { tryPush(x); tryPush((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { tryPush(y * w); tryPush(y * w + w - 1); }
  while (st.length) {
    const j = st.pop(), x = j % w;
    if (x > 0) tryPush(j - 1); if (x < w - 1) tryPush(j + 1);
    if (j >= w) tryPush(j - w); if (j < N - w) tryPush(j + w);
  }
  let n = 0;
  for (let j = 0; j < N; j++) {
    const i = j * 4;
    if (bg[j]) { d[i + 3] = 0; continue; }
    n++;
    // weicher Rand neben dem Papier
    const x = j % w, edge = (x > 0 && bg[j - 1]) || (x < w - 1 && bg[j + 1]) || (j >= w && bg[j - w]) || (j < N - w && bg[j + w]);
    if (edge) d[i + 3] = Math.round(clamp((diff(i) - tol * 0.5) / tol, 0.25, 1) * 255);
    for (let ch = 0; ch < 3; ch++) d[i + ch] = Math.min(255, Math.round(d[i + ch] * 255 / Math.max(60, paper[ch])));   // Weissabgleich
  }
  return n;
}
// viel zu gross oder zu klein gezeichnet: auf passende Grösse bringen (Bein steht unten, Arm hängt oben, sonst um die Mitte)
// Gezeichnetes Teil auf die Grösse/Lage des Standard-Teils bringen (egal, wo und wie gross es im Feld gezeichnet wurde)
// Beine/Arme: Länge wie beim Standard (Breite höchstens doppelt), Bein unten, Arm oben angesetzt; sonst eingepasst und zentriert
function scanFit(k, g, r) {
  const limb = k === 'leg' || k === 'arm';
  const f = limb ? Math.min(g.h / r.h, 2 * g.w / r.w) : Math.min(g.w / r.w, g.h / r.h);
  const w = r.w * f, h = r.h * f, x = g.x + g.w / 2 - w / 2;
  if (k === 'leg') return { x, y: g.y + g.h - h, w, h };
  if (k === 'arm') return { x, y: g.y, w, h };
  return { x, y: g.y + g.h / 2 - h / 2, w, h };
}
function scanLoadImage(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => { URL.revokeObjectURL(url); res(im); };
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Bild konnte nicht gelesen werden')); };
    im.src = url;
  });
}
// Foto / Scan entzerren: findet die vier Ecken-Marker (mkPts in mm) → { grab(inner mm, ow, oh) → ImageData } oder { err }
function scanWarp(im, mkPts) {
  const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
  const k = Math.min(1, 3200 / Math.max(iw, ih)), W = Math.round(iw * k), H = Math.round(ih * k);
  const full = document.createElement('canvas'); full.width = W; full.height = H;
  const fc = full.getContext('2d', { willReadFrequently: true });
  fc.fillStyle = '#fff'; fc.fillRect(0, 0, W, H); fc.drawImage(im, 0, 0, W, H);
  const src = fc.getImageData(0, 0, W, H).data;
  // Marker suchen (verkleinert)
  const ks = Math.min(1, 900 / Math.max(W, H)), sw = Math.round(W * ks), sh = Math.round(H * ks);
  const small = document.createElement('canvas'); small.width = sw; small.height = sh;
  const sc = small.getContext('2d', { willReadFrequently: true }); sc.drawImage(full, 0, 0, sw, sh);
  const sd = sc.getImageData(0, 0, sw, sh).data, gray = new Uint8Array(sw * sh);
  for (let i = 0; i < gray.length; i++) gray[i] = (sd[i * 4] * 0.3 + sd[i * 4 + 1] * 0.59 + sd[i * 4 + 2] * 0.11) | 0;
  const mk = scanFindMarkers(gray, sw, sh);
  if (!mk) return { err: 'Die vier schwarzen Ecken wurden nicht gefunden. Das ganze Blatt muss gut sichtbar sein.' };
  const Hm = scanHomography(mkPts, mk.map(([x, y]) => [x / ks, y / ks]));
  const sample = (x, y, out, o) => {   // bilinear
    x = clamp(x, 0, W - 1.001); y = clamp(y, 0, H - 1.001);
    const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = (y0 * W + x0) * 4;
    for (let ch = 0; ch < 3; ch++) {
      const a = src[i + ch] * (1 - fx) + src[i + 4 + ch] * fx, b = src[i + W * 4 + ch] * (1 - fx) + src[i + W * 4 + 4 + ch] * fx;
      out[o + ch] = a * (1 - fy) + b * fy;
    }
    out[o + 3] = 255;
  };
  const grab = (inner, ow, oh) => {
    const img = new ImageData(ow, oh);
    for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
      const [px, py] = scanApply(Hm, inner.x + (x + 0.5) / ow * inner.w, inner.y + (y + 0.5) / oh * inner.h);
      sample(px, py, img.data, (y * ow + x) * 4);
    }
    return img;
  };
  return { grab };
}
// ausgeschnittenes Feld → zugeschnittenes Bild { src, x0, y0, w, h } (Bildpunkte im Feld) oder null (leer)
function scanCrop(img, ow, oh) {
  const n = scanCutout(img, ow, oh);
  if (n < Math.max(60, ow * oh * 0.004)) return null;
  let x0 = ow, y0 = oh, x1 = -1, y1 = -1;
  for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) if (img.data[(y * ow + x) * 4 + 3] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const cv = document.createElement('canvas'); cv.width = ow; cv.height = oh;
  cv.getContext('2d').putImageData(img, 0, 0);
  const w = x1 - x0 + 1, h = y1 - y0 + 1, out = document.createElement('canvas');
  out.width = w; out.height = h; out.getContext('2d').drawImage(cv, x0, y0, w, h, 0, 0, w, h);
  return { src: out.toDataURL('image/png'), x0, y0, w, h };
}
// Bild (Image / Canvas) → { parts: { k: frame | null } } oder { err }
function scanProcess(im, body) {
  const wp = scanWarp(im, SCAN_MK.pts);
  if (wp.err) return wp;
  const parts = {}, G = guideParts(body);
  for (const col of scanLayout(body)) {
    if (col.k === 'ex') continue;
    const ow = Math.max(8, Math.round(col.rect.w * SCAN_RES)), oh = Math.max(8, Math.round(col.rect.h * SCAN_RES));
    const r = scanCrop(wp.grab(col.inner, ow, oh), ow, oh);
    if (!r) { parts[col.k] = null; continue; }   // leer: Standard-Teil behalten
    parts[col.k] = { shapes: [{ id: sid(), t: 'image', src: r.src, ...scanFit(col.k, scanBounds(G[col.k]), { x: col.rect.x + r.x0 / SCAN_RES, y: col.rect.y + r.y0 / SCAN_RES, w: r.w / SCAN_RES, h: r.h / SCAN_RES }) }] };
  }
  if (!Object.values(parts).some(Boolean)) return { err: 'Auf dem Blatt wurde noch nichts gezeichnet.' };
  return { parts };
}

/* ------------------------------------------------------------ Fenster */
function openScanDialog(o, name, onChange) {
  closeSpriteEditor();
  let body = BODY[o.body] ? o.body : 'mann', result = null, raf = 0;
  const close = () => { cancelAnimationFrame(raf); const m = $('spriteModal'); if (m) m.remove(); };
  const nameIn = el('input', { type: 'text', class: 'sp-name', value: name || 'Gezeichnet', placeholder: 'Name des Spritesets' });
  const file = el('input', { type: 'file', accept: 'image/*', style: 'display:none' });
  const status = el('p', { class: 'hint scan-status', text: '' });
  const prev = el('canvas', { class: 'scan-prev', width: 360, height: 170 });
  const ok = el('button', { class: 'btn primary', text: 'Übernehmen', disabled: true, onclick: () => accept() });
  const bodyTabs = el('div', { class: 'sp-tabs' });
  const renderTabs = () => {
    bodyTabs.replaceChildren(...SPR_BODIES.map(k => el('button', { class: 'ptab' + (k === body ? ' active' : ''), text: BODY[k].label, onclick: () => { body = k; renderTabs(); if (lastImg) run(lastImg); } })));
  };
  let lastImg = null;
  const run = im => {
    lastImg = im; status.textContent = 'Wird eingelesen …'; ok.disabled = true;
    setTimeout(() => {
      const r = scanProcess(im, body);
      if (r.err) { result = null; status.textContent = r.err; return; }
      const parts = defaultParts(o, body), got = [];
      for (const [k, f] of Object.entries(r.parts)) if (f) { parts[k] = f; got.push(SCAN_TXT[k][0]); }
      result = { id: 'scan' + sid(), w: SPR_W, h: SPR_H, body, parts };
      status.textContent = 'Eingelesen: ' + got.join(', ') + '. Fehlende Teile bleiben wie beim Standard.';
      ok.disabled = false;
    }, 30);
  };
  file.addEventListener('change', async () => {
    const f = file.files[0]; file.value = '';
    if (!f) return;
    try { run(await scanLoadImage(f)); } catch (e) { status.textContent = e.message; }
  });
  const accept = () => {
    if (!result) return;
    pushUndo();
    const sp = newPartsSprite(nameIn.value.trim() || 'Gezeichnet', o);
    sp.body = body; sp.parts = result.parts; sp.scan = true;
    o.sprite = sp.id; scheduleSave(); sprVersion++;
    close();
    openSpriteEditor(sp.id, onChange);
  };
  renderTabs();
  const m = el('div', { class: 'modal', id: 'spriteModal' },
    el('div', { class: 'card sprite-ed sp-choose-card scan-card' },
      el('div', { class: 'prog-head' }, el('b', { text: '🎨 Zeichnen & Scannen' }), nameIn, el('span', { class: 'sp-spacer' }),
        el('button', { class: 'btn solid', text: 'Abbrechen', onclick: close })),
      el('div', { class: 'scan-steps' },
        el('div', { class: 'scan-step' }, el('b', { text: '1 · Vorlage drucken' }),
          el('span', { text: 'A4 quer, eine Vorlage pro Figur:' }),
          el('div', { class: 'scan-dl' }, SPR_BODIES.map(k => el('button', { class: 'btn solid', text: '⬇ ' + BODY[k].label, title: 'Vorlage als Bild herunterladen', onclick: () => scanDownloadTemplate(k) })))),
        el('div', { class: 'scan-step' }, el('b', { text: '2 · Zeichnen' }),
          el('span', { text: 'Jedes Körperteil gross und farbig in sein Feld zeichnen. Die schwarzen Ecken frei lassen.' })),
        el('div', { class: 'scan-step' }, el('b', { text: '3 · Einlesen' }),
          el('span', { text: 'Welche Vorlage?' }), bodyTabs,
          el('button', { class: 'btn primary', text: '📷 Foto oder Scan laden', onclick: () => file.click() }), file,
          status)),
      el('div', { class: 'scan-foot' }, prev, ok)));
  m.addEventListener('mousedown', e => { if (e.target === m) close(); });
  document.body.append(m);
  // Vorschau: Figur läuft (vorne, hinten)
  const pc = prev.getContext('2d');
  const loop = t => {
    raf = requestAnimationFrame(loop);
    pc.setTransform(1, 0, 0, 1, 0, 0); pc.clearRect(0, 0, prev.width, prev.height);
    if (!result) { pc.fillStyle = 'rgba(0,0,0,0.35)'; pc.font = '13px ' + SCAN_FONT; pc.textAlign = 'center'; pc.fillText('Hier erscheint deine Figur', prev.width / 2, prev.height / 2); return; }
    const ph = t / 1000 * 9;
    [[{ x: 0, y: 1 }, 60, false], [{ x: 0, y: 1 }, 150, true], [{ x: 1, y: 0 }, 240, true], [{ x: 0, y: -1 }, 320, true]].forEach(([dir, cx, mv]) => {
      pc.setTransform(1.25, 0, 0, 1.25, cx - 60, 6);
      drawPartsFigure(pc, result, dir, ph, mv, t / 1000, null, 2);
    });
  };
  raf = requestAnimationFrame(loop);
}

/* ------------------------------------------------------------ Einzelne Sprites (Vorlage A4 hoch)
   oben klein: alle Teile einer Figur (wie bei der grossen Vorlage), darunter zwei grosse leere Zeichenfelder.
   Eingelesene Bilder landen bei „Eigener Sprite“ und werden beim Einfügen ins gewählte Teil eingepasst. */
const SCAN1_PAGE = { w: 210, h: 297 };
const SCAN1_MK = [[14, 14], [196, 14], [196, 283], [14, 283]];
const SCAN1_FIELDS = [{ x: 20, y: 80, w: 170, h: 92 }, { x: 20, y: 180, w: 170, h: 92 }];
function scanSingleTemplateCanvas() {
  const cv = document.createElement('canvas');
  cv.width = SCAN1_PAGE.w * SCAN_PX; cv.height = SCAN1_PAGE.h * SCAN_PX;
  const c = cv.getContext('2d');
  c.scale(SCAN_PX, SCAN_PX);
  c.fillStyle = '#fff'; c.fillRect(0, 0, SCAN1_PAGE.w, SCAN1_PAGE.h);
  SCAN1_MK.forEach(([x, y], i) => {
    const h = SCAN_MK.size / 2;
    c.fillStyle = '#000'; c.fillRect(x - h, y - h, SCAN_MK.size, SCAN_MK.size);
    if (i === 0) { c.fillStyle = '#fff'; c.fillRect(x - SCAN_MK.hole / 2, y - SCAN_MK.hole / 2, SCAN_MK.hole, SCAN_MK.hole); }
  });
  c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.fillStyle = '#2f3a29'; c.font = `bold 6px ${SCAN_FONT}`;
  c.fillText('misGame · Einzelne Sprites zeichnen', SCAN1_PAGE.w / 2, 15);
  c.fillStyle = '#7a7f73'; c.font = `3px ${SCAN_FONT}`;
  c.fillText('Diese Teile gibt es. Zeichne in jedes Feld ein Teil – gross und farbig. Die schwarzen Ecken nicht übermalen.', SCAN1_PAGE.w / 2, 21.5);
  // oben: alle Teile klein, ohne Rahmen
  const EX = defaultParts(SCAN_EXAMPLE, 'mann'), cols = SCAN_COLS.map(([k]) => k), cw = 170 / cols.length;
  cols.forEach((k, i) => {
    const box = { x: 20 + i * cw + 2, y: 27, w: cw - 4, h: 32 };
    if (k === 'ex') scanFigure(c, EX, box, () => ({}));
    else scanFigure(c, EX, box, (kk, mirror) => (kk === k && !mirror ? { stroke: '#2f3a29', lw: 0.3 } : { fill: '#e6e1d4' }), k === 'headB');
    const [title, sub] = k === 'ex' ? ['Beispiel', 'ganze Figur'] : SCAN_TXT[k];
    c.fillStyle = '#2f3a29'; c.font = `bold 3px ${SCAN_FONT}`; c.fillText(title, box.x + box.w / 2, 64.5);
    c.fillStyle = '#7a7f73'; c.font = `2.4px ${SCAN_FONT}`; c.fillText(sub, box.x + box.w / 2, 68);
  });
  // zwei grosse leere Felder
  SCAN1_FIELDS.forEach((f, n) => {
    c.textAlign = 'left'; c.fillStyle = '#7a7f73'; c.font = `bold 3px ${SCAN_FONT}`;
    c.fillText('Feld ' + (n + 1) + '  ·  Teil: ____________________', f.x + 1, f.y - 2);
    scanRR(c, f, 2.5, '#fff', '#bdbdbd', 0.4);
  });
  return cv;
}
function scanDownloadSingle() {
  scanSingleTemplateCanvas().toBlob(b => {
    const a = el('a', { href: URL.createObjectURL(b), download: 'misGame-Vorlage-Einzelne-Sprites.png' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, 'image/png');
}
// eingelesenes Bild ins gewählte Teil einpassen (Teile-Sets) bzw. unten in die Mitte stellen (Bildfolge)
function scanFitInto(sp, part, im) {
  if (sp.parts) return scanFit(part, scanBounds(guideParts(spBody(sp))[part]), { x: 0, y: 0, w: im.w, h: im.h });
  const f = Math.min(60 / im.w, 96 / im.h), w = im.w * f, h = im.h * f;
  return { x: (sp.w - w) / 2, y: sp.h - h, w, h };
}

/* ------------------------------------------------------------ Blatt einlesen (Import)
   Das ganze Blatt wird angezeigt (mit Ecken-Markern entzerrt, sonst wie fotografiert).
   Sprites mit Rechteck oder n-Eck markieren; jede Markierung: Name, Radiergummi,
   weissen Hintergrund wegrechnen (Feinheit einstellbar). */
const SHEET_PXMM = 8;   // Auflösung des eingelesenen Blatts (Bildpunkte pro mm)
function sheetFromImage(im) {
  const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
  const land = iw > ih, page = land ? SCAN_PAGE : SCAN1_PAGE;
  const wp = scanWarp(im, land ? SCAN_MK.pts : SCAN1_MK);
  const cv = document.createElement('canvas');
  if (!wp.err) {
    cv.width = page.w * SHEET_PXMM; cv.height = page.h * SHEET_PXMM;
    cv.getContext('2d').putImageData(wp.grab({ x: 0, y: 0, w: page.w, h: page.h }, cv.width, cv.height), 0, 0);
    return { cv, warped: true };
  }
  const k = Math.min(1, 3000 / Math.max(iw, ih));
  cv.width = Math.round(iw * k); cv.height = Math.round(ih * k);
  const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.drawImage(im, 0, 0, cv.width, cv.height);
  return { cv, warped: false };
}
const ptInPoly = (x, y, pts) => {
  let r = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) r = !r;
  }
  return r;
};
// Markierung → zugeschnittenes Bild (Canvas) oder null
function sheetCut(sheet, m) {
  const xs = m.pts.map(p => p[0]), ys = m.pts.map(p => p[1]);
  const x0 = Math.max(0, Math.floor(Math.min(...xs)) - 2), y0 = Math.max(0, Math.floor(Math.min(...ys)) - 2);
  const x1 = Math.min(sheet.width, Math.ceil(Math.max(...xs)) + 2), y1 = Math.min(sheet.height, Math.ceil(Math.max(...ys)) + 2);
  const w = x1 - x0, h = y1 - y0;
  if (w < 3 || h < 3) return null;
  const img = sheet.getContext('2d', { willReadFrequently: true }).getImageData(x0, y0, w, h);
  if (m.bg) scanCutout(img, w, h, m.tol);
  const mk = document.createElement('canvas'); mk.width = w; mk.height = h;
  const mc = mk.getContext('2d');
  mc.translate(-x0, -y0);
  mc.fillStyle = '#fff'; mc.beginPath(); m.pts.forEach(([x, y], i) => (i ? mc.lineTo(x, y) : mc.moveTo(x, y))); mc.closePath(); mc.fill();
  mc.globalCompositeOperation = 'destination-out';
  for (const e of m.erase) { mc.beginPath(); mc.arc(e.x, e.y, e.r, 0, Math.PI * 2); mc.fill(); }
  const md = mc.getImageData(0, 0, w, h).data, d = img.data;
  let bx0 = w, by0 = h, bx1 = -1, by1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    d[i + 3] = Math.min(d[i + 3], md[i + 3]);
    if (d[i + 3] > 0) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
  }
  if (bx1 < 0) return null;
  const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h; tmp.getContext('2d').putImageData(img, 0, 0);
  const out = document.createElement('canvas'); out.width = bx1 - bx0 + 1; out.height = by1 - by0 + 1;
  out.getContext('2d').drawImage(tmp, bx0, by0, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}
// onDone([{ t: 'image', src, w, h, fit: true, name }])
function openSheetImport(im, host, onDone) {
  const { cv: sheet, warped } = sheetFromImage(im);
  const st = { marks: [], sel: null, tool: 'rect', drag: null, poly: null, er: 16, n: 0 };
  const view = el('canvas', { class: 'sheet-cv', width: sheet.width, height: sheet.height });
  const vc = view.getContext('2d');
  const list = el('div', { class: 'sheet-list' });
  const tools = el('div', { class: 'sheet-tools' });
  const okBtn = el('button', { class: 'btn primary', onclick: () => finish() });
  const close = () => { removeEventListener('keydown', onKey, true); ov.remove(); };
  const selM = () => st.marks.find(m => m.id === st.sel) || null;
  const pxScale = () => sheet.width / view.getBoundingClientRect().width;   // Blatt-Pixel pro Bildschirm-Pixel
  const pos = e => { const r = view.getBoundingClientRect(), k = sheet.width / r.width; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; };
  const TOOLS = [['rect', '▭', 'Rechteck', 'Rechteck um ein Sprite ziehen'], ['poly', '⬠', 'n-Eck', 'Punkte setzen – auf den ersten Punkt klicken (oder Doppelklick / Enter) schliesst'], ['select', '↖', 'Auswählen', 'Markierung anklicken'], ['erase', '⌫', 'Radieren', 'In der gewählten Markierung wegradieren']];
  const renderTools = () => {
    const er = el('input', { type: 'range', min: '3', max: '60', value: String(st.er), title: 'Grösse des Radiergummis' });
    er.addEventListener('input', () => { st.er = +er.value; });
    tools.replaceChildren(...TOOLS.map(([id, ic, l, t]) => el('button', { class: 'sp-tool' + (st.tool === id ? ' on' : ''), title: t, onclick: () => { st.tool = id; st.poly = null; renderTools(); draw(); } }, el('i', { text: ic }), el('span', { text: l }))),
      st.tool === 'erase' ? el('label', { class: 'sheet-er' }, 'Grösse', er) : '');
  };
  const draw = () => {
    vc.setTransform(1, 0, 0, 1, 0, 0);
    vc.drawImage(sheet, 0, 0);
    const lw = 2 * pxScale();
    for (const m of st.marks) {
      const on = m.id === st.sel;
      vc.save();
      vc.beginPath(); m.pts.forEach(([x, y], i) => (i ? vc.lineTo(x, y) : vc.moveTo(x, y))); vc.closePath();
      if (on) { vc.fillStyle = 'rgba(224,160,60,0.12)'; vc.fill(); }
      vc.clip();
      vc.fillStyle = 'rgba(230,40,120,0.45)';
      for (const e of m.erase) { vc.beginPath(); vc.arc(e.x, e.y, e.r, 0, Math.PI * 2); vc.fill(); }
      vc.restore();
      vc.beginPath(); m.pts.forEach(([x, y], i) => (i ? vc.lineTo(x, y) : vc.moveTo(x, y))); vc.closePath();
      vc.strokeStyle = on ? '#e0a03c' : '#3f6b35'; vc.lineWidth = on ? lw * 1.6 : lw; vc.stroke();
      vc.font = `bold ${13 * pxScale()}px system-ui`; vc.fillStyle = on ? '#b5761d' : '#2f5a27';
      vc.fillText(m.name, Math.min(...m.pts.map(p => p[0])), Math.min(...m.pts.map(p => p[1])) - 4 * pxScale());
    }
    if (st.drag && st.drag.rect) {
      const { x0, y0, x, y } = st.drag;
      vc.setLineDash([6 * pxScale(), 4 * pxScale()]); vc.strokeStyle = '#e0a03c'; vc.lineWidth = lw; vc.strokeRect(x0, y0, x - x0, y - y0); vc.setLineDash([]);
    }
    if (st.poly) {
      vc.strokeStyle = '#e0a03c'; vc.lineWidth = lw; vc.beginPath();
      st.poly.pts.forEach(([x, y], i) => (i ? vc.lineTo(x, y) : vc.moveTo(x, y)));
      if (st.poly.hover) vc.lineTo(...st.poly.hover);
      vc.stroke();
      st.poly.pts.forEach(([x, y], i) => { vc.fillStyle = i ? '#e0a03c' : '#fff'; vc.beginPath(); vc.arc(x, y, 5 * pxScale(), 0, 7); vc.fill(); vc.stroke(); });
    }
  };
  // Vorschau-Bildchen der Markierungen (verzögert neu berechnen)
  const thumbs = new Map();
  let tmr = 0;
  const refresh = (only) => {
    clearTimeout(tmr);
    tmr = setTimeout(() => {
      for (const m of st.marks) {
        if (only && m.id !== only) continue;
        const tc = thumbs.get(m.id); if (!tc) continue;
        const r = sheetCut(sheet, m), c = tc.getContext('2d');
        c.clearRect(0, 0, tc.width, tc.height);
        m._cut = r;
        if (!r) continue;
        const f = Math.min(tc.width / r.width, tc.height / r.height);
        c.drawImage(r, (tc.width - r.width * f) / 2, (tc.height - r.height * f) / 2, r.width * f, r.height * f);
      }
    }, 80);
  };
  const renderList = () => {
    okBtn.textContent = 'Importieren (' + st.marks.length + ')'; okBtn.disabled = !st.marks.length;
    if (!st.marks.length) { list.replaceChildren(el('p', { class: 'hint', text: 'Noch keine Markierung. Ziehe ein Rechteck um ein Sprite oder setze mit „n-Eck“ Punkte rundherum.' })); return; }
    list.replaceChildren(...st.marks.map(m => {
      const tc = thumbs.get(m.id) || el('canvas', { class: 'sheet-thumb', width: 96, height: 96 });
      thumbs.set(m.id, tc);
      const name = el('input', { type: 'text', value: m.name, placeholder: 'Name' });
      name.addEventListener('input', () => { m.name = name.value; draw(); });
      const tol = el('input', { type: 'range', min: '8', max: '120', value: String(m.tol), disabled: !m.bg, title: 'Je weiter rechts, desto mehr wird als Papier weggerechnet' });
      const tl = el('span', { class: 'sheet-tolv', text: String(m.tol) });
      tol.addEventListener('input', () => { m.tol = +tol.value; tl.textContent = tol.value; refresh(m.id); });
      return el('div', { class: 'sheet-item' + (m.id === st.sel ? ' on' : ''), onclick: e => { if (st.sel !== m.id) { st.sel = m.id; renderList(); draw(); } void e; } },
        tc,
        el('div', { class: 'sheet-item-r' },
          el('div', { class: 'sheet-row' }, name, el('button', { class: 'btn solid danger small', text: '✕', title: 'Markierung löschen', onclick: ev => { ev.stopPropagation(); del(m); } })),
          el('label', { class: 'rs-check' }, el('input', { type: 'checkbox', checked: m.bg, onchange: ev => { m.bg = ev.target.checked; tol.disabled = !m.bg; refresh(m.id); } }), 'weissen Hintergrund wegrechnen'),
          el('label', { class: 'sheet-row sheet-tol' }, el('span', { text: 'Feinheit' }), tol, tl),
          m.erase.length ? el('button', { class: 'btn solid small', text: '↶ Radieren zurück', onclick: ev => { ev.stopPropagation(); const ls = m.erase[m.erase.length - 1].s; m.erase = m.erase.filter(x => x.s !== ls); refresh(m.id); renderList(); draw(); } }) : ''));
    }));
    refresh();
  };
  const add = pts => {
    const m = { id: 'm' + (++st.n), name: 'Sprite ' + st.n, pts, erase: [], bg: true, tol: 42 };
    st.marks.push(m); st.sel = m.id; renderList(); draw();
  };
  const del = m => { st.marks = st.marks.filter(x => x !== m); thumbs.delete(m.id); if (st.sel === m.id) st.sel = null; renderList(); draw(); };
  const hit = (x, y) => [...st.marks].reverse().find(m => ptInPoly(x, y, m.pts)) || null;
  const closePoly = () => { if (st.poly && st.poly.pts.length >= 3) add(st.poly.pts); st.poly = null; draw(); };
  view.addEventListener('pointerdown', e => {
    const [x, y] = pos(e);
    if (st.tool === 'rect') { st.drag = { rect: true, x0: x, y0: y, x, y }; view.setPointerCapture(e.pointerId); }
    else if (st.tool === 'poly') {
      if (!st.poly) st.poly = { pts: [] };
      const f = st.poly.pts[0];
      if (f && st.poly.pts.length >= 3 && Math.hypot(f[0] - x, f[1] - y) < 10 * pxScale()) { closePoly(); return; }
      st.poly.pts.push([x, y]); draw();
    } else if (st.tool === 'select') { const m = hit(x, y); st.sel = m ? m.id : null; renderList(); draw(); }
    else if (st.tool === 'erase') {
      let m = selM();
      if (!m || !ptInPoly(x, y, m.pts)) { const h = hit(x, y); if (h) { st.sel = h.id; m = h; renderList(); } }
      if (!m) { toast('Zuerst eine Markierung wählen', 1100); return; }
      st.stroke = (st.stroke || 0) + 1;
      m.erase.push({ x, y, r: st.er, s: st.stroke }); st.drag = { erase: m }; view.setPointerCapture(e.pointerId); draw();
    }
  });
  view.addEventListener('pointermove', e => {
    const [x, y] = pos(e);
    if (st.drag && st.drag.rect) { st.drag.x = x; st.drag.y = y; draw(); }
    else if (st.drag && st.drag.erase) {
      const m = st.drag.erase, l = m.erase[m.erase.length - 1];
      if (Math.hypot(l.x - x, l.y - y) > st.er * 0.4) { m.erase.push({ x, y, r: st.er, s: st.stroke }); draw(); }
    } else if (st.poly) { st.poly.hover = [x, y]; draw(); }
  });
  view.addEventListener('pointerup', () => {
    const d = st.drag; st.drag = null;
    if (d && d.rect) {
      const x0 = Math.min(d.x0, d.x), y0 = Math.min(d.y0, d.y), x1 = Math.max(d.x0, d.x), y1 = Math.max(d.y0, d.y);
      if (x1 - x0 > 6 && y1 - y0 > 6) add([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]); else { const m = hit(d.x0, d.y0); st.sel = m ? m.id : null; renderList(); draw(); }
    }
    if (d && d.erase) { refresh(d.erase.id); renderList(); }
  });
  view.addEventListener('dblclick', () => { if (st.poly) { st.poly.pts.pop(); closePoly(); } });
  const onKey = e => {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') { e.stopImmediatePropagation(); return; }
    e.stopImmediatePropagation();
    if (e.key === 'Escape') { if (st.poly) { st.poly = null; draw(); } else close(); }
    else if (e.key === 'Enter') closePoly();
    else if ((e.key === 'Delete' || e.key === 'Backspace') && selM()) { e.preventDefault(); del(selM()); }
  };
  addEventListener('keydown', onKey, true);
  const finish = () => {
    const out = [];
    for (const m of st.marks) {
      const r = sheetCut(sheet, m);
      if (r) out.push({ t: 'image', src: r.toDataURL('image/png'), x: 0, y: 0, w: r.width / 4, h: r.height / 4, fit: true, name: m.name.trim() || 'Sprite' });
    }
    if (!out.length) { alert('In den Markierungen ist nichts übrig geblieben.'); return; }
    close(); onDone(out);
  };
  const ov = el('div', { class: 'sp-own' },
    el('div', { class: 'card sheet-card' },
      el('div', { class: 'prog-head' }, el('b', { text: '📷 Blatt einlesen' }),
        el('p', { class: 'hint', text: (warped ? 'Blatt anhand der Ecken ausgerichtet. ' : 'Keine Ecken-Marker gefunden – das Bild wird so gezeigt, wie es ist. ') + 'Sprites markieren, benennen und importieren.' }),
        el('button', { class: 'btn solid', text: 'Abbrechen', onclick: close }), okBtn),
      el('div', { class: 'sheet-body' }, tools, el('div', { class: 'sheet-wrap' }, view), list)));
  host.append(ov);
  renderTools(); renderList(); draw();
}
