import { CANVAS_H, CANVAS_W } from '../config/constants';
import {
  PRIMARY_ORDER,
  PRIMARY_WEAPONS,
  SECONDARY_ORDER,
  SECONDARY_WEAPONS,
} from '../config/weapons';
import { showBanner, triggerRadialImpactFlash, type GameState } from '../game/gameState';
import { audioSys } from '../systems/audioSystem';
import {
  addScore,
  addUltCharge,
  getGrazeRadius,
  getUltDmgMul,
  triggerBulletGraze,
} from '../systems/grazeFeverSystem';
import { saveSys } from '../systems/saveSystem';
import {
  getChipCoinMul,
  getChipDodgeBonus,
  getChipItemMagnetMul,
  rollChipCrit,
  tryTriggerChainLightning,
} from '../systems/tacticalChipSystem';
import { applyDamageToBoss, applyDamageToBossTurret } from './boss';
import { applyDamageToEnemy, handleDynamicEventEnemyKill } from './enemy';
import { applyDamageToMiniBoss } from './miniBoss';
import {
  spawnArmorHitFX,
  spawnBigExplosion,
  spawnExplosion,
  spawnFloatText,
  spawnShockwave,
  type EnemyEntity,
  type GamePools,
} from './pools';

export interface Point2D {
  x: number;
  y: number;
}

export function getOrbitPodPositions(state: GameState): Point2D[] {
  const p = state.player;
  const count = p.weaponLv >= 4 ? 4 : p.weaponLv >= 2 ? 3 : 2;
  const res: Point2D[] = [];
  for (let i = 0; i < count; i++) {
    const a = p.orbitAngle + ((Math.PI * 2) / count) * i;
    res.push({ x: p.x + Math.cos(a) * 46, y: p.y + Math.sin(a) * 46 });
  }
  return res;
}

export function firePrimaryWeapon(
  state: GameState,
  pools: GamePools,
  onUltChanged: () => void
): number {
  const p = state.player;
  const lv = p.weaponLv;
  // Trigger nose-cone muzzle flash matching the active primary weapon color
  p.muzzleFlashTimer = 0.065;
  p.muzzleFlashColor = PRIMARY_WEAPONS[p.primary].color;

  if (p.primary === 'vulcan') {
    // 1. 紅・火神散彈：【廣角壓制＋近距貼臉暴擊 +45%】
    const anglesMap: Record<number, number[]> = {
      1: [-0.08, 0, 0.08],
      2: [-0.16, -0.08, 0, 0.08, 0.16],
      3: [-0.22, -0.14, -0.07, 0, 0.07, 0.14, 0.22],
      4: [-0.28, -0.21, -0.14, -0.07, 0, 0.07, 0.14, 0.21, 0.28],
      5: [-0.35, -0.28, -0.21, -0.14, -0.07, 0, 0.07, 0.14, 0.21, 0.28, 0.35],
    };
    const spd = 860 + lv * 22;
    for (const ang of anglesMap[lv] || anglesMap[1]) {
      pools.pBullets.spawn((b) => {
        b.x = p.x + 24;
        b.y = p.y;
        b.vx = Math.cos(ang) * spd;
        b.vy = Math.sin(ang) * spd;
        b.dmg = 1.35 + lv * 0.14;
        b.type = 'vulcan';
        b.r = 5;
        b.life = 1.8;
        b.pierce = false;
        b.hitIds = null;
        b.aoe = 0;
        b.burn = 0;
        b.pierceDef = 0;
        b.color = '#38bdf8';
      });
    }
    audioSys.shoot();
    return [0.16, 0.14, 0.122, 0.105, 0.088][lv - 1];
  }

  if (p.primary === 'laser') {
    // 2. 藍・電漿雷射：【高傷貫穿＋無視魔王 35% 裝甲防禦！】
    const offsets =
      lv === 1 ? [0] : lv <= 3 ? [-7, 7] : lv === 4 ? [-10, 0, 10] : [-12, -4, 4, 12];
    const beamDmg = 1.45 + lv * 0.28;
    const beamR = 4.2 + lv * 0.35;
    for (const oy of offsets) {
      pools.pBullets.spawn((b) => {
        b.x = p.x + 26;
        b.y = p.y + oy;
        b.vx = 1180;
        b.vy = 0;
        b.dmg = beamDmg;
        b.type = 'laser';
        b.r = beamR;
        b.life = 1.2;
        b.pierce = true;
        b.hitIds = new Set();
        b.aoe = 0;
        b.burn = 0;
        b.pierceDef = 0.35;
        b.color = '#38bdf8';
      });
    }
    audioSys.laser();
    return [0.175, 0.155, 0.138, 0.12, 0.102][lv - 1];
  }

  if (p.primary === 'lightning') {
    // 3. 紫・脈衝電弧：【全屏自動連鎖＋感電麻痺減速 25%】
    const maxTargets = 2 + lv;
    type TargetCandidate =
      | { kind: 'enemy'; ref: EnemyEntity; x: number; y: number; d: number }
      | { kind: 'miniboss'; x: number; y: number; d: number }
      | { kind: 'boss'; x: number; y: number; d: number }
      | { kind: 'turret'; turretIdx: 0 | 1; x: number; y: number; d: number };

    const candidates: TargetCandidate[] = [];
    pools.enemies.forEachActive((e) => {
      if (e.x > p.x - 120 && e.x < CANVAS_W + 20) {
        candidates.push({
          kind: 'enemy',
          ref: e,
          x: e.x,
          y: e.y,
          d: Math.hypot(e.x - p.x, e.y - p.y),
        });
      }
    });
    if (state.miniBoss && !state.miniBoss.retreating) {
      const mb = state.miniBoss;
      candidates.push({
        kind: 'miniboss',
        x: mb.x,
        y: mb.y,
        d: Math.hypot(mb.x - p.x, mb.y - p.y),
      });
    }
    if (state.boss && !state.boss.dying) {
      const bs = state.boss;
      for (const turret of bs.turrets) {
        if (!turret.destroyed) {
          const tx = bs.x + turret.ox;
          const ty = bs.y + turret.oy;
          candidates.push({
            kind: 'turret',
            turretIdx: turret.id,
            x: tx,
            y: ty,
            d: Math.hypot(tx - p.x, ty - p.y),
          });
        }
      }
      candidates.push({
        kind: 'boss',
        x: bs.x,
        y: bs.y,
        d: Math.hypot(bs.x - p.x, bs.y - p.y),
      });
    }
    candidates.sort((a, b) => a.d - b.d);

    let prevX = p.x + 24;
    let prevY = p.y;
    const picked = candidates.slice(0, maxTargets);
    if (picked.length > 0) {
      const baseDmg = 2.6 + lv * 0.72;
      for (const t of picked) {
        state.lightningArcs.push({
          x1: prevX,
          y1: prevY,
          x2: t.x,
          y2: t.y,
          life: 0.13,
        });
        const crit = rollChipCrit(state, pools, baseDmg, t.x, t.y);
        spawnArmorHitFX(pools, t.x, t.y, crit.isCrit ? '#facc15' : '#e879f9', 3);
        spawnExplosion(pools, t.x, t.y, 2, '#c084fc', 110);
        if (t.kind === 'boss') {
          applyDamageToBoss(
            state,
            crit.dmg * 1.2,
            false,
            0.1,
            crit.isCrit,
            pools,
            t.x,
            t.y,
            crit.isCrit && t.d < 235
          );
        } else if (t.kind === 'miniboss') {
          applyDamageToMiniBoss(state, pools, crit.dmg * 1.15, false, 0.1, onUltChanged);
        } else if (t.kind === 'turret') {
          applyDamageToBossTurret(state, pools, t.turretIdx, crit.dmg * 1.15, false, 0.1, onUltChanged);
        } else {
          applyDamageToEnemy(state, pools, t.ref, crit.dmg, 0, 1.8, onUltChanged);
        }
        prevX = t.x;
        prevY = t.y;
      }
    } else {
      state.lightningArcs.push({
        x1: p.x + 24,
        y1: p.y,
        x2: p.x + 220,
        y2: p.y + (Math.random() - 0.5) * 70,
        life: 0.1,
      });
    }
    audioSys.zap();
    return [0.21, 0.185, 0.16, 0.138, 0.112][lv - 1];
  }

  if (p.primary === 'wave') {
    // 4. 綠・重裝波動砲：【超寬穿透月牙波＋震碎小型敵方子彈（攻防一體）！】
    const count = lv >= 4 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const oy = count === 2 ? (i === 0 ? -20 : 20) : 0;
      pools.pBullets.spawn((b) => {
        b.x = p.x + 26;
        b.y = p.y + oy;
        b.vx = 700 + lv * 25;
        b.vy = 0;
        b.dmg = 2.9 + lv * 0.82;
        b.type = 'wave';
        b.r = 20 + lv * 6;
        b.life = 1.8;
        b.pierce = true;
        b.hitIds = new Set();
        b.aoe = 0;
        b.burn = 0;
        b.pierceDef = 0.15;
        b.color = '#4ade80';
      });
    }
    audioSys.wave();
    return [0.27, 0.24, 0.21, 0.175, 0.145][lv - 1];
  }

  if (p.primary === 'magma') {
    // 5. 橘・爆裂火球：【大範圍衝擊波 AoE ＋ 4層可疊加高傷燃燒！】
    const angles =
      lv === 1
        ? [0]
        : lv === 2
          ? [-0.08, 0.08]
          : lv === 3
            ? [-0.14, 0, 0.14]
            : [-0.2, -0.07, 0.07, 0.2];
    for (const ang of angles) {
      pools.pBullets.spawn((b) => {
        b.x = p.x + 22;
        b.y = p.y;
        b.vx = Math.cos(ang) * (530 + lv * 20);
        b.vy = Math.sin(ang) * (530 + lv * 20);
        b.dmg = 3.4 + lv * 0.78;
        b.type = 'magma';
        b.r = 9 + lv;
        b.life = 2.2;
        b.pierce = false;
        b.hitIds = null;
        b.aoe = 70 + lv * 14;
        b.burn = 3.2;
        b.pierceDef = 0;
        b.color = '#fb923c';
      });
    }
    audioSys.magma();
    return [0.33, 0.29, 0.25, 0.21, 0.175][lv - 1];
  }

  return 0.15;
}

