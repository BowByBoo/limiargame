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
vm.runInNewContext(source, sandbox, { filename: 'magic-tanker-forearms.test.js' });
const renderer = sandbox.window.LimiarMagicTanker3D;
assert.equal(typeof renderer.sampleForearmPose, 'function', 'Os antebraços devem possuir amostragem biomecânica própria.');

const idleChest = renderer.sampleChestPose(0.4, 0, 0, 1500);
const idleShoulders = renderer.sampleShoulderPose(0.4, 0, 0, 1500, idleChest);
const idleUpper = renderer.sampleUpperArmPose(0.4, 1, 0, 0, 1500, idleShoulders.right);
const idle = renderer.sampleForearmPose(0.4, 1, 0, 0, 1500, idleUpper, idleShoulders.right);
assert.equal(idle.movementBlend, 0, 'O antebraço deve reconhecer repouso.');
assert.equal(idle.flexorTension, 0, 'Os flexores devem relaxar em repouso.');
assert.equal(idle.extensorTension, 0, 'Os extensores devem relaxar em repouso.');
assert.equal(idle.brachioradialisTension, 0, 'O braquiorradial deve relaxar em repouso.');
assert.equal(idle.flexorBulge, 1, 'O flexor deve retornar ao volume neutro.');
assert.equal(idle.extensorBulge, 1, 'O extensor deve retornar ao volume neutro.');
assert.ok(Math.abs(idle.pronation) < 1e-12, 'A pronação deve cessar em repouso.');

const phase = Math.PI * 0.5;
const walkShoulders = renderer.sampleShoulderPose(phase, 0, 1, 2200, renderer.sampleChestPose(phase, 0, 1, 2200));
const walkUpperRight = renderer.sampleUpperArmPose(phase, 1, 0, 1, 2200, walkShoulders.right);
const walkUpperLeft = renderer.sampleUpperArmPose(phase, -1, 0, 1, 2200, walkShoulders.left);
const walkRight = renderer.sampleForearmPose(phase, 1, 0, 1, 2200, walkUpperRight, walkShoulders.right);
const walkLeft = renderer.sampleForearmPose(phase, -1, 0, 1, 2200, walkUpperLeft, walkShoulders.left);
assert.ok(walkRight.flexorTension > walkRight.extensorTension,
  'O antebraço da fase de recuperação deve ativar relativamente mais os flexores.');
assert.ok(walkLeft.extensorTension > walkLeft.flexorTension,
  'O antebraço do lado em extensão deve ativar relativamente mais os extensores.');
assert.ok(walkRight.wristOffset[2] > walkLeft.wristOffset[2],
  'O alcance do punho deve acompanhar o balanço alternado dos braços.');
assert.ok(walkRight.elbowFlexion > 0.15 && walkRight.elbowFlexion < 0.72,
  'A caminhada deve manter flexão funcional sem prender o braço em ângulo excessivo.');

const runShoulders = renderer.sampleShoulderPose(phase, 1, 1, 2200, renderer.sampleChestPose(phase, 1, 1, 2200));
const runUpperRight = renderer.sampleUpperArmPose(phase, 1, 1, 1, 2200, runShoulders.right);
const runRight = renderer.sampleForearmPose(phase, 1, 1, 1, 2200, runUpperRight, runShoulders.right);
assert.ok(runRight.elbowFlexion > walkRight.elbowFlexion,
  'A corrida deve manter o cotovelo mais flexionado que a caminhada.');
assert.ok(runRight.pronation > walkRight.pronation,
  'A corrida deve produzir estabilização rotacional ligeiramente maior.');
assert.ok(runRight.flexorBulge >= walkRight.flexorBulge,
  'O flexor pode apresentar maior ativação na corrida, sem exagero de volume.');

