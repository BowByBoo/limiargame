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
vm.runInNewContext(source, sandbox, { filename: 'magic-tanker-3d-legs.test.js' });
const renderer = sandbox.window.LimiarMagicTanker3D;
assert.equal(typeof renderer.sampleLegStep, 'function', 'A amostragem do ciclo de pernas deve ser pública para testes.');
assert.equal(typeof renderer.sampleFootPose, 'function', 'O pé precisa ter um ciclo articular próprio para caminhada e corrida.');
assert.equal(typeof renderer.footGroundAnchorHeight, 'function', 'A altura do tornozelo deve preservar o contato da sola com o chão.');
assert.equal(typeof renderer.getCycleDistance, 'function', 'O comprimento do ciclo deve ser compartilhado com a simulação do mundo.');
assert.equal(typeof renderer.sampleRunPose, 'function', 'A postura de corrida deve poder ser validada sem renderização.');
const neutralPose = renderer.sampleRunPose(0, 0);
const fullRunPose = renderer.sampleRunPose(1, Math.PI * 0.93);
assert.equal(neutralPose.forwardLean, 0, 'A caminhada normal não pode herdar a inclinação da corrida.');
assert.ok(fullRunPose.forwardLean >= 0.14, 'A corrida precisa inclinar claramente o corpo a partir do quadril.');
assert.ok(fullRunPose.headLean < fullRunPose.forwardLean, 'A cabeça deve contrabalançar parte do avanço do tronco.');
assert.ok(fullRunPose.rootBounce > 0, 'O corpo deve subir sutilmente na fase em que os dois pés estão no ar.');
assert.ok(fullRunPose.armSwing > neutralPose.armSwing, 'O contrabalanço dos braços aumenta na corrida.');
assert.ok(renderer.gaitProfile(1).stanceRatio <= 0.36, 'A corrida plena reduz o tempo de apoio.');
assert.match(source, /const phase = legPhase/, 'A animação superior deve usar a mesma fase de distância das pernas.');
assert.match(source, /transformUpperBodyPoint/, 'A inclinação do tronco precisa transformar as posições do grupo superior.');
assert.match(source, /const swingBend = gait\.swing/, 'O joelho deve dobrar mais durante a recuperação da perna na corrida.');

const tau = Math.PI * 2;
const walkStance = renderer.gaitProfile(0).stanceRatio;
const atTouchdown = renderer.sampleLegStep(0, 2.75, 0);
const atMidStance = renderer.sampleLegStep(tau * walkStance * 0.48, 2.75, 0);
const atToeOff = renderer.sampleLegStep(tau * walkStance, 2.75, 0);
const atMidSwing = renderer.sampleLegStep(tau * (walkStance + (1 - walkStance) * 0.45), 2.75, 0);

assert.ok(atTouchdown.offset > 0, 'O pé começa à frente ao tocar o chão.');
assert.equal(atTouchdown.lift, 0, 'O pé não pode flutuar no contato inicial.');
assert.ok(atMidStance.offset < atTouchdown.offset, 'O pé precisa recuar durante o apoio.');
assert.ok(atToeOff.offset < 0, 'O pé termina o apoio atrás do quadril.');
assert.ok(atToeOff.lift < 1e-8, 'O pé deve deixar o apoio sem salto no limite da fase.');
assert.ok(atMidSwing.lift > 0.1, 'A fase aérea precisa levantar o pé de forma perceptível.');
assert.ok(atMidSwing.offset > atToeOff.offset, 'A perna precisa recuperar a posição à frente no balanço.');

const rightFootAtSameTime = renderer.sampleLegStep(Math.PI, 3.55);
assert.ok(rightFootAtSameTime.offset < atTouchdown.offset, 'As pernas devem alternar as posições, não se mover em sincronia.');
assert.ok(rightFootAtSameTime.offset < 0, 'A perna oposta deve estar recuada quando a primeira toca à frente.');

const faster = renderer.sampleLegStep(0, 5.5, 0);
const slower = renderer.sampleLegStep(0, 1.775, 0);
assert.ok(faster.stepDistance > atTouchdown.stepDistance, 'A amplitude da passada deve crescer com a velocidade.');
assert.ok(slower.stepDistance < atTouchdown.stepDistance, 'A amplitude da passada deve diminuir em velocidades menores.');
assert.ok(faster.cycleDistance > atTouchdown.cycleDistance, 'A cadência adapta o comprimento do ciclo ao deslocamento.');

