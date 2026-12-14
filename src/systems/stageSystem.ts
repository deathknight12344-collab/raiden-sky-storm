import { CANVAS_H, CANVAS_W } from '../config/constants';
import { spawnBoss } from '../entities/boss';
import { spawnEnemy } from '../entities/enemy';
import { spawnMiniBoss } from '../entities/miniBoss';
import { spawnEnemyBullet, spawnExplosion, type GamePools } from '../entities/pools';
import { currentStage, scheduleEvent, showEventBanner, type GameState } from '../game/gameState';
import { audioSys } from './audioSystem';

export function updateStageHazards(state: GameState, pools: GamePools, dt: number): void {
  const st = currentStage(state);
  if (st.hazard === 'none') return;
  state.hazardCd -= dt;
  if (state.hazardCd <= 0) {
    if (st.hazard === 'rear_ambush' && !state.boss) {
      spawnEnemy(state, pools, 'interceptor', 70 + Math.random() * (CANVAS_H - 140), 0, true);
      state.hazardCd = 5.5;
    } else if (st.hazard === 'sea_mines') {
      pools.hazards.spawn((h) => {
        h.x = 260 + Math.random() * 580;
        h.y = CANVAS_H + 20;
        h.vx = -65;
        h.vy = -190;
        h.w = 26;
        h.h = 26;
        h.type = 'mine';
        h.timer = 4;
        h.phase = 'active';
      });
      state.hazardCd = 2.6;
    } else if (st.hazard === 'lava_geyser') {
      pools.hazards.spawn((h) => {
        h.x = 180 + Math.random() * 540;
        h.y = CANVAS_H;
        h.vx = 0;
        h.vy = 0;
        h.w = 54;
        h.h = 340;
        h.type = 'lava';
        h.timer = 1.1;
        h.phase = 'warn';
      });
      audioSys.laserWarn();
      state.hazardCd = 4.8;
    } else if (st.hazard === 'debris') {
      pools.hazards.spawn((h) => {
        h.x = 220 + Math.random() * 700;
        h.y = -25;
        h.vx = -220;
        h.vy = 260;
        h.w = 28;
        h.h = 28;
        h.type = 'debris';
        h.timer = 4;
        h.phase = 'active';
      });
      state.hazardCd = 1.7;
    } else if (st.hazard === 'turrets' && !state.boss) {
      spawnEnemy(state, pools, 'sniper', Math.random() < 0.5 ? 42 : CANVAS_H - 42);
      state.hazardCd = 4.8;
    } else if (st.hazard === 'fleet_cross') {
      pools.hazards.spawn((h) => {
        h.x = 0;
        h.y = 75 + Math.random() * (CANVAS_H - 150);
        h.vx = 0;
        h.vy = 0;
        h.w = CANVAS_W;
        h.h = 34;
        h.type = 'cross_laser';
        h.timer = 1.05;
        h.phase = 'warn';
        h.hp = 999;
        h.maxHp = 999;
        h.t = 0;
      });
      audioSys.laserWarn();
      state.hazardCd = 4.5;
    } else if (st.hazard === 'hive_spores') {
      pools.hazards.spawn((h) => {
        h.x = CANVAS_W + 24;
        h.y = 70 + Math.random() * (CANVAS_H - 140);
        h.vx = -95;
        h.vy = 0;
        h.w = 34;
        h.h = 34;
        h.type = 'spore';
        h.timer = 5.4;
        h.phase = 'active';
        h.hp = 7;
        h.maxHp = 7;
        h.hitFlash = 0;
        h.t = 0;
      });
      state.hazardCd = 2.8;
    } else if (st.hazard === 'ice_spikes') {
      pools.hazards.spawn((h) => {
        h.x = 240 + Math.random() * 680;
        h.y = -24;
        h.vx = -250;
        h.vy = 290;
        h.w = 24;
        h.h = 36;
        h.type = 'ice';
        h.timer = 4;
        h.phase = 'active';
      });
      state.hazardCd = 1.45;
    } else if (st.hazard === 'warp_ambush' && !state.boss) {
      spawnEnemy(state, pools, 'kamikaze', 65 + Math.random() * (CANVAS_H - 130));
      spawnEnemy(state, pools, 'interceptor', 65 + Math.random() * (CANVAS_H - 130), 0, true);
      state.hazardCd = 4.6;
    } else if (st.hazard === 'solar_flare') {
      pools.hazards.spawn((h) => {
        h.x = 160 + Math.random() * 580;
        h.y = CANVAS_H;
        h.vx = 0;
        h.vy = 0;
        h.w = 64;
        h.h = 380;
        h.type = 'lava';
        h.timer = 1.0;
        h.phase = 'warn';
      });
      audioSys.laserWarn();
      state.hazardCd = 4.0;
    } else if (
      st.hazard === 'divine_pillar' ||
      st.hazard === 'void_beam' ||
      st.hazard === 'genesis_judgment'
    ) {
      pools.hazards.spawn((h) => {
        h.x = 0;
        h.y = 65 + Math.random() * (CANVAS_H - 130);
        h.vx = 0;
        h.vy = 0;
        h.w = CANVAS_W;
        h.h = 38;
        h.type = 'cross_laser';
        h.timer = 0.92;
        h.phase = 'warn';
        h.hp = 999;
        h.maxHp = 999;
        h.t = 0;
      });
      if (st.hazard === 'genesis_judgment') {
        pools.hazards.spawn((h) => {
          h.x = 200 + Math.random() * 650;
          h.y = -24;
          h.vx = -260;
          h.vy = 290;
          h.w = 26;
          h.h = 26;
          h.type = 'debris';
          h.timer = 4;
          h.phase = 'active';
        });
      }
      audioSys.laserWarn();
      state.hazardCd = st.hazard === 'genesis_judgment' ? 3.2 : 3.7;
    } else if (st.hazard === 'arc_storm' || st.hazard === 'supernova_wave') {
      pools.hazards.spawn((h) => {
        h.x = 150 + Math.random() * 620;
        h.y = CANVAS_H;
        h.vx = 0;
        h.vy = 0;
        h.w = 66;
        h.h = 390;
        h.type = 'lava';
        h.timer = 0.95;
        h.phase = 'warn';
      });
      audioSys.laserWarn();
      state.hazardCd = 3.6;
    } else if (st.hazard === 'data_grid' || st.hazard === 'acid_rain') {
      pools.hazards.spawn((h) => {
        h.x = CANVAS_W + 24;
        h.y = 65 + Math.random() * (CANVAS_H - 130);
        h.vx = -105;
        h.vy = 0;
        h.w = 34;
        h.h = 34;
        h.type = 'spore';
        h.timer = 5.0;
        h.phase = 'active';
        h.hp = 9;
        h.maxHp = 9;
        h.hitFlash = 0;
        h.t = 0;
      });
      state.hazardCd = 2.4;
    } else if (st.hazard === 'gravity_well' || st.hazard === 'gear_blades') {
      pools.hazards.spawn((h) => {
        h.x = 240 + Math.random() * 680;
        h.y = -24;
        h.vx = -260;
        h.vy = 280;
        h.w = 28;
        h.h = 28;
        h.type = 'gear';
        h.timer = 4;
        h.phase = 'active';
        h.t = 0;
      });
      state.hazardCd = 1.35;
    } else {
      state.hazardCd = 3.5;
    }
  }
}

