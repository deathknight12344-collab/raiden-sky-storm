import { CANVAS_H, CANVAS_W } from '../config/constants';
import { PRIMARY_ORDER, SECONDARY_ORDER } from '../config/weapons';
import { currentStage, type GameState } from '../game/gameState';
import { audioSys } from '../systems/audioSystem';
import { trackBountyEnemyKill } from '../systems/bountySystem';
import { addScore, addUltCharge, getAtkMul, registerComboKill } from '../systems/grazeFeverSystem';
import { handleChipOnEnemyKill } from '../systems/tacticalChipSystem';
import {
  spawnEnemyBullet,
  spawnExplosion,
  type EnemyEntity,
  type EnemyType,
  type GamePools,
} from './pools';

export function spawnEnemy(
  state: GameState,
  pools: GamePools,
  type: EnemyType,
  y: number,
  extraVx = 0,
  fromLeft = false
): void {
  const stScale = 1 + state.stageIdx * 0.09;
  pools.enemies.spawn((e) => {
    e.id = state.enemyUid++;
    e.x = fromLeft ? -40 : CANVAS_W + 52;
    e.y = y;
    e.type = type;
    e.t = 0;
    e.hitFlash = 0;
    e.aimTimer = 0;
    e.aimY = y;
    e.dashed = false;
    e.burnTimer = 0;
    e.burnStacks = 0;
    e.shockTimer = 0;
    e.phaseCd = 1.1 + Math.random() * 1.0;
    e.ghostX = e.x;
    e.ghostY = e.y;
    e.ghostAlpha = 0;

    if (type === 'scout') {
      e.sizeClass = 'small';
      e.w = 34;
      e.h = 24;
      e.hp = Math.round(3 * stScale);
      e.maxHp = e.hp;
      e.vx = fromLeft ? 220 : -210 + extraVx;
      e.vy = 0;
      e.shootCd = 1.25;
    } else if (type === 'interceptor') {
      e.sizeClass = 'small';
      e.w = 38;
      e.h = 26;
      e.hp = Math.round(5 * stScale);
      e.maxHp = e.hp;
      e.vx = fromLeft ? 260 : -285 + extraVx;
      e.vy = 0;
      e.shootCd = 0.95;
    } else if (type === 'kamikaze') {
      e.sizeClass = 'small';
      e.w = 32;
      e.h = 22;
      e.hp = Math.round(4 * stScale);
      e.maxHp = e.hp;
      e.vx = -150;
      e.vy = 0;
      e.shootCd = 99;
    } else if (type === 'spinner') {
      e.sizeClass = 'small';
      e.w = 34;
      e.h = 34;
      e.hp = Math.round(6 * stScale);
      e.maxHp = e.hp;
      e.vx = -145;
      e.vy = 0;
      e.shootCd = 1.15;
    } else if (type === 'drone') {
      e.sizeClass = 'small';
      e.w = 26;
      e.h = 20;
      e.hp = Math.round(4 * stScale);
      e.maxHp = e.hp;
      e.vx = -175;
      e.vy = 0;
      e.shootCd = 1.4;
    } else if (type === 'gunship') {
      e.sizeClass = 'medium';
      e.w = 56;
      e.h = 40;
      e.hp = Math.round(16 * stScale);
      e.maxHp = e.hp;
      e.vx = -105;
      e.vy = 0;
      e.shootCd = 1.1;
    } else if (type === 'sniper') {
      e.sizeClass = 'medium';
      e.w = 50;
      e.h = 34;
      e.hp = Math.round(14 * stScale);
      e.maxHp = e.hp;
      e.vx = -150;
      e.vy = 0;
      e.shootCd = 1.35;
    } else if (type === 'carrier_mid') {
      e.sizeClass = 'medium';
      e.w = 72;
      e.h = 46;
      e.hp = Math.round(32 * stScale);
      e.maxHp = e.hp;
      e.vx = -90;
      e.vy = 0;
      e.shootCd = 1.8;
    } else if (type === 'bomber') {
      e.sizeClass = 'medium';
      e.w = 82;
      e.h = 56;
      e.hp = Math.round(42 * stScale);
      e.maxHp = e.hp;
      e.vx = -68;
      e.vy = 0;
      e.shootCd = 1.6;
    } else if (type === 'supply') {
      e.sizeClass = 'special';
      e.w = 48;
      e.h = 32;
      e.hp = 10;
      e.maxHp = 10;
      e.vx = -125;
      e.vy = 0;
      e.shootCd = 99;
    }
  });
}

