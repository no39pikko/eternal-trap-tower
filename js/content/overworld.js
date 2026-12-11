/*
 * CONTENT: The Overworld — what you do with diamonds after Break Infinity.
 *  - Diamonds come from Eternity (eternity.js) and stop at 1e308 — the diamond wall.
 *  - Enchanting (paid in diamonds, levels I–V) and a Jukebox with music discs (a small bonus).
 *  - 1e308 diamonds crush into 1 Obsidian (diamonds AND an Eternity-style reset). 10 Obsidian light the Nether Portal.
 * Enchants, discs and obsidian are permanent.
 */
(function () {
  const D = ETT.define;
  const BAL = Object.assign({ obsidianMult: 10, portalCost: 10 },
    ((globalThis.ETT_TUNE || {}).overworld || {}));
  const broken = (g) => g.get('breakInfinity') >= 1;
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  const obsidianBonus = (n, g) => Math.pow(BAL.obsidianMult, n * (1 + g.stat('obsidian.power', 0)));

  D.resource({
    id: 'obsidian', name: 'Obsidian', short: 'Obs', icon: '🟪', cls: 'obsidian',
    unlock: (g) => g.get('obsidian') > 0 || g.get('crush') >= 1,
  });

  // ------------------------------------------------------------ Enchanting (diamonds, I–V)
  const ENCHANTS = [
    { id: 'enchEfficiency', name: 'Efficiency', icon: '⛏️', desc: 'Diamonds from Eternity ×3 per level.', cost: [1e3, 1e8],
      effects: [{ stat: 'diamond.gain', value: (l) => Math.pow(3, l) }], show: (l) => `Diamonds ×${Math.pow(3, l)}` },
    { id: 'enchFortune', name: 'Fortune', icon: '🍀', desc: 'Diamond effect exponent +0.25 per level.', cost: [1e10, 1e20],
      effects: [{ stat: 'diamond.exp', op: 'add', value: (l) => 0.25 * l }], show: (l, g) => `Diamond effect ^${ETT.diamondExp(g)}` },
    { id: 'enchLooting', name: 'Looting', icon: '🗡️', desc: 'Butcher trade rate ×1e10 per level.', cost: [1e20, 1e25],
      effects: [{ stat: 'butcher.eff', value: (l) => Math.pow(1e10, l) }], show: (l) => `Trade ×1e${10 * l}` },
    { id: 'enchSharpness', name: 'Sharpness', icon: '⚔️', desc: 'Trap Towers ^1.02 per level.', cost: [1e30, 1e30],
      effects: [{ stat: 'gen.tt.mult', op: 'pow', value: (l) => Math.pow(1.02, l) }], show: (l) => `Trap Towers ^${Math.pow(1.02, l).toFixed(3)}` },
    { id: 'enchMending', name: 'Mending', icon: '❤️‍🩹', desc: 'Obsidian boosts diamonds twice as hard.', cost: [1e100, 1], max: 1,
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
    unlock: broken,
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
    desc: 'Pour lava over a diamond wall. Your diamonds and everything an Eternity resets are gone — the tree, Break Infinity, enchantments and discs stay. You get 1 Obsidian.',
    alsoResets: ['eternity'],
    unlock: broken,
    requirement: (g) => ({ id: 'diamond', by: 'resource', need: ETT.def('diamond').cap(g) }),
    gain: { resource: 'obsidian', amount: () => 1 },
    effects: [{ stat: 'diamond.gain', value: (n, g) => obsidianBonus(n, g) }],
    describe: (n, g) => [`+1 Obsidian`, `Every Obsidian ever mined: diamonds ×${BAL.obsidianMult}` + (n ? ` (now ×${g.fmt(obsidianBonus(n, g))})` : '')],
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
