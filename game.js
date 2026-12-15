'use strict';
/* =========================================================================
   misGame – kleines 2D-RPG (3/4-Ansicht) mit eingebautem Editor
   P: Spielmodus <-> Bearbeitungsmodus · Tab: Inventar
   ========================================================================= */

const T = 48;                       // Kachelgrösse in Welt-Pixeln
const PR = 11;                      // Kollisionsradius Spielfigur
const STORAGE_KEY = 'lindenhain-world-v1';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const tmp = document.createElement('canvas');   // für halbtransparente / eingefärbte Objekte
const tctx = tmp.getContext('2d');
let W = 0, H = 0, DPR = 1;

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
}
addEventListener('resize', resize);
resize();

/* ---------------------------------------------------------------- Utils */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
function hash2(x, y) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shade(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = a < 0 ? 0 : 255, p = Math.abs(a);
  r = Math.round(r + (t - r) * p); g = Math.round(g + (t - g) * p); b = Math.round(b + (t - b) * p);
  return `rgb(${r},${g},${b})`;
}
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const $ = id => document.getElementById(id);

/* ------------------------------------------------------ Zeichen-Helfer */
function circle(c, x, y, r, col) { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
function ellipse(c, x, y, rx, ry, col) { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill(); }
function shadow(c, x, y, rx, ry) { ellipse(c, x, y, rx, ry, 'rgba(40,60,30,0.22)'); }
function rrect(c, x, y, w, h, r, col) { c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); }
function poly(c, pts, col) {
  c.fillStyle = col; c.beginPath(); c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath(); c.fill();
}

/* ------------------------------------------------------------- Terrain */
const TILES = [
  { name: 'Gras',      fill: '#8cc46c', edge: '#8cc46c' },
  { name: 'Weg',       fill: '#dcc79c', edge: '#c6aa78' },
  { name: 'Sand',      fill: '#efe0b3', edge: '#dcc78f' },
  { name: 'Wasser',    fill: '#64a9d1', edge: '#a9d8ec', block: true },
  { name: 'Pflaster',  fill: '#c2bfb6', edge: '#9e9a90' },
  { name: 'Holzboden', fill: '#c99f6e', edge: '#a97f52' },
  { name: 'Wand',      fill: '#e6d6ba', edge: '#5b4636', block: true },
];
const WALL = 6;
const TILE_DRAW_ORDER = [2, 1, 4, 5, 3];
const SOFT = new Set([1, 2, 4, 5]);   // Beläge, die weich ineinander übergehen
const softPair = (a, b) => SOFT.has(a) && SOFT.has(b);

/* ------------------------------------------------------------- Figuren */
const SKINS = ['#f2cfae', '#e6b991', '#c68b63', '#8d5a3b'];
const HAIRS = ['#3b2a20', '#6b4423', '#c98b3c', '#2b2b2b', '#d9d2c5', '#a33c2a'];
const CLOTHES = ['#d9534f', '#5b8dd9', '#e0a03c', '#8e5bd9', '#3fa87a', '#d95b9a', '#4fb3c9', '#7a8a3a'];

const BODY = {
  mann: { label: 'Mann', s: 1 },
  frau: { label: 'Frau', s: 0.96, dress: true, long: true },
  maedchen: { label: 'Mädchen', s: 0.74, dress: true, tails: true },
  junge: { label: 'Junge', s: 0.74 },
};
const NPC_ALIAS = { woman: 'frau', girl: 'maedchen', boy: 'junge' };   // Paletten-Einträge → Person mit Figur
const bodyOf = o => ((o.type === 'npc' || o.type === 'player') && BODY[o.body]) || BODY.mann;
// Grösse und Bewegung gehören zum Spriteset (im Spriteset-Fenster einstellbar); Standard-Figur = 1
// Arme: wie stark sie beim Laufen schwingen · Augen: wie stark sie beim Seitwärtsblick zusammenrücken
const charSet = o => ((o.type === 'npc' || o.type === 'player') && typeof getSprite === 'function' && getSprite(o.sprite)) || null;
const charSize = o => { const sp = charSet(o); return sp && sp.size ? clamp(sp.size, 0.5, 1.6) : 1; };
const charOpt = o => { const sp = charSet(o) || {}; return { arm: sp.arms ?? 1, eye: sp.eyes ?? 1 }; };
const charScale = o => bodyOf(o).s * charSize(o);
function drawCharacter(c, o) {
  if (o.sprite && typeof getSprite === 'function' && getSprite(o.sprite)) { drawSpriteChar(c, o); return; }
  const b = bodyOf(o), sc = charScale(o);
  if (sc !== 1) { c.save(); c.translate(o.x, o.y); c.scale(sc, sc); c.translate(-o.x, -o.y); }
  drawCharacterBody(c, o, b);
  if (sc !== 1) c.restore();
}
function drawCharacterBody(c, o, b) {
  const x = o.x, y = o.y;
  const dir = o._dir || { x: 0, y: 1 };
  const ph = o._phase || 0, moving = !!o._moving;
  const sw = moving ? Math.sin(ph) : 0;
  const bob = moving ? -Math.abs(Math.cos(ph)) * 1.5 : Math.sin(time * 2 + (o.id || 0)) * 0.4;

  shadow(c, x, y, 13, 5);
  rrect(c, x - 7, y - 12 - Math.max(0, sw) * 2.5, 6, 12, 3, '#4a4552');
  rrect(c, x + 1, y - 12 - Math.max(0, -sw) * 2.5, 6, 12, 3, '#4a4552');
  const by = y - 11 + bob;
  const hx = x + dir.x * 1.5, hy = by - 28, hair = o.hair || HAIRS[0];
  const back = dir.y < -0.4;
  // lange Haare fallen hinter dem Rücken bis über die Schultern
  const longHair = () => {
    c.fillStyle = hair; c.beginPath();
    c.moveTo(hx - 10, hy - 3);
    c.bezierCurveTo(hx - 14, hy + 8, hx - 13, hy + 18, hx - 11, hy + 25);
    c.quadraticCurveTo(hx - 6, hy + 28, hx - 2, hy + 25);
    c.quadraticCurveTo(hx + 3, hy + 28, hx + 7, hy + 25);
    c.quadraticCurveTo(hx + 11, hy + 27, hx + 11.5, hy + 23);
    c.bezierCurveTo(hx + 13, hy + 16, hx + 14, hy + 8, hx + 10, hy - 3);
    c.closePath(); c.fill();
  };
  if (b.long && !back) longHair();
  const arm = shade(o.color, -0.18), co = charOpt(o), asw = sw * 2 * co.arm;
  rrect(c, x - 13, by - 17 + asw, 5, 12, 2.5, arm);
  rrect(c, x + 8, by - 17 - asw, 5, 12, 2.5, arm);
  if (b.dress) {
    rrect(c, x - 8, by - 20, 16, 11, 5, o.color);
    poly(c, [x - 8, by - 11, x + 8, by - 11, x + 12, by + 2, x - 12, by + 2], o.color);
    c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(x - 8, by - 12, 16, 2);
  } else {
    rrect(c, x - 9, by - 20, 18, 20, 6, o.color);
    c.fillStyle = 'rgba(0,0,0,0.13)'; c.fillRect(x - 9, by - 6, 18, 3);
  }
  if (b.tails) { circle(c, hx - 12, hy + 1, 4.5, hair); circle(c, hx + 12, hy + 1, 4.5, hair); }
  circle(c, hx, hy, 10, o.skin || SKINS[0]);
  c.fillStyle = hair;
  c.beginPath();
  if (back) c.arc(hx, hy, 10.6, 0, Math.PI * 2);
  else { c.arc(hx, hy - 1.5, 10.6, Math.PI, Math.PI * 2); c.closePath(); }
  c.fill();
  if (b.long) {
    if (back) longHair();
    else {
      // Seitenscheitel und Strähnen neben dem Gesicht (lassen das Gesicht frei)
      poly(c, [hx - 10.4, hy - 2, hx - 2, hy - 11, hx + 6, hy - 10, hx - 4, hy - 5, hx - 8, hy + 1], hair);
      rrect(c, hx - 11.5, hy - 3, 4, 17, 2, hair);
      rrect(c, hx + 7.5, hy - 3, 4, 17, 2, hair);
    }
  }
  if (dir.y >= -0.4) {
    const ex = hx + dir.x * 4, ey = hy + 2 + dir.y * 1.2;
    const sp = 3.6 * Math.max(0.15, 1 - Math.abs(dir.x) * 0.45 * co.eye);
    circle(c, ex - sp, ey, 1.6, '#2b2b33');
    circle(c, ex + sp, ey, 1.6, '#2b2b33');
  }
  if (o.type === 'player' && mode === 'play') drawHeld(c, o, by);
}

/* ------------------------------------------------------ Objekt-Typen */
const TREE_G = [['#4f8a3c', '#64a34a', '#82bd5e'], ['#3f7a45', '#52944f', '#74b067'], ['#6a9a3a', '#82b346', '#a2cb5e']];
const ROOFS = [['#c4603f', '#9c4630'], ['#5a7ea6', '#43617f'], ['#6f9a52', '#557a3d'], ['#8a6a9e', '#6b4f7d']];
const BLANKETS = ['#5b8dd9', '#d9534f', '#3fa87a', '#8e5bd9'];
const BOOKS = ['#c4603f', '#5a7ea6', '#6f9a52', '#e0a03c', '#8a6a9e', '#d9d2c5'];
const ROCK = [-20, 0, -23, -10, -13, -22, 5, -26, 20, -15, 23, -3, 14, 4, -12, 4];
const ROCKTOP = [-17, -11, -10, -20, 5, -23, 16, -14, 5, -8, -8, -7];
const treeS = o => 0.85 + o.v * 0.35;
const pineS = o => 0.85 + o.v * 0.4;
const bushS = o => 0.8 + o.v * 0.4;
const rockS = o => 0.65 + o.v * 0.6;
const WOOD = '#b0855a', WOOD_D = '#8d6643', WOOD_L = '#c99f6e', WOOD_DD = '#7b5636';

const DEFS = {
  /* ---------- Natur ---------- */
  tree: {
    label: 'Baum',
    collider: o => ({ c: [o.x, o.y - 3, 10] }),
    bounds: o => { const s = treeS(o); return { x: o.x - 34 * s, y: o.y - 96 * s, w: 68 * s, h: 96 * s + 8 }; },
    draw(c, o) {
      const s = treeS(o), x = o.x, y = o.y, g = TREE_G[Math.floor(o.v * 3) % 3];
      shadow(c, x, y, 24 * s, 8 * s);
      rrect(c, x - 6, y - 38 * s, 12, 38 * s, 3, WOOD_DD);
      c.fillStyle = '#6a4a2e'; c.fillRect(x + 1, y - 38 * s + 2, 4, 38 * s - 4);
      circle(c, x - 15 * s, y - 54 * s, 19 * s, g[0]);
      circle(c, x + 15 * s, y - 54 * s, 19 * s, g[0]);
      circle(c, x, y - 64 * s, 28 * s, g[0]);
      circle(c, x - 4 * s, y - 68 * s, 24 * s, g[1]);
      circle(c, x - 11 * s, y - 77 * s, 11 * s, g[2]);
    },
  },
  pine: {
    label: 'Tanne',
    collider: o => ({ c: [o.x, o.y - 3, 9] }),
    bounds: o => { const s = pineS(o); return { x: o.x - 27 * s, y: o.y - 88 * s, w: 54 * s, h: 88 * s + 8 }; },
    draw(c, o) {
      const s = pineS(o), x = o.x, y = o.y;
      shadow(c, x, y, 19 * s, 7 * s);
      rrect(c, x - 4, y - 16 * s, 8, 16 * s, 2, '#6a4a2e');
      for (let i = 0; i < 3; i++) {
        const w = (26 - i * 6) * s, b = y - (12 + i * 20) * s, t = b - 34 * s;
        poly(c, [x, t, x + w, b, x - w, b], '#3c6e47');
        poly(c, [x, t, x, b, x - w, b], '#4f8758');
      }
    },
  },
  bush: {
    label: 'Busch',
    collider: o => ({ c: [o.x, o.y - 6, 13 * bushS(o)] }),
    bounds: o => { const s = bushS(o); return { x: o.x - 24 * s, y: o.y - 33 * s, w: 48 * s, h: 33 * s + 6 }; },
    draw(c, o) {
      const s = bushS(o), x = o.x, y = o.y;
      shadow(c, x, y, 21 * s, 6 * s);
      circle(c, x - 10 * s, y - 11 * s, 12 * s, '#4d8a3d');
      circle(c, x + 10 * s, y - 11 * s, 12 * s, '#4d8a3d');
      circle(c, x, y - 18 * s, 14 * s, '#5c9c48');
      circle(c, x - 4 * s, y - 22 * s, 7 * s, '#7ab85e');
      // Beerenstrauch: 2–3 kleine Trauben mit je 3–4 Beeren
      if (o.v > 0.55 && !(typeof isHarvested === 'function' && isHarvested(o))) {
        const nc = 2 + Math.floor(objRand(o, 1) * 2);
        [[-9, -12], [6, -20], [11, -9]].slice(0, nc).forEach(([a, b], k) => {
          const nb = 3 + Math.floor(objRand(o, 2 + k) * 2), cx = x + a * s, cy = y + b * s;
          for (const [u, w] of [[-1.5, -1], [1.5, -1], [0, 1.4], [3, 1.2]].slice(0, nb)) {
            circle(c, cx + u, cy + w, 1.7, '#c93a4a'); circle(c, cx + u - 0.5, cy + w - 0.6, 0.55, 'rgba(255,255,255,0.55)');
          }
        });
      }
    },
  },
  rock: {
    label: 'Stein',
    collider: o => ({ c: [o.x, o.y - 6, 17 * rockS(o)] }),
    bounds: o => { const s = rockS(o); return { x: o.x - 25 * s, y: o.y - 28 * s, w: 50 * s, h: 34 * s }; },
    draw(c, o) {
      const s = rockS(o);
      shadow(c, o.x, o.y + 2, 24 * s, 7 * s);
      poly(c, ROCK.map((v, i) => (i % 2 ? o.y + v * s : o.x + v * s)), '#8e8b84');
      poly(c, ROCKTOP.map((v, i) => (i % 2 ? o.y + v * s : o.x + v * s)), '#b4b1aa');
    },
  },
  flowers: {
    label: 'Blumen',
    collider: () => null,
    bounds: o => ({ x: o.x - 22, y: o.y - 22, w: 44, h: 26 }),
    draw(c, o) {
      const r = mulberry32(Math.floor(o.v * 1e9));
      const cols = ['#f06292', '#ffd54f', '#ffffff', '#ba68c8', '#ff8a65'];
      c.strokeStyle = '#4f8a3c'; c.lineWidth = 1.5;
      for (let i = 0; i < 7; i++) {
        const fx = o.x + (r() - 0.5) * 36, fy = o.y - 8 + (r() - 0.5) * 18;
        c.beginPath(); c.moveTo(fx, fy + 5); c.lineTo(fx, fy); c.stroke();
        circle(c, fx, fy, 3.2, cols[Math.floor(r() * cols.length)]);
        circle(c, fx, fy, 1.2, '#fff3b0');
      }
    },
  },

  /* ---------- Gebäude ---------- */
  house: {
    label: 'Haus',
    collider: o => ({ r: [o.x - 72, o.y - 46, 144, 46] }),
    bounds: o => ({ x: o.x - 88, y: o.y - 142, w: 176, h: 152 }),
    draw(c, o) {
      const x = o.x, y = o.y, r = ROOFS[Math.floor(o.v * ROOFS.length) % ROOFS.length];
      shadow(c, x, y + 1, 84, 9);
      rrect(c, x - 70, y - 64, 140, 64, 3, '#f0e4ca');
      c.fillStyle = '#ddcfb2'; c.fillRect(x - 70, y - 10, 140, 10);
      c.fillStyle = 'rgba(120,90,50,0.08)'; c.fillRect(x + 44, y - 64, 26, 64);
      // Tür
      rrect(c, x - 13, y - 42, 26, 42, [11, 11, 0, 0], '#6b4a2d');
      if (o.enter) {
        rrect(c, x - 10, y - 39, 20, 39, [9, 9, 0, 0], '#3a2a1c');           // offen, dunkler Innenraum
        rrect(c, x - 10, y - 39, 6, 39, [9, 0, 0, 0], '#8f6642');            // aufgeschwungener Flügel
        rrect(c, x - 20, y + 1, 40, 8, 3, '#a8443a');                         // Fussmatte
        rrect(c, x - 16, y + 3, 32, 4, 2, '#c9614f');
      } else {
        rrect(c, x - 10, y - 39, 20, 39, [9, 9, 0, 0], '#8f6642');
        circle(c, x + 5, y - 19, 1.8, '#e8c66a');
      }
      rrect(c, x - 17, y - 3, 34, 5, 2, '#c9bfae');
      for (const wx of [x - 50, x + 26]) {
        rrect(c, wx - 2, y - 52, 26, 24, 3, '#ffffff');
        rrect(c, wx + 1, y - 49, 20, 18, 2, o.enter ? '#f7dc8f' : '#9fcde6');
        c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(wx + 3, y - 47, 6, 4);
        c.fillStyle = '#ffffff'; c.fillRect(wx + 10, y - 49, 2, 18); c.fillRect(wx + 1, y - 41, 20, 2);
        rrect(c, wx - 4, y - 29, 30, 4, 2, '#d6c6a6');
      }
      poly(c, [x - 84, y - 66, x + 84, y - 66, x + 66, y - 140, x - 66, y - 140], r[0]);
      c.strokeStyle = 'rgba(0,0,0,0.09)'; c.lineWidth = 2;
      c.beginPath();
      for (let i = 1; i < 5; i++) {
        const t = i / 5, yy = y - 66 - 74 * t, hw = 84 - 18 * t;
        c.moveTo(x - hw, yy); c.lineTo(x + hw, yy);
      }
      c.stroke();
      poly(c, [x - 66, y - 140, x + 66, y - 140, x + 64, y - 133, x - 64, y - 133], 'rgba(255,255,255,0.18)');
      poly(c, [x - 87, y - 67, x + 87, y - 67, x + 87, y - 58, x - 87, y - 58], r[1]);
      rrect(c, x + 30, y - 132, 16, 28, 2, '#a39d91');
      rrect(c, x + 28, y - 136, 20, 6, 2, '#8c867b');
    },
  },
  fence: {
    label: 'Zaun',
    collider: o => (o.rot ? { r: [o.x - 4, o.y - 50, 8, 53] } : { r: [o.x - 24, o.y - 5, 48, 8] }),
    bounds: o => (o.rot ? { x: o.x - 7, y: o.y - 72, w: 14, h: 78 } : { x: o.x - 28, y: o.y - 25, w: 56, h: 30 }),
    draw(c, o) {
      const x = o.x, y = o.y, cap = '#c49a6c';
      const post = (px, py) => { rrect(c, px - 3, py - 22, 6, 23, 2, WOOD); rrect(c, px - 3, py - 22, 6, 4, 2, cap); };
      c.fillStyle = 'rgba(40,60,30,0.16)';
      if (!o.rot) {
        c.fillRect(x - 24, y - 2, 48, 5);
        rrect(c, x - 24, y - 18, 48, 4, 1.5, WOOD_D);
        rrect(c, x - 24, y - 10, 48, 4, 1.5, WOOD_D);
        post(x - 24, y); post(x + 24, y);
      } else {
        c.fillRect(x - 3, y - 48, 6, 50);
        post(x, y - 48);
        rrect(c, x - 2, y - 62, 4, 50, 2, WOOD_D);
        post(x, y);
      }
    },
  },
  well: {
    label: 'Brunnen',
    collider: o => ({ c: [o.x, o.y - 10, 21] }),
    bounds: o => ({ x: o.x - 32, y: o.y - 68, w: 64, h: 76 }),
    draw(c, o) {
      const st = wellStage(o);
      if (st === 'broken') { drawBrokenWell(c, o); return; }
      if (st === 'plan') { drawWellPlan(c, o); return; }
      drawWell(c, o);
    },
  },
  lamp: {
    label: 'Laterne',
    collider: o => ({ c: [o.x, o.y - 2, 5] }),
    bounds: o => ({ x: o.x - 14, y: o.y - 84, w: 28, h: 88 }),
    draw(c, o) {
      const x = o.x, y = o.y;
      const g = c.createRadialGradient(x, y - 67, 2, x, y - 67, 42);
      g.addColorStop(0, 'rgba(255,232,150,0.38)'); g.addColorStop(1, 'rgba(255,232,150,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y - 67, 42, 0, Math.PI * 2); c.fill();
      shadow(c, x, y, 8, 3);
      rrect(c, x - 5, y - 6, 10, 6, 2, '#3b4250');
      rrect(c, x - 2, y - 62, 4, 58, 2, '#4a5263');
      rrect(c, x - 8, y - 76, 16, 15, 3, '#3b4250');
      rrect(c, x - 5.5, y - 73.5, 11, 10, 2, '#ffe9a8');
      poly(c, [x - 10, y - 75, x + 10, y - 75, x, y - 83], '#3b4250');
    },
  },
  sign: {
    label: 'Schild',
    collider: o => ({ c: [o.x, o.y - 2, 8] }),
    bounds: o => ({ x: o.x - 20, y: o.y - 47, w: 40, h: 51 }),
    draw(c, o) {
      const x = o.x, y = o.y;
      shadow(c, x, y, 12, 4);
      rrect(c, x - 2.5, y - 30, 5, 30, 2, WOOD_DD);
      rrect(c, x - 18, y - 45, 36, 22, 4, '#a8794a');
      rrect(c, x - 16, y - 43, 32, 18, 3, '#c79c66');
      c.fillStyle = WOOD_D;
      if (o.title) {   // Aufschrift auf dem Schild (z. B. „Laden“, bis 2 Zeilen), sonst Andeutung von Text
        const ls = String(o.title).split('\n').slice(0, 2);
        let fs = ls.length > 1 ? 8 : 9.5; c.font = `800 ${fs}px system-ui, sans-serif`;
        while (fs > 4 && Math.max(...ls.map(l => c.measureText(l).width)) > 31) c.font = `800 ${--fs}px system-ui, sans-serif`;
        c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#5a3d22';
        ls.forEach((l, i) => c.fillText(l, x, y - 34 + (i - (ls.length - 1) / 2) * (fs + 1)));
      } else { c.fillRect(x - 11, y - 39, 22, 2); c.fillRect(x - 11, y - 35, 16, 2); c.fillRect(x - 11, y - 31, 19, 2); }
    },
  },

  /* ---------- Möbel ---------- */
  table: {
    label: 'Tisch',
    collider: o => ({ r: [o.x - 28, o.y - 24, 56, 18] }),
    bounds: o => ({ x: o.x - 32, y: o.y - 38, w: 64, h: 42 }),
    draw(c, o) {
      const x = o.x, y = o.y;
      shadow(c, x, y - 2, 32, 7);
      rrect(c, x - 26, y - 16, 5, 16, 2, WOOD_DD);
      rrect(c, x + 21, y - 16, 5, 16, 2, WOOD_DD);
      rrect(c, x - 30, y - 36, 60, 22, 4, WOOD_L);
      rrect(c, x - 30, y - 20, 60, 7, [0, 0, 4, 4], '#a57c50');
      c.fillStyle = 'rgba(255,255,255,0.15)'; c.fillRect(x - 26, y - 33, 40, 2);
    },
  },
  chair: {
    label: 'Stuhl',
    collider: o => ({ c: [o.x, o.y - 5, 8] }),
    bounds: o => ({ x: o.x - 12, y: o.y - 36, w: 24, h: 40 }),
    draw(c, o) {
      const x = o.x, y = o.y;
      shadow(c, x, y, 11, 4);
      rrect(c, x - 9, y - 10, 3, 10, 1, WOOD_DD);
      rrect(c, x + 6, y - 10, 3, 10, 1, WOOD_DD);
      rrect(c, x - 10, y - 34, 20, 19, 3, '#a57c50');
      c.fillStyle = WOOD_L; c.fillRect(x - 6, y - 30, 3, 13); c.fillRect(x + 3, y - 30, 3, 13);
      rrect(c, x - 11, y - 16, 22, 7, 2, WOOD_L);
    },
  },
  bed: {
    label: 'Bett',
    collider: o => ({ r: [o.x - 23, o.y - 84, 46, 82] }),
    bounds: o => ({ x: o.x - 26, y: o.y - 90, w: 52, h: 94 }),
    draw(c, o) {
      const x = o.x, y = o.y, b = BLANKETS[Math.floor(o.v * BLANKETS.length) % BLANKETS.length];
      shadow(c, x, y, 26, 6);
      rrect(c, x - 24, y - 88, 48, 88, 5, WOOD_D);
      rrect(c, x - 21, y - 84, 42, 78, 4, '#f3efe6');
      rrect(c, x - 16, y - 81, 32, 15, 6, '#dcd6c8');
      rrect(c, x - 16, y - 82, 32, 13, 6, '#fdfcf8');
      rrect(c, x - 21, y - 60, 42, 54, [3, 3, 4, 4], b);
      rrect(c, x - 21, y - 60, 42, 7, 3, shade(b, 0.3));
      rrect(c, x - 24, y - 10, 48, 10, 3, WOOD_DD);
    },
  },
  shelf: {
    label: 'Regal',
    collider: o => ({ r: [o.x - 26, o.y - 16, 52, 16] }),
    bounds: o => ({ x: o.x - 28, y: o.y - 86, w: 56, h: 90 }),
    draw(c, o) {
      const x = o.x, y = o.y, r = mulberry32(Math.floor(o.v * 1e9));
      rrect(c, x - 26, y - 84, 52, 84, 3, WOOD_DD);
      rrect(c, x - 22, y - 80, 44, 76, 2, '#5e4029');
      for (let row = 0; row < 4; row++) {
        const base = y - 80 + row * 19 + 17;
        let bx = x - 21;
        while (bx < x + 17) {
          const w = 4 + Math.floor(r() * 4), h = 10 + Math.floor(r() * 5);
          if (r() < 0.12) { bx += w; continue; }
          c.fillStyle = BOOKS[Math.floor(r() * BOOKS.length)];
          c.fillRect(bx, base - h, Math.min(w - 1, x + 21 - bx), h);
          bx += w;
        }
        c.fillStyle = WOOD_D; c.fillRect(x - 22, base, 44, 3);
      }
    },
  },
  counter: {
    label: 'Theke',
    collider: o => ({ r: [o.x - 48, o.y - 26, 96, 26] }),
    bounds: o => ({ x: o.x - 52, y: o.y - 44, w: 104, h: 48 }),
    draw(c, o) {
      const x = o.x, y = o.y;
      shadow(c, x, y, 50, 6);
      rrect(c, x - 48, y - 34, 96, 34, 3, WOOD_D);
      for (let i = 0; i < 4; i++) rrect(c, x - 44 + i * 23, y - 26, 19, 22, 2, WOOD_DD);
      rrect(c, x - 50, y - 42, 100, 12, 3, WOOD_L);
      c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(x - 46, y - 40, 70, 2);
    },
  },
  barrel: {
    label: 'Fass',
    collider: o => ({ c: [o.x, o.y - 6, 13] }),
    bounds: o => ({ x: o.x - 15, y: o.y - 40, w: 30, h: 44 }),
    draw(c, o) {
      const x = o.x, y = o.y;
      shadow(c, x, y, 15, 5);
      rrect(c, x - 13, y - 34, 26, 33, 8, '#a0703f');
      c.fillStyle = '#5a4a3a'; c.fillRect(x - 13, y - 27, 26, 3); c.fillRect(x - 13, y - 11, 26, 3);
      ellipse(c, x, y - 33, 13, 5, '#c4925a');
      ellipse(c, x, y - 33, 9, 3, WOOD_D);
    },
  },
  chest: {
    label: 'Truhe',
    collider: o => ({ r: [o.x - 17, o.y - 14, 34, 14] }),
    bounds: o => ({ x: o.x - 20, y: o.y - 32, w: 40, h: 36 }),
    draw(c, o) {
      const x = o.x, y = o.y;
      shadow(c, x, y, 19, 5);
      if (typeof openChestObj !== 'undefined' && openChestObj && openChestObj.id === o.id) {   // geöffnet: Deckel hoch
        rrect(c, x - 18, y - 40, 36, 14, [7, 7, 2, 2], '#8a5f34');
        c.fillStyle = '#d6b45a'; c.fillRect(x - 12, y - 40, 4, 14); c.fillRect(x + 8, y - 40, 4, 14);
        rrect(c, x - 17, y - 22, 34, 22, 3, '#9a6b3c');
        rrect(c, x - 15, y - 24, 30, 6, 2, '#4a3220');
        c.fillStyle = '#d6b45a'; c.fillRect(x - 12, y - 22, 4, 22); c.fillRect(x + 8, y - 22, 4, 22);
        return;
      }
      rrect(c, x - 17, y - 22, 34, 22, 3, '#9a6b3c');
      rrect(c, x - 18, y - 29, 36, 11, [7, 7, 2, 2], '#b0814c');
      c.fillStyle = '#d6b45a'; c.fillRect(x - 12, y - 29, 4, 29); c.fillRect(x + 8, y - 29, 4, 29);
      rrect(c, x - 3, y - 20, 6, 6, 1, '#e8c66a');
    },
  },
  fireplace: {
    label: 'Kamin',
    collider: o => ({ r: [o.x - 36, o.y - 22, 72, 22] }),
    bounds: o => ({ x: o.x - 42, y: o.y - 82, w: 84, h: 86 }),
    draw(c, o) {
      const x = o.x, y = o.y;
      rrect(c, x - 36, y - 74, 72, 74, 4, '#a09a8e');
      c.fillStyle = 'rgba(0,0,0,0.08)';
      for (const [a, b, w] of [[-30, -66, 16], [-8, -60, 20], [14, -68, 16], [-28, -30, 12], [22, -24, 10]]) c.fillRect(x + a, y + b, w, 7);
      rrect(c, x - 40, y - 80, 80, 9, 3, WOOD_DD);
      rrect(c, x - 22, y - 48, 44, 48, [18, 18, 0, 0], '#2b2420');
      const g = c.createRadialGradient(x, y - 14, 2, x, y - 14, 40);
      g.addColorStop(0, 'rgba(255,170,80,0.45)'); g.addColorStop(1, 'rgba(255,170,80,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y - 14, 40, 0, Math.PI * 2); c.fill();
      const f = Math.sin(time * 12 + o.v * 9) * 2.5, f2 = Math.cos(time * 9 + o.v * 5) * 2;
      poly(c, [x - 15, y - 4, x - 7, y - 26 - f, x - 1, y - 14, x + 6, y - 32 + f2, x + 15, y - 4], '#f39c34');
      poly(c, [x - 8, y - 4, x - 2, y - 18 + f, x + 3, y - 10, x + 7, y - 20 - f2, x + 9, y - 4], '#ffd25a');
      rrect(c, x - 17, y - 7, 34, 6, 3, '#5a3a22');
    },
  },
  rug: {
    label: 'Teppich',
    flat: true,
    collider: () => null,
    bounds: o => ({ x: o.x - 56, y: o.y - 48, w: 112, h: 64 }),
    draw(c, o) {
      const x = o.x, y = o.y - 16;
      rrect(c, x - 54, y - 30, 108, 60, 6, '#a8443a');
      rrect(c, x - 47, y - 23, 94, 46, 4, '#c9614f');
      for (const dx of [-28, 0, 28]) poly(c, [x + dx, y - 12, x + dx + 11, y, x + dx, y + 12, x + dx - 11, y], '#e8b46a');
    },
  },
  plant: {
    label: 'Pflanze',
    collider: o => ({ c: [o.x, o.y - 4, 10] }),
    bounds: o => ({ x: o.x - 18, y: o.y - 50, w: 36, h: 54 }),
    draw(c, o) {
      const x = o.x, y = o.y;
      shadow(c, x, y, 11, 4);
      for (const a of [-1, -0.5, 0, 0.5, 1]) {
        c.fillStyle = a === 0 ? '#6fae55' : '#4f8a3c';
        c.beginPath(); c.ellipse(x + Math.sin(a) * 10, y - 30 - Math.cos(a) * 7, 5, 13, a, 0, Math.PI * 2); c.fill();
      }
      poly(c, [x - 10, y - 18, x + 10, y - 18, x + 7, y, x - 7, y], '#c0684a');
      rrect(c, x - 11, y - 21, 22, 5, 2, '#a85a3f');
    },
  },
  anvil: {
    label: 'Amboss',
    collider: o => ({ r: [o.x - 14, o.y - 12, 28, 12] }),
    bounds: o => ({ x: o.x - 26, y: o.y - 34, w: 52, h: 38 }),
    draw(c, o) {
      const x = o.x, y = o.y;
      shadow(c, x, y, 20, 5);
      rrect(c, x - 12, y - 12, 24, 12, 2, '#4a4f58');
      rrect(c, x - 6, y - 21, 12, 10, 1, '#3c4048');
      poly(c, [x - 24, y - 30, x + 16, y - 30, x + 20, y - 24, x + 14, y - 20, x - 12, y - 20], '#5b616b');
      poly(c, [x - 24, y - 30, x + 16, y - 30, x + 17, y - 27, x - 18, y - 27], '#7a818c');
    },
  },
  painting: {
    label: 'Bild',
    flat: true,
    collider: () => null,
    bounds: o => ({ x: o.x - 20, y: o.y - 62, w: 40, h: 32 }),
    draw(c, o) {
      const x = o.x, y = o.y;
      rrect(c, x - 18, y - 60, 36, 28, 2, WOOD_D);
      rrect(c, x - 15, y - 57, 30, 22, 1, '#9fcde6');
      poly(c, [x - 15, y - 35, x - 15, y - 42, x - 5, y - 48, x + 5, y - 42, x + 15, y - 46, x + 15, y - 35], '#6f9a52');
      circle(c, x + 8, y - 51, 3, '#ffd25a');
    },
  },

  /* ---------- Figuren ---------- */
  npc: {
    label: 'Mann',
    collider: o => ({ c: [o.x, o.y, 11 * Math.max(0.85, charScale(o))] }),
    bounds: o => { const s = charScale(o); return { x: o.x - 17 * s, y: o.y - 52 * s, w: 34 * s, h: 52 * s + 6 }; },
    draw: drawCharacter,
  },
  woman: { label: 'Frau' },
  girl: { label: 'Mädchen' },
  boy: { label: 'Junge' },
  player: {
    label: 'Spielfigur (Startpunkt)',
    collider: () => null,
    bounds: o => ({ x: o.x - 15, y: o.y - 52, w: 30, h: 58 }),
    draw: drawCharacter,
  },
};
for (const k in NPC_ALIAS) Object.assign(DEFS[k], { collider: DEFS.npc.collider, bounds: DEFS.npc.bounds, draw: drawCharacter });
const TALKERS = new Set(['npc', 'sign']);
const DRAG_PLACE = new Set(['fence', 'flowers']);

const ROOM_KINDS = {
  wohn: 'Wohnstube', taverne: 'Taverne', laden: 'Laden', schmiede: 'Schmiede', bibliothek: 'Bibliothek', leer: 'Leerer Raum',
};

/* ------------------------------------------------------------ Zustand */
let world = null;        // { maps: {id: map}, player }
let map = null;          // aktuell angezeigte Karte
let viewId = 'main';
let nextId = 1;
let mode = 'play';
let tool = 'select';
let cat = 'boden';
let selected = null;
let hover = null;
let dialog = null;
let time = 0;
let editRot = 0;
const cam = { x: 0, y: 0, zoom: 1.2, base: 1.2 };   // base = gewählter Zoom im Spiel
const keys = {};
const mouse = { x: 0, y: 0, wx: 0, wy: 0, inside: false };
let drag = null;
const undoStack = [];

function setView(id) {
  if (!world.maps[id]) id = 'main';
  viewId = id;
  map = world.maps[id];
  updateMapBar();
}

/* -------------------------------------------------------- Welt-Daten */
function tileAt(tx, ty) {
  if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) return -1;
  return map.tiles[ty * map.w + tx];
}
function setTile(tx, ty, t) {
  if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) return;
  map.tiles[ty * map.w + tx] = t;
}
function makeObj(type, x, y, extra = {}) {
  if (NPC_ALIAS[type]) { extra = { body: NPC_ALIAS[type], ...extra }; type = 'npc'; }
  if (typeof ANIMAL_ALIAS !== 'undefined' && ANIMAL_ALIAS[type]) { extra = { species: ANIMAL_ALIAS[type], ...extra }; type = 'animal'; }
  const o = { id: nextId++, type, x, y, v: Math.random(), ...extra };
  if (type === 'fence') o.rot = extra.rot || 0;
  if (type === 'npc') {
    o.name = extra.name || 'Person';
    o.body = extra.body || 'mann';
    o.color = extra.color || pick(CLOTHES);
    o.hair = extra.hair || pick(HAIRS);
    o.skin = extra.skin || pick(SKINS);
    o.wander = !!extra.wander;
    o.vars = extra.vars || [];
    o.talk = extra.talk || (extra.dialogs ? dialogsToGraph(extra.dialogs) : newTalk(['Hallo!', 'Schönes Wetter heute, nicht wahr?']));
    delete o.dialogs;
    o.hx = x; o.hy = y;
  }
  if (type === 'sign') o.lines = extra.lines || ['Hier steht etwas geschrieben.'];
  if (type === 'house') { o.enter = extra.enter ?? true; o.roomKind = extra.roomKind || 'wohn'; }
  if (type === 'radio') o.songs = extra.songs || [];
  if (type === 'item') { o.item = extra.item || 'apfel'; o.count = extra.count || 1; }
  if (type === 'animal') {
    o.species = SPECIES[extra.species] ? extra.species : 'kuh';
    o.name = extra.name || pick(SPECIES[o.species].names);
    o.tame = !!extra.tame;
    o.hunger = extra.hunger ?? 60;
    o.region = extra.region || null;
    o.hx = x; o.hy = y;
  }
  if (type === 'robot') {
    o.name = extra.name || 'Robo';
    o.color = extra.color || '#8fa3b8';
    o.vars = extra.vars || [];
    o.program = extra.program || (typeof sampleProgram === 'function' ? sampleProgram() : []);
    o.region = extra.region || null;
    o.hx = x; o.hy = y;
  }
  return o;
}
const MOBILE = new Set(['npc', 'robot', 'animal']);   // bewegen sich im Spiel, Startpunkt = hx/hy
// einfacher Ablauf: Knoten der Reihe nach verbunden; optional am Start eine Bedingung mit eigenem Text (z. B. Quest erledigt)
function flowTalk(steps, alt) {
  const nodes = [{ id: 'start', type: 'start', x: 40, y: 40, cases: [] }], links = [];
  let prev = 'start', port = 'else';
  steps.forEach((st, i) => {
    const n = { ...st, id: st.id || ('f' + i + Math.random().toString(36).slice(2, 6)), x: 330 + i * 290, y: 40 };
    nodes.push(n); links.push({ from: prev, port, to: n.id });
    prev = n.id; port = 'out';
  });
  if (alt) {
    const c = { id: 'c' + Math.random().toString(36).slice(2, 7), cond: parseCond(alt.cond) };
    nodes[0].cases.push(c);
    const n = { id: 'a' + Math.random().toString(36).slice(2, 7), type: 'say', x: 330, y: 260, lines: alt.lines };
    nodes.push(n); links.push({ from: 'start', port: 'case:' + c.id, to: n.id });
  }
  return { nodes, links, view: { x: 30, y: 30, z: 1 } };
}
function newNode(lines = [], cond = '', answers = [], effect = '') { return { cond, lines, effect, answers }; }
function newAnswer(text = '', effect = '', reply = [], extra = {}) { return { text, cond: '', effect, reply, next: false, ...extra }; }

