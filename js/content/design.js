/*
 * CONTENT: the Trap Tower design (one floor seen from above).
 * Cells start empty (nothing stands there). Floor has to be built too; mobs spawn on dry floor — each dry cell
 * rolls on its own, so every hole or channel costs some spawns. The whole grid is buildable; the rising block
 * price is the only limit (a tight budget means long thin designs).
 * The design is kept through New World (and Eternity).
 * Zombies wander slowly and fall into holes. Skeletons (only after the first Eternity) never step into a hole:
 * only water carries them in.
 * Water flows up to 7 blocks inside sunken channels; nothing climbs back out of a channel.
 * The design's measured kills/min decide how well NEW Trap Towers work (older ones keep their rate).
 * Zombies drop rotten flesh, skeletons drop bones.
 */
(function () {
  const D = ETT.define;
  const BAL = Object.assign({
    size: 11, mobCap: 8, spawnPerCell: 1 / 60,
    // price per block type: base × growth^(how many of that type you already have, beyond the free ones)
    costs: { floor: [10, 1.3], wall: [100, 1.5], channel: [1e6, 2], hole: [100, 1.8], water: [1e50, 1e3] },
    refKpm: 35, // kills/min that count as ×1 (the free starting design makes ~6.5 → ×0.18; a full 11×11 hole grid ~50 → ×1.4)
  }, ((globalThis.ETT_TUNE || {}).design || {}));
  const mid = Math.floor(BAL.size / 2);

  D.design({
    id: 'tower', panel: 'designer', name: 'Trap Tower Design', generator: 'tt',
    w: BAL.size, h: BAL.size, empty: 'air',
    blocks: {
      air:     { name: 'Erase', icon: '⬛', color: '#141217', walk: false, desc: 'Nothing here. Mobs can not stand on it.' },
      floor:   { name: 'Floor', icon: '⬜', color: '#5a5650', walk: true, spawn: true, mats: { cobblestone: 1 }, desc: 'Dry floor: mobs spawn here.' },
      wall:    { name: 'Wall', icon: '🧱', color: '#8b8b8b', walk: false, mats: { cobblestone: 1 } },
      channel: { name: 'Channel', icon: '⬛', color: '#2b2620', walk: true, low: true, mats: { shovel: 1 }, desc: 'One block lower. Water flows here; nothing climbs out.' },
      hole:    { name: 'Hole', icon: '🕳️', color: '#050505', walk: true, low: true, kills: true, mats: { trapdoor: 1 }, desc: 'Mobs fall to the butcher below.' },
      water:   { name: 'Water Source', icon: '💧', color: '#2d5bd8', walk: true, low: true, source: true, mats: { 'water bucket': 1 }, desc: 'Flows 7 blocks along channels and pushes mobs.' },
    },
    mobs: {
      zombie:   { name: 'Zombie', color: '#4caf50', weight: 3, stepEvery: 1.6, avoidHoles: false, drop: 'flesh' },
      skeleton: { name: 'Skeleton', color: '#e8e8e8', weight: 2, stepEvery: 1.0, avoidHoles: true, drop: 'bone',
        unlock: (g) => g.get('eternity') >= 1 }, // no skeletons before the first 1e308
    },
    mobCap: BAL.mobCap, spawnPerCell: BAL.spawnPerCell, waterReach: 7, waterSpeed: 3,
    cost: { currency: 'emerald' },
    // everyone starts with a hole in a 3×3 patch of floor (free)
    start: [[mid, mid, 'hole'], ...[[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].map(([dx, dy]) => [mid + dx, mid + dy, 'floor'])],
    effects: [
      { stat: 'design.tower.zombie', value: () => ETT.designAvg('tower', 'zombie') / refKpm() },
      { stat: 'design.tower.skeleton', value: () => ETT.designAvg('tower', 'skeleton') / refKpm() },
    ],
  });

  // per-type prices (data above)
  for (const [id, [base, growth]] of Object.entries(BAL.costs)) ETT.def('tower').blocks[id].cost = { base, growth };

  // ×1 = refKpm kills/min (or, if refKpm is null, whatever the starting design makes)
  let ref = BAL.refKpm;
  function refKpm() {
    if (ref) return ref;
    const d = ETT.def('tower'), s = ETT.designSim(d, (() => { const gr = Array.from({ length: d.h }, () => Array(d.w).fill(d.empty)); d.start.forEach(([x, y, b]) => (gr[y][x] = b)); return gr; })(), ((seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; })(12345), ['zombie']);
    for (let t = 0; t < d.measureSeconds; t += 0.1) s.step(0.1);
    return (ref = Math.max(0.01, (s.kills.zombie || 0) / (d.measureSeconds / 60)));
  }
  ETT.designRef = refKpm;

  // Trap Towers: flesh follows zombie kills of the design they were built with
  const tt = ETT.def('tt');
  tt.produces = Object.assign({}, tt.produces, { rateStat: 'design.tower.zombie' });
  tt.desc = 'A dark sky tower built from your current design. Mobs fall, flesh drops.';
})();
