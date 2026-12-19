'use strict';

// Regressão do menu de pausa, dos diálogos e do bloqueio de entrada.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const game = fs.readFileSync(path.join(root, 'game.js'), 'utf8');
const world = fs.readFileSync(path.join(root, 'world.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

assert.match(game, /function openPauseMenu\(\)/, 'deve haver um ponto central para abrir pausa');
assert.match(game, /function closePauseMenu\(\)/, 'deve haver um ponto central para retomar o jogo');
assert.match(game, /window\.LimiarWorldAPI\?\.save\?\.\(\)/, 'abrir pausa deve salvar o snapshot atual antes de suspender');
assert.match(game, /data-action="pause-resume"/, 'menu deve oferecer retomada explícita');
assert.match(game, /data-action="pause-settings"/, 'menu deve abrir configurações');
assert.match(game, /data-action="pause-controls"/, 'menu deve exibir os controles');
assert.match(game, /data-action="pause-save"/, 'menu deve permitir salvamento manual');
assert.match(game, /pauseMenuPage!==\'main\'.*renderPauseMenu\(\'main\'/, 'Escape em submenus deve voltar ao menu principal');
assert.match(game, /returnTo!==document\.body&&returnTo!==document\.documentElement/, 'restauração de foco nunca deve deixar o foco no body/documentElement');
assert.match(game, /if\(pauseMenuOpen\)\{if\(pauseMenuPage!==\'main\'\).*closePauseMenu\(\)/, 'Escape no menu principal deve retomar a jornada');
assert.match(game, /const items=panel\?visibleFocusable\(panel\):\[\];[\s\S]*if\(event\.key===\'Tab\'\)/, 'Tab deve permanecer preso ao diálogo/pausa');
assert.match(game, /overlayDirections=\{ArrowUp:[\s\S]*nearestOverlayDirectional\(current,items,direction\)/, 'setas e WASD devem navegar dentro do overlay');
assert.match(game, /function nearestOverlayDirectional\([\s\S]*perpendicular\*3\.0/, 'navegação de overlays deve preferir alinhamento e evitar diagonais indesejadas');
assert.match(game, /root\.dataset\.overlayType=\'pause\'/, 'pausa deve ser identificável como overlay próprio');
assert.match(game, /root\.dataset\.overlayType=\'dialog\'/, 'diálogos devem ser identificáveis separadamente');
assert.match(game, /settings\.screenShake=merged\.settings\.screenShake!==false/, 'preferência deve migrar com valor seguro');
assert.match(world, /if\(overlayOpen\)\{[\s\S]*worldKeys\.clear\(\);world\.actionCombat\.attackHeld=false;/, 'abrir overlay deve limpar movimento e ataque mantidos');
assert.match(world, /Boolean\(\$\('#overlay-root'\)\?\.innerHTML\?\.trim\(\)\)\|\|document\.hidden\|\|world\.focusPaused/, 'a simulação deve congelar quando a aba estiver oculta ou sem foco');
assert.match(world, /window\.addEventListener\('blur',[\s\S]*world\.focusPaused=true[\s\S]*WorldPersistence\.pauseClock/, 'perder o foco da janela deve limpar entradas e pausar o relógio');
assert.match(world, /window\.addEventListener\('focus',[\s\S]*world\.focusPaused=false[\s\S]*WorldPersistence\.resumeClock/, 'retornar à janela deve retomar o relógio sem simular o tempo perdido');
assert.match(world, /HitStop\.requestedActive\(world\.actionCombat\)\)\{WorldPersistence\.pauseClock\(world,now\);world\.hitStopLastAt=now;\}/, 'retorno do foco não deve avançar ou consumir hit-stop');
assert.match(world, /window\.LimiarWorldAPI = Object\.freeze\(\{ save: saveWorldPosition \}\)/, 'o menu deve ter acesso apenas ao salvamento público');
assert.match(world, /data-action="open-pause"/, 'HUD precisa de um botão visível de pausa');
assert.match(game, /data-action="pause-screen-shake"/, 'configuração de tremor deve existir');
assert.match(world, /state\.settings\?\.screenShake!==false/, 'preferência de tremor deve ser aplicada no renderizador');
assert.match(css, /\.pause-scrim\{/, 'menu de pausa precisa de camada visual dedicada');
assert.match(css, /\.pause-panel button:focus-visible/, 'controles do menu devem ter foco perceptível');
assert.match(css, /@media\(max-width:560px\)\{\.pause-panel/, 'menu precisa de layout para telas pequenas');

console.log('PASSOU: pausa, diálogos, foco, navegação, bloqueio de entrada e preferências.');
