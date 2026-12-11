/*
 * CONTENT: Fishing (unlocked at World 7).
 * Cast, wait for the bite, then click while the marker is in the green zone.
 * Perfect hits build a streak that improves loot. Drops: fish, crystals, enchanted books, the odd rotten flesh.
 * Enchanted books are permanent buffs (they survive New World) — only a future "sacrifice" layer will wipe them.
 */
(function () {
  const D = ETT.define;
  const UNLOCK_WORLD = 6;      // prestige count → "World 7"
  const BOOK_RESET = ['sacrifice'];
  const TUNE = (globalThis.ETT_TUNE || {}).fishing || {};
  const AUTO_ROD = Object.assign({ base: 1e6, mult: 1e5 }, TUNE.autoRod); // bought with diamonds (after Break Infinity)
  const BM = Object.assign({ looting: 1.5, fortune: 1.5, efficiency: 1.5 }, TUNE.books); // per-level multipliers

  // ------------------------------------------------------------ materials
  // Each fish is a tiny permanent buff — negligible by hand, it adds up once Auto-Fishing runs
  const FISH_BONUS = (TUNE.fishBonus != null ? TUNE.fishBonus : 0.001); // +0.1% all production per fish
  D.resource({ id: 'fish', name: 'Raw Fish', icon: '🐟', header: false, inventory: true,
    desc: `+${FISH_BONUS * 100}% all production each (stacks)`,
    effects: [{ stat: 'gen.all.mult', value: (n) => 1 + FISH_BONUS * n }],
    describe: (n, g) => `All production ×${g.fmt(1 + FISH_BONUS * n, 3)} (+${FISH_BONUS * 100}% per fish)` });
  D.resource({ id: 'crystal', name: 'Prismarine Crystal', icon: '💎', header: false, inventory: true, desc: 'Material for high-grade catalysts.' });

  // ------------------------------------------------------------ enchanted books (level = copies owned)
  const BOOKS = [
    { id: 'book_looting', name: 'Looting', desc: `Trap Towers ×${BM.looting} per level`, stat: 'gen.tt.mult', value: (n) => Math.pow(BM.looting, n) },
    { id: 'book_fortune', name: 'Fortune', desc: `Trade rate ×${BM.fortune} per level`, stat: 'butcher.eff', value: (n) => Math.pow(BM.fortune, n) },
    { id: 'book_efficiency', name: 'Efficiency', desc: `TT Builders & Generators ×${BM.efficiency} per level`, stat: ['gen.builder.mult', 'gen.builderGen.mult'], value: (n) => Math.pow(BM.efficiency, n) },
    { id: 'book_unbreaking', name: 'Unbreaking', desc: 'Catalyst duration ×1.25 per level', stat: 'buff.catalyst.duration', value: (n) => Math.pow(1.25, n) },
    { id: 'book_luck', name: 'Luck of the Sea', desc: 'Fishing luck +0.5 per level', stat: 'activity.fishing.luck', op: 'add', value: (n) => 0.5 * n },
    { id: 'book_lure', name: 'Lure', desc: 'Bites come 15% sooner per level', stat: 'activity.fishing.wait', value: (n) => Math.pow(0.85, n) },
  ];
  BOOKS.forEach((b) => {
    const stats = Array.isArray(b.stat) ? b.stat : [b.stat];
    D.resource({
      id: b.id, name: `Book: ${b.name}`, icon: '📕', header: false, inventory: true, cls: 'book', resetBy: BOOK_RESET,
      desc: b.desc,
      effects: stats.map((stat) => ({ stat, op: b.op, value: b.value })),
      describe: (n, g) => `Lv ${g.fmtInt(n)} — ${b.desc}`,
    });
  });

  // ------------------------------------------------------------ loot table (q = quality: good 1, perfect 2, + streak + luck)
  D.lootTable({
    id: 'fishingLoot',
    entries: [
      { weight: 25, give: { flesh: 1 } },
      { weight: 45, give: { fish: 1 } },
      { weight: (q) => 12 + 10 * q, give: { crystal: (q) => 1 + Math.floor(q / 2) } },
      { weight: (q) => 1 + 3 * q, pick: BOOKS.map((b) => b.id) },
    ],
  });

  // ------------------------------------------------------------ the activity
  D.activity({
    id: 'fishing', panel: 'pond', name: 'Fishing', icon: '🎣',
    unlock: (g) => g.get('world') >= UNLOCK_WORLD,
    loot: 'fishingLoot',
    wait: { min: 1.2, max: 3.5 },
    timing: { sweep: 0.9, zone: 0.2, perfect: 0.06 },
    grades: { good: { quality: 1, label: 'Good' }, perfect: { quality: 2, label: 'Perfect!' } },
    streak: { bonus: 0.2, max: 10 },
    hotkey: ' ',
    auto: {
      unlock: (g) => g.get('autoRod') >= 1,
      interval: (g) => 30 * Math.pow(0.8, g.get('autoRod') - 1),
      grade: 'good',
    },
  });

  D.upgrade({
    id: 'autoRod', panel: 'pond', name: 'Auto-Fishing Rod', icon: '🪝',
    desc: 'Fishes on its own (Good catches only). Levels speed it up. Paid in diamonds.',
    unlock: (g) => g.get('breakInfinity') >= 1,
    cost: { currency: 'diamond', base: AUTO_ROD.base, mult: AUTO_ROD.mult },
    autobuy: false,
    maxLevel: 10,
    describe: (lvl) => (lvl ? `One catch every ${ETT.util.fmt(30 * Math.pow(0.8, lvl - 1))}s` : 'Not built yet'),
    // kept through New World (fishing progress is never reset by worlds)
  });
})();
