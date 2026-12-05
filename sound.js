'use strict';
/* =========================================================================
   Musik & Geräusche – alles synthetisch erzeugt (Web Audio), keine Dateien.
   Einstellungen liegen in world.settings und werden mit der Welt gespeichert.
   ========================================================================= */
const SETTINGS_DEFAULT = { music: 'dorf', musicVol: 0.5, sfxVol: 0.7, voiceVol: 1, steps: true, talkBlips: true };
function settings() {
  if (!world.settings) world.settings = {};
  for (const k in SETTINGS_DEFAULT) if (world.settings[k] === undefined) world.settings[k] = SETTINGS_DEFAULT[k];
  return world.settings;
}

/* ------------------------------------------- Geräte-Einstellungen (Pausenmenü) */
const PREFS_KEY = 'misgame-prefs';
let _prefs = null;
function prefs() {
  if (!_prefs) { try { _prefs = JSON.parse(localStorage.getItem(PREFS_KEY)) || {}; } catch (e) { _prefs = {}; } }
  if (_prefs.sound === undefined) _prefs.sound = true;
  if (_prefs.volume === undefined) _prefs.volume = 0.8;
  for (const k of ['music', 'sfx']) { if (_prefs[k] === undefined) _prefs[k] = true; if (_prefs[k + 'Vol'] === undefined) _prefs[k + 'Vol'] = 1; }
  return _prefs;
}
function savePrefs() { try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs())); } catch (e) {} }
// Ton aus → kleines Symbol oben rechts (durchgestrichene Note)
function updateMuteIcon() { document.documentElement.classList.toggle('muted', !prefs().sound); }
updateMuteIcon();
addEventListener('DOMContentLoaded', () => {
  const b = document.getElementById('muteIcon');
  if (b) b.addEventListener('click', () => {
    prefs().sound = true; savePrefs(); updateMuteIcon(); applyVolumes();
    const c = document.querySelector('.menu-prefs input[type=checkbox]'); if (c) { c.checked = true; c.dispatchEvent(new Event('change')); }
  });
});

/* ---------------------------------------------------------- Kanäle */
let busMaster = null, busMusic = null, busSfx = null, busVoice = null, musicFilter = null, audioUnlocked = false;
function buses() {
  const c = audioCtx();
  if (!busMusic) {
    busMusic = c.createGain(); busSfx = c.createGain(); busVoice = c.createGain();
    musicFilter = c.createBiquadFilter(); musicFilter.type = 'lowpass'; musicFilter.frequency.value = 2600;
    musicFilter.connect(busMusic);
    busMaster = c.createGain(); busMaster.connect(c.destination);
    busMusic.connect(busMaster); busSfx.connect(busMaster); busVoice.connect(busMaster);
  }
  applyVolumes();
  return c;
}
function applyVolumes() {
  if (!busMusic) return;
  const s = settings(), pr = prefs();
  busMaster.gain.value = pr.sound ? pr.volume : 0;
  // Welt-Einstellung (vom Ersteller) × Gerät (Pausenmenü: Musik / Soundeffekte an/aus + Regler)
  busMusic.gain.value = s.music === 'aus' || !pr.music ? 0 : s.musicVol * 0.32 * pr.musicVol;
  busSfx.gain.value = pr.sfx ? s.sfxVol * 0.55 * pr.sfxVol : 0;
  busVoice.gain.value = s.voiceVol;
}
// Browser erlauben Ton erst nach einer Eingabe
function unlockAudio() {
  if (audioUnlocked) return;
  audioUnlocked = true;
  const c = buses();
  if (c.state === 'suspended') c.resume();
}
addEventListener('keydown', unlockAudio);
addEventListener('pointerdown', unlockAudio);

/* --------------------------------------------------------- Bausteine */
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
function tone(freq, dur, type, vol, slideTo, delay = 0, bus = busSfx) {
  const c = actx, t = c.currentTime + delay;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(bus);
  o.start(t); o.stop(t + dur + 0.02);
}
let noiseBuf = null;
function noise(dur, freq, vol, delay = 0, q = 0.8) {
  const c = actx, t = c.currentTime + delay;
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(busSfx);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}

