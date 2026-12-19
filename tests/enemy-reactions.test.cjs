'use strict';

const assert = require('node:assert/strict');
const Reactions = require('../enemy-reactions.js');

// Classificação: pequenos ataques flincham; críticos/impactos pesados cambaleiam.
const light = { hp: 900, maxHp: 1000, x: 4, y: 3, facingWorldX: 1, facingWorldY: 0 };
assert.equal(Reactions.classify(light, { damage: 35 }), 'light');
assert.equal(Reactions.classify(light, { damage: 140 }), 'heavy');
assert.equal(Reactions.classify(light, { damage: 300 }), 'stagger');
assert.equal(Reactions.classify(light, { damage: 2, dot: true }), 'dot');

// Vetor de reação aponta para longe da origem do golpe.
const applied = Reactions.apply(light, { damage: 160, maxHp: 1000, sourceX: 1, sourceY: 3 });
assert.equal(applied.applied, true);
assert.equal(light.reaction.type, 'heavy');
assert.ok(light.reaction.dirX > .99 && Math.abs(light.reaction.dirY) < .001);
assert.equal(applied.interrupt, true);

// O lockAI termina antes da pose visual, deixando um pequeno follow-through.
const first = Reactions.update(light, .08);
assert.equal(first.active, true);
assert.equal(first.locked, true);
const pose = Reactions.visualPose(light, { x: 1, y: 0 }, { x: 1, y: 0 });
assert.ok(pose.x > 0, 'a criatura deve ceder para longe do impacto');
assert.ok(pose.scaleY < 1, 'o tronco deve comprimir no contato');
const second = Reactions.update(light, .08);
assert.equal(second.active, true);
assert.equal(second.locked, true);
const third = Reactions.update(light, .08);
assert.equal(third.active, true);
assert.equal(third.locked, false);
Reactions.update(light, .08);
assert.equal(light.reaction, null, 'a reação deve expirar');

// Golpes sucessivos não enfraquecem uma reação forte já ativa.
const chain = { hp: 700, maxHp: 1000, x: 2, y: 2, facingWorldX: 1, facingWorldY: 0 };
Reactions.apply(chain, { damage: 310, maxHp: 1000, sourceX: 0, sourceY: 2 });
const firstType = chain.reaction.type;
const repeat = Reactions.apply(chain, { damage: 20, maxHp: 1000, sourceX: 0, sourceY: 2 });
assert.equal(firstType, 'stagger');
assert.equal(repeat.type, 'stagger', 'um flinch pequeno não pode substituir um stagger');

// Regentes resistem à duração e força, mas ainda reagem.
const boss = { hp: 5000, maxHp: 5000, isBoss: true, x: 6, y: 4, facingWorldX: 1, facingWorldY: 0 };
Reactions.apply(boss, { damage: 600, maxHp: 5000, heavy: true, sourceX: 3, sourceY: 4 });
assert.ok(boss.reaction.duration < Reactions.IMPACTS.heavy.duration);
assert.ok(boss.reaction.strength < Reactions.IMPACTS.heavy.strength);
assert.equal(boss.reaction.interrupt, false, 'ataques comuns não devem interromper regentes');

// Dano periódico produz apenas uma contração breve sem travar a IA.
const burn = { hp: 100, maxHp: 100, x: 1, y: 1 };
Reactions.apply(burn, { damage: 3, maxHp: 100, dot: true });
assert.equal(burn.reaction.type, 'dot');
assert.equal(burn.reaction.lockTime, 0);
assert.equal(Reactions.update(burn, .02).locked, false);

// Morte tem animação longa, estilo próprio e atualização determinística.
const brotling = { hp: 0, maxHp: 300, x: 4, y: 4, facingWorldX: 1, facingWorldY: 0 };
assert.equal(Reactions.beginDeath(brotling, { style: 'nature' }), true);
assert.equal(brotling.dead, true);
const deathEarly = Reactions.deathPose(brotling, { x: 1, y: 0 });
assert.ok(deathEarly.scaleY > .9);
assert.equal(Reactions.updateDeath(brotling, .42), true);
const deathMid = Reactions.deathPose(brotling, { x: 1, y: 0 });
assert.ok(deathMid.scaleY < 1 && deathMid.alpha < 1);
let deathActive = true;
for (let i = 0; i < 10; i++) deathActive = Reactions.updateDeath(brotling, .08);
assert.equal(deathActive, false);
assert.equal(brotling.deathTime, 0);
assert.equal(Reactions.beginDeath(brotling), false, 'morte não pode ser reiniciada');

console.log('PASSOU: classificação de impacto, reação direcional, lock de IA, hierarquia, resistência de chefes, dano periódico e animação de morte.');
