'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { parse, describe } = require('../src/table.js');

// The first numeric-looking record in a CFX preamble must not be treated as data.
const cfx = '\uFEFF[Name]\r\nOutlet\r\n0,0\r\n [Data] \r\n' +
  'Iteration, "Mean, static ""p"" [Pa]"\r\n1,1.01D+05\r\n"2","1.02e5"\r\n';
assert.deepEqual(parse(cfx), {
  headers: ['Iteration', 'Mean, static "p" [Pa]'],
  rows: [[1, 101000], [2, 102000]], skipped: 0
});
const fluent = '"report-name"\n"Pressure at outlet"\n' +
  '("Time Step" "monitor (outlet)" "flow-time")\n(1   0.01   5.d-3)\n2\t -.05 +1E-2';
assert.deepEqual(parse(fluent), {
  headers: ['Time Step', 'monitor (outlet)', 'flow-time'],
  rows: [[1, 0.01, 0.005], [2, -0.05, 0.01]], skipped: 0
});
for (const sep of [',', ';', '    ', '\t']) {
  assert.deepEqual(parse('# comment\r// more\r1' + sep + '.05\r2' + sep + '3.6e-4'), {
    headers: ['Column 1', 'Column 2'], rows: [[1, 0.05], [2, 0.00036]], skipped: 0
  });
}
assert.deepEqual(parse('t\tx\ty\n\t2\t3\n2\t\t4\n2\t3\t\n1\t2\t3'), {
  headers: ['t', 'x', 'y'], rows: [[1, 2, 3]], skipped: 3
});
assert.deepEqual(parse('1\n2\n3'), { headers: ['Column 1'], rows: [[1], [2], [3]], skipped: 0 });
const malformed = [
  '1,', '1,Infinity', 'NaN,3', '1,0xff', '3,1e310', '2,3,4', '1,3x',
  'a,b', '1,2e', '1,"3', '"4"x,2', '1,2"3', '1,2.3.4', '0', '1 4', '1,1e-999'
];
assert.deepEqual(parse(['a,b', ...malformed, '1,2'].join('\n')), {
  headers: ['a', 'b'], rows: [[1, 2]], skipped: malformed.length
});
assert.throws(() => parse(null), TypeError);
for (const text of ['', '# none', 'A,B', '1,2e900', 'NaN,NaN', '[Data]\n1\n[data]\n2',
  '1,'.repeat(256) + '1', '1\n'.repeat(100001), 'a'.repeat(65537), ' '.repeat(8388609)]) {
  assert.throws(() => parse(text), RangeError);
}

const rows = Array.from({ length: 25 }, (_, i) => [i, 2 * i]);
assert.deepEqual(describe(rows, 1), { min: 10, max: 48, mean: 29, last: 48, count: 20 });
assert.deepEqual(describe(rows, 0, 2), { min: 23, max: 24, mean: 23.5, last: 24, count: 2 });
assert.deepEqual(describe(rows, 0, 200), { min: 0, max: 24, mean: 12, last: 24, count: 25 });
assert.equal(describe([[0], [0]], 0).mean, 0);
assert.equal(describe([[1e308], [1e308]], 0).mean, 1e308);
assert.ok(Math.abs(describe([[1e16], [1], [-1e16]], 0).mean - 1 / 3) < 1e-14);
for (const args of [[[], 0], [rows, 2], [rows, -1], [rows, 0, 0], [rows, 0, 1.5],
  [rows, '0'], [[[1], [NaN]], 0], [[null], 0], [[[]], 0]]) {
  assert.throws(() => describe(...args), RangeError);
}
const browser = {};
vm.runInNewContext(fs.readFileSync(require.resolve('../src/table.js'), 'utf8'), browser);
assert.equal(browser.HistoryTable.describe(browser.HistoryTable.parse(cfx).rows, 1).mean, 101500);
console.log('Monitor table checks passed.');
