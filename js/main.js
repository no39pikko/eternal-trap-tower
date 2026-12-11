/* Boot: load save, apply offline progress, run the game loop. */
(function () {
  const U = ETT.util;
  const OFFLINE_CAP = 24 * 3600; // seconds of offline progress granted at most
  const TICK_MS = 50, SAVE_MS = 10000;

  ETT.init(ETT.save.read());

  // offline progress
  const away = Math.min(OFFLINE_CAP, (Date.now() - (ETT.S.lastTick || Date.now())) / 1000);
  const before = {};
  ETT.registry.resources.forEach((r) => (before[r.id] = ETT.S.res[r.id]));
  if (away > 10) ETT.simulate(away);

  ETT.ui.rebuild();
  if (away > 10) {
    const gains = ETT.registry.resources.filter((r) => ETT.S.res[r.id].gt(before[r.id]))
      .map((r) => `${r.icon} +${U.fmt(ETT.S.res[r.id].sub(before[r.id]))}`).join(' &nbsp; ') || 'Nothing gained.';
    ETT.ui.toast(`⏳ Away for ${U.fmtTime(away)}<br>${gains}`, 'gold');
  }

  let last = Date.now(), lastSave = Date.now();
  setInterval(() => {
    const now = Date.now();
    let dt = (now - last) / 1000;
    last = now;
    if (ETT.debug) dt *= ETT.debug.speed; // debug mode game speed
    if (dt > 1) ETT.simulate(Math.min(dt, OFFLINE_CAP)); // tab was throttled in the background
    else ETT.tick(dt);
    ETT.ui.update();
    if (now - lastSave > SAVE_MS) { ETT.save.write(); lastSave = now; }
  }, TICK_MS);
  addEventListener('beforeunload', () => ETT.save.write());
  ETT.on('prestige', () => ETT.save.write());
})();
