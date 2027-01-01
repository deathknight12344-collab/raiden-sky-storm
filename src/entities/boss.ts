import { CANVAS_H, CANVAS_W } from '../config/constants';
import {
  currentStage,
  showBanner,
  triggerRadialImpactFlash,
  type BossState,
  type GameState,
} from '../game/gameState';
import { spriteLoader } from '../renderer/spriteLoader';
import { audioSys } from '../systems/audioSystem';
import { addScore, addUltCharge, getAtkMul } from '../systems/grazeFeverSystem';
import { saveSys } from '../systems/saveSystem';
import {
  getChipArmorPierce,
  getChipBossDmgMul,
  getChipShieldDmgMul,
} from '../systems/tacticalChipSystem';
import { spawnEnemy } from './enemy';
import {
  spawnArmorHitFX,
  spawnBigExplosion,
  spawnBossBerserkSmoke,
  spawnEnemyBullet,
  spawnExplosion,
  spawnFloatText,
  spawnShockwave,
  spawnSmokeSpark,
  type GamePools,
} from './pools';

export function spawnBoss(state: GameState): void {
  const st = currentStage(state);
  const bCfg = st.boss;
  // 4 條獨立血條＋平滑裝甲防禦力 (Stage 1: 12% 減傷 → Stage 20: 36% 減傷)
  // v16.4: 雙打模式 2.2x 縮放，本體血量 +80%（S10 後額外遞增），副砲血量 +50%
  const coopMul = state.coopActive ? 2.2 : 1.0;
  const lateStageMul = state.stageIdx >= 9 ? 1 + (state.stageIdx - 8) * 0.08 : 1.0;
  const baseBarHp = bCfg.hp * state.diff.bossHpMul * 0.36 * coopMul;
  const barHp = Math.round(baseBarHp * 1.8 * lateStageMul);
  const turretHp = Math.max(68, Math.round(baseBarHp * 0.42 * 1.5 * lateStageMul));
  const armorDef = Math.min(0.36, 0.12 + state.stageIdx * 0.013);
  const hasShield =
    bCfg.style === 'flagship' ||
    bCfg.style === 'god_omega' ||
    bCfg.style === 'genesis_emperor' ||
    bCfg.style === 'quantum_core';

  spriteLoader.preloadBoss(st.id);

  state.boss = {
    stageId: st.id,
    name: bCfg.name,
    style: bCfg.style,
    color: bCfg.color,
    x: CANVAS_W + 180,
    y: CANVAS_H / 2,
    targetX: CANVAS_W - 195,
    w: 210,
    h: 170,
    hp: barHp,
    maxHp: barHp,
    barsLeft: 4,
    totalBars: 4,
    armorDef,
    berserk: false,
    shield: hasShield ? Math.round(barHp * 0.28) : 0,
    maxShield: hasShield ? Math.round(barHp * 0.28) : 0,
    shieldCd: 9.0,
    t: 0,
    phase: 1,
    carIdx: 0,
    altToggle: 0,
    fanCd: 1.25,
    turretCd: 1.9,
    droneCd: 3.9,
    spiralCd: 2.1,
    spiralAngle: 0,
    specialCd: 3.2,
    specialPhase: 0,
    laserState: 'idle',
    laserTimer: 0,
    laserCd: 4.2,
    hitFlash: 0,
    stunTimer: 0,
    breakGauge: 0,
    breakMax: 160,
    breakTimer: 0,
    breakArcCd: 0,
    dying: false,
    dieTimer: 0,
    berserkSmokeCd: 0,
    berserkArcCd: 0,
    mirages: [],
    portals: [],
    phaseShiftTriggered: false,
    phaseInvulnTimer: 0,
    snipeBurstCd: 2.4,
    pierceLaserCd: 4.5,
    pierceLaserState: 'idle',
    pierceLaserTimer: 0,
    pierceLaserY: CANVAS_H / 2,
    enrageTimer: 0,
    breakCount: 0,
    turrets: [
      {
        id: 0,
        label: '上方',
        ox: -48,
        oy: -64,
        hp: turretHp,
        maxHp: turretHp,
        destroyed: false,
        hitFlash: 0,
        smokeCd: 0,
      },
      {
        id: 1,
        label: '下方',
        ox: -48,
        oy: 64,
        hp: turretHp,
        maxHp: turretHp,
        destroyed: false,
        hitFlash: 0,
        smokeCd: 0,
      },
    ],
  };
  audioSys.startBgm('boss', state.stageIdx, () => state.running && !state.paused, st.theme);
  audioSys.syncBgmIntensity(state.feverTimer > 0, false);
}

/**
 * Accumulates Boss Break Gauge and triggers 【ARMOR BREAK！】 when reaching 100%:
 * - Clears all enemy bullets on screen
 * - Paralyzes boss with electric arcs for 3.5s (cannot attack)
 * - Boss takes 2.0x critical damage with golden numbers & chain sparks during paralysis
 */
export function addBossBreak(state: GameState, pools: GamePools, amount: number): void {
  const bs = state.boss;
  if (!bs || bs.dying || bs.breakTimer > 0 || amount <= 0) return;
  if (bs.x > bs.targetX + 35) return;

  bs.breakGauge = Math.min(bs.breakMax, bs.breakGauge + amount);
  if (bs.breakGauge >= bs.breakMax) {
    bs.breakGauge = bs.breakMax;
    bs.breakCount++;
    bs.breakTimer = 2.5;
    bs.breakArcCd = 0;
    bs.laserState = 'idle';
    bs.laserTimer = 0;
    bs.pierceLaserState = 'idle';
    bs.pierceLaserTimer = 0;
    bs.hitFlash = 0.42;

    // Clear all enemy bullets on screen with sparkling shatter feedback
    let burstBudget = 24;
    pools.eBullets.forEachActive((eb) => {
      if (burstBudget > 0) {
        burstBudget--;
        spawnExplosion(pools, eb.x, eb.y, 2, '#fde047', 95);
      }
      eb.active = false;
    });

    triggerRadialImpactFlash(state, bs.x, bs.y, '#fde047', 0.46, 28, 0.095, 0.042);
    spawnBigExplosion(pools, bs.x, bs.y, '#fde047', 1.45);
    spawnShockwave(pools, bs.x, bs.y, 340, '#fde047');
    spawnShockwave(pools, bs.x, bs.y, 210, '#38bdf8');
    audioSys.armorBreak();
    spawnFloatText(pools, bs.x, bs.y - 42, '⚡ ARMOR BREAK! ⚡', '#fde047', 1.65);
    showBanner(state, '⚡ ARMOR BREAK！魔王電弧癱瘓 2.5 秒・承受 2.0 倍暴擊傷害！');
  }
}

/**
 * Bipolar Resonance Burst (雙極共鳴爆破):
 * Triggered when 1P & 2P simultaneously focus the Boss core for 1.5s.
 * - Gold-blue double helix burst visual
 * - High armor-piercing damage + heavy Break Gauge + 2.5s stun
 * - Clears all enemy bullets on screen
 */
export function triggerBipolarResonance(state: GameState, pools: GamePools): void {
  const bs = state.boss;
  if (!bs || bs.dying) return;
  state.bipolarFocusTimer = 0;
  state.bipolarBurstTimer = 1.5;

  let burstBudget = 28;
  pools.eBullets.forEachActive((eb) => {
    if (burstBudget > 0) {
      burstBudget--;
      spawnExplosion(pools, eb.x, eb.y, 2, burstBudget % 2 === 0 ? '#fde047' : '#38bdf8', 110);
    }
    eb.active = false;
  });

  applyDamageToBoss(
    state,
    Math.round(bs.maxHp * 0.28),
    true,
    0.9,
    true,
    pools,
    bs.x,
    bs.y,
    true
  );
  addBossBreak(state, pools, 65);
  bs.stunTimer = Math.max(bs.stunTimer, 2.5);
  bs.hitFlash = 0.45;
  bs.laserState = 'idle';
  bs.laserTimer = 0;

  spawnShockwave(pools, bs.x, bs.y, 380, '#fde047');
  spawnShockwave(pools, bs.x, bs.y, 280, '#38bdf8');
  audioSys.armorBreak();
  spawnFloatText(pools, bs.x, bs.y - 52, '⚡ 雙極共鳴爆破! ⚡', '#38bdf8', 1.75);
  showBanner(state, '⚡ 雙極共鳴爆破！高額破防＋暈眩 2.5s＋全屏清彈！');
}

