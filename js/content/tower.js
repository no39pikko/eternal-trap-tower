/*
 * CONTENT: the core loop — resources, the Butcher, Trap Towers and their production chains.
 * Tweak numbers here; the engine never needs to change.
 *
 * Chains (Antimatter-Dimensions style cascade, each tier feeds the one below):
 *   TT Builder Generator -> TT Builder -> Trap Tower -> Rotten Flesh -> (Butcher) -> Emerald
 *   Spawner Generator    -> Spawner    -> multiplies Trap Tower output
 */
(function () {
  const D = ETT.define;
  const W = ['world', 'eternity']; // things wiped by a New World (and by Eternity)
  const BAL = Object.assign({ autoTradeWorld: 1 }, ((globalThis.ETT_TUNE || {}).tower || {})); // worlds reached before Auto-Trade
  const autoTradeOpen = (g) => g.get('world') >= BAL.autoTradeWorld || g.get('eternity') >= 1;
  const spawnerEffect = (g) => g.output('spawner').add(1).pow(0.5 * g.stat('spawner.power')); // Big: can pass 1e308

  // ------------------------------------------------------------ resources
  D.resource({ id: 'emerald', name: 'Emeralds', short: 'EM', icon: '🟩', start: 10, resetBy: W, cls: 'emerald' });
  D.resource({ id: 'flesh', name: 'Rotten Flesh', short: 'RF', icon: '🍖', start: 0, resetBy: W, cls: 'flesh' });

  // ------------------------------------------------------------ butcher (converter)
  D.converter({
    id: 'butcher', panel: 'butcher', name: 'Butcher', icon: '🔪',
    desc: 'Trades rotten flesh for emeralds.',
    from: 'flesh', to: 'emerald',
    baseRate: 30,                 // flesh per 1 emerald before upgrades
    rateStat: 'butcher.eff',      // rate is divided by this stat
    hotkey: 'c',
    auto: {
      unlock: autoTradeOpen,
      unlockText: `Reach World ${BAL.autoTradeWorld + 1} to unlock Auto-Trade.`,
      baseInterval: 10, intervalStat: 'butcher.interval', minInterval: 0.1,
    },
    resetBy: W,
  });

  // ------------------------------------------------------------ upgrades
  D.upgrade({
    id: 'butcherLevel', panel: 'butcher', name: 'Butcher Level', icon: '🔪',
    desc: 'Better trade rate.',
    cost: { currency: 'emerald', base: 20, mult: 12, scaleStart: 80, scaleMult: 1.08 },
    effects: [{ stat: 'butcher.eff', value: (lvl, g) => Math.pow(1.25, g.softcap(lvl, 120, 0.6)) }],
    describe: (lvl, g) => `Trade rate ×${g.fmt(g.stat('butcher.eff'))}`,
    resetBy: W, maxAll: true,
  });
  D.upgrade({
    id: 'tradeSpeed', panel: 'butcher', name: 'Auto-Trade Speed', icon: '⏱️',
    desc: 'The butcher trades more often.',
    unlock: (g) => autoTradeOpen(g) && g.get('eternity') === 0, // after an Eternity trading is always max speed
    cost: { currency: 'emerald', base: 200, mult: 4 },
    maxLevel: 21,
    effects: [{ stat: 'butcher.interval', value: (lvl) => Math.pow(0.8, lvl) }],
    describe: (lvl, g) => `Trades every ${g.fmt(ETT.convInterval(ETT.def('butcher')))}s`,
    resetBy: W, maxAll: true,
  });
  D.upgrade({
    id: 'ttLevel', panel: 'production', name: 'Trap Tower Level', icon: '⬆️',
    desc: 'Speeds up the whole tower: multiplies ALL production (like tickspeed). Softcapped past level 100.',
    cost: { currency: 'emerald', base: 1000, mult: 10, scaleStart: 120, scaleMult: 1.05 },
    effects: [{
      stat: 'gen.all.mult',
      value: (lvl, g) => g.stat('ttLevel.base', 1.125).pow(g.softcap(lvl, 100, 0.75)),
    }],
    describe: (lvl, g) => `×${g.fmt(g.stat('ttLevel.base', 1.125), 3)} per level → ×${g.fmt(g.stat('ttLevel.base', 1.125).pow(g.softcap(lvl, 100, 0.75)))}` + (lvl > 100 ? ' (softcapped)' : ''),
    resetBy: W, maxAll: true, hotkey: 't',
  });

  // ------------------------------------------------------------ generators (order = display order)
  D.generator({
    id: 'tt', panel: 'production', name: 'Trap Tower', icon: '🗼',
    desc: 'A dark sky tower. Mobs fall, flesh drops.',
    cost: { currency: 'emerald', base: 10, mult: 1e3, step: 10 },
    produces: { target: 'flesh', rate: 10 },
    milestone: { every: 10, mult: 2 },
    resetBy: W, hotkey: '1',
  });
  D.generator({
    id: 'builder', panel: 'production', name: 'TT Builder', icon: '🔨',
    desc: 'Builds Trap Towers for free.',
    unlock: (g) => g.bought('tt') >= 1,
    cost: { currency: 'emerald', base: 100, mult: 1e4, step: 10 },
    produces: { target: 'tt', rate: 0.5 },
    milestone: { every: 10, mult: 2 },
    resetBy: W, hotkey: '2',
  });
  D.generator({
    id: 'builderGen', panel: 'production', name: 'TT Builder Generator', icon: '🏗️',
    desc: 'Recruits TT Builders.',
    unlock: (g) => g.bought('builder') >= 1,
    cost: { currency: 'emerald', base: 1e4, mult: 1e5, step: 10 },
    produces: { target: 'builder', rate: 0.5 },
    milestone: { every: 10, mult: 2 },
    resetBy: W, hotkey: '3',
  });
  D.generator({
    id: 'spawner', panel: 'production', name: 'Spawner', icon: '🕸️',
    desc: 'Mob spawners boost every Trap Tower.',
    unlock: (g) => g.get('world') >= 1,
    lockText: 'Reach World 2 to unlock Spawners.',
    cost: { currency: 'emerald', base: 1e6, mult: 1e6, step: 10 },
    milestone: { every: 10, mult: 2 },
    // effect = sqrt(1 + amount × own multipliers), raised to 'spawner.power' (catalysts)
    effects: [{ stat: 'gen.tt.mult', value: (amt, g) => spawnerEffect(g) }],
    describe: (amt, g) => `Trap Tower output ×${g.fmt(spawnerEffect(g))}` + (ETT.activeBuff && ETT.activeBuff('catalyst') ? ` — ${ETT.activeBuff('catalyst').def.name} ^${g.stat('spawner.power')}, ${g.fmt(ETT.activeBuff('catalyst').left, 0)}s left` : ''),
    resetBy: W, hotkey: '4',
  });
  D.generator({
    id: 'spawnerGen', panel: 'production', name: 'Spawner Generator', icon: '⚙️',
    desc: 'Assembles Spawners.',
    unlock: (g) => g.get('world') >= 2,
    lockText: 'Reach World 3 to unlock Spawner Generators.',
    cost: { currency: 'emerald', base: 1e9, mult: 1e8, step: 10 },
    produces: { target: 'spawner', rate: 0.5 },
    milestone: { every: 10, mult: 2 },
    resetBy: W, hotkey: '5',
  });
})();
