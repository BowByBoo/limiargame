'use strict';

// Inspetor de cabeça: vistas, projeção de marcos, modo de inspeção do renderer
// (render em escala grande sem afetar o render normal) e página HTML sem recursos externos.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'magic-tanker-3d.js'), 'utf8');

const calls = { viewports: [], draws: 0 };
const canvases = [];
const gl = new Proxy({ VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4 }, {
  get(target, key) {
    if (key in target) return target[key];
    if (key === 'getShaderParameter' || key === 'getProgramParameter') return () => true;
    if (key === 'getShaderInfoLog' || key === 'getProgramInfoLog') return () => '';
    if (key === 'viewport') return (...args) => calls.viewports.push(args);
    if (key === 'drawElements') return () => { calls.draws++; };
    return () => ({});
  }
});
const sandbox = {
  window: {}, performance: { now: () => 1 }, console,
  document: { createElement: () => { const canvas = { width: 0, height: 0, getContext: type => type === 'webgl' ? gl : null }; canvases.push(canvas); return canvas; } }
};
vm.runInNewContext(source, sandbox, { filename: 'magic-tanker-3d-inspector.js' });
const renderer = sandbox.window.LimiarMagicTanker3D;

// --- vistas ---
const views = renderer.getHeadInspectionViews();
const ids = views.map(view => view.id);
for (const required of ['game', 'front', 'profile-right', 'profile-left', 'three-quarter-right', 'three-quarter-left', 'back', 'low', 'high']) {
  assert.ok(ids.includes(required), `Vista de inspeção ausente: ${required}`);
}
assert.equal(new Set(ids).size, ids.length, 'Ids de vistas devem ser únicos.');
assert.ok(Object.isFrozen(views) && views.every(Object.isFrozen));

// --- projeção: a geometria das vistas precisa corresponder ao nome ---
const L = renderer.headLandmarks;
const SIZE = 512;
const nose = id => renderer.projectHeadPoint(id, L.noseTip, SIZE);
assert.ok(Math.abs(nose('front').x - SIZE / 2) < 4, 'De frente, a ponta do nariz fica no centro da imagem.');
assert.ok(nose('profile-right').x > SIZE * 0.75, 'No perfil direito o nariz aponta para a direita.');
assert.ok(nose('profile-left').x < SIZE * 0.25, 'No perfil esquerdo o nariz aponta para a esquerda.');
assert.ok(Math.abs((nose('profile-right').x - SIZE / 2) + (nose('profile-left').x - SIZE / 2)) < 1, 'Os dois perfis são espelhos.');
assert.ok(nose('three-quarter-right').x > SIZE / 2 + 40 && nose('three-quarter-left').x < SIZE / 2 - 40, '3/4: nariz deslocado para o lado certo.');
assert.ok(Math.abs(renderer.projectHeadPoint('back', L.noseTip, SIZE).x - SIZE / 2) < 4, 'Nas costas o nariz fica atrás do eixo central.');
for (const view of views) {
  const top = renderer.projectHeadPoint(view.id, [0, L.vertex, 0], SIZE);
  const chin = renderer.projectHeadPoint(view.id, [0, L.menton, 0.17], SIZE);
  for (const point of [top, chin, nose(view.id)]) {
    assert.ok(point.x > 0 && point.x < SIZE && point.y > 0 && point.y < SIZE, `A cabeça deve caber no quadro na vista ${view.id}.`);
  }
}
// Câmera nivelada: alturas dos marcos são proporcionais (projeção ortográfica exata).
const yAt = h => renderer.projectHeadPoint('front', [0, h, 0], SIZE).y;
const pixelsPerUnit = (yAt(L.menton) - yAt(L.vertex)) / (L.vertex - L.menton);
assert.ok(pixelsPerUnit > 600 && pixelsPerUnit < 700, 'Escala esperada ≈ 512 / 0,84 unidades.');
assert.throws(() => renderer.projectHeadPoint('inexistente', [0, 0, 0]), /desconhecida/);

// --- marcos faciais coerentes entre si ---
assert.ok(L.vertex > L.brow && L.brow > L.eyeLine && L.eyeLine > L.subnasale && L.subnasale > L.stomion && L.stomion > L.menton, 'Marcos faciais em ordem vertical.');
assert.ok(L.earTop > L.earBottom && L.earTop < L.vertex);

// --- render em modo de inspeção x render normal ---
const drawn = [];
const context = { save() {}, restore() {}, drawImage: (...args) => drawn.push(args) };
const normal = { context, x: 100, y: 120, scale: 1, facingAngle: 1.2, time: 1000 };
assert.equal(renderer.render(normal), true, renderer.getDiagnostics().lastError);
const canvas = canvases[0];
assert.equal(canvas.width, 192, 'O render normal usa 192 px.');
const drawsNormal = calls.draws; calls.draws = 0;
assert.equal(renderer.render({ ...normal, x: 10, y: 20, inspect: { view: 'profile-right', size: 512, displaySize: 480 } }), true, renderer.getDiagnostics().lastError);
assert.equal(canvas.width, 512, 'O modo de inspeção aumenta a resolução do render.');
assert.deepEqual(drawn.at(-1).slice(1), [10, 20, 480, 480], 'A inspeção compõe a imagem inteira na posição pedida.');
assert.ok(calls.draws > 0 && Math.abs(calls.draws - drawsNormal) < 5, 'Inspeção desenha o mesmo personagem (mesma contagem de draw calls ±4).');
assert.equal(renderer.render(normal), true);
assert.equal(canvas.width, 192, 'Depois de inspecionar, o render normal volta a 192 px.');
assert.equal(canvas.height, 192);
assert.deepEqual(drawn.at(-1).slice(1), [100 - 73 * 0.5, 120 - 73 * 0.87, 73, 73], 'O render normal mantém o enquadramento original do jogo.');
assert.ok(calls.viewports.some(v => v[2] === 512) && calls.viewports.at(-1)[2] === 192);
assert.equal(renderer.render({ ...normal, inspect: { view: 'vista-que-nao-existe' } }), false, 'Vista inválida não derruba o jogo: cai no fallback.');
assert.equal(renderer.render(normal), true, 'O renderer se recupera depois de um pedido inválido.');
assert.equal(canvas.width, 192);

// --- página do inspetor ---
const html = fs.readFileSync(path.join(root, 'inspetor-cabeca.html'), 'utf8');
assert.match(html, /<script src="magic-tanker-3d\.js"><\/script>/, 'O inspetor usa o mesmo módulo 3D do jogo.');
assert.match(html, /getHeadInspectionViews/);
assert.match(html, /projectHeadPoint/);
assert.doesNotMatch(html, /<img\b|url\(|https?:\/\/|fetch\(|XMLHttpRequest|\.png|\.jpe?g|\.webp|\.gif|\.svg/i, 'O inspetor não pode usar imagens nem rede: tudo é código.');
assert.doesNotMatch(fs.readFileSync(path.join(root, 'index.html'), 'utf8'), /inspetor-cabeca/, 'O inspetor é uma ferramenta de desenvolvimento, fora do jogo.');

console.log(`PASSOU: inspetor de cabeça — ${views.length} vistas, projeção de marcos, render em escala grande sem afetar o render normal, página sem recursos externos.`);
