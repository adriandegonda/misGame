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
const SCAN_RES = 4;   // Bildpunkte pro Sprite-Pixel für die eingelesenen Teile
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
function scanCutout(img, w, h) {
  const d = img.data, N = w * h;
  const border = [];
  for (let x = 0; x < w; x++) for (const y of [0, 1, h - 2, h - 1]) border.push((y * w + x) * 4);
  for (let y = 0; y < h; y++) for (const x of [0, 1, w - 2, w - 1]) border.push((y * w + x) * 4);
  const med = ch => { const v = border.map(i => d[i + ch]).sort((a, b) => a - b); return v[v.length >> 1]; };
  const paper = [med(0), med(1), med(2)];
  const tol = 42;   // so viel dunkler / farbiger als das Papier = Zeichnung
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
  const k = Math.min(1, 2400 / Math.max(iw, ih)), W = Math.round(iw * k), H = Math.round(ih * k);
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

/* ------------------------------------------------------------ Einzelne Sprites (Vorlage A4 hoch, zwei Plätze)
   Je Platz: links eine kleine Ansicht, wie eine Person in Teile unterteilt ist, rechts ein Zeichenfeld
   in der Grösse eines ganzen Sprite-Bildes (96 × 128) – was dort gezeichnet wird, kommt beim Einlesen
   an dieselbe Stelle im Sprite. Eingelesene Bilder landen bei „Eigener Sprite“. */
const SCAN1_PAGE = { w: 210, h: 297 };
const SCAN1_MK = [[14, 14], [196, 14], [196, 283], [14, 283]];
const SCAN1_SLOTS = [{ y: 28 }, { y: 154 }];
const SCAN1_H = 112, SCAN1_S = SCAN1_H / SPR_H;   // mm pro Sprite-Pixel
const scan1Field = sl => ({ x: 106, y: sl.y + 3, w: SPR_W * SCAN1_S, h: SCAN1_H });
const SCAN1_COL = { headF: ['#f4c95d', 'Kopf', 'vorne/hinten, ohne Augen'], torso: ['#6fa0e8', 'Körper', 'mit Kleidern'], arm: ['#e8846b', 'Arm', 'nur der linke'], leg: ['#7dbb94', 'Bein', 'nur das linke'], eye: ['#3a3a46', 'Auge', 'nur eines'] };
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
  c.fillText('Pro Feld ein Sprite. Zeichne es an die Stelle, wo es hingehört – die grauen Umrisse helfen.', SCAN1_PAGE.w / 2, 21.5);
  const EX = defaultParts(SCAN_EXAMPLE, 'mann'), G = guideParts('mann');
  SCAN1_SLOTS.forEach((sl, n) => {
    const f = scan1Field(sl), box = { x: 20, y: f.y, w: 80, h: f.h };
    // links: Unterteilung der Person
    scanRR(c, box, 2.5, '#f7f4ec', '#ddd6c4');
    c.textAlign = 'left'; c.fillStyle = '#2f3a29'; c.font = `bold 4px ${SCAN_FONT}`;
    c.fillText('Sprite ' + (n + 1), box.x + 4, box.y + 7);
    c.fillStyle = '#7a7f73'; c.font = `2.7px ${SCAN_FONT}`;
    c.fillText('So ist eine Person unterteilt:', box.x + 4, box.y + 12);
    scanFigure(c, EX, { x: box.x + 4, y: box.y + 15, w: 32, h: 52 }, k => ({ fill: SCAN1_COL[k][0], stroke: '#2f3a29', lw: 0.25 }));
    let ly = box.y + 22;
    for (const [col, name, sub] of Object.values(SCAN1_COL)) {
      c.fillStyle = col; c.fillRect(box.x + 40, ly - 3, 3.4, 3.4);
      c.strokeStyle = '#2f3a29'; c.lineWidth = 0.2; c.strokeRect(box.x + 40, ly - 3, 3.4, 3.4);
      c.fillStyle = '#2f3a29'; c.font = `bold 3px ${SCAN_FONT}`; c.fillText(name, box.x + 45, ly);
      c.fillStyle = '#7a7f73'; c.font = `2.4px ${SCAN_FONT}`; c.fillText(sub, box.x + 45, ly + 3.2);
      ly += 9;
    }
    c.fillStyle = '#7a7f73'; c.font = `2.6px ${SCAN_FONT}`;
    ['Arm, Bein und Auge nur links zeichnen –', 'rechts wird im Spiel gespiegelt.', '', 'Auch Hüte, Taschen usw. gehen:', 'einfach an die richtige Stelle zeichnen.'].forEach((t, i) => c.fillText(t, box.x + 4, box.y + 76 + i * 4));
    c.font = `bold 3px ${SCAN_FONT}`; c.fillStyle = '#2f3a29'; c.fillText('Name:', box.x + 4, box.y + box.h - 8);
    c.strokeStyle = '#c9c2b0'; c.lineWidth = 0.3; c.beginPath(); c.moveTo(box.x + 16, box.y + box.h - 8); c.lineTo(box.x + box.w - 4, box.y + box.h - 8); c.stroke();
    // rechts: Zeichenfeld = ganzes Sprite-Bild, mit Umrissen der Standard-Figur
    scanRR(c, f, 2.5, '#fff', '#bdbdbd', 0.4);
    c.save();
    c.beginPath(); c.rect(f.x, f.y, f.w, f.h); c.clip();
    c.translate(f.x, f.y); c.scale(SCAN1_S, SCAN1_S);
    c.setLineDash([1.2 / SCAN1_S, 1.2 / SCAN1_S]);
    const put = (k, mirror) => {
      c.save();
      if (mirror) { c.translate(SPR_W, 0); c.scale(-1, 1); }
      for (const sh of G[k].shapes) drawShape(c, { ...sh, fill: null, stroke: '#e0e0e0', sw: 0.45 / SCAN1_S });
      c.restore();
    };
    put('leg', false); put('leg', true); put('arm', false); put('arm', true); put('torso', false); put('headF', false); put('eye', false); put('eye', true);
    c.restore();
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
// Foto / Scan der Vorlage → { imgs: [{ t: 'image', src, x, y, w, h }] (Sprite-Pixel) } oder { err }
function scanSingleProcess(im) {
  const wp = scanWarp(im, SCAN1_MK);
  if (wp.err) return wp;
  const ow = SPR_W * SCAN_RES, oh = SPR_H * SCAN_RES, imgs = [];
  for (const sl of SCAN1_SLOTS) {
    const f = scan1Field(sl), d = 1.2;   // Rand des Feldes weglassen
    const r = scanCrop(wp.grab({ x: f.x + d, y: f.y + d, w: f.w - 2 * d, h: f.h - 2 * d }, ow, oh), ow, oh);
    if (!r) continue;
    const k = (f.w - 2 * d) / f.w;
    imgs.push({ t: 'image', src: r.src, x: d / SCAN1_S + r.x0 / SCAN_RES * k, y: d / SCAN1_S + r.y0 / SCAN_RES * k, w: r.w / SCAN_RES * k, h: r.h / SCAN_RES * k });
  }
  if (!imgs.length) return { err: 'Auf dem Blatt wurde noch nichts gezeichnet.' };
  return { imgs };
}
