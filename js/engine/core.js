/*
 * Eternal Trap Tower — generic incremental engine.
 * Contains NO game content. Everything (resources, generators, upgrades, converters,
 * prestige layers, achievements, goals, tabs, panels) is registered from js/content/*.js.
 */
(function () {
  const ETT = (globalThis.ETT = globalThis.ETT || {});
  const U = ETT.util, Big = ETT.Big, B = ETT.B;
  const isZero = (v) => (v instanceof Big ? v.isZero() : !v);
  ETT.isZero = isZero;

  // ---------------------------------------------------------------- registry
  const KINDS = ['resources', 'generators', 'upgrades', 'converters', 'prestiges', 'achievements', 'goals'];
  const R = (ETT.registry = { byId: {}, tabs: [], panels: [], all: [] });
  KINDS.forEach((k) => (R[k] = []));

  function define(kind, def) {
    if (!def || !def.id) throw new Error(`[ETT] ${kind} definition needs an id`);
    if (R.byId[def.id]) throw new Error(`[ETT] duplicate id "${def.id}"`);
    const d = Object.assign({}, KIND[kind].defaults, def, { kind, seq: R.all.length });
    R[kind].push(d);
    R.byId[d.id] = d;
    R.all.push(d);
    return d;
  }

  ETT.define = {
    tab: (d) => { R.tabs.push(Object.assign({ order: R.tabs.length }, d)); return d; },
    panel: (d) => { R.panels.push(Object.assign({ order: R.panels.length }, d)); return d; },
  };

  /**
   * Engine modules register definition kinds here. Options:
   *   singular  name for ETT.define.<singular>
   *   defaults  default fields merged into each definition
   *   slot      key in the save state (omit if the kind keeps no per-id state)
   *   fresh(d)  initial per-id state
   *   get(d,S)  the generic numeric value (used by g.get and as the effects source)
   *   keep(old, fresh, def)  copy player settings across a reset
   */
  const KIND = (ETT.kinds = {});
  ETT.registerKind = function (kind, o) {
    KIND[kind] = Object.assign({ defaults: {} }, o);
    R[kind] = R[kind] || [];
    ETT.define[o.singular] = (d) => define(kind, d);
  };
  ETT.registerKind('resources', { singular: 'resource', defaults: { start: 0, resetBy: [], header: true }, slot: 'res', fresh: (d) => B(d.start), get: (d, S) => S.res[d.id] });
  ETT.registerKind('generators', { singular: 'generator', defaults: { resetBy: [], milestone: null, maxAll: true, effects: [] }, slot: 'gen', fresh: () => ({ amount: Big.ZERO, bought: 0 }), get: (d, S) => S.gen[d.id].amount,
    // keepBought: a reset puts the amount back to what was bought (AD-style dimensions bought with a prestige currency)
    keep: (o, f, d) => { if (d.keepBought) { f.bought = o.bought; f.amount = B(o.bought); } } });
  ETT.registerKind('upgrades', { singular: 'upgrade', defaults: { resetBy: [], maxLevel: Infinity, maxAll: false, effects: [] }, slot: 'upg', fresh: () => 0, get: (d, S) => S.upg[d.id] });
  ETT.registerKind('converters', { singular: 'converter', defaults: { resetBy: [], effects: [] }, slot: 'conv', fresh: () => ({ timer: 0, auto: true }), keep: (o, f) => { f.auto = o.auto; } });
  ETT.registerKind('prestiges', { singular: 'prestige', defaults: { resetBy: [], effects: [], confirm: true }, slot: 'prestige', fresh: () => 0, get: (d, S) => S.prestige[d.id] });
  ETT.registerKind('achievements', { singular: 'achievement', defaults: { effects: [] }, get: (d, S) => (S.ach[d.id] ? 1 : 0) });
  ETT.registerKind('goals', { singular: 'goal', get: (d, S) => (S.goals[d.id] ? 1 : 0) });

  /** Engine modules can run code every tick (after production and converters). */
  ETT.tickHooks = [];
  /** Engine modules can repair loaded saves (e.g. turn stored numbers back into Bigs): fn(state) */
  ETT.reviveHooks = [];
  /** Engine modules can add top-level save state: ETT.extraState.key = () => initialValue */
  ETT.extraState = {};

  ETT.def = (id) => {
    const d = R.byId[id];
    if (!d) throw new Error(`[ETT] unknown id "${id}"`);
    return d;
  };

  // ---------------------------------------------------------------- events
  const listeners = {};
  ETT.on = (evt, fn) => (listeners[evt] = listeners[evt] || []).push(fn);
  ETT.emit = (evt, payload) => (listeners[evt] || []).forEach((fn) => fn(payload));

  // ---------------------------------------------------------------- state
  ETT.S = null;

  const freshEntry = (d) => (KIND[d.kind].fresh ? KIND[d.kind].fresh(d) : undefined);
  const slotOf = (d) => KIND[d.kind].slot;

  ETT.freshState = function () {
    const s = { version: 1, ach: {}, goals: {}, unlocked: {}, seen: {},
      stats: { played: 0, layerTime: {}, totals: {}, best: {} }, settings: { confirmPrestige: true, autoPrestige: {}, autobuy: {} }, lastTick: Date.now() };
    for (const k in KIND) if (KIND[k].slot) s[KIND[k].slot] = {};
    for (const k in ETT.extraState) s[k] = ETT.extraState[k]();
    R.all.forEach((d) => { if (slotOf(d)) s[slotOf(d)][d.id] = freshEntry(d); });
    R.prestiges.forEach((p) => (s.stats.layerTime[p.id] = 0));
    R.resources.forEach((r) => (s.stats.best[r.id] = B(r.start)));
    return s;
  };

  /** Merge a loaded save onto a fresh state so newly added content gets defaults. */
  ETT.mergeState = function (loaded) {
    const s = ETT.freshState();
    if (!loaded || typeof loaded !== 'object') return s;
    for (const slot of ['ach', 'goals', 'unlocked', 'seen']) Object.assign(s[slot], loaded[slot] || {});
    // per-definition state: only ids that still exist; objects are merged so new fields get defaults
    for (const k in KIND) {
      const slot = KIND[k].slot;
      if (!slot) continue;
      for (const id in loaded[slot] || {}) {
        if (!(id in s[slot])) continue;
        if (loaded[slot][id] == null) { if (slot === 'res') s.res[id] = U.MAX; continue; } // old saves wrote Infinity as null
        if (typeof s[slot][id] === 'object' && s[slot][id] !== null && !(s[slot][id] instanceof Big)) Object.assign(s[slot][id], loaded[slot][id]);
        else s[slot][id] = loaded[slot][id];
      }
    }
    for (const key in ETT.extraState) if (loaded[key]) Object.assign(s[key], loaded[key]);
    Object.assign(s.stats, loaded.stats || {});
    s.stats.layerTime = Object.assign({}, s.stats.layerTime, (loaded.stats || {}).layerTime);
    s.stats.totals = Object.assign({}, (loaded.stats || {}).totals);
    s.stats.best = Object.assign({}, (loaded.stats || {}).best);
    Object.assign(s.settings, loaded.settings || {});
    s.settings.autoPrestige = Object.assign({}, (loaded.settings || {}).autoPrestige);
    s.settings.autobuy = Object.assign({}, (loaded.settings || {}).autobuy);
    s.lastTick = loaded.lastTick || Date.now();
    // numbers come back as numbers / "1e400" strings: revive Bigs (old saves stored Infinity as null)
    for (const k in s.res) s.res[k] = s.res[k] === null ? B(U.MAX) : B(s.res[k]);
    for (const k in s.gen) s.gen[k].amount = B(s.gen[k].amount);
    for (const r of R.resources) {
      if (r.id in s.stats.totals) s.stats.totals[r.id] = B(s.stats.totals[r.id]);
      s.stats.best[r.id] = B(s.stats.best[r.id] || 0);
    }
    // a resource may list formerIds: amounts saved under an old id are added to it (content renames)
    for (const r of R.resources) for (const old of r.formerIds || []) {
      const v = (loaded.res || {})[old];
      if (v != null && !(old in s.res)) s.res[r.id] = s.res[r.id].add(B(v));
    }
    for (const f of ETT.reviveHooks) f(s);
    return s;
  };

  // ---------------------------------------------------------------- content API (passed to every content function)
  const g = (ETT.g = {
    /** Generic value of anything: resource amount, generator amount, upgrade level, prestige count, achievement 0/1. */
    get(id) {
      const d = ETT.def(id), K = KIND[d.kind];
      return K.get ? K.get(d, ETT.S) : 0;
    },
    bought: (id) => ETT.S.gen[id].bought,
    output: (id) => ETT.output(ETT.def(id)),
    stat: (name, base) => ETT.stat(name, base),
    unlocked: (id) => ETT.isUnlocked(ETT.def(id)),
    best: (key) => ETT.S.stats.best[key] || 0,
    total: (key) => ETT.S.stats.totals[key] || 0,
    B, Big, // big numbers: g.B(x).mul(y).pow(z) for values that may pass 1e308
    layerTime: (id) => ETT.S.stats.layerTime[id] || 0,
    played: () => ETT.S.stats.played,
    fmt: (x, d) => U.fmt(x, d),
    fmtInt: (x) => U.fmtInt(x),
    softcap: U.softcap,
  });

  // ---------------------------------------------------------------- stats / modifiers
  // Any definition can carry effects: [{ stat, op: 'mult'|'add'|'pow', value(source, g, def), always? }]
  // source = the def's own value (generator amount, upgrade level, prestige count, achievement 0/1).
  let effectIndex = null;
  function buildEffectIndex() {
    effectIndex = {};
    R.all.forEach((d) => (d.effects || []).forEach((e) => (effectIndex[e.stat] = effectIndex[e.stat] || []).push({ d, e })));
  }
  const sourceValue = (d) => g.get(d.id);
  let cache = {}, computing = {};
  ETT.invalidate = () => { cache = {}; };
  ETT.stat = function (name, base = 1) {
    const key = name + '|' + base;
    if (key in cache) return cache[key];
    if (!effectIndex) buildEffectIndex();
    if (computing[key]) throw new Error(`[ETT] circular stat "${name}"`);
    computing[key] = true;
    let add = 0, mult = Big.ONE, pow = 1; // stats are Bigs (valueOf → number for small ones)
    try {
      for (const { d, e } of effectIndex[name] || []) {
        const src = sourceValue(d);
        if (isZero(src) && !e.always) continue;
        const v = e.value(src, g, d);
        if (e.op === 'add') add += Number(v); else if (e.op === 'pow') pow *= Number(v); else mult = mult.mul(v);
      }
    } finally { delete computing[key]; }
    let out = B(base + add).mul(mult);
    if (pow !== 1) out = out.pow(pow);
    return (cache[key] = out);
  };
  /** List the sources feeding a stat (for tooltips / multiplier breakdowns). */
  ETT.statSources = function (name) {
    if (!effectIndex) buildEffectIndex();
    return (effectIndex[name] || []).filter(({ d, e }) => !isZero(sourceValue(d)) || e.always)
      .map(({ d, e }) => ({ def: d, op: e.op || 'mult', value: e.value(sourceValue(d), g, d) }));
  };

  // ---------------------------------------------------------------- unlocks
  ETT.isUnlocked = function (d) {
    if (!d.unlock) return true;
    const S = ETT.S;
    if (S.unlocked[d.id]) return true;
    if (d.unlock(g)) {
      S.unlocked[d.id] = true;
      const first = !S.seen[d.id];
      S.seen[d.id] = true;
      ETT.emit('unlock', { def: d, first });
      return true;
    }
    return false;
  };

  // ---------------------------------------------------------------- generators
  ETT.milestoneMult = function (d) {
    const m = d.milestone;
    if (!m) return Big.ONE;
    const steps = Math.floor(ETT.S.gen[d.id].bought / m.every);
    return ETT.stat(`gen.${d.id}.milestone`, m.mult).pow(steps);
  };
  // allStat: which "global" multiplier applies (default gen.all.mult). A separate chain gets its own, avoiding feedback loops.
  ETT.genMult = (d) => ETT.milestoneMult(d).mul(ETT.stat(`gen.${d.id}.mult`)).mul(ETT.stat(d.allStat || 'gen.all.mult'));
  ETT.output = (d) => ETT.S.gen[d.id].amount.mul(ETT.genMult(d));

  /** A generator's active outputs. produces: { target, rate, rateStat? } or an array of them, each with an optional unlock(g).
   *  rateStat: the rate is also multiplied by that stat (e.g. a design's measured kills). */
  ETT.outputsOf = (d) => (d.produces ? [].concat(d.produces).filter((p) => !p.unlock || p.unlock(g)) : []);
  ETT.prodRate = (p) => B(p.rate).mul(p.rateStat ? ETT.stat(p.rateStat) : 1);
  /** Per-second production flowing into `targetId` from all generators. */
  ETT.rateOf = function (targetId) {
    let r = Big.ZERO;
    for (const d of R.generators) for (const p of ETT.outputsOf(d)) if (p.target === targetId) r = r.add(ETT.output(d).mul(ETT.prodRate(p)));
    return r;
  };

  // ---------------------------------------------------------------- purchasing (generators & upgrades)
  function countOf(d) { return d.kind === 'generators' ? ETT.S.gen[d.id].bought : ETT.S.upg[d.id]; }
  ETT.countOf = countOf;
  ETT.isMaxed = (d) => d.kind === 'upgrades' && countOf(d) >= d.maxLevel;
  // cost.<id>.mult scales the whole price; cost.<id>.scale scales the per-step growth (mult)
  ETT.costAt = (d, n) => {
    const sc = ETT.stat(`cost.${d.id}.scale`);
    const c = sc.eq(1) ? d.cost : Object.assign({}, d.cost, { mult: B(d.cost.mult).mul(sc) });
    return U.costAt(c, n).mul(ETT.stat(`cost.${d.id}.mult`));
  };
  ETT.cost = (d) => (ETT.isMaxed(d) ? Big.INF : ETT.costAt(d, countOf(d)));
  // (a currency that hit true infinity would make Max All loop forever: refuse instead)
  ETT.canAfford = (d) => ETT.isUnlocked(d) && !ETT.isMaxed(d) && ETT.S.res[d.cost.currency].isFinite() && ETT.S.res[d.cost.currency].gte(ETT.cost(d));

  function buyOne(d) {
    if (!ETT.canAfford(d)) return false;
    const cur = d.cost.currency;
    ETT.S.res[cur] = ETT.S.res[cur].sub(ETT.cost(d)).max(0);
    if (d.kind === 'generators') { ETT.S.gen[d.id].bought++; ETT.S.gen[d.id].amount = ETT.S.gen[d.id].amount.add(1); }
    else ETT.S.upg[d.id]++;
    ETT.invalidate();
    return true;
  }
  /** Buy up to `qty` units. Returns how many were bought. */
  ETT.buy = function (id, qty = 1) {
    const d = ETT.def(id);
    let n = 0;
    while (n < qty && buyOne(d)) n++;
    if (n) ETT.emit('buy', { def: d, n });
    return n;
  };
  /** Units left until the next milestone (generators) — the AD "Until 10" button. */
  ETT.untilMilestone = (d) => (d.milestone ? d.milestone.every - (ETT.S.gen[d.id].bought % d.milestone.every) : 1);
  ETT.buyStep = (id) => ETT.buy(id, ETT.untilMilestone(ETT.def(id)));
  ETT.buyMax = (id) => ETT.buy(id, 100000);
  /** Cheapest-first purchase of everything flagged maxAll. */
  ETT.maxAll = function () {
    const list = R.all.filter((d) => d.maxAll && (d.kind === 'generators' || d.kind === 'upgrades'));
    let bought = 0;
    for (let i = 0; i < 100000; i++) {
      let best = null, bc = Big.INF;
      for (const d of list) {
        if (!ETT.canAfford(d)) continue;
        const c = ETT.cost(d);
        if (c.lt(bc)) { bc = c; best = d; }
      }
      if (!best) break;
      buyOne(best); bought++;
    }
    if (bought) ETT.emit('buy', { def: null, n: bought });
    return bought;
  };

  // ---------------------------------------------------------------- autobuyers
  // Content sets ETT.config.autobuy = { unlock(g) }. Every generator/upgrade with autobuy !== false gets a toggle (on by default).
  ETT.config = ETT.config || {};
  ETT.autobuyUnlocked = () => !!(ETT.config.autobuy && ETT.config.autobuy.unlock(g));
  ETT.canAutobuy = (d) => (d.kind === 'generators' || d.kind === 'upgrades') && d.autobuy !== false && (d.kind === 'generators' || d.maxAll);
  ETT.autobuyOn = (d) => ETT.S.settings.autobuy[d.id] !== false;
  ETT.runAutobuyers = function () {
    if (!ETT.autobuyUnlocked()) return;
    const list = R.all.filter((d) => ETT.canAutobuy(d) && ETT.autobuyOn(d));
    for (let i = 0; i < 100000; i++) { // cheapest first, like Max All
      let best = null, bc = Big.INF;
      for (const d of list) { if (!ETT.canAfford(d)) continue; const c = ETT.cost(d); if (c.lt(bc)) { bc = c; best = d; } }
      if (!best) break;
      buyOne(best);
    }
  };

  // ---------------------------------------------------------------- resources
  // Before Break Infinity everything stops at ~1.8e308. Content sets ETT.config.cap(g) -> limit (Big/number).
  ETT.cap = () => (ETT.config.cap ? ETT.config.cap(g) : U.MAX);
  // A resource may also set its own wall: cap(g) -> limit (e.g. diamonds stop at 1e308 even after Break Infinity).
  ETT.capped = (v, d) => {
    const c = ETT.cap(); let r = c === Infinity ? v : v.min(c);
    const own = d && d.cap ? d.cap(g) : Infinity;
    return own === Infinity ? r : r.min(own);
  };
  ETT.addRes = function (id, amt) {
    const S = ETT.S;
    S.res[id] = ETT.capped(S.res[id].add(amt), ETT.def(id));
    S.stats.totals[id] = B(S.stats.totals[id] || 0).add(amt);
    if (S.res[id].gt(S.stats.best[id] || 0)) S.stats.best[id] = S.res[id];
  };

  // ---------------------------------------------------------------- converters
  // { id, from, to, baseRate (from per 1 to), rateStat, auto: { unlock, baseInterval, intervalStat, minInterval } }
  ETT.convRate = (d) => B(d.baseRate).div(ETT.stat(d.rateStat || `conv.${d.id}.eff`));
  ETT.convPreview = (d) => ETT.S.res[d.from].div(ETT.convRate(d));
  ETT.convert = function (id) {
    const d = ETT.def(id), S = ETT.S;
    if (!ETT.isUnlocked(d)) return 0;
    const amt = S.res[d.from];
    if (amt.lte(0)) return 0;
    const gain = amt.div(ETT.convRate(d));
    S.res[d.from] = Big.ZERO;
    ETT.addRes(d.to, gain);
    ETT.invalidate();
    ETT.emit('convert', { def: d, gain });
    return gain;
  };
  ETT.autoUnlocked = (d) => !!(d.auto && (!d.auto.unlock || d.auto.unlock(g)));
  /** Auto-trade running at its fastest interval: converts every tick (continuous flow, no flicker). */
  ETT.convContinuous = (d) => !!(d.auto && ETT.isUnlocked(d) && ETT.autoUnlocked(d) && ETT.S.conv[d.id].auto &&
    ETT.convInterval(d) <= (d.auto.continuousAt != null ? d.auto.continuousAt : d.auto.minInterval || 0));
  ETT.convInterval = (d) => Math.max(d.auto.minInterval || 0, d.auto.baseInterval * ETT.stat(d.auto.intervalStat || `conv.${d.id}.interval`));

  // ---------------------------------------------------------------- prestige layers
  // { id, requirement(g) -> { id, by: 'bought'|'amount'|'resource', need }, resetBy, effects }
  ETT.prestigeReq = (d) => d.requirement(g);
  ETT.reqProgress = function (req) {
    const d = ETT.def(req.id);
    if (d.kind === 'generators') return req.by === 'amount' ? ETT.S.gen[req.id].amount : ETT.S.gen[req.id].bought;
    return g.get(req.id);
  };
  ETT.canPrestige = (d) => ETT.isUnlocked(d) && B(ETT.reqProgress(ETT.prestigeReq(d))).gte(ETT.prestigeReq(d).need);

  function resetDef(d) {
    const S = ETT.S;
    const slot = slotOf(d), K = KIND[d.kind];
    if (slot) {
      const fresh = freshEntry(d);
      if (K.keep) K.keep(S[slot][d.id], fresh, d); // keep player toggles
      S[slot][d.id] = fresh;
    }
    if (K.reset) K.reset(d, S);
    delete S.unlocked[d.id];
  }
  /** Reset everything whose resetBy includes layerId. Used by prestige and usable by future layers. */
  ETT.resetLayer = function (layerId) {
    R.all.forEach((d) => { if ((d.resetBy || []).includes(layerId)) resetDef(d); });
    ETT.S.stats.layerTime[layerId] = 0;
    // a higher layer also resets the timers of the layers it wipes
    R.prestiges.forEach((p) => { if ((p.resetBy || []).includes(layerId)) ETT.S.stats.layerTime[p.id] = 0; });
    ETT.invalidate();
  };
  /** Optional prestige currency: gain: { resource, amount(g) } */
  ETT.prestigeGain = (d) => (d.gain ? B(d.gain.amount(g)).max(0) : Big.ZERO);
  ETT.prestige = function (id) {
    const d = ETT.def(id);
    if (!ETT.canPrestige(d)) return false;
    const time = ETT.S.stats.layerTime[id];
    const gain = ETT.prestigeGain(d); // computed before the reset wipes what it is based on
    ETT.S.prestige[id]++;
    const key = `fastest.${id}`;
    if (!ETT.S.stats.best[key] || time < ETT.S.stats.best[key]) ETT.S.stats.best[key] = time;
    ETT.resetLayer(id);
    (d.alsoResets || []).forEach((l) => ETT.resetLayer(l)); // e.g. a layer that also performs a lower layer's reset
    if (!gain.isZero()) ETT.addRes(d.gain.resource, gain);
    ETT.emit('prestige', { def: d, count: ETT.S.prestige[id], time, gain });
    return true;
  };

  // ---------------------------------------------------------------- achievements & goals
  function checkAchievements() {
    for (const a of R.achievements) {
      if (ETT.S.ach[a.id]) continue;
      if (a.check(g)) { ETT.S.ach[a.id] = true; ETT.invalidate(); ETT.emit('achievement', a); }
    }
    for (const gl of R.goals) {
      if (ETT.S.goals[gl.id]) continue;
      if (gl.check(g)) { ETT.S.goals[gl.id] = { time: ETT.S.stats.played }; ETT.emit('goal', gl); }
    }
  }

  // ---------------------------------------------------------------- tick
  ETT.tick = function (dt) {
    const S = ETT.S;
    if (dt <= 0) return;
    S.stats.played += dt;
    for (const k in S.stats.layerTime) S.stats.layerTime[k] += dt;
    ETT.invalidate();

    // production: compute all rates first (AD style), then apply
    const deltas = [];
    for (const d of R.generators) {
      if (!d.produces || S.gen[d.id].amount.isZero()) continue;
      for (const p of ETT.outputsOf(d)) deltas.push([p.target, ETT.output(d).mul(ETT.prodRate(p)).mul(dt)]);
    }
    for (const [target, amt] of deltas) {
      const td = ETT.def(target);
      if (td.kind === 'resources') ETT.addRes(target, amt);
      else if (td.kind === 'generators') S.gen[target].amount = ETT.capped(S.gen[target].amount.add(amt));
    }
    ETT.invalidate();

    // automatic converters
    for (const d of R.converters) {
      if (!ETT.isUnlocked(d) || !ETT.autoUnlocked(d) || !S.conv[d.id].auto) continue;
      const c = S.conv[d.id];
      c.timer += dt;
      const iv = ETT.convInterval(d);
      if (ETT.convContinuous(d)) { c.timer = 0; ETT.convert(d.id); continue; }
      if (c.timer >= iv) { c.timer = iv > 0 ? c.timer % iv : 0; ETT.convert(d.id); }
    }

    for (const f of ETT.tickHooks) f(dt);
    ETT.runAutobuyers();

    // automatic prestige (opt-in toggle once the layer's auto.unlock is met)
    for (const d of R.prestiges) {
      if (ETT.autoUnlocked(d) && S.settings.autoPrestige[d.id] && ETT.canPrestige(d)) ETT.prestige(d.id);
    }

    R.all.forEach((d) => d.unlock && ETT.isUnlocked(d));
    checkAchievements();
    S.lastTick = Date.now();
  };

  /** Run a long span of time (offline progress) in bounded chunks. */
  ETT.simulate = function (seconds, maxSteps = 2000) {
    if (seconds <= 0) return;
    const steps = Math.min(maxSteps, Math.max(1, Math.ceil(seconds / 0.05)));
    const dt = seconds / steps;
    for (let i = 0; i < steps; i++) ETT.tick(dt);
  };

  ETT.init = function (loaded) {
    buildEffectIndex();
    ETT.S = loaded ? ETT.mergeState(loaded) : ETT.freshState();
    ETT.invalidate();
    R.all.forEach((d) => d.unlock && ETT.isUnlocked(d));
  };
})();
