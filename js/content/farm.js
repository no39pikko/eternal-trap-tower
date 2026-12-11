/*
 * CONTENT: Farming (unlocked by the first Eternity).
 * Skeletons fall into the Trap Towers (see design.js): bones follow skeleton kills, and nobody buys bones.
 * Grind bones into bone meal, fertilize crops (faster growth AND bigger harvests), sell crops to the Farmer.
 * Crops are also the currency for farm upgrades, which are permanent.
 * Bones / bone meal reset each New World; the farm, crops and upgrades only reset on Eternity (upgrades never).
 */
(function () {
  const D = ETT.define, W = ['world', 'eternity'], E = ['eternity'];
  const BAL = Object.assign({ boneRate: 0.01, mealPerBone: 3, priceMult: 1 }, ((globalThis.ETT_TUNE || {}).farm || {}));
  const farmOpen = (g) => g.get('eternity') >= 1;

  // ------------------------------------------------------------ bones
  D.resource({ id: 'bone', name: 'Bones', short: 'Bones', icon: '🦴', resetBy: W, cls: 'bone', unlock: farmOpen });
  D.resource({ id: 'bonemeal', name: 'Bone Meal', icon: '🧂', header: false, inventory: true, group: 'farm', resetBy: W, desc: 'Fertilizer.' });
  // skeletons drop bones from every Trap Tower
  const tt = ETT.def('tt');
  // skeleton kills of the design (relative to the design's ×1 reference), like flesh follows zombies
  tt.produces = [].concat(tt.produces, { target: 'bone', rate: tt.produces.rate * BAL.boneRate, rateStat: 'design.tower.skeleton', unlock: farmOpen });

  D.recipe({
    id: 'grindBones', panel: 'farmTools', name: 'Grind Bones', icon: '🦴',
    desc: 'Bones → Bone Meal.',
    unlock: farmOpen,
    inputs: { bone: 1 }, outputs: { bonemeal: (g) => BAL.mealPerBone * g.stat('farm.meal') },
  });

  // ------------------------------------------------------------ the farm
  D.field({
    id: 'farm', panel: 'farm', name: 'Farm', fertilizer: 'bonemeal', fertFraction: 0.25,
    unlock: farmOpen,
    plots: (g) => 2 + g.get('farmPlots'),
    autoHarvest: (g) => g.get('hopper') >= 1,
    // the Farmer's prices follow the village economy (your trade-rate multipliers)
    effects: [{ stat: 'farm.price', value: (s, g) => g.stat('butcher.eff') * BAL.priceMult }],
    resetBy: E,
  });

  const CROPS = [
    { id: 'wheat',   name: 'Wheat',   icon: '🌾', grow: 30,  step: 0.25, price: 10,   unlock: null },
    { id: 'carrot',  name: 'Carrot',  icon: '🥕', grow: 60,  step: 0.2,  price: 40,   unlock: 'seedCarrot' },
    { id: 'potato',  name: 'Potato',  icon: '🥔', grow: 120, step: 0.15, price: 150,  unlock: 'seedPotato' },
    { id: 'pumpkin', name: 'Pumpkin', icon: '🎃', grow: 240, step: 0.1,  price: 600,  unlock: 'seedPumpkin' },
    { id: 'melon',   name: 'Melon',   icon: '🍉', grow: 480, step: 0.08, price: 2500, unlock: 'seedMelon' },
  ];
  CROPS.forEach((c) => {
    const item = 'crop_' + c.id;
    const unlock = c.unlock ? (g) => g.get(c.unlock) >= 1 : farmOpen;
    D.resource({ id: item, name: c.name, icon: c.icon, header: false, inventory: true, group: 'farm', resetBy: E,
      desc: `Sells for ${c.price} (× trade rate ÷ 30) emeralds.` });
    D.crop({ id: c.id, field: 'farm', name: c.name, icon: c.icon, item, growTime: c.grow, fertStep: c.step, yield: 1, unlock });
    D.converter({
      id: 'sell_' + c.id, panel: 'market', name: `Sell ${c.name}`, icon: c.icon, desc: '', verb: 'Sell',
      from: item, to: 'emerald', baseRate: 30 / c.price, rateStat: 'farm.price', unlock,
      auto: { unlock: (g) => g.get('marketStall') >= 1, unlockText: '', baseInterval: 0.5, minInterval: 0.5 },
    });
  });

  // ------------------------------------------------------------ farm upgrades (paid in crops, permanent)
  const U = (o) => D.upgrade(Object.assign({ panel: 'farmUpgrades', unlock: farmOpen, autobuy: false }, o));
  U({ id: 'farmPlots', name: 'Till More Land', icon: '🟫', desc: '+1 plot.', maxLevel: 7,
    cost: { currency: 'crop_wheat', base: 1e3, mult: 1e6 }, describe: (l) => `${2 + l} plots` });
  U({ id: 'marketStall', name: 'Market Stall', icon: '🏪', desc: 'Unlocks auto-selling crops.', maxLevel: 1,
    cost: { currency: 'crop_wheat', base: 1e12, mult: 1 } });
  U({ id: 'seedCarrot', name: 'Carrot Seeds', icon: '🥕', desc: 'Unlocks carrots.', maxLevel: 1, cost: { currency: 'crop_wheat', base: 1e8, mult: 1 } });
  U({ id: 'composter', name: 'Composter', icon: '🪣', desc: 'Bone meal per bone ×2 per level.', maxLevel: 5,
    unlock: (g) => g.get('seedCarrot') >= 1, cost: { currency: 'crop_carrot', base: 1e10, mult: 1e8 },
    effects: [{ stat: 'farm.meal', value: (l) => Math.pow(2, l) }], describe: (l) => `×${Math.pow(2, l)} bone meal` });
  U({ id: 'seedPotato', name: 'Potato Seeds', icon: '🥔', desc: 'Unlocks potatoes.', maxLevel: 1,
    unlock: (g) => g.get('seedCarrot') >= 1, cost: { currency: 'crop_carrot', base: 1e20, mult: 1 } });
  U({ id: 'fertileSoil', name: 'Fertile Soil', icon: '💧', desc: 'Crops grow ×1.5 faster per level.', maxLevel: 5,
    unlock: (g) => g.get('seedPotato') >= 1, cost: { currency: 'crop_potato', base: 1e25, mult: 1e10 },
    effects: [{ stat: 'field.farm.speed', value: (l) => Math.pow(1.5, l) }], describe: (l, g) => `Growth ×${g.fmt(Math.pow(1.5, l))}` });
  U({ id: 'seedPumpkin', name: 'Pumpkin Seeds', icon: '🎃', desc: 'Unlocks pumpkins.', maxLevel: 1,
    unlock: (g) => g.get('seedPotato') >= 1, cost: { currency: 'crop_potato', base: 1e40, mult: 1 } });
  U({ id: 'hopper', name: 'Hopper Harvester', icon: '🧺', desc: 'Ripe crops are harvested (and replanted) automatically.', maxLevel: 1,
    unlock: (g) => g.get('seedPumpkin') >= 1, cost: { currency: 'crop_pumpkin', base: 1e50, mult: 1 } });
  U({ id: 'seedMelon', name: 'Melon Seeds', icon: '🍉', desc: 'Unlocks melons.', maxLevel: 1,
    unlock: (g) => g.get('seedPumpkin') >= 1, cost: { currency: 'crop_pumpkin', base: 1e70, mult: 1 } });
  U({ id: 'farmerTrade', name: "Farmer's Favor", icon: '🧑‍🌾', desc: 'Crop prices ×2 per level.',
    unlock: (g) => g.get('seedMelon') >= 1, cost: { currency: 'crop_melon', base: 1e90, mult: 1e10 },
    effects: [{ stat: 'farm.price', value: (l) => Math.pow(2, l) }], describe: (l) => `Prices ×${Math.pow(2, l)}` });

  // ------------------------------------------------------------ achievements
  const A = ETT.define.achievement;
  A({ id: 'a_harvest', icon: '🌾', name: 'Green Thumb', desc: 'Harvest your first crop.', check: (g) => g.total('crop_wheat') > 0 });
  A({ id: 'a_melon', icon: '🍉', name: 'Melon Baron', desc: 'Harvest a melon.', check: (g) => g.total('crop_melon') > 0,
    effects: [{ stat: 'farm.price', value: () => 2 }], rewardText: 'Crop prices ×2' });
})();