export function applyDamageToBoss(
  state: GameState,
  dmg: number,
  isUlt = false,
  pierceDef = 0,
  isCrit = false,
  pools?: GamePools,
  hitX?: number,
  hitY?: number,
  isCloseCrit = false
): void {
  const bs = state.boss;
  if (!bs || bs.dying) return;
  if (bs.phaseInvulnTimer > 0) {
    audioSys.shieldBlock();
    return;
  }
  const isBroken = bs.breakTimer > 0;

  // 魔王防禦減傷系統（電漿雷射、穿甲核心晶片、或 ARMOR BREAK 破防狀態下無視／穿透防禦！）
  const baseDef = isBroken ? 0 : Math.min(0.42, bs.armorDef + (bs.berserk ? 0.05 : 0));
  const totalPierce = Math.min(0.85, pierceDef + getChipArmorPierce(state));
  const defRate = Math.max(0, baseDef * (1 - totalPierce));
  const atkScale = isUlt ? 1.0 : getAtkMul(state) * getChipBossDmgMul(state);
  const breakMul = isBroken ? 2.0 : 1.0;
  const realDmg = Math.max(0.35, dmg * atkScale * (1 - defRate) * breakMul);

  if (bs.shield > 0) {
    const partBreakMul = 1 + saveSys.getUpg('part_break') * 0.15;
    bs.shield = Math.max(0, bs.shield - realDmg * getChipShieldDmgMul(state) * partBreakMul);
    bs.hitFlash = 0.05;
    audioSys.shieldBlock();
    return;
  }

  bs.hp -= realDmg;
  if (!bs.phaseShiftTriggered && bs.barsLeft === 3 && bs.hp <= 0) {
    bs.phaseShiftTriggered = true;
    bs.phaseInvulnTimer = 0.8;
    bs.barsLeft = 2;
    bs.phase = 2;
    bs.maxHp = Math.round(bs.maxHp * 1.08);
    bs.hp = bs.maxHp;
    bs.hitFlash = 0.35;
    bs.laserState = 'idle';
    bs.laserTimer = 0;
    bs.pierceLaserState = 'idle';
    bs.pierceLaserTimer = 0;
    if (pools) {
      pools.eBullets.clear();
      spawnShockwave(pools, bs.x, bs.y, 340, '#ef4444');
      spawnBigExplosion(pools, bs.x, bs.y, '#ef4444', 1.4);
    }
    state.bossBerserkWaveTimer = 0.85;
    state.bossBerserkWaveX = bs.x;
    state.bossBerserkWaveY = bs.y;
    triggerRadialImpactFlash(state, bs.x, bs.y, '#ef4444', 0.42, 26, 0.07, 0.032);
    audioSys.subBassBoom(1.15);
    showBanner(state, '🔥 魔王 50% 鎖血轉階段（0.8s 無敵）！');
    return;
  }
  bs.hitFlash = isBroken ? 0.09 : 0.06;

  if (isBroken) {
    audioSys.critHit();
    if (pools) {
      const fxX = hitX ?? bs.x + (Math.random() - 0.5) * bs.w * 0.45;
      const fxY = hitY ?? bs.y + (Math.random() - 0.5) * bs.h * 0.45;
      // Chain sparks & golden big critical damage numbers during ARMOR BREAK
      spawnArmorHitFX(pools, fxX, fxY, '#fde047', 7);
      if (state.floatCd <= 0) {
        const displayVal = Math.max(20, Math.round(realDmg * 45));
        spawnFloatText(pools, fxX, fxY - 8, `${displayVal}!`, '#fde047', 1.55);
        state.floatCd = 0.065;
      }
      if (state.bossArcs.length < 14 && Math.random() < 0.42) {
        state.bossArcs.push({
          x1: fxX,
          y1: fxY,
          x2: bs.x + (Math.random() - 0.5) * bs.w * 0.72,
          y2: bs.y + (Math.random() - 0.5) * bs.h * 0.72,
          life: 0.14,
          maxLife: 0.14,
          color: Math.random() < 0.65 ? '#fde047' : '#38bdf8',
        });
      }
    }
    return;
  }

  // Accumulate Break Gauge on core hits (boosted by close-range crits)
  if (pools && !isUlt) {
    const baseBreak = Math.min(4.0, (realDmg / Math.max(140, bs.maxHp)) * 115 + 0.35);
    const critBonus = isCloseCrit
      ? baseBreak * 1.15 + 1.8
      : isCrit
        ? baseBreak * 0.45 + 0.65
        : 0;
    addBossBreak(state, pools, Math.min(8.5, baseBreak + critBonus));
  }

  if (isCrit || isCloseCrit) audioSys.critHit();
  else audioSys.armorHit();
}

export function applyDamageToBossTurret(
  state: GameState,
  pools: GamePools,
  turretIdx: 0 | 1,
  dmg: number,
  isUlt = false,
  pierceDef = 0,
  onUltChanged?: () => void,
  isCrit = false
): boolean {
  const bs = state.boss;
  if (!bs || bs.dying) return false;
  const turret = bs.turrets[turretIdx];
  if (!turret || turret.destroyed) return false;

  const isBroken = bs.breakTimer > 0;
  const totalPierce = Math.min(0.85, pierceDef + getChipArmorPierce(state));
  const defRate = isBroken ? 0 : Math.max(0, bs.armorDef * 0.5 * (1 - totalPierce));
  const partBreakMul = 1 + saveSys.getUpg('part_break') * 0.15;
  const atkScale = isUlt ? 1.0 : getAtkMul(state) * getChipBossDmgMul(state) * partBreakMul;
  const realDmg = Math.max(0.4, dmg * atkScale * (1 - defRate) * (isBroken ? 2.0 : 1.0));

  turret.hp -= realDmg;
  turret.hitFlash = 0.08;
  // 連帶造成 25% 結構傷害至魔王本體
  if (bs.shield <= 0) {
    bs.hp -= realDmg * 0.25;
  }

  if (turret.hp <= 0) {
    turret.hp = 0;
    turret.destroyed = true;
    turret.smokeCd = 0;
    state.stagePartsDestroyed += 1;
    state.stagePartBonusMul += 0.15;

    const tx = bs.x + turret.ox;
    const ty = bs.y + turret.oy;
    triggerRadialImpactFlash(state, tx, ty, '#fbbf24', 0.28, 17, 0.045, 0.022);
    spawnBigExplosion(pools, tx, ty, '#f97316', 1.05);
    spawnSmokeSpark(pools, tx, ty);
    audioSys.subBassBoom(0.88);

    // 部位破壞額外分數 + 大絕充能 + 噴出金幣雨 + 結算倍率 +15% + 破防值 +35%
    const bonusPts = 1500 + state.stageIdx * 200;
    addScore(state, bonusPts);
    addUltCharge(state, 18, onUltChanged);

    for (let i = 0; i < 10; i++) {
      const a = Math.PI * 0.5 + (Math.PI * i) / 9 + (Math.random() - 0.5) * 0.25;
      const spd = 150 + Math.random() * 145;
      pools.items.spawn((it) => {
        it.x = tx;
        it.y = ty;
        it.vx = Math.cos(a) * spd;
        it.vy = Math.sin(a) * spd;
        it.type = 'G';
        it.subIdx = 0;
        it.cycleTimer = 0;
        it.t = 0;
      });
    }

    spawnFloatText(pools, tx, ty - 14, `部位破壞! 結算 +15%`, '#fde047', 1.25);
    showBanner(state, `💥 部位破壞！${turret.label}副砲永久停擺（結算倍率 +15%・金幣雨！）`);
    addBossBreak(state, pools, 35);
    return true;
  }

  if (isBroken || isCrit) audioSys.critHit();
  else audioSys.armorHit();
  return false;
}

