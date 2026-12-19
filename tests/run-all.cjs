'use strict';

// Executa todos os testes automatizados sem instalar dependências.
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const tests = [
  'boss-ai.test.cjs',
  'status-effects.test.cjs',
  'status-integration.test.cjs',
  'consumables.test.cjs',
  'consumables-integration.test.cjs',
  'world-persistence.test.cjs',
  'world-persistence-integration.test.cjs',
  'pause-dialogs.test.cjs',
  'skills-catalog.test.cjs',
  'skills-integration.test.cjs',
  'classes-hotkeys.test.cjs',
  'hit-stop.test.cjs',
  'hit-stop-integration.test.cjs',
  'enemy-reactions.test.cjs',
  'enemy-reactions-integration.test.cjs',
  'attack-animations.test.cjs',
  'attack-animations-integration.test.cjs',
  'navigation.test.cjs',
  'navigation-integration.test.cjs',
  'aiming-controls.test.cjs',
  'fog-removed.test.cjs',
  'pointer-lock.test.cjs',
  'arcane-leap.test.cjs',
  'day-night.test.cjs',
  'combat-movement-hud.test.cjs',
  'magic-tanker-3d.test.cjs',
  'magic-tanker-legs.test.cjs',
  'magic-tanker-run.test.cjs',
  'magic-tanker-pelvis.test.cjs',
  'magic-tanker-glutes.test.cjs',
  'magic-tanker-abdomen.test.cjs',
  'magic-tanker-chest.test.cjs',
  'magic-tanker-shoulders.test.cjs',
  'magic-tanker-upper-arms.test.cjs',
  'magic-tanker-forearms.test.cjs',
  'magic-tanker-hands.test.cjs',
  'magic-tanker-neck.test.cjs',
  'magic-tanker-head.test.cjs',
  'magic-tanker-head-visibility.test.cjs',
  'magic-tanker-head-inspector.test.cjs'
];
for (const test of tests) {
  const result = spawnSync(process.execPath, [path.join(__dirname, test)], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status || 1);
}
console.log(`TODOS OS TESTES PASSARAM (${tests.length}).`);
