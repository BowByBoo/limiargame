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
vm.runInNewContext(source, sandbox, { filename: 'magic-tanker-3d-abdomen.test.js' });
const renderer = sandbox.window.LimiarMagicTanker3D;
assert.equal(typeof renderer.sampleAbdomenPose, 'function', 'O abdômen deve oferecer amostragem sem WebGL.');

const idleAtStart = renderer.sampleAbdomenPose(0, 0, 0, 0);
const idleBreathing = renderer.sampleAbdomenPose(0, 0, 0, 900);
assert.equal(idleAtStart.forwardFlex, 0, 'O abdômen não deve permanecer flexionado em repouso.');
assert.ok(Math.abs(idleAtStart.lateralBend) < 1e-12, 'A inclinação lateral deve neutralizar em repouso.')
assert.ok(Math.abs(idleAtStart.axialCounterRotation) < 1e-12, 'A contrarrotação deve cessar em repouso.')
assert.ok(Math.abs(idleBreathing.breath) > 0.001, 'A respiração deve continuar sutilmente em repouso.');
assert.ok(Math.abs(idleBreathing.forwardFlex) < 1e-12, 'A respiração não deve reativar o ciclo de passada parado.');

const walkLeft = renderer.sampleAbdomenPose(Math.PI * 0.5, 0, 1, 1200);
const walkRight = renderer.sampleAbdomenPose(Math.PI * 1.5, 0, 1, 1200);
const runLeft = renderer.sampleAbdomenPose(Math.PI * 0.5, 1, 1, 1200);
const runRight = renderer.sampleAbdomenPose(Math.PI * 1.5, 1, 1, 1200);
assert.ok(walkLeft.leftSupport > 0.95 && walkLeft.rightSupport < 0.01,
  'A flexão deve reconhecer o apoio esquerdo na fase correspondente.');
assert.ok(walkRight.rightSupport > 0.95 && walkRight.leftSupport < 0.01,
  'A flexão deve reconhecer o apoio direito na fase oposta.');
assert.ok(walkLeft.lateralBend > 0 && walkRight.lateralBend < 0,
  'O abdômen deve compensar o deslocamento lateral da pelve.');
assert.ok(walkLeft.axialCounterRotation < 0 && walkRight.axialCounterRotation > 0,
  'A região abdominal deve contrabalançar a rotação da pelve.');
assert.ok(runLeft.forwardFlex > walkLeft.forwardFlex,
  'A corrida deve usar flexão de core mais ativa que a caminhada.');
assert.ok(runLeft.brace > 0.5 && runRight.brace > 0.5,
  'O core deve estabilizar o tronco durante o apoio na corrida.');
assert.ok(runLeft.impact >= 0 && runLeft.propulsion >= 0 && runLeft.flightPulse >= 0,
  'O core deve distinguir impacto, impulsão e suspensão na corrida.');
assert.ok(Math.abs(runLeft.lowerPlatePitch) > Math.abs(walkLeft.lowerPlatePitch) * 0.5,
  'A placa inferior deve acompanhar a flexão transmitida pela pelve.');

assert.ok(runLeft.impact > 0 || runRight.impact > 0,
  'A corrida deve produzir resposta abdominal identificável no contato.');
assert.ok(runLeft.depthScale < walkLeft.depthScale,
  'O core deve comprimir um pouco mais na corrida do que na caminhada.');
assert.ok(runLeft.flightPulse >= 0 && runLeft.flightPulse <= 1,
  'A suspensão deve permanecer limitada e acompanhar o perfil de corrida.');
assert.ok(runLeft.depthScale < 1 && runLeft.heightScale < 1,
  'A parede abdominal deve comprimir sutilmente sob carga.');

// Corrida, caminhada e estados intermediários devem permanecer finitos e
// anatômicos durante todo o ciclo, inclusive nas emendas entre passadas.
for (let index = 0; index <= 300; index++) {
  const phase = index / 300 * Math.PI * 2;
  for (const runBlend of [0, 0.5, 1]) {
    for (const movementBlend of [0, 0.25, 0.5, 1]) {
      const pose = renderer.sampleAbdomenPose(phase, runBlend, movementBlend, 2450);
      for (const value of [
        pose.breath, pose.brace, pose.forwardFlex, pose.lateralBend,
        pose.axialCounterRotation, pose.verticalCompression, pose.impact,
        pose.propulsion, pose.flightPulse, pose.widthScale, pose.heightScale,
        pose.depthScale, pose.upperPlatePitch, pose.middlePlatePitch,
        pose.lowerPlatePitch, ...pose.plateVerticalOffsets, ...pose.translation, ...pose.quaternion
      ]) assert.ok(Number.isFinite(value), 'Todos os parâmetros do abdômen devem ser finitos.');
      assert.ok(pose.widthScale >= 0.99 && pose.widthScale <= 1.01,
        'A expansão lateral do core deve permanecer discreta.');
      assert.ok(pose.heightScale >= 0.975 && pose.heightScale <= 1.01,
        'A compressão vertical do abdômen deve respeitar limites anatômicos.');
      assert.ok(pose.depthScale >= 0.965 && pose.depthScale <= 1.01,
        'A expansão/contração frontal deve ser sutil.');
      assert.ok(Math.abs(pose.forwardFlex) < 0.06 && Math.abs(pose.lateralBend) < 0.04,
        'A flexão e a inclinação não podem deformar excessivamente a silhueta.');
      assert.ok(Math.abs(pose.axialCounterRotation) < 0.035,
        'A contrarrotação abdominal deve permanecer controlada.');
      assert.ok(Math.abs(pose.upperPlatePitch) < 0.015 && Math.abs(pose.middlePlatePitch) < 0.015 && Math.abs(pose.lowerPlatePitch) < 0.025,
        'As lâminas segmentadas devem manter pequenos ângulos de articulação.');
    }
  }
}

for (const runBlend of [0, 0.5, 1]) {
  const start = renderer.sampleAbdomenPose(0, runBlend, 1, 3333);
  const end = renderer.sampleAbdomenPose(Math.PI * 2 - 1e-8, runBlend, 1, 3333);
  for (const key of [
    'brace', 'impact', 'propulsion', 'forwardFlex', 'lateralBend', 'axialCounterRotation',
    'widthScale', 'heightScale', 'depthScale', 'upperPlatePitch',
    'middlePlatePitch', 'lowerPlatePitch'
  ]) {
    assert.ok(Math.abs(start[key] - end[key]) < 1e-5,
      `O parâmetro ${key} deve fechar o ciclo sem salto.`);
  }
}

const idle = renderer.sampleAbdomenPose(Math.PI * 0.5, 0, 0, 2400);
assert.ok(Math.abs(idle.translation[0]) < 1e-12 && Math.abs(idle.translation[1] - idle.breath * 0.10) < 1e-9,
  'O movimento do abdômen deve voltar ao centro, mantendo apenas a respiração.');

assert.match(source, /function transformAbdomenPoint\(/,
  'O rig deve possuir transformação abdominal independente entre pelve e tórax.');
assert.match(source, /function drawAbdomenRegion\(/,
  'A geometria abdominal deve ser desenhada como uma região própria.');
assert.match(source, /drawAbdomenRegion\(yaw, abdomenPose/,
  'A região abdominal deve receber a pose dinâmica no ciclo do personagem.');
assert.match(source, /abdomen:\s*\{ position:/,
  'O abdômen precisa ter ponto de encaixe para futuras peças de equipamento.');

console.log('PASSOU: respiração, bracing, flexão, inclinação, contrarrotação, placas segmentadas, continuidade e perfil masculino do abdômen.');
