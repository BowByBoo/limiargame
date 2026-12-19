/*
 * LIMIAR — animações de ataque procedurais
 * Timelines sincronizadas ao contato real dos ataques. Sem sprites, imagens ou assets.
 */
(function attachLimiarAttackAnimations(root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.LimiarAttackAnimations = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function createLimiarAttackAnimations() {
  'use strict';

  const PROFILES = Object.freeze({
    'warrior-basic': Object.freeze({ duration:.54, windup:.14, execution:.16, follow:.08, recovery:.16, contactAt:.225 }),
    'warrior-basic-fast': Object.freeze({ duration:.18, windup:.035, execution:.045, follow:.045, recovery:.055, contactAt:.075 }),
    'warrior-cleave': Object.freeze({ duration:.66, windup:.16, execution:.18, follow:.12, recovery:.20, contactAt:.275 }),
    'warrior-heavy': Object.freeze({ duration:.76, windup:.24, execution:.17, follow:.12, recovery:.23, contactAt:.335 }),
    'warrior-rupture': Object.freeze({ duration:.82, windup:.30, execution:.16, follow:.12, recovery:.24, contactAt:.405 }),
    'warrior-earthshatter': Object.freeze({ duration:.88, windup:.28, execution:.17, follow:.14, recovery:.29, contactAt:.405 }),
    'warrior-guard': Object.freeze({ duration:.68, windup:.21, execution:.10, follow:.12, recovery:.25, contactAt:.30 }),
    'archer-shot': Object.freeze({ duration:.59, windup:.22, execution:.055, follow:.12, recovery:.195, releaseAt:.245 }),
    'archer-basic-fast': Object.freeze({ duration:.20, windup:.055, execution:.025, follow:.055, recovery:.065, releaseAt:.075 }),
    'archer-piercing': Object.freeze({ duration:.78, windup:.34, execution:.07, follow:.12, recovery:.25, releaseAt:.415 }),
    'archer-volley': Object.freeze({ duration:.96, windup:.30, execution:.10, follow:.19, recovery:.37, releaseAt:.405, contactAt:.675 }),
    'archer-deadeye': Object.freeze({ duration:1.04, windup:.48, execution:.055, follow:.20, recovery:.305, releaseAt:.535 }),
    'mage-shot': Object.freeze({ duration:.70, windup:.25, execution:.09, follow:.14, recovery:.22, releaseAt:.34 }),
    'mage-flame': Object.freeze({ duration:.88, windup:.34, execution:.12, follow:.18, recovery:.24, releaseAt:.46 }),
    'mage-nova': Object.freeze({ duration:1.02, windup:.36, execution:.13, follow:.20, recovery:.33, contactAt:.555 }),
    'mage-heal': Object.freeze({ duration:.80, windup:.25, execution:.12, follow:.16, recovery:.27, contactAt:.37 })
  });

  const clamp = (v, min=0, max=1) => Math.max(min, Math.min(max, Number.isFinite(v) ? v : min));
  const smooth = t => { t=clamp(t); return t*t*(3-2*t); };
  const outCubic = t => 1-Math.pow(1-clamp(t),3);
  const lerp = (a,b,t) => a+(b-a)*t;

  function resolveProfile(classId, kind) {
    if (kind === 'slash') return 'warrior-basic';
    if (kind === 'heavy-slash') return 'warrior-heavy';
    if (kind === 'ranged') return 'archer-shot';
    if (kind === 'cast') return 'mage-shot';
    if (kind === 'nova') return classId === 'warrior' ? 'warrior-earthshatter' : classId === 'archer' ? 'archer-volley' : 'mage-nova';
    if (kind === 'guard') return 'warrior-guard';
    if (kind === 'heal') return 'mage-heal';
    return classId === 'archer' ? 'archer-shot' : classId === 'mage' ? 'mage-shot' : 'warrior-basic';
  }

  function create(classId, kind, meta={}) {
    const requestedProfile = meta.profileId;
    const profileId = PROFILES[requestedProfile] ? requestedProfile : resolveProfile(classId, kind);
    const profile = PROFILES[profileId] || PROFILES['warrior-basic'];
    return {
      ...meta,
      classId, kind, profileId,
      // Ataques e conjurações não enraízam o herói. Apenas posturas explícitas
      // (por exemplo, a Égide de Mana) podem bloquear a locomoção.
      movementIndependent: meta.movementIndependent !== false,
      elapsed: 0, duration: profile.duration,
      windup: profile.windup, execution: profile.execution, follow: profile.follow, recovery: profile.recovery,
      contactAt: Number.isFinite(profile.contactAt) ? profile.contactAt : null,
      releaseAt: Number.isFinite(profile.releaseAt) ? profile.releaseAt : null,
      contactDone: false, releaseDone: false,
      lockFacing: true, facingLockUntil: profile.windup + profile.execution + profile.follow,
      phase: 'windup'
    };
  }

  function phaseAt(anim) {
    const t = Math.max(0, Number(anim?.elapsed)||0);
    const w = Math.max(.001, Number(anim?.windup)||0);
    const e = Math.max(.001, Number(anim?.execution)||0);
    const f = Math.max(0, Number(anim?.follow)||0);
    if (t < w) return 'windup';
    if (t < w+e) return 'execution';
    if (t < w+e+f) return 'follow-through';
    return 'recovery';
  }

  function advance(anim, dt) {
    if (!anim) return { contact:false, release:false, finished:true, phase:'recovery' };
    const previous = Math.max(0, Number(anim.elapsed)||0);
    const next = Math.min(Number(anim.duration)||0, previous + clamp(Number(dt)||0, 0, .08));
    anim.elapsed = next;
    const contact = !anim.contactDone && Number.isFinite(anim.contactAt) && next >= anim.contactAt;
    const release = !anim.releaseDone && Number.isFinite(anim.releaseAt) && next >= anim.releaseAt;
    if (contact) anim.contactDone = true;
    if (release) anim.releaseDone = true;
    anim.phase = phaseAt(anim);
    return { contact, release, finished: next >= (Number(anim.duration)||0), phase:anim.phase, previous, elapsed:next };
  }

  function sample(anim) {
    const pose = {
      phase:'idle', progress:0, bodyForward:0, bodySide:0, bodyLift:0, torsoLean:0,
      armSwing:0, handLift:0, weaponAngle:0, weaponReach:0, trailAlpha:0,
      trailStart:-.8, trailEnd:.8, trailRadius:31, trailWidth:3.6, bowDraw:0, arrowVisible:false, releaseFlash:0,
      staffLift:0, focusScale:.35, focusRotation:0, guardBrace:0,
      aimFocus:0, flameIntensity:0, impactPulse:0,
      leadStep:0, rearStep:0, capeKick:0
    };
    if (!anim) return pose;
    const t = clamp((Number(anim.elapsed)||0) / Math.max(.001, Number(anim.duration)||1));
    const phase = phaseAt(anim); pose.phase=phase; pose.progress=t;
    const w = Math.max(.001, Number(anim.windup)||0), e = Math.max(.001, Number(anim.execution)||0), f = Math.max(0, Number(anim.follow)||0);
    const elapsed = Math.max(0, Number(anim.elapsed)||0);
    const wp = smooth(elapsed / w);
    const ep = smooth((elapsed-w) / e);
    const fp = smooth((elapsed-w-e) / Math.max(.001,f));
    const recoveryStart = w+e+f;
    const rp = smooth((elapsed-recoveryStart) / Math.max(.001, Number(anim.recovery)||.1));
    const classId = anim.classId || 'warrior';

    if (anim.profileId.startsWith('warrior-basic') || anim.profileId === 'warrior-heavy') {
      const chain = Math.max(0, Math.min(2, Number(anim.chain)||0));
      const starts = [-1.18, 1.16, -1.62];
      const ends = [1.03, -1.02, .86];
      const startAngle = anim.profileId === 'warrior-heavy' ? -1.72 : starts[chain];
      const endAngle = anim.profileId === 'warrior-heavy' ? .94 : ends[chain];
      if (phase === 'windup') {
        pose.weaponAngle = lerp(0,startAngle,outCubic(wp));
        pose.weaponReach = lerp(17,10,wp);
        pose.bodyForward = -2.8*wp; pose.bodySide = (chain===1?1:-1)*1.2*wp;
        pose.torsoLean = -.06*wp; pose.armSwing = -6.5*wp; pose.handLift = (chain===2?8:4)*wp;
        pose.leadStep = 1.8*wp; pose.capeKick = -2.5*wp;
      } else if (phase === 'execution') {
        pose.weaponAngle = lerp(startAngle,endAngle,outCubic(ep));
        pose.weaponReach = 17 + Math.sin(ep*Math.PI)*6;
        pose.bodyForward = Math.sin(ep*Math.PI)*5.2; pose.bodySide = (chain===1?1:-1)*Math.sin(ep*Math.PI)*2.2;
        pose.torsoLean = .11*Math.sin(ep*Math.PI); pose.armSwing = lerp(-6,7,ep);
        pose.handLift = lerp(chain===2?4:0,-3,ep); pose.leadStep = 2.8*Math.sin(ep*Math.PI);
        pose.trailAlpha = Math.sin(ep*Math.PI)*.9; pose.trailStart = lerp(startAngle-.48,endAngle-.28,ep); pose.trailEnd = lerp(startAngle+.2,endAngle+.45,ep);
        pose.capeKick = 4*Math.sin(ep*Math.PI);
      } else if (phase === 'follow-through') {
        pose.weaponAngle = lerp(endAngle,endAngle*.34,fp); pose.weaponReach=lerp(22,18,fp);
        pose.bodyForward=2.1*(1-fp); pose.torsoLean=.07*(1-fp); pose.armSwing=3.4*(1-fp);
        pose.trailAlpha=.22*(1-fp); pose.trailStart=endAngle-.45; pose.trailEnd=endAngle+.18;
        pose.capeKick=2*(1-fp);
      } else {
        pose.weaponAngle=lerp(endAngle*.34,0,rp);pose.weaponReach=lerp(18,17,rp);
        pose.bodyForward=.25*(1-rp);pose.armSwing=1.2*(1-rp);pose.leadStep=.35*(1-rp);
      }
    } else if (anim.profileId === 'warrior-cleave') {
      if (phase === 'windup') {
        pose.weaponAngle=lerp(.15,-1.52,outCubic(wp));pose.weaponReach=lerp(18,11,wp);
        pose.bodyForward=-2.2*wp;pose.bodySide=-2.3*wp;pose.torsoLean=-.075*wp;pose.armSwing=-7.5*wp;
        pose.handLift=5*wp;pose.leadStep=2.2*wp;pose.capeKick=-3.2*wp;
      } else if (phase === 'execution') {
        pose.weaponAngle=lerp(-1.52,1.55,outCubic(ep));pose.weaponReach=18+Math.sin(ep*Math.PI)*8;
        pose.bodyForward=3.8*Math.sin(ep*Math.PI);pose.bodySide=3.4*Math.sin(ep*Math.PI);pose.torsoLean=.14*Math.sin(ep*Math.PI);
        pose.armSwing=lerp(-7,9,ep);pose.handLift=lerp(5,-2,ep);pose.leadStep=4.1*Math.sin(ep*Math.PI);
        pose.trailAlpha=Math.sin(ep*Math.PI)*1.05;pose.trailStart=lerp(-1.72,-.05,ep);pose.trailEnd=lerp(-.25,1.78,ep);
        pose.trailRadius=38;pose.trailWidth=5.3;pose.capeKick=6*Math.sin(ep*Math.PI);
      } else if (phase === 'follow-through') {
        pose.weaponAngle=lerp(1.55,.28,fp);pose.weaponReach=lerp(25,18,fp);pose.bodyForward=2.3*(1-fp);
        pose.bodySide=1.5*(1-fp);pose.torsoLean=.09*(1-fp);pose.armSwing=4*(1-fp);
        pose.trailAlpha=.25*(1-fp);pose.trailStart=.1;pose.trailEnd=1.35;pose.trailRadius=38;pose.trailWidth=4.2;
      } else { pose.weaponAngle=lerp(.28,0,rp);pose.weaponReach=lerp(18,17,rp);pose.bodyForward=.2*(1-rp);pose.armSwing=.8*(1-rp); }
    } else if (anim.profileId === 'warrior-rupture') {
      if (phase === 'windup') {
        pose.weaponAngle=lerp(0,-2.35,outCubic(wp));pose.weaponReach=lerp(17,9,wp);pose.handLift=20*wp;
        pose.bodyForward=-3.8*wp;pose.bodyLift=3.5*wp;pose.torsoLean=-.15*wp;pose.armSwing=-9*wp;pose.leadStep=-3*wp;
        pose.capeKick=-4*wp;pose.guardBrace=.18*wp;
      } else if (phase === 'execution') {
        pose.weaponAngle=lerp(-2.35,.22,outCubic(ep));pose.weaponReach=lerp(9,25,ep);pose.handLift=lerp(20,-10,ep);
        pose.bodyForward=5.2*Math.sin(ep*Math.PI);pose.bodyLift=-4.6*Math.sin(ep*Math.PI);pose.torsoLean=.19*Math.sin(ep*Math.PI);
        pose.armSwing=lerp(-9,10,ep);pose.leadStep=4*Math.sin(ep*Math.PI);
        pose.trailAlpha=Math.sin(ep*Math.PI)*.94;pose.trailStart=-2.55;pose.trailEnd=.5;pose.trailRadius=44;pose.trailWidth=6.8;
        pose.impactPulse=anim.contactDone?clamp(1-(elapsed-(anim.contactAt||elapsed))/.25):0;pose.capeKick=7*Math.sin(ep*Math.PI);
      } else if (phase === 'follow-through') {
        const impactAge=Math.max(0,elapsed-(anim.contactAt||elapsed));pose.weaponAngle=lerp(.22,.06,fp);pose.weaponReach=lerp(25,17,fp);
        pose.bodyForward=2.8*(1-fp);pose.bodyLift=-1.3*(1-fp);pose.torsoLean=.12*(1-fp);pose.armSwing=4*(1-fp);
        pose.impactPulse=clamp(1-impactAge/.28);pose.trailAlpha=.18*(1-fp);pose.trailStart=-2.1;pose.trailEnd=.45;pose.trailRadius=44;pose.trailWidth=5.2;
      } else { pose.weaponAngle=lerp(.06,0,rp);pose.bodyForward=.35*(1-rp);pose.bodyLift=0;pose.impactPulse=0; }
    } else if (anim.profileId === 'warrior-earthshatter') {
      if (phase === 'windup') {
        pose.weaponAngle=lerp(0,-1.82,outCubic(wp));pose.weaponReach=lerp(17,10,wp);pose.handLift=17*wp;
        pose.bodyForward=-2.4*wp;pose.bodyLift=2.4*wp;pose.torsoLean=-.12*wp;pose.armSwing=-8*wp;pose.leadStep=-2.5*wp;pose.guardBrace=.25*wp;
      } else if (phase === 'execution') {
        pose.weaponAngle=lerp(-1.82,.2,outCubic(ep));pose.weaponReach=lerp(10,23,ep);pose.handLift=lerp(17,-8,ep);
        pose.bodyForward=4.5*Math.sin(ep*Math.PI);pose.bodyLift=-3.5*Math.sin(ep*Math.PI);pose.torsoLean=.16*Math.sin(ep*Math.PI);pose.armSwing=lerp(-8,8,ep);
        pose.trailAlpha=Math.sin(ep*Math.PI)*.72;pose.trailStart=-1.9;pose.trailEnd=.7;pose.capeKick=6*Math.sin(ep*Math.PI);
      } else if (phase === 'follow-through') { pose.bodyForward=1.6*(1-fp);pose.torsoLean=.08*(1-fp);pose.guardBrace=.2*(1-fp); }
      else { pose.bodyForward=.1*(1-rp); }
    } else if (anim.profileId === 'warrior-guard') {
      pose.guardBrace=phase==='windup'?wp:phase==='execution'?1:phase==='follow-through'?1-fp*.18:1-rp;
      pose.bodyForward=-1.8*pose.guardBrace;pose.torsoLean=-.08*pose.guardBrace;pose.handLift=5*pose.guardBrace;
      pose.leadStep=1.5*pose.guardBrace;pose.capeKick=-2*pose.guardBrace;
    } else if (anim.profileId === 'archer-shot' || anim.profileId === 'archer-basic-fast' || anim.profileId === 'archer-volley' || anim.profileId === 'archer-piercing' || anim.profileId === 'archer-deadeye') {
      const precision=anim.profileId==='archer-deadeye',piercing=anim.profileId==='archer-piercing';
      if (phase === 'windup') {
        const draw=precision?Math.min(1.08,wp*1.08):piercing?Math.min(1,wp*1.02):wp;
        pose.bowDraw=draw;pose.arrowVisible=true;pose.bodyForward=-(precision?2.2:1.4)*wp;pose.bodySide=-(precision?2.5:1.4)*wp;
        pose.torsoLean=-(precision?.075:.045)*wp;pose.armSwing=-(precision?7.5:5.8)*wp;pose.handLift=(precision?4:2.5)*wp;
        pose.leadStep=(precision?2:1.2)*wp;pose.capeKick=-(precision?3.4:2)*wp;pose.aimFocus=precision?wp:piercing?wp*.42:0;
      } else if (phase === 'execution') {
        pose.bowDraw=Math.max(0,1-ep*(precision?1.2:1));pose.arrowVisible=elapsed < (Number(anim.releaseAt)||Infinity);
        pose.releaseFlash=Math.sin(ep*Math.PI)*(precision?1.25:piercing?1.08:1);pose.bodyForward=(precision?2.4:1.5)*pose.releaseFlash;
        pose.bodySide=(precision?1.3:.8)*pose.releaseFlash;pose.armSwing=lerp(precision?-8:-5,precision?4:2,ep);
        pose.handLift=(precision?3:2)*pose.releaseFlash;pose.torsoLean=(precision?.085:.055)*pose.releaseFlash;pose.aimFocus=precision?1-ep*.35:0;
        pose.capeKick=(precision?4.8:3)*pose.releaseFlash;
      } else if (phase === 'follow-through') {
        pose.bowDraw=0;pose.arrowVisible=false;pose.bodyForward=(precision?1.1:.7)*(1-fp);pose.armSwing=(precision?4:2.8)*(1-fp);
        pose.releaseFlash=(precision?.44:.32)*(1-fp);pose.capeKick=(precision?2.3:1.6)*(1-fp);pose.aimFocus=precision?.35*(1-fp):0;
      } else { pose.bowDraw=0;pose.arrowVisible=false;pose.armSwing=.4*(1-rp);pose.aimFocus=0; }
      if(anim.profileId==='archer-volley'){pose.trailAlpha=phase==='execution'?Math.sin(ep*Math.PI)*.45:phase==='follow-through'?.16*(1-fp):0;}
      if(precision){pose.trailAlpha=Math.max(pose.trailAlpha,pose.releaseFlash*.22);pose.trailStart=-.08;pose.trailEnd=.08;pose.trailRadius=23;pose.trailWidth=2.2;}
      if(piercing){pose.trailAlpha=Math.max(pose.trailAlpha,pose.releaseFlash*.18);pose.trailStart=-.2;pose.trailEnd=.2;pose.trailRadius=18;pose.trailWidth=2.7;}
    } else if (anim.profileId === 'mage-shot' || anim.profileId === 'mage-flame' || anim.profileId === 'mage-nova' || anim.profileId === 'mage-heal') {
      const strength = anim.profileId === 'mage-nova' ? 1.35 : anim.profileId === 'mage-heal' ? .88 : anim.profileId === 'mage-flame' ? 1.16 : 1;
      if (phase === 'windup') {
        pose.staffLift=lerp(0,15*strength,outCubic(wp));pose.focusScale=lerp(.35,1.18*strength,wp);
        pose.focusRotation=wp*Math.PI*(anim.profileId==='mage-flame'?2.35:1.7);pose.handLift=7*wp;pose.bodyLift=2.1*wp;pose.bodyForward=-1.2*wp;
        pose.torsoLean=-.055*wp;pose.armSwing=-6*wp;pose.capeKick=-2.8*wp;
        pose.flameIntensity=anim.profileId==='mage-flame'?wp:0;
      } else if (phase === 'execution') {
        pose.staffLift=lerp(15*strength,7*strength,ep);pose.focusScale=lerp(1.18*strength,.55,ep);
        pose.focusRotation=(anim.profileId==='mage-flame'?2.35:1.7)*Math.PI+ep*Math.PI*(anim.profileId==='mage-flame'?3.1:2.2);pose.releaseFlash=Math.sin(ep*Math.PI)*(anim.profileId==='mage-flame'?1.12:1);
        pose.flameIntensity=anim.profileId==='mage-flame'?Math.max(0,1-ep*.35):0;
        pose.bodyLift=1.5*pose.releaseFlash;pose.bodyForward=2.6*pose.releaseFlash;pose.armSwing=lerp(-6,5,ep);
        pose.handLift=5*pose.releaseFlash;pose.torsoLean=.07*pose.releaseFlash;pose.capeKick=5*pose.releaseFlash;
      } else if (phase === 'follow-through') {
        pose.staffLift=lerp(7*strength,2,fp);pose.focusScale=lerp(.55,.32,fp);pose.focusRotation=4*Math.PI+fp;
        pose.releaseFlash=.35*(1-fp);pose.bodyForward=1.2*(1-fp);pose.armSwing=2.5*(1-fp);
        pose.flameIntensity=anim.profileId==='mage-flame'?.58*(1-fp):0;
      } else {
        pose.staffLift=lerp(2,0,rp);pose.focusScale=lerp(.32,.2,rp);pose.armSwing=.4*(1-rp);
      }
      if (anim.profileId === 'mage-heal') { pose.focusScale*=1.12; pose.releaseFlash=Math.max(pose.releaseFlash, phase==='execution'?Math.sin(ep*Math.PI)*.8:0); }
      if(anim.profileId==='mage-flame'){pose.focusScale*=1.08;pose.flameIntensity=Math.max(pose.flameIntensity,pose.releaseFlash*.9);}
    }
    return pose;
  }

  function listProfiles() { return Object.keys(PROFILES); }
  return Object.freeze({ PROFILES, create, resolveProfile, phaseAt, advance, sample, listProfiles });
});
