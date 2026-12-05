'use strict';
/* =========================================================================
   Sprachaufnahmen
   - Aufnahmen werden im Browser (IndexedDB) gespeichert, die Welt merkt sich nur IDs.
   - Beim Export werden die Aufnahmen in die JSON-Datei eingebettet.
   ========================================================================= */
const AudioStore = (() => {
  let dbp = null;
  const db = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open('lindenhain-audio', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('clips');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const run = async (mode, fn) => {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction('clips', mode);
      const req = fn(t.objectStore('clips'));
      t.oncomplete = () => res(req && req.result);
      t.onerror = () => rej(t.error);
    });
  };
  return {
    put: (id, blob) => run('readwrite', s => s.put(blob, id)),
    get: id => run('readonly', s => s.get(id)),
    del: id => run('readwrite', s => s.delete(id)),
  };
})();

/* ---------- Wiedergabe (Web Audio: exakt zuschneidbar) ----------
   Eine Aufnahme ist entweder eine ID ("a…") oder { id, s, e } mit Start/Ende in Sekunden. */
const clipRef = v => (!v ? null : typeof v === 'string' ? { id: v, s: 0, e: null } : v);
let actx = null, curSrc = null, curToken = null;
const bufCache = new Map();
// Aufnahme als Datei-URL (für <audio>, z. B. Lieder im Radio)
const clipUrls = new Map();
function clipUrl(id) {
  if (!clipUrls.has(id)) clipUrls.set(id, AudioStore.get(id).then(b => (b ? URL.createObjectURL(b) : null)).catch(() => null));
  return clipUrls.get(id);
}
function audioCtx() { return actx || (actx = new (window.AudioContext || window.webkitAudioContext)()); }
function clipBuffer(id) {
  if (!bufCache.has(id)) {
    bufCache.set(id, (async () => {
      const blob = await AudioStore.get(id);
      if (!blob) return null;
      return await audioCtx().decodeAudioData(await blob.arrayBuffer());
    })().catch(() => null));
  }
  return bufCache.get(id);
}
// spielt eine Aufnahme (optional nur einen Ausschnitt); onEnd wird am Ende aufgerufen
function playClip(v, onEnd, range) {
  stopClip();
  const r = clipRef(v);
  if (!r) return;
  const token = {};
  curToken = token;
  const ctx = audioCtx();
  if (ctx.state === 'suspended') ctx.resume();
  clipBuffer(r.id).then(buf => {
    if (curToken !== token || !buf) return;
    const s = clamp(range ? range.s : r.s || 0, 0, buf.duration);
    const e = clamp(range ? range.e : r.e ?? buf.duration, s, buf.duration);
    const src = ctx.createBufferSource();
    if (typeof buses === 'function') buses();
    src.buffer = buf; if (typeof buses === 'function') buses();
    src.connect(typeof busVoice !== 'undefined' && busVoice ? busVoice : ctx.destination);
    src.onended = () => { if (curSrc === src) curSrc = null; if (onEnd) onEnd(); };
    src.start(0, s, Math.max(0.01, e - s));
    curSrc = src; token.t0 = ctx.currentTime; token.s = s;
  });
}
function stopClip() {
  curToken = null;
  if (curSrc) { const s = curSrc; curSrc = null; s.onended = null; try { s.stop(); } catch (e) { /* schon fertig */ } }
}
// aktuelle Abspielposition (Sekunden in der Aufnahme) – für den Trimm-Editor
function clipPosition() { return curToken && curSrc && curToken.t0 != null ? curToken.s + (actx.currentTime - curToken.t0) : null; }

/* ---------- Aufnahme ---------- */
let recState = null; // { owner, key, i, refresh, recorder, timer }
const newClipId = () => 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

