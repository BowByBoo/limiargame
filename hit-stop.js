/*
 * LIMIAR — Hit-stop procedural.
 * Pequenos congelamentos de simulação no instante do contato, sem somar pausas
 * quando vários alvos são atingidos no mesmo golpe. Não contém assets.
 */
(function attachLimiarHitStop(root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.LimiarHitStop = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function createLimiarHitStop() {
  'use strict';

  const PROFILE_SECONDS = Object.freeze({
    light: 0.018,
    ranged: 0.024,
    magic: 0.031,
    area: 0.038,
    melee: 0.045,
    incoming: 0.034,
    heavy: 0.065
  });
  const MAX_SECONDS = 0.115;
  const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function durationForHit(meta = {}) {
    if (meta.dot || meta.statusOnly || meta.hitStop === false) return 0;
    const profile = PROFILE_SECONDS[meta.profile] ? meta.profile : 'melee';
    let duration = PROFILE_SECONDS[profile];
    if (meta.heavy && profile !== 'heavy') duration = Math.max(duration, PROFILE_SECONDS.heavy - 0.008);
    if (meta.critical) duration += 0.014;
    if (meta.killed) duration += 0.012;
    if (meta.oneShot) duration += 0.018;
    if (meta.boss) duration += 0.006;
    return clamp(duration, 0, MAX_SECONDS);
  }

  // Solicitações no mesmo frame usam o maior impacto, nunca a soma. Assim uma
  // explosão que atinge 20 monstros gera uma única pausa curta e controlada.
  function request(combat, meta = {}) {
    if (!combat || typeof combat !== 'object') return { requested: 0, remaining: 0, extended: false };
    const requested = durationForHit(meta);
    if (requested <= 0) return { requested: 0, remaining: Math.max(0, finite(combat.hitStopRemaining)), extended: false };
    const current = clamp(finite(combat.hitStopRemaining), 0, MAX_SECONDS);
    const remaining = Math.max(current, requested);
    combat.hitStopRemaining = remaining;
    combat.hitStopProfile = PROFILE_SECONDS[meta.profile] ? meta.profile : 'melee';
    combat.hitStopEvents = Math.max(0, Math.floor(finite(combat.hitStopEvents))) + 1;
    return { requested, remaining, extended: remaining > current };
  }

  function requestedActive(combat) { return Boolean(combat && finite(combat.hitStopRemaining) > 0); }

  function consume(combat, elapsedSeconds) {
    if (!combat || typeof combat !== 'object') return 0;
    const remaining = clamp(finite(combat.hitStopRemaining), 0, MAX_SECONDS);
    const elapsed = clamp(finite(elapsedSeconds), 0, 0.12);
    combat.hitStopRemaining = Math.max(0, remaining - elapsed);
    if (combat.hitStopRemaining <= 0) combat.hitStopProfile = null;
    return combat.hitStopRemaining;
  }

  function beginClockFreeze(combat, runtime, now, persistence) {
    if (!combat || !runtime || !persistence || !(finite(combat.hitStopRemaining) > 0)) return false;
    const timestamp = Math.max(0, finite(now));
    if (!runtime.clockPaused) persistence.pauseClock(runtime, timestamp);
    runtime.hitStopLastAt = timestamp;
    return true;
  }

  // Retorna true quando o frame deve ser somente renderizado (simulação parada).
  // Um menu/aba em segundo plano congela também a contagem do próprio hit-stop.
  function holdFrame(combat, runtime, now, persistence, externallyPaused = false) {
    if (!combat || !runtime || !persistence || !(finite(combat.hitStopRemaining) > 0)) return false;
    const timestamp = Math.max(0, finite(now));
    if (!runtime.clockPaused) persistence.pauseClock(runtime, timestamp);
    if (externallyPaused) {
      runtime.hitStopLastAt = timestamp;
      return true;
    }
    const last = finite(runtime.hitStopLastAt, timestamp);
    const elapsed = clamp((timestamp - last) / 1000, 0, 0.12);
    runtime.hitStopLastAt = timestamp;
    consume(combat, elapsed);
    if (combat.hitStopRemaining <= 0) {
      persistence.resumeClock(runtime, timestamp);
      runtime.hitStopLastAt = 0;
    }
    return true;
  }

  function clear(combat, runtime = null) {
    if (combat && typeof combat === 'object') {
      combat.hitStopRemaining = 0;
      combat.hitStopProfile = null;
    }
    if (runtime) runtime.hitStopLastAt = 0;
  }

  return Object.freeze({ PROFILE_SECONDS, MAX_SECONDS, durationForHit, requestedActive, request, consume, beginClockFreeze, holdFrame, clear });
});
