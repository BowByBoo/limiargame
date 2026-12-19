"use strict";
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const world = fs.readFileSync(path.join(root, 'world.js'), 'utf8');
const game = fs.readFileSync(path.join(root, 'game.js'), 'utf8');
const skills = require('../skills.js');
const readme = fs.readFileSync(path.join(root, 'LEIA-ME.txt'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const animations = fs.readFileSync(path.join(root, 'attack-animations.js'), 'utf8');

assert.match(animations, /movementIndependent:\s*meta\.movementIndependent\s*!==\s*false/,
  'as timelines de animação preservam movimento apenas quando nenhuma ação o interrompeu');
assert.match(world, /function stopHeroMovementForAction\(\)[\s\S]*world\.moveOrder=null[\s\S]*world\.rightMouseHeld=false[\s\S]*combat\.autoApproach=null/,
  'qualquer ação cancela caminhada, botão direito segurado e aproximação automática');
const basicStart = world.indexOf('  function executeBasicAction(target) {');
const basicEnd = world.indexOf('\n  function actionBasicAttack()', basicStart);
const basic = world.slice(basicStart, basicEnd);
assert.ok(basicStart >= 0 && basicEnd > basicStart);
assert.match(basic, /stopHeroMovementForAction\(\)/, 'ataque básico interrompe a locomoção');
assert.doesNotMatch(basic, /attackAnim&&combat\.attackAnim\.elapsed<combat\.attackAnim\.duration/, 'a animação básica não acrescenta uma trava acima do cooldown real');
assert.match(basic, /combat\.basicCooldown=basic\.cooldown/, 'o ataque básico respeita a recarga de catálogo de 0,2 s');
const skillStart = world.indexOf('  function executeActionSkill(slot,target) {');
const skillEnd = world.indexOf('\n  function useActionSkill(slot)', skillStart);
const skill = world.slice(skillStart, skillEnd);
assert.ok(skillStart >= 0 && skillEnd > skillStart);
assert.match(skill, /stopHeroMovementForAction\(\)/, 'qualquer magia lançada interrompe a locomoção');
assert.doesNotMatch(world.match(/function useActionSkill\(slot\)[\s\S]*?\n  }/)?.[0]||'', /stopHeroMovementForAction\(\)/,
  'preparar uma magia mantém a ordem de movimento; apenas confirmar a interrompe');

assert.match(world, /if\(!hero\|\|!world\.pointerInsideCanvas\|\|!world\.pointerHasPosition\|\|world\.rightMouseHeld\|\|!combat\.aimingBasic/,
  'a trajetória básica só aparece depois de pressionar A');
assert.match(world, /if\(combat\.aimingBasic\)[\s\S]*executeBasicAction\(\{x:aim\.x,y:aim\.y,id:null\}\)/,
  'botão esquerdo confirma o ataque básico sem exigir alvo ativo');
assert.match(world, /const reach=basic\.kind==='melee'\?\(basic\.cleave\?\.radius\|\|basic\.range\|\|2\.4\):\(basic\.range\|\|10\);[\s\S]*const aim=getMouseAimPoint\(reach\)/,
  'a prévia de mira respeita o mesmo alcance efetivo do ataque que será executado');
assert.match(world, /const basicButton=\$\('\.basic-attack-button'\)[\s\S]*aimingBasic/,
  'HUD destaca o ataque básico preparado');

assert.ok(Math.abs(skills.basicForClass('archer-healer').range - 10.8 * .36 * 1.37) < 1e-9,
  'alcance básico da Archer Healer aumentado 37% sobre o alcance reduzido anterior');
assert.ok(Math.abs(skills.basicForClass('magic-tanker').range - 1.88 * .36 * 1.37) < 1e-9,
  'alcance básico do Magic Tanker aumentado 37% sobre o alcance reduzido anterior');
assert.ok(Math.abs(skills.basicForClass('magic-tanker').cleave.radius - 2.6 * .36 * 1.37) < 1e-9,
  'raio efetivo do golpe básico do Magic Tanker aumentado 37%');

const statusStart = world.indexOf('  function drawHeroStatus() {');
const statusEnd = world.indexOf('\n  function drawMinimap()', statusStart);
const status = world.slice(statusStart, statusEnd);
assert.match(status, /drawCapsuleStatusBar\(ctx[\s\S]*tibiaStatusColor\(hp\)[\s\S]*mana,'#258dff'/,
  'barras sobre o herói são ovais, vida usa níveis de cor e mana é azul');
assert.doesNotMatch(status, /label:'VIDA'|label:'MANA'|hero\.hp\}\//,
  'HUD flutuante não mostra rótulos ou números de vida/mana');
assert.match(world, /id="world-resource-footer"[\s\S]*id="world-hp-text"[\s\S]*id="world-mana-text"[\s\S]*id="world-xp-footer"/,
  'rodapé contém vida e mana entre habilidades e XP');
assert.match(world, /function updateWorldResourceFooter\(\)[\s\S]*tibiaStatusColor\(hpRatio\)[\s\S]*'#258dff'[\s\S]*formatCombatValue\(hero\.hp\)/,
  'valores atuais/máximos ficam centralizados e atualizados no rodapé');
assert.match(css, /\.world-resource-meter\{[\s\S]*border-radius:999px/,
  'barras de recursos no rodapé são ovais');
assert.match(css, /\.world-xp-footer-head span\{font:800 10px[\s\S]*\.world-xp-footer-head strong\{font:800 11px/,
  'texto de experiência foi ampliado para leitura');
assert.match(world, /function heroDisplayName\(hero\)[\s\S]*?state\.creationName[\s\S]*?'Jogador'/,
  'o nome real do jogador continua no HUD');
assert.match(game, /name:String\(name\|\|'Jogador'\)/, 'novos personagens recebem nome de jogador');
assert.match(world, /if \(locomotionOnly\)[\s\S]*?refreshWorldPointerWorld\(\);\s*updateHeldPointerMove\(\);\s*return;/,
  'locomoção continua sendo atualizada durante hit-stop quando necessário');
assert.match(readme, /A prepara o ataque básico[\s\S]*botão esquerdo confirma/i);
assert.match(readme, /alcance aumentado em 37%/i);
assert.match(readme, /recarga do ataque básico: 0,2 s/i);
assert.match(skills.get('magic-tanker', 3).name, /Sifão Arcano/);
assert.equal(skills.get('magic-tanker', 3).kind, 'heal');
assert.equal(skills.get('magic-tanker', 4).kind, 'aoe');
assert.equal(skills.get('magic-tanker', 4).range, 4.8);
console.log('PASSOU: interrupção de movimento por ações, ataque A + RMB, redução de alcance e HUD oval de recursos/XP.');
