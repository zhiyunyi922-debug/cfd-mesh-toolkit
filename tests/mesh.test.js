'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const { test } = require('node:test');
const { ratio, plan } = require('../src/mesh.js');

test('uniform scale uses the number of unlocked dimensions', () => {
  assert.equal(ratio(1000, 8000), 2);
  assert.equal(ratio(1000, 250, 2), 0.5);
  assert.equal(ratio(500, 750, 1), 1.5);
  assert.ok(Math.abs(ratio(370000, 1100000) ** 3 - 110 / 37) < 1e-12);
});

test('the 370k example counts intervals, preserves inputs and reports signed error', () => {
  const input = Object.freeze([101, 101, 38]);
  const result = plan(input, 1100000);
  assert.equal(result.current, 370000);
  assert.deepEqual(result.nodes, [145, 145, 54]);
  assert.deepEqual(result.intervals, [144, 144, 53]);
  assert.equal(result.actual, 1099008);
  assert.equal(result.errorPct, -992 * 100 / 1100000);
  assert.equal(result.scale, ratio(370000, 1100000));
});

test('locks keep the original nodes when refining and coarsening', () => {
  const result = plan([11, 11, 11], 4000, [false, false, true]);
  assert.deepEqual(result.nodes, [21, 21, 11]);
  assert.equal(result.scale, 2);
  const coarse = plan([11, 21, 31], 900, [true, false, true]);
  assert.deepEqual(coarse.nodes, [11, 4, 31]);
  assert.equal(coarse.errorPct, 0);
});

test('the nearest permitted step is used for a single free direction', () => {
  const coarse = plan([11, 11, 11], 795, [true, true, false], [5, 1, 4]);
  assert.deepEqual(coarse.intervals, [10, 10, 8]);
  assert.equal(coarse.actual, 800);
  assert.ok(coarse.errorPct > 0);
});

test('clamping a small direction redistributes the remaining target', () => {
  const result = plan([2, 101, 101], 100, undefined, [4, 1, 1]);
  assert.deepEqual(result.intervals, [4, 5, 5]);
  const minimum = plan([7, 17, 3], 1, [true, false, false], [1, 4, 2]);
  assert.deepEqual(minimum.intervals, [6, 4, 2]);
  assert.equal(minimum.actual, 48);
  assert.equal(minimum.errorPct, 4700);
});

test('a near-cubic result is preferred over an exact, severely skewed count', () => {
  // 1 x 10 x 103 would hit 1030 exactly.
  assert.deepEqual(plan([11, 11, 11], 1030).intervals, [10, 10, 10]);
});

test('plans obey constraints across a range of targets and lock combinations', () => {
  const nodes = [65, 91, 41];
  const steps = [8, 3, 2];
  for (let mask = 0; mask < 7; mask++) {
    const locks = [1, 2, 4].map(bit => Boolean(mask & bit));
    for (const target of [1, 48, 1539, 20480, 230400, 987654, 5e8, Number.MAX_SAFE_INTEGER]) {
      const result = plan(nodes, target, locks, steps);
      assert.ok(Number.isSafeInteger(result.actual) && result.actual > 0);
      assert.equal(result.actual, result.intervals.reduce((p, n) => p * n, 1));
      result.nodes.forEach((n, i) => {
        assert.ok(Number.isSafeInteger(n) && n >= 2);
        assert.equal(n - 1, result.intervals[i]);
        assert.equal((n - 1) % steps[i], 0);
        if (locks[i] || target === 230400) assert.equal(n, nodes[i]);
      });
    }
  }
});

test('invalid inputs, inconsistent locks and unsafe products fail explicitly', () => {
  for (const bad of [0, -1, 1.2, NaN, Infinity, '12', 2 ** 53]) {
    assert.throws(() => ratio(bad, 100), RangeError);
    assert.throws(() => ratio(100, bad), RangeError);
    assert.throws(() => plan([2, bad, 3], 1), RangeError);
    assert.throws(() => plan([2, 2, 3], 1, undefined, [1, bad, 1]), RangeError);
  }
  for (const bad of [0, 1.5, 4]) assert.throws(() => ratio(1, 1, bad), RangeError);
  assert.throws(() => plan([1, 2, 3], 1), RangeError);
  assert.throws(() => plan([2, 3], 1), TypeError);
  assert.throws(() => plan([2, 2, 3], 1, [false, 1, false]), TypeError);
  assert.throws(() => plan([2, 2, 3], 1, [true, true, true]), RangeError);
  assert.throws(() => plan([2, 2, 3], 1, [true, false, false], [2, 1, 1]), RangeError);
  assert.throws(() => plan([1e9, 1e9, 2], 1), RangeError);
  assert.throws(() => plan([2, 2, 3], 1, undefined, [1e9, 1e9, 1]), RangeError);
});

test('plain script exposes the same API without Node globals', () => {
  const browser = {};
  runInNewContext(readFileSync(require.resolve('../src/mesh.js'), 'utf8'), browser);
  assert.equal(browser.MeshCalc.ratio(1, 8), 2);
  assert.equal(browser.MeshCalc.plan([101, 101, 38], 1100000).actual, 1099008);
});