export function applyDamageToEnemy(
  state: GameState,
  pools: GamePools,
  e: EnemyEntity,
  dmg: number,
  burn = 0,
  shock = 0,
  onUltChanged?: () => void,
  allowNova = true
): void {
  e.hp -= dmg * getAtkMul(state);
  e.hitFlash = 0.08;
  if (burn > 0) {
    e.burnTimer = Math.max(e.burnTimer, burn);
    e.burnStacks = Math.min(4, (e.burnStacks || 0) + 1);
  }
  if (shock > 0) {
    e.shockTimer = Math.max(e.shockTimer || 0, shock);
  }
  if (e.hp <= 0 && e.active) {
    e.active = false;
    const isMed = e.sizeClass === 'medium';
    const theme = currentStage(state).theme;
    audioSys.explosion(isMed);
    spawnExplosion(
      pools,
      e.x,
      e.y,
      e.type === 'bomber' ? 26 : isMed ? 16 : 9,
      theme === 'glacier' ? '#7dd3fc' : '#f97316',
      isMed ? 210 : 160
    );
    if (e.type === 'bomber' || e.type === 'carrier_mid') state.shake = 7;

    // S9 極地冰原專屬機制：敵機擊毀時炸裂成放射狀冰刺碎片！
    if (theme === 'glacier' && e.type !== 'supply' && e.x > 160 && e.x < CANVAS_W - 20) {
      const shards = isMed ? 6 : 4;
      const spd = 205 * state.diff.bulletSpeedMul;
      for (let i = 0; i < shards; i++) {
        const a = ((Math.PI * 2) / shards) * i + 0.35;
        spawnEnemyBullet(pools, {
          x: e.x,
          y: e.y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          r: 5.5,
          color: '#7dd3fc',
          shape: 'diamond',
          rot: a,
        });
      }
    }

    registerComboKill(state);
    trackBountyEnemyKill(state);
    handleChipOnEnemyKill(
      state,
      pools,
      e.x,
      e.y,
      (other, novaDmg) => applyDamageToEnemy(state, pools, other, novaDmg, 0, 0, onUltChanged, false),
      allowNova
    );
    addScore(state, e.type === 'bomber' ? 850 : isMed ? 450 : 150);
    addUltCharge(state, e.type === 'bomber' ? 24 : isMed ? 15 : 6, onUltChanged);

    if (e.type === 'supply') {
      pools.items.spawn((it) => {
        it.x = e.x;
        it.y = e.y;
        it.vx = -38;
        it.vy = 0;
        it.type = 'W';
        it.subIdx = PRIMARY_ORDER.indexOf(state.player.primary);
        it.cycleTimer = 3.6;
        it.t = 0;
      });
    } else if (e.type === 'bomber') {
      pools.items.spawn((it) => {
        it.x = e.x;
        it.y = e.y;
        it.vx = -38;
        it.vy = 0;
        it.type = 'S';
        it.subIdx = (SECONDARY_ORDER.indexOf(state.player.secondary) + 1) % SECONDARY_ORDER.length;
        it.cycleTimer = 3.6;
        it.t = 0;
      });
    } else if (e.type === 'carrier_mid') {
      pools.items.spawn((it) => {
        it.x = e.x;
        it.y = e.y;
        it.vx = -48;
        it.vy = 0;
        it.type = state.player.hp < state.player.maxHp ? 'H' : 'B';
        it.subIdx = 0;
        it.cycleTimer = 0;
        it.t = 0;
      });
    } else if (Math.random() < 0.12) {
      const r = Math.random();
      const dType =
        state.player.hp < state.player.maxHp && r < 0.3 ? 'H' : r < 0.68 ? 'W' : 'B';
      pools.items.spawn((it) => {
        it.x = e.x;
        it.y = e.y;
        it.vx = dType === 'W' ? -38 : -50;
        it.vy = 0;
        it.type = dType;
        it.subIdx = Math.floor(Math.random() * 5);
        it.cycleTimer = 3.6;
        it.t = 0;
      });
    }
  } else {
    audioSys.hit();
  }
}

