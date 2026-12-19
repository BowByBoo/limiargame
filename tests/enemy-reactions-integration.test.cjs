'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const world = fs.readFileSync(path.join(root, 'world.js'), 'utf8');
const persistence = fs.readFileSync(path.join(root, 'world-persistence.js'), 'utf8');
const api = require('../enemy-reactions.js');

assert.match(html, /hit-stop\.js[\s\S]*enemy-reactions\.js[\s\S]*game\.js[\s\S]*world\.js/, 'módulo de reação deve carregar antes do mundo');
assert.match(world, /const EnemyReactions = window\.LimiarEnemyReactions/);
assert.match(world, /EnemyReactions\.apply\(target,/,'dano direto deve disparar reação física');
assert.match(world, /EnemyReactions\.apply\(enemy,\{damage:[\s\S]*dot:true/,'dano periódico deve produzir apenas reação leve');
assert.match(world, /EnemyReactions\.beginDeath\(enemy,/,'derrota deve iniciar animação dedicada');
assert.match(world, /EnemyReactions\.updateDeath\(e,step\)/,'o loop atualiza a animação de morte');
assert.match(world, /EnemyReactions\.update\(e,step\)/,'o loop atualiza o tempo da reação');
assert.match(world, /reactionState\.locked/,'reação com lock deve pausar a IA inimiga');
assert.match(world, /EnemyReactions\.visualPose\(enemy/,'rig visual consome a pose da reação');
assert.match(world, /const reactionResult=EnemyReactions\.apply\(target/,'o dano direto classifica e aplica reação');
assert.doesNotMatch(world, /setBrotlingState\(target,'hit'/,'o estado legado de hit não pode sobrescrever a reação unificada');
const brotlingStart = world.indexOf('  function drawBrotling(enemy) {');
const brotlingEnd = world.indexOf('  function drawDistantEnemy', brotlingStart);
assert.match(world.slice(brotlingStart,brotlingEnd), /ctx\.translate\(visualPose\.x\*s,visualPose\.y\*s\)/,'o rig do Brotling aplica recuo e inclinação sem deslocar a colisão');
const genericStart = world.indexOf('  function drawEnemy(enemy) {');
const genericEnd = world.indexOf('  function drawPropsAndActors()', genericStart);
assert.match(world.slice(genericStart,genericEnd), /ctx\.translate\(localPoseX,localPoseY\)/,'os demais rigs aplicam a reação no seu eixo de orientação');
assert.match(persistence, /clone\(Array\.isArray\(runtime\.enemies\) \? runtime\.enemies\.slice\(-MAX_ENEMIES\) : \[\], \[\]\)/,'snapshot conserva estado completo dos inimigos');

// Testa que as funções de estado preservam os dados da reação no snapshot.
const runtime = {
  ready: true, mapKey: 'biome:reaction-test', time: 20, playerX: 5, playerY: 6,
  enemies: [{ id:'r1', x:4, y:4, hp:80, maxHp:100, reaction:{ type:'heavy', elapsed:.04, duration:.31, lockTime:.19, dirX:1, dirY:0 } }],
  particles: [], actionCombat: {}, cameraQuarter: 0
};
const Persistence = require('../world-persistence.js');
const snapshot = Persistence.capture(runtime, runtime.mapKey, 1000);
assert.equal(snapshot.enemies[0].reaction.type, 'heavy');
const restored = { enemies: [], actionCombat: {} };
assert.equal(Persistence.restore(restored, snapshot, runtime.mapKey, 1100), true);
assert.equal(restored.enemies[0].reaction.elapsed, .04);
assert.equal(restored.enemies[0].reaction.dirX, 1);

console.log('PASSOU: carregamento, integração com dano/IA/desenho/morte e persistência das reações.');
