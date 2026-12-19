'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const worldSource = fs.readFileSync(path.join(__dirname, '..', 'world.js'), 'utf8');
const start = worldSource.indexOf('  function findArcaneLandingPoint(point) {');
const end = worldSource.indexOf('  function executeActionSkill(slot,target) {', start);
assert.ok(start >= 0 && end > start, 'funções de salto arcano foram encontradas');
const source = worldSource.slice(start, end);
const effects = [];
const context = {
  MAP_W:28, MAP_H:22,
  world:{playerX:5,playerY:5,targetX:5,targetY:5,playerJumpHeight:0,arcaneLeap:null,actionCombat:{attackAnim:null}},
  clamp:(v,min,max)=>Math.max(min,Math.min(max,Number(v)||0)),
  dist:(x1,y1,x2,y2)=>Math.hypot(x1-x2,y1-y2),
  canStand:()=>true,
  canHeroStand:()=>false, // Inimigos/crowd cannot block the landing check anymore.
  turnHeroToward:()=>{},
  createPlayerAttackAnimation:(kind,meta)=>({kind,...meta,elapsed:0,duration:1}),
  actionBurst:(...args)=>effects.push(['burst',...args]),
  playSound:(...args)=>effects.push(['sound',...args]),
  updateActionHUD:()=>effects.push(['hud']),
  Math
};
vm.createContext(context);
vm.runInContext(`${source}
this.findArcaneLandingPoint=findArcaneLandingPoint;this.beginArcaneLeap=beginArcaneLeap;this.updateArcaneLeap=updateArcaneLeap;`, context);
const requested={x:12,y:8};
assert.deepEqual({...context.findArcaneLandingPoint(requested)},requested,'aterrissagem aceita centro cercado por inimigos se o terreno estiver livre');
const payload={profileId:'mage-nova',skillId:'hero_tank_gravity_nova',radius:2.8,pendingArea:{radius:2.8,stunDuration:1.8}};
context.beginArcaneLeap(requested,.46,payload);
assert.equal(context.world.actionCombat.attackAnim,null,'a magia não explode antes da aterrissagem');
context.updateArcaneLeap(.46);
assert.equal(context.world.arcaneLeap,null);
assert.equal(context.world.playerX,12);
assert.equal(context.world.playerY,8);
assert.equal(context.world.actionCombat.attackAnim.kind,'nova','a área só começa após a aterrissagem');
assert.equal(context.world.actionCombat.attackAnim.pendingArea.centerX,12);
assert.equal(context.world.actionCombat.attackAnim.pendingArea.centerY,8);
assert.equal(context.world.actionCombat.attackAnim.pendingArea.stunDuration,1.8);
assert.equal(effects.filter(entry=>entry[0]==='burst').length,1);
console.log('PASSOU: Campo de Estase aceita aterrissagem entre inimigos e só ativa após o salto.');
