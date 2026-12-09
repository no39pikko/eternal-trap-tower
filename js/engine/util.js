/* Eternal Trap Tower — generic helpers (no game content here). */
(function () {
  const ETT = (globalThis.ETT = globalThis.ETT || {});
  const U = (ETT.util = {});

  U.MAX = Number.MAX_VALUE; // the pre-Break-Infinity limit

  /** Format a number for display. Integers below 1e6 get commas, bigger numbers go scientific. */
  U.fmt = function (x, decimals = 2) {
    if (x instanceof ETT.Big) {
      if (x.e === Infinity) return x.m > 0 ? '∞' : '-∞';
      if (Math.abs(x.e) < 300) return U.fmt(x.toNumber(), decimals);
      let m = x.m, e = x.e;
      if (Math.abs(Number(m.toFixed(decimals))) >= 10) { m /= 10; e += 1; }
      return m.toFixed(decimals) + 'e' + (e >= 1e9 ? U.fmt(e, 2) : e.toLocaleString('en-US').replace(/,/g, ''));
    }
    if (x === undefined || x === null || Number.isNaN(x)) return '?';
    if (!Number.isFinite(x)) return x > 0 ? '∞' : '-∞';
    if (x === 0) return '0';
    const a = Math.abs(x);
    if (a < 1e-3) return x.toExponential(decimals).replace('e', 'e');
    if (a < 1000) return String(Number(x.toFixed(a < 10 ? decimals : a < 100 ? 1 : 0)));
    if (a < 1e6) return Math.floor(x).toLocaleString('en-US');
    let e = Math.floor(Math.log10(a));
    let m = x / Math.pow(10, e);
    if (Math.abs(Number(m.toFixed(decimals))) >= 10) { m /= 10; e += 1; }
    return m.toFixed(decimals) + 'e' + e;
  };

  /** Format a count of things (floors values so fractional production reads as whole units). */
  U.fmtInt = (x) => (Math.abs(x) < 1e6 ? U.fmt(Math.floor(x)) : U.fmt(x)); // Big: valueOf is used below 1e6

  U.fmtTime = function (sec) {
    if (!Number.isFinite(sec)) return '∞';
    sec = Math.max(0, sec);
    if (sec < 60) return sec.toFixed(sec < 10 ? 1 : 0) + 's';
    const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60);
    if (d) return `${d}d ${h}h ${m}m`;
    if (h) return `${h}h ${m}m ${s}s`;
    return `${m}m ${s}s`;
  };

  /** Power softcap: past `start`, growth is raised to `power` (AD style). */
  U.softcap = function (v, start, power) {
    if (start == null || v <= start) return v;
    return start * Math.pow(v / start, power);
  };

  /**
   * Generic cost curve, configured from data:
   *   base * mult^floor(n/step) * scaleMult^(k(k+1)/2)   where k = n - scaleStart + 1 (once n >= scaleStart)
   * The last term is the super-exponential "cost softcap" (like AD's post-Infinity dimension scaling).
   */
  U.costAt = function (c, n) {
    const B = ETT.B;
    let v = B(c.base).mul(B(c.mult).pow(Math.floor(n / (c.step || 1))));
    if (c.scaleStart != null && n >= c.scaleStart) {
      const k = n - c.scaleStart + 1;
      v = v.mul(B(c.scaleMult).pow((k * (k + 1)) / 2));
    }
    return v;
  };

  U.clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  U.log10 = (x) => (x instanceof ETT.Big ? (x.m > 0 ? x.log10() : 0) : x > 0 ? Math.log10(x) : 0);
})();