// alte Formate angleichen
function normalizeObj(o) {
  if (o.type === 'npc') {
    o.body = BODY[o.body] ? o.body : 'mann';
    if (!o.talk) o.talk = o.dialogs ? dialogsToGraph(o.dialogs) : newTalk(o.lines || []);   // altes Format umwandeln
    o.talk = normalizeTalk(o.talk);
    delete o.dialogs;
    delete o.lines;
    o.vars = o.vars || [];
    if (o.hx == null) { o.hx = o.x; o.hy = o.y; }
    o.x = o.hx; o.y = o.hy;
  }
  if (o.type === 'sign') o.lines = o.lines || [];
  if (o.type === 'well' && o.talk) o.talk = normalizeTalk(o.talk);   // kaputter Brunnen mit Quest
  if (o.type === 'house' && o.enter === undefined) { o.enter = true; o.roomKind = o.roomKind || 'wohn'; }  // standardmässig begehbar
  if (o.type === 'animal') {
    o.species = o.species || 'kuh';
    if (o.hx == null) { o.hx = o.x; o.hy = o.y; }
    o.x = o.hx; o.y = o.hy;
  }
  if (o.type === 'robot') {
    o.vars = o.vars || [];
    o.program = typeof normalizeProgram === 'function' ? normalizeProgram(o.program) : (o.program || []);
    if (o.hx == null) { o.hx = o.x; o.hy = o.y; }
    o.x = o.hx; o.y = o.hy;
  }
  return o;
}

function cleanObj(o) {
  const r = {};
  for (const k in o) if (k[0] !== '_') r[k] = o[k];
  if (MOBILE.has(o.type)) { r.x = o.hx; r.y = o.hy; }
  return r;
}
function serialize() {
  const maps = {};
  for (const id in world.maps) {
    const { tiles, objects, ...meta } = world.maps[id];
    maps[id] = { ...meta, tiles: tiles.join(''), objects: objects.filter(o => !o._rt).map(cleanObj) };
  }
  const p = world.player;
  return { v: 2, name: world.name || '', maps, globals: world.globals || [], globalVals: world.globalVals || {}, globalHud: world.globalHud || {}, shared: world.shared || null, settings: world.settings || {}, sprites: world.sprites || {}, spriteLib: world.spriteLib || [], player: { x: p.x, y: p.y, map: p.map, color: p.color, hair: p.hair, skin: p.skin, body: p.body || 'mann', sprite: p.sprite || null, size: p.size || 1, arms: p.arms ?? 1, eyes: p.eyes ?? 1 } };
}
function load(raw) {
  const data = JSON.parse(JSON.stringify(raw));
  const maps = data.maps || { main: { kind: 'outside', w: data.w, h: data.h, tiles: data.tiles, objects: data.objects } };
  if (!maps.main) throw new Error('Keine Hauptkarte gefunden');
  const nw = { name: typeof data.name === 'string' ? data.name : '', maps: {}, player: null, globals: data.globals || [], globalVals: data.globalVals || {}, globalHud: data.globalHud || {}, shared: data.shared || null, settings: data.settings || {}, sprites: data.sprites || {}, spriteLib: Array.isArray(data.spriteLib) ? data.spriteLib : [] };
  let maxId = 0;
  for (const id in maps) {
    const m = maps[id];
    const tiles = Array.from(String(m.tiles)).map(Number);
    if (tiles.length !== m.w * m.h) throw new Error('Ungültige Kartendaten (' + id + ')');
    const objects = (m.objects || []).filter(o => DEFS[o.type] && o.type !== 'player').map(normalizeObj);
    for (const o of objects) maxId = Math.max(maxId, o.id || 0);
    nw.maps[id] = { ...m, kind: m.kind || 'outside', tiles, objects };
  }
  const p = data.player || {};
  const pm = nw.maps[p.map] ? p.map : 'main';
  nw.player = {
    type: 'player', id: 0, map: pm,
    x: p.x ?? nw.maps[pm].w * T / 2, y: p.y ?? nw.maps[pm].h * T / 2,
    color: p.color || '#3f6fd9', hair: p.hair || '#3b2a20', skin: p.skin || SKINS[0], body: BODY[p.body] ? p.body : 'mann', sprite: p.sprite || null, size: p.size || 1, arms: p.arms ?? 1, eyes: p.eyes ?? 1,
  };
  world = nw;
  // früher: Grösse/Arme/Augen bei der Person → jetzt beim Spriteset
  for (const o of [nw.player, ...Object.values(nw.maps).flatMap(m => m.objects)]) {
    const sp = o && o.sprite && nw.sprites[o.sprite];
    if (sp) for (const k of ['size', 'arms', 'eyes']) if (o[k] != null && o[k] !== 1 && sp[k] == null) sp[k] = o[k];
  }
  nextId = maxId + 1;
  for (const m of Object.values(world.maps)) for (const o of m.objects) if (!o.id) o.id = nextId++;
  selected = null; hover = null; drag = null;
  if (dialog) closeDialog();
  selRegion = null;
  if (typeof syncPlaced === 'function') syncPlaced();
  setView(mode === 'edit' && world.maps[viewId] ? viewId : world.player.map);
  buildPanel();
  gameTitleUpdate();
  if (typeof renderQuestLog === 'function') renderQuestLog();
  applyModules();
  demoWarnUpdate();
}
/* ------------------------------------------------------------ Module (pro Welt ein-/ausschaltbar) */
const MODULES = [
  ['robo', 'Roboter', 'Roboter erscheinen im Spiel und im Editor'],
  ['edit', 'Bearbeitungsmodus', 'Man kann zwischen Spielen und Bearbeiten wechseln'],
  ['inv', 'Inventar & Herstellen', 'Sachen aufnehmen, sammeln, ernten, herstellen; Schnellzugriffsleiste'],
];
// Aktionen, die Inventar & Herstellen brauchen
const INV_KINDS = new Set(['chest', 'craft', 'chop', 'stump', 'chopbush', 'gather', 'mine', 'crop', 'plant', 'place', 'pickup', 'fish']);
function modOn(k) { const m = world && world.settings && world.settings.modules; return !(m && m[k] === false); }
// Teilen: Kopie der Welt mit ausgewählten Modulen (= Rechte der Spielenden); die eigene Welt bleibt unverändert
const SHARE_TAG = { robo: 'ohne-roboter', edit: 'nur-spielen', inv: 'ohne-inventar' };
function shareFileName(mods) {
  const off = MODULES.map(([k]) => k).filter(k => !mods[k]);
  return exportFileName().replace(/\.json$/, '') + '_GAME_' + (off.length ? off.map(k => SHARE_TAG[k]).join('_') : 'alle-module') + '.json';
}
async function shareAsFile(mods) {
  if (world.shared) { toast('Geteilte Spiele können nicht weitergeteilt werden', 1600); return; }
  const data = serialize();
  data.settings = { ...data.settings, modules: {} };
  for (const [k] of MODULES) if (!mods[k]) data.settings.modules[k] = false;
  data.shared = { modules: { ...mods }, at: new Date().toISOString().slice(0, 10) };
  data.audio = await exportAudio(data);   // ohne Spielstand: Empfänger beginnen neu
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = shareFileName(mods);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function sharePage() {
  // nur Rechte weitergeben, die man selbst hat
  const mods = {};
  for (const [k] of MODULES) mods[k] = modOn(k);
  const fname = el('div', { class: 'sh-file' });
  const upd = () => { fname.textContent = shareFileName(mods); };
  const box = el('div', { class: 'share' },
    el('p', { class: 'sh-intro', text: 'Wähle, was die Spielenden in deinem Spiel dürfen:' }),
    el('div', { class: 'mp-mods' }, MODULES.map(([k, label, hint]) => {
      const mine = modOn(k);
      return el('label', { class: 'mp-mod' + (mine ? '' : ' locked'), title: mine ? hint : 'Dieses Modul ist in deinem Spiel selbst ausgeschaltet' },
        el('input', { type: 'checkbox', checked: mods[k], disabled: !mine, onchange: e => { mods[k] = e.target.checked; upd(); } }),
        el('span', {}, el('b', { text: label }), el('small', { text: hint })));
    })),
    el('div', { class: 'mc-title sh-file-title', text: 'Name der geteilten Datei' }), fname,
    el('div', { class: 'menu-btns sh-btns' },
      el('button', { class: 'btn primary', text: '⬇ Als Datei teilen', title: 'Spiel ohne Spielstand mit diesen Modulen herunterladen', onclick: () => shareAsFile(mods) }),
      el('button', { class: 'btn solid', text: '☁ Bei edutools speichern', disabled: true, title: 'Kommt bald – nur mit Login' })),
    el('p', { class: 'mp-note', text: 'Geteilt wird das Spiel ohne deinen Spielstand. Deine eigene Welt bleibt unverändert. Speichern bei edutools (mit Login) kommt bald.' }));
  upd();
  return box;
}
function applyModules() {
  const h = document.documentElement;
  for (const [k] of MODULES) h.classList.toggle('no-' + k, !modOn(k));
  if (!modOn('inv') && typeof closeInventory === 'function') closeInventory();
  if (!modOn('edit') && mode === 'edit') setMode('play');
  if (typeof buildPalette === 'function' && mode === 'edit') buildPalette();
}
let saveTimer = 0, saveWarned = false;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(serialize())); localStorage.setItem('misgame-quick-at', new Date().toISOString()); saveWarned = false; }
    catch (e) {   // Speicher voll (z. B. viele Bilder in Figuren)
      if (!saveWarned) { saveWarned = true; toast('Speicher des Browsers ist voll – bitte über das Menü (Esc) exportieren.', 5000); }
    }
  }, 300);
}
function pushUndo() {
  undoStack.push(JSON.stringify(serialize()));
  if (undoStack.length > 80) undoStack.shift();
}
function undo() {
  const s = undoStack.pop();
  if (!s) { toast('Nichts rückgängig zu machen'); return; }
  load(JSON.parse(s));
  scheduleSave();
}

/* ------------------------------------------------------------ Innenräume */
function makeRoom(kind, house, parentId) {
  const w = 11, h = 9, ex = 5;
  const floor = kind === 'schmiede' ? 4 : 5;
  const tiles = new Array(w * h).fill(floor);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (y < 3 || x === 0 || x === w - 1 || y === h - 1) tiles[y * w + x] = WALL;
  }
  tiles[(h - 1) * w + ex] = floor; // Ausgang
  const m = { kind: 'room', roomKind: kind, w, h, tiles, objects: [], house: house.id, parent: parentId, exit: ex };
  const add = (type, tx, ty, extra) => { const o = makeObj(type, (tx + 0.5) * T, (ty + 0.75) * T, extra); m.objects.push(o); return o; };
  switch (kind) {
    case 'wohn':
      add('bed', 1, 4); add('painting', 3, 2); add('painting', 7, 2, { v: 0.3 }); add('fireplace', 8, 3);
      add('rug', 5, 6); add('table', 5, 5); add('chair', 4, 5); add('chair', 6, 5);
      add('plant', 1, 7); add('chest', 9, 7);
      break;
    case 'taverne':
      const bar = add('counter', 2, 4); add('barrel', 1, 3); add('barrel', 4, 3);
      add('fireplace', 8, 3); add('painting', 6, 2);
      add('table', 7, 5); add('chair', 6, 5); add('chair', 8, 5);
      add('table', 7, 7); add('chair', 6, 7); add('chair', 8, 7);
      bar.owner = add('npc', 2, 3, {
        name: 'Wirtin Hanne', color: '#8e5bd9', hair: '#a33c2a', skin: SKINS[1],
        talk: flowTalk([
          { type: 'say', lines: ['Willkommen in der Taverne!'] },
          { type: 'trade', text: 'Was darf es sein?', offers: [
            { id: 'o1', item: 'saft', n: 1, pay: 'gold', cost: 1 }] },
          { type: 'say', lines: ['Viva! Komm bald wieder.'] }]),
      }).id;
      break;
    case 'laden':
      add('shelf', 2, 3); add('shelf', 8, 3); add('plant', 1, 3); add('chest', 9, 4);
      const desk = add('counter', 5, 5); add('barrel', 1, 6); add('barrel', 9, 6);
      desk.owner = add('npc', 5, 4, {
        name: 'Händler Guido', color: '#e0a03c', hair: '#2b2b2b', skin: SKINS[2],
        talk: flowTalk([
          { type: 'say', lines: ['Willkommen in meinem Laden!'] },
          { type: 'trade', text: 'Schau dich ruhig um. Was darf es sein?', offers: [
            { id: 'o1', item: 'apfel', n: 1, pay: 'gold', cost: 1 },
            { id: 'o2', item: 'saft', n: 1, pay: 'gold', cost: 2 },
            { id: 'o3', item: 'buschsamen', n: 3, pay: 'gold', cost: 2 },
            { id: 'o4', item: 'steinaxt', n: 1, pay: 'gold', cost: 6 },
            { id: 'v1', item: 'gold', n: 1, pay: 'holz', cost: 3 },     // verkaufen: 3 Holz → 1 Gold
            { id: 'v2', item: 'gold', n: 1, pay: 'stein', cost: 3 }] },
          { type: 'say', lines: ['Danke und bis bald!'] }]),
      }).id;
      break;
    case 'schmiede':
      add('fireplace', 2, 3); add('anvil', 4, 5); add('barrel', 8, 3); add('barrel', 9, 3); add('chest', 9, 6);
      const lili = add('npc', 5, 4, { name: 'Schmiedin Lili', color: '#5b6c8f', hair: '#6b4423', skin: SKINS[3], questMarker: true,
        talk: flowTalk([
          { type: 'say', lines: ['Klong! Klong!', 'Mir geht das Holz für die Esse aus.'] },
          { id: 'q_greta', type: 'quest', name: 'Holz für Lili', text: 'Bringst du mir 5 Holz? Ich bezahle gut.', items: [{ item: 'holz', n: 5 }], reward: [{ item: 'gold', n: 4 }], rewardText: 'Danke! Hier, deine Belohnung.' },
          { type: 'set', actions: [{ v: '$ansehen', op: '+=', val: '1' }] },
          { type: 'say', lines: ['Im Dorf spricht man schon gut über dich!'] }],
          { cond: '@q_greta == 2', lines: ['Klong! Das Feuer brennt wieder prächtig – dank dir.'] }) });
      {   // nach der Quest kauft Lili immer wieder Holz für die Esse
        const g = lili.talk, alt = g.nodes.find(n => n.type === 'say' && n.y === 260), last = g.nodes[g.nodes.length - 2];
        const tr = { id: 'l_holz', type: 'trade', x: 620, y: 260, text: 'Holz kann ich immer brauchen. Ich zahle dir gut dafür!', offers: [
          { id: 'v1', item: 'gold', n: 1, pay: 'holz', cost: 2 }] };
        g.nodes.push(tr); g.links.push({ from: alt.id, port: 'out', to: tr.id }, { from: last.id, port: 'out', to: tr.id });
      }
      break;
    case 'bibliothek':
      add('shelf', 2, 3); add('shelf', 4, 3); add('shelf', 6, 3); add('shelf', 8, 3);
      add('rug', 5, 6); add('table', 5, 6); add('chair', 4, 6); add('chair', 6, 6); add('plant', 9, 7);
      break;
  }
  return m;
}
function ensureRoom(h) {
  if (h.room && world.maps[h.room]) return;
  h.roomKind = h.roomKind || 'wohn';
  h.room = 'r' + h.id;
  world.maps[h.room] = makeRoom(h.roomKind, h, viewId);
}
function houseOfRoom(r) {
  const parentId = r.parent && world.maps[r.parent] ? r.parent : 'main';
  return { parentId, house: world.maps[parentId].objects.find(o => o.id === r.house) };
}

let fadeTimer = 0;
function fadeIn() {
  const f = $('fade');
  f.style.transition = 'none'; f.style.opacity = '1';
  void f.offsetWidth;
  f.style.transition = 'opacity .4s'; f.style.opacity = '0';
}
function enterRoom(h) {
  ensureRoom(h);
  const p = world.player, r = world.maps[h.room];
  p.map = h.room; setView(h.room);
  p.x = (r.exit + 0.5) * T; p.y = (r.h - 1) * T - 8;
  p._dir = { x: 0, y: -1 };
  markCool();
  sfx('door');
  centerCam(); fadeIn();
}
function exitRoom() {
  const p = world.player;
  const { parentId, house } = houseOfRoom(map);
  p.map = parentId; setView(parentId);
  if (house) { p.x = house.x; p.y = house.y + PR + 12; }
  else { p.x = map.w * T / 2; p.y = map.h * T / 2; }
  p._dir = { x: 0, y: 1 };
  markCool();
  sfx('door');
  centerCam(); fadeIn();
}

