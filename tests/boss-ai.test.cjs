'use strict';

// Teste de regressão sem dependências externas.
// Executar da pasta raiz do projeto: node tests/boss-ai.test.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require('node:path').join(__dirname, '..', 'world.js'), 'utf8');
const start = source.indexOf('  function updateGenericEnemy(enemy,step,distanceToPlayer) {');
const end = source.indexOf('\n  function resolveBossActionOverride()', start);
assert.notEqual(start, -1, 'updateGenericEnemy deve existir');
assert.notEqual(end, -1, 'limite de updateGenericEnemy deve existir');
assert.match(source, /isBoss:true[\s\S]{0,400}packIndex:0/, 'regente novo deve receber packIndex solo');
const functionSource = source.slice(start, end).trim();

let hits = 0;
let encounters = 0;
const boss = {
  id: 'boss-regression', speciesId: 'test-regent', x: 4, y: 4,
  homeX: 4, homeY: 4, level: 12, hp: 500, maxHp: 500,
  atk: 30, def: 12, isBoss: true, alert: true, moving: false,
  phase: 0, walkPhase: 0, attackState: 'idle', attackTimer: Number.NaN, attackCooldown: Number.NaN,
  speed: 0.42
  // Intencionalmente sem packIndex: reproduz o defeito da Build 8.1.
};
const world = { time: 0, playerX: 5, playerY: 4, enemies: [boss] };
const context = {
  world,
  Math,
  Number,
  dist: (x1, y1, x2, y2) => Math.hypot(x1 - x2, y1 - y2),
  beginWorldEncounter: () => { encounters++; },
  turnBrotlingToward: () => {},
  damageHeroFromEnemy: () => { hits++; },
  getEnemyEngagementSlot: () => ({ x: world.playerX, y: world.playerY }),
  canEnemyStand: () => false
};
vm.createContext(context);
vm.runInContext(`${functionSource}\nthis.updateGenericEnemy = updateGenericEnemy;`, context);

// O primeiro frame deve normalizar o índice ausente sem produzir NaN.
context.updateGenericEnemy(boss, 0.04, 1);
assert.equal(boss.packIndex, 0, 'inimigo sem packIndex recebe índice seguro');
assert.ok(Number.isFinite(boss.attackTimer), 'timer herdado NaN deve ser normalizado');
assert.equal(boss.attackState, 'windup', 'regente próximo inicia preparação do ataque');
assert.ok(Number.isFinite(boss.attackTimer), 'temporizador de preparação deve ser finito');
assert.ok(Number.isFinite(boss.attackCooldown), 'recarga deve ser finita');

// Avança tempo de jogo. O ataque precisa sair do windup e causar dano.
for (let frame = 0; frame < 18; frame++) {
  world.time += 40;
  context.updateGenericEnemy(boss, 0.04, 1);
}
assert.equal(hits, 1, 'regente deve executar o primeiro ataque');
assert.equal(boss.attackState, 'recover', 'após atacar, regente entra em recuperação');
assert.ok(Number.isFinite(boss.attackTimer), 'temporizador de recuperação deve ser finito');
assert.ok(Number.isFinite(boss.attackCooldown), 'recarga após ataque deve ser finita');

// Continua o combate para provar que o ciclo pode repetir.
for (let frame = 0; frame < 75; frame++) {
  world.time += 40;
  context.updateGenericEnemy(boss, 0.04, 1);
}
assert.ok(hits >= 2, 'regente deve conseguir repetir ataques após a recarga');
assert.ok(encounters > 0, 'regente deve ativar o encontro');

console.log('PASSOU: IA do regente executa e repete ataques sem packIndex.');