export function updateHazards(
  state: GameState,
  pools: GamePools,
  dt: number,
  onPlayerDamage: () => void
): void {
  const p = state.player;
  pools.hazards.forEachActive((h) => {
    h.t += dt;
    if (h.hitFlash > 0) h.hitFlash -= dt;
    if (h.type === 'lava') {
      h.timer -= dt;
      if (h.phase === 'warn' && h.timer <= 0) {
        h.phase = 'erupt';
        h.timer = 1.25;
        state.shake = 6;
        audioSys.bossLaser();
      } else if (h.phase === 'erupt') {
        if (p.invuln <= 0 && Math.abs(p.x - h.x) < h.w * 0.45 && p.y > CANVAS_H - h.h) {
          onPlayerDamage();
        }
        if (h.timer <= 0) h.active = false;
      }
    } else if (h.type === 'cross_laser') {
      h.timer -= dt;
      if (h.phase === 'warn' && h.timer <= 0) {
        h.phase = 'fire';
        h.timer = 0.95;
        state.shake = 5;
        audioSys.bossLaser();
      } else if (h.phase === 'fire') {
        if (p.invuln <= 0 && Math.abs(p.y - h.y) < h.h * 0.48) {
          onPlayerDamage();
        }
        if (h.timer <= 0) h.active = false;
      }
    } else if (h.type === 'v_pillar') {
      h.timer -= dt;
      if (h.phase === 'warn' && h.timer <= 0) {
        h.phase = 'fire';
        h.timer = 0.92;
        state.shake = 5;
        audioSys.bossLaser();
      } else if (h.phase === 'fire') {
        if (p.invuln <= 0 && Math.abs(p.x - h.x) < h.w * 0.48) {
          onPlayerDamage();
        }
        if (h.timer <= 0) h.active = false;
      }
    } else if (h.type === 'spore') {
      h.x += h.vx * dt;
      h.y += Math.sin(h.t * 3.5) * 45 * dt;
      h.timer -= dt;
      if (h.timer <= 0 || h.x < 95) {
        h.active = false;
        spawnExplosion(pools, h.x, h.y, 12, '#4ade80', 160);
        audioSys.explosion(false);
        const spd = 195 * state.diff.bulletSpeedMul;
        for (let i = 0; i < 8; i++) {
          const a = ((Math.PI * 2) / 8) * i;
          spawnEnemyBullet(pools, {
            x: h.x,
            y: h.y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            r: 5.5,
            color: '#4ade80',
            shape: 'orb',
          });
        }
        return;
      }
      if (p.invuln <= 0 && Math.hypot(h.x - p.x, h.y - p.y) < 20) {
        h.active = false;
        onPlayerDamage();
        spawnExplosion(pools, h.x, h.y, 12, '#4ade80', 160);
      }
    } else {
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      if (h.type === 'mine') h.vy += 120 * dt;
      if (h.x < -50 || h.y > CANVAS_H + 60 || h.y < -60) {
        h.active = false;
        return;
      }
      if (p.invuln <= 0 && Math.hypot(h.x - p.x, h.y - p.y) < 18) {
        h.active = false;
        onPlayerDamage();
        spawnExplosion(pools, h.x, h.y, 12, '#f97316', 160);
      }
    }
  });
}

