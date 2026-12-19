'use strict';

// Testes do ciclo de uso dos consumíveis: node tests/consumables.test.cjs
const assert = require('node:assert/strict');
const Consumables = require('../consumables.js');

function fixture() {
  return {
    combat: { attackHeld: true, autoApproach: { targetId: 'mob-1' }, consumableCooldowns: { potion: 0, ether: 0 } },
    inventory: { potions: 2, ethers: 1 },
    hero: { hp: 40, maxHp: 100, energy: 10, maxEnergy: 80 }
  };
}

// O uso começa sem gastar o item e bloqueia ataques/perseguição automática.
{
  const f = fixture();
  const started = Consumables.begin('potion', f.combat, f.inventory, f.hero, 12);
  assert.equal(started.ok, true);
  assert.equal(f.inventory.potions, 2, 'não consome ao iniciar');
  assert.equal(f.combat.attackHeld, false, 'solta o ataque ao iniciar o uso');
  assert.equal(f.combat.autoApproach, null, 'cancela perseguição automática durante a canalização');
  const progress = Consumables.update(f.combat, f.inventory, f.hero, .4);
  assert.equal(progress.type, 'progress');
  assert.equal(f.inventory.potions, 2);
  assert.equal(f.hero.hp, 40, 'cura somente ao concluir');
}

// Ser atingido interrompe o uso, preserva o item e aplica uma pequena janela de recarga.
{
  const f = fixture();
  Consumables.begin('potion', f.combat, f.inventory, f.hero, 0);
  Consumables.update(f.combat, f.inventory, f.hero, .3);
  const interrupted = Consumables.interrupt(f.combat, 'damage');
  assert.equal(interrupted.type, 'interrupted');
  assert.equal(interrupted.kind, 'potion');
  assert.equal(f.inventory.potions, 2, 'interrupção não gasta a poção');
  assert.equal(f.combat.consumableUse, null);
  assert.ok(Consumables.cooldown(f.combat, 'potion') > 0);
  assert.equal(Consumables.begin('potion', f.combat, f.inventory, f.hero).reason, 'cooldown');
}

// Conclusão aplica exatamente a cura restante, consome uma unidade e ativa cooldown.
{
  const f = fixture();
  Consumables.begin('potion', f.combat, f.inventory, f.hero, 0);
  let completed = null;
  for (let i = 0; i < 20 && !completed; i++) { const event = Consumables.update(f.combat, f.inventory, f.hero, .05); if (event && event.type !== 'progress') completed = event; }
  assert.equal(completed.type, 'complete');
  assert.equal(completed.kind, 'potion');
  assert.equal(completed.restored, 45);
  assert.equal(f.hero.hp, 85);
  assert.equal(f.inventory.potions, 1);
  assert.equal(Consumables.cooldown(f.combat, 'potion'), 8);
  assert.equal(f.combat.consumableUse, null);
}

// Éter restaura foco, possui cooldown separado e não compartilha a recarga da poção.
{
  const f = fixture();
  Consumables.begin('ether', f.combat, f.inventory, f.hero, 0);
  let completed = null;
  for (let i = 0; i < 20 && !completed; i++) { const event = Consumables.update(f.combat, f.inventory, f.hero, .05); if (event && event.type !== 'progress') completed = event; }
  assert.equal(completed.type, 'complete');
  assert.equal(completed.resource, 'energy');
  assert.equal(completed.restored, 36);
  assert.equal(f.hero.energy, 46);
  assert.equal(f.inventory.ethers, 0);
  assert.equal(Consumables.cooldown(f.combat, 'ether'), 6);
  assert.equal(Consumables.cooldown(f.combat, 'potion'), 0);
}

// Recarga diminui pelo delta real e itens vazios/recursos cheios não iniciam animação.
{
  const f = fixture();
  f.inventory.potions = 0;
  assert.equal(Consumables.canStart('potion', f.combat, f.inventory, f.hero).reason, 'empty');
  f.inventory.potions = 1;
  f.hero.hp = f.hero.maxHp;
  assert.equal(Consumables.canStart('potion', f.combat, f.inventory, f.hero).reason, 'full');
  f.hero.hp = 40;
  f.combat.consumableCooldowns.potion = 2;
  Consumables.update(f.combat, f.inventory, f.hero, .25);
  Consumables.update(f.combat, f.inventory, f.hero, .25);
  Consumables.update(f.combat, f.inventory, f.hero, .25);
  assert.ok(Math.abs(Consumables.cooldown(f.combat, 'potion') - 1.25) < 1e-9);
}

// Uma sequência de frames conclui exatamente um uso; nenhuma unidade fica negativa.
{
  const f = fixture();
  f.inventory.potions = 1;
  Consumables.begin('potion', f.combat, f.inventory, f.hero, 0);
  let result = null;
  for (let i = 0; i < 20 && !result; i++) { const event = Consumables.update(f.combat, f.inventory, f.hero, .05); if (event && event.type !== 'progress') result = event; }
  assert.equal(result.type, 'complete');
  assert.equal(f.inventory.potions, 0);
  assert.ok(f.inventory.potions >= 0);
}

console.log('PASSOU: início, canalização, interrupção, cura, foco, cooldowns e inventário de consumíveis.');