/** S1~S20 各自獨立的專屬主攻擊分支（絕不合併共用） */
function fireBossMainAttack(
  state: GameState,
  pools: GamePools,
  bs: BossState,
  spdBase: number
): void {
  const p = state.player;
  const extra = state.diff.extraBullets;

  switch (bs.style) {
    case 'carrier': {
      // S1 暴風之眼・改：雙層飛行甲板交錯防空扇形齊射
      const count = (bs.phase === 3 ? 9 : bs.phase === 2 ? 7 : 5) + extra;
      const spread = 1.45;
      for (let i = 0; i < count; i++) {
        const ang = Math.PI - spread * 0.5 + (spread / Math.max(1, count - 1)) * i;
        spawnEnemyBullet(pools, {
          x: bs.x - 76,
          y: bs.y + (i % 2 === 0 ? -34 : 34),
          vx: Math.cos(ang) * spdBase,
          vy: Math.sin(ang) * spdBase,
          r: 6.8,
          color: bs.phase === 3 ? '#fb923c' : '#38bdf8',
          shape: 'orb',
        });
      }
      bs.fanCd = bs.phase === 3 ? 1.35 : bs.phase === 2 ? 1.65 : 1.95;
      break;
    }

    case 'mech': {
      // S2 鐵壁巨神：左右重砲機械臂交替穿甲三連齊射
      bs.altToggle = (bs.altToggle + 1) % 2;
      const oy = bs.altToggle === 0 ? -63 : 63;
      for (let k = -2; k <= 2; k++) {
        spawnEnemyBullet(pools, {
          x: bs.x - 102,
          y: bs.y + oy + k * 8,
          vx: -spdBase * 1.18,
          vy: k * 28,
          r: 7,
          color: '#fb923c',
          shape: 'diamond',
          rot: Math.PI,
        });
      }
      bs.fanCd = bs.phase === 3 ? 0.92 : 1.28;
      break;
    }

    case 'stealth': {
      // S3 幻影死神：高速隱形突進狙擊針刺彈
      const ang = Math.atan2(p.y - bs.y, p.x - bs.x);
      [-0.24, -0.1, 0, 0.1, 0.24].forEach((da) => {
        spawnEnemyBullet(pools, {
          x: bs.x - 90,
          y: bs.y,
          vx: Math.cos(ang + da) * spdBase * 1.24,
          vy: Math.sin(ang + da) * spdBase * 1.24,
          r: 6.2,
          color: '#e879f9',
          shape: 'diamond',
          rot: ang + da,
        });
      });
      bs.fanCd = bs.phase === 3 ? 1.05 : 1.4;
      break;
    }

    case 'kraken': {
      // S4 深淵海怪：6 條機械觸手波浪式蛇行毒泡陣
      const count = 6 + bs.phase + extra;
      for (let i = 0; i < count; i++) {
        const ang = Math.PI - 0.72 + (1.44 / Math.max(1, count - 1)) * i;
        spawnEnemyBullet(pools, {
          x: bs.x - 86,
          y: bs.y - 50 + (100 / Math.max(1, count - 1)) * i,
          vx: Math.cos(ang) * spdBase * 0.88,
          vy: Math.sin(ang) * spdBase * 0.88,
          r: 7.4,
          color: '#2dd4bf',
          shape: 'orb',
          waveAmp: 120,
          waveFreq: 6.5,
          age: i * 0.4,
        });
      }
      bs.fanCd = bs.phase === 3 ? 1.4 : 1.8;
      break;
    }

    case 'twins': {
      // S5 炎獄雙子：上下雙體熔爐狙擊熔岩連環爆
      [-58, 58].forEach((oy) => {
        const ang = Math.atan2(p.y - (bs.y + oy), p.x - (bs.x - 72));
        [-0.26, -0.09, 0.09, 0.26].forEach((da) => {
          spawnEnemyBullet(pools, {
            x: bs.x - 72,
            y: bs.y + oy,
            vx: Math.cos(ang + da) * spdBase * 1.02,
            vy: Math.sin(ang + da) * spdBase * 1.02,
            r: 6.8,
            color: oy < 0 ? '#ef4444' : '#f97316',
            shape: 'orb',
          });
        });
      });
      bs.fanCd = bs.phase === 3 ? 1.28 : 1.68;
      break;
    }

    case 'train': {
      // S6 星環守衛：三節軌道車廂輪番齊射星型電磁砲
      const carY = [-58, 0, 58][bs.carIdx % 3];
      bs.carIdx++;
      for (let k = -2; k <= 2; k++) {
        spawnEnemyBullet(pools, {
          x: bs.x - 96,
          y: bs.y + carY + k * 14,
          vx: -spdBase * 1.1,
          vy: k * 20,
          r: 7,
          color: '#60a5fa',
          shape: 'star',
        });
      }
      bs.fanCd = bs.phase === 3 ? 0.68 : 0.92;
      break;
    }

    case 'flagship': {
      // S7 蒼穹霸主：無畏旗艦側舷追蹤光束齊射
      [-48, -24, 24, 48].forEach((oy) => {
        const ang = Math.atan2(p.y - (bs.y + oy), p.x - (bs.x - 50));
        spawnEnemyBullet(pools, {
          x: bs.x - 50,
          y: bs.y + oy,
          vx: Math.cos(ang) * spdBase * 0.95,
          vy: Math.sin(ang) * spdBase * 0.95,
          r: 6.8,
          color: '#a78bfa',
          shape: 'diamond',
          homing: bs.phase === 3 ? 1.35 : 0.85,
        });
      });
      bs.fanCd = bs.phase === 3 ? 1.2 : 1.58;
      break;
    }

    case 'omega': {
      // S8 虛空核心・歐米茄：異星母巢花瓣交替旋轉環
      bs.altToggle = (bs.altToggle + 1) % 2;
      const cnt = 12 + bs.phase * 2 + extra;
      for (let i = 0; i < cnt; i++) {
        const a = ((Math.PI * 2) / cnt) * i + bs.altToggle * 0.26;
        spawnEnemyBullet(pools, {
          x: bs.x - 12,
          y: bs.y,
          vx: Math.cos(a) * spdBase * 0.88,
          vy: Math.sin(a) * spdBase * 0.88,
          r: 6.8,
          color: bs.altToggle ? '#4ade80' : '#c084fc',
          shape: bs.altToggle ? 'star' : 'orb',
        });
      }
      bs.fanCd = bs.phase === 3 ? 1.2 : 1.6;
      break;
    }

    case 'frost_dragon': {
      // S9 霜寒利維坦：高空炸裂分裂冰晶吐息
      [-0.32, 0, 0.32].forEach((da) => {
        const ang = Math.PI + da;
        spawnEnemyBullet(pools, {
          x: bs.x - 94,
          y: bs.y,
          vx: Math.cos(ang) * spdBase * 0.92,
          vy: Math.sin(ang) * spdBase * 0.92,
          r: 8.6,
          color: '#7dd3fc',
          shape: 'diamond',
          rot: ang,
          splitTimer: 0.82,
          splitColor: '#38bdf8',
          splitCount: bs.phase === 3 ? 6 : 4,
        });
      });
      bs.fanCd = bs.phase === 3 ? 1.25 : 1.68;
      break;
    }

    case 'dimension': {
      // S10 虛空幻影・賽特：超維稜鏡折躍高速菱形陣
      const ang = Math.atan2(p.y - bs.y, p.x - bs.x);
      [-0.4, -0.2, 0, 0.2, 0.4].forEach((da) => {
        spawnEnemyBullet(pools, {
          x: bs.x - 74,
          y: bs.y,
          vx: Math.cos(ang + da) * spdBase * 1.12,
          vy: Math.sin(ang + da) * spdBase * 1.12,
          r: 6.8,
          color: '#f0abfc',
          shape: 'diamond',
          rot: ang + da,
        });
      });
      bs.fanCd = bs.phase === 3 ? 1.05 : 1.42;
      break;
    }

    case 'solar_god': {
      // S11 赫利俄斯・核心：旋轉日冕雙層金焰星環
      const cnt = 10 + bs.phase * 2;
      for (let i = 0; i < cnt; i++) {
        const a = ((Math.PI * 2) / cnt) * i + bs.t * 1.1;
        spawnEnemyBullet(pools, {
          x: bs.x - 10,
          y: bs.y,
          vx: Math.cos(a) * spdBase * (i % 2 === 0 ? 1.02 : 0.78),
          vy: Math.sin(a) * spdBase * (i % 2 === 0 ? 1.02 : 0.78),
          r: i % 2 === 0 ? 7.5 : 6,
          color: i % 2 === 0 ? '#fbbf24' : '#f97316',
          shape: 'star',
        });
      }
      bs.fanCd = bs.phase === 3 ? 1.18 : 1.56;
      break;
    }

    case 'god_omega': {
      // S12 阿爾法・零：神殿六翼黃金幾何八方審判星陣
      bs.altToggle = (bs.altToggle + 1) % 2;
      const cnt = 8 + bs.phase * 2;
      for (let i = 0; i < cnt; i++) {
        const a = ((Math.PI * 2) / cnt) * i + (bs.altToggle ? Math.PI / cnt : 0);
        spawnEnemyBullet(pools, {
          x: bs.x - 20,
          y: bs.y,
          vx: Math.cos(a) * spdBase * 0.94,
          vy: Math.sin(a) * spdBase * 0.94,
          r: 7.2,
          color: bs.altToggle ? '#fbbf24' : '#ef4444',
          shape: 'diamond',
          rot: a,
        });
      }
      bs.fanCd = bs.phase === 3 ? 1.1 : 1.48;
      break;
    }

    case 'scrap_titan': {
      // S13 鋼鐵吞噬者：雙爪甩出缺口廢鐵牆＋磁力分裂炸彈
      const gapIdx = Math.floor(Math.random() * 5);
      for (let row = 0; row < 6; row++) {
        if (row === gapIdx) continue;
        spawnEnemyBullet(pools, {
          x: bs.x - 86,
          y: 62 + row * 84,
          vx: -spdBase * 1.06,
          vy: 0,
          r: 7.5,
          color: '#f59e0b',
          shape: 'star',
        });
      }
      bs.fanCd = bs.phase === 3 ? 1.12 : 1.5;
      break;
    }

    case 'quantum_core': {
      // S14 量子主宰・ZERO：正交量子矩陣格網彈幕
      bs.altToggle = (bs.altToggle + 1) % 2;
      for (let k = -3; k <= 3; k++) {
        const oy = k * 54 + (bs.altToggle ? 24 : 0);
        spawnEnemyBullet(pools, {
          x: bs.x - 52,
          y: Math.max(36, Math.min(CANVAS_H - 36, bs.y + oy)),
          vx: -spdBase * 1.05,
          vy: 0,
          r: 6.4,
          color: '#34d399',
          shape: 'diamond',
          rot: Math.PI,
        });
      }
      bs.fanCd = bs.phase === 3 ? 0.96 : 1.35;
      break;
    }

    case 'hydra_mech': {
      // S15 劇毒九頭蛇：三顆蛇頭交錯噴吐波浪酸液毒彈
      [-54, 0, 54].forEach((oy, idx) => {
        spawnEnemyBullet(pools, {
          x: bs.x - 108,
          y: bs.y + oy,
          vx: -spdBase * 0.96,
          vy: 0,
          r: 7.5,
          color: '#a3e635',
          shape: 'orb',
          waveAmp: 135,
          waveFreq: 7.2,
          age: idx * 1.15,
        });
      });
      bs.fanCd = bs.phase === 3 ? 0.62 : 0.88;
      break;
    }

    case 'blackhole_lord': {
      // S16 暗星・克羅諾斯：吸積盤雙色星雲與引力奇點黑洞彈
      const cnt = 8 + bs.phase * 2;
      for (let i = 0; i < cnt; i++) {
        const a = ((Math.PI * 2) / cnt) * i + bs.t * 1.3;
        const isGrav = i % 3 === 0;
        spawnEnemyBullet(pools, {
          x: bs.x - 16,
          y: bs.y,
          vx: Math.cos(a) * spdBase * (isGrav ? 0.72 : 0.95),
          vy: Math.sin(a) * spdBase * (isGrav ? 0.72 : 0.95),
          r: isGrav ? 9 : 6.6,
          color: isGrav ? '#c084fc' : '#fb923c',
          shape: isGrav ? 'gravity' : 'star',
          gravityPull: isGrav ? 80 : 0,
        });
      }
      bs.fanCd = bs.phase === 3 ? 1.22 : 1.62;
      break;
    }

    case 'valkyrie_boss': {
      // S17 緋紅女武神：雙持紅蓮光劍扇形月牙劍氣斬擊波！
      const ang = Math.atan2(p.y - bs.y, p.x - bs.x);
      const angles = bs.phase === 3 ? [-0.42, -0.21, 0, 0.21, 0.42] : [-0.28, 0, 0.28];
      angles.forEach((da) => {
        spawnEnemyBullet(pools, {
          x: bs.x - 84,
          y: bs.y,
          vx: Math.cos(ang + da) * spdBase * 1.22,
          vy: Math.sin(ang + da) * spdBase * 1.22,
          r: 10.5,
          color: '#fb7185',
          shape: 'slash',
          rot: ang + da,
        });
      });
      bs.fanCd = bs.phase === 3 ? 1.0 : 1.36;
      break;
    }

    case 'clock_titan': {
      // S18 永恆鐘擺・泰坦：順逆時針交替三臂黃金指針螺旋
      bs.spiralAngle += bs.phase === 3 ? 0.34 : 0.26;
      const dir = Math.floor(bs.t / 4) % 2 === 0 ? 1 : -1;
      for (let arm = 0; arm < 3; arm++) {
        const a = bs.spiralAngle * dir + ((Math.PI * 2) / 3) * arm;
        spawnEnemyBullet(pools, {
          x: bs.x - 10,
          y: bs.y,
          vx: Math.cos(a) * spdBase * 0.94,
          vy: Math.sin(a) * spdBase * 0.94,
          r: 7,
          color: '#fcd34d',
          shape: 'diamond',
          rot: a,
        });
      }
      bs.fanCd = bs.phase === 3 ? 0.23 : 0.33;
      break;
    }

    case 'void_twins': {
      // S19 混沌與秩序：黑白反轉彈幕（上黑高速直衝＋下白中途反轉極性與軌跡！）
      bs.altToggle = (bs.altToggle + 1) % 2;
      const cnt = 10 + bs.phase * 2;
      for (let i = 0; i < cnt; i++) {
        const a = Math.PI - 0.95 + (1.9 / Math.max(1, cnt - 1)) * i;
        const isOrder = (i + bs.altToggle) % 2 === 0;
        spawnEnemyBullet(pools, {
          x: bs.x - 24,
          y: bs.y + (isOrder ? 54 : -54),
          vx: Math.cos(a) * spdBase * (isOrder ? 0.82 : 1.08),
          vy: Math.sin(a) * spdBase * (isOrder ? 0.82 : 1.08),
          r: 7.2,
          color: isOrder ? '#f8fafc' : '#334155',
          shape: 'orb',
          reverseTimer: isOrder ? 0.68 : 0,
        });
      }
      bs.fanCd = bs.phase === 3 ? 1.12 : 1.48;
      break;
    }

    case 'genesis_emperor': {
      // S20 創世機皇・歐米茄改：創世三色全譜交響星環
      bs.altToggle = (bs.altToggle + 1) % 3;
      const palette = ['#fde047', '#38bdf8', '#e879f9'];
      const cnt = 14 + bs.phase * 2;
      for (let i = 0; i < cnt; i++) {
        const a = ((Math.PI * 2) / cnt) * i + bs.t * 0.9 + bs.altToggle * 0.2;
        spawnEnemyBullet(pools, {
          x: bs.x - 20,
          y: bs.y,
          vx: Math.cos(a) * spdBase * 0.92,
          vy: Math.sin(a) * spdBase * 0.92,
          r: 7.2,
          color: palette[(i + bs.altToggle) % 3],
          shape: bs.altToggle === 0 ? 'star' : bs.altToggle === 1 ? 'diamond' : 'slash',
          rot: a,
        });
      }
      bs.fanCd = bs.phase === 3 ? 1.05 : 1.38;
      break;
    }
  }
}

