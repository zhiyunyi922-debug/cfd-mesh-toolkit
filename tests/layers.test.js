'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { calculate } = require('../src/layers.js');

function close(actual, expected, rtol = 1e-12) {
  assert.ok(Math.abs(actual - expected) <= Math.abs(expected) * rtol,
    `got ${actual}, expected ${expected}`);
}

const sample = Object.freeze({
  velocity: 10, nu: 1e-5, length: 1, yPlus: 1, count: 3, growth: 1.5, cf: 0.005
});

// A closed-form check in micrometres. Thicknesses are 40, 60 and 90.
const result = calculate(sample);
close(result.re, 1e6);
close(result.cf, 0.005);
close(result.uTau, 0.5);
close(result.center, 20e-6);
close(result.first, 40e-6);
close(result.last, 90e-6);
close(result.total, 190e-6);
assert.deepEqual(result.warnings, []);

const automatic = { ...sample, cf: undefined };
for (const cf of [undefined, null, '']) {
  const flat = calculate({ ...sample, cf });
  close(flat.cf, 0.0592 / 10 ** 1.2);
  close(flat.uTau * flat.center / sample.nu, sample.yPlus);
  assert.deepEqual(flat.warnings, []);
}
for (const length of [0.49, 10.01]) {
  assert.equal(calculate({ ...automatic, length }).warnings.length, 1);
  assert.deepEqual(calculate({ ...sample, length }).warnings, []);
}
for (const length of [0.5, 10]) {
  assert.deepEqual(calculate({ ...automatic, length }).warnings, []);
}

// Compare with an independent term-by-term sum for common growth ratios.
for (const growth of [1, 1 + Number.EPSILON, 1.0000001, 1.2, 2]) {
  for (const count of [1, 2, 20, 100]) {
    const row = calculate({ ...sample, growth, count });
    let total = 0;
    for (let i = 0; i < count; ++i) total += 40e-6 * growth ** i;
    close(row.total, total);
    close(row.last, 40e-6 * growth ** (count - 1));
  }
}
// 2^1024 overflows, but this entire layer stack is representable.
const large = calculate({ ...sample, growth: 2, count: 1025 });
close(large.last, 80e-6 * 2 ** 1023);
close(large.total, 2 * large.last);

for (const field of Object.keys(sample)) {
  for (const bad of [0, -1, NaN, Infinity, '1', true]) {
    assert.throws(() => calculate({ ...sample, [field]: bad }), RangeError);
  }
  if (field !== 'cf') {
    assert.throws(() => calculate({ ...sample, [field]: undefined }), RangeError);
  }
}
for (const patch of [{ growth: 0.9 }, { count: 1.5 }, { count: 2 ** 53 },
  { growth: 2, count: 2000 }, { length: Number.MAX_VALUE }]) {
  assert.throws(() => calculate({ ...sample, ...patch }), RangeError);
}
assert.throws(() => calculate(null), TypeError);

// A plain script tag loads the same API without CommonJS.
const browser = {};
vm.runInNewContext(fs.readFileSync(require.resolve('../src/layers.js'), 'utf8'), browser);
close(browser.Layers.calculate(sample).total, result.total);
console.log('Layer sizing checks passed.');
