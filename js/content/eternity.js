/*
 * CONTENT: Eternity — the second prestige layer (AD "Big Crunch / Infinity" analogue).
 * Requires 1e308 emeralds. Resets everything except fishing progress and achievements,
 * and pays Diamonds (AD's Infinity Points) for the Eternity tree, Break Infinity, enchanting and more.
 * First Eternity permanently gives: max-speed Auto-Trade from the start + autobuyers.
 */
(function () {
  const D = ETT.define;
  const TARGET = 1e308;
  const BAL = Object.assign({ breakCost: 20, divisor: 308, offset: 0.75, exp: 2, wall: ETT.util.MAX },
    ((globalThis.ETT_TUNE || {}).eternity || {}));
  const broken = (g) => g.get('breakInfinity') >= 1;
  /** Diamonds for an Eternity right now. Before Break Infinity emeralds stop at 1e308 → 1 base diamond.
   *  After: 10^(log10(emeralds)/divisor − offset), the Antimatter Dimensions Infinity-Point formula. */
  const diamondGain = (g) => {
    const lg = g.B(g.get('emerald')).log10();
    const base = broken(g) && lg > 0 ? g.B(10).pow(lg / BAL.divisor - BAL.offset).floor().max(1) : g.B(1);
    return base.mul(g.stat('diamond.gain')).floor();
  };
  ETT.diamondGain = () => diamondGain(ETT.g);

  // Diamonds: the Eternity currency (AD's Infinity Points). Held diamonds also multiply ALL production.
  // They stop at 1e308 even after Break Infinity — that wall is crushed into Obsidian (overworld.js).
  ETT.diamondExp = (g) => g.stat('diamond.exp', BAL.exp);
  const diamondMult = (g) => g.B(g.get('diamond')).max(1).pow(ETT.diamondExp(g));
  D.resource({
    id: 'diamond', name: 'Diamonds', short: 'Dia', icon: '💎', cls: 'diamond', resetBy: ['crush'],
    formerIds: ['ep'], // saves from before diamonds replaced Eternal Points
    unlock: (g) => g.get('eternity') >= 1 || g.get('diamond') > 0,
    cap: () => BAL.wall,
    effects: [{ stat: 'gen.all.mult', value: (n, g) => diamondMult(g) }],
    describe: (n, g) => `All production ×${g.fmt(diamondMult(g))}`,
  });

  D.prestige({
    id: 'eternity', panel: 'eternity', name: 'Eternity', icon: '♾️',
    desc: 'Collapse everything into diamonds. Worlds, towers, emeralds and catalysts reset — fishing loot, books and achievements stay.',
    unlock: (g) => g.best('emerald') >= TARGET || g.get('eternity') >= 1,
    requirement: () => ({ id: 'emerald', by: 'resource', need: TARGET }),
    gain: { resource: 'diamond', amount: diamondGain },
    effects: [
      // perks of having done at least one Eternity
      { stat: 'butcher.interval', value: () => 1e-9 }, // Auto-Trade at max speed from the start (continuous)
    ],
    describe: (n, g) => [
      `+${g.fmt(diamondGain(g))} 💎 Diamond${diamondGain(g).eq(1) ? '' : 's'}` + (broken(g) ? ' (grows with emeralds past 1e308)' : ''),
      n === 0 ? 'Unlocks: max-speed Auto-Trade from the start' : null,
      n === 0 ? 'Unlocks: autobuyers for every tower & upgrade' : null,
      n === 0 ? 'Unlocks: the Eternity Tree' : null,
    ].filter(Boolean),
    rewardTitle: 'Rewards:',
    countLabel: (n) => `Eternity ${n}`,
    hideCountAtZero: true,
  });

  ETT.config.autobuy = { unlock: (g) => g.get('eternity') >= 1 };

  // ------------------------------------------------------------ Break Infinity
  // Until it is bought, every amount stops at ~1.8e308 (the old JavaScript limit). After: no limit (diamonds keep their wall).
  ETT.config.cap = (g) => (broken(g) ? Infinity : ETT.util.MAX);
  D.upgrade({
    id: 'breakInfinity', panel: 'eternity', name: 'Break Infinity', icon: '💥',
    desc: 'Emeralds can go past 1e308, and diamonds from Eternity then scale with your emeralds. Opens the Overworld.',
    unlock: (g) => g.get('eternity') >= 1 && ETT.treeNodes('eternity').every((n) => g.get(n.id)),
    cost: { currency: 'diamond', base: BAL.breakCost, mult: 1 }, maxLevel: 1, autobuy: false,
    describe: (lvl, g) => (lvl ? 'Infinity is broken.' : 'Needs the full Eternity Tree.'),
  });

  // repeatable diamond multiplier (AD "IP ×2")
  D.upgrade({
    id: 'epMult', panel: 'eternity', name: 'Diamond Doubler', icon: '✖️',
    desc: 'Double diamonds gained from Eternity.',
    unlock: (g) => g.get('eternity') >= 1,
    cost: { currency: 'diamond', base: 5, mult: 5 },
    effects: [{ stat: 'diamond.gain', value: (lvl) => Math.pow(2, lvl) }],
    describe: (lvl, g) => `Diamonds ×${g.fmt(Math.pow(2, lvl))}`,
    autobuy: false,
  });

  // ------------------------------------------------------------ Eternity tree
  // x = column (path), y = row (tier). requires = all listed nodes.
  const N = (o) => D.treeNode(Object.assign({ panel: 'etree', tree: 'eternity' }, o, { cost: { currency: 'diamond', amount: o.cost } }));

  // Tier 1 — 1 diamonds each
  N({ id: 't_tower1', pos: { x: 0, y: 0 }, cost: 1, icon: '🗼', name: 'Endless Towers', desc: 'Trap Towers ×100.',
    effects: [{ stat: 'gen.tt.mult', value: () => 100 }] });
  N({ id: 't_trade1', pos: { x: 1, y: 0 }, cost: 1, icon: '🔪', name: 'Butcher Guild', desc: 'Trade rate ×100.',
    effects: [{ stat: 'butcher.eff', value: () => 100 }] });
  N({ id: 't_world1', pos: { x: 2, y: 0 }, cost: 1, icon: '🌍', name: 'Wanderlust', desc: 'Auto New World is available from World 1.',
    effects: [{ stat: 'world.autoEarly', op: 'add', value: () => 1 }] });
  N({ id: 't_cat1', pos: { x: 3, y: 0 }, cost: 1, icon: '🧪', name: 'Stable Catalysts', desc: 'Catalysts last ×2 longer.',
    effects: [{ stat: 'buff.catalyst.duration', value: () => 2 }] });

  // Tier 2 — 2 diamonds
  N({ id: 't_tower2', pos: { x: 0, y: 1 }, cost: 2, requires: ['t_tower1'], icon: '⏳', name: 'Time Tower',
    desc: 'All production × sqrt(seconds in this Eternity).',
    effects: [{ stat: 'gen.all.mult', value: (o, g) => Math.max(1, Math.sqrt(g.layerTime('eternity'))) }],
    describe: (o, g) => `Currently ×${g.fmt(Math.max(1, Math.sqrt(g.layerTime('eternity'))))}` });
  N({ id: 't_trade2', pos: { x: 1, y: 1 }, cost: 2, requires: ['t_trade1'], icon: '⬆️', name: 'Cheap Levels', desc: 'Trap Tower Level cost grows ×6 per level instead of ×10.',
    effects: [{ stat: 'cost.ttLevel.scale', value: () => 0.6 }] });
  N({ id: 't_world2', pos: { x: 2, y: 1 }, cost: 2, requires: ['t_world1'], icon: '🚪', name: 'Shortcut Portal', desc: 'New World needs 15 fewer Trap Towers.',
    effects: [{ stat: 'world.req', op: 'add', value: () => -15 }] });
  N({ id: 't_cat2', pos: { x: 3, y: 1 }, cost: 2, requires: ['t_cat1'], icon: '⚗️', name: 'Efficient Alchemy', desc: 'Catalysts need ×1e-5 rotten flesh.',
    effects: [{ stat: 'catalyst.cost', value: () => 1e-5 }] });

  // Tier 3 — 3 diamonds
  N({ id: 't_tower3', pos: { x: 0, y: 2 }, cost: 3, requires: ['t_tower2'], icon: '🔨', name: 'Builder Brotherhood', desc: 'TT Builders & Builder Generators ×1,000.',
    effects: [{ stat: 'gen.builder.mult', value: () => 1e3 }, { stat: 'gen.builderGen.mult', value: () => 1e3 }] });
  N({ id: 't_trade3', pos: { x: 1, y: 2 }, cost: 3, requires: ['t_trade2'], icon: '🌌', name: 'Galactic Levels', desc: 'Trap Tower Level base +0.02.',
    effects: [{ stat: 'ttLevel.base', op: 'add', value: () => 0.02 }] });
  N({ id: 't_world3', pos: { x: 2, y: 2 }, cost: 3, requires: ['t_world2'], icon: '🗺️', name: 'World Memory', desc: 'Each New World multiplies Trap Towers by +1 more (×1.4 → ×2.4).',
    effects: [{ stat: 'world.ttMult', op: 'add', value: () => 1 }] });
  N({ id: 't_fish3', pos: { x: 3, y: 2 }, cost: 3, requires: ['t_cat2'], icon: '🎣', name: "Angler's Blessing", desc: 'Fishing luck +1.',
    effects: [{ stat: 'activity.fishing.luck', op: 'add', value: () => 1 }] });

  // Tier 4 — 5 diamonds, each needs two paths
  N({ id: 't_ep', pos: { x: 0.5, y: 3 }, cost: 5, requires: ['t_tower3', 't_trade3'], icon: '♾️', name: 'Diamond Harvest', desc: 'Diamonds from Eternity ×3.',
    effects: [{ stat: 'diamond.gain', value: () => 3 }] });
  N({ id: 't_spawner', pos: { x: 2.5, y: 3 }, cost: 5, requires: ['t_world3', 't_fish3'], icon: '🕸️', name: 'Spawner Ascension', desc: 'Spawner effect permanently ^1.15.',
    effects: [{ stat: 'spawner.power', value: () => 1.15 }] });

  // achievements for this layer
  ETT.define.achievement({ id: 'a_eternity1', icon: '♾️', name: 'Beyond The Void', desc: 'Reach Eternity.', check: (g) => g.get('eternity') >= 1 });
  ETT.define.achievement({ id: 'a_eternity5', icon: '♾️', name: 'Groundhog Tower', desc: 'Eternity 5 times.', check: (g) => g.get('eternity') >= 5,
    effects: [{ stat: 'diamond.gain', value: () => 2 }], rewardText: 'Diamonds ×2' });
  ETT.define.achievement({ id: 'a_break', icon: '💥', name: 'Infinity Is Just A Number', desc: 'Hold 1e309 emeralds.',
    check: (g) => g.B(g.get('emerald')).gte('1e309') });
  ETT.define.achievement({ id: 'a_e1000', icon: '🌌', name: 'Way Past The Void', desc: 'Hold 1e1000 emeralds.',
    check: (g) => g.B(g.get('emerald')).gte('1e1000'), effects: [{ stat: 'diamond.gain', value: () => 2 }], rewardText: 'Diamonds ×2' });
  ETT.define.achievement({ id: 'a_tree', icon: '🌳', name: 'Fully Grown', desc: 'Buy every Eternity Tree node.',
    check: (g) => ETT.treeNodes('eternity').every((n) => g.get(n.id)) });
})();