export function fireSecondaryWeapon(state: GameState, pools: GamePools): number {
  const p = state.player;
  const lv = p.weaponLv;

  if (p.secondary === 'homing') {
    [-17, 17].forEach((oy) =>
      pools.pBullets.spawn((b) => {
        b.x = p.x + 6;
        b.y = p.y + oy;
        b.vx = 240;
        b.vy = oy * 3.2;
        b.dmg = 2.4 + lv * 0.3;
        b.type = 'missile';
        b.r = 6;
        b.life = 3.0;
        b.pierce = false;
        b.hitIds = null;
        b.aoe = 0;
        b.burn = 0;
        b.pierceDef = 0;
        b.color = '#38bdf8';
      })
    );
    audioSys.missile();
    return 0.75;
  }

  if (p.secondary === 'nuke_missile') {
    pools.pBullets.spawn((b) => {
      b.x = p.x + 18;
      b.y = p.y;
      b.vx = 360;
      b.vy = 0;
      b.dmg = 6.5 + lv * 1.4;
      b.type = 'nuke_m';
      b.r = 9;
      b.life = 3.0;
      b.pierce = false;
      b.hitIds = null;
      b.aoe = 115;
      b.burn = 0;
      b.pierceDef = 0;
      b.color = '#fbbf24';
    });
    audioSys.magma();
    return 1.2;
  }

  if (p.secondary === 'orbit') {
    for (const pod of getOrbitPodPositions(state)) {
      pools.pBullets.spawn((b) => {
        b.x = pod.x + 10;
        b.y = pod.y;
        b.vx = 840;
        b.vy = 0;
        b.dmg = 1.2;
        b.type = 'pod_shot';
        b.r = 4;
        b.life = 1.5;
        b.pierce = false;
        b.hitIds = null;
        b.aoe = 0;
        b.burn = 0;
        b.pierceDef = 0;
        b.color = '#4ade80';
      });
    }
    return 0.3;
  }

  if (p.secondary === 'diagonal') {
    [-0.78, 0.78].forEach((ang) =>
      pools.pBullets.spawn((b) => {
        b.x = p.x + 8;
        b.y = p.y;
        b.vx = Math.cos(ang) * 760;
        b.vy = Math.sin(ang) * 760;
        b.dmg = 2.2 + lv * 0.35;
        b.type = 'diag';
        b.r = 5;
        b.life = 1.6;
        b.pierce = false;
        b.hitIds = null;
        b.aoe = 0;
        b.burn = 0;
        b.pierceDef = 0;
        b.color = '#c084fc';
      })
    );
    return 0.3;
  }

  if (p.secondary === 'rear') {
    let rearTarget: EnemyEntity | null = null;
    let minD = 999999;
    pools.enemies.forEachActive((e) => {
      if (e.x < p.x + 40) {
        const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
        if (d < minD) {
          minD = d;
          rearTarget = e;
        }
      }
    });
    const lockedRear = rearTarget as EnemyEntity | null;
    const baseAng = lockedRear
      ? Math.atan2(lockedRear.y - p.y, lockedRear.x - p.x)
      : Math.PI;
    [-0.18, 0, 0.18].forEach((da) =>
      pools.pBullets.spawn((b) => {
        b.x = p.x - 18;
        b.y = p.y;
        b.vx = Math.cos(baseAng + da) * 720;
        b.vy = Math.sin(baseAng + da) * 720;
        b.dmg = 2.0 + lv * 0.3;
        b.type = 'rear';
        b.r = 5;
        b.life = 1.4;
        b.pierce = false;
        b.hitIds = null;
        b.aoe = 0;
        b.burn = 0;
        b.pierceDef = 0;
        b.color = '#f472b6';
      })
    );
    return 0.36;
  }

  return 0.6;
}

