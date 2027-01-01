import { CANVAS_H, CANVAS_W } from '../config/constants';
import {
  currentStage,
  showBanner,
  triggerRadialImpactFlash,
  type GameState,
} from '../game/gameState';
import type { MiniBossArchetype } from '../game/types';
import { audioSys } from '../systems/audioSystem';
import { trackBountyMiniBossKill } from '../systems/bountySystem';
import { addScore, addUltCharge, getAtkMul, registerComboKill } from '../systems/grazeFeverSystem';
import { saveSys } from '../systems/saveSystem';
import {
  getChipArmorPierce,
  getChipBossDmgMul,
  getChipCoinMul,
  getChipShieldDmgMul,
} from '../systems/tacticalChipSystem';
import { spawnEnemy } from './enemy';
import {
  spawnBigExplosion,
  spawnEnemyBullet,
  spawnFloatText,
  spawnShockwave,
  type GamePools,
} from './pools';

interface MiniBossTemplate {
  archetype: MiniBossArchetype;
  name: string;
  color: string;
  accent: string;
  w: number;
  h: number;
}

const MINIBOSS_TEMPLATES: readonly MiniBossTemplate[] = [
  {
    archetype: 'heavy_cruiser',
    name: '重裝巡洋艦「鐵甲賞金號」',
    color: '#f59e0b',
    accent: '#fde047',
    w: 126,
    h: 82,
  },
  {
    archetype: 'twin_laser',
    name: '雙聯裝雷射艇「雙極光刃」',
    color: '#38bdf8',
    accent: '#a5f3fc',
    w: 118,
    h: 76,
  },
  {
    archetype: 'aegis_carrier',
    name: '護盾突擊艦「蒼穹堡壘」',
    color: '#a855f7',
    accent: '#f0abfc',
    w: 130,
    h: 88,
  },
  {
    archetype: 'plasma_destroyer',
    name: '電漿驅逐艦「雷霆獵手」',
    color: '#fb7185',
    accent: '#fde047',
    w: 122,
    h: 78,
  },
];

export function spawnMiniBoss(state: GameState): void {
  const st = currentStage(state);
  const tpl = MINIBOSS_TEMPLATES[state.stageIdx % MINIBOSS_TEMPLATES.length];
  const diffScale = state.diffKey === 'easy' ? 0.85 : state.diffKey === 'hell' ? 1.18 : 1.0;
  const coopMul = state.coopActive ? 2.2 : 1.0;
  const maxHp = Math.round((86 + state.stageIdx * 17) * diffScale * coopMul);
  const maxShield = Math.round(maxHp * 0.42);

  state.miniBoss = {
    stageId: st.id,
    name: tpl.name,
    archetype: tpl.archetype,
    color: tpl.color,
    accent: tpl.accent,
    x: CANVAS_W + 120,
    y: CANVAS_H * 0.5,
    targetX: CANVAS_W - 180,
    w: tpl.w,
    h: tpl.h,
    hp: maxHp,
    maxHp,
    shield: maxShield,
    maxShield,
    timeLeft: 15.0,
    maxTime: 15.0,
    entered: false,
    retreating: false,
    t: 0,
    fireCd: 1.0,
    altFireCd: 2.3,
    hitFlash: 0,
    shieldFlash: 0,
    stunTimer: 0,
    shieldBroken: false,
  };

  audioSys.playTone(520, 320, 0.28, 'sawtooth', 0.14);
  showBanner(state, `🎯 懸賞精英戰艦【${tpl.name}】出現！限時 15 秒擊破奪寶！`);
}

