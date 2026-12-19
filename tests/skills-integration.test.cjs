'use strict';

// Integração do catálogo com ficha, HUD e motor de ação.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Skills = require('../skills.js');
const Aiming = require('../aiming.js');
const AttackAnimations = require('../attack-animations.js');
const root = path.join(__dirname, '..');
const game = fs.readFileSync(path.join(root, 'game.js'), 'utf8');
const world = fs.readFileSync(path.join(root, 'world.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

assert.match(html, /skills\.js[\s\S]*game\.js[\s\S]*world\.js/);
assert.match(game, /const SkillCatalog = window\.LimiarSkills/);
assert.match(game, /SkillCatalog\.forClass\(heroClass\(\)\.id\)/);
assert.match(game, /SkillCatalog\.toLegacyMove\(skill\)/);
assert.doesNotMatch(game, /Object\.assign\(MOVES,\s*\{[\s\S]*hero_cleave/);
assert.doesNotMatch(game, /skills:\s*\['hero_/);
assert.match(game, /'magic-tanker':\{id:'magic-tanker'/);
assert.match(game, /'archer-healer':\{id:'archer-healer'/);
assert.doesNotMatch(game, /HERO_CLASSES\.(warrior|archer|mage)/);

assert.match(world, /const SkillCatalog = window\.LimiarSkills/);
assert.match(world, /SkillCatalog\.forClass\(hero\?\.classId\|\|'magic-tanker'\)/);
assert.match(world, /SkillCatalog\.get\(hero\?\.classId,slot\)/);
assert.match(world, /SkillCatalog\.basicForClass\(classId\)/);
assert.match(world, /SkillCatalog\.damageOptions\(skill,hero\.classId\)/);
assert.match(world, /SkillCatalog\.areaCenter\(skill/);
assert.match(world, /SkillCatalog\.meleeProfile\(skill\)/);
assert.match(world, /SkillCatalog\.armorMitigation\(options\.pierce\)/);
assert.match(world, /pendingEffect:\{kind:'heal',ratio:skill\.ratio\*\(hero\.healingBonus\|\|1\)\}/,
  'a especialização de suporte amplia a cura da Archer Healer');
assert.match(world, /hero\.damageReduction/);
assert.match(world, /hero\.critChance/);
assert.doesNotMatch(world, /const ACTION_SKILLS\s*=\s*\{/);

const start = world.indexOf('  function executeActionSkill(slot,target) {');
const end = world.indexOf('\n  function useActionSkill(slot) {', start);
assert.ok(start >= 0 && end > start, 'função executeActionSkill encontrada');
const runtimeSource = world.slice(start, end);

function runSkill(classId, slot, target = null, enemies = []) {
  const records = { damage: [], bursts: [], floats: [], projectiles: [], leaps: [], messages: [], sounds: 0, saved: 0, hud: 0, turned: 0 };
  const hero = { classId, hp: 60, maxHp: 100, energy: 100, atk: 30, level: 10, healingBonus: classId === 'archer-healer' ? 1.15 : 1, damageReduction: classId === 'magic-tanker' ? .12 : 0, critChance: classId === 'archer-healer' ? .16 : .095 };
  const combat = { cooldowns: [0, 0, 0, 0], guardTime: 0, guardReduction: 0, attackAnim: null, projectiles: [], consumableUse: null };
  const context = {
    SkillCatalog: Skills,
    Aiming,
    AttackAnimations,
    createPlayerAttackAnimation: (kind, meta = {}) => AttackAnimations.create(classId, kind, meta),
    state: { hero },
    toggleTankWard: () => { combat.tankWardActive = !combat.tankWardActive; },
    world: { playerX: 4, playerY: 5, time: 1000, facingAngle: 0, targetFacingAngle: 0, actionCombat: combat },
    dist: (x1, y1, x2, y2) => Math.hypot(x1 - x2, y1 - y2),
    showWorldMessage: message => records.messages.push(message),
    formatCombatValue: value => String(Math.round(value)),
    actionFloat: (...args) => records.floats.push(args),
    actionBurst: (...args) => records.bursts.push(args),
    playSound: () => { records.sounds++; },
    turnHeroToward: () => { records.turned++; },
    getMouseAimPoint: range => ({ x: 4 + range, y: 5 }),
    beginArcaneLeap: (point, duration, pendingNova) => { records.leaps.push({ point: { ...point }, duration, pendingNova }); return { ...point }; },
    actionEnemies: () => enemies,
    applyActionDamage: (...args) => records.damage.push(args),
    beginActionProjectile: (target, kind, mult, options = {}) => {
      records.projectiles.push([target, kind, mult, options]);
      const animKind = kind === 'arrow' ? 'ranged' : kind === 'orb' ? 'cast' : 'basic';
      combat.attackAnim = AttackAnimations.create(classId, animKind, { targetId: target.id, pendingProjectile: { targetId: target.id, kind, mult, options: { ...options }, speed: options.speed || 15 } });
    },
    stopHeroMovementForAction: () => { records.stopped = (records.stopped || 0) + 1; },
    updateActionHUD: () => { records.hud++; },
    saveState: () => { records.saved++; },
    Math, Number, Boolean, Array
  };
  vm.createContext(context);
  vm.runInContext(`${runtimeSource}\nthis.executeActionSkill = executeActionSkill;`, context);
  context.executeActionSkill(slot, target);
  return { hero, combat, records };
}

const near = { id: 'enemy-1', x: 5, y: 5, hp: 200, dead: false };
// Magic Tanker Q: golpe mágico corpo a corpo e cleave.
const tankerQ = runSkill('magic-tanker', 1, near);
assert.equal(tankerQ.combat.attackAnim.cleaveRadius, 2.85);
assert.equal(tankerQ.combat.attackAnim.cleaveArcCos, .12);
assert.equal(tankerQ.combat.attackAnim.damageOptions.magic, true);
// Magic Tanker W: alterna a postura imóvel de absorção de dano pela mana.
const tankerW = runSkill('magic-tanker', 2);
assert.equal(Skills.get('magic-tanker', 2).kind, 'toggle');
assert.equal(tankerW.combat.tankWardActive, true, 'W ativa a Égide de Mana');
// Magic Tanker E: Sifão Arcano restaura vigor no marcador de contato.
const tankerE = runSkill('magic-tanker', 3);
assert.equal(tankerE.combat.attackAnim.pendingEffect.kind, 'heal');
assert.equal(tankerE.combat.attackAnim.pendingEffect.ratio, .32);
// Magic Tanker R: Campo de Estase salta ao centro escolhido e aplica stun em área.
const tankerR = runSkill('magic-tanker', 4, { id: null, x: 8, y: 5 });
assert.equal(tankerR.records.damage.length, 0, 'dano em área aguarda o contato da animação');
assert.equal(tankerR.combat.attackAnim, null, 'a explosão só começa após o salto terminar');
assert.equal(tankerR.records.leaps[0].pendingNova.pendingArea.centerX, 8);
assert.equal(tankerR.records.leaps[0].pendingNova.pendingArea.centerY, 5);
assert.equal(tankerR.records.leaps[0].pendingNova.pendingArea.radius, 2.8);
assert.equal(tankerR.records.leaps[0].pendingNova.pendingArea.stunDuration, 1.8);
assert.equal(tankerR.records.leaps[0].duration, .46);
assert.deepEqual(tankerR.records.leaps[0].point, { x: 8, y: 5 });

// Archer Healer Q/W/E/R.
const target = { id: 'target', x: 10, y: 12, hp: 100 };
const archerQ = runSkill('archer-healer', 1, target);
assert.equal(archerQ.combat.attackAnim.pendingProjectile.kind, 'arrow');
const archerW = runSkill('archer-healer', 2, target);
assert.equal(archerW.combat.attackAnim.pendingProjectile.options.pierce, .55);
const archerE = runSkill('archer-healer', 3, target, [{ id: 'one', x: 10.5, y: 12, hp: 100 }]);
assert.equal(archerE.combat.attackAnim.pendingArea.centerX, target.x);
assert.equal(archerE.combat.attackAnim.pendingArea.centerY, target.y);
const archerR = runSkill('archer-healer', 4);
assert.equal(archerR.combat.attackAnim.pendingEffect.kind, 'heal');
assert.ok(Math.abs(archerR.combat.attackAnim.pendingEffect.ratio - .345) < 1e-9,
  'Pulso Restaurador aplica o bônus de suporte de 15%');

console.log('PASSOU: HUD/ficha/motor integrados; Magic Tanker e Archer Healer executam as oito habilidades QWER.');
