/*
 * LIMIAR — Sistema central de efeitos de estado.
 * Sem dependências externas; funciona no navegador e em testes Node.js.
 */
(function attachLimiarStatusEffects(root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.LimiarStatusEffects = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function createStatusEffects() {
  'use strict';

  const DEFINITIONS = Object.freeze({
    burn: Object.freeze({ id: 'burn', name: 'Queimadura', duration: 6.2, interval: 1.1, maxStacks: 3, magnitude: 1 }),
    fracture: Object.freeze({ id: 'fracture', name: 'Quebra de Armadura', duration: 6, interval: 0, maxStacks: 1, magnitude: 0.35 })
  });

  const finite = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  const EMPTY_UPDATE = Object.freeze({ ticks: Object.freeze([]), expired: Object.freeze([]) });

  function normalize(entity) {
    if (!entity || typeof entity !== 'object') return [];
    if (!Array.isArray(entity.actionStatuses)) entity.actionStatuses = [];

    // Migra o formato singular usado nas primeiras builds sem perder o efeito.
    const legacy = entity.actionStatus;
    if (legacy && typeof legacy === 'object' && DEFINITIONS[legacy.id]) {
      const def = DEFINITIONS[legacy.id];
      const existing = entity.actionStatuses.find(status => status && status.id === legacy.id);
      if (!existing) {
        entity.actionStatuses.push({
          id: legacy.id,
          remaining: clamp(finite(legacy.remaining ?? legacy.time, def.duration), 0, 60),
          tickRemaining: legacy.id === 'burn' ? clamp(finite(legacy.tickRemaining ?? legacy.nextTick, def.interval), 0, def.interval) : 0,
          stacks: 1,
          magnitude: def.magnitude,
          ticks: 0
        });
      }
    }
    if (Object.prototype.hasOwnProperty.call(entity, 'actionStatus')) delete entity.actionStatus;

    // Normalização in-place: update() roda em todos os monstros a cada frame,
    // portanto não criamos novos arrays/objetos para cada criatura sem necessidade.
    const list = entity.actionStatuses;
    let write = 0;
    for (let read = 0; read < list.length; read++) {
      const status = list[read];
      if (!status || !DEFINITIONS[status.id]) continue;
      const def = DEFINITIONS[status.id];
      status.remaining = clamp(finite(status.remaining ?? status.time, def.duration), 0, 60);
      status.tickRemaining = def.interval > 0 ? clamp(finite(status.tickRemaining ?? status.nextTick, def.interval), 0, def.interval) : 0;
      status.stacks = clamp(Math.floor(finite(status.stacks, 1)), 1, def.maxStacks);
      status.magnitude = clamp(finite(status.magnitude, def.magnitude), 0, 1);
      status.ticks = Math.max(0, Math.floor(finite(status.ticks, 0)));
      if (status.remaining <= 0) continue;
      list[write++] = status;
    }
    list.length = write;
    return list;
  }

  function get(entity, id) {
    return normalize(entity).find(status => status.id === id) || null;
  }

  function has(entity, id) {
    return Boolean(get(entity, id));
  }

  function apply(entity, id, options = {}) {
    const def = DEFINITIONS[id];
    if (!entity || !def) return { applied: false, reason: 'unknown-effect', status: null };
    const statuses = normalize(entity);
    const duration = clamp(finite(options.duration, def.duration), 0.1, 60);
    const existing = statuses.find(status => status.id === id);

    if (existing) {
      existing.remaining = duration;
      existing.magnitude = Math.max(existing.magnitude, clamp(finite(options.magnitude, def.magnitude), 0, 1));
      if (id === 'burn') {
        existing.stacks = Math.min(def.maxStacks, existing.stacks + Math.max(1, Math.floor(finite(options.stacks, 1))));
        // A reaplicação não atrasa o próximo pulso: o ritmo visual fica estável.
        existing.tickRemaining = clamp(existing.tickRemaining, 0.02, def.interval);
      }
      return { applied: true, refreshed: true, stacked: id === 'burn', status: existing };
    }

    const status = {
      id,
      remaining: duration,
      tickRemaining: def.interval ? clamp(finite(options.tickDelay, def.interval), 0.02, def.interval) : 0,
      stacks: clamp(Math.floor(finite(options.stacks, 1)), 1, def.maxStacks),
      magnitude: clamp(finite(options.magnitude, def.magnitude), 0, 1),
      ticks: 0
    };
    statuses.push(status);
    return { applied: true, refreshed: false, stacked: false, status };
  }

  function update(entity, deltaSeconds) {
    const statuses = normalize(entity);
    if (!statuses.length) return EMPTY_UPDATE;
    const dt = clamp(finite(deltaSeconds, 0), 0, 10);
    if (dt <= 0) return EMPTY_UPDATE;
    let ticks = null;
    let expired = null;

    for (const status of statuses) {
      const def = DEFINITIONS[status.id];
      const activeDelta = Math.min(dt, status.remaining);
      status.remaining = Math.max(0, status.remaining - dt);

      if (def.interval > 0 && activeDelta > 0) {
        status.tickRemaining -= activeDelta;
        let safety = 0;
        while (status.tickRemaining <= 1e-8 && status.remaining > 1e-8 && safety < 8) {
          status.ticks += 1;
          (ticks ||= []).push({ id: status.id, stacks: status.stacks, magnitude: status.magnitude, tick: status.ticks });
          status.tickRemaining += def.interval;
          safety += 1;
        }
      }
      if (status.remaining <= 1e-8) (expired ||= []).push(status.id);
    }

    let write = 0;
    for (let read = 0; read < statuses.length; read++) {
      if (statuses[read].remaining > 1e-8) statuses[write++] = statuses[read];
    }
    statuses.length = write;
    return ticks || expired ? { ticks: ticks || EMPTY_UPDATE.ticks, expired: expired || EMPTY_UPDATE.expired } : EMPTY_UPDATE;
  }

  function clear(entity, id) {
    if (!entity || typeof entity !== 'object') return;
    if (id) entity.actionStatuses = normalize(entity).filter(status => status.id !== id);
    else entity.actionStatuses = [];
    if (Object.prototype.hasOwnProperty.call(entity, 'actionStatus')) delete entity.actionStatus;
  }

  function list(entity) {
    return normalize(entity).map(status => ({ ...status, name: DEFINITIONS[status.id].name }));
  }

  return Object.freeze({ DEFINITIONS, normalize, get, has, apply, update, clear, list });
});