export function triggerUlt(
  state: GameState,
  pools: GamePools,
  onUltChanged: () => void
): boolean {
  const p = state.player;
  if (p.ultStocks <= 0 || state.ultActive) return false;
  p.ultStocks--;
  onUltChanged();

  if (p.ultType === 'nuke') {
    p.invuln = Math.max(p.invuln, 1.8);
    const nx = Math.min(CANVAS_W - 140, p.x + 220);
    const ny = p.y;
    state.ultActive = {
      type: 'nuke',
      x: nx,
      y: ny,
      r: 10,
      maxR: 820,
      delay: 0.35,
      exploded: false,
    };
    triggerRadialImpactFlash(state, p.x + 24, p.y, '#fbbf24', 0.24, 14, 0.055, 0.02);
    spawnShockwave(pools, p.x + 24, p.y, 120, '#fde047');
    audioSys.laserWarn();
  } else if (p.ultType === 'beam') {
    p.invuln = Math.max(p.invuln, 3.2);
    state.ultActive = { type: 'beam', timer: 3.0, maxTimer: 3.0, tickCd: 0 };
    triggerRadialImpactFlash(state, p.x + 36, p.y, '#38bdf8', 0.38, 22, 0.085, 0.036);
    spawnShockwave(pools, p.x + 32, p.y, 190, '#38bdf8');
    spawnShockwave(pools, p.x + 32, p.y, 110, '#ffffff');
    audioSys.subBassBoom(1.0);
    audioSys.bossLaser();
  } else if (p.ultType === 'emp') {
    p.invuln = Math.max(p.invuln, 2.2);
    state.ultActive = { type: 'emp', timer: 1.0, maxTimer: 1.0, r: 10, maxR: 1100 };
    triggerRadialImpactFlash(state, p.x, p.y, '#c084fc', 0.4, 24, 0.09, 0.038);
    spawnShockwave(pools, p.x, p.y, 260, '#c084fc');
    spawnShockwave(pools, p.x, p.y, 150, '#ffffff');
    audioSys.emp();
    pools.eBullets.forEachActive((b) => {
      pools.items.spawn((it) => {
        it.x = b.x;
        it.y = b.y;
        it.vx = 0;
        it.vy = 0;
        it.type = 'C';
        it.subIdx = 0;
        it.t = 0;
      });
      b.active = false;
    });
    pools.enemies.forEachActive((e) => {
      spawnExplosion(pools, e.x, e.y, 10, '#c084fc', 180);
      pools.items.spawn((it) => {
        it.x = e.x;
        it.y = e.y;
        it.vx = 0;
        it.vy = 0;
        it.type = 'C';
        it.subIdx = 0;
        it.t = 0;
      });
      e.active = false;
      if (!handleDynamicEventEnemyKill(state, pools, e, onUltChanged)) {
        addScore(state, e.sizeClass === 'medium' ? 500 : 180);
      }
    });
    pools.hazards.clear();
    if (state.miniBoss && !state.miniBoss.retreating) {
      const ultMul = getUltDmgMul(state);
      state.miniBoss.shield = 0;
      state.miniBoss.stunTimer = 1.8;
      applyDamageToMiniBoss(
        state,
        pools,
        Math.round(state.miniBoss.maxHp * 0.25 * ultMul),
        true,
        0.4,
        onUltChanged
      );
    }
    if (state.boss && !state.boss.dying) {
      const ultMul = getUltDmgMul(state);
      state.boss.shield = 0;
      state.boss.hp -= Math.round(state.boss.maxHp * 0.09 * ultMul);
      state.boss.stunTimer = 2.2;
      state.boss.hitFlash = 0.35;
    }
  }
  return true;
}

/**
 * Converts a single enemy bullet into a homing counter-missile aimed at the nearest enemy/boss,
 * restores +15% Ultimate charge on activation, plays crisp reflect SFX, and triggers micro hit-stop.
 */
function reflectEnemyBullet(
  state: GameState,
  pools: GamePools,
  bx: number,
  by: number,
  onUltChanged: () => void
): void {
  const p = state.player;
  // Find nearest enemy / mini-boss / boss turret / boss for initial launch direction
  let tx = CANVAS_W - 160;
  let ty = by;
  let minD = 999999;
  pools.enemies.forEachActive((e) => {
    const d = (e.x - bx) ** 2 + (e.y - by) ** 2;
    if (d < minD) {
      minD = d;
      tx = e.x;
      ty = e.y;
    }
  });
  if (state.miniBoss && !state.miniBoss.retreating) {
    const d = (state.miniBoss.x - bx) ** 2 + (state.miniBoss.y - by) ** 2;
    if (d < minD) {
      minD = d;
      tx = state.miniBoss.x;
      ty = state.miniBoss.y;
    }
  }
  if (state.boss && !state.boss.dying) {
    const bs = state.boss;
    for (const turret of bs.turrets) {
      if (!turret.destroyed) {
        const ttx = bs.x + turret.ox;
        const tty = bs.y + turret.oy;
        const d = (ttx - bx) ** 2 + (tty - by) ** 2;
        if (d < minD) {
          minD = d;
          tx = ttx;
          ty = tty;
        }
      }
    }
    const d = (bs.x - bx) ** 2 + (bs.y - by) ** 2;
    if (d < minD) {
      tx = bs.x;
      ty = bs.y;
    }
  }

  const launchAng = Math.atan2(ty - by, tx - bx) + (Math.random() - 0.5) * 0.35;
  const initSpd = 460;
  pools.pBullets.spawn((pb) => {
    pb.x = bx;
    pb.y = by;
    pb.vx = Math.cos(launchAng) * initSpd;
    pb.vy = Math.sin(launchAng) * initSpd;
    pb.dmg = 4.6 + p.weaponLv * 0.9;
    pb.type = 'reflect_missile';
    pb.r = 6.5;
    pb.life = 3.2;
    pb.pierce = false;
    pb.hitIds = null;
    pb.aoe = 0;
    pb.burn = 0;
    pb.pierceDef = 0.25;
    pb.color = '#22d3ee';
  });

  spawnArmorHitFX(pools, bx, by, '#67e8f9', 5);
  spawnShockwave(pools, bx, by, 34, '#22d3ee');
  p.reflectFlash = 0.22;
  audioSys.phaseReflectPing();
  addScore(state, 120);

  if (!p.reflectUltGranted) {
    p.reflectUltGranted = true;
    addUltCharge(state, 15, onUltChanged);
    state.hitStopTimer = Math.max(state.hitStopTimer, 0.052);
    state.cameraZoomKick = Math.max(state.cameraZoomKick, 0.015);
    state.shake = Math.max(state.shake, 5.5);
    spawnFloatText(pools, p.x, p.y - 34, '🛡 REFLECT! +15% ULT', '#67e8f9', 1.2);
  } else {
    // Extra reflected bullets in the same volley still grant bonus charge & score
    addUltCharge(state, 1.5, onUltChanged);
  }
}

/**
 * Active Tactical Skill: 【相位反射衝刺（Phase Reflect）】 (5s CD)
 * - Grants 0.6s invulnerability + afterimage phase flash
 * - Expands a 130px energy reflection field converting enemy bullets into homing counter-missiles
 */