const walkMidSwing = renderer.sampleLegStep(tau * 0.79, 2.75, 0);
const runMidSwing = renderer.sampleLegStep(tau * 0.72, 4.85, 1);
const blendMidSwing = renderer.sampleLegStep(tau * 0.74, 3.8, 0.5);
assert.ok(runMidSwing.stanceRatio < walkMidSwing.stanceRatio, 'A corrida deve ter menor tempo relativo de apoio no chão.');
assert.ok(runMidSwing.lift > walkMidSwing.lift, 'A corrida deve elevar mais os pés durante a fase aérea.');
assert.ok(runMidSwing.cycleDistance > walkMidSwing.cycleDistance, 'A corrida deve ter passada mais longa que a caminhada.');
assert.equal(blendMidSwing.runBlend, 0.5, 'O perfil intermediário deve permitir transição contínua entre caminhar e correr.');
assert.ok(renderer.getCycleDistance(3.8, 0.5) > renderer.getCycleDistance(2.75, 0), 'A simulação e a malha devem compartilhar o ciclo interpolado.');

// Biomecânica própria dos pés: contato do calcanhar na caminhada, aterrissagem
// no mediopé na corrida, rolagem progressiva, flexão dos dedos e sola no chão.
const walkHeelStrike = renderer.sampleFootPose(0, 0);
const walkMidStance = renderer.sampleFootPose(walkStance * 0.50, 0);
const walkToeOff = renderer.sampleFootPose(Math.max(0.01, walkStance - 0.001), 0);
const walkEarlySwing = renderer.sampleFootPose(walkStance + (1 - walkStance) * 0.16, 0);
const walkFootMidSwing = renderer.sampleFootPose(walkStance + (1 - walkStance) * 0.50, 0);
const runStance = renderer.gaitProfile(1).stanceRatio;
const runMidfootStrike = renderer.sampleFootPose(0, 1);
const runToeOff = renderer.sampleFootPose(Math.max(0.01, runStance - 0.001), 1);
const runMidSwingPose = renderer.sampleFootPose(runStance + (1 - runStance) * 0.45, 1);

assert.equal(walkHeelStrike.phaseName, 'heel-roll', 'A caminhada deve iniciar com contato do calcanhar.');
assert.ok(walkHeelStrike.pitch < -0.08, 'No heel-strike flutuante, a ponta do pé ainda sobe, porém com menos plantio.');
assert.ok(Math.abs(walkMidStance.pitch) < 0.025, 'No meio do apoio, a sola deve ficar quase plana.');
assert.ok(walkToeOff.pitch > 0.14 && walkToeOff.toeFlex > 0.07, 'A caminhada deve transferir a impulsão para os dedos com rocker suave.');
assert.ok(walkToeOff.rocker > 0.95, 'O rocker do pé deve chegar ao antepé no toe-off.');
assert.ok(walkEarlySwing.toeFlex < 0, 'Os dedos devem recolher durante a saída do chão.');
assert.ok(walkFootMidSwing.lift > 0.10, 'O pé precisa limpar o solo durante o balanço.');
assert.equal(runMidfootStrike.phaseName, 'midfoot-load', 'A corrida deve receber a carga no mediopé, não repetir o heel-strike da caminhada.');
assert.ok(runMidfootStrike.pitch > 0.035, 'A corrida deve aproximar o mediopé/antepé do solo no contato inicial.');
assert.ok(runToeOff.pitch > walkToeOff.pitch, 'A corrida deve produzir impulsão mais forte que a caminhada.');
assert.ok(runToeOff.toeFlex > walkToeOff.toeFlex, 'A articulação dos dedos deve flexionar mais na impulsão da corrida.');
assert.ok(runMidSwingPose.toeFlex < -0.08, 'Na corrida, os dedos devem recolher para aumentar a folga do solo.');
assert.ok(runMidSwingPose.lift > walkFootMidSwing.lift, 'A corrida deve ter maior folga vertical do pé.');

for (const runBlend of [0, 0.5, 1]) {
  const ratio = renderer.gaitProfile(runBlend).stanceRatio;
  const beforeToeOff = renderer.sampleFootPose(ratio - 0.000001, runBlend);
  const afterToeOff = renderer.sampleFootPose(ratio + 0.000001, runBlend);
  const beforeNextContact = renderer.sampleFootPose(0.999999, runBlend);
  const afterNextContact = renderer.sampleFootPose(0, runBlend);
  assert.ok(Math.abs(beforeToeOff.pitch - afterToeOff.pitch) < 0.001,
    'O tornozelo não pode saltar de ângulo na transição apoio/balanço.');
  assert.ok(Math.abs(beforeNextContact.pitch - afterNextContact.pitch) < 0.001,
    'O tornozelo não pode saltar de ângulo ao preparar o próximo contato.');
  assert.ok(beforeToeOff.ankleHeight >= 0.112 && beforeToeOff.ankleHeight < 0.25,
    'A compensação de altura do tornozelo deve manter a sola perto do chão.');
}