export function updateEnemies(
  state: GameState,
  pools: GamePools,
  dt: number,
  onPlayerDamage: () => void,
  onUltChanged: () => void
): void {
  const p = state.player;
  const st = currentStage(state);
  const theme = st.theme;

  pools.enemies.forEachActive((e) => {
    e.t += dt;
    if (e.hitFlash > 0) e.hitFlash -= dt;
    if (e.ghostAlpha > 0) e.ghostAlpha = Math.max(0, e.ghostAlpha - dt * 2.4);

    if (e.burnTimer > 0) {
      e.burnTimer -= dt;
      const stacks = Math.max(1, e.burnStacks || 1);
      if (Math.random() < 0.3) {
        spawnExplosion(
          pools,
          e.x + (Math.random() - 0.5) * 16,
          e.y + (Math.random() - 0.5) * 16,
          1,
          '#fb923c',
          65
        );
      }
      applyDamageToEnemy(state, pools, e, 2.6 * stacks * dt, 0, 0, onUltChanged);
      if (!e.active) return;
    } else {
      e.burnStacks = 0;
    }

    let shockMul = 1.0;
    if (e.shockTimer > 0) {
      e.shockTimer -= dt;
      shockMul = 0.75;
    }

    // S3 霓虹都會 / S10 超維裂隙：週期性瞬移折躍，留下發光殘影！
    if ((theme === 'cyber' || theme === 'rift') && e.type !== 'supply' && e.x > 210 && e.x < CANVAS_W - 60) {
      e.phaseCd -= dt * shockMul;
      if (e.phaseCd <= 0) {
        e.ghostX = e.x;
        e.ghostY = e.y;
        e.ghostAlpha = 1.0;
        const jumpDir = e.y > CANVAS_H / 2 ? -1 : 1;
        e.y = Math.max(48, Math.min(CANVAS_H - 48, e.y + jumpDir * (72 + Math.random() * 68)));
        e.phaseCd = theme === 'cyber' ? 2.1 : 1.85;
      }
    }

    if (e.type === 'scout') {
      e.vy = Math.sin(e.t * 4.2) * 110;
    } else if (e.type === 'interceptor') {
      e.vy = Math.max(-180, Math.min(180, (p.y - e.y) * 1.9));
    } else if (e.type === 'kamikaze') {
      if (!e.dashed && e.x < CANVAS_W - 110) {
        e.vx = -20;
        e.vy = 0;
        if (e.t > 0.95) {
          e.dashed = true;
          const ang = Math.atan2(p.y - e.y, p.x - e.x);
          e.vx = Math.cos(ang) * 430;
          e.vy = Math.sin(ang) * 430;
          audioSys.laserWarn();
        }
      }
    } else if (e.type === 'spinner') {
      e.vy = Math.sin(e.t * 3.0) * 85;
    } else if (e.type === 'sniper') {
      if (e.x < CANVAS_W - 140 && e.t < 6.5) e.vx = 0;
      else if (e.t >= 6.5) e.vx = -220;
    } else if (e.type === 'carrier_mid') {
      if (e.x < CANVAS_W - 190 && e.t < 9.0) {
        e.vx = 0;
        e.vy = Math.sin(e.t * 1.4) * 55;
      } else if (e.t >= 9.0) {
        e.vx = -130;
        e.vy = 0;
      }
    } else if (e.type === 'drone') {
      e.vy = Math.cos(e.t * 5) * 130;
    }

    e.x += e.vx * dt * shockMul;
    e.y += e.vy * dt * shockMul;
    e.y = Math.max(28, Math.min(CANVAS_H - 28, e.y));
    if (e.x < -100 || e.x > CANVAS_W + 120) {
      e.active = false;
      return;
    }

    e.shootCd -= dt * state.diff.fireRateMul * shockMul;
    if (e.type === 'sniper') {
      if (e.aimTimer > 0) {
        e.aimTimer -= dt;
        if (e.aimTimer <= 0) {
          const ang = Math.atan2(e.aimY - e.y, p.x - e.x);
          const spd = 340 * state.diff.bulletSpeedMul;
          spawnEnemyBullet(pools, {
            x: e.x - 22,
            y: e.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            r: 7,
            color: '#ff1744',
            shape: 'diamond',
            rot: ang,
          });
          e.shootCd = 2.4;
        }
      } else if (e.shootCd <= 0 && e.x < CANVAS_W - 40 && e.x > p.x + 120) {
        e.aimTimer = 0.65;
        e.aimY = p.y;
        audioSys.laserWarn();
      }
    } else if (e.shootCd <= 0 && e.x < CANVAS_W - 30 && e.x > 20) {
      const ang = Math.atan2(p.y - e.y, p.x - e.x);
      const spd = 240 * state.diff.bulletSpeedMul;

      // 關卡專屬小兵彈幕節奏（S14 量子雷射網、S16 引力黑洞彈、S17 紅蓮斬波、S19 黑白反轉彈）
      if (theme === 'matrix' && (e.type === 'spinner' || e.type === 'gunship')) {
        // S14 量子雷射網：精準正交十字菱形彈幕
        const dirs = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
        dirs.forEach((a) =>
          spawnEnemyBullet(pools, {
            x: e.x,
            y: e.y,
            vx: Math.cos(a) * spd * 0.96,
            vy: Math.sin(a) * spd * 0.96,
            r: 6.2,
            color: '#34d399',
            shape: 'diamond',
            rot: a,
          })
        );
        e.shootCd = 1.85;
      } else if (theme === 'blackhole' && (e.type === 'gunship' || e.type === 'bomber' || e.type === 'spinner')) {
        // S16 引力黑洞彈：會輕微牽引玩家走位的奇點球
        spawnEnemyBullet(pools, {
          x: e.x - 16,
          y: e.y,
          vx: Math.cos(ang) * spd * 0.72,
          vy: Math.sin(ang) * spd * 0.72,
          r: 8.5,
          color: '#c084fc',
          shape: 'gravity',
          gravityPull: 72,
        });
        e.shootCd = 2.15;
      } else if (theme === 'crimson_nebula' && (e.type === 'interceptor' || e.type === 'gunship')) {
        // S17 緋紅劍氣斬擊
        spawnEnemyBullet(pools, {
          x: e.x - 18,
          y: e.y,
          vx: Math.cos(ang) * spd * 1.15,
          vy: Math.sin(ang) * spd * 1.15,
          r: 8.5,
          color: '#fb7185',
          shape: 'slash',
          rot: ang,
        });
        e.shootCd = 1.85;
      } else if (theme === 'void_edge' && (e.type === 'gunship' || e.type === 'spinner')) {
        // S19 黑白反轉彈
        [-0.24, 0.24].forEach((da, idx) =>
          spawnEnemyBullet(pools, {
            x: e.x - 16,
            y: e.y,
            vx: Math.cos(ang + da) * spd * 0.9,
            vy: Math.sin(ang + da) * spd * 0.9,
            r: 6.5,
            color: idx === 0 ? '#f8fafc' : '#334155',
            shape: 'orb',
            reverseTimer: 0.75,
          })
        );
        e.shootCd = 1.95;
      } else if (e.type === 'spinner') {
        [-0.75, 0.75].forEach((da) =>
          spawnEnemyBullet(pools, {
            x: e.x,
            y: e.y,
            vx: Math.cos(Math.PI + da) * spd * 0.9,
            vy: Math.sin(Math.PI + da) * spd * 0.9,
            r: 6,
            color: st.palette.accent,
            shape: 'star',
          })
        );
        e.shootCd = 1.65;
      } else if (e.type === 'gunship') {
        [-0.22, 0, 0.22].forEach((da) =>
          spawnEnemyBullet(pools, {
            x: e.x - 20,
            y: e.y,
            vx: Math.cos(ang + da) * spd,
            vy: Math.sin(ang + da) * spd,
            r: 6.5,
            color: theme === 'toxic' ? '#a3e635' : '#ff2e63',
            shape: theme === 'space' ? 'diamond' : 'orb',
            homing: theme === 'space' ? 0.65 : 0,
          })
        );
        e.shootCd = 2.0;
      } else if (e.type === 'interceptor') {
        [-0.08, 0.08].forEach((da) =>
          spawnEnemyBullet(pools, {
            x: e.x - 18,
            y: e.y,
            vx: Math.cos(ang + da) * spd * 1.08,
            vy: Math.sin(ang + da) * spd * 1.08,
            r: 6,
            color: theme === 'cyber' ? '#e879f9' : '#ff6d00',
            shape: 'diamond',
            rot: ang + da,
          })
        );
        e.shootCd = 1.6;
      } else if (e.type === 'carrier_mid') {
        spawnEnemy(state, pools, 'drone', Math.max(45, e.y - 35));
        spawnEnemy(state, pools, 'drone', Math.min(CANVAS_H - 45, e.y + 35));
        [-0.35, 0, 0.35].forEach((da) =>
          spawnEnemyBullet(pools, {
            x: e.x - 28,
            y: e.y,
            vx: Math.cos(ang + da) * spd * 0.95,
            vy: Math.sin(ang + da) * spd * 0.95,
            r: 7,
            color: '#d946ef',
            shape: 'star',
          })
        );
        e.shootCd = 3.2;
      } else if (e.type === 'bomber') {
        const cnt = 8 + state.diff.extraBullets;
        for (let i = 0; i < cnt; i++) {
          const a = ((Math.PI * 2) / cnt) * i + e.t;
          spawnEnemyBullet(pools, {
            x: e.x,
            y: e.y,
            vx: Math.cos(a) * spd * 0.85,
            vy: Math.sin(a) * spd * 0.85,
            r: 7,
            color: theme === 'genesis' ? '#fde047' : '#e040fb',
            shape: theme === 'genesis' ? 'diamond' : 'orb',
            rot: a,
          });
        }
        e.shootCd = 2.3;
      } else if (e.type === 'scout' || e.type === 'drone') {
        spawnEnemyBullet(pools, {
          x: e.x - 14,
          y: e.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 6,
          color: theme === 'ocean' ? '#2dd4bf' : theme === 'glacier' ? '#7dd3fc' : '#ff2e63',
          shape: theme === 'glacier' ? 'diamond' : 'orb',
          waveAmp: theme === 'ocean' ? 75 : 0,
          waveFreq: 5.5,
        });
        e.shootCd = 2.1;
      }
    }

    const hitR = e.sizeClass === 'medium' ? 32 : 20;
    if (p.invuln <= 0 && Math.hypot(e.x - p.x, e.y - p.y) < hitR) {
      onPlayerDamage();
      applyDamageToEnemy(state, pools, e, 5, 0, 0, onUltChanged);
    }
  });
}