export function triggerPhaseReflect(
  state: GameState,
  pools: GamePools,
  moveDirX: number,
  moveDirY: number,
  onUltChanged: () => void,
  onReflectChanged?: () => void
): boolean {
  const p = state.player;
  if (p.reflectCd > 0 || p.reflectTimer > 0) return false;

  const startX = p.x;
  const startY = p.y;
  const cdMul = Math.max(0.5, 1 - saveSys.getUpg('phase_cd') * 0.1);
  const fullCd = p.reflectMaxCd * cdMul;
  p.reflectCd = fullCd;
  p.reflectTimer = p.reflectMaxTimer;
  p.invuln = Math.max(p.invuln, p.reflectMaxTimer);
  p.reflectFlash = 0.24;
  p.reflectUltGranted = false;

  // Precision Phase Reflect (bullet imminent within 34px)
  let imminentBullet = false;
  pools.eBullets.forEachActive((eb) => {
    if (!imminentBullet && Math.hypot(eb.x - p.x, eb.y - p.y) <= 34 + eb.r) {
      imminentBullet = true;
    }
  });
  if (imminentBullet) {
    state.slowMoTimer = 0.35;
    state.slowMoScale = 0.45;
    p.reflectCd = Math.max(0, p.reflectCd - fullCd * 0.2);
    for (let k = -1; k <= 1; k++) {
      const ang = k * 0.22;
      pools.pBullets.spawn((pb) => {
        pb.x = p.x + 14;
        pb.y = p.y;
        pb.vx = Math.cos(ang) * 760;
        pb.vy = Math.sin(ang) * 760;
        pb.dmg = 5.5 + p.weaponLv * 1.1;
        pb.type = 'drone_bolt';
        pb.r = 6;
        pb.life = 1.6;
        pb.pierce = true;
        pb.hitIds = new Set();
        pb.aoe = 0;
        pb.burn = 0;
        pb.pierceDef = 0.5;
        pb.color = '#38bdf8';
      });
    }
    spawnFloatText(pools, p.x, p.y - 26, '⚡ JUST REFLECT! CD-20%', '#38bdf8', 1.25);
  }

  // Tactical phase blink along held direction (or phase-echo burst when stationary)
  const dirMag = Math.hypot(moveDirX, moveDirY);
  if (dirMag > 0.12) {
    const nx = moveDirX / dirMag;
    const ny = moveDirY / dirMag;
    const dashDist = 78;
    const endX = Math.max(28, Math.min(CANVAS_W - 40, startX + nx * dashDist));
    const endY = Math.max(26, Math.min(CANVAS_H - 26, startY + ny * dashDist));
    const ghosts = 5;
    for (let i = 0; i < ghosts; i++) {
      const t = i / ghosts;
      state.afterimages.push({
        x: startX + (endX - startX) * t,
        y: startY + (endY - startY) * t,
        bank: p.bank,
        life: 0.28 + t * 0.1,
        maxLife: 0.38,
        color: '#22d3ee',
      });
    }
    p.x = endX;
    p.y = endY;
    p.prevX = endX;
    p.prevY = endY;
  } else {
    // Stationary phase shimmer afterimages
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI * 0.5) * i + 0.4;
      state.afterimages.push({
        x: startX + Math.cos(a) * 14,
        y: startY + Math.sin(a) * 10,
        bank: p.bank,
        life: 0.3,
        maxLife: 0.3,
        color: '#22d3ee',
      });
    }
  }
  while (state.afterimages.length > 12) state.afterimages.shift();

  spawnShockwave(pools, p.x, p.y, p.reflectRadius, '#22d3ee');
  spawnShockwave(pools, p.x, p.y, p.reflectRadius * 0.58, '#e0f2fe');
  audioSys.phaseReflectCast();

  // Immediately convert any enemy bullets currently inside the 130px field
  pools.eBullets.forEachActive((b) => {
    if (Math.hypot(b.x - p.x, b.y - p.y) <= p.reflectRadius + b.r) {
      b.active = false;
      reflectEnemyBullet(state, pools, b.x, b.y, onUltChanged);
    }
  });

  onReflectChanged?.();
  return true;
}

export function damagePlayer(
  state: GameState,
  pools: GamePools,
  onGameOver: () => void
): void {
  const p = state.player;
  const defLv = saveSys.getUpg('def');
  const dodgeRate =
    defLv * 0.03 + (state.selectedShip === 'emerald' ? 0.12 : 0) + getChipDodgeBonus(state);
  if (dodgeRate > 0 && Math.random() < dodgeRate) {
    p.invuln = 0.9;
    audioSys.shieldBlock();
    spawnExplosion(pools, p.x, p.y, 10, '#4ade80', 150);
    spawnFloatText(pools, p.x, p.y - 16, '🛡 格擋!', '#4ade80');
    showBanner(state, '🛡 力場防禦格擋傷害！');
    return;
  }
  p.hp--;
  state.stageTookDamage = true;
  p.invuln = 2.0 + defLv * 0.1;
  p.hitShakeTimer = 0.3;
  p.hitFlashTimer = 0.3;
  state.combo = 0;
  state.comboTimer = 0;
  audioSys.explosion(true);
  spawnExplosion(pools, p.x, p.y, 16, '#38bdf8', 200);
  if (p.hp <= 0) {
    onGameOver();
  }
}

export function updateActiveUlt(
  state: GameState,
  pools: GamePools,
  dt: number,
  onUltChanged: () => void
): void {
  const u = state.ultActive;
  if (!u) return;
  const p = state.player;

  if (u.type === 'nuke') {
    if (u.delay > 0) u.delay = Math.max(0, u.delay - dt);
    if (u.delay <= 0) {
      if (!u.exploded) {
        u.exploded = true;
        triggerRadialImpactFlash(state, u.x, u.y, '#fde047', 0.46, 30, 0.1, 0.044);
        spawnBigExplosion(pools, u.x, u.y, '#fbbf24', 1.65);
        audioSys.nuke();
        pools.eBullets.clear();
        pools.hazards.clear();
        pools.enemies.forEachActive((e) => {
          spawnExplosion(pools, e.x, e.y, e.sizeClass === 'medium' ? 20 : 12, '#fbbf24', 220);
          e.active = false;
          if (!handleDynamicEventEnemyKill(state, pools, e, onUltChanged)) {
            addScore(state, e.sizeClass === 'medium' ? 500 : 150);
          }
        });
        if (state.miniBoss && !state.miniBoss.retreating) {
          state.miniBoss.shield = 0;
          applyDamageToMiniBoss(
            state,
            pools,
            78 * getUltDmgMul(state),
            true,
            0.35,
            onUltChanged
          );
        }
        if (state.boss && !state.boss.dying) {
          state.boss.shield = 0;
          applyDamageToBoss(state, 115 * getUltDmgMul(state), true, 0, false, pools);
          for (const turret of state.boss.turrets) {
            if (!turret.destroyed) {
              applyDamageToBossTurret(
                state,
                pools,
                turret.id,
                75 * getUltDmgMul(state),
                true,
                0,
                onUltChanged
              );
            }
          }
          state.boss.hitFlash = 0.28;
        }
      }
      u.r += 1600 * dt;
      if (u.r >= u.maxR) state.ultActive = null;
    }
  } else if (u.type === 'beam') {
    u.timer -= dt;
    state.shake = Math.max(state.shake, 7.5);
    const beamHalfH = 85;
    pools.eBullets.forEachActive((b) => {
      if (b.x > p.x && Math.abs(b.y - p.y) < beamHalfH + 15) {
        spawnExplosion(pools, b.x, b.y, 2, '#7dd3fc', 80);
        b.active = false;
      }
    });
    u.tickCd -= dt;
    if (u.tickCd <= 0) {
      u.tickCd = 0.08;
      pools.enemies.forEachActive((e) => {
        if (e.x > p.x && Math.abs(e.y - p.y) < beamHalfH + e.h * 0.5) {
          applyDamageToEnemy(state, pools, e, 14, 0, 0, onUltChanged);
        }
      });
      if (state.miniBoss && !state.miniBoss.retreating) {
        const mb = state.miniBoss;
        if (mb.x > p.x && Math.abs(mb.y - p.y) < beamHalfH + mb.h * 0.5) {
          applyDamageToMiniBoss(state, pools, 4.5 * getUltDmgMul(state), true, 0.2, onUltChanged);
        }
      }
      if (state.boss && !state.boss.dying) {
        const bs = state.boss;
        for (const turret of bs.turrets) {
          if (
            !turret.destroyed &&
            bs.x + turret.ox > p.x &&
            Math.abs(bs.y + turret.oy - p.y) < beamHalfH + 24
          ) {
            applyDamageToBossTurret(
              state,
              pools,
              turret.id,
              1.15 * getUltDmgMul(state),
              true,
              0,
              onUltChanged
            );
          }
        }
        if (bs.x > p.x && Math.abs(bs.y - p.y) < beamHalfH + bs.h * 0.5) {
          applyDamageToBoss(state, 1.35 * getUltDmgMul(state), true, 0, false, pools, bs.x - 45, p.y);
        }
      }
    }
    if (u.timer <= 0) state.ultActive = null;
  } else if (u.type === 'emp') {
    u.timer -= dt;
    u.r += 1400 * dt;
    if (u.timer <= 0) state.ultActive = null;
  }
}

