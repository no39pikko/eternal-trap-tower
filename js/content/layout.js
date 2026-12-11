/*
 * CONTENT: UI layout. Tabs hold panels; every definition with `panel: '<id>'` renders inside that panel.
 * Panel options: area 'main' | 'side', type (built-in panels: 'achievements', 'stats', 'options', 'inventory'),
 * include: [ids] to also show definitions that live in another panel, unlock(g), desc.
 */
(function () {
  const D = ETT.define;
  D.tab({ id: 'tower', name: 'Tower' });
  D.tab({ id: 'design', name: 'Design' });
  D.tab({ id: 'crafting', name: 'Crafting', unlock: (g) => g.get('world') >= 4 });
  D.tab({ id: 'fishing', name: 'Fishing', unlock: (g) => g.get('world') >= 6 });
  D.tab({ id: 'farm', name: 'Farm', unlock: (g) => g.get('eternity') >= 1 });
  D.tab({ id: 'eternity', name: 'Eternity', unlock: (g) => g.get('eternity') >= 1 });
  D.tab({ id: 'overworld', name: 'Overworld', unlock: (g) => g.get('breakInfinity') >= 1 });
  D.tab({ id: 'achievements', name: 'Achievements' });
  D.tab({ id: 'stats', name: 'Statistics' });
  D.tab({ id: 'options', name: 'Options' });

  // Tower
  D.panel({ id: 'eternity', tab: 'tower', title: 'Eternity', area: 'side' });
  D.panel({ id: 'world', tab: 'tower', title: 'New World', area: 'side',
    unlock: (g) => g.get('world') >= 1 || g.bought('tt') >= 20 });
  D.panel({ id: 'butcher', tab: 'tower', title: 'The Butcher', area: 'side' });
  D.panel({ id: 'production', tab: 'tower', title: 'Production', area: 'main', maxAll: true });

  // Design
  D.panel({ id: 'designer', tab: 'design', title: 'Trap Tower Design', area: 'full',
    desc: 'Draw a blueprint for free and watch mobs run through it, then Build it for the cost difference. Mobs spawn on dry floor; get them into a hole. Every hole is floor that no longer spawns. New Trap Towers use the built design.' });

  // Crafting
  D.panel({ id: 'workbench', tab: 'crafting', title: 'Crafting Table', area: 'main',
    desc: 'Catalysts eat a LOT of rotten flesh. Pause Auto-Trade to stockpile it.' });
  D.panel({ id: 'spawnerSlot', tab: 'crafting', title: 'Spawner Catalyst Slot', area: 'side',
    desc: 'Insert a catalyst to supercharge every Spawner for a while. Only one at a time.' });
  D.panel({ id: 'craftTrade', tab: 'crafting', title: 'The Butcher', area: 'side', include: ['butcher'] });
  D.panel({ id: 'craftInv', tab: 'crafting', title: 'Inventory', area: 'side', type: 'inventory' });

  // Fishing
  D.panel({ id: 'pond', tab: 'fishing', title: 'Fishing', area: 'main' });
  D.panel({ id: 'fishInv', tab: 'fishing', title: 'Inventory', area: 'side', type: 'inventory' });

  // Farm
  D.panel({ id: 'farm', tab: 'farm', title: 'Farm', area: 'main',
    desc: 'Skeletons drop bones now. Grind them, fertilize your crops (faster AND bigger harvests), sell to the Farmer.' });
  D.panel({ id: 'farmTools', tab: 'farm', title: 'Composting', area: 'side' });
  D.panel({ id: 'market', tab: 'farm', title: 'The Farmer', area: 'side',
    desc: 'Crop prices follow your trade rate.' });
  D.panel({ id: 'farmUpgrades', tab: 'farm', title: 'Farm Upgrades', area: 'full', desc: 'Paid in crops. Permanent.' });
  D.panel({ id: 'farmInv', tab: 'farm', title: 'Barn', area: 'side', type: 'inventory', group: 'farm' });

  // Eternity
  D.panel({ id: 'etree', tab: 'eternity', title: 'Eternity Tree', type: 'tree', tree: 'eternity',
    desc: 'Spend diamonds. A node needs every node it is connected to above it. Bought nodes are permanent.' });
  D.panel({ id: 'eternityShop', tab: 'eternity', title: 'Eternal Upgrades', area: 'full', include: ['epMult', 'breakInfinity'] });
  // Overworld (after Break Infinity)
  D.panel({ id: 'obsidianPanel', tab: 'overworld', title: 'Obsidian', area: 'side',
    desc: 'Diamonds stop at 1e308. Crush that wall into 1 Obsidian (starts the climb over, like an Eternity). 10 Obsidian → the Nether.' });
  D.panel({ id: 'enchanting', tab: 'overworld', title: 'Enchanting', area: 'main', desc: 'Paid in diamonds. Permanent.' });
  D.panel({ id: 'jukebox', tab: 'overworld', title: 'Jukebox', area: 'side' });

  D.panel({ id: 'ach', tab: 'achievements', title: 'Achievements', type: 'achievements' });
  D.panel({ id: 'stat', tab: 'stats', title: 'Statistics', type: 'stats' });
  D.panel({ id: 'opt', tab: 'options', title: 'Options', type: 'options' });
})();
