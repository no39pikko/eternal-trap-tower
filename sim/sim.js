/*
 * Balance simulator: loads the real engine + content (from index.html script order, skipping UI)
 * and plays with a greedy bot.
 * Usage: node sim/sim.js [hours=6] [clickInterval=2] [fishEvery=12 (0 = never fish)] [catalysts=1]
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"([^>]*)><\/script>/g)].filter((m) => !m[2].includes('data-browser-only')).map((m) => m[1]);
for (const s of scripts) vm.runInThisContext(fs.readFileSync(path.join(root, s), 'utf8'), { filename: s });

const ETT = globalThis.ETT, U = ETT.util, R = ETT.registry;
const hours = Number(process.argv[2] || 6);
const clickEvery = Number(process.argv[3] || 2);
const fishEvery = Number(process.argv[4] ?? 12);
const useCatalysts = Number(process.argv[5] ?? 1) === 1;
const quiet = process.env.SIM_QUIET === '1';
const maxEternities = Number(process.env.SIM_ETERNITIES || 0); // 0 = stop at first 1e308
ETT.init(null);

const dt = 0.5;
let t = 0, lastClick = 0, lastLog = 0, lastFish = 0, lastGain = ETT.B(1);
const log = (msg) => console.log(`[${U.fmtTime(t).padStart(10)}] ${msg}`);
ETT.on('prestige', ({ def, count, time, gain }) => { if (def.id === 'eternity') log(`=== ETERNITY ${count} (took ${U.fmtTime(time)}, +${U.fmt(gain)} dia, total ${U.fmt(ETT.S.res.diamond)})`); else if (!quiet || maxEternities === 0) log(`WORLD ${count + 1}  (run took ${U.fmtTime(time)})`); });
ETT.on('goal', (gl) => log(`*** GOAL "${gl.name}" reached ***`));
if (!quiet) ETT.on('achievement', (a) => log(`  ach: ${a.name}`));
const used = {};
ETT.on('buffStart', (d) => (used[d.id] = (used[d.id] || 0) + 1));

// ---- catalyst bot: pick the best grade affordable with ~60s of stockpiled flesh, pause trade, craft, insert
const recipes = R.recipes.filter((r) => r.id.startsWith('craft_catalyst'));
function totalNeed(recipe, res) {
  let n = 0;
  for (const [id, need] of ETT.recipeInputs(recipe)) {
    if (id === res) n += need;
    const sub = recipes.find((r) => r.outputs[id]);
    if (sub) n += need * Math.max(0, totalNeed(sub, res));
  }
  return n;
}
function craftChain(recipe) {
  for (const [id, need] of ETT.recipeInputs(recipe)) {
    const sub = recipes.find((r) => r.outputs[id]);
    if (sub) while (ETT.S.res[id] < need) { if (!craftChain(sub)) return false; }
  }
  return ETT.craft(recipe.id, 1) === 1;
}
let target = null;
function catalystBot() {
  if (!useCatalysts || ETT.activeBuff('catalyst')) return;
  const butcher = ETT.S.conv.butcher;
  const owned = [...R.buffs].reverse().find((d) => ETT.canActivate(d));
  if (owned) { ETT.activateBuff(owned.id); return; }
  if (!target) {
    const rate = ETT.rateOf('flesh');
    target = [...recipes].reverse().find((r) => ETT.isUnlocked(r) && totalNeed(r, 'flesh') <= rate * 60 && totalNeed(r, 'crystal') <= ETT.S.res.crystal) || null;
    if (!target) return;
    butcher.auto = false; // stockpile
  }
  if (ETT.S.res.flesh >= totalNeed(target, 'flesh')) {
    if (craftChain(target)) ETT.activateBuff('buff_' + Object.keys(target.outputs)[0]);
    target = null;
    butcher.auto = true;
  }
}
ETT.on('prestige', () => { target = null; ETT.S.conv.butcher.auto = true; });

// ---- design bot: floor everywhere, holes on every odd/odd cell (best zombie layout), built outward from the center
function designBot() {
  if (process.env.SIM_NODESIGN === '1') return;
  const d = ETT.def('tower'), grid = ETT.designGrid('tower');
  const want = (x, y) => (x % 2 === 1 && y % 2 === 1 ? 'hole' : 'floor');
  const todo = [];
  for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if (ETT.designInArea(d, x, y) && grid[y][x] !== want(x, y)) todo.push([x, y, want(x, y)]);
  if (!todo.length) return;
  todo.sort((a, b) => Math.hypot(a[0] - 5, a[1] - 5) - Math.hypot(b[0] - 5, b[1] - 5));
  const cost = ETT.designPlaceCost('tower', ...todo[0]);
  if (ETT.S.res.emerald.gte(cost.mul(20))) ETT.designPlace('tower', ...todo[0]);
}
let designDoneLogged = false;
ETT.on('design', () => { const n = ETT.designBlockCount('tower'); if (n >= (designDoneLogged || 0) + 20 || n === 121) { designDoneLogged = n; log(`*** design ${n} blocks: ${JSON.stringify(ETT.designMeasure('tower').kpm)}`); } });

while (t < hours * 3600) {
  ETT.tick(dt); t += dt;
  const auto = ETT.autoUnlocked(ETT.def('butcher'));
  if ((!auto || !ETT.S.conv.butcher.auto) && !target && t - lastClick >= clickEvery) { ETT.convert('butcher'); lastClick = t; }
  if (ETT.canPrestige(ETT.def('world'))) { ETT.prestige('world'); continue; }
  catalystBot();
  const fishing = ETT.def('fishing');
  if (fishEvery > 0 && ETT.isUnlocked(fishing) && t - lastFish >= fishEvery) {
    lastFish = t;
    ETT.activityResult('fishing', Math.random() < 0.3 ? 'perfect' : Math.random() < 0.85 ? 'good' : 'miss');
  }
  ETT.maxAll();
  designBot();
  // Overworld bot: diamonds → enchants / jukebox / discs (cheapest first), crush at the wall, light the portal
  if (ETT.S.upg.breakInfinity >= 1) {
    const dShop = R.upgrades.filter((d) => d.cost.currency === 'diamond');
    for (let k = 0; k < 50; k++) { const c = dShop.filter((d) => ETT.isUnlocked(d) && ETT.canAfford(d)).sort((x, y) => ETT.cost(x).cmp(ETT.cost(y)))[0]; if (!c) break; ETT.buy(c.id, 1); }
    if (ETT.canPrestige(ETT.def('crush'))) { ETT.prestige('crush'); log(`##### OBSIDIAN ${ETT.S.prestige.crush}  (eternities ${ETT.S.prestige.eternity})`); lastGain = ETT.B(1); }
    if (ETT.isUnlocked(ETT.def('netherPortal')) && ETT.canAfford(ETT.def('netherPortal'))) { ETT.buy('netherPortal', 1); log('##### NETHER PORTAL LIT'); break; }
  }
  if (!quiet && t - lastLog >= 600) {
    lastLog = t;
    const S = ETT.S;
    log(`EM ${U.fmt(S.res.emerald)} | W${S.prestige.world + 1} | TT ${S.gen.tt.bought}/${ETT.prestigeReq(ETT.def('world')).need} lv${S.upg.ttLevel} | Sp ${S.gen.spawner.bought} SG ${S.gen.spawnerGen.bought} | crystal ${U.fmt(S.res.crystal)} books ${R.resources.filter((r) => r.id.startsWith('book_')).map((r) => S.res[r.id]).join('/')}`);
  }
  if (ETT.S.goals.eternal && !maxEternities) break;
  // Before Break Infinity: Eternity as soon as possible. After: when the diamond gain has grown 1.5× over the last one (or 15 min passed).
  const broken = ETT.S.upg.breakInfinity >= 1;
  const lt = ETT.S.stats.layerTime.eternity;
  if (maxEternities && ETT.canPrestige(ETT.def('eternity')) &&
      (!broken || (lt > 60 && ETT.diamondGain().gte(lastGain.mul(1.5))) || lt > 900)) {
    const gainNow = ETT.diamondGain(), emNow = ETT.S.res.emerald;
    ETT.prestige('eternity');
    lastGain = gainNow;
    if (broken) log(`    em ${U.fmt(emNow)}  dia ${U.fmt(ETT.S.res.diamond)}  obs ${ETT.S.prestige.crush}`);
    target = null;
    for (let k = 0; k < 50; k++) { const n = R.treeNodes.filter((x) => ETT.canBuyNode(x)).sort((a, b) => a.cost.amount - b.cost.amount)[0]; if (!n) break; ETT.buyNode(n.id); }
    ETT.buy('breakInfinity', 1);
    const shop = ['epMult'].map(ETT.def);
    for (let k = 0; k < 10000; k++) { // cheapest first
      const c = shop.filter((d) => ETT.canAfford(d)).sort((x, y) => ETT.cost(x).cmp(ETT.cost(y)))[0];
      if (!c || (!ETT.S.upg.breakInfinity && ETT.isUnlocked(ETT.def('breakInfinity')))) break; // save up for Break Infinity
      ETT.buy(c.id, 1);
    }
    if (ETT.S.prestige.eternity >= maxEternities) break;
  }
}
log('catalysts used: ' + JSON.stringify(used));
log('done');
