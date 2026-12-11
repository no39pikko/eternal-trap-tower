/*
 * Generic UI. Builds every screen from the registry — no game content is named here.
 * Each item kind has a renderer: create(def) -> { el, update() }.
 */
(function () {
  const U = ETT.util, R = ETT.registry, g = ETT.g;
  const UI = (ETT.ui = { renderers: {}, items: [], activeTab: null });

  // ------------------------------------------------------------ DOM helpers
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const k in attrs || {}) {
      if (k === 'class') el.className = attrs[k];
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== undefined && attrs[k] !== null) el.setAttribute(k, attrs[k]);
    }
    for (const kid of kids.flat()) if (kid !== null && kid !== undefined) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  }
  UI.h = h;
  const setText = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  const setHTML = (el, t) => { if (el._h !== t) { el.innerHTML = t; el._h = t; } };
  const toggle = (el, cls, on) => el.classList.toggle(cls, !!on);
  const show = (el, on) => { if (el.hidden === !!on) el.hidden = !on; };
  const resIcon = (id) => ETT.def(id).icon || '';
  const money = (amt, cur) => `${U.fmt(amt)} ${resIcon(cur)}`;

  /** Breakdown of a stat for tooltips. */
  function breakdown(name, base = 1) {
    const lines = ETT.statSources(name).map((s) => `${s.def.name}: ${s.op === 'add' ? '+' : s.op === 'pow' ? '^' : '×'}${U.fmt(s.value, 3)}`);
    return lines.length ? lines.join('\n') : 'No modifiers yet';
  }

  // ------------------------------------------------------------ net income (production + automatic conversion)
  UI.netRate = function (resId) {
    let r = ETT.B(ETT.rateOf(resId));
    if (R.converters.some((c) => c.from === resId && ETT.convContinuous(c))) return ETT.Big.ZERO;
    for (const c of R.converters) {
      if (c.to !== resId || !ETT.isUnlocked(c) || !ETT.autoUnlocked(c) || !ETT.S.conv[c.id].auto) continue;
      r = r.add(ETT.B(ETT.rateOf(c.from)).div(ETT.convRate(c)));
    }
    return r;
  };

  // ------------------------------------------------------------ renderers
  function autoToggle(d) {
    const box = h('label', { class: 'check auto-toggle', title: 'Autobuyer' }, h('input', { type: 'checkbox', onchange: (e) => (ETT.S.settings.autobuy[d.id] = e.target.checked) }), ' Auto');
    return { el: box, update() { const on = ETT.autobuyUnlocked() && ETT.canAutobuy(d); show(box, on); if (on) box.firstChild.checked = ETT.autobuyOn(d); } };
  }

  UI.renderers.generators = (d) => {
    const amount = h('span', { class: 'amt' }), rate = h('span', { class: 'rate' }), mult = h('span', { class: 'mult' });
    const effect = h('div', { class: 'effect' });
    const b1c = h('span', { class: 'cost' }), b10c = h('span', { class: 'cost' }), b10l = h('span');
    const b1 = h('button', { class: 'btn', onclick: () => ETT.buy(d.id, 1) }, h('span', {}, 'Buy 1'), b1c);
    const b10 = h('button', { class: 'btn', onclick: () => ETT.buyStep(d.id) }, b10l, b10c);
    const gAuto = autoToggle(d);
    const lock = h('div', { class: 'locktext' }, d.lockText || '');
    const el = h('div', { class: 'row gen' },
      h('div', { class: 'ico' }, d.icon || ''),
      h('div', { class: 'info' }, h('div', { class: 'name' }, d.name, d.hotkey ? h('kbd', {}, d.hotkey) : null), h('div', { class: 'desc' }, d.desc || ''), effect, lock),
      h('div', { class: 'nums' }, amount, rate, mult),
      h('div', { class: 'btns' }, b1, b10, gAuto.el));
    return {
      el, def: d,
      visible: () => ETT.isUnlocked(d) || !!d.lockText,
      update() {
        gAuto.update();
        const unlocked = ETT.isUnlocked(d);
        toggle(el, 'locked', !unlocked);
        show(lock, !unlocked);
        if (!unlocked) return;
        const st = ETT.S.gen[d.id];
        setText(amount, U.fmtInt(st.amount) + (st.amount - st.bought >= 1 ? '' : ''));
        const into = ETT.rateOf(d.id);
        const outs = ETT.outputsOf(d);
        setText(rate, into > 0 ? `+${U.fmt(into)}/s` : outs.length ? outs.map((p) => `→ ${U.fmt(ETT.output(d).mul(ETT.prodRate(p)))} ${ETT.def(p.target).short || ETT.def(p.target).name}/s`).join(' ') : '');
        setText(mult, `×${U.fmt(ETT.genMult(d))}`);
        mult.title = `Milestones: ×${U.fmt(ETT.milestoneMult(d))}\n` + breakdown(`gen.${d.id}.mult`) + '\n— global —\n' + breakdown('gen.all.mult');
        setText(effect, d.describe ? d.describe(st.amount, g) : '');
        const cost = ETT.cost(d), cur = d.cost.currency, have = ETT.S.res[cur];
        setText(b1c, money(cost, cur));
        b1.disabled = !ETT.canAfford(d);
        const n = ETT.untilMilestone(d);
        setText(b10l, d.milestone ? `Until ${st.bought + n}` : 'Buy');
        const costN = ETT.B(cost).mul(n);
        setText(b10c, money(costN, cur));
        b10.disabled = !ETT.canAfford(d);
        toggle(b10, 'afford', ETT.B(have).gte(costN));
      },
    };
  };

  UI.renderers.upgrades = (d) => {
    const lvl = h('span', { class: 'lvl' }), effect = h('div', { class: 'effect' }), cost = h('span', { class: 'cost' });
    const buy = h('button', { class: 'btn', onclick: () => ETT.buy(d.id, 1) }, h('span', {}, 'Level up'), cost);
    const max = h('button', { class: 'btn small', onclick: () => ETT.buyMax(d.id) }, 'Max');
    const uAuto = autoToggle(d);
    // optional extra button: action: { label(lvl, g), run(g), show(lvl, g) }
    const act = d.action ? h('button', { class: 'btn small', onclick: () => d.action.run(g) }) : null;
    const el = h('div', { class: 'row upg' },
      h('div', { class: 'ico' }, d.icon || ''),
      h('div', { class: 'info' }, h('div', { class: 'name' }, d.name, ' ', lvl, d.hotkey ? h('kbd', {}, d.hotkey) : null), h('div', { class: 'desc' }, d.desc || ''), effect),
      h('div', { class: 'btns' }, act, buy, max, uAuto.el));
    return {
      el, def: d,
      visible: () => ETT.isUnlocked(d),
      update() {
        uAuto.update();
        const L = ETT.S.upg[d.id], maxed = ETT.isMaxed(d);
        if (act) { const on = !d.action.show || d.action.show(L, g); show(act, on); if (on) setText(act, d.action.label(L, g)); show(buy, !maxed || !on); show(max, !maxed || !on); }
        setText(lvl, `Lv ${L}${Number.isFinite(d.maxLevel) ? ' / ' + d.maxLevel : ''}`);
        setText(effect, d.describe ? d.describe(L, g) : '');
        setText(cost, maxed ? 'MAXED' : money(ETT.cost(d), d.cost.currency));
        buy.disabled = max.disabled = !ETT.canAfford(d);
      },
    };
  };

  UI.renderers.converters = (d) => {
    const from = ETT.def(d.from), to = ETT.def(d.to);
    const rate = h('div', { class: 'conv-rate' }), gain = h('span', { class: 'gain' });
    const btn = h('button', { class: 'btn big', onclick: () => ETT.convert(d.id) }, h('span', {}, `${d.verb || 'Trade'} ${from.name}`, d.hotkey ? h('kbd', {}, d.hotkey) : null), gain);
    const bar = h('div', { class: 'bar-fill' }), barText = h('span', { class: 'bar-text' });
    const autoBox = h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e) => (ETT.S.conv[d.id].auto = e.target.checked) }), ' Auto-Trade');
    const autoLock = h('div', { class: 'locktext' }, (d.auto && d.auto.unlockText) || '');
    const autoWrap = h('div', { class: 'auto' }, h('div', { class: 'bar' }, bar, barText), autoBox);
    const el = h('div', { class: 'card conv' },
      h('div', { class: 'name' }, d.icon || '', ' ', d.name), h('div', { class: 'desc' }, d.desc || ''), rate, btn, autoWrap, autoLock);
    return {
      el, def: d,
      visible: () => ETT.isUnlocked(d),
      update() {
        const r = ETT.convRate(d);
        setText(rate, r >= 1 ? `${U.fmt(r)} ${from.icon} → 1 ${to.icon}` : `1 ${from.icon} → ${U.fmt(1 / r)} ${to.icon}`);
        const cont = ETT.convContinuous(d);
        setText(gain, cont ? `+${U.fmt(ETT.rateOf(d.from) / r)} ${to.icon}/s` : `+${money(ETT.convPreview(d), d.to)}`);
        btn.disabled = cont || ETT.S.res[d.from] <= 0;
        toggle(btn, 'streaming', cont);
        const au = ETT.autoUnlocked(d);
        show(autoWrap, au); show(autoLock, d.auto && !au);
        if (au) {
          const iv = ETT.convInterval(d), c = ETT.S.conv[d.id];
          bar.style.width = (cont ? 100 : c.auto ? Math.min(100, (c.timer / iv) * 100) : 0) + '%';
          setText(barText, cont ? 'continuous trading' : c.auto ? `every ${U.fmt(iv)}s` : 'paused');
          autoBox.firstChild.checked = c.auto;
        }
      },
    };
  };

  UI.renderers.prestiges = (d) => {
    const reqText = h('div', { class: 'req' }), bar = h('div', { class: 'bar-fill' }), rewards = h('ul', { class: 'rewards' });
    const label = h('span');
    const btn = h('button', { class: 'btn big prestige', onclick: () => UI.prestige(d) }, label);
    const autoBox = h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e) => (ETT.S.settings.autoPrestige[d.id] = e.target.checked) }), ` Auto ${d.name}`);
    const autoLock = h('div', { class: 'locktext' }, (d.auto && d.auto.unlockText) || '');
    const el = h('div', { class: 'card prestige-card' },
      h('div', { class: 'name' }, d.icon || '', ' ', d.name), h('div', { class: 'desc' }, d.desc || ''),
      reqText, h('div', { class: 'bar' }, bar), h('div', { class: 'small-title' }, d.rewardTitle || 'Rewards:'), rewards, btn, autoBox, autoLock);
    return {
      el, def: d,
      visible: () => ETT.isUnlocked(d),
      update() {
        const req = ETT.prestigeReq(d), have = ETT.reqProgress(req), rd = ETT.def(req.id), n = ETT.S.prestige[d.id];
        setText(reqText, `${U.fmtInt(have)} / ${U.fmtInt(req.need)} ${req.by === 'bought' ? 'bought ' : ''}${rd.name}${rd.kind === 'resources' ? '' : 's'}`);
        bar.style.width = Math.min(100, (req.by === 'resource' ? Math.max(0, U.log10(ETT.B(have).max(1))) / U.log10(req.need) : have / req.need) * 100) + '%';
        setHTML(rewards, (d.describe ? d.describe(n, g) : []).map((t) => `<li>${t}</li>`).join(''));
        setText(label, ETT.canPrestige(d) ? (d.actionLabel ? d.actionLabel(n, g) : `Go to ${d.countLabel ? d.countLabel(n + 1) : d.name}`) : req.by === 'resource' ? `Need ${U.fmt(req.need)} ${rd.icon || rd.name}` : `Need ${U.fmtInt(req.need - have)} more`);
        btn.disabled = !ETT.canPrestige(d);
        toggle(btn, 'ready', ETT.canPrestige(d));
        const au = ETT.autoUnlocked(d);
        show(autoBox, au); show(autoLock, d.auto && !au);
        if (au) autoBox.firstChild.checked = !!ETT.S.settings.autoPrestige[d.id];
      },
    };
  };

  // ------------------------------------------------------------ crafting
  const resLabel = (id) => { const r = ETT.def(id); return `${r.icon || ''} ${r.name}`; };

  UI.renderers.recipes = (d) => {
    const inputs = h('div', { class: 'inputs' }), can = h('span', { class: 'lvl' });
    const one = h('button', { class: 'btn', onclick: () => ETT.craft(d.id, 1) }, 'Craft');
    const max = h('button', { class: 'btn small', onclick: () => ETT.craft(d.id, Infinity) }, 'Max');
    const outs = Object.entries(d.outputs).map(([id, n]) => `${typeof n === 'function' ? '' : n + '× '}${resLabel(id)}`).join(', ');
    const el = h('div', { class: 'row upg recipe' },
      h('div', { class: 'ico' }, d.icon || '🛠️'),
      h('div', { class: 'info' }, h('div', { class: 'name' }, d.name, ' ', can), h('div', { class: 'desc' }, d.desc || ''), h('div', { class: 'desc' }, '→ ', outs), inputs),
      h('div', { class: 'btns' }, one, max));
    return {
      el, def: d, visible: () => ETT.isUnlocked(d),
      update() {
        setHTML(inputs, ETT.recipeInputs(d).map(([id, need]) => {
          const have = ETT.S.res[id], ok = have >= need;
          return `<span class="ing ${ok ? 'ok' : 'no'}">${resLabel(id)} ${U.fmt(need)} <small>(have ${U.fmt(have)})</small></span>`;
        }).join(''));
        const n = ETT.craftable(d);
        setText(can, n ? `×${U.fmtInt(n)} craftable` : '');
        one.disabled = max.disabled = n < 1;
      },
    };
  };

  UI.renderers.buffs = (d) => {
    const have = h('span', { class: 'lvl' }), state = h('div', { class: 'effect' });
    const bar = h('div', { class: 'bar-fill' }), barText = h('span', { class: 'bar-text' }), barBox = h('div', { class: 'bar' }, bar, barText);
    const label = h('span', {}, 'Insert');
    const btn = h('button', { class: 'btn', onclick: () => ETT.activateBuff(d.id) }, label);
    const el = h('div', { class: 'row upg buff' },
      h('div', { class: 'ico' }, d.icon || '✨'),
      h('div', { class: 'info' }, h('div', { class: 'name' }, d.name, ' ', have), h('div', { class: 'desc' }, d.describe ? d.describe(0, g) : ''), state, barBox),
      h('div', { class: 'btns' }, btn));
    return {
      el, def: d, visible: () => ETT.isUnlocked(d),
      update() {
        const n = ETT.S.res[d.item], active = ETT.activeBuff(d.group || d.id), mine = active && active.def.id === d.id;
        setText(have, `×${U.fmtInt(n)}`);
        toggle(el, 'active-buff', mine);
        show(barBox, mine);
        if (mine) { bar.style.width = (100 * active.left / ETT.buffDuration(d)) + '%'; setText(barText, `${U.fmt(active.left, 0)}s left`); }
        setText(state, mine ? 'ACTIVE' : '');
        setText(label, active && !mine ? 'Replace' : 'Insert');
        btn.disabled = !ETT.canActivate(d);
      },
    };
  };

  // ------------------------------------------------------------ fields (farming)
  UI.renderers.fields = (d) => {
    const seeds = h('div', { class: 'seeds' });
    const grid = h('div', { class: 'plots' });
    const fert = ETT.def(d.fertilizer);
    const replant = h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e) => (ETT.S.field[d.id].autoReplant = e.target.checked) }), ' Auto-replant');
    const fertInfo = h('span', { class: 'desc' });
    const bar = h('div', { class: 'btn-row field-btns' },
      h('button', { class: 'btn', onclick: () => ETT.fieldAll(d.id, 'plant') }, 'Plant all'),
      h('button', { class: 'btn', onclick: () => ETT.fieldAll(d.id, 'fertilize') }, `Fertilize all ${fert.icon || ''}`),
      h('button', { class: 'btn', onclick: () => ETT.fieldAll(d.id, 'harvest') }, 'Harvest all'), replant);
    const el = h('div', { class: 'field' }, seeds, bar, fertInfo, grid);
    let seedEls = [], plotEls = [];
    const plotEl = (i) => {
      const ico = h('div', { class: 'plot-ico' }), txt = h('div', { class: 'plot-txt' }), fill = h('div', { class: 'bar-fill' });
      const b = h('button', { class: 'plot', onclick: () => {
        const p = ETT.plots(d.id)[i];
        if (!p.crop) ETT.plant(d.id, i); else if (ETT.plotRipe(p)) ETT.harvest(d.id, i); else ETT.fertilize(d.id, i);
      } }, ico, h('div', { class: 'bar' }, fill), txt);
      return { b, ico, txt, fill };
    };
    return {
      el, def: d, visible: () => ETT.isUnlocked(d),
      update() {
        const crops = ETT.cropsOf(d.id).filter(ETT.cropUnlocked), sel = ETT.selectedSeed(d.id);
        if (seedEls.length !== crops.length) {
          seeds.innerHTML = '';
          seedEls = crops.map((c) => { const b = h('button', { class: 'btn small seed', onclick: () => (ETT.S.field[d.id].seed = c.id), title: `${c.name}: grows in ${U.fmtTime(c.growTime)}` }, c.icon, ' ', c.name); seeds.append(b); return [c, b]; });
        }
        seedEls.forEach(([c, b]) => toggle(b, 'active', c.id === sel));
        const plots = ETT.plots(d.id);
        while (plotEls.length < plots.length) { const pe = plotEl(plotEls.length); grid.append(pe.b); plotEls.push(pe); }
        const speed = ETT.stat(d.speedStat || `field.${d.id}.speed`);
        plots.forEach((p, i) => {
          const pe = plotEls[i], c = p.crop && ETT.def(p.crop), ripe = ETT.plotRipe(p);
          setText(pe.ico, c ? (ripe ? c.icon : p.progress > 0.5 ? '🌿' : '🌱') : '🟫');
          pe.fill.style.width = (p.crop ? p.progress * 100 : 0) + '%';
          setText(pe.txt, !c ? 'Empty: click to plant' : ripe ? `Harvest ${U.fmt(ETT.plotYield(d.id, p))}` :
            `${U.fmtTime((1 - p.progress) * c.growTime / speed)} · ${fert.icon || ''}${U.fmt(p.meal)}`);
          toggle(pe.b, 'ripe', ripe); toggle(pe.b, 'empty', !c);
        });
        replant.firstChild.checked = ETT.S.field[d.id].autoReplant;
        setText(fertInfo, `Click a growing plot to spend ${Math.round(d.fertFraction * 100)}% of your ${fert.name} on it (more growth AND a bigger harvest). ${d.autoHarvest && d.autoHarvest(g) ? 'Hopper: auto-harvesting.' : ''}`);
      },
    };
  };

  // ------------------------------------------------------------ timing activity (fishing)
  UI.activityAction = {};
  // ------------------------------------------------------------ tower design (grid editor + live mob view)
  UI.renderers.designs = (d) => {
    const CELL = 36;
    const EMPTY = d.empty || 'air';
    let tool = Object.keys(d.blocks).find((b) => b !== EMPTY) || EMPTY;
    let live = null, liveKey = '', lastT = performance.now();
    const cv = h('canvas', { class: 'design-grid', width: d.w * CELL, height: d.h * CELL });
    const ctx = cv.getContext('2d');
    const palette = h('div', { class: 'design-pal' });
    const palBtns = {};
    for (const [id, b] of Object.entries(d.blocks)) {
      const cost = h('span', { class: 'cost' });
      const btn = h('button', { class: 'btn small design-tool', title: b.desc || '', onclick: () => { tool = id; } },
        h('span', { class: 'swatch', style: `background:${b.color}` }), ` ${id === EMPTY ? 'Erase' : b.name}`, cost);
      palBtns[id] = { btn, cost };
      palette.append(btn);
    }
    const info = h('div', { class: 'design-info' });
    const buildLabel = h('span'), buildCost = h('span', { class: 'cost' });
    const buildBtn = h('button', { class: 'btn big', onclick: () => { msg.textContent = ETT.designBuild(d.id) ? '' : `Not enough ${ETT.def(d.cost.currency).name}.`; } }, buildLabel, buildCost);
    const revertBtn = h('button', { class: 'btn small', title: 'Make the blueprint match what is built', onclick: () => ETT.designDraftReset(d.id) }, 'Revert to built');
    const clearBtn = h('button', { class: 'btn small', title: 'Start the blueprint from an empty grid', onclick: () => ETT.designDraftClear(d.id) }, 'Clear blueprint');
    const buildRow = h('div', { class: 'design-build' }, buildBtn, h('div', { class: 'row' }, revertBtn, clearBtn));
    const kpmBox = h('div', { class: 'design-kpm' });
    const msg = h('div', { class: 'locktext' });
    const cellAt = (e) => { const r = cv.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) * cv.width / r.width / CELL), Math.floor((e.clientY - r.top) * cv.height / r.height / CELL)]; };
    let painting = false, prev = null;
    const placeAt = (x, y) => {
      if (x < 0 || y < 0 || x >= d.w || y >= d.h) return;
      if (!ETT.designInArea(d, x, y)) { msg.textContent = 'Expand the floor to build there.'; return; }
      ETT.designDraft(d.id, x, y, tool); // drawing the blueprint is free
      msg.textContent = '';
    };
    const paint = (e) => {
      const [x, y] = cellAt(e);
      if (prev && prev[0] === x && prev[1] === y) return;
      // fill every cell between the last position and this one, so fast drags leave no gaps
      const [px, py] = prev || [x, y], steps = Math.max(Math.abs(x - px), Math.abs(y - py), 1);
      for (let i = prev ? 1 : 0; i <= steps; i++) placeAt(Math.round(px + (x - px) * i / steps), Math.round(py + (y - py) * i / steps));
      prev = [x, y];
    };
    cv.addEventListener('mousedown', (e) => { painting = true; prev = null; paint(e); });
    cv.addEventListener('mousemove', (e) => painting && paint(e));
    addEventListener('mouseup', () => (painting = false));

    function draw() {
      const grid = ETT.designDraftGrid(d.id), built = ETT.designGrid(d.id), flow = live.flow;
      for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) {
        const b = d.blocks[grid[y][x]], f = flow[y][x];
        ctx.fillStyle = b.color; ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
        if (f && !b.source && !b.kills) { ctx.fillStyle = `rgba(60,110,240,${0.8 - f.d * 0.07})`; ctx.fillRect(x * CELL, y * CELL, CELL, CELL); }
        if (f && (f.dx || f.dy)) {
          ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2; ctx.beginPath();
          const cx = x * CELL + CELL / 2, cy = y * CELL + CELL / 2;
          ctx.moveTo(cx - f.dx * 8, cy - f.dy * 8); ctx.lineTo(cx + f.dx * 8, cy + f.dy * 8); ctx.stroke();
        }
        // stone-style bevel like the rest of the UI
        ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(x * CELL, y * CELL, CELL, 2); ctx.fillRect(x * CELL, y * CELL, 2, CELL);
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x * CELL, y * CELL + CELL - 2, CELL, 2); ctx.fillRect(x * CELL + CELL - 2, y * CELL, 2, CELL);
        if (grid[y][x] !== built[y][x]) { ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 2; ctx.setLineDash([4, 3]); ctx.strokeRect(x * CELL + 3, y * CELL + 3, CELL - 6, CELL - 6); ctx.setLineDash([]); } // not built yet
        if (!ETT.designInArea(d, x, y)) { ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x * CELL, y * CELL, CELL, CELL); ctx.strokeStyle = 'rgba(255,255,255,.06)'; ctx.beginPath(); ctx.moveTo(x * CELL, y * CELL + CELL); ctx.lineTo(x * CELL + CELL, y * CELL); ctx.stroke(); }
      }
      for (const m of live.mobs) {
        const M = d.mobs[m.type];
        ctx.fillStyle = '#000'; ctx.fillRect(m.x * CELL + 8, m.y * CELL + 8, CELL - 16, CELL - 16);
        ctx.fillStyle = M.color; ctx.fillRect(m.x * CELL + 10, m.y * CELL + 10, CELL - 20, CELL - 20);
      }
    }
    const el = h('div', { class: 'design' }, h('div', { class: 'design-left' }, cv, msg), h('div', { class: 'design-right' }, palette, buildRow, info, kpmBox));
    return {
      el, def: d,
      visible: () => ETT.isUnlocked(d),
      update() {
        const grid = ETT.designDraftGrid(d.id), key = grid.map((r) => r.join(',')).join('|');
        if (key !== liveKey) { live = ETT.designSim(d, grid, Math.random); liveKey = key; }
        const now = performance.now(), dt = Math.min(0.25, (now - lastT) / 1000); lastT = now;
        if (el.offsetParent) { live.step(dt); draw(); } // animate only while visible
        const cur = d.cost.currency, changed = ETT.designDraftChanged(d.id), cost = ETT.designBuildCost(d.id);
        for (const [id, o] of Object.entries(palBtns)) toggle(o.btn, 'on', id === tool);
        setText(buildLabel, !changed ? 'Blueprint = built' : cost.lt(0) ? 'Build (refund) ' : 'Build ');
        setText(buildCost, !changed ? '' : cost.lt(0) ? `+${money(cost.neg(), cur)}` : money(cost, cur));
        buildBtn.disabled = !changed || cost.gt(ETT.S.res[cur]);
        revertBtn.disabled = !changed;
        const count = (gr) => Object.keys(d.blocks).filter((b) => b !== EMPTY).map((b) => [b, ETT.designTypeCount(d.id, b, gr)]);
        const bp = count(ETT.designDraftGrid(d.id)), bt = Object.fromEntries(count(ETT.designGrid(d.id)));
        const typeRows = bp.filter(([b, n]) => n || bt[b]).map(([b, n]) => `<tr><td><span class="swatch" style="background:${d.blocks[b].color}"></span> ${d.blocks[b].name}</td><td>${bt[b]} → <b>${n}</b></td><td class="desc">next ${money(ETT.designBlockCost(d, b, n), cur)}</td></tr>`).join('');
        const mats = Object.entries(ETT.designMaterials(d.id)).map(([k, v]) => `${k} ×${v}`).join(', ') || 'none';
        setHTML(info, `<div class="small-title">Blocks (built → blueprint)</div><table>${typeRows}</table><div class="desc">Draw freely — nothing is paid until you press Build. Each block type gets pricier the more of it you have; removing blocks gives that back. Materials: ${mats}</div>`);
        const mb = ETT.designMeasure(d.id, 'draft'), mg = ETT.designMeasure(d.id), ref = ETT.designRef ? ETT.designRef() : 1;
        const rows = ETT.designMobs(d).map((id) => { const M = d.mobs[id];
          const avg = ETT.designAvg(d.id, id);
          return `<tr><td><span class="swatch" style="background:${M.color}"></span> ${M.name}</td><td>blueprint <b>×${U.fmt(mb.kpm[id] / ref, 2)}</b></td><td>built ×${U.fmt(mg.kpm[id] / ref, 2)}</td><td class="desc">towers ×${U.fmt(avg / ref, 2)}</td></tr>`;
        }).join('');
        setHTML(kpmBox, `<div class="small-title">Simulation (blueprint: ${mb.dryCells} dry cells, max ${d.mobCap} mobs)</div><table>${rows}</table><div class="desc">The view on the left simulates the blueprint. New towers use the BUILT design; towers you already have keep their rate ("towers").</div>`);
      },
    };
  };

  UI.renderers.activities = (d) => {
    const T = d.timing;
    const zone = h('div', { class: 'zone' }), perfect = h('div', { class: 'perfect' }), marker = h('div', { class: 'marker' });
    const track = h('div', { class: 'track' }, zone, perfect, marker);
    const water = h('div', { class: 'water' }, h('div', { class: 'bobber' }, '🎈'), h('div', { class: 'alert' }, '!'));
    const status = h('div', { class: 'act-status' }), result = h('div', { class: 'act-result' });
    const label = h('span');
    const btn = h('button', { class: 'btn big act-btn', onpointerdown: (e) => { e.preventDefault(); act(); } }, label, h('kbd', {}, 'Space'));
    const info = h('div', { class: 'desc act-info' });
    const autoBox = h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e) => (ETT.S.act[d.id].auto = e.target.checked) }), ' Auto-fishing');
    const log = h('ul', { class: 'act-log' });
    const el = h('div', { class: 'activity' }, water, track, status, btn, result, info, autoBox, log);

    let state = 'idle', biteAt = 0, zoneStart = 0, raf = 0, manual = false;
    const now = () => performance.now();
    const setState = (s) => { state = s; el.dataset.state = s; };
    setState('idle');

    function finish(gradeId, msg) {
      cancelAnimationFrame(raf);
      manual = true;
      const drops = ETT.activityResult(d.id, gradeId);
      manual = false;
      const gl = gradeId === 'miss' ? msg : d.grades[gradeId].label || gradeId;
      result.innerHTML = `<b class="${gradeId}">${gl}</b> ${drops.map((x) => `+${U.fmt(x.amount)} ${resLabel(x.res)}`).join(', ')}`;
      setState('result');
    }
    function animate() {
      const p = (now() - biteAt) / (T.sweep * 1000);
      marker.style.left = Math.min(100, p * 100) + '%';
      if (p >= 1) return finish('miss', 'It got away…');
      raf = requestAnimationFrame(animate);
    }
    function cast() {
      result.textContent = '';
      marker.style.left = '0%';
      biteAt = now() + ETT.activityWait(d) * 1000;
      setState('waiting');
    }
    function act() {
      if (!ETT.isUnlocked(d)) return;
      if (state === 'idle' || state === 'result') return cast();
      if (state === 'waiting') return finish('miss', 'Too early! The fish fled.');
      if (state === 'bite') {
        const p = (now() - biteAt) / (T.sweep * 1000);
        const center = zoneStart + T.zone / 2;
        if (Math.abs(p - center) <= T.perfect / 2 && d.grades.perfect) return finish('perfect');
        if (p >= zoneStart && p <= zoneStart + T.zone) return finish('good');
        return finish('miss', 'Missed!');
      }
    }
    UI.activityAction[d.id] = act;
    ETT.on('activity', ({ def, grade, drops }) => {
      if (def.id !== d.id || grade === 'miss') return;
      const li = h('li', {}, `${manual ? '' : '[auto] '}${drops.map((x) => `+${U.fmt(x.amount)} ${resLabel(x.res)}`).join(', ')}`);
      log.prepend(li);
      while (log.children.length > 6) log.lastChild.remove();
    });

    return {
      el, def: d, visible: () => ETT.isUnlocked(d) || !!d.lockText,
      update() {
        if (state === 'waiting' && now() >= biteAt) {
          zoneStart = 0.3 + Math.random() * (0.65 - T.zone);
          zone.style.left = zoneStart * 100 + '%'; zone.style.width = T.zone * 100 + '%';
          perfect.style.left = (zoneStart + T.zone / 2 - T.perfect / 2) * 100 + '%'; perfect.style.width = T.perfect * 100 + '%';
          biteAt = now();
          setState('bite');
          raf = requestAnimationFrame(animate);
        }
        setText(label, { idle: 'Cast', waiting: 'Waiting for a bite…', bite: 'HOOK IT!', result: 'Cast again' }[state]);
        const st = ETT.S.act[d.id];
        setText(status, st.streak ? `Perfect streak: ${st.streak} (+${U.fmt(Math.min(st.streak, d.streak.max) * d.streak.bonus)} luck)` : '');
        setText(info, `Catches: ${U.fmtInt(st.catches)} · Luck: ${U.fmt(ETT.activityQuality(d, 'good'))} (Good) / ${U.fmt(ETT.activityQuality(d, 'perfect'))} (Perfect)`);
        const au = d.auto && d.auto.unlock(g);
        show(autoBox, au);
        if (au) autoBox.firstChild.checked = st.auto;
      },
    };
  };

  UI.prestige = function (d) {
    if (!ETT.canPrestige(d)) return;
    if (ETT.S.settings.confirmPrestige) {
      UI.confirm(`${d.icon || ''} ${d.name}`, `${d.desc}\n\nYou can turn this confirmation off in Options.`, d.confirmLabel || d.name, () => ETT.prestige(d.id));
    } else ETT.prestige(d.id);
  };

  // ------------------------------------------------------------ special panels
  const special = {
    tree(p) {
      const nodes = ETT.treeNodes(p.tree), CW = 200, CH = 140, NW = 180, NH = 112;
      const maxX = Math.max(...nodes.map((n) => n.pos.x)), maxY = Math.max(...nodes.map((n) => n.pos.y));
      const W = (maxX + 1) * CW, H = (maxY + 1) * CH;
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('class', 'tree-lines');
      const center = (n) => [n.pos.x * CW + CW / 2, n.pos.y * CH + CH / 2];
      const lines = [];
      nodes.forEach((n) => n.requires.forEach((rid) => {
        const r = ETT.def(rid), [x1, y1] = center(r), [x2, y2] = center(n);
        const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        ln.setAttribute('x1', x1); ln.setAttribute('y1', y1 + NH / 2); ln.setAttribute('x2', x2); ln.setAttribute('y2', y2 - NH / 2);
        svg.append(ln); lines.push([ln, r]);
      }));
      const inner = h('div', { class: 'tree-inner', style: `width:${W}px;height:${H}px` }, svg);
      const els = nodes.map((n) => {
        const extra = h('div', { class: 'node-extra' });
        const el = h('button', { class: 'tnode', style: `left:${n.pos.x * CW + (CW - NW) / 2}px;top:${n.pos.y * CH + (CH - NH) / 2}px;width:${NW}px;height:${NH}px`, onclick: () => ETT.buyNode(n.id) },
          h('div', { class: 'node-name' }, n.icon || '', ' ', n.name), h('div', { class: 'node-desc' }, n.desc || ''), extra,
          h('div', { class: 'node-cost' }, `${U.fmt(n.cost.amount)} ${ETT.def(n.cost.currency).short || ''}`));
        inner.append(el);
        return [n, el, extra];
      });
      return { el: h('div', { class: 'tree' }, inner), visible: () => true, update() {
        els.forEach(([n, el, extra]) => {
          const owned = ETT.nodeOwned(n);
          toggle(el, 'owned', owned); toggle(el, 'available', ETT.nodeAvailable(n)); toggle(el, 'afford', ETT.canBuyNode(n));
          el.disabled = !ETT.canBuyNode(n);
          setText(extra, owned && n.describe ? n.describe(1, g) : '');
        });
        lines.forEach(([ln, r]) => ln.classList.toggle('on', ETT.nodeOwned(r)));
      } };
    },
    inventory(p) {
      const box = h('div', { class: 'inventory' });
      const list = R.resources.filter((r) => r.inventory && r.group === p.group); // panel.group picks which items it shows
      const any = () => list.some((r) => ETT.S.res[r.id] > 0);
      return { el: box, visible: () => true, update() {
        const rows = list.filter((r) => ETT.S.res[r.id] > 0).map((r) =>
          `<div class="inv"><span>${r.icon || ''} ${r.name}</span><b>${U.fmtInt(ETT.S.res[r.id])}</b>${r.describe || r.desc ? `<small>${r.describe ? r.describe(ETT.S.res[r.id], g) : r.desc}</small>` : ''}</div>`);
        setHTML(box, any() ? rows.join('') : '<div class="desc">Empty.</div>');
      } };
    },
    achievements() {
      const grid = h('div', { class: 'ach-grid' }), count = h('div', { class: 'ach-count' });
      const tiles = R.achievements.map((a) => {
        const t = h('div', { class: 'ach' }, h('div', { class: 'ico' }, a.icon || '🏆'), h('div', { class: 'name' }, a.name), h('div', { class: 'desc' }, a.desc), a.rewardText ? h('div', { class: 'reward' }, 'Reward: ' + a.rewardText) : null);
        grid.append(t);
        return [a, t];
      });
      return { el: h('div', {}, count, grid), visible: () => true,
        update() { let n = 0; tiles.forEach(([a, t]) => { toggle(t, 'done', ETT.S.ach[a.id]); if (ETT.S.ach[a.id]) n++; }); setText(count, `${n} / ${R.achievements.length} unlocked`); } };
    },
    stats() {
      const box = h('div', { class: 'stats' });
      return { el: box, visible: () => true, update() {
        const S = ETT.S, rows = [['Time played', U.fmtTime(S.stats.played)]];
        R.resources.forEach((r) => { rows.push([`Total ${r.name} earned`, U.fmt(S.stats.totals[r.id] || 0)]); rows.push([`Most ${r.name} held`, U.fmt(S.stats.best[r.id] || 0)]); });
        R.prestiges.forEach((p) => {
          rows.push([`${p.name}s`, U.fmtInt(S.prestige[p.id])]);
          rows.push([`Time in this ${p.name.toLowerCase()}`, U.fmtTime(S.stats.layerTime[p.id] || 0)]);
          if (S.stats.best['fastest.' + p.id]) rows.push([`Fastest ${p.name}`, U.fmtTime(S.stats.best['fastest.' + p.id])]);
        });
        R.goals.forEach((gl) => rows.push([gl.name, S.goals[gl.id] ? `Reached at ${U.fmtTime(S.goals[gl.id].time)}` : 'Not yet']));
        setHTML(box, rows.map(([k, v]) => `<div class="stat"><span>${k}</span><b>${v}</b></div>`).join(''));
      } };
    },
    options() {
      const ta = h('textarea', { rows: 4, placeholder: 'Paste a save here to import, or press Export.' });
      const msg = h('div', { class: 'opt-msg' });
      const say = (t) => { msg.textContent = t; };
      const confirmBox = h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e) => (ETT.S.settings.confirmPrestige = e.target.checked) }), ' Confirm before prestige');
      const keys = h('div', { class: 'desc' });
      const el = h('div', { class: 'options' },
        h('div', { class: 'btn-row' },
          h('button', { class: 'btn', onclick: () => say(ETT.save.write() ? 'Saved.' : 'Saving is unavailable in this browser.') }, 'Save'),
          h('button', { class: 'btn', onclick: () => { ta.value = ETT.save.exportString(); ta.select(); try { navigator.clipboard.writeText(ta.value); say('Exported and copied to clipboard.'); } catch (e) { say('Exported. Copy the text above.'); } } }, 'Export'),
          h('button', { class: 'btn', onclick: () => { try { ETT.save.importString(ta.value); UI.rebuild(); say('Imported.'); } catch (e) { say('That save could not be read.'); } } }, 'Import'),
          h('button', { class: 'btn danger', onclick: () => UI.confirm('Hard reset', 'Delete ALL progress? This cannot be undone.', 'Delete everything', () => { ETT.save.wipe(); UI.rebuild(); }) }, 'Hard reset')),
        ta, msg, confirmBox, h('h3', {}, 'Hotkeys'), keys);
      return { el, visible: () => true, update() {
        confirmBox.firstChild.checked = ETT.S.settings.confirmPrestige;
        const list = R.all.filter((d) => d.hotkey).map((d) => `<b>${d.hotkey === ' ' ? 'SPACE' : d.hotkey.toUpperCase()}</b> ${({ generators: 'buy until milestone (Shift: buy 1)', upgrades: 'buy max', converters: 'trade', activities: 'cast / hook (on its tab)' })[d.kind] || ''} — ${d.name}`);
        setHTML(keys, ['<b>M</b> Max All'].concat(list).join('<br>'));
      } };
    },
  };

  // ------------------------------------------------------------ build
  function buildHeader() {
    const bar = document.getElementById('res-bar'); bar.innerHTML = '';
    UI.header = R.resources.filter((r) => r.header).map((r) => {
      const amt = h('div', { class: 'res-amt' }), rate = h('div', { class: 'res-rate' });
      const box = h('div', { class: 'res ' + (r.cls || '') }, h('div', { class: 'res-name' }, r.icon || '', ' ', r.name), amt, rate);
      bar.append(box);
      return () => {
        show(box, !r.unlock || ETT.isUnlocked(r));
        const stream = R.converters.find((c) => c.from === r.id && ETT.convContinuous(c));
        const nr = UI.netRate(r.id);
        if (stream) { setText(amt, `${U.fmt(ETT.rateOf(r.id))}/s`); setText(rate, `⇄ auto-traded by the ${stream.name}`); }
        else { setText(amt, U.fmt(ETT.S.res[r.id])); setText(rate, nr > 0 ? `+${U.fmt(nr)}/s` : ''); }
        toggle(amt, 'streaming', !!stream);
      };
    });
    const goal = document.getElementById('goal'); goal.innerHTML = '';
    R.goals.filter((gl) => gl.resource).forEach((gl) => {
      const fill = h('div', { class: 'bar-fill' }), txt = h('span', { class: 'bar-text' });
      goal.append(h('div', { class: 'bar goal-bar', title: gl.desc }, fill, txt));
      UI.header.push(() => {
        const p = U.clamp(U.log10(Math.max(1, ETT.S.stats.best[gl.resource] || 0)) / Math.log10(gl.target), 0, 1);
        fill.style.width = (p * 100).toFixed(2) + '%';
        setText(txt, ETT.S.goals[gl.id] ? `${gl.name} — COMPLETE` : `${gl.name}: ${(p * 100).toFixed(2)}% (best ${U.fmt(ETT.S.stats.best[gl.resource] || 0)} / ${U.fmt(gl.target)})`);
      });
    });
    const badge = document.getElementById('world-badge'); badge.innerHTML = '';
    R.prestiges.forEach((p) => {
      const b = h('span', { class: 'badge' }); badge.append(b);
      UI.header.push(() => { show(b, !(p.hideCountAtZero && !ETT.S.prestige[p.id])); setText(b, `${p.icon || ''} ${p.countLabel ? p.countLabel(ETT.S.prestige[p.id]) : p.name + ' ' + ETT.S.prestige[p.id]}`); });
    });
  }

  function buildTabs() {
    const nav = document.getElementById('tabs'), main = document.getElementById('content');
    nav.innerHTML = ''; main.innerHTML = ''; UI.items = []; UI.tabEls = {};
    R.tabs.forEach((t) => {
      const btn = h('button', { class: 'tab', onclick: () => UI.showTab(t.id) }, t.name);
      nav.append(btn);
      const page = h('section', { class: 'page', 'data-tab': t.id });
      const areas = { side: h('div', { class: 'area side' }), main: h('div', { class: 'area main' }), full: h('div', { class: 'area full' }) };
      page.append(areas.side, areas.main, areas.full);
      main.append(page);
      UI.tabEls[t.id] = { btn, page, def: t };
      R.panels.filter((p) => p.tab === t.id).forEach((p) => {
        const body = h('div', { class: 'panel-body' });
        const head = h('div', { class: 'panel-head' }, h('h2', {}, p.title));
        if (p.maxAll) head.append(h('button', { class: 'btn small', onclick: () => ETT.maxAll() }, 'Max All ', h('kbd', {}, 'M')));
        const panel = h('div', { class: 'panel', 'data-panel': p.id }, head, p.desc ? h('div', { class: 'desc panel-desc' }, p.desc) : null, body);
        areas[p.area || (p.type ? 'full' : 'main')].append(panel);
        const kids = [];
        if (p.type) kids.push(special[p.type](p));
        else R.all.filter((d) => (d.panel === p.id || (p.include || []).includes(d.id)) && UI.renderers[d.kind]).forEach((d) => kids.push(UI.renderers[d.kind](d)));
        kids.forEach((k) => body.append(k.el));
        UI.items.push(...kids);
        UI.items.push({ el: panel, visible: () => (!p.unlock || p.unlock(g)) && kids.some((k) => k.visible()), update() {} });
      });
    });
  }

  UI.showTab = function (id) {
    UI.activeTab = id;
    for (const k in UI.tabEls) { const t = UI.tabEls[k]; toggle(t.btn, 'active', k === id); show(t.page, k === id); }
  };

  UI.rebuild = function () {
    buildHeader(); buildTabs(); UI.showTab(UI.activeTab || R.tabs[0].id); UI.update();
  };

  UI.update = function () {
    UI.header.forEach((f) => f());
    for (const k in UI.tabEls) {
      const t = UI.tabEls[k], open = !t.def.unlock || t.def.unlock(g);
      show(t.btn, open);
      if (!open && UI.activeTab === k) UI.showTab(R.tabs[0].id);
    }
    for (const it of UI.items) {
      const vis = it.visible();
      show(it.el, vis);
      if (vis && it.el.closest('.page') && !it.el.closest('.page').hidden) it.update();
    }
  };

  // ------------------------------------------------------------ toasts & modal
  UI.toast = function (html, cls = '') {
    const t = h('div', { class: 'toast ' + cls }); t.innerHTML = html;
    const box = document.getElementById('toasts');
    box.append(t);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => t.classList.add('out'), 3500);
    setTimeout(() => t.remove(), 4200);
  };
  UI.modal = function (title, body, buttons) {
    const m = document.getElementById('modal'); m.innerHTML = '';
    const close = () => { m.hidden = true; };
    const box = h('div', { class: 'modal-box' }, h('h2', {}, title), h('div', { class: 'modal-body' }, body),
      h('div', { class: 'btn-row' }, buttons.map(([label, fn, cls]) => h('button', { class: 'btn ' + (cls || ''), onclick: () => { close(); fn && fn(); } }, label))));
    m.append(box); m.hidden = false;
  };
  UI.confirm = (title, body, ok, fn) => UI.modal(title, body, [['Cancel', null], [ok, fn, 'primary']]);

  ETT.on('achievement', (a) => UI.toast(`🏆 <b>Achievement:</b> ${a.name}${a.rewardText ? `<br><small>${a.rewardText}</small>` : ''}`, 'gold'));
  ETT.on('unlock', ({ def, first }) => { if (first && def.name) UI.toast(`🔓 Unlocked: <b>${def.name}</b>`); });
  ETT.on('prestige', ({ def, count, gain }) => UI.toast(`${def.icon || ''} Welcome to <b>${def.countLabel ? def.countLabel(count) : def.name}</b>${gain ? `<br>+${U.fmt(gain)} ${ETT.def(def.gain.resource).name}` : ''}`, 'gold'));
  ETT.on('goal', (gl) => UI.modal(`♾️ ${gl.name}`, `You reached ${gl.desc.replace(/^Hold /, '')}\nTime played: ${U.fmtTime(ETT.S.stats.played)}\n\nThe tower stands eternal. Eternity is now unlocked on the Tower tab.`, [['Keep playing', null, 'primary']]));

  // ------------------------------------------------------------ hotkeys (from definitions)
  document.addEventListener('keydown', (e) => {
    if ((e.target.matches && e.target.matches('input, textarea')) || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === 'm') { ETT.maxAll(); return; }
    const code = e.code.startsWith('Digit') ? e.code.slice(5) : key;
    const d = R.all.find((x) => x.hotkey === code || x.hotkey === key);
    if (!d) return;
    if (d.kind === 'generators') e.shiftKey ? ETT.buy(d.id, 1) : ETT.buyStep(d.id);
    else if (d.kind === 'upgrades') ETT.buyMax(d.id);
    else if (d.kind === 'converters') ETT.convert(d.id);
    else if (d.kind === 'activities') {
      const page = UI.tabEls && Object.values(UI.tabEls).find((t) => t.page.contains(document.querySelector(`[data-panel="${d.panel}"]`)));
      if (page && page.def.id === UI.activeTab && UI.activityAction[d.id]) { e.preventDefault(); UI.activityAction[d.id](); }
    }
  });

  ETT.on('buffEnd', (d) => UI.toast(`${d.icon || ''} <b>${d.name}</b> wore off.`));
  ETT.on('buffStart', (d) => UI.toast(`${d.icon || ''} <b>${d.name}</b> inserted!`, 'gold'));
})();
