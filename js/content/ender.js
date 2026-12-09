/*
 * CONTENT: The End — Ender Power (Antimatter Dimensions "Infinity Power" analogue). Needs Break Infinity.
 * Four End structures bought with Eternal Points form their own cascade; the first produces Ender Power,
 * which multiplies ALL production by power^ender.exp.
 * Purchases are permanent; each Eternity drops the amounts back to what you bought and empties the Ender Power.
 */
(function () {
  const D = ETT.define;
  const BAL = Object.assign({ exp: 2, tierRate: 0.2, buyMult: 1.5 }, ((globalThis.ETT_TUNE || {}).ender || {}));
  const broken = (g) => g.get('breakInfinity') >= 1;
  const reached = (e) => (g) => broken(g) && g.B(g.best('emerald')).gte(e);

  const powerMult = (g) => g.B(g.get('enderPower')).max(1).pow(g.stat('ender.exp', BAL.exp));
  D.resource({
    id: 'enderPower', name: 'Ender Power', short: 'EnP', icon: '🟣', cls: 'ender', resetBy: ['eternity'],
    unlock: broken,
    effects: [{ stat: 'gen.all.mult', value: (n, g) => powerMult(g) }],
  });

  const TIERS = [
    { id: 'enderEye', name: 'Eye of Ender', icon: '👁️', desc: 'Stares into the void. Produces Ender Power.', target: 'enderPower', rate: 1, cost: [1, 10], at: '1e308' },
    { id: 'endPortal', name: 'End Portal', icon: '🌀', desc: 'Calls Eyes of Ender.', target: 'enderEye', cost: [100, 1e2], at: '1e450' },
    { id: 'endGateway', name: 'End Gateway', icon: '🌌', desc: 'Opens End Portals.', target: 'endPortal', cost: [1e4, 1e3], at: '1e700' },
    { id: 'endCity', name: 'End City', icon: '🏯', desc: 'Builds End Gateways.', target: 'endGateway', cost: [1e8, 1e4], at: '1e1100' },
  ];
  TIERS.forEach((t) => D.generator({
    id: t.id, panel: 'theEnd', name: t.name, icon: t.icon, desc: t.desc,
    unlock: reached(t.at), lockText: `Reach ${t.at} emeralds to unlock.`,
    cost: { currency: 'ep', base: t.cost[0], mult: t.cost[1], step: 1 },
    produces: { target: t.target, rate: t.rate || BAL.tierRate },
    milestone: { every: 1, mult: BAL.buyMult }, // each purchase ×1.5
    allStat: 'ender.all.mult', // NOT gen.all.mult: Ender Power feeds that, so it would boost itself
    keepBought: true, resetBy: ['eternity'], maxAll: false, autobuy: false,
  }));

  D.achievement({ id: 'a_ender', icon: '🟣', name: 'The End?', desc: 'Buy an Eye of Ender.', check: (g) => g.bought('enderEye') >= 1 });
  D.achievement({ id: 'a_endCity', icon: '🏯', name: 'Free The End', desc: 'Buy an End City.', check: (g) => g.bought('endCity') >= 1,
    effects: [{ stat: 'ender.exp', op: 'add', value: () => 0.5 }], rewardText: 'Ender Power exponent +0.5' });

  // describe for the header / inventory
  ETT.def('enderPower').describe = (n, g) => `All production ×${g.fmt(powerMult(g))}`;
})();
