/*
 * Engine module: tower designs — a 2D grid of blocks where randomly spawning mobs are simulated.
 * The measured kills/minute of the design decide how well newly added Trap Towers work.
 *
 * design: { id, panel, name, w, h, generator (whose new units use the design),
 *           blocks: { id: { name, color, walk, low (sunken: water flows, nothing climbs out), kills, source, spawn, mats,
 *                           cost: { base, growth } (k-th block of this type, beyond the free starting ones) } },
 *           empty (block id of an unbuilt cell, default 'air'),
 *           mobs:   { id: { name, color, weight, stepEvery (s), avoidHoles, unlock(g)? } },
 *           mobCap, spawnPerCell (spawn chance per dry cell per second), waterReach, waterSpeed (cells/s),
 *           cost: { currency } — erasing refunds that type's last slot, swapping refunds the old type and pays the new,
 *           start: [[x, y, block]] (free), area(g) -> side of the buildable square (centered), measureSeconds, effects }
 * State: { grid (built), draft (the blueprint: edited freely, simulated, then built for the cost difference),
 *          avg: { mob: kills/min of the units already built }, last (generator amount last tick) }
 * Units added while a design is active work at that design's rate; older units keep theirs (a running average).
 */
(function () {
  const ETT = globalThis.ETT, R = ETT.registry, g = ETT.g, B = ETT.B;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const VERSION = 2; // grids saved before floors had to be built start over
  const EMPTY = (d) => d.empty || 'air';

  const freshGrid = (d) => {
    const grid = Array.from({ length: d.h }, () => Array(d.w).fill(EMPTY(d)));
    (d.start || []).forEach(([x, y, b]) => (grid[y][x] = b));
    return grid;
  };
  ETT.registerKind('designs', {
    singular: 'design', defaults: { effects: [], resetBy: [], measureSeconds: 1200 }, slot: 'design',
    fresh: (d) => ({ grid: freshGrid(d), draft: freshGrid(d), avg: null, last: 0, v: VERSION }),
    get: (d, S) => ETT.designBlockCount(d.id),
  });
  ETT.reviveHooks.push((S) => {
    for (const d of R.designs || []) {
      const s = S.design[d.id];
      // a saved grid of another size (content changed) starts over
      if (s.v !== VERSION || !Array.isArray(s.grid) || s.grid.length !== d.h || s.grid.some((r) => !Array.isArray(r) || r.length !== d.w)) { s.grid = freshGrid(d); s.avg = null; s.v = VERSION; }
      s.grid = s.grid.map((r) => r.map((b) => (d.blocks[b] ? b : EMPTY(d))));
      const okDraft = Array.isArray(s.draft) && s.draft.length === d.h && s.draft.every((r) => Array.isArray(r) && r.length === d.w);
      s.draft = (okDraft ? s.draft : s.grid).map((r) => r.map((b) => (d.blocks[b] ? b : EMPTY(d))));
      s.last = B(s.last || 0);
    }
  });

  const st = (id) => ETT.S.design[id];
  const inside = (d, x, y) => x >= 0 && y >= 0 && x < d.w && y < d.h;
  ETT.designGrid = (id) => st(id).grid;
  ETT.designBlockCount = (id) => { const e = EMPTY(ETT.def(id)); return st(id).grid.reduce((n, r) => n + r.filter((b) => b !== e).length, 0); };
  /** Side of the buildable square, centered in the grid (grows with content upgrades). */
  ETT.designArea = (d) => Math.min(Math.max(d.w, d.h), d.area ? Math.floor(d.area(g)) : Math.max(d.w, d.h));
  ETT.designInArea = function (d, x, y) {
    const a = ETT.designArea(d), x0 = Math.floor((d.w - a) / 2), y0 = Math.floor((d.h - a) / 2);
    return x >= x0 && y >= y0 && x < x0 + a && y < y0 + a;
  };
  /** Mobs that can spawn right now. */
  ETT.designMobs = (d) => Object.keys(d.mobs).filter((m) => !d.mobs[m].unlock || d.mobs[m].unlock(g));

  // ---------------------------------------------------------------- building
  /** Blocks of one type in the grid. */
  ETT.designTypeCount = (id, type, grid = st(id).grid) => grid.reduce((n, r) => n + r.filter((b) => b === type).length, 0);
  /** Price of the k-th block of a type (k = 0-based). Each type has its own price curve: blocks[type].cost = { base, growth }.
   *  The free starting blocks' slots cost nothing. Prices depend only on how many of that type exist. */
  ETT.designBlockCost = (d, type, k) => {
    const c = d.blocks[type].cost;
    if (!c) return B(0);
    const free = (d.start || []).filter((s) => s[2] === type).length;
    return k < free ? B(0) : B(c.base).mul(B(c.growth).pow(k - free));
  };
  /** Next price of a type. */
  ETT.designNextCost = (id, type) => ETT.designBlockCost(ETT.def(id), type, ETT.designTypeCount(id, type));
  /** Emeralds to pay (positive) or get back (negative) for putting `block` at x, y:
   *  the new type's next slot minus the old type's last slot (erasing refunds, swapping nets out). */
  ETT.designPlaceCost = function (id, x, y, block) {
    const d = ETT.def(id), cur = st(id).grid[y][x], e = EMPTY(d);
    if (block === cur) return B(0);
    const pay = block === e ? B(0) : ETT.designBlockCost(d, block, ETT.designTypeCount(id, block));
    const back = cur === e ? B(0) : ETT.designBlockCost(d, cur, ETT.designTypeCount(id, cur) - 1);
    return pay.sub(back);
  };
  ETT.designPlace = function (id, x, y, block) {
    const d = ETT.def(id), s = st(id);
    if (!inside(d, x, y) || !ETT.designInArea(d, x, y) || !d.blocks[block] || s.grid[y][x] === block) return false;
    const cost = ETT.designPlaceCost(id, x, y, block), cur = d.cost.currency;
    if (cost.gt(ETT.S.res[cur])) return false;
    if (cost.lt(0)) ETT.S.res[cur] = ETT.S.res[cur].add(cost.neg()); // refunds don't count as income in the stats
    else ETT.S.res[cur] = ETT.S.res[cur].sub(cost);
    s.grid[y][x] = block;
    if (s.draft) s.draft[y][x] = block; // scripts that build one block keep the blueprint in step
    ETT.invalidate();
    ETT.emit('design', { def: d });
    return true;
  };
  // ---------------------------------------------------------------- blueprint (free to edit, built for the difference)
  ETT.designDraftGrid = (id) => st(id).draft;
  ETT.designDraft = function (id, x, y, block) {
    const d = ETT.def(id), s = st(id);
    if (!inside(d, x, y) || !ETT.designInArea(d, x, y) || !d.blocks[block] || s.draft[y][x] === block) return false;
    s.draft[y][x] = block;
    ETT.emit('designDraft', { def: d });
    return true;
  };
  ETT.designDraftReset = (id) => { st(id).draft = st(id).grid.map((r) => r.slice()); ETT.emit('designDraft', { def: ETT.def(id) }); };
  ETT.designDraftClear = (id) => { const d = ETT.def(id); st(id).draft = freshGrid(d); ETT.emit('designDraft', { def: d }); };
  ETT.designDraftChanged = (id) => st(id).draft.some((r, y) => r.some((b, x) => b !== st(id).grid[y][x]));
  /** Cost of building the blueprint: per type, the slots it adds (paid) minus the slots it drops (refunded). */
  ETT.designBuildCost = function (id) {
    const d = ETT.def(id), s = st(id), e = EMPTY(d);
    let total = B(0);
    for (const t of Object.keys(d.blocks)) {
      if (t === e) continue;
      const a = ETT.designTypeCount(id, t, s.grid), b = ETT.designTypeCount(id, t, s.draft);
      for (let k = Math.min(a, b); k < Math.max(a, b); k++) total = b > a ? total.add(ETT.designBlockCost(d, t, k)) : total.sub(ETT.designBlockCost(d, t, k));
    }
    return total;
  };
  ETT.designBuild = function (id) {
    const d = ETT.def(id), s = st(id), cur = d.cost.currency;
    if (!ETT.designDraftChanged(id)) return false;
    const cost = ETT.designBuildCost(id);
    if (cost.gt(ETT.S.res[cur])) return false;
    ETT.S.res[cur] = cost.lt(0) ? ETT.S.res[cur].add(cost.neg()) : ETT.S.res[cur].sub(cost);
    s.grid = s.draft.map((r) => r.slice());
    ETT.invalidate();
    ETT.emit('design', { def: d });
    return true;
  };

  /** Materials the blocks call for (shown, not consumed yet). */
  ETT.designMaterials = function (id) {
    const d = ETT.def(id), m = {};
    for (const r of st(id).grid) for (const b of r) for (const [k, v] of Object.entries(d.blocks[b].mats || {})) m[k] = (m[k] || 0) + v;
    return m;
  };

  // ---------------------------------------------------------------- water
  /** Flow per cell: null | { dx, dy, d (distance from the source) }. Water only runs through sunken (low) cells. */
  ETT.designFlow = function (d, grid) {
    const flow = Array.from({ length: d.h }, () => Array(d.w).fill(null)), q = [];
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if (d.blocks[grid[y][x]].source) { flow[y][x] = { dx: 0, dy: 0, d: 0 }; q.push([x, y]); }
    while (q.length) {
      const [x, y] = q.shift(), f = flow[y][x];
      if (f.d >= d.waterReach || d.blocks[grid[y][x]].kills) continue; // water pours into a hole and stops
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (!inside(d, nx, ny) || flow[ny][nx] || !d.blocks[grid[ny][nx]].low) continue;
        flow[ny][nx] = { dx, dy, d: f.d + 1 };
        q.push([nx, ny]);
      }
    }
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) { // a source pushes like the water next to it
      const f = flow[y][x];
      if (f && f.d === 0) { const n = DIRS.find(([dx, dy]) => inside(d, x + dx, y + dy) && flow[y + dy][x + dx] && flow[y + dy][x + dx].d === 1); if (n) { f.dx = n[0]; f.dy = n[1]; } }
    }
    return flow;
  };

  // ---------------------------------------------------------------- mob simulation (pure; used for measuring and the live view)
  ETT.designSim = function (d, grid, rng, mobIds = ETT.designMobs(d)) {
    const flow = ETT.designFlow(d, grid);
    const dry = [];
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if (d.blocks[grid[y][x]].spawn && !flow[y][x]) dry.push([x, y]);
    const totW = mobIds.reduce((a, id) => a + d.mobs[id].weight, 0);
    const pickType = () => { let r = rng() * totW; for (const id of mobIds) if ((r -= d.mobs[id].weight) < 0) return id; return mobIds[0]; };
    const s = { mobs: [], kills: {}, t: 0, flow, dryCells: dry.length };
    s.step = (dt) => {
      s.t += dt;
      // spawning: every dry floor cell rolls on its own — fewer floor cells, fewer mobs. The cap still applies.
      const expected = dry.length * d.spawnPerCell * dt;
      let n = Math.floor(expected) + (rng() < expected % 1 ? 1 : 0);
      while (n-- > 0 && s.mobs.length < d.mobCap) {
        const [x, y] = dry[Math.floor(rng() * dry.length)];
        if (s.mobs.some((m) => m.x === x && m.y === y)) continue;
        s.mobs.push({ type: pickType(), x, y, timer: rng(), wtimer: 0 });
      }
      for (const m of s.mobs) {
        const M = d.mobs[m.type], f = flow[m.y][m.x];
        if (f && (f.dx || f.dy)) { // water carries every mob
          m.wtimer += dt;
          if (m.wtimer >= 1 / d.waterSpeed) { m.wtimer = 0; const nx = m.x + f.dx, ny = m.y + f.dy; if (inside(d, nx, ny) && d.blocks[grid[ny][nx]].low) { m.x = nx; m.y = ny; } }
          continue;
        }
        m.timer += dt;
        if (m.timer < M.stepEvery) continue;
        m.timer = 0;
        const here = d.blocks[grid[m.y][m.x]];
        const opts = DIRS.filter(([dx, dy]) => {
          const nx = m.x + dx, ny = m.y + dy;
          if (!inside(d, nx, ny)) return false;
          const b = d.blocks[grid[ny][nx]];
          return b.walk && !(here.low && !b.low) && !(M.avoidHoles && b.kills); // nothing climbs out of a channel
        });
        if (!opts.length || rng() < 0.25) continue; // sometimes it just stands there
        const [dx, dy] = opts[Math.floor(rng() * opts.length)];
        m.x += dx; m.y += dy;
      }
      s.mobs = s.mobs.filter((m) => { if (d.blocks[grid[m.y][m.x]].kills) { s.kills[m.type] = (s.kills[m.type] || 0) + 1; return false; } return true; });
    };
    return s;
  };
  const seeded = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  /** Kills per minute of the CURRENT design (deterministic, cached per layout). */
  const cache = {};
  ETT.designMeasure = function (id, which = 'grid') {
    const d = ETT.def(id), grid = st(id)[which], mobs = ETT.designMobs(d), key = id + ':' + mobs.join(',') + ':' + grid.map((r) => r.join(',')).join('|');
    if (cache[key]) return cache[key];
    const s = ETT.designSim(d, grid, seeded(12345), mobs), T = d.measureSeconds;
    for (let t = 0; t < T; t += 0.1) s.step(0.1);
    const kpm = {};
    for (const m in d.mobs) kpm[m] = (s.kills[m] || 0) / (T / 60);
    return (cache[key] = { kpm, total: Object.values(kpm).reduce((a, b) => a + b, 0), dryCells: s.dryCells });
  };
  /** Kills/min per unit of what is already built (falls back to the current design). */
  ETT.designAvg = function (id, mob) {
    const s = st(id);
    return (s.avg || ETT.designMeasure(id).kpm)[mob] || 0;
  };

  // new generator units take the current design's rate; the average follows the amount
  ETT.tickHooks.push(() => {
    for (const d of R.designs || []) {
      if (!d.generator) continue;
      const s = st(d.id), amt = ETT.S.gen[d.generator].amount, cur = ETT.designMeasure(d.id).kpm;
      if (amt.lte(0) || !s.avg) s.avg = Object.assign({}, cur);
      else if (amt.gt(s.last)) {
        const w = Math.min(1, Math.max(0, amt.sub(s.last).div(amt).toNumber()));
        for (const m in d.mobs) s.avg[m] = (s.avg[m] || 0) * (1 - w) + cur[m] * w;
      }
      s.last = amt;
    }
  });
})();
