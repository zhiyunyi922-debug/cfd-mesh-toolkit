// SI units. See docs/layers.md for the cell-centre convention and its limits.
(function () {
  'use strict';

  function positive(name, value) {
    if (!Number.isFinite(value) || value <= 0) {
      throw new RangeError(name + ' must be a positive, finite number.');
    }
    return value;
  }

  function calculate(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new TypeError('Expected an object with layer parameters.');
    }
    const { velocity, nu, length, yPlus, count, growth } = input;
    positive('Velocity', velocity);
    positive('Kinematic viscosity', nu);
    positive('Length', length);
    positive('Target y+', yPlus);
    if (!Number.isSafeInteger(count) || count < 1) {
      throw new RangeError('Layer count must be a positive safe integer.');
    }
    if (!Number.isFinite(growth) || growth < 1) {
      throw new RangeError('Growth ratio must be a finite number of at least 1.');
    }

    const re = positive('Reynolds number', velocity * length / nu);
    const estimate = input.cf == null || input.cf === '';
    const cf = estimate ? 0.0592 * re ** (-0.2) : positive('Local Cf', input.cf);
    const warnings = [];
    const tolerance = 4 * Number.EPSILON;
    if (estimate && (re < 5e5 * (1 - tolerance) || re > 1e7 * (1 + tolerance))) {
      warnings.push('Re is outside the recommended range (5e5 to 1e7) for the turbulent flat-plate estimate. Supply a case-specific local Cf.');
    }

    const uTau = positive('Friction velocity', velocity * Math.sqrt(cf / 2));
    const center = positive('Wall distance', yPlus * nu / uTau);
    const first = positive('First layer height', 2 * center);
    let last = first;
    let total = count * first;
    if (growth > 1 && count > 1) {
      const logG = Math.log1p(growth - 1);
      const exponent = (count - 1) * logG;
      last = exponent < 709
        ? first * Math.exp(exponent)
        : Math.exp(Math.log(first) + exponent);
      // Sum from the largest cell back towards the wall. This avoids g^n
      // overflow and loss of precision in g^n - 1 when g is near unity.
      total = last * (Math.expm1(-count * logG) / Math.expm1(-logG));
    }
    if (!Number.isFinite(total) || !Number.isFinite(last)) {
      throw new RangeError('Layer thickness overflow. Reduce the layer count or growth ratio.');
    }
    return { re, cf, uTau, center, first, last, total, warnings };
  }

  const api = Object.freeze({ calculate });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.Layers = api;
})();
