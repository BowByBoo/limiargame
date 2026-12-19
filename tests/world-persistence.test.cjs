'use strict';

// Testes da camada serializável de persistência do mundo vivo.
const assert = require('node:assert/strict');
const Persistence = require('../world-persistence.js');

function makeRuntime() {
  return {
    ready: true, mapKey: 'biome:bosque', time: 123456,
    playerX: 11.25, playerY: 8.75, targetX: 11.25, targetY: 8.75,
    facing: 'up-right', facingAngle: -.7, targetFacingAngle: -.7,
    facingWorldX: .7, facingWorldY: -.7, walk: 18.4, moving: false,
    dash: 0, dashDX: 0, dashDY: 0, dashCooldown: .42,
    cameraQuarter: 2, cameraRotation: Math.PI, cameraTargetRotation: Math.PI,
    cameraX: 280, cameraY: 170, cameraScale: .94,
    enemies: [{
      id: 'brotling-01', speciesId: 'brotling', x: 13, y: 9, hp: 72, maxHp: 100,
      alert: true, attackState: 'windup', attackTimer: .21, attackCooldown: .8,
      actionStatuses: [{ id: 'burn', remaining: 3.1, tickRemaining: .4, stacks: 2, magnitude: 1, ticks: 3 }],
      brotlingAI: { state: 'windup', timer: .21, elapsed: .33, path: [{ x: 12, y: 9 }] }
    }],
    particles: [{ x: 3, y: 4, vx: 1, vy: -2, life: .3, size: 2 }],
    actionCombat: {
      active: true, targetId: 'brotling-01', attackHeld: true,
      basicCooldown: .18, cooldowns: [0, 2.4, 0, 8.1], guardTime: 1.2, dodgeTime: .1,
      autoApproach: { targetId: 'brotling-01', skill: 2 }, approachPath: [{ x: 12, y: 9 }], pathTargetId: 'brotling-01',
      projectiles: [{ targetId: 'brotling-01', x: 12, y: 9, speed: 16, life: 1.4, options: { burn: true } }],
      pendingHits: [{ targetId: 'brotling-01', damage: 18, in: .08 }],
      floaters: [{ text: '48', x: 13, y: 9, life: .6, max: 1, color: '#fff' }],
      consumableUse: { kind: 'potion', elapsed: .3, duration: .82, progress: .36 },
      consumableCooldowns: { potion: 0, ether: 2.5 }, damageTotal: 184, damageRecent: [{ amount: 18, at: 123400 }],
      lastDamageAt: 123400, combo: 3, comboTime: 2.1, rewardBucket: { xp: 18, gold: 9, x: 13, y: 9, count: 1, startedAt: 123400, flushAt: 123650 }
    }
  };
}

const runtime = makeRuntime();
const snapshot = Persistence.capture(runtime, runtime.mapKey, 1700000000000);
assert.ok(snapshot, 'captura deve produzir snapshot para mapa ativo');
assert.equal(snapshot.schema, Persistence.SNAPSHOT_VERSION);
assert.equal(snapshot.mapKey, 'biome:bosque');
assert.equal(snapshot.player.x, 11.25);
assert.equal(snapshot.camera.quarter, 2);
assert.equal(snapshot.enemies[0].brotlingAI.state, 'windup');
assert.equal(snapshot.enemies[0].actionStatuses[0].stacks, 2);
assert.equal(snapshot.actionCombat.attackHeld, false, 'entrada pressionada não pode persistir após sair do mapa');
assert.equal(snapshot.actionCombat.projectiles.length, 1);
assert.equal(snapshot.actionCombat.consumableUse.elapsed, .3);

const exploration = { positions: {}, defeated: {}, snapshots: {} };
Persistence.store(exploration, runtime, runtime.mapKey, 1700000000000);
const otherSnapshot = { schema: 1, mapKey: 'castle', marker: 'preserve' };
exploration.snapshots.castle = otherSnapshot;
assert.equal(Persistence.get(exploration, 'biome:bosque').mapKey, 'biome:bosque');
assert.equal(Persistence.get(exploration, 'castle'), otherSnapshot, 'salvar mapa não pode apagar snapshots de outros mapas');

