/*
 * Engine module: loot tables and timing activities (fishing and any future click minigame).
 *
 * lootTable: { id, entries: [{ weight: n | (quality, g) => n, give: { resId: amount } } | { weight, pick: [resIds], amount }] }
 * activity:  { id, panel, name, loot (table id), unlock,
 *              wait: { min, max, stat },            seconds until a bite (stat multiplies)
 *              timing: { sweep, zone, perfect },     marker crosses the bar in `sweep` s; zone/perfect are bar fractions
 *              grades: { perfect: { quality }, good: { quality } },
 *              streak: { bonus, max },               consecutive perfect hits add quality
 *              luckStat,                             extra quality from effects
 *              auto: { unlock(g), interval(g), grade } }
 * The minigame itself is drawn by the UI; the engine only resolves results.
 */
(function () {
  const ETT = globalThis.ETT, g = ETT.g;

  ETT.registerKind('lootTables', { singular: 'lootTable' });
  ETT.registerKind('activities', {
    singular: 'activity', defaults: { effects: [], resetBy: [] }, slot: 'act',
    fresh: () => ({ catches: 0, streak: 0, autoTimer: 0, auto: true }),
    keep: (o, f) => { f.catches = o.catches; f.auto = o.auto; },
    get: (d, S) => S.act[d.id].catches,
  });

  const weightOf = (e, q) => Math.max(0, typeof e.weight === 'function' ? e.weight(q, g) : e.weight);

  /** Roll one drop from a loot table at the given quality. Returns [{ res, amount }]. */
  ETT.rollLoot = function (tableId, quality = 1, rand = Math.random) {
    const t = ETT.def(tableId);
    const entries = t.entries.filter((e) => !e.unlock || e.unlock(g));
    const total = entries.reduce((s, e) => s + weightOf(e, quality), 0);
    let r = rand() * total;
    const e = entries.find((x) => (r -= weightOf(x, quality)) < 0) || entries[entries.length - 1];
    let drops;
    if (e.pick) drops = [{ res: e.pick[Math.floor(rand() * e.pick.length)], amount: e.amount || 1 }];
    else drops = Object.entries(e.give).map(([res, amount]) => ({ res, amount: typeof amount === 'function' ? amount(quality, g) : amount }));
    drops.forEach((x) => ETT.addRes(x.res, x.amount));
    ETT.invalidate();
    return drops;
  };

  ETT.activityWait = (d) => {
    const w = d.wait;
    return (w.min + Math.random() * (w.max - w.min)) * ETT.stat(w.stat || `activity.${d.id}.wait`);
  };
  ETT.activityQuality = (d, gradeId) => {
    const st = ETT.S.act[d.id], gr = d.grades[gradeId];
    const streak = d.streak ? Math.min(st.streak, d.streak.max) * d.streak.bonus : 0;
    return gr.quality + streak + ETT.stat(d.luckStat || `activity.${d.id}.luck`, 0);
  };

  /** Resolve one attempt. gradeId: a key of d.grades, or 'miss'. */
  ETT.activityResult = function (id, gradeId) {
    const d = ETT.def(id), st = ETT.S.act[d.id];
    if (gradeId === 'miss' || !d.grades[gradeId]) {
      st.streak = 0;
      ETT.emit('activity', { def: d, grade: 'miss', drops: [] });
      return [];
    }
    const quality = ETT.activityQuality(d, gradeId);
    st.streak = gradeId === 'perfect' ? st.streak + 1 : 0;
    st.catches++;
    const drops = ETT.rollLoot(d.loot, quality);
    ETT.emit('activity', { def: d, grade: gradeId, quality, drops });
    return drops;
  };

  ETT.activityAutoOn = (d) => !!(d.auto && ETT.isUnlocked(d) && d.auto.unlock(g) && ETT.S.act[d.id].auto);
  ETT.tickHooks.push((dt) => {
    for (const d of ETT.registry.activities) {
      if (!ETT.activityAutoOn(d)) continue;
      const st = ETT.S.act[d.id];
      st.autoTimer += dt;
      const iv = d.auto.interval(g);
      while (st.autoTimer >= iv) { st.autoTimer -= iv; ETT.activityResult(d.id, d.auto.grade || 'good'); }
    }
  });
})();
