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
vm.runInNewContext(source, sandbox, { filename: 'magic-tanker-upper-arms.test.js' });
const renderer = sandbox.window.LimiarMagicTanker3D;
assert.equal(typeof renderer.sampleUpperArmPose, 'function', 'Os braços superiores devem possuir amostragem muscular própria.');

const idle = renderer.sampleUpperArmPose(0.7, 1, 0, 0, 1200);
assert.equal(idle.movementBlend, 0, 'O braço superior deve reconhecer repouso.');
assert.equal(idle.bicepsTension, 0, 'O bíceps não deve contrair durante repouso.');
assert.equal(idle.tricepsTension, 0, 'O tríceps não deve contrair durante repouso.');
assert.equal(idle.bicepsBulge, 1, 'O bíceps deve retornar ao volume neutro.');
assert.equal(idle.tricepsBulge, 1, 'O tríceps deve retornar ao volume neutro.');

const shoulderWalk = renderer.sampleShoulderPose(Math.PI * 0.5, 0, 1, 2200);
const leftWalk = renderer.sampleUpperArmPose(Math.PI * 0.5, -1, 0, 1, 2200, shoulderWalk.left);
const rightWalk = renderer.sampleUpperArmPose(Math.PI * 0.5, 1, 0, 1, 2200, shoulderWalk.right);
assert.ok(leftWalk.tricepsTension > leftWalk.bicepsTension,
  'O braço esquerdo deve ativar mais o extensor quando recua.');
assert.ok(rightWalk.bicepsTension > rightWalk.tricepsTension,
  'O braço direito deve ativar mais o flexor quando avança.');
assert.ok(Math.abs(leftWalk.normalizedDrive + rightWalk.normalizedDrive) < 1e-9,
  'Os braços devem manter contrabalanço alternado.');

const shoulderRun = renderer.sampleShoulderPose(Math.PI * 0.5, 1, 1, 2200);
const leftRun = renderer.sampleUpperArmPose(Math.PI * 0.5, -1, 1, 1, 2200, shoulderRun.left);
const rightRun = renderer.sampleUpperArmPose(Math.PI * 0.5, 1, 1, 1, 2200, shoulderRun.right);
assert.ok(leftRun.bicepsBulge >= leftWalk.bicepsBulge,
  'A corrida pode elevar a ativação flexora sem ultrapassar o volume natural.');
assert.ok(rightRun.tricepsBulge >= rightWalk.tricepsBulge,
  'A corrida pode elevar a ativação extensora sem ultrapassar o volume natural.');
assert.ok(leftRun.elbowFlexionCue > leftWalk.elbowFlexionCue,
  'A corrida deve sugerir maior flexão funcional do braço superior.');

for (let index = 0; index <= 720; index++) {
  const phase = index / 720 * Math.PI * 2;
  for (const runBlend of [0, 0.25, 0.5, 0.75, 1]) {
    for (const movementBlend of [0, 0.15, 0.5, 1]) {
      const shoulders = renderer.sampleShoulderPose(phase, runBlend, movementBlend, 3600);
      for (const side of [-1, 1]) {
        const shoulderPose = side < 0 ? shoulders.left : shoulders.right;
        const pose = renderer.sampleUpperArmPose(phase, side, runBlend, movementBlend, 3600, shoulderPose);
        for (const value of [
          pose.side, pose.runBlend, pose.movementBlend, pose.armDrive, pose.normalizedDrive,
          pose.forwardRecovery, pose.support, pose.impact, pose.bicepsTension,
          pose.tricepsTension, pose.brachialisTension, pose.elbowFlexionCue,
          pose.bicepsBulge, pose.tricepsBulge, pose.brachialisBulge,
          pose.upperArmTwist, pose.restingTone, pose.breath
        ]) assert.ok(Number.isFinite(value), 'Todas as amostras musculares devem permanecer finitas.');
        assert.ok(pose.bicepsTension >= 0 && pose.bicepsTension <= 1);
        assert.ok(pose.tricepsTension >= 0 && pose.tricepsTension <= 1);
        assert.ok(pose.brachialisTension >= 0 && pose.brachialisTension <= 1);
        assert.ok(pose.bicepsBulge >= 1 && pose.bicepsBulge <= 1.03);
        assert.ok(pose.tricepsBulge >= 1 && pose.tricepsBulge <= 1.03);
        assert.ok(pose.brachialisBulge >= 1 && pose.brachialisBulge <= 1.02);
        assert.ok(Math.abs(pose.upperArmTwist) < 0.03);
      }
    }
  }
}

for (const runBlend of [0, 0.5, 1]) {
  for (const side of [-1, 1]) {
    const shoulderStart = renderer.sampleShoulderPose(0, runBlend, 1, 2600);
    const shoulderEnd = renderer.sampleShoulderPose(Math.PI * 2 - 1e-8, runBlend, 1, 2600);
    const start = renderer.sampleUpperArmPose(0, side, runBlend, 1, 2600, side < 0 ? shoulderStart.left : shoulderStart.right);
    const end = renderer.sampleUpperArmPose(Math.PI * 2 - 1e-8, side, runBlend, 1, 2600, side < 0 ? shoulderEnd.left : shoulderEnd.right);
    for (const key of ['bicepsTension', 'tricepsTension', 'brachialisTension', 'elbowFlexionCue', 'bicepsBulge', 'tricepsBulge', 'brachialisBulge', 'upperArmTwist']) {
      assert.ok(Math.abs(start[key] - end[key]) < 1e-5, `${key} deve fechar o ciclo sem salto.`);
    }
  }
}

const slots = renderer.getAttachmentPoints();
assert.ok(slots.leftUpperArm && slots.rightUpperArm, 'Os braços superiores devem ter encaixes independentes de equipamento.');
assert.equal(slots.leftUpperArm.bone, 'leftUpperArm');
assert.equal(slots.rightUpperArm.bone, 'rightUpperArm');
assert.ok(slots.leftArm && slots.rightArm, 'Os encaixes legados dos braços/antebraços devem permanecer disponíveis.');
assert.match(source, /function drawShoulderAlignedEllipsoid\(/,
  'Os volumes musculares devem se alinhar ao eixo real ombro-cotovelo.');
assert.match(source, /function drawUpperArmRegion\(/,
  'O bíceps, tríceps e braquial devem ser renderizados numa região dedicada.');
assert.match(source, /drawUpperArmRegion\(yaw,[\s\S]*?leftShoulder,[\s\S]*?leftElbow[\s\S]*?drawUpperArmRegion\(yaw,[\s\S]*?rightShoulder,[\s\S]*?rightElbow/,
  'Os braços superiores devem compartilhar os pivôs dos ombros e cotovelos.');

console.log('PASSOU: bíceps, tríceps, braquial, ativação alternada, caminhada/corrida, repouso, alinhamento ao úmero e encaixes independentes.');
