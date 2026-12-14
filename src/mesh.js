// Cell estimates for a single structured hexahedral block. Node counts include both ends.
(function () {
  'use strict';

  const axes = [0, 1, 2];
  const product = values => values.reduce((a, b) => a * b, 1);
  const positive = value => Number.isSafeInteger(value) && value > 0;

  function ratio(current, target, dimensions = 3) {
    if (!positive(current) || !positive(target)) {
      throw new RangeError('Current and target cell counts must be positive safe integers.');
    }
    if (!positive(dimensions) || dimensions > 3) {
      throw new RangeError('The number of adjustable dimensions must be 1, 2 or 3.');
    }
    return Math.pow(target / current, 1 / dimensions);
  }

  function plan(nodes, target, locked = [false, false, false], multiples = [1, 1, 1]) {
    if (![nodes, locked, multiples].every(a => Array.isArray(a) && a.length === 3)) {
      throw new TypeError('Provide exactly three node counts, locks and interval multiples.');
    }
    if (axes.some(i => !positive(nodes[i]) || nodes[i] < 2)) {
      throw new RangeError('Each axis must have at least 2 nodes, given as safe integers.');
    }
    if (axes.some(i => typeof locked[i] !== 'boolean')) {
      throw new TypeError('Each lock must be true or false.');
    }
    if (axes.some(i => !positive(multiples[i]) || !positive(multiples[i] + 1))) {
      throw new RangeError('Each interval multiple must be a positive integer with a safe node count.');
    }

    const original = nodes.map(n => n - 1);
    const free = axes.filter(i => !locked[i]);
    if (axes.some(i => locked[i] && original[i] % multiples[i] !== 0)) {
      throw new RangeError('Locked intervals must satisfy the specified multiples.');
    }
    const current = product(original);
    const scale = ratio(current, target, free.length);
    const minimum = axes.map(i => locked[i] ? original[i] : multiples[i]);
    if (!positive(product(minimum))) {
      throw new RangeError('Minimum feasible cell count exceeds the safe integer range.');
    }

    // Clamp undersized directions to one step, then rescale the remaining directions.
    const ideal = original.slice();
    const remaining = free.slice();
    while (remaining.length) {
      const factor = Math.pow(target / product(ideal), 1 / remaining.length);
      const small = remaining.find(i => original[i] * factor < multiples[i]);
      if (small === undefined) {
        for (const i of remaining) ideal[i] = original[i] * factor;
        break;
      }
      ideal[small] = multiples[small];
      remaining.splice(remaining.indexOf(small), 1);
    }

    // Examine nearby lattice points. For each possible last axis also try the
    // two step counts bracketing the residual target after rounding the others.
    let intervals = minimum;
    let bestScore = Infinity;
    const candidate = minimum.slice();
    function search(order, depth, partial) {
      if (depth === order.length) {
        const stretch = free.map(i => candidate[i] / ideal[i]);
        const spread = Math.log(Math.max(...stretch) / Math.min(...stretch));
        const score = ((partial - target) / target) ** 2 + (spread / 4) ** 2;
        if (score < bestScore) {
          bestScore = score;
          intervals = candidate.slice();
        }
        return;
      }
      const i = order[depth];
      const step = multiples[i];
      const k = Math.floor(ideal[i] / step);
      const choices = new Set([k - 1, k, k + 1, k + 2]);
      if (depth === order.length - 1) {
        const residual = Math.floor(target / partial / step);
        choices.add(residual);
        choices.add(residual + 1);
      }
      for (const count of choices) {
        const n = count * step;
        if (n < 1 || !positive(n + 1) || !positive(partial * n)) continue;
        candidate[i] = n;
        search(order, depth + 1, partial * n);
      }
    }

    if (target > product(minimum)) {
      const fixed = product(axes.filter(i => locked[i]).map(i => original[i]));
      for (const last of free) {
        search([...free.filter(i => i !== last), last], 0, fixed);
      }
    }
    const actual = product(intervals);
    return {
      nodes: intervals.map(n => n + 1), intervals, actual,
      errorPct: 100 * (actual - target) / target, scale, current
    };
  }

  const api = Object.freeze({ ratio, plan });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.MeshCalc = api;
})();
