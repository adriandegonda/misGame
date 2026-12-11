'use strict';
/* =========================================================================
   Quests: Knoten „Quest“ im Gesprächs-Ablaufplan.
   Knoten:     { type:'quest', name, text, items:[{item,n}], reward:[{item,n}], rewardText }
   Spielstand: rt.quests[knotenId] = { s: 1 aktiv | 2 erledigt, got:{item:n}, taken:{item:1}, who }
   Ablauf: Person sagt, was sie möchte → Spieler klickt die Sachen an (jeder Klick gibt 1 ab)
           → alles abgegeben → Belohnung in der Sprechblase anklicken → weiter über „out“.
   Jedes Gespräch beginnt beim Start; der Ablauf führt wieder zum Quest (Abkürzung über Bedingung @quest).
   In Bedingungen: @<knotenId> → 0 = noch nicht begonnen, 1 = aktiv, 2 = erledigt
   ========================================================================= */
const qNum = v => Math.max(1, Math.floor(Number(v) || 1));
const questRows = list => (list || []).filter(r => ITEMS[r.item]);
const questItemsText = list => questRows(list).map(r => `${qNum(r.n)}× ${ITEMS[r.item].name}`).join(', ');
const questRt = id => { const q = (rt.quests = rt.quests || {})[id]; return q && typeof q === 'object' ? q : null; };
const questState = id => { const q = questRt(id); return q ? q.s : 0; };
function questSetState(id, v) {
  v = Math.max(0, Math.min(2, Math.floor(Number(v) || 0)));
  rt.quests = rt.quests || {};
  if (!v) delete rt.quests[id];
  else (rt.quests[id] = rt.quests[id] || { got: {}, taken: {} }).s = v;
  renderQuestLog(); saveGameSoon();
}
// alle Quest-Knoten der Welt: [{ n, o }]
function allQuestNodes() {
  const out = [];
  if (!world) return out;
  for (const m of Object.values(world.maps)) for (const o of m.objects)
    for (const n of (o.talk && o.talk.nodes) || []) if (n.type === 'quest') out.push({ n, o });
  return out;
}
const questLabel = (n, o) => n.name || ('Quest von ' + ((o && o.name) || 'Person'));
const questGot = (n, k) => { const q = questRt(n.id); return q ? q.got[k] || 0 : 0; };
const questItemsIn = n => questRows(n.items).every(r => questGot(n, r.item) >= qNum(r.n));
const questDelivered = n => questItemsIn(n) && questTasksDone(n);
// alles abgegeben bzw. im Inventar und alle Aufgaben erledigt → bereit zum Abgeben
const questReady = n => questTasksDone(n) && questRows(n.items).every(r => questGot(n, r.item) + countItem(r.item) >= qNum(r.n));

/* ------------------------------------------------------------ Aufgaben: was machen · Ziel · wie oft
   Knoten: tasks:[{ id, act, target: '' (beliebig) | 'id:<Objekt>' | 'sp:<Tierart>', item, n }]
   Spielstand: rt.quests[id].done[taskId] = Anzahl */
const QUEST_ACTS = {
  feed: { label: 'füttern', tgt: 'animal', item: true },
  pet: { label: 'streicheln', tgt: 'animal' },
  talk: { label: 'ansprechen', tgt: 'npc' },
  chop: { label: 'Baum fällen' },
  mine: { label: 'Stein abbauen' },
  harvest: { label: 'Heu ernten' },
  fish: { label: 'Fisch angeln' },
};
const questTasks = n => (n.tasks || []).filter(t => QUEST_ACTS[t.act]);
const questTaskGot = (n, t) => { const q = questRt(n.id); return Math.min(qNum(t.n), (q && q.done && q.done[t.id]) || 0); };
const questTasksDone = n => questTasks(n).every(t => questTaskGot(n, t) >= qNum(t.n));
function questFindObj(id) {
  for (const m of Object.values(world.maps)) for (const o of m.objects) if (String(o.id) === String(id)) return o;
  return null;
}
function questTargetName(t) {
  const a = QUEST_ACTS[t.act];
  if (!a || !a.tgt) return '';
  const tg = t.target || '';
  if (tg.startsWith('id:')) { const o = questFindObj(tg.slice(3)); return (o && o.name) || '?'; }
  if (tg.startsWith('sp:')) return (SPECIES[tg.slice(3)] || {}).label || 'Tier';
  return a.tgt === 'npc' ? 'eine Person' : 'ein Tier';
}
function questTaskText(t) {
  const a = QUEST_ACTS[t.act], tg = questTargetName(t), it = t.item && ITEMS[t.item] ? ITEMS[t.item].name : '';
  if (t.act === 'feed') return `${tg} ${it ? 'mit ' + it + ' ' : ''}füttern`;
  if (t.act === 'pet') return `${tg} streicheln`;
  if (t.act === 'talk') return `mit ${tg === 'eine Person' ? 'jemandem' : tg} sprechen`;
  return a.label;
}
// Ereignis aus dem Spiel → passende Aufgaben aktiver Quests zählen
function questTask(act, o, item) {
  if (!world || !rt) return;
  let hit = false;
  for (const { n } of allQuestNodes()) {
    if (questState(n.id) !== 1) continue;
    for (const t of questTasks(n)) {
      if (t.act !== act || questTaskGot(n, t) >= qNum(t.n)) continue;
      const tg = t.target || '';
      if (tg.startsWith('id:') && !(o && String(o.id) === tg.slice(3))) continue;
      if (tg.startsWith('sp:') && !(o && o.species === tg.slice(3))) continue;
      if (t.item && item !== t.item) continue;
      const q = questRt(n.id); q.done = q.done || {};
      q.done[t.id] = (q.done[t.id] || 0) + 1;
      hit = true;
      if (questTaskGot(n, t) >= qNum(t.n)) {
        const p = world.player;
        addFloater('✔ ' + questTaskText(t), p.x, p.y - 70, '#3fa34d');
        if (typeof sfx === 'function') sfx('craft');
      }
    }
  }
  if (hit) { renderQuestLog(); saveGameSoon(); }
}
const questRewardLeft = n => { const q = questRt(n.id); return questRows(n.reward).filter(r => !(q && q.taken[r.item])); };

