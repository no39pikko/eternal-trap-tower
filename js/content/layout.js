/*
 * CONTENT: UI layout. Tabs hold panels; every definition with `panel: '<id>'` renders inside that panel.
 * Panel options: area 'main' | 'side', type (built-in panels: 'achievements', 'stats', 'options', 'inventory'),
 * include: [ids] to also show definitions that live in another panel, unlock(g), desc.
 */
(function () {
  const D = ETT.define;
  D.tab({ id: 'tower', name: 'Tower' });
  D.tab({ id: 'crafting', name: 'Crafting', unlock: (g) => g.get('world') >= 4 });
  D.tab({ id: 'fishing', name: 'Fishing', unlock: (g) => g.get('world') >= 6 });
  D.tab({ id: 'eternity', name: 'Eternity', unlock: (g) => g.get('eternity') >= 1 });
  D.tab({ id: 'achievements', name: 'Achievements' });
  D.tab({ id: 'stats', name: 'Statistics' });
  D.tab({ id: 'options', name: 'Options' });

  // Tower
  D.panel({ id: 'eternity', tab: 'tower', title: 'Eternity', area: 'side' });
  D.panel({ id: 'world', tab: 'tower', title: 'New World', area: 'side',
    unlock: (g) => g.get('world') >= 1 || g.bought('tt') >= 20 });
  D.panel({ id: 'butcher', tab: 'tower', title: 'The Butcher', area: 'side' });
  D.panel({ id: 'production', tab: 'tower', title: 'Production', area: 'main', maxAll: true });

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

  // Eternity
  D.panel({ id: 'etree', tab: 'eternity', title: 'Eternity Tree', type: 'tree', tree: 'eternity',
    desc: 'Spend Eternal Points. A node needs every node it is connected to above it. Bought nodes are permanent.' });
  D.panel({ id: 'eternityShop', tab: 'eternity', title: 'Eternal Upgrades', area: 'full', include: ['epMult'] });

  D.panel({ id: 'ach', tab: 'achievements', title: 'Achievements', type: 'achievements' });
  D.panel({ id: 'stat', tab: 'stats', title: 'Statistics', type: 'stats' });
  D.panel({ id: 'opt', tab: 'options', title: 'Options', type: 'options' });
})();
