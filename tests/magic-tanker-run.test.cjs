'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const world = fs.readFileSync(path.join(root, 'world.js'), 'utf8');
const rendererSource = fs.readFileSync(path.join(root, 'magic-tanker-3d.js'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'LEIA-ME.txt'), 'utf8');

assert.match(world, /const HERO_WALK_SPEED = 2\.75/);
assert.match(world, /const HERO_JOG_SPEED = 4\.85/);
assert.match(world, /const HERO_RUN_SPEED = 5\.75/);
assert.match(world, /const HERO_SPRINT_COMMIT = 1\.0/);
assert.match(world, /const runRequested = isMagicTanker && world\.shiftHeld/);
assert.match(world, /world\.running = runTarget > 0\.5/);
assert.match(world, /const runBlendRate = runTarget > world\.runBlend \? 13\.5 : 9\.0/);
assert.match(world, /world\.runHoldTime/);
assert.match(world, /world\.sprintBlend/);
assert.match(world, /sprintBlend: world\.sprintBlend/);
assert.match(world, /if\(key==='shift'\)\{\s*world\.shiftHeld=true/s);
assert.match(world, /if\(key==='shift'\)world\.shiftHeld=false/);
assert.match(world, /world\.shiftHeld=false;world\.running=false;world\.runBlend=0;world\.sprintBlend=0;world\.runHoldTime=0/,
  'Mudança de foco limpa o modificador e o compromisso de sprint.');
assert.match(rendererSource, /jog: Object\.freeze/);
assert.match(rendererSource, /stanceRatio: 0\.43/);
assert.match(rendererSource, /footLift: 0\.245/);
assert.match(rendererSource, /stanceRatio: 0\.34/);
assert.match(rendererSource, /footLift: 0\.335/);
assert.match(rendererSource, /function locomotionAmount/);
assert.match(rendererSource, /runKneeDrive/);
assert.match(readme, /Shift pressionado enquanto mantém o botão direito faz o Magic Tanker/);

const sandbox = {
  window: {},
  document: { createElement: () => ({ getContext: () => null }) },
  performance: { now: () => 0 },
  console
};
vm.runInNewContext(rendererSource, sandbox, { filename: 'magic-tanker-3d-run.js' });
const renderer = sandbox.window.LimiarMagicTanker3D;
assert.equal(renderer.version, '0.8.21-head-review');
assert.equal(typeof renderer.locomotionAmount, 'function');
assert.equal(typeof renderer.gaitProfile, 'function');

// walk → jog → sprint continuum
assert.ok(Math.abs(renderer.locomotionAmount(0, 0)) < 1e-9);
assert.ok(Math.abs(renderer.locomotionAmount(1, 0) - 0.55) < 1e-6, 'Sem sprintBlend, o teto é a pré-corrida.');
assert.ok(Math.abs(renderer.locomotionAmount(1, 1) - 1) < 1e-6, 'Com sprint pleno, o amount chega a 1.');
assert.ok(renderer.locomotionAmount(1, 0.5) > 0.55 && renderer.locomotionAmount(1, 0.5) < 1);

const walk = renderer.gaitProfile(0, 0);
const jog = renderer.gaitProfile(1, 0);
const sprint = renderer.gaitProfile(1, 1);
assert.equal(walk.stage, 'walk');
assert.equal(jog.stage, 'jog');
assert.equal(sprint.stage, 'run');
assert.ok(jog.stanceRatio < walk.stanceRatio, 'Jog reduz o tempo de apoio.');
assert.ok(sprint.stanceRatio < jog.stanceRatio, 'Sprint reduz ainda mais o apoio (mais voo).');
assert.ok(sprint.footLift > jog.footLift, 'Sprint eleva mais o pé no balanço.');
assert.ok(sprint.cycleDistance > jog.cycleDistance, 'Sprint alonga a passada.');

const jogPose = renderer.sampleRunPose(1, Math.PI * 0.3, 0);
const sprintPose = renderer.sampleRunPose(1, Math.PI * 0.3, 1);
assert.ok(sprintPose.forwardLean > jogPose.forwardLean, 'Sprint inclina mais o tronco.');
assert.ok(sprintPose.armSwing > jogPose.armSwing, 'Sprint amplia o balanço dos braços.');
assert.ok(sprintPose.flightPulse >= jogPose.flightPulse * 0.95, 'Sprint mantém ou amplifica o pulso de voo.');

console.log('PASSOU: entrada de Shift, pré-corrida→corrida plena (~1 s), velocidades e pack de animação de sprint.');