/* ---------------------------------------------------------- Beispielwelt */
function demoWorld() {
  const w = 64, h = 48;
  world = { maps: { main: { kind: 'outside', w, h, tiles: new Array(w * h).fill(0), objects: [] } }, player: null };
  map = world.maps.main; viewId = 'main';
  nextId = 1;
  const objs = map.objects;
  const add = (type, tx, ty, extra) => { const o = makeObj(type, (tx + 0.5) * T, (ty + 0.75) * T, extra); objs.push(o); return o; };

  for (let x = 3; x < 61; x++) { setTile(x, 24, 1); setTile(x, 25, 1); }
  for (let y = 5; y < 45; y++) { setTile(32, y, 1); setTile(33, y, 1); }
  for (let x = 29; x <= 36; x++) for (let y = 21; y <= 28; y++) setTile(x, y, 4);
  for (let x = 38; x < 56; x++) for (let y = 6; y < 22; y++) {
    const d = ((x - 46.5) / 5.5) ** 2 + ((y - 13) / 3.8) ** 2;
    if (d < 1) setTile(x, y, 3); else if (d < 1.5) setTile(x, y, 2);
  }
  for (let x = 15; x < 20; x++) for (let y = 30; y < 35; y++) setTile(x, y, 1);

  const houses = [[25, 21, 0.1, 'taverne'], [40, 21, 0.3, 'wohn'], [25, 30, 0.6, 'laden'], [40, 30, 0.85, 'schmiede']];
  const HOUSE_SIGNS = {
    taverne: ['Taverne', 'Taverne – hier gibt es etwas zu essen und zu trinken.'],
    wohn: ['Wohnhaus', 'Wohnhaus – bitte anklopfen!'],
    laden: ['Laden', 'Laden – hier kann man einkaufen und verkaufen.'],
    schmiede: ['Schmiede', 'Schmiede – hier werden Werkzeuge gemacht.'],
  };
  for (const [tx, ty, v, kind] of houses) {
    const hs = add('house', tx, ty, { v });
    const [title, line] = HOUSE_SIGNS[kind];
    add('sign', tx - 1, ty + 1, { title, lines: [line] });   // Schild vor dem Haus, links vom Weg
    hs.roomKind = kind || 'wohn';
    if (kind) ensureRoom(hs);
    if (kind === 'laden') {   // Demo: Seile gibt es nur gegen Edelsteine
      const guido = world.maps[hs.room].objects.find(o => o.name === 'Händler Guido');
      const tr = guido && guido.talk.nodes.find(n => n.type === 'trade');
      if (tr) tr.offers.unshift({ id: 'o_seil', item: 'seil', n: 1, pay: 'edelstein', cost: 1 });
    }
    if (kind === 'wohn') world.maps[hs.room].objects.push(makeObj('item', 5.5 * T, 7.75 * T, { item: 'fleisch', count: 2 }), makeObj('clock', 5.5 * T, 3.75 * T), makeObj('calendar', 6.5 * T, 2.75 * T));   // Standuhr: Tag ↔ Nacht · Kalender: Sommer ↔ Winter
    if (ty < 24) for (let y = ty + 1; y < 24; y++) setTile(tx, y, 1);
    else {
      // untere Häuser: Weg von der Tür nach unten und dann zur Hauptstrasse
      for (let y = ty + 1; y <= 33; y++) setTile(tx, y, 1);
      const [a, b] = tx < 32 ? [tx, 32] : [34, tx];
      for (let x = a; x <= b; x++) setTile(x, 33, 1);
    }
  }
  // Dorfbrunnen: kaputt – Abschlussquest der Demo (20 Bretter, 20 Steine, 3 Seile: bei Händler Guido gegen Edelsteine von Martin und Luisa)
  const well = makeObj('well', 33 * T, 25.3 * T, { v: 0.5, broken: true, demoEnd: true, name: 'Dorfbrunnen', questMarker: true,
    talk: flowTalk([
      { type: 'say', lines: ['Der Dorfbrunnen ist kaputt: Die Mauer bröckelt, das Dach ist heruntergefallen und das Seil fehlt.', 'Ohne Brunnen hat das Dorf kein frisches Wasser!'] },
      { id: 'q_brunnen', type: 'quest', name: 'Den Dorfbrunnen reparieren', text: 'Zum Reparieren braucht es 20 Bretter, 20 Steine und 3 Seile. Bretter macht man an der Werkbank aus Holz. Seile tauscht Händler Guido im Laden gegen Edelsteine.',
        items: [{ item: 'brett', n: 20 }, { item: 'stein', n: 20 }, { item: 'seil', n: 3 }], reward: [], rewardText: '' },
      { type: 'set', actions: [{ v: '$ansehen', op: '+=', val: '2' }] },
      { type: 'say', lines: ['Alles ist da! Jetzt liegt der Bauplan für den neuen Brunnen bereit.', 'Halte E gedrückt, um den Brunnen zu bauen.'] }]) });
  {   // läuft die Quest schon: gleich zum Abgeben
    const c = { id: 'c_brunnen', cond: parseCond('@q_brunnen == 1') };
    well.talk.nodes[0].cases.push(c);
    well.talk.links.push({ from: 'start', port: 'case:' + c.id, to: 'q_brunnen' });
  }
  objs.push(well);
  for (const [tx, ty] of [[29, 21], [36, 21], [29, 28], [36, 28]]) add('lamp', tx, ty);
  add('sign', 34, 29, { title: 'Herzlich\nwillkommen', lines: ['Willkommen in der Demo!', 'Nordwest: Taverne  ·  Südwest: Laden  ·  Osten: Froschteich', 'Bitte nicht die Blumen zertrampeln.', 'Alles, was du hier siehst, kannst du selber nachbauen.'] });
  // Radio auf einem Tisch beim Schild: Roda Mulin (startet damit), Nadal (nur in der Nähe) · eingebaute Hintergrundmusik
  const radioTable = add('table', 36, 31);
  add('radio', 36, 31, { vol: 0.5, songs: [{ src: 'music/roda-mulin.m4a', name: 'Roda Mulin' }, { src: 'music/nadal.m4a', name: 'Nadal' }, { syn: 'dorf', name: 'Hintergrundmusik' }] }).y = radioTable.y + 1;
  add('sign', 37, 31, { title: '♫', lines: ['Nimmt deine Musik mit.'] });

  for (let tx = 14; tx < 20; tx++) { add('fence', tx, 29); if (tx !== 17) add('fence', tx, 35); }
  for (let ty = 30; ty <= 35; ty++) {
    objs.push(makeObj('fence', 14 * T, (ty + 0.75) * T, { rot: 1 }));
    objs.push(makeObj('fence', 20 * T, (ty + 0.75) * T, { rot: 1 }));
  }
  for (let tx = 15; tx < 20; tx++) for (let ty = 30; ty < 35; ty += 2) add('turnip', tx, ty);   // Rübenacker
  for (const [tx, ty] of [[23, 22], [28, 22], [38, 22], [43, 22], [23, 31], [28, 31], [43, 31], [31, 19], [35, 19], [50, 19], [42, 16]]) add('flowers', tx, ty);

  // Personen – Valentina & Martin zeigen das Variablen-System
  const demoSet = (npc, id, opt) => {   // gezeichnetes Spriteset (demo-sprites.js) – Standard bleibt wählbar
    if (typeof DEMO_SPRITES === 'undefined' || !DEMO_SPRITES[id]) return;
    world.sprites[id] = { ...JSON.parse(JSON.stringify(DEMO_SPRITES[id])), owner: npc.id, ...opt };
    npc.sprite = id;
  };
  world.sprites = {};
  const valentina = add('npc', 27, 26, {
    name: 'Valentina', body: 'frau', color: '#d9534f', hair: '#6b4423', skin: SKINS[0], wander: true,
    vars: [{ name: 'zustand', value: '0' }],
    dialogs: [
      newNode(['Hallo und herzlich willkommen bei uns im Dorf!', 'Sag mal, könntest du mir helfen? Bauer Martin wartet auf eine Nachricht von mir.'], 'zustand == 0', [
        newAnswer('Klar, mach ich!', 'zustand = 1, $nachricht = 1', ['Danke! Sag ihm: Das Fest beginnt bei Sonnenuntergang.', 'Er ist meistens drüben am Teich.']),
        newAnswer('Jetzt gerade nicht.', '', ['Schade. Vielleicht später?']),
      ]),
      newNode(['Warst du schon bei Martin? Er ist meistens am Teich im Nordosten.'], 'zustand == 1 && $nachricht == 1'),
      newNode(['Du hast es ihm gesagt? Wunderbar!', 'Hier, ein kleines Dankeschön: 5 Goldmünzen.'], 'zustand == 1 && $nachricht == 2', [], 'zustand = 2, #gold += 5, #edelstein += 1, $ansehen += 1'),
      newNode(['Schön, dich zu sehen!', 'In der Taverne gibt es übrigens den besten Beerensaft.', 'Leider ist unser Dorfbrunnen kaputt. Vielleicht kannst du ihn reparieren?']),
    ],
  });
  const martin = add('npc', 44, 18, {
    name: 'Bauer Martin', color: '#7a8a3a', hair: '#d9d2c5', skin: SKINS[1], wander: true,
    dialogs: [
      newNode(['Oh, hallo! Du siehst aus, als hättest du eine Nachricht für mich.'], '$nachricht == 1', [
        newAnswer('Das Fest beginnt bei Sonnenuntergang!', '$nachricht = 2', ['Wunderbar, ich bringe Rüben mit!', 'Sag Valentina bitte Bescheid, dass ich komme.']),
        newAnswer('Ach, nichts.', '', ['Na gut.']),
      ]),
      newNode(['Grüss dich!', 'Die Rüben auf meinem Acker wachsen dieses Jahr prächtig.', 'Pass nur auf, dass du nicht in den Teich fällst.'], '', [
        newAnswer('Hast du Heusamen für mich?', '#samen += 3, samen_gegeben = 1', ['Klar, hier sind drei Säckchen!', 'Einfach auf freies Gras säen. Das Heu mögen meine Kühe auf der Weide.'], { cond: 'samen_gegeben == 0' }),
        newAnswer('Tschüss!', '', ['Mach\'s gut!']),
      ]),
    ],
  });
  add('npc', 37, 35, {
    name: 'Ben', body: 'junge', color: '#e0a03c', hair: '#c98b3c', skin: SKINS[2], wander: true,
    dialogs: [
      newNode(['Ooh! Sind das Erdbeeren in deiner Tasche?'], '#erdbeere >= 1', [
        newAnswer('Hier, eine für dich.', '#erdbeere -= 1, #gold += 1, $ansehen += 1', ['Danke!! Hier, eine Goldmünze für dich.']),
        newAnswer('Nein, die esse ich selbst.', '', ['Menno.']),
      ]),
      newNode(['Fang mich doch!', 'Haha, viel zu langsam!', 'Hinter dem Laden wachsen übrigens Erdbeeren.']),
    ],
  });
  // Martin: Edelsteine für die Seile – erst, wenn Valentinas Nachricht überbracht und Sabrinas Katzen gefüttert sind
  {
    const g = martin.talk, start = gNode(g, 'start'), y0 = Math.max(...g.nodes.map(n => n.y || 0)) + 200;
    const intro = { id: 'm_seil_intro', type: 'say', x: 340, y: y0, lines: ['Du hast mir Valentinas Nachricht gebracht, und Sabrina erzählt allen, wie du ihre Katzen gefüttert hast.', 'Dir kann man vertrauen! Weisst du, dass unser Dorfbrunnen kaputt ist?', 'Für den Brunnen braucht es Seile. Die tauscht Händler Guido im Laden – aber nur gegen Edelsteine.', 'Ich hätte zwei Edelsteine für dich. Zuerst brauchen meine Kühe aber Futter.'] };
    const quest = { id: 'q_seil', type: 'quest', x: 630, y: y0, name: 'Edelsteine von Bauer Martin', text: 'Bringst du mir 5 Heu? Das wächst auf der Weide. Dann bekommst du zwei Edelsteine.',
      items: [{ item: 'heu', n: 5 }], reward: [{ item: 'edelstein', n: 2 }], rewardText: 'Danke, Berta und Liesel freuen sich! Hier sind zwei Edelsteine.' };
    const after = { id: 'm_seil_after', type: 'say', x: 920, y: y0, lines: ['Für den Brunnen brauchst du 3 Seile – also 3 Edelsteine. Einen dritten hat vielleicht Luisa.', 'Dazu 20 Bretter und 20 Steine. Bretter machst du an der Werkbank aus Holz – Robo hilft beim Holzsammeln!'] };
    const hint = { id: 'm_seil_hint', type: 'say', x: 920, y: y0 + 200, lines: ['Seile tauscht Händler Guido im Laden – aber nur gegen Edelsteine.', 'Ich hätte zwei Edelsteine, aber die gebe ich nur jemandem, dem man im Dorf vertrauen kann.', 'Hilf zuerst Valentina und Sabrina, dann reden wir weiter.'] };
    g.nodes.push(intro, quest, after, hint);
    const cOn = { id: 'c_seil_on', cond: parseCond('@q_seil == 1') }, cNew = { id: 'c_seil_new', cond: parseCond('@q_seil == 0 && $nachricht == 2 && @q_sabrina == 2') };
    start.cases.push(cOn, cNew);
    g.links.push({ from: 'start', port: 'case:' + cOn.id, to: quest.id }, { from: 'start', port: 'case:' + cNew.id, to: intro.id },
      { from: intro.id, port: 'out', to: quest.id }, { from: quest.id, port: 'out', to: after.id });
    // im Gruss: nach dem Seil fragen (solange es noch nicht geht)
    const ch = g.nodes.find(n => n.type === 'choice' && n.options.some(op => op.text === 'Tschüss!'));
    const op = { id: 'o_seil', text: 'Weisst du, wo es Seile gibt?', cond: parseCond('@q_seil == 0') };
    ch.options.splice(ch.options.length - 1, 0, op);
    g.links.push({ from: ch.id, port: 'opt:' + op.id, to: hint.id });
  }
  demoSet(valentina, 'demoValentina', { size: 1.15, arms: 0.4, eyes: 0.5 });
  const luisa = add('npc', 27, 33, {
    name: 'Luisa', body: 'maedchen', color: '#d95b9a', hair: '#c98b3c', skin: SKINS[0], wander: true,
    talk: flowTalk([
      { type: 'say', lines: ['Ich liebe Blumen!', 'Aus drei Blumen kann man an der Werkbank einen Strauss binden.'] },
      { id: 'q_luisa', type: 'quest', name: 'Blumenstrauss für Luisa', text: 'Bringst du mir einen Blumenstrauss?', items: [{ item: 'strauss', n: 1 }], reward: [{ item: 'gold', n: 2 }, { item: 'edelstein', n: 1 }], rewardText: 'Der ist wunderschön! Danke – hier, zwei Goldmünzen.' },
      { type: 'set', actions: [{ v: '$ansehen', op: '+=', val: '1' }] },
      { type: 'say', lines: ['Den stelle ich gleich bei uns vor das Haus.'] },
      { type: 'leave' },
      { type: 'walk', tx: 27, ty: 31, busy: true },
      { type: 'obj', act: 'place', kind: 'strauss', tx: 26, ty: 31 },
      { type: 'say', lines: ['So, jetzt sehen ihn alle!'] }],
      { cond: '@q_luisa == 2', lines: ['Mein Blumenstrauss duftet so gut!'] }),
  });
  demoSet(luisa, 'demoLuisa', { size: 1.15, arms: 0.9, eyes: 0.7 });
  add('npc', 34, 6, { name: 'Wache Bruno', color: '#5b6c8f', hair: '#2b2b2b', skin: SKINS[3],
    talk: flowTalk([
      { type: 'say', lines: ['Halt!', 'Weiter nördlich beginnt der Dunkelwald.'] },
      { id: 'q_bruno', type: 'quest', name: 'Geschenk von Bruno', text: '', items: [], reward: [{ item: 'apfel', n: 2 }], rewardText: 'Du siehst hungrig aus. Hier, zwei Äpfel für den Weg!' },
      { type: 'say', lines: ['Pass gut auf dich auf.'] }],
      { cond: '@q_bruno == 2', lines: ['Halt!', 'Weiter nördlich beginnt der Dunkelwald.', 'Ohne Laterne würde ich da nicht hineingehen.'] }) });

  // Rohstoffe, Werkbank, Roboter, Bereiche
  add('workbench', 30, 31);
  for (const [tx, ty] of [[18, 22], [46, 37], [26, 44], [10, 28], [52, 28]]) add('log', tx, ty);
  for (const [tx, ty] of [[14, 27], [51, 26], [36, 39], [22, 19], [57, 33]]) add('pebbles', tx, ty);
  for (const [tx, ty] of [[21, 33], [22, 35], [20, 37], [23, 37]]) add('berrybush', tx, ty);
  for (const [tx, ty] of [[8, 12], [55, 40], [12, 38], [58, 10], [6, 33]]) add('mushroom', tx, ty);
  add('item', 44, 33, { item: 'apfel', count: 3 });
  const wald = makeRegion(4, 36, 30, 46, 'Wald Süd');
  const teich = makeRegion(38, 16, 55, 21, 'Teichufer');
  teich.color = '#5b8dd9'; wald.color = '#3fa87a';
  map.objects.find(o => o.name === 'Bauer Martin').region = teich.id;
  // Robo im Gehege (Kacheln 25–29 × 37–41), oben ein Zauntor mit Code 0110 (verrät Lili)
  for (let tx = 25; tx <= 29; tx++) { if (tx !== 27) add('fence', tx, 37); add('fence', tx, 41); }
  add('gate', 27, 37, { code: '0110' });
  for (let ty = 38; ty <= 41; ty++) for (const bx of [25, 30]) objs.push(makeObj('fence', bx * T, (ty + 0.75) * T, { rot: 1 }));
  add('robot', 27, 39, { name: 'Robo', color: '#8fa3b8', region: wald.id, trigger: 'holz', energy: 60 });
  // Lili am Gehege (Strassenseite): staunt über den Roboter, wünscht sich Beerensaft und verrät dafür den Torcode
  const lili = add('npc', 31, 40, {
    name: 'Lili', body: 'maedchen', color: '#4fb0a5', hair: '#e2c26a', skin: SKINS[1],
    talk: flowTalk([
      { type: 'say', lines: ['Wow, ist das ein cooler Roboter!', 'Ich habe so Durst vom vielen Zuschauen …'] },
      { id: 'q_lili', type: 'quest', name: 'Beerensaft für Lili', text: 'Kann ich einen Beerensaft haben?', items: [{ item: 'saft', n: 1 }], reward: [{ item: 'gold', n: 3 }], rewardText: 'Mmh, lecker! Danke – hier, drei Goldmünzen.' },
      { type: 'say', lines: ['Und ich verrate dir noch ein Geheimnis:', 'Mein Papa murmelt im Traum immer wieder dieselbe Zahl: 0110.', 'Ich glaube, das ist der Code für das Tor zum Roboter!'] }],
      { cond: '@q_lili == 2', lines: ['Weisst du noch? 0110!', 'Das murmelt mein Papa jede Nacht im Traum.'] }),
  });
  // „Wenn untätig“: sagt immer wieder etwas über den Roboter
  {
    const g = lili.talk, wid = 'lw', rid = 'lr', says = ['Wow, ist das ein cooler Roboter!', 'Ich wünschte, ich könnte mit dem Roboter spielen.', 'Ob der Roboter wohl Holz sammeln kann?'];
    g.nodes.push({ id: 'idle', type: 'idle', x: 40, y: 480 }, { id: wid, type: 'wait', x: 330, y: 480, min: 6, max: 14 },
      { id: rid, type: 'random', x: 620, y: 480, ways: says.map((_, i) => ({ id: 'lw' + i, w: 1 })) });
    g.links.push({ from: 'idle', port: 'out', to: wid }, { from: wid, port: 'out', to: rid });
    says.forEach((t, i) => { g.nodes.push({ id: 'ls' + i, type: 'say', x: 910, y: 400 + i * 120, lines: [t] }); g.links.push({ from: rid, port: 'way:lw' + i, to: 'ls' + i }); });
  }
  // Weide mit Tieren und Heu
  const weide = makeRegion(47, 26, 59, 36, 'Weide');
  weide.color = '#e0a03c';
  for (const [tx, ty] of [[50, 29], [53, 35], [56, 31], [49, 34], [57, 27], [54, 28]]) add('hay', tx, ty);
  add('cow', 52, 31, { name: 'Berta', region: weide.id, hunger: 70 });
  add('cow', 55, 33, { name: 'Liesel', region: weide.id, hunger: 50 });
  add('donkey', 49, 31, { name: 'Fridolin', region: weide.id, hunger: 60 });
  for (const [tx, ty] of [[10, 20], [16, 41], [58, 14]]) add('rabbit', tx, ty);
  const mila = add('cat', 30, 29, { name: 'Mila', color: '#e39a4f' });   // rot getigert
  const kit = add('cat', 36, 34, { name: 'Kit', color: '#5d5d66' });    // grau
  add('cat', 45, 25, { name: 'Bonnie', color: '#a4a5ad', long: true });   // grau, Langhaar
  // Sabrina: beide Katzen sollen je einen Fisch bekommen (Quest mit Aufgaben)
  const sabrina = add('npc', 37, 24, {
    name: 'Sabrina', body: 'frau', color: '#5b8dd9', hair: '#d9d2c5', skin: '#f2cfae', questMarker: true,
    talk: flowTalk([
      { type: 'say', lines: ['Hallo!', 'Siehst du die Katzen Mila und Kit? Die zwei haben bestimmt Hunger.'] },
      { id: 'q_sabrina', type: 'quest', name: 'Fisch für die Katzen', text: 'Gibst du Mila und Kit je einen Fisch? Eine Angel baust du an der Werkbank aus 3 Holz.',
        items: [], tasks: [{ id: 't_mila', act: 'feed', target: 'id:' + mila.id, item: 'fisch', n: 1 }, { id: 't_kit', act: 'feed', target: 'id:' + kit.id, item: 'fisch', n: 1 }],
        reward: [{ item: 'gold', n: 3 }, { item: 'edelstein', n: 1 }], rewardText: 'Die zwei schnurren ja richtig! Danke – hier, drei Goldmünzen.' },
      { type: 'say', lines: ['Schönes Wetter heute, nicht wahr?'] }],
      { cond: '@q_sabrina == 2', lines: ['Mila und Kit sind jetzt satt und zufrieden.', 'Schönes Wetter heute, nicht wahr?'] }),
  });
  demoSet(sabrina, 'demoSabrina', { size: 1, arms: 0.7, eyes: 1.2 });

  const r = mulberry32(1234);
  const free = (x, y, d) => objs.every(o => (o.x - x) ** 2 + (o.y - y) ** 2 > d * d);
  for (let i = 0; i < 1400; i++) {
    const tx = Math.floor(r() * w), ty = Math.floor(r() * h);
    if (tileAt(tx, ty) !== 0) continue;
    const inVillage = tx > 20 && tx < 46 && ty > 17 && ty < 35;
    const dist = Math.hypot((tx - 32) / 1.3, ty - 25);
    const p = clamp((dist - 9) / 14, 0.04, 0.9);
    const inWeide = tx >= weide.x0 && tx <= weide.x1 && ty >= weide.y0 && ty <= weide.y1;
    const inPen = tx >= 24 && tx <= 30 && ty >= 36 && ty <= 42;   // Robos Gehege frei lassen
    if (inVillage || inWeide || inPen || r() > p) continue;
    const x = (tx + 0.2 + r() * 0.6) * T, y = (ty + 0.4 + r() * 0.5) * T;
    const roll = r();
    const type = roll < 0.45 ? 'tree' : roll < 0.78 ? 'pine' : roll < 0.9 ? 'bush' : 'rock';
    if (!free(x, y, type === 'tree' || type === 'pine' ? 44 : 34)) continue;
    objs.push(makeObj(type, x, y, { v: r() }));
  }
  world.player = { type: 'player', id: 0, map: 'main', x: 33 * T, y: 28.6 * T, color: '#3f6fd9', hair: '#3b2a20', skin: SKINS[0] };
  world.name = 'Demo';
  world.settings = { tutorial: true, demo: GAME_VERSION };   // Beispielwelt: Tutorial an; demo = Version, mit der sie erstellt wurde
  // Weltvariable „Ansehen im Dorf“: steigt, wenn man hilft – wird oben im Spiel angezeigt
  world.globals = ['$ansehen', '$nachricht']; world.globalVals = { '$ansehen': '0' }; world.globalHud = { '$ansehen': 'Ansehen im Dorf' };
  return applyDemoAudio(serialize());
}
// Sprachaufnahmen der Beispielwelt (demo-audio.js): Sätze anhand von Person + Text zuordnen, Aufnahmen im Browser ablegen
function applyDemoAudio(data) {
  if (typeof DEMO_AUDIO === 'undefined') return data;
  for (const m of Object.values(data.maps)) for (const o of m.objects) {
    if (!o.talk) continue;
    for (const n of o.talk.nodes) (n.lines || []).forEach((line, i) => {
      const r = DEMO_AUDIO.lines[o.name + '|' + line];
      if (r) (n.audio = n.audio || {})[i] = r;
    });
    for (const n of o.talk.nodes) if (n.type === 'quest') {   // Quest: Auftragstext und Dank
      const a = DEMO_AUDIO.lines[o.name + '|' + n.text], b = DEMO_AUDIO.lines[o.name + '|' + n.rewardText];
      if (a) (n.audio = n.audio || {})[0] = a;
      if (b) (n.rewardAudio = n.rewardAudio || {})[0] = b;
    }
  }
  if (typeof importAudio === 'function') importAudio(DEMO_AUDIO.clips);
  return data;
}
function emptyWorld() {
  const w = 64, h = 48;
  return { v: 2, maps: { main: { kind: 'outside', w, h, tiles: '0'.repeat(w * h), objects: [] } }, player: { x: w * T / 2, y: h * T / 2, map: 'main' } };
}

/* ======================================================================
   Ausdrücke & Variablen (eigener kleiner Parser, kein eval)
   Bedingung:  zustand == 0 && $gold >= 5     (auch: und / oder / nicht)
   Wirkung:    zustand = 1, $gold += 5, name = "Ben"
   ====================================================================== */
const TOKEN_RE = /\s*(?:(\d+(?:\.\d+)?)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|([$#@A-Za-zÄÖÜäöüß_][\wÄÖÜäöüß$]*)|(==|!=|<=|>=|&&|\|\||[<>!+\-*/()=]))/y;
function tokenize(src) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    if (/^\s*$/.test(src.slice(i))) break;
    TOKEN_RE.lastIndex = i;
    const m = TOKEN_RE.exec(src);
    if (!m) throw new Error('Unerwartetes Zeichen: ' + src.slice(i).trim()[0]);
    i = TOKEN_RE.lastIndex;
    if (m[1]) out.push({ t: 'num', v: Number(m[1]) });
    else if (m[2]) out.push({ t: 'str', v: m[2].slice(1, -1) });
    else if (m[3]) {
      const w = m[3].toLowerCase();
      if (w === 'und' || w === 'and') out.push({ t: 'op', v: '&&' });
      else if (w === 'oder' || w === 'or') out.push({ t: 'op', v: '||' });
      else if (w === 'nicht' || w === 'not') out.push({ t: 'op', v: '!' });
      else if (w === 'wahr' || w === 'true') out.push({ t: 'num', v: 1 });
      else if (w === 'falsch' || w === 'false') out.push({ t: 'num', v: 0 });
      else out.push({ t: 'id', v: w });
    } else out.push({ t: 'op', v: m[4] });
  }
  return out;
}
const isNum = v => typeof v === 'number' || (typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v)));
const truthy = v => !(v === 0 || v === '' || v === '0' || v == null || v === false);
function looseEq(a, b) { return isNum(a) && isNum(b) ? Number(a) === Number(b) : String(a) === String(b); }
function cmpVals(a, b) { return isNum(a) && isNum(b) ? Number(a) - Number(b) : String(a).localeCompare(String(b)); }
function addVals(a, b) { return isNum(a) && isNum(b) ? Number(a) + Number(b) : String(a) + String(b); }

