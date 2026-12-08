/*
 * CONTENT: achievements and the final goal.
 * Each achievement: { id, name, desc, check(g), effects?, rewardText? }
 * Small permanent multipliers — the AD trick that makes every milestone feel like progress.
 */
(function () {
  const A = ETT.define.achievement;
  const mult = (stat, x) => [{ stat, value: () => x }];

  A({ id: 'a_firstTT', icon: '🗼', name: 'Build It And They Will Fall', desc: 'Build your first Trap Tower.', check: (g) => g.bought('tt') >= 1 });
  A({ id: 'a_trade', icon: '🔪', name: 'Fresh Off The Bone', desc: 'Trade with the Butcher.', check: (g) => g.total('emerald') > 10 });
  A({ id: 'a_tt10', icon: '🗼', name: 'Skyline', desc: 'Own 10 bought Trap Towers.', check: (g) => g.bought('tt') >= 10,
    effects: mult('gen.tt.mult', 1.1), rewardText: 'Trap Towers ×1.1' });
  A({ id: 'a_builder', icon: '🔨', name: 'Outsourcing', desc: 'Hire a TT Builder.', check: (g) => g.bought('builder') >= 1 });
  A({ id: 'a_builderGen', icon: '🏗️', name: 'Middle Management', desc: 'Buy a TT Builder Generator.', check: (g) => g.bought('builderGen') >= 1,
    effects: mult('gen.all.mult', 1.05), rewardText: 'All production ×1.05' });
  A({ id: 'a_auto', icon: '⏱️', name: 'Butcher On Retainer', desc: 'Unlock Auto-Trade.', check: (g) => g.get('butcherLevel') >= 3 });
  A({ id: 'a_e6', icon: '🟩', name: 'Village Millionaire', desc: 'Hold 1e6 emeralds.', check: (g) => g.get('emerald') >= 1e6 });
  A({ id: 'a_world1', icon: '🌍', name: 'Portal Hopper', desc: 'Travel to a New World.', check: (g) => g.get('world') >= 1,
    effects: mult('gen.all.mult', 1.1), rewardText: 'All production ×1.1' });
  A({ id: 'a_spawner', icon: '🕸️', name: 'Cage Match', desc: 'Buy a Spawner.', check: (g) => g.bought('spawner') >= 1 });
  A({ id: 'a_spawnerGen', icon: '⚙️', name: 'Industrial Spawning', desc: 'Buy a Spawner Generator.', check: (g) => g.bought('spawnerGen') >= 1,
    effects: mult('gen.spawner.mult', 2), rewardText: 'Spawners ×2' });
  A({ id: 'a_ttLv50', icon: '⬆️', name: 'Taller Than Bedrock', desc: 'Reach Trap Tower Level 50.', check: (g) => g.get('ttLevel') >= 50,
    effects: mult('gen.tt.mult', 1.5), rewardText: 'Trap Towers ×1.5' });
  A({ id: 'a_e50', icon: '🟩', name: 'Emerald Baron', desc: 'Hold 1e50 emeralds.', check: (g) => g.get('emerald') >= 1e50,
    effects: mult('butcher.eff', 1.5), rewardText: 'Trade rate ×1.5' });
  A({ id: 'a_world5', icon: '🌍', name: 'Multiverse Tourist', desc: 'Reach World 6.', check: (g) => g.get('world') >= 5,
    effects: mult('gen.all.mult', 1.25), rewardText: 'All production ×1.25' });
  A({ id: 'a_e100', icon: '🟩', name: 'Googol Green', desc: 'Hold 1e100 emeralds.', check: (g) => g.get('emerald') >= 1e100,
    effects: mult('gen.tt.mult', 2), rewardText: 'Trap Towers ×2' });
  A({ id: 'a_fastWorld', icon: '⚡', name: 'Speedrunner', desc: 'Reach a New World within 3 minutes of arriving.', check: (g) => g.best('fastest.world') > 0 && g.best('fastest.world') <= 180,
    effects: mult('gen.builder.mult', 2), rewardText: 'TT Builders ×2' });
  A({ id: 'a_ttLv150', icon: '⬆️', name: 'Into The Void', desc: 'Reach Trap Tower Level 150.', check: (g) => g.get('ttLevel') >= 150,
    effects: mult('gen.all.mult', 1.5), rewardText: 'All production ×1.5' });
  A({ id: 'a_world15', icon: '🌍', name: 'World Collector', desc: 'Reach World 16.', check: (g) => g.get('world') >= 15,
    effects: mult('gen.spawnerGen.mult', 3), rewardText: 'Spawner Generators ×3' });
  A({ id: 'a_e200', icon: '🟩', name: 'Emerald Singularity', desc: 'Hold 1e200 emeralds.', check: (g) => g.get('emerald') >= 1e200,
    effects: mult('gen.all.mult', 2), rewardText: 'All production ×2' });
  A({ id: 'a_e308', icon: '♾️', name: 'Eternal', desc: 'Hold 1e308 emeralds.', check: (g) => g.get('emerald') >= 1e308 });

  ETT.define.goal({
    id: 'eternal', name: 'Eternal Trap Tower',
    desc: 'Hold 1e308 emeralds.',
    resource: 'emerald', target: 1e308, // used by the header progress bar
    check: (g) => g.get('emerald') >= 1e308,
  });
})();