async function startRecording(owner, key, i, refresh) {
  if (recState) stopRecording();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
    alert('Aufnahme nicht möglich: Dieser Browser erlaubt hier keinen Mikrofonzugriff.\n\nTipp: Das Spiel über einen lokalen Server öffnen, z. B. im Projektordner:\n  python3 -m http.server\nund dann http://localhost:8000 aufrufen.');
    return;
  }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { alert('Kein Zugriff auf das Mikrofon: ' + e.message); return; }
  const chunks = [];
  const recorder = new MediaRecorder(stream);
  recState = { owner, key, i, refresh, recorder };
  recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  recorder.onstop = async () => {
    stream.getTracks().forEach(t => t.stop());
    clearTimeout(recState && recState.timer);
    recState = null;
    if (chunks.length) {
      const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
      const id = newClipId();
      try {
        await AudioStore.put(id, blob);
        pushUndo();
        owner[key] = owner[key] || {};
        owner[key][i] = id;
        scheduleSave();
        toast('Aufnahme gespeichert', 800);
      } catch (e) { alert('Aufnahme konnte nicht gespeichert werden: ' + e.message); }
    }
    refresh();
  };
  recorder.start();
  recState.timer = setTimeout(stopRecording, 30000); // max. 30 Sekunden
  refresh();
}
function stopRecording() {
  if (recState && recState.recorder.state !== 'inactive') recState.recorder.stop();
}

// Liste der Zeilen mit Aufnahme-Knöpfen (unter einem Text-Feld im Editor)
function audioEditor(owner, linesKey, audioKey) {
  const box = el('div', { class: 'rec-list' });
  const refresh = () => {
    box.innerHTML = '';
    const lines = owner[linesKey] || [];
    if (!lines.some(l => String(l).trim())) return;
    const am = owner[audioKey] || {};
    box.append(el('div', { class: 'rec-head', text: '🎙 Sprachaufnahmen' }));
    lines.forEach((ln, i) => {
      if (!String(ln).trim()) return;
      const has = !!am[i];
      const on = recState && recState.owner === owner && recState.key === audioKey && recState.i === i;
      box.append(el('div', { class: 'rec-row' },
        el('span', { class: 'rec-txt', text: `${i + 1}. ${ln}`, title: ln }),
        el('button', {
          class: 'mini rec' + (on ? ' on' : ''), text: on ? '■' : '●',
          title: on ? 'Aufnahme beenden' : has ? 'Neu aufnehmen' : 'Aufnehmen',
          onclick: () => (on ? stopRecording() : startRecording(owner, audioKey, i, refresh)),
        }),
        has ? miniBtn('▶', 'Anhören', () => playClip(am[i]), 'has') : null,
        has ? miniBtn('✂', 'Zuschneiden', () => openTrimmer(owner, audioKey, i, refresh)) : null,
        has ? miniBtn('✕', 'Aufnahme löschen', () => { pushUndo(); delete am[i]; owner[audioKey] = am; scheduleSave(); refresh(); }, 'x') : null,
      ));
    });
  };
  refresh();
  return { el: box, refresh };
}

