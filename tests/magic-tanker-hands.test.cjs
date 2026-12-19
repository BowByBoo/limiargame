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
  performance: { now: () => 0 },
  console
};
vm.runInNewContext(source, sandbox, { filename: 'magic-tanker-hands.test.js' });
const renderer = sandbox.window.LimiarMagicTanker3D;
assert.equal(typeof renderer.sampleHandPose, 'function', 'As mãos precisam ter amostragem biomecânica própria.');

const idleForearm = renderer.sampleForearmPose(0.5, 1, 0, 0, 1500);
const idle = renderer.sampleHandPose(0.5, 1, 0, 0, 1500, idleForearm, 0);
assert.equal(idle.movementBlend, 0, 'A mão deve reconhecer repouso.');
assert.equal(idle.gripStrength, 0, 'A mão vazia não deve manter uma pegada forçada.');
assert.ok(idle.fingerCurl.every(value => value >= 0.08 && value < 0.22), 'Os dedos devem repousar ligeiramente curvados.');
assert.ok(idle.thumbOpposition < 0.25, 'O polegar deve relaxar quando não segura um objeto.');

const phase = Math.PI * 0.5;
const walkForearm = renderer.sampleForearmPose(phase, 1, 0, 1, 2200);
const runForearm = renderer.sampleForearmPose(phase, 1, 1, 1, 2200);
const walkGrip = renderer.sampleHandPose(phase, 1, 0, 1, 2200, walkForearm, 0.98);
const runGrip = renderer.sampleHandPose(phase, 1, 1, 1, 2200, runForearm, 0.98);
const relaxedLeft = renderer.sampleHandPose(phase, -1, 1, 1, 2200,
  renderer.sampleForearmPose(phase, -1, 1, 1, 2200), 0.16);
assert.ok(walkGrip.fingerCurl.every(value => value > 0.72), 'A mão armada deve fechar os dedos em torno do cabo.');
assert.ok(walkGrip.thumbOpposition > 0.85, 'O polegar deve fazer oposição para travar a pegada.');
assert.ok(runGrip.palmTension >= walkGrip.palmTension, 'A corrida deve aumentar discretamente a estabilização da pegada.');
assert.ok(relaxedLeft.fingerCurl.every(value => value < walkGrip.fingerCurl[0]), 'A mão livre deve permanecer mais relaxada que a mão armada.');
assert.ok(Math.abs(walkGrip.handRoll) < 0.15, 'A rotação da mão deve permanecer controlada.');

for (let index = 0; index <= 720; index++) {
  const gaitPhase = index / 720 * Math.PI * 2;
  for (const runBlend of [0, 0.25, 0.5, 0.75, 1]) {
    for (const movementBlend of [0, 0.15, 0.5, 1]) {
      for (const side of [-1, 1]) {
        const forearm = renderer.sampleForearmPose(gaitPhase, side, runBlend, movementBlend, 3300);
        for (const grip of [0, 0.16, 0.72, 0.98]) {
          const pose = renderer.sampleHandPose(gaitPhase, side, runBlend, movementBlend, 3300, forearm, grip);
          for (const value of [
            pose.side, pose.runBlend, pose.movementBlend, pose.gripStrength, pose.drive,
            ...pose.fingerCurl, pose.thumbOpposition, pose.thumbCurl, pose.fingerSpread,
            pose.wristFlexion, pose.wristDeviation, pose.handRoll, pose.palmTension,
            pose.restingTone, pose.breath
          ]) assert.ok(Number.isFinite(value), 'Todas as propriedades da mão devem permanecer finitas.');
          assert.equal(pose.fingerCurl.length, 4, 'Cada mão precisa de quatro dedos articulados.');
          assert.ok(pose.fingerCurl.every(value => value >= 0 && value <= 1));
          assert.ok(pose.thumbOpposition >= 0 && pose.thumbOpposition <= 1);
          assert.ok(pose.thumbCurl >= 0 && pose.thumbCurl <= 1);
          assert.ok(pose.fingerSpread >= 0 && pose.fingerSpread <= 0.011);
          assert.ok(Math.abs(pose.handRoll) < 0.15);
          assert.ok(pose.palmTension >= 0 && pose.palmTension <= 1);
        }
      }
    }
  }
}

for (const side of [-1, 1]) {
  for (const runBlend of [0, 0.5, 1]) {
    const forearmA = renderer.sampleForearmPose(0, side, runBlend, 1, 1900);
    const forearmB = renderer.sampleForearmPose(Math.PI * 2 - 1e-8, side, runBlend, 1, 1900);
    const start = renderer.sampleHandPose(0, side, runBlend, 1, 1900, forearmA, 0.94);
    const end = renderer.sampleHandPose(Math.PI * 2 - 1e-8, side, runBlend, 1, 1900, forearmB, 0.94);
    for (const key of ['thumbOpposition', 'thumbCurl', 'fingerSpread', 'wristFlexion', 'wristDeviation', 'handRoll', 'palmTension']) {
      assert.ok(Math.abs(start[key] - end[key]) < 1e-5, `${key} deve fechar o ciclo sem salto.`);
    }
    for (let digit = 0; digit < 4; digit++) {
      assert.ok(Math.abs(start.fingerCurl[digit] - end.fingerCurl[digit]) < 1e-5,
        'A flexão de cada dedo deve fechar o ciclo.');
    }
  }
}

const slots = renderer.getAttachmentPoints();
for (const slot of ['hands', 'leftHand', 'rightHand', 'leftPalm', 'rightPalm', 'leftGauntlet', 'rightGauntlet', 'mainHand', 'offHand']) {
  assert.ok(slots[slot], `O encaixe ${slot} deve existir.`);
}
assert.equal(slots.leftPalm.bone, 'leftPalm');
assert.equal(slots.rightPalm.bone, 'rightPalm');
assert.equal(slots.leftGauntlet.bone, 'leftHand');
assert.equal(slots.rightGauntlet.bone, 'rightHand');
assert.match(source, /function drawHandRegion\(/, 'A mão precisa de renderização procedural própria.');
assert.match(source, /drawHandRegion\(yaw,[\s\S]*?leftWrist[\s\S]*?drawHandRegion\(yaw,[\s\S]*?rightWrist/,
  'As duas mãos devem seguir os punhos correspondentes.');
assert.match(source, /drawHandRegion\(yaw,[\s\S]*?drawSword\(yaw, rightWrist/,
  'A mão deve ser desenhada depois da arma para envolver visualmente o cabo.');

console.log('PASSOU: palmas, quatro dedos articulados, polegar opositor, pegada da arma, mãos livres e encaixes modulares.');
