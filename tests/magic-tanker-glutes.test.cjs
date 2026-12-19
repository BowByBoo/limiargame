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
vm.runInNewContext(source, sandbox, { filename: 'magic-tanker-glutes.test.js' });
const renderer = sandbox.window.LimiarMagicTanker3D;
assert.equal(typeof renderer.sampleGlutePose, 'function', 'A região glútea deve possuir amostragem própria.');

const idle = renderer.sampleGlutePose(Math.PI * 0.7, 0, 0);
for (const side of [idle.left, idle.right]) {
  for (const key of ['support', 'landing', 'propulsion', 'swingRecovery', 'engaged', 'compression',
    'widthScale', 'heightScale', 'depthScale', 'verticalOffset', 'posteriorOffset', 'lateralOffset', 'pitch', 'roll']) {
    assert.ok(Number.isFinite(side[key]), `O parâmetro ${key} deve permanecer finito.`);
  }
  assert.equal(side.widthScale, 1, 'A forma deve voltar à largura neutra quando parado.');
  assert.equal(side.heightScale, 1, 'A forma deve voltar à altura neutra quando parado.');
  assert.equal(side.depthScale, 1, 'A forma deve voltar à profundidade neutra quando parado.');
  assert.ok(Math.abs(side.verticalOffset) < 1e-12, 'O deslocamento vertical deve cessar em repouso.');
  assert.ok(Math.abs(side.posteriorOffset) < 1e-12, 'O movimento posterior deve cessar em repouso.');
  assert.ok(Math.abs(side.pitch) < 1e-12, 'A rotação sagital deve cessar em repouso.');
  assert.ok(Math.abs(side.roll) < 1e-12, 'A rotação lateral deve cessar em repouso.');
}

// A fase esquerda/direita deve seguir exatamente a mesma distribuição de
// apoio que a pelve e as pernas, sem criar um oscilador independente.
const walkLeft = renderer.sampleGlutePose(Math.PI * 0.5, 0, 1);
const walkRight = renderer.sampleGlutePose(Math.PI * 1.5, 0, 1);
const pelvisLeft = renderer.samplePelvisPose(Math.PI * 0.5, 0, 1);
assert.ok(walkLeft.left.support > 0.95 && walkLeft.right.support < 0.01,
  'A metade esquerda deve responder ao apoio esquerdo.');
assert.ok(walkRight.right.support > 0.95 && walkRight.left.support < 0.01,
  'A metade direita deve responder ao apoio oposto.');
assert.ok(Math.abs(walkLeft.left.support - pelvisLeft.leftSupport) < 1e-8,
  'A carga muscular precisa permanecer sincronizada com a carga pélvica.');
assert.ok(walkLeft.left.engaged > walkLeft.right.engaged,
  'O lado que sustenta o peso deve apresentar maior ativação.');
assert.ok(walkLeft.left.compression > walkLeft.right.compression,
  'A compressão sutil deve acompanhar a perna de apoio.');

// Meio ciclo depois, os perfis funcionais trocam de lado de forma espelhada.
for (const key of ['support', 'landing', 'propulsion', 'swingRecovery', 'engaged', 'compression',
  'widthScale', 'heightScale', 'depthScale', 'verticalOffset', 'posteriorOffset', 'pitch']) {
  assert.ok(Math.abs(walkLeft.left[key] - walkRight.right[key]) < 1e-7,
    `O parâmetro ${key} deve trocar de lado ao longo de meio ciclo.`);
  assert.ok(Math.abs(walkLeft.right[key] - walkRight.left[key]) < 1e-7,
    `O parâmetro ${key} deve trocar de lado na fase oposta.`);
}
assert.ok(Math.abs(walkLeft.left.roll + walkRight.right.roll) < 1e-7,
  'A inclinação lateral deve espelhar a anatomia sem inverter a carga.');

// A corrida tem compressão e resposta de extensão um pouco maiores, mas
// permanece dentro de uma deformação compacta, apropriada ao corpo masculino.
const walkPushOffPhase = Math.PI * 2 * renderer.gaitProfile(0).stanceRatio * 0.78;
const runPushOffPhase = Math.PI * 2 * renderer.gaitProfile(1).stanceRatio * 0.78;
const walkPushOff = renderer.sampleGlutePose(walkPushOffPhase, 0, 1);
const runLeft = renderer.sampleGlutePose(runPushOffPhase, 1, 1);
assert.ok(runLeft.left.depthScale > walkPushOff.left.depthScale,
  'A corrida deve intensificar discretamente a resposta de volume.');
assert.ok(runLeft.left.compression > walkPushOff.left.compression,
  'A corrida deve apresentar resposta de carga maior que a caminhada.');
assert.ok(runLeft.left.pitch > walkPushOff.left.pitch,
  'A extensão terminal deve acompanhar a passada mais vigorosa.');

// Testa limites durante ciclos contínuos e blend caminhada/corrida/repouso.
for (let index = 0; index <= 400; index++) {
  const phase = index / 400 * Math.PI * 2;
  for (const runBlend of [0, 0.5, 1]) {
    for (const movementBlend of [0, 0.25, 0.5, 1]) {
      const pose = renderer.sampleGlutePose(phase, runBlend, movementBlend);
      for (const side of [pose.left, pose.right]) {
        assert.ok(side.widthScale >= 0.97 && side.widthScale <= 1.04, 'A largura deve permanecer anatômica e controlada.');
        assert.ok(side.heightScale >= 0.94 && side.heightScale <= 1.02, 'A compressão vertical não pode exagerar.');
        assert.ok(side.depthScale >= 0.97 && side.depthScale <= 1.04, 'A profundidade deve permanecer estável.');
        assert.ok(Math.abs(side.pitch) < 0.04 && Math.abs(side.roll) < 0.02,
          'As rotações secundárias não podem deformar a silhueta.');
        assert.ok(Math.abs(side.verticalOffset) < 0.006 && Math.abs(side.posteriorOffset) < 0.006,
          'Os deslocamentos secundários devem permanecer discretos.');
      }
    }
  }
}
const start = renderer.sampleGlutePose(0, 0.65, 1);
const end = renderer.sampleGlutePose(Math.PI * 2 - 1e-8, 0.65, 1);
for (const key of ['widthScale', 'heightScale', 'depthScale', 'verticalOffset', 'posteriorOffset', 'pitch', 'roll']) {
  assert.ok(Math.abs(start.left[key] - end.left[key]) < 1e-6,
    `O parâmetro ${key} deve fechar o ciclo sem salto.`);
}

assert.match(source, /MASCULINE_GLUTE_PROFILE/,
  'A etapa atual deve preservar o perfil anatômico masculino como referência explícita.');
assert.match(source, /function drawGlutealRegion\(/,
  'A geometria glútea deve ser desenhada como região integrada ao rig.');
assert.match(source, /drawGlutealRegion\(yaw, glutePose/,
  'A região glútea deve receber a pose dinâmica no ciclo principal do personagem.');

console.log('PASSOU: perfil masculino da região glútea, compressão de apoio, extensão, retorno neutro, simetria e continuidade entre caminhada/corrida.');
