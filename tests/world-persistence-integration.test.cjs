'use strict';

// Confere a ligação do snapshot persistente ao ciclo de renderização do mundo.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const world = fs.readFileSync(path.join(root, 'world.js'), 'utf8');
const game = fs.readFileSync(path.join(root, 'game.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

assert.match(html, /world-persistence\.js[\s\S]*game\.js[\s\S]*world\.js/,
  'módulo de persistência deve carregar antes do motor do mundo');
assert.match(game, /limiar-rpg-save-v7/,
  'nova versão deve migrar e salvar sob uma chave nova');
assert.match(game, /limiar-rpg-save-v6/,
  'a chave da build anterior deve continuar sendo lida como legado');
assert.match(world, /WorldPersistence\.store\(state\.exploration, world, key\)/,
  'salvar posição deve capturar o estado completo do runtime');
assert.match(world, /WorldPersistence\.restore\(world, snapshot, mapKey, performance\.now\(\)\)/,
  'construção de mapa deve restaurar snapshot correspondente');
assert.match(world, /const generatedBaseline = world\.enemies\.slice\(\);[\s\S]*restoreWorldSnapshot\(world\.mapKey, generatedBaseline\)/,
  'restauração deve preservar baseline para respawn expirado');
assert.match(world, /if \(world\.ready && state\.started && \(!wantsWorld \|\| world\.mapKey !== requestedKey\)\) saveWorldPosition\(\)/,
  'renderizar menus ou trocar mapas deve salvar o mundo anterior');
assert.match(world, /if \(!resumeSameMap\) buildWorld\(\);[\s\S]*else \{[\s\S]*updateWorldAmbient\(\)/,
  'retornar ao mesmo mapa não pode recriar inimigos nem reiniciar combate');
assert.doesNotMatch(world, /world\.ready = false;\s*worldKeys\.clear\(\);world\.actionCombat\.attackHeld=false;/,
  'desacoplar Canvas não pode invalidar runtime do mundo');
assert.match(world, /WorldPersistence\.pauseClock\(world, performance\.now\(\)\)/,
  'relógio de simulação deve congelar quando o mundo sai da tela');
assert.match(world, /WorldPersistence\.resumeClock\(world, now\)/,
  'relógio deve compensar o tempo passado em menus');
assert.match(world, /world\.time=WorldPersistence\.readClock\(world,now\)/,
  'relógio do mundo deve usar tempo de simulação pausável');
assert.match(world, /WorldPersistence\.mergeRespawns\(world\.enemies, generatedBaseline \|\| \[\], defeated, Date\.now\(\)\)/,
  'inimigos vivos devem ser preservados e inimigos mortos podem reaparecer após o prazo');
assert.match(world, /saveWorldPosition\(\);updateActionHUD\(\)/,
  'eventos críticos do jogador devem persistir snapshot junto dos recursos');
assert.match(world, /const chestAlreadyOpened = state\.worldProgress\.openedChests\.includes\(m\.key\)/,
  'estado visual de baús abertos deve ser reconstruído após reload');
assert.match(world, /obj\.kind==='chest'\|\|obj\.kind==='chestOpen'/,
  'baús abertos devem possuir representação visual própria depois da reconstrução');
assert.match(world, /chestTarget\.hint='VAZIO'/,
  'abrir baú deve atualizar imediatamente a indicação de interação');
assert.match(world, /const overlayOpen=Boolean\(\$\('#overlay-root'\)\?\.innerHTML\?\.trim\(\)\)/,
  'modais devem suspender o mundo sem avançar IA e animações');
assert.match(world, /if\(overlayOpen\)\{[\s\S]*?requestAnimationFrame\(worldFrame\);\s*return;/,
  'o Canvas deve manter o último frame sem executar a simulação atrás do modal');
assert.match(world, /\|\|\$\('#overlay-root'\)\?\.innerHTML\?\.trim\(\)\)return;/,
  'atalhos do mundo devem ser bloqueados enquanto um modal estiver aberto');

console.log('PASSOU: scripts, versão de save, renderização, pausa, restauração de mapas e persistência de eventos críticos.');
