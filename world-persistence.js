/*
 * LIMIAR — Persistência do mundo vivo.
 * Armazena snapshots determinísticos do runtime sem referências DOM/Canvas.
 * Não contém assets visuais nem dependências externas.
 */
(function attachLimiarWorldPersistence(root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.LimiarWorldPersistence = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function createWorldPersistence() {
  'use strict';

  const SNAPSHOT_VERSION = 1;
  const MAX_ENEMIES = 320;
  const MAX_PARTICLES = 900;
  const MAX_FLOATERS = 360;
  const MAX_PROJECTILES = 160;

  const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function clone(value, fallback = null) {
    try {
      if (value == null) return fallback;
      return JSON.parse(JSON.stringify(value));
    } catch (_) {
      return fallback;
    }
  }

  function ensureStore(exploration) {
    if (!exploration || typeof exploration !== 'object') return null;
    if (!exploration.snapshots || typeof exploration.snapshots !== 'object' || Array.isArray(exploration.snapshots)) {
      exploration.snapshots = {};
    }
    if (!exploration.positions || typeof exploration.positions !== 'object' || Array.isArray(exploration.positions)) {
      exploration.positions = {};
    }
    if (!exploration.defeated || typeof exploration.defeated !== 'object' || Array.isArray(exploration.defeated)) {
      exploration.defeated = {};
    }
    return exploration.snapshots;
  }

  function capture(runtime, mapKey, savedAt = Date.now()) {
    if (!runtime || !runtime.ready || !mapKey || runtime.mapKey !== mapKey) return null;
    const combat = clone(runtime.actionCombat, {});
    if (!combat || typeof combat !== 'object' || Array.isArray(combat)) return null;

    // Uma tecla/botão pressionado não deve continuar atacando depois de voltar
    // de um menu ou recarregar a página. O restante do combate permanece.
    combat.attackHeld = false;
    // Hit-stop é uma janela audiovisual de poucos milissegundos: não deve
    // sobreviver a recarga ou restauração do snapshot.
    combat.hitStopRemaining = 0;
    combat.hitStopProfile = null;
    combat.pendingHits = Array.isArray(combat.pendingHits) ? combat.pendingHits.slice(-160) : [];
    combat.projectiles = Array.isArray(combat.projectiles) ? combat.projectiles.slice(-MAX_PROJECTILES) : [];
    combat.floaters = Array.isArray(combat.floaters) ? combat.floaters.slice(-MAX_FLOATERS) : [];
    combat.damageRecent = Array.isArray(combat.damageRecent) ? combat.damageRecent.slice(-240) : [];
    combat.cooldowns = Array.isArray(combat.cooldowns)
      ? Array.from({ length: 4 }, (_, i) => Math.max(0, finite(combat.cooldowns[i])))
      : [0, 0, 0, 0];
    combat.consumableCooldowns = combat.consumableCooldowns && typeof combat.consumableCooldowns === 'object'
      ? { potion: Math.max(0, finite(combat.consumableCooldowns.potion)), ether: Math.max(0, finite(combat.consumableCooldowns.ether)) }
      : { potion: 0, ether: 0 };

    return {
      schema: SNAPSHOT_VERSION,
      mapKey,
      savedAt: finite(savedAt, Date.now()),
      gameTime: finite(runtime.time),
      player: {
        x: finite(runtime.playerX, 14), y: finite(runtime.playerY, 17),
        targetX: finite(runtime.targetX, runtime.playerX), targetY: finite(runtime.targetY, runtime.playerY),
        facing: String(runtime.facing || 'down'),
        facingAngle: finite(runtime.facingAngle, Math.PI / 2),
        targetFacingAngle: finite(runtime.targetFacingAngle, Math.PI / 2),
        facingWorldX: finite(runtime.facingWorldX, 1), facingWorldY: finite(runtime.facingWorldY, 1),
        walk: finite(runtime.walk), moving: Boolean(runtime.moving),
        dash: Math.max(0, finite(runtime.dash)), dashDX: finite(runtime.dashDX), dashDY: finite(runtime.dashDY),
        dashCooldown: Math.max(0, finite(runtime.dashCooldown))
      },
      camera: {
        quarter: ((Math.floor(finite(runtime.cameraQuarter)) % 4) + 4) % 4,
        rotation: finite(runtime.cameraRotation), targetRotation: finite(runtime.cameraTargetRotation),
        x: finite(runtime.cameraX), y: finite(runtime.cameraY), scale: finite(runtime.cameraScale, 1), zoom: finite(runtime.cameraZoom, 1.16)
      },
      enemies: clone(Array.isArray(runtime.enemies) ? runtime.enemies.slice(-MAX_ENEMIES) : [], []),
      particles: clone(Array.isArray(runtime.particles) ? runtime.particles.slice(-MAX_PARTICLES) : [], []),
      actionCombat: combat,
      message: String(runtime.message || '')
    };
  }

  function isValidSnapshot(snapshot, expectedMapKey) {
    return Boolean(snapshot && typeof snapshot === 'object' && !Array.isArray(snapshot)
      && snapshot.schema === SNAPSHOT_VERSION
      && snapshot.mapKey === expectedMapKey
      && snapshot.player && typeof snapshot.player === 'object'
      && Number.isFinite(Number(snapshot.player.x))
      && Number.isFinite(Number(snapshot.player.y))
      && Array.isArray(snapshot.enemies)
      && snapshot.enemies.length <= MAX_ENEMIES
      && Array.isArray(snapshot.particles)
      && snapshot.actionCombat && typeof snapshot.actionCombat === 'object' && !Array.isArray(snapshot.actionCombat));
  }

  function restore(runtime, snapshot, expectedMapKey, now = 0) {
    if (!runtime || !isValidSnapshot(snapshot, expectedMapKey)) return false;
    // Valida os blocos aninhados antes de tocar no runtime: snapshot parcial ou
    // corrompido nunca pode deixar metade do personagem restaurada.
    const combat = clone(snapshot.actionCombat, null);
    if (!combat || typeof combat !== 'object' || Array.isArray(combat)) return false;
    const player = snapshot.player;
    const camera = snapshot.camera || {};
    runtime.playerX = finite(player.x, 14);
    runtime.playerY = finite(player.y, 17);
    runtime.targetX = finite(player.targetX, runtime.playerX);
    runtime.targetY = finite(player.targetY, runtime.playerY);
    runtime.facing = String(player.facing || 'down');
    runtime.facingAngle = finite(player.facingAngle, Math.PI / 2);
    runtime.targetFacingAngle = finite(player.targetFacingAngle, runtime.facingAngle);
    runtime.facingWorldX = finite(player.facingWorldX, 1);
    runtime.facingWorldY = finite(player.facingWorldY, 1);
    runtime.walk = Math.max(0, finite(player.walk));
    runtime.moving = Boolean(player.moving);
    runtime.dash = Math.max(0, finite(player.dash));
    runtime.dashDX = finite(player.dashDX);
    runtime.dashDY = finite(player.dashDY);
    runtime.dashCooldown = Math.max(0, finite(player.dashCooldown));

    runtime.cameraQuarter = ((Math.floor(finite(camera.quarter)) % 4) + 4) % 4;
    runtime.cameraRotation = finite(camera.rotation, runtime.cameraQuarter * Math.PI * .5);
    runtime.cameraTargetRotation = finite(camera.targetRotation, runtime.cameraRotation);
    runtime.cameraX = finite(camera.x);
    runtime.cameraY = finite(camera.y);
    runtime.cameraScale = clamp(finite(camera.scale, 1), .48, 1.68);
    runtime.cameraZoom = clamp(finite(camera.zoom, 1.16), 1.0, 1.36);

    runtime.enemies = clone(snapshot.enemies, []).filter(enemy => enemy && typeof enemy === 'object'
      && typeof enemy.id === 'string' && Number.isFinite(Number(enemy.x)) && Number.isFinite(Number(enemy.y)));
    runtime.particles = clone(snapshot.particles, []).filter(particle => particle && typeof particle === 'object').slice(-MAX_PARTICLES);

    Object.assign(runtime.actionCombat, combat);
    const c = runtime.actionCombat;
    c.attackHeld = false;
    c.hitStopRemaining = 0;
    c.hitStopProfile = null;
    c.pendingHits = Array.isArray(c.pendingHits) ? c.pendingHits.slice(-160) : [];
    c.projectiles = Array.isArray(c.projectiles) ? c.projectiles.slice(-MAX_PROJECTILES) : [];
    c.floaters = Array.isArray(c.floaters) ? c.floaters.slice(-MAX_FLOATERS) : [];
    c.damageRecent = Array.isArray(c.damageRecent) ? c.damageRecent.slice(-240) : [];
    c.cooldowns = Array.isArray(c.cooldowns) ? Array.from({ length: 4 }, (_, i) => Math.max(0, finite(c.cooldowns[i]))) : [0, 0, 0, 0];
    c.consumableCooldowns = c.consumableCooldowns && typeof c.consumableCooldowns === 'object'
      ? { potion: Math.max(0, finite(c.consumableCooldowns.potion)), ether: Math.max(0, finite(c.consumableCooldowns.ether)) }
      : { potion: 0, ether: 0 };

    runtime.time = finite(snapshot.gameTime);
    // Converte o relógio salvo para o relógio monotônico desta sessão. Com isso,
    // cooldowns e aggro não avançam enquanto o mundo está em menus ou fechado.
    runtime.clockOffset = finite(now) - runtime.time;
    runtime.suspendedAt = 0;
    runtime.clockPaused = false;
    runtime.last = 0;
    runtime.autoMoveVector = null;
    runtime.message = String(snapshot.message || '');
    runtime.nearest = null;
    runtime.ready = true;
    return true;
  }


  function pauseClock(runtime, now = 0) {
    if (!runtime || !runtime.ready || runtime.clockPaused) return false;
    runtime.suspendedAt = Math.max(0, finite(now));
    runtime.clockPaused = true;
    return true;
  }

  function resumeClock(runtime, now = 0) {
    if (!runtime) return 0;
    const resumedAt = Math.max(0, finite(now));
    if (runtime.clockPaused) {
      runtime.clockOffset = finite(runtime.clockOffset) + Math.max(0, resumedAt - finite(runtime.suspendedAt));
      runtime.suspendedAt = 0;
      runtime.clockPaused = false;
    }
    return readClock(runtime, resumedAt);
  }

  function readClock(runtime, now = 0) {
    if (!runtime) return Math.max(0, finite(now));
    const timestamp = runtime.clockPaused ? finite(runtime.suspendedAt) : finite(now);
    return Math.max(0, timestamp - finite(runtime.clockOffset));
  }

  function mergeRespawns(savedEnemies, baselineEnemies, defeated = {}, now = Date.now()) {
    const baseline = new Map((Array.isArray(baselineEnemies) ? baselineEnemies : []).map(enemy => [enemy.id, enemy]));
    const restoredIds = new Set();
    const enemies = [];
    const respawned = [];
    for (const enemy of (Array.isArray(savedEnemies) ? savedEnemies : [])) {
      if (!enemy || typeof enemy !== 'object' || typeof enemy.id !== 'string') continue;
      restoredIds.add(enemy.id);
      const expiresAt = Number(defeated?.[enemy.id] || 0);
      const timedOut = expiresAt > 0 && expiresAt <= now;
      const isDead = Boolean(enemy.dead) || Number(enemy.hp) <= 0;
      if (timedOut && isDead && baseline.has(enemy.id)) {
        enemies.push(baseline.get(enemy.id));
        delete defeated[enemy.id];
        respawned.push(enemy.id);
      } else {
        enemies.push(enemy);
      }
    }
    for (const [id, enemy] of baseline) {
      if (!restoredIds.has(id)) {
        enemies.push(enemy);
        respawned.push(id);
      }
    }
    return { enemies, respawned };
  }

  function store(exploration, runtime, mapKey, savedAt = Date.now()) {
    const snapshots = ensureStore(exploration);
    if (!snapshots) return null;
    const snapshot = capture(runtime, mapKey, savedAt);
    if (!snapshot) return null;
    snapshots[mapKey] = snapshot;
    return snapshot;
  }

  function get(exploration, mapKey) {
    const snapshots = ensureStore(exploration);
    return snapshots && snapshots[mapKey] ? snapshots[mapKey] : null;
  }

  return Object.freeze({ SNAPSHOT_VERSION, ensureStore, capture, restore, store, get, isValidSnapshot, pauseClock, resumeClock, readClock, mergeRespawns });
});