/* ---------------------------------------------------------- Geräusche */
const SFX = {
  pickup: () => { tone(660, 0.08, 'triangle', 0.35, 880); tone(990, 0.1, 'triangle', 0.3, 1320, 0.07); },
  hit: () => { noise(0.09, 900, 0.7); tone(150, 0.09, 'sine', 0.45, 80); },
  stone: () => { noise(0.07, 2400, 0.6, 0, 3); tone(320, 0.05, 'square', 0.12, 200); },
  rustle: () => noise(0.14, 3200, 0.35, 0, 0.6),
  fall: () => { noise(0.6, 380, 0.9); tone(95, 0.55, 'sine', 0.55, 40); },
  craft: () => { [523, 659, 784].forEach((f, i) => tone(f, 0.2, 'triangle', 0.3, null, i * 0.08)); },
  door: () => { noise(0.35, 700, 0.35, 0, 0.5); tone(220, 0.25, 'sine', 0.15, 160); },
  eat: () => { noise(0.05, 2600, 0.45); noise(0.05, 2400, 0.4, 0.1); noise(0.05, 2800, 0.35, 0.2); },
  step: () => noise(0.045, 650, 0.22, 0, 1.2),
  blip: () => tone(380 + Math.random() * 140, 0.045, 'square', 0.06),
  place: () => { tone(190, 0.12, 'sine', 0.45, 120); noise(0.12, 600, 0.35); },
  quest: () => { [587, 784, 988].forEach((f, i) => tone(f, 0.22, 'triangle', 0.3, null, i * 0.1)); },
  error: () => { tone(220, 0.12, 'square', 0.12, 180); tone(165, 0.16, 'square', 0.1, 130, 0.1); },
  up: () => { tone(784, 0.1, 'triangle', 0.25, 1046); tone(1175, 0.16, 'triangle', 0.22, null, 0.08); },
  down: () => { tone(523, 0.12, 'triangle', 0.22, 392); },
  splash: () => { noise(0.4, 1500, 0.45, 0, 0.5); noise(0.25, 3000, 0.25, 0.08); },
};
function sfx(name) {
  if (!audioUnlocked || !actx || !SFX[name] || settings().sfxVol <= 0) return;
  buses();
  SFX[name]();
}

/* -------------------------------------------------------------- Musik */
const TRACKS = {
  aus: { name: 'Aus' },
  dorf: { name: 'Dorfleben', bpm: 96, root: 60, scale: [0, 2, 4, 7, 9], chords: [[0, 4, 7], [5, 9, 12], [-3, 0, 4], [7, 11, 14]], pad: 'triangle', lead: 'triangle', density: 0.55 },
  ruhig: { name: 'Ruhige Wiese', bpm: 62, root: 57, scale: [0, 3, 5, 7, 10], chords: [[0, 3, 7], [-4, 0, 3], [-7, -3, 0], [-2, 2, 5]], pad: 'sine', lead: 'sine', density: 0.35 },
  abenteuer: { name: 'Abenteuer', bpm: 118, root: 57, scale: [0, 2, 3, 5, 7, 9, 10], chords: [[0, 3, 7], [-2, 2, 5], [-4, 0, 3], [-5, -1, 2]], pad: 'sawtooth', lead: 'square', density: 0.7 },
};
let music = { track: null, step: 0, next: 0 };
function musicWanted() {
  const s = settings();
  if (s.music === 'aus' || !TRACKS[s.music]) return null;
  const preview = mode === 'edit' && typeof cat !== 'undefined' && cat === 'welt-music' && palOpen;
  return mode === 'play' || preview ? s.music : null;
}
function musicNote(m, when, dur, type, vol) {
  const c = actx, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = mtof(m);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(vol, when + Math.min(0.08, dur * 0.3));
  g.gain.setTargetAtTime(0.0001, when + dur * 0.6, dur * 0.25);
  o.connect(g); g.connect(musicFilter);
  o.start(when); o.stop(when + dur + 0.5);
}
function musicTick() {
  if (!audioUnlocked || !actx) return;
  const want = musicWanted();
  if (want !== music.track) { music = { track: want, step: 0, next: actx.currentTime + 0.1 }; }
  if (!want) return;
  buses();
  const tr = TRACKS[want], stepDur = 60 / tr.bpm / 2;   // Achtelnoten
  while (music.next < actx.currentTime + 0.35) {
    const s = music.step, bar = Math.floor(s / 8), pos = s % 8, when = music.next;
    const ch = tr.chords[bar % tr.chords.length];
    if (pos === 0) for (const n of ch) musicNote(tr.root - 12 + n, when, stepDur * 8, tr.pad, tr.pad === 'sawtooth' ? 0.05 : 0.09);
    if (pos === 0 || pos === 4) musicNote(tr.root - 24 + ch[0], when, stepDur * 3, 'sine', 0.22);
    // Melodie: wiederholt sich alle 4 Takte, damit sie wie ein Lied klingt
    const r = mulberry32((bar % 4) * 8 + pos + tr.bpm * 31)();
    if (r < tr.density) {
      const deg = Math.floor(mulberry32((bar % 4) * 8 + pos + 977)() * tr.scale.length);
      const oct = mulberry32((bar % 4) * 8 + pos + 511)() < 0.25 ? 12 : 0;
      musicNote(tr.root + tr.scale[deg] + oct, when, stepDur * (r < tr.density * 0.3 ? 2 : 1), tr.lead, tr.lead === 'square' ? 0.05 : 0.11);
    }
    music.step++; music.next += stepDur;
  }
}
setInterval(musicTick, 60);

/* --------------------------------------------- Schritte & Sprechgeräusch */
let stepAcc = 0;
function soundStep(dist) {
  if (!settings().steps) return;
  stepAcc += dist;
  if (stepAcc > 34) { stepAcc = 0; sfx('step'); }
}
