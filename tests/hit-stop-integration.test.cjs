'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const world = fs.readFileSync(path.join(root, 'world.js'), 'utf8');
const persistence = fs.readFileSync(path.join(root, 'world-persistence.js'), 'utf8');
const skills = fs.readFileSync(path.join(root, 'skills.js'), 'utf8');
const SkillCatalog = require('../skills.js');

assert.match(html, /skills\.js[\s\S]*hit-stop\.js[\s\S]*game\.js[\s\S]*world\.js/, 'módulo hit-stop carrega antes do motor do mundo');
assert.match(world, /const HitStop = window\.LimiarHitStop/);
assert.match(world, /HitStop\.request\(combat,meta\)/, 'contato de dano solicita hit-stop');
assert.match(world, /HitStop\.beginClockFreeze\(combat,world,performance\.now\(\),WorldPersistence\)/, 'hit-stop congela o relógio do mundo');
assert.match(world, /HitStop\.holdFrame\(world\.actionCombat,world,now,WorldPersistence,false\)[\s\S]*?updateWorld\(movementDt,\{locomotionOnly:true\}\)/, 'loop mantém a locomoção do herói enquanto o combate fica em hit-stop');
assert.match(world, /HitStop\.requestedActive\(world\.actionCombat\)/, 'a IA restante do frame é interrompida após contato');
assert.match(world, /profile:enemy\.isBoss\?'heavy':'incoming'/, 'dano recebido também tem resposta de impacto');
assert.match(persistence, /combat\.hitStopRemaining = 0/, 'snapshot não restaura janela audiovisual temporária');
assert.match(skills, /hitStopProfile/, 'perfil de impacto vem do catálogo de habilidades');
assert.equal(SkillCatalog.damageOptions(SkillCatalog.get('magic-tanker', 1), 'magic-tanker').hitStopProfile, 'melee');
assert.equal(SkillCatalog.damageOptions(SkillCatalog.get('archer-healer', 1), 'archer-healer').hitStopProfile, 'ranged');
assert.equal(SkillCatalog.damageOptions(SkillCatalog.get('magic-tanker', 3), 'magic-tanker').hitStopProfile, 'light');
assert.equal(SkillCatalog.damageOptions(SkillCatalog.get('magic-tanker', 4), 'magic-tanker').hitStopProfile, 'area');
assert.equal(SkillCatalog.damageOptions(SkillCatalog.get('archer-healer', 3), 'archer-healer').hitStopProfile, 'area');
assert.match(world, /hitStopProfile:'melee'/, 'ataque básico corpo a corpo usa perfil de contato');

console.log('PASSOU: integração do hit-stop com dano, projéteis, habilidades, loop e persistência.');