const restored = makeRuntime();
restored.playerX = 1; restored.enemies = []; restored.actionCombat.targetId = null;
const now = 90000;
assert.equal(Persistence.restore(restored, snapshot, 'biome:bosque', now), true);
assert.equal(restored.playerX, 11.25);
assert.equal(restored.playerY, 8.75);
assert.equal(restored.cameraQuarter, 2);
assert.equal(restored.enemies.length, 1);
assert.equal(restored.enemies[0].hp, 72);
assert.equal(restored.enemies[0].brotlingAI.timer, .21);
assert.equal(restored.enemies[0].actionStatuses[0].remaining, 3.1);
assert.equal(restored.actionCombat.attackHeld, false);
assert.equal(restored.actionCombat.cooldowns[3], 8.1);
assert.equal(restored.actionCombat.projectiles[0].options.burn, true);
assert.equal(restored.actionCombat.consumableUse.elapsed, .3);
assert.equal(restored.clockOffset, now - snapshot.gameTime, 'relógio precisa retomar sem avançar durante pausa/reload');

assert.equal(Persistence.restore(restored, snapshot, 'biome:mina', now), false, 'snapshot de outro mapa não pode ser aplicado');
assert.equal(Persistence.restore(restored, { ...snapshot, player: { x: 'bad', y: 2 } }, 'biome:bosque', now), false,
  'snapshot corrompido deve ser rejeitado com segurança');
const beforeInvalidRestore = { x: restored.playerX, enemyHp: restored.enemies[0].hp };
assert.equal(Persistence.restore(restored, { ...snapshot, actionCombat: null }, 'biome:bosque', now), false,
  'snapshot sem combate não pode ser aplicado parcialmente');
assert.equal(restored.playerX, beforeInvalidRestore.x, 'restauração inválida não pode alterar posição do jogador');
assert.equal(restored.enemies[0].hp, beforeInvalidRestore.enemyHp, 'restauração inválida não pode alterar inimigos');

// O relógio de simulação congela em menus e retoma sem consumir cooldowns.
const clock = { ready: true, time: 5000, clockOffset: 1000, suspendedAt: 0 };
assert.equal(Persistence.readClock(clock, 6000), 5000);
assert.equal(Persistence.pauseClock(clock, 6000), true);
assert.equal(Persistence.readClock(clock, 9000), 5000, 'o relógio deve permanecer congelado durante toda a pausa');
assert.equal(Persistence.resumeClock(clock, 9000), 5000, 'retomar precisa preservar o tempo congelado');
assert.equal(Persistence.readClock(clock, 10000), 6000, 'depois de retomar o relógio volta a avançar');

// Respawn deve substituir somente inimigos mortos cujo prazo venceu.
const baselineA = { id: 'enemy-a', hp: 100, maxHp: 100, x: 2, y: 2 };
const baselineB = { id: 'enemy-b', hp: 120, maxHp: 120, x: 3, y: 3 };
const savedA = { id: 'enemy-a', hp: 0, maxHp: 100, dead: true, x: 2.4, y: 2.4 };
const savedB = { id: 'enemy-b', hp: 43, maxHp: 120, dead: false, x: 4.1, y: 3.6 };
const defeated = { 'enemy-a': 1000 };
const merged = Persistence.mergeRespawns([savedA, savedB], [baselineA, baselineB], defeated, 1500);
assert.equal(merged.enemies.find(enemy => enemy.id === 'enemy-a').hp, 100, 'inimigo morto com prazo vencido deve reaparecer');
assert.equal(merged.enemies.find(enemy => enemy.id === 'enemy-b').hp, 43, 'vida do inimigo vivo deve ser preservada');
assert.deepEqual(merged.respawned, ['enemy-a']);
assert.equal(defeated['enemy-a'], undefined, 'marcador de respawn concluído deve ser limpo');

// A captura deve limitar arrays transitórios para proteger o armazenamento.
const overloaded = makeRuntime();
overloaded.actionCombat.floaters = Array.from({ length: 500 }, (_, i) => ({ text: String(i), life: 1 }));
overloaded.actionCombat.projectiles = Array.from({ length: 220 }, (_, i) => ({ id: i }));
const bounded = Persistence.capture(overloaded, overloaded.mapKey);
assert.equal(bounded.actionCombat.floaters.length, 360);
assert.equal(bounded.actionCombat.projectiles.length, 160);

console.log('PASSOU: snapshots por mapa, personagem, câmera, hordas, IA, estados, projéteis, cooldowns, consumíveis e validação de dados.');
