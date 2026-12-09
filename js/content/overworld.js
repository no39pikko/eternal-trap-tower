/*
 * CONTENT: The Overworld — Diamonds (the Antimatter Dimensions "Infinity Power" slot). Needs Break Infinity.
 *  - Mining gear is traded from villagers for emeralds and forms its own cascade; Iron Pickaxes dig Diamonds.
 *  - Diamonds multiply ALL production by diamonds^diamond.exp. They stop at 1e308 — the diamond wall.
 *  - Enchanting (paid in diamonds, levels I–V) and a Jukebox with music discs (a small bonus).
 *  - 1e308 diamonds crush into 1 Obsidian: diamonds, gear AND an Eternity-style reset. 10 Obsidian light the Nether Portal.
 * Diamonds and gear survive Eternity; enchants, discs and obsidian are permanent.
 */
(function () {
  const D = ETT.define;
  const BAL = Object.assign({
    exp: 2, tierRate: 0.2, buyMult: 2, diamondCap: ETT.util.MAX, obsidianMult: 10, portalCost: 10,
  }, ((globalThis.ETT_TUNE || {}).overworld || {}));
  const broken = (g) => g.get('breakInfinity') >= 1;
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

  // ------------------------------------------------------------ Diamonds & Obsidian
  const diamondMult = (g) => g.B(g.get('diamond')).max(1).pow(g.stat('diamond.exp', BAL.exp));
  D.resource({
    id: 'diamond', name: 'Diamonds', short: 'Dia', icon: '💎', cls: 'diamond', resetBy: ['crush'],
    unlock: broken, cap: () => BAL.diamondCap,
    effects: [{ stat: 'gen.all.mult', value: (n, g) => diamondMult(g) }],
    describe: (n, g) => `All production ×${g.fmt(diamondMult(g))}`,
  });
  D.resource({
    id: 'obsidian', name: 'Obsidian', short: 'Obs', icon: '🟪', cls: 'obsidian',
    unlock: (g) => g.get('obsidian') > 0 || g.get('crush') >= 1,
  });

  // ------------------------------------------------------------ Mining gear (villager trades, emeralds)
  const TIERS = [
    { id: 'ironPickaxe', name: 'Iron Pickaxe', icon: '⛏️', desc: 'Sold by the Toolsmith. Digs Diamonds.', target: 'diamond', rate: 1, cost: ['1e310', 1e3] },
    { id: 'miner', name: 'Villager Miner', icon: '🧑‍🌾', desc: 'A villager who swings Iron Pickaxes all day. Makes more of them.', target: 'ironPickaxe', cost: ['1e340', 1e4] },
    { id: 'mineshaft', name: 'Mineshaft', icon: '🕳️', desc: 'Abandoned tunnels full of villager miners.', target: 'miner', cost: ['1e420', 1e5] },
    { id: 'quarry', name: 'Quarry', icon: '🏗️', desc: 'Strips the world down to bedrock. Opens Mineshafts.', target: 'mineshaft', cost: ['1e550', 1e6] },
  ];
  TIERS.forEach((t) => D.generator({
    id: t.id, panel: 'mine', name: t.name, icon: t.icon, desc: t.desc,
    unlock: (g) => broken(g) && g.B(g.best('emerald')).gte(t.cost[0]), lockText: `Reach ${t.cost[0]} emeralds to trade for it.`,
    cost: { currency: 'emerald', base: t.cost[0], mult: t.cost[1], step: 1 },
    produces: { target: t.target, rate: t.rate || BAL.tierRate },
    milestone: { every: 1, mult: BAL.buyMult },
    allStat: 'mine.all.mult', // NOT gen.all.mult: Diamonds feed that, so they would boost themselves
    resetBy: ['crush'], maxAll: false,
  }));

  // ------------------------------------------------------------ Enchanting (diamonds, I–V)
  const ENCHANTS = [
    { id: 'enchEfficiency', name: 'Efficiency', icon: '⛏️', desc: 'Mining gear ×3 per level.', cost: [1e3, 1e8],
      effects: [{ stat: 'mine.all.mult', value: (l) => Math.pow(3, l) }], show: (l) => `Gear ×${Math.pow(3, l)}` },
    { id: 'enchFortune', name: 'Fortune', icon: '🍀', desc: 'Diamond effect exponent +0.25 per level.', cost: [1e10, 1e20],
      effects: [{ stat: 'diamond.exp', op: 'add', value: (l) => 0.25 * l }], show: (l, g) => `Diamonds ^${g.stat('diamond.exp', BAL.exp)}` },
    { id: 'enchLooting', name: 'Looting', icon: '🗡️', desc: 'Eternal Points ×2 per level.', cost: [1e20, 1e25],
      effects: [{ stat: 'ep.gain', value: (l) => Math.pow(2, l) }], show: (l) => `EP ×${Math.pow(2, l)}` },
    { id: 'enchSharpness', name: 'Sharpness', icon: '⚔️', desc: 'Trap Towers ^1.02 per level.', cost: [1e30, 1e30],
      effects: [{ stat: 'gen.tt.mult', op: 'pow', value: (l) => Math.pow(1.02, l) }], show: (l) => `Trap Towers ^${Math.pow(1.02, l).toFixed(3)}` },
    { id: 'enchMending', name: 'Mending', icon: '❤️‍🩹', desc: 'Obsidian boosts gear twice as hard.', cost: [1e100, 1], max: 1,
      effects: [{ stat: 'obsidian.power', op: 'add', value: (l) => l }], show: (l) => (l ? 'Obsidian bonus squared' : '') },
  ];
  ENCHANTS.forEach((e) => D.upgrade({
    id: e.id, panel: 'enchanting', name: e.name, icon: e.icon, desc: e.desc,
    unlock: (g) => g.get('enchTable') >= 1,
    cost: { currency: 'diamond', base: e.cost[0], mult: e.cost[1] }, maxLevel: e.max || 5, autobuy: false,
    effects: e.effects,
    describe: (l, g) => (l ? `${e.name} ${ROMAN[l]} — ${e.show(l, g)}` : 'Not enchanted'),
  }));
  D.upgrade({
    id: 'enchTable', panel: 'enchanting', name: 'Enchanting Table', icon: '📖',
    desc: 'Unlocks enchantments. Enchantment levels go from I to V.',
    unlock: (g) => g.B(g.best('diamond')).gte(1),
    cost: { currency: 'diamond', base: 100, mult: 1 }, maxLevel: 1, autobuy: false,
    describe: (l) => (l ? 'Built.' : ''),
  });

  // ------------------------------------------------------------ Jukebox (bonus) — discs play a tune in the browser
  D.upgrade({
    id: 'jukebox', panel: 'jukebox', name: 'Jukebox', icon: '📻', desc: 'Every music disc you own: all production ×2.',
    unlock: (g) => g.get('enchTable') >= 1,
    cost: { currency: 'diamond', base: 1e6, mult: 1 }, maxLevel: 1, autobuy: false,
    describe: (l) => (l ? 'Insert a disc and press play.' : ''),
  });
  // notes: semitones from A4 (null = rest), bpm. Original little tunes.
  const DISCS = [
    { id: 'discSky', name: 'Sky Tower Blues', icon: '💿', cost: 1e8, bpm: 110, wave: 'square',
      notes: [0, 3, 5, 6, 5, 3, 0, null, -2, 0, 3, 0, -5, null, 0, null] },
    { id: 'discCreeper', name: 'Creeper Waltz', icon: '💿', cost: 1e25, bpm: 150, wave: 'triangle',
      notes: [7, 4, 4, 5, 2, 2, 0, 4, 7, 7, 4, 4, 5, 2, 2, 0, null, null] },
    { id: 'discDust', name: 'Diamond Dust', icon: '💿', cost: 1e60, bpm: 160, wave: 'sine',
      notes: [12, 7, 4, 7, 12, 16, 12, 7, 11, 7, 2, 7, 11, 14, 11, null] },
    { id: 'discObsidian', name: 'Obsidian Lullaby', icon: '💿', cost: 1e150, bpm: 80, wave: 'sine',
      notes: [0, 7, 3, 7, -2, 5, 2, 5, -4, 3, 0, 3, -5, 2, -1, null] },
  ];
  DISCS.forEach((d) => D.upgrade({
    id: d.id, panel: 'jukebox', name: `Music Disc — ${d.name}`, icon: d.icon, desc: 'All production ×2 while you own it.',
    unlock: (g) => g.get('jukebox') >= 1,
    cost: { currency: 'diamond', base: d.cost, mult: 1 }, maxLevel: 1, autobuy: false,
    effects: [{ stat: 'gen.all.mult', value: (l) => Math.pow(2, l) }],
    disc: { bpm: d.bpm, wave: d.wave, notes: d.notes },
    action: { show: (l) => l >= 1, label: () => (ETT.music && ETT.music.playing === d.id ? '■ Stop' : '▶ Play'),
      run: () => ETT.music && ETT.music.toggle(d.id) },
  }));

  // ------------------------------------------------------------ Obsidian (1e308 diamonds) → Nether Portal
  D.prestige({
    id: 'crush', panel: 'obsidianPanel', name: 'Mine Obsidian', icon: '🟪',
    desc: 'Pour lava over a diamond wall. Diamonds, mining gear and everything an Eternity resets are gone — EP, the tree, enchantments and discs stay. You get 1 Obsidian.',
    alsoResets: ['eternity'],
    unlock: broken,
    requirement: () => ({ id: 'diamond', by: 'resource', need: BAL.diamondCap }),
    gain: { resource: 'obsidian', amount: () => 1 },
    effects: [{ stat: 'mine.all.mult', value: (n, g) => Math.pow(BAL.obsidianMult, n * (1 + g.stat('obsidian.power', 0))) }],
    describe: (n, g) => [`+1 Obsidian`, `Every Obsidian ever mined: gear ×${BAL.obsidianMult}` + (n ? ` (now ×${g.fmt(Math.pow(BAL.obsidianMult, n * (1 + g.stat('obsidian.power', 0))))})` : '')],
    rewardTitle: 'Reward:', actionLabel: () => 'Mine 1 Obsidian',
    countLabel: (n) => `Obsidian mined: ${n}`,
    hideCountAtZero: true,
  });
  D.upgrade({
    id: 'netherPortal', panel: 'obsidianPanel', name: 'Nether Portal', icon: '🔥',
    desc: `A frame of ${BAL.portalCost} Obsidian and a flint and steel.`,
    unlock: (g) => g.get('crush') >= 1,
    cost: { currency: 'obsidian', base: BAL.portalCost, mult: 1 }, maxLevel: 1, autobuy: false,
    describe: (l) => (l ? 'The portal hums. The Nether is coming in a future update.' : 'Light it to travel to the Nether.'),
  });

  // ------------------------------------------------------------ achievements
  const A = D.achievement;
  A({ id: 'a_diamond', icon: '💎', name: 'Diamonds!', desc: 'Mine a Diamond.', check: (g) => g.B(g.best('diamond')).gte(1) });
  A({ id: 'a_enchant', icon: '📖', name: 'Enchanter', desc: 'Enchant anything to level V.',
    check: (g) => ENCHANTS.some((e) => g.get(e.id) >= 5) });
  A({ id: 'a_disc', icon: '💿', name: 'Sound Of Music', desc: 'Own every music disc.', check: (g) => DISCS.every((d) => g.get(d.id) >= 1),
    effects: [{ stat: 'diamond.exp', op: 'add', value: () => 0.25 }], rewardText: 'Diamond exponent +0.25' });
  A({ id: 'a_obsidian', icon: '🟪', name: 'Ice Bucket Challenge', desc: 'Mine your first Obsidian.', check: (g) => g.get('crush') >= 1 });
  A({ id: 'a_nether', icon: '🔥', name: 'Into The Fire', desc: 'Light the Nether Portal.', check: (g) => g.get('netherPortal') >= 1 });
})();