export function applyDamageToMiniBoss(
  state: GameState,
  pools: GamePools,
  dmg: number,
  isUlt = false,
  pierceDef = 0,
  onUltChanged?: () => void,
  isCrit = false
): boolean {
  const mb = state.miniBoss;
  if (!mb || mb.retreating) return false;

  const atkScale = isUlt ? 1.0 : getAtkMul(state) * getChipBossDmgMul(state);
  const totalPierce = Math.min(0.85, pierceDef + getChipArmorPierce(state));
  const armorReduction = Math.max(0, 0.14 * (1 - totalPierce));
  const baseRealDmg = Math.max(0.4, dmg * atkScale * (1 - armorReduction));

  if (mb.shield > 0) {
    const shieldDmg = baseRealDmg * getChipShieldDmgMul(state);
    mb.shield = Math.max(0, mb.shield - shieldDmg);
    mb.shieldFlash = 0.08;
    if (mb.shield <= 0 && !mb.shieldBroken) {
      mb.shieldBroken = true;
      mb.stunTimer = 0.45;
      triggerRadialImpactFlash(state, mb.x, mb.y, '#38bdf8', 0.24, 14, 0.05, 0.02);
      spawnBigExplosion(pools, mb.x, mb.y, '#38bdf8', 0.85);
      spawnFloatText(pools, mb.x, mb.y - 36, '💥 破盾！', '#38bdf8');
      audioSys.subBassBoom(0.75);
      addScore(state, 600);
    } else {
      audioSys.shieldBlock();
    }
    return false;
  }

  mb.hp -= baseRealDmg;
  mb.hitFlash = 0.07;

  if (mb.hp <= 0) {
    const bx = mb.x;
    const by = mb.y;
    const bName = mb.name;
    const stageId = mb.stageId;
    state.miniBoss = null;

    // Dramatic arcade defeat VFX + Sub-bass boom
    triggerRadialImpactFlash(state, bx, by, '#fbbf24', 0.36, 22, 0.08, 0.032);
    spawnBigExplosion(pools, bx, by, '#f97316', 1.25);
    spawnShockwave(pools, bx, by, 140, '#ffffff');
    audioSys.subBassBoom(1.12);

    // Guaranteed Weapon Upgrade Chip ('U')
    pools.items.spawn((it) => {
      it.x = bx;
      it.y = by;
      it.vx = -42;
      it.vy = 0;
      it.type = 'U';
      it.subIdx = 0;
      it.cycleTimer = 0;
      it.t = 0;
    });

    // Shower of gold coins
    const coinCount = 14;
    for (let i = 0; i < coinCount; i++) {
      const a = ((Math.PI * 2) / coinCount) * i + (Math.random() - 0.5) * 0.25;
      const spd = 120 + Math.random() * 170;
      pools.items.spawn((it) => {
        it.x = bx;
        it.y = by;
        it.vx = Math.cos(a) * spd;
        it.vy = Math.sin(a) * spd;
        it.type = 'G';
        it.subIdx = 0;
        it.cycleTimer = 0;
        it.t = 0;
      });
    }

    // Immediate bounty coin bonus
    const bountyBonus = Math.round((45 + stageId * 10) * getChipCoinMul(state));
    saveSys.addCoins(bountyBonus);

    registerComboKill(state);
    addScore(state, 2800 + state.stageIdx * 350);
    addUltCharge(state, 28, onUltChanged);
    trackBountyMiniBossKill(state);

    spawnFloatText(pools, bx, by - 20, `懸賞擊破! +${bountyBonus}🪙`, '#fde047');
    showBanner(state, `🎯 懸賞擊破【${bName}】！必掉武器升級晶片＋${bountyBonus}🪙金幣！`);
    return true;
  }

  if (isCrit) audioSys.critHit();
  else audioSys.armorHit();
  return false;
}

