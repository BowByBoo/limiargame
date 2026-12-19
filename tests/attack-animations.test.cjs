'use strict';
const assert = require('node:assert/strict');
const Anim = require('../attack-animations.js');

assert.equal(Anim.listProfiles().length, 16, 'dezesseis perfis de ataque estão definidos');
assert.equal(Anim.resolveProfile('warrior','slash'), 'warrior-basic');
assert.equal(Anim.resolveProfile('warrior','heavy-slash'), 'warrior-heavy');
assert.equal(Anim.resolveProfile('archer','ranged'), 'archer-shot');
assert.equal(Anim.resolveProfile('mage','cast'), 'mage-shot');
assert.equal(Anim.resolveProfile('archer','nova'), 'archer-volley');
assert.equal(Anim.resolveProfile('mage','nova'), 'mage-nova');
assert.equal(Anim.resolveProfile('warrior','nova'), 'warrior-earthshatter');
for(const profileId of ['warrior-cleave','warrior-rupture','archer-piercing','archer-deadeye','mage-flame'])assert.ok(Anim.PROFILES[profileId],`${profileId}: perfil individual registrado`);

for (const profileId of Anim.listProfiles()) {
  const a = Anim.create(profileId.startsWith('archer')?'archer':profileId.startsWith('mage')?'mage':'warrior','slash',{profileId, facingAngle:.4});
  assert.ok(a.duration > 0, `${profileId}: duração válida`);
  assert.ok(a.windup > 0 && a.execution > 0 && a.follow >= 0 && a.recovery > 0, `${profileId}: quatro fases válidas`);
  assert.ok(Math.abs(a.windup+a.execution+a.follow+a.recovery-a.duration)<1e-9, `${profileId}: fases somam à duração total`);
  assert.equal(a.facingAngle,.4);
}

const slash=Anim.create('warrior','slash',{chain:0});
assert.equal(Anim.sample(slash).phase,'windup');
assert.ok(Anim.sample(slash).weaponReach>0);
let event;
while(slash.elapsed < .14) event=Anim.advance(slash,.04);
assert.equal(event.phase,'execution');
while(slash.elapsed < slash.contactAt) event=Anim.advance(slash,.04);
assert.equal(event.contact,true,'dano do corte é sincronizado com o contato');
assert.equal(slash.contactDone,true);
assert.ok(Anim.sample(slash).trailAlpha>=0);
let sawRecovery=false;
while(slash.elapsed<slash.duration){event=Anim.advance(slash,.04);if(event.phase==='recovery')sawRecovery=true;}
assert.ok(sawRecovery);
assert.equal(event.finished,true);

const heavy=Anim.create('warrior','heavy-slash');
assert.ok(heavy.duration>slash.duration,'golpe pesado possui preparação mais longa');
assert.ok(heavy.contactAt>slash.contactAt,'golpe pesado tem contato mais tardio');
const chain1Anim=Anim.create('warrior','slash',{chain:1});
const chain2Anim=Anim.create('warrior','slash',{chain:2});
Anim.advance(chain1Anim,.08);Anim.advance(chain2Anim,.08);
const chain1=Anim.sample(chain1Anim);
const chain2=Anim.sample(chain2Anim);
assert.notEqual(chain1.weaponAngle,chain2.weaponAngle,'os finalizadores da corrente têm trajetórias diferentes');

const archer=Anim.create('archer','ranged');
let archerEvent;while(archer.elapsed < .22) archerEvent=Anim.advance(archer,.04);
assert.equal(archerEvent.release,false);while(archer.elapsed < archer.releaseAt) archerEvent=Anim.advance(archer,.04);
assert.equal(archerEvent.release,true,'a flecha nasce no frame de liberação');
assert.equal(Anim.sample(archer).arrowVisible,false,'a flecha deixa o arco após a liberação');

const mage=Anim.create('mage','cast');
const charge=Anim.sample(mage);
assert.ok(charge.focusScale>.3,'o foco mágico começa visível');
while(mage.elapsed < .25) Anim.advance(mage,.04);
assert.ok(Anim.sample(mage).staffLift>0,'o cajado se eleva durante a preparação');
while(mage.elapsed < mage.releaseAt) event=Anim.advance(mage,.04);
assert.equal(event.release,true,'o orbe é liberado após a canalização');

// Perfis individuais de habilidades: leitura de pose e liberação diferentes.
const cleave=Anim.create('warrior','heavy-slash',{profileId:'warrior-cleave'});
const rupture=Anim.create('warrior','heavy-slash',{profileId:'warrior-rupture'});
for(let i=0;i<6;i++){Anim.advance(cleave,.04);Anim.advance(rupture,.04);}
assert.notEqual(Anim.sample(cleave).weaponAngle,Anim.sample(rupture).weaponAngle,'corte lateral e ruptura têm trajetórias distintas');
assert.ok(Anim.sample(cleave).trailRadius!==Anim.sample(rupture).trailRadius||Anim.sample(cleave).trailWidth!==Anim.sample(rupture).trailWidth,'as silhuetas de corte usam arcos distintos');
const piercing=Anim.create('archer','ranged',{profileId:'archer-piercing'});
const deadeye=Anim.create('archer','ranged',{profileId:'archer-deadeye'});
for(let i=0;i<5;i++){Anim.advance(piercing,.04);Anim.advance(deadeye,.04);}
assert.ok(Anim.sample(deadeye).aimFocus>Anim.sample(piercing).aimFocus,'Olho da Tempestade apresenta mira mais concentrada');
assert.ok(deadeye.releaseAt>piercing.releaseAt,'Olho da Tempestade possui preparação mais longa');
const flame=Anim.create('mage','cast',{profileId:'mage-flame'});
for(let i=0;i<5;i++)Anim.advance(flame,.04);
assert.ok(Anim.sample(flame).flameIntensity>Anim.sample(mage).flameIntensity,'Chama Astral constrói foco flamejante próprio');
assert.ok(flame.releaseAt>mage.releaseAt,'Chama Astral possui canalização distinta do dardo básico');

const fallback=Anim.create('archer','ranged',{profileId:'profile-inexistente'});
assert.equal(fallback.profileId,'archer-shot','perfil desconhecido recua para a animação segura da classe');
assert.equal(Anim.sample(fallback).phase,'windup');

const fastMelee=Anim.create('warrior','slash',{profileId:'warrior-basic-fast'});
assert.ok(fastMelee.duration<=.2&&fastMelee.contactAt<.1,'ataque básico do tanque conclui contato antes da recarga de 0,1 s');
let fastMeleeEvent;while(fastMelee.elapsed<fastMelee.contactAt)fastMeleeEvent=Anim.advance(fastMelee,.01);
assert.equal(fastMeleeEvent.contact,true,'o golpe curto preserva o marcador de contato');
const fastArcher=Anim.create('archer','ranged',{profileId:'archer-basic-fast'});
assert.ok(fastArcher.duration<=.2&&fastArcher.releaseAt<.1,'ataque básico do arqueiro libera a flecha antes da recarga de 0,1 s');
let fastArcherEvent;while(fastArcher.elapsed<fastArcher.releaseAt)fastArcherEvent=Anim.advance(fastArcher,.01);
assert.equal(fastArcherEvent.release,true,'o disparo curto preserva o marcador de liberação');

const paused=Anim.create('mage','cast');
const before=paused.elapsed;
Anim.advance(paused,0);
assert.equal(paused.elapsed,before,'delta zero preserva a animação durante pausa/hit-stop');
console.log('PASSOU: 16 perfis, quatro fases, ataques básicos rápidos, variações por classe, contato e liberação sincronizados.');
