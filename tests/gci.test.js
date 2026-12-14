"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const { analyze } = require("../src/gci.js");

function close(actual, expected, tol = 1e-10) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tol,
    "Expected " + expected + ", received " + actual);
}

// NASA Glenn, Examining Spatial (Grid) Convergence, pressure recovery case.
// The chosen cell counts reproduce the example's spacing ratios in 2D.
const counts = [10000, 40000, 160000];
const values = [0.96178, 0.96854, 0.97050];
const nasa = analyze(counts, values, 2);
assert.equal(nasa.status, "ok");
close(nasa.r21, 2);
close(nasa.r32, 2);
close(nasa.p, 1.786170, 5e-7);
close(nasa.extrapolated, 0.97130, 5e-6);
close(nasa.gciFinePct, 0.103083, 5e-7);
close(nasa.gciMediumPct, 0.356249, 5e-7);
close(nasa.asymptoticRatio, values[2] / values[1]);

// Manufactured solutions on successively refined, unequally spaced grids.
for (const d of [1, 2, 3]) {
  const ns = [10 ** d, 15 ** d, 25 ** d];
  for (const p of [0.4, 1, 1.85, 2, 4.5]) {
    for (const C of [-0.25, 0.25]) {
      const solution = ns.map(n => 3 + C * (25 / n ** (1 / d)) ** p);
      const result = analyze(ns, solution, d);
      assert.equal(result.status, "ok");
      close(result.r21, 25 / 15);
      close(result.r32, 1.5);
      close(result.p, p);
      close(result.extrapolated, 3);
      close(result.gciFinePct, 125 * Math.abs(C / solution[2]));
      close(result.gciMediumPct, 125 * Math.abs(1 - 3 / solution[1]));
      close(result.asymptoticRatio, Math.abs(solution[2] / solution[1]));
    }
  }
}

// Nonuniform refinement makes |e32/e21| > 1 neither necessary nor sufficient.
close(analyze([25, 36, 576], [5.8, 5, 2], 2).p, 1);
assert.equal(analyze([1, 16, 25], [7, 3, 1], 2).status, "nonconvergent");
const ns = [1000, 8000, 64000];
for (const [input, status] of [
  [[1, 2, 1.8], "oscillatory"], [[9, 8, 12], "oscillatory"],
  [[3, 2, 1], "nonconvergent"], [[5, 4, 2], "nonconvergent"],
  [[0, 0, 0], "degenerate"], [[3, 3, 2], "degenerate"],
  [[3, 2, 2 + 1e-14], "degenerate"]
]) {
  const r = analyze(ns, input);
  assert.equal(r.status, status);
  for (const key of ["p", "extrapolated", "gciFinePct", "gciMediumPct", "asymptoticRatio"]) {
    assert.equal(r[key], null);
  }
}
const zeroFine = analyze(ns, [5, 1, 0]);
assert.equal(zeroFine.status, "ok");
close(zeroFine.extrapolated, -1 / 3);
assert.equal(zeroFine.gciFinePct, null);
close(zeroFine.gciMediumPct, 500 / 3);
assert.equal(zeroFine.asymptoticRatio, null);
const zeroMedium = analyze(ns, [4, 0, -1]);
close(zeroMedium.gciFinePct, 125 / 3);
assert.equal(zeroMedium.gciMediumPct, null);
assert.equal(zeroMedium.asymptoticRatio, null);
assert.equal(analyze(ns, [5, 1, 1e-14]).gciFinePct, null);
close(analyze(ns, [5e-200, 1e-200, 0]).p, 2);
close(analyze(ns, [1.6e308, -8e307, -1.4e308]).p, 2);
assert.equal(analyze([1e13, 1e13 + 1, 2e13], [5, 1, 0]).status, "degenerate");

for (const bad of [[0, 1, 2], [1, 1, 3], [3, 2, 1], [1, 2.2, 3], [1, 2, 1e16]]) {
  assert.throws(() => analyze(bad, values), RangeError);
}
for (const bad of [[1, 2, NaN], [1, 2, Infinity], [1, 2, "3"], [1, 2], new Array(3), null]) {
  assert.throws(() => analyze(ns, bad), TypeError);
}
assert.throws(() => analyze(ns, values, 4), RangeError);

// The same source file must run as a plain script with no Node globals.
const browser = {};
runInNewContext(readFileSync(require.resolve("../src/gci.js"), "utf8"), browser);
close(browser.GCI.analyze(counts, values, 2).p, nasa.p);
