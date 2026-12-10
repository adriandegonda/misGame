'use strict';
/* ======================================================================
   Figuren exportieren / importieren
   Eine Datei enthält alles, was zur Person gehört: Aussehen, Spritesets,
   Gespräche (mit Quests), Sprachaufnahmen und benutzte Weltvariablen.
   ====================================================================== */
const FIGUR_KIND = 'misGame-figur';

// Datei einer Person erstellen und herunterladen
async function exportFigur(o) {
  const obj = JSON.parse(JSON.stringify(cleanObj(o)));
  // Spritesets: das gewählte und alle, die der Person gehören
  const sprites = {};
  for (const sp of Object.values(world.sprites || {})) if (sp.id === o.sprite || sp.owner === o.id) sprites[sp.id] = JSON.parse(JSON.stringify(sp));
  // Ziele von Aufgaben (z. B. „Mila füttern“): merken, was es war – in der neuen Welt wird passend gesucht
  const refs = {};
  for (const n of (obj.talk && obj.talk.nodes) || []) for (const t of n.tasks || []) {
    if (!(t.target || '').startsWith('id:')) continue;
    const r = questFindObj(t.target.slice(3));
    if (r) refs[t.target] = { type: r.type, species: r.species, name: r.name || '' };
  }
  // Weltvariablen, die in den Gesprächen vorkommen
  const used = new Set((JSON.stringify(obj.talk || {}).match(/\$[\wÄÖÜäöü]+/g) || []));
  const globals = {};
  for (const g of world.globals || []) if (used.has(g)) globals[g] = { val: (world.globalVals || {})[g], hud: (world.globalHud || {})[g] };
  const data = { kind: FIGUR_KIND, v: 1, game: GAME_VERSION, obj, sprites, refs, globals };
  data.audio = await exportAudio({ maps: { m: { objects: [obj] } } });
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const a = document.createElement('a');
  const slug = (o.name || 'Person').trim().replace(/[^\wÄÖÜäöü-]+/g, '_') || 'Person';
  a.href = URL.createObjectURL(blob); a.download = slug + '_FIGUR.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Datei wählen und Person in die aktuelle Karte setzen (Mitte der Ansicht)
function pickFigurFile() {
  const inp = el('input', { type: 'file', accept: '.json,application/json' });
  inp.addEventListener('change', async () => {
    const f = inp.files[0];
    if (!f) return;
    try { await importFigur(JSON.parse(await f.text())); }
    catch (err) { alert('Figur konnte nicht importiert werden: ' + err.message); }
  });
  inp.click();
}

async function importFigur(data) {
  if (!data || data.kind !== FIGUR_KIND || !data.obj || !DEFS[data.obj.type]) throw new Error('Das ist keine Figuren-Datei.');
  if (data.audio) await importAudio(data.audio);
  pushUndo();
  const o = JSON.parse(JSON.stringify(data.obj));
  const oldId = o.id;
  o.id = nextId++;
  delete o.owner;

  // Platz: Mitte der Ansicht, sonst das nächste freie Feld in der Nähe
  const otx = Math.floor((o.hx ?? o.x) / T), oty = Math.floor((o.hy ?? o.y) / T);
  const ctx0 = clamp(Math.floor(cam.x / T), 0, map.w - 1), cty0 = clamp(Math.floor(cam.y / T), 0, map.h - 1);
  let tx = ctx0, ty = cty0;
  search: for (let r = 0; r < 12; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const x = ctx0 + dx, y = cty0 + dy;
    if (x < 0 || y < 0 || x >= map.w || y >= map.h) continue;
    o.x = (x + 0.5) * T; o.y = (y + 0.75) * T;
    if (canPlace(o)) { tx = x; ty = y; break search; }
  }
  o.x = o.hx = (tx + 0.5) * T; o.y = o.hy = (ty + 0.75) * T;
  if (o.region && !findRegion(o.region)) o.region = null;   // Bereich gibt es hier nicht → rund um den Startpunkt

  // Spritesets übernehmen (neue ID, falls schon vergeben)
  const sprites = world.sprites || (world.sprites = {});
  for (const sp of Object.values(data.sprites || {})) {
    const s = JSON.parse(JSON.stringify(sp));
    if (sprites[s.id]) s.id = sid();
    if (sp.owner === oldId) s.owner = o.id;
    sprites[s.id] = s;
    if (o.sprite === sp.id) o.sprite = s.id;
  }
  if (o.sprite && !sprites[o.sprite]) o.sprite = null;

  if (o.talk) {
    // Quest-IDs müssen in der Welt eindeutig sein
    const taken = new Set();
    for (const m of Object.values(world.maps)) for (const x of m.objects) for (const n of (x.talk && x.talk.nodes) || []) if (n.type === 'quest') taken.add(n.id);
    let txt = JSON.stringify(o.talk);
    for (const n of o.talk.nodes || []) if (n.type === 'quest' && taken.has(n.id)) {
      const nid = n.id + '_' + Math.random().toString(36).slice(2, 5);
      const esc = n.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      txt = txt.replace(new RegExp('"' + esc + '"', 'g'), JSON.stringify(nid)).replace(new RegExp('@' + esc + '(?![\\wÄÖÜäöü])', 'g'), '@' + nid);
    }
    o.talk = JSON.parse(txt);
    for (const n of o.talk.nodes || []) {
      // Wege und platzierte Objekte mit der Person mitverschieben
      if (n.type === 'walk' || n.type === 'obj') { n.tx = clamp(n.tx + tx - otx, 0, map.w - 1); n.ty = clamp(n.ty + ty - oty, 0, map.h - 1); }
      // Aufgaben-Ziele: gleiche Figur/Tier (Name + Art) suchen, sonst „irgendein Tier dieser Art“
      for (const t of n.tasks || []) {
        const r = (data.refs || {})[t.target];
        if (!r) continue;
        let hit = null;
        for (const m of Object.values(world.maps)) for (const x of m.objects) if (!hit && x.type === r.type && (x.species || '') === (r.species || '') && (x.name || '') === r.name) hit = x;
        t.target = hit ? 'id:' + hit.id : r.species ? 'sp:' + r.species : '';
      }
    }
  }
  // Weltvariablen ergänzen (vorhandene bleiben unverändert)
  for (const [g, v] of Object.entries(data.globals || {})) {
    world.globals = world.globals || [];
    if (world.globals.includes(g)) continue;
    world.globals.push(g);
    if (v.val != null) (world.globalVals = world.globalVals || {})[g] = v.val;
    if (v.hud != null) (world.globalHud = world.globalHud || {})[g] = v.hud;
  }

  map.objects.push(normalizeObj(o));
  if (typeof sprVersion !== 'undefined') sprVersion++;
  setTool('select'); select(o);
  buildPanel(); scheduleSave();
  toast((o.name || 'Figur') + ' importiert');
}
