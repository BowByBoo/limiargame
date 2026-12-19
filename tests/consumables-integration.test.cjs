'use strict';

// Confere a integração dos consumíveis com o mundo, controles e HUD.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const world = fs.readFileSync(path.join(__dirname, '..', 'world.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');

assert.match(html, /status-effects\.js[\s\S]*consumables\.js[\s\S]*game\.js[\s\S]*world\.js/,
  'consumables.js deve carregar antes de world.js');
assert.match(world, /data-action="use-consumable" data-id="potion"[\s\S]*data-action="use-consumable" data-id="ether"/,
  'HUD deve exibir poção e éter');
assert.match(world, /key==='1'[\s\S]*beginWorldConsumable\('potion'\)[\s\S]*key==='2'[\s\S]*beginWorldConsumable\('ether'\)/,
  '1 e 2 devem ativar os consumíveis');
assert.match(world, /if\(key==='enter'\)[\s\S]*worldInteract/,
  'Enter continua reservado para interação do mundo; E pertence ao conjunto QWER');
assert.match(world, /if\(\['q','w','e','r'\]\.includes\(key\)[\s\S]*useActionSkill\(\(\{q:1,w:2,e:3,r:4\}\)\[key\]\)/,
  'QWER devem ativar as quatro habilidades, inclusive E');
assert.match(world, /Consumables\.begin\(kind,world\.actionCombat,state\.items,state\.hero/,
  'o uso deve começar usando inventário e personagem atuais');
assert.match(world, /const consumableEvent=Consumables\.update\(c,state\.items,state\.hero,step\)/,
  'canalização e recargas devem atualizar no loop do mundo');
assert.match(world, /interruptWorldConsumable\('damage'\)/,
  'receber dano deve interromper o uso');
assert.match(world, /function finishWorldConsumable\(result\)[\s\S]*saveState\(\)/,
  'concluir o uso deve persistir o inventário e os recursos');
assert.match(css, /world-consumable-slot\.is-using[\s\S]*world-consumable-slot\.is-cooling/,
  'os estados de uso e recarga devem ter feedback visual');
assert.match(css, /\.world-consumable-slot[\s\S]*\.world-consumable-slot\.is-using/,
  'os slots devem possuir estilos de uso e recarga');
assert.match(world, /ctx\.arc\(x,y-52\*s,7\*s,-Math\.PI\/2,-Math\.PI\/2\+Math\.PI\*2\*consumableProgress\)/,
  'personagem deve exibir um arco procedural de canalização');

console.log('PASSOU: integração de HUD, teclado, loop em tempo real, interrupção por dano e animação do personagem.');
