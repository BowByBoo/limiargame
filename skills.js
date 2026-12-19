/*
 * LIMIAR — catálogo único de habilidades
 * Duas classes jogáveis: Magic Tanker e Archer Healer.
 * Q/W/E/R são os quatro espaços de habilidade; Tanker W alterna a Égide de Mana. Sem imagens ou dependências externas.
 */
(function attachLimiarSkills(root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LimiarSkills = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function createLimiarSkills() {
  'use strict';

  const CLASS_ALIASES = Object.freeze({
    warrior: 'magic-tanker',
    mage: 'magic-tanker',
    archer: 'archer-healer'
  });
  const normalizeClassId = classId => CLASS_ALIASES[classId] || (classId === 'magic-tanker' || classId === 'archer-healer' ? classId : 'magic-tanker');
  const freezeSkill = skill => Object.freeze({
    ...skill,
    effects: Object.freeze((skill.effects || []).map(effect => Object.freeze({ ...effect })))
  });

  const definitions = {
    'magic-tanker': [
      freezeSkill({
        id: 'hero_tank_arcane_crush', classId: 'magic-tanker', slot: 1, animationProfile: 'warrior-cleave',
        name: 'Impacto Arcano', hint: 'Golpe mágico pesado que atinge inimigos próximos.',
        description: 'Concentra energia arcana na arma e desfere um golpe amplo contra os inimigos à frente.',
        type: 'Luz', kind: 'melee', cost: 10, cooldown: 4.2, range: 2.35,
        mult: 1.72, power: 38, accuracy: 96, magic: true,
        cleave: Object.freeze({ radius: 2.85, arcCos: 0.12, maxTargets: 5, secondaryMultiplier: 0.76 }),
        legacyNote: 'Golpe arcano em arco que atinge vários inimigos.'
      }),
      freezeSkill({
        id: 'hero_tank_aegis', classId: 'magic-tanker', slot: 2, animationProfile: 'warrior-guard',
        name: 'Égide de Mana', hint: 'Alterna uma postura imóvel que absorve dano usando foco.',
        description: 'Enquanto ativa, todo o dano recebido consome primeiro a mana. O Magic Tanker fica enraizado e não pode se mover até desativar a Égide.',
        type: 'Luz', kind: 'toggle', mode: 'mana-ward', cost: 0, cooldown: 0,
        power: 0, accuracy: 100, magic: true,
        legacyNote: 'Alterna a Égide de Mana: dano recebido consome mana, mas impede movimentação.'
      }),
      freezeSkill({
        id: 'hero_tank_arcane_sustain', classId: 'magic-tanker', slot: 3, animationProfile: 'mage-heal',
        name: 'Sifão Arcano', hint: 'Converte energia arcana em vigor.',
        description: 'Canaliza energia do inimigo e a converte em vigor, restaurando 32% da vida máxima do Magic Tanker.',
        type: 'Luz', kind: 'heal', cost: 34, cooldown: 19,
        ratio: 0.32, power: 0, accuracy: 100, magic: true,
        legacyNote: 'Restaura 32% do vigor máximo.'
      }),
      freezeSkill({
        id: 'hero_tank_gravity_nova', classId: 'magic-tanker', slot: 4, animationProfile: 'mage-nova',
        name: 'Campo de Estase', hint: 'Salta até o ponto escolhido e atordoa inimigos ao redor.',
        description: 'O Magic Tanker salta até o centro indicado e libera um campo gravitacional. Inimigos próximos sofrem dano arcano e ficam atordoados por 1,8 segundo.',
        type: 'Luz', kind: 'aoe', cost: 28, cooldown: 13.5,
        range: 4.8, radius: 2.8, center: 'target', mult: 1.32, power: 36, accuracy: 96, magic: true,
        stunDuration: 1.8, leapToCenter: true, leapDuration: 0.46,
        legacyNote: 'Campo de estase que causa dano e atordoa inimigos na área.'
      })
    ],
    'archer-healer': [
      freezeSkill({
        id: 'hero_archer_quickshot', classId: 'archer-healer', slot: 1, animationProfile: 'archer-shot',
        name: 'Disparo Rápido', hint: 'Flecha precisa de disparo rápido.',
        description: 'Dispara uma flecha veloz contra o alvo selecionado.',
        type: 'Natureza', kind: 'projectile', cost: 0, cooldown: 1.3,
        range: 11, mult: 1.28, power: 24, accuracy: 100, speed: 20,
        projectile: 'arrow', magic: false,
        legacyNote: 'Disparo rápido e certeiro.'
      }),
      freezeSkill({
        id: 'hero_archer_piercing', classId: 'archer-healer', slot: 2, animationProfile: 'archer-piercing',
        name: 'Flecha Perfurante', hint: 'Ignora 55% da mitigação da armadura.',
        description: 'Uma flecha concentrada que atravessa parte da proteção do alvo.',
        type: 'Metal', kind: 'projectile', cost: 16, cooldown: 5.1,
        range: 13, mult: 2, power: 36, accuracy: 95, speed: 24,
        projectile: 'arrow', pierce: 0.55, magic: false,
        legacyNote: 'Ignora 55% da mitigação de armadura.'
      }),
      freezeSkill({
        id: 'hero_archer_volley', classId: 'archer-healer', slot: 3, animationProfile: 'archer-volley',
        name: 'Chuva de Flechas', hint: 'Saraivada numa área ao redor do alvo.',
        description: 'Uma chuva de flechas cai sobre a posição do alvo e atinge os inimigos próximos.',
        type: 'Natureza', kind: 'aoe', cost: 28, cooldown: 9.5,
        range: 12, radius: 4.65, center: 'target', mult: 1.38,
        power: 33, accuracy: 93, magic: false,
        legacyNote: 'Atinge inimigos ao redor do alvo selecionado.'
      }),
      freezeSkill({
        id: 'hero_archer_vital_pulse', classId: 'archer-healer', slot: 4, animationProfile: 'mage-heal',
        name: 'Pulso Restaurador', hint: 'Recupera vigor; cura 15% mais forte nesta classe.',
        description: 'Canaliza energia vital para restaurar o vigor do herói. A aptidão de suporte da classe aumenta a cura recebida desta habilidade.',
        type: 'Natureza', kind: 'heal', cost: 32, cooldown: 18.5,
        ratio: 0.30, power: 0, accuracy: 100, magic: false,
        legacyNote: 'Restaura vigor com a aptidão de suporte da classe.'
      })
    ]
  };

  const BASIC_ATTACKS = Object.freeze({
    'magic-tanker': Object.freeze({ kind: 'melee', animationProfile: 'warrior-basic-fast', range: 1.88 * 0.36 * 1.37, cooldown: 0.2, chainMultipliers: Object.freeze([1.08, 1.17, 1.38]), cleave: Object.freeze({ radius: 2.6 * 0.36 * 1.37, arcCos: 0.2, maxTargets: 4, secondaryMultiplier: 0.72 }), magic: true }),
    'archer-healer': Object.freeze({ kind: 'projectile', animationProfile: 'archer-basic-fast', range: 10.8 * 0.36 * 1.37, cooldown: 0.2, mult: 1.04, speed: 21, projectile: 'arrow', magic: false })
  });

  const CLASSES = Object.freeze(Object.fromEntries(Object.entries(definitions).map(([classId, list]) => [classId, Object.freeze(list)])));
  const BY_ID = new Map(Object.values(definitions).flat().map(skill => [skill.id, skill]));
  const LEGACY_SKILL_IDS = Object.freeze({
    hero_cleave: 'hero_tank_arcane_crush', hero_break: 'hero_tank_arcane_crush',
    hero_guard: 'hero_tank_aegis', hero_earthshatter: 'hero_tank_gravity_nova',
    hero_arcane: 'hero_tank_arcane_crush', hero_flame: 'hero_tank_gravity_nova',
    hero_heal: 'hero_tank_arcane_sustain', hero_nova: 'hero_tank_gravity_nova',
    hero_shot: 'hero_archer_quickshot', hero_pierce: 'hero_archer_piercing',
    hero_volley: 'hero_archer_volley', hero_deadeye: 'hero_archer_volley'
  });

  function forClass(classId) { return CLASSES[normalizeClassId(classId)]; }
  function getById(id) { return BY_ID.get(LEGACY_SKILL_IDS[id] || id) || null; }
  function get(classId, slot) { return forClass(classId).find(skill => skill.slot === Number(slot)) || null; }
  function basicForClass(classId) { return BASIC_ATTACKS[normalizeClassId(classId)]; }
  function requiresTarget(skill) {
    if (!skill) return false;
    return skill.kind === 'melee' || skill.kind === 'projectile' || (skill.kind === 'aoe' && skill.center === 'target');
  }
  function areaCenter(skill, player, target) {
    const point = skill?.center === 'target' && target ? target : player;
    return { x: Number(point?.x) || 0, y: Number(point?.y) || 0 };
  }
  function damageOptions(skill, classId) {
    const normalizedClass = normalizeClassId(classId);
    const hitStopProfile = skill?.kind === 'melee'
      ? (Number(skill?.mult) >= 1.8 ? 'heavy' : 'melee')
      : skill?.kind === 'aoe' ? 'area'
      : skill?.kind === 'projectile' ? (skill?.magic ? 'magic' : 'ranged')
      : 'light';
    return {
      magic: Boolean(skill?.magic),
      pierce: Math.max(0, Math.min(1, Number(skill?.pierce) || 0)),
      guaranteedCrit: Boolean(skill?.guaranteedCrit),
      hitStopProfile,
      effects: (skill?.effects || []).map(effect => ({ ...effect })),
      classId: normalizedClass
    };
  }
  function armorMitigation(pierce, base = 0.27) {
    const penetration = Math.max(0, Math.min(1, Number(pierce) || 0));
    return Math.max(0, Number(base) || 0) * (1 - penetration);
  }
  function meleeProfile(skill) {
    const cleave = skill?.cleave || null;
    return cleave ? { ...cleave } : null;
  }
  function toLegacyMove(skill) {
    if (!skill) return null;
    const effect = skill.kind === 'heal' ? 'heal' : skill.kind === 'guard' ? 'guard' : undefined;
    const status = skill.effects?.[0] ? { id: skill.effects[0].id, name: skill.effects[0].id === 'burn' ? 'Em chamas' : 'Defesa reduzida', chance: skill.effects[0].chance } : undefined;
    return {
      id: skill.id, name: skill.name, type: skill.type, power: skill.power,
      accuracy: skill.accuracy, cost: skill.cost, effect,
      note: skill.legacyNote || skill.description, fx: skill.type?.toLowerCase(),
      pierce: skill.pierce, status
    };
  }

  return Object.freeze({
    classes: CLASSES,
    basics: BASIC_ATTACKS,
    aliases: CLASS_ALIASES,
    normalizeClassId, forClass, getById, get, basicForClass, requiresTarget,
    areaCenter, damageOptions, armorMitigation, meleeProfile, toLegacyMove
  });
});