/* ------------------------------------------------------------ Im Gespräch */
// offenes Quest dieser Person (Gespräch geht dort weiter)
function pendingQuestNode(o) {
  for (const n of (o.talk && o.talk.nodes) || []) if (n.type === 'quest' && questState(n.id) === 1) return n;
  return null;
}
function questEnter(o, n) {
  const d = dialog;
  if (!questState(n.id)) {
    questSetState(n.id, 1);
    questRt(n.id).who = o.name || 'Person';
    if (typeof sfx === 'function') sfx('quest');
  }
  d.node = n; d.stage = 'quest'; d.qPhase = null; d.qDone = questState(n.id) === 2;   // schon erledigt: Belohnung nur noch zeigen
  renderQuestDialog();
}
function questFinish(n) {
  questSetState(n.id, 2);
  if (typeof sfx === 'function') sfx('quest');
  runFrom(gLink(dialog.g, n.id, 'out'));
}
function renderQuestDialog() {
  const d = dialog;
  if (!d || d.stage !== 'quest') return;
  const n = d.node;
  const phase = d.qDone || questDelivered(n) ? 'reward' : 'give';
  if (!d.qDone && phase === 'reward' && !questRewardLeft(n).length) { questFinish(n); return; }
  if (d.qPhase !== phase) {
    d.qPhase = phase;
    const text = phase === 'give' ? (n.text || 'Kannst du mir das bringen?') : (n.rewardText || 'Danke! Hier ist deine Belohnung:');
    const audio = phase === 'give' ? (n.audio || {})[0] : (n.rewardAudio || {})[0];   // Sprachaufnahme dazu
    setLines([{ text, audio }]);
  }
  elChoices.innerHTML = '';
  d.qBtns = [];
  const box = el('div', { class: 'qd-items' });
  if (phase === 'give') {
    for (const r of questRows(n.items)) {
      const need = qNum(r.n), got = Math.min(need, questGot(n, r.item)), have = countItem(r.item), full = got >= need;
      const give = () => {
        if (full || !countItem(r.item)) { if (!full) toast('Du hast kein ' + ITEMS[r.item].name, 1100); return; }
        removeItem(r.item, 1);
        const q = questRt(n.id); q.got[r.item] = (q.got[r.item] || 0) + 1;
        if (typeof sfx === 'function') sfx('pickup');
        saveGameSoon(); renderQuestLog(); renderQuestDialog();
      };
      d.qBtns.push(give);
      box.append(el('button', {
        class: 'qd-item' + (full ? ' full' : '') + (!full && !have ? ' none' : ''),
        title: full ? 'Schon alles abgegeben' : have ? 'Klicken: 1 Stück abgeben' : 'Hast du nicht im Inventar',
        onclick: give,
      }, el('span', { class: 'qd-key', text: String(d.qBtns.length) }),
        el('img', { class: 'qd-icon', src: itemIcon(r.item), alt: '' }),
        el('span', { class: 'qd-name', text: ITEMS[r.item].name }),
        el('span', { class: 'qd-num', text: `${got}/${need}` }),
        el('span', { class: 'qd-have', text: full ? '✔' : `du hast ${have}` })));
    }
    for (const t of questTasks(n)) {   // Aufgaben: nur anzeigen – erledigt wird draussen in der Welt
      const need = qNum(t.n), got = questTaskGot(n, t), ok = got >= need;
      box.append(el('div', { class: 'qd-item task' + (ok ? ' full' : '') },
        el('span', { class: 'qd-tico', text: ok ? '✔' : '○' }),
        el('span', { class: 'qd-name', text: questTaskText(t) }),
        el('span', { class: 'qd-num', text: `${got}/${need}` })));
    }
  } else {
    const rew = questRows(n.reward);
    if (rew.length) elChoices.append(el('div', { class: 'qd-title', text: 'Belohnung:' }));
    for (const r of rew) {
      const q = questRt(n.id), got = !!(q && q.taken[r.item]);
      if (got) {   // schon abgeholt: nur noch zeigen
        box.append(el('div', { class: 'qd-item taken', title: 'Schon abgeholt' },
          el('img', { class: 'qd-icon', src: itemIcon(r.item), alt: '' }),
          el('span', { class: 'qd-name', text: `${qNum(r.n)}× ${ITEMS[r.item].name}` }),
          el('span', { class: 'qd-have', text: '✔' })));
        continue;
      }
      const take = () => {
        if (q.taken[r.item]) return;
        q.taken[r.item] = 1;
        giveToPlayer({ [r.item]: qNum(r.n) });
        saveGameSoon(); renderQuestDialog();
      };
      d.qBtns.push(take);
      box.append(el('button', { class: 'qd-item reward', title: 'Klicken: Belohnung abholen', onclick: take },
        el('span', { class: 'qd-key', text: String(d.qBtns.length) }),
        el('img', { class: 'qd-icon', src: itemIcon(r.item), alt: '' }),
        el('span', { class: 'qd-name', text: `${qNum(r.n)}× ${ITEMS[r.item].name}` })));
    }
  }
  elChoices.append(box);
  qSelApply();
}
// erledigte Quest: mit E / Leertaste weiter im Gespräch
function questContinue() { const d = dialog; if (d && d.stage === 'quest' && d.qDone) runFrom(gLink(d.g, d.node.id, 'out')); }
// Auswahl mit Pfeilen / Kontroller in Quest- und Handel-Fenstern (Enter / A nimmt das Gewählte)
function qSelApply() {
  const d = dialog;
  if (!d) return;
  const btns = [...elChoices.querySelectorAll('.qd-key')].map(k => k.closest('button'));
  if (d.qSel != null) d.qSel = btns.length ? clamp(d.qSel, 0, btns.length - 1) : null;
  btns.forEach((b, i) => b && b.classList.toggle('pad-sel', i === d.qSel));
}
function qSelMove(step) {
  const d = dialog;
  if (!d || !d.qBtns || !d.qBtns.length) return;
  const n = d.qBtns.length;
  d.qSel = d.qSel == null ? (step > 0 ? 0 : n - 1) : (d.qSel + step + n) % n;
  qSelApply();
}
// gewähltes Angebot auslösen; force: ohne Auswahl das erste nehmen (Quest)
function qSelFire(force) {
  const d = dialog;
  if (!d || !d.qBtns || !d.qBtns.length) return false;
  if (d.qSel == null && !force) return false;
  const f = d.qBtns[d.qSel == null ? 0 : d.qSel];
  if (f) f();
  return !!f;
}
// Leertaste / Enter / E halten (QUEST_HOLD Sekunden) = gewählten bzw. ersten Gegenstand abgeben oder Belohnung abholen
const QUEST_HOLD = 2.5;
const questHoldKeys = () => keys.Space || keys.Enter || keys.KeyE;
function questHoldStart() {
  const d = dialog;
  if (!d || d.stage !== 'quest' || d.qDone || d.qHold || !d.qBtns || !d.qBtns.length) return;
  d.qHold = { t: 0 };
}
function questHoldBtn() {
  const d = dialog, btns = [...elChoices.querySelectorAll('.qd-key')].map(k => k.closest('button'));
  return btns[d.qSel == null ? 0 : d.qSel] || null;
}
function questHoldUpdate(dt) {
  const d = dialog;
  if (!d || !d.qHold) return;
  const h = d.qHold;
  if (d.stage !== 'quest' || !questHoldKeys()) {   // losgelassen: abbrechen
    d.qHold = null;
    for (const b of elChoices.querySelectorAll('.qd-item.holding')) { b.classList.remove('holding'); b.style.removeProperty('--hold'); }
    return;
  }
  if (h.wait) return;   // ausgelöst: erst loslassen
  h.t += dt;
  const b = questHoldBtn();
  if (b) { b.classList.add('holding'); b.style.setProperty('--hold', String(Math.min(1, h.t / QUEST_HOLD))); }
  if (h.t >= QUEST_HOLD) { h.wait = true; qSelFire(true); }
}
function questKey(idx) { if (dialog && dialog.chars < (dialog.lines[0] || '').length) return; const f = dialog && dialog.qBtns && dialog.qBtns[idx]; if (f) f(); }