export function updatePlayerBullets(
  state: GameState,
  pools: GamePools,
  dt: number,
  onUltChanged: () => void
): void {
  const p = state.player;
  const chainCallbacks = {
    damageEnemy: (enemy: EnemyEntity, dmg: number, shock: number) =>
      applyDamageToEnemy(state, pools, enemy, dmg, 0, shock, onUltChanged),
    damageMiniBoss: (dmg: number) =>
      applyDamageToMiniBoss(state, pools, dmg, false, 0, onUltChanged),
    damageBoss: (dmg: number) => applyDamageToBoss(state, dmg, false, 0, false, pools),
  };

  pools.pBullets.forEachActive((b) => {
    b.life -= dt;
    if (b.type === 'missile' || b.type === 'drone_bolt' || b.type === 'reflect_missile') {
      let target: { x: number; y: number } | null = null;
      let minD = 999999;
      pools.enemies.forEachActive((e) => {
        const d = (e.x - b.x) ** 2 + (e.y - b.y) ** 2;
        if (d < minD) {
          minD = d;
          target = e;
        }
      });
      if (state.miniBoss && !state.miniBoss.retreating) {
        const d = (state.miniBoss.x - b.x) ** 2 + (state.miniBoss.y - b.y) ** 2;
        if (d < minD) {
          minD = d;
          target = state.miniBoss;
        }
      }
      if (state.boss && !state.boss.dying) {
        const bs = state.boss;
        for (const turret of bs.turrets) {
          if (!turret.destroyed) {
            const tx = bs.x + turret.ox;
            const ty = bs.y + turret.oy;
            const d = (tx - b.x) ** 2 + (ty - b.y) ** 2;
            if (d < minD) {
              minD = d;
              target = { x: tx, y: ty };
            }
          }
        }
        const d = (bs.x - b.x) ** 2 + (bs.y - b.y) ** 2;
        if (d < minD) target = bs;
      }
      if (target) {
        const ang = Math.atan2(target.y - b.y, target.x - b.x);
        const steer = b.type === 'reflect_missile' ? 2450 : b.type === 'drone_bolt' ? 1850 : 1450;
        const maxSpd = b.type === 'reflect_missile' ? 760 : b.type === 'drone_bolt' ? 680 : 580;
        b.vx += Math.cos(ang) * steer * dt;
        b.vy += Math.sin(ang) * steer * dt;
        const mag = Math.hypot(b.vx, b.vy);
        if (mag > maxSpd) {
          b.vx = (b.vx / mag) * maxSpd;
          b.vy = (b.vy / mag) * maxSpd;
        }
      }
    }

    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.x > CANVAS_W + 40 || b.x < -40 || b.y < -40 || b.y > CANVAS_H + 40 || b.life <= 0) {
      b.active = false;
      return;
    }

    const triggerAoE = (cx: number, cy: number): void => {
      if (b.aoe <= 0) return;
      spawnShockwave(pools, cx, cy, b.aoe, b.color);
      spawnExplosion(pools, cx, cy, 12, b.color, 190);
      audioSys.explosion(b.type === 'nuke_m');
      pools.enemies.forEachActive((other) => {
        if (Math.hypot(other.x - cx, other.y - cy) < b.aoe) {
          applyDamageToEnemy(state, pools, other, b.dmg * 0.65, b.burn, 0, onUltChanged);
        }
      });
      if (state.miniBoss && !state.miniBoss.retreating) {
        if (Math.hypot(state.miniBoss.x - cx, state.miniBoss.y - cy) < b.aoe + 55) {
          applyDamageToMiniBoss(state, pools, b.dmg * 0.6, false, b.pierceDef || 0, onUltChanged);
        }
      }
      if (state.boss && !state.boss.dying) {
        const bs = state.boss;
        for (const turret of bs.turrets) {
          if (
            !turret.destroyed &&
            Math.hypot(bs.x + turret.ox - cx, bs.y + turret.oy - cy) < b.aoe + 28
          ) {
            applyDamageToBossTurret(state, pools, turret.id, b.dmg * 0.6, false, 0, onUltChanged);
          }
        }
        if (Math.hypot(bs.x - cx, bs.y - cy) < b.aoe + 75) {
          applyDamageToBoss(state, b.dmg * 0.55, false, 0, false, pools, cx, cy);
        }
      }
    };

    pools.enemies.forEachActive((e) => {
      if (!b.active) return;
      if (b.pierce && b.hitIds && b.hitIds.has(e.id)) return;
      const hitW = e.w * 0.55 + (b.type === 'wave' ? 10 : 0);
      const hitH = e.h * 0.55 + (b.type === 'wave' ? b.r : b.r * 0.5);
      if (Math.abs(b.x - e.x) < hitW && Math.abs(b.y - e.y) < hitH) {
        const isPointBlank = b.type === 'vulcan' && Math.hypot(e.x - p.x, e.y - p.y) < 175;
        const baseHitDmg = isPointBlank ? b.dmg * 1.45 : b.dmg;
        const crit = rollChipCrit(state, pools, baseHitDmg, e.x, e.y, isPointBlank);
        const isCritHit = crit.isCrit || isPointBlank;
        applyDamageToEnemy(state, pools, e, crit.dmg, b.burn, 0, onUltChanged);
        if (isCritHit) audioSys.critHit();
        if (isPointBlank && state.floatCd <= 0) {
          spawnFloatText(pools, e.x, e.y, 'CRIT!', '#fb923c');
          state.floatCd = 0.14;
        }
        tryTriggerChainLightning(state, pools, e.x, e.y, crit.dmg, e.id, chainCallbacks);
        if (b.pierce) {
          b.hitIds?.add(e.id);
          spawnArmorHitFX(pools, e.x, e.y, crit.isCrit ? '#facc15' : b.color, 3, b.vx, b.vy, b.x - e.x, b.y - e.y);
        } else {
          b.active = false;
          if (b.aoe > 0) {
            triggerAoE(b.x, b.y);
            spawnArmorHitFX(pools, b.x, b.y, b.color, 5, b.vx, b.vy, b.x - e.x, b.y - e.y);
          } else {
            const fxColor = crit.isCrit ? '#facc15' : isPointBlank ? '#f97316' : b.color;
            spawnArmorHitFX(pools, b.x, b.y, fxColor, isCritHit ? 6 : 4, b.vx, b.vy, b.x - e.x, b.y - e.y);
            spawnExplosion(
              pools,
              b.x,
              b.y,
              isCritHit ? 3 : 2,
              fxColor,
              95
            );
          }
        }
      }
    });

    // 命中懸賞精英戰艦（Mini-Boss）
    if (b.active && state.miniBoss && !state.miniBoss.retreating) {
      const mb = state.miniBoss;
      if (!(b.pierce && b.hitIds && b.hitIds.has('MINIBOSS'))) {
        const hitW = mb.w * 0.48 + (b.type === 'wave' ? 10 : 0);
        const hitH = mb.h * 0.48 + (b.type === 'wave' ? b.r : b.r * 0.5);
        if (Math.abs(b.x - mb.x) < hitW && Math.abs(b.y - mb.y) < hitH) {
          const isPointBlank = b.type === 'vulcan' && Math.hypot(mb.x - p.x, mb.y - p.y) < 195;
          const baseHitDmg = isPointBlank ? b.dmg * 1.45 : b.dmg;
          const crit = rollChipCrit(state, pools, baseHitDmg, b.x, b.y, isPointBlank);
          const isCritHit = crit.isCrit || isPointBlank;
          applyDamageToMiniBoss(state, pools, crit.dmg, false, b.pierceDef || 0, onUltChanged, isCritHit);
          if (isPointBlank && state.floatCd <= 0) {
            spawnFloatText(pools, b.x, b.y, 'CRIT!', '#fb923c');
            state.floatCd = 0.16;
          }
          tryTriggerChainLightning(state, pools, b.x, b.y, crit.dmg, 'MINIBOSS', chainCallbacks);
          const nx = b.x - mb.x;
          const ny = b.y - mb.y;
          if (b.pierce) {
            b.hitIds?.add('MINIBOSS');
            spawnArmorHitFX(pools, b.x, b.y, crit.isCrit ? '#facc15' : b.color, 5, b.vx, b.vy, nx, ny);
          } else {
            b.active = false;
            if (b.aoe > 0) {
              triggerAoE(b.x, b.y);
              spawnArmorHitFX(pools, b.x, b.y, b.color, 7, b.vx, b.vy, nx, ny);
            } else {
              spawnArmorHitFX(pools, b.x, b.y, isCritHit ? '#facc15' : b.color, isCritHit ? 7 : 5, b.vx, b.vy, nx, ny);
              spawnExplosion(pools, b.x, b.y, 2, b.color, 100);
            }
          }
        }
      }
    }

    // 命中發光毒孢
    if (b.active) {
      pools.hazards.forEachActive((h) => {
        if (!b.active || h.type !== 'spore') return;
        if (Math.hypot(b.x - h.x, b.y - h.y) < 20 + b.r) {
          h.hp -= b.dmg;
          h.hitFlash = 0.08;
          if (!b.pierce) b.active = false;
          if (h.hp <= 0) {
            h.active = false;
            spawnExplosion(pools, h.x, h.y, 10, '#4ade80', 140);
            audioSys.explosion(false);
            addScore(state, 220);
            addUltCharge(state, 5, onUltChanged);
          } else {
            audioSys.hit();
          }
        }
      });
    }

    // 綠・重裝波動砲特性：震碎前方小型敵彈
    if (b.active && b.type === 'wave') {
      pools.eBullets.forEachActive((eb) => {
        if (eb.r <= 6.8 && Math.abs(eb.x - b.x) < 16 && Math.abs(eb.y - b.y) < b.r * 0.78) {
          eb.active = false;
          spawnExplosion(pools, eb.x, eb.y, 2, '#4ade80', 80);
        }
      });
    }

    // 魔王部位破壞：優先檢測上下獨立副砲塔
    if (b.active && state.boss && !state.boss.dying) {
      const bs = state.boss;
      for (const turret of bs.turrets) {
        if (!b.active || turret.destroyed) continue;
        const hitKey = turret.id === 0 ? 'TURRET_0' : 'TURRET_1';
        if (b.pierce && b.hitIds && b.hitIds.has(hitKey)) continue;
        const tx = bs.x + turret.ox;
        const ty = bs.y + turret.oy;
        const hitH = 26 + (b.type === 'wave' ? b.r * 0.6 : b.r * 0.45);
        if (Math.abs(b.x - tx) < 30 + (b.type === 'wave' ? 10 : 0) && Math.abs(b.y - ty) < hitH) {
          const isPointBlank = b.type === 'vulcan' && Math.hypot(tx - p.x, ty - p.y) < 210;
          const baseHitDmg = isPointBlank ? b.dmg * 1.45 : b.dmg;
          const crit = rollChipCrit(state, pools, baseHitDmg, b.x, b.y, isPointBlank);
          const isCritHit = crit.isCrit || isPointBlank;
          applyDamageToBossTurret(
            state,
            pools,
            turret.id,
            crit.dmg,
            false,
            b.pierceDef || 0,
            onUltChanged,
            isCritHit
          );
          tryTriggerChainLightning(state, pools, b.x, b.y, crit.dmg, null, chainCallbacks);
          const nx = b.x - tx;
          const ny = b.y - ty;
          if (b.pierce) {
            b.hitIds?.add(hitKey);
            spawnArmorHitFX(pools, b.x, b.y, '#fbbf24', 5, b.vx, b.vy, nx, ny);
          } else {
            b.active = false;
            if (b.aoe > 0) {
              triggerAoE(b.x, b.y);
              spawnArmorHitFX(pools, b.x, b.y, '#fbbf24', 7, b.vx, b.vy, nx, ny);
            } else {
              spawnArmorHitFX(pools, b.x, b.y, isCritHit ? '#facc15' : '#fbbf24', isCritHit ? 8 : 6, b.vx, b.vy, nx, ny);
              spawnExplosion(pools, b.x, b.y, 2, '#fbbf24', 110);
            }
          }
        }
      }
    }

    if (b.active && state.boss && !state.boss.dying) {
      const bs = state.boss;
      if (!(b.pierce && b.hitIds && b.hitIds.has('BOSS'))) {
        const hitH = bs.h * 0.48 + (b.type === 'wave' ? b.r : 0);
        if (Math.abs(b.x - bs.x) < bs.w * 0.48 && Math.abs(b.y - bs.y) < hitH) {
          if (b.owner === 2) {
            state.bipolarP2HitAt = state.time;
          } else {
            state.bipolarP1HitAt = state.time;
          }
          const isCloseRange = Math.hypot(bs.x - p.x, bs.y - p.y) < 235;
          const isPointBlank = b.type === 'vulcan' && isCloseRange;
          const baseHitDmg = isPointBlank ? b.dmg * 1.45 : b.dmg;
          const crit = rollChipCrit(state, pools, baseHitDmg, b.x, b.y, isPointBlank);
          const isCritHit = crit.isCrit || isPointBlank || b.pierceDef >= 0.3;
          const isCloseCrit = isPointBlank || (crit.isCrit && isCloseRange);
          applyDamageToBoss(
            state,
            crit.dmg,
            false,
            b.pierceDef || 0,
            isCritHit,
            pools,
            b.x,
            b.y,
            isCloseCrit
          );
          if (state.floatCd <= 0 && bs.breakTimer <= 0) {
            if (isPointBlank) {
              spawnFloatText(pools, b.x, b.y, 'CRIT!', '#fb923c');
              state.floatCd = 0.16;
            } else if (b.pierceDef >= 0.3) {
              spawnFloatText(pools, b.x, b.y, '破甲!', '#38bdf8');
              state.floatCd = 0.22;
            }
          }
          tryTriggerChainLightning(state, pools, b.x, b.y, crit.dmg, 'BOSS', chainCallbacks);
          // Compute surface normal from boss center to impact point for physical incident-angle ricochet sparks
          const nx = b.x - bs.x;
          const ny = b.y - bs.y;
          if (b.pierce) {
            b.hitIds?.add('BOSS');
            spawnArmorHitFX(pools, b.x, b.y, crit.isCrit ? '#facc15' : b.color, 5, b.vx, b.vy, nx, ny);
          } else {
            b.active = false;
            if (b.aoe > 0) {
              triggerAoE(b.x, b.y);
              spawnArmorHitFX(pools, b.x, b.y, b.color, 8, b.vx, b.vy, nx, ny);
            } else {
              spawnArmorHitFX(
                pools,
                b.x,
                b.y,
                crit.isCrit ? '#facc15' : isPointBlank ? '#f97316' : b.color,
                isCritHit ? 8 : 6,
                b.vx,
                b.vy,
                nx,
                ny
              );
              spawnExplosion(pools, b.x, b.y, 2, b.color, 100);
            }
          }
        }
      }
    }
  });
}

