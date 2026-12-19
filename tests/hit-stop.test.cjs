'use strict';

const assert = require('node:assert/strict');
const HitStop = require('../hit-stop.js');

const combat = { hitStopRemaining: 0 };
assert.equal(HitStop.durationForHit({ profile: 'light' }), 0.018);
assert.equal(HitStop.durationForHit({ profile: 'ranged' }), 0.024);
assert.equal(HitStop.durationForHit({ profile: 'magic' }), 0.031);
assert.equal(HitStop.durationForHit({ profile: 'area' }), 0.038);
assert.equal(HitStop.durationForHit({ profile: 'melee' }), 0.045);
assert.equal(HitStop.durationForHit({ profile: 'heavy' }), 0.065);
assert.equal(HitStop.durationForHit({ profile: 'melee', critical: true }), 0.059);
assert.ok(Math.abs(HitStop.durationForHit({ profile: 'melee', killed: true, oneShot: true, boss: true }) - 0.081) < 1e-9);
assert.equal(HitStop.durationForHit({ profile: 'heavy', critical: true, killed: true, oneShot: true, boss: true }), HitStop.MAX_SECONDS);
assert.equal(HitStop.durationForHit({ profile: 'magic', dot: true }), 0, 'dano periódico não deve congelar o mundo');
assert.equal(HitStop.durationForHit({ profile: 'magic', hitStop: false }), 0);

// Uma explosão que acerta vários inimigos não multiplica a duração.
const first = HitStop.request(combat, { profile: 'area' });
assert.equal(first.remaining, 0.038);
const second = HitStop.request(combat, { profile: 'melee', critical: true });
assert.ok(Math.abs(second.remaining - 0.059) < 1e-9);
const third = HitStop.request(combat, { profile: 'ranged' });
assert.ok(Math.abs(third.remaining - 0.059) < 1e-9);
assert.equal(combat.hitStopEvents, 3);
assert.ok(Math.abs(HitStop.consume(combat, 0.02) - 0.039) < 1e-9);
assert.equal(HitStop.consume(combat, 0.06), 0, 'consumo não pode ficar negativo');
assert.equal(HitStop.requestedActive(combat), false);

// O relógio de jogo fica congelado junto com o hit-stop.
const Persistence = require('../world-persistence.js');
const runtime = { ready: true, clockOffset: 0, clockPaused: false, suspendedAt: 0, time: 0, hitStopLastAt: 0 };
const clockCombat = { hitStopRemaining: 0 };
HitStop.request(clockCombat, { profile: 'heavy' });
HitStop.beginClockFreeze(clockCombat, runtime, 1000, Persistence);
assert.equal(Persistence.readClock(runtime, 1050), 1000);
assert.equal(HitStop.holdFrame(clockCombat, runtime, 1050, Persistence, false), true);
assert.ok(clockCombat.hitStopRemaining > 0 && clockCombat.hitStopRemaining < 0.02);
assert.equal(Persistence.readClock(runtime, 1060), 1000);
assert.equal(HitStop.holdFrame(clockCombat, runtime, 1070, Persistence, false), true);
assert.equal(clockCombat.hitStopRemaining, 0);
assert.equal(runtime.clockPaused, false);
assert.equal(Persistence.readClock(runtime, 1070), 1000, 'tempo de hit-stop não deve avançar o relógio de jogo');

// Abrir um menu não consome o hit-stop restante.
const overlayRuntime = { ready: true, clockOffset: 0, clockPaused: false, suspendedAt: 0, time: 0, hitStopLastAt: 0 };
const overlayCombat = { hitStopRemaining: 0 };
HitStop.request(overlayCombat, { profile: 'heavy' });
HitStop.beginClockFreeze(overlayCombat, overlayRuntime, 2000, Persistence);
const beforeOverlay = overlayCombat.hitStopRemaining;
HitStop.holdFrame(overlayCombat, overlayRuntime, 2500, Persistence, true);
assert.equal(overlayCombat.hitStopRemaining, beforeOverlay, 'menu deve congelar a duração visual');
HitStop.holdFrame(overlayCombat, overlayRuntime, 2520, Persistence, false);
assert.ok(overlayCombat.hitStopRemaining < beforeOverlay, 'hit-stop retoma quando o menu fecha');

// Snapshots não preservam uma pausa audiovisual que dura apenas alguns frames.
const snapshotRuntime = {
  ready: true, mapKey: 'biome:smoke', time: 450, playerX: 4, playerY: 5,
  actionCombat: { hitStopRemaining: 0.07, hitStopProfile: 'heavy', attackHeld: true },
  enemies: [], particles: [], cameraQuarter: 0
};
const snapshot = Persistence.capture(snapshotRuntime, 'biome:smoke', 9000);
assert.equal(snapshot.actionCombat.hitStopRemaining, 0);
assert.equal(snapshot.actionCombat.hitStopProfile, null);
const restoredRuntime = { actionCombat: {} };
assert.equal(Persistence.restore(restoredRuntime, snapshot, 'biome:smoke', 12000), true);
assert.equal(restoredRuntime.actionCombat.hitStopRemaining, 0);
assert.equal(restoredRuntime.actionCombat.attackHeld, false);

console.log('PASSOU: perfis, intensidade, acúmulo máximo, dano periódico, relógio global e pausa por overlay do hit-stop.');
