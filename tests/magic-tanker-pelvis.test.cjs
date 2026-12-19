'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'magic-tanker-3d.js'), 'utf8');
const sandbox = {
  window: {},
  document: { createElement: () => ({ getContext: () => null }) },
  performance: { now: () => 0 }
};
vm.runInNewContext(source, sandbox, { filename: 'magic-tanker-3d-pelvis.test.js' });
const renderer = sandbox.window.LimiarMagicTanker3D;
assert.equal(typeof renderer.samplePelvisPose, 'function', 'A pelve deve oferecer amostragem independente.');

const idle = renderer.samplePelvisPose(Math.PI * 0.4, 0, 0);
for (const value of [...idle.translation, ...idle.quaternion]) {
  assert.ok(Number.isFinite(value), 'A transformação da pelve precisa permanecer finita.');
}
assert.ok(Array.from(idle.translation).every(value => Math.abs(value) < 1e-12), 'A pelve deve voltar ao centro quando o movimento termina.');
assert.ok(Math.abs(idle.axialTwist) < 1e-8, 'O quadril não pode continuar girando parado.');
assert.ok(Math.abs(idle.sideTilt) < 1e-8, 'A pelve deve neutralizar a inclinação lateral em repouso.');
assert.ok(Math.abs(idle.forwardTilt) < 1e-8, 'A pelve deve neutralizar a inclinação sagital em repouso.');

// Apoio alternado: o centro da pelve desloca-se para a perna que sustenta peso.
const walkLeftSupport = renderer.samplePelvisPose(Math.PI * 0.5, 0, 1);
const walkRightSupport = renderer.samplePelvisPose(Math.PI * 1.5, 0, 1);
assert.ok(walkLeftSupport.leftSupport > 0.95 && walkLeftSupport.rightSupport < 0.01,
  'A fase de apoio esquerdo deve ser identificada de forma inequívoca.');
assert.ok(walkRightSupport.rightSupport > 0.95 && walkRightSupport.leftSupport < 0.01,
  'A fase oposta deve transferir a sustentação para a perna direita.');
assert.ok(walkLeftSupport.lateralShift < 0 && walkRightSupport.lateralShift > 0,
  'A pelve deve acompanhar lateralmente a perna de apoio.');
assert.ok(walkLeftSupport.sideTilt < 0 && walkRightSupport.sideTilt > 0,
  'A queda pélvica deve acompanhar a troca de apoio sem inversão abrupta.');
assert.ok(walkLeftSupport.axialTwist > 0 && walkRightSupport.axialTwist < 0,
  'A pelve deve alternar a rotação axial ao longo da passada.');

// Corrida tem maior amplitude, mas não transforma o quadril num balanço exagerado.
const runLeftSupport = renderer.samplePelvisPose(Math.PI * 0.5, 1, 1);
const runRightSupport = renderer.samplePelvisPose(Math.PI * 1.5, 1, 1);
assert.ok(Math.abs(runLeftSupport.lateralShift) > Math.abs(walkLeftSupport.lateralShift),
  'A corrida deve usar uma transferência de peso ligeiramente maior que a caminhada.');
assert.ok(Math.abs(runLeftSupport.axialTwist) > Math.abs(walkLeftSupport.axialTwist),
  'A rotação axial da pelve deve acompanhar a passada mais vigorosa da corrida.');
assert.ok(runLeftSupport.stanceRatio < walkLeftSupport.stanceRatio,
  'A pelve deve usar a janela de apoio mais curta da corrida.');
assert.ok(runLeftSupport.lateralShift < 0 && runRightSupport.lateralShift > 0,
  'O sentido da transferência de peso deve permanecer coerente na corrida.');

// Transição para repouso escala toda a pose, inclusive a orientação.
const halfBlend = renderer.samplePelvisPose(Math.PI * 0.5, 0.5, 0.5);
const fullBlend = renderer.samplePelvisPose(Math.PI * 0.5, 0.5, 1);
assert.ok(Math.abs(halfBlend.lateralShift - fullBlend.lateralShift * 0.5) < 1e-8,
  'A transição de caminhada para repouso deve reduzir o deslocamento sem salto.');
assert.ok(Math.abs(halfBlend.axialTwist - fullBlend.axialTwist * 0.5) < 1e-8,
  'A rotação deve acompanhar o mesmo blend suave de movimento.');

// A fase + 180° inverte os lados; ao fechar o ciclo, a pose retorna ao ponto inicial.
const opposite = renderer.samplePelvisPose(Math.PI * 1.5, 0.35, 1);
const current = renderer.samplePelvisPose(Math.PI * 0.5, 0.35, 1);
assert.ok(Math.abs(opposite.lateralShift + current.lateralShift) < 1e-6,
  'Meio ciclo depois, a transferência lateral deve trocar de lado.');
assert.ok(Math.abs(opposite.axialTwist + current.axialTwist) < 1e-6,
  'A rotação axial deve alternar com a perna contrária.');
const start = renderer.samplePelvisPose(0, 0.75, 1);
const end = renderer.samplePelvisPose(Math.PI * 2 - 1e-6, 0.75, 1);
assert.ok(Math.abs(start.lateralShift - end.lateralShift) < 0.00001,
  'A pelve deve fechar o ciclo sem teleporte na volta ao primeiro quadro.');
assert.ok(Math.abs(start.sideTilt - end.sideTilt) < 0.00001,
  'A inclinação lateral deve ser contínua na emenda do ciclo.');

for (let index = 0; index <= 200; index++) {
  const phase = index / 200 * Math.PI * 2;
  for (const runBlend of [0, 0.5, 1]) {
    for (const movementBlend of [0, 0.25, 0.5, 1]) {
      const pose = renderer.samplePelvisPose(phase, runBlend, movementBlend);
      assert.ok(pose.leftSupport >= 0 && pose.leftSupport <= 1, 'A carga esquerda deve permanecer normalizada.');
      assert.ok(pose.rightSupport >= 0 && pose.rightSupport <= 1, 'A carga direita deve permanecer normalizada.');
      assert.ok(pose.lateralShift >= -0.04 && pose.lateralShift <= 0.04,
        'A translação lateral deve manter amplitude humana e controlada.');
      assert.ok(Math.abs(pose.sideTilt) < 0.06 && Math.abs(pose.axialTwist) < 0.06,
        'As rotações da pelve não podem exagerar nem quebrar a silhueta.');
      assert.ok(pose.quaternion.every(Number.isFinite) && pose.translation.every(Number.isFinite),
        'O quaternion e a translação precisam permanecer finitos em todas as fases.');
    }
  }
}

assert.match(source, /function applyPelvisPose\(/,
  'A pelve deve transformar a posição articular, não apenas animar a malha da cintura.');
assert.match(source, /const hip = applyPelvisPose\(/,
  'As coxas precisam estar conectadas aos pontos de quadril transformados.');
assert.match(source, /activeLocalBodyQuaternion/,
  'A hierarquia corporal deve combinar a rotação pélvica e a compensação torácica.');
assert.match(source, /-pelvisPose\.axialTwist \* 0\.42/,
  'O tronco deve contrabalançar parcialmente a rotação axial da pelve.');

console.log('PASSOU: dinâmica pélvica, transferência de apoio, inclinação lateral, rotação axial, transição de repouso e hierarquia do rig.');
