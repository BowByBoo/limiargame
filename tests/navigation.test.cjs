'use strict';
const assert = require('node:assert/strict');
const Navigation = require('../navigation.js');

function close(a, b, epsilon = 1e-8) { assert.ok(Math.abs(a - b) <= epsilon, `${a} deveria ser próximo de ${b}`); }

// A projeção precisa ser reversível nos quatro ângulos de câmera.
for (const rotation of [0, Math.PI / 2, Math.PI, -Math.PI / 2, Math.PI / 4]) {
  const view = {
    width: 1280, height: 720, tileWidth: 72, tileHeight: 36,
    scale: .91, rotation, cameraX: 138.4, cameraY: -72.25
  };
  for (const point of [{ x: 14, y: 17 }, { x: 3.25, y: 8.75 }, { x: 25.5, y: 4.5 }]) {
    const screen = Navigation.worldToScreenPoint(point.x, point.y, view);
    const world = Navigation.screenToWorldPoint(screen.x, screen.y, view);
    close(world.x, point.x);
    close(world.y, point.y);
  }
}


// CSS size, Canvas logical size and browser zoom may differ; pointer mapping must normalize them.
for (const sample of [
  { rect: { left: 110, top: 45, width: 640, height: 360 }, logical: [640, 360], local: [320, 180] },
  { rect: { left: 12, top: 22, width: 960, height: 540 }, logical: [1280, 720], local: [640, 360] },
  { rect: { left: 30, top: 60, width: 1440, height: 810 }, logical: [960, 540], local: [480, 270] }
]) {
  const point = Navigation.clientToCanvasPoint(
    sample.rect.left + sample.rect.width / 2,
    sample.rect.top + sample.rect.height / 2,
    sample.rect,
    sample.logical[0], sample.logical[1]
  );
  close(point.x, sample.local[0]);
  close(point.y, sample.local[1]);
}

// A* deve contornar uma parede, sem atravessar tiles bloqueados.
const wall = (x, y) => !(x > 4.75 && x < 5.26 && y > 2.0 && y < 8.0);
const route = Navigation.findPath({ x: 2, y: 5 }, { x: 8, y: 5 }, {
  width: 12, height: 10, step: .5, targetTolerance: .25, canWalk: wall
});
assert.ok(route.path.length > 0, 'rota encontrada');
assert.equal(route.reached, true, 'o destino alcançável foi encontrado');
for (const point of route.path) assert.equal(wall(point.x, point.y), true, 'a rota não atravessa a parede');
assert.ok(route.path.some(point => point.y <= 2 || point.y >= 8), 'a rota contorna a extremidade da parede');

// Suavização nunca deve criar um segmento que atravesse a parede.
const smooth = Navigation.smoothPath({ x: 2, y: 5 }, route.path, wall, .08);
let previous = { x: 2, y: 5 };
for (const point of smooth) {
  assert.equal(Navigation.lineIsWalkable(previous, point, wall, .08), true, 'segmento suavizado permanece caminhável');
  previous = point;
}

// Movimento diagonal não pode cortar o canto entre dois bloqueios.
const cornerWalkable = (x, y) => !(
  (Math.abs(x - 2.5) < .02 && Math.abs(y - 2.0) < .02) ||
  (Math.abs(x - 2.0) < .02 && Math.abs(y - 2.5) < .02)
);
const cornerRoute = Navigation.findPath({ x: 2, y: 2 }, { x: 3, y: 3 }, {
  width: 6, height: 6, step: .5, targetTolerance: .2, canWalk: cornerWalkable
});
assert.ok(cornerRoute.path.length > 1, 'o canto bloqueado exige uma rota alternativa');
assert.ok(!cornerRoute.path.every(point => point.x === 2.5 && point.y === 2.5), 'não atravessa diagonalmente o canto bloqueado');

// Se o destino estiver inacessível, A* devolve o ponto caminhável mais próximo.
const blockedDestination = Navigation.findPath({ x: 1.5, y: 1.5 }, { x: 4.5, y: 4.5 }, {
  width: 6, height: 6, step: .5, targetTolerance: .2,
  canWalk: (x, y) => !(x > 3.5 && x < 5 && y > 3.5 && y < 5)
});
assert.ok(blockedDestination.path.length > 0, 'há um caminho parcial até perto do obstáculo');
assert.equal(blockedDestination.reached, false, 'o destino bloqueado é identificado como parcial');
console.log('PASSOU: projeção isométrica reversível, normalização do cursor em diferentes resoluções, A*, desvio de obstáculos, suavização e bloqueio de cantos.');
