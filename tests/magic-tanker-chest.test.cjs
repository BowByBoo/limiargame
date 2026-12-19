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
vm.runInNewContext(source, sandbox, { filename: 'magic-tanker-chest.test.js' });
const renderer = sandbox.window.LimiarMagicTanker3D;
assert.equal(typeof renderer.sampleChestPose, 'function', 'O tórax deve possuir amostragem biomecânica independente.');

const idle = renderer.sampleChestPose(Math.PI * 0.43, 0, 0, 2800);
assert.equal(idle.movementBlend, 0, 'O tórax deve reconhecer o estado de repouso.');
assert.equal(idle.brace, 0, 'O core não deve ficar tensionado artificialmente em repouso.');
assert.ok(Math.abs(idle.forwardFlex) < 1e-12 && Math.abs(idle.lateralBend) < 1e-12,
  'Flexão e inclinação de passada devem cessar em repouso.');
assert.ok(Math.abs(idle.axialCounterRotation) < 1e-12,
  'A contrarrotação torácica deve cessar em repouso.');
assert.ok(Math.abs(idle.depthScale - (1 + idle.breath * 0.72)) < 1e-9,
  'Em repouso, a caixa torácica deve preservar apenas a respiração sutil.');

const walkA = renderer.sampleChestPose(Math.PI * 0.5, 0, 1, 1800);
const walkB = renderer.sampleChestPose(Math.PI * 1.5, 0, 1, 1800);
assert.ok(walkA.leftSupport > 0.95 && walkA.rightSupport < 0.01,
  'O tórax deve identificar o apoio esquerdo durante a caminhada.');
assert.ok(walkB.rightSupport > 0.95 && walkB.leftSupport < 0.01,
  'O tórax deve identificar o apoio direito na fase oposta.');
assert.ok(walkA.rightPectoralTension > walkA.leftPectoralTension,
  'A tensão peitoral deve compensar discretamente o lado oposto ao apoio.');
assert.ok(walkB.leftPectoralTension > walkB.rightPectoralTension,
  'A resposta peitoral deve trocar de lado após meia passada.');

const run = renderer.sampleChestPose(Math.PI * 0.73, 1, 1, 1800);
assert.ok(run.runBlend === 1, 'A amostra deve preservar o perfil de corrida.');
assert.ok(run.flightPulse >= 0 && run.flightPulse <= 1,
  'A fase de suspensão deve permanecer limitada.');
assert.ok(Math.abs(run.forwardFlex) < 0.012 && Math.abs(run.lateralBend) < 0.012,
  'A caixa torácica deve estabilizar o movimento sem deformação exagerada.');
assert.ok(Math.abs(run.axialCounterRotation) < 0.025,
  'A contrarrotação do tórax deve permanecer menor que a rotação acumulada do quadril/core.');

for (let index = 0; index <= 420; index++) {
  const phase = index / 420 * Math.PI * 2;
  for (const runBlend of [0, 0.5, 1]) {
    for (const movementBlend of [0, 0.25, 0.5, 1]) {
      const pose = renderer.sampleChestPose(phase, runBlend, movementBlend, 3750);
      for (const value of [
        pose.phase, pose.leftSupport, pose.rightSupport, pose.supportBalance,
        pose.impactPulse, pose.propulsion, pose.flightPulse, pose.brace, pose.breath,
        pose.forwardFlex, pose.lateralBend, pose.axialCounterRotation,
        pose.widthScale, pose.heightScale, pose.depthScale, pose.verticalLift,
        pose.posteriorSettle, pose.leftPectoralTension, pose.rightPectoralTension,
        pose.leftPectoralScale, pose.rightPectoralScale, pose.sternumPitch,
        pose.clavicleLift, ...pose.pivot, ...pose.translation, ...pose.quaternion
      ]) assert.ok(Number.isFinite(value), 'Todos os parâmetros torácicos devem permanecer finitos.');
      assert.ok(pose.widthScale >= 0.996 && pose.widthScale <= 1.004,
        'A expansão lateral da caixa torácica deve ser sutil.');
      assert.ok(pose.heightScale >= 0.997 && pose.heightScale <= 1.003,
        'A compressão vertical deve permanecer discreta.');
      assert.ok(pose.depthScale >= 0.990 && pose.depthScale <= 1.006,
        'A respiração e o bracing não devem deformar excessivamente o volume do tórax.');
      assert.ok(pose.leftPectoralScale >= 0.995 && pose.leftPectoralScale <= 1.002,
        'A escala peitoral esquerda deve permanecer anatômica.');
      assert.ok(pose.rightPectoralScale >= 0.995 && pose.rightPectoralScale <= 1.002,
        'A escala peitoral direita deve permanecer anatômica.');
      assert.ok(Math.abs(pose.forwardFlex) < 0.012 && Math.abs(pose.lateralBend) < 0.012,
        'O tórax não deve oscilar como um bloco solto.');
      assert.ok(Math.abs(pose.axialCounterRotation) < 0.025,
        'A rotação axial deve permanecer controlada.');
      assert.ok(Math.abs(pose.verticalLift) < 0.003 && Math.abs(pose.posteriorSettle) < 0.002,
        'Os deslocamentos secundários devem ser pequenos e contínuos.');
      assert.ok(Math.abs(Math.hypot(...pose.quaternion) - 1) < 1e-5,
        'A orientação do tórax deve continuar sendo um quaternion normalizado.');
    }
  }
}

for (const runBlend of [0, 0.5, 1]) {
  const start = renderer.sampleChestPose(0, runBlend, 1, 4250);
  const end = renderer.sampleChestPose(Math.PI * 2 - 1e-8, runBlend, 1, 4250);
  for (const key of [
    'leftSupport', 'rightSupport', 'supportBalance', 'impactPulse', 'propulsion',
    'brace', 'forwardFlex', 'lateralBend', 'axialCounterRotation',
    'widthScale', 'heightScale', 'depthScale', 'leftPectoralScale', 'rightPectoralScale'
  ]) {
    assert.ok(Math.abs(start[key] - end[key]) < 1e-5,
      `O parâmetro torácico ${key} deve fechar o ciclo sem salto.`);
  }
}

assert.match(source, /function transformPreChestPoint\(/,
  'A hierarquia deve separar as transformações anteriores ao tórax.');
assert.match(source, /function transformUpperBodyPoint\([\s\S]*?activeChestPose/,
  'A caixa torácica deve possuir transformação própria no rig.');
assert.match(source, /function drawChestRegion\(/,
  'A geometria torácica deve ser renderizada como uma região dedicada.');
assert.match(source, /activeChestPose = chestPose;[\s\S]*?drawChestRegion\(yaw, chestPose, torsoY\)/,
  'A pose torácica deve ser aplicada somente à geometria do peito.');
assert.match(source, /chest:\s*\{ position: \[0, 1\.53, 0\.12\], bone: 'chest' \}/,
  'O equipamento do peito deve encaixar no novo nó torácico.');

console.log('PASSOU: caixa torácica masculina, volumes peitorais, respiração, bracing, contrarrotação, compensação dos lados e continuidade de caminhada/corrida.');