function triggerDynamicStageEvent(state: GameState, pools: GamePools): void {
  // Choose between Golden Transport Intercept & Ace Squad Ambush (avoid repeating back-to-back)
  const eventType: 'golden_transport' | 'ace_squad' =
    state.dynamicEventLastType === 'golden_transport'
      ? 'ace_squad'
      : state.dynamicEventLastType === 'ace_squad'
        ? 'golden_transport'
        : Math.random() < 0.5
          ? 'golden_transport'
          : 'ace_squad';

  state.dynamicEventLastType = eventType;
  audioSys.eventAlert();

  if (eventType === 'golden_transport') {
    showEventBanner(
      state,
      '💰 突發事件【黃金運輸機攔截】',
      '高速裝甲金庫機橫越空域！10 秒內擊破爆出海量金幣雨＋武器升級晶片！',
      '#fde047',
      3.4
    );
    scheduleEvent(state, 0.45, () => {
      if (state.running && !state.boss) {
        spawnEnemy(state, pools, 'golden_vault', CANVAS_H * (0.28 + Math.random() * 0.44));
      }
    });
  } else {
    showEventBanner(
      state,
      '⚡ 突發事件【王牌小隊伏擊】',
      '3 架黃金精英戰機協同包夾！全滅後立即推進 FEVER 超頻狀態！',
      '#fb923c',
      3.4
    );
    state.aceSquadActive = true;
    state.aceSquadTotal = 3;
    state.aceSquadRemaining = 3;
    state.aceSquadKills = 0;

    // 3 coordinated pincer ace fighters: top-right, bottom-right, and mid-flank
    scheduleEvent(state, 0.35, () => {
      if (state.running && !state.boss) {
        spawnEnemy(state, pools, 'ace_elite', CANVAS_H * 0.2, 0, false, 0);
      }
    });
    scheduleEvent(state, 0.55, () => {
      if (state.running && !state.boss) {
        spawnEnemy(state, pools, 'ace_elite', CANVAS_H * 0.8, 0, false, 1);
      }
    });
    scheduleEvent(state, 0.78, () => {
      if (state.running && !state.boss) {
        spawnEnemy(state, pools, 'ace_elite', CANVAS_H * 0.5, 0, false, 2);
      }
    });
  }
}

