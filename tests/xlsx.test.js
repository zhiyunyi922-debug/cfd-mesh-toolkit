'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { write } = require('../src/xlsx.js');

// Read the ZIP central directory and validate each local file independently.
function unpack(bytes) {
  const buf = Buffer.from(bytes);
  const end = buf.length - 22;
  assert.equal(buf.readUInt32LE(end), 0x06054b50);
  const count = buf.readUInt16LE(end + 10);
  let at = buf.readUInt32LE(end + 16);
  assert.equal(at + buf.readUInt32LE(end + 12), end);
  const files = {};
  for (let i = 0; i < count; ++i) {
    assert.equal(buf.readUInt32LE(at), 0x02014b50);
    assert.equal(buf.readUInt16LE(at + 10), 0); // STORE
    const offset = buf.readUInt32LE(at + 42);
    assert.equal(buf.readUInt32LE(offset), 0x04034b50);
    const size = buf.readUInt32LE(at + 24);
    const n = buf.readUInt16LE(at + 28);
    const path = buf.toString('utf8', at + 46, at + 46 + n);
    assert.equal(buf.toString('utf8', offset + 30, offset + 30 + n), path);
    assert.equal(buf.readUInt32LE(offset + 18), size);
    const start = offset + 30 + n + buf.readUInt16LE(offset + 28);
    const data = buf.subarray(start, start + size);
    let crc = -1;
    for (const b of data) {
      crc ^= b;
      for (let k = 0; k < 8; ++k) crc = (crc >>> 1) ^ ((crc & 1) * 0xedb88320);
    }
    assert.equal(~crc >>> 0, buf.readUInt32LE(at + 16));
    assert.equal(~crc >>> 0, buf.readUInt32LE(offset + 14));
    files[path] = new TextDecoder('utf-8', { fatal: true }).decode(data);
    at += 46 + n + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
  }
  assert.equal(at, end);
  return files;
}

const sheets = [
  { name: '网格 & CFD', rows: [
    ['Name', 'Value', 'Comment'],
    ['=1+1', 42.125, ' A&B <test> "😀" '],
    ['@SUM(A1:A2)', null, '\u0000_x0041_'],
    [undefined, 0, -1.5e-12],
    [...Array(26), 'Beyond Z']
  ] },
  { name: 'Results', rows: [['Note'], ['+formula']] }
];
const bytes = write(sheets);
assert.ok(bytes instanceof Uint8Array);
assert.deepEqual(write(sheets), bytes);
const files = unpack(bytes);
assert.equal(Object.keys(files).length, 7);
assert.ok(files['[Content_Types].xml'].includes('/xl/worksheets/sheet2.xml'));
assert.ok(files['_rels/.rels'].includes('Target="xl/workbook.xml"'));
assert.ok(files['xl/_rels/workbook.xml.rels'].includes('Target="worksheets/sheet2.xml"'));
assert.ok(files['xl/workbook.xml'].includes('name="网格 &amp; CFD"'));
const sheet = files['xl/worksheets/sheet1.xml'];
assert.ok(sheet.includes('topLeftCell="A2"') && sheet.includes('state="frozen"'));
assert.ok(sheet.includes('<c r="A1" s="1" t="inlineStr">'));
assert.ok(sheet.includes('<c r="A2" t="inlineStr"><is><t xml:space="preserve">=1+1</t>'));
assert.ok(sheet.includes('<c r="B2"><v>42.125</v></c>'));
assert.ok(sheet.includes(' A&amp;B &lt;test&gt; &quot;😀&quot; '));
assert.ok(sheet.includes('<c r="B3"/>'));
assert.ok(sheet.includes('\uFFFD_x005F_x0041_'));
assert.ok(sheet.includes('<c r="B4"><v>0</v></c>'));
assert.ok(sheet.includes('<c r="C4"><v>-1.5e-12</v></c>'));
assert.ok(sheet.includes('<c r="AA5"'));
assert.ok(files['xl/worksheets/sheet2.xml'].includes('>+formula</t>'));
assert.ok(!Object.values(files).some(xml => /<f[ >]/.test(xml)));
assert.ok(files['xl/styles.xml'].includes('rgb="FF115544"'));

for (const name of ['', ' ', 'a'.repeat(32), 'Bad/name', "'quote", '[]', 'x\\y', 'A:B']) {
  assert.throws(() => write([{ name, rows: [] }]), RangeError);
}
assert.throws(() => write([]), RangeError);
assert.throws(() => write([...sheets, { name: 'RESULTS', rows: [] }]), RangeError);
for (const value of [NaN, Infinity, 'a'.repeat(32768)]) {
  assert.throws(() => write([{ name: 'Test', rows: [[value]] }]), RangeError);
}
const browser = { TextEncoder };
vm.runInNewContext(fs.readFileSync(require.resolve('../src/xlsx.js'), 'utf8'), browser);
assert.deepEqual(Buffer.from(browser.Workbook.write(sheets)), Buffer.from(bytes));
console.log('Workbook ZIP, XML and browser checks passed.');
