'use strict';
/* Start: Welt + Spielstand laden, Oberfläche aufbauen, Spielschleife starten */
(function init() {
  let data = null;
  try { data = JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch (e) { data = null; }
  const firstStart = !data;   // allererster Start: Beispielwelt + Pausenmenü
  try { if (data) load(data); else load(demoWorld()); }
  catch (e) { console.warn(e); load(demoWorld()); }
  rt = loadGame() || freshRuntime();
  syncPlaced();

  buildPalette();
  setTool('select');
  // Palette immer unterhalb der (evtl. umbrechenden) oberen Leiste
  const placePalette = () => {
    const top = Math.round($('topbar').getBoundingClientRect().bottom + 10);
    $('palette').style.top = top + 'px';
    $('palette').style.maxHeight = `calc(100vh - ${top + 14}px)`;
  };
  new ResizeObserver(placePalette).observe($('topbar'));
  addEventListener('resize', placePalette);
  buildInvUI();
  $('help').innerHTML = HELP.play;
  // Tastenkürzel nur als Symbol oben rechts – Klick blendet das Fenster ein
  $('helpBtn').addEventListener('click', e => { e.stopPropagation(); document.documentElement.classList.toggle('help-open'); });
  addEventListener('mousedown', e => { if (!e.target.closest('#help, #helpBtn')) document.documentElement.classList.remove('help-open'); });
  centerCam();
  cam.base = cam.zoom;

  setInterval(() => { if (mode === 'play') saveGame(); }, 3000);
  addEventListener('beforeunload', saveGame);

  let last = performance.now();
  function frame(now) {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    if (!menuOpen) time += dt;   // Pausenmenü: alles eingefroren (auch Feuer, Wasser, Wackeln …)
    update(dt);
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  if (firstStart) { scheduleSave(); openMenu(); }
})();
