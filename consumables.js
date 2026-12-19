/*
 * LIMIAR — consumíveis em tempo real.
 * Regras puras e testáveis; não depende do DOM, Canvas ou de bibliotecas externas.
 */
(function attachLimiarConsumables(root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.LimiarConsumables = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function createConsumables() {
  'use strict';

  const DEFINITIONS = Object.freeze({
    potion: Object.freeze({
      id: 'potion', inventoryKey: 'potions', label: 'Poção de Âmbar', resource: 'hp',
      ratio: 0.45, duration: 0.82, cooldown: 8, interruptCooldown: 1.35,
      color: '#f2b66c', sound: 'potion'
    }),
    ether: Object.freeze({
      id: 'ether', inventoryKey: 'ethers', label: 'Éter Condensado', resource: 'energy',
      ratio: 0.45, duration: 0.72, cooldown: 6, interruptCooldown: 1.1,
      color: '#b8aaff', sound: 'evolve'
    })
  });

  const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function ensure(combat) {
    if (!combat || typeof combat !== 'object') throw new TypeError('Estado de combate inválido.');
    if (!combat.consumableCooldowns || typeof combat.consumableCooldowns !== 'object') {
      combat.consumableCooldowns = { potion: 0, ether: 0 };
    }
    for (const id of Object.keys(DEFINITIONS)) {
      combat.consumableCooldowns[id] = Math.max(0, finite(combat.consumableCooldowns[id]));
    }
    return combat;
  }

  function canStart(kind, combat, inventory, hero) {
    const def = DEFINITIONS[kind];
    if (!def) return { ok: false, reason: 'unknown-item' };
    if (!combat || !inventory || !hero) return { ok: false, reason: 'missing-state' };
    ensure(combat);
    if (hero.hp <= 0) return { ok: false, reason: 'defeated' };
    if (combat.consumableUse) return { ok: false, reason: 'busy' };
    if (combat.consumableCooldowns[kind] > 0.001) {
      return { ok: false, reason: 'cooldown', remaining: combat.consumableCooldowns[kind] };
    }
    if (finite(inventory[def.inventoryKey]) < 1) return { ok: false, reason: 'empty' };
    const current = finite(hero[def.resource]);
    const maximum = finite(hero[def.resource === 'hp' ? 'maxHp' : 'maxEnergy']);
    if (maximum <= 0 || current >= maximum - 0.001) return { ok: false, reason: 'full' };
    return { ok: true, reason: null, definition: def };
  }

  function begin(kind, combat, inventory, hero, now = 0) {
    const check = canStart(kind, combat, inventory, hero);
    if (!check.ok) return check;
    const def = check.definition;
    combat.consumableUse = {
      kind,
      elapsed: 0,
      duration: def.duration,
      startedAt: finite(now),
      progress: 0
    };
    combat.attackHeld = false;
    combat.autoApproach = null;
    combat.approachPath = null;
    combat.pathTargetId = null;
    return { ok: true, kind, duration: def.duration, definition: def };
  }

  function update(combat, inventory, hero, deltaSeconds) {
    ensure(combat);
    const dt = clamp(finite(deltaSeconds), 0, 0.25);
    for (const id of Object.keys(DEFINITIONS)) {
      combat.consumableCooldowns[id] = Math.max(0, combat.consumableCooldowns[id] - dt);
    }
    const use = combat.consumableUse;
    if (!use) return null;

    const def = DEFINITIONS[use.kind];
    if (!def || !hero || hero.hp <= 0) {
      combat.consumableUse = null;
      return { type: 'invalidated', kind: use.kind };
    }
    use.elapsed = Math.min(use.duration, finite(use.elapsed) + dt);
    use.progress = clamp(use.elapsed / Math.max(0.01, use.duration), 0, 1);
    if (use.elapsed + 1e-8 < use.duration) return { type: 'progress', kind: use.kind, progress: use.progress, remaining: use.duration - use.elapsed };

    // A unidade só é consumida ao concluir a animação. Interrupções não gastam itens.
    if (finite(inventory?.[def.inventoryKey]) < 1) {
      combat.consumableUse = null;
      combat.consumableCooldowns[use.kind] = Math.max(combat.consumableCooldowns[use.kind], def.interruptCooldown);
      return { type: 'invalidated', kind: use.kind };
    }
    const current = finite(hero[def.resource]);
    const maximum = finite(hero[def.resource === 'hp' ? 'maxHp' : 'maxEnergy']);
    const restored = Math.min(Math.max(0, maximum - current), Math.max(1, Math.round(maximum * def.ratio)));
    if (restored <= 0) {
      combat.consumableUse = null;
      combat.consumableCooldowns[use.kind] = Math.max(combat.consumableCooldowns[use.kind], def.interruptCooldown);
      return { type: 'wasted', kind: use.kind, restored: 0 };
    }

    inventory[def.inventoryKey] = Math.max(0, Math.floor(finite(inventory[def.inventoryKey])) - 1);
    hero[def.resource] = Math.min(maximum, current + restored);
    combat.consumableUse = null;
    combat.consumableCooldowns[use.kind] = def.cooldown;
    return { type: 'complete', kind: use.kind, restored, resource: def.resource, label: def.label, color: def.color, sound: def.sound, cooldown: def.cooldown };
  }

  function interrupt(combat, reason = 'damage') {
    if (!combat?.consumableUse) return null;
    ensure(combat);
    const use = combat.consumableUse;
    const def = DEFINITIONS[use.kind];
    combat.consumableUse = null;
    if (def) combat.consumableCooldowns[use.kind] = Math.max(combat.consumableCooldowns[use.kind], def.interruptCooldown);
    return { type: 'interrupted', kind: use.kind, reason, progress: clamp(finite(use.progress), 0, 1), cooldown: def?.interruptCooldown || 0 };
  }

  function cooldown(combat, kind) {
    if (!DEFINITIONS[kind]) return 0;
    ensure(combat);
    return combat.consumableCooldowns[kind];
  }

  function snapshot(combat) {
    ensure(combat);
    const use = combat.consumableUse;
    return {
      cooldowns: { ...combat.consumableCooldowns },
      using: use ? { kind: use.kind, progress: clamp(finite(use.progress), 0, 1), remaining: Math.max(0, finite(use.duration) - finite(use.elapsed)) } : null
    };
  }

  return Object.freeze({ DEFINITIONS, ensure, canStart, begin, update, interrupt, cooldown, snapshot });
});
