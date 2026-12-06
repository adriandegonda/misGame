'use strict';
/* =========================================================================
   Tag / Nacht – fliessender Übergang (Welt · Einstellungen: „Tag und Nacht“)
   - Ein ganzer Tag dauert DAY_MS (Spielzeit, steht im Menü still)
   - Nachts: dunkelblaue Schicht über der Welt; Laternen, Feuer, Fenster leuchten
   - Abend / Morgen: wärmerer Farbton
   - Standuhr (Möbel): E = schnell zum nächsten Morgen bzw. zur nächsten Nacht
   - Bett: E = schlafen (Figur liegt im Bett), bis es Morgen bzw. Nacht ist
   - Editor: Welt · Einstellungen → sofort wechseln
   Stand im Spielstand: rt.dayOff (Verschiebung der Uhr in ms)
   ========================================================================= */
const DAY_MS = 12 * 60 * 1000;
// Ablauf eines Tages (Anteil 0–1): Tag · Abend 0.50–0.62 · Nacht · Morgen 0.88–1.00
const DUSK = [0.5, 0.62], DAWN = [0.88, 1];
let dayFF = null;   // schneller Wechsel (Standuhr): { left (Anteil Tag), rate (pro Sekunde) }

const dayOn = () => settings().dayNight !== false;
function dayPhase() {
  if (rt.dayOff == null) rt.dayOff = 0.05 * DAY_MS - gameNow();   // neuer Spielstand: früher Morgen
  return (((gameNow() + rt.dayOff) / DAY_MS) % 1 + 1) % 1;
}
const smooth = k => k * k * (3 - 2 * k);
// Dunkelheit 0 (Tag) – 1 (Nacht)
function nightLevel(ph = dayPhase()) {
  if (ph < DUSK[0]) return 0;
  if (ph < DUSK[1]) return smooth((ph - DUSK[0]) / (DUSK[1] - DUSK[0]));
  if (ph < DAWN[0]) return 1;
  return 1 - smooth((ph - DAWN[0]) / (DAWN[1] - DAWN[0]));
}
// zur nächsten Nacht (wenn hell) bzw. zum nächsten Morgen (wenn dunkel) – in ca. 3 s
const dayTarget = () => (nightLevel() < 0.5 ? DUSK[1] + 0.01 : 0.02);
function dayToggle() {
  if (!dayOn()) { toast('Tag und Nacht ist in dieser Welt ausgeschaltet', 1200); return; }
  const ph = dayPhase(), left = ((dayTarget() - ph) % 1 + 1) % 1;
  dayFF = { left, rate: left / 3 };
}
// Editor: sofort wechseln
function daySwitchNow() {
  const ph = dayPhase();
  rt.dayOff += (((dayTarget() - ph) % 1 + 1) % 1) * DAY_MS;
  dayFF = null; saveGameSoon();
}

/* ---------- Standuhr: zeigt die Tageszeit; E = Tag ↔ Nacht ---------- */
DEFS.clock = {
  label: 'Standuhr',
  collider: o => ({ r: [o.x - 12, o.y - 10, 24, 10] }),
  bounds: o => ({ x: o.x - 16, y: o.y - 86, w: 32, h: 90 }),
  draw(c, o) {
    const x = o.x, y = o.y;
    shadow(c, x, y, 15, 4);
    rrect(c, x - 13, y - 12, 26, 12, 2, WOOD_DD);                 // Sockel
    rrect(c, x - 10, y - 58, 20, 48, 3, '#7a5233');               // Kasten
    rrect(c, x - 6, y - 52, 12, 36, 3, '#3a2a1c');                // Fenster (Pendel)
    const sw = mode === 'play' ? Math.sin(time * 3.2) * 0.35 : 0, px = x + Math.sin(sw) * 9, py = y - 51 + Math.cos(sw) * 26;
    c.strokeStyle = '#c9a24a'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x, y - 51); c.lineTo(px, py); c.stroke();
    circle(c, px, py, 3.4, '#e0b850');
    rrect(c, x - 14, y - 82, 28, 26, [12, 12, 3, 3], '#8f6642');  // Kopf
    circle(c, x, y - 69, 10, '#f5ecd6');                          // Zifferblatt
    c.fillStyle = '#5a4030';
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; c.fillRect(x + Math.sin(a) * 8 - 0.6, y - 69 - Math.cos(a) * 8 - 0.6, 1.2, 1.2); }
    // Zeiger: Tageszeit (Tag beginnt um 6 Uhr)
    const h = mode === 'play' && rt ? (dayPhase() * 24 + 6) % 24 : 10.1, ah = h / 12 * Math.PI * 2, am = (h % 1) * Math.PI * 2;
    c.strokeStyle = '#3a2a1c'; c.lineCap = 'round';
    c.lineWidth = 1.8; c.beginPath(); c.moveTo(x, y - 69); c.lineTo(x + Math.sin(ah) * 5, y - 69 - Math.cos(ah) * 5); c.stroke();
    c.lineWidth = 1.2; c.beginPath(); c.moveTo(x, y - 69); c.lineTo(x + Math.sin(am) * 7.5, y - 69 - Math.cos(am) * 7.5); c.stroke();
  },
};
function updateDay(dt) {
  if (sleep && (sleep.map !== map || mode !== 'play')) wakeUp();
  if (!dayFF) { if (sleep) wakeUp(); return; }
  const d = Math.min(dayFF.left, dayFF.rate * dt);
  rt.dayOff += d * DAY_MS; dayFF.left -= d;
  if (dayFF.left <= 1e-6) { dayFF = null; saveGameSoon(); }
}