const exprCache = new Map();
function compileExpr(src) {
  if (exprCache.has(src)) return exprCache.get(src);
  const tk = tokenize(src);
  let p = 0;
  const isOp = v => tk[p] && tk[p].t === 'op' && tk[p].v === v;
  const fail = () => { throw new Error(tk[p] ? 'Unerwartet: ' + tk[p].v : 'Ausdruck unvollständig'); };
  function orE() { let a = andE(); while (isOp('||')) { p++; const l = a, r = andE(); a = e => (truthy(l(e)) || truthy(r(e)) ? 1 : 0); } return a; }
  function andE() { let a = notE(); while (isOp('&&')) { p++; const l = a, r = notE(); a = e => (truthy(l(e)) && truthy(r(e)) ? 1 : 0); } return a; }
  function notE() { if (isOp('!')) { p++; const a = notE(); return e => (truthy(a(e)) ? 0 : 1); } return cmpE(); }
  function cmpE() {
    const a = addE();
    const t = tk[p];
    if (t && t.t === 'op' && ['==', '=', '!=', '<', '>', '<=', '>='].includes(t.v)) {
      p++;
      const b = addE();
      switch (t.v) {
        case '==': case '=': return e => (looseEq(a(e), b(e)) ? 1 : 0);
        case '!=': return e => (looseEq(a(e), b(e)) ? 0 : 1);
        case '<': return e => (cmpVals(a(e), b(e)) < 0 ? 1 : 0);
        case '>': return e => (cmpVals(a(e), b(e)) > 0 ? 1 : 0);
        case '<=': return e => (cmpVals(a(e), b(e)) <= 0 ? 1 : 0);
        case '>=': return e => (cmpVals(a(e), b(e)) >= 0 ? 1 : 0);
      }
    }
    return a;
  }
  function addE() {
    let a = mulE();
    while (isOp('+') || isOp('-')) {
      const op = tk[p++].v, l = a, r = mulE();
      a = op === '+' ? e => addVals(l(e), r(e)) : e => Number(l(e)) - Number(r(e));
    }
    return a;
  }
  function mulE() {
    let a = unE();
    while (isOp('*') || isOp('/')) {
      const op = tk[p++].v, l = a, r = unE();
      a = op === '*' ? e => Number(l(e)) * Number(r(e)) : e => { const d = Number(r(e)); return d ? Number(l(e)) / d : 0; };
    }
    return a;
  }
  function unE() { if (isOp('-')) { p++; const a = unE(); return e => -Number(a(e)); } return prim(); }
  function prim() {
    const t = tk[p];
    if (!t) fail();
    if (t.t === 'num' || t.t === 'str') { p++; const v = t.v; return () => v; }
    if (t.t === 'id') { p++; const n = t.v; return e => e.get(n); }
    if (isOp('(')) { p++; const a = orE(); if (!isOp(')')) fail(); p++; return a; }
    fail();
  }
  const f = orE();
  if (p < tk.length) fail();
  exprCache.set(src, f);
  return f;
}
const effectCache = new Map();
function compileEffects(src) {
  if (effectCache.has(src)) return effectCache.get(src);
  const list = [];
  for (const part of String(src || '').split(/[;,\n]/)) {
    if (!part.trim()) continue;
    const m = part.match(/^\s*([$#A-Za-zÄÖÜäöüß_][\wÄÖÜäöüß$]*)\s*(\+=|-=|=(?!=))\s*(.+)$/);
    if (!m) throw new Error('Erwartet z. B.  zustand = 1  oder  gold += 5');
    list.push({ name: m[1].toLowerCase(), op: m[2], fn: compileExpr(m[3]) });
  }
  effectCache.set(src, list);
  return list;
}

// Spielstand / Laufzeit-Werte (Startwerte stehen im Editor bei der Person)
function freshRuntime() {
  return {
    global: {}, npc: {},                       // Variablen
    quests: {},                                // Quests: Knoten-ID → { s: 1 aktiv / 2 erledigt, got, taken }
    inv: new Array(33).fill(null), sel: 0,     // Inventar (0–7 Schnellzugriff)
    taken: {}, harvest: {}, chopped: {}, hits: {},
    drops: [], dropId: 1, robots: {},
    animals: {}, crops: [],                    // Tiere (Hunger, Freundschaft), gesäte Felder
    workProg: {},                              // angefangene Arbeiten (Anteil pro Ziel)
    placed: [],                                // vom Spieler aufgestellte Sachen (Lagerfeuer, Werkbank)
    radios: {},                                // Radios: an/aus, aktuelles Lied
  };
}
let rt = freshRuntime();
function resetRuntime() {
  rt = freshRuntime();
  if (world) for (const m of Object.values(world.maps)) for (const o of m.objects) {
    if (o.type === 'robot') { o._gen = null; o._say = null; }
    if (MOBILE.has(o.type)) { o.x = o.hx; o.y = o.hy; }
    if (o.type === 'robot') o._noEnergy = false;
  }
  if (typeof syncPlaced === 'function') syncPlaced();
  if (typeof renderInv === 'function') renderInv();
  if (typeof saveGame === 'function') saveGame();
}
function parseVal(s) {
  s = String(s ?? '').trim();
  if (s === '') return 0;
  if (isNum(s)) return Number(s);
  return s.replace(/^["']|["']$/g, '');
}
function npcVars(o) {
  if (!o || !MOBILE.has(o.type)) return rt.global;
  let v = rt.npc[o.id];
  if (!v) {
    v = {};
    for (const x of o.vars || []) if (x.name.trim()) v[x.name.trim().toLowerCase()] = parseVal(x.value);
    rt.npc[o.id] = v;
  }
  return v;
}
// #name = Gegenstände: beim Roboter sein eigenes Inventar, sonst das der Spielfigur
function getVar(o, name) {
  if (name[0] === '@') return questState(name.slice(1));
  if (name[0] === '#') {
    const k = itemKey(name.slice(1));
    if (!k) return 0;
    return o && o.type === 'robot' ? robotInvCount(o, k) : countItem(k);
  }
  if (name[0] === '$') return rt.global[name] ?? (world.globalVals && name in world.globalVals ? parseVal(world.globalVals[name]) : 0);
  return npcVars(o)[name] ?? 0;
}
function setVar(o, name, val) {
  if (name[0] === '@') { questSetState(name.slice(1), val); return; }
  if (name[0] === '#') {
    const k = itemKey(name.slice(1));
    if (k) { if (o && o.type === 'robot') robotInvSet(o, k, val); else setItemCount(k, val); }
    return;
  }
  if (name[0] === '$') rt.global[name] = val;
  else npcVars(o)[name] = val;
}
const envOf = o => ({ get: n => getVar(o, n) });
function evalCond(o, src) {
  if (!src || !src.trim()) return true;
  try { return truthy(compileExpr(src)(envOf(o))); } catch (e) { return false; }
}
function applyEffects(o, src) {
  if (!src || !src.trim()) return;
  try {
    for (const ef of compileEffects(src)) {
      const v = ef.fn(envOf(o)), cur = getVar(o, ef.name);
      setVar(o, ef.name, ef.op === '=' ? v : ef.op === '+=' ? addVals(cur, v) : Number(cur) - Number(v));
    }
  } catch (e) { /* ungültige Wirkung wird ignoriert (im Editor rot markiert) */ }
}
function interp(o, text) {
  return text.replace(/\{([^{}]+)\}/g, (m, ex) => {
    try { const v = compileExpr(ex.trim())(envOf(o)); return typeof v === 'number' ? String(Math.round(v * 100) / 100) : String(v); }
    catch (e) { return m; }
  });
}

/* -------------------------------------------------------- Kollision */
function colliderOf(o) { return isTaken(o) ? null : DEFS[o.type].collider(o); }
function boundsOf(o) { return DEFS[o.type].bounds(o); }
function circleRect(cx, cy, r, rx, ry, rw, rh) {
  const nx = clamp(cx, rx, rx + rw), ny = clamp(cy, ry, ry + rh);
  return (cx - nx) ** 2 + (cy - ny) ** 2 < r * r;
}
const playerHere = () => world.player.map === viewId;
function blocked(x, y, r, self, ignorePlayer) {
  if (x - r < 0 || y - r < 0 || x + r > map.w * T || y + r > map.h * T) return true;
  const tx0 = Math.floor((x - r) / T), tx1 = Math.floor((x + r) / T);
  const ty0 = Math.floor((y - r) / T), ty1 = Math.floor((y + r) / T);
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const t = tileAt(tx, ty);
    if (t >= 0 && TILES[t].block && circleRect(x, y, r, tx * T, ty * T, T, T)) return true;
  }
  for (const o of map.objects) {
    if (o === self) continue;
    const cl = colliderOf(o);
    if (!cl) continue;
    if (cl.c) {
      const dx = x - cl.c[0], dy = y - cl.c[1], rr = r + cl.c[2];
      if (dx * dx + dy * dy < rr * rr) return true;
    } else if (circleRect(x, y, r, cl.r[0], cl.r[1], cl.r[2], cl.r[3])) return true;
  }
  const p = world.player;
  if (!ignorePlayer && self !== p && playerHere() && (x - p.x) ** 2 + (y - p.y) ** 2 < (r + PR) ** 2) return true;
  return false;
}

/* ------------------------------------------------------------ Dialog */
const elDialog = $('dialog'), elDName = $('dName'), elDText = $('dText'), elDHint = $('dHint'), elChoices = $('dChoices');
const cleanLines = arr => (arr || []).map(s => String(s).trim()).filter(Boolean);
// Gespräche laufen durch den Ablaufplan (siehe talk.js)
function talkGraph(o) { return o.type === 'sign' ? signGraph(o) : o.talk; }
function canTalk(o) { if (o._goto && o._goto.busy) return false; const g = talkGraph(o); return !!(g && routeSwitch(o, g, gNode(g, 'start'))); }
function startConversation(o) {
  const g = talkGraph(o);
  if (!g) return false;
  dialog = { o, g, stage: 'lines', lines: [], audio: [], i: 0, chars: 0, node: null, choices: null, sel: 0 };
  elDName.textContent = o.type === 'sign' ? 'Schild' : (o.name || 'Person');
  elDText.textContent = '';
  closeInventory();
  elDialog.classList.remove('hidden');
  runFrom('start');   // immer am Anfang – auch bei offener Quest (wer das nicht will, verzweigt am Start mit @quest)
  return true;
}
// Zeilen mit zugehöriger Sprachaufnahme (Index = Zeile im Editor)
function lineEntries(lines, audio) {
  const out = [];
  (lines || []).forEach((s, i) => { s = String(s).trim(); if (s) out.push({ text: s, audio: audio ? audio[i] : null }); });
  return out;
}
function setLines(entries) {
  dialog.lines = entries.map(e => interp(dialog.o, e.text));
  dialog.audio = entries.map(e => e.audio || null);
  dialog.i = 0; dialog.chars = 0;
  elChoices.innerHTML = '';
  if (dialog.lines.length) playClip(dialog.audio[0]);
}
// vom Knoten id aus weiterlaufen, bis etwas angezeigt wird (Text / Auswahl) oder das Gespräch endet
function runFrom(id) {
  const d = dialog, g = d.g, o = d.o;
  for (let guard = 0; guard < 200 && dialog === d; guard++) {
    const n = id ? gNode(g, id) : null;
    if (!n || n.type === 'end') break;
    if (n.type === 'say') {
      const e = lineEntries(n.lines, n.audio);
      if (!e.length) { id = gLink(g, n.id, 'out'); continue; }
      d.node = n; d.stage = 'lines';
      setLines(e);
      return;
    }
    if (n.type === 'choice') {
      const opts = (n.options || []).filter(op => String(op.text).trim() && condOk(o, op.cond));
      if (!opts.length) break;
      d.node = n; d.stage = 'choice'; d.choices = opts; d.sel = 0;
      renderChoices();
      return;
    }
    if (n.type === 'set') { runActions(o, n.actions); id = gLink(g, n.id, 'out'); continue; }
    if (n.type === 'emoji') { showEmoji(o, n.emoji || '😊'); id = gLink(g, n.id, 'out'); continue; }
    if (n.type === 'face') { setFace(o, n); id = gLink(g, n.id, 'out'); continue; }
    if (n.type === 'obj') { runObjNode(o, n); id = gLink(g, n.id, 'out'); continue; }
    if (n.type === 'leave') {   // Block „Diskussion verlassen“: Fenster zu, der Ablauf läuft als Sprechblasen weiter
      closeDialog();
      o._idleRun = { id: gLink(g, n.id, 'out'), t: 0 };
      return;
    }
    if (n.type === 'walk') {   // Gespräch endet, die Person geht los; danach läuft der Ablauf als Sprechblasen weiter
      closeDialog();
      o._idleRun = { id: n.id, t: 0 };
      return;
    }
    if (n.type === 'wait') {   // Pause im Gespräch: letzter Text bleibt stehen
      d.node = n; d.stage = 'wait'; d.waitT = d.waitTotal = waitTime(n);
      d.chars = (d.lines[d.i] || '').length; elChoices.innerHTML = '';
      return;
    }
    if (n.type === 'trade') { tradeEnter(o, n); return; }   // bleibt, bis man „fertig“ ist
    if (n.type === 'quest') {
      questEnter(o, n);   // bleibt hier, bis alles abgegeben und die Belohnung abgeholt ist (erledigt: Belohnung wird nur gezeigt)
      return;
    }
    if (n.type === 'start' || n.type === 'branch') { id = routeSwitch(o, g, n); continue; }
    if (n.type === 'random') { id = randomRoute(g, n); continue; }
    if (!NODE_TYPES[n.type]) { id = gLink(g, n.id, 'out'); continue; }   // unbekannter Knoten: überspringen
    break;
  }
  closeDialog();
}
// Block „Gesicht“: Gesicht-/Augen-Nummer der Person (1 = normal) – bleibt im Spielstand
function setFace(o, n) {
  const f = Math.max(1, +n.f || 1), e = Math.max(1, +n.e || 1), k = ownerKey(o);
  rt.faces = rt.faces || {};
  if (f === 1 && e === 1) delete rt.faces[k]; else rt.faces[k] = { f, e };
  saveGameSoon();
}
// kleine Wolke (beim Platzieren / Löschen durch einen Block)
const puffs = [];
function addPuff(x, y) { puffs.push({ x, y, t0: time }); }
function drawPuffs() {
  for (let i = puffs.length - 1; i >= 0; i--) {
    const f = puffs[i], k = (time - f.t0) / 0.75;
    if (k >= 1) { puffs.splice(i, 1); continue; }
    ctx.save(); ctx.globalAlpha = (1 - k) * 0.9;
    for (let j = 0; j < 9; j++) {
      const a = j / 9 * Math.PI * 2 + f.t0, r = 8 + 18 * Math.sqrt(k);
      circle(ctx, f.x + Math.cos(a) * r, f.y + Math.sin(a) * r * 0.6, 7 + 5 * (1 - k) + (j % 3), j % 2 ? '#ffffff' : '#e9ecef');
    }
    circle(ctx, f.x, f.y, 10 * (1 - k), '#ffffff');
    ctx.restore();
  }
}
// Emoji nur über der Person (nicht im Dialogfenster)
function showEmoji(o, e) { o._emoji = { e, t: 0 }; }
function drawEmojis(list) {
  for (const o of list) {
    if (!o._emoji) continue;
    const em = o._emoji, t = em.t, D = 2.7;   // Anzeigedauer in Sekunden
    if (t > D) { o._emoji = null; continue; }
    const pop = Math.min(1, t / 0.2), fade = t > D - 0.5 ? (D - t) / 0.5 : 1;
    const s = (0.6 + 0.5 * pop) * (1 + 0.15 * Math.max(0, t - 0.2) / D);
    const x = o.x, y = o.y - 52 * charScale(o) - 12 - t * 8;   // genau über dem Kopf, startet knapp darüber
    ctx.save(); ctx.globalAlpha = fade;
    ctx.translate(x, y); ctx.scale(s, s);
    ctx.font = '22px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';   // ohne Hintergrund
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(em.e, 0, 1);
    ctx.restore();
  }
  for (const o of list) if (o._gift) drawGift(o);
}
// Tier bekommt etwas: Gegenstand + Herz steigen über dem Tier auf
function drawGift(o) {
  const g = o._gift, t = g.t, D = 1.8;
  if (t > D) { o._gift = null; return; }
  const pop = Math.min(1, t / 0.18), fade = t > D - 0.45 ? (D - t) / 0.45 : 1;
  const s = 1.25 * (0.6 + 0.4 * pop + 0.12 * Math.sin(Math.min(1, t / 0.5) * Math.PI));
  const h = o.type === 'animal' ? specOf(o).h : 52 * charScale(o);
  ctx.save(); ctx.globalAlpha = fade;
  ctx.translate(o.x, o.y - h - 16 - t * 9); ctx.scale(s, s);
  if (ITEMS[g.item]) drawItem(ctx, g.item, -8, 0, 0.62);
  const hb = 1 + 0.12 * Math.max(0, Math.sin(t * 9));   // Herz schlägt
  ctx.translate(9, -2); ctx.scale(hb, hb);
  ctx.fillStyle = '#ff5c8a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(0, 6);
  ctx.bezierCurveTo(-9, -1, -5, -9, 0, -4); ctx.bezierCurveTo(5, -9, 9, -1, 0, 6);
  ctx.closePath(); ctx.stroke(); ctx.fill();
  ctx.restore();
}
function finishLines() { runFrom(gLink(dialog.g, dialog.node.id, 'out')); }
function choose(i) {
  const d = dialog;
  if (!d || d.stage !== 'choice' || !d.choices[i]) return;
  if (d.chars < (d.lines[d.i] || '').length) return;   // Text läuft noch
  runFrom(gLink(d.g, d.node.id, 'opt:' + d.choices[i].id));
}
function renderChoices() {
  elChoices.innerHTML = '';
  dialog.choices.forEach((a, i) => {
    const b = document.createElement('button');
    b.className = 'choice' + (i === dialog.sel ? ' sel' : '');
    b.textContent = `${i + 1}. ${interp(dialog.o, a.text)}`;
    b.addEventListener('mouseenter', () => { dialog.sel = i; renderChoices(); });
    b.addEventListener('click', () => choose(i));
    elChoices.appendChild(b);
  });
}
const TYPE_SPEED = 60;   // Buchstaben pro Sekunde
// click = Mausklick neben die Knöpfe: bei Quest und Handel nur den Text fertig zeigen (abgeben / abholen / kaufen nur über die Knöpfe)
function advanceDialog(click) {
  if (!dialog || dialog.stage === 'wait') return;   // Pause läuft
  if (click && ((dialog.stage === 'quest' && !dialog.qDone) || dialog.stage === 'trade')) {
    const l = (dialog.lines[0] || '').length;
    if (dialog.chars < l) dialog.chars = l; else if (dialog.stage === 'trade') tradeContinue();
    return;
  }
  if (dialog.stage === 'choice' && dialog.chars >= (dialog.lines[dialog.i] || '').length) { choose(dialog.sel); return; }
  if (dialog.stage === 'trade') {   // Handel: Leertaste = fertig (gewähltes Angebot: kaufen)
    const l = (dialog.lines[0] || '').length;
    if (dialog.chars < l) dialog.chars = l; else if (qSelFire()) return; else tradeContinue();
    return;
  }
  if (dialog.stage === 'quest') {   // weiter nur über die Sachen (erledigte Quest: weiter mit E)
    const l = (dialog.lines[0] || '').length;
    if (dialog.chars < l) dialog.chars = l; else if (dialog.qDone) questContinue();
    else if (dialog.qPhase === 'give' && questItemsIn(dialog.node)) closeDialog();   // nur noch Aufgaben offen: später wiederkommen
    else questHoldStart();   // abgeben / abholen: Taste halten
    return;
  }
  if (dialog.stage === 'choice' && dialog.chars < (dialog.lines[dialog.i] || '').length) { dialog.chars = dialog.lines[dialog.i].length; return; }
  const line = dialog.lines[dialog.i] || '';
  if (dialog.chars < line.length) { dialog.chars = line.length; return; }
  if (dialog.i < dialog.lines.length - 1) { dialog.i++; dialog.chars = 0; playClip(dialog.audio[dialog.i]); return; }
  finishLines();
}
function closeDialog() {
  dialog = null;
  stopClip();
  elDialog.classList.add('hidden');
  elChoices.innerHTML = '';
}
function talkDistance(o) {
  const cl = colliderOf(o).c, p = world.player;
  return Math.hypot(p.x - cl[0], p.y - cl[1]) - cl[2] - PR;
}
/* Interaktion mit Taste E: das nächstgelegene Ziel in Reichweite
   talk · robot · door · exit · gather · chop · craft · pickup · fish */
const TALK_RANGE = 24;
let interact = null;
let talkTarget = null;   // nur gesetzt, wenn interact ein Gespräch ist
// Abstand Spielfigur → Rand des Objekts (Kollisionsform bzw. Fusspunkt)
function edgeDistance(o) {
  const p = world.player, cl = DEFS[o.type].collider(o);
  if (cl && cl.c) return Math.hypot(p.x - cl.c[0], p.y - cl.c[1]) - cl.c[2] - PR;
  if (cl && cl.r) { const nx = clamp(p.x, cl.r[0], cl.r[0] + cl.r[2]), ny = clamp(p.y, cl.r[1], cl.r[1] + cl.r[3]); return Math.hypot(p.x - nx, p.y - ny) - PR; }
  return Math.hypot(p.x - o.x, p.y - (o.y - 6)) - PR;
}
function findInteract() {
  const p = world.player, hand = handDef();
  let best = null, bd = Infinity;
  const inv = modOn('inv');
  const take = (d, it) => { if (!inv && INV_KINDS.has(it.kind)) return; if (d < bd) { bd = d; best = it; } };
  if (typeof sleeping === 'function' && sleeping()) return null;   // im Bett: nichts anderes
  for (const o of map.objects) {
    if (isTaken(o)) continue;
    if (o.type === 'well' && o.broken && wellStage(o) !== 'done') {   // kaputter Dorfbrunnen: Quest wie bei einer Person, danach bauen
      const d = talkDistance(o);
      if (d < TALK_RANGE) { if (wellStage(o) === 'plan') take(d, { kind: 'build', o }); else if (canTalk(o)) take(d, { kind: 'talk', o }); }
    } else if (TALKERS.has(o.type)) {
      const d = talkDistance(o);
      if (d < TALK_RANGE && canTalk(o)) take(d, { kind: 'talk', o });
    } else if (o.type === 'robot') {
      const d = edgeDistance(o);
      if (d < TALK_RANGE) take(d, { kind: 'robot', o });
    } else if (o.type === 'animal') {
      const d = edgeDistance(o), st = animalState(o);
      if (d < TALK_RANGE + 4) take(d, { kind: 'animal', o });
    } else if (o.type === 'house' && o.enter) {
      // vor der Tür: etwa türbreit und knapp unterhalb der Hauswand
      if (Math.abs(p.x - o.x) < 34 && p.y > o.y - 2 && p.y < o.y + PR + 30 && (p._dir || { y: 1 }).y < -0.5) take(   // nur mit Blick zur Tür (nach oben)
        Math.hypot(p.x - o.x, p.y - o.y - PR) - 8, { kind: 'door', o });
    } else if (o.type === 'counter' && o.owner != null) {
      // Tresen mit Besitzer: ansprechen = mit dem Verkäufer sprechen (auch von der anderen Seite); E steht beim Tresen
      const own = map.objects.find(n => n.id === o.owner && n.type === 'npc');
      if (own && !isTaken(own) && canTalk(own)) { const d = edgeDistance(o); if (d < TALK_RANGE) take(d, { kind: 'talk', o: own, at: o }); }
    } else if (o.type === 'gate') {
      const d = edgeDistance(o);
      if (d < TALK_RANGE) take(d, { kind: 'gate', o });
    } else if (o.type === 'clock' || o.type === 'calendar' || o.type === 'bed') {
      const d = edgeDistance(o);
      if (d < TALK_RANGE) take(d, { kind: o.type, o });
    } else if (o.type === 'radio') {
      const d = edgeDistance(o);
      if (d < TALK_RANGE) take(d, { kind: 'radio', o });
    } else if (o.type === 'chest') {
      const d = edgeDistance(o);
      if (d < TALK_RANGE) take(d, { kind: 'chest', o });
    } else if (o.type === 'workbench' || o.type === 'campfire') {
      const d = edgeDistance(o);
      if (d < TALK_RANGE) take(d, { kind: 'craft', o });
    } else if (isTreeObj(o)) {
      const d = edgeDistance(o);
      if (!isChopped(o)) { if (d < 20) take(d, { kind: 'chop', o }); }   // auch mit leerer Hand (dauert lange)
      else if (hand && hand.tool === 'axe' && d < 20) take(d, { kind: 'stump', o });   // Baumstumpf entfernen
    } else if (o.type === 'bush') {
      const d = edgeDistance(o);
      if (d < 20) {
        if (hand && hand.tool === 'axe') take(d, { kind: 'chopbush', o });
        else if (canGather(o)) take(d, { kind: 'gather', o });
      }
    } else if (o.type === 'rock') {
      const d = edgeDistance(o);
      if (d < 18) take(d, { kind: 'mine', o });
    } else if (canGather(o)) {
      const d = edgeDistance(o);
      if (d < 20) take(d, { kind: 'gather', o });
    }
  }
  for (const cp of rt.crops) {
    if (cp.map !== viewId || cp.kind === 'bush' || cropGrowth(cp) < 1) continue;
    const dd = Math.hypot(p.x - (cp.tx + 0.5) * T, p.y - (cp.ty + 0.5) * T) - 14;
    if (dd < 24) take(dd, { kind: 'crop', cp });
  }
  if (hand && hand.seed) { const pt = plantTarget(); if (pt) take(10, { kind: 'plant', pt }); }
  if (hand && hand.place) { const po = placeTarget(); if (po) take(10, { kind: 'place', po }); }
  for (const d of rt.drops) {
    if (d.map !== viewId) continue;
    const dd = Math.hypot(p.x - d.x, p.y - d.y) - 14;
    if (dd < 18) take(dd, { kind: 'pickup', d });
  }
  if (map.kind === 'room') {
    const ex = (map.exit + 0.5) * T, ey = (map.h - 1) * T, dir = p._dir || { x: 0, y: 1 };
    if (Math.abs(p.x - ex) < 18 && p.y > ey - 16 && dir.y > 0.5) take(0, { kind: 'exit' });
  }
  // Angel in der Hand + Wasser in der Nähe: Angeln (nur direkt Angrenzendes hat Vorrang)
  if (hand && hand.tool === 'rod' && !p._fish && findWaterNear(p.x, p.y, 44)) take(6, { kind: 'fish' });
  return best;
}
function interactIcon(it) {
  switch (it.kind) {
    case 'gather': { const y = gatherYield(it.o); return y ? Object.keys(y)[0] : null; }
    case 'crop': return 'heu';
    case 'chop': return 'holz';
    case 'mine': return 'stein';
    case 'build': return 'brett';
    case 'stump': case 'chopbush': return 'holz';
    case 'feed': return handItem();
    case 'animal': return animalShortIcon(it.o);
    case 'plant': return 'samen';
    case 'fish': return 'fisch';
    case 'pickup': return it.d.item;
    case 'craft': return it.o.type === 'campfire' ? 'bratfisch' : null;
    case 'chest': return 'truhe';
    case 'place': return handItem();
    case 'pet': return '♥';
    case 'robot': return '⚙';
    case 'radio': return '♪';
    case 'clock': return nightLevel() < 0.5 ? '☾' : '☀';
    case 'bed': return nightLevel() < 0.5 ? '☾' : '☀';
    case 'calendar': return seasonWinter() ? '☀' : '❄';
    case 'gate': return gateOpen(it.o) ? '✕' : it.o.code ? '🔒' : '↔';
  }
  return null;
}
// mit Kontroller gespielt (pad.js setzt html.pad): Symbole des Kontrollers statt Tasten
const padMode = () => document.documentElement.classList.contains('pad');
// Taste E: kurz = nur E · lang = E mit Strich darüber (füllt sich beim Halten grün)
const HOLD_KINDS = new Set(['gather', 'chop', 'mine', 'stump', 'chopbush', 'crop', 'build']);
// grow (0–1): beim Arbeiten wird der Strich über dem E langsam breiter und dicker (das E bleibt gleich)
function drawEKey(cx, y, size, long, hold, grow = 0) {
  ctx.save();
  const pad = padMode(), r = size * 0.6;
  if (pad) {
    // Kontroller: ✕ im Kreis (Aktionsknopf)
    ctx.lineWidth = 3.4; ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.arc(cx, y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1.5; ctx.strokeStyle = '#3b4a33'; ctx.stroke();
    const q = r * 0.42;
    ctx.lineCap = 'round'; ctx.lineWidth = 1.7;
    ctx.beginPath(); ctx.moveTo(cx - q, y - q); ctx.lineTo(cx + q, y + q); ctx.moveTo(cx + q, y - q); ctx.lineTo(cx - q, y + q); ctx.stroke();
  } else {
    ctx.font = `800 ${size}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.strokeText('E', cx, y + 0.5);
    ctx.fillStyle = '#3b4a33'; ctx.fillText('E', cx, y + 0.5);
  }
  if (long) {
    // lang drücken: Strich über dem E (füllt sich beim Halten von links grün)
    const gk = 1 + 0.6 * grow;   // Strichdicke wächst
    const by = (pad ? y - r - 3.4 : y - size * 0.5 - 2.2) - (hold > 0 ? 1.2 : 0) - 3.2 * grow, hw = size * 0.36 * (1 + 1.4 * grow);
    ctx.lineCap = 'round';
    const act = hold > 0;   // läuft: Strich dicker, damit der Fortschritt gut sichtbar ist
    ctx.lineWidth = (act ? 5.2 : 4.2) * gk; ctx.strokeStyle = act ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.moveTo(cx - hw, by); ctx.lineTo(cx + hw, by); ctx.stroke();
    ctx.lineWidth = (act ? 2.6 : 1.8) * gk; ctx.strokeStyle = act ? 'rgba(59,74,51,0.3)' : '#3b4a33';
    ctx.beginPath(); ctx.moveTo(cx - hw, by); ctx.lineTo(cx + hw, by); ctx.stroke();
    if (hold > 0) {
      ctx.strokeStyle = '#2fa836';
      ctx.beginPath(); ctx.moveTo(cx - hw, by); ctx.lineTo(cx - hw + 2 * hw * Math.min(1, hold), by); ctx.stroke();
    }
  }
  ctx.restore();
}
// Symbol neben dem E: Gegenstand, ♥ (rosa) oder Zeichen mit hellem Rand
function hintIcon(icon, x, y, col) {
  if (ITEMS[icon]) { drawItem(ctx, icon, x, y, 0.4); return; }
  ctx.font = '800 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.strokeText(icon, x, y + 0.5);
  ctx.fillStyle = col || (icon === '♥' ? '#e0609a' : '#3b4a33'); ctx.fillText(icon, x, y + 0.5);
}
// zwei Aktionen: kurz E (Symbol) · lang E mit Strich (Symbol)
function drawHoldHint(x, y, shortIcon, longIcon, hold) {
  ctx.save();
  ctx.globalAlpha = 0.9;
  const lx = shortIcon ? x + 12 : x;   // zwei Paare: etwas näher beieinander
  if (shortIcon) { drawEKey(x - 23, y, 12, false); hintIcon(shortIcon, x - 10, y); }
  drawEKey(lx - 6, y, 12, true, hold);
  hintIcon(longIcon, lx + 9, y, '#4c7ac9');
  ctx.restore();
}
// angefangene Arbeit am Ziel (Baum, Stein, Beet …): Anteil 0–1
function interactProg(it) {
  const k = it.o && it.o.id != null ? 'o' + it.o.id : it.cp ? 'c' + it.cp.id : null, e = k && rt.workProg[k];
  return e ? e.f : 0;
}
function drawKeyHint(x, y, icon, long, hold, grow) {
  const x0 = x - (icon ? 11 : 4);
  ctx.save();
  ctx.globalAlpha = 0.9;
  drawEKey(x0 + 4, y, 12, long, hold, grow);
  if (icon) hintIcon(icon, x0 + 16, y);
  ctx.restore();
}
const INTERACT_LABELS = { build: 'Bauen', feed: 'Füttern', pet: 'Streicheln', plant: 'Säen', crop: 'Ernten', craft: 'Werkbank', chop: 'Fällen', pickup: 'Aufheben', fish: 'Angeln' };
function interactLabel(it) {
  if (it.kind === 'talk') return '';
  if (it.kind === 'robot') return it.o._gen ? 'Anhalten' : 'Aktivieren';
  if (it.kind === 'radio') return radioOn(it.o) ? 'Ausschalten' : 'Einschalten';
  if (it.kind === 'gate') return gateOpen(it.o) ? 'Schliessen' : 'Öffnen';
  if (it.kind === 'clock') return nightLevel() < 0.5 ? 'Nacht' : 'Tag';
  if (it.kind === 'bed') return 'Schlafen';
  if (it.kind === 'calendar') return seasonWinter() ? 'Sommer' : 'Winter';
  if (it.kind === 'gather') return ['berrybush', 'turnip', 'flowers', 'mushroom', 'hay', 'bush'].includes(it.o.type) ? 'Ernten' : 'Aufheben';
  return INTERACT_LABELS[it.kind] || '';
}
// Position der E-Taste über dem Ziel
function interactAnchor(it) {
  const p = world.player;
  if (it.at) return { x: it.at.x, y: boundsOf(it.at).y - 14 };   // über den Tresen angesprochen
  if (it.kind === 'talk' && it.o.type === 'well') return { x: it.o.x, y: boundsOf(it.o).y - 8 };
  if (it.kind === 'talk' || it.kind === 'robot') return { x: it.o.x, y: it.o.type === 'sign' ? boundsOf(it.o).y - 18 : it.o.y - (it.o.type === 'robot' ? 83 : 52 * charScale(it.o) + 8) };   // vorne auf dem oberen Rand des Namensschilds
  if (it.kind === 'door') return { x: it.o.x, y: it.o.y - 62 };
  if (it.kind === 'animal') return { x: it.o.x, y: animalInfoVisible(it.o) ? infoTop(it.o) - 18 : it.o.y - specOf(it.o).h - 24 };
  if (it.kind === 'place') return { x: it.po.x, y: boundsOf(it.po).y - 10 };
  if (it.kind === 'plant') return { x: (it.pt.tx + 0.5) * T, y: it.pt.ty * T - 6 };
  if (it.kind === 'crop') return { x: (it.cp.tx + 0.5) * T, y: it.cp.ty * T - 10 };
  if (it.kind === 'exit') return { x: (map.exit + 0.5) * T, y: (map.h - 1) * T - 4 };
  if (it.kind === 'pickup') return { x: it.d.x, y: it.d.y - 36 };
  if (it.kind === 'fish') return { x: p.x, y: p.y - 86 };
  if (it.kind === 'chop') return { x: it.o.x, y: it.o.y - 56 };
  if (it.kind === 'stump') return { x: it.o.x, y: it.o.y - 34 };
  if (it.kind === 'talk') return { x: it.o.x, y: it.o.y - 52 * charScale(it.o) - 28 };
  return { x: it.o.x, y: boundsOf(it.o).y - 16 };
}
function doInteract() {
  const it = interact;
  if (!it || work) return;
  interact = null; talkTarget = null;
  switch (it.kind) {
    case 'talk': if (it.o.type === 'npc') questTask('talk', it.o); startConversation(it.o); if (typeof tutEvent === 'function') tutEvent('talk', it.o); break;
    case 'door': enterRoom(it.o); break;
    case 'exit': exitRoom(); break;
    case 'clock': dayToggle(); sfx('door'); break;
    case 'bed': sleepIn(it.o); break;   // Bett: schlafen bis zum Morgen bzw. zur Nacht
    case 'calendar': calendarToggle(); sfx('door'); break;   // Kalender: Sommer ↔ Winter
    case 'gate': gateUse(it.o); break;   // Standuhr: Tag ↔ Nacht
    case 'robot': openProgram(it.o); break;   // Roboter-Fenster: programmieren, aufladen, geben
    case 'craft': openInventory(it.o.type === 'campfire' ? 'feuer' : 'werkbank'); break;
    case 'chest': openChest(it.o); break;
    case 'place': placeHand(it.po); break;
    case 'gather': playerGather(it.o); break;
    case 'chop': playerChop(it.o); break;
    case 'mine': playerMine(it.o); break;
    case 'build': wellBuild(it.o); break;
    case 'stump': playerStump(it.o); break;
    case 'chopbush': playerChopBush(it.o); break;
    case 'pickup': pickupDrop(it.d); break;
    case 'fish': startFishing(); break;
    case 'feed': feedAnimal(it.o); break;
    case 'pet': petAnimal(it.o); break;
    case 'animal': animalShort(it.o); break;
    case 'plant': plantSeed(it.pt); break;
    case 'crop': harvestCrop(it.cp); break;
  }
}
function markCool() { interact = null; talkTarget = null; }

/* ------------------------------------------------------------ Update */
function update(dt) {
  const p = world.player;
  frameDt = dt;
  questHoldUpdate(dt);
  const ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const iy = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);

  if (mode === 'play' && areaEdit) {
    if (ix || iy) { const sp = 600 * dt / cam.zoom; cam.x += ix * sp; cam.y += iy * sp; }
    return;
  }
  if (menuOpen) return;   // Menü offen: alles pausiert
  if (mode === 'play') {
    p._moving = false;
    if (dialog && dialog.stage === 'wait' && (dialog.waitT -= dt) <= 0) runFrom(gLink(dialog.g, dialog.node.id, 'out'));
    if (dialog) {
      const line = dialog.lines[dialog.i] || '';
      // Text Buchstabe für Buchstabe (schnell); Antworten / Sachen erst danach
      const before = Math.floor(dialog.chars / 3);
      dialog.chars = dialog.o.type === 'sign' ? line.length : Math.min(line.length, dialog.chars + dt * TYPE_SPEED);   // Schild: Text sofort, ohne Geräusch
      if (Math.floor(dialog.chars / 3) > before && dialog.chars < line.length && !dialog.audio[dialog.i] && settings().talkBlips) sfx('blip');
      elDText.textContent = line.slice(0, Math.floor(dialog.chars));
      // Warten: langsam Punkte – 6 Punkte = ganze Wartezeit
      if (dialog.stage === 'wait') elDText.textContent = '.'.repeat(Math.max(1, Math.ceil(6 * (1 - dialog.waitT / (dialog.waitTotal || 1)))));
      const typed = dialog.chars >= line.length;
      elChoices.classList.toggle('typing', !typed);
      const done = dialog.stage !== 'choice' && dialog.stage !== 'wait' && typed && !(dialog.stage === 'quest' && !dialog.qDone);
      elDHint.style.visibility = done || (dialog.stage === 'quest' && typed) ? 'visible' : 'hidden';
      const more = dialog.i < dialog.lines.length - 1 || ((dialog.stage === 'lines' || dialog.stage === 'quest' || dialog.stage === 'trade') && dialog.node && gLink(dialog.g, dialog.node.id, 'out'));
      elDHint.textContent = dialog.stage === 'quest' && !dialog.qDone ? (dialog.qPhase === 'reward' ? 'Leertaste halten = abholen · Esc = später' : questItemsIn(dialog.node) ? 'Leertaste ✕' : 'Leertaste halten = abgeben · Esc = später') : more ? 'Leertaste ▶' : 'Leertaste ✕';
    } else if (invOpen || p._fish || sleeping() || (typeof tutBlocking === 'function' && tutBlocking())) {
      // Inventar offen / beim Angeln / Tutorial-Fenster: nicht laufen
    } else if (ix || iy) {
      if (typeof tutWalk === 'function') tutWalk(dt, ix, iy);
      const l = Math.hypot(ix, iy);
      const sprint = keys.ShiftLeft || keys.ShiftRight;
      const sp = (sprint ? 270 : 170) * dt;
      const vx = ix / l * sp, vy = iy / l * sp;
      const stuck = blocked(p.x, p.y, PR, p);
      const ox = p.x, oy = p.y;
      if (stuck || !blocked(p.x + vx, p.y, PR, p)) p.x += vx;
      if (stuck || !blocked(p.x, p.y + vy, PR, p)) p.y += vy;
      soundStep(Math.hypot(p.x - ox, p.y - oy));
      p.x = clamp(p.x, PR, map.w * T - PR); p.y = clamp(p.y, PR, map.h * T - PR);
      p._dir = { x: ix / l, y: iy / l };
      p._moving = true;
      p._phase = (p._phase || 0) + dt * (sprint ? 15 : 11);

    }

    for (const o of map.objects) {
      if (o._emoji) o._emoji.t += dt;
      if (o._gift) o._gift.t += dt;
      if (o.type === 'npc') updateNpc(o, dt); else if (o.type === 'animal') updateAnimal(o, dt);
    }
    updateRobots(dt);
    updateDay(dt);
    if (typeof updateSky === 'function') updateSky(dt);
    updatePlayerExtras(dt, !dialog && !invOpen && (ix || iy));
    if (typeof updateIdleTalk === 'function') updateIdleTalk(dt);
    updateVarHud();

    // E beim Roboter 1 s halten → starten / stoppen
    if (ePress) {
      if (!interact || interact.o !== ePress.o) ePress = null;
      else if ((ePress.t += dt) >= 1) { const o = ePress.o; ePress = null; if (o.type === 'robot') robotHold(o); else if (o.type === 'radio') radioHold(o); else o._info = 5; }
    }
    // In der Nähe: "E" anzeigen – Gespräch / Eintreten erst beim Drücken von E
    interact = dialog ? null : findInteract();
    talkTarget = interact && interact.kind === 'talk' ? interact.o : null;

    // Kamera folgt; im Gespräch mit einer Person nah auf beide zoomen
    const talkO = dialog && (dialog.o.type === 'npc' || dialog.o.type === 'sign' || dialog.o.type === 'well') ? dialog.o : null;   // Person / Schild / Brunnen: nah heran
    const fx = talkO ? (p.x + talkO.x) / 2 : p.x, fy = talkO ? (p.y + talkO.y) / 2 - 34 : p.y - 24;
    const k = Math.min(1, dt * (talkO ? 4 : 7));
    cam.x += (fx - cam.x) * k;
    cam.y += (fy - cam.y) * k;
    const tz = talkO ? Math.max(cam.base, 5.5) : cam.base;   // im Gespräch nah heran
    cam.zoom += (tz - cam.zoom) * Math.min(1, dt * 3.5);
  } else if (ix || iy) {
    const sp = 600 * dt / cam.zoom * (keys.ShiftLeft || keys.ShiftRight ? 2 : 1);
    cam.x += ix * sp; cam.y += iy * sp;
  }
}

function updateNpc(o, dt) {
  const p = world.player;
  const dx = p.x - o.x, dy = p.y - o.y, d = Math.hypot(dx, dy) || 1;
  const talking = dialog && dialog.o === o;
  o._moving = false;
  const face = () => { o._dir = { x: dx / d, y: dy / d }; };
  if (talking) { face(); return; }
  if (o._goto) { npcWalkTo(o, dt); return; }   // Block „Gehe zu Punkt“
  if (d < 75) { face(); return; }
  if (!o.wander) { if (d < 140) face(); return; }

  o._t = (o._t || 0) - dt;
  if (!o._path && o._t <= 0) {
    if (Math.random() < 0.4) o._t = 1 + Math.random() * 2.5;
    else {
      const pt = pickWanderTarget(o);
      const path = pt && findPath(o, pt.x, pt.y, T * 0.4, (x, y) => npcWalkable(o, x, y));
      if (path && path.length) { o._path = path; o._t = 3 + path.length * 1.3; o._stuck = 0; }
      else o._t = 0.8;
    }
  }
  if (o._path) {
    if (o._t <= 0) { o._path = null; o._t = 1; return; }
    const r = npcStep(o, o._path, dt);
    if (r === 'done') { o._path = null; o._t = 1 + Math.random() * 2.5; }
    else if (r === 'stuck') { o._path = null; o._t = 1; }
  } else if (d < 140) face();
}
// einen Schritt den Wegpunkten entlang: 'done' (am Ende), 'stuck' (seit 1 s blockiert) oder null (unterwegs)
function npcStep(o, path, dt) {
  const wp = path[0];
  if (!wp) return 'done';
  const ex = wp.x - o.x, ey = wp.y - o.y, el = Math.hypot(ex, ey);
  if (el < 2) { path.shift(); return path.length ? null : 'done'; }
  const sp = Math.min(el, 48 * dt), mx = ex / el * sp, my = ey / el * sp;
  let moved = false;
  if (!blocked(o.x + mx, o.y, 11, o)) { o.x += mx; moved = true; }
  if (!blocked(o.x, o.y + my, 11, o)) { o.y += my; moved = true; }
  if (!moved) { o._stuck = (o._stuck || 0) + dt; return o._stuck > 1 ? (o._stuck = 0, 'stuck') : null; }
  o._stuck = 0;
  o._moving = true;
  o._dir = { x: ex / el, y: ey / el };
  o._phase = (o._phase || 0) + dt * 9;
  return null;
}

// zum Punkt gehen (mit Wegfindung); fertig, wenn angekommen oder nicht mehr weiter
function npcWalkTo(o, dt) {
  const g = o._goto;
  if (!g.path) {
    const far = Math.hypot(g.x - o.x, g.y - o.y) >= 4;
    g.path = far ? findPath(o, g.x, g.y, T * 0.4, (x, y) => npcWalkable(o, x, y)) || [] : [];
    if (far && !g.path.length) g.path = [{ x: g.x, y: g.y }];   // kein Weg gefunden: direkt versuchen
  }
  if (npcStep(o, g.path, dt)) { o._goto = null; o._t = 2 + Math.random() * 2; }   // angekommen oder steckt fest
}
// Ziel zum Herumlaufen: freie Kachel im Bereich (oder rund um den Startpunkt)
function pickWanderTarget(o) {
  const g = findRegion(o.region);
  for (let k = 0; k < 14; k++) {
    let pt;
    if (g) pt = randomPointIn(g);
    else { const a = Math.random() * Math.PI * 2, r = 30 + Math.random() * 90; pt = { x: o.hx + Math.cos(a) * r, y: o.hy + Math.sin(a) * r }; }
    const x = (Math.floor(pt.x / T) + 0.5) * T, y = (Math.floor(pt.y / T) + 0.5) * T;
    if (x > 0 && y > 0 && x < map.w * T && y < map.h * T && npcWalkable(o, x, y)) return { x, y };
  }
  return null;
}
// begehbar für Personen: keine Kollision und nicht hinter/in einem Haus
function npcWalkable(o, x, y) {
  if (blocked(x, y, 12, o, true)) return false;
  for (const h of map.objects) {
    if (h.type !== 'house') continue;
    const b = boundsOf(h);
    if (x > b.x - 6 && x < b.x + b.w + 6 && y > b.y && y < h.y + 8) return false;
  }
  return true;
}

/* ------------------------------------------------------------ Render */
function screenToWorld(sx, sy) {
  return { x: cam.x + (sx - W / 2) / cam.zoom, y: cam.y + (sy - H / 2) / cam.zoom };
}

let TP = TILES;   // Bodenfarben (im Schnee: TILES_SNOW aus snow.js)
function drawGround(tx0, ty0, tx1, ty1) {
  TP = typeof snowy === 'function' && snowy() ? TILES_SNOW : TILES;
  const winter = TP !== TILES;
  ctx.fillStyle = TP[0].fill;
  ctx.fillRect(0, 0, map.w * T, map.h * T);
  ctx.fillStyle = winter ? 'rgba(170,195,220,0.16)' : 'rgba(255,255,255,0.05)';
  ctx.beginPath();
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    if (tileAt(tx, ty) === 0 && hash2(tx * 3, ty * 7) > 0.86) { ctx.moveTo(tx * T + 44, ty * T + 24); ctx.ellipse(tx * T + 24, ty * T + 24, 20, 12, 0, 0, Math.PI * 2); }
  }
  ctx.fill();
  ctx.strokeStyle = winter ? 'rgba(150,175,200,0.35)' : '#78ae5a'; ctx.lineWidth = 2; ctx.lineCap = 'round';   // Grasbüschel (im Schnee: kleine Schneewellen)
  ctx.beginPath();
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    if (tileAt(tx, ty) === 0 && hash2(tx, ty) < 0.4) {
      const px = tx * T + 6 + hash2(tx + 99, ty) * 30, py = ty * T + 12 + hash2(tx, ty + 99) * 28;
      ctx.moveTo(px, py); ctx.lineTo(px - 2, py - 6);
      ctx.moveTo(px + 4, py); ctx.lineTo(px + 5, py - 8);
      ctx.moveTo(px + 8, py); ctx.lineTo(px + 10, py - 5);
    }
  }
  ctx.stroke();

  for (const t of TILE_DRAW_ORDER) drawTerrain(t, tx0, ty0, tx1, ty1);
  blendSoftEdges(tx0, ty0, tx1, ty1);
  drawShoreCorners(tx0, ty0, tx1, ty1);
  drawDiagonalJoins(tx0, ty0, tx1, ty1);

  // Holzdielen
  ctx.fillStyle = 'rgba(90,60,30,0.16)';
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    if (tileAt(tx, ty) !== 5) continue;
    for (let k = 0; k < 4; k++) {
      const yy = ty * T + k * 12;
      ctx.fillRect(tx * T, yy + 11, T, 1.2);
      ctx.fillRect(tx * T + ((k * 19 + tx * 31 + ty * 7) % 44) + 2, yy, 1.2, 12);
    }
  }

  // Wasser-Glitzern
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    if (tileAt(tx, ty) !== 3) continue;
    const h = hash2(tx + 7, ty + 3);
    if (h < 0.5) continue;
    const ox = Math.sin(time * 1.3 + h * 20) * 4;
    const px = tx * T + 10 + h * 20 + ox, py = ty * T + 14 + hash2(tx, ty + 5) * 22;
    ctx.moveTo(px, py); ctx.lineTo(px + 9, py);
  }
  ctx.stroke();

  drawWalls(tx0, ty0, tx1, ty1);

  // Fussmatte am Raumausgang
  if (map.kind === 'room') {
    const ex = map.exit * T, ey = (map.h - 1) * T;
    rrect(ctx, ex + 6, ey + 10, T - 12, 22, 4, '#a8443a');
    rrect(ctx, ex + 10, ey + 14, T - 20, 14, 3, '#c9614f');
    const g = ctx.createLinearGradient(0, ey + 24, 0, ey + T);
    g.addColorStop(0, 'rgba(20,15,10,0)'); g.addColorStop(1, 'rgba(20,15,10,0.6)');
    ctx.fillStyle = g; ctx.fillRect(ex, ey + 24, T, T - 24);
  }
}

function drawTerrain(t, tx0, ty0, tx1, ty1) {
  const def = TP[t], R = 14, I = 4, S = T + 0.6;
  // Wände gelten als "gleich", damit Böden bündig an Mauern anschliessen
  // Strand: Wasser hat zum Sand hin keinen Rand; Sand zeigt zum Wasser seinen Rand
  const same = (x, y) => { const v = tileAt(x, y); return v === -1 || v === t || v === WALL || softPair(t, v) || (t === 3 && v === 2); };
  // Ecke abrunden? Sand: nicht, wenn auf einer Seite Wasser und auf der anderen etwas anderes ist (sonst Gras-Lücke)
  const rc = (a, b, va, vb) => !a && !b && (t !== 2 || (va === 3) === (vb === 3));
  const cells = [];
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    if (tileAt(tx, ty) !== t) continue;
    const u = same(tx, ty - 1), d = same(tx, ty + 1), l = same(tx - 1, ty), r = same(tx + 1, ty);
    const vu = tileAt(tx, ty - 1), vd = tileAt(tx, ty + 1), vl = tileAt(tx - 1, ty), vr = tileAt(tx + 1, ty);
    cells.push([tx, ty, u, d, l, r, [rc(u, l, vu, vl), rc(u, r, vu, vr), rc(d, r, vd, vr), rc(d, l, vd, vl)]]);
  }
  if (!cells.length) return;
  // Rand
  ctx.fillStyle = def.edge; ctx.beginPath();
  for (const [tx, ty, , , , , c] of cells) ctx.roundRect(tx * T, ty * T, S, S, c.map(k => k ? R : 0));
  ctx.fill();
  // Innenfläche
  ctx.fillStyle = def.fill; ctx.beginPath();
  const Ri = R - I;
  for (const [tx, ty, u, d, l, r, c] of cells) {
    const x = tx * T + (l ? 0 : I), y = ty * T + (u ? 0 : I);
    const w = S - (l ? 0 : I) - (r ? 0 : I), h = S - (u ? 0 : I) - (d ? 0 : I);
    ctx.roundRect(x, y, w, h, c.map(k => k ? Ri : 0));
  }
  ctx.fill();
  // Innenecken: Rand dort schliessen, wo nur die Diagonale fremd ist (sonst entsteht eine Lücke)
  if (def.edge === def.fill) return;
  ctx.fillStyle = def.edge; ctx.beginPath();
  for (const [tx, ty, u, d, l, r] of cells) {
    const X = tx * T, Y = ty * T;
    if (u && l && !same(tx - 1, ty - 1)) innerCorner(X, Y, 1, 1, I);
    if (u && r && !same(tx + 1, ty - 1)) innerCorner(X + S, Y, -1, 1, I);
    if (d && r && !same(tx + 1, ty + 1)) innerCorner(X + S, Y + S, -1, -1, I);
    if (d && l && !same(tx - 1, ty + 1)) innerCorner(X, Y + S, 1, -1, I);
  }
  ctx.fill();
}
// kurzer Farbverlauf an der Grenze zweier Beläge (z. B. Weg → Pflaster).
// Der Verlauf spart die Randstreifen zum Gras aus; dort gehen die Randfarben ineinander über,
// damit die Kanten an Ecken sauber zusammenlaufen.
function blendSoftEdges(tx0, ty0, tx1, ty1) {
  const B = 7, I = 4;
  const sameAs = (t, x, y) => { const v = tileAt(x, y); return v === -1 || v === t || v === WALL || softPair(t, v); };
  const grad = (x0, y0, x1, y1, c0, c1, horiz) => {
    if (x1 <= x0 || y1 <= y0) return;
    const g = horiz ? ctx.createLinearGradient(x0, 0, x1, 0) : ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, c0); g.addColorStop(1, c1);
    ctx.fillStyle = g; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  };
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const a = tileAt(tx, ty);
    if (!SOFT.has(a)) continue;
    // senkrechte Grenze zum rechten Nachbarn
    const r = tileAt(tx + 1, ty);
    if (r !== a && softPair(a, r)) {
      const x = (tx + 1) * T, top = ty * T, bot = (ty + 1) * T + 0.6;   // +0.6 = Kachel-Überlappung wie in drawTerrain
      const tb = !sameAs(a, tx, ty - 1) || !sameAs(r, tx + 1, ty - 1);
      const bb = !sameAs(a, tx, ty + 1) || !sameAs(r, tx + 1, ty + 1);
      grad(x - B, top + (tb ? I : 0), x + B, bot - (bb ? I : 0), TP[a].fill, TP[r].fill, true);
      if (tb) grad(x - I, top, x + I, top + I, TP[a].edge, TP[r].edge, true);
      if (bb) grad(x - I, bot - I, x + I, bot, TP[a].edge, TP[r].edge, true);
    }
    // waagrechte Grenze zum unteren Nachbarn
    const d = tileAt(tx, ty + 1);
    if (d !== a && softPair(a, d)) {
      const y = (ty + 1) * T, left = tx * T, right = (tx + 1) * T + 0.6;
      const lb = !sameAs(a, tx - 1, ty) || !sameAs(d, tx - 1, ty + 1);
      const rb = !sameAs(a, tx + 1, ty) || !sameAs(d, tx + 1, ty + 1);
      grad(left + (lb ? I : 0), y - B, right - (rb ? I : 0), y + B, TP[a].fill, TP[d].fill, false);
      if (lb) grad(left, y - I, left + I, y + I, TP[a].edge, TP[d].edge, false);
      if (rb) grad(right - I, y - I, right, y + I, TP[a].edge, TP[d].edge, false);
    }
  }
  // Ecken: wo 3 Kacheln gleich sind und 1 anders, fehlt zwischen den beiden Verläufen ein Viertel → runder Verlauf
  const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  for (let ty = ty0; ty <= ty1 + 1; ty++) for (let tx = tx0; tx <= tx1 + 1; tx++) {
    const q = [tileAt(tx - 1, ty - 1), tileAt(tx, ty - 1), tileAt(tx - 1, ty), tileAt(tx, ty)];
    const odd = [0, 1, 2, 3].filter(i => q.filter(v => v === q[i]).length === 1);
    if (odd.length !== 1) continue;
    const o = odd[0], m = q[3 - o];
    if (q.some((v, i) => i !== o && v !== m) || !softPair(q[o], m)) continue;
    const ca = hex(TP[q[o]].fill), cb = hex(TP[m].fill);
    const mid = ca.map((v, i) => Math.round((v + cb[i]) / 2));
    const X = tx * T, Y = ty * T, sx = (3 - o) % 2 ? 1 : -1, sy = 3 - o >= 2 ? 1 : -1;
    const g = ctx.createRadialGradient(X, Y, 0, X, Y, B);
    g.addColorStop(0, `rgb(${mid})`); g.addColorStop(1, `rgb(${cb})`);
    ctx.fillStyle = g; ctx.fillRect(sx > 0 ? X : X - B, sy > 0 ? Y : Y - B, B, B);
    // im Viertel der einzelnen Kachel überlappen sich beide Verläufe → diagonal teilen
    const ox = -sx, oy = -sy, fa = TP[q[o]].fill, fm = TP[m].fill;
    const tri = (pts, x0, y0, x1, y1) => {
      const lg = ctx.createLinearGradient(x0, y0, x1, y1);
      lg.addColorStop(0, fa); lg.addColorStop(1, fm);
      ctx.fillStyle = lg; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
      ctx.closePath(); ctx.fill();
    };
    const e = 1;   // 1 px Überlappung gegen Kantenglättungs-Linien (Farbe dort identisch)
    const Be = B + e;
    tri([X - ox * e, Y - oy * e, X - ox * e, Y + oy * Be, X + ox * Be, Y + oy * Be], X + ox * B, 0, X - ox * B, 0);
    tri([X - ox * e, Y - oy * e, X + ox * Be, Y - oy * e, X + ox * Be, Y + oy * Be], 0, Y + oy * B, 0, Y - oy * B);
  }
}
// Sandecke zwischen zwei Wasserseiten: die Aussparung der Rundung mit Wasser füllen (nach den Wasserkacheln,
// genau in die Form der Aussparung – sonst sähe man dort Gras)
function drawShoreCorners(tx0, ty0, tx1, ty1) {
  const R = 14, S = T + 0.6, W = 3;
  ctx.fillStyle = TP[W].fill; ctx.beginPath();
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    if (tileAt(tx, ty) !== 2) continue;
    const u = tileAt(tx, ty - 1) === W, d = tileAt(tx, ty + 1) === W, l = tileAt(tx - 1, ty) === W, r = tileAt(tx + 1, ty) === W;
    // Ecke (cx,cy), Richtung ins Kachelinnere (sx,sy)
    for (const [ok, cx, cy, sx, sy] of [[u && l, tx * T, ty * T, 1, 1], [u && r, tx * T + S, ty * T, -1, 1],
      [d && r, tx * T + S, ty * T + S, -1, -1], [d && l, tx * T, ty * T + S, 1, -1]]) {
      if (!ok) continue;
      const ax = cx + sx * R, ay = cy + sy * R;   // Mittelpunkt der Rundung
      ctx.moveTo(cx - sx, cy - sy); ctx.lineTo(ax, cy - sy); ctx.lineTo(ax, cy);
      const a0 = Math.atan2(cy - ay, 0), a1 = Math.atan2(0, cx - ax);
      ctx.arc(ax, ay, R, a0, a1, (sx * sy) > 0);
      ctx.lineTo(cx - sx, ay); ctx.closePath();
    }
  }
  ctx.fill();
}
// Zwei gleiche Beläge, die sich nur über Eck berühren: mit einer weich gerundeten „Taille“ verbinden
function drawDiagonalJoins(tx0, ty0, tx1, ty1) {
  const F = 20, I = 4;
  const join = t => t === 1 || t === 2 || t === 4;   // Weg, Sand, Pflaster
  for (let ty = ty0; ty <= ty1 + 1; ty++) for (let tx = tx0; tx <= tx1 + 1; tx++) {
    const tl = tileAt(tx - 1, ty - 1), tr = tileAt(tx, ty - 1), bl = tileAt(tx - 1, ty), br = tileAt(tx, ty);
    let t, a, b, s;   // s = +1: Belag oben rechts + unten links; −1: oben links + unten rechts
    if (tr === bl && join(tr) && tl !== tr && br !== tr) { t = tr; a = tl; b = br; s = 1; }
    else if (tl === br && join(tl) && tr !== tl && bl !== tl) { t = tl; a = tr; b = bl; s = -1; }
    else continue;
    if ([a, b].some(v => v < 0 || v === WALL || softPair(t, v))) continue;
    const X = tx * T, Y = ty * T;
    // fremde Viertel: Kreismittelpunkte in den beiden fremden Ecken der Box. Kacheln ragen 0.6 nach rechts/unten,
    // darum liegt ein Mittelpunkt auf der +Seite um 0.6 weiter, damit der Ring bündig an die Randstreifen passt.
    const G = F + I, h = Math.PI / 2, sh = 0.6;
    const quads = (s > 0 ? [[-1, -1, a], [1, 1, b]] : [[1, -1, a], [-1, 1, b]]).map(([qx, qy, v]) => {
      const cx = X + qx * F + (qx > 0 ? sh : 0), cy = Y + qy * F + (qy > 0 ? sh : 0);
      const a0 = qx > 0 ? (qy > 0 ? Math.PI : h) : (qy > 0 ? 3 * h : 0);   // Viertel zeigt zur Ecke hin
      return [cx, cy, a0, v === 3 ? F + sh : F];   // Wasser liegt 0.6 über dem Sandrand → Ring innen gleich dünner
    });
    // Belag: Box minus die beiden Kreisviertel (evenodd, keine Clip-Kanten)
    ctx.fillStyle = TP[t].fill; ctx.beginPath();
    ctx.rect(X - F, Y - F, 2 * F + sh, 2 * F + sh);
    for (const [cx, cy, a0] of quads) { ctx.moveTo(cx, cy); ctx.arc(cx, cy, G, a0, a0 + h); ctx.closePath(); }
    ctx.fill('evenodd');
    // Randring je Viertel (innen bleibt, was schon da ist: Wasser, Gras …)
    ctx.fillStyle = TP[t].edge;
    for (const [cx, cy, a0, fi] of quads) {
      ctx.beginPath(); ctx.arc(cx, cy, G, a0, a0 + h); ctx.arc(cx, cy, fi, a0 + h, a0, true); ctx.closePath(); ctx.fill();
    }
  }
}
// Eckstück: schliesst den Rand genau dort, wo sich zwei Randstreifen treffen
function innerCorner(cx, cy, sx, sy, I) {
  ctx.rect(sx > 0 ? cx : cx - I, sy > 0 ? cy : cy - I, I, I);
}

function drawWalls(tx0, ty0, tx1, ty1) {
  const isW = (x, y) => tileAt(x, y) === WALL;
  const lower = (x, y) => isW(x, y) && !isW(x, y + 1) && tileAt(x, y + 1) !== -1;
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    if (!isW(tx, ty)) continue;
    const X = tx * T, Y = ty * T, S = T + 0.6;
    if (lower(tx, ty) || (lower(tx, ty + 1) && isW(tx, ty - 1))) {
      // Wandfläche (Tapete)
      ctx.fillStyle = '#e6d6ba'; ctx.fillRect(X, Y, S, S);
      ctx.fillStyle = 'rgba(150,110,70,0.08)'; ctx.fillRect(X + 10, Y, 3, S); ctx.fillRect(X + 34, Y, 3, S);
      if (lower(tx, ty)) { ctx.fillStyle = '#8a6a4a'; ctx.fillRect(X, Y + T - 9, S, 9); ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(X, Y + T, S, 4); }
      else { ctx.fillStyle = '#b89c78'; ctx.fillRect(X, Y, S, 5); }
    } else {
      // Mauerkrone (von oben)
      ctx.fillStyle = TILES[WALL].edge; ctx.fillRect(X, Y, S, S);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      if (!isW(tx, ty - 1)) ctx.fillRect(X, Y, S, 3);
    }
  }
}

function drawFaded(o, alpha, tint) {
  const b = boundsOf(o), m = 12, sc = cam.zoom * DPR;
  const bw = b.w + m * 2, bh = b.h + m * 2;
  const w = Math.ceil(bw * sc), h = Math.ceil(bh * sc);
  if (w <= 0 || h <= 0 || w > 4000 || h > 4000) return;
  if (tmp.width < w || tmp.height < h) { tmp.width = Math.max(tmp.width, w); tmp.height = Math.max(tmp.height, h); }
  tctx.setTransform(1, 0, 0, 1, 0, 0);
  tctx.clearRect(0, 0, w + 2, h + 2);
  tctx.setTransform(sc, 0, 0, sc, -(b.x - m) * sc, -(b.y - m) * sc);
  DEFS[o.type].draw(tctx, o);
  if (tint) {
    tctx.globalCompositeOperation = 'source-atop';
    tctx.fillStyle = tint;
    tctx.fillRect(b.x - m, b.y - m, bw, bh);
    tctx.globalCompositeOperation = 'source-over';
  }
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(tmp, 0, 0, w, h, b.x - m, b.y - m, w / sc, h / sc);
  ctx.restore();
}

// Namensschild; items = [{ n, item }] werden als „Zahl + Symbol“ angehängt
// Name ohne Schild, halb durchsichtig (für Personen in der Ferne)
function farName(text, x, y, alpha) {
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.font = '700 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,253,247,0.85)'; ctx.strokeText(text, x, y);
  ctx.fillStyle = '#33402c'; ctx.fillText(text, x, y);
  ctx.restore();
}
function label(text, x, y, bg = 'rgba(255,253,247,0.9)', fg = '#33402c', items) {
  ctx.font = '700 11px system-ui, sans-serif';
  const IC = 14, parts = (items || []).map(it => ({ ...it, t: ' · ' + it.n + ' ', w: 0 }));
  for (const p of parts) p.w = ctx.measureText(p.t).width + IC;
  const tw = ctx.measureText(text).width, w = tw + parts.reduce((a, p) => a + p.w, 0) + 12;
  rrect(ctx, x - w / 2, y - 9, w, 18, 9, bg);
  ctx.fillStyle = fg; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  let cx = x - w / 2 + 6;
  ctx.fillText(text, cx, y + 0.5); cx += tw;
  for (const p of parts) {
    ctx.fillStyle = fg; ctx.fillText(p.t, cx, y + 0.5);
    cx += p.w - IC;
    drawItem(ctx, p.item, cx + IC / 2, y + 1, 0.5);
    cx += IC;
  }
  ctx.textAlign = 'center';
}
const isFlat = o => (DEFS[o.type].flat ? 0 : 1);

function render() {
  const mw = screenToWorld(mouse.x, mouse.y);
  mouse.wx = mw.x; mouse.wy = mw.y;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = map.kind === 'room' ? '#2a2320' : '#4e7a3c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const z = cam.zoom;
  ctx.setTransform(DPR * z, 0, 0, DPR * z, DPR * (W / 2 - cam.x * z), DPR * (H / 2 - cam.y * z));
  const v0 = screenToWorld(0, 0), v1 = screenToWorld(W, H);
  const tx0 = Math.max(0, Math.floor(v0.x / T) - 1), ty0 = Math.max(0, Math.floor(v0.y / T) - 1);
  const tx1 = Math.min(map.w - 1, Math.floor(v1.x / T) + 1), ty1 = Math.min(map.h - 1, Math.floor(v1.y / T) + 1);

  drawGround(tx0, ty0, tx1, ty1);
  if (mode === 'play') { drawCrops(); drawDrops(); }

  if (mode === 'edit') {
    ctx.strokeStyle = 'rgba(0,0,0,0.07)'; ctx.lineWidth = 1 / z;
    ctx.beginPath();
    for (let x = tx0; x <= tx1 + 1; x++) { ctx.moveTo(x * T, ty0 * T); ctx.lineTo(x * T, (ty1 + 1) * T); }
    for (let y = ty0; y <= ty1 + 1; y++) { ctx.moveTo(tx0 * T, y * T); ctx.lineTo((tx1 + 1) * T, y * T); }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3 / z;
    ctx.strokeRect(0, 0, map.w * T, map.h * T);
  }

  const p = world.player, pHere = playerHere();
  const list = [];
  for (const o of map.objects) {
    if (isTaken(o)) continue;            // im Spiel eingesammelt
    const b = boundsOf(o);
    if (b.x > v1.x + 20 || b.x + b.w < v0.x - 20 || b.y > v1.y + 20 || b.y + b.h < v0.y - 20) continue;
    list.push(o);
  }
  if (pHere) list.push(p);
  list.sort((a, b) => isFlat(a) - isFlat(b) || a.y - b.y || a.x - b.x);

  const px = p.x, py = p.y - 22;
  for (const o of list) {
    let alpha = 1;
    if (pHere && o !== p && o.y > p.y && isFlat(o) && o.type !== 'flowers') {
      const b = boundsOf(o);
      if (px > b.x && px < b.x + b.w && py > b.y && py < b.y + b.h) alpha = 0.5;
    }
    if (drag && drag.kind === 'move' && drag.obj === o) alpha = Math.min(alpha, 0.75);
    if (alpha < 1) drawFaded(o, alpha);
    else DEFS[o.type].draw(ctx, o);
  }

  if (typeof drawSky === 'function') drawSky();   // Vögel und Wolken mit Schatten
  if (typeof drawSnowfall === 'function') drawSnowfall();   // Schneefall
  if (mode === 'play') drawNight(list);          // Tag / Nacht (Namen und Hinweise bleiben gut lesbar)
  if (mode === 'play') { drawQuestMarkers(list); drawQuestTargets(list); }   // unter den Namen: das Schild deckt das Zeichen zu, wenn man näher kommt
  // Namen / Sprechblasen-Hinweis
  for (const o of list) {
    if (!MOBILE.has(o.type) && !(mode === 'edit' && o.type === 'player')) continue;
    const ly = o.y - (o.type === 'robot' ? 72 : o.type === 'animal' ? specOf(o).h + 10 : 52 * charScale(o) + 12);
    if (o.type === 'animal' && animalInfoVisible(o)) { drawAnimalInfo(o); continue; }
    if (mode === 'edit') {
      const isP = o.type === 'player';
      label(isP ? 'Du' : (o.name || 'Person'), o.x, ly, isP ? '#3f6b35' : undefined, isP ? '#fff' : undefined);
    } else {
      const d = Math.hypot(p.x - o.x, p.y - o.y);
      if (o.type === 'robot' && o._say) drawSpeech(o.x, o.y - 104, o._say.text);
      if (o.type === 'npc' && o._say && !(dialog && dialog.o === o)) drawSpeech(o.x, o.y - 52 * charScale(o) - 6, o._say.text, 0.65);   // nebenbei gesagt, durchsichtig
      // Personen weiter weg: Name leicht über dem Kopf – kommt man näher, verschwindet er
      if (o.type === 'npc' && o.name && !o._say && !dialog) {
        const a = clamp((d - 110) / 70, 0, 1) * 0.6;
        if (a > 0.01) farName(o.name, o.x, ly + 4, a);
      }
      if (d < 150 && o.type === 'robot') {   // Namen von Personen/Tieren nur im Gesprächsfenster
        ctx.globalAlpha = clamp((150 - d) / 40, 0, 1);
        const en = o.type === 'robot' ? ` · ⚡${robotEnergy(o)}` : '';
        label((o.name || 'Person') + (o.type === 'robot' && o._gen ? ' ▶' : '') + en, o.x, ly, undefined, undefined, o.type === 'robot' ? robotCarryParts(o) : null);
        ctx.globalAlpha = 1;
      }
    }
  }

  // Taste "E" über dem Ziel – dezent, mit kleinem Symbol (was passiert / was man bekommt)
  // beim Arbeiten (E gehalten) bleibt derselbe Hinweis stehen – der Strich zeigt den Fortschritt
  const workHint = work && interact && HOLD_KINDS.has(interact.kind) && (work.target ? interact.o === work.target : true);
  if (work) work.hinted = !!workHint;
  if (mode === 'play' && interact && !dialog && (!work || workHint)) {
    const a = interactAnchor(interact);
    if (interact.kind === 'place') drawFaded(interact.po, 0.55);   // Vorschau zum Aufstellen
    if (interact.kind === 'robot') drawRobotHint(a.x, a.y + Math.sin(time * 4) * 1, interact.o, ePress ? ePress.t : 0);
    else if (interact.kind === 'radio') drawRadioHint(a.x, a.y + Math.sin(time * 4) * 1, interact.o, ePress ? ePress.t : 0);
    else if (interact.kind === 'animal') drawHoldHint(a.x, a.y + Math.sin(time * 4) * 1, animalShortIcon(interact.o), 'ℹ', ePress ? ePress.t : 0);
    else if (workHint) { const g = Math.min(1, (work.age || 0) / 0.8); drawKeyHint(a.x, a.y + Math.sin(time * 4) * 1, interactIcon(interact), true, Math.max(0.001, work.t / work.dur), g * g * (3 - 2 * g)); }
    else drawKeyHint(a.x, a.y + Math.sin(time * 4) * 1, interactIcon(interact), HOLD_KINDS.has(interact.kind), HOLD_KINDS.has(interact.kind) ? interactProg(interact) : 0);
  }
  if (mode === 'play' && areaEdit) drawRobotAreas(areaEdit.r, true);
  else if (mode === 'play' && interact && interact.kind === 'robot' && !dialog) drawRobotAreas(interact.o, false);
  if (mode === 'play') { drawPuffs(); drawRadioFx(list); drawEmojis(list); drawRobotIcons(list); drawFishingLine(); drawFloaters(); drawWorkBar(); }

  if (mode === 'edit') renderEditOverlay(z);
}

const INVALID_TINT = 'rgba(229,72,77,0.6)';
function renderEditOverlay(z) {
  drawRegions(z);
  const outline = (o, col) => {
    const b = boundsOf(o);
    ctx.setLineDash([6 / z, 4 / z]);
    ctx.lineWidth = 2 / z; ctx.strokeStyle = col;
    ctx.strokeRect(b.x - 3, b.y - 3, b.w + 6, b.h + 6);
    ctx.setLineDash([]);
  };
  if (hover && hover !== selected && (tool === 'select' || tool === 'erase')) outline(hover, tool === 'erase' ? '#e5484d' : 'rgba(255,255,255,0.8)');
  if (selected) {
    const bad = drag && drag.kind === 'move' && drag.obj === selected && drag.invalid;
    if (bad) drawFaded(selected, 0.85, INVALID_TINT);
    outline(selected, bad ? '#e5484d' : '#ffffff');
  }

  if (!mouse.inside || drag && (drag.kind === 'pan' || drag.kind === 'move')) return;
  const tdef = TOOLS.find(t => t.id === tool);
  if (tdef && tdef.tile !== undefined) {
    const tx = Math.floor(mouse.wx / T), ty = Math.floor(mouse.wy / T), r = keys.ShiftLeft || keys.ShiftRight ? 1 : 0;
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 / z;
    ctx.fillRect((tx - r) * T, (ty - r) * T, T * (2 * r + 1), T * (2 * r + 1));
    ctx.strokeRect((tx - r) * T, (ty - r) * T, T * (2 * r + 1), T * (2 * r + 1));
  } else if (DEFS[tool]) {
    const pos = placePos(tool, mouse.wx, mouse.wy, editRot);
    const ghost = makeGhost(tool, pos.x, pos.y);
    const ok = inWorld(pos.x, pos.y) && canPlace(ghost);
    drawFaded(ghost, ok ? 0.55 : 0.75, ok ? null : INVALID_TINT);
    if (!ok) {
      const cl = shapeOf(ghost);
      ctx.strokeStyle = '#e5484d'; ctx.lineWidth = 2 / z;
      ctx.beginPath();
      if (!cl) ctx.ellipse(pos.x, pos.y - 8, 22, 12, 0, 0, Math.PI * 2);
      else if (cl.c) ctx.ellipse(cl.c[0], cl.c[1], cl.c[2] + 3, (cl.c[2] + 3) * 0.6, 0, 0, Math.PI * 2);
      else ctx.rect(cl.r[0], cl.r[1], cl.r[2], cl.r[3]);
      ctx.stroke();
    }
  }
}
const ghostCache = {};
function makeGhost(type, x, y) {
  let g = ghostCache[type];
  if (!g) { g = ghostCache[type] = { ...makeObj(type, 0, 0), id: -1, v: 0.5 }; nextId--; }
  g.x = x; g.y = y; g.rot = editRot;
  return g;
}

/* ------------------------------------------------------------ Editor */
function placePos(type, wx, wy, rot) {
  if (keys.ShiftLeft || keys.ShiftRight) return { x: Math.round(wx), y: Math.round(wy + 10) };
  if (type === 'fence' && rot) return { x: Math.round(wx / T) * T, y: (Math.floor(wy / T) + 0.75) * T };
  return { x: (Math.floor(wx / T) + 0.5) * T, y: (Math.floor(wy / T) + 0.75) * T };
}
function inWorld(x, y) { return x >= 0 && y >= 0 && x <= map.w * T && y <= map.h * T; }

// Kollisionsform – gilt auch für die Platzier-Prüfung (Häuser: nur die Grundfläche)
function shapeOf(o) { return o.type === 'player' ? { c: [o.x, o.y, PR] } : colliderOf(o); }
function shapesOverlap(a, b) {
  const E = 1;
  if (a.c && b.c) {
    const rr = a.c[2] + b.c[2] - E;
    return rr > 0 && (a.c[0] - b.c[0]) ** 2 + (a.c[1] - b.c[1]) ** 2 < rr * rr;
  }
  if (a.r && b.r) {
    const [ax, ay, aw, ah] = a.r, [bx, by, bw, bh] = b.r;
    return ax < bx + bw - E && ax + aw > bx + E && ay < by + bh - E && ay + ah > by + E;
  }
  const c = a.c ? a.c : b.c, r = a.r ? a.r : b.r;
  return circleRect(c[0], c[1], c[2] - E, r[0], r[1], r[2], r[3]);
}
function canPlace(o) {
  if (o.type === 'house' && map.kind === 'room') return false;
  for (const other of map.objects) {
    if (other !== o && !isTaken(other) && other.type === o.type && other.x === o.x && other.y === o.y && (other.rot || 0) === (o.rot || 0)) return false;
  }
  const s = shapeOf(o);
  if (!s) return true;
  const [x0, y0, x1, y1] = s.c ? [s.c[0] - s.c[2], s.c[1] - s.c[2], s.c[0] + s.c[2], s.c[1] + s.c[2]]
    : [s.r[0], s.r[1], s.r[0] + s.r[2], s.r[1] + s.r[3]];
  if (x0 < 0 || y0 < 0 || x1 > map.w * T || y1 > map.h * T) return false;
  for (let ty = Math.floor(y0 / T); ty <= Math.floor(y1 / T); ty++) {
    for (let tx = Math.floor(x0 / T); tx <= Math.floor(x1 / T); tx++) {
      const t = tileAt(tx, ty);
      if (t >= 0 && TILES[t].block && shapesOverlap(s, { r: [tx * T, ty * T, T, T] })) return false;
    }
  }
  const others = playerHere() ? [...map.objects, world.player] : map.objects;
  for (const other of others) {
    if (other === o) continue;
    if ((o.type === 'fence' || o.type === 'gate') && (other.type === 'fence' || other.type === 'gate')) continue;
    const os = shapeOf(other);
    if (os && shapesOverlap(s, os)) return false;
  }
  return true;
}

function hitTest(wx, wy) {
  const list = playerHere() ? [...map.objects, world.player] : [...map.objects];
  list.sort((a, b) => isFlat(b) - isFlat(a) || b.y - a.y);
  for (const o of list) {
    const b = boundsOf(o);
    if (wx >= b.x && wx <= b.x + b.w && wy >= b.y && wy <= b.y + b.h) return o;
  }
  return null;
}
function removeObj(o) {
  const i = map.objects.indexOf(o);
  if (i >= 0) map.objects.splice(i, 1);
  if (o._rt) { rt.placed = rt.placed.filter(e => e.id !== o.id); saveGameSoon(); }   // im Spiel aufgestellt
  if (o.type === 'house' && o.room) deleteRoom(o.room, o);
  if (selected === o) select(null);
  if (hover === o) hover = null;
}
function deleteRoom(id, house) {
  const r = world.maps[id];
  if (!r) return;
  for (const o of r.objects) if (o.type === 'house' && o.room) deleteRoom(o.room, o);
  delete world.maps[id];
  const p = world.player;
  if (!world.maps[p.map]) { p.map = viewId; p.x = house.x; p.y = house.y + PR + 12; }
}
function paintAt(wx, wy, t) {
  const tx = Math.floor(wx / T), ty = Math.floor(wy / T), r = keys.ShiftLeft || keys.ShiftRight ? 1 : 0;
  for (let y = ty - r; y <= ty + r; y++) for (let x = tx - r; x <= tx + r; x++) setTile(x, y, t);
}
function placeAt(wx, wy) {
  const pos = placePos(tool, wx, wy, editRot);
  if (!inWorld(pos.x, pos.y)) return null;
  const key = `${pos.x},${pos.y}`;
  if (drag && drag.kind === 'place' && drag.key === key) return null;
  const o = makeObj(tool, pos.x, pos.y, tool === 'fence' ? { rot: editRot } : {});
  radioSnap(o);   // Radio auf einen Tisch
  if (drag) drag.key = key;
  if (!canPlace(o)) { nextId--; return null; }
  map.objects.push(o);
  if (drag) drag.placed = true;
  return o;
}
function select(o) {
  selected = o;
  if (o && mode === 'edit' && typeof tutEvent === 'function') tutEvent('select', o);
  if (o) selRegion = null;
  buildPanel();
}

canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('mousedown', e => {
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  updateMouse(e);
  if (mode === 'play') {
    if (areaEdit) { if (e.button === 0) areaMouse('down', mouse.wx, mouse.wy); else if (e.button === 2) cancelAreaDraw(); return; }
    if (dialog) { if (e.button === 0 && dialog.stage !== 'choice') advanceDialog(true); }
    else if (e.button === 0 && !invOpen) {
    }
    return;
  }
  if (e.button === 1 || (e.button === 0 && keys.Space)) {
    drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y };
    e.preventDefault();
    return;
  }
  if (e.button === 2) {
    const o = hitTest(mouse.wx, mouse.wy);
    if (o && o.type !== 'player') { pushUndo(); removeObj(o); scheduleSave(); }
    return;
  }
  if (e.button !== 0) return;
  const tdef = TOOLS.find(t => t.id === tool);
  const g = (tool === 'select' || tool === 'region') && regionLabelHit(mouse.wx, mouse.wy);
  if (g) {
    // Bereich am Namensschild auswählen / verschieben
    selectRegion(g);
    pushUndo();
    drag = { kind: 'regionMove', g, sx: Math.floor(mouse.wx / T), sy: Math.floor(mouse.wy / T), o: { ...g } };
  } else if (tool === 'region') {
    const tx = clamp(Math.floor(mouse.wx / T), 0, map.w - 1), ty = clamp(Math.floor(mouse.wy / T), 0, map.h - 1);
    drag = { kind: 'region', x0: tx, y0: ty, x1: tx, y1: ty };
  } else if (tool === 'select') {
    const o = hitTest(mouse.wx, mouse.wy);
    if (o !== selected || selRegion) select(o);
    if (o) { pushUndo(); drag = { kind: 'move', obj: o, dx: o.x - mouse.wx, dy: o.y - mouse.wy, ox: o.x, oy: o.y, invalid: false }; }
  } else if (tool === 'erase') {
    pushUndo();
    drag = { kind: 'erase' };
    const o = hitTest(mouse.wx, mouse.wy);
    if (o && o.type !== 'player') removeObj(o);
  } else if (tdef && tdef.tile !== undefined) {
    pushUndo();
    drag = { kind: 'paint', tile: tdef.tile };
    paintAt(mouse.wx, mouse.wy, tdef.tile);
  } else if (DEFS[tool]) {
    pushUndo();
    drag = { kind: 'place', key: null, placed: false };
    const o = placeAt(mouse.wx, mouse.wy);
    if (o) select(o);
    else toast(tool === 'house' && map.kind === 'room' ? 'Häuser gehen nur draussen' : 'Hier ist kein Platz', 900);
    if (!DRAG_PLACE.has(tool)) { if (!o) undoStack.pop(); drag = null; }
  }
  scheduleSave();
});
function updateMouse(e) {
  mouse.x = e.clientX; mouse.y = e.clientY;
  const w = screenToWorld(mouse.x, mouse.y);
  mouse.wx = w.x; mouse.wy = w.y;
}
canvas.addEventListener('mousemove', e => {
  mouse.inside = true;
  updateMouse(e);
  if (mode !== 'edit') { if (areaEdit) areaMouse('move', mouse.wx, mouse.wy); return; }
  if (!drag) { hover = hitTest(mouse.wx, mouse.wy); return; }
  if (drag.kind === 'pan') {
    cam.x = drag.cx - (e.clientX - drag.sx) / cam.zoom;
    cam.y = drag.cy - (e.clientY - drag.sy) / cam.zoom;
  } else if (drag.kind === 'move') {
    const o = drag.obj;
    let nx = mouse.wx + drag.dx, ny = mouse.wy + drag.dy;
    if (o.type !== 'player' && !(keys.ShiftLeft || keys.ShiftRight)) {
      const pos = placePos(o.type, nx, ny - T * 0.25 + 1, o.rot);
      nx = pos.x; ny = pos.y;
    }
    o.x = clamp(nx, 0, map.w * T); o.y = clamp(ny, 0, map.h * T);
    radioSnap(o);
    if (MOBILE.has(o.type)) { o.hx = o.x; o.hy = o.y; }
    drag.invalid = !canPlace(o);
  } else if (drag.kind === 'region') {
    drag.x1 = clamp(Math.floor(mouse.wx / T), 0, map.w - 1); drag.y1 = clamp(Math.floor(mouse.wy / T), 0, map.h - 1);
  } else if (drag.kind === 'regionMove') {
    const g = drag.g, o = drag.o;
    const dx = clamp(Math.floor(mouse.wx / T) - drag.sx, -o.x0, map.w - 1 - o.x1), dy = clamp(Math.floor(mouse.wy / T) - drag.sy, -o.y0, map.h - 1 - o.y1);
    g.x0 = o.x0 + dx; g.x1 = o.x1 + dx; g.y0 = o.y0 + dy; g.y1 = o.y1 + dy;
  } else if (drag.kind === 'paint') {
    paintAt(mouse.wx, mouse.wy, drag.tile); scheduleSave();
  } else if (drag.kind === 'erase') {
    const o = hitTest(mouse.wx, mouse.wy);
    if (o && o.type !== 'player') { removeObj(o); scheduleSave(); }
  } else if (drag.kind === 'place') {
    if (placeAt(mouse.wx, mouse.wy)) scheduleSave();
  }
});
canvas.addEventListener('mouseleave', () => { mouse.inside = false; hover = null; });
addEventListener('mouseup', () => {
  if (areaEdit && areaEdit.drag && mode === 'play') { areaMouse('up', mouse.wx, mouse.wy); return; }
  if (drag && drag.kind === 'move') {
    const o = drag.obj;
    if (drag.invalid && (o.x !== drag.ox || o.y !== drag.oy)) {
      o.x = drag.ox; o.y = drag.oy;
      if (MOBILE.has(o.type)) { o.hx = o.x; o.hy = o.y; }
      toast('Hier ist kein Platz', 800);
    }
    if (o.x === drag.ox && o.y === drag.oy) undoStack.pop();
    else scheduleSave();
    if (o._rt) { const e = rt.placed.find(e => e.id === o.id); if (e) { e.x = o.x; e.y = o.y; saveGameSoon(); } }
  } else if (drag && drag.kind === 'place' && !drag.placed) {
    undoStack.pop();
  } else if (drag && drag.kind === 'region') {
    pushUndo();
    const g = makeRegion(drag.x0, drag.y0, drag.x1, drag.y1);
    drag = null;
    selectRegion(g);
    scheduleSave();
  } else if (drag && drag.kind === 'regionMove') {
    if (drag.g.x0 === drag.o.x0 && drag.g.y0 === drag.o.y0) undoStack.pop(); else scheduleSave();
  }
  drag = null;
});
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  if (mode === 'play' && !areaEdit) return;   // beim Spielen kein Zoom
  const before = screenToWorld(e.clientX, e.clientY);
  cam.zoom = clamp(cam.zoom * Math.exp(-e.deltaY * 0.0015), 0.35, 2.6);
  if (mode === 'edit' || areaEdit) {
    const after = screenToWorld(e.clientX, e.clientY);
    cam.x += before.x - after.x; cam.y += before.y - after.y;
  }
}, { passive: false });

/* ------------------------------------------------------------ Tastatur */
// Enter (auch Ziffernblock) funktioniert überall wie E
const keyCode = e => (e.code === 'Enter' || e.code === 'NumpadEnter' ? 'KeyE' : e.code);
addEventListener('keydown', e => {
  const code = keyCode(e);   // Enter = E
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    if (e.key === 'Escape') e.target.blur();
    return;
  }
  if (trimClose) {   // Zuschneiden offen: Esc schliesst, Leertaste spielt ab / stoppt
    if (e.key === 'Escape') trimClose();
    else if (e.code === 'Space' && !e.repeat) { e.preventDefault(); if (trimSpace) trimSpace(); }
    return;
  }
  if (talkOpen()) return;                                              // Gesprächs-Editor hat eigene Tasten
  if (typeof spriteOpen === 'function' && spriteOpen()) return;       // Figuren-Editor hat eigene Tasten
  if (progOpen()) {   // Programm-Editor offen
    if (e.key === 'Escape') closeProgram();
    if ((e.metaKey || e.ctrlKey) && code === 'KeyZ') { e.preventDefault(); undoProg(); }
    return;
  }
  if (menuOpen) {
    const card = document.querySelector('.menu-card');
    if (e.key === 'Escape' && card && card.dataset.page !== 'main') { e.preventDefault(); menuPage('main'); return; }   // Unterseite: zurück
    const nav = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[code];
    if (nav && typeof menuNav === 'function') { e.preventDefault(); menuNav(nav[0], nav[1]); return; }   // Pfeile: Knöpfe wählen
    if (e.key === 'Escape' || code === 'KeyP') { e.preventDefault(); closeMenu(); if (code === 'KeyP' && modOn('edit')) setMode(mode === 'play' ? 'edit' : 'play'); } return;
  }
  if (code === 'Tab' && areaEdit) { e.preventDefault(); return; }
  if (code === 'Tab') { e.preventDefault(); if (mode === 'play' && !dialog && !e.repeat && modOn('inv')) toggleInventory(); return; }   // Tab: Inventar
  if (code === 'KeyP' && !e.repeat && !e.metaKey && !e.ctrlKey) { if (modOn('edit')) setMode(mode === 'play' ? 'edit' : 'play'); return; }   // P: Spielen ↔ Bearbeiten
  if ((e.metaKey || e.ctrlKey) && code === 'KeyZ') { e.preventDefault(); if (mode === 'edit') undo(); return; }
  if (e.metaKey || e.ctrlKey) return;
  keys[code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) e.preventDefault();
  if (areaEdit) { if (code === 'Escape') cancelAreaDraw(); return; }   // Bereich zeichnen: nur Kamera

  if (mode === 'play') {
    if (dialog && dialog.stage === 'choice') {
      const n = dialog.choices.length;
      if (code === 'KeyW' || code === 'ArrowUp') { dialog.sel = (dialog.sel + n - 1) % n; renderChoices(); }
      if (code === 'KeyS' || code === 'ArrowDown') { dialog.sel = (dialog.sel + 1) % n; renderChoices(); }
      const idx = '123456789'.indexOf(e.key);
      if (idx >= 0 && idx < n) choose(idx);
    }
    else if (dialog && (dialog.stage === 'quest' || dialog.stage === 'trade')) {
      const idx = '123456789'.indexOf(e.key);
      if (idx >= 0) questKey(idx);
      const step = { ArrowUp: -1, ArrowLeft: -1, KeyW: -1, KeyA: -1, ArrowDown: 1, ArrowRight: 1, KeyS: 1, KeyD: 1 }[code];
      if (step) qSelMove(step);   // Pfeile / Kontroller: Angebot bzw. Gegenstand wählen, Enter = nehmen
    }
    else if (!dialog && modOn('inv')) {
      const idx = '12345678'.indexOf(e.key);
      if (idx >= 0) selectHot(idx);
    }
    if (code === 'KeyE' && !e.repeat) {
      if (dialog) advanceDialog();
      else if (invOpen && openChestObj) closeInventory();   // Truhe mit E wieder schliessen
      else if (!invOpen && interact && (interact.kind === 'robot' || interact.kind === 'animal' || interact.kind === 'radio')) ePress = { o: interact.o, t: 0 };   // kurz oder lang?
      else if (!invOpen) doInteract();
    }
    else if ((code === 'Space' || code === 'Enter') && dialog && !e.repeat) {   // gehalten: nicht wiederholen (Quest: halten = abgeben)
      if (dialog.stage === 'trade' && dialog.chars >= (dialog.lines[0] || '').length) tradeContinue();   // Leertaste = fertig, auch wenn etwas gewählt ist
      else advanceDialog();
    }
    if (code === 'KeyF' && !e.repeat && !dialog && !invOpen && modOn('inv')) useHand();
    if (code === 'KeyQ' && !e.repeat && !dialog && !invOpen && modOn('inv')) dropHand(e.shiftKey);
    if (code === 'KeyL' && !e.repeat && !dialog && !invOpen) questLogToggle();   // Quest-Tracker ein-/ausklappen
    if (code === 'KeyT' && !e.repeat && !dialog && !invOpen && typeof tutActive === 'function' && tutActive()) { if (tutState().open) tutClose(); else tutOpen(); }   // Tutorial ein-/ausklappen
    if (code === 'Escape') {
      if (dialog && dialog.qSel != null && (dialog.stage === 'quest' || dialog.stage === 'trade')) { dialog.qSel = null; qSelApply(); }   // erst Auswahl aufheben
      else if (dialog) closeDialog(); else if (invOpen) closeInventory(); else openMenu();
    }
  } else {
    if ((code === 'Delete' || code === 'Backspace') && selRegion) {
      pushUndo(); deleteRegion(selRegion); buildPanel(); scheduleSave();
    } else if ((code === 'Delete' || code === 'Backspace') && selected && selected.type !== 'player') {
      pushUndo(); removeObj(selected); scheduleSave();
    }
    if (code === 'Escape') {   // erst Auswahl aufheben, dann Pausenmenü
      if (selRegion || selected || tool !== 'select') { selRegion = null; select(null); setTool('select'); }
      else openMenu();
    }
    if (code === 'KeyR') rotate();
    const idx = '123456789'.indexOf(e.key);
    const items = TOOLS.filter(t => t.cat === cat && (t.id !== 'robot' || modOn('robo')));
    if (idx >= 0 && items[idx]) setTool(items[idx].id);
  }
  if (mode === 'edit' && e.key === '+') cam.zoom = clamp(cam.zoom * 1.15, 0.35, 2.6);   // Zoom nur im Editor
  if (mode === 'edit' && e.key === '-') cam.zoom = clamp(cam.zoom / 1.15, 0.35, 2.6);
});
addEventListener('keyup', e => {
  const code = keyCode(e);
  keys[code] = false;
  if (code === 'KeyE' && ePress) {   // kurz gedrückt
    const o = ePress.o; ePress = null;
    if (o.type === 'robot') openProgram(o); else if (o.type === 'radio') radioToggle(o); else animalShort(o);
  }
});
let ePress = null;   // E wird beim Roboter gehalten
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

function rotate() {
  // mit dem Pfeil: ausgewählten Zaun drehen · mit Platzier-Werkzeug: die Vorschau (Ghost) drehen
  if (tool === 'select' && selected && selected.type === 'fence') {
    pushUndo();
    selected.rot = selected.rot ? 0 : 1;
    scheduleSave();
  } else {
    editRot = editRot ? 0 : 1;
    toast(editRot ? 'Zaun: senkrecht' : 'Zaun: waagrecht', 700);
  }
}

/* ------------------------------------------------------------ Palette */
const CATS = [
  { id: 'boden', label: 'Boden', icon: 't1' },
  { id: 'natur', label: 'Natur', icon: 'tree' },
  { id: 'bauten', label: 'Gebäude', icon: 'house' },
  { id: 'moebel', label: 'Möbel', icon: 'table' },
  { id: 'sammeln', label: 'Sammeln', icon: 'berrybush' },
  { id: 'tiere', label: 'Tiere', icon: 'cow' },
  { id: 'figuren', label: 'Figuren', icon: 'woman' },
];
let palOpen = true;   // Objekt-Spalte rechts neben den Kategorien sichtbar
const TOOLS = [
  { id: 'select', label: 'Auswahl', cat: null },
  { id: 'erase', label: 'Radierer', cat: null },
  ...TILES.map((t, i) => ({ id: 't' + i, label: t.name, cat: 'boden', tile: i })),
  ...['tree', 'pine', 'bush', 'rock', 'flowers'].map(id => ({ id, cat: 'natur' })),
  ...['house', 'fence', 'gate', 'well', 'lamp', 'sign', 'workbench'].map(id => ({ id, cat: 'bauten' })),
  ...['table', 'chair', 'bed', 'shelf', 'counter', 'barrel', 'chest', 'fireplace', 'rug', 'plant', 'anvil', 'painting', 'strauss', 'radio', 'clock', 'calendar'].map(id => ({ id, cat: 'moebel' })),
  ...['log', 'pebbles', 'berrybush', 'turnip', 'mushroom', 'hay', 'item'].map(id => ({ id, cat: 'sammeln' })),
  ...['cow', 'donkey', 'rabbit', 'cat'].map(id => ({ id, cat: 'tiere' })),
  { id: 'npc', label: 'Mann', cat: 'figuren' },
  { id: 'woman', cat: 'figuren' },
  { id: 'girl', cat: 'figuren' },
  { id: 'boy', cat: 'figuren' },
  { id: 'robot', cat: 'figuren' },
  { id: 'region', label: 'Bereich', cat: 'figuren' },
];
const toolLabel = t => t.label || DEFS[t.id].label;

function makeIcon(t, S = 40) {
  const cv = document.createElement('canvas');
  cv.width = S * 2; cv.height = S * 2; cv.style.width = S + 'px'; cv.style.height = S + 'px';
  const c = cv.getContext('2d');
  c.scale(2, 2);
  const k = S / 40;
  c.scale(k, k);
  if (t.tile === WALL) {
    rrect(c, 6, 6, 28, 28, 6, '#e6d6ba');
    rrect(c, 6, 6, 28, 10, [6, 6, 0, 0], TILES[WALL].edge);
    c.fillStyle = '#8a6a4a'; c.fillRect(6, 28, 28, 6);
  } else if (t.tile !== undefined) {
    rrect(c, 6, 6, 28, 28, 8, TILES[t.tile].edge);
    rrect(c, 9, 9, 22, 22, 6, TILES[t.tile].fill);
  } else if (t.id === 'select') {
    poly(c, [13, 8, 13, 30, 19, 24, 23, 33, 27, 31, 23, 22, 31, 22], '#33402c');
  } else if (t.id === 'region') {
    c.fillStyle = 'rgba(91,141,217,0.18)'; c.fillRect(7, 9, 26, 22);
    c.setLineDash([4, 3]); c.strokeStyle = '#5b8dd9'; c.lineWidth = 2; c.strokeRect(7, 9, 26, 22); c.setLineDash([]);
    rrect(c, 9, 11, 14, 6, 3, '#5b8dd9');
  } else if (t.id === 'erase') {
    c.translate(20, 20); c.rotate(-0.6);
    rrect(c, -13, -7, 26, 14, 3, '#f08a9a');
    rrect(c, -13, -7, 9, 14, [3, 0, 0, 3], '#8e9bb0');
  } else {
    const o = { ...makeObj(t.id, 0, 0, t.id === 'npc' ? { color: '#d9534f', hair: '#6b4423', skin: SKINS[0] } : {}), v: t.id === 'house' ? 0.1 : 0.5 };
    nextId--;
    const b = DEFS[t.id].bounds(o);
    const sc = Math.min(34 / b.w, 34 / b.h, 1.3);
    c.translate(20, 20); c.scale(sc, sc); c.translate(-(b.x + b.w / 2), -(b.y + b.h / 2));
    DEFS[t.id].draw(c, o);
  }
  return cv;
}

const elPalette = $('palette');
function toolButton(t, iconSize) {
  const b = document.createElement('button');
  b.className = 'tool'; b.dataset.tool = t.id;
  b.title = toolLabel(t);
  b.appendChild(makeIcon(t, iconSize));
  b.appendChild(document.createTextNode(toolLabel(t)));
  b.addEventListener('click', () => setTool(t.id));
  return b;
}
function buildPalette() {
  elPalette.innerHTML = '';
  // linke Spalte: Werkzeuge + Kategorien untereinander
  const col = el('div', { class: 'card pal-col' });
  for (const t of TOOLS.filter(t => !t.cat)) col.append(toolButton(t, 26));
  col.firstChild.title = 'Auswahl (Esc)';
  col.append(el('div', { class: 'pal-sep' }));
  for (const c of CATS) {
    const b = el('button', {
      class: 'catbtn' + (c.id === cat && palOpen ? ' active' : ''), title: c.label,
      onclick: () => { if (cat === c.id) palOpen = !palOpen; else { cat = c.id; palOpen = true; } buildPalette(); },
    });
    b.append(makeIcon(TOOLS.find(t => t.id === c.icon), 24), el('span', { text: c.label }));
    col.append(b);
  }
  // Figur aus einer Datei importieren (Export im Fenster der Person)
  const imp = el('button', { class: 'catbtn', title: 'Figur aus Datei importieren', onclick: pickFigurFile });
  imp.innerHTML = '<svg class="caticon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11"/><path d="M7.5 10.5 12 15l4.5-4.5"/><path d="M5 19h14"/></svg>';
  imp.append(el('span', { text: 'Importieren' }));
  col.append(imp);
  // eigene Kachel "Welt" unterhalb: Einstellungen, Audio, Variablen
  const WORLD_ENTRIES = [
    ['welt-set', 'Einstellungen', '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>'],
    ['welt-music', 'Audio', '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>'],
    ['welt-vars', 'Variablen', '<path d="M7 4C4 4 5 11 2.5 12 5 13 4 20 7 20M17 4c3 0 2 7 4.5 8-2.5 1-1.5 8-4.5 8"/><path d="M9.5 9l5 6M14.5 9l-5 6"/>'],
  ];
  const wcol = el('div', { class: 'card pal-col' }, el('div', { class: 'pal-head', text: 'Welt' }));
  for (const [id, label, svg] of WORLD_ENTRIES) {
    const b = el('button', {
      class: 'catbtn' + (cat === id && palOpen ? ' active' : ''), title: label,
      onclick: () => { if (cat === id) palOpen = !palOpen; else { cat = id; palOpen = true; } buildPalette(); },
    });
    b.innerHTML = `<svg class="caticon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${svg}</svg>`;
    b.append(el('span', { text: label }));
    wcol.append(b);
  }
  elPalette.append(el('div', { class: 'pal-stack' }, col, wcol));
  if (palOpen && cat.startsWith('welt')) {
    const part = cat === 'welt-music' ? 'music' : cat === 'welt-vars' ? 'vars' : 'set';
    const title = { music: 'Welt · Audio', vars: 'Welt · Variablen', set: 'Welt · Einstellungen' }[part];
    elPalette.append(el('div', { class: 'card pal-items wide' }, el('div', { class: 'pal-title', text: title }), part === 'vars' ? worldVarsPanel() : worldSettingsPanel(part)));
    markTool();
    return;
  }
  // rechte Spalte: Objekte der gewählten Kategorie
  if (palOpen) {
    const items = el('div', { class: 'card pal-items' }, el('div', { class: 'pal-title', text: CATS.find(c => c.id === cat).label }));
    const grid = el('div', { class: 'grid' });
    TOOLS.filter(t => t.cat === cat && (t.id !== 'robot' || modOn('robo'))).forEach((t, i) => {
      const b = toolButton(t, 40);
      if (i < 9) b.title += ` (${i + 1})`;
      grid.append(b);
    });
    items.append(grid);
    elPalette.append(items);
  }
  markTool();
}
// Welteinstellungen: Spielfigur, Musik, Geräusche
// Weltvariablen im Spiel über der Schnellzugriffsleiste (mit eigenem Anzeigenamen)
let varHudText = null, varHudPrev = null;
function updateVarHud() {
  const h = world.globalHud || {}, box = $('varHud');
  if (!box) return;
  const items = Object.keys(h).map(n => [n, h[n] || n, getVar(null, n)]);
  const key = JSON.stringify(items);
  if (key === varHudText) return;
  varHudText = key;
  // Änderungen: grosses +1 / −1 oben in der Mitte
  const prev = varHudPrev || {};
  varHudPrev = {};
  for (const [n, , v] of items) varHudPrev[n] = v;
  box.innerHTML = '';
  for (const [n, label, v] of items) {
    const it = el('div', { class: 'vh-item' }, el('span', { class: 'vh-lbl', text: label }), el('b', { text: String(v) }));
    box.append(it);
    const d = Number(v) - Number(prev[n]);
    if (n in prev && isFinite(d) && d !== 0 && mode === 'play') {
      it.classList.add(d > 0 ? 'vh-up' : 'vh-down');
      const pop = el('div', { class: 'vh-pop ' + (d > 0 ? 'up' : 'down') }, el('b', { text: (d > 0 ? '+' : '−') + Math.abs(d) }), el('span', { text: label }));
      document.body.append(pop);
      setTimeout(() => pop.remove(), 1900);
      if (typeof sfx === 'function') sfx(d > 0 ? 'up' : 'down');
    }
  }
  box.classList.toggle('empty', !items.length);
}
// Weltvariablen ($name): gelten für alle Personen und Roboter, mit Startwert
function worldVarsPanel() {
  world.globals = world.globals || []; world.globalVals = world.globalVals || {}; world.globalHud = world.globalHud || {};
  const box = el('div', { class: 'settings' });
  const draw = () => {
    box.innerHTML = '';
    box.append(el('p', { class: 'hint', text: 'Weltvariablen gelten für alle Personen und Roboter. In Gesprächen schreibst du sie mit $ davor, z. B. $gold.' }));
    const names = globalVars();
    if (!names.length) box.append(el('p', { class: 'hint', text: 'Noch keine Weltvariablen.' }));
    for (const n of names) {
      const i = el('input', { type: 'text', class: 'code', value: world.globalVals[n] ?? '0', title: 'Startwert' });
      bindInput(i, x => { world.globalVals[n] = x; delete rt.global[n]; scheduleSave(); });
      const shown = n in world.globalHud;
      const lbl = el('input', { type: 'text', value: world.globalHud[n] || '', placeholder: 'Anzeigename', title: 'So heisst die Variable im Spiel über der Schnellzugriffsleiste' });
      bindInput(lbl, x => { world.globalHud[n] = x; scheduleSave(); });
      box.append(el('div', { class: 'wvar' },
        el('span', { class: 'code', text: n }), el('span', { text: '=' }), i,
        el('button', { class: 'mini x', text: '✕', title: 'Variable löschen (wird sie noch in Gesprächen benutzt, erscheint sie wieder)', onclick: () => {
          pushUndo(); world.globals = world.globals.filter(g => g !== n); delete world.globalVals[n]; delete world.globalHud[n]; delete rt.global[n]; scheduleSave(); draw();
        } })),
        el('div', { class: 'wvar-hud' + (shown ? ' on' : '') },
          el('label', { class: 'check', title: 'Im Spiel über der Schnellzugriffsleiste anzeigen' },
            el('input', { type: 'checkbox', checked: shown, onchange: e => {
              pushUndo();
              if (e.target.checked) world.globalHud[n] = world.globalHud[n] || n.slice(1).replace(/^./, c => c.toUpperCase());
              else delete world.globalHud[n];
              scheduleSave(); draw();
            } }), 'im Spiel zeigen'),
          shown ? lbl : null));
    }
    box.append(el('button', { class: 'add', text: '+ Weltvariable', onclick: () => {
      const raw = prompt('Name der Weltvariable (z. B. gold):');
      if (!raw) return;
      let n = raw.trim().toLowerCase().replace(/\s+/g, '_').replace(/[^\wäöüß]/g, '');
      if (!n) return;
      n = '$' + n.replace(/^\$+/, '');
      pushUndo();
      if (!world.globals.includes(n)) world.globals.push(n);
      if (!(n in world.globalVals)) world.globalVals[n] = '0';
      scheduleSave(); draw();
    } }));
  };
  draw();
  return box;
}
function worldSettingsPanel(part) {
  const s = settings(), p = world.player;
  const sw = (label, key, pal) => el('div', { class: 'f' }, label, el('div', { class: 'swatches' }, pal.map(c => el('button', {
    class: 'sw' + (p[key] === c ? ' active' : ''), style: `background:${c}`, title: c,
    onclick: () => { pushUndo(); p[key] = c; scheduleSave(); buildPalette(); },
  }))));
  const slider = (label, key) => {
    const r = el('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(s[key]) });
    r.addEventListener('input', () => { s[key] = +r.value; applyVolumes(); scheduleSave(); });
    return el('label', { class: 'f' }, label, r);
  };
  const check = (label, key) => el('label', { class: 'check' },
    el('input', { type: 'checkbox', checked: s[key], onchange: e => { s[key] = e.target.checked; scheduleSave(); } }), label);
  if (part === 'music') return el('div', { class: 'settings' },
    el('p', { class: 'hint', text: 'Musik: Stelle ein Radio auf (Möbel → Radio).' }),
    el('div', { class: 'set-title', text: 'Geräusche' }),
    slider('Lautstärke Geräusche', 'sfxVol'),
    el('button', { class: 'btn solid', text: '▶ Probe anhören', style: 'width:100%;margin-bottom:8px', onclick: () => { unlockAudio(); sfx('pickup'); setTimeout(() => sfx('hit'), 350); setTimeout(() => sfx('craft'), 700); } }),
    check('Schritte hörbar', 'steps'),
    check('Sprech-Geräusch (bei Text ohne Aufnahme)', 'talkBlips'),
    el('div', { class: 'set-title', text: 'Sprachaufnahmen' }),
    slider('Lautstärke Sprachaufnahmen', 'voiceVol'));
  const nameIn = textIn(world.name, v => { world.name = v; gameTitleUpdate(); }, { ph: 'z. B. Meine Welt' });
  return el('div', { class: 'settings' },
    el('div', { class: 'set-title', text: 'Spiel' }),
    el('label', { class: 'f' }, 'Name des Spiels', nameIn),
    el('p', { class: 'hint', text: 'Steht im Dateinamen beim Export: ' + exportFileName() }),
    el('div', { class: 'set-title', text: 'Tag und Nacht' }),
    el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: s.dayNight !== false, onchange: e => { pushUndo(); s.dayNight = e.target.checked; scheduleSave(); } }), 'Tag und Nacht'),
    el('button', { class: 'btn solid', style: 'width:100%;margin-bottom:8px', text: (rt && nightLevel() >= 0.5 ? '☾ Jetzt Nacht' : '☀ Jetzt Tag') + ' – wechseln', title: 'Im Spiel: mit E bei einer Standuhr (Möbel)', onclick: () => { daySwitchNow(); buildPalette(); } }),
    el('div', { class: 'set-title', text: 'Winter' }),
    el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: !!s.snow, onchange: e => { pushUndo(); s.snow = e.target.checked; if (rt) { delete rt.winter; saveGameSoon(); } scheduleSave(); } }), 'Winter (Schnee)'),
    el('div', { class: 'set-title', text: 'Tutorial' }),
    el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: !!s.tutorial, onchange: e => { pushUndo(); s.tutorial = e.target.checked; scheduleSave(); buildPalette(); } }), 'Tutorial aktiv (Anleitungs-Quests zum Start)'),
    s.tutorial ? el('p', { class: 'hint', text: 'Stand: ' + (typeof tutStatus === 'function' ? tutStatus() : '') }) : null,
    el('button', { class: 'btn solid', text: '↺ Tutorial neu starten', style: 'width:100%;margin-bottom:8px', title: 'Tutorial von vorne beginnen (und einschalten)', onclick: () => {
      pushUndo(); s.tutorial = true; if (rt) { delete rt.tut; saveGameSoon(); } scheduleSave(); buildPalette(); toast('Tutorial beginnt von vorne', 1200);
    } }),
    el('div', { class: 'set-title', text: 'Spielfigur' }),
    spriteRow(p, () => buildPalette()),
    getSprite(p.sprite) ? null : el('div', { class: 'figs' }, Object.entries(BODY).map(([k, b]) => {
      const btn = el('button', { class: 'fig' + ((p.body || 'mann') === k ? ' active' : ''), onclick: () => { pushUndo(); p.body = k; scheduleSave(); buildPalette(); } });
      btn.append(charIcon({ ...p, body: k }, 40, 46), el('span', { text: b.label }));
      return btn;
    })),
    getSprite(p.sprite) ? null : [sw('Kleidung', 'color', ['#3f6fd9', ...CLOTHES]), sw('Haare', 'hair', HAIRS), sw('Haut', 'skin', SKINS)],
  );
}
function markTool() { for (const b of elPalette.querySelectorAll('.tool')) b.classList.toggle('active', b.dataset.tool === tool); }
function setTool(id) {
  tool = id;
  const t = TOOLS.find(x => x.id === id);
  if (t && t.cat && (t.cat !== cat || !palOpen)) { cat = t.cat; palOpen = true; buildPalette(); }
  markTool();
}

