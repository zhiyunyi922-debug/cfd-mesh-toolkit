// Minimal SpreadsheetML writer. All user text is inline, including leading "=".
(function () {
  'use strict';
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const pkg = 'http://schemas.openxmlformats.org/package/2006';
  const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

  function escape(value) {
    return value.replace(/_x[0-9a-f]{4}_/gi, token => '_x005F_' + token.slice(1))
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/gu, '\uFFFD')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;').replace(/\r/g, '&#13;');
  }

  function column(index) {
    let name = '';
    for (let i = index + 1; i > 0; i = Math.floor((i - 1) / 26)) {
      name = String.fromCharCode(65 + (i - 1) % 26) + name;
    }
    return name;
  }

  function worksheet(rows) {
    if (!Array.isArray(rows) || rows.length > 1048576) throw new RangeError('Invalid worksheet rows.');
    const widths = [];
    const data = rows.map((row, r) => {
      if (!Array.isArray(row) || row.length > 16384) throw new RangeError('Invalid worksheet columns.');
      const cells = row.map((value, c) => {
        const coord = column(c) + (r + 1);
        const start = `<c r="${coord}"${r === 0 ? ' s="1"' : ''}`;
        if (value == null || value === '') return start + '/>';
        const text = String(value);
        if (text.length > 32767) throw new RangeError('Text too long at ' + coord);
        const width = text.replace(/[^\x00-\x7F]/gu, 'xx').length + 3;
        widths[c] = Math.max(widths[c] || 14, Math.min(width, 56));
        if (typeof value === 'number') {
          if (!Number.isFinite(value)) throw new RangeError('Invalid number at ' + coord);
          return start + `><v>${value}</v></c>`;
        }
        return start + ` t="inlineStr"><is><t xml:space="preserve">${escape(text)}</t></is></c>`;
      });
      return `<row r="${r + 1}">${cells.join('')}</row>`;
    });
    const cols = widths.map((width, c) =>
      `<col min="${c + 1}" max="${c + 1}" width="${width}" customWidth="1"/>`).join('');
    return `<worksheet xmlns="${main}">
      <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
      ${cols ? '<cols>' + cols + '</cols>' : ''}
      <sheetData>${data.join('')}</sheetData>
    </worksheet>`;
  }

  const styles = `<styleSheet xmlns="${main}">
    <fonts count="2">
      <font><sz val="11"/><name val="Calibri"/></font>
      <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    </fonts>
    <fills count="3">
      <fill><patternFill patternType="none"/></fill>
      <fill><patternFill patternType="gray125"/></fill>
      <fill><patternFill patternType="solid"><fgColor rgb="FF115544"/><bgColor indexed="64"/></patternFill></fill>
    </fills>
    <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
    <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
    <cellXfs count="2">
      <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
      <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
    </cellXfs>
    <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
  </styleSheet>`;

  function write(sheets) {
    if (!Array.isArray(sheets) || !sheets.length || sheets.length > 65529) {
      throw new RangeError('Expected a non-empty array of sheets within ZIP32 limits.');
    }
    const names = new Set();
    const files = {};
    let entries = '';
    let rels = `<Relationship Id="style" Type="${office}/styles" Target="styles.xml"/>`;
    let types = `<Override PartName="/xl/workbook.xml" ContentType="${mime}.sheet.main+xml"/>
      <Override PartName="/xl/styles.xml" ContentType="${mime}.styles+xml"/>`;
    for (const { name, rows } of sheets) {
      if (typeof name !== 'string' || !name.trim() || name.length > 31 ||
          /[\\/?*:[\]\x00-\x1F\uFFFE\uFFFF\uD800-\uDFFF]|^'|'$/u.test(name) ||
          names.has(name.toUpperCase())) {
        throw new RangeError('Sheet names must be valid, unique Excel names of 1 to 31 characters.');
      }
      names.add(name.toUpperCase());
      const id = names.size;
      const target = `worksheets/sheet${id}.xml`;
      entries += `<sheet name="${escape(name)}" sheetId="${id}" r:id="rId${id}"/>`;
      rels += `<Relationship Id="rId${id}" Type="${office}/worksheet" Target="${target}"/>`;
      types += `<Override PartName="/xl/${target}" ContentType="${mime}.worksheet+xml"/>`;
      files['xl/' + target] = worksheet(rows);
    }
    files['[Content_Types].xml'] = `<Types xmlns="${pkg}/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Default Extension="xml" ContentType="application/xml"/>${types}</Types>`;
    files['_rels/.rels'] = `<Relationships xmlns="${pkg}/relationships">
      <Relationship Id="rId1" Type="${office}/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
    files['xl/workbook.xml'] = `<workbook xmlns="${main}" xmlns:r="${office}">
      <bookViews><workbookView/></bookViews><sheets>${entries}</sheets></workbook>`;
    files['xl/_rels/workbook.xml.rels'] = `<Relationships xmlns="${pkg}/relationships">${rels}</Relationships>`;
    files['xl/styles.xml'] = styles;
    return zip(files);
  }

  // ZIP32 STORE, fixed 1980-01-01 timestamp for reproducible downloads.
  const crcTable = Uint32Array.from({ length: 256 }, (_, c) => {
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    return c;
  });

  function zip(files) {
    const encoder = new TextEncoder();
    const parts = Object.entries(files).map(([path, xml]) => ({
      name: encoder.encode(path), data: encoder.encode(declaration + xml)
    }));
    const size = parts.reduce((n, p) => n + 76 + 2 * p.name.length + p.data.length, 22);
    if (size >= 0xffffffff) throw new RangeError('Workbook exceeds ZIP32 limits.');
    const bytes = new Uint8Array(size);
    const view = new DataView(bytes.buffer);
    let at = 0;
    function u16(n) { view.setUint16(at, n, true); at += 2; }
    function u32(n) { view.setUint32(at, n, true); at += 4; }
    function append(data) { bytes.set(data, at); at += data.length; }
    function header(p) {
      u16(20); u16(0); u16(0); u16(0); u16(33);
      u32(p.crc); u32(p.data.length); u32(p.data.length); u16(p.name.length); u16(0);
    }
    for (const p of parts) {
      let crc = -1;
      for (const b of p.data) crc = (crc >>> 8) ^ crcTable[(crc ^ b) & 255];
      p.crc = ~crc;
      p.offset = at;
      u32(0x04034b50); header(p); append(p.name); append(p.data);
    }
    const start = at;
    for (const p of parts) {
      u32(0x02014b50); u16(20); header(p);
      u16(0); u16(0); u16(0); u32(0); u32(p.offset); append(p.name);
    }
    const length = at - start;
    u32(0x06054b50); u16(0); u16(0); u16(parts.length); u16(parts.length);
    u32(length); u32(start); u16(0);
    return bytes;
  }

  const api = Object.freeze({ write });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.Workbook = api;
})();
