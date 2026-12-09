/*
 * Big numbers for Break Infinity: value = m × 10^e  (1 <= |m| < 10, e may be far beyond 308).
 * Immutable. Every method accepts a Big, a number or a string.
 * valueOf() returns a plain number (Infinity past 1.8e308), so content code may still compare
 * Bigs against ordinary numbers: `g.get('emerald') >= 1e6` keeps working.
 * Use the methods (add/mul/pow/gte...) wherever a value can grow past 1e308.
 */
(function () {
  const ETT = (globalThis.ETT = globalThis.ETT || {});
  const P10 = [];
  for (let i = -330; i <= 310; i++) P10[i + 330] = Number('1e' + i);
  const pow10 = (k) => (k >= -330 && k <= 310 ? P10[k + 330] : Math.pow(10, k));

  class Big {
    constructor(m, e) { this.m = m; this.e = e; }

    static from(x) {
      if (x instanceof Big) return x;
      if (typeof x === 'number') return Big.num(x);
      if (typeof x === 'string') {
        const i = x.search(/e/i);
        if (i > 0) { const m = parseFloat(x.slice(0, i)), e = parseFloat(x.slice(i + 1)); if (Number.isFinite(m) && Number.isFinite(e)) return Big.norm(m, e); }
        return Big.num(Number(x));
      }
      if (x && typeof x === 'object' && 'm' in x && 'e' in x) return Big.norm(x.m, x.e);
      return ZERO;
    }
    static num(x) {
      if (x === 0 || Number.isNaN(x)) return ZERO;
      if (!Number.isFinite(x)) return x > 0 ? INF : NEG_INF;
      return Big.norm(x, 0);
    }
    static norm(m, e) {
      if (m === 0 || Number.isNaN(m) || Number.isNaN(e)) return ZERO;
      if (!Number.isFinite(m) || e === Infinity) return m > 0 ? INF : NEG_INF;
      if (e === -Infinity) return ZERO;
      const k = Math.floor(Math.log10(Math.abs(m)));
      m = m / pow10(k); e += k;
      if (Math.abs(m) >= 10) { m /= 10; e += 1; } else if (Math.abs(m) < 1) { m *= 10; e -= 1; }
      return new Big(m, e);
    }

    // ---- arithmetic
    add(b) {
      b = Big.from(b);
      if (this.m === 0) return b;
      if (b.m === 0) return this;
      if (this.e === Infinity || b.e === Infinity) return this.e >= b.e ? this : b;
      const [hi, lo] = this.e >= b.e ? [this, b] : [b, this];
      const d = hi.e - lo.e;
      if (d > 17) return hi;
      return Big.norm(hi.m + lo.m / pow10(d), hi.e);
    }
    sub(b) { b = Big.from(b); return this.add(new Big(-b.m, b.e)); }
    mul(b) { b = Big.from(b); if (this.m === 0 || b.m === 0) return ZERO; return Big.norm(this.m * b.m, this.e + b.e); }
    div(b) { b = Big.from(b); if (b.m === 0) return this.m === 0 ? ZERO : INF; if (this.m === 0) return ZERO; return Big.norm(this.m / b.m, this.e - b.e); }
    pow(p) {
      p = Number(p);
      if (p === 0) return ONE;
      if (this.m === 0) return p > 0 ? ZERO : INF;
      if (this.m < 0) return ZERO; // never needed by the game
      const l = this.log10() * p;
      if (!Number.isFinite(l)) return l > 0 ? INF : ZERO;
      const e = Math.floor(l);
      return Big.norm(Math.pow(10, l - e), e);
    }
    sqrt() { return this.pow(0.5); }
    neg() { return new Big(-this.m, this.e); }
    abs() { return this.m < 0 ? this.neg() : this; }
    floor() {
      if (this.e >= 16 || this.m === 0) return this;
      if (this.e < 0) return this.m < 0 ? Big.num(-1) : ZERO;
      return Big.num(Math.floor(this.toNumber()));
    }
    log10() { return this.m <= 0 ? (this.m === 0 ? -Infinity : NaN) : Math.log10(this.m) + this.e; }

    // ---- comparison
    cmp(b) {
      b = Big.from(b);
      if (this.m === 0 || b.m === 0 || Math.sign(this.m) !== Math.sign(b.m)) return Math.sign(this.m - b.m) || Math.sign(this.m) - Math.sign(b.m);
      const s = Math.sign(this.m);
      if (this.e !== b.e) return this.e > b.e ? s : -s;
      return this.m === b.m ? 0 : this.m > b.m ? 1 : -1;
    }
    gt(b) { return this.cmp(b) > 0; }
    gte(b) { return this.cmp(b) >= 0; }
    lt(b) { return this.cmp(b) < 0; }
    lte(b) { return this.cmp(b) <= 0; }
    eq(b) { return this.cmp(b) === 0; }
    max(b) { b = Big.from(b); return this.gte(b) ? this : b; }
    min(b) { b = Big.from(b); return this.lte(b) ? this : b; }
    isZero() { return this.m === 0; }
    isFinite() { return Number.isFinite(this.e); }

    // ---- conversion
    toNumber() {
      if (this.m === 0) return 0;
      if (this.e > 308) return this.m > 0 ? Infinity : -Infinity;
      if (this.e < -324) return 0;
      return this.e < -300 ? this.m * pow10(this.e + 20) / 1e20 : this.m * pow10(this.e);
    }
    valueOf() { return this.toNumber(); }
    toString() { return this.e > 300 || this.e < -300 ? `${this.m}e${this.e}` : String(this.toNumber()); }
    /** Saves stay plain numbers while they fit, strings ("1.5e4000") beyond. */
    toJSON() { return this.e > 300 ? (this.e === Infinity ? 'Infinity' : `${this.m}e${this.e}`) : this.toNumber(); }
  }
  const ZERO = new Big(0, 0), ONE = new Big(1, 0), INF = new Big(1, Infinity), NEG_INF = new Big(-1, Infinity);
  Big.ZERO = ZERO; Big.ONE = ONE; Big.INF = INF;
  /** Sum / product helpers that accept anything. */
  Big.max = (a, b) => Big.from(a).max(b);
  Big.min = (a, b) => Big.from(a).min(b);

  ETT.Big = Big;
  ETT.B = Big.from;
})();