export function updateCurrentStage(state: GameState, pools: GamePools, dt: number): void {
  if (state.boss) return;
  const st = currentStage(state);
  const dur = st.duration;
  const wLen = dur / 4;
  state.stageElapsed = Math.min(dur, state.stageElapsed + dt);

  // 25% progress Dynamic Stage Event roll
  if (state.mode === 'campaign' && !state.dynamicEvent25Done && state.stageElapsed >= dur * 0.25) {
    state.dynamicEvent25Done = true;
    if (Math.random() < 0.78) {
      triggerDynamicStageEvent(state, pools);
    }
  }

  // Mid-stage 50% progress Bounty Elite Warship (Mini-Boss)
  if (
    state.mode === 'campaign' &&
    !state.miniBossSpawned &&
    !state.miniBoss &&
    state.stageElapsed >= dur * 0.5
  ) {
    state.miniBossSpawned = true;
    spawnMiniBoss(state);
  }

  // 75% progress Dynamic Stage Event roll (higher chance if 25% did not trigger)
  if (state.mode === 'campaign' && !state.dynamicEvent75Done && state.stageElapsed >= dur * 0.75) {
    state.dynamicEvent75Done = true;
    const chance = state.dynamicEventLastType === null ? 0.92 : 0.75;
    if (Math.random() < chance) {
      triggerDynamicStageEvent(state, pools);
    }
  }

  state.waveTimer += dt;
  state.waveSubTimer -= dt;
  const pace = Math.max(0.68, 1 - state.stageIdx * 0.04);

  if (state.wave === 1) {
    if (state.waveSubTimer <= 0) {
      const baseY = 90 + Math.random() * (CANVAS_H - 180);
      for (let i = 0; i < 3; i++) {
        scheduleEvent(state, i * 0.2, () => {
          if (state.running && !state.boss) {
            spawnEnemy(
              state,
              pools,
              'scout',
              Math.max(50, Math.min(CANVAS_H - 50, baseY + (i - 1) * 44))
            );
          }
        });
      }
      if (Math.random() < 0.55) {
        spawnEnemy(state, pools, 'interceptor', 70 + Math.random() * (CANVAS_H - 140));
      }
      if (state.waveTimer > 5 && Math.random() < 0.55) {
        spawnEnemy(state, pools, 'spinner', 90 + Math.random() * (CANVAS_H - 180));
      }
      state.waveSubTimer = 2.25 * pace;
    }
    if (state.waveTimer >= wLen) {
      spawnEnemy(state, pools, 'supply', CANVAS_H * 0.38);
      state.wave = 2;
      state.waveTimer = 0;
      state.waveSubTimer = 0.8;
      state.midEventDone = false;
    }
  } else if (state.wave === 2) {
    if (state.waveSubTimer <= 0) {
      spawnEnemy(state, pools, 'gunship', 95 + Math.random() * (CANVAS_H - 190));
      spawnEnemy(state, pools, 'sniper', 75 + Math.random() * (CANVAS_H - 150));
      if (Math.random() < 0.65) {
        spawnEnemy(state, pools, 'kamikaze', 65 + Math.random() * (CANVAS_H - 130));
      }
      state.waveSubTimer = 2.55 * pace;
    }
    if (!state.midEventDone && state.waveTimer > wLen * 0.5) {
      state.midEventDone = true;
      spawnEnemy(state, pools, 'carrier_mid', CANVAS_H * 0.35);
    }
    if (state.waveTimer >= wLen) {
      spawnEnemy(state, pools, 'supply', CANVAS_H * 0.65);
      state.wave = 3;
      state.waveTimer = 0;
      state.waveSubTimer = 1.0;
      state.midEventDone = false;
    }
  } else if (state.wave === 3) {
    if (!state.midEventDone && state.waveTimer > 1.5) {
      state.midEventDone = true;
      spawnEnemy(state, pools, 'bomber', CANVAS_H * 0.5);
    }
    if (state.waveSubTimer <= 0) {
      spawnEnemy(state, pools, 'spinner', 80 + Math.random() * (CANVAS_H - 160));
      spawnEnemy(state, pools, 'interceptor', 65 + Math.random() * (CANVAS_H - 130));
      if (Math.random() < 0.55) {
        spawnEnemy(state, pools, 'gunship', 100 + Math.random() * (CANVAS_H - 200));
      }
      if (Math.random() < 0.5) {
        spawnEnemy(state, pools, 'kamikaze', 70 + Math.random() * (CANVAS_H - 140));
      }
      state.waveSubTimer = 2.35 * pace;
    }
    if (state.waveTimer >= wLen) {
      spawnEnemy(state, pools, 'supply', CANVAS_H * 0.5);
      state.wave = 4;
      state.waveTimer = 0;
      state.waveSubTimer = 0.8;
      state.midEventDone = false;
    }
  } else if (state.wave === 4) {
    if (!state.midEventDone && state.waveTimer > 2.2) {
      state.midEventDone = true;
      spawnEnemy(state, pools, 'carrier_mid', CANVAS_H * 0.28);
      spawnEnemy(state, pools, 'bomber', CANVAS_H * 0.72);
    }
    if (state.waveSubTimer <= 0) {
      spawnEnemy(state, pools, 'sniper', 70 + Math.random() * (CANVAS_H - 140));
      spawnEnemy(state, pools, 'kamikaze', 60 + Math.random() * (CANVAS_H - 120));
      spawnEnemy(state, pools, 'scout', 80 + Math.random() * (CANVAS_H - 160), -60);
      state.waveSubTimer = 2.3 * pace;
    }
    if (state.waveTimer >= wLen) {
      state.wave = 5;
      state.warningTimer = 2.8;
      audioSys.bossWarningSiren();
      scheduleEvent(state, 1.35, () => {
        if (state.running && !state.boss) audioSys.bossWarningSiren();
      });
    }
  } else if (state.wave === 5) {
    state.warningTimer -= dt;
    if (state.warningTimer <= 0) {
      spawnBoss(state);
    }
  }
}