for (let index = 0; index <= 720; index++) {
  const gaitPhase = index / 720 * Math.PI * 2;
  for (const runBlend of [0, 0.25, 0.5, 0.75, 1]) {
    for (const movementBlend of [0, 0.15, 0.5, 1]) {
      const chest = renderer.sampleChestPose(gaitPhase, runBlend, movementBlend, 3300);
      const shoulders = renderer.sampleShoulderPose(gaitPhase, runBlend, movementBlend, 3300, chest);
      for (const side of [-1, 1]) {
        const shoulder = side < 0 ? shoulders.left : shoulders.right;
        const upper = renderer.sampleUpperArmPose(gaitPhase, side, runBlend, movementBlend, 3300, shoulder);
        const pose = renderer.sampleForearmPose(gaitPhase, side, runBlend, movementBlend, 3300, upper, shoulder);
        for (const value of [
          pose.side, pose.runBlend, pose.movementBlend, pose.drive, pose.forwardDrive,
          pose.backwardDrive, pose.support, pose.oppositeSupport, pose.impact,
          pose.forearmLength, ...pose.wristOffset, pose.elbowFlexion,
          pose.flexorTension, pose.extensorTension, pose.brachioradialisTension,
          pose.flexorBulge, pose.extensorBulge, pose.brachioradialisBulge,
          pose.pronation, pose.wristCounterRotation, pose.radialDeviation,
          pose.forearmTwist, pose.restingTone
        ]) assert.ok(Number.isFinite(value), 'Todas as amostras do antebraço devem permanecer finitas.');
        assert.ok(pose.wristOffset[0] * side > 0, 'O punho deve manter o afastamento lateral correto.');
        assert.ok(pose.wristOffset[1] < 0, 'O punho deve permanecer abaixo do cotovelo.');
        assert.ok(pose.wristOffset[2] >= 0.05 && pose.wristOffset[2] <= 0.24, 'O alcance sagital deve respeitar limites anatômicos.');
        assert.ok(pose.elbowFlexion >= 0.12 && pose.elbowFlexion < 0.90, 'A flexão do cotovelo deve permanecer controlada.');
        assert.ok(pose.flexorTension >= 0 && pose.flexorTension <= 1);
        assert.ok(pose.extensorTension >= 0 && pose.extensorTension <= 1);
        assert.ok(pose.brachioradialisTension >= 0 && pose.brachioradialisTension <= 1);
        assert.ok(pose.flexorBulge >= 1 && pose.flexorBulge <= 1.025);
        assert.ok(pose.extensorBulge >= 1 && pose.extensorBulge <= 1.022);
        assert.ok(pose.brachioradialisBulge >= 1 && pose.brachioradialisBulge <= 1.020);
        assert.ok(Math.abs(pose.forearmTwist) < 0.15);
      }
    }
  }
}

for (const runBlend of [0, 0.5, 1]) {
  for (const side of [-1, 1]) {
    const chestA = renderer.sampleChestPose(0, runBlend, 1, 1900);
    const chestB = renderer.sampleChestPose(Math.PI * 2 - 1e-8, runBlend, 1, 1900);
    const shoulderA = renderer.sampleShoulderPose(0, runBlend, 1, 1900, chestA);
    const shoulderB = renderer.sampleShoulderPose(Math.PI * 2 - 1e-8, runBlend, 1, 1900, chestB);
    const upperA = renderer.sampleUpperArmPose(0, side, runBlend, 1, 1900, side < 0 ? shoulderA.left : shoulderA.right);
    const upperB = renderer.sampleUpperArmPose(Math.PI * 2 - 1e-8, side, runBlend, 1, 1900, side < 0 ? shoulderB.left : shoulderB.right);
    const start = renderer.sampleForearmPose(0, side, runBlend, 1, 1900, upperA, side < 0 ? shoulderA.left : shoulderA.right);
    const end = renderer.sampleForearmPose(Math.PI * 2 - 1e-8, side, runBlend, 1, 1900, upperB, side < 0 ? shoulderB.left : shoulderB.right);
    for (const key of ['elbowFlexion', 'flexorTension', 'extensorTension', 'brachioradialisTension', 'flexorBulge', 'extensorBulge', 'brachioradialisBulge', 'pronation', 'forearmTwist']) {
      assert.ok(Math.abs(start[key] - end[key]) < 1e-5, `${key} deve fechar o ciclo sem salto.`);
    }
    for (let axis = 0; axis < 3; axis++) {
      assert.ok(Math.abs(start.wristOffset[axis] - end.wristOffset[axis]) < 1e-5,
        'O deslocamento do punho deve fechar o ciclo.');
    }
  }
}

const slots = renderer.getAttachmentPoints();
assert.ok(slots.forearms && slots.leftForearm && slots.rightForearm,
  'Os antebraços devem possuir slots de equipamento geral e individuais.');
assert.equal(slots.leftForearm.bone, 'leftForearm');
assert.equal(slots.rightForearm.bone, 'rightForearm');
assert.ok(slots.leftArm && slots.rightArm && slots.leftHand && slots.rightHand,
  'Encaixes antigos de braço e mão devem continuar disponíveis.');
assert.match(source, /function drawForearmRegion\(/,
  'O antebraço deve possuir renderização procedural dedicada.');
assert.match(source, /drawForearmRegion\(yaw,[\s\S]*?leftElbow,[\s\S]*?leftWrist[\s\S]*?drawForearmRegion\(yaw,[\s\S]*?rightElbow,[\s\S]*?rightWrist/,
  'Os antebraços esquerdo e direito devem compartilhar os pontos articulares próprios.');
assert.match(source, /sampleForearmPose\(legPhase, -1[\s\S]*?sampleForearmPose\(legPhase, 1/,
  'Os dois lados devem receber poses independentes sincronizadas ao ciclo.');

console.log('PASSOU: antebraços masculinos, flexores/extensores, braquiorradial, pronação, flexão do cotovelo, punhos sincronizados e encaixes independentes.');
