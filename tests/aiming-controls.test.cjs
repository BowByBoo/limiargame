'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const world = fs.readFileSync(path.join(root, 'world.js'), 'utf8');
const game = fs.readFileSync(path.join(root, 'game.js'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'LEIA-ME.txt'), 'utf8');
const Skills = require('../skills.js');
const Navigation = require('../navigation.js');
const Aiming = require('../aiming.js');

// Client coords must map to logical Canvas coords independently of resolution/DPR/CSS scale.
for (const sample of [
  { rect: { left: 120, top: 70, width: 640, height: 360 }, logical: [640, 360], local: [320, 180] },
  { rect: { left: 18, top: 42, width: 960, height: 540 }, logical: [1280, 720], local: [640, 360] },
  { rect: { left: 0, top: 0, width: 1440, height: 900 }, logical: [960, 600], local: [480, 300] },
  { rect: { left: 200, top: 100, width: 800, height: 450 }, logical: [1600, 900], local: [800, 450] }
]) {
  const point = Navigation.clientToCanvasPoint(
    sample.rect.left + sample.rect.width / 2,
    sample.rect.top + sample.rect.height / 2,
    sample.rect, sample.logical[0], sample.logical[1]
  );
  assert.ok(Math.abs(point.x - sample.local[0]) < 1e-7);
  assert.ok(Math.abs(point.y - sample.local[1]) < 1e-7);
}

// Client-to-canvas normalization then screen-to-world must keep the cursor on the same tile.
for (const view of [
  { width: 1280, height: 720, tileWidth: 72, tileHeight: 36, scale: .55, rotation: 0, cameraX: 162, cameraY: 396 },
  { width: 1600, height: 900, tileWidth: 72, tileHeight: 36, scale: 1.2, rotation: 0, cameraX: 162, cameraY: 396 },
  { width: 800, height: 600, tileWidth: 72, tileHeight: 36, scale: .88, rotation: 0, cameraX: 162, cameraY: 396 }
]) {
  const expected = { x: 13.25, y: 8.75 };
  const clientRect = { left: 73, top: 29, width: view.width / 1.25, height: view.height / 1.25 };
  const projected = Navigation.worldToScreenPoint(expected.x, expected.y, view);
  const client = { x: clientRect.left + projected.x / 1.25, y: clientRect.top + projected.y / 1.25 };
  const local = Navigation.clientToCanvasPoint(client.x, client.y, clientRect, view.width, view.height);
  const actual = Navigation.screenToWorldPoint(local.x, local.y, view);
  assert.ok(Math.abs(actual.x - expected.x) < 1e-7, `x incorreto em ${view.width}x${view.height}`);
  assert.ok(Math.abs(actual.y - expected.y) < 1e-7, `y incorreto em ${view.width}x${view.height}`);
}

