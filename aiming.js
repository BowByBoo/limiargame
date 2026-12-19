/*
 * LIMIAR — matemática de mira livre e colisão direcional.
 * Módulo puro: sem DOM, Canvas ou dependências externas.
 */
(function attachLimiarAiming(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.LimiarAiming = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function createLimiarAiming() {
  'use strict';

  const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function direction(origin, point, fallback = { x: 1, y: 0 }) {
    const dx = finite(point?.x) - finite(origin?.x);
    const dy = finite(point?.y) - finite(origin?.y);
    const length = Math.hypot(dx, dy);
    if (length < 1e-7) {
      const fx = finite(fallback?.x, 1), fy = finite(fallback?.y, 0);
      const fl = Math.hypot(fx, fy) || 1;
      return { x: fx / fl, y: fy / fl, length: 0 };
    }
    return { x: dx / length, y: dy / length, length };
  }

  function clampPointToRange(origin, point, range, bounds = null, fallback = { x: 1, y: 0 }) {
    const start = { x: finite(origin?.x), y: finite(origin?.y) };
    const aim = { x: finite(point?.x, start.x), y: finite(point?.y, start.y) };
    const maxRange = Math.max(0, finite(range, Infinity));
    const vector = direction(start, aim, fallback);
    const distance = Math.min(vector.length, maxRange);
    let result = { x: start.x + vector.x * distance, y: start.y + vector.y * distance };
    if (bounds) {
      result.x = clamp(result.x, finite(bounds.minX, -Infinity), finite(bounds.maxX, Infinity));
      result.y = clamp(result.y, finite(bounds.minY, -Infinity), finite(bounds.maxY, Infinity));
    }
    return { ...result, directionX: vector.x, directionY: vector.y, distance, clamped: vector.length > maxRange + 1e-7 };
  }

  function coneTargets(origin, aimDirection, enemies, options = {}) {
    const fx = finite(aimDirection?.x, 1), fy = finite(aimDirection?.y, 0);
    const fl = Math.hypot(fx, fy) || 1;
    const nx = fx / fl, ny = fy / fl;
    const range = Math.max(0, finite(options.range, 2.5));
    const minDot = clamp(finite(options.minDot, 0.2), -1, 1);
    const maxTargets = Math.max(1, Math.floor(finite(options.maxTargets, 5)));
    return (Array.isArray(enemies) ? enemies : []).map(enemy => {
      const dx = finite(enemy?.x) - finite(origin?.x);
      const dy = finite(enemy?.y) - finite(origin?.y);
      const distance = Math.hypot(dx, dy);
      const dot = distance > 1e-7 ? (dx / distance) * nx + (dy / distance) * ny : 1;
      return { enemy, distance, dot };
    }).filter(entry => entry.enemy && !entry.enemy.dead && finite(entry.enemy.hp, 1) > 0 && entry.distance <= range && entry.dot >= minDot)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, maxTargets);
  }

  function pointSegmentDistance(point, start, end) {
    const ax = finite(start?.x), ay = finite(start?.y);
    const bx = finite(end?.x), by = finite(end?.y);
    const px = finite(point?.x), py = finite(point?.y);
    const dx = bx - ax, dy = by - ay;
    const denominator = dx * dx + dy * dy;
    const t = denominator > 1e-9 ? clamp(((px - ax) * dx + (py - ay) * dy) / denominator, 0, 1) : 0;
    const x = ax + dx * t, y = ay + dy * t;
    return { distance: Math.hypot(px - x, py - y), t, x, y };
  }

  function firstSegmentHit(start, end, enemies, radius = 0.42) {
    const hits = [];
    for (const enemy of Array.isArray(enemies) ? enemies : []) {
      if (!enemy || enemy.dead || finite(enemy.hp, 1) <= 0) continue;
      const hit = pointSegmentDistance(enemy, start, end);
      const hitRadius = Math.max(radius, finite(enemy.isBoss ? 0.78 : enemy.hitRadius, radius));
      if (hit.distance <= hitRadius) hits.push({ enemy, ...hit });
    }
    hits.sort((a, b) => a.t - b.t || a.distance - b.distance);
    return hits[0] || null;
  }

  return Object.freeze({ direction, clampPointToRange, coneTargets, pointSegmentDistance, firstSegmentHit });
});
