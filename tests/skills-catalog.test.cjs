'use strict';

// Fonte de verdade das habilidades: node tests/skills-catalog.test.cjs
const assert = require('node:assert/strict');
const Skills = require('../skills.js');
const Animations = require('../attack-animations.js');

assert.deepEqual(Object.keys(Skills.classes).sort(), ['archer-healer', 'magic-tanker']);
const ids = new Set();
for (const classId of Object.keys(Skills.classes)) {
  const list = Skills.forClass(classId);
  assert.equal(list.length, 4, `${classId} deve possuir quatro habilidades`);
  assert.deepEqual(list.map(skill => skill.slot), [1, 2, 3, 4]);
  for (const skill of list) {
    assert.ok(skill.id && !ids.has(skill.id), `identificador único: ${skill.id}`);
    ids.add(skill.id);
    assert.ok(skill.name.trim() && skill.hint.trim() && skill.description.trim());
    assert.ok(Number.isFinite(skill.cost) && skill.cost >= 0);
    assert.ok(Number.isFinite(skill.cooldown) && skill.cooldown >= 0);
    assert.ok(['melee', 'projectile', 'aoe', 'guard', 'heal', 'toggle'].includes(skill.kind));
    if (Skills.requiresTarget(skill)) assert.ok(skill.range > 0);
    assert.ok(Animations.PROFILES[skill.animationProfile], `${skill.id}: perfil de animação válido`);
  }
  assert.ok(Animations.PROFILES[Skills.basicForClass(classId).animationProfile]);
}
assert.equal(ids.size, 8, 'o catálogo tem oito habilidades, quatro por classe');

// Magic Tanker: tanque mágico com ataque arcano, postura de absorção e controle de grupo.
const arcaneCrush = Skills.get('magic-tanker', 1);
assert.equal(arcaneCrush.kind, 'melee');
assert.equal(arcaneCrush.magic, true);
assert.deepEqual(Skills.meleeProfile(arcaneCrush), {
  radius: 2.85, arcCos: 0.12, maxTargets: 5, secondaryMultiplier: 0.76
});
const aegis = Skills.get('magic-tanker', 2);
assert.equal(aegis.kind, 'toggle');
assert.equal(aegis.mode, 'mana-ward');
assert.equal(aegis.cost, 0);
const siphon = Skills.get('magic-tanker', 3);
assert.equal(siphon.kind, 'heal');
assert.equal(siphon.ratio, 0.32);
assert.equal(siphon.name, 'Sifão Arcano');
const gravityWave = Skills.get('magic-tanker', 4);
assert.equal(gravityWave.kind, 'aoe');
assert.equal(gravityWave.center, 'target');
assert.equal(gravityWave.range, 4.8, 'Campo de Estase tem alcance reduzido');
assert.equal(gravityWave.radius, 2.8);
assert.equal(gravityWave.stunDuration, 1.8);
assert.equal(gravityWave.leapToCenter, true);
assert.equal(gravityWave.leapDuration, 0.46);
assert.deepEqual(Skills.areaCenter(gravityWave, { x: 2, y: 3 }, { x: 6, y: 7 }), { x: 6, y: 7 });

// Archer Healer: DPS à distância com perfuração, saraivada e ferramenta de suporte.
const quickshot = Skills.get('archer-healer', 1);
assert.equal(quickshot.kind, 'projectile');
assert.equal(quickshot.projectile, 'arrow');
const piercing = Skills.get('archer-healer', 2);
assert.equal(piercing.pierce, 0.55);
assert.ok(Math.abs(Skills.armorMitigation(piercing.pierce) - 0.1215) < 1e-9);
const volley = Skills.get('archer-healer', 3);
assert.equal(volley.kind, 'aoe');
assert.equal(volley.center, 'target');
assert.deepEqual(Skills.areaCenter(volley, { x: 1, y: 2 }, { x: 8, y: 9 }), { x: 8, y: 9 });
const restorativePulse = Skills.get('archer-healer', 4);
assert.equal(restorativePulse.kind, 'heal');
assert.equal(restorativePulse.ratio, 0.30);

// Ataques básicos e retrocompatibilidade dos salvamentos anteriores.
assert.equal(Skills.basicForClass('magic-tanker').kind, 'melee');
assert.equal(Skills.basicForClass('magic-tanker').chainMultipliers.length, 3);
assert.equal(Skills.basicForClass('archer-healer').projectile, 'arrow');
assert.equal(Skills.basicForClass('magic-tanker').cooldown, 0.2);
assert.equal(Skills.basicForClass('archer-healer').cooldown, 0.2);
assert.ok(Animations.PROFILES['warrior-basic-fast'].duration <= 0.2);
assert.ok(Animations.PROFILES['warrior-basic-fast'].contactAt < 0.1);
assert.ok(Animations.PROFILES['archer-basic-fast'].duration <= 0.2);
assert.ok(Animations.PROFILES['archer-basic-fast'].releaseAt < 0.1);
assert.equal(Skills.normalizeClassId('warrior'), 'magic-tanker');
assert.equal(Skills.normalizeClassId('mage'), 'magic-tanker');
assert.equal(Skills.normalizeClassId('archer'), 'archer-healer');
assert.deepEqual(Skills.toLegacyMove(siphon).id, siphon.id);

for (const classId of Object.keys(Skills.classes)) {
  for (const skill of Skills.forClass(classId)) {
    const legacy = Skills.toLegacyMove(skill);
    assert.equal(legacy.id, skill.id);
    assert.equal(legacy.name, skill.name);
    assert.equal(legacy.cost, skill.cost);
    assert.equal(legacy.power, skill.power);
  }
}

console.log('PASSOU: duas classes, oito habilidades QWER, ataques básicos, animações e migração de classes antigas.');
