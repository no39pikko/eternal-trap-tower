/*
 * CONTENT: New World — the first prestige layer (Dimension Boost / Galaxy analogue).
 * Resets everything tagged resetBy: ['world'] and gives permanent boosts.
 */
(function () {
  const BAL = {
    reqBase: 40,           // bought Trap Towers needed for the first New World
    reqPer: 15,            // + this per world already reached (was 12)
    reqQuad: 0,            // + this × worlds² (each world takes longer than the last, like AD galaxies)
    ttMultPer: 1.4,        // Trap Tower output × this per world (was 2.5 → 2 → 1.6; the design is kept instead)
    builderMultPer: 1.5,   // Builders & Builder Generators × this per world
    ttLevelBasePer: 0.0055,// + to TT Level multiplier per world (Galaxy-like) ...
    ttLevelSoftcap: Infinity,    // ... softcapped past this many worlds ...
    ttLevelSoftPow: 0.5,   // ... to this power
    autoAt: 20,            // worlds reached before Auto New World unlocks
  };
  Object.assign(BAL, (globalThis.ETT_TUNE || {}).world); // balance-sim overrides

  const need = (n) => Math.max(10, Math.floor(BAL.reqBase + BAL.reqPer * n + BAL.reqQuad * n * n + ETT.stat('world.req', 0)));
  const ttMult = () => BAL.ttMultPer + ETT.stat('world.ttMult', 0);
  const lvBonus = (n) => BAL.ttLevelBasePer * ETT.util.softcap(n, BAL.ttLevelSoftcap, BAL.ttLevelSoftPow);

  ETT.define.prestige({ rewardTitle: 'Next world:',
    id: 'world', panel: 'world', name: 'New World', icon: '🌍',
    desc: 'Abandon this world and travel to a new one. Everything resets, but towers are permanently stronger.',
    requirement: (g) => ({ id: 'tt', by: 'bought', need: need(g.get('world')) }),
    effects: [
      { stat: 'gen.tt.mult', value: (n) => ETT.B(ttMult()).pow(n) },
      { stat: 'gen.builder.mult', value: (n) => ETT.B(BAL.builderMultPer).pow(n) },
      { stat: 'gen.builderGen.mult', value: (n) => ETT.B(BAL.builderMultPer).pow(n) },
      { stat: 'ttLevel.base', op: 'add', value: (n) => lvBonus(n) },
    ],
    describe: (n, g) => [
      `Trap Towers ×${g.fmt(ETT.B(ttMult()).pow(n))} → ×${g.fmt(ETT.B(ttMult()).pow(n + 1))}`,
      `Builders ×${g.fmt(ETT.B(BAL.builderMultPer).pow(n))} → ×${g.fmt(ETT.B(BAL.builderMultPer).pow(n + 1))}`,
      `TT Level base +${lvBonus(n).toFixed(4)} → +${lvBonus(n + 1).toFixed(4)}`,
    ],
    countLabel: (n) => `World ${n + 1}`,
    // Autopilot: travel automatically once available (AD-style autobuyer) — keeps the late snowball from becoming click spam
    resetBy: ['eternity'],
    auto: { unlock: (g) => g.get('world') >= BAL.autoAt || g.stat('world.autoEarly', 0) > 0, unlockText: `Reach World ${BAL.autoAt + 1} to unlock Auto New World.` },
  });
})();
