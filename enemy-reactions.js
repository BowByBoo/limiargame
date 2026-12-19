/*
 * LIMIAR — Reações físicas procedurais dos inimigos.
 * Controla flinch, impacto pesado, cambaleio e colapso de morte sem deslocar
 * a posição lógica da entidade. A resposta física é aplicada no rig do Canvas.
 */
(function attachLimiarEnemyReactions(root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.LimiarEnemyReactions = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function createLimiarEnemyReactions() {
  'use strict';

  const IMPACTS = Object.freeze({
    dot:     { duration: .12, lock: 0,    strength: .16, travel: 1.0, lean: .025, squash: .025, interrupt: false },
    light:   { duration: .19, lock: .075, strength: .36, travel: 2.4, lean: .055, squash: .055, interrupt: false },
    heavy:   { duration: .31, lock: .19,  strength: .72, travel: 5.3, lean: .13,  squash: .12,  interrupt: true },
    stagger: { duration: .48, lock: .34,  strength: 1.0,  travel: 8.0, lean: .22,  squash: .19,  interrupt: true }
  });
  const DEATH_SECONDS = .86;
  const clamp = (n, min, max) => Math.max(min, Math.min(max, Number.isFinite(n) ? n : min));
  const finite = (n, fallback = 0) => Number.isFinite(Number(n)) ? Number(n) : fallback;
  const normalize = (x, y, fallbackX = -1, fallbackY = 0) => {
    const length = Math.hypot(x, y);
    if (length < 1e-5) return { x: fallbackX, y: fallbackY };
    return { x: x / length, y: y / length };
  };

  function classify(enemy, hit = {}) {
    if (hit.dot || hit.periodic) return 'dot';
    const maxHp = Math.max(1, finite(enemy?.maxHp, 1));
    const ratio = Math.max(0, finite(hit.damage)) / maxHp;
    if (hit.heavy) return ratio >= .44 || hit.breakStance ? 'stagger' : 'heavy';
    if (ratio >= .28) return 'stagger';
    if (hit.critical || ratio >= .12) return 'heavy';
    return 'light';
  }

  function apply(enemy, hit = {}) {
    if (!enemy || enemy.dead || finite(enemy.hp) <= 0) return { applied: false, reason: 'inactive' };
    const type = classify(enemy, hit);
    const base = IMPACTS[type];
    const boss = Boolean(enemy.isBoss || hit.boss);
    const bossDuration = boss ? .68 : 1;
    const bossStrength = boss ? .62 : 1;
    const fallback = normalize(-finite(enemy.facingWorldX, 1), -finite(enemy.facingWorldY, 0));
    let direction;
    if (Number.isFinite(Number(hit.sourceX)) && Number.isFinite(Number(hit.sourceY))) {
      direction = normalize(finite(enemy.x) - finite(hit.sourceX), finite(enemy.y) - finite(hit.sourceY), fallback.x, fallback.y);
    } else direction = fallback;

    const incoming = {
      type,
      elapsed: 0,
      duration: Math.max(.07, base.duration * bossDuration),
      lockTime: base.lock * bossDuration,
      strength: base.strength * bossStrength,
      travel: base.travel * bossStrength,
      lean: base.lean * bossStrength,
      squash: base.squash * bossStrength,
      dirX: direction.x,
      dirY: direction.y,
      interrupt: base.interrupt && (!boss || finite(hit.damage) / Math.max(1, finite(enemy.maxHp, 1)) >= .4),
      boss,
      source: hit.source || (hit.dot ? 'dot' : 'attack')
    };

    const current = enemy.reaction;
    const ranks = { dot: 0, light: 1, heavy: 2, stagger: 3 };
    if (current && finite(current.duration) > finite(current.elapsed) && ranks[current.type] > ranks[type]) {
      current.elapsed = Math.min(current.elapsed, current.duration * .2);
      current.duration = Math.max(current.duration, incoming.duration);
      current.lockTime = Math.max(finite(current.lockTime), incoming.lockTime);
      return { applied: true, type: current.type, upgraded: false, interrupt: Boolean(current.interrupt) };
    }
    enemy.reaction = incoming;
    return { applied: true, type, upgraded: !current || ranks[type] > ranks[current.type], interrupt: incoming.interrupt };
  }

  function update(enemy, dt) {
    const reaction = enemy?.reaction;
    if (!reaction) return { active: false, locked: false };
    const step = clamp(finite(dt), 0, .08);
    reaction.elapsed = clamp(finite(reaction.elapsed) + step, 0, finite(reaction.duration));
    if (reaction.elapsed >= finite(reaction.duration)) {
      enemy.reaction = null;
      return { active: false, locked: false };
    }
    return { active: true, locked: reaction.elapsed < finite(reaction.lockTime), type: reaction.type };
  }

  function isActive(enemy) {
    const r = enemy?.reaction;
    return Boolean(r && finite(r.duration) > finite(r.elapsed));
  }

  function isLocked(enemy) {
    const r = enemy?.reaction;
    return Boolean(r && finite(r.elapsed) < finite(r.lockTime) && finite(r.duration) > finite(r.elapsed));
  }

  // facing e recoilDirection são vetores normalizados no espaço da tela.
  function visualPose(enemy, facing = { x: 1, y: 0 }, screenDirection = null) {
    if (enemy?.dead && enemy.deathAnimation) return deathPose(enemy, screenDirection, facing);
    const r = enemy?.reaction;
    if (!r || finite(r.duration) <= 0 || finite(r.elapsed) >= finite(r.duration)) return neutralPose();
    const p = clamp(finite(r.elapsed) / finite(r.duration, 1), 0, 1);
    const envelope = Math.sin(Math.PI * p) * (1 - .12 * p);
    const direction = normalize(finite(screenDirection?.x, finite(r.dirX)), finite(screenDirection?.y, finite(r.dirY)));
    const fx = finite(facing.x, 1), fy = finite(facing.y, 0);
    const side = fx * direction.y - fy * direction.x;
    const tremor = r.type === 'stagger' ? Math.sin(p * Math.PI * 5) * (1 - p) * .9 : Math.sin(p * Math.PI * 3) * (1 - p) * .22;
    return {
      x: direction.x * finite(r.travel) * envelope,
      y: direction.y * finite(r.travel) * envelope - (r.type === 'stagger' ? 1.8 : .7) * envelope,
      rotation: side * finite(r.lean) * envelope + tremor * .045,
      scaleX: 1 + finite(r.squash) * envelope * .34,
      scaleY: 1 - finite(r.squash) * envelope,
      alpha: 1,
      intensity: finite(r.strength) * envelope,
      progress: p,
      type: r.type
    };
  }

  function neutralPose() {
    return { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, alpha: 1, intensity: 0, progress: 0, type: null };
  }

  function beginDeath(enemy, meta = {}) {
    if (!enemy || enemy.deathAnimation) return false;
    const r = enemy.reaction;
    const direction = normalize(finite(r?.dirX, -finite(enemy.facingWorldX, 1)), finite(r?.dirY, -finite(enemy.facingWorldY, 0)));
    enemy.reaction = null;
    enemy.dead = true;
    enemy.hitFlash = 0;
    enemy.moving = false;
    enemy.alert = false;
    enemy.deathAnimation = {
      elapsed: 0,
      duration: Math.max(.6, finite(meta.duration, DEATH_SECONDS)),
      dirX: direction.x,
      dirY: direction.y,
      style: meta.style || 'default'
    };
    enemy.deathTime = enemy.deathAnimation.duration;
    return true;
  }

  function updateDeath(enemy, dt) {
    const death = enemy?.deathAnimation;
    if (!death) {
      if (enemy?.dead && !Number.isFinite(enemy.deathTime)) beginDeath(enemy);
      else if (enemy?.dead && enemy.deathTime > 0) {
        // Migração de inimigos mortos salvos antes da animação dedicada.
        beginDeath(enemy, { duration: Math.max(.25, finite(enemy.deathTime, DEATH_SECONDS)) });
      }
    }
    const active = enemy?.deathAnimation;
    if (!active) return false;
    active.elapsed = clamp(finite(active.elapsed) + clamp(finite(dt), 0, .08), 0, active.duration);
    enemy.deathTime = Math.max(0, active.duration - active.elapsed);
    return enemy.deathTime > 0;
  }

  function deathPose(enemy, screenDirection = null, facing = { x: 1, y: 0 }) {
    const d = enemy?.deathAnimation;
    if (!d) return neutralPose();
    const p = clamp(finite(d.elapsed) / Math.max(.001, finite(d.duration, DEATH_SECONDS)), 0, 1);
    const ease = p * p * (3 - 2 * p);
    const dir = normalize(finite(screenDirection?.x, finite(d.dirX, -1)), finite(screenDirection?.y, finite(d.dirY, 0)));
    const style = d.style || 'default';
    let rotation = .42, collapse = .72, fade = .86, slide = 6;
    if (style === 'nature') { rotation = .56; collapse = .78; fade = .72; slide = 8; }
    else if (style === 'metal') { rotation = .34; collapse = .66; fade = .78; slide = 5; }
    else if (style === 'spectral') { rotation = .12; collapse = .86; fade = .98; slide = -2; }
    else if (style === 'aquatic') { rotation = .24; collapse = .58; fade = .82; slide = 4; }
    const f = normalize(finite(facing?.x, 1), finite(facing?.y, 0));
    const lateral = f.x * dir.y - f.y * dir.x;
    const side = Math.abs(lateral) > .08 ? Math.sign(lateral) : (Math.sign(dir.x || dir.y) || 1);
    return {
      x: dir.x * slide * ease,
      y: Math.abs(dir.y) * slide * .45 * ease,
      rotation: side * rotation * ease,
      scaleX: 1 + .05 * ease,
      scaleY: Math.max(.12, 1 - collapse * ease),
      alpha: Math.max(.025, 1 - fade * ease),
      intensity: 0,
      progress: p,
      type: 'death'
    };
  }

  return Object.freeze({ IMPACTS, DEATH_SECONDS, classify, apply, update, isActive, isLocked, visualPose, neutralPose, beginDeath, updateDeath, deathPose });
});
