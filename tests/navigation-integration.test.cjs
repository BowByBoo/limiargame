'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const world = fs.readFileSync(path.join(root, 'world.js'), 'utf8');
const gameStyles = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');

assert.match(html, /attack-animations\.js[\s\S]*navigation\.js[\s\S]*aiming\.js[\s\S]*game\.js[\s\S]*world\.js/,
  'o módulo de navegação carrega antes do mundo');
assert.match(world, /const Navigation = window\.LimiarNavigation/);
assert.match(world, /world\.canvas\.addEventListener\('pointerdown', handleWorldPointerDown\)/,
  'o Canvas recebe entrada de mouse/touch pelo roteador');
assert.match(world, /if\(event\.button===2\)\{[\s\S]*?world\.moveMarker=\{x:point\.x,y:point\.y,life:/,
  'clique direito cria um marcador no local e inicia a caminhada mesmo sobre uma criatura');
assert.doesNotMatch(world, /if\s*\(event\.button\s*===\s*2\)\s*actionBasicAttack\(\)/,
  'clique direito não dispara ataque');
assert.match(world, /if\(enemy\)\{[\s\S]*?selectWorldEnemy\(enemy\)/,
  'clique esquerdo seleciona uma criatura');
assert.match(world, /function handleWorldLeftClick\(event\)[\s\S]*target=findWorldTargetAtScreenPoint\(screenX,screenY\)[\s\S]*?worldInteract\(\)/,
  'clique esquerdo sem arraste seleciona ou interage após soltar');
assert.match(world, /if\(combat\.aimingSkillSlot\)\{[\s\S]*?executeActionSkill\(slot,\{x:point\.x,y:point\.y,id:null\}\)/,
  'clique esquerdo confirma a posição de uma magia de área');
assert.match(world, /if\(combat\.aimingBasic\)[\s\S]*executeBasicAction\(\{x:aim\.x,y:aim\.y,id:null\}\)/,
  'clique esquerdo confirma também o ataque básico');
assert.doesNotMatch(world.match(/if\(event\.button===2\)\{([\s\S]*?)\n    \}/)?.[1]||'', /executeBasicAction|executeActionSkill/,
  'botão direito não executa ataque ou magia');
assert.match(world, /function canvasPointFromEvent\(event\)[\s\S]*?Navigation\.clientToCanvasPoint[\s\S]*?screenToWorldPoint\(local\.x,local\.y\)[\s\S]*?issueWorldMoveOrder\(point\)/,
  'o clique calcula a coordenada do terreno e emite uma ordem de movimento');
assert.match(world, /function handleWorldPointerMove\(event\)[\s\S]*?world\.rightMouseHeld[\s\S]*?issueWorldMoveOrder\(destination\)/,
  'segurar botão direito atualiza a rota conforme o cursor se move');
assert.match(world, /event\.deltaY<0\?1\.06:1\/1\.06/, 'scroll altera o zoom sem girar a câmera');
assert.match(world, /if\(!world\.cameraConfusionActive\)\{world\.cameraQuarter=0;world\.cameraRotation=0/, 'câmera permanece em zero por padrão');
assert.match(world, /cameraLocked: false/, 'câmera começa livre por padrão');
assert.match(world, /cameraZoom: 1\.16/, 'zoom inicial foi elevado levemente para uma visão mais próxima');
assert.match(world, /if\(event\.button===1\|\|\(event\.button===0&&event\.altKey\)\)\{beginWorldCameraDrag\(event\);return;\}/, 'botão do meio ou arraste do esquerdo no terreno iniciam a câmera');
assert.match(world, /Math\.hypot\(clientX-press\.startX,clientY-press\.startY\)>=4/, 'arraste esquerdo tem limiar para não confundir movimento com clique curto');
assert.match(world, /function handleWorldPointerUp\(event\)[\s\S]*event\.type==='pointercancel'\|\|event\.type==='lostpointercapture'/, 'pointerup, pointercancel e perda de captura encerram pan corretamente');
assert.match(world, /if\(pressMatches\)[\s\S]*!cancelled&&event\.button===0&&!world\.cameraDragging\)handleWorldLeftClick\(event\)/, 'cliques curtos só acionam a interação depois da soltura');
assert.match(world, /addEventListener\('lostpointercapture', handleWorldPointerUp\)/, 'a perda de captura não deixa a câmera presa em modo arraste');
assert.match(world, /world\.cameraPress=\{pointerId:Number\.isFinite\(event\.pointerId\)\?event\.pointerId:null,button:0,startX:client\.x,startY:client\.y\}/, 'clique esquerdo fica pendente até distinguir seleção de pan');
assert.match(world, /function beginWorldCameraDrag\(event, origin=null\)[\s\S]*world\.cameraDragging=true[\s\S]*setPointerCapture/, 'arraste captura o ponteiro e mantém a câmera atualizável fora do ponto inicial');
assert.match(world, /function handleWorldPointerMove\(event\)[\s\S]*if\(world\.cameraDragging&&dragPointerMatches\)[\s\S]*world\.cameraX-=dx\/scale;world\.cameraY-=dy\/scale/, 'arraste desloca os dois eixos da câmera proporcionalmente ao zoom');
assert.match(world, /function toggleCameraLock\(\)[\s\S]*world\.cameraLocked=!world\.cameraLocked/, 'Y alterna a câmera livre e presa');
assert.match(world, /Navigation\.findPath\([\s\S]*?canWalk/,
  'a navegação usa A* com verificação de colisões');
assert.match(world, /function createHeroPathPredicate\(\)[\s\S]*?world\.enemies\.filter/,
  'a busca do herói congela a lista de inimigos durante o cálculo da rota');
assert.match(world, /function createCanStandPredicate\(\)[\s\S]*?const solids = buildCollisionList\(\)/,
  'a busca reutiliza uma fotografia das colisões estáticas');
assert.match(world, /const requestedMovement = Boolean\(dx \|\| dy\)[\s\S]*?const actualDistance = dist\(beforeX, beforeY, world\.playerX, world\.playerY\)[\s\S]*?world\.moving = actualDistance > \.00005/,
  'a animação de caminhada acompanha o deslocamento realmente executado');
assert.match(world, /function drawMoveMarker\(\)/, 'o local clicado recebe destaque visual');
assert.doesNotMatch(world, /drawMoveOrderFeedback|moveOrder\.destination/, 'não há pontos/linhas indicando todo o caminho');
assert.match(gameStyles, /\.world-scene #world-canvas\{cursor:crosshair;touch-action:none\}/,
  'o Canvas continua recebendo comandos de navegação');
assert.match(world, /<kbd>BOTÃO DIREITO<\/kbd><span>Segure para caminhar continuamente na direção do cursor/);
assert.match(world, /<kbd>BOTÃO ESQUERDO<\/kbd><span>Selecionar\/interagir; confirmar ataque A ou magia preparada/);
assert.match(world, /<kbd>ESPAÇO<\/kbd><span>Interagir com o objeto ou personagem próximo/);
assert.match(world, /ARRASTE COM ESQUERDO EM QUALQUER PONTO/, 'o menu explica o pan esquerdo sem exigir terreno vazio');
assert.match(world, /requestPointerLock\(\)/, 'cursor fica preso à janela do jogo após o primeiro clique');
assert.doesNotMatch(world, /updateFogOfWar|drawFogOfWar|fogVisibleCells|isFogVisiblePosition/, 'Fog of War foi removido');
assert.match(world, /world\.cameraZoom=clamp\(\(world\.cameraZoom\|\|1\.16\)\*factor,1\.0,1\.36\)/, 'zoom possui faixa curta para manter imersão');
console.log('PASSOU: RMB caminha; LMB seleciona/interage/confirma ataque e magia; câmera livre/presa, zoom contido, captura de mouse e A* preservados.');
