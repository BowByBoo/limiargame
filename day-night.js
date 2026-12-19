/*
 * LIMIAR — relógio e iluminação dia/noite.
 * Relógio determinístico baseado no tempo de mundo persistente; sem DOM ou assets.
 */
(function attachLimiarDayNight(root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.LimiarDayNight = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function createLimiarDayNight() {
  'use strict';

  const DAY_LENGTH_MS = 24 * 60 * 1000;
  const START_HOUR = 9;
  const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, Number.isFinite(Number(value)) ? Number(value) : min));
  const smooth = value => { const t = clamp(value); return t * t * (3 - 2 * t); };
  const positiveMod = (value, mod) => ((value % mod) + mod) % mod;

  function gameHourAt(timeMs, options = {}) {
    const cycleLength = Math.max(60_000, Number(options.cycleLengthMs) || DAY_LENGTH_MS);
    const startHour = positiveMod(Number(options.startHour ?? START_HOUR), 24);
    const elapsed = positiveMod(Number(timeMs) || 0, cycleLength) / cycleLength;
    return positiveMod(startHour + elapsed * 24, 24);
  }

  function daylightAt(hour) {
    const h = positiveMod(Number(hour) || 0, 24);
    if (h < 5.5 || h >= 20.5) return 0;
    if (h < 8) return smooth((h - 5.5) / 2.5);
    if (h <= 16) return 1;
    if (h < 20.5) return 1 - smooth((h - 16) / 4.5);
    return 0;
  }

  function sunsetAt(hour) {
    const h = positiveMod(Number(hour) || 0, 24);
    if (h >= 16 && h < 20.5) return Math.sin(Math.PI * smooth((h - 16) / 4.5));
    if (h >= 5.5 && h < 8) return .45 * Math.sin(Math.PI * smooth((h - 5.5) / 2.5));
    return 0;
  }

  function sample(timeMs, options = {}) {
    const hour = gameHourAt(timeMs, options);
    const daylight = daylightAt(hour);
    const sunset = sunsetAt(hour);
    const totalMinutes = Math.floor(hour * 60 + 1e-6);
    const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
    const mm = String(totalMinutes % 60).padStart(2, '0');
    let phase = 'NOITE';
    if (daylight > .82) phase = 'DIA';
    else if (sunset > .12 && hour >= 15) phase = 'ENTARDECER';
    else if (sunset > .12 && hour < 9) phase = 'AMANHECER';
    return Object.freeze({
      hour,
      clockText: `${hh}:${mm}`,
      phase,
      daylight,
      sunset,
      night: 1 - daylight
    });
  }


  return Object.freeze({ DAY_LENGTH_MS, START_HOUR, gameHourAt, daylightAt, sunsetAt, sample });
});
