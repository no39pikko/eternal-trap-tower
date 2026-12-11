/*
 * Debug mode — open the game with ?debug (e.g. index.html?debug).
 * Uses its OWN save slot, so the real save is never touched.
 * Floating panel: game speed, time skip, set any resource / prestige / upgrade / generator / tree node, and
 * presets that jump to a point of the game. Everything is read from the registry — new content shows up automatically.
 */
(function () {
  if (!/[?&#]debug\b/.test(location.search + location.hash)) return;
  globalThis.ETT_SAVE_KEY = 'eternal-trap-tower-save-debug';
  const DBG = (ETT.debug = { speed: 1 });
  const R = ETT.registry, U = ETT.util;

  // value setters by kind (slot from the registry)
  const SETTERS = {
    resources: (d, v) => { ETT.S.res[d.id] = ETT.B(v); const b = ETT.S.stats.best; if (ETT.S.res[d.id].gt(b[d.id] || 0)) b[d.id] = ETT.S.res[d.id]; },
    prestiges: (d, v) => { ETT.S.prestige[d.id] = Math.max(0, Math.floor(Number(v))); },
    upgrades: (d, v) => { ETT.S.upg[d.id] = Math.max(0, Math.min(d.maxLevel, Math.floor(Number(v)))); },
    generators: (d, v) => { const n = Math.max(0, Math.floor(Number(v))); ETT.S.gen[d.id].bought = n; ETT.S.gen[d.id].amount = ETT.B(n); },
    treeNodes: (d, v) => { ETT.S.tree[d.id] = Number(v) ? 1 : 0; },
  };
  const set = (id, v) => { const d = ETT.def(id); if (d && SETTERS[d.kind]) SETTERS[d.kind](d, v); };
  const all = (kind) => R[kind] || [];

  // presets: a list of [id, value] applied in order (data, not code paths)
  const PRESETS = [
    { name: 'World 2 (Auto-Trade)', set: [['world', 1], ['emerald', 1e6]] },
    { name: 'World 5 (crafting)', set: [['world', 4], ['emerald', 1e20]] },
    { name: 'World 7 (fishing)', set: [['world', 6], ['emerald', 1e40]] },
    { name: '1e308 ready (Eternity)', set: [['world', 20], ['emerald', '1.79e308']] },
    { name: 'After 1st Eternity', set: [['eternity', 1], ['diamond', 1], ['emerald', 1e10]] },
    { name: 'Full tree (Break ready)', set: [['eternity', 25], ['diamond', 30], ['emerald', 1e10]], tree: true },
    { name: 'Broken (diamonds start)', set: [['eternity', 25], ['breakInfinity', 1], ['diamond', 1e6], ['emerald', '1e320'], ['world', 20]], tree: true },
    { name: 'Overworld mid (enchants)', set: [['eternity', 30], ['breakInfinity', 1], ['emerald', '1e450'], ['world', 20], ['diamond', 1e40], ['enchTable', 1], ['jukebox', 1]], tree: true },
    { name: '9 obsidian', set: [['eternity', 50], ['breakInfinity', 1], ['emerald', '1e450'], ['world', 20], ['crush', 9], ['obsidian', 9], ['diamond', '1e300'], ['enchTable', 1]], tree: true },
  ];
  function applyPreset(p) {
    ETT.S = ETT.freshState();
    p.set.forEach(([id, v]) => set(id, v));
    if (p.tree) all('treeNodes').forEach((n) => (ETT.S.tree[n.id] = 1));
    refresh();
  }
  function refresh() { ETT.invalidate(); ETT.ui.rebuild(); }

  // ------------------------------------------------------------ panel
  function build() {
    const h = ETT.ui.h;
    const out = h('div', { class: 'dbg-out' });
    const say = (t) => (out.textContent = t);
    const speedBtns = [1, 10, 100, 1000].map((s) => h('button', { class: 'btn small', onclick: () => { DBG.speed = s; say(`Speed ×${s}`); } }, `×${s}`));
    const skip = [[60, '+1m'], [600, '+10m'], [3600, '+1h'], [36000, '+10h']].map(([s, l]) =>
      h('button', { class: 'btn small', onclick: () => { ETT.simulate(s, 20000); ETT.ui.update(); say(`Skipped ${U.fmtTime(s)}`); } }, l));

    const kinds = Object.keys(SETTERS);
    const kindSel = h('select', {}, ...kinds.map((k) => h('option', { value: k }, k)));
    const idSel = h('select', {});
    const val = h('input', { type: 'text', placeholder: 'value e.g. 1e400', size: 12 });
    const fillIds = () => {
      idSel.innerHTML = '';
      all(kindSel.value).forEach((d) => idSel.append(h('option', { value: d.id }, `${d.name || d.id} (${d.id})`)));
      showCur();
    };
    const showCur = () => { const v = ETT.def(idSel.value) ? ETT.g.get(idSel.value) : ''; val.value = typeof v === 'object' ? U.fmt(v) : String(v); };
    kindSel.onchange = fillIds; idSel.onchange = showCur;
    const setBtn = h('button', { class: 'btn small', onclick: () => { set(idSel.value, val.value.trim()); refresh(); say(`${idSel.value} = ${val.value}`); } }, 'Set');

    const presetSel = h('select', {}, ...PRESETS.map((p, i) => h('option', { value: i }, p.name)));
    const presetBtn = h('button', { class: 'btn small', onclick: () => { applyPreset(PRESETS[presetSel.value]); say(`Preset: ${PRESETS[presetSel.value].name}`); } }, 'Load');
    const wipe = h('button', { class: 'btn small danger', onclick: () => { ETT.save.wipe(); refresh(); say('Debug save wiped'); } }, 'Wipe debug save');
    const hide = h('button', { class: 'btn small', onclick: () => box.classList.toggle('min') }, '–');

    const box = h('div', { id: 'debug' },
      h('div', { class: 'dbg-head' }, h('b', {}, '🛠 DEBUG (separate save)'), hide),
      h('div', { class: 'dbg-body' },
        h('div', {}, 'Speed ', ...speedBtns),
        h('div', {}, 'Skip ', ...skip),
        h('div', {}, 'Preset ', presetSel, presetBtn),
        h('div', {}, kindSel, idSel),
        h('div', {}, val, setBtn),
        h('div', {}, wipe), out));
    document.body.append(box);
    fillIds();
  }
  addEventListener('load', () => setTimeout(build, 0));
})();
