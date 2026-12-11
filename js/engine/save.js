/* Save / load / export / import. Saves are merged onto a fresh state, so adding content never breaks old saves. */
(function () {
  const ETT = (globalThis.ETT = globalThis.ETT || {});
  const KEY = 'eternal-trap-tower-save-v1';

  const key = () => globalThis.ETT_SAVE_KEY || KEY; // debug mode uses its own slot
  const store = {
    get() { try { return globalThis.localStorage ? localStorage.getItem(key()) : null; } catch (e) { return null; } },
    set(v) { try { if (globalThis.localStorage) localStorage.setItem(key(), v); return true; } catch (e) { return false; } },
    del() { try { if (globalThis.localStorage) localStorage.removeItem(key()); } catch (e) { /* ignore */ } },
  };

  const enc = (s) => btoa(unescape(encodeURIComponent(s)));
  const dec = (s) => decodeURIComponent(escape(atob(s.trim())));

  ETT.save = {
    serialize: () => JSON.stringify(ETT.S),
    write() { ETT.S.lastTick = Date.now(); return store.set(ETT.save.serialize()); },
    read() {
      const raw = store.get();
      if (!raw) return null;
      try { return JSON.parse(raw); } catch (e) { return null; }
    },
    exportString: () => enc(ETT.save.serialize()),
    importString(str) {
      const data = JSON.parse(dec(str)); // throws on bad input; caller shows the error
      ETT.S = ETT.mergeState(data);
      ETT.S.lastTick = Date.now();
      ETT.invalidate();
      ETT.save.write();
    },
    wipe() { store.del(); ETT.S = ETT.freshState(); ETT.invalidate(); },
  };
})();