export function updateMiniBoss(
  state: GameState,
  pools: GamePools,
  dt: number,
  onPlayerDamage: () => void
): void {
  const mb = state.miniBoss;
  if (!mb) return;

  mb.t += dt;
  if (mb.hitFlash > 0) mb.hitFlash = Math.max(0, mb.hitFlash - dt);
  if (mb.shieldFlash > 0) mb.shieldFlash = Math.max(0, mb.shieldFlash - dt);

  // If the main stage boss arrives, gracefully retreat the mini-boss
  if (state.boss && !mb.retreating) {
    mb.retreating = true;
  }

  if (mb.retreating) {
    mb.x += 520 * dt;
    mb.y += Math.sin(mb.t * 8) * 45 * dt;
    if (mb.x > CANVAS_W + 170) {
      state.miniBoss = null;
    }
    return;
  }

  // Smooth entry into combat zone
  if (!mb.entered) {
    mb.x -= 210 * dt;
    if (mb.x <= mb.targetX) {
      mb.x = mb.targetX;
      mb.entered = true;
    }
    return;
  }

  // 15-second countdown timer
  mb.timeLeft = Math.max(0, mb.timeLeft - dt);
  if (mb.timeLeft <= 0) {
    mb.retreating = true;
    audioSys.playTone(300, 140, 0.25, 'triangle', 0.12);
    showBanner(state, `💨 限時結束！${mb.name} 緊急折躍撤退！`);
    return;
  }

  if (mb.stunTimer > 0) {
    mb.stunTimer = Math.max(0, mb.stunTimer - dt);
    return;
  }

  const p = state.player;

  // Dynamic archetype-specific flight pattern
  const yAmp = mb.archetype === 'twin_laser' ? 145 : mb.archetype === 'plasma_destroyer' ? 135 : 115;
  const yFreq = mb.archetype === 'twin_laser' ? 1.65 : mb.archetype === 'plasma_destroyer' ? 1.85 : 1.25;
  mb.y = CANVAS_H * 0.5 + Math.sin(mb.t * yFreq) * yAmp;
  mb.x = mb.targetX + Math.cos(mb.t * 1.1) * 36;

  const spdBase = (230 + state.stageIdx * 3) * state.diff.bulletSpeedMul;
  const rateMul = state.diff.fireRateMul;

  // Primary attack pattern per archetype
  mb.fireCd -= dt * rateMul;
  if (mb.fireCd <= 0) {
    const aimAng = Math.atan2(p.y - mb.y, p.x - mb.x);

    if (mb.archetype === 'heavy_cruiser') {
      const cnt = 5 + Math.min(2, state.diff.extraBullets);
      const spread = 1.05;
      for (let i = 0; i < cnt; i++) {
        const a = aimAng - spread * 0.5 + (spread / Math.max(1, cnt - 1)) * i;
        spawnEnemyBullet(pools, {
          x: mb.x - 46,
          y: mb.y,
          vx: Math.cos(a) * spdBase,
          vy: Math.sin(a) * spdBase,
          r: 6.8,
          color: '#f59e0b',
          shape: 'orb',
        });
      }
      mb.fireCd = 1.45;
    } else if (mb.archetype === 'twin_laser') {
      // Twin synchronized high-speed lance bursts from upper & lower barrels
      for (const oy of [-24, 24]) {
        for (let k = 0; k < 3; k++) {
          const spd = spdBase * (1.15 + k * 0.12);
          spawnEnemyBullet(pools, {
            x: mb.x - 52,
            y: mb.y + oy,
            vx: -spd,
            vy: 0,
            r: 6.2,
            color: '#38bdf8',
            shape: 'diamond',
            rot: Math.PI,
          });
        }
      }
      audioSys.laser();
      mb.fireCd = 1.25;
    } else if (mb.archetype === 'aegis_carrier') {
      const cnt = 8 + state.diff.extraBullets;
      for (let i = 0; i < cnt; i++) {
        const a = ((Math.PI * 2) / cnt) * i + mb.t * 0.9;
        spawnEnemyBullet(pools, {
          x: mb.x - 12,
          y: mb.y,
          vx: Math.cos(a) * spdBase * 0.85,
          vy: Math.sin(a) * spdBase * 0.85,
          r: 6.4,
          color: '#c084fc',
          shape: 'star',
          rot: a,
        });
      }
      mb.fireCd = 1.6;
    } else {
      // plasma_destroyer
      [-0.22, -0.07, 0.07, 0.22].forEach((da) => {
        spawnEnemyBullet(pools, {
          x: mb.x - 42,
          y: mb.y,
          vx: Math.cos(aimAng + da) * spdBase * 1.1,
          vy: Math.sin(aimAng + da) * spdBase * 1.1,
          r: 6.5,
          color: '#fb7185',
          shape: 'slash',
          rot: aimAng + da,
        });
      });
      mb.fireCd = 1.3;
    }
  }

  // Secondary special volley
  mb.altFireCd -= dt * rateMul;
  if (mb.altFireCd <= 0) {
    if (mb.archetype === 'aegis_carrier') {
      spawnEnemy(state, pools, 'drone', Math.max(48, mb.y - 45));
      spawnEnemy(state, pools, 'drone', Math.min(CANVAS_H - 48, mb.y + 45));
      mb.altFireCd = 4.2;
    } else {
      const aimAng = Math.atan2(p.y - mb.y, p.x - mb.x);
      [-0.14, 0, 0.14].forEach((da) => {
        spawnEnemyBullet(pools, {
          x: mb.x - 36,
          y: mb.y + (da < 0 ? -18 : da > 0 ? 18 : 0),
          vx: Math.cos(aimAng + da) * spdBase * 1.05,
          vy: Math.sin(aimAng + da) * spdBase * 1.05,
          r: 6.2,
          color: mb.accent,
          shape: 'diamond',
          rot: aimAng + da,
        });
      });
      mb.altFireCd = 2.6;
    }
  }

  // Collision check with player hull
  if (p.invuln <= 0 && Math.abs(p.x - mb.x) < mb.w * 0.42 && Math.abs(p.y - mb.y) < mb.h * 0.42) {
    onPlayerDamage();
  }
}