export function updateEnemyBullets(
  state: GameState,
  pools: GamePools,
  dt: number,
  onPlayerDamage: () => void,
  onUltChanged: () => void
): void {
  const p = state.player;
  const orbitPods = p.secondary === 'orbit' ? getOrbitPodPositions(state) : [];
  const coreHitR = state.selectedShip === 'valkyrie' ? 3.1 : 3.8;

  pools.eBullets.forEachActive((b) => {
    b.age += dt;
    if (b.splitTimer > 0) {
      b.splitTimer -= dt;
      if (b.splitTimer <= 0) {
        b.active = false;
        const sColor = b.splitColor || '#7dd3fc';
        const sCnt = b.splitCount > 0 ? b.splitCount : 4;
        spawnExplosion(pools, b.x, b.y, 5, sColor, 110);
        const sSpd = 240 * state.diff.bulletSpeedMul;
        for (let i = 0; i < sCnt; i++) {
          const a =
            sCnt <= 4
              ? Math.PI - 0.6 + (1.2 / Math.max(1, sCnt - 1)) * i
              : ((Math.PI * 2) / sCnt) * i + b.rot;
          pools.eBullets.spawn((nb) => {
            nb.x = b.x;
            nb.y = b.y;
            nb.vx = Math.cos(a) * sSpd;
            nb.vy = Math.sin(a) * sSpd;
            nb.r = 5.5;
            nb.color = sColor;
            nb.shape = 'diamond';
            nb.rot = a;
            nb.grazed = false;
            nb.waveAmp = 0;
            nb.waveFreq = 0;
            nb.baseVy = 0;
            nb.age = 0;
            nb.splitTimer = 0;
            nb.splitColor = '';
            nb.splitCount = 0;
            nb.homing = 0;
            nb.gravityPull = 0;
            nb.reverseTimer = 0;
          });
        }
        return;
      }
    }

    // S19 黑白反轉彈幕：中途反轉垂直方向並加速／切換色系
    if (b.reverseTimer > 0) {
      b.reverseTimer -= dt;
      if (b.reverseTimer <= 0) {
        b.vy = -b.vy * 1.15;
        b.vx *= 1.18;
        b.color = b.color === '#f8fafc' ? '#334155' : '#f8fafc';
        b.rot = Math.atan2(b.vy, b.vx);
      }
    }

    // S7 追蹤光束：柔和轉向追蹤玩家
    if (b.homing > 0 && b.age < 1.35) {
      const targetAng = Math.atan2(p.y - b.y, p.x - b.x);
      const curSpeed = Math.hypot(b.vx, b.vy) || 240;
      const curAng = Math.atan2(b.vy, b.vx);
      let diff = targetAng - curAng;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const nextAng = curAng + Math.max(-b.homing * dt, Math.min(b.homing * dt, diff));
      b.vx = Math.cos(nextAng) * curSpeed;
      b.vy = Math.sin(nextAng) * curSpeed;
      b.rot = nextAng;
    }

    // S16 引力黑洞彈：靠近玩家時產生微弱重力牽引
    if (b.gravityPull > 0) {
      const dx = b.x - p.x;
      const dy = b.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 14 && d < 175) {
        const pull = b.gravityPull * (1 - d / 175) * dt;
        p.x = Math.max(28, Math.min(CANVAS_W - 40, p.x + (dx / d) * pull));
        p.y = Math.max(26, Math.min(CANVAS_H - 26, p.y + (dy / d) * pull));
      }
      b.rot += dt * 5;
    }

    b.x += b.vx * dt;
    if (b.waveAmp > 0) b.y += (b.baseVy + Math.sin(b.age * b.waveFreq) * b.waveAmp) * dt;
    else b.y += b.vy * dt;

    if (b.shape === 'star') b.rot += dt * 7;
    if (b.x < -36 || b.x > CANVAS_W + 36 || b.y < -36 || b.y > CANVAS_H + 36) {
      b.active = false;
      return;
    }

    if (p.reflectTimer > 0 && Math.hypot(b.x - p.x, b.y - p.y) <= p.reflectRadius + b.r) {
      b.active = false;
      reflectEnemyBullet(state, pools, b.x, b.y, onUltChanged);
      return;
    }

    if (orbitPods.length > 0) {
      for (const pod of orbitPods) {
        if (Math.hypot(b.x - pod.x, b.y - pod.y) < b.r + 12) {
          b.active = false;
          spawnExplosion(pools, b.x, b.y, 4, '#4ade80', 100);
          audioSys.shieldBlock();
          return;
        }
      }
    }

    if (p.invuln <= 0) {
      const dist = Math.hypot(b.x - p.x, b.y - p.y);
      if (dist < b.r + coreHitR) {
        b.active = false;
        onPlayerDamage();
      } else if (!b.grazed && dist < getGrazeRadius(b.r, state)) {
        triggerBulletGraze(state, pools, b, onUltChanged);
        const justThreshold = 12 + saveSys.getUpg('graze_area') * 2 + b.r + coreHitR;
        if (dist <= justThreshold && state.slowMoTimer <= 0) {
          state.slowMoTimer = 0.35;
          state.slowMoScale = 0.45;
          p.reflectCd = Math.max(0, p.reflectCd - p.reflectMaxCd * 0.2);
          for (let k = -1; k <= 1; k++) {
            const ang = k * 0.24;
            pools.pBullets.spawn((pb) => {
              pb.x = p.x + 12;
              pb.y = p.y;
              pb.vx = Math.cos(ang) * 740;
              pb.vy = Math.sin(ang) * 740;
              pb.dmg = 4.2 + p.weaponLv * 0.9;
              pb.type = 'drone_bolt';
              pb.r = 5.5;
              pb.life = 1.4;
              pb.pierce = true;
              pb.hitIds = new Set();
              pb.aoe = 0;
              pb.burn = 0;
              pb.pierceDef = 0.4;
              pb.color = '#fde047';
            });
          }
          spawnFloatText(pools, p.x, p.y - 26, '✨ JUST GRAZE!', '#fde047', 1.2);
        }
      }
    }
  });
}

