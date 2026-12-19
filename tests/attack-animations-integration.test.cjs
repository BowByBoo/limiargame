'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname,'..');
const html = fs.readFileSync(path.join(root,'index.html'),'utf8');
const worldSource = fs.readFileSync(path.join(root,'world.js'),'utf8');
const Anim = require('../attack-animations.js');

assert.match(html,/enemy-reactions\.js[\s\S]*attack-animations\.js[\s\S]*game\.js[\s\S]*world\.js/,'o módulo carrega antes do mundo');
assert.match(worldSource,/const AttackAnimations = window\.LimiarAttackAnimations/);
assert.match(worldSource,/AttackAnimations\.create\(classId,kind/,'o motor cria animação individual pela classe e ação');
assert.match(worldSource,/profileId:skill\.animationProfile/,'habilidades encaminham o perfil individual do catálogo');
assert.match(worldSource,/profileId:basic\.animationProfile/,'ataques básicos encaminham o perfil individual do catálogo');
assert.match(worldSource,/attackFacingLocked/,'a direção é travada apenas até o fim da fase ofensiva');
assert.match(worldSource,/AttackAnimations\.sample\(actionAnim\)/,'o rig do herói amostra a pose por frame');
assert.match(worldSource,/AttackAnimations\.advance\(a,step\)/,'o relógio da animação avança pelo delta do mundo');
assert.match(worldSource,/events\.release&&a\.pendingProjectile/,'projéteis são liberados no frame de execução');
assert.match(worldSource,/events\.contact&&a\.pendingArea/,'áreas aplicam dano no frame de contato');
assert.match(worldSource,/events\.contact&&a\.pendingEffect/,'cura e guarda aplicam efeito no frame de contato');
assert.match(worldSource,/events\.contact&&!a\.applied&&\(a\.targetId\|\|a\.directionalMelee\)/,'corpo a corpo aplica dano no contato, com ou sem alvo travado');
assert.match(worldSource,/facingLocked/,'o personagem mantém a orientação durante a execução do golpe');
assert.match(worldSource,/attackPose\.trailAlpha/,'o corte possui trilha de movimento calculada pela fase');
assert.match(worldSource,/attackPose\.bowDraw/,'o arqueiro anima a tensão da corda');
assert.match(worldSource,/attackPose\.staffLift/,'o mago anima a elevação do cajado');
assert.match(worldSource,/attackPose\.guardBrace/,'a postura defensiva possui pose própria');

const start = worldSource.indexOf('  function updateActionCombat(step) {');
const end = worldSource.indexOf('\n  function resolveActionDefeat()', start);
assert.ok(start >= 0 && end > start,'loop do combate encontrado');
const updater = worldSource.slice(start,end);

function runTimeline(anim, { enemies=[], heroOverrides={}, damage=false }={}) {
  const records={damage:[],bursts:[],floats:[],sounds:0,messages:[],hud:0};
  const hero={hp:60,maxHp:100,energy:100,maxEnergy:100,classId:anim.classId||'warrior',...heroOverrides};
  const combat={targetId:enemies[0]?.id||null,attackAnim:anim,projectiles:[],floaters:[],cooldowns:[0,0,0,0],basicCooldown:0,guardTime:0,guardReduction:0,dodgeTime:0,shakeTime:0,shakeStrength:0,comboTime:0,chainTime:0,consumableUse:null,consumableCooldowns:{potion:0,ether:0},attackHeld:false,active:true,damageRecent:[],damageTotal:0};
  const world={actionCombat:combat,playerX:4,playerY:5,time:1000,enemies};
  const context={
    AttackAnimations:Anim,worldKeys:new Set(),actionBasicAttack:()=>{},Consumables:{update:()=>null},state:{hero,items:{potions:2,ethers:2}},world,
    enemyById:id=>enemies.find(e=>e.id===id&&!e.dead&&e.hp>0)||null,
    actionEnemies:()=>enemies.filter(e=>!e.dead&&e.hp>0),
    dist:(x1,y1,x2,y2)=>Math.hypot(x1-x2,y1-y2),
    applyActionDamage:(enemy,mult,options)=>{records.damage.push({enemy,mult,options});enemy.hp=Math.max(0,enemy.hp-10);return 10;},
    applyMeleeCleave:(enemy,a)=>records.damage.push({enemy,mult:a.mult,cleave:true}),
    actionBurst:(...args)=>records.bursts.push(args),actionFloat:(...args)=>records.floats.push(args),
    playSound:()=>records.sounds++,showWorldMessage:(message)=>records.messages.push(message),
    formatCombatValue:value=>String(Math.round(value)),updateActionHUD:()=>records.hud++,
    finishWorldConsumable:()=>{},flushActionRewards:()=>{},flushActionLevelUp:()=>{},
    HitStop:{requestedActive:()=>false},
    Math,Number,Boolean,Array,performance:{now:()=>1000}
  };
  vm.createContext(context);
  vm.runInContext(`${updater}\nthis.stepCombat=updateActionCombat;`,context);
  return {step:dt=>context.stepCombat(dt),hero,combat,world,records};
}

const enemy={id:'target',x:5,y:5,hp:100,maxHp:100,dead:false};
const warrior=Anim.create('warrior','slash',{targetId:'target',mult:1.2,hitStopProfile:'melee'});
const meleeRun=runTimeline(warrior,{enemies:[{...enemy}]});
for(let i=0;i<4;i++){meleeRun.step(.04);assert.equal(meleeRun.records.damage.length,0,'golpe não aplica dano antes do contato');}
for(let i=0;i<14;i++)meleeRun.step(.04);
assert.equal(meleeRun.records.damage.length,1,'golpe aplica dano exatamente uma vez no contato');
for(let i=0;i<20;i++)meleeRun.step(.04);
assert.equal(meleeRun.records.damage.length,1,'fase de recuperação não duplica o dano');

const areaEnemy={id:'area-target',x:5,y:5,hp:100,maxHp:100,dead:false};
const areaAnim=Anim.create('mage','nova',{classId:'mage',centerX:5,centerY:5,contactAt:.555,pendingArea:{centerX:5,centerY:5,radius:3,mult:1.7,options:{magic:true}}});
const areaRun=runTimeline(areaAnim,{enemies:[areaEnemy]});
for(let i=0;i<10;i++){areaRun.step(.04);assert.equal(areaRun.records.damage.length,0,'nova respeita a canalização');}
for(let i=0;i<15;i++)areaRun.step(.04);
assert.equal(areaRun.records.damage.length,1,'nova aplica dano no contato');
assert.equal(areaRun.records.bursts.length,1,'a área gera uma única explosão sincronizada');

const archerTarget={id:'archer-target',x:9,y:5,hp:100,maxHp:100,dead:false};
const archerAnim=Anim.create('archer','ranged',{targetId:archerTarget.id,pendingProjectile:{targetId:archerTarget.id,kind:'arrow',mult:1,options:{pierce:.55},speed:20}});
const archerRun=runTimeline(archerAnim,{enemies:[archerTarget]});
for(let i=0;i<5;i++){archerRun.step(.04);assert.equal(archerRun.combat.projectiles.length,0,'o arqueiro ainda está mirando');}
for(let i=0;i<3;i++)archerRun.step(.04);
assert.equal(archerRun.combat.projectiles.length,1,'a flecha nasce no frame de liberação');
assert.equal(archerRun.combat.projectiles[0].options.pierce,.55);

const healer=Anim.create('mage','heal',{pendingEffect:{kind:'heal',ratio:.34}});
const healRun=runTimeline(healer,{heroOverrides:{hp:30}});
for(let i=0;i<9;i++){healRun.step(.04);assert.equal(healRun.hero.hp,30,'a cura aguarda o contato da conjuração');}
for(let i=0;i<8;i++)healRun.step(.04);
assert.equal(healRun.hero.hp,64,'a cura é aplicada no marcador de contato');

const guard=Anim.create('warrior','guard',{pendingEffect:{kind:'guard',duration:4.2,guardReduction:.52}});
const guardRun=runTimeline(guard);
for(let i=0;i<7;i++)guardRun.step(.04);
assert.equal(guardRun.combat.guardTime,0,'a guarda não começa antes do contato');
guardRun.step(.04);
assert.equal(guardRun.combat.guardTime,4.2,'a guarda começa no contato da animação');
for(let i=0;i<7;i++)guardRun.step(.04);
assert.ok(guardRun.combat.guardTime<4.2&&guardRun.combat.guardTime>3.5,'a duração da guarda avança após o contato');
assert.equal(guardRun.combat.guardReduction,.52);

for (const classId of ['warrior','archer','mage']) {
  const profile = classId==='warrior'?'warrior-basic':classId==='archer'?'archer-shot':'mage-shot';
  const a=Anim.create(classId,classId==='warrior'?'slash':classId==='archer'?'ranged':'cast');
  assert.equal(a.profileId,profile,`${classId}: perfil de ataque básico correto`);
}
console.log('PASSOU: carregamento, perfis individuais, rigs, contato/liberação, cura, guarda e direção sincronizados.');
