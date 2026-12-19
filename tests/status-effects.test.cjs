'use strict';

// Testes puros do sistema de estados: node tests/status-effects.test.cjs
const assert = require('node:assert/strict');
const Status = require('../status-effects.js');

// Queimadura: duração, intervalo e dano periódico.
const target = { hp: 120, maxHp: 120 };
let result = Status.apply(target, 'burn');
assert.equal(result.applied, true);
assert.equal(result.status.stacks, 1);
assert.equal(result.status.remaining, 6.2);
assert.equal(Status.update(target, 1).ticks.length, 0, 'não deve pulsar antes de 1,1 s');
result = Status.update(target, .1);
assert.equal(result.ticks.length, 1, 'deve pulsar ao completar 1,1 s');
assert.equal(result.ticks[0].id, 'burn');
assert.equal(result.ticks[0].stacks, 1);
const stableArray = target.actionStatuses;
const stableStatus = Status.get(target, 'burn');
Status.normalize(target);
assert.equal(target.actionStatuses, stableArray, 'normalização mantém o mesmo array');
assert.equal(Status.get(target, 'burn'), stableStatus, 'normalização mantém a mesma instância do estado');

// Reaplicar renova duração e acumula até três aplicações sem reiniciar o ritmo.
const burn = Status.get(target, 'burn');
const tickBefore = burn.tickRemaining;
Status.apply(target, 'burn');
assert.equal(burn.stacks, 2);
assert.equal(burn.remaining, 6.2);
assert.ok(burn.tickRemaining <= tickBefore + 1e-9, 'reaplicar não deve atrasar o próximo pulso');
Status.apply(target, 'burn');
Status.apply(target, 'burn');
assert.equal(Status.get(target, 'burn').stacks, 3, 'queimadura deve respeitar o limite de três aplicações');

// Expiração remove o efeito e deixa de gerar pulsos.
const burnResult = Status.update(target, 6.3);
assert.ok(burnResult.expired.includes('burn'));
assert.equal(Status.has(target, 'burn'), false);
assert.equal(Status.update(target, 1).ticks.length, 0);

// Fratura: reaplica duração, não acumula magnitude e informa a redução correta.
const armored = {};
Status.apply(armored, 'fracture');
let fracture = Status.get(armored, 'fracture');
assert.equal(fracture.magnitude, .35);
assert.equal(fracture.stacks, 1);
Status.apply(armored, 'fracture', { duration: 8, magnitude: .25 });
fracture = Status.get(armored, 'fracture');
assert.equal(fracture.remaining, 8);
assert.equal(fracture.magnitude, .35, 'reaplicar não deve enfraquecer o efeito atual');
assert.equal(fracture.stacks, 1);
assert.equal(Status.update(armored, 8).expired.includes('fracture'), true);
assert.equal(Status.has(armored, 'fracture'), false);

// Migração compatível com a estrutura singular das builds anteriores.
const legacy = { actionStatus: { id: 'burn', time: 3.4, nextTick: .4 } };
const migrated = Status.get(legacy, 'burn');
assert.ok(migrated, 'formato singular antigo deve ser migrado');
assert.equal(migrated.remaining, 3.4);
assert.equal(migrated.tickRemaining, .4);
assert.equal(Object.hasOwn(legacy, 'actionStatus'), false);

// Tipos desconhecidos não devem contaminar o estado.
assert.equal(Status.apply({}, 'unknown').applied, false);
const clearTarget = {};
Status.apply(clearTarget, 'burn');
Status.apply(clearTarget, 'fracture');
Status.clear(clearTarget, 'burn');
assert.equal(Status.has(clearTarget, 'burn'), false, 'clear por tipo remove somente o efeito solicitado');
assert.equal(Status.has(clearTarget, 'fracture'), true, 'clear por tipo preserva os outros estados');
Status.clear(clearTarget);
assert.equal(Status.list(clearTarget).length, 0, 'clear geral remove todos os estados');

console.log('PASSOU: queimadura, acúmulo, pulsos, expiração, fratura, limpeza e migração legada.');
