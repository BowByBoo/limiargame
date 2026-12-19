/*
 * LIMIAR — exploração procedural 2.5D
 * O cenário, monstros, efeitos e Archer Healer são desenhados em Canvas 2D;
 * o Magic Tanker usa malhas WebGL procedurais. A HUD usa SVG inline.
 * Não há arquivos de imagem, spritesheets ou assets externos.
 */
(() => {
  'use strict';

  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const MAP_W = 28;
  const MAP_H = 22;
  const TILE_W = 72;
  const TILE_H = 36;
  const WORLD_VIEWS = new Set(['castle', 'region', 'biome']);
  const worldKeys = new Set();
  const HERO_WALK_SPEED = 2.75;
  const HERO_JOG_SPEED = 4.85;   // pré-corrida (Shift imediato)
  const HERO_RUN_SPEED = 5.75;   // corrida plena após ~1 s de Shift
  const HERO_SPRINT_COMMIT = 1.0; // segundos até a corrida plena
  const world = {
    raf: 0, canvas: null, ctx: null, mini: null, miniCtx: null,
    dpr: 1, width: 0, height: 0, last: 0, time: 0, clockOffset: 0, suspendedAt: 0, clockPaused: false, focusPaused: false, hitStopLastAt: 0,
    cameraX: 0, cameraY: 0, cameraRotation: 0, cameraTargetRotation: 0, cameraQuarter: 0, cameraZoom: 1.16, cameraConfusionActive: false, cameraLocked: false, cameraDragging: false, cameraDragPointerId: null, cameraDragButton: 1, cameraDragLastX: 0, cameraDragLastY: 0, cameraDragMoved: false, cameraPress: null,
    dayNight: null, pointerLocked: false, pointerLockRequested: false, pointerVirtualX: 0, pointerVirtualY: 0, pointerLockedUiPress: null,
    moveOrder: null, autoMoveVector: null, moveMarker: null, pendingInteraction: null, aimPreviewPoint: null,
    mouseWorldPoint: null, pointerScreenX: 0, pointerScreenY: 0, pointerHasPosition: false, pointerInsideCanvas: false, rightMouseHeld: false, pointerId: null, lastPointerRepathAt: 0,
    playerX: 14, playerY: 17, targetX: 14, targetY: 17,
    facing: 'down', facingAngle: Math.PI / 2, targetFacingAngle: Math.PI / 2, facingWorldX: 1, facingWorldY: 1,
    walk: 0, walkPhase: 0, actualMoveSpeed: 0, moving: false, shiftHeld: false, running: false, runBlend: 0, sprintBlend: 0, runHoldTime: 0, dash: 0, dashDX: 0, dashDY: 0, dashCooldown: 0, arcaneLeap: null, playerJumpHeight: 0,
    message: '', messageUntil: 0,
    mapKey: '', map: null, props: [], targets: [], enemies: [],
    particles: [], nearest: null, lastInteract: 0, lastSave: 0,
    transition: 1, ready: false, ambient: null, toastTimer: 0, combatCalloutTimer: 0,
    actionCombat: { active:false, targetId:null, basicCooldown:0, cooldowns:[0,0,0,0], guardTime:0, dodgeTime:0,
      autoApproach:null, attackAnim:null, pendingHits:[], projectiles:[], floaters:[], hitFlash:0, defeatTimer:0,
      lastEngage:0, combo:0, comboTime:0, attackHeld:false, emptyAttackNotice:0, basicChain:0, chainTime:0,
      damageTotal:0, damageRecent:[], lastDamageAt:0, shakeTime:0, shakeStrength:0, rewardBucket:null, levelBucket:null, consumableUse:null, consumableCooldowns:{potion:0,ether:0}, hitStopRemaining:0, hitStopProfile:null, hitStopEvents:0, pendingSkillSlot:null, aimingSkillSlot:null, aimingBasic:false, tankWardActive:false }
  };

  const StatusEffects = window.LimiarStatusEffects;
  if (!StatusEffects) throw new Error('LIMIAR: status-effects.js precisa ser carregado antes de world.js.');
  const Consumables = window.LimiarConsumables;
  if (!Consumables) throw new Error('LIMIAR: consumables.js precisa ser carregado antes de world.js.');
  const WorldPersistence = window.LimiarWorldPersistence;
  if (!WorldPersistence) throw new Error('LIMIAR: world-persistence.js precisa ser carregado antes de world.js.');
  const SkillCatalog = window.LimiarSkills;
  if (!SkillCatalog) throw new Error('LIMIAR: skills.js precisa ser carregado antes de world.js.');
  const HitStop = window.LimiarHitStop;
  if (!HitStop) throw new Error('LIMIAR: hit-stop.js precisa ser carregado antes de world.js.');
  const EnemyReactions = window.LimiarEnemyReactions;
  if (!EnemyReactions) throw new Error('LIMIAR: enemy-reactions.js precisa ser carregado antes de world.js.');
  const AttackAnimations = window.LimiarAttackAnimations;
  if (!AttackAnimations) throw new Error('LIMIAR: attack-animations.js precisa ser carregado antes de world.js.');
  const Navigation = window.LimiarNavigation;
  if (!Navigation) throw new Error('LIMIAR: navigation.js precisa ser carregado antes de world.js.');
  const Aiming = window.LimiarAiming;
  if (!Aiming) throw new Error('LIMIAR: aiming.js precisa ser carregado antes de world.js.');
  const DayNight = window.LimiarDayNight;
  if (!DayNight) throw new Error('LIMIAR: day-night.js precisa ser carregado antes de world.js.');

  const originalRenderScene = renderScene;
  const originalRenderApp = renderApp;
  const originalNavigate = navigate;
  const originalFinishBattle = finishBattle;
  // O HUD e o motor de combate consomem diretamente o catálogo único.

  const hash = (s) => {
    let h = 2166136261;
    for (let i = 0; i < String(s).length; i++) h = Math.imul(h ^ String(s).charCodeAt(i), 16777619);
    return h >>> 0;
  };
  const noise = (x, y, seed = 1) => {
    let n = Math.imul((x + seed * 17) | 0, 374761393) + Math.imul((y - seed * 11) | 0, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const dist = (a, b, c, d) => Math.hypot(a - c, b - d);
  // Keyboard directions are expressed in screen space (the player's view),
  // then inverted through the same isometric projection used by tileToScreen.
  // This keeps W consistently moving toward the top of the screen, regardless
  // of which diagonal map axes the character must travel along.
  // Nesta geração o movimento é exclusivamente pelo mouse. WASD fica livre de conflitos
  // com QWER e A; Espaço interage e Shift é reservado à corrida do Magic Tanker.
  function readScreenInput() { return { x: 0, y: 0 }; }
  function screenToWorldVelocity(screenX, screenY, speed) {
    // Primeiro inverte a projeção isométrica fixa; depois converte do espaço
    // da câmera para o mundo. Os losangos do piso nunca mudam de proporção.
    const pixelSpeed = speed * Math.hypot(TILE_W * .5, TILE_H * .5);
    const cameraX = (screenX / TILE_W + screenY / TILE_H) * pixelSpeed;
    const cameraY = (screenY / TILE_H - screenX / TILE_W) * pixelSpeed;
    const a = world.cameraRotation || 0, c = Math.cos(a), sn = Math.sin(a);
    return { x: cameraX * c + cameraY * sn, y: -cameraX * sn + cameraY * c };
  }
  function worldVectorToScreen(dx, dy) {
    // Rotaciona os eixos do mundo antes de projetar: a perspectiva isométrica
    // 2:1 permanece estável em todos os quatro ângulos da câmera.
    const a = world.cameraRotation || 0, c = Math.cos(a), sn = Math.sin(a);
    const rx = dx * c - dy * sn, ry = dx * sn + dy * c;
    return { x: (rx - ry) * TILE_W * .5, y: (rx + ry) * TILE_H * .5 };
  }
  function rotateWorldCamera(direction) {
    if(!world.cameraConfusionActive)return;
    world.cameraQuarter = (world.cameraQuarter + (direction < 0 ? 3 : 1)) % 4;
    world.cameraTargetRotation = world.cameraQuarter * Math.PI * .5;
    ensureWorldState();
    state.exploration.cameraQuarter = world.cameraQuarter;
    saveState();
    const readout = $('#world-camera-angle');
    if (readout) readout.textContent = `${world.cameraQuarter * 90}°`;
  }
  function screenDirectionName(x, y) {
    if (!x && !y) return world.facing;
    const names = ['right', 'down-right', 'down', 'down-left', 'left', 'up-left', 'up', 'up-right'];
    const octant = (Math.round(Math.atan2(y, x) / (Math.PI / 4)) + 8) % 8;
    return names[octant];
  }
  function shortestAngleDelta(from, to) {
    return Math.atan2(Math.sin(to - from), Math.cos(to - from));
  }

  const activeWorldView = () => WORLD_VIEWS.has(state.view);
  const worldKeyForView = () => state.view === 'castle' ? 'castle' : state.view === 'region' ? `region:${state.chosenRegion || 'vale'}` : `biome:${state.chosenBiome || 'bosque'}`;
  const currentRegion = () => getRegion(state.chosenRegion || 'vale');
  const currentBiome = () => getBiome(state.chosenRegion || 'vale', state.chosenBiome || getRegion(state.chosenRegion || 'vale').biomes[0].id);
  const ensureWorldState = () => {
    state.exploration ||= { positions: {}, defeated: {}, snapshots: {} };
    state.exploration.positions ||= {};
    state.exploration.defeated ||= {};
    // Compatibilidade: dados de exploração Fog of War de builds antigas são ignorados.
    if (state.exploration.fog) delete state.exploration.fog;
    WorldPersistence.ensureStore(state.exploration);
    // Rotação de câmera reservada para uma mecânica futura de confusão em boss fights.
    state.exploration.cameraQuarter = 0;
    state.worldProgress ||= { openedChests: [], interactions: 0 };
    if (!Array.isArray(state.worldProgress.openedChests)) state.worldProgress.openedChests = [];
    if (!Number.isFinite(Number(state.worldProgress.interactions))) state.worldProgress.interactions = 0;
  };
  ensureWorldState();
  world.cameraQuarter = 0;
  world.cameraRotation = 0;
  world.cameraTargetRotation = 0;
  world.cameraLocked = false;
  world.cameraZoom = 1.16;

  function worldDescriptor() {
    if (state.view === 'castle') return {
      key: 'castle', name: 'Castelo do Limiar', subtitle: 'PÁTIO CENTRAL', theme: 'castle', seed: 5101,
      spawn: [14, 18], floor: '#30383b', edge: '#20282c', path: '#756b59', accent: '#d1a66c',
      portals: REGIONS.map((r, i) => ({ id: r.id, x: [4, 9, 19, 24][i], y: [9, 15, 15, 9][i], label: r.name, color: r.color, kind: 'region' }))
    };
    if (state.view === 'region') {
      const r = currentRegion();
      return {
        key: `region:${r.id}`, name: r.name, subtitle: 'ÁREA EXTERNA', theme: 'region', seed: hash(r.id), floor: '#405344', edge: '#253b36', path: '#8a795e', accent: r.color,
        spawn: [14, 18], portals: r.biomes.map((b, i) => ({ id: b.id, x: [7, 14, 21][i], y: [8, 5, 8][i], label: b.name, color: r.color, kind: 'biome' }))
      };
    }
    const r = currentRegion(); const b = currentBiome();
    const theme = r.id === 'vale' ? 'forest' : r.id === 'montanhas' ? 'mountain' : r.id === 'costa' ? 'coast' : 'desert';
    return {
      key: `biome:${b.id}`, name: b.name, subtitle: r.name.toUpperCase(), theme, seed: hash(b.id), floor: '#344a40', edge: '#1e302d', path: '#90795b', accent: r.color,
      spawn: [3, 18], portals: [], biome: b
    };
  }

  function worldPosition() {
    const key = worldKeyForView();
    const stored = state.exploration?.positions?.[key];
    if (stored && Number.isFinite(stored.x) && Number.isFinite(stored.y)) return [stored.x, stored.y];
    return worldDescriptor().spawn;
  }
  function saveWorldPosition() {
    // O mundo pode estar temporariamente em uma tela de personagem, bestiário,
    // oficina ou pausa. O runtime continua válido mesmo sem uma cena Canvas.
    if (!world.ready || !world.mapKey) return false;
    ensureWorldState();
    const key = world.mapKey;
    state.exploration.positions[key] = { x: world.playerX, y: world.playerY };
    state.exploration.cameraQuarter = 0;
    world.cameraQuarter = 0;
    const snapshot = WorldPersistence.store(state.exploration, world, key);
    if (!snapshot) return false;
    saveState();
    return true;
  }

  function restoreWorldSnapshot(mapKey, generatedBaseline = null) {
    ensureWorldState();
    const snapshot = WorldPersistence.get(state.exploration, mapKey);
    if (!snapshot) return false;
    const restored = WorldPersistence.restore(world, snapshot, mapKey, performance.now());
    if (!restored) {
      delete state.exploration.snapshots[mapKey];
      return false;
    }

    // Mantém os atores salvos, mas usa a formação recém-gerada para repor
    // apenas membros cujo prazo de respawn já expirou.
    const defeated = state.exploration.defeated[mapKey] || {};
    const mergedEnemies = WorldPersistence.mergeRespawns(world.enemies, generatedBaseline || [], defeated, Date.now());
    world.enemies = mergedEnemies.enemies;

    const combat = world.actionCombat;
    const targetExists = combat.targetId && world.enemies.some(enemy => enemy.id === combat.targetId && !enemy.dead && enemy.hp > 0);
    if (!targetExists) combat.targetId = null;
    if (combat.autoApproach && !world.enemies.some(enemy => enemy.id === combat.autoApproach.targetId && !enemy.dead && enemy.hp > 0)) {
      combat.autoApproach = null;
      combat.approachPath = null;
      combat.pathTargetId = null;
    }
    combat.attackHeld = false;
    world.cameraQuarter = state.exploration.cameraQuarter = 0;
    world.cameraRotation = world.cameraTargetRotation = 0;
    world.mapKey = mapKey;
    return true;
  }

  function spawnBiomeHordes() {
    const m = world.map;
    const species = (m.biome?.species || ['brotling']).filter(Boolean);
    const defeated = state.exploration.defeated[m.key] || {};
    const centers = [
      [7.7, 7.1], [14.7, 5.5], [21.8, 9.2],
      [21.2, 15.6], [14.0, 16.1], [7.8, 13.1]
    ];
    const packCounts = m.theme === 'forest' ? [8, 8, 7, 7, 7, 7] : [7, 7, 7, 7, 7, 7];
    // Preserva os IDs e as derrotas das seis formações da Build 7; só membros extras recebem IDs novos.
    const legacyCounts = m.theme === 'forest' ? [6, 6, 5, 5, 5, 5] : [5, 5, 5, 5, 5, 5];
    const legacyOffsets = legacyCounts.map((_,i)=>legacyCounts.slice(0,i).reduce((a,b)=>a+b,0));
    const occupied = [];
    const spawnPoint = m.spawn || [3, 18];
    let serial = 0;

    for (let packIndex = 0; packIndex < centers.length; packIndex++) {
      const [cx, cy] = centers[packIndex];
      const desiredCount = packCounts[packIndex];
      const positions = [];
      for (let member = 0; member < desiredCount; member++) {
        let chosen = null;
        // Uma nuvem compacta em torno do centro do grupo, com busca em anéis
        // quando árvores, rochas ou ruínas bloqueiam o ponto preferido.
        for (let attempt = 0; attempt < 150 && !chosen; attempt++) {
          const angle = (member / desiredCount) * Math.PI * 2 + packIndex * .47 + attempt * 2.399963229728653;
          const ring = .42 + Math.floor(attempt / 24) * .22 + (member % 2) * .13;
          const x = cx + Math.cos(angle) * ring;
          const y = cy + Math.sin(angle) * ring * .78;
          if (!canStand(x, y)) continue;
          if (dist(x, y, spawnPoint[0], spawnPoint[1]) < 6.85) continue;
          if (dist(x, y, 2, 20) < 2.4 || dist(x, y, 25, 5) < 2.4 || dist(x, y, 25, 18) < 2.4) continue;
          if (occupied.some(q => dist(x, y, q.x, q.y) < .72)) continue;
          chosen = { x, y };
        }
        // Fallback expandido para layouts com muita decoração sólida.
        for (let attempt = 0; attempt < 90 && !chosen; attempt++) {
          const angle = attempt * 2.399963229728653 + packIndex * .9;
          const ring = 1.05 + Math.floor(attempt / 18) * .27;
          const x = cx + Math.cos(angle) * ring;
          const y = cy + Math.sin(angle) * ring * .8;
          if (!canStand(x, y) || dist(x, y, spawnPoint[0], spawnPoint[1]) < 6.85) continue;
          if (occupied.some(q => dist(x, y, q.x, q.y) < .72)) continue;
          chosen = { x, y };
        }
        if (chosen) { positions.push(chosen); occupied.push(chosen); }
      }

      const actualSize = positions.length;
      for (let member = 0; member < actualSize; member++) {
        const pos = positions[member];
        serial++;
        const id = member < legacyCounts[packIndex] ? `${m.key}-enemy-${legacyOffsets[packIndex] + member + 1}` : `${m.key}-enemy-extra-p${packIndex + 1}-${member + 1}`;
        if (Number(defeated[id] || 0) > Date.now()) continue;
        const speciesId = species[(packIndex + (member >= Math.ceil(legacyCounts[packIndex] / 2) ? 1 : 0)) % species.length];
        const level = clamp((state.hero?.level || 1) + currentRegion().difficulty - 1 + (packIndex >= 4 ? 1 : 0), 1, 40);
        const combatStats = createMonster(speciesId, level);
        const packPhase = noise(packIndex, 5, m.seed) * Math.PI * 2;
        world.enemies.push({
          id, speciesId, x: pos.x, y: pos.y, homeX: pos.x, homeY: pos.y, level,
          maxHp: combatStats.maxHp, hp: combatStats.hp, atk: combatStats.atk, def: combatStats.def, uid: combatStats.uid,
          phase: serial * 1.13, alert: false, inCombat: false, speed: .34 + noise(serial, 9, m.seed) * .12,
          moving: false, walkPhase: serial * .61, facingWorldX: -1, facingWorldY: 0,
          attackState: 'idle', attackTimer: .72 + (member % 4) * .12,
          attackCooldown: .55 + member * .19 + packIndex * .08,
          hitFlash: 0, elite: false, packId: `${m.key}-pack-${packIndex + 1}`,
          packIndex: member, packSize: actualSize, packPhase, aggroRadius: 6.6,
          ...(speciesId === 'brotling' ? { brotlingAI: { state: 'idle', elapsed: 0, timer: 1.45 + (member % 3) * .42, wanderX: pos.x, wanderY: pos.y, idleSeed: serial * .73 } } : {})
        });
      }
    }
  }

  function buildWorld() {
    world.map = worldDescriptor();
    world.mapKey = world.map.key;
    [world.playerX, world.playerY] = worldPosition();
    world.targetX = world.playerX; world.targetY = world.playerY;
    world.props = []; world.targets = []; world.enemies = []; world.particles = [];
    world.actionCombat.active=false;world.actionCombat.tankWardActive=false;world.rightMouseHeld=false;world.pointerId=null;world.actionCombat.targetId=null;world.actionCombat.basicCooldown=0;world.actionCombat.cooldowns=[0,0,0,0];world.actionCombat.autoApproach=null;world.actionCombat.attackAnim=null;world.actionCombat.pendingHits=[];world.actionCombat.aimingBasic=false;world.actionCombat.aimingSkillSlot=null;world.actionCombat.pendingSkillSlot=null;world.actionCombat.projectiles=[];world.actionCombat.floaters=[];world.actionCombat.defeatTimer=0;world.actionCombat.guardTime=0;world.actionCombat.dodgeTime=0;world.actionCombat.damageTotal=0;world.actionCombat.damageRecent=[];world.actionCombat.lastDamageAt=0;world.actionCombat.shakeTime=0;world.actionCombat.shakeStrength=0;world.actionCombat.rewardBucket=null;world.actionCombat.levelBucket=null;world.actionCombat.consumableUse=null;HitStop.clear(world.actionCombat,world);world.actionCombat.hitStopEvents=0;window.clearTimeout(world.combatCalloutTimer);
    const m = world.map;
    if (m.theme === 'castle') {
      world.props.push({ kind: 'keep', x: 10, y: 2, w: 8, h: 6, tall: 4.9, solid: true });
      world.props.push({ kind: 'fountain', x: 14, y: 11, solid: false });
      world.props.push({ kind: 'gear', x: 3, y: 4, solid: true }, { kind: 'gear', x: 24, y: 4, solid: true });
      m.portals.forEach((p, i) => {
        world.props.push({ kind: 'portal', x: p.x, y: p.y, color: p.color, phase: i * 1.6, label: p.label });
        world.targets.push({ kind: 'region', x: p.x, y: p.y + .75, id: p.id, label: `Portal · ${p.label}`, hint: 'ATRAVESSAR' });
      });
      world.props.push({ kind: 'npc', role: 'smith', x: 21, y: 16, solid: true });
      world.props.push({ kind: 'npc', role: 'merchant', x: 7, y: 16, solid: true });
      world.props.push({ kind: 'npc', role: 'keeper', x: 14, y: 13, solid: false });
      world.props.push({ kind: 'banner', x: 9, y: 10 }, { kind: 'banner', x: 19, y: 10 });
      world.targets.push({ kind: 'rest', x: 14, y: 12.1, label: 'Fonte de repouso', hint: 'DESCANSAR' });
      world.targets.push({ kind: 'workshop', x: 21, y: 17, label: 'Ferreiro', hint: 'ABRIR OFICINA' });
      world.targets.push({ kind: 'shop', x: 7, y: 17, label: 'Mercador', hint: 'ABRIR OFICINA' });
      world.targets.push({ kind: 'archive', x: 14, y: 14, label: 'Arquivista', hint: 'CONSULTAR BESTIÁRIO' });
      for (let i = 0; i < 6; i++) world.props.push({ kind: 'pillar', x: 4.5 + i * 3.8, y: 3.5, solid: true });
    } else if (m.theme === 'region') {
      world.props.push({ kind: 'obelisk', x: 13, y: 2, solid: true });
      world.props.push({ kind: 'portal', x: 3, y: 18, color: '#c7a879', phase: 0, label: 'Castelo' });
      world.targets.push({ kind: 'castle', x: 3, y: 19, label: 'Portal do Castelo', hint: 'RETORNAR' });
      m.portals.forEach((p, i) => {
        world.props.push({ kind: 'portal', x: p.x, y: p.y, color: p.color, phase: i * 1.7, label: p.label });
        world.targets.push({ kind: 'biome', x: p.x, y: p.y + .8, id: p.id, label: p.label, hint: 'EXPLORAR' });
      });
      world.props.push({ kind: 'campfire', x: 14, y: 15, solid: false });
      world.targets.push({ kind: 'rest', x: 14, y: 16, label: 'Acampamento', hint: 'DESCANSAR' });
      world.props.push({ kind: 'shrine', x: 13, y: 3, solid: true });
      world.targets.push({ kind: 'boss', x: 13, y: 4.3, id: state.chosenRegion, label: `Selo · ${REGION_BOSSES[state.chosenRegion]?.name || 'Regente'}`, hint: (state.regionWins[state.chosenRegion] || 0) >= 3 ? 'DESAFIAR' : `${Math.max(0, 3 - (state.regionWins[state.chosenRegion] || 0))} VITÓRIAS` });
      for (let i = 0; i < 16; i++) { const tx=2+(i*7%24),ty=2+(i*11%17); if(dist(tx,ty,14,18)<3 || isWalkPath(tx,ty) || m.portals.some(p=>dist(tx,ty,p.x,p.y)<2.2)) continue; world.props.push({ kind: 'tree', x: tx, y: ty, scale: .72 + noise(i, 3, m.seed) * .45, solid: false }); }
      for (let i = 0; i < 7; i++) world.props.push({ kind: 'rock', x: 5 + i * 2.8, y: 12 + (i % 2) * 3, scale: .65, solid: false });
    } else {
      world.props.push({ kind: 'portal', x: 2, y: 19, color: '#c9ab7d', phase: .4, label: 'Saída' });
      world.targets.push({ kind: 'back-region', x: 2, y: 20, label: 'Portal de retorno', hint: 'RETORNAR' });
      const chestAlreadyOpened = state.worldProgress.openedChests.includes(m.key);
      world.props.push({ kind: chestAlreadyOpened ? 'chestOpen' : 'chest', x: 25, y: 5, solid: true });
      world.targets.push({ kind: 'chest', x: 25, y: 6, id: `chest:${m.key}`, label: 'Baú antigo', hint: state.worldProgress.openedChests.includes(m.key) ? 'VAZIO' : 'ABRIR' });
      world.props.push({ kind: 'shrine', x: 25, y: 18, solid: true });
      world.targets.push({ kind: 'boss', x: 25, y: 19, id: state.chosenRegion, label: `Santuário · ${REGION_BOSSES[state.chosenRegion]?.name || 'Regente'}`, hint: (state.regionWins[state.chosenRegion] || 0) >= 3 ? 'DESAFIAR' : 'SELADO' });
      // Os grupos são materializados depois da decoração, para respeitar colisões.
      const scatterCount = m.theme === 'forest' ? 34 : 24;
      for (let i = 0; i < scatterCount; i++) {
        const x = 1 + Math.floor(noise(i, 1, m.seed) * 26), y = 1 + Math.floor(noise(i, 7, m.seed) * 20);
        if (isWalkPath(x, y) || dist(x, y, 3, 18) < 3 || dist(x, y, 25, 5) < 2 || dist(x, y, 25, 18) < 2 || [[13,8],[18,5],[22,14],[12,16],[7,12]].some(q=>dist(x,y,q[0],q[1])<2.1)) continue;
        const variantKinds = { bosque:'tree', clareira:'crystal', pantano:'vent', cume:'rock', mina:'gear', cratera:'vent', praia:'shell', recife:'coral', 'falésias':'deadTree', dunas:'cactus', oasis:'tree', ruinas:'ruin' };
        const kind = m.biome?.id ? (i % 4 === 0 ? (variantKinds[m.biome.id] || 'rock') : (m.theme === 'forest' ? 'tree' : m.theme === 'mountain' ? 'rock' : m.theme === 'coast' ? 'coral' : 'cactus')) : 'rock';
        world.props.push({ kind, x, y, scale: .62 + noise(i, 9, m.seed) * .5, solid: ['tree','rock','cactus'].includes(kind) });
      }
      for (let i = 0; i < 8; i++) world.props.push({ kind: 'ruin', x: 4 + i * 2.7, y: 3 + (i % 3) * 5, scale: .7 + (i % 2) * .3, solid: true });
      spawnBiomeHordes();
    }
    world.props.sort((a, b) => (a.x + a.y) - (b.x + b.y));
    world.nearest = null;
    world.transition = 1;
    updateWorldAmbient();
    world.last = 0;
    world.ready = true;
    // A geometria do mapa é reconstruída deterministicamente; os atores e o
    // combate vêm do snapshot persistido quando ele existe.
    const generatedBaseline = world.enemies.slice();
    const restored=restoreWorldSnapshot(world.mapKey, generatedBaseline);
    world.cameraLocked=false;world.cameraDragging=false;world.cameraDragPointerId=null;world.cameraDragButton=1;world.cameraDragMoved=false;world.cameraPress=null;world.pointerLockedUiPress=null;world.arcaneLeap=null;world.playerJumpHeight=0;world.dash=0;world.dashCooldown=0;
    world.cameraZoom=clamp(Number(world.cameraZoom)||1.16,1.0,1.36);
    if(!restored)centerCameraOnHero();
    clampFreeCamera();
  }

  function skillIconMarkup(classId, slot) {
    const icons = {
      'magic-tanker': {
        1: '<path d="M12 2v6m-3-3h6M6 21l12-12M8 8l8 8M4 20l4-4"/><path d="M14 4l6 6-3 3-6-6z"/>',
        2: '<path d="M12 2l8 4v5c0 5-3.5 8.5-8 11-4.5-2.5-8-6-8-11V6z"/><path d="M8 12l2.5 2.5L16 9"/>',
        3: '<path d="M12 21s-8-4.5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6.5-8 11-8 11z"/><path d="M12 9v6m-3-3h6"/>',
        4: '<circle cx="12" cy="12" r="3"/><path d="M12 1v5m0 12v5M1 12h5m12 0h5M4.2 4.2l3.5 3.5m8.6 8.6 3.5 3.5m0-15.6-3.5 3.5m-8.6 8.6-3.5 3.5"/>'
      },
      'archer-healer': {
        1: '<path d="M3 21L21 3M8 16l-3-3m8-2 4 4m-1-11 4 4"/><path d="M14 3l7 0-7 7"/>',
        2: '<path d="M3 21L21 3M10 14l-4-4m7-1 4 4"/><path d="M13 3h8v8"/><path d="M3 17l4 4"/>',
        3: '<path d="M4 4l8 8m0-8-8 8M16 4l4 4m-4 0 4-4M4 16l8 4m-8 0 8-4m4 0 4 4m-4 0 4-4"/>',
        4: '<path d="M12 21s-8-4.5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6.5-8 11-8 11z"/><path d="M12 9v6m-3-3h6"/>'
      }
    };
    return `<svg class="skill-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${icons[classId]?.[slot] || icons['magic-tanker'][slot]}</svg>`;
  }
  function skillTooltipMarkup(skill) {
    const stats=[];
    if(skill.mult)stats.push(`DANO ×${Number(skill.mult).toFixed(2)}`);
    if(skill.power)stats.push(`PODER ${skill.power}`);
    if(skill.range)stats.push(`ALCANCE ${skill.range}`);
    if(skill.radius)stats.push(`ÁREA ${skill.radius}`);
    if(skill.kind==='guard')stats.push(`REDUÇÃO ${Math.round((skill.guardReduction||0)*100)}%`);
    if(skill.kind==='toggle')stats.push('ATIVA/DESATIVA · DANO ABSORVIDO PELA MANA · IMÓVEL');
    if(skill.stunDuration)stats.push(`ATORDOA ${skill.stunDuration.toFixed(1)}s`);
    if(skill.kind==='heal')stats.push(`CURA ${Math.round((skill.ratio||0)*100)}% DO VIGOR`);
    stats.push(skill.cost?`${skill.cost} FOCO`:'SEM CUSTO');
    stats.push(`RECARGA ${skill.cooldown.toFixed(1)}s`);
    return `<span class="skill-tooltip" role="tooltip"><strong>${escapeAttr(skill.name)}</strong><span>${escapeAttr(skill.description)}</span><small>${escapeAttr(stats.join(' · '))}</small></span>`;
  }
  function renderWorldScene() {
    const m=worldDescriptor(),hero=state.hero;
    const mapLabel=state.view==='castle'?'CASTELO':state.view==='region'?'REGIÃO':'EXPLORAÇÃO';
    const classId=hero?.classId||'magic-tanker';
    const keys=['Q','W','E','R'];
    const skillMarkup=SkillCatalog.forClass(hero?.classId||'magic-tanker').map((skill,i)=>`<button class="action-skill-button" data-action="action-skill" data-id="${skill.slot}" aria-keyshortcuts="${['Q','W','E','R'][i]}" aria-label="${escapeAttr(skill.name)}. ${escapeAttr(skill.description)}. ${keys[i]}" data-skill-slot="${skill.slot}"><kbd>${keys[i]}</kbd>${skillIconMarkup(classId,skill.slot)}<small class="skill-cooldown"></small>${skillTooltipMarkup(skill)}</button>`).join('');
    return `<section class="world-scene" data-world="${m.key}" data-class="${classId}">
      <canvas id="world-canvas" aria-label="Mapa explorável em perspectiva isométrica"></canvas>
      <div class="world-vignette"></div>
      <div class="world-topline"><div class="world-location"><span class="world-location-mark">✦</span><div><small>${mapLabel} · ${m.subtitle}</small><strong>${m.name}</strong></div></div></div>
      <div class="world-consumable-dock" aria-label="Consumíveis rápidos">
        <button type="button" class="world-consumable-slot potion" id="world-potion-slot" data-action="use-consumable" data-id="potion" aria-keyshortcuts="1" title="Poção de Âmbar · 1"><span class="consumable-symbol">✚</span><span class="consumable-copy"><b>POÇÃO</b><small id="world-potion-count">×${state.items.potions} · 1</small></span><i id="world-potion-progress"></i></button>
        <button type="button" class="world-consumable-slot ether" id="world-ether-slot" data-action="use-consumable" data-id="ether" aria-keyshortcuts="2" title="Éter Condensado · 2"><span class="consumable-symbol">✧</span><span class="consumable-copy"><b>ÉTER</b><small id="world-ether-count">×${state.items.ethers} · 2</small></span><i id="world-ether-progress"></i></button>
      </div>
      <div class="world-kill-streak" id="world-kill-streak" hidden><small>ABATES EM SEQUÊNCIA</small><strong id="world-kill-streak-count">2×</strong></div>
      <div class="world-combat-callout" id="world-combat-callout" hidden aria-live="polite"><small id="world-combat-callout-kicker"></small><strong id="world-combat-callout-title"></strong></div>
      <div class="world-damage-meter" id="world-damage-meter" hidden><div><small>DANO NO CONFRONTO</small><strong id="world-damage-total">0</strong><span id="world-damage-dps">0 DPS</span></div></div>
      <div class="world-utility">
        <button class="world-gear-button" type="button" data-action="world-menu-toggle" aria-label="Abrir menu e dicas" aria-expanded="false" aria-controls="world-menu-panel" title="Menu e dicas"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-1.7 2.94-.08-.03a1.7 1.7 0 0 0-1.82.3l-.07.06h-3.4l-.03-.09a1.7 1.7 0 0 0-1.4-1.25l-.1-.02-2.4-2.4.03-.08a1.7 1.7 0 0 0-.3-1.82l-.06-.07v-3.4l.09-.03a1.7 1.7 0 0 0 1.25-1.4l.02-.1 2.4-2.4.08.03a1.7 1.7 0 0 0 1.82-.3l.07-.06h3.4l.03.09a1.7 1.7 0 0 0 1.4 1.25l.1.02 2.4 2.4-.03.08a1.7 1.7 0 0 0 .3 1.82l.06.07v1.5z"/></svg></button>
        <div class="world-menu-panel" id="world-menu-panel" hidden>
          <header><span>JORNADA</span><strong>Menu do aventureiro</strong></header>
          <div class="world-menu-actions">
            <button data-action="world-character">Personagem <kbd>C</kbd></button><button data-action="world-bestiary">Bestiário <kbd>B</kbd></button><button data-action="world-workshop">Oficina <kbd>O</kbd></button><button data-action="world-export">Exportar jornada <kbd>J</kbd></button><button data-action="open-pause">Pausar <kbd>ESC</kbd></button><button class="menu-danger" data-action="world-reset">Nova jornada <kbd>N</kbd></button>
          </div>
          <div class="world-menu-resources"><span>◈ ${state.gold} bronze</span><span>✚ ${state.items.potions} poções</span><span>✧ ${state.items.ethers} éter</span></div>
          <div class="world-menu-camera"><span id="world-camera-mode">CÂMERA LIVRE · Y</span><strong>ARRASTE COM ESQUERDO EM QUALQUER PONTO · BOTÃO DO MEIO TAMBÉM MOVE · RODA = ZOOM</strong></div>
          <section class="world-menu-tips"><strong>CONTROLES</strong><div><kbd>BOTÃO DIREITO</kbd><span>Segure para caminhar continuamente na direção do cursor</span></div><div><kbd>SHIFT</kbd><span>Segure enquanto caminha para correr com o Magic Tanker</span></div><div><kbd>BOTÃO ESQUERDO</kbd><span>Selecionar/interagir; confirmar ataque A ou magia preparada</span></div><div><kbd>ARRASTAR TERRENO</kbd><span>Segure e arraste o esquerdo em qualquer ponto; o botão do meio também move a câmera</span></div><div><kbd>Q W E R</kbd><span>Preparar magia sem lançamento automático; clique esquerdo confirma. Tanker W alterna Égide</span></div><div><kbd>A</kbd><span>Preparar ataque básico; mire e confirme com o botão esquerdo</span></div><div><kbd>ESPAÇO</kbd><span>Interagir com o objeto ou personagem próximo</span></div><div><kbd>1 / 2</kbd><span>Usar poção / éter</span></div><div><kbd>RODA</kbd><span>Zoom curto para aproximar/afastar</span></div><div><kbd>Y</kbd><span>Alternar câmera livre e câmera presa ao herói</span></div><div><kbd>ENTER</kbd><span>Interação alternativa</span></div><div><kbd>ESC</kbd><span>Abrir pausa</span></div></section>
        </div>
      </div>
      <div class="world-minimap-frame"><div class="world-minimap-title"><span>MAPA LOCAL</span><strong id="world-time-label">DIA · 09:00</strong></div><canvas id="world-minimap" width="168" height="126"></canvas></div>
      <div class="world-combat-footer">
        <div class="world-action-bar" id="world-action-bar" hidden><button class="basic-attack-button" data-action="action-basic" aria-keyshortcuts="A" aria-label="Preparar ataque básico · A; confirmar com botão esquerdo" title="A prepara o ataque; mova o cursor e confirme com o botão esquerdo"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20L19 5m-2-2 4 4M7 13l4 4m-1-9 4 4"/></svg><kbd>A</kbd></button><div class="action-skill-list" id="action-skill-list">${skillMarkup}</div></div>
        <div class="world-resource-footer" id="world-resource-footer" aria-label="Vigor e mana do personagem">
          <div class="world-resource-meter world-resource-health" title="Vida" aria-label="Vida"><i id="world-hp-fill"></i><strong id="world-hp-text">0 / 0</strong></div>
          <div class="world-resource-meter world-resource-mana" title="Mana" aria-label="Mana"><i id="world-mana-fill"></i><strong id="world-mana-text">0 / 0</strong></div>
        </div>
        <div class="world-xp-footer" id="world-xp-footer" aria-label="Experiência do personagem">
          <div class="world-xp-footer-head"><span>EXPERIÊNCIA</span><strong id="world-xp-text">0 / 0 XP</strong></div>
          <div class="world-xp-footer-track"><i id="world-xp-fill"></i></div>
        </div>
      </div>
      <div class="world-action-prompt" id="world-action-prompt" hidden><kbd>ESQ.</kbd><span><b id="world-action-title"></b><small id="world-action-hint"></small></span><span class="world-action-arrow">↗</span></div>
      <div class="world-toast" id="world-toast" aria-live="polite"></div>
    </section>`;
  }

  renderScene = function () {
    if (activeWorldView() && state.started) return renderWorldScene();
    return originalRenderScene();
  };

  function enterWorldView(view) {
    if (activeWorldView()) saveWorldPosition();
    const key = state.view;
    if (['character', 'bestiary', 'workshop'].includes(view)) state.exploreReturnView = key;
    state.view = view;
    renderApp();
  }
  navigate = function (target) {
    if (state.view === 'battle' && !state.battle?.outcome) { toast('Finalize o combate antes de mudar de área.', 'bad'); return; }
    if (state.view === 'battle' && state.battle?.outcome) state.battle = null;
    if (!state.started) { toast('Crie seu personagem primeiro.', 'bad'); return; }
    if (target === 'character' || target === 'bestiary' || target === 'workshop') { enterWorldView(target); return; }
    if (target === 'castle') { state.exploreReturnView = null; state.view = 'castle'; renderApp(); return; }
    if (target === 'region' && state.chosenRegion) { state.view = 'region'; renderApp(); }
  };

  renderApp = function () {
    const wantsWorld = activeWorldView() && state.started;
    const requestedKey = wantsWorld ? worldKeyForView() : null;
    // Captura antes que a interface substitua o Canvas. Isso cobre navegação
    // pelo HUD, mudanças diretas de view e abertura de qualquer menu.
    if (world.ready && state.started && (!wantsWorld || world.mapKey !== requestedKey)) saveWorldPosition();
    if (!wantsWorld) stopWorldLoop();
    if (!state.started && world.ready) {
      world.ready = false;
      world.mapKey = '';
      world.time = 0; world.clockOffset = 0; world.suspendedAt = 0; world.clockPaused = false; world.last = 0;
      world.enemies = []; world.particles = [];
      world.actionCombat.attackHeld = false;
    }
    originalRenderApp();
    const root = $('#app');
    root.classList.toggle('is-explore', activeWorldView() && state.started);
    root.classList.toggle('is-battle', state.view === 'battle');
    if (activeWorldView() && state.started) requestAnimationFrame(() => startWorldLoop());
  };

  function stopWorldLoop() {
    if (document.pointerLockElement===world.canvas) { try{document.exitPointerLock?.();}catch(_){} }
    if (world.raf) cancelAnimationFrame(world.raf);
    world.raf = 0;
    // Preserva o mundo vivo: apenas desacopla a camada de apresentação.
    // O relógio do mundo será congelado até o Canvas ser anexado novamente.
    WorldPersistence.pauseClock(world, performance.now());
    world.canvas?.classList.remove('is-camera-dragging');
    world.canvas = null; world.ctx = null; world.mini = null; world.miniCtx = null;
    worldKeys.clear(); world.shiftHeld = false; world.running = false; world.runBlend = 0; world.sprintBlend = 0; world.runHoldTime = 0; world.actionCombat.attackHeld = false; world.moveOrder = null; world.autoMoveVector = null; world.rightMouseHeld=false;world.pointerId=null;world.cameraDragging=false;world.cameraDragPointerId=null;world.cameraPress=null;
  }
  function startWorldLoop() {
    const canvas = $('#world-canvas');
    if (!canvas || !activeWorldView() || !state.started) return;
    if (world.canvas !== canvas) {
      const requestedKey = worldKeyForView();
      const resumeSameMap = world.ready && world.mapKey === requestedKey;
      stopWorldLoop();
      const now = performance.now();
      if ($('#overlay-root')?.innerHTML?.trim() || (world.actionCombat.hitStopRemaining||0)>0) {
        WorldPersistence.pauseClock(world, now);
        if((world.actionCombat.hitStopRemaining||0)>0)world.hitStopLastAt=now;
      } else WorldPersistence.resumeClock(world, now);
      world.canvas = canvas; world.ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
      if(worldResizeObserver){worldResizeObserver.observe(world.canvas);if(world.canvas.parentElement)worldResizeObserver.observe(world.canvas.parentElement);}
      world.canvas.addEventListener('pointerdown', handleWorldPointerDown);
      world.canvas.addEventListener('pointerleave', () => { if(!world.rightMouseHeld&&!world.cameraDragging&&!world.cameraPress&&!world.actionCombat.aimingSkillSlot&&!world.actionCombat.aimingBasic)world.pointerInsideCanvas=false; });
      world.canvas.addEventListener('wheel', handleWorldWheel, { passive: false });
      world.canvas.addEventListener('pointerup', handleWorldPointerUp);
      world.canvas.addEventListener('pointercancel', handleWorldPointerUp);
      world.canvas.addEventListener('lostpointercapture', handleWorldPointerUp);
      world.canvas.addEventListener('contextmenu',event=>event.preventDefault());
      world.mini = $('#world-minimap'); world.miniCtx = world.mini?.getContext('2d');
      if (!resumeSameMap) buildWorld();
      else {
        world.last = 0;
        world.nearest = nearestInteraction();
        updateWorldAmbient();
        updateActionHUD();
      }
      resizeWorld(); updateActionHUD();
      world.last = now;
      world.raf = requestAnimationFrame(worldFrame);
    }
  }
  function resizeWorld() {
    if (!world.canvas) return;
    const rect = world.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(rect.width * dpr)), h = Math.max(1, Math.round(rect.height * dpr));
    if (world.canvas.width !== w || world.canvas.height !== h) { world.canvas.width = w; world.canvas.height = h; }
    world.dpr = dpr; world.width = rect.width; world.height = rect.height;
    world.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const fit=clamp(Math.min(world.width/1050,world.height/610)*1.08,.58,1.18);
    world.cameraScale=clamp(fit*(world.cameraZoom||1.16),.48,1.68);
    if(world.cameraLocked)updateCameraFollow(.12);else clampFreeCamera();
    refreshWorldPointerWorld();
  }
  let worldResizeObserver=null;
  window.addEventListener('resize', () => { if (activeWorldView()) resizeWorld(); });
  if(typeof ResizeObserver!=='undefined'){
    worldResizeObserver=new ResizeObserver(()=>{if(activeWorldView()&&world.canvas?.isConnected)resizeWorld();});
    const observeWorldCanvas=()=>{const canvas=$('#world-canvas');if(canvas){worldResizeObserver.observe(canvas);if(canvas.parentElement)worldResizeObserver.observe(canvas.parentElement);}};
    document.addEventListener('DOMContentLoaded',observeWorldCanvas,{once:true});
  }

  function tileToScreen(x, y, z = 0) {
    const s = world.cameraScale || 1;
    const a = world.cameraRotation || 0, c = Math.cos(a), sn = Math.sin(a);
    const rx = x * c - y * sn, ry = x * sn + y * c;
    return {
      x: world.width * .5 + ((rx - ry) * TILE_W * .5 - world.cameraX) * s,
      y: world.height * .53 + ((rx + ry) * TILE_H * .5 - world.cameraY - z) * s
    };
  }

  function screenToWorldPoint(x, y) {
    return Navigation.screenToWorldPoint(x, y, {
      width: world.width, height: world.height, tileWidth: TILE_W, tileHeight: TILE_H,
      scale: world.cameraScale || 1, rotation: world.cameraRotation || 0,
      cameraX: world.cameraX, cameraY: world.cameraY
    });
  }
  function projectedHeroCameraPoint() {
    const a=world.cameraRotation||0,c=Math.cos(a),sn=Math.sin(a);
    const rx=world.playerX*c-world.playerY*sn,ry=world.playerX*sn+world.playerY*c;
    return {x:(rx-ry)*TILE_W*.5,y:(rx+ry)*TILE_H*.5};
  }
  function centerCameraOnHero() {
    const point=projectedHeroCameraPoint();world.cameraX=point.x;world.cameraY=point.y;
  }
  function updateCameraFollow(step) {
    if(!world.cameraLocked)return;
    const target=projectedHeroCameraPoint(),factor=Math.min(1,Math.max(0,step)*6.8);
    world.cameraX+=(target.x-world.cameraX)*factor;
    world.cameraY+=(target.y-world.cameraY)*factor;
  }
  function clampFreeCamera() {
    const scale=Math.max(.1,world.cameraScale||1),marginX=world.width/(scale*2)*.72,marginY=world.height/(scale*2)*.72;
    const minX=-MAP_H*TILE_W*.5-marginX,maxX=MAP_W*TILE_W*.5+marginX;
    const minY=-marginY,maxY=(MAP_W+MAP_H)*TILE_H*.5+marginY;
    world.cameraX=clamp(world.cameraX,minX,maxX);world.cameraY=clamp(world.cameraY,minY,maxY);
  }
  function toggleCameraLock() {
    world.cameraLocked=!world.cameraLocked;
    if(world.cameraLocked)showWorldMessage('CÂMERA PRESA AO HERÓI · Y PARA LIBERAR.',1150);
    else showWorldMessage('CÂMERA LIVRE · ARRASTE COM O BOTÃO DO MEIO · Y PARA FIXAR.',1500);
    const mode=$('#world-camera-mode');if(mode)mode.textContent=world.cameraLocked?'CÂMERA PRESA · Y':'CÂMERA LIVRE · Y';
    const gear=$('.world-gear-button');if(gear)gear.setAttribute('aria-label',world.cameraLocked?'Menu e dicas · câmera presa':'Menu e dicas · câmera livre');
  }
  function updateCameraEdgePan(step) {
    if(world.cameraLocked||world.cameraDragging||world.cameraPress||world.rightMouseHeld||!world.pointerInsideCanvas||world.actionCombat.aimingSkillSlot||world.actionCombat.aimingBasic)return;
    const edge=34,x=world.pointerScreenX,y=world.pointerScreenY,w=world.width,h=world.height;
    const strength=value=>clamp((value-(w-edge))/edge,0,1)-clamp((edge-value)/edge,0,1);
    const vertical=value=>clamp((value-(h-edge))/edge,0,1)-clamp((edge-value)/edge,0,1);
    const vx=strength(x),vy=vertical(y);
    if(Math.abs(vx)+Math.abs(vy)<.01)return;
    const speed=360*step/Math.max(.65,world.cameraScale||1);
    world.cameraX+=vx*speed;world.cameraY+=vy*speed;clampFreeCamera();
  }
  function currentDayNight(){
    world.dayNight=DayNight.sample(world.time||0);
    const label=$('#world-time-label');
    if(label){const text=`${world.dayNight.phase} · ${world.dayNight.clockText}`;if(label.textContent!==text)label.textContent=text;}
    return world.dayNight;
  }
  function buildHeroPath(start, destination) {
    // A busca consulta centenas de células. Congelamos a geometria dos sólidos
    // e as posições dos inimigos durante esta busca para evitar recriar listas
    // de colisão a cada amostra do A*.
    const canWalk = createHeroPathPredicate();
    const result = Navigation.findPath(start, destination, {
      width: MAP_W, height: MAP_H, step: .5, targetTolerance: .38, canWalk
    });
    const path = Navigation.smoothPath(start, result.path, canWalk, .13);
    let endpoint = result.endpoint || { x: start.x, y: start.y };
    let finalPoint = result.reached && canWalk(destination.x, destination.y) &&
      Navigation.lineIsWalkable(endpoint, destination, canWalk, .12)
      ? { x: destination.x, y: destination.y } : { x: endpoint.x, y: endpoint.y };
    if (!path.length && dist(start.x, start.y, finalPoint.x, finalPoint.y) > .12 &&
        Navigation.lineIsWalkable(start, finalPoint, canWalk, .12)) path.push(finalPoint);
    else if (path.length && dist(path[path.length - 1].x, path[path.length - 1].y, finalPoint.x, finalPoint.y) > .10) path.push(finalPoint);
    return { path, destination: finalPoint, reached: result.reached, expanded: result.expanded };
  }
  function issueWorldMoveOrder(destination) {
    if (!state.hero || state.hero.hp <= 0 || !activeWorldView()) return false;
    if(world.actionCombat.tankWardActive){world.moveOrder=null;world.autoMoveVector=null;return false;}
    world.pendingInteraction=null;
    const target = {
      x: clamp(destination.x, .7, MAP_W - .7),
      y: clamp(destination.y, .7, MAP_H - .7)
    };
    const start = { x: world.playerX, y: world.playerY };
    const result = buildHeroPath(start, target);
    if (!result.path.length || dist(start.x, start.y, result.destination.x, result.destination.y) < .12) {
      world.moveOrder = null;
      if (dist(start.x, start.y, target.x, target.y) > .4) showWorldMessage('NÃO HÁ UMA ROTA LIVRE ATÉ ESSE PONTO.', 1200);
      return;
    }
    world.moveOrder = {
      path: result.path, destination: result.destination,
      pathAge: 0, blockedFor: 0, lastX: world.playerX, lastY: world.playerY
    };
    world.autoMoveVector = null;
    world.actionCombat.autoApproach = null;
    world.actionCombat.approachPath = null;
    world.actionCombat.pathTargetId = null;
    if (!result.reached) showWorldMessage('ROTA PARCIAL · CONTORNANDO OBSTÁCULOS.', 1050);
    return true;
  }
  function findEnemyAtScreenPoint(x, y) {
    const candidates = [];
    for (const enemy of actionEnemies()) {
      const anchor = tileToScreen(enemy.x, enemy.y);
      const scale = (world.cameraScale || 1) * (enemy.isBoss ? 1.5 : 1);
      const radiusX = (enemy.isBoss ? 42 : enemy.speciesId === 'brotling' ? 33 : 30) * scale;
      const radiusY = (enemy.isBoss ? 56 : enemy.speciesId === 'brotling' ? 48 : 42) * scale;
      const centerY = anchor.y - (enemy.isBoss ? 34 : 25) * scale;
      const dx = (x - anchor.x) / Math.max(1, radiusX);
      const dy = (y - centerY) / Math.max(1, radiusY);
      const score = dx * dx + dy * dy;
      if (score <= 1.18) candidates.push({ enemy, depth: anchor.y, score });
    }
    candidates.sort((a, b) => b.depth - a.depth || a.score - b.score);
    return candidates[0]?.enemy || null;
  }
  function selectWorldEnemy(enemy) {
    if (!enemy || enemy.dead || enemy.hp <= 0) return;
    world.actionCombat.targetId = enemy.id;
    updateActionHUD();
  }
  function findWorldTargetAtScreenPoint(x,y) {
    let best=null,bestScore=Infinity;
    for(const target of world.targets){
      const point=tileToScreen(target.x,target.y),dx=x-point.x,dy=y-point.y;
      const radius=target.kind==='chest'?44:target.kind==='boss'?48:39;
      const score=(dx*dx+dy*dy)/(radius*radius);
      if(score<=1.25&&score<bestScore){best=target;bestScore=score;}
    }
    return best;
  }
  function pointerClientPosition(event) {
    return world.pointerLocked
      ? {x:world.pointerVirtualX,y:world.pointerVirtualY}
      : {x:event.clientX,y:event.clientY};
  }
  function canvasPointFromEvent(event) {
    const rect=world.canvas?.getBoundingClientRect();
    if(!rect||rect.width<=0||rect.height<=0)return null;
    // Em Pointer Lock o navegador mantém clientX/clientY parados; usamos um
    // cursor virtual atualizado por movementX/movementY e limitado ao cenário.
    const client=pointerClientPosition(event);
    if(Math.abs(rect.width-world.width)>.5||Math.abs(rect.height-world.height)>.5)resizeWorld();
    return Navigation.clientToCanvasPoint(client.x,client.y,rect,world.width,world.height);
  }
  function requestWorldPointerLock(event,localPoint=null) {
    if(!world.canvas||!activeWorldView()||!state.started||document.pointerLockElement===world.canvas||world.pointerLockRequested)return;
    if(typeof world.canvas.requestPointerLock!=='function'){
      showWorldMessage('CAPTURA DO MOUSE NÃO SUPORTADA NESTE NAVEGADOR.',1700);return;
    }
    const rect=world.canvas.getBoundingClientRect();
    world.pointerVirtualX=clamp(Number(event?.clientX)||rect.left+(localPoint?.x||world.width*.5),rect.left,rect.right);
    world.pointerVirtualY=clamp(Number(event?.clientY)||rect.top+(localPoint?.y||world.height*.5),rect.top,rect.bottom);
    world.pointerLockRequested=true;
    try{
      const result=world.canvas.requestPointerLock();
      if(result&&typeof result.catch==='function')result.catch(()=>{
        world.pointerLockRequested=false;
        showWorldMessage('NÃO FOI POSSÍVEL PRENDER O MOUSE · CLIQUE NO JOGO PARA TENTAR NOVAMENTE.',1900);
      });
    }catch(_){world.pointerLockRequested=false;showWorldMessage('NÃO FOI POSSÍVEL PRENDER O MOUSE NESTE CONTEXTO.',1700);}
  }
  function virtualUiTargetAtPointer() {
    if(!world.pointerLocked)return null;
    const element=document.elementFromPoint?.(world.pointerVirtualX,world.pointerVirtualY);
    const control=element?.closest?.('button,[data-action],a,input,select,textarea');
    if(!control||control===world.canvas||world.canvas?.contains(control)||control.disabled)return null;
    return control;
  }
  function dispatchVirtualUiClick(press) {
    if(!press?.target?.isConnected||press.target.disabled)return;
    const target=press.target;
    target.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window,button:press.button||0,clientX:world.pointerVirtualX,clientY:world.pointerVirtualY}));
  }
  function rememberWorldPointer(event) {
    const local=canvasPointFromEvent(event);if(!local)return null;
    world.pointerScreenX=local.x;world.pointerScreenY=local.y;world.pointerHasPosition=true;world.pointerInsideCanvas=true;
    world.mouseWorldPoint=screenToWorldPoint(local.x,local.y);
    if(world.actionCombat.aimingSkillSlot&&!world.rightMouseHeld){
      const skill=SkillCatalog.get(state.hero?.classId,world.actionCombat.aimingSkillSlot);
      if(skill?.kind==='heal')world.aimPreviewPoint={x:world.playerX,y:world.playerY};
      else world.aimPreviewPoint=skill?.range
        ? Aiming.clampPointToRange({x:world.playerX,y:world.playerY},world.mouseWorldPoint,skill.range,{minX:.7,maxX:MAP_W-.7,minY:.7,maxY:MAP_H-.7},{x:world.facingWorldX||1,y:world.facingWorldY||0})
        : {...world.mouseWorldPoint};
    }
    return local;
  }
  function getMouseAimPoint(range=12) {
    const fallback={x:world.playerX+(world.facingWorldX||1)*range,y:world.playerY+(world.facingWorldY||0)*range};
    const point=world.mouseWorldPoint||fallback;
    return Aiming.clampPointToRange({x:world.playerX,y:world.playerY},point,range,
      {minX:.7,maxX:MAP_W-.7,minY:.7,maxY:MAP_H-.7},{x:world.facingWorldX||1,y:world.facingWorldY||0});
  }
  function refreshWorldPointerWorld() {
    if(!world.pointerHasPosition)return;
    world.mouseWorldPoint=screenToWorldPoint(world.pointerScreenX,world.pointerScreenY);
    const slot=world.actionCombat.aimingSkillSlot;
    if(slot&&!world.rightMouseHeld){
      const skill=SkillCatalog.get(state.hero?.classId,slot);
      if(skill?.kind==='heal')world.aimPreviewPoint={x:world.playerX,y:world.playerY};
      else if(skill?.range){const point=Aiming.clampPointToRange({x:world.playerX,y:world.playerY},world.mouseWorldPoint,skill.range,{minX:.7,maxX:MAP_W-.7,minY:.7,maxY:MAP_H-.7},{x:world.facingWorldX||1,y:world.facingWorldY||0});world.aimPreviewPoint={x:point.x,y:point.y};}
      else world.aimPreviewPoint={x:world.mouseWorldPoint.x,y:world.mouseWorldPoint.y};
    }
  }
  function updateHeldPointerMove() {
    if(!world.rightMouseHeld||world.actionCombat.tankWardActive||!world.mouseWorldPoint)return;
    const now=performance.now(),previous=world.moveOrder?.destination,destination=world.mouseWorldPoint;
    if(now-(world.lastPointerRepathAt||0)<165)return;
    if(previous&&dist(previous.x,previous.y,destination.x,destination.y)<.24)return;
    issueWorldMoveOrder(destination);
    world.moveMarker={x:destination.x,y:destination.y,life:.38,maxLife:.38};
    world.lastPointerRepathAt=now;
  }

  function beginWorldCameraDrag(event, origin=null) {
    if(world.cameraLocked){showWorldMessage('CÂMERA PRESA · PRESSIONE Y PARA LIBERAR.',900);return false;}
    world.cameraDragging=true;
    world.cameraDragPointerId=Number.isFinite(event.pointerId)?event.pointerId:(Number.isFinite(origin?.pointerId)?origin.pointerId:null);
    world.cameraDragButton=Number.isFinite(origin?.button)?origin.button:event.button;
    const client=pointerClientPosition(event);
    world.cameraDragLastX=Number.isFinite(origin?.x)?origin.x:client.x;
    world.cameraDragLastY=Number.isFinite(origin?.y)?origin.y:client.y;
    world.cameraDragMoved=false;world.cameraPress=null;
    world.moveOrder=null;world.autoMoveVector=null;world.rightMouseHeld=false;world.pointerId=null;
    try{if(world.cameraDragPointerId!=null)world.canvas?.setPointerCapture?.(world.cameraDragPointerId);}catch(_){}
    world.canvas?.classList.add('is-camera-dragging');
    return true;
  }
  function handleWorldPointerMove(event) {
    if(!world.canvas||!activeWorldView())return;
    if(world.pointerLocked&&event.type==='pointermove')return;
    if(!world.pointerLocked&&event.type==='mousemove')return;
    const rect=world.canvas.getBoundingClientRect();
    if(world.pointerLocked){
      world.pointerVirtualX=clamp(world.pointerVirtualX+(Number(event.movementX)||0),rect.left,rect.right);
      world.pointerVirtualY=clamp(world.pointerVirtualY+(Number(event.movementY)||0),rect.top,rect.bottom);
    }
    const client=pointerClientPosition(event),clientX=client.x,clientY=client.y;
    const inside=clientX>=rect.left&&clientX<=rect.right&&clientY>=rect.top&&clientY<=rect.bottom;
    const dragPointerMatches=world.cameraDragPointerId==null||event.pointerId==null||event.pointerId===world.cameraDragPointerId;

    // O clique esquerdo só vira ação quando é solto sem arrastar. Se ultrapassar
    // o limiar de 4 px, passa a ser pan da câmera, inclusive quando começou sobre
    // uma criatura ou objeto. Isso deixa o gesto previsível e sem competir com seleção.
    if(world.cameraPress){
      const press=world.cameraPress,pressMatches=press.pointerId==null||event.pointerId==null||event.pointerId===press.pointerId;
      if(pressMatches&&Math.hypot(clientX-press.startX,clientY-press.startY)>=4){
        world.cameraPress=null;
        beginWorldCameraDrag(event,{pointerId:press.pointerId,button:press.button,x:press.startX,y:press.startY});
        if(!world.cameraDragging)return;
      }else if(pressMatches){
        if(inside){const local=rememberWorldPointer(event);if(local)refreshWorldPointerWorld();}
        return;
      }
    }

    if(world.cameraDragging&&dragPointerMatches){
      const dx=clientX-world.cameraDragLastX,dy=clientY-world.cameraDragLastY;
      world.cameraDragLastX=clientX;world.cameraDragLastY=clientY;
      if(Math.abs(dx)+Math.abs(dy)>.15){
        const scale=Math.max(.1,world.cameraScale||1);
        world.cameraX-=dx/scale;world.cameraY-=dy/scale;world.cameraDragMoved=true;clampFreeCamera();
      }
      if(inside){const local=rememberWorldPointer(event);if(local)refreshWorldPointerWorld();}
      else world.pointerInsideCanvas=false;
      event.preventDefault?.();
      return;
    }
    if(!inside&&!world.rightMouseHeld){world.pointerInsideCanvas=false;return;}
    if(event.target!==world.canvas&&!world.canvas.contains(event.target)&&!world.rightMouseHeld)return;
    const local=rememberWorldPointer(event);if(!local)return;
    if(world.rightMouseHeld&&(world.pointerLocked||event.pointerId===world.pointerId)&&!world.actionCombat.tankWardActive){
      const destination=world.mouseWorldPoint,previous=world.moveOrder?.destination;
      const moved=!previous||dist(previous.x,previous.y,destination.x,destination.y)>.22;
      if(moved){
        issueWorldMoveOrder(destination);
        world.moveMarker={x:destination.x,y:destination.y,life:.38,maxLife:.38};
        world.lastPointerRepathAt=performance.now();
      }
    }
  }
  function cancelPreparedActionForMovement(){
    const combat=world.actionCombat;
    combat.aimingBasic=false;combat.aimingSkillSlot=null;combat.pendingSkillSlot=null;
    world.aimPreviewPoint=null;
    updateActionHUD();
  }
  function handleWorldLeftClick(event){
    if(!activeWorldView()||!world.canvas)return;
    const local=rememberWorldPointer(event);if(!local)return;
    const screenX=local.x,screenY=local.y,enemy=findEnemyAtScreenPoint(screenX,screenY),target=findWorldTargetAtScreenPoint(screenX,screenY),combat=world.actionCombat;
    if(enemy){selectWorldEnemy(enemy);playSound('tap');return;}
    if(target){
      const d=dist(world.playerX,world.playerY,target.x,target.y);
      if(d<=1.42){world.nearest={...target,d};worldInteract();}
      else{
        if(combat.tankWardActive){showWorldMessage('DESATIVE A ÉGIDE DE MANA PARA SE MOVIMENTAR.',1000);return;}
        issueWorldMoveOrder({x:target.x,y:target.y});
        world.pendingInteraction={kind:target.kind,id:target.id??null,x:target.x,y:target.y};
        showWorldMessage(`APROXIMANDO-SE: ${String(target.label||'INTERAÇÃO').toUpperCase()}.`,900);
      }
    }
  }
  function handleWorldPointerDown(event) {
    if (!activeWorldView() || !state.started || state.view === 'battle' || $('#overlay-root')?.innerHTML?.trim()) return;
    if (event.button !== 0 && event.button !== 1 && event.button !== 2) return;
    // Durante Pointer Lock usamos mousedown/mouseup; não cancelamos o Pointer
    // Event para permitir que o navegador gere os eventos clássicos capturados.
    if(world.pointerLocked&&event.type==='pointerdown')return;
    event.preventDefault();
    if(world.pointerLocked){
      const uiTarget=virtualUiTargetAtPointer();
      if(uiTarget){world.pointerLockedUiPress={target:uiTarget,button:event.button};return;}
    }
    const local=rememberWorldPointer(event);if(!local)return;
    const client=pointerClientPosition(event);
    const screenX=local.x,screenY=local.y,point=world.mouseWorldPoint,combat=world.actionCombat;
    const isAiming=Boolean(combat.aimingBasic||combat.aimingSkillSlot);

    // Botão do meio arrasta em qualquer área. Alt+esquerdo é atalho de pan.
    if(event.button===1||(event.button===0&&event.altKey)){beginWorldCameraDrag(event);return;}

    // Botão direito permanece exclusivamente navegação, inclusive com magia armada.
    if(event.button===2){
      if(combat.tankWardActive){showWorldMessage('DESATIVE A ÉGIDE DE MANA PARA SE MOVIMENTAR.',1000);return;}
      cancelPreparedActionForMovement();
      world.rightMouseHeld=true;world.pointerId=event.pointerId;
      try{world.canvas?.setPointerCapture?.(event.pointerId);}catch(_){}
      world.moveMarker={x:point.x,y:point.y,life:.72,maxLife:.72};
      issueWorldMoveOrder(point);world.lastPointerRepathAt=performance.now();updateActionHUD();return;
    }

    // Mira preparada: clique esquerdo confirma imediatamente a trajetória/área.
    if(combat.aimingBasic){
      const basic=SkillCatalog.basicForClass(state.hero?.classId||'magic-tanker');
      const reach=basic.kind==='melee'?(basic.cleave?.radius||basic.range):basic.range;
      const aim=getMouseAimPoint(reach);
      executeBasicAction({x:aim.x,y:aim.y,id:null});
      updateActionHUD();return;
    }
    if(combat.aimingSkillSlot){
      const slot=combat.aimingSkillSlot,skill=SkillCatalog.get(state.hero?.classId,slot);
      if(skill?.kind==='heal')executeActionSkill(slot,null);
      else executeActionSkill(slot,{x:point.x,y:point.y,id:null});
      updateActionHUD();return;
    }

    // Sem mira preparada, o clique esquerdo aguarda a soltura: clique seleciona/
    // interage; arrastar desloca a câmera sem ativar acidentalmente o objeto.
    if(event.button===0){
      world.cameraPress={pointerId:Number.isFinite(event.pointerId)?event.pointerId:null,button:0,startX:client.x,startY:client.y};
      try{if(Number.isFinite(event.pointerId))world.canvas?.setPointerCapture?.(event.pointerId);}catch(_){}
    }
  }
  function handleWorldPointerUp(event) {
    if(world.pointerLocked&&event.type==='pointerup')return;
    if(!world.pointerLocked&&event.type==='mouseup')return;
    const cancelled=event.type==='pointercancel'||event.type==='lostpointercapture';
    if(world.pointerLockedUiPress){
      const uiPress=world.pointerLockedUiPress;world.pointerLockedUiPress=null;
      const currentTarget=virtualUiTargetAtPointer();
      const sameControl=currentTarget===uiPress.target||Boolean(currentTarget&&uiPress.target?.contains?.(currentTarget));
      if(!cancelled&&event.button===uiPress.button&&sameControl)dispatchVirtualUiClick(uiPress);
      return;
    }
    const press=world.cameraPress,pressMatches=press&&(press.pointerId==null||event.pointerId==null||event.pointerId===press.pointerId);
    if(pressMatches){
      world.cameraPress=null;
      if(!cancelled&&event.button===0&&!world.cameraDragging)handleWorldLeftClick(event);
    }
    const dragPointerMatches=world.cameraDragPointerId==null||event.pointerId==null||event.pointerId===world.cameraDragPointerId;
    if(world.cameraDragging&&dragPointerMatches&&(event.button===world.cameraDragButton||cancelled)){
      const capturedId=world.cameraDragPointerId;world.cameraDragging=false;world.cameraDragPointerId=null;world.cameraDragButton=1;world.cameraDragMoved=false;
      world.canvas?.classList.remove('is-camera-dragging');
      try{if(capturedId!=null&&world.canvas?.hasPointerCapture?.(capturedId))world.canvas.releasePointerCapture(capturedId);}catch(_){}
      clampFreeCamera();saveWorldPosition();
    }
    if((event.button===2||cancelled)&&world.rightMouseHeld&&(world.pointerId==null||event.pointerId===world.pointerId)){
      const capturedId=world.pointerId;world.rightMouseHeld=false;world.pointerId=null;
      try{if(capturedId!=null&&world.canvas?.hasPointerCapture?.(capturedId))world.canvas.releasePointerCapture(capturedId);}catch(_){}
    }
  }
  function handleWorldWheel(event) {
    if(!activeWorldView()||!world.canvas)return;
    event.preventDefault();
    const factor=event.deltaY<0?1.06:1/1.06;
    world.cameraZoom=clamp((world.cameraZoom||1.16)*factor,1.0,1.36);
    const fit=clamp(Math.min(world.width/1050,world.height/610)*1.08,.58,1.18);
    world.cameraScale=clamp(fit*world.cameraZoom,.48,1.68);
    clampFreeCamera();
    refreshWorldPointerWorld();
  }
  function readClickMoveVector(step, speed) {
    const order = world.moveOrder;
    if (!order) return null;
    order.pathAge += step;
    while (order.path.length && dist(world.playerX, world.playerY, order.path[0].x, order.path[0].y) < .16) order.path.shift();
    const waypoint = order.path[0] || order.destination;
    const dx = waypoint.x - world.playerX;
    const dy = waypoint.y - world.playerY;
    const length = Math.hypot(dx, dy);
    if (length < .12) {
      world.moveOrder = null;
      return null;
    }
    return { x: dx / length * Math.min(speed, Math.max(.65, length * 7.5)), y: dy / length * Math.min(speed, Math.max(.65, length * 7.5)) };
  }
  function rebuildClickMoveOrder() {
    const order = world.moveOrder;
    if (!order) return;
    const result = buildHeroPath({ x: world.playerX, y: world.playerY }, order.destination);
    order.path = result.path;
    order.destination = result.destination;
    order.pathAge = 0;
    order.blockedFor = 0;
    order.lastX = world.playerX;
    order.lastY = world.playerY;
    if (!order.path.length) world.moveOrder = null;
  }
  function poly(ctx, pts, fill, stroke = null, line = 1) {
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = line; ctx.stroke(); }
  }
  function ellipse(ctx, x, y, rx, ry, fill, stroke = null, line = 1) {
    ctx.beginPath(); ctx.ellipse(x, y, Math.max(.1, rx), Math.max(.1, ry), 0, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = line; ctx.stroke(); }
  }
  function worldDiamond(x, y, fill, stroke = null) {
    const p = tileToScreen(x, y), s = world.cameraScale || 1;
    poly(world.ctx, [{ x: p.x, y: p.y - TILE_H * .5 * s }, { x: p.x + TILE_W * .5 * s, y: p.y }, { x: p.x, y: p.y + TILE_H * .5 * s }, { x: p.x - TILE_W * .5 * s, y: p.y }], fill, stroke, .7);
  }
  function isWalkPath(x, y) {
    const map = world.map;
    if (map.theme === 'castle') return Math.abs(y - (15 - Math.abs(x - 14) * .3)) < 1.15 || (x > 10 && x < 18 && y > 7 && y < 18) || (x < 7 && y > 7 && y < 16) || (x > 20 && y > 7 && y < 16);
    if (map.theme === 'region') return Math.abs(x - 14) < 1.25 || Math.abs(x - (14 + (y - 18) * .7)) < 1.3 || Math.abs(x - (14 - (y - 18) * .7)) < 1.3 || (y > 16 && x > 2 && x < 26) || (y < 10 && x > 5 && x < 23);
    return Math.abs(x - (3 + (18 - y))) < 1.45 || Math.abs(x - (13 + (8 - y) * 1.05)) < 1.1 || (y > 16 && x < 8) || (x > 22 && y < 8);
  }
  function terrainAt(x, y) {
    const m = world.map, n = noise(x, y, m.seed), path = isWalkPath(x, y);
    if (m.theme === 'castle') return { c: path ? '#776b58' : (n > .84 ? '#434b4c' : '#343e42'), e: '#242e32', walkable: true };
    if (m.theme === 'region') return { c: path ? '#8a775a' : (n > .78 ? '#526b4d' : '#3b5949'), e: '#253c35', walkable: true };
    const palettes = {
      bosque: ['#365b44','#496c49','#907758','#203a31'],
      clareira: ['#3b4058','#555b78','#9186a2','#242d48'],
      pantano: ['#2f4f4a','#45665d','#81765b','#1e3835'],
      cume: ['#4a5963','#6b7778','#9a9a8c','#2c3942'],
      mina: ['#3c4447','#5c5d56','#94784e','#252f34'],
      cratera: ['#56423e','#755047','#a07a5b','#372925'],
      praia: ['#547c78','#6d9586','#bd9e73','#29494c'],
      recife: ['#365f69','#527e82','#a58e6e','#203e4d'],
      'falésias': ['#3d4959','#5a6070','#8d806d','#252e42'],
      dunas: ['#927650','#b39262','#c3a573','#493e36'],
      oasis: ['#3c614d','#4d7957','#a18a64','#203d32'],
      ruinas: ['#716047','#91774f','#b3986b','#493e36']
    };
    const palette = palettes[m.biome?.id] || palettes.bosque;
    let water = false, lava = false;
    const id = m.biome?.id;
    if (id === 'pantano') water = x > 17 && x < 25 && y > 7 && y < 15 && n < .42;
    if (id === 'praia') water = (x < 5 && y < 15) || (x > 24 && y > 13);
    if (id === 'recife') water = (x < 4 && y < 15) || (x > 24 && y > 13) || (x > 18 && y < 4);
    if (id === 'oasis') water = (x > 18 && x < 23 && y > 8 && y < 13 && n < .75);
    if (id === 'cratera') lava = x > 17 && x < 23 && y > 10 && y < 16 && n < .34;
    if (water) return { c: id === 'pantano' ? '#345e5d' : '#315665', e: '#1b3842', walkable: false };
    if (lava) return { c: '#b34f32', e: '#562c26', walkable: false };
    if (id === 'cume' && n > .74 && !path) return { c: '#87999c', e: '#4d6269', walkable: true };
    if (id === 'clareira' && n > .89 && !path) return { c: '#7b7697', e: '#3d4365', walkable: true };
    if (id === 'cratera' && n > .86 && !path) return { c: '#9c6650', e: '#563c34', walkable: true };
    if (id === 'dunas' && n > .77 && !path) return { c: '#b99b6b', e: '#6e5840', walkable: true };
    return { c: path ? palette[2] : (n > .77 ? palette[1] : palette[0]), e: palette[3], walkable: true };
  }
  function drawGround() {
    const ctx = world.ctx, m = world.map;
    for (let sum = 0; sum <= MAP_W + MAP_H - 2; sum++) {
      for (let x = Math.max(0, sum - MAP_H + 1); x <= Math.min(MAP_W - 1, sum); x++) {
        const y = sum - x, p = tileToScreen(x + .5, y + .5), s = world.cameraScale || 1;
        if (p.x < -TILE_W || p.x > world.width + TILE_W || p.y < -TILE_H * 2 || p.y > world.height + TILE_H * 2) continue;
        const t = terrainAt(x, y);
        const hw = TILE_W * .5 * s, hh = TILE_H * .5 * s;
        poly(ctx, [{ x: p.x, y: p.y - hh }, { x: p.x + hw, y: p.y }, { x: p.x, y: p.y + hh }, { x: p.x - hw, y: p.y }], t.c, 'rgba(8,18,17,.13)', .65);
        const n = noise(x, y, m.seed + 90);
        if (m.theme !== 'castle' && n > .52 && !isWalkPath(x, y)) {
          ctx.globalAlpha = .1 + n * .09; ellipse(ctx, p.x - 8 * s, p.y - 2 * s, 2.5 * s, 1.2 * s, m.theme === 'desert' ? '#ead3a0' : '#b6c58a'); ctx.globalAlpha = 1;
        }
        if (n > .93 && m.theme !== 'castle') {
          ctx.strokeStyle = 'rgba(213,205,171,.22)'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(p.x - 6 * s, p.y - 2 * s); ctx.lineTo(p.x - 3 * s, p.y - 5 * s); ctx.stroke();
        }
      }
    }
    // Raised map border and deep water/void beyond the playable ground.
    const corners = [[0,0],[MAP_W,0],[MAP_W,MAP_H],[0,MAP_H]].map(([x,y],i)=>tileToScreen(x,y,i===2||i===3?0:0));
    poly(ctx, corners, null, 'rgba(7,14,17,.7)', 4);
  }
  function drawIsoBox(x, y, w, h, height, top, sideA, sideB) {
    const ctx = world.ctx, z = height * (world.cameraScale || 1), a = tileToScreen(x, y), b = tileToScreen(x + w, y), c = tileToScreen(x + w, y + h), d = tileToScreen(x, y + h);
    const at = { x: a.x, y: a.y - z }, bt = { x: b.x, y: b.y - z }, ct = { x: c.x, y: c.y - z }, dt = { x: d.x, y: d.y - z };
    poly(ctx, [d,c,ct,dt], sideA, 'rgba(10,15,17,.35)', 1);
    poly(ctx, [b,c,ct,bt], sideB, 'rgba(10,15,17,.35)', 1);
    poly(ctx, [at,bt,ct,dt], top, 'rgba(232,203,151,.25)', 1.1);
  }
  function drawTree(obj, dead = false) {
    const ctx = world.ctx, p = tileToScreen(obj.x + .5, obj.y + .5), s = (obj.scale || 1) * (world.cameraScale || 1);
    ellipse(ctx, p.x, p.y + 5*s, 20*s, 8*s, 'rgba(5,14,12,.34)');
    poly(ctx, [{x:p.x-5*s,y:p.y-7*s},{x:p.x+5*s,y:p.y-7*s},{x:p.x+4*s,y:p.y-51*s},{x:p.x-3*s,y:p.y-51*s}], dead ? '#51463b' : '#594834');
    if (dead) {
      ctx.strokeStyle = '#70614b'; ctx.lineWidth = 4*s;
      ctx.beginPath(); ctx.moveTo(p.x,p.y-35*s); ctx.lineTo(p.x-20*s,p.y-62*s); ctx.moveTo(p.x,p.y-42*s); ctx.lineTo(p.x+19*s,p.y-67*s); ctx.stroke();
      return;
    }
    const colors = ['#315c43','#3c704d','#4b8054','#2e574b'];
    for (let i = 0; i < 5; i++) {
      const ox = ((i % 3)-1)*12*s, oy = -48*s - Math.floor(i/3)*17*s;
      const r = (17 + (i%2)*3)*s;
      const g = ctx.createRadialGradient(p.x+ox-r*.3,p.y+oy-r*.6,2*s,p.x+ox,p.y+oy,r*1.5);
      g.addColorStop(0, colors[(i+1)%colors.length]); g.addColorStop(1, colors[i%colors.length]);
      ellipse(ctx,p.x+ox,p.y+oy,r,r*.86,g,'rgba(14,33,23,.34)',1);
      ellipse(ctx,p.x+ox-5*s,p.y+oy-5*s,4*s,2*s,'rgba(182,204,129,.22)');
    }
    // Copper bands make the foliage belong to the steampunk world.
    ctx.strokeStyle = 'rgba(194,153,91,.45)'; ctx.lineWidth = 1.4*s;
    ctx.beginPath(); ctx.arc(p.x,p.y-49*s,18*s,.18*Math.PI,.82*Math.PI); ctx.stroke();
  }
  function drawRock(obj) {
    const ctx=world.ctx,p=tileToScreen(obj.x+.5,obj.y+.55),s=(obj.scale||1)*(world.cameraScale||1);
    ellipse(ctx,p.x,p.y+3*s,18*s,7*s,'rgba(3,10,14,.35)');
    poly(ctx,[{x:p.x-17*s,y:p.y-4*s},{x:p.x-10*s,y:p.y-24*s},{x:p.x+4*s,y:p.y-31*s},{x:p.x+19*s,y:p.y-17*s},{x:p.x+16*s,y:p.y-2*s}], '#596368','#202d31',1.4*s);
    poly(ctx,[{x:p.x-10*s,y:p.y-24*s},{x:p.x+4*s,y:p.y-31*s},{x:p.x+19*s,y:p.y-17*s},{x:p.x+1*s,y:p.y-13*s}], '#8b9997','rgba(224,223,202,.18)',1*s);
    ctx.strokeStyle='rgba(218,192,143,.32)';ctx.lineWidth=1*s;ctx.beginPath();ctx.moveTo(p.x-4*s,p.y-18*s);ctx.lineTo(p.x+1*s,p.y-8*s);ctx.stroke();
  }
  function drawPortal(obj) {
    const ctx=world.ctx,p=tileToScreen(obj.x+.5,obj.y+.6),s=world.cameraScale||1,phase=world.time*.001+obj.phase;
    ellipse(ctx,p.x,p.y+5*s,31*s,12*s,'rgba(2,9,13,.55)');
    ellipse(ctx,p.x,p.y+3*s,27*s,10*s,'rgba(15,23,25,.95)','#b38d5c',2*s);
    ctx.save();ctx.translate(p.x,p.y-27*s);ctx.scale(1,1.36);
    const glow=ctx.createRadialGradient(0,0,1,0,0,28*s);glow.addColorStop(0,`${obj.color}22`);glow.addColorStop(.65,`${obj.color}88`);glow.addColorStop(1,`${obj.color}00`);
    ellipse(ctx,0,0,29*s,29*s,glow);
    ctx.strokeStyle=obj.color;ctx.lineWidth=5*s;ctx.shadowColor=obj.color;ctx.shadowBlur=16*s;ctx.beginPath();ctx.ellipse(0,0,20*s,29*s,0,0,Math.PI*2);ctx.stroke();ctx.shadowBlur=0;
    ctx.strokeStyle='rgba(241,222,174,.8)';ctx.lineWidth=1.2*s;ctx.beginPath();ctx.ellipse(0,0,14*s,23*s,phase*.2,phase,phase+Math.PI*1.58);ctx.stroke();
    ctx.rotate(phase*.7);for(let i=0;i<4;i++){const a=i*Math.PI/2+phase;ellipse(ctx,Math.cos(a)*10*s,Math.sin(a)*17*s,2.2*s,3.6*s,'#fff0c7');}
    ctx.restore();
    if(obj.label){ctx.font=`700 ${8*s}px ui-monospace,monospace`;ctx.textAlign='center';const label=String(obj.label).toUpperCase();const width=Math.min(122*s,ctx.measureText(label).width+16*s);ctx.fillStyle='rgba(7,14,17,.82)';ctx.fillRect(p.x-width/2,p.y-76*s,width,14*s);ctx.strokeStyle=`${obj.color}99`;ctx.lineWidth=.8*s;ctx.strokeRect(p.x-width/2,p.y-76*s,width,14*s);ctx.fillStyle='#e7d8b8';ctx.fillText(label,p.x,p.y-66*s);}
    // Brass feet and engraved supports.
    for(let i=-1;i<=1;i+=2){drawIsoBox(obj.x+.5+i*.25,obj.y+.62,.16,.26,11,'#c5a16b','#685138','#8b6c45');}
  }
  function drawKeep() {
    const ctx=world.ctx;
    drawIsoBox(9.4,2.6,9.2,6.4,104,'#667276','#35474d','#293a41');
    // Roof, stepped parapets and copper roof plates.
    drawIsoBox(10.3,3.1,7.4,5,24,'#39484d','#26353a','#202f34');
    const p=tileToScreen(14,3.1);
    poly(ctx,[{x:p.x-120,y:p.y-140},{x:p.x,y:p.y-214},{x:p.x+120,y:p.y-140}], '#7a5a3c','#d1aa71',2);
    poly(ctx,[{x:p.x-98,y:p.y-140},{x:p.x,y:p.y-197},{x:p.x+98,y:p.y-140}], '#40525a','#9c815b',1.5);
    for(let i=0;i<5;i++){
      const xx=p.x-72+i*36;
      drawIsoBox(10.2+i*1.65,4.7,.55,.48,31,'#b58b59','#725237','#90704a');
      const w=tileToScreen(10.48+i*1.65,5.0,0);ellipse(ctx,w.x,w.y-55,5,8,'#17252a','#d4b67d',1.2);
      ctx.fillStyle='#e0b875';ctx.fillRect(xx-2,p.y-102,4,22);
    }
    // Grand door, lit stained glass windows and clock face.
    const door=tileToScreen(14,9.1);ellipse(ctx,door.x,door.y-65,24,31,'#15252a','#a9895e',3);ellipse(ctx,door.x,door.y-65,17,23,'#263c40','#d3b078',1.5);
    ctx.strokeStyle='#d5ae70';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(door.x,door.y-84);ctx.lineTo(door.x,door.y-48);ctx.moveTo(door.x-12,door.y-65);ctx.lineTo(door.x+12,door.y-65);ctx.stroke();
    const clock=tileToScreen(14,3.8);ellipse(ctx,clock.x,clock.y-150,24,24,'#19272a','#d1aa70',3);ellipse(ctx,clock.x,clock.y-150,18,18,'#d8c59c','#785a3b',1);
    ctx.strokeStyle='#3a352b';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(clock.x,clock.y-150);ctx.lineTo(clock.x+6,clock.y-160);ctx.moveTo(clock.x,clock.y-150);ctx.lineTo(clock.x-1,clock.y-137);ctx.stroke();
    // Two copper exhaust chimneys.
    for(const [x,y] of [[10,3],[18,4]]){const q=tileToScreen(x,y);drawIsoBox(x,y,.7,.7,66,'#875d3c','#543c31','#694831');ellipse(ctx,q.x+2,q.y-68,8,3,'#192326','#c0965d',1);}
  }
  function drawFountain(obj) {
    const ctx=world.ctx,p=tileToScreen(obj.x+.5,obj.y+.5),s=world.cameraScale||1;
    ellipse(ctx,p.x,p.y+7*s,30*s,11*s,'#273e42','#a88b5e',2*s);ellipse(ctx,p.x,p.y+1*s,24*s,8*s,'#4f9a9b','#c6a66e',1.5*s);
    drawIsoBox(obj.x+.35,obj.y+.35,.3,.3,24,'#9b865f','#64543f','#796646');
    const g=ctx.createRadialGradient(p.x,p.y-25*s,1,p.x,p.y-25*s,19*s);g.addColorStop(0,'rgba(166,231,223,.7)');g.addColorStop(1,'rgba(75,163,168,0)');ellipse(ctx,p.x,p.y-25*s,19*s,23*s,g);
    ctx.strokeStyle='rgba(178,222,208,.8)';ctx.lineWidth=2*s;ctx.beginPath();ctx.moveTo(p.x,p.y-4*s);ctx.quadraticCurveTo(p.x-4*s,p.y-26*s,p.x,p.y-32*s);ctx.stroke();
  }
  function drawNPC(obj) {
    const ctx=world.ctx,p=tileToScreen(obj.x+.5,obj.y+.55),s=world.cameraScale||1;
    ellipse(ctx,p.x,p.y+3*s,13*s,5*s,'rgba(0,0,0,.4)');
    const color=obj.role==='smith'?'#b77c4e':obj.role==='merchant'?'#8d9b73':'#8794a0';
    poly(ctx,[{x:p.x-8*s,y:p.y-22*s},{x:p.x+8*s,y:p.y-22*s},{x:p.x+12*s,y:p.y+1*s},{x:p.x-12*s,y:p.y+1*s}],color,'#1c292c',1*s);
    ellipse(ctx,p.x,p.y-30*s,7*s,8*s,'#c3a987','#2a3333',1*s);
    poly(ctx,[{x:p.x-9*s,y:p.y-34*s},{x:p.x,y:p.y-47*s},{x:p.x+10*s,y:p.y-34*s}],obj.role==='smith'?'#3d4748':'#72563d','#b99b6e',1*s);
    if(obj.role==='smith'){ctx.strokeStyle='#d0a46d';ctx.lineWidth=3*s;ctx.beginPath();ctx.moveTo(p.x+12*s,p.y-18*s);ctx.lineTo(p.x+19*s,p.y-42*s);ctx.stroke();ellipse(ctx,p.x+20*s,p.y-43*s,5*s,5*s,'#bd8b52');}
    if(obj.role==='merchant'){ellipse(ctx,p.x-16*s,p.y-10*s,10*s,6*s,'#765d3d','#d0ad76',1*s);}
    if(obj.role==='keeper'){ctx.fillStyle='#d8c18b';ctx.font=`${8*s}px Georgia`;ctx.textAlign='center';ctx.fillText('✦',p.x,p.y-48*s);}
  }
  function drawOtherProp(obj) {
    const ctx=world.ctx,p=tileToScreen(obj.x+.5,obj.y+.5),s=world.cameraScale||1;
    if(obj.kind==='pillar'){
      ellipse(ctx,p.x,p.y+3*s,9*s,4*s,'rgba(0,0,0,.35)');drawIsoBox(obj.x+.28,obj.y+.28,.44,.44,37,'#94846a','#655744','#756248');drawIsoBox(obj.x+.18,obj.y+.18,.64,.64,5,'#c0a477','#756044','#967b53');
    } else if(obj.kind==='gear'){
      ellipse(ctx,p.x,p.y,29*s,29*s,'#2d393b','#b18a56',5*s);ellipse(ctx,p.x,p.y,18*s,18*s,'#68726c','#d5b678',2*s);ellipse(ctx,p.x,p.y,5*s,5*s,'#1a2528','#e2bf80',2*s);
      for(let i=0;i<12;i++){const a=i*Math.PI/6;poly(ctx,[{x:p.x+Math.cos(a)*25*s,y:p.y+Math.sin(a)*25*s},{x:p.x+Math.cos(a)*35*s,y:p.y+Math.sin(a)*35*s},{x:p.x+Math.cos(a+.18)*35*s,y:p.y+Math.sin(a+.18)*35*s},{x:p.x+Math.cos(a+.18)*25*s,y:p.y+Math.sin(a+.18)*25*s}],'#98754d');}
    } else if(obj.kind==='campfire'){
      ellipse(ctx,p.x,p.y+5*s,19*s,7*s,'rgba(0,0,0,.4)');for(let i=0;i<3;i++){ctx.strokeStyle='#87603b';ctx.lineWidth=5*s;ctx.beginPath();ctx.moveTo(p.x-12*s+i*8*s,p.y+2*s);ctx.lineTo(p.x+6*s+i*2*s,p.y-6*s);ctx.stroke();}
      const g=ctx.createRadialGradient(p.x,p.y-10*s,1,p.x,p.y-10*s,35*s);g.addColorStop(0,'rgba(255,195,99,.72)');g.addColorStop(1,'rgba(255,111,42,0)');ellipse(ctx,p.x,p.y-10*s,35*s,40*s,g);
      const flame=ctx.createLinearGradient(p.x,p.y-3*s,p.x,p.y-30*s);flame.addColorStop(0,'#e96e39');flame.addColorStop(.6,'#ffd17a');flame.addColorStop(1,'rgba(255,244,188,0)');poly(ctx,[{x:p.x-7*s,y:p.y},{x:p.x-3*s,y:p.y-24*s},{x:p.x+2*s,y:p.y-15*s},{x:p.x+8*s,y:p.y-31*s},{x:p.x+9*s,y:p.y}],flame);
    } else if(obj.kind==='chest'||obj.kind==='chestOpen'){
      const opened=obj.kind==='chestOpen';
      ellipse(ctx,p.x,p.y+5*s,20*s,6*s,'rgba(0,0,0,.34)');
      if(!opened){
        drawIsoBox(obj.x+.15,obj.y+.3,.72,.5,16,'#b68148','#65452e','#845b36');
        drawIsoBox(obj.x+.12,obj.y+.22,.78,.22,5,'#d0a05a','#745039','#956d43');
        ellipse(ctx,p.x,p.y-20*s,3*s,4*s,'#e8c67d');
      }else{
        drawIsoBox(obj.x+.15,obj.y+.3,.72,.5,13,'#8b603b','#49352b','#6b4932');
        poly(ctx,[{x:p.x-17*s,y:p.y-13*s},{x:p.x,y:p.y-22*s},{x:p.x+17*s,y:p.y-13*s},{x:p.x,y:p.y-4*s}],'#241e1a','#9a7448',1*s);
        poly(ctx,[{x:p.x-17*s,y:p.y-14*s},{x:p.x-13*s,y:p.y-34*s},{x:p.x+3*s,y:p.y-43*s},{x:p.x+18*s,y:p.y-22*s},{x:p.x+17*s,y:p.y-13*s},{x:p.x,y:p.y-4*s}],'#a97945','#d0a05a',1.2*s);
        ctx.strokeStyle='rgba(240,206,137,.72)';ctx.lineWidth=1.2*s;ctx.beginPath();ctx.moveTo(p.x-10*s,p.y-14*s);ctx.lineTo(p.x-7*s,p.y-31*s);ctx.lineTo(p.x+3*s,p.y-37*s);ctx.stroke();
        ctx.globalAlpha=.5;ellipse(ctx,p.x,p.y-27*s,12*s,8*s,'rgba(236,192,111,.14)');ctx.globalAlpha=1;
      }
    } else if(obj.kind==='shrine'||obj.kind==='obelisk'){
      ellipse(ctx,p.x,p.y+4*s,20*s,7*s,'rgba(0,0,0,.35)');drawIsoBox(obj.x+.18,obj.y+.22,.64,.64,obj.kind==='obelisk'?70:45,'#655c58','#343a3c','#4b4944');
      const q=tileToScreen(obj.x+.5,obj.y+.5,obj.kind==='obelisk'?75:50);ellipse(ctx,q.x,q.y,8*s,11*s,'#e5bd79','rgba(255,241,199,.8)',1.5*s);
      ctx.shadowColor='#eac27c';ctx.shadowBlur=16*s;ellipse(ctx,q.x,q.y,3*s,5*s,'#fff1c0');ctx.shadowBlur=0;
    } else if(obj.kind==='ruin'){
      drawIsoBox(obj.x+.2,obj.y+.3,.8,.35,18*obj.scale,'#666b64','#3c4545','#505954');drawIsoBox(obj.x+.32,obj.y+.08,.4,.25,8,'#8c8a75','#565b57','#6e7067');
    } else if(obj.kind==='coral'){
      ellipse(ctx,p.x,p.y+4*s,14*s,5*s,'rgba(0,0,0,.25)');ctx.strokeStyle='#b47768';ctx.lineWidth=5*s;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-3*s,p.y-25*s);ctx.lineTo(p.x-13*s,p.y-34*s);ctx.moveTo(p.x-3*s,p.y-22*s);ctx.lineTo(p.x+11*s,p.y-33*s);ctx.stroke();ctx.strokeStyle='#d6a48b';ctx.lineWidth=2*s;ctx.beginPath();ctx.moveTo(p.x-13*s,p.y-34*s);ctx.lineTo(p.x-16*s,p.y-43*s);ctx.moveTo(p.x+11*s,p.y-33*s);ctx.lineTo(p.x+16*s,p.y-43*s);ctx.stroke();
    } else if(obj.kind==='cactus'){
      drawIsoBox(obj.x+.38,obj.y+.28,.24,.24,30,'#467553','#2d4b42','#365f45');ctx.strokeStyle='#8ab17b';ctx.lineWidth=6*s;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(p.x,p.y-11*s);ctx.lineTo(p.x,p.y-40*s);ctx.moveTo(p.x,p.y-26*s);ctx.lineTo(p.x-11*s,p.y-26*s);ctx.lineTo(p.x-11*s,p.y-33*s);ctx.moveTo(p.x,p.y-20*s);ctx.lineTo(p.x+10*s,p.y-20*s);ctx.lineTo(p.x+10*s,p.y-29*s);ctx.stroke();
    } else if(obj.kind==='banner'){
      ctx.strokeStyle='#8e754e';ctx.lineWidth=3*s;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x,p.y-63*s);ctx.stroke();poly(ctx,[{x:p.x,y:p.y-60*s},{x:p.x+23*s,y:p.y-52*s},{x:p.x+1*s,y:p.y-36*s}], '#7e4538','#d0a86e',1*s);
    } else if(obj.kind==='fountain') drawFountain(obj);
    else if(obj.kind==='crystal'){
      const pulse=.7+Math.sin(world.time*.002+obj.x)*.16;ellipse(ctx,p.x,p.y+3*s,15*s,5*s,'rgba(0,0,0,.3)');
      const grad=ctx.createLinearGradient(p.x-9*s,p.y-42*s,p.x+10*s,p.y-4*s);grad.addColorStop(0,'#eff4ff');grad.addColorStop(.36,'#9fd6e7');grad.addColorStop(1,'#5b668c');
      poly(ctx,[{x:p.x-11*s,y:p.y-7*s},{x:p.x-7*s,y:p.y-31*s},{x:p.x,y:p.y-47*s},{x:p.x+9*s,y:p.y-28*s},{x:p.x+12*s,y:p.y-7*s}],grad,'rgba(222,239,255,.7)',1*s);
      ctx.shadowColor='#a7d9f1';ctx.shadowBlur=17*s*pulse;ellipse(ctx,p.x,p.y-24*s,5*s,12*s,'rgba(177,221,250,.28)');ctx.shadowBlur=0;
    } else if(obj.kind==='vent'){
      ellipse(ctx,p.x,p.y+3*s,15*s,5*s,'rgba(0,0,0,.36)');drawRock({...obj,scale:.72});
      const rise=(world.time*.025+obj.x*19)%35;ctx.globalAlpha=.22;const smoke=ctx.createRadialGradient(p.x,p.y-27*s-rise*s,1,p.x,p.y-27*s-rise*s,13*s);smoke.addColorStop(0,'rgba(208,206,184,.5)');smoke.addColorStop(1,'rgba(208,206,184,0)');ellipse(ctx,p.x,p.y-27*s-rise*s,13*s,18*s,smoke);ctx.globalAlpha=1;
      ctx.strokeStyle='rgba(208,160,102,.7)';ctx.lineWidth=2*s;ctx.beginPath();ctx.moveTo(p.x-4*s,p.y-8*s);ctx.lineTo(p.x,p.y-15*s);ctx.lineTo(p.x+5*s,p.y-8*s);ctx.stroke();
    } else if(obj.kind==='shell'){
      ellipse(ctx,p.x,p.y+3*s,17*s,6*s,'rgba(0,0,0,.3)');const g=ctx.createLinearGradient(p.x-12*s,p.y-21*s,p.x+12*s,p.y+2*s);g.addColorStop(0,'#e6d5b2');g.addColorStop(.6,'#b98968');g.addColorStop(1,'#654d48');
      ctx.beginPath();ctx.moveTo(p.x-15*s,p.y);ctx.quadraticCurveTo(p.x-12*s,p.y-29*s,p.x,p.y-26*s);ctx.quadraticCurveTo(p.x+15*s,p.y-27*s,p.x+15*s,p.y);ctx.closePath();ctx.fillStyle=g;ctx.fill();ctx.strokeStyle='rgba(244,222,183,.65)';ctx.lineWidth=1*s;ctx.stroke();
      for(let i=-2;i<=2;i++){ctx.beginPath();ctx.moveTo(p.x,p.y-1*s);ctx.quadraticCurveTo(p.x+i*4*s,p.y-15*s,p.x+i*5*s,p.y-23*s);ctx.stroke();}
    }
  }
  function drawHeroLegacy() {
    const ctx = world.ctx, p = tileToScreen(world.playerX, world.playerY), s = world.cameraScale || 1;
    const actionAnim = world.actionCombat.attackAnim;
    const attackFacingLocked = Boolean(actionAnim?.lockFacing && actionAnim.elapsed < (actionAnim.facingLockUntil || actionAnim.duration));
    const attackFacingAngle = attackFacingLocked && Number.isFinite(actionAnim?.facingAngle) ? actionAnim.facingAngle : world.facingAngle;
    const fx = Math.cos(attackFacingAngle), fy = Math.sin(attackFacingAngle);
    const horizontal = Math.abs(fx), rear = fy < -.36, front = fy > .36;
    const width = 1 - horizontal * .24;
    const moving = world.moving;
    const phase = world.walk;
    const stride = moving ? Math.sin(phase * 10) : 0;
    const bob = moving ? Math.abs(Math.sin(phase * 10)) * 1.5 : Math.sin(world.time * .0022) * .65;
    const x = p.x, y = p.y + bob * s - (world.playerJumpHeight||0)*34*s;
    const classId = state.hero?.classId || 'magic-tanker';
    const accent = HERO_CLASSES[classId].accent;
    const attackPose = AttackAnimations.sample(actionAnim);
    const consumableUse = world.actionCombat.consumableUse;
    const consumableProgress = consumableUse ? clamp(consumableUse.elapsed / Math.max(.01, consumableUse.duration), 0, 1) : 0;
    const consumablePulse = consumableUse ? Math.sin(consumableProgress * Math.PI) : 0;
    const actionProgress = actionAnim ? clamp(actionAnim.elapsed / Math.max(.01, actionAnim.duration), 0, 1) : 0;
    const actionPulse = actionAnim ? Math.sin(actionProgress * Math.PI) : 0;
    const meleePose = Boolean(actionAnim && (actionAnim.kind === 'slash' || actionAnim.kind === 'heavy-slash' || actionAnim.profileId === 'warrior-earthshatter'));
    const rangedPose = Boolean(actionAnim && (actionAnim.kind === 'ranged' || ['archer-volley','archer-piercing','archer-deadeye'].includes(actionAnim.profileId)));
    const castPose = Boolean(actionAnim && (actionAnim.kind === 'cast' || ['mage-flame','mage-nova','mage-heal'].includes(actionAnim.profileId)));
    // O corpo inclina de maneira diferente por função: avanço do Magic Tanker,
    // recuo de mira da Archer Healer e elevação do foco arcano nas canalizações.
    const bodyDrive = attackAnimBodyDrive(attackPose);
    ctx.save();
    ctx.translate((fx * bodyDrive + -fy * attackPose.bodySide) * s, (fy * bodyDrive + fx * attackPose.bodySide - attackPose.bodyLift) * s);
    const headX = x + (horizontal > .68 ? fx * 1.8 * s : fx * 1.1 * s);
    const bodyW = 10.5 * width * s;
    const faceAlpha = rear ? .08 : front || horizontal > .68 ? 1 : .48;

    // Shadow and a subtle directional ground marker make facing readable at a glance.
    ellipse(ctx, x, p.y + 2 * s, 16 * s, 6 * s, `rgba(0,0,0,${.48-Math.min(.24,(world.playerJumpHeight||0)*.12)})`);
    const markerX = x + fx * 12 * s, markerY = p.y + 1.5 * s + fy * 7 * s;
    ctx.save(); ctx.globalAlpha = .42; ctx.strokeStyle = accent; ctx.lineWidth = 1.2 * s;
    ctx.beginPath(); ctx.moveTo(markerX - fy * 3 * s, markerY + fx * 3 * s); ctx.lineTo(markerX + fx * 5 * s, markerY + fy * 5 * s); ctx.lineTo(markerX + fy * 3 * s, markerY - fx * 3 * s); ctx.stroke(); ctx.restore();

    // Walking cycle: alternating boots and a slight shoulder/coat counter-swing.
    const legA = (stride * 3.6 + attackPose.leadStep) * s, legB = (-stride * 3.6 + attackPose.rearStep) * s;
    const idleArm = Math.sin(world.time * .002) * .55 * s;
    const actionArm = actionAnim ? attackPose.armSwing * s : consumableUse ? -consumablePulse * 5.2 * s : 0;
    const armSwing = (moving ? stride * 2.2 * s : idleArm) + actionArm;
    poly(ctx, [{x:x-bodyW*.48,y:y-9*s},{x:x-bodyW*.08,y:y-9*s},{x:x-bodyW*.25+legA,y:y+2*s},{x:x-bodyW*.78+legA,y:y+2*s}], '#566168', '#152126', 1*s);
    poly(ctx, [{x:x+bodyW*.1,y:y-9*s},{x:x+bodyW*.64,y:y-9*s},{x:x+bodyW*.8+legB,y:y+2*s},{x:x+bodyW*.22+legB,y:y+2*s}], '#657076', '#152126', 1*s);
    // Cape shifts opposite to the current facing and flutters while moving.
    const capeShiftX = -fx * (2.5 + Math.abs(stride) * 1.7 - attackPose.capeKick) * s;
    const capeShiftY = -fy * (2 + Math.abs(stride) * 1.2 - attackPose.capeKick*.55) * s;
    poly(ctx, [
      {x:x-8*s+capeShiftX,y:y-25*s+capeShiftY}, {x:x+8*s+capeShiftX,y:y-25*s+capeShiftY},
      {x:x+14*s+capeShiftX,y:y-4*s}, {x:x+6*s+capeShiftX,y:y+1*s}, {x:x-13*s+capeShiftX,y:y-3*s}
    ], rear ? '#39454a' : '#252e33', '#0d171a', 1*s);

    // O tronco, cabeça e braços inclinam em conjunto a partir da cintura.
    // As pernas permanecem ancoradas no chão, evitando que a preparação do golpe
    // pareça uma rotação rígida de todo o personagem.
    const torsoPivotX=x,torsoPivotY=y-19*s;
    ctx.save();ctx.translate(torsoPivotX,torsoPivotY);ctx.rotate(attackPose.torsoLean||0);ctx.translate(-torsoPivotX,-torsoPivotY);

    // Torso remains upright in the isometric camera; shoulder width and details yaw toward travel.
    poly(ctx, [{x:x-bodyW,y:y-27*s},{x:x+bodyW*.88,y:y-27*s},{x:x+bodyW*1.05,y:y-9*s},{x:x-bodyW*1.05,y:y-9*s}], accent, '#182226', 1.3*s);
    poly(ctx, [{x:x-5*s+fx*1.4*s,y:y-25*s},{x:x+4*s+fx*1.4*s,y:y-25*s},{x:x+3*s+fx*1.4*s,y:y-11*s},{x:x-5*s+fx*1.4*s,y:y-11*s}], '#36464a', 'rgba(255,255,255,.13)', .8*s);
    // A brass backplate is visible when facing away; chest straps show when facing the camera.
    if (rear) {
      poly(ctx, [{x:x-6*s,y:y-24*s},{x:x+6*s,y:y-24*s},{x:x+5*s,y:y-12*s},{x:x-5*s,y:y-12*s}], '#8f7651', '#d0ac73', .9*s);
      ctx.strokeStyle = '#d8b77c'; ctx.lineWidth = 1.4*s; ctx.beginPath(); ctx.moveTo(x-5*s,y-22*s); ctx.lineTo(x+5*s,y-13*s); ctx.moveTo(x+5*s,y-22*s); ctx.lineTo(x-5*s,y-13*s); ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(235,207,157,.62)'; ctx.lineWidth = 1.1*s; ctx.beginPath(); ctx.moveTo(x-fx*3*s,y-24*s); ctx.lineTo(x+fx*3*s,y-11*s); ctx.stroke();
    }

    // Head: the face, hood and eye placement change with the eight-way facing direction.
    ellipse(ctx, headX, y-34*s, (horizontal > .68 ? 5.7 : 7) * s, 8*s, '#b89c7b', '#252f33', 1*s);
    const hood = classId === 'magic-tanker' ? '#39375b' : '#2b3336';
    poly(ctx, [
      {x:headX-8*s,y:y-37*s}, {x:headX-5*s,y:y-44*s}, {x:headX+5*s,y:y-43*s}, {x:headX+9*s,y:y-35*s},
      {x:headX+4*s,y:y-38*s}, {x:headX-5*s,y:y-38*s}
    ], hood, '#b99a6a', 1*s);
    if (!rear) {
      if (horizontal > .68) {
        // Side profile: one eye and a small nose point toward left or right.
        ellipse(ctx, headX + fx * 3.1*s, y-34.5*s, 1.1*s, 1.25*s, '#f6d99e');
        ctx.strokeStyle = '#59483c'; ctx.lineWidth = 1*s; ctx.beginPath(); ctx.moveTo(headX+fx*4.4*s,y-32.5*s); ctx.lineTo(headX+fx*6.3*s,y-31.8*s); ctx.stroke();
      } else if (front) {
        ellipse(ctx, headX-2.7*s, y-34*s, 1*s, 1.25*s, '#f0d39c');
        ellipse(ctx, headX+2.7*s, y-34*s, 1*s, 1.25*s, '#f0d39c');
      } else {
        ellipse(ctx, headX + fx*2.4*s, y-34*s, 1*s, 1.2*s, '#f0d39c');
      }
    }

    // Weapon/implement is held on the leading side and points along the facing vector.
    const handX = x + fx * 9*s + (-fy) * 5*s;
    const handY = y - 20*s + fy * 5*s + fx * 2*s + armSwing - attackPose.handLift*s;
    if (consumableUse) {
      const isPotion = consumableUse.kind === 'potion';
      const vialX = x + fx * 8*s + (-fy) * 7*s;
      const vialY = y - (25 + consumablePulse * 10)*s + fy*3*s;
      const vialColor = isPotion ? '#e7a65c' : '#a99aff';
      ctx.save(); ctx.translate(vialX, vialY); ctx.rotate(fx*.12);
      ctx.shadowColor = vialColor; ctx.shadowBlur = 9*s;
      ctx.fillStyle = isPotion ? 'rgba(194,111,49,.92)' : 'rgba(102,91,188,.94)';
      ctx.strokeStyle = isPotion ? '#f7d29a' : '#d5ccff'; ctx.lineWidth = 1.1*s;
      ctx.beginPath(); ctx.moveTo(-3.8*s,-6*s); ctx.lineTo(-2.6*s,-11*s); ctx.lineTo(2.6*s,-11*s); ctx.lineTo(3.8*s,-6*s); ctx.lineTo(4.5*s,4*s); ctx.quadraticCurveTo(0,7*s,-4.5*s,4*s); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = isPotion ? '#ffd18a' : '#d8d0ff'; ctx.fillRect(-2.3*s,-14*s,4.6*s,3.5*s); ctx.fillRect(-3*s,-15.5*s,6*s,1.7*s);
      ctx.globalAlpha=.75;ctx.strokeStyle='#fff';ctx.lineWidth=.8*s;ctx.beginPath();ctx.moveTo(-2*s,-4*s);ctx.lineTo(-1.4*s,2*s);ctx.stroke();ctx.restore();
      ctx.save();ctx.globalAlpha=.9;ctx.strokeStyle=vialColor;ctx.lineWidth=2*s;ctx.beginPath();ctx.arc(x,y-52*s,7*s,-Math.PI/2,-Math.PI/2+Math.PI*2*consumableProgress);ctx.stroke();ctx.restore();
    }
    ctx.strokeStyle = '#a78661'; ctx.lineWidth = 3*s; ctx.beginPath(); ctx.moveTo(x-fx*5*s,y-22*s-armSwing*.35); ctx.lineTo(handX,handY); ctx.stroke();
    if (classId === 'magic-tanker') {
      const weaponAngle = attackFacingAngle + attackPose.weaponAngle;
      const reach = (meleePose ? Math.max(8,attackPose.weaponReach) : 17) * s;
      const tipX = handX + Math.cos(weaponAngle) * reach, tipY = handY + Math.sin(weaponAngle) * reach - 4*s;
      ctx.strokeStyle = '#a67c4a'; ctx.lineWidth = 4*s; ctx.beginPath(); ctx.moveTo(handX-fx*2*s,handY-fy*2*s); ctx.lineTo(handX+fx*3*s,handY+fy*3*s); ctx.stroke();
      ctx.strokeStyle = '#c8d0c4'; ctx.lineWidth = meleePose ? (3.2+actionPulse*1.4)*s : 3*s; ctx.beginPath(); ctx.moveTo(handX,handY); ctx.lineTo(tipX,tipY); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = .8*s; ctx.beginPath(); ctx.moveTo(handX+1*s,handY); ctx.lineTo(tipX,tipY); ctx.stroke();
      if(meleePose){ctx.save();ctx.globalAlpha=.2+attackPose.trailAlpha*.48;ctx.strokeStyle='#bdadff';ctx.lineWidth=(1.5+attackPose.trailAlpha*1.7)*s;ctx.beginPath();ctx.moveTo(handX,handY);ctx.lineTo(tipX,tipY);ctx.stroke();ctx.restore();}
    } else if (classId === 'archer-healer') {
      ctx.save(); ctx.translate(handX+fx*3*s,handY+fy*3*s); ctx.rotate(Math.atan2(fy,fx));
      ctx.strokeStyle = '#c4a06a'; ctx.lineWidth = 2.4*s; ctx.beginPath(); ctx.arc(0,0,15*s,-1.35,1.35); ctx.stroke();
      ctx.strokeStyle = '#dfd5b5'; ctx.lineWidth = 1*s; ctx.beginPath(); ctx.moveTo(0,-15*s); ctx.quadraticCurveTo(-attackPose.bowDraw*8*s,0,0,15*s); ctx.stroke();
      if(rangedPose&&attackPose.arrowVisible){ctx.strokeStyle='#eadbb8';ctx.lineWidth=1.25*s;ctx.beginPath();ctx.moveTo(-attackPose.bowDraw*8*s,-1*s);ctx.lineTo(5*s,0);ctx.stroke();}
      if(attackPose.releaseFlash>.03){ctx.globalAlpha=attackPose.releaseFlash*.7;ctx.strokeStyle='#fff0c4';ctx.lineWidth=2*s;ctx.beginPath();ctx.moveTo(3*s,-2*s);ctx.lineTo(11*s,0);ctx.stroke();ctx.globalAlpha=1;}
      ctx.restore();
      if(actionAnim?.profileId==='archer-deadeye'&&attackPose.aimFocus>.04){
        ctx.save();const aimX=x+fx*(31+attackPose.aimFocus*9)*s,aimY=y-30*s+fy*(31+attackPose.aimFocus*9)*s;
        ctx.globalAlpha=attackPose.aimFocus*.62;ctx.strokeStyle='#e7d7ab';ctx.lineWidth=1.05*s;ctx.beginPath();ctx.arc(aimX,aimY,(5+attackPose.aimFocus*3)*s,0,Math.PI*2);ctx.moveTo(aimX-10*s,aimY);ctx.lineTo(aimX-5*s,aimY);ctx.moveTo(aimX+5*s,aimY);ctx.lineTo(aimX+10*s,aimY);ctx.moveTo(aimX,aimY-10*s);ctx.lineTo(aimX,aimY-5*s);ctx.moveTo(aimX,aimY+5*s);ctx.lineTo(aimX,aimY+10*s);ctx.stroke();ctx.restore();
      }
    } else {
      const staffX = handX + fx*5*s, staffY = handY + fy*5*s - 10*s - attackPose.staffLift*s;
      ctx.strokeStyle = '#8c8bd4'; ctx.lineWidth = 3*s; ctx.beginPath(); ctx.moveTo(staffX,staffY+11*s); ctx.lineTo(staffX+fx*7*s,staffY-24*s+fy*7*s); ctx.stroke();
      const gx=staffX+fx*7*s, gy=staffY-26*s+fy*7*s;
      const glowSize=(8+attackPose.focusScale*9+attackPose.releaseFlash*8+attackPose.flameIntensity*5)*s;
      const flameCast=actionAnim?.profileId==='mage-flame',focusColor=flameCast?'#ff9b48':'#b3a5ff',focusHalo=flameCast?'rgba(255,125,53,0)':'rgba(143,132,241,0)';
      const g=ctx.createRadialGradient(gx,gy,1,gx,gy,glowSize);g.addColorStop(0,'#fff');g.addColorStop(.35,focusColor);g.addColorStop(1,focusHalo);ellipse(ctx,gx,gy,glowSize,glowSize,g);
      if(attackPose.flameIntensity>.02){ctx.save();ctx.globalAlpha=attackPose.flameIntensity*.7;ctx.strokeStyle='#ffb05e';ctx.lineWidth=1.6*s;ctx.beginPath();ctx.arc(gx,gy,glowSize*(.72+.12*Math.sin(world.time*.028)),world.time*.006,world.time*.006+Math.PI*1.55);ctx.stroke();ctx.restore();}
      if(castPose||attackPose.releaseFlash>.02){ctx.save();ctx.globalAlpha=.2+Math.max(attackPose.releaseFlash,attackPose.focusScale*.28);ctx.strokeStyle=flameCast?'#ffbf78':'#d5caff';ctx.lineWidth=1.5*s;ctx.beginPath();ctx.arc(gx,gy,glowSize*(1.15+attackPose.focusScale*.28),attackPose.focusRotation,Math.PI*2+attackPose.focusRotation);ctx.stroke();ctx.restore();}
    }

    if(classId==='magic-tanker'&&attackPose.guardBrace>.02){
      ctx.save();const brace=attackPose.guardBrace,shieldX=x+fx*15*s-fy*5*s,shieldY=y-22*s+fy*4*s;
      ctx.globalAlpha=.28+brace*.42;ctx.strokeStyle='#a99af0';ctx.fillStyle='rgba(169,154,240,.15)';ctx.lineWidth=1.8*s;
      ctx.beginPath();ctx.moveTo(shieldX+fx*9*s,shieldY-13*s);ctx.quadraticCurveTo(shieldX+fx*17*s,shieldY,shieldX+fx*8*s,shieldY+14*s);ctx.quadraticCurveTo(shieldX,shieldY+18*s,shieldX-fx*5*s,shieldY+8*s);ctx.quadraticCurveTo(shieldX-fx*10*s,shieldY-2*s,shieldX+fx*9*s,shieldY-13*s);ctx.fill();ctx.stroke();
      ctx.shadowColor='#c9baff';ctx.shadowBlur=9*s*brace;ellipse(ctx,shieldX+fx*4*s,shieldY,2.2*s,2.2*s,'#ece7ff');ctx.restore();
    }
    if(actionAnim&&attackPose.releaseFlash>.18){
      ctx.save();ctx.globalAlpha=attackPose.releaseFlash*.62;ctx.strokeStyle=classId==='magic-tanker'?'#c9baff':'#e6d8b4';ctx.lineWidth=1.6*s;
      ctx.beginPath();ctx.arc(x+fx*18*s,y-30*s,7*s+attackPose.releaseFlash*9*s,0,Math.PI*2);ctx.stroke();ctx.restore();
    }
    ellipse(ctx, x-fx*7*s, y-26*s, 5*s, 4*s, '#a88757', '#e0bd80', .8*s);
    ctx.shadowColor=accent;ctx.shadowBlur=7*s;ellipse(ctx,x+fx*2*s, y-17*s,2.4*s,2.4*s,accent);ctx.shadowBlur=0;
    ctx.restore(); // tronco, cabeça, braços e arma
    ctx.restore(); // deslocamento corporal da animação
  }

  // Magic Tanker passa a usar o rig 3D procedural. O desenho anterior fica
  // preservado como fallback real para navegadores sem WebGL ou em caso de erro.
  function drawHero() {
    const classId = state.hero?.classId || 'magic-tanker';
    const renderer = window.LimiarMagicTanker3D;
    if (classId !== 'magic-tanker' || !renderer || typeof renderer.render !== 'function') {
      drawHeroLegacy();
      return;
    }

    const ctx = world.ctx;
    const p = tileToScreen(world.playerX, world.playerY);
    const s = world.cameraScale || 1;
    const actionAnim = world.actionCombat.attackAnim;
    const attackFacingLocked = Boolean(actionAnim?.lockFacing && actionAnim.elapsed < (actionAnim.facingLockUntil || actionAnim.duration));
    const facingAngle = attackFacingLocked && Number.isFinite(actionAnim?.facingAngle) ? actionAnim.facingAngle : world.facingAngle;
    const fx = Math.cos(facingAngle), fy = Math.sin(facingAngle);
    const attackPose = AttackAnimations.sample(actionAnim);
    const bob = world.moving ? Math.abs(Math.sin(world.walk * 10)) * 1.5 : Math.sin(world.time * .0022) * .65;
    const bodyDrive = attackAnimBodyDrive(attackPose);
    const bodyOffsetX = (fx * bodyDrive + -fy * attackPose.bodySide) * s;
    const bodyOffsetY = (fy * bodyDrive + fx * attackPose.bodySide - attackPose.bodyLift) * s;
    const consumableUse = world.actionCombat.consumableUse;
    const consumableProgress = consumableUse
      ? clamp(consumableUse.elapsed / Math.max(.01, consumableUse.duration), 0, 1)
      : 0;

    ctx.save();
    ctx.translate(bodyOffsetX, bodyOffsetY);

    // Sombra, orientação e efeitos de combate continuam no Canvas do mundo,
    // mantendo sua relação com o chão e com a ordenação de profundidade.
    ellipse(ctx, p.x, p.y + 2 * s, 16 * s, 6 * s,
      `rgba(0,0,0,${.48 - Math.min(.24, (world.playerJumpHeight || 0) * .12)})`);
    const markerX = p.x + fx * 12 * s;
    const markerY = p.y + 1.5 * s + fy * 7 * s;
    ctx.save();
    ctx.globalAlpha = .42;
    ctx.strokeStyle = HERO_CLASSES[classId].accent;
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.moveTo(markerX - fy * 3 * s, markerY + fx * 3 * s);
    ctx.lineTo(markerX + fx * 5 * s, markerY + fy * 5 * s);
    ctx.lineTo(markerX + fy * 3 * s, markerY - fx * 3 * s);
    ctx.stroke();
    ctx.restore();

    const rendered = renderer.render({
      context: ctx,
      x: p.x,
      y: p.y + bob * s,
      scale: s,
      facingAngle,
      moving: world.moving,
      walk: world.walk,
      walkPhase: world.walkPhase,
      movementSpeed: world.actualMoveSpeed,
      running: world.running,
      runBlend: world.runBlend,
      sprintBlend: world.sprintBlend,
      time: world.time,
      jumpHeight: world.playerJumpHeight || 0,
      attackPose,
      actionAnim,
      consumableUse,
      consumableProgress
    });

    if (rendered) {
      // Escudo e clarões permanecem como efeitos de tela independentes do modelo.
      if (attackPose.guardBrace > .02) {
        const brace = attackPose.guardBrace;
        const shieldX = p.x + fx * 15 * s - fy * 5 * s;
        const shieldY = p.y - 22 * s + fy * 4 * s;
        ctx.save();
        ctx.globalAlpha = .28 + brace * .42;
        ctx.strokeStyle = '#a99af0';
        ctx.fillStyle = 'rgba(169,154,240,.15)';
        ctx.lineWidth = 1.8 * s;
        ctx.beginPath();
        ctx.moveTo(shieldX + fx * 9 * s, shieldY - 13 * s);
        ctx.quadraticCurveTo(shieldX + fx * 17 * s, shieldY, shieldX + fx * 8 * s, shieldY + 14 * s);
        ctx.quadraticCurveTo(shieldX, shieldY + 18 * s, shieldX - fx * 5 * s, shieldY + 8 * s);
        ctx.quadraticCurveTo(shieldX - fx * 10 * s, shieldY - 2 * s, shieldX + fx * 9 * s, shieldY - 13 * s);
        ctx.fill();
        ctx.stroke();
        ctx.shadowColor = '#c9baff';
        ctx.shadowBlur = 9 * s * brace;
        ellipse(ctx, shieldX + fx * 4 * s, shieldY, 2.2 * s, 2.2 * s, '#ece7ff');
        ctx.restore();
      }
      if (actionAnim && attackPose.releaseFlash > .18) {
        ctx.save();
        ctx.globalAlpha = attackPose.releaseFlash * .62;
        ctx.strokeStyle = '#c9baff';
        ctx.lineWidth = 1.6 * s;
        ctx.beginPath();
        ctx.arc(p.x + fx * 18 * s, p.y - 30 * s, 7 * s + attackPose.releaseFlash * 9 * s, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    ctx.restore();
    drawHeroLegacy();
  }

  // Brotling: criatura procedural autoral com rig e ciclo de vida próprios.
  // A anatomia usa uma base vertical e um eixo frontal orientado pela câmera;
  // assim folhas, olhos e raízes nunca tombam junto com a rotação da câmera.
  function brotlingPoint(x, y, fx, fy, forward, lateral, height, scale) {
    const sx = -fy, sy = fx;
    return { x: x + (fx * forward + sx * lateral) * scale,
      y: y + (fy * forward + sy * lateral - height) * scale };
  }
  function brotlingCurve(ctx, pts, fx, fy, scale, color, width, alpha=1) {
    const p = pts.map(v => brotlingPoint(v[0],v[1],fx,fy,v[2],v[3],v[4],scale));
    ctx.save(); ctx.globalAlpha *= alpha; ctx.strokeStyle=color; ctx.lineWidth=width*scale;
    ctx.lineCap='round'; ctx.lineJoin='round'; ctx.beginPath(); ctx.moveTo(p[0].x,p[0].y);
    for(let i=1;i<p.length;i++) ctx.quadraticCurveTo(p[i-1].x,p[i-1].y,p[i].x,p[i].y);
    ctx.stroke(); ctx.restore();
  }
  function brotlingLeaf(ctx, base, angle, scale, length, width, tint, sway=0) {
    ctx.save(); ctx.translate(base.x,base.y); ctx.rotate(angle+sway); ctx.scale(scale,scale);
    const g=ctx.createLinearGradient(0,0,length,-width);g.addColorStop(0,'#294b35');g.addColorStop(.38,tint);g.addColorStop(1,'#b9d47e');
    ctx.fillStyle=g;ctx.strokeStyle='rgba(16,45,31,.92)';ctx.lineWidth=1.2;
    ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(length*.18,-width*.92,length*.72,-width*1.2,length,-width*.12);
    ctx.bezierCurveTo(length*.76,width*.62,length*.27,width*.58,0,0);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.strokeStyle='rgba(221,237,166,.74)';ctx.lineWidth=.9;ctx.beginPath();ctx.moveTo(2,0);ctx.quadraticCurveTo(length*.42,-1,length-2,-width*.1);ctx.stroke();
    ctx.restore();
  }
  function drawBrotlingDistant(enemy, p, s) {
    const ctx=world.ctx, t=world.time*.001+(enemy.phase||0), gait=enemy.walkPhase||0;
    const moving=!!enemy.moving, stride=moving?Math.sin(gait)*3.2:Math.sin(t*1.7)*.35;
    const bob=moving?Math.abs(Math.sin(gait*2))*1.8:Math.sin(t*2)*.65;
    const raw=worldVectorToScreen(enemy.facingWorldX??-1,enemy.facingWorldY??0);
    const fl=Math.hypot(raw.x,raw.y)||1, fx=raw.x/fl, fy=raw.y/fl;
    const x=p.x,y=p.y+bob;
    ellipse(ctx,p.x,p.y+3*s,21*s,7*s,'rgba(0,0,0,.34)');
    ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(fy,fx));ctx.scale(s,s);
    // Silhueta distante preserva a identidade vegetal: raízes, tronco, braços e copa.
    ctx.lineCap='round';ctx.lineJoin='round';
    ctx.strokeStyle='#513b2b';ctx.lineWidth=4.2;
    for(const sign of [-1,1]){
      const swing=stride*sign;
      ctx.beginPath();ctx.moveTo(-2,0);ctx.lineTo(-4+swing,8);ctx.lineTo(-1+swing,11);ctx.stroke();
      ctx.beginPath();ctx.moveTo(-1, -15);ctx.lineTo(-9, -9+sign*2);ctx.lineTo(-12, -12+sign*2);ctx.stroke();
      ctx.strokeStyle='#8b6840';ctx.lineWidth=1.1;ctx.beginPath();ctx.moveTo(-2,0);ctx.lineTo(-4+swing,8);ctx.stroke();ctx.strokeStyle='#513b2b';ctx.lineWidth=4.2;
    }
    ellipse(ctx,-1,-15,13,15,'#80603d','#3d3327',1.3);
    ellipse(ctx,2,-16,5.8,6.8,'#c58b3f','#684a2d',.8);
    ellipse(ctx,2,-16,2.2,2.8,'#f5d98b');
    ctx.strokeStyle='#4f6936';ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(-2,-26);ctx.lineTo(-3,-36);ctx.stroke();
    const leafSway=Math.sin(t*1.7)*.08;
    ctx.save();ctx.translate(-3,-34);ctx.rotate(-.18+leafSway);ctx.fillStyle='#78a95c';ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(9,-11,19,-5);ctx.quadraticCurveTo(11,4,0,0);ctx.fill();ctx.restore();
    ctx.save();ctx.translate(-4,-32);ctx.rotate(-1.1-leafSway);ctx.fillStyle='#528d4c';ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(-7,-11,-16,-7);ctx.quadraticCurveTo(-10,2,0,0);ctx.fill();ctx.restore();
    ctx.restore();
  }
  function drawBrotling(enemy) {
    const ctx=world.ctx, p=tileToScreen(enemy.x,enemy.y), s=(world.cameraScale||1)*1.04;
    const farDistance=dist(world.playerX,world.playerY,enemy.x,enemy.y);
    const urgent=enemy.dead||EnemyReactions.isActive(enemy)||enemy.attackState==='windup'||['windup','lunge','recover','hit'].includes(enemy.brotlingAI?.state);
    if(farDistance>5.8&&!urgent&&world.actionCombat.targetId!==enemy.id){drawBrotlingDistant(enemy,p,s);return;}
    const raw=worldVectorToScreen(enemy.facingWorldX??-1,enemy.facingWorldY??0);
    const fl=Math.hypot(raw.x,raw.y)||1, fx=raw.x/fl, fy=raw.y/fl;
    const sideX=-fy, sideY=fx;
    const ai=enemy.brotlingAI||{state:'idle',elapsed:0};
    const stateName=ai.state||'idle';
    const t=world.time*.001+(enemy.phase||0);
    const moving=Boolean(enemy.moving);
    const gait=enemy.walkPhase||0;
    const stepA=moving?Math.sin(gait):0, stepB=moving?Math.sin(gait+Math.PI):0;
    const run=stateName==='lunge'||stateName==='chase';
    const breathe=Math.sin(t*2.15)*.8;
    const alert=stateName==='alert'||stateName==='windup';
    const wind=stateName==='windup'?Math.sin(Math.min(1,(ai.elapsed||0)/.54)*Math.PI):0;
    const leap=stateName==='lunge'?Math.sin(Math.min(1,(ai.elapsed||0)/.24)*Math.PI):0;
    const reaction=enemy.reaction;
    const reactionProgress=reaction&&reaction.duration>0?clamp((reaction.elapsed||0)/reaction.duration,0,1):0;
    const reactionPulse=reaction?Math.sin(Math.PI*reactionProgress)*(reaction.type==='stagger'?1:.78):0;
    const deathProgress=enemy.deathAnimation?clamp(enemy.deathAnimation.elapsed/Math.max(.001,enemy.deathAnimation.duration),0,1):0;
    const hit=Math.max(stateName==='hit'?Math.sin(Math.min(1,(ai.elapsed||0)/.22)*Math.PI):0,reactionPulse);
    const stagger= reaction?.type==='stagger' ? Math.sin(reactionProgress*Math.PI*5)*(1-reactionProgress) : 0;
    const recovery=stateName==='recover'?Math.sin(Math.min(1,(ai.elapsed||0)/.42)*Math.PI):0;
    const fwdOffset=leap*10+hit*-5.2+stagger*-1.8;
    const bob=moving?(Math.abs(Math.sin(gait*2))*(run?3.1:2.15)):breathe*.7;
    const squash=1-wind*.17-recovery*.09+leap*.08-hit*.055-deathProgress*.23;
    const bodyLift=bob+wind*1.2+leap*2.2-hit*1.1-deathProgress*4.5;
    const ax=p.x+fx*fwdOffset*s, ay=p.y+fy*fwdOffset*s;
    const P=(f,l,z)=>brotlingPoint(ax,ay,fx,fy,f,l,z+bodyLift,s);
    const line=(a,b,color,width)=>{ctx.strokeStyle=color;ctx.lineWidth=width*s;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();};
    const oval=(pt,rx,ry,fill,stroke=null,lw=1)=>ellipse(ctx,pt.x,pt.y,rx*s,ry*s,fill,stroke,lw*s);

    // Sombra de contato e anel de energia vegetal sob as raízes.
    const shadow=ctx.createRadialGradient(p.x,p.y+2*s,2*s,p.x,p.y+2*s,25*s);
    shadow.addColorStop(0,'rgba(0,0,0,.42)');shadow.addColorStop(1,'rgba(0,0,0,0)');
    ellipse(ctx,p.x,p.y+2*s,25*s,10*s,shadow);
    if(world.actionCombat.targetId===enemy.id){ctx.save();ctx.strokeStyle='#f0d59c';ctx.lineWidth=1.8*s;ctx.globalAlpha=.8+.18*Math.sin(t*8);ctx.beginPath();ctx.ellipse(p.x,p.y+2*s,28*s,9*s,0,0,Math.PI*2);ctx.stroke();ctx.restore();}
    if(alert||stateName==='windup'){
      ctx.save();ctx.globalAlpha=.16+.12*Math.sin(t*10);ctx.strokeStyle='#c9df83';ctx.lineWidth=1.3*s;
      ctx.beginPath();ctx.ellipse(p.x,p.y+2*s,24*s,8*s,0,0,Math.PI*2);ctx.stroke();ctx.restore();
    }

    // O rig inteiro reage no espaço da tela, mas a sombra e o anel permanecem
    // presos ao chão. Assim o Brotling inclina e cede sem deslocar sua colisão.
    const reactionFacing={x:fx,y:fy};
    const reactionSource=enemy.dead?enemy.deathAnimation:enemy.reaction;
    const reactionDirection=reactionSource?worldVectorToScreen(reactionSource.dirX??-fx,reactionSource.dirY??-fy):null;
    const visualPose=EnemyReactions.visualPose(enemy,reactionFacing,reactionDirection);
    ctx.save();
    ctx.globalAlpha*=visualPose.alpha;
    ctx.translate(p.x,p.y);ctx.translate(visualPose.x*s,visualPose.y*s);ctx.rotate(visualPose.rotation);
    ctx.scale(visualPose.scaleX,visualPose.scaleY);ctx.translate(-p.x,-p.y);

    // Duas pernas-raiz: passada alternada, joelho flexível e três radículas no pé.
    for(const [lat,phase] of [[-8,stepA],[8,stepB]]){
      const stride=phase*(run?7.2:5.2), lift=moving?Math.max(0,Math.cos(gait+(lat>0?Math.PI:0)))*(run?4.2:2.8):0;
      const hip=P(-1,lat,16), knee=P(stride*.42,lat*1.08,8+lift*.32), foot=P(stride,lat*1.22,2+lift);
      ctx.strokeStyle='#563d2b';ctx.lineWidth=5.1*s;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(hip.x,hip.y);ctx.quadraticCurveTo(knee.x,knee.y,foot.x,foot.y);ctx.stroke();
      ctx.strokeStyle='#a47745';ctx.lineWidth=1.25*s;ctx.beginPath();ctx.moveTo(hip.x,hip.y);ctx.quadraticCurveTo(knee.x,knee.y,foot.x,foot.y);ctx.stroke();
      const toe1=P(stride+2,lat*1.22-3,1+lift),toe2=P(stride+3,lat*1.22+3,1+lift);
      line(foot,toe1,'#64442c',2.4);line(foot,toe2,'#64442c',2.4);
      oval(foot,3.5,2.15,'#755035','#3b3024',.8);
    }

    // Braços de galho articulados, com folhas pequenas nas extremidades.
    for(const [lat,phase] of [[-1,-stepA],[1,-stepB]]){
      const shoulder=P(0,lat*14,29), elbow=P(phase*3+ (alert?lat*1.5:0)-hit*lat*2.3,lat*19,23+Math.abs(phase)*1.3+hit*2.5), hand=P(phase*5+2-hit*lat*3,lat*20,17+Math.max(0,phase)*1.5+hit*3.5);
      ctx.strokeStyle='#5b432e';ctx.lineWidth=4.2*s;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(shoulder.x,shoulder.y);ctx.quadraticCurveTo(elbow.x,elbow.y,hand.x,hand.y);ctx.stroke();
      ctx.strokeStyle='#a77846';ctx.lineWidth=1.15*s;ctx.beginPath();ctx.moveTo(shoulder.x,shoulder.y);ctx.quadraticCurveTo(elbow.x,elbow.y,hand.x,hand.y);ctx.stroke();
      const bud=P(phase*5+4,lat*21,19);oval(bud,3.2,2.4,'#6d9c55','#294c34',.8);
      const leafAngle=Math.atan2((fy*lat*2+sideY*lat*3),(fx*lat*2+sideX*lat*3));
      brotlingLeaf(ctx,{x:bud.x,y:bud.y},leafAngle,s,9,4,'#83b96b',Math.sin(t*2+lat)*.08);
    }

    // Tronco bulboso de madeira viva. A escala vertical reage ao wind-up e recuperação.
    const body=P(-1,0,24), bodyY=body.y;
    ctx.save();ctx.translate(body.x,bodyY);ctx.scale(1,squash);ctx.translate(-body.x,-bodyY);
    const bark=ctx.createLinearGradient(body.x-17*s,bodyY-24*s,body.x+18*s,bodyY+8*s);
    bark.addColorStop(0,'#b18a52');bark.addColorStop(.28,'#80603b');bark.addColorStop(.63,'#5a472f');bark.addColorStop(1,'#342f24');
    ellipse(ctx,body.x,bodyY,18*s,21*s,bark,'#28291f',1.6*s);
    // Placas naturais sobrepostas, parecendo casca antiga em vez de armadura lisa.
    poly(ctx,[{x:body.x-14*s,y:bodyY-10*s},{x:body.x-11*s,y:bodyY-23*s},{x:body.x-3*s,y:bodyY-28*s},{x:body.x+5*s,y:bodyY-25*s},{x:body.x+13*s,y:bodyY-14*s},{x:body.x+9*s,y:bodyY-4*s},{x:body.x-8*s,y:bodyY-3*s}],'#987347','#483a28',1*s);
    ctx.strokeStyle='rgba(220,181,112,.48)';ctx.lineWidth=1.05*s;ctx.beginPath();ctx.moveTo(body.x-11*s,bodyY-17*s);ctx.quadraticCurveTo(body.x-7*s,bodyY-9*s,body.x-10*s,bodyY-1*s);ctx.moveTo(body.x+7*s,bodyY-22*s);ctx.quadraticCurveTo(body.x+3*s,bodyY-12*s,body.x+9*s,bodyY-5*s);ctx.stroke();
    // Anéis de crescimento assimétricos e pequenas manchas de musgo.
    ctx.strokeStyle='rgba(40,48,30,.52)';ctx.lineWidth=1.2*s;ctx.beginPath();ctx.arc(body.x-1*s,bodyY-11*s,7*s,.25,2.8);ctx.stroke();
    oval({x:body.x-11*s,y:bodyY+3*s},3.3,2.2,'#56784a');oval({x:body.x+10*s,y:bodyY+5*s},2.7,1.8,'#6b8d4e');
    ctx.restore();

    // Coração de seiva âmbar: luminoso, visível mesmo em escala pequena.
    const heart=P(7,0,28), pulse=.88+.12*Math.sin(t*3.1)+(alert?.12:0)+(wind*.15);
    const heartGlow=ctx.createRadialGradient(heart.x,heart.y,1*s,heart.x,heart.y,13*s*pulse);
    heartGlow.addColorStop(0,'rgba(255,235,154,.9)');heartGlow.addColorStop(.28,'rgba(215,166,79,.48)');heartGlow.addColorStop(1,'rgba(191,139,60,0)');
    oval(heart,13*pulse,11*pulse,heartGlow);oval(heart,4.2,5.6,'#d99b43','#644021',.9);
    oval({x:heart.x-1.1*s,y:heart.y-2*s},1.15,1.8,'#fff1b6');
    // Filetes de seiva saem do núcleo e seguem a fibra do tronco.
    ctx.strokeStyle='rgba(221,178,91,.74)';ctx.lineWidth=1*s;ctx.beginPath();ctx.moveTo(heart.x,heart.y+5*s);ctx.quadraticCurveTo(heart.x-3*s,heart.y+10*s,heart.x-7*s,heart.y+13*s);ctx.moveTo(heart.x+2*s,heart.y+4*s);ctx.quadraticCurveTo(heart.x+7*s,heart.y+8*s,heart.x+9*s,heart.y+12*s);ctx.stroke();

    // Face-directions: frontal shows two eyes, profile one eye, rear hides the face.
    const muzzle=P(10,0,40);
    const rearView=fy<-.42, profileView=Math.abs(fx)>.72&&Math.abs(fy)<.72;
    if(!rearView){
      oval(muzzle,7.4,5.1,'#aa8750','#493a2a',.9);
      const blink=(Math.sin(t*1.13+enemy.phase*3.2)>.987 && stateName==='idle')?0.22:1;
      if(profileView){
        const eye={x:muzzle.x+Math.sign(fx||1)*3.7*s,y:muzzle.y-2.7*s};
        oval(eye,1.9,2.5*blink,'#eee1b6','#3c3528',.6);
        oval({x:eye.x+Math.sign(fx||1)*.6*s,y:eye.y},.8,1.6*blink,'#1e2b22');
        line({x:muzzle.x+fx*7*s,y:muzzle.y+1*s},{x:muzzle.x+fx*10*s,y:muzzle.y+2.2*s},'#493426',.85);
      }else{
        const eyeL={x:muzzle.x-3.2*s,y:muzzle.y-2.6*s},eyeR={x:muzzle.x+3.2*s,y:muzzle.y-2.6*s};
        oval(eyeL,1.9,2.5*blink,'#eee1b6','#3c3528',.6);oval(eyeR,1.9,2.5*blink,'#eee1b6','#3c3528',.6);
        oval({x:eyeL.x+fx*.5*s,y:eyeL.y},.8,1.6*blink,'#1e2b22');oval({x:eyeR.x+fx*.5*s,y:eyeR.y},.8,1.6*blink,'#1e2b22');
        line({x:muzzle.x-1.4*s,y:muzzle.y+2.3*s},{x:muzzle.x+1.4*s,y:muzzle.y+2.3*s},'#493426',.85);
      }
    }else{
      // Parte posterior da cabeça: pequenas marcas de casca substituem o rosto.
      ctx.strokeStyle='rgba(215,184,121,.55)';ctx.lineWidth=1.1*s;ctx.beginPath();ctx.arc(muzzle.x,muzzle.y-1*s,5*s,.2,2.8);ctx.stroke();
    }

    // Haste principal e três folhas de formatos diferentes, com nervuras e sway.
    const crownBase=P(-2,0,43),crownTop=P(-2,0,57+alert*2+wind*2);
    line(crownBase,crownTop,'#4f6936',2.5);line(crownBase,P(-1,0,51),'#a1b875',.9);
    const leafSpecs=[
      {f:0,l:-1,z:56-deathProgress*7,len:17,w:7.6,ang:-.12,color:'#7fae5d',sway:Math.sin(t*1.65)*.09+wind*.16+deathProgress*.62+hit*.18},
      {f:-1,l:-1,z:54-deathProgress*8,len:15,w:6.9,ang:-1.22,color:'#5c9652',sway:Math.sin(t*1.8+1)*.11+wind*.2+deathProgress*.62+hit*.17},
      {f:-1,l:1,z:54-deathProgress*8,len:16,w:7.2,ang:.88,color:'#9ac46a',sway:Math.sin(t*1.55+2)*.1+wind*.19+deathProgress*.62+hit*.17},
      {f:1,l:0,z:52-deathProgress*6,len:12,w:5.4,ang:.18,color:'#527f43',sway:Math.sin(t*2+3)*.09+deathProgress*.48+hit*.12}
    ];
    for(const leaf of leafSpecs){
      const base=P(leaf.f,leaf.l,leaf.z),dirX=fx*Math.cos(leaf.ang)-sideX*Math.sin(leaf.ang),dirY=fy*Math.cos(leaf.ang)-sideY*Math.sin(leaf.ang);
      brotlingLeaf(ctx,base,Math.atan2(dirY,dirX),s,leaf.len,leaf.w,leaf.color,leaf.sway);
    }
    const bud=P(1,0,55+alert*1.5);oval(bud,3.4,4.1,'#d5a34b','#68502e',.9);
    oval({x:bud.x-1*s,y:bud.y-1.3*s},1,1.4,'#fff0ad');

    // Esporos/pólen em órbita curta, determinísticos e ligados à criatura.
    for(let i=0;i<4;i++){
      const a=t*(.72+i*.055)+enemy.phase+i*Math.PI*.5;
      const q=P(Math.cos(a)*20,Math.sin(a)*14,33+Math.sin(a*1.7)*5);
      ctx.save();ctx.globalAlpha=.28+.24*(.5+.5*Math.sin(t*2+i));ctx.fillStyle=i%2?'#d3c979':'#9ec77b';
      ctx.beginPath();ctx.arc(q.x,q.y,(1.1+(i%2)*.45)*s,0,Math.PI*2);ctx.fill();ctx.restore();
    }

    // Sinais legíveis de intenção: alerta abre a copa; investida deixa rastro de folhas.
    if(alert||stateName==='windup'){
      const ring=P(-5,0,3);ctx.save();ctx.globalAlpha=.35+.25*Math.sin(t*9);ctx.strokeStyle='#d6e99a';ctx.lineWidth=1.5*s;ctx.beginPath();ctx.arc(ring.x,ring.y-2*s,13*s,Math.PI*1.08,Math.PI*1.92);ctx.stroke();ctx.restore();
    }
    if(leap>.1){
      for(let i=0;i<3;i++){const q=P(-10-i*5,(i-1)*5,33-i*3);ctx.save();ctx.globalAlpha=.24*(1-leap*.35);ellipse(ctx,q.x,q.y,4*s,1.7*s,'#9fc16c');ctx.restore();}
    }
    ctx.restore(); // fim da transformação do rig; HUD e flash ficam ancorados no chão
    if(hit>.1||enemy.hitFlash>0){ctx.save();ctx.globalAlpha=Math.max(hit*.24,enemy.hitFlash||0)*.62;ellipse(ctx,p.x,p.y-24*s,23*s,29*s,'#fff3c9');ctx.restore();}

    // HUD diegético: sem nome flutuante; apenas vida do alvo selecionado.
    if(world.actionCombat.targetId===enemy.id){
      ctx.save();const bw=48*s,by=p.y-67*s;
      ctx.fillStyle='rgba(8,13,15,.82)';ctx.fillRect(p.x-bw*.5,by,bw,3.5*s);
      ctx.fillStyle='#a7bf70';ctx.fillRect(p.x-bw*.5,by,bw*clamp(enemy.hp/enemy.maxHp,0,1),3.5*s);
      ctx.restore();
    }
    if(enemy.attackState==='windup'||stateName==='windup'){
      ctx.save();ctx.strokeStyle='#ef986d';ctx.lineWidth=1.8*s;ctx.globalAlpha=.6+.3*Math.sin(t*12);ctx.beginPath();ctx.arc(p.x,p.y+2*s,31*s,Math.PI*1.05,Math.PI*1.95);ctx.stroke();ctx.restore();
    }
  }

  function drawDistantEnemy(enemy, p, s, type, palette) {
    const ctx=world.ctx, c=palette, t=world.time*.001+(enemy.phase||0);
    const facing=worldVectorToScreen(enemy.facingWorldX??1,enemy.facingWorldY??0);
    const facingAngle=Math.atan2(facing.y,facing.x),moving=!!enemy.moving;
    const gait=enemy.walkPhase||0,stride=moving?Math.sin(gait)*3.3:Math.sin(t*1.6)*.25;
    const bob=moving?Math.abs(Math.cos(gait*2))*1.1:Math.sin(t*1.8)*.5;
    const x=p.x,y=p.y+bob;
    ellipse(ctx,x,p.y+3*s,18*s,6.5*s,'rgba(0,0,0,.34)');
    ctx.save();ctx.translate(x,y);ctx.rotate(facingAngle);ctx.scale(s,s);
    ctx.lineCap='round';ctx.lineJoin='round';
    // Quatro membros simplificados ainda alternam apoio para evitar o efeito de deslizar.
    const phase=Math.sin(gait);
    for(const [lx,ly,sign] of [[-9,-6,1],[-8,6,-1],[7,-6,-1],[8,6,1]]){
      const dx=moving?phase*sign*3.2:0;
      ctx.strokeStyle=c[2];ctx.lineWidth=3.2;ctx.beginPath();ctx.moveTo(lx,-9);ctx.lineTo(lx+dx,0);ctx.lineTo(lx+dx+2,2);ctx.stroke();
    }
    const flap=Math.sin(t*(moving?.018:.008))*5;
    if(['Luz','Sombra','Fogo','Água','Elétrico'].includes(type)){
      ctx.fillStyle=c[2];ctx.beginPath();ctx.moveTo(-4,-17);ctx.lineTo(-15,-27-flap);ctx.lineTo(-8,-12);ctx.closePath();ctx.fill();
      ctx.beginPath();ctx.moveTo(-4,-13);ctx.lineTo(-16,-2+flap*.4);ctx.lineTo(-7,-17);ctx.closePath();ctx.fill();
    }
    if(type==='Metal'||type==='Terra'){
      poly(ctx,[{x:-14,y:-22},{x:-7,y:-31},{x:7,y:-30},{x:15,y:-21},{x:10,y:-10},{x:-9,y:-10}],c[0],c[2],1.3);
      poly(ctx,[{x:-8,y:-26},{x:-3,y:-34},{x:5,y:-28},{x:9,y:-18},{x:-5,y:-17}],c[1],c[2],.8);
    }else{
      ellipse(ctx,-1,-16,15,10.5,c[0],c[2],1.2);
      poly(ctx,[{x:-8,y:-22},{x:-3,y:-31},{x:6,y:-26},{x:11,y:-17},{x:3,y:-11},{x:-8,y:-14}],c[2],null,0);
    }
    // Um traço visual por afinidade mantém os grupos distinguíveis à distância.
    if(type==='Natureza'){
      poly(ctx,[{x:3,y:-23},{x:8,y:-36},{x:15,y:-29},{x:17,y:-22}],c[1],c[2],.8);
    }else if(type==='Fogo'){
      poly(ctx,[{x:15,y:-20},{x:25,y:-29+flap*.15},{x:22,y:-15},{x:29,y:-12}],c[1],c[2],.8);
    }else if(type==='Água'){
      poly(ctx,[{x:-12,y:-15},{x:-25,y:-23},{x:-23,y:-7},{x:-10,y:-11}],c[1],c[2],.7);
    }else if(type==='Elétrico'){
      poly(ctx,[{x:-7,y:-23},{x:-13,y:-36},{x:-1,y:-29},{x:4,y:-38},{x:6,y:-22}],c[1],c[2],.7);
    }else if(type==='Veneno'){
      ellipse(ctx,-6,-26,3.6,4.2,c[1],c[2],.7);ellipse(ctx,3,-27,3,3.6,c[1],c[2],.7);
    }else if(type==='Luz'){
      ctx.strokeStyle=c[1];ctx.lineWidth=1.8;ctx.beginPath();ctx.ellipse(-2,-32,7,2.8,-.2,0,Math.PI*2);ctx.stroke();
    }else if(type==='Sombra'){
      poly(ctx,[{x:-8,y:-22},{x:-1,y:-38},{x:5,y:-23}],c[2],null,0);poly(ctx,[{x:5,y:-21},{x:16,y:-34},{x:12,y:-18}],c[2],null,0);
    }else if(type==='Metal'){
      ctx.strokeStyle=c[1];ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(-2,-15,6,0,Math.PI*2);ctx.stroke();
    }
    ellipse(ctx,14,-20,6.4,5.8,c[0],c[2],.8);
    ellipse(ctx,17,-21,1.5,1.6,'#f8e8b6');
    ellipse(ctx,2,-17,2.2,2.2,c[1]);
    ctx.restore();
    if(enemy.hitFlash>0){ctx.save();ctx.globalAlpha=clamp(enemy.hitFlash*1.8,0,.65);ellipse(ctx,x,y-17*s,19*s,13*s,'#fff0cf');ctx.restore();}
  }
  function drawEnemy(enemy) {
    const ctx=world.ctx;ctx.save();
    if(enemy.speciesId==='brotling'){drawBrotling(enemy);drawEnemyStatusMarks(enemy);ctx.restore();return;}
    const p = tileToScreen(enemy.x, enemy.y), s = (world.cameraScale || 1)*(enemy.isBoss?1.5:1);
    const sp = getSpecies(enemy.speciesId), type = sp.type;
    const palette = {
      Natureza:['#416f4b','#a2b96e','#284b36'], Luz:['#9e9b76','#f1d990','#665e42'],
      Veneno:['#67517b','#bca0d4','#3e3150'], Fogo:['#a34e35','#f3a45c','#5a2f2a'],
      Elétrico:['#66728b','#e7d46f','#333d54'], Metal:['#536269','#c2a574','#29383e'],
      'Água':['#3f7884','#9ad5d1','#213f4d'], Sombra:['#403d5a','#b9a7df','#211f34'],
      Terra:['#846746','#d7b17b','#4a3a2a']
    };
    const c = palette[type] || palette.Metal;
    const facing = worldVectorToScreen(enemy.facingWorldX ?? 1, enemy.facingWorldY ?? 0);
    const facingAngle = Math.atan2(facing.y, facing.x);
    const farDistance=dist(world.playerX,world.playerY,enemy.x,enemy.y);
    const urgent=enemy.dead||EnemyReactions.isActive(enemy)||enemy.attackState==='windup'||enemy.isBoss;
    if(farDistance>5.8&&!urgent&&world.actionCombat.targetId!==enemy.id){drawDistantEnemy(enemy,p,s,type,c);drawEnemyStatusMarks(enemy);ctx.restore();return;}
    const moving = Boolean(enemy.moving);
    const gait = moving ? Math.sin(enemy.walkPhase || 0) : 0;
    const stride = moving ? gait * 4.2 * s : Math.sin(world.time * .0018 + enemy.phase) * .35 * s;
    const bob = moving ? Math.abs(Math.cos((enemy.walkPhase || 0) * 2)) * 1.35 * s : Math.sin(world.time * .002 + enemy.phase) * .9 * s;
    const x = p.x, y = p.y + bob;

    // Sombra, anel de seleção e telegráfico de ataque.
    ellipse(ctx, x, p.y + 3*s, 20*s, 7*s, 'rgba(0,0,0,.43)');
    if(world.actionCombat.targetId===enemy.id){ctx.save();ctx.strokeStyle='#f0d59c';ctx.lineWidth=1.8*s;ctx.globalAlpha=.8+.18*Math.sin(world.time*.009);ctx.beginPath();ctx.ellipse(x,p.y+2*s,25*s,9*s,0,0,Math.PI*2);ctx.stroke();ctx.restore();}
    if(enemy.attackState==='windup'){ctx.save();ctx.strokeStyle='#ed9277';ctx.lineWidth=2*s;ctx.globalAlpha=.55+.35*Math.sin(world.time*.025);ctx.beginPath();ctx.arc(x,p.y+1*s,27*s,Math.PI*1.05,Math.PI*1.95);ctx.stroke();ctx.restore();}
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(facingAngle);
    const reactionFacing={x:Math.cos(facingAngle),y:Math.sin(facingAngle)};
    const reactionSource=enemy.dead?enemy.deathAnimation:enemy.reaction;
    const reactionDirection=reactionSource?worldVectorToScreen(reactionSource.dirX??-reactionFacing.x,reactionSource.dirY??-reactionFacing.y):null;
    const visualPose=EnemyReactions.visualPose(enemy,reactionFacing,reactionDirection);
    const localPoseX=visualPose.x*Math.cos(facingAngle)+visualPose.y*Math.sin(facingAngle);
    const localPoseY=-visualPose.x*Math.sin(facingAngle)+visualPose.y*Math.cos(facingAngle);
    ctx.translate(localPoseX,localPoseY);ctx.rotate(visualPose.rotation);ctx.scale(visualPose.scaleX,visualPose.scaleY);
    ctx.globalAlpha*=visualPose.alpha;
    ctx.scale(s, s);

    // Pernas com passada alternada: duas linhas de apoio e patas articuladas.
    const legPairs = [[-10,-7,1],[-9,7,-1],[8,-7,-1],[9,7,1]];
    ctx.lineCap = 'round';
    for (const [lx, ly, phase] of legPairs) {
      const swing = stride * phase;
      ctx.strokeStyle = c[2]; ctx.lineWidth = 4.2;
      ctx.beginPath(); ctx.moveTo(lx, -8); ctx.lineTo(lx + swing, 0); ctx.lineTo(lx + swing + 2, 2); ctx.stroke();
      ctx.strokeStyle = c[1]; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(lx + swing - 1, 0); ctx.lineTo(lx + swing + 3, 2); ctx.stroke();
    }

    // Cauda articulada; sua oscilação muda com o ritmo da passada.
    const tailWag = Math.sin((enemy.walkPhase || 0) * .72 + enemy.phase) * (moving ? 5 : 2.4);
    ctx.strokeStyle = c[2]; ctx.lineWidth = 5.2; ctx.beginPath();
    ctx.moveTo(-11,-15); ctx.quadraticCurveTo(-22,-19+tailWag,-29,-27+tailWag); ctx.stroke();
    ctx.strokeStyle = c[1]; ctx.lineWidth = 1.5; ctx.beginPath();
    ctx.moveTo(-18,-18+tailWag*.35); ctx.lineTo(-28,-27+tailWag); ctx.stroke();

    // Asas e nadadeiras batem em ritmo próprio, sem sprites ou imagens.
    const flap = Math.sin(world.time * (moving ? .018 : .008) + enemy.phase) * (moving ? 8 : 3);
    if (['Luz','Sombra','Fogo','Água','Elétrico'].includes(type)) {
      ctx.fillStyle = c[2]; ctx.strokeStyle = c[1]; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-3,-17); ctx.quadraticCurveTo(-10,-31-flap,-23,-28-flap*.7); ctx.quadraticCurveTo(-19,-15,-7,-11); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-3,-13); ctx.quadraticCurveTo(-10,-1+flap*.5,-22,1+flap*.5); ctx.quadraticCurveTo(-19,-12,-7,-18); ctx.closePath(); ctx.fill(); ctx.stroke();
    }

    // Corpo principal e placas de armadura com anatomia lateral.
    if (type === 'Metal' || type === 'Terra') {
      ellipse(ctx, -1, -15, 19, 13, c[0], '#1a292d', 1.8);
      poly(ctx,[{x:-14,y:-24},{x:-7,y:-34},{x:1,y:-28},{x:8,y:-34},{x:15,y:-23},{x:7,y:-17},{x:-8,y:-17}],c[1],'#253238',1.4);
      ctx.strokeStyle='rgba(235,211,166,.55)';ctx.lineWidth=1.3;
      ctx.beginPath();ctx.moveTo(-12,-17);ctx.lineTo(8,-17);ctx.moveTo(-6,-27);ctx.lineTo(8,-24);ctx.stroke();
      if(type==='Metal'){
        ctx.strokeStyle='#c7a875';ctx.lineWidth=2.4;ctx.beginPath();ctx.arc(-3,-15,8,0,Math.PI*2);ctx.stroke();
        for(let i=0;i<8;i++){const a=i*Math.PI/4;ellipse(ctx,-3+Math.cos(a)*8,-15+Math.sin(a)*8,1.8,1.8,'#e4c18a');}
      }
    } else {
      ellipse(ctx, -1, -15, 18, 11.5, c[0], '#1a292d', 1.7);
      poly(ctx,[{x:-11,y:-20},{x:-5,y:-27},{x:5,y:-25},{x:12,y:-18},{x:5,y:-11},{x:-7,y:-12}],c[2],'rgba(235,220,185,.18)',.8);
      ellipse(ctx, -1, -18, 7, 5, c[0], 'rgba(255,255,255,.2)', .8);
    }

    // Características por família elemental, mantendo a silhueta reconhecível de lado.
    if (type === 'Natureza') {
      poly(ctx,[{x:4,y:-24},{x:6,y:-39},{x:13,y:-31},{x:19,y:-39},{x:18,y:-24}],c[1],'#263b2d',1.1);
      ctx.strokeStyle='#b0c77b';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-6,-24);ctx.quadraticCurveTo(-15,-34,-21,-34);ctx.stroke();
      ellipse(ctx,-21,-34,4,2.3,'#9fbd72');
    } else if (type === 'Fogo') {
      poly(ctx,[{x:18,y:-21},{x:29,y:-29+flap*.22},{x:24,y:-17},{x:33,y:-13},{x:19,y:-11}],c[1],'#6c3328',1.1);
      poly(ctx,[{x:-8,y:-24},{x:-11,y:-37},{x:-2,y:-30},{x:3,y:-38},{x:5,y:-24}],c[1],'#713a2a',1);
    } else if (type === 'Água') {
      poly(ctx,[{x:-15,y:-16},{x:-28,y:-26},{x:-27,y:-7},{x:-14,y:-11}],c[1],'#244653',1.1);
      ctx.strokeStyle='#b2e5dd';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(4,-25);ctx.quadraticCurveTo(12,-32,17,-25);ctx.stroke();
      for(let i=0;i<3;i++){ctx.strokeStyle='rgba(190,235,228,.55)';ctx.beginPath();ctx.moveTo(-4+i*4,-9);ctx.lineTo(-2+i*4,-5);ctx.stroke();}
    } else if (type === 'Elétrico') {
      poly(ctx,[{x:-10,y:-24},{x:-17,y:-36},{x:-4,y:-31},{x:1,y:-40},{x:4,y:-23}],c[1],'#35435a',1);
      ctx.strokeStyle='#f6e99e';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(8,-28);ctx.lineTo(13,-35);ctx.lineTo(16,-29);ctx.stroke();
    } else if (type === 'Veneno') {
      ellipse(ctx,-7,-27,5,6,c[1],'#3c2d4f',1);
      ellipse(ctx,2,-27,4,5,'#8a6aa6','#3c2d4f',1);
      ctx.strokeStyle=c[1];ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-12,-9);ctx.quadraticCurveTo(-24,-4,-25,-15);ctx.stroke();
    } else if (type === 'Luz') {
      ctx.strokeStyle=c[1];ctx.lineWidth=2.4;ctx.beginPath();ctx.ellipse(-2,-34,8,3,-.2,0,Math.PI*2);ctx.stroke();
      ctx.shadowColor=c[1];ctx.shadowBlur=11;ellipse(ctx,-2,-34,2.3,2.3,'#fff5c7');ctx.shadowBlur=0;
    } else if (type === 'Sombra') {
      poly(ctx,[{x:-8,y:-22},{x:-2,y:-40},{x:4,y:-24}],c[2],'#221f33',1);
      poly(ctx,[{x:5,y:-22},{x:17,y:-36},{x:13,y:-20}],c[2],'#221f33',1);
    }

    // Cabeça e focinho ficam na frente do sentido de deslocamento (+X local).
    ellipse(ctx, 14, -20, 8.5, 7.3, c[0], '#18272b', 1.3);
    poly(ctx,[{x:17,y:-19},{x:29,y:-16},{x:17,y:-12}],c[2],'#18272b',.8);
    ellipse(ctx, 18.5, -22, 1.8, 2.1, '#fff1be');
    ellipse(ctx, 19.2, -22, .75, 1, '#20252a');
    ctx.strokeStyle='rgba(245,224,189,.75)';ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(22,-14);ctx.lineTo(26,-13);ctx.stroke();

    // Núcleo luminoso acompanha a respiração e pulsa mais rápido durante movimento.
    const pulse=.78+Math.sin(world.time*(moving?.014:.004)+enemy.phase)*.18;
    const glow=ctx.createRadialGradient(1,-17,1,1,-17,13*pulse);
    glow.addColorStop(0,c[1]);glow.addColorStop(.52,`${c[1]}88`);glow.addColorStop(1,'rgba(255,255,255,0)');
    ellipse(ctx,1,-17,12*pulse,9*pulse,glow);
    ellipse(ctx,3,-17,2.8,2.8,'#fff4cc');
    ctx.restore();
    if(enemy.hitFlash>0){ctx.save();ctx.globalAlpha=clamp(enemy.hitFlash*2.2,0,.8);ellipse(ctx,x,y-17*s,21*s,15*s,'#fff2d1');ctx.restore();}

    // Barra minimalista somente no alvo selecionado. Nunca exibe nome flutuante.
    if(world.actionCombat.targetId===enemy.id){
      ctx.save();const bw=enemy.isBoss?66:46,by=p.y-49*s;
      ctx.fillStyle='rgba(8,13,15,.84)';ctx.fillRect(p.x-bw*s*.5,by,bw*s,3.5*s);
      ctx.fillStyle=enemy.isBoss?'#d2a66d':'#bd604d';ctx.fillRect(p.x-bw*s*.5,by,bw*s*clamp(enemy.hp/enemy.maxHp,0,1),3.5*s);
      ctx.strokeStyle='rgba(231,211,174,.42)';ctx.lineWidth=.65*s;ctx.strokeRect(p.x-bw*s*.5,by,bw*s,3.5*s);ctx.restore();
    }
    if(enemy.hitFlash>0){ctx.save();ctx.globalAlpha*=clamp(enemy.hitFlash*2.6,0,.85);ellipse(ctx,x,y-17*s,22*s,17*s,enemy.flashColor||'#fff0cf');ctx.restore();}
    ctx.restore();
    drawEnemyStatusMarks(enemy);
  }
  function drawPropsAndActors() {
    const all=[],w=world.width,h=world.height;
    const visible=(p,pad=120)=>p.x>=-pad&&p.x<=w+pad&&p.y>=-pad&&p.y<=h+pad;
    const depth=(x,y)=>tileToScreen(x+.5,y+.5).y;
    for(const p of world.props){const screen=tileToScreen(p.x+.5,p.y+.5);if(visible(screen,245))all.push({y:screen.y,kind:'prop',v:p});}
    for(const e of world.enemies){if(e.dead&&(e.deathTime||0)<=0)continue;const screen=tileToScreen(e.x,e.y);if(visible(screen,100))all.push({y:screen.y,kind:'enemy',v:e});}
    const heroScreen=tileToScreen(world.playerX,world.playerY);if(visible(heroScreen,120))all.push({y:heroScreen.y,kind:'hero',v:null});
    all.sort((a,b)=>a.y-b.y);
    for(const item of all){if(item.kind==='hero')drawHero();else if(item.kind==='enemy')drawEnemy(item.v);else{
      const p=item.v;
      if(p.kind==='keep')drawKeep();else if(p.kind==='tree')drawTree(p);else if(p.kind==='deadTree')drawTree(p,true);else if(p.kind==='rock')drawRock(p);else if(p.kind==='portal')drawPortal(p);else if(p.kind==='npc')drawNPC(p);else drawOtherProp(p);
    }}
  }
  function drawLighting() {
    const ctx=world.ctx,w=world.width,h=world.height,m=world.map,clock=currentDayNight();
    const vignette=.38+(1-clock.daylight)*.34;
    const light=ctx.createRadialGradient(w*.52,h*.36,20,w*.52,h*.43,Math.max(w,h)*.72);
    light.addColorStop(0,m.theme==='castle'?'rgba(235,197,135,.12)':'rgba(191,219,172,.07)');light.addColorStop(.58,'rgba(6,13,17,.035)');light.addColorStop(1,`rgba(3,8,12,${vignette})`);ctx.fillStyle=light;ctx.fillRect(0,0,w,h);
    const variant=m.biome?.id||m.theme;
    if(['forest','coast','clareira','bosque','recife','oasis'].includes(variant)){
      ctx.globalAlpha=variant==='clareira'?.13:.08;for(let i=0;i<5;i++){const x=(i*257+world.time*.008)%(w+180)-90;const g=ctx.createLinearGradient(x,0,x+100,h);g.addColorStop(0,'rgba(209,230,172,0)');g.addColorStop(.5,variant==='clareira'?'rgba(188,205,247,.7)':'rgba(209,230,172,.6)');g.addColorStop(1,'rgba(209,230,172,0)');ctx.fillStyle=g;ctx.fillRect(x,0,100,h);}ctx.globalAlpha=1;
    }
    const weather={cume:'#e2eff6',pantano:'#a2d4bb',cratera:'#ff9b5d',dunas:'#f1d19a',clareira:'#c8d6ff',recife:'#9ce8e4',praia:'#d7ebdc'};
    const mote=weather[variant]||(m.theme==='castle'?'#e9c78d':'#cce5b6');
    if(Math.random()<.25&&world.particles.length<55)world.particles.push({x:Math.random()*w,y:Math.random()*h*.8,vx:variant==='dunas'?.45+(Math.random()*.55):(Math.random()-.5)*.2,vy:variant==='cume'?.5:variant==='cratera'?-.45:-.12-Math.random()*.2,life:2+Math.random()*4,size:1+Math.random()*2});
    if(variant==='pantano'||variant==='praia'){
      ctx.globalAlpha=.045;for(let i=0;i<4;i++){const yy=h*(.3+i*.17)+Math.sin(world.time*.0004+i)*13;const fog=ctx.createLinearGradient(0,yy, w,yy+15);fog.addColorStop(0,'rgba(170,203,181,0)');fog.addColorStop(.5,'rgba(170,203,181,.7)');fog.addColorStop(1,'rgba(170,203,181,0)');ctx.fillStyle=fog;ctx.fillRect(0,yy,w,20);}ctx.globalAlpha=1;
    }
    if(variant==='cratera'){
      const ember=ctx.createRadialGradient(w*.65,h*.7,2,w*.65,h*.7,Math.max(w,h)*.5);ember.addColorStop(0,'rgba(235,95,47,.12)');ember.addColorStop(1,'rgba(235,95,47,0)');ctx.fillStyle=ember;ctx.fillRect(0,0,w,h);
    }
    for(const p of world.particles){p.x+=p.vx;p.y+=p.vy;p.life-=.016;ctx.globalAlpha=Math.min(.54,p.life*.18);ellipse(ctx,p.x,p.y,p.size,p.size,mote);}
    world.particles=world.particles.filter(p=>p.life>0);ctx.globalAlpha=1;
    if(clock.sunset>.015){ctx.fillStyle=`rgba(193,104,64,${clock.sunset*.085})`;ctx.fillRect(0,0,w,h);}
    if(clock.night>.01){ctx.fillStyle=`rgba(7,13,34,${clock.night*.19})`;ctx.fillRect(0,0,w,h);}
  }
  function drawActionEffects() {
    const ctx=world.ctx,c=world.actionCombat,s=world.cameraScale||1;
    for(const p of c.projectiles){
      const q=tileToScreen(p.x,p.y,p.z);ctx.save();
      if(p.trail?.length>1){
        const points=p.trail.map(pt=>tileToScreen(pt.x,pt.y,pt.z));
        const first=points[0],last=points[points.length-1];
        const color=p.kind==='arrow'?'#f0d9a5':'#b9aaff';
        const gradient=ctx.createLinearGradient(first.x,first.y,last.x,last.y);
        gradient.addColorStop(0,p.kind==='arrow'?'rgba(239,222,181,.03)':'rgba(181,166,255,.03)');
        gradient.addColorStop(.45,p.kind==='arrow'?'rgba(239,222,181,.62)':'rgba(181,166,255,.62)');
        gradient.addColorStop(1,p.kind==='arrow'?'rgba(255,246,215,.98)':'rgba(231,224,255,.96)');
        ctx.beginPath();points.forEach((v,i)=>{if(!i)ctx.moveTo(v.x,v.y);else ctx.lineTo(v.x,v.y);});
        ctx.strokeStyle=gradient;ctx.lineWidth=(p.kind==='arrow'?4.1:5)*s;ctx.shadowColor=color;ctx.shadowBlur=(p.kind==='arrow'?15:18)*s;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke();
        if(p.kind==='arrow'){ctx.beginPath();points.forEach((v,i)=>{if(!i)ctx.moveTo(v.x,v.y-0.45*s);else ctx.lineTo(v.x,v.y-0.45*s);});ctx.strokeStyle='rgba(255,250,229,.88)';ctx.lineWidth=1.15*s;ctx.shadowBlur=4*s;ctx.stroke();}
      }
      if(p.kind==='arrow'){
        const direction=worldVectorToScreen(p.dirX??1,p.dirY??0),angle=Math.atan2(direction.y,direction.x);
        ctx.translate(q.x,q.y);ctx.rotate(angle);ctx.shadowColor='#f3dca8';ctx.shadowBlur=13*s;
        ctx.strokeStyle='#f7e8c6';ctx.lineWidth=2.35*s;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-10*s,0);ctx.lineTo(9*s,0);ctx.stroke();
        ctx.fillStyle='#fff3d2';ctx.beginPath();ctx.moveTo(12*s,0);ctx.lineTo(3*s,-4.5*s);ctx.lineTo(5*s,0);ctx.lineTo(3*s,4.5*s);ctx.closePath();ctx.fill();
        ctx.strokeStyle='#c5a477';ctx.lineWidth=1.35*s;ctx.beginPath();ctx.moveTo(-8*s,-3.3*s);ctx.lineTo(-4*s,0);ctx.lineTo(-8*s,3.3*s);ctx.stroke();ctx.restore();
      }else{
        const color=p.kind==='orb'?'#b4a8ff':'#d7c38f';ctx.shadowColor=color;ctx.shadowBlur=18*s;const g=ctx.createRadialGradient(q.x,q.y,1,q.x,q.y,10*s);g.addColorStop(0,'#fff');g.addColorStop(.35,color);g.addColorStop(1,'rgba(170,150,255,0)');ellipse(ctx,q.x,q.y,10*s,10*s,g);ctx.shadowBlur=0;ctx.restore();
      }
    }
    const a=c.attackAnim;if(a){const p=tileToScreen(world.playerX,world.playerY),progress=clamp(a.elapsed/a.duration,0,1),angle=Number.isFinite(a.facingAngle)?a.facingAngle:world.facingAngle,pose=AttackAnimations.sample(a);
      if((a.kind==='slash'||a.kind==='heavy-slash')&&pose.trailAlpha>.015){
        ctx.save();ctx.translate(p.x,p.y-23*s);ctx.rotate(angle);ctx.globalAlpha=pose.trailAlpha*.82;
        ctx.strokeStyle=a.profileId==='warrior-rupture'?'#f5d49a':a.profileId==='warrior-cleave'?'#e8eddf':a.kind==='heavy-slash'?'#f7d69a':'#e9e9de';
        ctx.lineWidth=(pose.trailWidth|| (a.kind==='heavy-slash'?5.4:3.6))*s;
        ctx.shadowColor=a.profileId==='warrior-rupture'?'#efbd74':'#f2d6a0';ctx.shadowBlur=(10+pose.trailAlpha*12)*s;ctx.lineCap='round';ctx.beginPath();
        ctx.arc(0,0,(pose.trailRadius|| (a.kind==='heavy-slash'?39:31))*s,pose.trailStart,pose.trailEnd,pose.trailEnd<pose.trailStart);ctx.stroke();ctx.restore();
        if(a.profileId==='warrior-rupture'&&pose.impactPulse>.015){ctx.save();ctx.translate(p.x,p.y+1*s);ctx.globalAlpha=pose.impactPulse*.75;ctx.strokeStyle='#e9c58d';ctx.lineWidth=2.5*s;ctx.shadowColor='#e8ba78';ctx.shadowBlur=12*s;ctx.beginPath();ctx.ellipse(0,0,(13+(1-pose.impactPulse)*36)*s,(5+(1-pose.impactPulse)*13)*s,0,0,Math.PI*2);ctx.stroke();ctx.restore();}
      } else if(a.kind==='nova'){
        const center=tileToScreen(a.centerX??world.playerX,a.centerY??world.playerY);const contacted=Boolean(a.contactDone),impactAge=contacted?clamp((a.elapsed-(a.contactAt||0))/.34,0,1):0;
        const charge=contacted?1:clamp(a.elapsed/Math.max(.01,a.contactAt||a.duration),0,1);
        ctx.save();ctx.globalAlpha=contacted?(1-impactAge)*.72:.12+charge*.2;
        const color=a.classId==='magic-tanker'?'#b9aaff':'#d4efb8';ctx.strokeStyle=color;ctx.shadowColor=color;ctx.shadowBlur=contacted?16*s:7*s;ctx.lineWidth=(contacted?3.5:1.8)*s;
        const radius=contacted?18+impactAge*(a.radius||4)*TILE_W*.5:10+charge*15;
        ctx.beginPath();ctx.ellipse(center.x,center.y,radius*s,(radius*.5)*s,0,0,Math.PI*2);ctx.stroke();
        if(a.classId==='archer-healer'&&contacted){ctx.globalAlpha=(1-impactAge)*.85;for(let i=0;i<7;i++){const ang=(i/7)*Math.PI*2,rr=(.35+((i*17)%5)/8)*(a.radius||4)*TILE_W*.5;const ax=center.x+Math.cos(ang)*rr*s,ay=center.y+Math.sin(ang)*rr*.5*s;ctx.strokeStyle='#eadbb8';ctx.lineWidth=1.8*s;ctx.beginPath();ctx.moveTo(ax-3*s,ay-15*s);ctx.lineTo(ax+3*s,ay+8*s);ctx.stroke();}}
        if(a.classId==='magic-tanker'&&contacted){ctx.globalAlpha=(1-impactAge)*.55;ctx.lineWidth=2*s;ctx.beginPath();ctx.ellipse(center.x,center.y,(8+impactAge*radius)*s,(5+impactAge*radius*.5)*s,0,0,Math.PI*2);ctx.stroke();}
        ctx.restore();
      }
    }
    for(const f of c.floaters){
      const p=tileToScreen(f.x,f.y,f.z),age=1-clamp(f.life/f.max,0,1),fade=clamp(Math.min(f.life/.32,1),0,1);
      ctx.save();
      if(f.particle){ctx.globalAlpha=fade;ctx.fillStyle=f.color;ctx.shadowColor=f.color;ctx.shadowBlur=7*s;ellipse(ctx,p.x,p.y,f.size*s,f.size*s,f.color);ctx.restore();continue;}
      if(f.suppressed){ctx.restore();continue;}
      const pop=age<.12?(.74+age/.12*.38):age<.25?1.12-(age-.12)*.9:1;
      const x=p.x+(f.offsetX||0)+(f.layoutOffsetX||0)+(f.driftX||0)*age*22;
      const y=p.y+(f.offsetY||0)+(f.layoutOffsetY||0)+(f.driftY||0)*age*9;
      const size=Math.max(14,Math.round((f.fontSize||22)*s));
      ctx.globalAlpha=fade;ctx.translate(x,y);ctx.rotate((f.rotation||0)*(1-age));ctx.scale(pop,pop);
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
      const isCritical=f.kind==='critical',isFinish=f.kind==='finish',isLevel=f.kind==='level';
      const glow=f.glow||f.color;
      ctx.shadowColor=glow;ctx.shadowBlur=(isFinish?20:isCritical?16:8)*s;
      ctx.font=`900 ${size}px ${isFinish||isLevel?'Georgia,serif':'ui-monospace,SFMono-Regular,Consolas,monospace'}`;
      ctx.lineWidth=(isFinish?6.2:isCritical?5.0:3.8)*s;ctx.strokeStyle='rgba(5,10,12,.96)';
      ctx.strokeText(f.text,0,1.5*s);
      ctx.shadowBlur=(isFinish?22:isCritical?18:10)*s;ctx.shadowOffsetY=2*s;ctx.fillStyle='rgba(4,8,10,.72)';ctx.fillText(f.text,0,1.8*s);
      ctx.shadowOffsetY=0;ctx.shadowBlur=(isFinish?22:isCritical?18:10)*s;ctx.fillStyle=f.color;ctx.fillText(f.text,0,0);
      if(f.label){
        ctx.shadowBlur=(isCritical||isFinish||isLevel?13:5)*s;
        ctx.font=`900 ${Math.max(8,Math.round((isFinish||isLevel?10:8)*s))}px ui-monospace,SFMono-Regular,Consolas,monospace`;
        ctx.letterSpacing=`${Math.max(.5,1.1*s)}px`;ctx.lineWidth=2*s;ctx.strokeStyle='rgba(5,10,12,.94)';
        const labelY=-size*.82;ctx.strokeText(f.label,0,labelY);ctx.fillStyle=isCritical||isFinish||isLevel?'#fff0bf':'#e5d6b9';ctx.fillText(f.label,0,labelY);
      }
      if(isFinish||isLevel){
        ctx.shadowBlur=0;ctx.globalAlpha*=.7;ctx.strokeStyle=f.color;ctx.lineWidth=1.2*s;ctx.beginPath();ctx.moveTo(-size*.58,size*.48);ctx.lineTo(size*.58,size*.48);ctx.stroke();
      }
      ctx.restore();
    }
    if(c.guardTime>0){const p=tileToScreen(world.playerX,world.playerY);ctx.save();ctx.strokeStyle='rgba(210,194,143,.7)';ctx.lineWidth=2*s;ctx.beginPath();ctx.ellipse(p.x,p.y-11*s,24*s,33*s,0,0,Math.PI*2);ctx.stroke();ctx.restore();}
    if(c.tankWardActive){const p=tileToScreen(world.playerX,world.playerY),pulse=.94+Math.sin(world.time*.008)*.05;ctx.save();ctx.strokeStyle='rgba(157,163,255,.86)';ctx.fillStyle='rgba(139,145,255,.08)';ctx.shadowColor='#9da4ff';ctx.shadowBlur=18*s;ctx.lineWidth=2.2*s;ctx.beginPath();ctx.ellipse(p.x,p.y-13*s,35*s*pulse,43*s*pulse,0,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.shadowBlur=0;ctx.strokeStyle='rgba(220,219,255,.62)';ctx.lineWidth=1*s;ctx.beginPath();ctx.ellipse(p.x,p.y-13*s,28*s,35*s,0,0,Math.PI*2);ctx.stroke();ctx.restore();}
    if(c.hitFlash>0){ctx.save();ctx.fillStyle=`rgba(255,110,91,${c.hitFlash*.38})`;ctx.fillRect(0,0,world.width,world.height);ctx.restore();}
  }

  function drawMoveMarker() {
    const marker=world.moveMarker;if(!marker)return;
    const ctx=world.ctx,p=tileToScreen(marker.x,marker.y),life=clamp(marker.life/marker.maxLife,0,1),pulse=1+(1-life)*.35;
    ctx.save();ctx.globalAlpha=life;ctx.translate(p.x,p.y+2);ctx.strokeStyle='#f3d18e';ctx.fillStyle='rgba(239,194,116,.12)';ctx.lineWidth=1.6;ctx.shadowColor='#e5b66b';ctx.shadowBlur=12;
    ctx.beginPath();ctx.ellipse(0,0,13*pulse,6.4*pulse,0,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.shadowBlur=0;
    ctx.beginPath();ctx.moveTo(-7,-1);ctx.lineTo(0,-5);ctx.lineTo(7,-1);ctx.moveTo(0,-5);ctx.lineTo(0,3);ctx.stroke();ctx.restore();
  }
  function drawBasicAimPreview() {
    const hero=state.hero,combat=world.actionCombat;
    if(!hero||!world.pointerInsideCanvas||!world.pointerHasPosition||world.rightMouseHeld||!combat.aimingBasic||combat.aimingSkillSlot||combat.tankWardActive)return;
    const basic=SkillCatalog.basicForClass(hero.classId);if(!basic)return;
    const reach=basic.kind==='melee'?(basic.cleave?.radius||basic.range||2.4):(basic.range||10);
    const aim=getMouseAimPoint(reach),origin=tileToScreen(world.playerX,world.playerY),end=tileToScreen(aim.x,aim.y),scale=world.cameraScale||1;
    const ctx=world.ctx,direction=Aiming.direction({x:world.playerX,y:world.playerY},aim,{x:world.facingWorldX||1,y:world.facingWorldY||0});
    ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
    if(basic.kind==='projectile'){
      const startY=origin.y-25*scale;
      const gradient=ctx.createLinearGradient(origin.x,startY,end.x,end.y);
      gradient.addColorStop(0,'rgba(255,224,158,.42)');gradient.addColorStop(.55,'rgba(255,213,125,.86)');gradient.addColorStop(1,'rgba(255,249,218,1)');
      // Contorno escuro separa a trajetória do chão claro ou escuro; a linha interna
      // dourada permanece visível mesmo quando a câmera está afastada.
      ctx.setLineDash([9*scale,6*scale]);ctx.lineCap='round';ctx.shadowColor='#ffc968';ctx.shadowBlur=11*scale;
      ctx.strokeStyle='rgba(7,12,14,.9)';ctx.lineWidth=6.2*scale;
      ctx.beginPath();ctx.moveTo(origin.x,startY);ctx.lineTo(end.x,end.y);ctx.stroke();
      ctx.strokeStyle=gradient;ctx.lineWidth=2.8*scale;
      ctx.beginPath();ctx.moveTo(origin.x,startY);ctx.lineTo(end.x,end.y);ctx.stroke();ctx.setLineDash([]);ctx.shadowBlur=0;
      ctx.strokeStyle='rgba(255,246,215,.98)';ctx.lineWidth=1.6*scale;ctx.fillStyle='rgba(255,209,119,.16)';
      ctx.beginPath();ctx.ellipse(end.x,end.y,9*scale,5*scale,0,0,Math.PI*2);ctx.fill();ctx.stroke();
      const angle=Math.atan2(end.y-startY,end.x-origin.x),head=10*scale;
      ctx.strokeStyle='rgba(255,246,215,.98)';ctx.lineWidth=2*scale;
      ctx.beginPath();ctx.moveTo(end.x,end.y);ctx.lineTo(end.x-head*Math.cos(angle-.58),end.y-head*Math.sin(angle-.58));ctx.moveTo(end.x,end.y);ctx.lineTo(end.x-head*Math.cos(angle+.58),end.y-head*Math.sin(angle+.58));ctx.stroke();
      ctx.fillStyle='rgba(255,246,215,.95)';ctx.beginPath();ctx.arc(origin.x,startY,2.5*scale,0,Math.PI*2);ctx.fill();
    }else{
      const reach=basic.cleave?.radius||basic.range||2.4,half=Math.acos(clamp(basic.cleave?.arcCos??.2,-1,1)),centerAngle=Math.atan2(direction.y,direction.x);
      ctx.fillStyle='rgba(232,204,151,.075)';ctx.strokeStyle='rgba(244,218,174,.38)';ctx.lineWidth=1.15*scale;ctx.setLineDash([5*scale,5*scale]);
      ctx.beginPath();ctx.moveTo(origin.x,origin.y);
      for(let i=0;i<=24;i++){const angle=centerAngle-half+half*2*i/24;const edge=tileToScreen(world.playerX+Math.cos(angle)*reach,world.playerY+Math.sin(angle)*reach);ctx.lineTo(edge.x,edge.y);}
      ctx.closePath();ctx.fill();ctx.stroke();ctx.setLineDash([]);
      ctx.strokeStyle='rgba(244,218,174,.6)';ctx.beginPath();ctx.moveTo(origin.x,origin.y-20*scale);ctx.lineTo(end.x,end.y);ctx.stroke();
    }
    ctx.restore();
  }

  function drawSkillAimPreview() {
    const slot=world.actionCombat.aimingSkillSlot,skill=slot?SkillCatalog.get(state.hero?.classId,slot):null,point=world.aimPreviewPoint;
    if(!skill||!point||world.rightMouseHeld)return;
    const ctx=world.ctx,scale=world.cameraScale||1,origin=tileToScreen(world.playerX,world.playerY),aim=tileToScreen(point.x,point.y);
    const radius=Number(skill.radius)||0;
    ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.shadowColor='#bba9ff';ctx.shadowBlur=12*scale;
    if(skill.kind==='aoe'){
      ctx.fillStyle='rgba(188,174,255,.17)';ctx.strokeStyle='rgba(213,199,255,.96)';ctx.lineWidth=1.8*scale;
      ctx.beginPath();ctx.ellipse(aim.x,aim.y,Math.max(12,radius*TILE_W*.5*Math.SQRT2*scale),Math.max(6,radius*TILE_H*.5*Math.SQRT2*scale),0,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.shadowBlur=0;ctx.strokeStyle='rgba(243,230,255,.92)';ctx.lineWidth=1.1*scale;
      ctx.beginPath();ctx.moveTo(aim.x-8*scale,aim.y);ctx.lineTo(aim.x+8*scale,aim.y);ctx.moveTo(aim.x,aim.y-8*scale);ctx.lineTo(aim.x,aim.y+8*scale);ctx.stroke();
    }else if(skill.kind==='heal'){
      ctx.fillStyle='rgba(133,218,167,.13)';ctx.strokeStyle='rgba(164,239,190,.9)';ctx.lineWidth=1.7*scale;
      ctx.beginPath();ctx.ellipse(origin.x,origin.y,48*scale,24*scale,0,0,Math.PI*2);ctx.fill();ctx.stroke();
    }else if(skill.kind==='melee'){
      const direction=Aiming.direction({x:world.playerX,y:world.playerY},point,{x:world.facingWorldX||1,y:world.facingWorldY||0});
      const centerAngle=Math.atan2(direction.y,direction.x),reach=skill.cleave?.radius||skill.range||2.5;
      const half=Math.acos(clamp(skill.cleave?.arcCos??.2,-1,1));
      ctx.fillStyle='rgba(236,199,139,.15)';ctx.strokeStyle='rgba(244,213,160,.94)';ctx.lineWidth=1.5*scale;
      ctx.beginPath();ctx.moveTo(origin.x,origin.y);
      for(let i=0;i<=28;i++){
        const angle=centerAngle-half+(half*2*i/28);
        const edge=tileToScreen(world.playerX+Math.cos(angle)*reach,world.playerY+Math.sin(angle)*reach);
        if(i===0)ctx.lineTo(edge.x,edge.y);else ctx.lineTo(edge.x,edge.y);
      }
      ctx.closePath();ctx.fill();ctx.stroke();
      ctx.shadowBlur=0;ctx.setLineDash([5*scale,4*scale]);ctx.beginPath();ctx.moveTo(origin.x,origin.y);ctx.lineTo(aim.x,aim.y);ctx.stroke();ctx.setLineDash([]);
    }else{
      ctx.strokeStyle='rgba(213,199,255,.94)';ctx.lineWidth=2*scale;ctx.setLineDash([7*scale,5*scale]);
      ctx.beginPath();ctx.moveTo(origin.x,origin.y-22*scale);ctx.lineTo(aim.x,aim.y);ctx.stroke();ctx.setLineDash([]);ctx.shadowBlur=0;
      ctx.fillStyle='rgba(188,174,255,.12)';ctx.strokeStyle='rgba(230,221,255,.98)';ctx.lineWidth=1.6*scale;
      ctx.beginPath();ctx.ellipse(aim.x,aim.y,10*scale,5*scale,0,0,Math.PI*2);ctx.fill();ctx.stroke();
      const angle=Math.atan2(aim.y-(origin.y-22*scale),aim.x-origin.x),head=9*scale;
      ctx.beginPath();ctx.moveTo(aim.x,aim.y);ctx.lineTo(aim.x-head*Math.cos(angle-.55),aim.y-head*Math.sin(angle-.55));ctx.moveTo(aim.x,aim.y);ctx.lineTo(aim.x-head*Math.cos(angle+.55),aim.y-head*Math.sin(angle+.55));ctx.stroke();
    }
    ctx.restore();
  }
  function tibiaStatusColor(ratio) {
    if(ratio>.60)return '#08bd4b';
    if(ratio>.30)return '#e1cf28';
    if(ratio>.10)return '#e34235';
    return '#090d0e';
  }
  function heroDisplayName(hero) {
    const saved=String(hero?.name||'').trim();
    if(saved&&saved.toLowerCase()!=='viajante')return saved.slice(0,18);
    const entered=String(state.creationName||'').trim();
    return (entered.length>=2?entered:'Jogador').slice(0,18);
  }
  function capsulePath(ctx,x,y,w,h){
    const r=Math.min(w,h)*.5;
    ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.arc(x+w-r,y+r,r,-Math.PI/2,Math.PI/2);ctx.lineTo(x+r,y+h);ctx.arc(x+r,y+r,r,Math.PI/2,Math.PI*1.5);ctx.closePath();
  }
  function drawCapsuleStatusBar(ctx,x,y,w,h,ratio,color){
    ctx.save();capsulePath(ctx,x,y,w,h);ctx.fillStyle='rgba(3,8,10,.76)';ctx.fill();
    const amount=clamp(ratio,0,1);if(amount>0){ctx.save();capsulePath(ctx,x,y,w,h);ctx.clip();ctx.fillStyle=color;ctx.fillRect(x,y,w*amount,h);ctx.restore();}
    capsulePath(ctx,x,y,w,h);ctx.strokeStyle='rgba(239,233,218,.62)';ctx.lineWidth=Math.max(.45,h*.11);ctx.stroke();ctx.restore();
  }
  function drawHeroStatus() {
    const hero=state.hero;if(!hero)return;
    const ctx=world.ctx,p=tileToScreen(world.playerX,world.playerY),scale=world.cameraScale||1;
    const name=heroDisplayName(hero),top=p.y-85*scale;
    const hp=clamp(hero.hp/Math.max(1,hero.maxHp),0,1),mana=clamp(hero.energy/Math.max(1,hero.maxEnergy),0,1);
    const barWidth=Math.max(36,66*scale),barHeight=Math.max(3.2,5.1*scale),gap=Math.max(1.8,2.5*scale),barX=p.x-barWidth/2;
    ctx.save();ctx.textBaseline='middle';ctx.textAlign='center';
    // Nome e barras ovais compactas, proporcionais ao personagem, sem rótulos ou números.
    ctx.font=`700 ${Math.max(7.2,9.2*scale)}px Georgia,serif`;ctx.lineJoin='round';ctx.lineWidth=2.7;ctx.strokeStyle='rgba(0,0,0,.96)';ctx.shadowColor='rgba(0,0,0,.92)';ctx.shadowBlur=5;
    ctx.strokeText(name,p.x,top);ctx.fillStyle='#fff0d7';ctx.fillText(name,p.x,top);
    ctx.shadowBlur=0;
    drawCapsuleStatusBar(ctx,barX,top+8*scale,barWidth,barHeight,hp,tibiaStatusColor(hp));
    drawCapsuleStatusBar(ctx,barX,top+8*scale+barHeight+gap,barWidth,barHeight,mana,'#258dff');
    ctx.restore();
  }
  function drawMinimap() {
    const ctx=world.miniCtx;if(!ctx)return;
    const w=168,h=126,unit=4.5,mapW=MAP_W*unit,mapH=MAP_H*unit;
    ctx.clearRect(0,0,w,h);ctx.fillStyle='rgba(13,21,22,.94)';ctx.fillRect(0,0,w,h);
    ctx.save();ctx.translate(w*.5,h*.5);ctx.rotate(world.cameraRotation||0);ctx.translate(-mapW*.5,-mapH*.5);
    for(let y=0;y<MAP_H;y++)for(let x=0;x<MAP_W;x++){
      const t=terrainAt(x,y);ctx.fillStyle=t.c;ctx.fillRect(x*unit,y*unit,unit+.25,unit+.25);
    }
    for(const p of world.props){if(p.kind==='portal'){ctx.fillStyle=p.color||'#d1ad79';ctx.fillRect(p.x*unit-1.8,p.y*unit-1.8,4,4);}}
    for(const e of world.enemies){if(e.dead)continue;ctx.fillStyle=e.alert?'#ff8d61':'#c18e66';ctx.beginPath();ctx.arc(e.x*unit,e.y*unit,2.2,0,Math.PI*2);ctx.fill();}
    const px=world.playerX*unit,py=world.playerY*unit;
    ctx.fillStyle='#f3dfb5';ctx.beginPath();ctx.arc(px,py,3.2,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#fff0c9';ctx.lineWidth=1;ctx.stroke();
    const facing={x:world.facingWorldX||1,y:world.facingWorldY||1};
    const fl=Math.hypot(facing.x,facing.y)||1,fx=facing.x/fl,fy=facing.y/fl;
    ctx.strokeStyle='#fff0c9';ctx.lineWidth=1.6;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px+fx*8,py+fy*8);ctx.stroke();ctx.lineCap='butt';
    ctx.restore();
    ctx.strokeStyle='rgba(223,193,145,.34)';ctx.lineWidth=1;ctx.strokeRect(.5,.5,w-1,h-1);
  }

  function buildCollisionList() {
    return world.props.filter(p=>p.solid).map(p=>p.kind==='keep'?{rect:[9.35,2.5,18.65,9.1]}:{x:p.x+.5,y:p.y+.5,r:p.kind==='tree'?.48:p.kind==='pillar'?.28:.42});
  }
  function createCanStandPredicate() {
    const solids = buildCollisionList();
    return (x,y) => {
      if(x<.55||y<.55||x>MAP_W-.55||y>MAP_H-.55)return false;
      const t=terrainAt(Math.floor(x),Math.floor(y));if(t.walkable===false)return false;
      for(const o of solids){if(o.rect){if(x>o.rect[0]-.18&&x<o.rect[2]+.18&&y>o.rect[1]-.18&&y<o.rect[3]+.18)return false;}else if(dist(x,y,o.x,o.y)<o.r+.18)return false;}
      return true;
    };
  }
  function createHeroPathPredicate() {
    const staticWalkable = createCanStandPredicate();
    const enemies = world.enemies.filter(enemy => !enemy.dead && enemy.hp > 0).map(enemy => ({ x: enemy.x, y: enemy.y }));
    return (x,y) => staticWalkable(x,y) && !enemies.some(enemy => dist(x,y,enemy.x,enemy.y) < .47);
  }
  function canStand(x,y) {
    if(x<.55||y<.55||x>MAP_W-.55||y>MAP_H-.55)return false;
    const t=terrainAt(Math.floor(x),Math.floor(y));if(t.walkable===false)return false;
    for(const o of buildCollisionList()){if(o.rect){if(x>o.rect[0]-.18&&x<o.rect[2]+.18&&y>o.rect[1]-.18&&y<o.rect[3]+.18)return false;}else if(dist(x,y,o.x,o.y)<o.r+.18)return false;}
    return true;
  }
  function nearestInteraction() {
    let best=null,score=1.32;
    for(const t of world.targets){const d=dist(world.playerX,world.playerY,t.x,t.y);if(d<score){best={...t,d};score=d;}}
    return best;
  }
  function showWorldMessage(msg, duration=2400) {
    world.message=msg;world.messageUntil=performance.now()+duration;
    const el=$('#world-toast');if(el){el.textContent=msg;el.classList.add('visible');window.clearTimeout(world.toastTimer);world.toastTimer=window.setTimeout(()=>el.classList.remove('visible'),duration);}
  }
  function worldInteract() {
    const t=world.nearest||nearestInteraction();if(!t){showWorldMessage('NÃO HÁ NADA AO ALCANCE.');return;}
    if(t.kind==='region'){saveWorldPosition();openRegion(t.id);return;}
    if(t.kind==='biome'){saveWorldPosition();openBiome(t.id);return;}
    if(t.kind==='castle'){saveWorldPosition();state.view='castle';state.chosenBiome=null;renderApp();return;}
    if(t.kind==='back-region'){saveWorldPosition();state.view='region';state.chosenBiome=null;renderApp();return;}
    if(t.kind==='rest'){restTeam();showWorldMessage('VIGOR E FOCO RESTAURADOS.');return;}
    if(t.kind==='workshop'||t.kind==='shop'){enterWorldView('workshop');return;}
    if(t.kind==='archive'){enterWorldView('bestiary');return;}
    if(t.kind==='boss'){
      if((state.regionWins[state.chosenRegion]||0)<3){showWorldMessage(`SELO FECHADO · ${3-(state.regionWins[state.chosenRegion]||0)} VITÓRIAS RESTANTES.`);return;}
      if(state.defeatedBosses.includes(state.chosenRegion)){showWorldMessage('ESTE REGENTE JÁ FOI DERROTADO.');return;}
      startBoss(state.chosenRegion);return;
    }
    if(t.kind==='chest'){
      if(state.worldProgress.openedChests.includes(world.map.key)){showWorldMessage('O BAÚ ESTÁ VAZIO.');return;}
      state.worldProgress.openedChests.push(world.map.key);state.gold+=38;state.items.potions+=1;saveWorldPosition();
      const prop=world.props.find(p=>p.kind==='chest'||p.kind==='chestOpen');if(prop)prop.kind='chestOpen';
      const chestTarget=world.targets.find(target=>target.kind==='chest');if(chestTarget){chestTarget.label='Baú vazio';chestTarget.hint='VAZIO';}
      showWorldMessage('BAÚ ABERTO · +38 BRONZE · +1 POÇÃO.');playSound('potion');return;
    }
    if(t.kind==='enemy'){beginWorldEncounter(t.enemy);return;}
  }
  function getEnemyEngagementSlot(enemy) {
    if (!enemy?.packId) return { x: world.playerX, y: world.playerY };
    const size = Math.max(1, enemy.packSize || 5);
    const angle = (enemy.packPhase || 0) + (Math.max(0, enemy.packIndex || 0) / size) * Math.PI * 2;
    const radius = 1.52 + ((enemy.packIndex || 0) % 2) * .08;
    return { x: world.playerX + Math.cos(angle) * radius, y: world.playerY + Math.sin(angle) * radius };
  }
  function canEnemyStand(x, y, enemy) {
    if (!canStand(x, y)) return false;
    for (const other of world.enemies) {
      if (other === enemy || other.dead || other.hp <= 0) continue;
      if (dist(x, y, other.x, other.y) < .53) return false;
    }
    return dist(x, y, world.playerX, world.playerY) > .49;
  }
  function canHeroStand(x, y, dashing = false) {
    if (!canStand(x, y)) return false;
    if (dashing) return true;
    for (const enemy of world.enemies) {
      if (enemy.dead || enemy.hp <= 0) continue;
      if (dist(x, y, enemy.x, enemy.y) < .47) return false;
    }
    return true;
  }
  function alertEnemyPack(entity) {
    if (!entity?.packId) { entity.alert = true; entity.inCombat = true; return; }
    for (const mate of world.enemies) {
      if (mate.dead || mate.hp <= 0 || mate.packId !== entity.packId) continue;
      mate.alert = true; mate.inCombat = true; mate.aggroUntil = Math.max(mate.aggroUntil || 0, (world.time || performance.now()) + 18000);
      if (mate.speciesId === 'brotling' && mate.brotlingAI && ['idle', 'wander', 'return'].includes(mate.brotlingAI.state)) {
        setBrotlingState(mate, 'alert', .24 + (mate.packIndex % 3) * .08);
      }
    }
  }
  function applyMeleeCleave(primary, attack) {
    if (!primary || primary.dead) return;
    const dx = primary.x - world.playerX, dy = primary.y - world.playerY;
    const length = Math.hypot(dx, dy) || 1, fx = dx / length, fy = dy / length;
    const radius = attack.cleaveRadius || 2.65;
    const minDot = attack.cleaveArcCos ?? .2;
    const maxTargets = attack.maxTargets || 5;
    const victims = actionEnemies().map(enemy => {
      const vx = enemy.x - world.playerX, vy = enemy.y - world.playerY;
      const d = Math.hypot(vx, vy) || 1;
      return { enemy, d, dot: (vx / d) * fx + (vy / d) * fy };
    }).filter(v => v.d <= radius && (v.enemy.id === primary.id || v.dot >= minDot))
      .sort((a, b) => (a.enemy.id === primary.id ? -1 : b.enemy.id === primary.id ? 1 : a.d - b.d))
      .slice(0, maxTargets);
    victims.forEach((v, index) => applyActionDamage(v.enemy, (attack.mult || 1) * (index === 0 ? 1 : (attack.secondaryMultiplier ?? .72)), { ...(attack.damageOptions || { fracture: attack.fracture }), hitStopProfile: attack.hitStopProfile || attack.damageOptions?.hitStopProfile || 'melee' }));
  }
  function applyDirectionalMeleeCleave(attack) {
    const direction={x:attack.directionX??world.facingWorldX,y:attack.directionY??world.facingWorldY};
    const victims=Aiming.coneTargets({x:world.playerX,y:world.playerY},direction,actionEnemies(),{
      range:attack.cleaveRadius||2.65,minDot:attack.cleaveArcCos??.2,maxTargets:attack.maxTargets||5
    });
    victims.forEach((entry,index)=>applyActionDamage(entry.enemy,(attack.mult||1)*(index===0?1:(attack.secondaryMultiplier??.72)),{
      ...(attack.damageOptions||{fracture:attack.fracture}),hitStopProfile:attack.hitStopProfile||attack.damageOptions?.hitStopProfile||'melee'
    }));
  }
  function applyEnemyStun(enemy,duration) {
    if(!enemy||enemy.dead||enemy.hp<=0)return;
    const effectiveDuration=Math.max(.2,Number(duration)||1.8)*(enemy.isBoss ? .58 : 1);
    enemy.stunTime=Math.max(enemy.stunTime||0,effectiveDuration);
    enemy.moving=false;enemy.alert=true;enemy.aggroUntil=Math.max(enemy.aggroUntil||0,(world.time||performance.now())+effectiveDuration+3500);
    if(enemy.speciesId==='brotling'&&enemy.brotlingAI){setBrotlingState(enemy,'recover',.35);enemy.brotlingAI.timer=.35;}
    else if(enemy.attackState==='windup'||enemy.attackState==='lunge'){enemy.attackState='recover';enemy.attackTimer=.35;enemy.attackCooldown=Math.max(enemy.attackCooldown||0,effectiveDuration);}
    actionFloat('ATORDOADO',enemy.x,enemy.y,'#b9b3ff',1.05,{kind:'status',label:'STUN',fontSize:17,z:58,life:.95,offsetY:-54,rise:15,priority:2});
    actionBurst(enemy.x,enemy.y,'#aaa0ff',12,.9);
  }
  function actionEnemies() { return world.enemies.filter(e=>!e.dead&&e.hp>0); }
  function enemyById(id) { return world.enemies.find(e=>e.id===id&&!e.dead&&e.hp>0)||null; }
  function ensureActionTarget() {
    let target=enemyById(world.actionCombat.targetId);
    if(!target){target=actionEnemies().sort((a,b)=>dist(world.playerX,world.playerY,a.x,a.y)-dist(world.playerX,world.playerY,b.x,b.y))[0]||null;world.actionCombat.targetId=target?.id||null;}
    return target;
  }
  function selectNearestActionTarget() {
    const target=actionEnemies().sort((a,b)=>dist(world.playerX,world.playerY,a.x,a.y)-dist(world.playerX,world.playerY,b.x,b.y))[0]||null;
    world.actionCombat.targetId=target?.id||null;
    if(target){world.actionCombat.active=true;target.alert=true;world.actionCombat.lastEngage=world.time;updateActionHUD();}
    return target;
  }
  function cycleActionTarget() {
    const all=actionEnemies().sort((a,b)=>dist(world.playerX,world.playerY,a.x,a.y)-dist(world.playerX,world.playerY,b.x,b.y));
    const visible=all.filter(e=>dist(world.playerX,world.playerY,e.x,e.y)<13.5);
    const targets=visible.length?visible:all;
    if(!targets.length){world.actionCombat.targetId=null;updateActionHUD();showWorldMessage('NENHUM INIMIGO NO MAPA.');return;}
    const index=targets.findIndex(e=>e.id===world.actionCombat.targetId);
    const next=targets[(index+1+targets.length)%targets.length];
    world.actionCombat.targetId=next.id;world.actionCombat.active=true;world.actionCombat.lastEngage=world.time;
    world.actionCombat.autoApproach=null;world.actionCombat.approachPath=null;world.actionCombat.pathTargetId=null;
    turnHeroToward(next);updateActionHUD();playSound('tap');
  }
  function turnHeroToward(target) {
    if(!target)return;const dx=target.x-world.playerX,dy=target.y-world.playerY,len=Math.hypot(dx,dy)||1;
    world.facingWorldX=dx/len;world.facingWorldY=dy/len;
    const screen=worldVectorToScreen(dx,dy);world.targetFacingAngle=Math.atan2(screen.y,screen.x);
  }
  function actionFloatRect(f) {
    const p=tileToScreen(f.x,f.y,f.z||42),s=world.cameraScale||1;
    const size=Math.max(14,(f.fontSize||22)*s),mainW=Math.max(size*1.25,String(f.text||'').length*size*.62);
    const labelW=f.label?String(f.label).length*Math.max(6.2,7.1*s):0;
    const w=Math.max(mainW,labelW)+12*s,h=size+(f.label?15*s:0)+8*s;
    const age=1-clamp(f.life/(f.max||1),0,1);
    const cx=p.x+(f.offsetX||0)+(f.layoutOffsetX||0)+(f.driftX||0)*age*22;
    const cy=p.y+(f.offsetY||0)+(f.layoutOffsetY||0)+(f.driftY||0)*age*9;
    return {l:cx-w/2,r:cx+w/2,t:cy-h/2,b:cy+h/2};
  }
  function placeActionFloat(f,list) {
    // Coloca cada texto em espaço de tela, evitando colisões entre números de
    // monstros próximos na projeção isométrica.
    const candidates=[[0,0],[0,-38],[-42,-22],[42,-22],[-82,-40],[82,-40],[0,-78],[-42,-76],[42,-76],[-122,-54],[122,-54],[-82,-100],[82,-100],[0,-126],[-122,-112],[122,-112],[0,38],[-52,28],[52,28],[-164,-78],[164,-78],[0,-174]];
    const occupied=list.filter(q=>!q.particle&&!q.suppressed&&q.life>.18);
    let best=[0,0],bestCost=Infinity;
    for(const [dx,dy] of candidates){
      f.layoutOffsetX=dx;f.layoutOffsetY=dy;const a=actionFloatRect(f);let cost=0;
      for(const q of occupied){const b=actionFloatRect(q),ox=Math.min(a.r,b.r)-Math.max(a.l,b.l)+7,oy=Math.min(a.b,b.b)-Math.max(a.t,b.t)+5;if(ox>0&&oy>0)cost+=ox*oy+900;}
      if(cost<bestCost){bestCost=cost;best=[dx,dy];}if(cost===0)break;
    }
    f.layoutOffsetX=best[0];f.layoutOffsetY=best[1];
    // Sobrecarga extrema: omitir texto comum sobreposto é melhor que poluir a tela.
    f.suppressed=bestCost>2200&&['damage','reward','gold'].includes(f.kind)&&Number(f.priority||0)<=2;
  }
  function queueActionRewards(x,y,xp,gold) {
    const c=world.actionCombat,now=world.time||performance.now();let b=c.rewardBucket;
    if(!b||now-b.startedAt>340){if(b)flushActionRewards(true);b=c.rewardBucket={xp:0,gold:0,x,y,count:0,startedAt:now,flushAt:now+240};}
    const n=b.count+1;b.x+=(x-b.x)/n;b.y+=(y-b.y)/n;b.count=n;b.xp+=xp;b.gold+=gold;b.flushAt=now+210;
  }
  function flushActionRewards(force=false) {
    const c=world.actionCombat,b=c.rewardBucket;if(!b)return;
    if(!force&&(world.time||performance.now())<b.flushAt)return;c.rewardBucket=null;
    const x=world.playerX+(b.x-world.playerX)*.42,y=world.playerY+(b.y-world.playerY)*.42;
    actionFloat(`+${formatCombatValue(b.xp)} XP`,x,y,'#bce9bd',1.2,{kind:'reward',label:b.count>1?`${b.count} ABATES`:'EXPERIÊNCIA',fontSize:21,z:60,life:1.72,offsetX:-56,offsetY:-58,driftX:-7,rise:34,priority:3});
    actionFloat(`+${formatCombatValue(b.gold)} ◈`,x,y,'#f1cc87',1.08,{kind:'gold',label:'BRONZE',fontSize:19,z:56,life:1.62,offsetX:58,offsetY:-26,driftX:8,rise:29,priority:2});
  }
  function queueActionLevelUp(level,count=1) {
    const c=world.actionCombat,now=world.time||performance.now();let b=c.levelBucket;
    if(!b||now-b.startedAt>760)b=c.levelBucket={level,count:0,startedAt:now,flushAt:now+360};
    b.level=level;b.count+=count;b.flushAt=now+360;showCombatCallout('PROGRESSÃO',`NÍVEL ${level}`,'level-callout');
  }
  function flushActionLevelUp(force=false) {
    const c=world.actionCombat,b=c.levelBucket;if(!b)return;
    if(!force&&(world.time||performance.now())<b.flushAt)return;c.levelBucket=null;
    actionFloat(`NÍVEL ${b.level}`,world.playerX,world.playerY,'#ffe49a',1.5,{kind:'level',label:b.count>1?`+${b.count} NÍVEIS`:'NOVO NÍVEL',fontSize:30,z:68,life:2,offsetY:-100,rise:42,priority:5});
    actionBurst(world.playerX,world.playerY,'#ffe49a',34,1.9);playSound('evolve');
  }
  function actionFloat(text,x,y,color='#f0dfbd',scale=1,meta={}) {
    const list=world.actionCombat.floaters,textCount=list.reduce((n,f)=>n+(!f.particle?1:0),0);
    if(textCount>=112){const i=list.findIndex(f=>!f.particle&&!['critical','finish','level'].includes(f.kind));if(i>=0)list.splice(i,1);else if(textCount>=132)return;}
    if(list.length>300){const i=list.findIndex(f=>f.particle);list.splice(i>=0?i:0,1);}
    const serial=(world.actionCombat.floatSerial=(world.actionCombat.floatSerial||0)+1),kind=meta.kind||'text';
    const life=meta.life||((kind==='reward'||kind==='level')?1.5:1.18);
    const f={text:String(text),x,y,z:meta.z??42,life,max:life,color,scale,kind,label:meta.label||'',fontSize:meta.fontSize||22,
      offsetX:meta.offsetX??0,offsetY:meta.offsetY??0,layoutOffsetX:0,layoutOffsetY:0,
      driftX:meta.driftX??((serial%2?1:-1)*(2.5+Math.random()*3.5)),driftY:meta.driftY??-3.4,
      rise:meta.rise??(kind==='critical'||kind==='finish'?38:29),rotation:meta.rotation??((Math.random()-.5)*.035),
      glow:meta.glow||color,priority:meta.priority||0,suppressed:false};
    placeActionFloat(f,list);list.push(f);
  }
  function actionBurst(x,y,color='#e8c58c',count=12,power=1) {
    const particleCount=world.actionCombat.floaters.reduce((n,f)=>n+(f.particle?1:0),0);
    count=Math.min(count,Math.max(0,250-particleCount));
    for(let i=0;i<count;i++){const a=Math.PI*2*i/Math.max(1,count)+(Math.random()-.5)*.24,sp=(1.1+Math.random()*2.4)*power;world.actionCombat.floaters.push({particle:true,x,y,z:18+Math.random()*18,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,vz:(Math.random()-.5)*1.8,life:.38+Math.random()*.25,max:.62,color,size:1.5+Math.random()*2.8});}
  }
  function showCombatCallout(kicker,title,variant='') {
    const node=$('#world-combat-callout');if(!node)return;
    const top=$('#world-combat-callout-kicker'),main=$('#world-combat-callout-title');
    if(top)top.textContent=kicker;if(main)main.textContent=title;
    node.className=`world-combat-callout ${variant}`;node.hidden=false;
    node.classList.remove('is-visible');void node.offsetWidth;node.classList.add('is-visible');
    window.clearTimeout(world.combatCalloutTimer);
    world.combatCalloutTimer=window.setTimeout(()=>{node.classList.remove('is-visible');window.setTimeout(()=>{if(node.isConnected)node.hidden=true;},220);},1450);
  }
  function formatCombatValue(value) {
    return Math.max(0,Math.round(value)).toLocaleString('pt-BR');
  }
  function applyActionStatus(target, id, options = {}) {
    if (!target || target.dead || target.hp <= 0) return null;
    const magnitude = id === 'fracture' && target.isBoss ? .24 : options.magnitude;
    const result = StatusEffects.apply(target, id, { ...options, magnitude });
    if (!result.applied) return result;
    target.actionStatusFlash = .72;
    const status = result.status;
    if (id === 'burn') {
      const stackLabel = status.stacks > 1 ? `QUEIMADURA ×${status.stacks}` : 'QUEIMADURA';
      actionFloat(status.stacks > 1 ? `×${status.stacks}` : 'EM CHAMAS', target.x, target.y, '#ffad62', 1.02, {
        kind: 'status', label: stackLabel, fontSize: status.stacks > 1 ? 23 : 18,
        z: 58, life: .98, offsetY: -49, rise: 22, priority: 2
      });
      actionBurst(target.x, target.y, '#ff9853', result.stacked ? 7 : 11, .85);
    } else if (id === 'fracture') {
      const reduction = Math.round(status.magnitude * 100);
      actionFloat(`DEFESA −${reduction}%`, target.x, target.y, '#d9c08e', .96, {
        kind: 'status', label: 'ARMADURA PARTIDA', fontSize: 17,
        z: 57, life: 1.05, offsetY: -47, rise: 21, priority: 2
      });
      actionBurst(target.x, target.y, '#d9c08e', 9, .9);
    }
    return result;
  }

  function updateEnemyActionStatuses(enemy, step) {
    if (!enemy || enemy.dead || enemy.hp <= 0) return;
    enemy.actionStatusFlash = Math.max(0, (enemy.actionStatusFlash || 0) - step);
    const update = StatusEffects.update(enemy, step);
    if (!update.ticks.length || !state.hero) return;

    for (const tick of update.ticks) {
      if (enemy.dead || enemy.hp <= 0) break;
      if (tick.id !== 'burn') continue;
      // Dano periódico escala com o personagem, e não com a frequência de frames.
      // Chefes recebem dano reduzido para que queimadura seja útil sem trivializar fases.
      const base = state.hero.atk * .14 + (enemy.maxHp || enemy.hp || 1) * .007;
      const bossResistance = enemy.isBoss ? .62 : 1;
      const damage = Math.max(1, Math.round(base * tick.stacks * bossResistance));
      const before = enemy.hp;
      enemy.hp = Math.max(0, enemy.hp - damage);
      const killed = enemy.hp <= 0;
      enemy.hitFlash = Math.max(enemy.hitFlash || 0, .22);
      enemy.flashColor = '#ff9b50';
      EnemyReactions.apply(enemy,{damage:Math.min(before,damage),maxHp:enemy.maxHp,dot:true,sourceX:enemy.x,sourceY:enemy.y});

      const combat = world.actionCombat;
      combat.damageTotal = (combat.damageTotal || 0) + Math.min(before, damage);
      combat.lastDamageAt = world.time || performance.now();
      combat.damageRecent ||= [];
      combat.damageRecent.push({ amount: Math.min(before, damage), at: combat.lastDamageAt });
      if (combat.damageRecent.length > 180) combat.damageRecent.splice(0, combat.damageRecent.length - 180);

      actionFloat(`${formatCombatValue(Math.min(before, damage))}`, enemy.x, enemy.y, '#ffad62', killed ? 1.2 : .92, {
        kind: killed ? 'finish' : 'statusDamage', label: killed ? 'QUEIMADURA FATAL' : (tick.tick === 1 ? 'QUEIMADURA' : ''),
        fontSize: killed ? 29 : 19, z: killed ? 55 : 43, life: killed ? 1.2 : .88,
        offsetY: -25, rise: killed ? 31 : 20, priority: killed ? 3 : 1
      });
      actionBurst(enemy.x, enemy.y, '#ff9853', killed ? 15 : 5, killed ? 1.25 : .7);
      if (killed) {
        defeatActionEnemy(enemy, { statusKill: true, burn: true });
        break;
      }
    }
  }

  function drawEnemyStatusMarks(enemy) {
    if (!enemy || enemy.dead) return;
    const statuses = StatusEffects.normalize(enemy);
    let burning = false, fractured = false;
    for (const status of statuses) { if (status.id === 'burn') burning = true; else if (status.id === 'fracture') fractured = true; }
    const stunned=(enemy.stunTime||0)>0;
    if (!burning && !fractured && !stunned) return;
    const ctx = world.ctx;
    const p = tileToScreen(enemy.x, enemy.y);
    const scale = (world.cameraScale || 1) * (enemy.isBoss ? 1.5 : 1);
    const y = p.y - (enemy.speciesId === 'brotling' ? 67 : 54) * scale;
    const time = (world.time || 0) * .001;
    ctx.save();
    ctx.translate(p.x, y);
    ctx.scale(scale, scale);

    if(stunned){
      const pulse=.8+Math.sin(world.time*.02)*.18;ctx.save();ctx.strokeStyle='#bdb7ff';ctx.fillStyle='rgba(173,164,255,.14)';ctx.shadowColor='#a99cff';ctx.shadowBlur=10;ctx.lineWidth=1.4;
      ctx.beginPath();ctx.arc(0,-10,11*pulse,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.shadowBlur=0;
      for(let i=0;i<3;i++){const a=-Math.PI*.85+i*Math.PI*.85;const x=Math.cos(a)*16,y0=-10+Math.sin(a)*8;ctx.beginPath();ctx.arc(x,y0,2.1,0,Math.PI*2);ctx.fillStyle='#e8e2ff';ctx.fill();}
      ctx.restore();
    }
    if (burning) {
      const pulse = .82 + Math.sin(time * 13 + (enemy.phase || 0)) * .16;
      ctx.save();
      ctx.shadowColor = '#ff8b45'; ctx.shadowBlur = 9;
      ctx.fillStyle = '#e56e35'; ctx.strokeStyle = '#ffd18a'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(-8, 5); ctx.bezierCurveTo(-13, -1, -5, -5, -4, -12 * pulse);
      ctx.bezierCurveTo(3, -7, 2, -3, 2, 1); ctx.bezierCurveTo(8, -3, 11, 2, 7, 7);
      ctx.quadraticCurveTo(0, 11, -8, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0; ctx.fillStyle = '#fff0bd';
      ctx.beginPath(); ctx.moveTo(-3, 5); ctx.quadraticCurveTo(-5, 0, 0, -5); ctx.quadraticCurveTo(4, 1, 2, 5); ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    if (fractured) {
      ctx.save(); ctx.translate(15, 0);
      ctx.shadowColor = '#d5bd8a'; ctx.shadowBlur = 6;
      ctx.fillStyle = '#566069'; ctx.strokeStyle = '#e2c995'; ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(8, -6); ctx.lineTo(7, 3); ctx.lineTo(0, 10); ctx.lineTo(-7, 3); ctx.lineTo(-8, -6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0; ctx.strokeStyle = '#fff0c5'; ctx.lineWidth = 1.35;
      ctx.beginPath(); ctx.moveTo(1, -7); ctx.lineTo(-2, -1); ctx.lineTo(2, 1); ctx.lineTo(-2, 7); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function requestActionHitStop(meta={}) {
    const combat=world.actionCombat;
    const result=HitStop.request(combat,meta);
    if(result.requested>0)HitStop.beginClockFreeze(combat,world,performance.now(),WorldPersistence);
    return result;
  }

  function applyActionDamage(target,mult=1,options={}) {
    if(!target||target.dead||target.hp<=0)return 0;
    const hero=state.hero;
    const fracture=StatusEffects.get(target,'fracture');
    const effectiveDefense=Math.max(0,(target.def||0)*(1-(fracture?.magnitude||0)));
    const armorMitigation = SkillCatalog.armorMitigation(options.pierce);
    let raw=(hero.atk*mult+hero.level*1.65-effectiveDefense*armorMitigation);
    raw=Math.max(2,raw)*(0.92+Math.random()*.16);
    const crit=options.guaranteedCrit||Math.random()<(Number(hero.critChance)||.085);
    if(crit)raw*=1.72;
    const beforeHp=target.hp,damage=Math.max(2,Math.round(raw));target.hp=Math.max(0,target.hp-damage);
    const killed=target.hp<=0,oneShot=killed&&beforeHp>=target.maxHp*.92;
    const reactionResult=EnemyReactions.apply(target,{damage,maxHp:target.maxHp,critical:crit,heavy:Boolean(options.heavy)||mult>=1.72||damage>=target.maxHp*.28,boss:Boolean(target.isBoss),sourceX:world.playerX,sourceY:world.playerY});
    if(reactionResult.interrupt&&!killed){
      if(target.speciesId==='brotling'&&target.brotlingAI){setBrotlingState(target,'recover',.3);target.brotlingAI.timer=Math.max(target.brotlingAI.timer||0,.3);}
      else if(target.attackState==='windup'){target.attackState='recover';target.attackTimer=Math.max(.3,target.attackTimer||0);target.attackCooldown=Math.max(target.attackCooldown||0,.65);}
    }
    requestActionHitStop({profile:options.hitStopProfile||(options.magic?'magic':'melee'),critical:crit,killed,oneShot,heavy:Boolean(options.heavy)||mult>=1.72||damage>=target.maxHp*.28,boss:Boolean(target.isBoss)});
    target.hitFlash=crit?.48:killed?.56:.31;target.alert=true;target.lastHitAt=world.time;beginWorldEncounter(target);
    // A reação física central substitui o antigo estado visual 'hit' do Brotling.
    if(target.hp>0&&options.fracture)applyActionStatus(target,'fracture');
    if(target.hp>0&&options.burn)applyActionStatus(target,'burn');
    if(target.hp>0&&Array.isArray(options.effects))for(const effect of options.effects){if(target.hp<=0)break;const chance=Math.max(0,Math.min(1,Number(effect.chance??1)));if(Math.random()<chance)applyActionStatus(target,effect.id,effect.options||{});}

    const combat=world.actionCombat;combat.damageTotal=(combat.damageTotal||0)+damage;combat.lastDamageAt=world.time||performance.now();
    combat.damageRecent ||= [];combat.damageRecent.push({amount:damage,at:combat.lastDamageAt});
    if(combat.damageRecent.length>180)combat.damageRecent.splice(0,combat.damageRecent.length-180);
    const damageColor=crit?'#ffe39a':options.magic?'#d3c8ff':hero.classId==='archer-healer'?'#d4efb8':'#f4dfbd';
    const floatKind=killed?'finish':crit?'critical':'damage';
    // O abate instantâneo já ganha um anúncio cinematográfico no HUD. Evitamos
    // repetir a mesma frase sobre a criatura e disputar espaço com o dano.
    const floatLabel=killed?(oneShot?'FINAL':'FINALIZAÇÃO'):crit?'CRÍTICO':'';
    actionFloat(`${formatCombatValue(damage)}`,target.x,target.y,damageColor,killed?1.55:crit?1.38:1.12,{
      kind:floatKind,label:floatLabel,fontSize:killed?39:crit?34:25,
      z:killed?54:crit?49:44,life:killed?1.48:crit?1.34:1.13,
      offsetX:(Math.random()-.5)*18,driftX:(Math.random()-.5)*13,
      rise:killed?39:crit?34:26,glow:damageColor,priority:killed?3:crit?2:1
    });
    actionBurst(target.x,target.y,options.magic?'#b7a8ff':crit?'#ffe18a':killed?'#f3c778':'#d4c29b',killed?22:crit?17:9,killed?1.7:crit?1.4:1);
    target.flashColor=options.magic?'#b9a9ff':crit?'#ffe18a':'#f4e2c4';
    if(crit||damage>=target.maxHp*.24||killed){combat.shakeTime=Math.max(combat.shakeTime||0,killed?.23:crit?.19:.12);combat.shakeStrength=Math.max(combat.shakeStrength||0,killed?5.4:crit?4.2:2.1);}
    if(killed)defeatActionEnemy(target,{oneShot,critical:crit});
    updateActionHUD();
    return damage;
  }
  function defeatActionEnemy(enemy,finishMeta={}) {
    if(enemy.dead)return;
    const speciesType=getSpecies(enemy.speciesId)?.type||'';
    const deathStyle=enemy.speciesId==='brotling'||speciesType==='Natureza'?'nature':(speciesType==='Metal'||speciesType==='Terra'?'metal':(speciesType==='Luz'||speciesType==='Sombra'?'spectral':(speciesType==='Água'?'aquatic':'default')));
    EnemyReactions.beginDeath(enemy,{style:deathStyle});enemy.moving=false;enemy.alert=false;StatusEffects.clear(enemy);
    ensureWorldState();state.exploration.defeated[world.map.key] ||= {};
    state.exploration.defeated[world.map.key][enemy.id]=Date.now()+(enemy.isBoss?180000:60000);
    const hero=state.hero,xp=enemy.isBoss?90:14+enemy.level*5,gold=enemy.isBoss?120:8+enemy.level*3;
    const gain=levelUp(hero,xp);state.gold+=gold;state.wins++;
    if(!enemy.isBoss)state.regionWins[state.chosenRegion]=(state.regionWins[state.chosenRegion]||0)+1;
    else {if(!state.defeatedBosses.includes(state.chosenRegion))state.defeatedBosses.push(state.chosenRegion);state.regionWins[state.chosenRegion]=Math.max(3,state.regionWins[state.chosenRegion]||0);hero.hp=hero.maxHp;hero.energy=hero.maxEnergy;}
    queueActionRewards(enemy.x,enemy.y,xp,gold);
    if(gain.levels)queueActionLevelUp(hero.level,gain.levels);
    else playSound('finisher');
    journal(`${enemy.isBoss?(REGION_BOSSES[state.chosenRegion]?.name||'Regente'):getSpecies(enemy.speciesId).name} derrotado. +${xp} XP.`,'✦');
    if(enemy.isBoss)showWorldMessage(`REGENTE DERROTADO · +${xp} XP · +${gold} BRONZE`,3600);
    const combat=world.actionCombat;combat.combo++;combat.comboTime=3.15;
    const chainText={2:['SEQUÊNCIA','DUPLA ELIMINAÇÃO'],3:['SEQUÊNCIA','TRIPLA ELIMINAÇÃO'],5:['MASSACRE','5 ELIMINAÇÕES'],8:['ANIQUILAÇÃO','8 ELIMINAÇÕES'],12:['LENDA','12 ELIMINAÇÕES']};
    if(chainText[combat.combo]){const [kicker,title]=chainText[combat.combo];showCombatCallout(kicker,title,combat.combo>=8?'massacre-callout':'');playSound(combat.combo>=5?'critical':'hit');}
    if(finishMeta.oneShot&&!gain.levels)showCombatCallout('GOLPE PERFEITO','ABATE INSTANTÂNEO','finisher-callout');
    if(world.actionCombat.targetId===enemy.id)world.actionCombat.targetId=null;
    saveWorldPosition();updateActionHUD();
  }
  function damageHeroFromEnemy(enemy) {
    const hero=state.hero,action=world.actionCombat;if(!hero||hero.hp<=0||enemy.dead)return;
    if(action.dodgeTime>0){actionFloat('0',world.playerX,world.playerY,'#bcebf3',1.18,{kind:'avoid',label:'ESQUIVA PERFEITA',fontSize:23,z:58,life:1.05});actionBurst(world.playerX,world.playerY,'#a9d8e2',12,.9);playSound('tap');return;}
    interruptWorldConsumable('damage');
    let incoming=Math.max(2,Math.round((enemy.atk*.72-hero.def*.24)*(0.92+Math.random()*.16)));
    if(hero.damageReduction>0)incoming=Math.max(1,Math.round(incoming*(1-hero.damageReduction)));
    const guarded=action.guardTime>0;if(guarded)incoming=Math.max(1,Math.round(incoming*(1-(action.guardReduction??.52))));
    let manaDamage=0,hpDamage=incoming;
    if(action.tankWardActive&&hero.classId==='magic-tanker'){
      manaDamage=Math.min(Math.max(0,hero.energy),hpDamage);
      hero.energy=Math.max(0,hero.energy-manaDamage);hpDamage-=manaDamage;
      actionFloat(`-${formatCombatValue(manaDamage)}`,world.playerX,world.playerY,'#bdb5ff',1.12,{kind:'received',label:'ÉGIDE · MANA',fontSize:24,z:65,life:1.12,offsetX:20,offsetY:-58,rise:29,priority:3});
      if(hero.energy<=.001){action.tankWardActive=false;showWorldMessage('MANA ESGOTADA · ÉGIDE DESATIVADA.',1350);}
    }
    requestActionHitStop({profile:enemy.isBoss?'heavy':'incoming',heavy:Boolean(enemy.isBoss)||incoming>=hero.maxHp*.1});
    if(hpDamage>0)hero.hp=Math.max(0,hero.hp-hpDamage);
    action.hitFlash=hpDamage>0?.32:.12;
    const hitLabelNow=world.time||performance.now();
    const showHitLabel=guarded||(hitLabelNow-(action.lastHitLabelAt||0)>720);
    if(showHitLabel)action.lastHitLabelAt=hitLabelNow;
    if(hpDamage>0)actionFloat(`-${formatCombatValue(hpDamage)}`,world.playerX,world.playerY,'#ff9a82',1.2,{kind:'received',label:showHitLabel?(guarded?'MITIGADO':'DANO RECEBIDO'):'',fontSize:28,z:62,life:1.3,offsetX:((action.receivedFloatSerial=(action.receivedFloatSerial||0)+1)%2?1:-1)*26,offsetY:-32,rise:34,priority:3});
    if(guarded&&hpDamage>0)actionFloat('BLOQUEIO',world.playerX,world.playerY,'#e4d19e',.95,{kind:'text',fontSize:16,z:74,life:.95,offsetX:-62,offsetY:-67,priority:2});
    action.shakeTime=Math.max(action.shakeTime||0,.16);action.shakeStrength=Math.max(action.shakeStrength||0,2.7);
    actionBurst(world.playerX,world.playerY,action.tankWardActive?'#9c9eff':'#e87969',11,1.15);
    playSound('hit');
    if(hero.hp<=0){action.defeatTimer=1.05;action.active=false;action.autoApproach=null;showWorldMessage('VOCÊ FOI DERROTADO',3000);}
    saveWorldPosition();updateActionHUD();
  }
  function attackAnimBodyDrive(pose) { return (pose.bodyForward||0) + (pose.bodyLift||0)*.12; }
  function createPlayerAttackAnimation(kind,meta={}) {
    const classId=state.hero?.classId||'magic-tanker';
    const facingAngle=Number.isFinite(world.targetFacingAngle)?world.targetFacingAngle:world.facingAngle;
    return AttackAnimations.create(classId,kind,{facingAngle,movementIndependent:true,...meta});
  }
  function beginActionProjectile(target,kind,mult,options={}) {
    if(!target)return;
    const hitStopProfile=options.hitStopProfile||(kind==='arrow'?'ranged':'magic');
    const animKind=kind==='arrow'?'ranged':kind==='orb'?'cast':'basic';
    const projectileOptions={...options};delete projectileOptions.animationProfile;
    const aimedPoint={x:Number.isFinite(Number(target.x))?Number(target.x):world.playerX,y:Number.isFinite(Number(target.y))?Number(target.y):world.playerY};
    const direction=Aiming.direction({x:world.playerX,y:world.playerY},aimedPoint,{x:world.facingWorldX||1,y:world.facingWorldY||0});
    const targetId=target.id==null?null:target.id;
    const animation=createPlayerAttackAnimation(animKind,{profileId:options.animationProfile||undefined,targetId,projectileSpawned:false,
      pendingProjectile:{targetId,targetX:aimedPoint.x,targetY:aimedPoint.y,directionX:direction.x,directionY:direction.y,range:options.range||12,kind,mult,options:{...projectileOptions,hitStopProfile},speed:options.speed||15}});
    world.actionCombat.attackAnim=animation;
    playSound('tap');
  }
  function stopHeroMovementForAction(){
    world.moveOrder=null;world.autoMoveVector=null;world.pendingInteraction=null;world.moveMarker=null;
    world.rightMouseHeld=false;world.pointerId=null;world.dash=0;world.dashCooldown=0;world.moving=false;
    const combat=world.actionCombat;combat.autoApproach=null;combat.approachPath=null;combat.pathTargetId=null;combat.attackHeld=false;
  }
  function executeBasicAction(target) {
    const hero=state.hero,combat=world.actionCombat;if(!hero||hero.hp<=0||!target||combat.consumableUse||combat.tankWardActive)return;
    const classId=hero.classId,basic=SkillCatalog.basicForClass(classId);
    if(combat.basicCooldown>0)return;
    stopHeroMovementForAction();combat.aimingBasic=false;combat.aimingSkillSlot=null;combat.pendingSkillSlot=null;world.aimPreviewPoint=null;
    if(target.id!=null)combat.targetId=target.id;
    combat.basicCooldown=basic.cooldown;combat.active=true;combat.lastEngage=world.time;
    turnHeroToward(target);
    const direction=Aiming.direction({x:world.playerX,y:world.playerY},target,{x:world.facingWorldX||1,y:world.facingWorldY||0});
    if(basic.kind==='melee'){
      combat.chainTime=Math.max(0,(combat.chainTime||0)-.01);combat.basicChain=combat.chainTime>0?((combat.basicChain||0)+1)%basic.chainMultipliers.length:0;combat.chainTime=1.55;
      const chain=combat.basicChain,chainMult=basic.chainMultipliers[chain],cleave=basic.cleave;
      combat.attackAnim=createPlayerAttackAnimation('slash',{profileId:basic.animationProfile||undefined,targetId:target.id??null,directionalMelee:true,directionX:direction.x,directionY:direction.y,applied:false,mult:chainMult,chain,hitStopProfile:'melee',weaponFamily:'melee',cleaveRadius:cleave.radius,cleaveArcCos:cleave.arcCos,maxTargets:cleave.maxTargets,secondaryMultiplier:cleave.secondaryMultiplier});
    }else{
      beginActionProjectile(target,basic.projectile,basic.mult,{speed:basic.speed,range:basic.range,magic:basic.magic,animationProfile:basic.animationProfile});
    }
    updateActionHUD();
  }
  function actionBasicAttack() {
    if(!state.hero||state.hero.hp<=0||!activeWorldView())return;
    const combat=world.actionCombat,basic=SkillCatalog.basicForClass(state.hero.classId);
    if(combat.tankWardActive){showWorldMessage('DESATIVE A ÉGIDE DE MANA PARA ATACAR.',950);return;}
    if(combat.basicCooldown>0){showWorldMessage(`ATAQUE BÁSICO EM RECARGA · ${combat.basicCooldown.toFixed(1)}s`,800);return;}
    if(combat.aimingBasic){combat.aimingBasic=false;world.aimPreviewPoint=null;updateActionHUD();return;}
    combat.aimingSkillSlot=null;combat.pendingSkillSlot=null;combat.aimingBasic=true;
    const reach=basic.kind==='melee'?(basic.cleave?.radius||basic.range):basic.range;
    const aim=getMouseAimPoint(reach);world.aimPreviewPoint={x:aim.x,y:aim.y};
    showWorldMessage('ATAQUE BÁSICO PREPARADO · CLIQUE ESQUERDO PARA EXECUTAR.',1700);
    updateActionHUD();
  }
  function toggleTankWard() {
    const hero=state.hero,combat=world.actionCombat;
    if(!hero||hero.classId!=='magic-tanker'||hero.hp<=0)return;
    if(!combat.tankWardActive&&hero.energy<=0){showWorldMessage('FOCO INSUFICIENTE PARA ATIVAR A ÉGIDE.',1100);return;}
    combat.tankWardActive=!combat.tankWardActive;
    if(combat.tankWardActive){
      world.moveOrder=null;world.autoMoveVector=null;world.pendingInteraction=null;world.moveMarker=null;world.rightMouseHeld=false;world.dash=0;
      combat.autoApproach=null;combat.approachPath=null;combat.pathTargetId=null;combat.aimingSkillSlot=null;combat.pendingSkillSlot=null;combat.aimingBasic=false;world.aimPreviewPoint=null;
      stopHeroMovementForAction();
      showWorldMessage('ÉGIDE DE MANA ATIVA · MOVIMENTAÇÃO BLOQUEADA.',1450);actionBurst(world.playerX,world.playerY,'#9eaeff',20,1.25);
    }else showWorldMessage('ÉGIDE DE MANA DESATIVADA.',1000);
    updateActionHUD();playSound('evolve');
  }
  function findArcaneLandingPoint(point) {
    const base={x:clamp(Number(point?.x)||world.playerX,.65,MAP_W-.65),y:clamp(Number(point?.y)||world.playerY,.65,MAP_H-.65)};
    // A aterrissagem só precisa respeitar terreno e obstáculos fixos. Inimigos
    // não bloqueiam o salto: o Campo de Estase foi feito para atingir hordas.
    if(canStand(base.x,base.y))return base;
    for(let ring=1;ring<=14;ring++){
      const radius=ring*.18;
      for(let i=0;i<32;i++){
        const angle=i*Math.PI/16;
        const candidate={x:clamp(base.x+Math.cos(angle)*radius,.65,MAP_W-.65),y:clamp(base.y+Math.sin(angle)*radius,.65,MAP_H-.65)};
        if(canStand(candidate.x,candidate.y))return candidate;
      }
    }
    return null;
  }
  function beginArcaneLeap(point,duration=.46,pendingNova=null) {
    const landing=findArcaneLandingPoint(point);if(!landing)return null;
    const distance=dist(world.playerX,world.playerY,landing.x,landing.y);
    world.arcaneLeap={fromX:world.playerX,fromY:world.playerY,toX:landing.x,toY:landing.y,elapsed:0,duration:clamp(duration,.24,.72),distance,pendingNova};
    world.playerJumpHeight=0;
    turnHeroToward(landing);
    return landing;
  }
  function updateArcaneLeap(step) {
    const leap=world.arcaneLeap;if(!leap)return false;
    leap.elapsed=Math.min(leap.duration,leap.elapsed+step);
    const t=clamp(leap.elapsed/leap.duration),ease=t*t*(3-2*t);
    world.playerX=leap.fromX+(leap.toX-leap.fromX)*ease;
    world.playerY=leap.fromY+(leap.toY-leap.fromY)*ease;
    world.targetX=world.playerX;world.targetY=world.playerY;
    world.playerJumpHeight=Math.sin(Math.PI*t)*Math.min(1.45,.66+leap.distance*.13);
    if(leap.elapsed>=leap.duration-.000001){
      world.playerX=leap.toX;world.playerY=leap.toY;world.targetX=leap.toX;world.targetY=leap.toY;world.playerJumpHeight=0;world.arcaneLeap=null;
      if(leap.pendingNova){
        const pending=leap.pendingNova,center={x:leap.toX,y:leap.toY};
        world.actionCombat.attackAnim=createPlayerAttackAnimation('nova',{profileId:pending.profileId,skillId:pending.skillId,centerX:center.x,centerY:center.y,radius:pending.radius,
          pendingArea:{...pending.pendingArea,centerX:center.x,centerY:center.y}});
        actionBurst(center.x,center.y,'#b9aaff',18,1.05);playSound('evolve');updateActionHUD();
      }
    }
    return true;
  }
  function executeActionSkill(slot,target) {
    const hero=state.hero,combat=world.actionCombat,skill=SkillCatalog.get(hero?.classId,slot);
    if(!skill||!hero||hero.hp<=0||combat.consumableUse)return;
    if(skill.kind==='toggle'){toggleTankWard();return;}
    if(combat.attackAnim&&combat.attackAnim.elapsed<combat.attackAnim.duration-.001){showWorldMessage('AGUARDE A CONCLUSÃO DO MOVIMENTO.',650);return;}
    if(combat.cooldowns[skill.slot-1]>0){showWorldMessage(`HABILIDADE EM RECARGA · ${combat.cooldowns[skill.slot-1].toFixed(1)}s`,1000);return;}
    if(hero.energy<skill.cost){showWorldMessage('FOCO INSUFICIENTE.');return;}
    stopHeroMovementForAction();combat.aimingBasic=false;
    const hasAimPoint=Boolean(target&&Number.isFinite(target.x)&&Number.isFinite(target.y));
    if(SkillCatalog.requiresTarget(skill)&&!hasAimPoint){showWorldMessage('PREPARE A MAGIA E CONFIRME COM O BOTÃO ESQUERDO.');return;}
    if(skill.range&&hasAimPoint&&dist(world.playerX,world.playerY,target.x,target.y)>skill.range+.02){
      target=getMouseAimPoint(skill.range);
      target={x:target.x,y:target.y,id:null};
    }

    combat.pendingSkillSlot=null;combat.aimingSkillSlot=null;world.aimPreviewPoint=null;
    hero.energy-=skill.cost;combat.cooldowns[skill.slot-1]=skill.cooldown;combat.active=true;combat.lastEngage=world.time;
    if(skill.kind==='heal'){
      combat.attackAnim=createPlayerAttackAnimation('heal',{profileId:skill.animationProfile,skillId:skill.id,pendingEffect:{kind:'heal',ratio:skill.ratio*(hero.healingBonus||1)}});
    }else if(skill.kind==='guard'){
      combat.attackAnim=createPlayerAttackAnimation('guard',{profileId:skill.animationProfile,skillId:skill.id,pendingEffect:{kind:'guard',duration:skill.duration,guardReduction:skill.guardReduction??.52}});
    }else if(skill.kind==='aoe'){
      let center=SkillCatalog.areaCenter(skill,{x:world.playerX,y:world.playerY},target);
      const options=SkillCatalog.damageOptions(skill,hero.classId);
      const pendingArea={centerX:center.x,centerY:center.y,radius:skill.radius,mult:skill.mult,options,skillId:skill.id,stunDuration:skill.stunDuration||0};
      if(skill.leapToCenter){
        const landing=beginArcaneLeap(center,skill.leapDuration||.46,{profileId:skill.animationProfile,skillId:skill.id,radius:skill.radius,pendingArea});
        if(!landing){showWorldMessage('NÃO HÁ ESPAÇO SEGURO PARA O SALTO.',1100);hero.energy+=skill.cost;combat.cooldowns[skill.slot-1]=0;updateActionHUD();return;}
        // A animação e o stun só começam quando o herói aterrissa no centro.
      }else{
        combat.attackAnim=createPlayerAttackAnimation('nova',{profileId:skill.animationProfile,skillId:skill.id,centerX:center.x,centerY:center.y,radius:skill.radius,pendingArea});
      }
    }else if(skill.kind==='melee'){
      turnHeroToward(target);
      const direction=Aiming.direction({x:world.playerX,y:world.playerY},target,{x:world.facingWorldX||1,y:world.facingWorldY||0});
      const cleave=SkillCatalog.meleeProfile(skill),damageOptions=SkillCatalog.damageOptions(skill,hero.classId);
      combat.attackAnim=createPlayerAttackAnimation('heavy-slash',{profileId:skill.animationProfile,targetId:null,directionalMelee:true,directionX:direction.x,directionY:direction.y,applied:false,mult:skill.mult,damageOptions,weaponFamily:'melee',skillId:skill.id,
        ...(cleave?{cleaveRadius:cleave.radius,cleaveArcCos:cleave.arcCos,maxTargets:cleave.maxTargets,secondaryMultiplier:cleave.secondaryMultiplier}:{cleaveRadius:skill.range||2.5,cleaveArcCos:.1,maxTargets:5,secondaryMultiplier:.72})});
    }else if(skill.kind==='projectile'){
      turnHeroToward(target);
      const options=SkillCatalog.damageOptions(skill,hero.classId);
      beginActionProjectile(target,skill.projectile||'orb',skill.mult,{...options,range:skill.range,speed:skill.speed,skillId:skill.id,animationProfile:skill.animationProfile});
    }
    updateActionHUD();saveState();
  }

  function useActionSkill(slot) {
    if(!state.hero||!activeWorldView())return;
    const skill=SkillCatalog.get(state.hero.classId,slot),combat=world.actionCombat;
    if(!skill)return;
    if(skill.kind==='toggle'){toggleTankWard();return;}
    if(combat.cooldowns[slot-1]>0){showWorldMessage(`HABILIDADE EM RECARGA · ${combat.cooldowns[slot-1].toFixed(1)}s`,900);return;}
    if(state.hero.energy<skill.cost){showWorldMessage('FOCO INSUFICIENTE.');return;}
    combat.aimingBasic=false;
    combat.aimingSkillSlot=slot;combat.pendingSkillSlot=null;
    const initial=getMouseAimPoint(skill.range||12);
    world.aimPreviewPoint=skill.kind==='heal'?{x:world.playerX,y:world.playerY}:{x:initial.x,y:initial.y};
    showWorldMessage(`MIRA: ${skill.name.toUpperCase()} · CLIQUE ESQUERDO PARA LANÇAR.`,1500);
    updateActionHUD();
  }
  function beginWorldConsumable(kind) {
    if(!state.hero||!activeWorldView())return;
    const result=Consumables.begin(kind,world.actionCombat,state.items,state.hero,world.time||performance.now());
    if(!result.ok){
      const messages={
        'unknown-item':'CONSUMÍVEL DESCONHECIDO.', 'missing-state':'NÃO FOI POSSÍVEL USAR O ITEM.',
        defeated:'VOCÊ NÃO PODE USAR ITENS DERROTADO.', busy:'AGUARDE A AÇÃO ATUAL.',
        empty:kind==='potion'?'VOCÊ NÃO TEM POÇÕES.':'VOCÊ NÃO TEM ÉTER.',
        full:kind==='potion'?'SEU VIGOR JÁ ESTÁ COMPLETO.':'SEU FOCO JÁ ESTÁ COMPLETO.'
      };
      if(result.reason==='cooldown')showWorldMessage(`${kind==='potion'?'POÇÃO':'ÉTER'} EM RECARGA · ${result.remaining.toFixed(1)}s`,950);
      else showWorldMessage(messages[result.reason]||'NÃO FOI POSSÍVEL USAR O ITEM.',1100);
      return;
    }
    world.actionCombat.attackAnim=null;
    world.actionCombat.pendingHits=[];
    const color=kind==='potion'?'#e7ad68':'#b8aaff';
    actionFloat(kind==='potion'?'POÇÃO':'ÉTER',world.playerX,world.playerY,color,.92,{kind:'text',label:'USANDO',fontSize:15,z:62,life:.82,offsetY:-46,rise:15,priority:2});
    actionBurst(world.playerX,world.playerY,color,8,.58);
    showWorldMessage(kind==='potion'?'USANDO POÇÃO DE ÂMBAR…':'CONDENSANDO ÉTER…',850);
    playSound('tap');updateActionHUD();
  }
  function interruptWorldConsumable(reason='damage') {
    const result=Consumables.interrupt(world.actionCombat,reason);
    if(!result)return false;
    const label=reason==='damage'?'INTERROMPIDO':'AÇÃO CANCELADA';
    actionFloat(label,world.playerX,world.playerY,'#e9a18f',.95,{kind:'text',label:'CONSUMÍVEL',fontSize:15,z:64,life:.92,offsetY:-48,rise:20,priority:2});
    actionBurst(world.playerX,world.playerY,'#d77d70',7,.62);
    showWorldMessage('USO INTERROMPIDO · ITEM PRESERVADO.',1100);playSound('hit');updateActionHUD();
    return true;
  }
  function finishWorldConsumable(result) {
    if(!result)return;
    if(result.type==='complete'){
      const label=result.resource==='hp'?'VIGOR':'FOCO';
      actionFloat(`+${formatCombatValue(result.restored)}`,world.playerX,world.playerY,result.color,1.22,{kind:'heal',label,fontSize:29,z:64,life:1.28,offsetY:-35,rise:35,priority:3});
      actionBurst(world.playerX,world.playerY,result.color,18,1.05);
      showWorldMessage(`${result.label.toUpperCase()} · +${formatCombatValue(result.restored)} ${label}.`,1450);
      playSound(result.sound||'potion');saveWorldPosition();
    }else if(result.type==='wasted'||result.type==='invalidated'){
      showWorldMessage('O CONSUMÍVEL NÃO PÔDE SER CONCLUÍDO.',1000);
    }
    updateActionHUD();
  }
  function updateActionCombat(step) {
    const c=world.actionCombat;
    c.basicCooldown=Math.max(0,c.basicCooldown-step);c.guardTime=Math.max(0,c.guardTime-step);c.dodgeTime=Math.max(0,c.dodgeTime-step);c.hitFlash=Math.max(0,c.hitFlash-step);c.shakeTime=Math.max(0,(c.shakeTime||0)-step);c.shakeStrength=Math.max(0,(c.shakeStrength||0)-step*13);const comboWasActive=c.comboTime>0;c.comboTime=Math.max(0,c.comboTime-step);if(comboWasActive&&c.comboTime<=0)c.combo=0;c.chainTime=Math.max(0,(c.chainTime||0)-step);
    c.cooldowns=c.cooldowns.map(v=>Math.max(0,v-step));
    const consumableEvent=Consumables.update(c,state.items,state.hero,step);
    if(consumableEvent&&consumableEvent.type!=='progress')finishWorldConsumable(consumableEvent);
    if(state.hero&&state.hero.energy<state.hero.maxEnergy)state.hero.energy=Math.min(state.hero.maxEnergy,state.hero.energy+step*(HERO_CLASSES[state.hero.classId]?.energyRegen||1.15));
    if(c.autoApproach&&!c.consumableUse){const target=enemyById(c.autoApproach.targetId);if(!target)c.autoApproach=null;else{
      const d=dist(world.playerX,world.playerY,target.x,target.y),skillSlot=c.autoApproach.skill;
      const skill=skillSlot?SkillCatalog.get(state.hero.classId,skillSlot):null;
      const range=skill?.range||(SkillCatalog.basicForClass(state.hero.classId)?.range||8.6);
      if(d<=range*.9){
        if(skillSlot){c.autoApproach=null;executeActionSkill(skillSlot,target);}
        else if(c.basicCooldown<=0){c.autoApproach=null;executeBasicAction(target);}
      }
    }}
    if(c.attackAnim){
      const a=c.attackAnim,events=AttackAnimations.advance(a,step);
      if(events.release&&a.pendingProjectile&&!a.projectileSpawned){
        const shot=a.pendingProjectile,target=shot.targetId?enemyById(shot.targetId):null;
        if(shot.targetId&&target){
          c.projectiles.push({targetId:shot.targetId,x:world.playerX,y:world.playerY,z:30,dirX:shot.directionX,dirY:shot.directionY,kind:shot.kind,mult:shot.mult,options:{...(shot.options||{})},speed:shot.speed||15,life:2.4,trail:[{x:world.playerX,y:world.playerY,z:30}]});
          playSound(shot.kind==='orb'?'evolve':'tap');
        }else if(shot.targetId==null){
          c.projectiles.push({targetId:null,x:world.playerX,y:world.playerY,z:30,dirX:shot.directionX,dirY:shot.directionY,maxDistance:shot.range||12,traveled:0,kind:shot.kind,mult:shot.mult,options:{...(shot.options||{})},speed:shot.speed||15,life:2.4,trail:[{x:world.playerX,y:world.playerY,z:30}]});
          playSound(shot.kind==='orb'?'evolve':'tap');
        }else showWorldMessage('O ALVO SE MOVEU ANTES DO DISPARO.',800);
        a.projectileSpawned=true;
      }
      if(events.contact&&!a.applied&&(a.targetId||a.directionalMelee)){
        if(a.directionalMelee)applyDirectionalMeleeCleave(a);
        else{
          const target=enemyById(a.targetId);
          if(target&&dist(world.playerX,world.playerY,target.x,target.y)<2.85){
            if(a.cleaveRadius)applyMeleeCleave(target,a);
            else applyActionDamage(target,a.mult||1,{...(a.damageOptions||{fracture:a.fracture}),hitStopProfile:a.hitStopProfile||a.damageOptions?.hitStopProfile||'melee'});
          }
        }
        a.applied=true;
      }
      if(events.contact&&a.pendingArea&&!a.areaApplied){
        const area=a.pendingArea,center={x:area.centerX,y:area.centerY};
        const victims=actionEnemies().filter(enemy=>dist(center.x,center.y,enemy.x,enemy.y)<=area.radius);
        const impactColor=a.classId==='magic-tanker'?'#b8aaff':'#d4efb8';
        actionBurst(center.x,center.y,impactColor,a.classId==='magic-tanker'?36:28,a.classId==='magic-tanker'?1.85:1.75);
        victims.forEach(enemy=>{
          applyActionDamage(enemy,area.mult,area.options||{});
          if(area.stunDuration>0&&enemy.hp>0&&!enemy.dead)applyEnemyStun(enemy,area.stunDuration);
        });
        a.areaApplied=true;
      }
      if(events.contact&&a.pendingEffect&&!a.effectApplied){
        const effect=a.pendingEffect;
        if(effect.kind==='heal'){
          const healed=Math.min(state.hero.maxHp-state.hero.hp,Math.max(1,Math.round(state.hero.maxHp*effect.ratio)));
          state.hero.hp+=healed;actionFloat(`+${formatCombatValue(healed)}`,world.playerX,world.playerY,'#a8edc2',1.3,{kind:'heal',label:'CURA',fontSize:30,z:58,life:1.4,rise:37,priority:3});
          actionBurst(world.playerX,world.playerY,'#8bd8a7',20,1.25);playSound('potion');
        }else if(effect.kind==='guard'){
          c.guardTime=effect.duration;c.guardReduction=effect.guardReduction;actionBurst(world.playerX,world.playerY,'#d8c08c',18,1.1);
          actionFloat('POSTURA DE FERRO',world.playerX,world.playerY,'#e7d4a6',.95,{kind:'text',label:'DEFESA',fontSize:17,z:56,life:1.1});playSound('hit');
        }
        a.effectApplied=true;updateActionHUD();
      }
      if(events.finished)c.attackAnim=null;
    }
    for(const projectile of c.projectiles){
      projectile.life-=step;
      if(projectile.life<=0){projectile.dead=true;continue;}
      if(projectile.targetId){
        const target=enemyById(projectile.targetId);
        if(!target){projectile.dead=true;continue;}
        const dx=target.x-projectile.x,dy=target.y-projectile.y,d=Math.hypot(dx,dy),move=projectile.speed*step;projectile.dirX=dx/(d||1);projectile.dirY=dy/(d||1);
        if(d<=Math.max(.25,move)){projectile.x=target.x;projectile.y=target.y;applyActionDamage(target,projectile.mult,projectile.options||{});projectile.dead=true;}
        else{projectile.x+=dx/d*move;projectile.y+=dy/d*move;}
      }else{
        const move=Math.min(projectile.speed*step,Math.max(0,(projectile.maxDistance||12)-(projectile.traveled||0)));
        const start={x:projectile.x,y:projectile.y},end={x:start.x+(projectile.dirX||1)*move,y:start.y+(projectile.dirY||0)*move};
        const hit=Aiming.firstSegmentHit(start,end,actionEnemies(),projectile.kind==='arrow'?.34:.46);
        if(hit){projectile.x=hit.x;projectile.y=hit.y;applyActionDamage(hit.enemy,projectile.mult,projectile.options||{});projectile.dead=true;}
        else{projectile.x=end.x;projectile.y=end.y;projectile.traveled=(projectile.traveled||0)+move;if(projectile.traveled>=(projectile.maxDistance||12)-.001)projectile.dead=true;}
      }
      projectile.trail ||= [];projectile.trail.push({x:projectile.x,y:projectile.y,z:projectile.z});if(projectile.trail.length>18)projectile.trail.shift();
    }
    c.projectiles=c.projectiles.filter(p=>!p.dead);
    for(const f of c.floaters){f.life-=step;if(f.particle){f.x+=(f.vx||0)*step;f.y+=(f.vy||0)*step;f.z+=(f.vz||0)*step;}else{f.z+=(f.rise||25)*step;f.offsetX=(f.offsetX||0)+(f.driftX||0)*step;f.offsetY=(f.offsetY||0)+(f.driftY||-3)*step;}}
    c.floaters=c.floaters.filter(f=>f.life>0);
    flushActionRewards();flushActionLevelUp();
    if(c.defeatTimer>0){c.defeatTimer-=step;if(c.defeatTimer<=0)resolveActionDefeat();}
    // Segurar A repete o ataque básico na cadência da classe, sempre mirando o cursor.
    c.attackHeld=false; // ataque básico é sempre preparado com A e confirmado com RMB; não há auto-repeat.
    const live=actionEnemies();const engaged=live.some(e=>dist(world.playerX,world.playerY,e.x,e.y)<7.2||e.alert);
    if(engaged){c.active=true;c.lastEngage=world.time;if(!enemyById(c.targetId))selectNearestActionTarget();}
    else if(c.active&&world.time-c.lastEngage>2500){c.active=false;c.targetId=null;c.autoApproach=null;}
  }
  function resolveActionDefeat() {
    const hero=state.hero;if(!hero)return;
    hero.hp=Math.max(1,Math.round(hero.maxHp*.45));hero.energy=Math.round(hero.maxEnergy*.35);state.gold=Math.max(0,state.gold-12);
    world.actionCombat.active=false;world.actionCombat.targetId=null;world.actionCombat.autoApproach=null;
    state.view='castle';state.chosenBiome=null;state.hero.status=null;
    journal('Derrota. Retorno ao castelo.','◇');saveState();renderApp();toast('Você foi levado de volta ao castelo.','bad');
  }
  function updateWorldResourceFooter(){
    const hero=state.hero;if(!hero)return;
    const hpRatio=clamp(hero.hp/Math.max(1,hero.maxHp),0,1),manaRatio=clamp(hero.energy/Math.max(1,hero.maxEnergy),0,1);
    const hpFill=$('#world-hp-fill'),manaFill=$('#world-mana-fill'),hpText=$('#world-hp-text'),manaText=$('#world-mana-text');
    if(hpFill){hpFill.style.width=`${hpRatio*100}%`;hpFill.style.backgroundColor=tibiaStatusColor(hpRatio);}
    if(manaFill){manaFill.style.width=`${manaRatio*100}%`;manaFill.style.backgroundColor='#258dff';}
    if(hpText)hpText.textContent=`${formatCombatValue(hero.hp)} / ${formatCombatValue(hero.maxHp)}`;
    if(manaText)manaText.textContent=`${formatCombatValue(hero.energy)} / ${formatCombatValue(hero.maxEnergy)}`;
  }
  function updateActionHUD() {
    const bar=$('#world-action-bar');
    if(bar)bar.hidden=!activeWorldView();
    const scene=$('.world-scene');if(scene)scene.classList.toggle('in-action-combat',Boolean(world.actionCombat.active));
    const streak=$('#world-kill-streak');if(streak){const active=world.actionCombat.combo>=2&&world.actionCombat.comboTime>0;streak.hidden=!active;const count=$('#world-kill-streak-count');if(count&&active)count.textContent=`${world.actionCombat.combo}×`;streak.classList.toggle('is-hot',world.actionCombat.combo>=5&&active);}
    const hero=state.hero;
    if(hero){const goal=xpNeeded(hero.level),xp=Math.max(0,Number(hero.xp)||0),fill=$('#world-xp-fill'),label=$('#world-xp-text');if(fill)fill.style.width=`${clamp(xp/goal*100,0,100)}%`;if(label)label.textContent=`${formatCombatValue(xp)} / ${formatCombatValue(goal)}`;}
    updateWorldResourceFooter();
    const meter=$('#world-damage-meter');if(meter){const now=world.time||performance.now(),recent=(world.actionCombat.damageRecent||[]).filter(entry=>now-entry.at<=3000);world.actionCombat.damageRecent=recent;const recentDamage=recent.reduce((sum,entry)=>sum+entry.amount,0),active=(world.actionCombat.damageTotal||0)>0&&now-(world.actionCombat.lastDamageAt||0)<4500;meter.hidden=!active;const total=$('#world-damage-total'),dps=$('#world-damage-dps');if(total)total.textContent=formatCombatValue(world.actionCombat.damageTotal||0);if(dps)dps.textContent=`${formatCombatValue(recentDamage/3)} DPS`;meter.classList.toggle('is-hot',recentDamage>=500);}
    const basicButton=$('.basic-attack-button');if(basicButton)basicButton.classList.toggle('is-armed',Boolean(world.actionCombat.aimingBasic));
    const list=$('#action-skill-list');if(list){[...list.querySelectorAll('.action-skill-button')].forEach((button,i)=>{const skill=SkillCatalog.get(state.hero?.classId||'magic-tanker',i+1);const small=button.querySelector('.skill-cooldown');if(small&&skill){const cd=world.actionCombat.cooldowns[i]||0;small.textContent=cd>.05?`${cd.toFixed(1)}s`:'';button.classList.toggle('cooling',cd>.05);button.classList.toggle('is-armed',world.actionCombat.pendingSkillSlot===i+1||world.actionCombat.aimingSkillSlot===i+1);button.classList.toggle('is-active',skill.kind==='toggle'&&world.actionCombat.tankWardActive);button.setAttribute('aria-pressed',String(skill.kind==='toggle'&&world.actionCombat.tankWardActive));button.disabled=cd>.05||!!(state.hero&&state.hero.energy<skill.cost);}});}
    const aimScene=$('.world-scene');if(aimScene){aimScene.classList.toggle('is-aiming',Boolean(world.actionCombat.aimingSkillSlot||world.actionCombat.aimingBasic));aimScene.classList.toggle('is-basic-aiming',Boolean(world.actionCombat.aimingBasic));}
    const resources=$$('.hud-resources .resource strong');
    if(resources[0])resources[0].textContent=String(state.gold);
    if(resources[1])resources[1].textContent=String(state.items.potions);
    if(resources[2])resources[2].textContent=String(state.items.ethers);
    const statusSpans=$$('.world-status span');
    if(statusSpans[1])statusSpans[1].textContent=`◈ ${state.gold}`;
    if(statusSpans[2])statusSpans[2].textContent=`✚ ${state.items.potions}`;
    updateConsumableHUD();
  }
  function updateConsumableHUD() {
    const hero=state.hero,combat=world.actionCombat;if(!hero||!combat)return;
    for(const kind of ['potion','ether']){
      const def=Consumables.DEFINITIONS[kind],button=$(`#world-${kind}-slot`),countNode=$(`#world-${kind}-count`),progressNode=$(`#world-${kind}-progress`);
      if(!button||!def)continue;
      const count=Math.max(0,Number(state.items?.[def.inventoryKey])||0),cooldown=Consumables.cooldown(combat,kind),using=combat.consumableUse?.kind===kind,anyUse=Boolean(combat.consumableUse),current=Number(hero[def.resource])||0,max=Number(hero[def.resource==='hp'?'maxHp':'maxEnergy'])||0;
      const progress=using?Math.max(0,Math.min(1,(combat.consumableUse.elapsed||0)/combat.consumableUse.duration)):cooldown>0?Math.max(0,Math.min(1,cooldown/def.cooldown)):0;
      button.classList.toggle('is-using',using);button.classList.toggle('is-cooling',cooldown>.001&&!using);
      button.style.setProperty('--consumable-progress',String(progress));
      button.disabled=count<1||current>=max-.001||hero.hp<=0||anyUse;
      if(countNode){
        if(using)countNode.textContent=`USANDO ${(combat.consumableUse.duration-combat.consumableUse.elapsed).toFixed(1)}s`;
        else if(cooldown>.001)countNode.textContent=`RECARGA ${cooldown.toFixed(1)}s`;
        else countNode.textContent=`×${count} · ${kind==='potion'?'1':'2'}`;
      }
      if(progressNode)progressNode.style.transform=`scaleX(${progress})`;
      button.setAttribute('aria-label',`${def.label}: ${count} restantes${cooldown>.001?`, recarga ${cooldown.toFixed(1)} segundos`:''}`);
    }
  }
  function resolveActionBoss(regionId) {
    const boss=REGION_BOSSES[regionId];if(!boss||state.defeatedBosses.includes(regionId)||(state.regionWins[regionId]||0)<3)return;
    const id=`boss-${regionId}`;let enemy=world.enemies.find(e=>e.id===id&&!e.dead);
    if(!enemy){
      const stats=createMonster(boss.species,boss.level);
      enemy={id,speciesId:boss.species,x:13,y:4.3,homeX:13,homeY:4.3,level:boss.level,...stats,
        isBoss:true,alert:true,moving:false,phase:0,walkPhase:0,facingWorldX:0,facingWorldY:1,
        attackState:'idle',attackTimer:0,attackCooldown:1.1,speed:.42,
        // Regentes não pertencem a uma horda, mas a IA genérica usa um índice
        // de formação para variar seus tempos. Um índice solo evita NaN.
        packIndex:0,packSize:1
      };
      world.enemies.push(enemy);
    }
    beginWorldEncounter(enemy);saveWorldPosition();showWorldMessage('REGENTE DESAFIADO',1900);
  }
  function updateGenericEnemy(enemy,step,distanceToPlayer) {
    // Alguns atores especiais (como regentes e inimigos migrados de saves antigos)
    // não pertencem a uma formação. Normalize o índice e os temporizadores antes
    // de qualquer cálculo: undefined % N produz NaN e deixa a IA presa no windup.
    const packIndex=Number.isInteger(enemy.packIndex)&&enemy.packIndex>=0?enemy.packIndex:0;
    enemy.packIndex=packIndex;
    if(!Number.isFinite(enemy.attackTimer))enemy.attackTimer=0;
    if(!Number.isFinite(enemy.attackCooldown))enemy.attackCooldown=0;
    enemy.phase=(enemy.phase||0)+step;enemy.attackCooldown=Math.max(0,enemy.attackCooldown-step);enemy.hitFlash=Math.max(0,(enemy.hitFlash||0)-step);
    const oldX=enemy.x,oldY=enemy.y;
    if(distanceToPlayer<(enemy.aggroRadius||6.4)){enemy.alert=true;beginWorldEncounter(enemy);}
    if(distanceToPlayer>16.5&&world.time>(enemy.aggroUntil||0)){enemy.alert=false;enemy.inCombat=false;enemy.attackState='idle';}
    if(enemy.alert&&distanceToPlayer<1.55&&enemy.attackCooldown<=0&&enemy.attackState!=='windup'&&enemy.attackState!=='recover'){
      enemy.attackState='windup';enemy.attackTimer=.56+(packIndex%3)*.035;enemy.moving=false;
    }
    if(enemy.attackState==='windup'){
      enemy.attackTimer-=step;turnBrotlingToward(enemy,world.playerX,world.playerY,step*1.2);
      if(enemy.attackTimer<=0){if(distanceToPlayer<2.0)damageHeroFromEnemy(enemy);enemy.attackState='recover';enemy.attackTimer=.52;enemy.attackCooldown=1.85+(packIndex%4)*.13;}
    }else if(enemy.attackState==='recover'){
      enemy.attackTimer-=step;if(enemy.attackTimer<=0)enemy.attackState='idle';
    }else if(enemy.alert){
      const slot=getEnemyEngagementSlot(enemy),dx=slot.x-enemy.x,dy=slot.y-enemy.y,slotDistance=Math.hypot(dx,dy);
      if(slotDistance>.12){
        let vx=dx/(slotDistance||1),vy=dy/(slotDistance||1);
        // Repulsão suave ajuda a preservar espaço pessoal sem destruir o destino orbital.
        for(const other of world.enemies){if(other===enemy||other.dead||other.hp<=0)continue;const ox=enemy.x-other.x,oy=enemy.y-other.y,od=Math.hypot(ox,oy);if(od>0&&od<.92){const push=(.92-od)/.92;vx+=ox/od*push*.9;vy+=oy/od*push*.9;}}
        const vl=Math.hypot(vx,vy)||1;vx/=vl;vy/=vl;
        const pace=(enemy.speed||.42)*(distanceToPlayer<3.0?1.28:1.0),stepLen=Math.min(slotDistance,pace*step);
        const base=Math.atan2(vy,vx),angles=[0,.38,-.38,.78,-.78,1.2,-1.2,1.58,-1.58,2.05,-2.05];
        let best=null,bestScore=Infinity;
        // Escolhe o passo válido que mais se aproxima do slot sem atravessar aliados ou obstáculos.
        for(const offset of angles){const a=base+offset,nx=enemy.x+Math.cos(a)*stepLen,ny=enemy.y+Math.sin(a)*stepLen;if(!canEnemyStand(nx,ny,enemy))continue;const score=dist(nx,ny,slot.x,slot.y)+Math.abs(offset)*.035;if(score<bestScore){bestScore=score;best={x:nx,y:ny};}}
        if(best){enemy.x=best.x;enemy.y=best.y;}
        enemy.moving=Math.hypot(enemy.x-oldX,enemy.y-oldY)>.0003;
      }else enemy.moving=false;
    }else{
      const wanderX=enemy.homeX+Math.sin(enemy.phase*.7)*.32,wanderY=enemy.homeY+Math.cos(enemy.phase*.63)*.24;
      const dx=wanderX-enemy.x,dy=wanderY-enemy.y,d=Math.hypot(dx,dy)||1;
      const vx=dx/d*(enemy.speed||.42)*.35*step,vy=dy/d*(enemy.speed||.42)*.35*step;
      if(canEnemyStand(enemy.x+vx,enemy.y,enemy))enemy.x+=vx;if(canEnemyStand(enemy.x,enemy.y+vy,enemy))enemy.y+=vy;
      enemy.moving=Math.hypot(enemy.x-oldX,enemy.y-oldY)>.0003;
    }
    const mx=enemy.x-oldX,my=enemy.y-oldY;if(Math.hypot(mx,my)>.0003){enemy.facingWorldX=mx/Math.hypot(mx,my);enemy.facingWorldY=my/Math.hypot(mx,my);}
    enemy.walkPhase=(enemy.walkPhase||0)+step*(enemy.moving?10.5:1.2);
  }
  function resolveBossActionOverride() {
    startBoss=function(regionId){resolveActionBoss(regionId);};
    // Compatibilidade com o botão antigo de encontro: ele agora inicia ação no mapa,
    // nunca mais abre a tela de batalha por turnos.
    startEncounter=function(){
      if(!state.hero||state.hero.hp<=0){showWorldMessage('DESCANSE NO CASTELO ANTES DE EXPLORAR.');return;}
      const target=ensureActionTarget()||selectNearestActionTarget();
      if(target)beginWorldEncounter(target);else showWorldMessage('NENHUM INIMIGO DISPONÍVEL NESTA ÁREA.');
    };
  }

  function beginWorldEncounter(entity) {
    if(!state.hero||state.hero.hp<=0){showWorldMessage('DESCANSE NO CASTELO ANTES DE EXPLORAR.');return;}
    if(!entity||entity.dead)return;
    if(!Number.isFinite(entity.hp)){const stats=createMonster(entity.speciesId,entity.level||state.hero.level);Object.assign(entity,{maxHp:stats.maxHp,hp:stats.hp,atk:stats.atk,def:stats.def});}
    if(!entity.maxHp)entity.maxHp=entity.hp;
    const wasActive=world.actionCombat.active,previousTarget=world.actionCombat.targetId;
    if(!wasActive){world.actionCombat.damageTotal=0;world.actionCombat.damageRecent=[];world.actionCombat.lastDamageAt=0;}
    alertEnemyPack(entity);
    world.actionCombat.active=true;world.actionCombat.lastEngage=world.time||performance.now();
    if(!enemyById(world.actionCombat.targetId)||world.actionCombat.targetId===entity.id)world.actionCombat.targetId=entity.id;
    addDiscovered(entity.speciesId);if(!wasActive||previousTarget!==world.actionCombat.targetId)updateActionHUD();
  }
  finishBattle = function(kind,details={}) {
    // Compatibilidade com salvamentos antigos. A campanha atual usa combate em tempo real.
    const worldEnemyId=state.battle?.worldEnemyId,mapKey=state.battle?.worldMapKey;
    if((kind==='win'||kind==='boss')&&worldEnemyId&&mapKey){ensureWorldState();state.exploration.defeated[mapKey] ||= {};state.exploration.defeated[mapKey][worldEnemyId]=Date.now()+60000;}
    originalFinishBattle(kind,details);
  };
  resolveBossActionOverride();

  function setBrotlingState(enemy,state,duration=0) {
    const ai=enemy.brotlingAI||(enemy.brotlingAI={state:'idle',elapsed:0,timer:1.5,wanderX:enemy.homeX,wanderY:enemy.homeY,idleSeed:enemy.phase||0});
    if(ai.state===state)return;
    ai.state=state;ai.elapsed=0;ai.timer=duration;ai.startedAt=world.time||performance.now();
    enemy.brotlingState=state;
    if(state==='lunge')ai.attackResolved=false;
    if(['alert','chase','windup','lunge','recover'].includes(state))enemy.alert=true;
    if(state==='idle'||state==='wander'||state==='return')enemy.alert=false;
  }
  function turnBrotlingToward(enemy,tx,ty,step) {
    const dx=tx-enemy.x,dy=ty-enemy.y,len=Math.hypot(dx,dy);if(len<.001)return;
    const nx=dx/len,ny=dy/len,k=Math.min(1,step*9.5);
    let fx=enemy.facingWorldX??-1,fy=enemy.facingWorldY??0;
    fx+=(nx-fx)*k;fy+=(ny-fy)*k;const fl=Math.hypot(fx,fy)||1;
    enemy.facingWorldX=fx/fl;enemy.facingWorldY=fy/fl;
  }
  function findBrotlingPath(sx,sy,tx,ty) {
    // A IA dos Brotling e a navegação do herói compartilham o mesmo A*;
    // cada ator injeta sua regra de terreno/colisão sem duplicar o algoritmo.
    const canWalk = createCanStandPredicate();
    const start = { x: sx, y: sy }, target = { x: tx, y: ty };
    const result = Navigation.findPath(start, target, {
      width: MAP_W, height: MAP_H, step: .5, targetTolerance: .38, canWalk
    });
    return Navigation.smoothPath(start, result.path, canWalk, .14);
  }

  function moveBrotling(enemy,tx,ty,speed,step) {
    const ai=enemy.brotlingAI||(enemy.brotlingAI={state:'idle',elapsed:0,timer:0,wanderX:enemy.homeX,wanderY:enemy.homeY});
    ai.pathAge=(ai.pathAge||0)+step;
    if(ai.path&&ai.path.length&&dist(tx,ty,ai.pathTargetX??tx,ai.pathTargetY??ty)>.85){ai.path=null;}
    let waypoint=ai.path?.[0]||null;
    const directD=dist(enemy.x,enemy.y,tx,ty);
    if(!waypoint&&directD>.03){
      const test=Math.min(directD,speed*step),vx=(tx-enemy.x)/directD*test,vy=(ty-enemy.y)/directD*test;
      if(!canStand(enemy.x+vx,enemy.y+vy)){
        ai.path=findBrotlingPath(enemy.x,enemy.y,tx,ty);ai.pathTargetX=tx;ai.pathTargetY=ty;ai.pathAge=0;
        waypoint=ai.path[0]||null;
      }
    }
    if(ai.path&&ai.pathAge>1.15&&ai.pathTargetX!=null){
      ai.path=findBrotlingPath(enemy.x,enemy.y,tx,ty);ai.pathTargetX=tx;ai.pathTargetY=ty;ai.pathAge=0;waypoint=ai.path[0]||null;
    }
    if(waypoint&&dist(enemy.x,enemy.y,waypoint.x,waypoint.y)<.14){ai.path.shift();waypoint=ai.path[0]||null;}
    const gx=waypoint?.x??tx,gy=waypoint?.y??ty;
    const dx=gx-enemy.x,dy=gy-enemy.y,d=Math.hypot(dx,dy);
    if(d<.025){enemy.moving=false;return 0;}
    const stepLen=Math.min(d,speed*step),base=Math.atan2(dy,dx),offsets=[0,.38,-.38,.78,-.78,1.2,-1.2,1.58,-1.58,2.05,-2.05];
    const beforeX=enemy.x,beforeY=enemy.y;let best=null,bestScore=Infinity;
    for(const offset of offsets){const a=base+offset,nx=enemy.x+Math.cos(a)*stepLen,ny=enemy.y+Math.sin(a)*stepLen;if(!canEnemyStand(nx,ny,enemy))continue;const score=dist(nx,ny,gx,gy)+Math.abs(offset)*.035;if(score<bestScore){bestScore=score;best={x:nx,y:ny};}}
    if(best){enemy.x=best.x;enemy.y=best.y;}
    const mx=enemy.x-beforeX,my=enemy.y-beforeY,moved=Math.hypot(mx,my);
    enemy.moving=moved>0.0005;
    if(moved>0.0005)turnBrotlingToward(enemy,enemy.x+mx*3,enemy.y+my*3,step);
    return moved;
  }
  function updateBrotling(enemy,step,distanceToPlayer) {
    enemy.hitFlash=Math.max(0,(enemy.hitFlash||0)-step);
    const ai=enemy.brotlingAI||(enemy.brotlingAI={state:'idle',elapsed:0,timer:1.3,wanderX:enemy.homeX,wanderY:enemy.homeY,idleSeed:enemy.phase||0});
    ai.elapsed+=step;ai.timer-=step;enemy.phase=(enemy.phase||0)+step;enemy.moving=false;
    if(distanceToPlayer<5.8)beginWorldEncounter(enemy);
    if(enemy.alert&&['idle','wander','return'].includes(ai.state))setBrotlingState(enemy,'alert',.24);
    if(distanceToPlayer>16.5&&world.time>(enemy.aggroUntil||0)&&['alert','chase','windup','lunge','recover'].includes(ai.state))setBrotlingState(enemy,'return');
    if(distanceToPlayer<5.8&&['idle','wander','return'].includes(ai.state))setBrotlingState(enemy,'alert',.52);
    switch(ai.state){
      case 'idle':
        enemy.moving=false;
        if(ai.timer<=0){
          const a=(noise(Math.floor(enemy.phase*3),Math.floor(enemy.homeX*5),Math.round((enemy.phase+enemy.homeY)*17))-0.5)*Math.PI*2;
          const r=.5+noise(Math.floor(enemy.phase*7),Math.floor(enemy.homeY*9),Math.round(enemy.homeX*11))*.92;
          const tx=enemy.homeX+Math.cos(a)*r,ty=enemy.homeY+Math.sin(a)*r;
          if(canStand(tx,ty)){ai.wanderX=tx;ai.wanderY=ty;setBrotlingState(enemy,'wander',1.5+ r*.75);}else ai.timer=.7;
        }
        break;
      case 'wander':{
        const remaining=dist(enemy.x,enemy.y,ai.wanderX,ai.wanderY);
        if(ai.timer<=0||remaining<.12){setBrotlingState(enemy,'idle',1.1+noise(Math.floor(enemy.phase*4),3,7)*2.0);break;}
        moveBrotling(enemy,ai.wanderX,ai.wanderY,.62,step);
        break;
      }
      case 'alert':
        enemy.moving=false;turnBrotlingToward(enemy,world.playerX,world.playerY,step);
        if(ai.timer<=0)setBrotlingState(enemy,'chase');
        break;
      case 'chase':
        turnBrotlingToward(enemy,world.playerX,world.playerY,step);
        if(distanceToPlayer<1.55){enemy.moving=false;setBrotlingState(enemy,'windup',.54);break;}
        const slot=getEnemyEngagementSlot(enemy);moveBrotling(enemy,slot.x,slot.y,1.12,step);
        break;
      case 'windup':
        enemy.moving=false;turnBrotlingToward(enemy,world.playerX,world.playerY,step);
        if(distanceToPlayer>2.15){setBrotlingState(enemy,'chase');break;}
        if(ai.timer<=0){ai.lungeX=world.playerX;ai.lungeY=world.playerY;setBrotlingState(enemy,'lunge',.24);}
        break;
      case 'lunge':{
        const targetX=world.playerX,targetY=world.playerY;
        turnBrotlingToward(enemy,targetX,targetY,step);
        const moved=moveBrotling(enemy,targetX,targetY,4.8,step);
        if(distanceToPlayer<1.18||dist(enemy.x,enemy.y,world.playerX,world.playerY)<.94){if(!ai.attackResolved){damageHeroFromEnemy(enemy);ai.attackResolved=true;}setBrotlingState(enemy,'recover',.62);}
        else if(ai.timer<=0||moved<.001)setBrotlingState(enemy,'recover',.42);
        break;
      }
      case 'recover':
        enemy.moving=false;turnBrotlingToward(enemy,world.playerX,world.playerY,step);
        if(distanceToPlayer<1.18&&ai.timer<=0)setBrotlingState(enemy,'windup',.48);
        else if(ai.timer<=0)setBrotlingState(enemy,'chase');
        break;
      case 'return':{
        const homeD=dist(enemy.x,enemy.y,enemy.homeX,enemy.homeY);
        if(homeD<.62){enemy.moving=false;setBrotlingState(enemy,'idle',1.5);break;}
        moveBrotling(enemy,enemy.homeX,enemy.homeY,.78,step);
        break;
      }
      case 'hit':
        enemy.moving=false;if(ai.timer<=0)setBrotlingState(enemy,'recover',.35);
        break;
      default:setBrotlingState(enemy,'idle',1.4);break;
    }
    const movingSpeed=ai.state==='lunge'?17:ai.state==='chase'?10.5:ai.state==='wander'?7.0:ai.state==='return'?5.6:4.2;
    enemy.walkPhase=(enemy.walkPhase||0)+step*(enemy.moving?movingSpeed:1.1);
    enemy.brotlingState=ai.state;
    return false;
  }

  function updateWorld(dt, options = {}) {
    const locomotionOnly = Boolean(options.locomotionOnly);
    const step = Math.min(.04, dt / 1000);
    updateArcaneLeap(step);
    const isMagicTanker = state.hero?.classId === 'magic-tanker';
    const runRequested = isMagicTanker && world.shiftHeld;
    // Velocidade sobe do jog para o sprint conforme o compromisso de corrida.
    let speed = isMagicTanker
      ? (runRequested
        ? (HERO_JOG_SPEED + (HERO_RUN_SPEED - HERO_JOG_SPEED) * clamp(world.sprintBlend || 0, 0, 1))
        : HERO_WALK_SPEED)
      : 3.55;
    const input = readScreenInput();
    let screenX = input.x, screenY = input.y;
    if (state.hero && state.hero.hp <= 0) {
      screenX = 0; screenY = 0;
      world.actionCombat.attackHeld = false;
      world.actionCombat.autoApproach = null;
      world.moveOrder = null;
    }
    const hasManualInput = Boolean(screenX || screenY);
    const rootedByWard=Boolean(world.actionCombat.tankWardActive&&state.hero?.classId==='magic-tanker');
    const currentAttack = world.actionCombat.attackAnim;
    const actionLocksMovement = Boolean(world.arcaneLeap || (currentAttack && currentAttack.movementIndependent === false));
    // A confirmação de ataque/magia limpa a rota em stopHeroMovementForAction().
    // Depois da execução, novas ordens de movimento podem ser aceitas durante
    // animações com movementIndependent=true, sem exigir alvo ativo.
    if(rootedByWard){world.moveOrder=null;world.autoMoveVector=null;world.dash=0;world.rightMouseHeld=false;}
    const dashActive = world.dash > 0 && !rootedByWard;
    if(!world.cameraConfusionActive){world.cameraQuarter=0;world.cameraRotation=0;world.cameraTargetRotation=0;}
    else{
      const cameraTurn = shortestAngleDelta(world.cameraRotation, world.cameraTargetRotation);
      world.cameraRotation += cameraTurn * Math.min(1, step * 4.2);
      world.cameraRotation = Math.atan2(Math.sin(world.cameraRotation), Math.cos(world.cameraRotation));
    }

    // WASD/Setas sempre têm prioridade sobre uma ordem de clique ou aproximação.
    if (hasManualInput) {
      world.moveOrder = null;
      world.autoMoveVector = null;
      world.actionCombat.autoApproach = null;
      world.actionCombat.approachPath = null;
      world.actionCombat.pathTargetId = null;
    }

    let clickMoveVector = null;
    if (!rootedByWard && !actionLocksMovement && !hasManualInput && !dashActive && world.moveOrder) {
      clickMoveVector = readClickMoveVector(step, speed);
    }

    world.autoMoveVector = null;
    if (!rootedByWard && !actionLocksMovement && !hasManualInput && !clickMoveVector && !world.moveOrder && world.actionCombat.autoApproach && !dashActive) {
      const target = enemyById(world.actionCombat.autoApproach.targetId);
      if (!target) {
        world.actionCombat.autoApproach = null;
      } else {
        const d = dist(world.playerX, world.playerY, target.x, target.y);
        if (d > .02) {
          speed = state.hero.classId === 'magic-tanker'
            ? (world.shiftHeld
              ? (HERO_JOG_SPEED + (HERO_RUN_SPEED - HERO_JOG_SPEED) * clamp(world.sprintBlend || 0, 0, 1))
              : HERO_WALK_SPEED)
            : 6.1;
          const combat = world.actionCombat;
          const changed = combat.pathTargetId !== target.id;
          combat.pathAge = (combat.pathAge || 0) + step;
          if (changed || !combat.approachPath?.length || combat.pathAge > .72) {
            combat.approachPath = findBrotlingPath(world.playerX, world.playerY, target.x, target.y);
            combat.pathTargetId = target.id;
            combat.pathAge = 0;
          }
          let waypoint = combat.approachPath?.[0] || target;
          if (dist(world.playerX, world.playerY, waypoint.x, waypoint.y) < .18 && combat.approachPath?.length) {
            combat.approachPath.shift();
            waypoint = combat.approachPath[0] || target;
          }
          const wx = waypoint.x - world.playerX, wy = waypoint.y - world.playerY;
          const wl = Math.hypot(wx, wy) || 1;
          world.autoMoveVector = { x: wx / wl * speed, y: wy / wl * speed };
          turnHeroToward(target);
        }
      }
    }

    const facingLocked = Boolean(currentAttack?.lockFacing && currentAttack.elapsed < (currentAttack.facingLockUntil || currentAttack.duration));
    if (!dashActive && !facingLocked) {
      if (hasManualInput) {
        const facingVector = screenToWorldVelocity(screenX, screenY, 1);
        const length = Math.hypot(facingVector.x, facingVector.y) || 1;
        world.facingWorldX = facingVector.x / length;
        world.facingWorldY = facingVector.y / length;
        world.facing = screenDirectionName(screenX, screenY);
      } else if (clickMoveVector) {
        const length = Math.hypot(clickMoveVector.x, clickMoveVector.y) || 1;
        world.facingWorldX = clickMoveVector.x / length;
        world.facingWorldY = clickMoveVector.y / length;
        const facing = worldVectorToScreen(clickMoveVector.x, clickMoveVector.y);
        world.facing = screenDirectionName(facing.x, facing.y);
      }
    }

    const facingScreen = worldVectorToScreen(world.facingWorldX, world.facingWorldY);
    world.targetFacingAngle = facingLocked && Number.isFinite(currentAttack.facingAngle)
      ? currentAttack.facingAngle : Math.atan2(facingScreen.y, facingScreen.x);
    const angleStep = Math.min(1, step * 15);
    world.facingAngle += shortestAngleDelta(world.facingAngle, world.targetFacingAngle) * angleStep;
    world.facingAngle = Math.atan2(Math.sin(world.facingAngle), Math.cos(world.facingAngle));

    if (world.dash > 0) world.dash -= step;
    if (world.dashCooldown > 0) world.dashCooldown -= step;

    let velocity = { x: 0, y: 0 };
    if (rootedByWard || actionLocksMovement) velocity = { x: 0, y: 0 };
    else if (dashActive) velocity = { x: world.dashDX, y: world.dashDY };
    else if (hasManualInput) velocity = screenToWorldVelocity(screenX, screenY, speed);
    else if (clickMoveVector) velocity = clickMoveVector;
    else if (world.autoMoveVector && world.actionCombat.autoApproach) velocity = world.autoMoveVector;

    const dx = velocity.x, dy = velocity.y;
    const requestedMovement = Boolean(dx || dy);
    const beforeX = world.playerX, beforeY = world.playerY;
    const nx = world.playerX + dx * step, ny = world.playerY + dy * step;
    if (requestedMovement && canHeroStand(nx, world.playerY, dashActive)) world.playerX = nx;
    if (requestedMovement && canHeroStand(world.playerX, ny, dashActive)) world.playerY = ny;
    // A animação de caminhada acompanha o deslocamento real, não apenas uma
    // tentativa de movimento contra uma parede ou criatura.
    const actualDistance = dist(beforeX, beforeY, world.playerX, world.playerY);
    world.moving = actualDistance > .00005;
    const runTarget = world.moving && isMagicTanker && world.shiftHeld && !dashActive ? 1 : 0;
    const runBlendRate = runTarget > world.runBlend ? 13.5 : 9.0;
    world.runBlend += (runTarget - world.runBlend) * (1 - Math.exp(-runBlendRate * step));
    world.runBlend = clamp(world.runBlend, 0, 1);
    // Compromisso de sprint: após ~1 s de Shift em movimento, a pré-corrida
    // vira corrida plena (animação + velocidade).
    if (runTarget > 0.5) {
      world.runHoldTime = (world.runHoldTime || 0) + step;
    } else {
      world.runHoldTime = Math.max(0, (world.runHoldTime || 0) - step * 2.8);
    }
    const sprintTarget = clamp(
      ((world.runHoldTime || 0) - (HERO_SPRINT_COMMIT - 0.15)) / 0.35,
      0, 1
    );
    const sprintBlendRate = sprintTarget > (world.sprintBlend || 0) ? 5.5 : 9.5;
    world.sprintBlend = (world.sprintBlend || 0) +
      (sprintTarget - (world.sprintBlend || 0)) * (1 - Math.exp(-sprintBlendRate * step));
    world.sprintBlend = clamp(world.sprintBlend, 0, 1);
    world.running = runTarget > 0.5;
    if (world.moving) {
      world.walk += step * 5.4; // fase legada, preservada para tronco e braços
      world.actualMoveSpeed = actualDistance / Math.max(step, 0.0001);
      const renderer = window.LimiarMagicTanker3D;
      const strideDistance = renderer?.getCycleDistance
        ? renderer.getCycleDistance(world.actualMoveSpeed, world.runBlend, world.sprintBlend)
        : 1.42 + (2.08 - 1.42) * world.runBlend * (0.55 + 0.45 * world.sprintBlend);
      world.walkPhase += actualDistance / Math.max(0.1, strideDistance) * Math.PI * 2;
    } else {
      world.actualMoveSpeed = 0;
      world.running = false;
    }

    if (clickMoveVector && world.moveOrder) {
      const order = world.moveOrder;
      const moved = dist(beforeX, beforeY, world.playerX, world.playerY);
      if (moved > .0005) {
        order.blockedFor = 0;
        order.lastX = world.playerX;
        order.lastY = world.playerY;
      } else {
        order.blockedFor = (order.blockedFor || 0) + step;
        if (order.blockedFor > .24) rebuildClickMoveOrder();
      }
    }

    // Durante o hit-stop, inimigos, dano, projéteis e timelines permanecem
    // congelados, mas o herói continua caminhando e a câmera o acompanha.
    if (locomotionOnly) {
      updateCameraFollow(step);
      const fitScale=clamp(Math.min(world.width/1050,world.height/610)*1.08,.58,1.18);
      world.cameraScale=clamp(fitScale*(world.cameraZoom||1.16),.48,1.68);
      updateCameraEdgePan(step);
      refreshWorldPointerWorld();
      updateHeldPointerMove();
      return;
    }

    updateActionCombat(step);
    if (HitStop.requestedActive(world.actionCombat)) { updateActionHUD(); return; }
    for (const e of [...world.enemies]) {
      if (HitStop.requestedActive(world.actionCombat)) break;
      if (e.dead) {
        if (!EnemyReactions.updateDeath(e,step)) world.enemies = world.enemies.filter(item => item !== e);
        continue;
      }
      updateEnemyActionStatuses(e,step);
      if (HitStop.requestedActive(world.actionCombat)) break;
      if (e.dead || e.hp <= 0) continue;
      if((e.stunTime||0)>0){
        e.stunTime=Math.max(0,e.stunTime-step);e.moving=false;e.phase=(e.phase||0)+step;e.walkPhase=(e.walkPhase||0)+step*.8;
        if(e.stunTime<=0&&e.speciesId==='brotling'&&e.brotlingAI){setBrotlingState(e,'recover',.35);e.brotlingAI.timer=.35;}
        else if(e.stunTime<=0&&e.attackState==='stunned'){e.attackState='recover';e.attackTimer=.35;}
        continue;
      }
      const reactionState = EnemyReactions.update(e,step);
      if (reactionState.locked) {
        e.moving = false;
        e.phase = (e.phase || 0) + step;
        e.walkPhase = (e.walkPhase || 0) + step * 1.35;
        continue;
      }
      const distanceToPlayer = dist(world.playerX, world.playerY, e.x, e.y);
      if (e.speciesId === 'brotling') updateBrotling(e, step, distanceToPlayer);
      else updateGenericEnemy(e, step, distanceToPlayer);
      if (!activeWorldView() || HitStop.requestedActive(world.actionCombat)) return;
    }

    world.nearest = nearestInteraction();
    if(world.pendingInteraction){
      const pending=world.pendingInteraction;
      const target=world.targets.find(item=>item.kind===pending.kind&&(item.id??null)===pending.id);
      if(!target)world.pendingInteraction=null;
      else if(dist(world.playerX,world.playerY,target.x,target.y)<=1.42){
        world.pendingInteraction=null;world.nearest={...target,d:dist(world.playerX,world.playerY,target.x,target.y)};worldInteract();
        if(!activeWorldView())return;
      }
    }
    if(world.moveMarker){world.moveMarker.life=Math.max(0,world.moveMarker.life-step);if(world.moveMarker.life<=0)world.moveMarker=null;}
    const prompt = $('#world-action-prompt');
    if (prompt) {
      if (world.nearest) {
        prompt.hidden = false;
        $('#world-action-title').textContent = world.nearest.label;
        $('#world-action-hint').textContent = world.nearest.hint;
      } else prompt.hidden = true;
    }
    updateCameraFollow(step);
    const fitScale=clamp(Math.min(world.width/1050,world.height/610)*1.08,.58,1.18);
    world.cameraScale=clamp(fitScale*(world.cameraZoom||1.16),.48,1.68);
    updateCameraEdgePan(step);
    // O cursor representa sempre a mesma posição da tela mesmo enquanto a câmera
    // acompanha o herói. Isso mantém mira, área prevista e RMB contínuo alinhados.
    refreshWorldPointerWorld();
    updateHeldPointerMove();
    world.transition = Math.max(0, world.transition - step * 1.7);
    updateActionHUD();
    if (performance.now() - world.lastSave > 1800) {
      world.lastSave = performance.now();
      saveWorldPosition();
    }
  }

  function startWorldAmbient() {
    if(!state.sound)return;
    try {
      const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
      audioContext=audioContext||new AC();const ctx=audioContext;if(ctx.state==='suspended')ctx.resume();
      if(world.ambient){updateWorldAmbient();return;}
      const master=ctx.createGain();master.gain.value=.0001;master.connect(ctx.destination);master.gain.setTargetAtTime(.018,ctx.currentTime,.8);
      const low=ctx.createOscillator(),mid=ctx.createOscillator(),filter=ctx.createBiquadFilter(),toneGain=ctx.createGain();
      low.type='triangle';low.frequency.value=48;mid.type='sine';mid.frequency.value=96;filter.type='lowpass';filter.frequency.value=180;toneGain.gain.value=.32;
      low.connect(filter);mid.connect(filter);filter.connect(toneGain);toneGain.connect(master);low.start();mid.start();
      const buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*.12;
      const noise=ctx.createBufferSource(),noiseFilter=ctx.createBiquadFilter(),noiseGain=ctx.createGain();noise.buffer=buffer;noise.loop=true;noiseFilter.type='lowpass';noiseFilter.frequency.value=520;noiseGain.gain.value=.08;noise.connect(noiseFilter);noiseFilter.connect(noiseGain);noiseGain.connect(master);noise.start();
      world.ambient={master,low,mid,filter,toneGain,noise,noiseFilter,noiseGain};updateWorldAmbient();
    }catch(err){console.debug('Ambiente procedural indisponível neste navegador.',err);}
  }
  function updateWorldAmbient() {
    if(!world.ambient||!audioContext)return;
    const id=world.map?.biome?.id||world.map?.theme||'castle';
    const base={castle:48,bosque:82,clareira:116,pantano:54,cume:69,mina:43,cratera:39,praia:96,recife:128,'falésias':62,dunas:58,oasis:88,ruinas:46,region:72,forest:82,mountain:67,coast:96,desert:58}[id]||58;
    const now=audioContext.currentTime;world.ambient.low.frequency.setTargetAtTime(base,now,1.2);world.ambient.mid.frequency.setTargetAtTime(base*2.02,now,1.4);
    world.ambient.noiseFilter.frequency.setTargetAtTime(id==='pantano'?310:id==='dunas'?760:id==='cume'?1100:480,now,1.3);
  }
  function stopWorldAmbient() {
    const a=world.ambient;if(!a)return;
    try{a.master.gain.setTargetAtTime(.0001,audioContext.currentTime,.18);window.setTimeout(()=>{try{a.low.stop();a.mid.stop();a.noise.stop();a.master.disconnect();}catch(_){}},900);}catch(_){}
    world.ambient=null;
  }
  const originalToggleSound=toggleSound;
  toggleSound=function(){originalToggleSound();if(state.sound)startWorldAmbient();else stopWorldAmbient();};

  function drawCapturedCursor(){
    if(!world.pointerLocked||!world.pointerInsideCanvas||!world.pointerHasPosition||!world.ctx)return;
    const ctx=world.ctx,x=world.pointerScreenX,y=world.pointerScreenY;
    ctx.save();ctx.translate(x,y);ctx.strokeStyle='rgba(10,14,16,.95)';ctx.lineWidth=3.2;ctx.beginPath();
    ctx.moveTo(-13,0);ctx.lineTo(-5,0);ctx.moveTo(5,0);ctx.lineTo(13,0);ctx.moveTo(0,-13);ctx.lineTo(0,-5);ctx.moveTo(0,5);ctx.lineTo(0,13);ctx.stroke();
    ctx.strokeStyle='#f5e6bd';ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(0,0,4,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#f5e6bd';ctx.beginPath();ctx.arc(0,0,1.2,0,Math.PI*2);ctx.fill();ctx.restore();
  }

  function renderWorldFrame(now) {
    if(!activeWorldView()||!world.canvas?.isConnected||!world.ctx)return;
    let ctx=world.ctx;const combat=world.actionCombat;
    // Reinicia também o estado interno do Canvas (transform, clip, alpha e filtros).
    // Um efeito que deixe um clip ativo não pode contaminar o próximo quadro nem
    // produzir rastros quando a câmera mostra as bordas/vazio do mapa.
    if(typeof ctx.reset==='function')ctx.reset();
    else{
      const canvas=ctx.canvas,width=canvas.width,height=canvas.height;
      canvas.width=width;canvas.height=height;
      ctx=world.ctx=canvas.getContext('2d',{alpha:false,desynchronized:true});
    }
    ctx.setTransform(world.dpr,0,0,world.dpr,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.filter='none';ctx.shadowBlur=0;ctx.shadowColor='transparent';ctx.setLineDash([]);
    ctx.fillStyle='#10191b';ctx.fillRect(0,0,world.width,world.height);
    ctx.save();
    if(state.settings?.screenShake!==false&&combat.shakeTime>0&&combat.shakeStrength>.1){const amount=combat.shakeStrength*(combat.shakeTime/.24);ctx.translate(Math.sin(now*.071)*amount,Math.cos(now*.083)*amount*.62);}
    drawGround();drawPropsAndActors();drawBasicAimPreview();drawMoveMarker();drawSkillAimPreview();drawActionEffects();drawLighting();
    if(world.transition>0){ctx.fillStyle=`rgba(3,8,11,${Math.min(.92,world.transition)})`;ctx.fillRect(0,0,world.width,world.height);}
    ctx.restore();drawHeroStatus();drawMinimap();updateWorldResourceFooter();drawCapturedCursor();
  }

  function worldFrame(now) {
    if(!activeWorldView()||!world.canvas?.isConnected)return stopWorldLoop();
    const overlayOpen=Boolean($('#overlay-root')?.innerHTML?.trim())||document.hidden||world.focusPaused;
    if(overlayOpen){
      if(document.pointerLockElement===world.canvas){try{document.exitPointerLock?.();}catch(_){}}
      WorldPersistence.pauseClock(world,now);
      worldKeys.clear();world.actionCombat.attackHeld=false;
      world.last=now;
      if((world.actionCombat.hitStopRemaining||0)>0)world.hitStopLastAt=now;
      // Modal e perda de foco congelam inclusive a duração visual do hit-stop.
      world.raf=requestAnimationFrame(worldFrame);
      return;
    }

    // Hit-stop congela o combate e a IA, mas não interrompe a locomoção do herói.
    // Isso evita que o personagem pare ao acertar um inimigo ou liberar uma magia.
    if(HitStop.holdFrame(world.actionCombat,world,now,WorldPersistence,false)){
      const movementDt=world.last?Math.min(48,now-world.last):16;
      world.last=now;
      updateWorld(movementDt,{locomotionOnly:true});
      renderWorldFrame(now);
      world.raf=requestAnimationFrame(worldFrame);
      return;
    }

    WorldPersistence.resumeClock(world,now);
    const dt=world.last?Math.min(48,now-world.last):16;world.last=now;world.time=WorldPersistence.readClock(world,now);
    updateWorld(dt);
    renderWorldFrame(now);
    world.raf=requestAnimationFrame(worldFrame);
  }

  function keyName(event){return String(event.key||'').toLowerCase();}
  document.addEventListener('keydown', event => {
    if(!activeWorldView()||!state.started||state.view==='battle'||$('#overlay-root')?.innerHTML?.trim())return;
    const key=keyName(event),editable=isEditableTarget(event.target),onControl=Boolean(event.target?.closest?.('button'));
    if(editable)return;
    if(key==='shift'){
      world.shiftHeld=true;
      event.preventDefault();event.stopImmediatePropagation();
      return;
    }
    if(key==='y'&&!onControl){event.preventDefault();event.stopImmediatePropagation();if(!event.repeat)toggleCameraLock();return;}
    if(['q','w','e','r'].includes(key)&&!onControl){
      event.preventDefault();event.stopImmediatePropagation();if(!event.repeat)useActionSkill(({q:1,w:2,e:3,r:4})[key]);return;
    }
    if(key==='a'&&!onControl){
      event.preventDefault();event.stopImmediatePropagation();if(!event.repeat)actionBasicAttack();return;
    }
    if(key===' '&&!onControl){event.preventDefault();event.stopImmediatePropagation();if(!event.repeat)worldInteract();return;}
    if(key==='1'&&!onControl){event.preventDefault();event.stopImmediatePropagation();if(!event.repeat)beginWorldConsumable('potion');return;}
    if(key==='2'&&!onControl){event.preventDefault();event.stopImmediatePropagation();if(!event.repeat)beginWorldConsumable('ether');return;}
    // WASD/setas continuam desativados. Shift é um modificador de corrida
    // enquanto há uma ordem de movimento por mouse ativa.
    if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(key)){
      event.preventDefault();event.stopImmediatePropagation();return;
    }
    if(key==='tab'){event.preventDefault();event.stopImmediatePropagation();if(!event.repeat)cycleActionTarget();return;}
    // Primeiro Escape apenas libera o Pointer Lock. Um segundo Escape abre a pausa.
    if(key==='escape'&&document.pointerLockElement===world.canvas){
      event.preventDefault();event.stopImmediatePropagation();
      try{document.exitPointerLock?.();}catch(_){}
      return;
    }
    if(key==='escape'&&$('#world-menu-panel')&&!$('#world-menu-panel').hidden){event.preventDefault();event.stopImmediatePropagation();$('#world-menu-panel').hidden=true;$('.world-gear-button')?.setAttribute('aria-expanded','false');return;}
    if(key==='enter'){
      if(onControl)return;event.preventDefault();event.stopImmediatePropagation();worldInteract();return;
    }
    if(key==='c'||key==='b'||key==='o'){
      if(onControl)return;event.preventDefault();event.stopImmediatePropagation();enterWorldView(key==='c'?'character':key==='b'?'bestiary':'workshop');return;
    }
    if(key==='escape'&&!onControl){event.preventDefault();event.stopImmediatePropagation();openPauseMenu?.();return;}
    if(key==='m'&&!onControl){event.preventDefault();event.stopImmediatePropagation();toggleSound();return;}
    if(key==='f'&&!onControl){event.preventDefault();event.stopImmediatePropagation();toggleFullscreen();return;}
    if(key==='j'&&!onControl){event.preventDefault();event.stopImmediatePropagation();exportSave();return;}
    if(key==='n'&&!onControl){event.preventDefault();event.stopImmediatePropagation();resetGame();return;}
  }, true);
  document.addEventListener('keyup', event => {
    const key=keyName(event);worldKeys.delete(key);
    if(key==='shift')world.shiftHeld=false;
    if(key==='a')world.actionCombat.attackHeld=false;
  });
  document.addEventListener('pointerlockchange',()=>{
    world.pointerLockRequested=false;
    world.pointerLocked=document.pointerLockElement===world.canvas;
    world.pointerLockedUiPress=null;
    if(world.pointerLocked){
      const rect=world.canvas.getBoundingClientRect();
      world.pointerVirtualX=clamp(Number.isFinite(world.pointerVirtualX)?world.pointerVirtualX:rect.left+world.width*.5,rect.left,rect.right);
      world.pointerVirtualY=clamp(Number.isFinite(world.pointerVirtualY)?world.pointerVirtualY:rect.top+world.height*.5,rect.top,rect.bottom);
      const local=Navigation.clientToCanvasPoint(world.pointerVirtualX,world.pointerVirtualY,rect,world.width,world.height);
      world.pointerScreenX=local.x;world.pointerScreenY=local.y;world.pointerHasPosition=true;world.pointerInsideCanvas=true;
      world.canvas.classList.add('pointer-locked');refreshWorldPointerWorld();
      showWorldMessage('MOUSE PRESO AO JOGO · ESC LIBERA.',1250);
    }else{
      world.canvas?.classList.remove('pointer-locked');world.rightMouseHeld=false;world.pointerId=null;
      world.cameraDragging=false;world.cameraDragPointerId=null;world.cameraPress=null;
      world.pointerInsideCanvas=false;world.pointerLockRequested=false;
      if(world.canvas)world.canvas.classList.remove('is-camera-dragging');
    }
  });
  document.addEventListener('pointerlockerror',()=>{
    world.pointerLockRequested=false;world.pointerLocked=false;
    showWorldMessage('CAPTURA DO MOUSE BLOQUEADA · CLIQUE NO JOGO PARA TENTAR NOVAMENTE.',1800);
  });
  // Retomar o foco do cursor ao continuar a jornada pelo menu de pausa.
  document.addEventListener('click',event=>{
    if(!activeWorldView()||!state.started||world.pointerLocked||$('#overlay-root')?.innerHTML?.trim())return;
    if(event.target?.closest?.('[data-action="pause-resume"]'))requestWorldPointerLock(event,null);
  },true);

  // Solicita Pointer Lock no início do gesto, antes que o handler do Canvas
  // cancele o Pointer Event. Depois da captura, usa os eventos clássicos do mouse.
  window.addEventListener('pointerdown',event=>{
    if(world.pointerLocked||!activeWorldView()||!state.started||!world.canvas||event.target!==world.canvas)return;
    if(event.button!==0&&event.button!==1&&event.button!==2)return;
    const rect=world.canvas.getBoundingClientRect();
    const local=Navigation.clientToCanvasPoint(event.clientX,event.clientY,rect,world.width,world.height);
    requestWorldPointerLock(event,local);
  },true);
  window.addEventListener('mousedown',event=>{if(world.pointerLocked)handleWorldPointerDown(event);},true);
  window.addEventListener('mousemove',event=>{if(world.pointerLocked)handleWorldPointerMove(event);},true);
  window.addEventListener('mouseup',event=>{if(world.pointerLocked)handleWorldPointerUp(event);},true);
  window.addEventListener('pointermove',handleWorldPointerMove,true);
  window.addEventListener('pointerup',handleWorldPointerUp,true);
  window.addEventListener('pointercancel',event=>{handleWorldPointerUp(event);world.actionCombat.attackHeld=false;},true);
  window.addEventListener('blur', () => {
    if(document.pointerLockElement===world.canvas){try{document.exitPointerLock?.();}catch(_){}}
    const now=performance.now();
    worldKeys.clear();world.shiftHeld=false;world.running=false;world.runBlend=0;world.sprintBlend=0;world.runHoldTime=0;world.actionCombat.attackHeld=false;world.rightMouseHeld=false;world.pointerId=null;world.cameraDragging=false;world.cameraDragPointerId=null;world.cameraPress=null;world.canvas?.classList.remove('is-camera-dragging');world.focusPaused=true;
    if(HitStop.requestedActive(world.actionCombat))world.hitStopLastAt=now;
    WorldPersistence.pauseClock(world,now);
  });
  window.addEventListener('focus', () => {
    const now=performance.now();
    worldKeys.clear();world.shiftHeld=false;world.running=false;world.runBlend=0;world.sprintBlend=0;world.runHoldTime=0;world.actionCombat.attackHeld=false;world.rightMouseHeld=false;world.pointerId=null;world.cameraDragging=false;world.cameraDragPointerId=null;world.cameraPress=null;world.canvas?.classList.remove('is-camera-dragging');world.focusPaused=false;world.last=now;
    if(HitStop.requestedActive(world.actionCombat)){WorldPersistence.pauseClock(world,now);world.hitStopLastAt=now;}
    else if(!$('#overlay-root')?.innerHTML?.trim())WorldPersistence.resumeClock(world,now);
  });
  document.addEventListener('visibilitychange',()=>{
    const now=performance.now();
    if(document.hidden){if(document.pointerLockElement===world.canvas){try{document.exitPointerLock?.();}catch(_){}}worldKeys.clear();world.shiftHeld=false;world.running=false;world.runBlend=0;world.sprintBlend=0;world.runHoldTime=0;world.actionCombat.attackHeld=false;world.rightMouseHeld=false;world.pointerId=null;world.cameraDragging=false;world.cameraDragPointerId=null;world.cameraPress=null;world.canvas?.classList.remove('is-camera-dragging');world.focusPaused=true;if(HitStop.requestedActive(world.actionCombat))world.hitStopLastAt=now;WorldPersistence.pauseClock(world,now);}
    else{world.focusPaused=false;world.last=now;if(HitStop.requestedActive(world.actionCombat)){WorldPersistence.pauseClock(world,now);world.hitStopLastAt=now;}else if(!$('#overlay-root')?.innerHTML?.trim())WorldPersistence.resumeClock(world,now);}
  });

  document.addEventListener('keydown', event => {
    if(!['character','bestiary','workshop'].includes(state.view))return;
    if(event.key==='Escape'&&!$('#overlay-root')?.innerHTML){
      event.preventDefault();event.stopImmediatePropagation();const back=state.exploreReturnView&&WORLD_VIEWS.has(state.exploreReturnView)?state.exploreReturnView:'castle';state.view=back;state.exploreReturnView=null;renderApp();
    }
  }, true);

  document.addEventListener('click', event => {
    const button=event.target.closest('[data-action]');if(!button)return;
    const a=button.dataset.action;
    if(a==='world-menu-toggle'){const panel=$('#world-menu-panel'),gear=$('.world-gear-button');if(panel){panel.hidden=!panel.hidden;gear?.setAttribute('aria-expanded',String(!panel.hidden));if(!panel.hidden)playSound('tap');}return;}
    if(a==='action-basic'){actionBasicAttack();return;}
    else if(a==='action-skill'){useActionSkill(Number(button.dataset.id));return;}
    else if(a==='use-consumable'){beginWorldConsumable(button.dataset.id);return;}
    else if(a==='world-character')enterWorldView('character');
    else if(a==='world-bestiary')enterWorldView('bestiary');
    else if(a==='world-workshop')enterWorldView('workshop');
    else if(a==='world-export')exportSave();
    else if(a==='world-reset')resetGame();
  });

  document.addEventListener('pointerdown',event=>{const panel=$('#world-menu-panel'),utility=$('.world-utility');if(panel&&!panel.hidden&&!utility?.contains(event.target)){panel.hidden=true;$('.world-gear-button')?.setAttribute('aria-expanded','false');}});

  // Persist the exact position before opening character/bestiary/workshop pages.
  window.addEventListener('pagehide', saveWorldPosition);
  window.addEventListener('beforeunload', saveWorldPosition);

  // Resume a saved world position and replace the prototype's menu-style maps.
  if(state.view==='battle'&&state.started){
    const returnView=state.battle?.returnView;state.view=['castle','region','biome'].includes(returnView)?returnView:'biome';state.battle=null;saveState();
  }
  if(activeWorldView()&&state.started){
    state.exploration ||= {positions:{},defeated:{}};
    state.exploration.positions ||= {};
    state.exploration.defeated ||= {};
    // Rotação de câmera reservada para uma mecânica futura de confusão em boss fights.
    state.exploration.cameraQuarter = 0;
  }
  window.LimiarWorldAPI = Object.freeze({ save: saveWorldPosition });
  renderApp();
})();