/* ------------------------------------------------------------ Panel */
const panel = $('panel');
const TYPE_TITLES = { npc: 'Person', sign: 'Schild', player: 'Spielfigur (Startpunkt)' };

// Einheitliche, schlichte Linien-Symbole für Menüknöpfe
const ICONS = {
  play: '<path d="M8 5.5v13l10-6.5z" fill="currentColor" stroke="none"/>',
  pen: '<path d="M4 20l1-5L15.5 4.5l4 4L9 19z"/>',
  save: '<path d="M5 4h11l3 3v13H5z"/><path d="M9 4v5h6V4"/><path d="M8 20v-6h8v6"/>',
  load: '<path d="M3 19V6h6l2 2h10v11z"/>',
  export: '<path d="M12 4v11"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/>',
  import: '<path d="M12 15V4"/><path d="M7 9l5-5 5 5"/><path d="M5 20h14"/>',
  share: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v6H4V6h6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  star: '<path d="M12 4l2.5 5.2 5.5.7-4 3.9 1 5.6-5-2.7-5 2.7 1-5.6-4-3.9 5.5-.7z"/>',
  prefs: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
};
function ico(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ico');
  s.innerHTML = ICONS[name] || '';
  return s;
}
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const k in attrs) {
    const v = attrs[k];
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'value') e.value = v;
    else if (k === 'checked') e.checked = !!v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
  return e;
}
// Eingabe mit Rückgängig (ein Schritt pro Fokus) & Autosave
function bindInput(e, apply, validate) {
  const check = () => {
    if (!validate) return;
    const err = validate(e.value);
    e.classList.toggle('invalid', !!err);
    e.title = err || '';
  };
  e.addEventListener('input', () => {
    if (!e._u) { pushUndo(); e._u = true; }
    apply(e.value); check(); scheduleSave();
  });
  e.addEventListener('blur', () => { e._u = false; });
  check();
  return e;
}
const textIn = (value, apply, opts = {}) => bindInput(el('input', { type: 'text', value: value || '', placeholder: opts.ph || '', class: opts.cls || '' }), apply, opts.validate);
const areaIn = (lines, apply, rows = 3, ph = '') => bindInput(el('textarea', { rows, placeholder: ph, value: (lines || []).join('\n') }), v => apply(v.split('\n')));
const field = (label, input, small) => el('label', { class: 'f' }, label, small ? el('small', { text: ' ' + small }) : null, input);
const checkIn = (label, checked, apply) => el('label', { class: 'check' },
  el('input', { type: 'checkbox', checked, onchange: e => { pushUndo(); apply(e.target.checked); scheduleSave(); } }), label);
