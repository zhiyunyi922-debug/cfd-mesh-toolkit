// One local, numeric monitor table. See docs/table.md for accepted file layouts.
(function () {
  'use strict';

  const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eEdD][+-]?\d+)?$/;
  const invalidNumber = /^[+-]?(?:nan|inf(?:inity)?)$/i;
  const marker = /^[ \t]*\[Data\][ \t]*$/gim;

  function separator(line) {
    // Commas and parentheses are common in quoted monitor names.
    let quoted = false;
    let comma = false;
    let semicolon = false;
    for (const ch of line) {
      if (ch === '"') quoted = !quoted;
      else if (!quoted) {
        if (ch === '\t') return '\t';
        if (ch === ';') semicolon = true;
        if (ch === ',') comma = true;
      }
    }
    return semicolon ? ';' : comma ? ',' : ' ';
  }

  function split(line, sep) {
    const fields = [];
    let token = '', quoted = false, closed = false;
    for (let i = 0; i <= line.length; ++i) {
      const ch = line[i];
      if (quoted) {
        if (ch === undefined) return null;
        if (ch !== '"') token += ch;
        else if (line[i + 1] === '"') { token += '"'; ++i; }
        else { quoted = false; closed = true; }
      } else if (ch === sep || ch === undefined || (sep === ' ' && ch === '\t')) {
        if (sep !== ' ' || token || closed) fields.push(token.trim());
        if (fields.length > 256) throw new RangeError('Maximum of 256 columns exceeded.');
        token = '';
        closed = false;
      } else if (ch === '"' && !closed && !token.trim()) {
        quoted = true;
        token = '';
      } else if (ch === '"' || (closed && ch !== ' ')) {
        return null;
      } else if (!closed) token += ch;
    }
    return fields;
  }

  function valueOfField(s) {
    if (!decimal.test(s)) return NaN;
    const x = Number(s.replace(/[dD]/, 'e'));
    // A nonzero residual below the JS number range must not become a false zero.
    return x === 0 && /[1-9]/.test(s.split(/[eEdD]/, 1)[0]) ? NaN : x;
  }

  function parse(text) {
    if (typeof text !== 'string') throw new TypeError('Expected monitor data as text.');
    if (text.length > 8 * 1024 * 1024) throw new RangeError('Maximum of 8,388,608 characters exceeded.');
    text = text.replace(/^\uFEFF/, '');
    const sections = text.matchAll(marker);
    const first = sections.next().value;
    if (first) {
      if (!sections.next().done) throw new RangeError('Multiple [Data] sections. Import one table at a time.');
      text = text.slice(first.index + first[0].length);
    }
    const rows = [];
    let headers = null, sep = null, skipped = 0;
    for (const [raw] of text.matchAll(/[^\r\n]+/g)) {
      if (raw.length > 65536) throw new RangeError('Maximum line length of 65,536 exceeded.');
      if (!raw.trim() || /^\s*(?:#|\/\/)/.test(raw)) continue;
      // Keep leading and trailing tabs so missing TSV values stay missing.
      let left = 0, right = raw.length;
      while (raw[left] === ' ') ++left;
      while (raw[right - 1] === ' ') --right;
      let line = raw.slice(left, right);
      if (line.startsWith('(') && line.endsWith(')')) line = line.slice(1, -1);
      const delim = sep || separator(line);
      const fields = split(line, delim);
      if (!fields || !fields.length) { ++skipped; continue; }
      const numbers = fields.map(valueOfField);
      if (!headers && fields.every(s => s && !decimal.test(s) && !invalidNumber.test(s))) {
        // Fluent .out files may start with one or more quoted titles.
        if (fields.length === 1 && line.startsWith('"') && !first) continue;
        headers = fields;
        sep = delim;
        continue;
      }
      if ((headers && fields.length !== headers.length) || !numbers.every(Number.isFinite)) {
        ++skipped;
        continue;
      }
      if (!headers) {
        headers = fields.map((_, i) => 'Column ' + (i + 1));
        sep = delim;
      }
      if (rows.length >= 100000) throw new RangeError('Maximum of 100,000 numeric rows exceeded.');
      rows.push(numbers);
    }
    if (!rows.length) throw new RangeError('No complete numeric rows found. Check the table and delimiter.');
    return { headers, rows, skipped };
  }

  function describe(rows, column, lastN = 20) {
    if (!Array.isArray(rows) || !rows.length) throw new RangeError('Expected at least one numeric row.');
    if (!Number.isSafeInteger(column) || column < 0) throw new RangeError('Select a valid column.');
    if (!Number.isSafeInteger(lastN) || lastN < 1) throw new RangeError('Window size must be a positive integer.');
    const count = Math.min(lastN, rows.length);
    const start = rows.length - count;
    let min = Infinity, max = -Infinity;
    for (let i = start; i < rows.length; ++i) {
      if (!Array.isArray(rows[i]) || !Number.isFinite(rows[i][column])) {
        throw new RangeError('Selected column contains a missing or non-finite value.');
      }
      min = Math.min(min, rows[i][column]);
      max = Math.max(max, rows[i][column]);
    }
    // Scale to prevent overflow and compensate for cancellation in the sum.
    const peak = Math.max(Math.abs(min), Math.abs(max));
    const scale = peak > Number.MAX_VALUE / (2 * count) ? peak : 1;
    let sum = 0, tail = 0;
    for (let i = start; i < rows.length; ++i) {
      const x = rows[i][column] / scale;
      const next = sum + x;
      tail += Math.abs(sum) >= Math.abs(x) ? (sum - next) + x : (x - next) + sum;
      sum = next;
    }
    const mean = Math.max(min, Math.min(max, ((sum + tail) / count) * scale));
    return { min, max, mean, last: rows[rows.length - 1][column], count };
  }

  const api = Object.freeze({ parse, describe });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.HistoryTable = api;
})();
