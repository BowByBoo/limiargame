'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'magic-tanker-3d.js'), 'utf8');
const sandbox = {
  window: {},
  document: {
    createElement(name) {
      assert.equal(name, 'canvas');
      return { width: 0, height: 0, getContext: () => null };
    }
  },
  performance: { now: () => 0 },
  console
};
vm.runInNewContext(source, sandbox, { filename: 'magic-tanker-3d.js' });

const renderer = sandbox.window.LimiarMagicTanker3D;
assert.ok(renderer, 'O módulo deve expor o renderizador do Magic Tanker.');
assert.equal(renderer.version, '0.8.21-head-review');
assert.match(source, /const eyeY = 1\.878/);
assert.match(source, /REGIÃO SUPRAORBITAL E SOBRANCELHAS/);
assert.equal(typeof renderer.samplePelvisPose, 'function', 'A animação da pelve deve ser testável sem WebGL.');
assert.equal(typeof renderer.sampleGlutePose, 'function', 'A animação glútea masculina deve ser testável sem WebGL.');
assert.equal(typeof renderer.sampleAbdomenPose, 'function', 'A animação abdominal deve ser testável sem WebGL.');
assert.equal(typeof renderer.sampleChestPose, 'function', 'A animação torácica deve ser testável sem WebGL.');
assert.equal(typeof renderer.sampleNeckPose, 'function', 'A animação cervical deve ser testável sem WebGL.');
assert.equal(typeof renderer.sampleHeadPose, 'function', 'A estabilização craniana deve ser testável sem WebGL.');
assert.equal(typeof renderer.sampleRunPose, 'function', 'A postura da corrida deve ser testável sem WebGL.');
const walkPose = renderer.sampleRunPose(0, 0, 0);
const jogPose = renderer.sampleRunPose(1, Math.PI * 0.93, 0);
const runPose = renderer.sampleRunPose(1, Math.PI * 0.93, 1);
assert.equal(walkPose.forwardLean, 0, 'A caminhada não deve inclinar o corpo como na corrida.');
assert.ok(jogPose.forwardLean > 0.08, 'A pré-corrida já inclina o tronco levemente.');
assert.ok(runPose.forwardLean > 0.14, 'A corrida plena deve inclinar o tronco para a frente a partir do quadril.');
assert.ok(runPose.forwardLean > jogPose.forwardLean, 'O sprint inclina mais que a pré-corrida.');
assert.ok(runPose.headLean < runPose.forwardLean, 'A cabeça deve compensar parte da inclinação para estabilizar o olhar.');
assert.ok(runPose.armSwing > walkPose.armSwing, 'O contrabalanço dos braços deve acompanhar a passada mais vigorosa.');
assert.ok(runPose.rootBounce > 0.02, 'A fase de voo da corrida deve produzir elevação sutil do centro de massa.');

const points = renderer.getAttachmentPoints();
for (const slot of ['head', 'chest', 'abdomen', 'shoulders', 'leftShoulder', 'rightShoulder', 'back', 'mainHand', 'offHand', 'leftFoot', 'rightFoot']) {
  assert.ok(points[slot], `O slot ${slot} deve existir.`);
}
assert.ok(Object.isFrozen(points), 'A tabela de encaixes deve ser imutável.');
assert.deepEqual(Object.keys(renderer.getEquipment()), []);

renderer.setEquipment('chest', { id: 'steel-cuirass', rarity: 'rare' });
assert.equal(renderer.getEquipment().chest.id, 'steel-cuirass');
renderer.setEquipment('abdomen', { id: 'flexible-core-guard', rarity: 'rare' });
assert.equal(renderer.getEquipment().abdomen.id, 'flexible-core-guard');
renderer.setEquipment('abdomen', null);
renderer.setEquipment('leftShoulder', { id: 'left-pauldron', color: [0.7, 0.2, 0.2] });
renderer.setEquipment('rightShoulder', { id: 'right-pauldron', color: [0.2, 0.3, 0.7] });
assert.equal(renderer.getEquipment().leftShoulder.id, 'left-pauldron');
assert.equal(renderer.getEquipment().rightShoulder.id, 'right-pauldron');
renderer.setEquipment('leftShoulder', null);
renderer.setEquipment('rightShoulder', null);
renderer.setEquipment('chest', null);
assert.equal(renderer.getEquipment().chest, undefined);
assert.throws(() => renderer.setEquipment('unknown-slot', {}), /Slot de equipamento desconhecido/);
assert.throws(() => renderer.setEquipment('head', []), /objeto ou null/);