export function updateItems(
  state: GameState,
  pools: GamePools,
  dt: number,
  onSyncArmory: () => void,
  onUltChanged: () => void
): void {
  const p = state.player;
  const magnetUpgMul = 1 + saveSys.getUpg('coin_magnet') * 0.25;
  const coinUpgMul = 1 + saveSys.getUpg('coin_magnet') * 0.08;
  const contractCoinMul = state.activeContracts.includes('fast_bullets') ? 1.4 : 1.0;
  const magnetRange = 105 * getChipItemMagnetMul(state) * magnetUpgMul;
  pools.items.forEachActive((it) => {
    it.t += dt;
    const dist = Math.hypot(p.x - it.x, p.y - it.y);
    if (it.type === 'C') {
      const ang = Math.atan2(p.y - it.y, p.x - it.x);
      it.x += Math.cos(ang) * 480 * dt;
      it.y += Math.sin(ang) * 480 * dt;
    } else if (it.type === 'G') {
      if (it.t < 0.28) {
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        const drag = Math.max(0, 1 - dt * 3.5);
        it.vx *= drag;
        it.vy *= drag;
      } else {
        const ang = Math.atan2(p.y - it.y, p.x - it.x);
        it.x += Math.cos(ang) * 520 * dt;
        it.y += Math.sin(ang) * 520 * dt;
      }
      it.y = Math.max(20, Math.min(CANVAS_H - 20, it.y));
    } else {
      if (dist < magnetRange) {
        const ang = Math.atan2(p.y - it.y, p.x - it.x);
        const pullSpd = it.type === 'U' ? 240 : 185;
        it.x += Math.cos(ang) * pullSpd * dt;
        it.y += Math.sin(ang) * pullSpd * dt;
      } else {
        it.x += it.vx * dt;
        it.y += Math.sin(it.t * 2.5) * 26 * dt;
      }
      it.y = Math.max(35, Math.min(CANVAS_H - 35, it.y));
      if (it.type === 'W' || it.type === 'S') {
        it.cycleTimer -= dt;
        if (it.cycleTimer <= 0) {
          it.cycleTimer = 3.6;
          it.subIdx = (it.subIdx + 1) % 5;
        }
      }
    }

    if (it.x < -30) {
      it.active = false;
      return;
    }

    if (dist < 44) {
      it.active = false;
      audioSys.powerup();
      if (it.type === 'C') {
        addScore(state, 120);
      } else if (it.type === 'G') {
        const gain = Math.max(1, Math.round(5 * getChipCoinMul(state) * coinUpgMul * contractCoinMul));
        saveSys.addCoins(gain);
        addScore(state, 180);
        if (state.floatCd <= 0) {
          spawnFloatText(pools, p.x, p.y - 22, `+${gain} 🪙`, '#fde047');
          state.floatCd = 0.08;
        }
      } else if (it.type === 'U') {
        // 懸賞精英艦必掉：武器升級晶片
        spawnShockwave(pools, p.x, p.y, 70, '#fde047');
        if (p.weaponLv < 5) {
          p.weaponLv += 1;
          showBanner(
            state,
            `⚡ 武器升級晶片！${PRIMARY_WEAPONS[p.primary].name} 立即強化至 Lv.${p.weaponLv}！`
          );
          spawnFloatText(pools, p.x, p.y - 24, `WEAPON Lv.${p.weaponLv}!`, '#fde047');
        } else {
          state.maxOverdriveTimer = 8.0;
          const overclockCoins = Math.round(40 * getChipCoinMul(state) * coinUpgMul * contractCoinMul);
          saveSys.addCoins(overclockCoins);
          addUltCharge(state, 100, onUltChanged);
          spawnShockwave(pools, p.x, p.y, 120, '#ef4444');
          showBanner(
            state,
            `🔥 MAX 超載啟動 8 秒！射速 +35%＋穿透電弧＋${overclockCoins} 🪙！`
          );
          spawnFloatText(pools, p.x, p.y - 26, `🔥 MAX OVERDRIVE 8s!`, '#fb923c', 1.35);
        }
        addScore(state, 1000);
        onSyncArmory();
      } else if (it.type === 'W') {
        const wId = PRIMARY_ORDER[it.subIdx];
        if (p.primary === wId) {
          if (p.weaponLv >= 5) {
            state.maxOverdriveTimer = 8.0;
            spawnShockwave(pools, p.x, p.y, 105, '#fb923c');
            showBanner(state, `🔥 MAX 超載啟動 8 秒！射速 +35%＋穿透電弧！`);
            spawnFloatText(pools, p.x, p.y - 26, `🔥 MAX OVERDRIVE 8s!`, '#fb923c', 1.3);
          } else {
            p.weaponLv = Math.min(5, p.weaponLv + 1);
            showBanner(
              state,
              `${PRIMARY_WEAPONS[wId].name} 強化至 Lv.${p.weaponLv}（火力＋射速 UP！）`
            );
          }
        } else {
          p.primary = wId;
          showBanner(state, `切換主武：${PRIMARY_WEAPONS[wId].name} (保留 Lv.${p.weaponLv})`);
        }
        addScore(state, 250);
        onSyncArmory();
      } else if (it.type === 'S') {
        const sId = SECONDARY_ORDER[it.subIdx];
        p.secondary = sId;
        showBanner(state, `裝備次武：${SECONDARY_WEAPONS[sId].name}！`);
        addScore(state, 250);
        onSyncArmory();
      } else if (it.type === 'B') {
        addUltCharge(state, 55, onUltChanged);
        addScore(state, 200);
      } else if (it.type === 'H') {
        p.hp = Math.min(p.maxHp, p.hp + 1);
        showBanner(state, '護盾修復 +1');
        addScore(state, 200);
      }
    }
  });
}
