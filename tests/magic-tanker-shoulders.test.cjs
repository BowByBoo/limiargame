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
vm.runInNewContext(source, sandbox, { filename: 'magic-tanker-shoulders.test.js' });
const renderer = sandbox.window.LimiarMagicTanker3D;
assert.equal(typeof renderer.sampleShoulderPose, 'function', 'Os ombros devem possuir amostragem biomecânica própria.');

const idleChest = renderer.sampleChestPose(0.8, 0, 0, 1600);
const idle = renderer.sampleShoulderPose(0.8, 0, 0, 1600, idleChest);
assert.equal(idle.movementBlend, 0, 'Os ombros devem reconhecer o repouso.');
for (const side of [idle.left, idle.right]) {
  assert.ok(Math.abs(side.pitch) < 1e-12, 'A flexão dos ombros deve cessar em repouso.');
  assert.ok(Math.abs(side.abduction) < 1e-12, 'A abdução deve cessar em repouso.');
  assert.ok(Math.abs(side.axial) < 1e-12, 'A rotação escapular deve cessar em repouso.');
  assert.ok(Math.abs(side.translation[0]) < 1e-12 && Math.abs(side.translation[2]) < 1e-12, 'Não deve haver deriva lateral ou frontal em repouso.');
  assert.ok(Math.abs(side.translation[1]) < 0.001, 'Apenas a elevação respiratória mínima é permitida em repouso.');
  assert.ok(Math.abs(Math.hypot(...side.quaternion) - 1) < 1e-6, 'O quaternion deve permanecer normalizado.');
}

const walk = renderer.sampleShoulderPose(Math.PI * 0.5, 0, 1, 2200);
assert.ok(walk.left.support > 0.95 && walk.right.support < 0.01,
  'O ombro deve ler o apoio da passada correspondente.');
assert.ok(walk.right.armDrive > 0.20 && walk.left.armDrive < -0.20,
  'Os braços devem contrabalançar alternadamente a passada.');
assert.ok(Math.abs(walk.left.pitch) > 0.02 && Math.abs(walk.right.pitch) > 0.02,
  'A articulação escapuloumeral deve participar da caminhada.');
assert.ok(walk.left.abduction * walk.right.abduction < 0,
  'A pequena abdução deve espelhar os lados esquerdo e direito.');

const run = renderer.sampleShoulderPose(Math.PI * 0.5, 1, 1, 2200);
assert.ok(Math.abs(run.left.pitch) > Math.abs(walk.left.pitch),
  'A corrida deve ter maior amplitude de flexão escapuloumeral que a caminhada.');
assert.ok(Math.abs(run.right.pitch) > Math.abs(walk.right.pitch),
  'A corrida deve aumentar também a amplitude do ombro oposto.');
assert.ok(run.left.shoulderLift >= 0 && run.left.shoulderLift < 0.02,
  'A elevação escapular deve permanecer sutil e anatômica.');

for (let index = 0; index <= 480; index++) {
  const phase = index / 480 * Math.PI * 2;
  for (const runBlend of [0, 0.35, 0.7, 1]) {
    for (const movementBlend of [0, 0.2, 0.5, 1]) {
      const pose = renderer.sampleShoulderPose(phase, runBlend, movementBlend, 3500);
      for (const side of [pose.left, pose.right]) {
        for (const value of [
          side.armDrive, side.support, side.oppositeSupport, side.pitch,
          side.abduction, side.axial, side.shoulderLift,
          ...side.pivot, ...side.translation, ...side.quaternion
        ]) assert.ok(Number.isFinite(value), 'Todas as amostras dos ombros devem ser finitas.');
        assert.ok(Math.abs(side.pitch) < 0.20, 'A flexão do ombro deve respeitar limites biomecânicos.');
        assert.ok(Math.abs(side.abduction) < 0.14, 'A abdução não deve abrir os braços excessivamente.');
        assert.ok(Math.abs(side.axial) < 0.08, 'A rotação axial escapular deve permanecer controlada.');
        assert.ok(Math.abs(Math.hypot(...side.quaternion) - 1) < 1e-5, 'O quaternion escapular deve ser normalizado.');
      }
    }
  }
}

for (const runBlend of [0, 0.5, 1]) {
  const start = renderer.sampleShoulderPose(0, runBlend, 1, 1900);
  const end = renderer.sampleShoulderPose(Math.PI * 2 - 1e-8, runBlend, 1, 1900);
  for (const sideName of ['left', 'right']) {
    for (const key of ['armDrive', 'support', 'pitch', 'abduction', 'axial', 'shoulderLift']) {
      assert.ok(Math.abs(start[sideName][key] - end[sideName][key]) < 1e-5,
        `A pose ${sideName}.${key} deve fechar o ciclo sem salto.`);
    }
    for (let index = 0; index < 3; index++) {
      assert.ok(Math.abs(start[sideName].translation[index] - end[sideName].translation[index]) < 1e-5,
        'A translação do ombro deve fechar o ciclo.');
    }
  }
}

const slots = renderer.getAttachmentPoints();
assert.ok(slots.shoulders && slots.leftShoulder && slots.rightShoulder,
  'A armadura deve poder equipar um conjunto ou cada ombreira separadamente.');
assert.equal(slots.leftShoulder.bone, 'leftShoulder');
assert.equal(slots.rightShoulder.bone, 'rightShoulder');
assert.match(source, /function transformShoulderPoint\(/,
  'A cadeia de cada ombro deve possuir transformação independente.');
assert.match(source, /function drawShoulderRegion\(/,
  'A anatomia e a ombreira devem ser renderizadas como região dedicada.');
assert.match(source, /function drawShoulderEllipsoid\(/,
  'Os volumes do ombro devem acompanhar o pivô escapular.');
assert.match(source, /function drawShoulderSegment\(/,
  'As placas e segmentos dos ombros devem acompanhar sua articulação.');
assert.match(source, /drawShoulderRegion\(yaw, leftShoulderPose, -1[\s\S]*?drawShoulderRegion\(yaw, rightShoulderPose, 1/,
  'As ombreiras esquerda e direita devem usar poses independentes.');
assert.match(source, /drawShoulderSegment\(leftShoulder, leftElbow[\s\S]*?drawShoulderSegment\(rightShoulder, rightElbow/,
  'Os braços devem estar conectados aos mesmos pivôs que movem as ombreiras.');

console.log('PASSOU: ombros masculinos, deltoides, escápulas, ombreiras articuladas, contrabalanço dos braços, encaixes independentes e continuidade de caminhada/corrida.');