// Sem WebGL, o módulo deve informar falha ao chamador para que o desenho 2D legado assuma.
assert.equal(renderer.render({}), false);
const diagnostics = renderer.getDiagnostics();
assert.equal(diagnostics.contextReady, false);
assert.equal(diagnostics.fallbacks, 1);
assert.match(diagnostics.lastError, /WebGL não está disponível/);

// Simula a API WebGL para exercitar o caminho completo de montagem e composição
// do rig. Isso não substitui a validação visual em um navegador com GPU real.
const glCalls = { draws: 0, uploads: 0 };
let nextObjectId = 0;
const fakeGl = {
  VERTEX_SHADER: 0x8B31, FRAGMENT_SHADER: 0x8B30, COMPILE_STATUS: 0x8B81,
  LINK_STATUS: 0x8B82, ARRAY_BUFFER: 0x8892, ELEMENT_ARRAY_BUFFER: 0x8893,
  STATIC_DRAW: 0x88E4, DYNAMIC_DRAW: 0x88E8, FLOAT: 0x1406,
  TRIANGLES: 0x0004, UNSIGNED_SHORT: 0x1403, COLOR_BUFFER_BIT: 0x4000,
  DEPTH_BUFFER_BIT: 0x0100, DEPTH_TEST: 0x0B71, LEQUAL: 0x0203,
  createShader: type => ({ type, id: ++nextObjectId }),
  shaderSource() {}, compileShader() {}, getShaderParameter: () => true,
  getShaderInfoLog: () => '', deleteShader() {},
  createProgram: () => ({ id: ++nextObjectId }), attachShader() {}, linkProgram() {},
  getProgramParameter: () => true, getProgramInfoLog: () => '', deleteProgram() {},
  createBuffer: () => ({ id: ++nextObjectId }), bindBuffer() {},
  bufferData() { glCalls.uploads++; }, bufferSubData() {},
  getAttribLocation: (_program, name) => name === 'aPosition' ? 0 : 1,
  getUniformLocation: (_program, name) => ({ name }),
  useProgram() {}, enable() {}, depthFunc() {}, disable() {},
  clearColor() {}, clearDepth() {}, viewport() {}, clear() {},
  enableVertexAttribArray() {}, vertexAttribPointer() {},
  uniformMatrix4fv() {}, uniformMatrix3fv() {}, uniform3fv() {},
  uniform1f() {}, drawElements() { glCalls.draws++; }
};
const liveSandbox = {
  window: {},
  document: {
    createElement(name) {
      assert.equal(name, 'canvas');
      return { width: 0, height: 0, getContext: type => type === 'webgl' ? fakeGl : null };
    }
  },
  performance: { now: () => 1 },
  console
};
vm.runInNewContext(source, liveSandbox, { filename: 'magic-tanker-3d-live-mock.js' });
const liveRenderer = liveSandbox.window.LimiarMagicTanker3D;
let compositeCalls = 0;
assert.equal(liveRenderer.render({
  context: { save() {}, restore() {}, drawImage() { compositeCalls++; } },
  x: 100, y: 120, scale: 1, facingAngle: 0.4, moving: true,
  walk: 2.3, walkPhase: Math.PI * 0.93, movementSpeed: 4.85, runBlend: 1,
  running: true, time: 1000, attackPose: { weaponReach: 15, armSwing: 0.2 }
}), true, liveRenderer.getDiagnostics().lastError);
assert.ok(glCalls.uploads > 0, 'O rig deve gerar e enviar malhas procedurais ao WebGL.');
assert.ok(glCalls.draws > 40, 'O corpo, a cabeça e o equipamento devem emitir chamadas de desenho.');
assert.equal(compositeCalls, 1, 'O render 3D deve ser composto no Canvas 2D do mundo.');
assert.equal(liveRenderer.getDiagnostics().renders, 1);

// Verifica a ligação do módulo e a preservação do renderer antigo como fallback.
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const worldJs = fs.readFileSync(path.join(root, 'world.js'), 'utf8');
assert.match(indexHtml, /magic-tanker-3d\.js/);
assert.match(worldJs, /function drawHeroLegacy\(\)/);
assert.match(worldJs, /renderer\.render\(\{/);
assert.match(worldJs, /if \(rendered\)/);

console.log('PASSOU: módulo WebGL isolado, rig modular, encaixes, montagem procedural, composição Canvas 2D e fallback.');