/** S1~S20 各自專屬的二階段／狂暴招牌必殺技（Phase >= 2 啟動，狂暴時更猛烈！） */
function fireBossSignatureSpecial(
  state: GameState,
  pools: GamePools,
  bs: BossState,
  spdBase: number
): void {
  const p = state.player;
  const berserkMul = bs.berserk ? 1.25 : 1.0;

  const spawnDualPortals = (color: string): void => {
    const leftY = Math.max(70, Math.min(CANVAS_H - 70, p.y));
    const rightY = CANVAS_H - leftY;
    bs.portals.push(
      { x: 56, y: leftY, life: 1.5, maxLife: 1.5, color },
      { x: bs.x - 54, y: rightY, life: 1.5, maxLife: 1.5, color }
    );
    // 左側次元門向右突擊 + 右側次元門向左夾擊！
    for (let k = -2; k <= 2; k++) {
      const aL = k * 0.24;
      spawnEnemyBullet(pools, {
        x: 68,
        y: leftY,
        vx: Math.cos(aL) * spdBase * 0.92,
        vy: Math.sin(aL) * spdBase * 0.92,
        r: 6.8,
        color,
        shape: 'star',
      });
      const aR = Math.PI + k * 0.24;
      spawnEnemyBullet(pools, {
        x: bs.x - 62,
        y: rightY,
        vx: Math.cos(aR) * spdBase * 1.02,
        vy: Math.sin(aR) * spdBase * 1.02,
        r: 6.8,
        color,
        shape: 'star',
      });
    }
    audioSys.laserWarn();
  };

  const spawnCrossJudgmentGrid = (): void => {
    // 橫向審判光柱 + 縱向審判光柱形成「十字審判光柱網」！
    const hRows = bs.berserk ? [p.y, Math.max(80, Math.min(CANVAS_H - 80, CANVAS_H - p.y))] : [p.y];
    hRows.forEach((hy) => {
      pools.hazards.spawn((h) => {
        h.x = 0;
        h.y = hy;
        h.vx = 0;
        h.vy = 0;
        h.w = CANVAS_W;
        h.h = 38;
        h.type = 'cross_laser';
        h.timer = 0.88;
        h.phase = 'warn';
        h.hp = 999;
        h.maxHp = 999;
        h.hitFlash = 0;
        h.t = 0;
      });
    });
    const vCols = bs.berserk ? [p.x, Math.max(120, Math.min(CANVAS_W - 280, p.x + 190))] : [p.x];
    vCols.forEach((vx) => {
      pools.hazards.spawn((h) => {
        h.x = vx;
        h.y = 0;
        h.vx = 0;
        h.vy = 0;
        h.w = 40;
        h.h = CANVAS_H;
        h.type = 'v_pillar';
        h.timer = 0.92;
        h.phase = 'warn';
        h.hp = 999;
        h.maxHp = 999;
        h.hitFlash = 0;
        h.t = 0;
      });
    });
    audioSys.laserWarn();
  };

  switch (bs.style) {
    case 'carrier': {
      // S1 暴風雙翼掃射
      for (const oy of [-66, 66]) {
        for (let k = -2; k <= 2; k++) {
          const a = Math.PI + k * 0.18;
          spawnEnemyBullet(pools, {
            x: bs.x - 68,
            y: bs.y + oy,
            vx: Math.cos(a) * spdBase * 1.12,
            vy: Math.sin(a) * spdBase * 1.12,
            r: 6.5,
            color: '#7dd3fc',
            shape: 'diamond',
          });
        }
      }
      bs.specialCd = bs.berserk ? 3.2 : 4.4;
      break;
    }

    case 'mech': {
      // S2 鐵壁壓制交叉砲陣
      for (let i = 0; i < 8; i++) {
        const a = Math.PI - 0.65 + (1.3 / 7) * i;
        spawnEnemyBullet(pools, {
          x: bs.x - 95,
          y: bs.y + (i % 2 === 0 ? -55 : 55),
          vx: Math.cos(a) * spdBase * 1.15,
          vy: Math.sin(a) * spdBase * 1.15,
          r: 7.4,
          color: '#fbbf24',
          shape: 'diamond',
        });
      }
      bs.specialCd = bs.berserk ? 3.1 : 4.3;
      break;
    }

    case 'stealth': {
      // S3 【幻影分身殘像突襲】：召喚 2 個發光幻影分身於上下翼側同時交叉突襲齊射！
      const m1 = { x: bs.x - 110, y: Math.max(80, bs.y - 145), alpha: 1.0, color: '#e879f9' };
      const m2 = { x: bs.x - 110, y: Math.min(CANVAS_H - 80, bs.y + 145), alpha: 1.0, color: '#22d3ee' };
      bs.mirages = [m1, m2];
      [m1, m2].forEach((m) => {
        const ang = Math.atan2(p.y - m.y, p.x - m.x);
        [-0.22, 0, 0.22].forEach((da) => {
          spawnEnemyBullet(pools, {
            x: m.x - 40,
            y: m.y,
            vx: Math.cos(ang + da) * spdBase * 1.25 * berserkMul,
            vy: Math.sin(ang + da) * spdBase * 1.25 * berserkMul,
            r: 6.8,
            color: m.color,
            shape: 'diamond',
            rot: ang + da,
          });
        });
      });
      audioSys.zap();
      bs.specialCd = bs.berserk ? 2.8 : 4.0;
      break;
    }

    case 'kraken': {
      // S4 深淵觸手絞殺：反相雙正弦交錯封鎖網
      for (let i = 0; i < 6; i++) {
        spawnEnemyBullet(pools, {
          x: bs.x - 95,
          y: 70 + i * 78,
          vx: -spdBase * 0.9,
          vy: 0,
          r: 7.5,
          color: i % 2 === 0 ? '#2dd4bf' : '#fb7185',
          shape: 'orb',
          waveAmp: i % 2 === 0 ? 150 : -150,
          waveFreq: 6,
        });
      }
      bs.specialCd = bs.berserk ? 3.2 : 4.4;
      break;
    }

    case 'twins': {
      // S5 炎獄交叉熔流
      [-58, 58].forEach((oy, idx) => {
        for (let i = 0; i < 5; i++) {
          const a = Math.PI + (idx === 0 ? 0.15 : -0.15) + (i - 2) * 0.16;
          spawnEnemyBullet(pools, {
            x: bs.x - 68,
            y: bs.y + oy,
            vx: Math.cos(a) * spdBase * 1.05,
            vy: Math.sin(a) * spdBase * 1.05,
            r: 7.5,
            color: '#fde047',
            shape: 'star',
          });
        }
      });
      bs.specialCd = bs.berserk ? 3.0 : 4.2;
      break;
    }

    case 'train': {
      // S6 星環全列三車廂同步齊射
      [-58, 0, 58].forEach((oy) => {
        [-0.25, 0, 0.25].forEach((da) => {
          spawnEnemyBullet(pools, {
            x: bs.x - 100,
            y: bs.y + oy,
            vx: Math.cos(Math.PI + da) * spdBase * 1.15,
            vy: Math.sin(Math.PI + da) * spdBase * 1.15,
            r: 7,
            color: '#93c5fd',
            shape: 'diamond',
          });
        });
      });
      bs.specialCd = bs.berserk ? 2.9 : 4.1;
      break;
    }

    case 'flagship': {
      // S7 【艦隊齊射追蹤光束】：高密度追蹤光束齊射＋艦隊橫向雷射警戒！
      const count = bs.berserk ? 8 : 5;
      for (let i = 0; i < count; i++) {
        const a = Math.PI - 0.85 + (1.7 / Math.max(1, count - 1)) * i;
        spawnEnemyBullet(pools, {
          x: bs.x - 66,
          y: bs.y + (i - (count - 1) / 2) * 18,
          vx: Math.cos(a) * spdBase * 0.98,
          vy: Math.sin(a) * spdBase * 0.98,
          r: 7.2,
          color: '#38bdf8',
          shape: 'diamond',
          homing: bs.berserk ? 1.75 : 1.25,
        });
      }
      audioSys.laser();
      bs.specialCd = bs.berserk ? 3.0 : 4.2;
      break;
    }

    case 'omega': {
      // S8 母巢過載分裂孢子爆
      for (let i = 0; i < 4; i++) {
        const a = Math.PI - 0.45 + i * 0.3;
        spawnEnemyBullet(pools, {
          x: bs.x - 30,
          y: bs.y,
          vx: Math.cos(a) * spdBase * 0.85,
          vy: Math.sin(a) * spdBase * 0.85,
          r: 8.5,
          color: '#bef264',
          shape: 'orb',
          splitTimer: 0.78,
          splitColor: '#4ade80',
          splitCount: 6,
        });
      }
      bs.specialCd = bs.berserk ? 3.2 : 4.4;
      break;
    }

    case 'frost_dragon': {
      // S9 極寒絕對零度分裂冰幕
      for (let i = -2; i <= 2; i++) {
        const a = Math.PI + i * 0.22;
        spawnEnemyBullet(pools, {
          x: bs.x - 95,
          y: bs.y,
          vx: Math.cos(a) * spdBase * 0.9,
          vy: Math.sin(a) * spdBase * 0.9,
          r: 9,
          color: '#bae6fd',
          shape: 'diamond',
          splitTimer: 0.65,
          splitColor: '#7dd3fc',
          splitCount: 5,
        });
      }
      bs.specialCd = bs.berserk ? 3.1 : 4.3;
      break;
    }

    case 'dimension': {
      // S10 【次元傳送門雙向夾擊】：左右同時開啟次元傳送門，雙向夾擊玩家！
      spawnDualPortals('#e879f9');
      bs.specialCd = bs.berserk ? 3.1 : 4.3;
      break;
    }

    case 'solar_god': {
      // S11 日冕超新星雙層爆發
      const cnt = bs.berserk ? 18 : 12;
      for (let i = 0; i < cnt; i++) {
        const a = ((Math.PI * 2) / cnt) * i;
        spawnEnemyBullet(pools, {
          x: bs.x,
          y: bs.y,
          vx: Math.cos(a) * spdBase * 1.1,
          vy: Math.sin(a) * spdBase * 1.1,
          r: 7.4,
          color: '#fef08a',
          shape: 'star',
        });
      }
      spawnShockwave(pools, bs.x, bs.y, 190, '#fbbf24');
      bs.specialCd = bs.berserk ? 3.0 : 4.2;
      break;
    }

    case 'god_omega': {
      // S12 【十字審判光柱網】：橫縱交錯黃金審判光柱！
      spawnCrossJudgmentGrid();
      bs.specialCd = bs.berserk ? 3.6 : 4.8;
      break;
    }

    case 'scrap_titan': {
      // S13 【磁力廢鐵風暴】：渦旋甩出空中炸裂廢鐵塊＋磁力齒輪飛刃！
      for (let i = 0; i < (bs.berserk ? 5 : 3); i++) {
        const a = Math.PI - 0.55 + (1.1 / Math.max(1, (bs.berserk ? 5 : 3) - 1)) * i;
        spawnEnemyBullet(pools, {
          x: bs.x - 105,
          y: bs.y + (Math.random() - 0.5) * 90,
          vx: Math.cos(a) * spdBase * 0.9,
          vy: Math.sin(a) * spdBase * 0.9,
          r: 9,
          color: '#f59e0b',
          shape: 'star',
          splitTimer: 0.72,
          splitColor: '#fbbf24',
          splitCount: 5,
        });
      }
      pools.hazards.spawn((h) => {
        h.x = bs.x - 110;
        h.y = Math.max(60, Math.min(CANVAS_H - 60, p.y));
        h.vx = -310;
        h.vy = (Math.random() - 0.5) * 90;
        h.w = 30;
        h.h = 30;
        h.type = 'gear';
        h.timer = 4;
        h.phase = 'active';
        h.hp = 999;
        h.maxHp = 999;
        h.hitFlash = 0;
        h.t = 0;
      });
      audioSys.explosion(false);
      bs.specialCd = bs.berserk ? 3.1 : 4.2;
      break;
    }

    case 'quantum_core': {
      // S14 量子編譯雷射矩陣：水平雷射掃描＋交錯菱形資料封包
      pools.hazards.spawn((h) => {
        h.x = 0;
        h.y = p.y;
        h.vx = 0;
        h.vy = 0;
        h.w = CANVAS_W;
        h.h = 36;
        h.type = 'cross_laser';
        h.timer = 0.85;
        h.phase = 'warn';
        h.hp = 999;
        h.maxHp = 999;
        h.hitFlash = 0;
        h.t = 0;
      });
      for (let i = 0; i < 6; i++) {
        spawnEnemyBullet(pools, {
          x: bs.x - 45,
          y: 60 + i * 84,
          vx: -spdBase * 1.12,
          vy: 0,
          r: 6.5,
          color: '#34d399',
          shape: 'diamond',
          rot: Math.PI,
        });
      }
      audioSys.laserWarn();
      bs.specialCd = bs.berserk ? 3.3 : 4.5;
      break;
    }

    case 'hydra_mech': {
      // S15 九頭毒霧連環爆
      [-54, 0, 54].forEach((oy) => {
        spawnEnemyBullet(pools, {
          x: bs.x - 110,
          y: bs.y + oy,
          vx: -spdBase * 0.82,
          vy: (p.y - (bs.y + oy)) * 0.35,
          r: 9,
          color: '#bef264',
          shape: 'orb',
          splitTimer: 0.72,
          splitColor: '#a3e635',
          splitCount: 6,
        });
      });
      bs.specialCd = bs.berserk ? 3.1 : 4.3;
      break;
    }

    case 'blackhole_lord': {
      // S16 奇點引力崩塌：3 枚強引力黑洞球呈三角形包夾！
      [-0.38, 0, 0.38].forEach((da) => {
        const ang = Math.atan2(p.y - bs.y, p.x - bs.x) + da;
        spawnEnemyBullet(pools, {
          x: bs.x - 36,
          y: bs.y,
          vx: Math.cos(ang) * spdBase * 0.7,
          vy: Math.sin(ang) * spdBase * 0.7,
          r: 10.5,
          color: '#c084fc',
          shape: 'gravity',
          gravityPull: bs.berserk ? 125 : 95,
        });
      });
      bs.specialCd = bs.berserk ? 3.2 : 4.4;
      break;
    }

    case 'valkyrie_boss': {
      // S17 【緋紅劍氣斬擊波】：雙劍連斬交叉高速巨型月牙劍氣波！
      const ang = Math.atan2(p.y - bs.y, p.x - bs.x);
      const count = bs.berserk ? 7 : 5;
      for (let i = 0; i < count; i++) {
        const da = -0.54 + (1.08 / Math.max(1, count - 1)) * i;
        spawnEnemyBullet(pools, {
          x: bs.x - 86,
          y: bs.y + (i % 2 === 0 ? -36 : 36),
          vx: Math.cos(ang + da) * spdBase * 1.32,
          vy: Math.sin(ang + da) * spdBase * 1.32,
          r: 12,
          color: i % 2 === 0 ? '#fb7185' : '#fde047',
          shape: 'slash',
          rot: ang + da,
        });
      }
      audioSys.wave();
      bs.specialCd = bs.berserk ? 2.7 : 3.9;
      break;
    }

    case 'clock_titan': {
      // S18 時停齒輪逆流：釋放雙巨齒輪＋全周金色時間針
      [-80, 80].forEach((oy) => {
        pools.hazards.spawn((h) => {
          h.x = bs.x - 60;
          h.y = Math.max(55, Math.min(CANVAS_H - 55, bs.y + oy));
          h.vx = -290;
          h.vy = 0;
          h.w = 30;
          h.h = 30;
          h.type = 'gear';
          h.timer = 4;
          h.phase = 'active';
          h.hp = 999;
          h.maxHp = 999;
          h.hitFlash = 0;
          h.t = 0;
        });
      });
      for (let i = 0; i < 12; i++) {
        const a = ((Math.PI * 2) / 12) * i;
        spawnEnemyBullet(pools, {
          x: bs.x,
          y: bs.y,
          vx: Math.cos(a) * spdBase * 0.96,
          vy: Math.sin(a) * spdBase * 0.96,
          r: 6.6,
          color: '#fde047',
          shape: 'diamond',
          rot: a,
        });
      }
      bs.specialCd = bs.berserk ? 3.2 : 4.4;
      break;
    }

    case 'void_twins': {
      // S19 【黑白反轉彈幕】：16 枚陰陽雙極反轉交織陣（白彈折返反轉為黑、黑彈反轉為白！）
      const cnt = bs.berserk ? 16 : 12;
      for (let i = 0; i < cnt; i++) {
        const a = Math.PI - 1.1 + (2.2 / Math.max(1, cnt - 1)) * i;
        const isWhite = i % 2 === 0;
        spawnEnemyBullet(pools, {
          x: bs.x - 24,
          y: bs.y + (isWhite ? 54 : -54),
          vx: Math.cos(a) * spdBase * (isWhite ? 0.86 : 1.04),
          vy: Math.sin(a) * spdBase * (isWhite ? 0.86 : 1.04),
          r: 7.4,
          color: isWhite ? '#f8fafc' : '#334155',
          shape: 'orb',
          reverseTimer: 0.62,
        });
      }
      audioSys.emp();
      bs.specialCd = bs.berserk ? 2.9 : 4.0;
      break;
    }

    case 'genesis_emperor': {
      // S20 【創世全武器輪番轟炸】：依序循環 5 大終極招牌大招！
      const mode = bs.specialPhase % 5;
      bs.specialPhase++;
      if (mode === 0) {
        // 1. 創世十字審判光柱網
        spawnCrossJudgmentGrid();
      } else if (mode === 1) {
        // 2. 創世次元雙向夾擊門
        spawnDualPortals('#fde047');
      } else if (mode === 2) {
        // 3. 創世緋紅七連劍氣斬擊波
        const ang = Math.atan2(p.y - bs.y, p.x - bs.x);
        for (let i = -3; i <= 3; i++) {
          spawnEnemyBullet(pools, {
            x: bs.x - 90,
            y: bs.y,
            vx: Math.cos(ang + i * 0.17) * spdBase * 1.28,
            vy: Math.sin(ang + i * 0.17) * spdBase * 1.28,
            r: 12,
            color: i % 2 === 0 ? '#fde047' : '#e879f9',
            shape: 'slash',
            rot: ang + i * 0.17,
          });
        }
        audioSys.wave();
      } else if (mode === 3) {
        // 4. 創世奇點重力追蹤彈
        for (let i = -2; i <= 2; i++) {
          const ang = Math.PI + i * 0.28;
          spawnEnemyBullet(pools, {
            x: bs.x - 40,
            y: bs.y,
            vx: Math.cos(ang) * spdBase * 0.85,
            vy: Math.sin(ang) * spdBase * 0.85,
            r: 9.5,
            color: '#c084fc',
            shape: 'gravity',
            gravityPull: 110,
            homing: 0.9,
          });
        }
      } else {
        // 5. 創世黑白反轉神罰環
        for (let i = 0; i < 16; i++) {
          const a = ((Math.PI * 2) / 16) * i;
          spawnEnemyBullet(pools, {
            x: bs.x - 20,
            y: bs.y,
            vx: Math.cos(a) * spdBase * 0.95,
            vy: Math.sin(a) * spdBase * 0.95,
            r: 7.4,
            color: i % 2 === 0 ? '#f8fafc' : '#334155',
            shape: 'orb',
            reverseTimer: 0.65,
          });
        }
        audioSys.emp();
      }
      bs.specialCd = bs.berserk ? 2.6 : 3.6;
      break;
    }
  }
}