/* ---------- Export / Import ---------- */
function collectAudioIds(data) {
  const ids = new Set();
  for (const m of Object.values(data.maps || {})) {
    for (const o of m.objects || []) {
      if (o.type === 'radio') for (const s of o.songs || []) if (s && s.id) ids.add(s.id);   // Lieder im Radio
      for (const n of (o.talk && o.talk.nodes) || []) for (const v of [...Object.values(n.audio || {}), ...Object.values(n.rewardAudio || {})]) ids.add(clipRef(v).id);
    }
  }
  return [...ids];
}
/* ---------- Zuschneiden ---------- */
let trimClose = null, trimSpace = null;   // trimSpace: Leertaste im Zuschneiden-Fenster (Abspielen/Stoppen)
async function openTrimmer(owner, key, i, refresh) {
  const ref = clipRef(owner[key][i]);
  const buf = await clipBuffer(ref.id);
  if (!buf) { alert('Die Aufnahme konnte nicht geladen werden.'); return; }
  const D = buf.duration;
  let s = clamp(ref.s || 0, 0, D), e = clamp(ref.e ?? D, s, D);
  // Wellenform vorbereiten
  const N = 640, data = buf.getChannelData(0), peaks = new Float32Array(N);
  const step = Math.max(1, Math.floor(data.length / N));
  let maxPeak = 0.0001;
  for (let k = 0; k < N; k++) {
    let m = 0;
    for (let j = k * step, end = Math.min(data.length, j + step); j < end; j++) { const a = Math.abs(data[j]); if (a > m) m = a; }
    peaks[k] = m; if (m > maxPeak) maxPeak = m;
  }
  const W = 640, H = 140, WH = 112, dpr = Math.min(2, window.devicePixelRatio || 1);
  const cv = el('canvas', { class: 'trim-cv' });
  cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const c = cv.getContext('2d');
  const info = el('div', { class: 'trim-info' });
  const tx = t => (t / D) * W, tt = x => clamp(x / W, 0, 1) * D;
  let raf = 0;
  function draw() {
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    rrect(c, 0, 0, W, H, 10, '#f3f0e8');
    for (let k = 0; k < N; k++) {
      const t = (k / N) * D, h = Math.max(1.5, (peaks[k] / maxPeak) * (H / 2 - 10));
      c.fillStyle = t >= s && t <= e ? '#3f6b35' : 'rgba(51,64,44,0.25)';
      c.fillRect(k * (W / N), WH / 2 - h * (WH / H), Math.max(1, W / N - 0.3), h * 2 * (WH / H));
    }
    c.fillStyle = 'rgba(0,0,0,0.08)'; c.fillRect(0, 0, tx(s), H); c.fillRect(tx(e), 0, W - tx(e), H);
    for (const [t, lab] of [[s, 'Start'], [e, 'Ende']]) {
      const x = tx(t);
      c.fillStyle = '#e0a03c'; c.fillRect(x - 1.5, 0, 3, H);
      // Griff unten
      rrect(c, x - 9, H - 24, 18, 22, 5, '#e0a03c');
      c.fillStyle = '#fff'; c.fillRect(x - 3, H - 18, 1.5, 10); c.fillRect(x + 1.5, H - 18, 1.5, 10);
    }
    // Abspielmarker (Klick auf die Wellen setzt ihn) + laufende Position
    const mx = tx(cur);
    c.fillStyle = '#33402c'; c.fillRect(mx - 1, 0, 2, WH + 4);
    c.beginPath(); c.moveTo(mx - 6, 0); c.lineTo(mx + 6, 0); c.lineTo(mx, 8); c.closePath(); c.fill();
    const pos = clipPosition();
    if (pos != null) { c.fillStyle = '#e5484d'; c.fillRect(tx(pos) - 1, 0, 2, H); }
    if (playBtn) playBtn.textContent = pos != null ? '■ Stopp' : '▶ Anhören';
    info.textContent = `Start ${s.toFixed(2)} s  ·  Ende ${e.toFixed(2)} s  ·  Länge ${(e - s).toFixed(2)} s  (gesamt ${D.toFixed(2)} s)`;
  }
  function loop() { draw(); raf = requestAnimationFrame(loop); }
  // Nur die Griffe (unten) bzw. die Linie selbst verschieben Start/Ende – sonst setzt ein Klick den Abspielmarker
  let dragH = null, cur = s, playBtn = null;
  const hitHandle = (x, y) => {
    const near = t => Math.abs(x - tx(t)) <= (y >= H - 26 ? 11 : 4);
    const ds = near(s), de = near(e);
    if (ds && de) return Math.abs(x - tx(s)) <= Math.abs(x - tx(e)) ? 's' : 'e';
    return ds ? 's' : de ? 'e' : null;
  };
  const playing = () => clipPosition() != null;
  const playFrom = t => { cur = clamp(t, 0, D); playClip(ref.id, null, { s: cur >= s && cur < e - 0.02 ? cur : s, e }); };
  const toggle = () => {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if (playing()) stopClip(); else playFrom(cur);
  };
  trimSpace = toggle;
  cv.addEventListener('pointerdown', ev => {
    dragH = hitHandle(ev.offsetX, ev.offsetY) || 'cur';
    cv.setPointerCapture(ev.pointerId);
    move(ev);
  });
  const move = ev => {
    if (!dragH) { cv.style.cursor = hitHandle(ev.offsetX, ev.offsetY) ? 'ew-resize' : 'pointer'; return; }
    const t = tt(ev.offsetX);
    if (dragH === 's') s = clamp(t, 0, e - 0.05);
    else if (dragH === 'e') e = clamp(t, s + 0.05, D);
    else cur = t;
  };
  cv.addEventListener('pointermove', move);
  cv.addEventListener('pointerup', () => { if (dragH === 'cur' && playing()) playFrom(cur); dragH = null; });
  // Stille am Anfang/Ende automatisch erkennen
  function autoTrim() {
    const thr = maxPeak * 0.12;
    let a = 0, b = N - 1;
    while (a < N - 1 && peaks[a] < thr) a++;
    while (b > a && peaks[b] < thr) b--;
    s = clamp((a / N) * D - 0.08, 0, D); e = clamp(((b + 1) / N) * D + 0.12, s + 0.05, D);
  }
  const close = () => { cancelAnimationFrame(raf); stopClip(); m.remove(); trimClose = null; trimSpace = null; };
  const m = el('div', { class: 'modal', id: 'trimModal', onmousedown: ev => { if (ev.target === m) close(); } },
    el('div', { class: 'card trim' },
      el('div', { class: 'trim-head' }, el('b', { text: '✂ Aufnahme zuschneiden' }), el('span', { class: 'hint', text: 'Orange Griffe ziehen = Anfang/Ende · Klick auf die Wellen = Abspielmarker · Leertaste = abspielen/stoppen' })),
      cv, info,
      el('div', { class: 'row' },
        (playBtn = el('button', { class: 'btn solid trim-play', text: '▶ Anhören', onclick: toggle })),
        el('button', { class: 'btn solid', text: '✨ Stille abschneiden', onclick: autoTrim }),
        el('button', { class: 'btn solid', text: 'Zurücksetzen', onclick: () => { s = 0; e = D; cur = 0; } })),
      el('div', { class: 'row' },
        el('button', {
          class: 'btn solid danger', text: '✂ Abgeschnittenes löschen', title: 'Erstellt eine neue, kürzere Aufnahme – die abgeschnittenen Teile sind danach weg',
          onclick: async () => {
            if (s <= 0.001 && e >= D - 0.001) { toast('Es ist nichts abgeschnitten', 900); return; }
            if (!confirm('Die abgeschnittenen Teile endgültig löschen?')) return;
            const blob = encodeWav(buf, s, e), nid = newClipId();
            try { await AudioStore.put(nid, blob); } catch (err) { alert('Speichern fehlgeschlagen: ' + err.message); return; }
            pushUndo();
            owner[key][i] = nid;
            scheduleSave(); refresh(); close();
            // alte Aufnahme löschen, wenn sie nirgends mehr verwendet wird
            if (!collectAudioIds(serialize()).includes(ref.id)) { AudioStore.del(ref.id).catch(() => {}); bufCache.delete(ref.id); clipUrls.delete(ref.id); }
            toast('Gekürzt – Rest gelöscht', 1000);
          },
        })),
      el('div', { class: 'row' },
        el('button', { class: 'btn solid', text: 'Abbrechen', onclick: close }),
        el('button', {
          class: 'btn primary', text: 'Übernehmen', onclick: () => {
            pushUndo();
            owner[key][i] = s <= 0.001 && e >= D - 0.001 ? ref.id : { id: ref.id, s: +s.toFixed(3), e: +e.toFixed(3) };
            scheduleSave(); refresh(); close(); toast('Aufnahme zugeschnitten', 800);
          },
        }))));
  document.body.append(m);
  trimClose = close;
  loop();
}

