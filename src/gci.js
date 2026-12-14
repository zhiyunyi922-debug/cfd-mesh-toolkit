// Richardson extrapolation and GCI for a systematically refined grid family.
// The public API takes coarse-to-fine arrays. Subscripts follow fine = 1.
(function () {
  "use strict";

  const TOL = 1e-12;
  const SAFETY_FACTOR = 1.25;

  // In a one-term model D(p) = (exp(bp) - 1) / (1 - exp(-ap)).
  // This increases strictly on p > 0, with limit b/a at zero.
  function findOrder(a, b, D) {
    const target = Math.log(D);
    if (target <= Math.log(b / a) + TOL) return null;

    let low = 0;
    let high = Math.log1p(D) / b; // At this point the numerator alone is D.
    for (let i = 0; i < 90; i++) {
      const p = (low + high) / 2;
      if (p === low || p === high) break;
      const predicted = Math.log(Math.expm1(b * p)) - Math.log(-Math.expm1(-a * p));
      if (predicted < target) low = p;
      else high = p;
    }
    return (low + high) / 2;
  }

  function analyze(counts, values, dimension = 3) {
    if (!Array.isArray(counts) || counts.length !== 3 ||
        !Array.isArray(values) || values.length !== 3) {
      throw new TypeError("Supply three cell counts and three scalar values, coarse to fine.");
    }
    const [n3, n2, n1] = counts;
    const [f3, f2, f1] = values;
    if (![n3, n2, n1].every(Number.isSafeInteger) || !(0 < n3 && n3 < n2 && n2 < n1)) {
      throw new RangeError("Cell counts must be positive, strictly increasing safe integers.");
    }
    if (![f3, f2, f1].every(Number.isFinite)) {
      throw new TypeError("Scalar values must be finite numbers.");
    }
    if (![1, 2, 3].includes(dimension)) {
      throw new RangeError("The number of refined dimensions must be 1, 2 or 3.");
    }

    const a = Math.log1p((n1 - n2) / n2) / dimension;
    const b = Math.log1p((n2 - n3) / n3) / dimension;
    const result = {
      status: "degenerate",
      r21: Math.exp(a), r32: Math.exp(b),
      p: null, extrapolated: null,
      gciFinePct: null, gciMediumPct: null, asymptoticRatio: null
    };
    const scale = Math.max(Math.abs(f3), Math.abs(f2), Math.abs(f1));
    if (scale === 0 || Math.min(a, b) <= TOL) return result;

    // Subtract before scaling to preserve small changes on large offsets.
    // If subtraction overflows, subtract the scaled values instead.
    function delta(x, y) {
      const difference = x - y;
      return Number.isFinite(difference) ? difference / scale : x / scale - y / scale;
    }
    const e21 = delta(f2, f1);
    const e32 = delta(f3, f2);
    if (Math.min(Math.abs(e21), Math.abs(e32)) <= TOL) return result;
    if (Math.sign(e21) !== Math.sign(e32)) {
      result.status = "oscillatory";
      return result;
    }

    const p = findOrder(a, b, e32 / e21);
    if (p === null) {
      result.status = "nonconvergent";
      return result;
    }
    const den21 = Math.expm1(a * p);
    const den32 = Math.expm1(b * p);
    if (!Number.isFinite(den21) || !Number.isFinite(den32)) return result;

    const extrapolated = (f1 / scale - e21 / den21) * scale;
    if (!Number.isFinite(extrapolated)) return result;
    result.status = "ok";
    result.p = p;
    result.extrapolated = extrapolated;
    function percent(diff, reference, denominator) {
      const base = reference / scale;
      if (Math.abs(base) <= TOL) return null;
      const value = 100 * SAFETY_FACTOR * Math.abs(diff / base) / denominator;
      return value > 0 && Number.isFinite(value) ? value : null;
    }
    result.gciFinePct = percent(e21, f1, den21);
    result.gciMediumPct = percent(e32, f2, den32);
    if (result.gciFinePct !== null && result.gciMediumPct !== null) {
      result.asymptoticRatio = result.gciMediumPct / ((den21 + 1) * result.gciFinePct);
    }
    return result;
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { analyze };
  else globalThis.GCI = { analyze };
})();