export function updateBoss(
  state: GameState,
  pools: GamePools,
  dt: number,
  onPlayerDamage: () => void,
  onStageClear: () => void
): void {
  const bs = state.boss;
  if (!bs) return;
  const p = state.player;

  if (bs.hitFlash > 0) bs.hitFlash -= dt;
  if (bs.stunTimer > 0) bs.stunTimer -= dt;
  if (bs.phaseInvulnTimer > 0) bs.phaseInvulnTimer = Math.max(0, bs.phaseInvulnTimer - dt);

  // 衰減分身投影與次元傳送門壽命
  for (let i = bs.mirages.length - 1; i >= 0; i--) {
    bs.mirages[i].alpha -= dt * 0.72;
    if (bs.mirages[i].alpha <= 0) bs.mirages.splice(i, 1);
  }
  for (let i = bs.portals.length - 1; i >= 0; i--) {
    bs.portals[i].life -= dt;
    if (bs.portals[i].life <= 0) bs.portals.splice(i, 1);
  }

  // 更新副砲受擊閃爍；低血量 (<40%) 與已破壞副砲持續冒黑煙火星
  for (const turret of bs.turrets) {
    if (turret.hitFlash > 0) turret.hitFlash -= dt;
    const isLowHp = !turret.destroyed && turret.hp < turret.maxHp * 0.4;
    if ((turret.destroyed || isLowHp) && !bs.dying) {
      turret.smokeCd -= dt;
      if (turret.smokeCd <= 0) {
        spawnSmokeSpark(pools, bs.x + turret.ox, bs.y + turret.oy);
        const baseCd = turret.destroyed ? 0.065 : 0.14;
        turret.smokeCd = (state.lodReduced ? baseCd * 1.9 : baseCd) + Math.random() * 0.045;
      }
    }
  }

  if (bs.maxShield > 0 && bs.shield <= 0 && !bs.dying) {
    bs.shieldCd -= dt;
    if (bs.shieldCd <= 0) {
      bs.shield = bs.maxShield;
      bs.shieldCd = 10.5;
      showBanner(state, '⚠ 蒼穹霸主能量護盾再生！');
    }
  }

  // 4 條血條階段轉換：4→3(強化) → 2(覺醒) → 1(終極狂暴模式 BERSERK！)
  if (bs.hp <= 0 && bs.barsLeft > 1 && !bs.dying) {
    bs.barsLeft--;
    bs.maxHp = Math.round(bs.maxHp * 1.08);
    bs.hp = bs.maxHp;
    bs.hitFlash = 0.35;
    pools.eBullets.clear();

    if (bs.barsLeft === 3) {
      bs.phase = 2;
      triggerRadialImpactFlash(state, bs.x, bs.y, '#f59e0b', 0.38, 22, 0.085, 0.028);
      spawnBigExplosion(pools, bs.x, bs.y, '#fbbf24', 1.25);
      audioSys.subBassBoom(1.0);
      showBanner(state, `⚠ ${bs.name} 外層裝甲擊破！(剩餘 3 條血)`);
    } else if (bs.barsLeft === 2) {
      bs.phase = 2;
      state.slowMoTimer = 0.35;
      state.slowMoScale = 0.35;
      state.bossBerserkWaveTimer = 0.85;
      state.bossBerserkWaveX = bs.x;
      state.bossBerserkWaveY = bs.y;
      addUltCharge(state, 25);
      triggerRadialImpactFlash(state, bs.x, bs.y, '#ef4444', 0.42, 28, 0.07, 0.036);
      spawnBigExplosion(pools, bs.x, bs.y, '#ef4444', 1.45);
      spawnShockwave(pools, bs.x, bs.y, 320, '#ef4444');
      audioSys.subBassBoom(1.15);
      showBanner(state, `🔥 ${bs.name} Phase 2 狂暴覺醒！清彈＋充能 +25%！`);
    } else if (bs.barsLeft === 1) {
      bs.berserk = true;
      bs.phase = 3;
      bs.specialCd = 0.9;
      state.slowMoTimer = 0.35;
      state.slowMoScale = 0.35;
      state.bossBerserkWaveTimer = 1.0;
      state.bossBerserkWaveX = bs.x;
      state.bossBerserkWaveY = bs.y;
      triggerRadialImpactFlash(state, bs.x, bs.y, '#ef4444', 0.48, 32, 0.115, 0.045);
      spawnBigExplosion(pools, bs.x, bs.y, '#ef4444', 1.7);
      spawnShockwave(pools, bs.x, bs.y, 380, '#ef4444');
      spawnShockwave(pools, bs.x, bs.y, 210, '#fde047');
      audioSys.subBassBoom(1.28);
      audioSys.syncBgmIntensity(state.feverTimer > 0, true);
      showBanner(state, `🔥 終極警告！${bs.name} 進入【狂暴模式】最後一條血條！`);
    }
  }

  // 魔王破損冒煙與【狂暴模式】常駐紅色閃電演出
  if (!bs.dying && (bs.berserk || bs.barsLeft <= 2)) {
    bs.berserkSmokeCd -= dt;
    if (bs.berserkSmokeCd <= 0) {
      spawnBossBerserkSmoke(
        pools,
        bs.x + (Math.random() - 0.5) * bs.w * 0.72,
        bs.y + (Math.random() - 0.5) * bs.h * 0.72
      );
      bs.berserkSmokeCd = bs.berserk
        ? 0.055 + Math.random() * 0.035
        : 0.13 + Math.random() * 0.06;
    }

    if (bs.berserk) {
      bs.berserkArcCd -= dt;
      if (bs.berserkArcCd <= 0) {
        const a1 = Math.random() * Math.PI * 2;
        const a2 = a1 + (Math.random() < 0.5 ? 1 : -1) * (0.7 + Math.random() * 1.4);
        const rx = bs.w * 0.46;
        const ry = bs.h * 0.46;
        if (state.bossArcs.length < 10) {
          state.bossArcs.push({
            x1: bs.x + Math.cos(a1) * rx * (0.45 + Math.random() * 0.55),
            y1: bs.y + Math.sin(a1) * ry * (0.45 + Math.random() * 0.55),
            x2: bs.x + Math.cos(a2) * rx * (0.75 + Math.random() * 0.35),
            y2: bs.y + Math.sin(a2) * ry * (0.75 + Math.random() * 0.35),
            life: 0.14,
            maxLife: 0.14,
            color: Math.random() < 0.75 ? '#ef4444' : '#f97316',
          });
        }
        bs.berserkArcCd = 0.05 + Math.random() * 0.055;
      }
    }
  }

  if (bs.hp <= 0 && bs.barsLeft <= 1 && !bs.dying) {
    bs.dying = true;
    bs.dieTimer = 2.6;
    bs.mirages = [];
    bs.portals = [];
    pools.eBullets.clear();
    pools.hazards.clear();
    addScore(state, 5000 + state.stageIdx * 1000);
    audioSys.stopBgm();
    triggerRadialImpactFlash(state, bs.x, bs.y, '#fde047', 0.55, 34, 0.12, 0.048);
    spawnBigExplosion(pools, bs.x, bs.y, '#fbbf24', 1.8);
    audioSys.subBassBoom(1.35);
  }

  if (bs.dying) {
    bs.dieTimer -= dt;
    state.shake = Math.max(state.shake, 14);
    if (Math.random() < 0.45) {
      spawnExplosion(
        pools,
        bs.x + (Math.random() - 0.5) * bs.w,
        bs.y + (Math.random() - 0.5) * bs.h,
        18,
        Math.random() < 0.5 ? '#fbbf24' : '#f97316',
        280
      );
      audioSys.explosion(true);
    }
    if (bs.dieTimer <= 0) {
      triggerRadialImpactFlash(state, bs.x, bs.y, '#ffffff', 0.48, 28, 0.06, 0.04);
      spawnBigExplosion(pools, bs.x, bs.y, '#fde047', 1.9);
      audioSys.subBassBoom(1.3);
      state.boss = null;
      onStageClear();
    }
    return;
  }

  if (bs.stunTimer > 0) return;
  if (bs.breakTimer > 0) {
    bs.breakTimer = Math.max(0, bs.breakTimer - dt);
    bs.breakArcCd -= dt;
    if (bs.breakArcCd <= 0) {
      const a1 = Math.random() * Math.PI * 2;
      const a2 = a1 + (Math.random() < 0.5 ? 1 : -1) * (0.9 + Math.random() * 1.5);
      const rx = bs.w * 0.48;
      const ry = bs.h * 0.48;
      if (state.bossArcs.length < 14) {
        state.bossArcs.push({
          x1: bs.x + Math.cos(a1) * rx * (0.3 + Math.random() * 0.65),
          y1: bs.y + Math.sin(a1) * ry * (0.3 + Math.random() * 0.65),
          x2: bs.x + Math.cos(a2) * rx * (0.7 + Math.random() * 0.4),
          y2: bs.y + Math.sin(a2) * ry * (0.7 + Math.random() * 0.4),
          life: 0.16,
          maxLife: 0.16,
          color: Math.random() < 0.62 ? '#fde047' : '#38bdf8',
        });
      }
      spawnArmorHitFX(
        pools,
        bs.x + (Math.random() - 0.5) * bs.w * 0.6,
        bs.y + (Math.random() - 0.5) * bs.h * 0.6,
        '#fde047',
        3
      );
      bs.breakArcCd = 0.055 + Math.random() * 0.045;
    }
    if (bs.breakTimer <= 0) {
      bs.breakGauge = 0;
      bs.breakMax = Math.round(bs.breakMax * 1.3);
    }
    return;
  }

  bs.t += dt;
  if (bs.x > bs.targetX) {
    bs.x -= 115 * dt;
    return;
  }

  // 75 秒未擊破強制進入狂暴加速
  const prevEnrage = bs.enrageTimer;
  bs.enrageTimer += dt;
  if (prevEnrage < 75 && bs.enrageTimer >= 75) {
    bs.berserk = true;
    bs.phase = 3;
    audioSys.syncBgmIntensity(state.feverTimer > 0, true);
    showBanner(state, '🔥 戰鬥超時 75 秒！魔王進入狂暴加速！');
  }
  const enraged75 = bs.enrageTimer >= 75;
  const cdRate = state.diff.fireRateMul * (1 / 0.75) * (enraged75 ? 1.3 : 1.0);
  const bulletMul = 1.2 * (enraged75 ? 1.18 : 1.0);

  const moveSpd =
    (bs.style === 'stealth' || bs.style === 'valkyrie_boss'
      ? 2.2
      : bs.style === 'train'
        ? 0.85
        : 1.15) +
    (bs.phase - 1) * 0.35;
  if (bs.laserState !== 'fire' && bs.pierceLaserState !== 'fire') {
    bs.y = CANVAS_H / 2 + Math.sin(bs.t * moveSpd) * (bs.style === 'train' ? 100 : 142);
    if (bs.style === 'stealth' || bs.style === 'omega' || bs.style === 'valkyrie_boss') {
      bs.x = bs.targetX + Math.cos(bs.t * 1.7) * 52;
    }
  }

  const spdBase = (195 + bs.phase * 16 + state.stageIdx * 2.5) * state.diff.bulletSpeedMul * bulletMul;

  // Stage 16 暗星克羅諾斯：週期性黑洞引力牽引玩家
  if (bs.style === 'blackhole_lord' && Math.sin(bs.t * 1.4) > 0.25) {
    const gAng = Math.atan2(bs.y - p.y, bs.x - p.x);
    p.x = Math.max(28, Math.min(CANVAS_W - 40, p.x + Math.cos(gAng) * 72 * dt));
    p.y = Math.max(26, Math.min(CANVAS_H - 26, p.y + Math.sin(gAng) * 52 * dt));
  }

  // === 1. S1~S20 各自獨立專屬主攻擊 ===
  bs.fanCd -= dt * cdRate;
  if (bs.fanCd <= 0 && bs.laserState === 'idle') {
    fireBossMainAttack(state, pools, bs, spdBase);
  }

  // === 1.5. S1~S20 專屬二階段／狂暴招牌必殺技 ===
  if (bs.phase >= 2 && bs.laserState === 'idle') {
    bs.specialCd -= dt * cdRate;
    if (bs.specialCd <= 0) {
      fireBossSignatureSpecial(state, pools, bs, spdBase);
    }
  }

  // === 1.8. 自機狙擊連發彈（3 發高速連射）===
  bs.snipeBurstCd -= dt * cdRate;
  if (bs.snipeBurstCd <= 0 && bs.laserState === 'idle' && bs.pierceLaserState === 'idle') {
    const snipeSpd = (340 + state.stageIdx * 5) * state.diff.bulletSpeedMul * bulletMul;
    for (let k = 0; k < 3; k++) {
      state.scheduledEvents.push({
        t: k * 0.11,
        fn: () => {
          const b = state.boss;
          if (!b || b.dying || b.breakTimer > 0) return;
          const ang = Math.atan2(state.player.y - b.y, state.player.x - (b.x - 58));
          spawnEnemyBullet(pools, {
            x: b.x - 58,
            y: b.y,
            vx: Math.cos(ang) * snipeSpd,
            vy: Math.sin(ang) * snipeSpd,
            r: 6.4,
            color: '#ff1744',
            shape: 'diamond',
            rot: ang,
          });
        },
      });
    }
    bs.snipeBurstCd = bs.phase === 3 ? 2.4 : 3.2;
  }

  // === 1.9. 0.65 秒紅線預警貫穿雷射 ===
  if (bs.pierceLaserState === 'idle') {
    bs.pierceLaserCd -= dt * cdRate;
    if (bs.pierceLaserCd <= 0 && bs.laserState === 'idle') {
      bs.pierceLaserState = 'warn';
      bs.pierceLaserTimer = 0.65;
      bs.pierceLaserY = Math.max(40, Math.min(CANVAS_H - 40, p.y));
      audioSys.laserWarn();
    }
  } else if (bs.pierceLaserState === 'warn') {
    bs.pierceLaserTimer -= dt;
    if (bs.pierceLaserTimer <= 0) {
      bs.pierceLaserState = 'fire';
      bs.pierceLaserTimer = 0.55;
      audioSys.bossLaser();
    }
  } else if (bs.pierceLaserState === 'fire') {
    bs.pierceLaserTimer -= dt;
    if (p.invuln <= 0 && p.x < bs.x - 35 && Math.abs(p.y - bs.pierceLaserY) < 20) {
      onPlayerDamage();
    }
    if (bs.pierceLaserTimer <= 0) {
      bs.pierceLaserState = 'idle';
      bs.pierceLaserCd = bs.phase === 3 ? 4.2 : 5.4;
    }
  }

  // === 2. 副砲狙擊齊射（部位破壞後該側停止射擊）===
  bs.turretCd -= dt * cdRate;
  if (bs.turretCd <= 0) {
    for (const turret of bs.turrets) {
      if (turret.destroyed) continue;
      const tx = bs.x + turret.ox;
      const ty = bs.y + turret.oy;
      const ang = Math.atan2(p.y - ty, p.x - (bs.x - 45));
      const spd = (275 + state.stageIdx * 5) * state.diff.bulletSpeedMul * bulletMul;
      spawnEnemyBullet(pools, {
        x: tx,
        y: ty,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: 7.5,
        color: '#e040fb',
        shape: 'star',
      });
    }
    if (bs.phase >= 2 || bs.style === 'stealth') {
      const diamondOffsets: number[] = [0];
      if (!bs.turrets[0].destroyed) diamondOffsets.push(-30);
      if (!bs.turrets[1].destroyed) diamondOffsets.push(30);
      diamondOffsets.forEach((oy) => {
        const ang = Math.atan2(p.y - (bs.y + oy), p.x - (bs.x - 55));
        const spd = (315 + state.stageIdx * 5) * state.diff.bulletSpeedMul * bulletMul;
        spawnEnemyBullet(pools, {
          x: bs.x - 58,
          y: bs.y + oy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 6.5,
          color: '#ff1744',
          shape: 'diamond',
          rot: ang,
        });
      });
    }
    bs.turretCd =
      bs.style === 'stealth' ? 1.55 : bs.phase === 3 ? 1.6 : bs.phase === 2 ? 2.05 : 2.55;
  }

  // === 3. 二、三階段螺旋彈幕 ===
  if (bs.phase >= 2) {
    bs.spiralCd -= dt * cdRate;
    if (bs.spiralCd <= 0) {
      bs.spiralAngle += bs.style === 'omega' ? 0.44 : 0.34;
      const arms = (bs.phase === 3 ? 6 : 4) + (bs.style === 'omega' ? 2 : 0);
      const spd = (185 + state.stageIdx * 2) * state.diff.bulletSpeedMul * bulletMul;
      for (let i = 0; i < arms; i++) {
        const a = bs.spiralAngle + ((Math.PI * 2) / arms) * i;
        spawnEnemyBullet(pools, {
          x: bs.x - 30,
          y: bs.y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          r: 6,
          color: '#ff9100',
          shape: 'orb',
        });
      }
      bs.spiralCd = bs.phase === 3 ? 0.34 : 0.45;
    }
  }

  // === 4. 三階段招牌巨砲 ===
  if (bs.phase === 3) {
    if (bs.laserState === 'idle') {
      bs.laserCd -= dt;
      if (bs.laserCd <= 0) {
        bs.laserState = 'charge';
        bs.laserTimer = 1.1;
        audioSys.laserWarn();
      }
    } else if (bs.laserState === 'charge') {
      bs.laserTimer -= dt;
      if (bs.laserTimer <= 0) {
        bs.laserState = 'fire';
        bs.laserTimer = 1.25;
        state.shake = 10;
        audioSys.bossLaser();
      }
    } else if (bs.laserState === 'fire') {
      bs.laserTimer -= dt;
      if (p.invuln <= 0 && p.x < bs.x - 40) {
        if (
          bs.style === 'twins' ||
          bs.style === 'void_twins' ||
          bs.style === 'genesis_emperor'
        ) {
          if (Math.abs(p.y - (bs.y - 58)) < 26 || Math.abs(p.y - (bs.y + 58)) < 26) {
            onPlayerDamage();
          }
        } else if (Math.abs(p.y - bs.y) < 34) {
          onPlayerDamage();
        }
      }
      if (bs.laserTimer <= 0) {
        bs.laserState = 'idle';
        bs.laserCd = 4.4;
      }
    }
  }

  // === 5. 無人機釋放 ===
  bs.droneCd -= dt;
  if (bs.droneCd <= 0) {
    spawnEnemy(state, pools, 'drone', Math.max(45, bs.y - 75));
    spawnEnemy(state, pools, 'drone', Math.min(CANVAS_H - 45, bs.y + 75));
    bs.droneCd = bs.phase === 3 ? 4.2 : 5.4;
  }
}