// Ausschnitt einer Aufnahme als WAV (16 Bit, mono) – für endgültiges Kürzen
function encodeWav(buf, s, e) {
  const sr = buf.sampleRate, a = Math.max(0, Math.floor(s * sr)), b = Math.min(buf.length, Math.ceil(e * sr)), n = Math.max(0, b - a);
  const chans = [];
  for (let ch = 0; ch < buf.numberOfChannels; ch++) chans.push(buf.getChannelData(ch));
  const ab = new ArrayBuffer(44 + n * 2), v = new DataView(ab);
  const w = (o, str) => { for (let k = 0; k < str.length; k++) v.setUint8(o + k, str.charCodeAt(k)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let k = 0; k < n; k++) {
    let x = 0;
    for (const c of chans) x += c[a + k];
    x = clamp(x / chans.length, -1, 1);
    v.setInt16(44 + k * 2, x * 32767, true);
  }
  return new Blob([ab], { type: 'audio/wav' });
}
const blobToDataURL = b => new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); });
async function exportAudio(data) {
  const out = {};
  for (const id of collectAudioIds(data)) {
    try { const b = await AudioStore.get(id); if (b) out[id] = await blobToDataURL(b); } catch (e) { /* fehlt */ }
  }
  return out;
}
async function importAudio(audio) {
  for (const [id, url] of Object.entries(audio || {})) {
    try { const b = await (await fetch(url)).blob(); await AudioStore.put(id, b); clipUrls.delete(id); bufCache.delete(id); } catch (e) { /* ignorieren */ }
  }
}