assert.match(world, /world\.rightMouseHeld=true[\s\S]*world\.canvas\?\.setPointerCapture/);
assert.match(world, /if\(world\.rightMouseHeld&&\(world\.pointerLocked\|\|event\.pointerId===world\.pointerId\)/);
assert.match(world, /world\.moveMarker=\{x:destination\.x,y:destination\.y,life:\.38/);
assert.match(world, /function actionBasicAttack\(\)[\s\S]*combat\.aimingBasic=true[\s\S]*getMouseAimPoint\(reach\)/,
  'A prepara a mira direcional do ataque básico');
assert.match(world, /if\(combat\.aimingBasic\)[\s\S]*executeBasicAction\(\{x:aim\.x,y:aim\.y,id:null\}\)/,
  'o botão esquerdo confirma o ataque básico na direção do cursor sem alvo ativo');
assert.match(world, /if\(event\.button===2\)[\s\S]*world\.rightMouseHeld=true[\s\S]*issueWorldMoveOrder\(point\)/,
  'o botão direito sempre emite ordem de caminhada, mesmo durante mira preparada');
assert.match(world, /if\(combat\.aimingBasic\)[\s\S]*executeBasicAction[\s\S]*if\(combat\.aimingSkillSlot\)/,
  'clique esquerdo confirma a ação preparada antes de seleção/interação');
assert.match(world, /if\(event\.button===1\|\|\(event\.button===0&&event\.altKey\)\)\{beginWorldCameraDrag\(event\);return;\}[\s\S]*world\.cameraPress=\{pointerId:[\s\S]*startX:client\.x,startY:client\.y\}/,
  'botão do meio inicia pan; clique esquerdo fica pendente para diferenciar clique de arraste em qualquer ponto');
assert.match(world, /if\(world\.cameraDragging&&dragPointerMatches\)[\s\S]*world\.cameraX-=dx\/scale[\s\S]*world\.cameraY-=dy\/scale/, 'o ponteiro capturado desloca a câmera');
assert.match(world, /function toggleCameraLock\(\)[\s\S]*world\.cameraLocked=!world\.cameraLocked/,
  'Y alterna a câmera presa/livre');
assert.match(world, /if\(key==='y'&&!onControl\)[\s\S]*toggleCameraLock\(\)/,
  'Y controla a trava de câmera');
assert.doesNotMatch(world, /FogOfWar|fogVisibleCells|fogSeenCells|Vision\.|isFogVisiblePosition|updateFogOfWar|drawFogOfWar/,
  'Fog of War foi removido do runtime');
assert.match(world, /if\(combat\.aimingSkillSlot\)[\s\S]*executeActionSkill\(slot,\{x:point\.x,y:point\.y,id:null\}\)/,
  'magias preparadas são confirmadas pelo botão esquerdo');
assert.match(world, /function drawSkillAimPreview\(\)[\s\S]*skill\.kind==='aoe'[\s\S]*ctx\.ellipse/,
  'prévia de área é renderizada antes do lançamento');
assert.match(world, /if\(key===' '&&!onControl\)[\s\S]*worldInteract\(\)/);
assert.doesNotMatch(world, /startWorldDash\(/);
assert.match(world, /if\(key==='a'&&!onControl\)[\s\S]*actionBasicAttack\(\)/);
assert.match(world, /if\(key==='1'&&!onControl\)[\s\S]*beginWorldConsumable\('potion'\)/);
assert.match(world, /if\(key==='2'&&!onControl\)[\s\S]*beginWorldConsumable\('ether'\)/);
assert.match(world, /if\(!world\.cameraConfusionActive\)\{world\.cameraQuarter=0;world\.cameraRotation=0/);
assert.match(world, /function handleWorldWheel\(event\)[\s\S]*world\.cameraZoom=clamp[\s\S]*1\.0,1\.36/);
assert.match(world, /requestPointerLock\(\)/, 'o navegador captura o mouse durante a exploração');
assert.match(world, /document\.exitPointerLock\?\.\(\)/, 'a captura é liberada ao sair do mapa/pausar');
assert.match(world, /if\(action\.tankWardActive&&hero\.classId==='magic-tanker'\)[\s\S]*hero\.energy=Math\.max\(0,hero\.energy-manaDamage\)/);
assert.match(world, /function toggleTankWard\(\)[\s\S]*hero\.energy<=0[\s\S]*combat\.tankWardActive=!combat\.tankWardActive/);
assert.match(world, /if\(rootedByWard\)\{world\.moveOrder=null[\s\S]*world\.dash=0/);
assert.match(world, /ctx\.reset\(\)|canvas\.width=width;canvas\.height=height/, 'o Canvas é limpo e reseta o estado de desenho a cada quadro');
assert.doesNotMatch(game, /DASH<\/strong><span>ESPAÇO/);
assert.match(game, /POÇÃO \/ ÉTER<\/strong><span>1 \/ 2/);
assert.match(readme, /Botão direito pressionado: caminhar continuamente na direção do cursor/);
assert.match(readme, /Arrastar com o botão esquerdo desloca a câmera/);
assert.deepEqual(Object.keys(Skills.classes).sort(), ['archer-healer', 'magic-tanker']);
assert.equal(Skills.get('magic-tanker', 2).kind, 'toggle');
assert.equal(Skills.get('magic-tanker', 3).kind, 'heal');
assert.equal(Skills.get('magic-tanker', 4).stunDuration, 1.8);
assert.equal(Aiming.direction({ x: 0, y: 0 }, { x: 0, y: 4 }).y, 1);
console.log('PASSOU: coordenadas, RMB contínuo, LMB para atacar/magia, câmera livre/presa, captura do mouse, sem fog, prévia, dash, poções e Égide.');