const miniBtn = (text, title, onclick, cls = '') => el('button', { class: 'mini ' + cls, text, title, onclick });
// unbekannte Gegenstände (#name) melden
const unknownItem = v => {
  try { for (const t of tokenize(v)) if (t.t === 'id' && t.v[0] === '#' && !itemKey(t.v.slice(1))) return `Unbekannter Gegenstand ${t.v} – bekannt: ${Object.keys(ITEMS).map(k => '#' + k).join(', ')}`; }
  catch (e) { /* Syntaxfehler meldet compile */ }
  return '';
};
const validCond = v => { if (!String(v).trim()) return ''; try { compileExpr(v); return unknownItem(v); } catch (e) { return e.message; } };
const validEffect = v => { try { compileEffects(v); return unknownItem(v); } catch (e) { return e.message; } };
function structural(fn) { return () => { pushUndo(); fn(); scheduleSave(); buildPanel(true); }; }

function buildPanel(keepScroll) {
  const s = selected;
  const scroll = (panel.querySelector('.pmain') || panel).scrollTop;
  panel.innerHTML = '';
  if (mode === 'edit' && selRegion) { panel.classList.remove('hidden'); regionPanel(selRegion); if (keepScroll) panel.scrollTop = scroll; return; }
  if (!s || mode !== 'edit') { panel.classList.add('hidden'); return; }
  panel.classList.remove('hidden');
  panel.classList.remove('wide');
  let P = panel, side = null;
  if (s.type === 'npc' || s.type === 'robot') {
    // Inhalt links, Kategorien rechts untereinander
    P = el('div', { class: 'pmain' });
    side = el('div', { class: 'pside' });
    panel.classList.add('wide');
    panel.append(el('div', { class: 'pwrap' }, P, side));
  }
  const title = s.type === 'npc' ? `${BODY[s.body].label}: ${s.name || 'Person'}` : s.type === 'animal' ? `${specOf(s).label}: ${s.name}` : s.type === 'robot' ? `Roboter: ${s.name || 'Robo'}` : (TYPE_TITLES[s.type] || DEFS[s.type].label);
  P.append(el('h3', { text: title }));

  if (s.type === 'npc') {
    if (panelTab.npc === 'talk' || panelTab.npc === 'vars') panelTab.npc = 'look';
    const tab = panelTab.npc;
    side.append(tabsBar('npc', [['look', 'Aussehen'], ['behave', 'Verhalten'], ['talk', 'Gespräche']]));   // Variablen: im Gesprächs-Editor
    if (tab === 'look') P.append(lookEditor(s));
    if (tab === 'behave') P.append(
      field('Bewegung', moveSelect(s)),
      el('p', { class: 'hint', text: 'Bereiche zeichnest du links unter Figuren → Bereich. Personen weichen Objekten aus und laufen nie hinter Häuser.' }),
      checkIn('Quest-Marker anzeigen, falls ein Quest offen ist', s.questMarker, v => { s.questMarker = v; }),
      questStatusBox(s),
    );
    if (tab === 'vars') P.append(varsEditor(s));
  }
  if (s.type === 'robot') {
    const tab = panelTab.robot;
    side.append(tabsBar('robot', [['look', 'Aussehen'], ['prog', 'Programm'], ['vars', 'Variablen', s.vars.length]]));
    if (tab === 'look') P.append(
      field('Name', textIn(s.name, v => { s.name = v; })),
      colorRow('Farbe', s, 'color', ['#8fa3b8', '#c9cfd8', '#e0a03c', '#5b8dd9', '#3fa87a', '#d9534f']),
    );
    if (tab === 'prog') P.append(
      el('p', { class: 'hint', text: 'Programmiert wird im Spiel: Im Spielmodus beim Roboter E halten. Dort lädt man ihn auf, gibt ihm Gegenstände und legt seine Bereiche an.' }),
      field('Energie beim Start (0–100)', textIn(String(s.energy ?? 60), v => { s.energy = clamp(parseInt(v, 10) || 0, 0, 100); }, { ph: '60' })),
      field('Start-Bereich', regionSelect(s, '— keiner'), '– wird im Spiel sein erster eigener Bereich'),
      el('p', { class: 'hint', text: `Startprogramm: ${countBlocks(s.program)} Blöcke (wird im Spiel vom Spieler verändert).` }),
    );
    if (tab === 'vars') P.append(varsEditor(s));
  }
  if (s.type === 'animal') P.append(animalEditor(s));
  if (s.type === 'item') {
    P.append(
      field('Gegenstand', itemSelect(s.item, v => { pushUndo(); s.item = v; scheduleSave(); })),
      field('Anzahl', textIn(String(s.count), v => { s.count = Math.max(1, Math.min(99, parseInt(v, 10) || 1)); }, { ph: '1' })),
    );
  }
  if (GATHER[s.type]) {
    const y = gatherYield(s);
    P.append(el('p', { class: 'hint', text: 'Im Spiel mit E einsammeln: ' + Object.entries(y).map(([k, n]) => `${n} × ${ITEMS[k].name}`).join(', ') + (REGROW[s.type] ? ' (wächst nach)' : '') }));
  }
  if (s.type === 'chest') P.append(
    el('div', { class: 'sec-title', text: 'Inhalt beim Spielstart' }),
    questItemRows(s.items = s.items || [], () => scheduleSave()),
    el('p', { class: 'hint', text: 'Im Spiel mit E öffnen. Dort kann man Gegenstände hineinlegen und herausnehmen (gilt erst nach „Spielstand zurücksetzen“ für schon geöffnete Truhen).' }));
  if (s.type === 'workbench') P.append(el('p', { class: 'hint', text: 'Im Spiel mit E öffnen: Hier stellt man Äxte, Angeln und Blumensträusse her.' }));
  if (s.type === 'player') P.append(field('Farbe Kleidung', bindInput(el('input', { type: 'color', value: s.color }), v => { s.color = v; })));
  if (s.type === 'sign') P.append(field('Aufschrift', areaIn(s.title ? s.title.split('\n') : [], v => { const t = v.slice(0, 2).map(l => l.trim()).join('\n').trim(); s.title = t || undefined; }, 2, 'z. B. Laden'), '– steht kurz auf dem Schild (bis 2 Zeilen)'), field('Text', areaIn(s.lines, v => { s.lines = v; }, 5), '– jede Zeile ist eine Sprechblase'));
  if (s.type === 'house') P.append(houseEditor(s));
  if (s.type === 'radio') P.append(radioEditor(s));
  if (s.type === 'gate') P.append(gateEditor(s));
  if (s.type === 'counter') {
    // Besitzer: wer den Tresen anspricht, spricht mit dieser Person
    const sel = el('select', { onchange: e => { pushUndo(); s.owner = e.target.value ? +e.target.value : undefined; scheduleSave(); } },
      el('option', { value: '', text: '— niemand' }),
      map.objects.filter(o => o.type === 'npc').map(o => el('option', { value: String(o.id), text: o.name || 'Person' })));
    sel.value = s.owner != null ? String(s.owner) : '';
    P.append(field('Besitzer', sel, '– Tresen ansprechen = mit dieser Person sprechen'));
  }

  const row = el('div', { class: 'row' });
  if (s.type === 'fence') row.append(el('button', { class: 'btn solid', text: '⟳ Drehen (R)', onclick: rotate }));
  if (s.type === 'npc') row.append(el('button', { class: 'btn solid', text: 'Exportieren', title: 'Person mit Aussehen, Gesprächen, Quests und Aufnahmen als Datei speichern', onclick: () => exportFigur(s) }));
  if (s.type !== 'player') row.append(el('button', { class: 'btn solid danger', text: 'Löschen (Entf)', onclick: () => { pushUndo(); removeObj(s); scheduleSave(); } }));
  if (row.childNodes.length) P.append(row);
  if (keepScroll) P.scrollTop = scroll;
}

