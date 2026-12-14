// Standalone SVGs, with no DOM, external resources or document-global IDs.
(function () {
  'use strict';

  const ink = '#086755', teal = '#049682', orange = '#e97940';
  const coord = n => Number(n.toFixed(2));
  const positiveInt = n => Number.isSafeInteger(n) && n > 0;
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
  const escape = text => String(text ?? '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]/gu, '')
    .replace(/[&<>"']/g, c => entities[c]);

  function svg(title, body) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="300" viewBox="0 0 640 300" role="img" font-family="Microsoft YaHei, Segoe UI, system-ui, sans-serif">
<title>${escape(title)}</title>
<rect width="640" height="300" fill="#fff"/>
${body}
</svg>`;
  }

  function path(d, color, width = 1, opacity = 1) {
    return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-opacity="${opacity}" stroke-linejoin="round" stroke-linecap="round"/>`;
  }

  // Use the full text for export, but constrain very long labels to the plot margins.
  function label(value, x, y, color, size, maxWidth, anchor = 'middle', turn = 0, weight = 500) {
    const text = String(value ?? '');
    const units = text.replace(/[^\x00-\x7f]/gu, 'XX').length;
    const fit = units * size * 0.59 > maxWidth ? ` textLength="${maxWidth}" lengthAdjust="spacingAndGlyphs"` : '';
    const transform = turn ? ` transform="rotate(${turn} ${x} ${y})"` : '';
    return `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}"${fit}${transform}>${escape(text)}</text>`;
  }

  function block(intervals) {
    if (!Array.isArray(intervals) || intervals.length !== 3 || ![0, 1, 2].every(i => positiveInt(intervals[i]))) {
      throw new RangeError('Specify three positive integer interval counts.');
    }
    // A schematic, not a literal rendering of every cell. Adjacent faces
    // share the same subdivisions to keep their grid lines continuous.
    const meanLog = intervals.reduce((s, n) => s + Math.log(n), 0) / 3;
    const divisions = intervals.map((n, i) => {
      const relative = Math.exp(0.19 * (Math.log(n) - meanLog));
      return Math.min(n, Math.round([25, 14, 11][i] * Math.max(0.55, Math.min(1.4, relative))));
    });
    const axes = [[311, -52], [-151, -59], [0, -115]];
    function face(origin, a, b, fill, color) {
      function point(u, v) {
        return origin.map((o, i) => coord(o + axes[a][i] * u + axes[b][i] * v)).join(',');
      }
      const outline = `M${point(0, 0)}L${point(1, 0)}L${point(1, 1)}L${point(0, 1)}Z`;
      let lines = '';
      for (let i = 1; i < divisions[a]; i++) {
        const t = i / divisions[a];
        lines += `M${point(t, 0)}L${point(t, 1)}`;
      }
      for (let i = 1; i < divisions[b]; i++) {
        const t = i / divisions[b];
        lines += `M${point(0, t)}L${point(1, t)}`;
      }
      return `<path d="${outline}" fill="${fill}"/>` + (lines && path(lines, color, 0.95, 0.65)) + path(outline, ink, 1.7);
    }
    const [i, j, k] = intervals;
    const body = face([213, 242], 1, 2, '#c7e9e0', ink)
      + face([213, 242], 0, 2, '#e5f6f1', teal)
      + face([213, 127], 0, 1, '#f4fbf9', teal)
      + path('M216,258L527,206M215,253l2,10M526,201l2,10', ink, 1.4)
      + path('M207,257L56,198M209,252l-4,10M58,193l-4,10', teal, 1.4)
      + path('M541,190V75M536,190h10M536,75h10', orange, 1.4)
      + label(`I · ${i}`, 376, 258, ink, 17, 262, 'middle', -9.49, 700)
      + label(`J · ${j}`, 122, 253, teal, 17, 148, 'middle', 21.34, 700)
      + label(`K · ${k}`, 569, 132.5, orange, 17, 180, 'middle', -90, 700);
    return svg(`I × J × K · ${i} × ${j} × ${k}`, body);
  }

  function layers(count, growth) {
    if (!positiveInt(count) || !Number.isFinite(growth) || growth < 1) {
      throw new RangeError('Specify a positive layer count and a finite growth ratio of at least 1.');
    }
    // Map screen rows to the nearest geometric-series interface. Sampling
    // in screen space bounds the work even when n is huge or growth^n overflows.
    const logG = Math.log(growth);
    const exponent = count * logG;
    function fraction(i) {
      if (growth === 1) return i / count;
      return Math.exp((i - count) * logG) * Math.expm1(-i * logG) / Math.expm1(-exponent);
    }
    let rows = '', previous = 252;
    for (let p = 1; p < 208; p++) {
      const f = p / 208;
      const level = growth === 1 ? f * count : exponent < 20
        ? Math.log1p(f * Math.expm1(exponent)) / logG
        : count + Math.log(f + (1 - f) * Math.exp(-exponent)) / logG;
      const i = Math.round(level);
      if (i <= 0 || i >= count) continue;
      const y = coord(252 - 208 * fraction(i));
      if (previous - y < 1.5 || y < 45.5) continue;
      rows += `M50,${y}H590`;
      previous = y;
    }
    let columns = '', hatching = '', arrows = '';
    for (let x = 77; x < 590; x += 27) columns += `M${x},44V252`;
    for (let x = 44; x < 591; x += 12) hatching += `M${x},267l11,-11`;
    for (const x of [65, 249, 433]) arrows += `M${x},23h142m-10,-6l10,6l-10,6`;
    const wallHeight = coord(fraction(1) * 208);
    return svg(`${count} layers · ×${growth}`,
      `<rect x="50" y="44" width="540" height="208" fill="#f2faf7"/>`
      + `<rect x="50" y="${coord(252 - wallHeight)}" width="540" height="${wallHeight}" fill="${orange}" opacity="0.18"/>`
      + path(columns, teal, 1.05, 0.49)
      + (rows && path(rows, teal, 1.12, 0.8))
      + path('M50,252V44H590V252', ink, 1.5)
      + path(hatching, ink, 1.35, 0.55)
      + path('M37,253H603', ink, 3.5)
      + path('M50,251H590', orange, 2)
      + path(arrows, ink, 2.4));
  }

  // Put round tick values inside the data range. Subtract before normalizing
  // to retain small variations on large offsets; handle opposite-sign overflow.
  function axis(values, start, end) {
    let lo = Infinity, hi = -Infinity;
    for (const value of values) {
      if (!Number.isFinite(value)) throw new TypeError('Chart values must be finite numbers.');
      lo = Math.min(lo, value);
      hi = Math.max(hi, value);
    }
    const span = hi - lo;
    function position(v) {
      const t = span === 0 ? 0.5 : Number.isFinite(span)
        ? (v - lo) / span : (v / 2 - lo / 2) / (hi / 2 - lo / 2);
      return coord(start + (end - start) * (0.037 + 0.926 * t));
    }
    const ticks = [];
    const unit = Math.pow(10, Math.floor(Math.log10(span / 5)));
    if (unit > 0 && Number.isFinite(unit) && Math.abs(lo / unit) < 1e13) {
      const step = unit * [1, 2, 2.5, 5, 10].find(x => x * unit >= span / 6);
      const first = Math.ceil(lo / step - 1e-10);
      const last = Math.floor(hi / step + 1e-10);
      for (let i = first; i <= last; i++) ticks.push(Number((step * i).toPrecision(15)));
    }
    if (ticks.length === 0) ticks.push(...new Set([lo, hi]));
    return { ticks, position };
  }

  // Preserve the original order and both x and y extrema of every bucket.
  function sample(xs, ys) {
    const n = xs.length;
    if (n <= 520) return Array.from({ length: n }, (_, i) => i);
    const indices = [0];
    const width = Math.ceil((n - 2) / 128);
    for (let i = 1; i < n - 1; i += width) {
      let a = i, b = i, c = i, d = i;
      for (let j = i + 1; j < Math.min(i + width, n - 1); j++) {
        if (xs[j] < xs[a]) a = j;
        if (xs[j] > xs[b]) b = j;
        if (ys[j] < ys[c]) c = j;
        if (ys[j] > ys[d]) d = j;
      }
      indices.push(...Array.from(new Set([a, b, c, d])).sort((x, y) => x - y));
    }
    indices.push(n - 1);
    return indices;
  }

  function line(xs, ys, xLabel, yLabel) {
    if (!Array.isArray(xs) || !Array.isArray(ys) || !xs.length || xs.length !== ys.length) {
      throw new RangeError('Supply two nonempty series with matching lengths.');
    }
    const x = axis(xs, 88, 611), y = axis(ys, 237, 19);
    const tickLabel = value => Math.abs(value) >= 1e7 ? value.toExponential().replace('e+', 'e') : String(value);
    let grid = '', labels = '';
    for (const v of x.ticks) {
      const px = x.position(v);
      grid += `M${px},19V237`;
      labels += label(tickLabel(v), px, 258, '#46675f', 12, 75);
    }
    for (const v of y.ticks) {
      const py = y.position(v);
      grid += `M88,${py}H611`;
      labels += label(tickLabel(v), 78, coord(py + 4), '#46675f', 12, 50, 'end');
    }
    const points = sample(xs, ys).map(i => [x.position(xs[i]), y.position(ys[i])]);
    const curve = 'M' + points.join('L');
    const baseline = `L${points[points.length - 1][0]},237L${points[0][0]},237Z`;
    const markers = points.length > 16 ? '' : points.map(([px, py], i) =>
      `<circle cx="${px}" cy="${py}" r="${points.length <= 4 ? 6.4 : 4.5}" fill="${i === points.length - 1 ? orange : teal}" stroke="#fff" stroke-width="2.5"/>`).join('');
    return svg(`${yLabel ?? ''} / ${xLabel ?? ''}`,
      path(grid, '#dceae5') + path('M88,19V237H611', '#91b8af', 1.3) + labels
      + label(xLabel, 349.5, 286, ink, 14, 503, 'middle', 0, 650)
      + label(yLabel, 18, 128, ink, 14, 232, 'middle', -90, 650)
      + `<path d="${curve}${baseline}" fill="${teal}" fill-opacity="0.115"/>`
      + path(curve, ink, 2.9) + markers);
  }

  const api = Object.freeze({ block, layers, line });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.Plots = api;
})();
