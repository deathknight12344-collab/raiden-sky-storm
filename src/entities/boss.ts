import { CANVAS_H, CANVAS_W } from '../config/constants';
import { currentStage, showBanner, type GameState } from '../game/gameState';
import { spriteLoader } from '../renderer/spriteLoader';
import { audioSys } from '../systems/audioSystem';
import { addScore, addUltCharge, getAtkMul } from '../systems/grazeFeverSystem';
import { spawnEnemy } from './enemy';
import {
  spawnBossBerserkSmoke,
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
  const barHp = Math.round(bCfg.hp * state.diff.bossHpMul * 0.36);
  const turretHp = Math.max(45, Math.round(barHp * 0.42));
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
    laserState: 'idle',
    laserTimer: 0,
    laserCd: 4.2,
    hitFlash: 0,
    stunTimer: 0,
    dying: false,
    dieTimer: 0,
    berserkSmokeCd: 0,
    berserkArcCd: 0,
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
  audioSys.startBgm('boss', state.stageIdx, () => state.running && !state.paused);
}

export function applyDamageToBoss(
  state: GameState,
  dmg: number,
  isUlt = false,
  pierceDef = 0
): void {
  if (!state.boss || state.boss.dying) return;
  // 魔王防禦減傷系統（電漿雷射可無視 35% 裝甲防禦！）
  const baseDef = Math.min(0.42, state.boss.armorDef + (state.boss.berserk ? 0.05 : 0));
  const defRate = Math.max(0, baseDef * (1 - pierceDef));
  const atkScale = isUlt ? 1.0 : getAtkMul(state);
  const realDmg = Math.max(0.35, dmg * atkScale * (1 - defRate));
  if (state.boss.shield > 0) {
    state.boss.shield = Math.max(0, state.boss.shield - realDmg);
    state.boss.hitFlash = 0.05;
    audioSys.shieldBlock();
    return;
  }
  state.boss.hp -= realDmg;
  state.boss.hitFlash = 0.06;
  audioSys.hit();
}

