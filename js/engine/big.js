/*
 * Big numbers for Break Infinity: value = m × 10^e  (1 <= |m| < 10, e may be far beyond 308).
 * Immutable. Every method accepts a Big, a number or a string.
 * valueOf() returns a plain number (Infinity past 1.8e308), so content code may still compare
 * Bigs against ordinary numbers: `g.get('emerald') >= 1e6` keeps working.
 * Use the methods (add/mul/pow/gte...) wherever a value can grow past 1e308.
 *
 * Exactness: while a value fits in an ordinary number it also carries that number (n) and all arithmetic
 * is done natively, so small counts stay exact (49 + 1 is 50, not 49.99999999999999).
 * Only past ~1e300 does it switch to mantissa/exponent math.
 */
(function () {
  const ETT = (globalThis.ETT = globalThis.ETT || {});
  const P10 = [];
  for (let i = -330; i <= 310; i++) P10[i + 330] = Number('1e' + i);
  const pow10 = (k) => (k >= -330 && k <= 310 ? P10[k + 330] : Math.pow(10, k));
  const LIM = 1e300;
  const native = (r) => r === 0 || (Number.isFinite(r) && Math.abs(r) < LIM && Math.abs(r) > 1 / LIM);

  class Big {
    constructor(m, e, n) { this.m = m; this.e = e; if (n !== undefined) this.n = n; }

    static from(x) {
      if (x instanceof Big) return x;
      if (typeof x === 'number') return Big.num(x);
      if (typeof x === 'string') {
        const i = x.search(/e/i);
        if (i > 0) { const m = parseFloat(x.slice(0, i)), e = parseFloat(x.slice(i + 1)); if (Number.isFinite(m) && Number.isFinite(e)) return Math.abs(e) < 300 ? Big.num(Number(x)) : Big.norm(m, e); }
        return Big.num(Number(x));
      }
      if (x && typeof x === 'object' && 'm' in x && 'e' in x) return Big.norm(x.m, x.e);
      return ZERO;
    }
    static num(x) {
      if (x === 0 || Number.isNaN(x)) return ZERO;
      if (!Number.isFinite(x)) return x > 0 ? INF : NEG_INF;
      const b = Big.norm(x, 0);
      return native(x) ? new Big(b.m, b.e, x) : b;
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
      if (this.n !== undefined && b.n !== undefined && native(this.n + b.n)) return Big.num(this.n + b.n);
      if (this.m === 0) return b;
      if (b.m === 0) return this;
      if (this.e === Infinity || b.e === Infinity) return this.e >= b.e ? this : b;
      const [hi, lo] = this.e >= b.e ? [this, b] : [b, this];
      const d = hi.e - lo.e;
      if (d > 17) return hi;
      return Big.norm(hi.m + lo.m / pow10(d), hi.e);
    }
    sub(b) { b = Big.from(b); return this.add(b.neg()); }
    mul(b) { b = Big.from(b); if (this.n !== undefined && b.n !== undefined && native(this.n * b.n)) return Big.num(this.n * b.n); if (this.m === 0 || b.m === 0) return ZERO; return Big.norm(this.m * b.m, this.e + b.e); }
    div(b) { b = Big.from(b); if (this.n !== undefined && b.n !== undefined && b.n !== 0 && native(this.n / b.n)) return Big.num(this.n / b.n); if (b.m === 0) return this.m === 0 ? ZERO : INF; if (this.m === 0) return ZERO; return Big.norm(this.m / b.m, this.e - b.e); }
    pow(p) {
      p = Number(p);
      if (p === 0) return ONE;
      if (this.m === 0) return p > 0 ? ZERO : INF;
      if (this.m < 0) return ZERO; // never needed by the game
      if (this.n !== undefined) { const r = Math.pow(this.n, p); if (native(r)) return Big.num(r); }
      const l = this.log10() * p;
      if (!Number.isFinite(l)) return l > 0 ? INF : ZERO;
      const e = Math.floor(l);
      return Big.norm(Math.pow(10, l - e), e);
    }
    sqrt() { return this.pow(0.5); }
    neg() { return this.n !== undefined ? Big.num(-this.n) : new Big(-this.m, this.e); }
    abs() { return this.m < 0 ? this.neg() : this; }
    floor() {
      if (this.n !== undefined) return Big.num(Math.floor(this.n));
      if (this.e >= 16 || this.m === 0) return this;
      if (this.e < 0) return this.m < 0 ? Big.num(-1) : ZERO;
      return Big.num(Math.floor(this.toNumber()));
    }
    log10() { return this.m <= 0 ? (this.m === 0 ? -Infinity : NaN) : Math.log10(this.m) + this.e; }

    // ---- comparison
    cmp(b) {
      b = Big.from(b);
      if (this.n !== undefined && b.n !== undefined) return this.n === b.n ? 0 : this.n > b.n ? 1 : -1;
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
      if (this.n !== undefined) return this.n;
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
  const ZERO = new Big(0, 0, 0), ONE = new Big(1, 0, 1), INF = new Big(1, Infinity), NEG_INF = new Big(-1, Infinity);
  Big.ZERO = ZERO; Big.ONE = ONE; Big.INF = INF;
  /** Sum / product helpers that accept anything. */
  Big.max = (a, b) => Big.from(a).max(b);
  Big.min = (a, b) => Big.from(a).min(b);

  ETT.Big = Big;
  ETT.B = Big.from;
})();