for (let index = 0; index <= 100; index++) {
  const phase = index / 100;
  for (const runBlend of [0, 1]) {
    const pose = renderer.sampleFootPose(phase, runBlend);
    assert.ok(Number.isFinite(pose.pitch) && Number.isFinite(pose.toeFlex), 'Ângulos do pé precisam permanecer finitos em todo o ciclo.');
    assert.ok(pose.ankleHeight >= 0.112, 'A compensação do pé não pode produzir um tornozelo abaixo da altura mínima.');
    assert.ok(pose.rocker >= 0 && pose.rocker <= 1, 'A transferência de carga precisa permanecer dentro do intervalo físico.');
  }
}
assert.match(source, /rotateFootPart/, 'A biqueira deve dobrar em torno da junta dos dedos, não apenas no tornozelo.');
assert.match(source, /rearSoleCenter/, 'O retropé deve ter sola independente.');
assert.match(source, /foreSoleCenter/, 'O antepé deve ter sola independente.');

const worldSource = fs.readFileSync(path.join(root, 'world.js'), 'utf8');
assert.match(worldSource, /const HERO_WALK_SPEED = 2\.75/);
assert.match(worldSource, /const HERO_JOG_SPEED = 4\.85/);
assert.match(worldSource, /const HERO_RUN_SPEED = 5\.75/);
assert.match(worldSource, /if\(key==='shift'\)\{\s*world\.shiftHeld=true/s, 'Shift pressionado ativa o modificador de corrida.');
assert.match(worldSource, /if\(key==='shift'\)world\.shiftHeld=false/, 'Soltar Shift desativa o modificador de corrida.');
assert.match(worldSource, /world\.actualMoveSpeed = actualDistance \/ Math\.max\(step, 0\.0001\)/,
  'A velocidade deve vir do deslocamento efetivo após colisões.');
assert.match(worldSource, /renderer\.getCycleDistance\(world\.actualMoveSpeed, world\.runBlend, world\.sprintBlend\)/,
  'A fase usa o mesmo perfil de ciclo interpolado que o renderizador.');
assert.match(worldSource, /world\.walkPhase \+= actualDistance \/ Math\.max\(0\.1, strideDistance\) \* Math\.PI \* 2/,
  'A fase da perna deve avançar por distância percorrida, não por tempo.');
assert.match(worldSource, /walkPhase: world\.walkPhase/);
assert.match(worldSource, /movementSpeed: world\.actualMoveSpeed/);
assert.match(worldSource, /runBlend: world\.runBlend/);

console.log('PASSOU: caminhada/corrida, apoio e balanço, heel-strike, midfoot strike, rocker, toe-off, flexão dos dedos, contato do solo e fase por distância real.');


// Física de impacto dos pés: spike no contato, absorção e dip do corpo.
{
  assert.equal(typeof renderer.sampleFootImpact, 'function', 'O impacto dos pés deve ser testável sem WebGL.');
  // Pico do spike ≈ metade da janela de impacto relativa ao stance.
  const walkStance = renderer.gaitProfile(0).stanceRatio;
  const runStance = renderer.gaitProfile(1).stanceRatio;
  const walkPeak = walkStance * 0.14; // impactWindow walk ~0.28 → pico em 0.14
  const runPeak = runStance * 0.055;  // impactWindow run ~0.11 → pico em 0.055
  const walkContact = renderer.sampleFootPose(walkPeak, 0);
  const walkMid = renderer.sampleFootPose(walkStance * 0.50, 0);
  const runContact = renderer.sampleFootPose(runPeak, 1);
  assert.ok(walkContact.landingPulse > 0.35, 'A caminhada flutuante ainda gera pulso de impacto no contato.');
  assert.ok(runContact.landingPulse > 0.45, 'A corrida deve gerar pulso de impacto no contato.');
  assert.ok((walkContact.absorptionPulse || 0) > 0, 'O impacto deve ter fase de absorção.');
  assert.ok(walkMid.landingPulse < walkContact.landingPulse, 'O spike de impacto deve decair após o contato.');
  const walkImpact = renderer.sampleFootImpact(Math.PI * 2 * walkPeak, 0);
  const runImpact = renderer.sampleFootImpact(Math.PI * 2 * runPeak, 1);
  assert.ok(walkImpact.dip > 0, 'O corpo deve afundar no contato da caminhada.');
  assert.ok(runImpact.dip >= walkImpact.dip * 0.9, 'A corrida produz dip de impacto comparável ou maior.');
  assert.ok(runImpact.net > 0, 'O impacto líquido da corrida deve ser positivo no contato.');
  console.log('PASSOU: física de impacto dos pés — spike, absorção e dip corporal.');
}
