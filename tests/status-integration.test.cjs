'use strict';

// Testes de integração do sistema de estado no combate em tempo real.
// Executar: node tests/status-integration.test.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Status = require('../status-effects.js');
const SkillCatalog = require('../skills.js');
const HitStop = require('../hit-stop.js');
const EnemyReactions = require('../enemy-reactions.js');
const WorldPersistence = require('../world-persistence.js');
const source = fs.readFileSync(path.join(__dirname, '..', 'world.js'), 'utf8');

assert.match(source, /if\(target\.hp>0&&options\.fracture\)applyActionStatus\(target,'fracture'\)/,
  'Ruptura de Guarda deve aplicar quebra de armadura');
assert.match(source, /if\(target\.hp>0&&options\.burn\)applyActionStatus\(target,'burn'\)/,
  'Chama Astral deve aplicar queimadura');
assert.match(source, /updateEnemyActionStatuses\(e,step\)/,
  'o loop do mundo deve atualizar estados continuamente');
assert.match(source, /effectiveDefense=.*fracture/,
  'a defesa reduzida deve participar do cálculo de dano');
assert.match(source, /drawEnemyStatusMarks\(enemy\)/,
  'os estados devem possuir indicadores visuais procedurais');
assert.doesNotMatch(source, /target\.actionStatus\s*=/,
  'o motor atual não deve voltar a gravar o formato singular legado');
assert.match(fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'),
  /status-effects\.js[\s\S]*game\.js[\s\S]*world\.js/,
  'o módulo deve carregar antes do mundo');

// Executa as funções reais do motor com dependências do Canvas substituídas.
const start = source.indexOf('  function applyActionStatus(target, id, options = {}) {');
const end = source.indexOf('  function defeatActionEnemy(enemy,finishMeta={}) {', start);
assert.notEqual(start, -1);
assert.notEqual(end, -1);
const functionsSource = source.slice(start, end);
const math = Object.create(Math);
math.random = () => .99; // sem crítico e variância determinística
const floats = [];
let bursts = 0;
let defeated = 0;
const drawCalls = [];
const fakeCanvasContext = new Proxy({}, { get(target, key) { if (key in target) return target[key]; return (...args) => { drawCalls.push(String(key)); }; }, set(target, key, value) { target[key] = value; return true; } });
const world = { time: 1000, cameraScale: 1, ctx: fakeCanvasContext, ready: true, clockOffset: 0, clockPaused: false, suspendedAt: 0, hitStopLastAt: 0, actionCombat: { damageTotal: 0, damageRecent: [], floaters: [], hitStopRemaining: 0 } };
const state = { hero: { atk: 20, level: 1, classId: 'mage' } };
const context = {
  Math: math, Number, StatusEffects: Status, SkillCatalog, HitStop, WorldPersistence, EnemyReactions, world, state,
  performance: { now: () => 1000 },
  tileToScreen: (x, y) => ({ x: x * 24, y: y * 18 }),
  actionFloat: (...args) => floats.push(args), actionBurst: () => { bursts++; },
  formatCombatValue: value => String(Math.round(value)),
  beginWorldEncounter: () => {}, setBrotlingState: () => {},
  defeatActionEnemy: () => { defeated++; }, updateActionHUD: () => {}
};
vm.createContext(context);
vm.runInContext(`${functionsSource}\nthis.applyActionStatus=applyActionStatus; this.applyActionDamage=applyActionDamage; this.updateEnemyActionStatuses=updateEnemyActionStatuses; this.drawEnemyStatusMarks=drawEnemyStatusMarks;`, context);

// Fratura precisa aumentar dano posterior ao reduzir a defesa efetiva.
const armored = { id: 'armored', speciesId: 'test', x: 2, y: 2, hp: 500, maxHp: 500, atk: 8, def: 30, level: 4 };
context.applyActionDamage(armored, 1, { fracture: true });
const afterFirstHit = armored.hp;
assert.ok(Status.has(armored, 'fracture'), 'o golpe deve aplicar fratura');
context.applyActionDamage(armored, 1, {});
const fracturedDamage = afterFirstHit - armored.hp;
const comparison = { ...armored, hp: 500, maxHp: 500, actionStatuses: [] };
context.applyActionDamage(comparison, 1, {});
const normalDamage = 500 - comparison.hp;
assert.ok(fracturedDamage > normalDamage, 'alvo fraturado deve receber mais dano subsequente');

// Regentes resistem parcialmente à quebra de armadura, mas não são imunes.
const boss = { id: 'boss', speciesId: 'test', x: 6, y: 3, hp: 1200, maxHp: 1200, def: 80, isBoss: true };
context.applyActionStatus(boss, 'fracture');
assert.equal(Status.get(boss, 'fracture').magnitude, .24, 'regente recebe fratura reduzida a 24%');

// Queimadura precisa causar dano periódico no mapa e registrar o dano no DPS.
const burning = { id: 'burning', speciesId: 'test', x: 4, y: 3, hp: 300, maxHp: 300, atk: 8, def: 8, level: 4 };
context.applyActionDamage(burning, 1, { burn: true });
assert.ok(Status.has(burning, 'burn'), 'projétil com burn deve aplicar queimadura');
const beforeTick = burning.hp;
context.world.time += 1100;
context.updateEnemyActionStatuses(burning, 1.1);
assert.ok(burning.hp < beforeTick, 'queimadura deve reduzir HP sem novo ataque direto');
assert.ok(context.world.actionCombat.damageTotal > 0, 'dano periódico entra no medidor do confronto');
assert.ok(floats.some(entry => entry[3] === '#ffad62'), 'dano periódico gera número de dano próprio');
assert.ok(bursts > 0, 'efeitos geram partículas procedurais');

// O ícone de queimadura/fratura precisa ser desenhado sem imagens, usando Canvas.
Status.apply(burning, 'fracture');
context.drawEnemyStatusMarks(burning);
assert.ok(drawCalls.includes('bezierCurveTo'), 'marcador de queimadura usa geometria Canvas');
assert.ok(drawCalls.includes('lineTo'), 'marcador de armadura partida usa traços Canvas');

// Regentes resistem à queimadura, mas continuam recebendo dano periódico.
const normalBurn = { id: 'normal-burn', hp: 1000, maxHp: 1000, isBoss: false };
const bossBurn = { id: 'boss-burn', hp: 1000, maxHp: 1000, isBoss: true };
Status.apply(normalBurn, 'burn', { tickDelay: .02 });
Status.apply(bossBurn, 'burn', { tickDelay: .02 });
const normalBefore = normalBurn.hp, bossBefore = bossBurn.hp;
context.world.time += 40;
context.updateEnemyActionStatuses(normalBurn, .04);
context.updateEnemyActionStatuses(bossBurn, .04);
assert.ok(normalBefore - normalBurn.hp > bossBefore - bossBurn.hp, 'regentes devem receber menos dano de queimadura');
assert.ok(bossBefore > bossBurn.hp, 'regentes não são imunes à queimadura');

// O tick fatal deve usar o fluxo normal de recompensa/derrota apenas uma vez.
const doomed = { id: 'doomed', speciesId: 'test', x: 5, y: 3, hp: 1, maxHp: 300, atk: 8, def: 8, level: 4 };
Status.apply(doomed, 'burn', { tickDelay: .02 });
context.world.time += 30;
context.updateEnemyActionStatuses(doomed, .04);
assert.equal(doomed.hp, 0);
assert.equal(defeated, 1, 'morte por queimadura deve acionar derrota uma vez');

console.log('PASSOU: integração de fratura, queimadura, dano periódico, DPS e morte por estado.');
