/*
 * CONTENT: Crafting — Spawner Catalysts (unlocked at World 5).
 * Catalysts are crafted from huge piles of rotten flesh (pause Auto-Trade to stockpile),
 * then inserted into the Spawners: for a while the Spawner effect is raised to a power.
 * Catalysts (stock and the active one) are KEPT through New World — craft late in a world, use early in the next.
 * Grades I–III use flesh only; IV–V also need Crystals from fishing.
 */
(function () {
  const D = ETT.define, W = ['world'];
  const UNLOCK_WORLD = 4;   // prestige count → "World 5"
  const CRYSTAL_WORLD = 6;  // "World 7" (fishing)

  // grade table — edit here to rebalance
  const GRADES = [
    { n: 1, roman: 'I',   flesh: 1e20, prev: 0, crystal: 0,  power: 1.1,  duration: 60 },
    { n: 2, roman: 'II',  flesh: 1e30, prev: 2, crystal: 0,  power: 1.2,  duration: 90 },
    { n: 3, roman: 'III', flesh: 1e45, prev: 2, crystal: 0,  power: 1.35, duration: 120 },
    { n: 4, roman: 'IV',  flesh: 1e60, prev: 1, crystal: 8,  power: 1.55, duration: 150 },
    { n: 5, roman: 'V',   flesh: 1e90, prev: 1, crystal: 30, power: 1.8,  duration: 180 },
  ];
  const TUNE = (globalThis.ETT_TUNE || {}).catalysts || {}; // balance-sim overrides: { powers: [], flesh: [], durations: [] }
  GRADES.forEach((gr, i) => ['power', 'flesh', 'duration'].forEach((k) => { if (TUNE[k + 's']) gr[k] = TUNE[k + 's'][i]; }));

  const ICONS = ['🧪', '⚗️', '🔮', '💠', '🌟'];
  GRADES.forEach((gr, i) => {
    const item = `catalyst${gr.n}`;
    const unlock = gr.crystal ? (g) => g.get('world') >= CRYSTAL_WORLD : (g) => g.get('world') >= UNLOCK_WORLD;

    D.resource({ id: item, name: `Catalyst ${gr.roman}`, icon: ICONS[i], header: false, inventory: true, unlock, resetBy: ['eternity'] }); // kept through New World, not Eternity

    const inputs = { flesh: (g) => gr.flesh * g.stat('catalyst.cost') };
    if (gr.prev) inputs[`catalyst${gr.n - 1}`] = gr.prev;
    if (gr.crystal) inputs.crystal = gr.crystal;
    D.recipe({
      id: `craft_${item}`, panel: 'workbench', name: `Catalyst ${gr.roman}`, icon: ICONS[i],
      desc: `Spawner effect ^${gr.power} for ${gr.duration}s.`,
      inputs, outputs: { [item]: 1 }, unlock,
    });

    D.buff({
      id: `buff_${item}`, panel: 'spawnerSlot', name: `Catalyst ${gr.roman}`, icon: ICONS[i],
      item, group: 'catalyst', duration: gr.duration, unlock, resetBy: ['eternity'],
      effects: [{ stat: 'spawner.power', value: () => gr.power }],
      describe: () => `Spawner effect ^${gr.power} for ${gr.duration}s`,
    });
  });
})();
