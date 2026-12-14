'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const { block, layers, line } = require('../src/plots.js');

function standalone(svg) {
  assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="640" height="300" viewBox="0 0 640 300"/);
  assert.match(svg, /<rect width="640" height="300" fill="#fff"/);
  assert.match(svg, /<\/svg>$/);
  assert.doesNotMatch(svg, /NaN|Infinity|undefined|<script|<image|href=|url\(/i);
}

test('block has three faces and exact labels, with bounded display density', () => {
  const svg = block([144, 144, 53]);
  standalone(svg);
  assert.equal((svg.match(/<path d="[^"]+Z" fill="#/g) || []).length, 3);
  for (const text of ['I · 144', 'J · 144', 'K · 53']) assert.ok(svg.includes(text));
  assert.ok(block([2, 2, 2]).length < svg.length);
  const large = block([Number.MAX_SAFE_INTEGER, 10, 1]);
  assert.ok(large.includes('9007199254740991'));
  assert.ok(large.length < 12000);
});

test('wall-normal interfaces follow uniform or geometric spacing', () => {
  const interfaces = svg => Array.from(svg.matchAll(/M50,([\d.]+)H590/g), m => +m[1])
    .filter(y => y !== 251);
  assert.deepEqual(interfaces(layers(4, 1)), [200, 148, 96]);
  const rows = interfaces(layers(3, 2));
  assert.equal(rows.length, 2);
  assert.ok(Math.abs((rows[0] - rows[1]) / (252 - rows[0]) - 2) < 0.001);
  assert.deepEqual(interfaces(layers(1, 2)), []);
  assert.doesNotMatch(layers(12, 1.15), /<text/);
});

test('the layer sketch avoids overflow and stays bounded for very large counts', () => {
  for (const g of [1, 1 + Number.EPSILON, 1.2, Number.MAX_VALUE]) {
    const svg = layers(Number.MAX_SAFE_INTEGER, g);
    standalone(svg);
    assert.ok(svg.length < 11000);
  }
});

test('a three-point chart labels the axes, marks each point and fills under the curve', () => {
  const svg = line([1, 3, 5], [10, 30, 20], 'N', 'Pressure (Pa)');
  standalone(svg);
  assert.match(svg, />Pressure \(Pa\)<\/text>/);
  assert.match(svg, />N<\/text>/);
  assert.match(svg, /fill-opacity="0\.\d+"/);
  const circles = Array.from(svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)"/g));
  assert.equal(circles.length, 3);
  assert.ok(+circles[0][1] < +circles[1][1] && +circles[1][1] < +circles[2][1]);
  assert.ok(+circles[1][2] < +circles[2][2] && +circles[2][2] < +circles[0][2]);
});

test('constant, singleton, negative, subnormal and very large coordinates remain finite', () => {
  for (const values of [[42], [0, 0], [-3, -2, -1], [0, Number.MIN_VALUE],
    [-Number.MAX_VALUE, Number.MAX_VALUE], [1e15, 1e15 + 1]]) {
    standalone(line(values, values));
  }
});

test('user labels are XML text in the axis and title', () => {
  const svg = line([0], [1], '</text><script>alert("x")</script>', "Δp & y' \x00\ud800");
  standalone(svg);
  assert.equal((svg.match(/&lt;script&gt;alert\(&quot;x&quot;\)/g) || []).length, 2);
  assert.match(svg, /Δp &amp; y&apos;/);
  assert.doesNotMatch(svg, /[\x00\ud800]/);
});

test('a 100k series retains adjacent peaks and both endpoints after sampling', () => {
  const xs = Array.from({ length: 100000 }, (_, i) => i);
  const ys = xs.map(() => 0);
  ys[45057] = 200;
  ys[45058] = -200;
  const svg = line(xs, ys);
  standalone(svg);
  const curve = svg.match(/<path d="([^"]+)" fill="none" stroke="#086755" stroke-width="2.9"/)[1];
  const points = curve.slice(1).split('L').map(p => p.split(',').map(Number));
  assert.ok(points.length <= 514);
  assert.ok(points[0][0] < 110 && points.at(-1)[0] > 590);
  const high = points.findIndex(p => p[1] < 30);
  assert.ok(high > 0 && points[high + 1][1] > 227);
});

test('plots reject invalid dimensions, bad counts and missing or nonnumeric data', () => {
  for (const values of [[1, 2], [1, 2, 0], [1, 2, 1.4], [1, 2, '3']]) {
    assert.throws(() => block(values), RangeError);
  }
  assert.throws(() => layers(1.2, 1.2), RangeError);
  assert.throws(() => layers(1, 0.9), RangeError);
  assert.throws(() => layers(1, Infinity), RangeError);
  assert.throws(() => line([], []), RangeError);
  assert.throws(() => line([1], [1, 2]), RangeError);
  assert.throws(() => line(['1'], [1]), TypeError);
  assert.throws(() => line([1], [NaN]), TypeError);
});

test('classic script and Node exports render identical SVGs', () => {
  const browser = {};
  runInNewContext(readFileSync(require.resolve('../src/plots.js'), 'utf8'), browser);
  assert.equal(browser.Plots.block([20, 30, 40]), block([20, 30, 40]));
  assert.equal(browser.Plots.layers(15, 1.1), layers(15, 1.1));
  assert.equal(browser.Plots.line([0, 1], [1, 0], 't', 'u'), line([0, 1], [1, 0], 't', 'u'));
});
