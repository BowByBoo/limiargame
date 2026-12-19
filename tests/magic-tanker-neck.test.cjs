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
vm.runInNewContext(source, sandbox, { filename: 'magic-tanker-3d-neck.js' });
const renderer = sandbox.window.LimiarMagicTanker3D;
assert.equal(renderer.version, '0.8.21-head-review');
assert.equal(typeof renderer.sampleNeckPose, 'function');
assert.equal(typeof renderer.sampleHeadPose, 'function');

const idleNeck = renderer.sampleNeckPose(Math.PI * 0.4, 0, 0, 1200);
const walkNeck = renderer.sampleNeckPose(Math.PI * 0.4, 0, 1, 1200);
const runNeck = renderer.sampleNeckPose(Math.PI * 0.4, 1, 1, 1200);
const idleHead = renderer.sampleHeadPose(Math.PI * 0.4, 0, 0, idleNeck);
const runHead = renderer.sampleHeadPose(Math.PI * 0.4, 1, 1, runNeck);

assert.ok(Math.abs(idleNeck.pitch) < 1e-9, 'O pescoço não deve manter inclinação locomotora em repouso.');
assert.ok(Math.abs(idleNeck.lateral) < 1e-9, 'O pescoço deve retornar ao eixo lateral neutro em repouso.');
assert.ok(Math.abs(idleHead.pitch) < 1e-9, 'O crânio deve voltar à orientação neutra em repouso.');
assert.ok(Number.isFinite(walkNeck.pitch) && Number.isFinite(runNeck.pitch));
assert.ok(Number.isFinite(walkNeck.lateral) && Number.isFinite(runNeck.lateral));
assert.ok(Number.isFinite(runHead.pitch) && Number.isFinite(runHead.yaw));
assert.ok(Math.abs(runNeck.pitch) >= Math.abs(walkNeck.pitch), 'A cervical deve responder à postura mais inclinada da corrida.');

for (let index = 0; index <= 1200; index++) {
  const phase = index / 1200 * Math.PI * 2;
  for (const blend of [0, 0.5, 1]) {
    const neck = renderer.sampleNeckPose(phase, blend, 1, index * 16.67);
    const head = renderer.sampleHeadPose(phase, blend, 1, neck);
    for (const pose of [neck, head]) {
      for (const key of ['pitch', 'lateral', 'yaw']) assert.ok(Number.isFinite(pose[key]));
      for (const value of [...pose.translation, ...pose.quaternion]) assert.ok(Number.isFinite(value));
    }
  }
}

const drawHeadStart = source.indexOf('  function drawHead(yaw, time, lift = 0, eyePose = null) {');
const drawHeadEnd = source.indexOf('\n  function drawSword(', drawHeadStart);
assert.ok(drawHeadStart >= 0 && drawHeadEnd > drawHeadStart);
const drawHeadSource = source.slice(drawHeadStart, drawHeadEnd);
assert.match(drawHeadSource, /drawNeckEllipsoid/);
assert.match(drawHeadSource, /drawNeckSegment/);
assert.match(drawHeadSource, /drawHeadEllipsoid/);
const executableHeadSource = drawHeadSource.replace(/\/\/.*$/gm, '');
assert.doesNotMatch(executableHeadSource, /hoodMesh|eyeLight|COLORS\.eye|drawEye|drawMouth|drawHair/i, 'A cabeça temporária deve estar careca e sem detalhes faciais.');

console.log('PASSOU: rig cervical, estabilização craniana, continuidade de 3 perfis de movimento e cabeça careca sem rosto.');