export function applyDamageToBossTurret(
  state: GameState,
  pools: GamePools,
  turretIdx: 0 | 1,
  dmg: number,
  isUlt = false,
  pierceDef = 0,
  onUltChanged?: () => void
): boolean {
  const bs = state.boss;
  if (!bs || bs.dying) return false;
  const turret = bs.turrets[turretIdx];
  if (!turret || turret.destroyed) return false;

  const defRate = Math.max(0, bs.armorDef * 0.5 * (1 - pierceDef));
  const atkScale = isUlt ? 1.0 : getAtkMul(state);
  const realDmg = Math.max(0.4, dmg * atkScale * (1 - defRate));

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

    const tx = bs.x + turret.ox;
    const ty = bs.y + turret.oy;
    spawnExplosion(pools, tx, ty, 24, '#f97316', 240);
    spawnExplosion(pools, tx, ty, 12, '#fde047', 160);
    spawnShockwave(pools, tx, ty, 130, '#fbbf24');
    spawnSmokeSpark(pools, tx, ty);
    state.shake = Math.max(state.shake, 11);
    audioSys.explosion(true);

    // 部位破壞額外分數 + 大絕充能 + 噴出大量金幣
    const bonusPts = 1500 + state.stageIdx * 200;
    addScore(state, bonusPts);
    addUltCharge(state, 18, onUltChanged);

    for (let i = 0; i < 8; i++) {
      const a = Math.PI * 0.55 + (Math.PI * 0.9 * i) / 7 + (Math.random() - 0.5) * 0.25;
      const spd = 150 + Math.random() * 140;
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

    spawnFloatText(pools, tx, ty - 14, `部位破壞! +${bonusPts}`, '#fde047');
    showBanner(state, `💥 部位破壞！${turret.label}副砲摧毀（停止射擊・噴出大量金幣！）`);
    return true;
  }

  audioSys.hit();
  return false;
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

  // 更新副砲受擊閃爍與已破壞副砲持續冒黑煙火星
  for (const turret of bs.turrets) {
    if (turret.hitFlash > 0) turret.hitFlash -= dt;
    if (turret.destroyed && !bs.dying) {
      turret.smokeCd -= dt;
      if (turret.smokeCd <= 0) {
        spawnSmokeSpark(pools, bs.x + turret.ox, bs.y + turret.oy);
        turret.smokeCd = 0.065 + Math.random() * 0.045;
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
    state.shake = 18;
    // 破甲 / 狂暴慢動作頓幀 0.08 秒 + 全畫面色差閃光震波
    state.hitStopTimer = 0.08;
    state.chromaticFlashTimer = 0.36;
    pools.eBullets.clear();

    if (bs.barsLeft === 3) {
      bs.phase = 2;
      state.chromaticColor = '#f59e0b';
      spawnShockwave(pools, bs.x, bs.y, 260, '#f59e0b');
      spawnShockwave(pools, bs.x, bs.y, 140, '#fef08a');
      spawnExplosion(pools, bs.x, bs.y, 18, '#fbbf24', 240);
      audioSys.explosion(true);
      showBanner(state, `⚠ ${bs.name} 外層裝甲擊破！(剩餘 3 條血)`);
    } else if (bs.barsLeft === 2) {
      bs.phase = 2;
      state.chromaticColor = '#c084fc';
      spawnShockwave(pools, bs.x, bs.y, 300, '#c084fc');
      spawnShockwave(pools, bs.x, bs.y, 165, '#f0abfc');
      spawnExplosion(pools, bs.x, bs.y, 24, '#c084fc', 260);
      audioSys.explosion(true);
      showBanner(state, `⚡ ${bs.name} 核心覺醒，彈幕加速！(剩餘 2 條血)`);
    } else if (bs.barsLeft === 1) {
      bs.berserk = true;
      bs.phase = 3;
      state.shake = 24;
      state.chromaticColor = '#ef4444';
      spawnShockwave(pools, bs.x, bs.y, 380, '#ef4444');
      spawnShockwave(pools, bs.x, bs.y, 210, '#fde047');
      spawnExplosion(pools, bs.x, bs.y, 36, '#ef4444', 320);
      spawnExplosion(pools, bs.x, bs.y, 16, '#fbbf24', 220);
      audioSys.nuke();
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
    pools.eBullets.clear();
    pools.hazards.clear();
    addScore(state, 5000 + state.stageIdx * 1000);
    audioSys.stopBgm();
    audioSys.nuke();
  }

  if (bs.dying) {
    bs.dieTimer -= dt;
    state.shake = 12;
    if (Math.random() < 0.45) {
      spawnExplosion(
        pools,
        bs.x + (Math.random() - 0.5) * bs.w,
        bs.y + (Math.random() - 0.5) * bs.h,
        16,
        '#fbbf24',
        260
      );
      audioSys.explosion(true);
    }
    if (bs.dieTimer <= 0) {
      state.boss = null;
      onStageClear();
    }
    return;
  }

  if (bs.stunTimer > 0) return;

  bs.t += dt;
  if (bs.x > bs.targetX) {
    bs.x -= 115 * dt;
    return;
  }

  const moveSpd =
    (bs.style === 'stealth' ? 2.2 : bs.style === 'train' ? 0.85 : 1.15) +
    (bs.phase - 1) * 0.35;
  if (bs.laserState !== 'fire') {
    bs.y = CANVAS_H / 2 + Math.sin(bs.t * moveSpd) * (bs.style === 'train' ? 100 : 142);
    if (bs.style === 'stealth' || bs.style === 'omega') {
      bs.x = bs.targetX + Math.cos(bs.t * 1.7) * 52;
    }
  }

  const spdBase = (195 + bs.phase * 16 + state.stageIdx * 2.5) * state.diff.bulletSpeedMul;

  // Stage 16 暗星克羅諾斯：週期性黑洞引力牽引玩家
  if (bs.style === 'blackhole_lord' && Math.sin(bs.t * 1.4) > 0.25) {
    const gAng = Math.atan2(bs.y - p.y, bs.x - p.x);
    p.x = Math.max(28, Math.min(CANVAS_W - 40, p.x + Math.cos(gAng) * 72 * dt));
    p.y = Math.max(26, Math.min(CANVAS_H - 26, p.y + Math.sin(gAng) * 52 * dt));
  }

  // === 1. 專屬主攻擊 (全 20 關魔王各有招牌招式) ===
  bs.fanCd -= dt * state.diff.fireRateMul;
  if (bs.fanCd <= 0 && bs.laserState === 'idle') {
    if (bs.style === 'frost_dragon') {
      [-0.28, 0, 0.28].forEach((da) => {
        const ang = Math.PI + da;
        pools.eBullets.spawn((b) => {
          b.x = bs.x - 80;
          b.y = bs.y;
          b.vx = Math.cos(ang) * spdBase * 0.92;
          b.vy = Math.sin(ang) * spdBase * 0.92;
          b.r = 8.5;
          b.color = '#7dd3fc';
          b.shape = 'diamond';
          b.rot = ang;
          b.grazed = false;
          b.waveAmp = 0;
          b.waveFreq = 0;
          b.baseVy = 0;
          b.age = 0;
          b.splitTimer = 0.85;
        });
      });
      bs.fanCd = bs.phase === 3 ? 1.35 : 1.75;
    } else if (bs.style === 'dimension' || bs.style === 'valkyrie_boss') {
      const ang = Math.atan2(p.y - bs.y, p.x - bs.x);
      [-0.36, -0.18, 0, 0.18, 0.36].forEach((da) => {
        pools.eBullets.spawn((b) => {
          b.x = bs.x - 70;
          b.y = bs.y;
          b.vx = Math.cos(ang + da) * spdBase * 1.15;
          b.vy = Math.sin(ang + da) * spdBase * 1.15;
          b.r = 6.8;
          b.color = bs.color;
          b.shape = 'diamond';
          b.rot = ang + da;
          b.grazed = false;
          b.waveAmp = 0;
          b.waveFreq = 0;
          b.baseVy = 0;
          b.age = 0;
          b.splitTimer = 0;
        });
      });
      bs.fanCd = bs.phase === 3 ? 1.05 : 1.45;
    } else if (bs.style === 'solar_god' || bs.style === 'blackhole_lord') {
      const cnt = 10 + bs.phase * 2;
      for (let i = 0; i < cnt; i++) {
        const a = ((Math.PI * 2) / cnt) * i + bs.t;
        pools.eBullets.spawn((b) => {
          b.x = bs.x - 20;
          b.y = bs.y;
          b.vx = Math.cos(a) * spdBase * 0.9;
          b.vy = Math.sin(a) * spdBase * 0.9;
          b.r = 7;
          b.color = bs.color;
          b.shape = 'star';
          b.rot = 0;
          b.grazed = false;
          b.waveAmp = 0;
          b.waveFreq = 0;
          b.baseVy = 0;
          b.age = 0;
          b.splitTimer = 0;
        });
      }
      bs.fanCd = bs.phase === 3 ? 1.2 : 1.6;
    } else if (bs.style === 'quantum_core' || bs.style === 'scrap_titan') {
      const gapIdx = Math.floor(Math.random() * 5);
      for (let row = 0; row < 6; row++) {
        if (row === gapIdx) continue;
        const ry = 60 + row * 84;
        pools.eBullets.spawn((b) => {
          b.x = bs.x - 60;
          b.y = ry;
          b.vx = -spdBase * 1.05;
          b.vy = 0;
          b.r = 7;
          b.color = bs.color;
          b.shape = 'orb';
          b.grazed = false;
          b.waveAmp = 0;
          b.waveFreq = 0;
          b.baseVy = 0;
          b.age = 0;
          b.splitTimer = 0;
        });
      }
      bs.fanCd = bs.phase === 3 ? 1.15 : 1.55;
    } else if (bs.style === 'hydra_mech') {
      [-46, 0, 46].forEach((oy, idx) => {
        pools.eBullets.spawn((b) => {
          b.x = bs.x - 90;
          b.y = bs.y + oy;
          b.vx = -spdBase * 0.95;
          b.vy = 0;
          b.baseVy = 0;
          b.r = 7.5;
          b.color = '#a3e635';
          b.shape = 'orb';
          b.grazed = false;
          b.waveAmp = 130;
          b.waveFreq = 7;
          b.age = idx * 1.1;
          b.splitTimer = 0;
        });
      });
      bs.fanCd = bs.phase === 3 ? 0.65 : 0.9;
    } else if (bs.style === 'clock_titan') {
      bs.spiralAngle += 0.28;
      for (let arm = 0; arm < 3; arm++) {
        const a = bs.spiralAngle + ((Math.PI * 2) / 3) * arm;
        pools.eBullets.spawn((b) => {
          b.x = bs.x - 10;
          b.y = bs.y;
          b.vx = Math.cos(a) * spdBase * 0.92;
          b.vy = Math.sin(a) * spdBase * 0.92;
          b.r = 7;
          b.color = '#fcd34d';
          b.shape = 'diamond';
          b.rot = a;
          b.grazed = false;
          b.waveAmp = 0;
          b.waveFreq = 0;
          b.baseVy = 0;
          b.age = 0;
          b.splitTimer = 0;
        });
      }
      bs.fanCd = bs.phase === 3 ? 0.24 : 0.34;
    } else if (
      bs.style === 'void_twins' ||
      bs.style === 'god_omega' ||
      bs.style === 'genesis_emperor'
    ) {
      bs.altToggle = (bs.altToggle + 1) % 2;
      const cnt = 14 + bs.phase * 2;
      for (let i = 0; i < cnt; i++) {
        const a = ((Math.PI * 2) / cnt) * i + bs.altToggle * 0.22;
        pools.eBullets.spawn((b) => {
          b.x = bs.x - 20;
          b.y = bs.y;
          b.vx = Math.cos(a) * spdBase * 0.88;
          b.vy = Math.sin(a) * spdBase * 0.88;
          b.baseVy = b.vy;
          b.r = 7;
          b.color = bs.altToggle ? '#fde047' : '#e879f9';
          b.shape = bs.altToggle ? 'star' : 'orb';
          b.rot = 0;
          b.grazed = false;
          b.waveAmp = bs.altToggle ? 65 : 0;
          b.waveFreq = 5;
          b.age = 0;
          b.splitTimer = 0;
        });
      }
      bs.fanCd = bs.phase === 3 ? 1.15 : 1.5;
    } else if (bs.style === 'mech') {
      [-63, 63].forEach((oy) => {
        for (let k = -1; k <= 1; k++) {
          pools.eBullets.spawn((b) => {
            b.x = bs.x - 95;
            b.y = bs.y + oy + k * 10;
            b.vx = -spdBase * 1.18;
            b.vy = k * 22;
            b.r = 7;
            b.color = '#ff6d00';
            b.shape = 'diamond';
            b.rot = Math.PI;
            b.grazed = false;
            b.waveAmp = 0;
            b.waveFreq = 0;
            b.baseVy = 0;
            b.age = 0;
            b.splitTimer = 0;
          });
        }
      });
      bs.fanCd = bs.phase === 3 ? 1.2 : 1.65;
    } else if (bs.style === 'kraken') {
      const count = 6 + bs.phase + state.diff.extraBullets;
      for (let i = 0; i < count; i++) {
        const ang = Math.PI - 0.7 + (1.4 / (count - 1)) * i;
        pools.eBullets.spawn((b) => {
          b.x = bs.x - 75;
          b.y = bs.y;
          b.vx = Math.cos(ang) * spdBase * 0.88;
          b.vy = Math.sin(ang) * spdBase * 0.88;
          b.baseVy = b.vy;
          b.r = 7.5;
          b.color = '#2dd4bf';
          b.shape = 'orb';
          b.grazed = false;
          b.waveAmp = 115;
          b.waveFreq = 6.5;
          b.age = i * 0.35;
          b.splitTimer = 0;
        });
      }
      bs.fanCd = bs.phase === 3 ? 1.45 : 1.85;
    } else if (bs.style === 'twins') {
      [-58, 58].forEach((oy) => {
        const ang = Math.atan2(p.y - (bs.y + oy), p.x - (bs.x - 65));
        [-0.24, -0.08, 0.08, 0.24].forEach((da) => {
          pools.eBullets.spawn((b) => {
            b.x = bs.x - 65;
            b.y = bs.y + oy;
            b.vx = Math.cos(ang + da) * spdBase;
            b.vy = Math.sin(ang + da) * spdBase;
            b.r = 6.5;
            b.color = '#ff5722';
            b.shape = 'orb';
            b.grazed = false;
            b.waveAmp = 0;
            b.waveFreq = 0;
            b.baseVy = 0;
            b.age = 0;
            b.splitTimer = 0;
          });
        });
      });
      bs.fanCd = bs.phase === 3 ? 1.35 : 1.75;
    } else if (bs.style === 'train') {
      const carY = [-58, 0, 58][bs.carIdx % 3];
      bs.carIdx++;
      for (let k = -2; k <= 2; k++) {
        pools.eBullets.spawn((b) => {
          b.x = bs.x - 92;
          b.y = bs.y + carY + k * 14;
          b.vx = -spdBase * 1.08;
          b.vy = k * 18;
          b.r = 7;
          b.color = '#60a5fa';
          b.shape = 'star';
          b.rot = 0;
          b.grazed = false;
          b.waveAmp = 0;
          b.waveFreq = 0;
          b.baseVy = 0;
          b.age = 0;
          b.splitTimer = 0;
        });
      }
      bs.fanCd = bs.phase === 3 ? 0.72 : 0.95;
    } else if (bs.style === 'omega') {
      bs.altToggle = (bs.altToggle + 1) % 2;
      const cnt = 12 + bs.phase * 2 + state.diff.extraBullets;
      for (let i = 0; i < cnt; i++) {
        const a = ((Math.PI * 2) / cnt) * i + bs.altToggle * 0.25;
        pools.eBullets.spawn((b) => {
          b.x = bs.x - 15;
          b.y = bs.y;
          b.vx = Math.cos(a) * spdBase * 0.86;
          b.vy = Math.sin(a) * spdBase * 0.86;
          b.r = 6.8;
          b.color = bs.altToggle ? '#4ade80' : '#e040fb';
          b.shape = bs.altToggle ? 'star' : 'orb';
          b.rot = 0;
          b.grazed = false;
          b.waveAmp = 0;
          b.waveFreq = 0;
          b.baseVy = 0;
          b.age = 0;
          b.splitTimer = 0;
        });
      }
      bs.fanCd = bs.phase === 3 ? 1.25 : 1.65;
    } else {
      const count = (bs.phase === 3 ? 11 : bs.phase === 2 ? 9 : 7) + state.diff.extraBullets;
      for (let i = 0; i < count; i++) {
        const ang = Math.PI - 0.84 + (1.68 / (count - 1)) * i;
        pools.eBullets.spawn((b) => {
          b.x = bs.x - 65;
          b.y = bs.y;
          b.vx = Math.cos(ang) * spdBase;
          b.vy = Math.sin(ang) * spdBase;
          b.r = 7;
          b.color = bs.phase === 3 ? '#ff6d00' : '#ff2e63';
          b.shape = 'orb';
          b.grazed = false;
          b.waveAmp = 0;
          b.waveFreq = 0;
          b.baseVy = 0;
          b.age = 0;
          b.splitTimer = 0;
        });
      }
      bs.fanCd = Math.max(
        1.25,
        (bs.phase === 3 ? 1.45 : bs.phase === 2 ? 1.75 : 2.05) - state.stageIdx * 0.03
      );
    }
  }

  // === 2. 副砲狙擊齊射（部位破壞後該側停止射擊）===
  bs.turretCd -= dt * state.diff.fireRateMul;
  if (bs.turretCd <= 0) {
    for (const turret of bs.turrets) {
      if (turret.destroyed) continue;
      const tx = bs.x + turret.ox;
      const ty = bs.y + turret.oy;
      const ang = Math.atan2(p.y - ty, p.x - (bs.x - 45));
      const spd = (275 + state.stageIdx * 5) * state.diff.bulletSpeedMul;
      pools.eBullets.spawn((b) => {
        b.x = tx;
        b.y = ty;
        b.vx = Math.cos(ang) * spd;
        b.vy = Math.sin(ang) * spd;
        b.r = 7.5;
        b.color = '#e040fb';
        b.shape = 'star';
        b.rot = 0;
        b.grazed = false;
        b.waveAmp = 0;
        b.waveFreq = 0;
        b.baseVy = 0;
        b.age = 0;
        b.splitTimer = 0;
      });
    }
    if (bs.phase >= 2 || bs.style === 'stealth') {
      const diamondOffsets: number[] = [0];
      if (!bs.turrets[0].destroyed) diamondOffsets.push(-30);
      if (!bs.turrets[1].destroyed) diamondOffsets.push(30);
      diamondOffsets.forEach((oy) => {
        const ang = Math.atan2(p.y - (bs.y + oy), p.x - (bs.x - 55));
        const spd = (315 + state.stageIdx * 5) * state.diff.bulletSpeedMul;
        pools.eBullets.spawn((b) => {
          b.x = bs.x - 58;
          b.y = bs.y + oy;
          b.vx = Math.cos(ang) * spd;
          b.vy = Math.sin(ang) * spd;
          b.r = 6.5;
          b.color = '#ff1744';
          b.shape = 'diamond';
          b.rot = ang;
          b.grazed = false;
          b.waveAmp = 0;
          b.waveFreq = 0;
          b.baseVy = 0;
          b.age = 0;
          b.splitTimer = 0;
        });
      });
    }
    bs.turretCd =
      bs.style === 'stealth' ? 1.55 : bs.phase === 3 ? 1.6 : bs.phase === 2 ? 2.05 : 2.55;
  }

  // === 3. 二、三階段螺旋彈幕 ===
  if (bs.phase >= 2) {
    bs.spiralCd -= dt * state.diff.fireRateMul;
    if (bs.spiralCd <= 0) {
      bs.spiralAngle += bs.style === 'omega' ? 0.44 : 0.34;
      const arms = (bs.phase === 3 ? 6 : 4) + (bs.style === 'omega' ? 2 : 0);
      const spd = (185 + state.stageIdx * 2) * state.diff.bulletSpeedMul;
      for (let i = 0; i < arms; i++) {
        const a = bs.spiralAngle + ((Math.PI * 2) / arms) * i;
        pools.eBullets.spawn((b) => {
          b.x = bs.x - 30;
          b.y = bs.y;
          b.vx = Math.cos(a) * spd;
          b.vy = Math.sin(a) * spd;
          b.r = 6;
          b.color = '#ff9100';
          b.shape = 'orb';
          b.grazed = false;
          b.waveAmp = 0;
          b.waveFreq = 0;
          b.baseVy = 0;
          b.age = 0;
          b.splitTimer = 0;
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