/* ------------------------------------------------------------ Quest-Marker über Personen */
function npcQuestMark(o) {
  if (!o.questMarker || !o.talk) return null;
  let mark = null;
  for (const n of o.talk.nodes) if (n.type === 'quest') {
    const s = questState(n.id);
    if (s === 1) return questDelivered(n) || questReady(n) ? 'ready' : 'active';
    if (s === 0) mark = 'new';
  }
  return mark;
}
function drawQuestMarkers(list) {
  for (const o of list) {
    const well = o.type === 'well' && o.talk && wellStage(o) === 'broken';   // kaputter Dorfbrunnen: wie eine Person
    if ((o.type !== 'npc' && !well) || o._emoji || (dialog && dialog.o === o)) continue;
    const m = npcQuestMark(o);
    if (!m) continue;
    // mittig über dem Kopf – macht Platz, wenn dort das „E“ oder eine Sprechblase erscheint
    if (o._say || (interact && interact.o === o)) continue;
    const x = o.x, y = well ? boundsOf(o).y - 4 : o.y - (52 * charScale(o) + 10);
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.beginPath(); ctx.arc(x, y, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = m === 'ready' ? '#3fa34d' : m === 'active' ? 'rgba(255,253,247,0.9)' : '#f0b429';
    ctx.fill();
    ctx.fillStyle = m === 'ready' ? '#fff' : '#4a3a10';
    ctx.font = '800 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(m === 'new' ? '!' : '?', x, y + 0.5);
    ctx.restore();
  }
}

/* ------------------------------------------------------------ Quest-Tracker oben rechts (über dem Tutorial)
   aktive Quests mit Fortschritt · Kopf klicken = ein-/ausblenden · ☆ = markieren (oben, Ziele in der Welt angezeigt) */
const questMarked = id => !!(rt.questMark && rt.questMark[id]);
function questToggleMark(id) {
  rt.questMark = rt.questMark || {};
  if (rt.questMark[id]) delete rt.questMark[id]; else rt.questMark[id] = 1;
  renderQuestLog(); saveGameSoon();
}
const QL_FLAG = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M4 14V2.5M4 3h7.5l-2 3 2 3H4" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>';
function qlFlag(attrs) { const b = el(attrs.onclick ? 'button' : 'span', { class: 'ql-flag', ...attrs }); b.innerHTML = QL_FLAG; return b; }
function questLogToggle() {
  if (!rt || !$('questLog') || $('questLog').classList.contains('hidden')) return;
  rt.questLogZu = !rt.questLogZu; renderQuestLog(); saveGameSoon();
}
function renderQuestLog() {
  const box = $('questLog');
  if (!box || !world || !rt) return;
  const active = allQuestNodes().filter(({ n }) => questState(n.id) === 1)
    .sort((x, y) => questMarked(y.n.id) - questMarked(x.n.id));
  box.innerHTML = '';
  box.classList.toggle('hidden', !active.length);
  if (!active.length) return;
  const zu = !!rt.questLogZu;
  box.classList.toggle('zu', zu);
  box.append(el('button', { class: 'ql-head', title: (zu ? 'Quests einblenden' : 'Quests ausblenden') + ' (L)', onclick: questLogToggle },
    el('span', { class: 'ql-arrow' }), el('span', { class: 'ql-title', text: 'Quests' }), el('span', { class: 'ql-count', text: String(active.length) })));
  if (zu) {   // verkleinert: nur die markierten Quests mit Titel
    for (const { n, o } of active) if (questMarked(n.id))
      box.append(el('div', { class: 'ql-mini' + (questDelivered(n) || questReady(n) ? ' ready' : ''), title: 'Quests einblenden (L)', onclick: questLogToggle }, qlFlag({}), el('span', { text: questLabel(n, o) })));
    return;
  }
  for (const { n, o } of active) {
    const delivered = questDelivered(n), ready = !delivered && questReady(n), mark = questMarked(n.id);
    const row = (ok, lead, name, num) => el('div', { class: 'ql-item' + (ok ? ' ok' : '') }, lead, el('span', { class: 'ql-iname', text: name, title: name }), el('span', { class: 'ql-num', text: num }));
    box.append(el('div', { class: 'ql-quest' + (mark ? ' mark' : '') },
      el('div', { class: 'ql-qhead' },
        qlFlag({ title: mark ? 'Markierung aufheben' : 'Markieren: Ziele in der Welt zeigen', onclick: () => questToggleMark(n.id) }),
        el('div', { class: 'ql-name' }, questLabel(n, o), el('div', { class: 'ql-who', text: o.name || 'Person' }))),
      el('div', { class: 'ql-items' }, questRows(n.items).map(r => {
        const need = qNum(r.n), got = Math.min(need, questGot(n, r.item)), have = countItem(r.item);
        return row(got >= need, el('img', { class: 'ql-icon', src: itemIcon(r.item), alt: '' }), ITEMS[r.item].name,
          got >= need ? `${need}/${need}` : `${Math.min(need, got + have)}/${need}`);
      }), questTasks(n).map(t => {
        const need = qNum(t.n), got = questTaskGot(n, t);
        return row(got >= need, el('span', { class: 'ql-box' }), questTaskText(t), need > 1 ? `${got}/${need}` : '');
      })),
      delivered ? el('div', { class: 'ql-ready', text: 'Belohnung abholen bei ' + (o.name || 'der Person') }) : ready ? el('div', { class: 'ql-ready', text: 'Zurück zu ' + (o.name || 'der Person') }) : null));
  }
}
// markierte Quests: Ziele (offene Aufgaben) bzw. die Person (alles erledigt) mit einem hüpfenden Pfeil zeigen
function questMarkTargets() {
  const out = new Set();
  if (!rt || !rt.questMark) return out;
  for (const { n, o } of allQuestNodes()) {
    if (!questMarked(n.id) || questState(n.id) !== 1) continue;
    if (questDelivered(n) || questReady(n)) { out.add(o); continue; }
    for (const t of questTasks(n)) {
      if (questTaskGot(n, t) >= qNum(t.n)) continue;
      const tg = t.target || '';
      if (tg.startsWith('id:')) { const x = questFindObj(tg.slice(3)); if (x) out.add(x); }
      else if (tg.startsWith('sp:')) for (const x of map.objects) if (x.type === 'animal' && x.species === tg.slice(3)) out.add(x);
    }
  }
  return out;
}
function drawQuestTargets(list) {
  const tg = questMarkTargets();
  if (!tg.size) return;
  for (const o of list) {
    if (!tg.has(o) || (dialog && dialog.o === o)) continue;
    const h = o.type === 'animal' ? specOf(o).h : o.type === 'well' ? 62 : 52 * charScale(o);
    const x = o.x, y = o.y - h - (o.type === 'npc' ? 30 : 14) + Math.sin(time * 4) * 3;
    ctx.save();
    ctx.fillStyle = '#f0b429'; ctx.strokeStyle = 'rgba(74,58,16,0.8)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x - 7, y - 9); ctx.lineTo(x + 7, y - 9); ctx.lineTo(x, y); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

/* ------------------------------------------------------------ Editor */
// Stand im aktuellen Spielstand – wird am Quest-Block im Gesprächs-Editor angezeigt
function questNodeStatus(n) {
  const st = questState(n.id), q = questRt(n.id), rew = questRows(n.reward);
  const taken = rew.filter(r => q && q.taken[r.item]).length;
  const rows = [];
  if (st === 2) {
    rows.push(['done', '✔ Quest abgeschlossen']);
    if (rew.length) rows.push(taken >= rew.length ? ['done', '🎁 Belohnung abgeholt'] : ['open', `🎁 Belohnung abgeholt: ${taken}/${rew.length}`]);
  } else if (st === 1) {
    const delivered = questDelivered(n);
    rows.push(['run', '● läuft · ' + [...questRows(n.items).map(r => `${Math.min(questGot(n, r.item), qNum(r.n))}/${qNum(r.n)} ${ITEMS[r.item].name}`),
      ...questTasks(n).map(t => `${questTaskGot(n, t)}/${qNum(t.n)} ${questTaskText(t)}`)].join(', ')]);
    if (delivered && rew.length) rows.push(['open', `🎁 Belohnung noch nicht abgeholt (${taken}/${rew.length})`]);
  } else rows.push(['new', '○ noch nicht begonnen']);
  return el('div', { class: 'gquest-st' }, rows.map(([k, t]) => el('div', { class: 'gq-' + k, text: t })));
}
function itemSelect(value, onChange) {
  const s = el('select', { class: 'qsel-item' }, Object.keys(ITEMS).map(k => el('option', { value: k, text: ITEMS[k].name })));
  s.value = ITEMS[value] ? value : Object.keys(ITEMS)[0];
  s.addEventListener('change', () => { pushUndo(); onChange(s.value); scheduleSave(); });
  return s;
}
function questItemRows(list, onChange) {
  const box = el('div', { class: 'cond' });
  const render = () => {
    box.innerHTML = '';
    if (!list.length) box.append(el('div', { class: 'cond-none', text: 'nichts' }));
    list.forEach((r, i) => {
      const num = el('input', { type: 'text', class: 'val qnum', value: String(r.n), placeholder: '1' });
      bindInput(num, v => { r.n = qNum(v); onChange(); });
      box.append(el('div', { class: 'cond-row' }, num, el('span', { class: 'qmal', text: '×' }),
        itemSelect(r.item, v => { r.item = v; onChange(); }),
        miniBtn('✕', 'entfernen', () => { pushUndo(); list.splice(i, 1); render(); onChange(); scheduleSave(); }, 'x')));
    });
    box.append(el('button', { class: 'add', text: '+ Gegenstand', onclick: () => { pushUndo(); list.push({ item: Object.keys(ITEMS)[0], n: 1 }); render(); onChange(); scheduleSave(); } }));
  };
  render();
  return box;
}
// Aufgaben im Editor: was machen · Ziel · (Futter) · wie oft
function questTargetOpts(act) {
  const a = QUEST_ACTS[act];
  if (!a || !a.tgt) return null;
  const objs = [];
  for (const m of Object.values(world.maps)) for (const o of m.objects) if (o.type === a.tgt && o.name) objs.push(o);
  if (a.tgt === 'npc') return [['', 'irgendeine Person'], ...objs.map(o => ['id:' + o.id, o.name])];
  const sps = [...new Set(objs.map(o => o.species).filter(k => SPECIES[k]))];
  return [['', 'irgendein Tier'], ...sps.map(k => ['sp:' + k, 'jede ' + SPECIES[k].label]),
    ...objs.map(o => ['id:' + o.id, `${o.name} (${(SPECIES[o.species] || {}).label || 'Tier'})`])];
}
function questFoodOpts(target) {
  const sp = target && target.startsWith('sp:') ? target.slice(3) : target && target.startsWith('id:') ? (questFindObj(target.slice(3)) || {}).species : null;
  const foods = sp && SPECIES[sp] ? SPECIES[sp].food : [...new Set(Object.values(SPECIES).flatMap(x => x.food))];
  return [['', 'beliebigem Futter'], ...foods.filter(k => ITEMS[k]).map(k => [k, ITEMS[k].name])];
}
function questTaskRows(list, onChange) {
  const box = el('div', { class: 'cond' });
  const sel = (opts, value, on) => {
    const s = el('select', { class: 'qsel-item' }, opts.map(([v, t]) => el('option', { value: v, text: t })));
    s.value = opts.some(([v]) => v === value) ? value : opts[0][0];
    s.addEventListener('change', () => { pushUndo(); on(s.value); render(); onChange(); scheduleSave(); });
    return s;
  };
  const render = () => {
    box.innerHTML = '';
    if (!list.length) box.append(el('div', { class: 'cond-none', text: 'nichts' }));
    list.forEach((t, i) => {
      const num = el('input', { type: 'text', class: 'val qnum', value: String(t.n), placeholder: '1', title: 'wie oft' });
      bindInput(num, v => { t.n = qNum(v); onChange(); });
      const tOpts = questTargetOpts(t.act);
      const row1 = el('div', { class: 'cond-row' },
        sel(Object.entries(QUEST_ACTS).map(([k, a]) => [k, a.label[0].toUpperCase() + a.label.slice(1)]), t.act, v => { t.act = v; t.target = ''; t.item = ''; }),
        num, el('span', { class: 'qmal', text: '×' }),
        miniBtn('✕', 'Aufgabe entfernen', () => { pushUndo(); list.splice(i, 1); render(); onChange(); scheduleSave(); }, 'x'));
      const rows = [row1];
      if (tOpts) rows.push(el('div', { class: 'cond-row' }, el('span', { class: 'qfuer', text: 'Ziel' }), sel(tOpts, t.target || '', v => { t.target = v; if (t.item && !questFoodOpts(v).some(([k]) => k === t.item)) t.item = ''; })));
      if (QUEST_ACTS[t.act] && QUEST_ACTS[t.act].item) rows.push(el('div', { class: 'cond-row' }, el('span', { class: 'qfuer', text: 'mit' }), sel(questFoodOpts(t.target), t.item || '', v => { t.item = v; })));
      box.append(el('div', { class: 'trade-row' }, ...rows));
    });
    box.append(el('button', { class: 'add', text: '+ Aufgabe', onclick: () => { pushUndo(); list.push({ id: gid(), act: 'feed', target: '', item: '', n: 1 }); render(); onChange(); scheduleSave(); } }));
  };
  render();
  return box;
}
function questInspector(n, onChange) {
  const name = el('input', { type: 'text', value: n.name || '', placeholder: 'z. B. Holz für Lili (optional)' });
  bindInput(name, v => { n.name = v; onChange(); });
  const text = el('textarea', { rows: 2, value: n.text || '', placeholder: 'Kannst du mir das bringen?' });
  // Sprachaufnahmen: je eine für den Text und den Belohnungstext
  const textProxy = (tk, ak) => ({ get lines() { return [n[tk] || ''] }, get audio() { return n[ak]; }, set audio(v) { n[ak] = v; } });
  const recText = audioEditor(textProxy('text', 'audio'), 'lines', 'audio');
  const recReward = audioEditor(textProxy('rewardText', 'rewardAudio'), 'lines', 'audio');
  bindInput(text, v => { n.text = v; recText.refresh(); onChange(); });
  const rtext = el('textarea', { rows: 2, value: n.rewardText || '', placeholder: 'Danke! Hier ist deine Belohnung:' });
  bindInput(rtext, v => { n.rewardText = v; recReward.refresh(); onChange(); });
  return el('div', {},
    el('p', { class: 'hint', text: 'Die Person sagt, was sie möchte. Aufgaben (z. B. eine Katze mit Fisch füttern) erledigt man draussen in der Welt; der Fortschritt steht im Quest-Tracker oben rechts. Ist nichts eingetragen, ist es ein Geschenk: Es gibt gleich die Belohnung. Im Spiel klickt man die Sachen an – jeder Klick gibt 1 Stück aus dem Inventar ab. Erst wenn alles abgegeben und die Belohnung abgeholt ist, geht es beim Ausgang weiter. Bis dahin bleibt das Gespräch hier stehen, auch beim nächsten Ansprechen.' }),
    el('div', { class: 'ilabel', text: 'Name (für die Quest-Liste)' }), name,
    el('div', { class: 'ilabel', text: 'Person sagt' }), text, recText.el,
    el('div', { class: 'ilabel', text: 'Muss abgegeben werden' }), questItemRows(n.items = n.items || [], onChange),
    el('div', { class: 'ilabel', text: 'Muss erledigt werden (was · Ziel · wie oft)' }), questTaskRows(n.tasks = n.tasks || [], onChange),
    el('div', { class: 'ilabel', text: 'Belohnung' }), questItemRows(n.reward = n.reward || [], onChange),
    el('div', { class: 'ilabel', text: 'Person sagt bei der Belohnung' }), rtext, recReward.el,
    el('p', { class: 'hint', text: 'Quest-Marker über der Person: unter Verhalten einschalten. In Bedingungen heisst diese Quest „' + questLabel(n, gEd && gEd.o) + ' (Quest)“: 0 = nicht begonnen, 1 = aktiv, 2 = erledigt.' }));
}

/* =========================================================================
   Handel: Knoten „Handel“ im Gesprächs-Ablaufplan.
   Knoten: { type:'trade', text, offers:[{id, item, n, pay, cost}] }  → „n× item für cost× pay“
   Im Spiel: Angebote anklicken (oder 1–9), jeder Klick kauft einmal. Leertaste/E = fertig → weiter über „out“.
   ========================================================================= */
const tradeOffers = n => (n.offers || []).filter(f => ITEMS[f.item] && ITEMS[f.pay]);
const tradeOfferText = f => `${qNum(f.n)}× ${ITEMS[f.item].name} für ${qNum(f.cost)}× ${ITEMS[f.pay].name}`;
function tradeEnter(o, n) {
  const d = dialog;
  d.node = n; d.stage = 'trade';
  setLines([{ text: n.text || 'Was darf es sein?', audio: (n.audio || {})[0] }]);
  renderTradeDialog();
}
function renderTradeDialog() {
  const d = dialog;
  if (!d || d.stage !== 'trade') return;
  elChoices.innerHTML = '';
  d.qBtns = [];
  const box = el('div', { class: 'qd-items' });
  // Angebote, bei denen man Goldmünzen bekommt, sind Verkäufe: „3× Holz → 1 Gold“
  const all = tradeOffers(d.node), isSell = f => f.item === 'gold' && f.pay !== 'gold';
  const buys = all.filter(f => !isSell(f)), sells = all.filter(isSell);
  const offerBtn = (f, sell) => {
    const cost = qNum(f.cost), n = qNum(f.n), have = countItem(f.pay), ok = have >= cost;
    const buy = () => {
      if (countItem(f.pay) < cost) { if (typeof sfx === 'function') sfx('error'); return; }   // zu wenig: nur kurzer Ton, Angebot ist ohnehin ausgegraut
      removeItem(f.pay, cost);
      giveToPlayer({ [f.item]: n });
      saveGameSoon(); renderTradeDialog();
    };
    d.qBtns.push(buy);
    const [main, mainN, price, priceN] = sell ? [f.pay, cost, f.item, n] : [f.item, n, f.pay, cost];
    box.append(el('button', { class: 'qd-item trade' + (sell ? ' sell' : '') + (ok ? '' : ' none'),
      title: ok ? (sell ? 'Klicken: verkaufen' : 'Klicken: kaufen') : 'Du hast zu wenig ' + ITEMS[f.pay].name, onclick: buy },
      el('span', { class: 'qd-key', text: String(d.qBtns.length) }),
      el('img', { class: 'qd-icon', src: itemIcon(main), alt: '' }),
      el('span', { class: 'qd-name', text: (mainN > 1 ? mainN + '× ' : '') + ITEMS[main].name }),
      el('span', { class: 'qd-price' }, el('span', { text: (sell ? '+' : '') + priceN }), el('img', { src: itemIcon(price), alt: ITEMS[price].name, title: ITEMS[price].name }))));
  };
  if (buys.length && sells.length) box.append(el('div', { class: 'qd-title', text: 'Kaufen' }));
  buys.forEach(f => offerBtn(f, false));
  if (sells.length) box.append(el('div', { class: 'qd-title', text: 'Verkaufen' }));
  sells.forEach(f => offerBtn(f, true));
  if (!d.qBtns.length) box.append(el('div', { class: 'qd-title', text: 'Heute gibt es nichts.' }));
  elChoices.append(box);
  qSelApply();
}
function tradeContinue() { const d = dialog; if (d && d.stage === 'trade') runFrom(gLink(d.g, d.node.id, 'out')); }
function tradeInspector(n, onChange) {
  n.offers = n.offers || [];
  const text = el('textarea', { rows: 2, value: n.text || '', placeholder: 'Was darf es sein?' });
  const textProxy = { get lines() { return [n.text || ''] }, get audio() { return n.audio; }, set audio(v) { n.audio = v; } };
  const rec = audioEditor(textProxy, 'lines', 'audio');
  bindInput(text, v => { n.text = v; rec.refresh(); onChange(); });
  const list = el('div', { class: 'cond' });
  const render = () => {
    list.innerHTML = '';
    if (!n.offers.length) list.append(el('div', { class: 'cond-none', text: 'noch keine Angebote' }));
    n.offers.forEach((f, i) => {
      const num = el('input', { type: 'text', class: 'val qnum', value: String(f.n), placeholder: '1', title: 'Anzahl, die man bekommt' });
      bindInput(num, v => { f.n = qNum(v); onChange(); });
      const cost = el('input', { type: 'text', class: 'val qnum', value: String(f.cost), placeholder: '1', title: 'Preis' });
      bindInput(cost, v => { f.cost = qNum(v); onChange(); });
      list.append(el('div', { class: 'trade-row' },
        el('div', { class: 'cond-row' }, num, el('span', { class: 'qmal', text: '×' }), itemSelect(f.item, v => { f.item = v; onChange(); }),
          miniBtn('✕', 'Angebot entfernen', () => { pushUndo(); n.offers.splice(i, 1); render(); onChange(); scheduleSave(); }, 'x')),
        el('div', { class: 'cond-row' }, el('span', { class: 'qfuer', text: 'für' }), cost, el('span', { class: 'qmal', text: '×' }), itemSelect(f.pay, v => { f.pay = v; onChange(); }))));
    });
    list.append(el('button', { class: 'add', text: '+ Angebot', onclick: () => {
      pushUndo(); n.offers.push({ id: gid(), item: Object.keys(ITEMS)[0], n: 1, pay: ITEMS.gold ? 'gold' : Object.keys(ITEMS)[0], cost: 1 });
      render(); onChange(); scheduleSave();
    } }));
  };
  render();
  return el('div', {},
    el('p', { class: 'hint', text: 'Die Person bietet Sachen an. Im Spiel klickt man ein Angebot an (oder drückt 1–9) und kauft es – so oft man will, solange man genug bezahlen kann. Verkaufen: als Angebot „Goldmünze für 3× Holz“ eintragen. Mit Leertaste geht es beim Ausgang „fertig“ weiter.' }),
    el('div', { class: 'ilabel', text: 'Person sagt' }), text, rec.el,
    el('div', { class: 'ilabel', text: 'Angebote' }), list);
}