/* ---------- Bett: schlafen ---------- */
let sleep = null;   // { o: Bett, map, x, y: wo die Figur vorher stand }
const sleeping = () => !!sleep;
function sleepIn(o) {
  if (!dayOn()) { toast('Tag und Nacht ist in dieser Welt ausgeschaltet', 1200); return; }
  const p = world.player;
  dayToggle();
  if (!dayFF) return;
  dayFF.rate = dayFF.left / 3.5;
  sleep = { o, map, x: p.x, y: p.y };
  p._moving = false; p._dir = { x: 0, y: 1 };
}
function wakeUp() {
  const p = world.player;
  if (sleep.map === map) { p.x = sleep.x; p.y = sleep.y; }
  sleep = null;
}
// Figur liegt im Bett: nur der Kopf auf dem Kissen schaut heraus (die Decke wird darüber gezeichnet)
function drawSleeper(c, o) {
  const p = world.player, sp = p.sprite && typeof getSprite === 'function' && getSprite(p.sprite);
  const hh = sp ? sp.h * SPR_SCALE * charSize(p) : 52 * charScale(p);
  const fy = o.y - 73 + hh * 0.78;
  c.save();
  c.beginPath(); c.rect(o.x - 21, o.y - 92, 42, 33); c.clip();
  drawCharacter(c, { ...p, type: 'npc', id: 0, x: o.x, y: fy, _dir: { x: 0, y: 1 }, _moving: false, _phase: 0 });
  c.restore();
}
{
  const bed = DEFS.bed.draw;
  DEFS.bed.draw = function (c, o) {
    if (!(sleep && sleep.o === o)) { bed.call(this, c, o); return; }
    // Bett ohne Decke, dann Figur, dann die Decke wieder darüber
    c.save(); c.beginPath(); c.rect(o.x - 30, o.y - 95, 60, 36); c.clip(); bed.call(this, c, o); c.restore();
    drawSleeper(c, o);
    c.save(); c.beginPath(); c.rect(o.x - 30, o.y - 60, 60, 70); c.clip(); bed.call(this, c, o); c.restore();
  };
  const pl = DEFS.player.draw;
  DEFS.player.draw = function (c, o) { if (sleep && mode === 'play') return; pl.call(this, c, o); };
}

/* ---------- Zeichnen ---------- */
let nightCv = null;
// Lichtquellen: [x, y, Radius, Stärke 0–1, Höhe (1 = Kreis, kleiner = flach am Boden)]
function nightLights(list) {
  const L = [];
  for (const o of list) {
    switch (o.type) {
      case 'lamp': L.push([o.x, o.y - 6, 105, 1, 0.55], [o.x, o.y - 68, 34, 0.9]); break;   // Lichtkegel am Boden um den Pfahl + Schein oben
      case 'campfire': L.push([o.x, o.y - 12, 120, 1]); break;
      case 'fireplace': L.push([o.x, o.y - 18, 130, 1]); break;
      case 'house':
        if (o.enter) { for (const wx of [o.x - 39, o.x + 37]) L.push([wx, o.y - 40, 34, 0.8]); L.push([o.x, o.y - 18, 30, 0.6]); }
        break;
      case 'radio': if (typeof radioOn === 'function' && radioOn(o)) L.push([o.x, o.y - 14 - radioLift(o), 26, 0.5]); break;
      case 'player': L.push([o.x, o.y - 22, 76, 0.35, 0.82]); break;   // man sieht sich selbst noch
    }
  }
  return L;
}
// nach den Objekten, vor Namen / Hinweisen / Sprechblasen
function drawNight(list) {
  if (mode !== 'play' || !dayOn()) return;
  const n = nightLevel() * (map.kind === 'room' ? 0.45 : 1);   // drinnen ist es heller
  if (n < 0.01) return;
  const cw = canvas.width, ch = canvas.height;
  if (!nightCv) nightCv = document.createElement('canvas');
  if (nightCv.width !== cw || nightCv.height !== ch) { nightCv.width = cw; nightCv.height = ch; }
  const c = nightCv.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, cw, ch);
  // Farbe: am Abend/Morgen wärmer (lila-orange), in der Nacht dunkelblau
  const warm = 1 - n;
  c.fillStyle = `rgba(${Math.round(18 + 70 * warm)},${Math.round(24 + 10 * warm)},${Math.round(64 - 10 * warm)},${(0.68 * n).toFixed(3)})`;
  c.fillRect(0, 0, cw, ch);
  // Lichter ausschneiden (weicher Rand)
  c.setTransform(ctx.getTransform());
  c.globalCompositeOperation = 'destination-out';
  const lights = nightLights(list);
  for (const [x, y, r, k, sy = 1] of lights) {
    c.save(); c.translate(x, y); c.scale(1, sy);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, `rgba(0,0,0,${k})`); g.addColorStop(0.5, `rgba(0,0,0,${k * 0.6})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(nightCv, 0, 0);
  // warmer Schein um die Lichter
  ctx.setTransform(c.getTransform());
  ctx.globalCompositeOperation = 'lighter';
  for (const [x, y, r, k, sy = 1] of lights) {
    if (k < 0.6) continue;
    ctx.save(); ctx.translate(x, y); ctx.scale(1, sy);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.7);
    g.addColorStop(0, `rgba(255,190,90,${0.16 * n * k})`); g.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 0.7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}
