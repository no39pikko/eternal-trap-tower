/*
 * Engine module: fields of plots where crops grow over time.
 *
 * field: { id, panel, name, plots(g) -> count, fertilizer (resource id), fertFraction (share of stock used per click),
 *          speedStat?, yieldStat?, autoHarvest(g)?, effects, resetBy }
 * crop:  { id, field, name, icon, item (resource given on harvest), growTime (s), fertStep (progress per fertilize),
 *          yield (items per 1 fertilizer invested, +1 base), unlock(g) }
 *
 * Plot state: { crop, progress 0..1, meal (fertilizer invested) }. Harvest gives  yield × (1 + meal) × yieldStat.
 */
(function () {
  const ETT = globalThis.ETT, R = ETT.registry, g = ETT.g, B = ETT.B;
  // plot.meal is a Big (fertilizer invested); saves store it as a number/string
  ETT.reviveHooks.push((S) => { for (const id in S.field) (S.field[id].plots || []).forEach((p) => (p.meal = B(p.meal || 0))); });

  ETT.registerKind('crops', { singular: 'crop', defaults: { effects: [] } });
  ETT.registerKind('fields', {
    singular: 'field', defaults: { effects: [], resetBy: [], fertFraction: 0.25 }, slot: 'field',
    fresh: () => ({ plots: [], seed: null, autoReplant: true }),
    keep: (o, f) => { f.seed = o.seed; f.autoReplant = o.autoReplant; },
    get: () => 1,
  });

  const st = (fieldId) => ETT.S.field[fieldId];
  ETT.cropsOf = (fieldId) => R.crops.filter((c) => c.field === fieldId);
  ETT.cropUnlocked = (c) => !c.unlock || c.unlock(g);
  ETT.plotCount = (f) => Math.max(0, Math.floor(f.plots(g)));
  /** Plot list, grown to the current plot count. */
  ETT.plots = function (fieldId) {
    const f = ETT.def(fieldId), s = st(fieldId), n = ETT.plotCount(f);
    while (s.plots.length < n) s.plots.push({ crop: null, progress: 0, meal: ETT.Big.ZERO });
    return s.plots.slice(0, n);
  };
  ETT.selectedSeed = function (fieldId) {
    const s = st(fieldId), crops = ETT.cropsOf(fieldId).filter(ETT.cropUnlocked);
    if (!crops.some((c) => c.id === s.seed)) s.seed = crops.length ? crops[0].id : null;
    return s.seed;
  };
  ETT.plotRipe = (p) => !!p.crop && p.progress >= 1;
  ETT.plotYield = (fieldId, p) => {
    const f = ETT.def(fieldId), c = ETT.def(p.crop);
    return B(p.meal).add(1).mul(c.yield).mul(ETT.stat(f.yieldStat || `field.${fieldId}.yield`));
  };

  ETT.plant = function (fieldId, i, cropId) {
    const p = ETT.plots(fieldId)[i];
    const c = ETT.def(cropId || ETT.selectedSeed(fieldId) || '');
    if (!p || p.crop || !ETT.cropUnlocked(c)) return false;
    Object.assign(p, { crop: c.id, progress: 0, meal: ETT.Big.ZERO });
    ETT.emit('plant', { fieldId, i, crop: c });
    return true;
  };
  /** Spend fertFraction of the fertilizer stock on one plot: more progress and more yield. */
  ETT.fertilize = function (fieldId, i, amount) {
    const f = ETT.def(fieldId), p = ETT.plots(fieldId)[i];
    if (!p || !p.crop || ETT.plotRipe(p)) return false;
    const have = ETT.S.res[f.fertilizer];
    if (have.lt(1)) return false;
    const use = B(amount != null ? amount : have.mul(f.fertFraction)).floor().max(1).min(have);
    ETT.S.res[f.fertilizer] = have.sub(use);
    p.meal = B(p.meal).add(use);
    p.progress = Math.min(1, p.progress + ETT.def(p.crop).fertStep);
    return true;
  };
  ETT.harvest = function (fieldId, i) {
    const p = ETT.plots(fieldId)[i];
    if (!p || !ETT.plotRipe(p)) return 0;
    const c = ETT.def(p.crop), amount = ETT.plotYield(fieldId, p);
    ETT.addRes(c.item, amount);
    Object.assign(p, { crop: null, progress: 0, meal: ETT.Big.ZERO });
    ETT.emit('harvest', { fieldId, i, crop: c, amount });
    if (st(fieldId).autoReplant) ETT.plant(fieldId, i, c.id);
    return amount;
  };
  // bulk helpers for buttons / hotkeys
  ETT.fieldAll = function (fieldId, action) {
    const plots = ETT.plots(fieldId), f = ETT.def(fieldId);
    if (action === 'fertilize') { // one share of the stock, split evenly over the growing plots
      const growing = plots.map((p, i) => i).filter((i) => plots[i].crop && !ETT.plotRipe(plots[i]));
      const each = ETT.S.res[f.fertilizer].mul(f.fertFraction).div(Math.max(1, growing.length)).floor();
      growing.forEach((i) => ETT.fertilize(fieldId, i, each));
      return;
    }
    plots.forEach((p, i) => (action === 'plant' ? ETT.plant(fieldId, i) : ETT.harvest(fieldId, i)));
  };

  ETT.tickHooks.push((dt) => {
    for (const f of R.fields) {
      if (!ETT.isUnlocked(f)) continue;
      const speed = ETT.stat(f.speedStat || `field.${f.id}.speed`);
      ETT.plots(f.id).forEach((p, i) => {
        if (!p.crop) return;
        if (p.progress < 1) p.progress = Math.min(1, p.progress + (dt / ETT.def(p.crop).growTime) * speed);
        else if (f.autoHarvest && f.autoHarvest(g)) ETT.harvest(f.id, i);
      });
    }
  });
})();
