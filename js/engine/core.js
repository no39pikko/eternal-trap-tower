/*
 * Eternal Trap Tower — generic incremental engine.
 * Contains NO game content. Everything (resources, generators, upgrades, converters,
 * prestige layers, achievements, goals, tabs, panels) is registered from js/content/*.js.
 */
(function () {
  const ETT = (globalThis.ETT = globalThis.ETT || {});
  const U = ETT.util;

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
   *   keep(old, fresh)  copy player settings across a reset
   */
  const KIND = (ETT.kinds = {});
  ETT.registerKind = function (kind, o) {
    KIND[kind] = Object.assign({ defaults: {} }, o);
    R[kind] = R[kind] || [];
    ETT.define[o.singular] = (d) => define(kind, d);
  };
  ETT.registerKind('resources', { singular: 'resource', defaults: { start: 0, resetBy: [], header: true }, slot: 'res', fresh: (d) => d.start, get: (d, S) => S.res[d.id] });
  ETT.registerKind('generators', { singular: 'generator', defaults: { resetBy: [], milestone: null, maxAll: true, effects: [] }, slot: 'gen', fresh: () => ({ amount: 0, bought: 0 }), get: (d, S) => S.gen[d.id].amount });
  ETT.registerKind('upgrades', { singular: 'upgrade', defaults: { resetBy: [], maxLevel: Infinity, maxAll: false, effects: [] }, slot: 'upg', fresh: () => 0, get: (d, S) => S.upg[d.id] });
  ETT.registerKind('converters', { singular: 'converter', defaults: { resetBy: [], effects: [] }, slot: 'conv', fresh: () => ({ timer: 0, auto: true }), keep: (o, f) => { f.auto = o.auto; } });
  ETT.registerKind('prestiges', { singular: 'prestige', defaults: { resetBy: [], effects: [], confirm: true }, slot: 'prestige', fresh: () => 0, get: (d, S) => S.prestige[d.id] });
  ETT.registerKind('achievements', { singular: 'achievement', defaults: { effects: [] }, get: (d, S) => (S.ach[d.id] ? 1 : 0) });
  ETT.registerKind('goals', { singular: 'goal', get: (d, S) => (S.goals[d.id] ? 1 : 0) });

  /** Engine modules can run code every tick (after production and converters). */
  ETT.tickHooks = [];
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
    R.resources.forEach((r) => (s.stats.best[r.id] = r.start));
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
        if (!(id in s[slot]) || loaded[slot][id] == null) continue;
        if (typeof s[slot][id] === 'object' && s[slot][id] !== null) Object.assign(s[slot][id], loaded[slot][id]);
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
    // JSON turns Infinity/NaN into null — repair numbers
    for (const k in s.res) if (typeof s.res[k] !== 'number' || Number.isNaN(s.res[k])) s.res[k] = U.MAX;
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
    let add = 0, mult = 1, pow = 1;
    try {
      for (const { d, e } of effectIndex[name] || []) {
        const src = sourceValue(d);
        if (!src && !e.always) continue;
        const v = e.value(src, g, d);
        if (e.op === 'add') add += v; else if (e.op === 'pow') pow *= v; else mult *= v;
      }
    } finally { delete computing[key]; }
    let out = (base + add) * mult;
    if (pow !== 1) out = Math.pow(out, pow);
    if (Number.isNaN(out)) out = 0;
    return (cache[key] = Math.min(out, U.MAX));
  };
  /** List the sources feeding a stat (for tooltips / multiplier breakdowns). */
  ETT.statSources = function (name) {
    if (!effectIndex) buildEffectIndex();
    return (effectIndex[name] || []).filter(({ d, e }) => sourceValue(d) || e.always)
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
    if (!m) return 1;
    const steps = Math.floor(ETT.S.gen[d.id].bought / m.every);
    return Math.pow(ETT.stat(`gen.${d.id}.milestone`, m.mult), steps);
  };
  ETT.genMult = (d) => ETT.milestoneMult(d) * ETT.stat(`gen.${d.id}.mult`) * ETT.stat('gen.all.mult');
  ETT.output = (d) => Math.min(U.MAX, ETT.S.gen[d.id].amount * ETT.genMult(d));

  /** A generator's active outputs. produces: { target, rate } or an array of them, each with an optional unlock(g). */
  ETT.outputsOf = (d) => (d.produces ? [].concat(d.produces).filter((p) => !p.unlock || p.unlock(g)) : []);
  /** Per-second production flowing into `targetId` from all generators. */
  ETT.rateOf = function (targetId) {
    let r = 0;
    for (const d of R.generators) for (const p of ETT.outputsOf(d)) if (p.target === targetId) r += p.rate * ETT.output(d);
    return Math.min(r, U.MAX);
  };

  // ---------------------------------------------------------------- purchasing (generators & upgrades)
  function countOf(d) { return d.kind === 'generators' ? ETT.S.gen[d.id].bought : ETT.S.upg[d.id]; }
  ETT.countOf = countOf;
  ETT.isMaxed = (d) => d.kind === 'upgrades' && countOf(d) >= d.maxLevel;
  // cost.<id>.mult scales the whole price; cost.<id>.scale scales the per-step growth (mult)
  ETT.costAt = (d, n) => {
    const sc = ETT.stat(`cost.${d.id}.scale`);
    const c = sc === 1 ? d.cost : Object.assign({}, d.cost, { mult: d.cost.mult * sc });
    return U.costAt(c, n) * ETT.stat(`cost.${d.id}.mult`);
  };
  ETT.cost = (d) => (ETT.isMaxed(d) ? Infinity : ETT.costAt(d, countOf(d)));
  ETT.canAfford = (d) => ETT.isUnlocked(d) && !ETT.isMaxed(d) && ETT.S.res[d.cost.currency] >= ETT.cost(d);

  function buyOne(d) {
    if (!ETT.canAfford(d)) return false;
    ETT.S.res[d.cost.currency] -= ETT.cost(d);
    if (d.kind === 'generators') { ETT.S.gen[d.id].bought++; ETT.S.gen[d.id].amount++; }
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
      let best = null, bc = Infinity;
      for (const d of list) {
        if (!ETT.canAfford(d)) continue;
        const c = ETT.cost(d);
        if (c < bc) { bc = c; best = d; }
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
      let best = null, bc = Infinity;
      for (const d of list) { if (!ETT.canAfford(d)) continue; const c = ETT.cost(d); if (c < bc) { bc = c; best = d; } }
      if (!best) break;
      buyOne(best);
    }
  };

  // ---------------------------------------------------------------- resources
  ETT.addRes = function (id, amt) {
    const S = ETT.S;
    S.res[id] = Math.min(U.MAX, S.res[id] + amt);
    S.stats.totals[id] = Math.min(U.MAX, (S.stats.totals[id] || 0) + amt);
    if (S.res[id] > (S.stats.best[id] || 0)) S.stats.best[id] = S.res[id];
  };

  // ---------------------------------------------------------------- converters
  // { id, from, to, baseRate (from per 1 to), rateStat, auto: { unlock, baseInterval, intervalStat, minInterval } }
  ETT.convRate = (d) => d.baseRate / ETT.stat(d.rateStat || `conv.${d.id}.eff`);
  ETT.convPreview = (d) => ETT.S.res[d.from] / ETT.convRate(d);
  ETT.convert = function (id) {
    const d = ETT.def(id), S = ETT.S;
    if (!ETT.isUnlocked(d)) return 0;
    const amt = S.res[d.from];
    if (amt <= 0) return 0;
    const gain = amt / ETT.convRate(d);
    S.res[d.from] = 0;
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
  ETT.canPrestige = (d) => ETT.isUnlocked(d) && ETT.reqProgress(ETT.prestigeReq(d)) >= ETT.prestigeReq(d).need;

  function resetDef(d) {
    const S = ETT.S;
    const slot = slotOf(d), K = KIND[d.kind];
    if (slot) {
      const fresh = freshEntry(d);
      if (K.keep) K.keep(S[slot][d.id], fresh); // keep player toggles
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
  ETT.prestigeGain = (d) => (d.gain ? Math.max(0, d.gain.amount(g)) : 0);
  ETT.prestige = function (id) {
    const d = ETT.def(id);
    if (!ETT.canPrestige(d)) return false;
    const time = ETT.S.stats.layerTime[id];
    const gain = ETT.prestigeGain(d); // computed before the reset wipes what it is based on
    ETT.S.prestige[id]++;
    const key = `fastest.${id}`;
    if (!ETT.S.stats.best[key] || time < ETT.S.stats.best[key]) ETT.S.stats.best[key] = time;
    ETT.resetLayer(id);
    if (gain) ETT.addRes(d.gain.resource, gain);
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
      if (!d.produces || !S.gen[d.id].amount) continue;
      for (const p of ETT.outputsOf(d)) deltas.push([p.target, p.rate * ETT.output(d) * dt]);
    }
    for (const [target, amt] of deltas) {
      const td = ETT.def(target);
      if (td.kind === 'resources') ETT.addRes(target, amt);
      else if (td.kind === 'generators') S.gen[target].amount = Math.min(U.MAX, S.gen[target].amount + amt);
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