// Bewegung als eine Auswahl: steht still · rund um den Startpunkt · in einem Bereich
function moveSelect(o) {
  const sel = el('select', {
    onchange: e => {
      pushUndo();
      const v = e.target.value;
      o.wander = v !== 'stay';
      o.region = v === 'stay' || v === 'home' ? null : v;
      o._path = null; o._tx = null;
      if (!o.wander) { o.x = o.hx; o.y = o.hy; }
      scheduleSave();
    },
  },
    el('option', { value: 'stay', text: 'steht still' }),
    el('option', { value: 'home', text: 'läuft rund um den Startpunkt herum' }),
    regionsOf().map(g => el('option', { value: g.id, text: `läuft im Bereich „${g.name}“ herum` })));
  sel.value = !o.wander ? 'stay' : findRegion(o.region) ? o.region : 'home';
  return sel;
}
// Quests dieser Person: Zustand anzeigen und zurücksetzen
function questStatusBox(o) {
  const nodes = ((o.talk && o.talk.nodes) || []).filter(n => n.type === 'quest');
  const box = el('div', { class: 'section' }, el('div', { class: 'sec-title', text: 'Quests' }));
  if (!nodes.length) { box.append(el('p', { class: 'hint', text: 'Diese Person hat keine Quests. Quests legst du im Gesprächs-Editor an (Knoten „❗ Quest“).' })); return box; }
  for (const n of nodes) {
    const st = questState(n.id);
    const label = st === 2 ? '✔ erledigt' : st === 1 ? '● läuft' : '○ noch nicht begonnen';
    const rew = questRows(n.reward), q = questRt(n.id), taken = rew.filter(r => q && q.taken[r.item]).length;
    const got = st === 1 ? [...questRows(n.items).map(r => `${Math.min(questGot(n, r.item), qNum(r.n))}/${qNum(r.n)} ${ITEMS[r.item].name}`), ...questTasks(n).map(t => `${questTaskGot(n, t)}/${qNum(t.n)} ${questTaskText(t)}`)].join(', ')
      : st === 2 && rew.length ? (taken >= rew.length ? '🎁 Belohnung abgeholt' : `🎁 Belohnung ${taken}/${rew.length} abgeholt`) : '';
    box.append(el('div', { class: 'qs-row' },
      el('div', { class: 'qs-main' },
        el('div', { class: 'qs-name', text: questLabel(n, o) }),
        el('div', { class: 'qs-state s' + st, text: label + (got ? ' · ' + got : '') })),
      el('button', {
        class: 'btn solid', text: '↺ Zurücksetzen', disabled: !st, title: 'Quest wieder auf „noch nicht begonnen“ setzen',
        onclick: () => { questSetState(n.id, 0); buildPanel(true); toast('Quest zurückgesetzt', 900); },
      })));
  }
  box.append(el('p', { class: 'hint', text: 'Der Zustand gehört zum Spielstand. Abgegebene Sachen werden beim Zurücksetzen nicht zurückgegeben.' }));
  return box;
}
const panelTab = { npc: 'look', robot: 'look' };   // "Gespräche" öffnet direkt den Editor
const TAB_ICONS = {
  look: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>',
  behave: '<circle cx="5" cy="18" r="2"/><circle cx="19" cy="6" r="2"/><path d="M7 18c5 0 3-6 6-6s2-6 4-6"/>',
  vars: '<path d="M4 7l6 10M10 7L4 17M14 10h6M14 14h6"/>',
  talk: '<path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8 9.5h8M8 12.5h5"/>',
  prog: '<rect x="3" y="4" width="10" height="6" rx="1.5"/><rect x="7" y="14" width="14" height="6" rx="1.5"/><path d="M8 10v4"/>',
};
// senkrechte Kategorie-Leiste mit Icons (rechts im Panel)
function tabsBar(kind, tabs) {
  return el('div', { class: 'ptabs-v' }, tabs.map(([id, label, count]) => {
    const b = el('button', {
      class: 'vtab' + (panelTab[kind] === id ? ' active' : ''), title: label,
      onclick: () => { if (kind === 'npc' && id === 'talk') { openTalkEditor(selected); return; } panelTab[kind] = id; buildPanel(); },
    });
    b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${TAB_ICONS[id] || ''}</svg>`;
    b.append(el('span', { text: label }));
    if (count != null) b.append(el('i', { class: 'vcount', text: String(count) }));
    return b;
  }));
}
// kleine Vorschau einer Figur
function charIcon(o, w = 44, h = 50) {
  const cv = el('canvas');
  cv.width = w * 2; cv.height = h * 2; cv.style.width = w + 'px'; cv.style.height = h + 'px';
  // grösste Figur (Mann) ragt ~52 px über und ~4 px unter den Fusspunkt → alle gleich verkleinern, damit nichts abgeschnitten wird
  const k = Math.min(1, (h - 4) / 57);
  const c = cv.getContext('2d'); c.scale(2 * k, 2 * k);
  drawCharacter(c, { ...o, size: 1, type: 'npc', id: 0, x: w / 2 / k, y: (h - 2) / k - 4, _dir: { x: 0, y: 1 }, _moving: false });
  return cv;
}
function colorRow(label, o, key, palette) {
  const pickr = el('input', { type: 'color', value: o[key] || '#888888', title: 'Eigene Farbe' });
  bindInput(pickr, v => { o[key] = v; });
  pickr.addEventListener('change', () => buildPanel(true));
  return el('div', { class: 'f' }, label, el('div', { class: 'swatches' },
    palette.map(c => el('button', {
      class: 'sw' + (o[key] === c ? ' active' : ''), style: `background:${c}`, title: c,
      onclick: () => { pushUndo(); o[key] = c; scheduleSave(); buildPanel(true); },
    })), pickr));
}
// Grösse und Bewegung der Figur (1 = Standard)
function sizeRow(o, onChange) {
  const slider = (label, key, min, max, step) => {
    const lbl = el('b', { class: 'sz-val', text: String(o[key] ?? 1) });
    const r = el('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(o[key] ?? 1) });
    r.addEventListener('pointerdown', () => pushUndo());
    r.addEventListener('input', () => { o[key] = +r.value; lbl.textContent = String(o[key]); scheduleSave(); if (onChange) onChange(); });
    r.addEventListener('dblclick', () => { pushUndo(); o[key] = 1; r.value = '1'; lbl.textContent = '1'; scheduleSave(); if (onChange) onChange(); });
    return el('label', { class: 'f sz-row', title: 'Doppelklick = Standard (1)' }, el('span', { class: 'sz-name', text: label }), lbl, r);
  };
  return [slider('Grösse', 'size', 0.5, 1.6, 0.05), slider('Arme schwingen', 'arms', 0, 2.5, 0.1), slider('Augen (seitlich)', 'eyes', 0, 2, 0.1)];
}
function lookEditor(s) {
  return el('div', {},
    field('Name', textIn(s.name, v => { s.name = v; })),
    spriteRow(s, () => buildPanel(true)),
    getSprite(s.sprite) ? null : el('div', { class: 'f' }, 'Figur', el('div', { class: 'figs' }, Object.entries(BODY).map(([k, b]) => {
      const btn = el('button', { class: 'fig' + (s.body === k ? ' active' : ''), title: b.label, onclick: () => { pushUndo(); s.body = k; scheduleSave(); buildPanel(true); } });
      btn.append(charIcon({ ...s, body: k }), el('span', { text: b.label }));
      return btn;
    }))),
    getSprite(s.sprite) ? null : [colorRow('Kleidung', s, 'color', CLOTHES), colorRow('Haare', s, 'hair', HAIRS), colorRow('Haut', s, 'skin', SKINS)],
  );
}

function houseEditor(h) {
  const box = el('div');
  box.append(checkIn('Begehbar (Eingang durch die Tür)', h.enter, v => {
    h.enter = v;
    if (v) ensureRoom(h);
    buildPanel(true);
  }));
  if (!h.enter) return box;
  const sel = el('select', {
    onchange: e => {
      const r = world.maps[h.room];
      if (r && r.objects.length && !confirm('Raum neu einrichten? Die bisherige Einrichtung (inkl. Personen) wird ersetzt.')) { e.target.value = h.roomKind; return; }
      pushUndo();
      h.roomKind = e.target.value;
      deleteRoom(h.room, h);
      h.room = null;
      ensureRoom(h);
      scheduleSave();
    },
  }, Object.entries(ROOM_KINDS).map(([k, v]) => el('option', { value: k, text: v })));
  sel.value = h.roomKind || 'wohn';
  box.append(
    field('Raum', sel, '– Vorlage für den Innenraum'),
    el('button', { class: 'btn primary', text: 'Innenraum bearbeiten →', style: 'width:100%', onclick: () => goToRoom(h) }),
  );
  return box;
}
function goToRoom(h) {
  ensureRoom(h);
  setView(h.room);
  select(null);
  cam.x = map.w * T / 2; cam.y = map.h * T / 2;
}
function leaveRoomView() {
  const { parentId, house } = houseOfRoom(map);
  setView(parentId);
  select(house || null);
  if (house) { cam.x = house.x; cam.y = house.y - 40; }
}

function varsEditor(o) {
  const box = el('div', { class: 'section' },
    el('div', { class: 'sec-title', text: 'Variablen' }),
    el('p', { class: 'hint' }));
  box.lastChild.innerHTML = (o.type === 'robot' ? 'Startwerte dieses Roboters. <code>#holz</code> = was der Roboter dabei hat. ' : 'Startwerte dieser Person. ')
    + 'Namen mit <code>$</code> davor (z. B. <code>$gold</code>) gelten für alle gemeinsam und starten bei 0.';
  o.vars.forEach((v, i) => {
    const now = rt.npc[o.id] && v.name.trim() ? rt.npc[o.id][v.name.trim().toLowerCase()] : undefined;
    box.append(el('div', { class: 'var-row' },
      textIn(v.name, x => { v.name = x; delete rt.npc[o.id]; }, { ph: 'name', cls: 'code' }),
      el('span', { text: '=' }),
      textIn(String(v.value), x => { v.value = x; delete rt.npc[o.id]; }, { ph: '0', cls: 'code' }),
      now !== undefined && !looseEq(now, parseVal(v.value)) ? el('span', { class: 'now', text: 'jetzt ' + now }) : null,
      miniBtn('✕', 'Variable löschen', structural(() => { o.vars.splice(i, 1); delete rt.npc[o.id]; }), 'x'),
    ));
  });
  box.append(el('button', {
    class: 'add', text: '+ Variable',
    onclick: structural(() => {
      let n = 'zustand', k = 2;
      while (o.vars.some(v => v.name.toLowerCase() === n)) n = 'var' + k++;
      o.vars.push({ name: n, value: '0' });
    }),
  }));
  return box;
}

/* ------------------------------------------------------------ Kopfzeile */
function updateMapBar() {
  const bar = $('mapBar');
  if (!bar || !map) return;
  bar.innerHTML = '';
  if (map.kind === 'room') {
    bar.append(
      el('span', { class: 'where', text: '🏠 Innenraum: ' + (ROOM_KINDS[map.roomKind] || 'Raum') }),
      el('button', { class: 'btn solid', text: '← Nach draussen', onclick: leaveRoomView }),
    );
  } else bar.append(el('span', { class: 'where', text: '🌳 Aussenwelt' }));
}

$('btnPlay').addEventListener('click', () => setMode('play'));
$('btnEdit').addEventListener('click', () => setMode('edit'));
$('btnUndo').addEventListener('click', undo);
$('btnReset').addEventListener('click', () => {
  if (!confirm('Spielstand zurücksetzen? Inventar, Variablen und gesammelte Sachen werden zurückgesetzt.')) return;
  resetRuntime(); buildPanel(true); toast('Spielstand zurückgesetzt');
});
$('btnExport').addEventListener('click', async () => {
  if (world.shared) { toast('Geteilte Spiele können nicht exportiert werden', 1600); return; }
  const data = serialize();
  data.audio = await exportAudio(data);          // Sprachaufnahmen einbetten
  data.save = JSON.parse(JSON.stringify(rt));     // Spielstand (Inventar, Roboter, Felder …)
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = exportFileName().replace(/\.json$/, '_EXPORT.json');
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$('btnImport').addEventListener('click', () => $('fileInput').click());
$('fileInput').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (data.audio) await importAudio(data.audio);
    const save = data.save;
    delete data.audio; delete data.save;
    pushUndo(); load(data);
    if (save) { rt = Object.assign(freshRuntime(), save); syncPlaced(); renderInv(); saveGame(); }
    else resetRuntime();
    closeMenu(); centerCam(); scheduleSave(); toast(save ? 'Spiel geladen' : 'Welt geladen');
  }
  catch (err) { undoStack.pop(); alert('Datei konnte nicht geladen werden: ' + err.message); }
});
$('btnNew').addEventListener('click', () => {
  const name = prompt('Neue, leere Welt erstellen? (Rückgängig ist möglich.)\n\nName des Spiels:', 'Mein Spiel');
  if (name === null) return;
  pushUndo(); load({ ...emptyWorld(), name: name.trim() }); resetRuntime(); closeMenu(); setView('main'); centerCam(); scheduleSave();
});
$('btnDemo').addEventListener('click', () => {
  if (!confirm('Demo (Version ' + GAME_VERSION + ') laden? Die aktuelle Welt wird ersetzt. (Rückgängig ist möglich.)')) return;
  pushUndo(); load(demoWorld()); resetRuntime(); closeMenu(); setView('main'); centerCam(); scheduleSave();
});

const HELP = {
  play: '<b>WASD / Pfeile</b> Bewegung · <b>E / Enter</b> Aktion · <b>L</b> Quests · <b>T</b> Tutorial · <b>Esc</b> Menü',
  edit: '<b>Klick</b> platzieren · <b>Rechtsklick</b> löschen · <b>Esc</b> Auswahl-Pfeil, dann Menü · <b>WASD</b> / <b>Leertaste+Ziehen</b> Kamera · <b>Shift</b> frei platzieren / grosser Pinsel · <b>R</b> Zaun drehen · <b>1–9</b> Objekt · <b>Strg+Z</b> rückgängig · <b>P</b> Spielen',
};

/* ------------------------------------------------------------ Esc-Menü */
const DEMO_NAMES = ['Demo', 'Beispielwelt'];   // früher hiess die Demo „Beispielwelt“
// Version der geladenen Demo (klein im Menü); ältere Beispielwelten ohne Angabe
function demoInfo() {
  const v = world && world.settings && world.settings.demo;
  if (v) return (DEMO_NAMES.includes(world.name) ? '' : 'aus Demo, ') + 'Version ' + v;
  return world && DEMO_NAMES.includes(world.name) ? 'ältere Version' : '';
}
const GAME_VERSION = '0.15g';   // Zahl = Version im Verlauf, Buchstabe = Unterversion (nur im Pausenmenü)
const TEACHER_PDF = 'docs/misGame-Kommentar-Lehrpersonen.pdf';   // Pausenmenü: über der Versionsnummer
const CONTACT_MAIL = 'adrian.degonda@gmail.com';
// E-Mail als Symbol: öffnet eine neue E-Mail mit Betreff „misGame“
function mailIcon() {
  const a = el('a', { class: 'mail-ico', href: 'mailto:' + CONTACT_MAIL + '?subject=misGame', title: 'E-Mail schreiben', 'aria-label': 'E-Mail schreiben' });
  a.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 7.5l8 6 8-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
  return a;
}
// Aktualisierungsverlauf (Pausenmenü → Version anklicken), neueste zuerst
const CHANGELOG = [
  ['Geplante Features', [
    'Einbinden von komplexeren Verhaltensmustern von NPCs',
    'Gegner',
    'Neue Gebäude und Möbel',
    'Teilen von Welten',
    'Multiplayer',
  ]],
  ['0.15', [
    'Questsystem: Aufgaben-Quests (was machen, Ziel, wie oft) im Gesprächs-Editor',
    'Demo: verkettete Abschlussquests – Edelsteine sammeln, Seile tauschen, Dorfbrunnen reparieren und bauen',
  ]],
  ['0.14', [
    'Schneelandschaft (Kalender wechselt Sommer und Winter) und Schlafen im Bett',
    'Zeichnen & Scannen: eigene Figuren auf Papier zeichnen und einlesen',
    'Eigene Sprites: Vorlage drucken und gezeichnete Sprites importieren',
  ]],
  ['0.13', [
    'Radio mit eigenen Liedern (aufstellen, mitnehmen, als Weltmusik tragen)',
    'Tag-Nacht-Zyklus mit Standuhr',
    'Kommentar für Lehrpersonen (PDF zum Herunterladen)',
  ]],
  ['0.12', [
    'Tutorial hinzugefügt',
    'Überarbeitung des Spriteeditors',
  ]],
  ['0.11', [
    'Spielen mit Kontroller und auf dem iPad (Touch-Steuerung)',
    'Speichern und Laden mit 5 Speicherplätzen',
    'Handel: Kaufen und Verkaufen',
    'Optimierungen und Fehlerbehebungen',
  ]],
  ['0.10', ['Vorbereitung für Beta-Test']],
  ['0.9', [
    'Neue Gesprächsblöcke: „Wenn untätig“, „Warten“, „Zufällig“',
    'NPCs sprechen nebenbei in Sprechblasen',
    'Inventar: Fächer fixieren und Löschfeld',
    'Pausenmenü mit allen Steuerungshinweisen und Aktualisierungsverlauf',
    'Optimierungen und Fehlerbehebungen',
  ]],
  ['0.8', ['Sprite-Editor', 'Optimierungen und Fehlerbehebungen']],
  ['0.7', ['Quests, Inventar (+ Truhen) und Herstellen']],
  ['0.6', ['Felder, Tiere, Angeln']],
  ['0.5', ['Gesprächsblöcke der NPCs']],
  ['0.4', ['Erste Version der Roboter (programmierbar mit einer blockbasierten Programmierumgebung)']],
  ['0.3', ['Pausenmenü mit Export und Import']],
  ['0.2', ['Häuser können betreten werden', 'Neue Kollisionen der Möbel und Objekte']],
  ['0.1', ['Level laden können und Figur kann herumlaufen', 'Zustand im Local Storage speichern']],
];
let menuOpen = false, pauseStart = 0;
// Spielzeit in ms: echte Zeit minus alle Pausen (Nachwachsen, Wachstum … stehen im Menü still)
function gameNow() { return Date.now() - (rt.pauseMs || 0) - (menuOpen ? Date.now() - pauseStart : 0); }
const MENU_ART = `<svg class="menu-art" viewBox="0 0 760 280" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd0f2"/><stop offset="1" stop-color="#d9f1e6"/></linearGradient>
    <linearGradient id="ttl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f59a3c"/><stop offset="1" stop-color="#dc5436"/></linearGradient>
  </defs>
  <rect width="760" height="280" fill="url(#sky)"/>
  <circle cx="672" cy="50" r="30" fill="#ffe28a"/><circle cx="672" cy="50" r="44" fill="#ffe28a" opacity=".25"/>
  <g fill="#fff" opacity=".85"><ellipse cx="96" cy="50" rx="46" ry="14"/><ellipse cx="126" cy="42" rx="30" ry="14"/><ellipse cx="520" cy="34" rx="40" ry="11"/></g>
  <!-- Titel hinter den Hügeln, atmet leicht -->
  <text class="menu-breathe" x="380" y="154" text-anchor="middle" font-family="Futura, 'Century Gothic', 'Arial Rounded MT Bold', ui-rounded, sans-serif" font-size="120" font-weight="700" fill="url(#ttl)" letter-spacing="2">misGame</text>
  <path d="M0 185 Q120 135 250 178 T520 168 T760 160 V280 H0Z" fill="#9fd07a"/>
  <path d="M0 224 Q160 190 330 220 T760 206 V280 H0Z" fill="#7fbd5c"/>
  <!-- Haus links -->
  <g transform="translate(36,160)"><rect x="0" y="22" width="62" height="40" rx="3" fill="#f3e6cb"/><path d="M-8 24 L31 0 L70 24Z" fill="#c4603f"/><rect x="24" y="38" width="13" height="24" rx="6" fill="#7b5636"/><rect x="6" y="32" width="12" height="11" fill="#9fcde6"/><rect x="44" y="32" width="12" height="11" fill="#9fcde6"/></g>
  <g><rect x="140" y="176" width="9" height="34" fill="#7b5636"/><circle cx="144" cy="164" r="24" fill="#4f8a3c"/><circle cx="138" cy="158" r="16" fill="#64a34a"/></g>
  <g transform="translate(78,42)"><rect x="640" y="140" width="8" height="34" fill="#6a4a2e"/><path d="M644 92 L668 146 H620Z" fill="#3c6e47"/><path d="M644 112 L672 160 H616Z" fill="#4f8758"/></g>
  <!-- Knabe, Mädchen, Roboter -->
  <g transform="translate(402,232)"><ellipse cx="0" cy="22" rx="14" ry="4" fill="#000" opacity=".15"/><rect x="-8" y="0" width="16" height="16" rx="5" fill="#3f6fd9"/><circle cx="0" cy="-8" r="9" fill="#f2cfae"/><path d="M-9 -9 A9 9 0 0 1 9 -9Z" fill="#3b2a20"/><g class="m-look m-look-b"><g class="m-blink m-blink-b" fill="#2a2320"><ellipse cx="-3.2" cy="-5.5" rx="1.3" ry="1.6"/><ellipse cx="3.2" cy="-5.5" rx="1.3" ry="1.6"/></g></g><rect x="-6" y="14" width="5" height="9" rx="2" fill="#4a4552"/><rect x="1" y="14" width="5" height="9" rx="2" fill="#4a4552"/></g>
  <g transform="translate(500,232)"><ellipse cx="0" cy="22" rx="14" ry="4" fill="#000" opacity=".15"/><path d="M-10 -10 Q-12 6 -7 8 H7 Q12 6 10 -10Z" fill="#7a3f24"/><rect x="-4" y="14" width="3.5" height="9" rx="1.5" fill="#f2cfae"/><rect x="0.5" y="14" width="3.5" height="9" rx="1.5" fill="#f2cfae"/><path d="M-6 0 H6 L10 17 H-10Z" fill="#d9577a"/><circle cx="0" cy="-8" r="9" fill="#f2cfae"/><path d="M-9.5 -6 Q-10 -18 0 -18 Q10 -18 9.5 -6 Q4 -12 -3 -12 Q-7 -10 -9.5 -6Z" fill="#7a3f24"/><g class="m-look m-look-g"><g class="m-blink m-blink-g" fill="#2a2320"><ellipse cx="-3.2" cy="-5" rx="1.3" ry="1.6"/><ellipse cx="3.2" cy="-5" rx="1.3" ry="1.6"/></g></g></g>
  <g transform="translate(451,240)"><ellipse cx="0" cy="18" rx="12" ry="4" fill="#000" opacity=".15"/><rect x="-9" y="2" width="18" height="12" rx="4" fill="#8fa3b8"/><rect x="-8" y="-12" width="16" height="12" rx="4" fill="#a8b9cb"/><rect x="-6" y="-9" width="12" height="6" rx="3" fill="#1f2730"/><rect x="-10" y="14" width="20" height="6" rx="3" fill="#3b4250"/></g>
  <!-- Sprechblasen -->
  <g font-family="ui-rounded, 'SF Pro Rounded', system-ui, sans-serif" fill="#2f3a2a" text-anchor="middle">
    <path d="M158 186 H446 Q456 186 456 196 V200 Q456 210 446 210 H408 L402 218 L394 210 H158 Q148 210 148 200 V196 Q148 186 158 186Z" fill="#fff" opacity=".95"/>
    <text x="302" y="202.5" font-size="12.5" font-weight="700">Medienbildung, Informatik, Sprachunterricht.</text>
    <path d="M478 166 H690 Q702 166 702 178 V186 Q702 198 690 198 H518 L503 213 L506 198 H478 Q466 198 466 186 V178 Q466 166 478 166Z" fill="#fff" opacity=".95"/>
    <text x="584" y="188" font-size="15.5" font-weight="900">Erstelle deine eigene Welt!</text>
  </g>
</svg>`;
// alle Steuerungshinweise (Pausenmenü → „Steuerung“ anklicken)
const CONTROLS = [
  ['Bewegen', [['WASD / Pfeile', 'Laufen'], ['Shift', 'Rennen']]],
  ['Aktionen', [['E / Enter', 'Sprechen, öffnen, sammeln'], ['E halten', 'Arbeiten: Bäume, Steine, Ernte'], ['E lang', 'Tier-Info · Roboter starten · Radio aufnehmen'], ['F', 'Gegenstand in der Hand benutzen']]],
  ['Gespräch', [['Leertaste / E', 'Weiter'], ['1–9 / W S', 'Antwort wählen'], ['Esc', 'Gespräch beenden']]],
  ['Inventar', [['Tab', 'Öffnen / schliessen'], ['1–8', 'Schnellzugriff wählen'], ['Q / Shift+Q', 'Ablegen (einen / alle)'], ['Rechtsklick', 'Fach fixieren'], ['🗑-Feld', 'Ablegen = löschen (5 s)'], ['Shift+Klick', 'Schnell verschieben'], ['W/S · E halten', 'Rezept wählen · herstellen']]],
  ['Sonstiges', [['Esc', 'Pause (auch im Editor)'], ['P', 'Spielen / Bearbeiten'], ['L', 'Quests ein-/ausklappen'], ['T', 'Tutorial ein-/ausklappen']]],
  ['Kontroller', [['Stick / Kreuz', 'Laufen, wählen'], ['A', 'Aktion / weiter'], ['B', 'Zurück'], ['X', 'Gegenstand benutzen'], ['Y', 'Inventar'], ['LB / RB', 'Schnellzugriff wechseln'], ['RT', 'Rennen'], ['Start', 'Pause']]],
];
// Tasten als Knöpfe: oben eine, darunter drei (wie auf der Tastatur)
function capCross([u, l, d, r]) {
  const cap = t => el('kbd', { class: 'cap', text: t });
  return el('div', { class: 'cap-cross' }, el('div', {}, cap(u)), el('div', {}, cap(l), cap(d), cap(r)));
}
// Einstellungen im Pausenmenü (gelten für dieses Gerät, nicht für die Welt)
function menuPrefs() {
  const pr = prefs();
  // eine Zeile: an/aus + fein einstellen (Schieberegler)
  const rows = [];
  const line = (label, onKey, volKey) => {
    const vol = el('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(pr[volKey]), title: label + ' – Lautstärke', class: 'slot-range' });
    const fill = () => vol.style.setProperty('--v', (vol.value * 100) + '%');
    fill();
    vol.addEventListener('input', () => { pr[volKey] = +vol.value; fill(); savePrefs(); applyVolumes(); });
    const on = el('input', { type: 'checkbox', checked: pr[onKey], onchange: e => { pr[onKey] = e.target.checked; savePrefs(); applyVolumes(); updateMuteIcon(); sync(); } });
    rows.push({ onKey, vol });
    return el('div', { class: 'mp-line' }, el('label', { class: 'mp-check' }, on, label), el('label', { class: 'mp-vol' }, vol));
  };
  const sync = () => { for (const r of rows) r.vol.disabled = !pr[r.onKey] || (r.onKey !== 'sound' && !pr.sound); };
  const box = el('div', { class: 'menu-prefs' },
    line('Ton', 'sound', 'volume'),
    line('Musik', 'music', 'musicVol'),
    line('Soundeffekte', 'sfx', 'sfxVol'));
  sync();
  return box;
}
// Speicherplätze: Platz 0 = Schnellspeicher (laufend automatisch gespeichert), Plätze 1–4 eigene Stände
const SLOT_COUNT = 5, SLOT_PREFIX = 'misgame-slot-', QUICK_AT_KEY = 'misgame-quick-at';
function slotRead(i) {
  try {
    if (i === 0) {
      const w = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return w ? { name: w.name || '', at: localStorage.getItem(QUICK_AT_KEY) || '', world: w, save: JSON.parse(localStorage.getItem(GAME_KEY)) } : null;
    }
    return JSON.parse(localStorage.getItem(SLOT_PREFIX + i));
  } catch (e) { return null; }
}
function slotWrite(i) {
  clearTimeout(saveTimer);
  try {
    if (i === 0) { localStorage.setItem(STORAGE_KEY, JSON.stringify(serialize())); saveGame(); localStorage.setItem(QUICK_AT_KEY, new Date().toISOString()); }
    else localStorage.setItem(SLOT_PREFIX + i, JSON.stringify({ name: world.name || '', at: new Date().toISOString(), world: serialize(), save: rt }));
    return true;
  } catch (e) { toast('Speicher des Browsers ist voll – Speicherplatz löschen oder exportieren.', 4000); return false; }
}
function slotLoad(i) {
  const d = slotRead(i);
  if (!d || !d.world) return;
  try {
    pushUndo(); load(d.world);
    if (d.save) { rt = Object.assign(freshRuntime(), d.save); syncPlaced(); renderInv(); saveGame(); } else resetRuntime();
    closeMenu(); centerCam(); scheduleSave(); toast('Spiel geladen');
  } catch (err) { undoStack.pop(); toast('Speicherplatz konnte nicht geladen werden', 2500); }
}
function slotWhen(iso) {
  if (!iso) return '';
  const d = new Date(iso), z = n => String(n).padStart(2, '0');
  return z(d.getDate()) + '.' + z(d.getMonth() + 1) + '.' + d.getFullYear() + ', ' + z(d.getHours()) + ':' + z(d.getMinutes());
}
// Namen der Speicherplätze (Platz 1–4), separat gespeichert – auch leere Plätze können benannt werden
const SLOT_NAMES_KEY = 'misgame-slot-names';
function slotNames() { try { return JSON.parse(localStorage.getItem(SLOT_NAMES_KEY)) || {}; } catch (e) { return {}; } }
function slotLabel(i) { return i === 0 ? 'Schnellspeicher' : (slotNames()[i] || 'Platz ' + i); }
function slotSetName(i, v) {
  const n = slotNames();
  if (v) n[i] = v; else delete n[i];
  try { localStorage.setItem(SLOT_NAMES_KEY, JSON.stringify(n)); } catch (e) {}
}
function slotRename(i, nameEl, done) {
  const inp = el('input', { class: 'slot-input', value: slotNames()[i] || '', placeholder: 'Platz ' + i, maxlength: 40 });
  let fin = false;
  const commit = keep => { if (fin) return; fin = true; if (keep) slotSetName(i, inp.value.trim()); done(); };
  inp.addEventListener('click', e => e.stopPropagation());
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); commit(true); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); commit(false); }
  });
  inp.addEventListener('blur', () => commit(true));
  nameEl.replaceWith(inp);
  inp.focus(); inp.select();
}
function slotsPage(how) {
  const card = document.querySelector('.menu-card');
  if (!card) return;
  card.querySelector('.mv-slots .mv-title').textContent = how === 'save' ? 'Spiel speichern' : 'Spiel laden';
  const list = card.querySelector('.slot-list');
  list.replaceChildren();
  for (let i = 0; i < SLOT_COUNT; i++) {
    const d = slotRead(i);
    const label = slotLabel(i);
    const info = d ? (d.name || 'Ohne Namen') + (d.at ? ' · ' + slotWhen(d.at) : '') : 'leer';
    const off = how === 'load' && !d;
    const name = el('b', { text: label, class: i > 0 ? 'slot-name' : '', title: i > 0 ? 'Namen ändern' : null,
      onclick: e => { if (i > 0) { e.stopPropagation(); slotRename(i, name, () => slotsPage(how)); } } });
    const row = el('div', { class: 'sv-slot' + (d ? '' : ' empty') + (i === 0 ? ' quick' : '') },
      el('div', { class: 'slot-main' + (off ? ' off' : ''), role: 'button',
        onclick: () => {
          if (off) return;
          if (how === 'load') { slotLoad(i); return; }
          if (d && i > 0 && !confirm('„' + label + '“ überschreiben?')) return;
          if (slotWrite(i)) { sfx('up'); toast(label + ' gespeichert'); slotsPage(how); }
        } },
        name, el('span', { text: info })),
      d && i > 0 ? el('button', { class: 'slot-del', title: 'Speicherplatz löschen', text: '×',
        onclick: () => { if (confirm('„' + label + '“ löschen?')) { localStorage.removeItem(SLOT_PREFIX + i); slotSetName(i, ''); slotsPage(how); } } }) : el('span', { class: 'slot-del' }));
    list.append(row);
  }
  list.append(el('div', { class: 'slot-hint', text: 'Der Schnellspeicher wird beim Spielen laufend automatisch gesichert.' }));
  menuPage('slots');
}
// Pausenmenü: Hauptseite + Unterseiten (Alle Tasten, Einstellungen, Version) mit „Zurück“
function menuPage(name) {
  const card = document.querySelector('.menu-card');
  if (!card) return;
  card.dataset.page = name;
  card.scrollTop = 0;
}
function openMenu() {
  if (menuOpen) return;
  menuOpen = true; pauseStart = Date.now();
  stopClip();
  const back = () => el('button', { class: 'menu-back', onclick: () => menuPage('main') }, '← Zurück');
  const sub = (name, title, ...content) => el('div', { class: 'mv mv-' + name }, back(), el('div', { class: 'mv-title', text: title }), ...content);
  const link = (text, page, cls = '') => el('button', { class: 'menu-link ' + cls, onclick: () => menuPage(page) }, el('span', { text }), el('i', { text: '›' }));
  const m = el('div', { id: 'menu', onmousedown: e => { if (e.target.id === 'menu') closeMenu(); } },
    el('div', { class: 'card menu-card', 'data-page': 'main' },
      el('div', { class: 'menu-art-wrap' }),
      el('div', { class: 'menu-body' },
        el('div', { class: 'mv mv-main' },
          el('div', { class: 'menu-keys menu-caps' },
            el('div', { class: 'cap-group' },
              el('div', { class: 'cap-row' }, capCross(['↑', '←', '↓', '→'])),
              el('span', { class: 'cap-lbl', text: 'Bewegung' })),
            el('div', { class: 'cap-group' },
              el('div', { class: 'cap-row' }, el('kbd', { class: 'cap wide', text: 'Enter ↵' })),
              el('span', { class: 'cap-lbl', text: 'Aktion' }))),
          link('Alle Tasten', 'keys', 'menu-toggle'),
          world.name && world.name.trim() ? el('div', { class: 'menu-game', text: world.name.trim() }) : null,
          demoInfo() ? el('div', { class: 'menu-demo', text: demoInfo() }) : null,
          el('div', { class: 'menu-btns' },
              el('button', { class: 'btn primary', onclick: closeMenu }, ico(mode === 'play' ? 'play' : 'pen'), mode === 'play' ? 'Weiterspielen' : 'Weiter bearbeiten'),
            el('div', { class: 'menu-row' },
              el('button', { class: 'btn solid', title: 'Spielstand in einem Speicherplatz sichern', onclick: () => slotsPage('save') }, ico('save'), 'Speichern'),
              el('button', { class: 'btn solid', title: 'Spielstand aus einem Speicherplatz laden', onclick: () => slotsPage('load') }, ico('load'), 'Laden')),
            el('div', { class: 'menu-row thirds' },
              el('button', { class: 'btn solid small', disabled: !!world.shared, title: world.shared ? 'Geteilte Spiele können nicht exportiert werden' : 'Welt und Spielstand als Datei speichern (…_EXPORT.json)', onclick: () => $('btnExport').click() }, ico('export'), 'Export'),
              el('button', { class: 'btn solid small', title: 'Welt und Spielstand aus einer Datei laden', onclick: () => $('btnImport').click() }, ico('import'), 'Import'),
              el('button', { class: 'btn solid small', disabled: !!world.shared, title: world.shared ? 'Geteilte Spiele können nicht weitergeteilt werden' : 'Spiel mit ausgewählten Modulen weitergeben (…_GAME_….json)', onclick: () => menuPage('share') }, ico('share'), 'Teilen')),
            world.shared ? el('div', { class: 'menu-shared', text: 'Geteiltes Spiel – Exportieren und Weiterteilen ist nicht möglich.' }) : null,
            el('div', { class: 'menu-row' },
              el('button', { class: 'btn solid small', title: 'Leere Welt erstellen (rückgängig möglich)', onclick: () => $('btnNew').click() }, ico('plus'), 'Neue Welt'),
              el('button', { class: 'btn solid small', title: 'Demo laden (rückgängig möglich)', onclick: () => $('btnDemo').click() }, ico('star'), 'Demo')),
            el('div', { class: 'menu-demo right', text: 'Neu laden: Demo Version ' + GAME_VERSION }),
            el('button', { class: 'btn solid small mp-btn', onclick: () => menuPage('prefs') }, ico('prefs'), 'Einstellungen')),
          el('a', { class: 'menu-doc', href: TEACHER_PDF, download: 'misGame-Kommentar-Lehrpersonen.pdf', target: '_blank', title: 'Anleitung für Lehrpersonen als PDF herunterladen' }, 'Kommentar für Lehrpersonen'),
          el('div', { class: 'menu-foot' }, link('Version ' + GAME_VERSION, 'log'), link('Infos zum Spiel', 'info'))),
        sub('keys', 'Alle Tasten',
          el('div', { class: 'menu-all' }, CONTROLS.map(([title, rows]) => el('div', { class: 'mc-sec' },
            el('div', { class: 'mc-title', text: title }),
            rows.map(([k, t]) => el('div', { class: 'mc-row' }, el('kbd', { text: k }), el('span', { text: t }))))))),
        sub('prefs', 'Einstellungen', menuPrefs()),
        sub('share', 'Teilen', sharePage()),
        sub('slots', '', el('div', { class: 'slot-list' })),
        sub('info', 'Infos zum Spiel',
          el('div', { class: 'menu-info' },
            el('div', { class: 'mc-title', text: 'Entwicklung' }),
            el('p', { class: 'info-dev' }, 'Adrian Degonda', mailIcon()),
            el('p', { text: 'Sabrina Meier' }),
            el('div', { class: 'info-head', text: 'Demo' }),
            el('div', { class: 'mc-title', text: 'Musik' }),
            el('p', { text: 'Nadal (Gion Andrea Casanova, arr. Michael Cadruvi)' }),
            el('p', { text: 'Roda Mulin (Jetz singe mer eis)' }),
            el('div', { class: 'mc-title', text: 'Stimmen' }),
            el('p', { text: 'Valentina und Luisa' }))),
        sub('log', 'Version ' + GAME_VERSION,
          el('div', { class: 'menu-log' },
            CHANGELOG.map(([v, items]) => el('div', { class: 'log-sec' },
              el('div', { class: 'mc-title', text: v }),
              el('ul', {}, items.map(t => el('li', { text: t })))))),
          el('div', { class: 'log-contact' }, 'Wünsche, Hinweise, Fehler: ',
            el('a', { href: 'mailto:' + CONTACT_MAIL, text: CONTACT_MAIL }))))));
  m.querySelector('.menu-art-wrap').innerHTML = MENU_ART + '<div class="menu-sticker"><b>BETA</b><span>PHASE</span></div>';
  document.body.append(m);
}
function closeMenu() {
  if (menuOpen) { rt.pauseMs = (rt.pauseMs || 0) + (Date.now() - pauseStart); saveGameSoon(); }
  menuOpen = false;
  const m = $('menu'); if (m) m.remove();
  peekModeSeg();
}
// Spielen / Bearbeiten: kurz ganz zeigen, dann nur noch das Symbol des aktuellen Modus (beim Darüberfahren wieder alles)
let modeSegTimer = 0;
function peekModeSeg() {
  const seg = $('modeSeg');
  if (!seg) return;
  seg.classList.remove('compact');
  clearTimeout(modeSegTimer);
  modeSegTimer = setTimeout(() => seg.classList.add('compact'), 3000);
}
peekModeSeg();

// Spielname: Fenstertitel + Dateiname beim Export
// Alte Demo geladen: Hinweis oben (wegklickbar; gilt für diese Demo-Version)
function demoWarnUpdate() {
  const v = world && world.settings && world.settings.demo;
  const old = world && DEMO_NAMES.includes(world.name) && v !== GAME_VERSION && localStorage.getItem('misgame-demoWarnZu') !== String(v);
  let box = $('demoWarn');
  if (!old) { if (box) box.remove(); return; }
  if (box) return;
  box = el('div', { id: 'demoWarn' },
    el('span', { text: 'Alte Version der Demo. Im Menü kannst du die neue Demo laden.' }),
    el('button', { class: 'dw-x', title: 'Ausblenden', 'aria-label': 'Ausblenden', text: '✕', onclick: () => { localStorage.setItem('misgame-demoWarnZu', String(v)); box.remove(); } }));
  document.body.append(box);
}
function gameTitleUpdate() { document.title = (world && world.name ? world.name + ' – ' : '') + 'misGame'; }
function exportFileName() {
  const slug = String((world && world.name) || 'meine-welt').trim().toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'spiel';
  return slug + '.json';
}

let toastTimer = 0;
function toast(msg, ms = 1100) {
  const t = $('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

function setMode(m) {
  if (m === mode) return;
  if (m === 'edit' && !modOn('edit')) return;   // Bearbeitungsmodus ausgeschaltet
  mode = m;
  document.body.className = m;
  if (m === 'edit' && typeof tutEvent === 'function') tutEvent('edit');
  $('btnPlay').classList.toggle('active', m === 'play');
  $('btnEdit').classList.toggle('active', m === 'edit');
  peekModeSeg();
  $('help').innerHTML = HELP[m];
  if (dialog) closeDialog();
  closeInventory();
  closeMenu();
  if (progOpen()) closeProgram();
  if (typeof spriteOpen === 'function' && spriteOpen()) closeSpriteEditor();
  if (trimClose) trimClose();
  if (talkOpen()) closeTalkEditor();
  if (areaEdit) { const b = $('areaBar'); if (b) b.remove(); areaEdit = null; }
  drag = null; hover = null;
  const p = world.player;
  p._moving = false; p._fish = null;
  for (const mp of Object.values(world.maps)) {
    for (const o of mp.objects) {
      if (!MOBILE.has(o.type)) continue;
      o._moving = false; o._tx = null; o._path = null; o._t = 0;
      if (o.type === 'robot') { o._gen = null; o._say = null; }
      if (m === 'edit') { o.x = o.hx; o.y = o.hy; }
    }
  }
  if (m === 'play') {
    selected = null; selRegion = null;
    if (viewId !== p.map) { setView(p.map); centerCam(); }
    markCool();
  }
  buildPanel();
  scheduleSave();
}
function centerCam() { cam.x = world.player.x; cam.y = world.player.y - 24; }
