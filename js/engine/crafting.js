/*
 * Engine module: recipes (crafting) and timed buffs (consumable items).
 * Generic — the actual recipes / catalysts live in js/content/.
 *
 * recipe: { id, panel, name, inputs: { resId: amount | (g) => amount }, outputs: { resId: amount }, unlock }
 * buff:   { id, panel, name, item (resource consumed), group (one active per group), duration (s),
 *           durationStat?, effects: [...] }   — effects use source 1 while active, 0 otherwise
 */
(function () {
  const ETT = globalThis.ETT, U = ETT.util, R = ETT.registry, g = ETT.g;

  // ------------------------------------------------------------ recipes
  ETT.registerKind('recipes', { singular: 'recipe', defaults: { effects: [] }, get: (d, S) => S.stats.totals['craft.' + d.id] || 0 });

  const amountOf = (v) => (typeof v === 'function' ? v(g) : v);
  ETT.recipeInputs = (d) => Object.entries(d.inputs).map(([id, v]) => [id, amountOf(v)]);
  /** How many times the recipe can be crafted right now. */
  ETT.craftable = function (d) {
    if (!ETT.isUnlocked(d)) return 0;
    let n = Infinity;
    for (const [id, need] of ETT.recipeInputs(d)) n = Math.min(n, need > 0 ? Math.floor(ETT.S.res[id] / need) : Infinity);
    return Number.isFinite(n) ? n : 0;
  };
  ETT.craft = function (id, qty = 1) {
    const d = ETT.def(id);
    const n = Math.min(qty, ETT.craftable(d));
    if (n <= 0) return 0;
    for (const [rid, need] of ETT.recipeInputs(d)) ETT.S.res[rid] = Math.max(0, ETT.S.res[rid] - need * n);
    for (const [rid, out] of Object.entries(d.outputs)) ETT.addRes(rid, amountOf(out) * n);
    ETT.S.stats.totals['craft.' + d.id] = (ETT.S.stats.totals['craft.' + d.id] || 0) + n;
    ETT.invalidate();
    ETT.emit('craft', { def: d, n });
    return n;
  };

  // ------------------------------------------------------------ buffs
  ETT.extraState.buffs = () => ({}); // group -> { id, left }
  const groupOf = (d) => d.group || d.id;
  ETT.registerKind('buffs', {
    singular: 'buff', defaults: { effects: [], resetBy: [] },
    get: (d, S) => { const a = S.buffs[groupOf(d)]; return a && a.id === d.id && a.left > 0 ? 1 : 0; },
    reset: (d, S) => { const a = S.buffs[groupOf(d)]; if (a && a.id === d.id) delete S.buffs[groupOf(d)]; },
  });
  ETT.buffDuration = (d) => d.duration * ETT.stat(d.durationStat || `buff.${groupOf(d)}.duration`);
  ETT.activeBuff = (group) => { const a = ETT.S.buffs[group]; return a && a.left > 0 ? { def: ETT.def(a.id), left: a.left } : null; };
  ETT.canActivate = (d) => ETT.isUnlocked(d) && ETT.S.res[d.item] >= 1;
  /** Consume one item and start the buff. Replaces whatever is active in the same group. */
  ETT.activateBuff = function (id) {
    const d = ETT.def(id);
    if (!ETT.canActivate(d)) return false;
    ETT.S.res[d.item] -= 1;
    ETT.S.buffs[groupOf(d)] = { id: d.id, left: ETT.buffDuration(d) };
    ETT.invalidate();
    ETT.emit('buffStart', d);
    return true;
  };
  ETT.tickHooks.push((dt) => {
    for (const grp in ETT.S.buffs) {
      const a = ETT.S.buffs[grp];
      a.left -= dt;
      if (a.left <= 0) { delete ETT.S.buffs[grp]; ETT.invalidate(); ETT.emit('buffEnd', ETT.def(a.id)); }
    }
  });
})();
