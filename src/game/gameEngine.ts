import { CANVAS_H, CANVAS_W, DIFFICULTY } from '../config/constants';
import { SHIPS } from '../config/ships';
import { STAGES } from '../config/stages';
import { PRIMARY_WEAPONS, SECONDARY_WEAPONS, ULTIMATES, ULT_ORDER } from '../config/weapons';
import { spawnBoss, updateBoss } from '../entities/boss';
import { updateEnemies } from '../entities/enemy';
import { updateMiniBoss } from '../entities/miniBoss';
import {
  damagePlayer,
  firePrimaryWeapon,
  fireSecondaryWeapon,
  triggerPhaseReflect,
  triggerUlt,
  updateActiveUlt,
  updateEnemyBullets,
  updateItems,
  updatePlayerBullets,
} from '../entities/player';
import { createGamePools, type GamePools } from '../entities/pools';
import { GameRenderer } from '../renderer/renderer';
import { SHIP_GLOW_COLORS } from '../renderer/shipRenderer';
import { audioSys } from '../systems/audioSystem';
import { trackBountyStageClear } from '../systems/bountySystem';
import { updateGrazeFeverTimers } from '../systems/grazeFeverSystem';
import { InputSystem, type GamepadMoveVector } from '../systems/inputSystem';
import { saveSys } from '../systems/saveSystem';
import { updateCurrentStage, updateHazards, updateStageHazards } from '../systems/stageSystem';
import {
  applyChipSelection,
  getChipCoinMul,
  getChipFireRateMul,
  getChipMaxHpBonus,
  rollChipChoices,
  updateTacticalDrones,
} from '../systems/tacticalChipSystem';
import {
  createBackgroundProps,
  createInitialGameState,
  currentStage,
  showBanner,
  type BackgroundProps,
  type GameState,
} from './gameState';
import type {
  DifficultyKey,
  GameMode,
  PrimaryWeaponId,
  SecondaryWeaponId,
  ShipId,
  StageRank,
  TacticalChipId,
  UltId,
} from './types';

export interface StageClearSummary {
  mode: GameMode;
  stageId: number;
  stageName: string;
  nextStageName: string | null;
  nextBossName: string | null;
  bossName: string;
  isFinal: boolean;
  score: number;
  earnedCoins: number;
  totalCoins: number;
  bonusTags: string[];
  rank: StageRank;
  unlockedShipName: string | null;
  bossRushStreak: number;
  bossRushBest: number;
  isNewBossRushBest: boolean;
  healedShield: number;
  playerHp: number;
  playerMaxHp: number;
  chipChoices: TacticalChipId[];
}

export interface GameOverSummary {
  mode: GameMode;
  stageId: number;
  stageName: string;
  diffName: string;
  score: number;
  earnedCoins: number;
  totalCoins: number;
  bossRushStreak: number;
  bossRushBest: number;
}

export interface EngineUIHooks {
  onStageLoaded: () => void;
  onSyncArmory: () => void;
  onUpdateUltBtn: () => void;
  onUpdateReflectBtn?: () => void;
  onStageClear: (summary: StageClearSummary) => void;
  onGameOver: (summary: GameOverSummary) => void;
  onPauseChanged: (paused: boolean) => void;
  onGamepadChanged?: (connected: boolean, name: string) => void;
}

let globalRafId: number | null = null;

export class GameEngine {
  readonly state: GameState = createInitialGameState();
  readonly pools: GamePools = createGamePools();
  readonly bg: BackgroundProps = createBackgroundProps();
  readonly renderer: GameRenderer;
  readonly input: InputSystem;

  private lastTime = performance.now();
  private rafId: number | null = null;
  private hooks: EngineUIHooks | null = null;
  private reflectUiSyncCd = 0;

  constructor(canvas: HTMLCanvasElement) {
    const isMobile =
      typeof navigator !== 'undefined' &&
      /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    const dpr = isMobile ? 1 : Math.min(1.5, (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1);
    canvas.width = Math.round(CANVAS_W * dpr);
    canvas.height = Math.round(CANVAS_H * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Unable to acquire 2D canvas rendering context');
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.renderer = new GameRenderer(ctx);
    this.input = new InputSystem(canvas, this.state, {
      onTriggerUlt: () => this.triggerPlayerUlt(),
      onTriggerReflect: () => this.triggerPlayerReflect(),
      onAutoPause: () => this.autoPauseGame(),
      onCycleUlt: () => this.cycleUlt(),
      onTogglePause: () => this.togglePause(),
      onGamepadChange: (connected, name) => {
        if (this.state.running) {
          showBanner(
            this.state,
            connected
              ? '🎮 已連接藍牙手把（左類比移動・A/X 大絕・B/R1 相位反射）'
              : '🎮 手把已斷線，切回鍵盤／觸控'
          );
        }
        this.hooks?.onGamepadChanged?.(connected, name);
      },
    });
  }

  attachUIHooks(hooks: EngineUIHooks): void {
    this.hooks = hooks;
  }

  startLoop(): void {
    if (this.rafId !== null) return;
    if (globalRafId !== null) {
      cancelAnimationFrame(globalRafId);
      globalRafId = null;
    }
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const id = requestAnimationFrame(tick);
      this.rafId = id;
      globalRafId = id;
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      try {
        const gp = this.input.pollGamepad();
        this.update(dt, gp);
        this.renderer.draw(this.state, this.pools, this.bg);
      } catch (err) {
        console.error('Game loop error:', err);
      }
    };
    const id = requestAnimationFrame(tick);
    this.rafId = id;
    globalRafId = id;
  }

  selectShip(id: ShipId): boolean {
    if (!saveSys.isShipUnlocked(id)) return false;
    this.state.selectedShip = id;
    return true;
  }

  selectStartUlt(ultId: UltId): void {
    this.state.selectedStartUlt = ultId;
  }

  selectStartStage(stageId: number): void {
    this.state.selectedStartStage = stageId;
  }

  startGame(diffKey: DifficultyKey): void {
    audioSys.init();
    this.state.mode = 'campaign';
    this.state.bossRushStreak = 0;
    this.state.diffKey = diffKey;
    this.state.diff = DIFFICULTY[diffKey];
    this.loadStage(this.state.selectedStartStage - 1, false);
  }

  startBossRush(diffKey: DifficultyKey = 'normal'): void {
    audioSys.init();
    this.state.mode = 'boss_rush';
    this.state.bossRushStreak = 0;
    this.state.diffKey = diffKey;
    this.state.diff = DIFFICULTY[diffKey];
    this.loadStage(0, false, true);
  }

  loadStage(idx: number, keepPlayer = false, forceBossRush?: boolean): void {
    const s = this.state;
    if (forceBossRush !== undefined) {
      s.mode = forceBossRush ? 'boss_rush' : 'campaign';
    }
    const isBossRush = s.mode === 'boss_rush';
    s.stageIdx = Math.max(0, Math.min(STAGES.length - 1, idx));
    const st = currentStage(s);
    s.running = true;
    s.paused = false;
    s.stageElapsed = isBossRush ? st.duration : 0;
    s.wave = isBossRush ? 5 : 1;
    s.waveTimer = 0;
    s.stageScoreStart = keepPlayer ? s.score : 0;
    s.stageTookDamage = false;
    s.stageGrazeCount = 0;
    s.waveSubTimer = 0.5;
    s.midEventDone = false;
    s.hazardCd = 3.2;
    s.skyPhase = isBossRush ? 0.65 : 0;
    s.lightningAlpha = 0;
    s.warningTimer = isBossRush ? 0.9 : 0;
    s.shake = 0;
    s.cameraZoomKick = 0;
    s.hitStopTimer = 0;
    s.chromaticFlashTimer = 0;
    s.chromaticColor = '#ef4444';
    s.radialFlashTimer = 0;
    s.radialFlashMax = 0.35;
    s.radialFlashX = CANVAS_W * 0.5;
    s.radialFlashY = CANVAS_H * 0.5;
    s.radialFlashColor = '#fde047';
    s.afterimageCd = 0;
    s.afterimages = [];
    s.ultActive = null;
    s.boss = null;
    s.miniBoss = null;
    s.miniBossSpawned = false;
    s.dynamicEvent25Done = false;
    s.dynamicEvent75Done = false;
    s.dynamicEventLastType = null;
    s.eventBannerTitle = '';
    s.eventBannerSub = '';
    s.eventBannerColor = '#fbbf24';
    s.eventBannerTimer = 0;
    s.aceSquadActive = false;
    s.aceSquadRemaining = 0;
    s.aceSquadTotal = 0;
    s.aceSquadKills = 0;
    s.lightningArcs = [];
    s.bossArcs = [];
    s.scheduledEvents = [];

    if (!keepPlayer) {
      s.tacticalChips = {};
      s.tacticalKillCounter = 0;
      s.droneShootCd = 0.4;
      s.pendingChipChoices = [];
    }

    const shipBonusHp = s.selectedShip === 'seraph' ? 2 : s.selectedShip === 'crimson' ? 1 : 0;
    const shipMaxHp =
      s.diff.maxHp + shipBonusHp + Math.floor(saveSys.getUpg('hp') / 2) + getChipMaxHpBonus(s);

    if (!keepPlayer) {
      s.time = 0;
      s.score = 0;
      s.combo = 0;
      s.comboTimer = 0;
      s.grazeCount = 0;
      s.feverTimer = 0;
      if (isBossRush) s.bossRushStreak = 0;
      const sCfg = SHIPS[s.selectedShip] || SHIPS.valkyrie;
      s.player = {
        x: 140,
        y: CANVAS_H / 2,
        prevX: 140,
        prevY: CANVAS_H / 2,
        bank: 0,
        thrustBoost: 0,
        muzzleFlashTimer: 0,
        muzzleFlashColor: PRIMARY_WEAPONS[sCfg.primary].color,
        hp: shipMaxHp,
        maxHp: shipMaxHp,
        invuln: 1.2,
        primary: sCfg.primary,
        weaponLv: isBossRush ? 2 : 1,
        secondary: sCfg.secondary,
        ultType: s.selectedStartUlt,
        ultStocks: isBossRush ? 2 : s.selectedShip === 'violet' ? 2 : 1,
        maxUltStocks: 3,
        ultCharge: 0,
        shootCd: 0,
        subCd: 0.3,
        orbitAngle: 0,
        reflectCd: 0,
        reflectMaxCd: 5.0,
        reflectTimer: 0,
        reflectMaxTimer: 0.6,
        reflectRadius: 130,
        reflectFlash: 0,
        reflectUltGranted: false,
      };
    } else {
      s.player.maxHp = shipMaxHp;
      s.player.prevX = s.player.x;
      s.player.prevY = s.player.y;
      s.player.thrustBoost = 0;
      s.player.muzzleFlashTimer = 0;
      s.player.reflectCd = 0;
      s.player.reflectTimer = 0;
      s.player.reflectFlash = 0;
      s.player.reflectUltGranted = false;
      if (!isBossRush) {
        const healAmt = s.diffKey === 'hell' ? 1 : 2;
        s.player.hp = Math.min(shipMaxHp, s.player.hp + healAmt);
      } else {
        // Boss Rush 每勝一戰已於結算回復 2 格護盾，此處同步升級火力
        s.player.weaponLv = Math.min(5, s.player.weaponLv + 1);
      }
      s.player.ultStocks = Math.min(s.player.maxUltStocks, s.player.ultStocks + 1);
      s.player.invuln = 1.5;
      if (s.selectedShip === 'seraph') s.feverTimer = 8.0;
    }

    this.pools.clearAll();
    if (isBossRush) {
      showBanner(s, `🔥 BOSS RUSH ${st.id}/20：${st.boss.name} 來襲！`);
      spawnBoss(s);
    } else {
      showBanner(s, `STAGE ${st.id}：${st.name} — 出擊！`);
      audioSys.startBgm('normal', s.stageIdx, () => s.running && !s.paused, st.theme);
    }
    audioSys.syncBgmIntensity(s.feverTimer > 0, false);
    this.hooks?.onStageLoaded();
    this.hooks?.onSyncArmory();
    this.hooks?.onUpdateReflectBtn?.();
  }

  togglePause(): boolean {
    this.state.paused = !this.state.paused;
    audioSys.setPaused(this.state.paused);
    this.hooks?.onPauseChanged(this.state.paused);
    return this.state.paused;
  }

  autoPauseGame(): void {
    this.input.resetPointer();
    if (this.state.running && !this.state.paused) {
      this.state.paused = true;
      audioSys.setPaused(true);
      this.hooks?.onPauseChanged(true);
    }
  }

  triggerPlayerUlt(): void {
    if (!this.state.running || this.state.paused) return;
    triggerUlt(this.state, this.pools, () => this.hooks?.onUpdateUltBtn());
  }

  triggerPlayerReflect(): void {
    if (!this.state.running || this.state.paused) return;
    const intent = this.input.getMoveIntent();
    triggerPhaseReflect(
      this.state,
      this.pools,
      intent.x,
      intent.y,
      () => this.hooks?.onUpdateUltBtn(),
      () => this.hooks?.onUpdateReflectBtn?.()
    );
  }

  cycleUlt(): void {
    if (!this.state.running) return;
    const idx = (ULT_ORDER.indexOf(this.state.player.ultType) + 1) % ULT_ORDER.length;
    this.setUltTest(ULT_ORDER[idx]);
  }

  setPrimaryTest(id: PrimaryWeaponId): void {
    this.state.player.primary = id;
    showBanner(this.state, `切換主武：${PRIMARY_WEAPONS[id].name} Lv.${this.state.player.weaponLv}`);
    this.hooks?.onSyncArmory();
  }

  setSecondaryTest(id: SecondaryWeaponId): void {
    this.state.player.secondary = id;
    showBanner(this.state, `切換次武：${SECONDARY_WEAPONS[id].name}`);
    this.hooks?.onSyncArmory();
  }

  setUltTest(id: UltId): void {
    this.state.player.ultType = id;
    showBanner(this.state, `切換大絕：${ULTIMATES[id].name}`);
    this.hooks?.onSyncArmory();
  }

  setWeaponLv(lv: number): void {
    this.state.player.weaponLv = lv;
    showBanner(this.state, `主武等級設定為 Lv.${lv}`);
    this.hooks?.onSyncArmory();
  }

  refillUltTest(): void {
    this.state.player.ultStocks = this.state.player.maxUltStocks;
    this.state.player.ultCharge = 0;
    audioSys.powerup();
    this.hooks?.onSyncArmory();
  }

  selectTacticalChip(id: TacticalChipId): void {
    applyChipSelection(this.state, id);
    this.hooks?.onUpdateUltBtn();
  }

  jumpToBossTest(): void {
    if (this.state.boss) return;
    this.pools.enemies.clear();
    this.pools.eBullets.clear();
    this.pools.hazards.clear();
    this.state.miniBoss = null;
    this.state.miniBossSpawned = true;
    this.state.scheduledEvents = [];
    this.state.stageElapsed = currentStage(this.state).duration;
    this.state.wave = 5;
    this.state.warningTimer = 1.6;
    audioSys.bossWarningSiren();
  }

  private handlePlayerDamage = (): void => {
    damagePlayer(this.state, this.pools, () => this.onGameOver());
  };

  private handleUltChanged = (): void => {
    this.hooks?.onUpdateUltBtn();
  };

  private handleSyncArmory = (): void => {
    this.hooks?.onSyncArmory();
  };

  private onStageClear(): void {
    const s = this.state;
    s.running = false;
    s.scheduledEvents = [];
    audioSys.playVictoryBgm();
    saveSys.recordScore(s.score);

    const st = currentStage(s);
    const isFinal = s.stageIdx >= STAGES.length - 1;
    const isBossRush = s.mode === 'boss_rush';
    const stagePts = Math.max(0, s.score - s.stageScoreStart);

    const bonusTags: string[] = [];
    let earnedCoins = isBossRush
      ? 60 + st.id * 18
      : Math.max(10, Math.floor(stagePts / 350));

    if (!s.stageTookDamage) {
      const b = Math.round(earnedCoins * 0.4);
      earnedCoins += b;
      bonusTags.push('無傷+40%');
    }
    if (s.stageGrazeCount >= 25) {
      earnedCoins += 15;
      bonusTags.push('擦彈達人+15🪙');
    }

    const coinMul = getChipCoinMul(s);
    if (coinMul > 1.001) {
      earnedCoins = Math.round(earnedCoins * coinMul);
      bonusTags.push(`賞金獵人+${Math.round((coinMul - 1) * 100)}%`);
    }

    let isNewBossRushBest = false;
    let healedShield = 0;
    if (isBossRush) {
      s.bossRushStreak++;
      isNewBossRushBest = saveSys.recordBossRushBest(s.bossRushStreak);
      // 每打贏一隻魔王回復 2 格護盾
      const beforeHp = s.player.hp;
      s.player.hp = Math.min(s.player.maxHp, s.player.hp + 2);
      healedShield = s.player.hp - beforeHp;
      if (isFinal) {
        earnedCoins += 500;
        bonusTags.push('全制霸大獎+500🪙');
      }
    }

    saveSys.addCoins(earnedCoins);
    trackBountyStageClear(s, s.stageTookDamage, isBossRush ? s.bossRushStreak : 0);

    let unlockedShipName: string | null = null;
    if (isFinal && !isBossRush) {
      const newlyUnlocked = saveSys.markDiffCleared(s.diffKey);
      if (newlyUnlocked) {
        unlockedShipName =
          s.diffKey === 'easy'
            ? '翠綠幽靈'
            : s.diffKey === 'normal'
              ? '紫電雷神'
              : '黃金女武神';
      }
    }

    const rank: StageRank =
      s.player.hp >= s.player.maxHp ? 'S' : s.player.hp >= 2 ? 'A' : 'B';
    saveSys.recordScore(s.score);
    if (!isBossRush) {
      saveSys.recordRank(st.id, rank);
    }

    const chipChoices = isFinal ? [] : rollChipChoices(s, 3);
    s.pendingChipChoices = chipChoices;

    this.hooks?.onStageClear({
      mode: s.mode,
      stageId: st.id,
      stageName: st.name,
      nextStageName: isFinal ? null : STAGES[s.stageIdx + 1].name,
      nextBossName: isFinal ? null : STAGES[s.stageIdx + 1].boss.name,
      bossName: st.boss.name,
      isFinal,
      score: s.score,
      earnedCoins,
      totalCoins: saveSys.data.coins,
      bonusTags,
      rank,
      unlockedShipName,
      bossRushStreak: s.bossRushStreak,
      bossRushBest: saveSys.data.bossRushBest,
      isNewBossRushBest,
      healedShield,
      playerHp: s.player.hp,
      playerMaxHp: s.player.maxHp,
      chipChoices,
    });
  }

  private onGameOver(): void {
    const s = this.state;
    s.running = false;
    s.scheduledEvents = [];
    audioSys.stopBgm();
    saveSys.recordScore(s.score);

    const st = currentStage(s);
    const stagePts = Math.max(0, s.score - s.stageScoreStart);
    const earnedCoins = Math.floor(stagePts / 600);
    saveSys.addCoins(earnedCoins);

    if (s.mode === 'boss_rush') {
      saveSys.recordBossRushBest(s.bossRushStreak);
    }
    saveSys.save();

    this.hooks?.onGameOver({
      mode: s.mode,
      stageId: st.id,
      stageName: st.name,
      diffName: s.diff.name,
      score: s.score,
      earnedCoins,
      totalCoins: saveSys.data.coins,
      bossRushStreak: s.bossRushStreak,
      bossRushBest: saveSys.data.bossRushBest,
    });
  }

  private update(dt: number, gp: GamepadMoveVector = { moveX: 0, moveY: 0, connected: false }): void {
    const s = this.state;
    if (!s.running || s.paused) return;

    // 魔王破甲 / 狂暴 / 大絕招 頓幀（Hit-stop）、全屏徑向閃光、色差與鏡頭震動張力衰減
    if (s.radialFlashTimer > 0) {
      s.radialFlashTimer = Math.max(0, s.radialFlashTimer - dt);
    }
    if (s.chromaticFlashTimer > 0) {
      s.chromaticFlashTimer = Math.max(0, s.chromaticFlashTimer - dt);
    }
    if (s.cameraZoomKick > 0) {
      s.cameraZoomKick = Math.max(0, s.cameraZoomKick * Math.exp(-dt * 11) - dt * 0.008);
    }
    if (s.shake > 0) {
      s.shake = Math.max(0, s.shake * Math.exp(-dt * 4.5) - dt * 14);
    }

    let simDt = dt;
    if (s.hitStopTimer > 0) {
      s.hitStopTimer = Math.max(0, s.hitStopTimer - dt);
      simDt = dt * 0.08;
    }

    s.time += simDt;
    if (s.bannerTimer > 0) s.bannerTimer -= dt;
    if (s.eventBannerTimer > 0) s.eventBannerTimer = Math.max(0, s.eventBannerTimer - dt);
    if (s.warningTimer > 0 && s.boss) s.warningTimer = Math.max(0, s.warningTimer - simDt);
    if (s.floatCd > 0) s.floatCd -= simDt;
    updateGrazeFeverTimers(s, simDt);

    // 遊戲內排程事件
    for (let i = s.scheduledEvents.length - 1; i >= 0; i--) {
      s.scheduledEvents[i].t -= simDt;
      if (s.scheduledEvents[i].t <= 0) {
        const ev = s.scheduledEvents.splice(i, 1)[0];
        ev.fn();
      }
    }

    const targetSky = s.boss || s.wave === 5 ? 1 : 0;
    s.skyPhase += (targetSky - s.skyPhase) * Math.min(1, simDt * 0.8);
    if (s.skyPhase > 0.7 && Math.random() < 0.007) s.lightningAlpha = 0.28;
    if (s.lightningAlpha > 0) s.lightningAlpha = Math.max(0, s.lightningAlpha - simDt * 1.8);

    const p = s.player;
    if (p.invuln > 0) p.invuln -= simDt;
    if (p.muzzleFlashTimer > 0) p.muzzleFlashTimer = Math.max(0, p.muzzleFlashTimer - simDt);
    if (p.reflectFlash > 0) p.reflectFlash = Math.max(0, p.reflectFlash - dt);
    const hadReflectState = p.reflectCd > 0 || p.reflectTimer > 0;
    if (p.reflectTimer > 0) p.reflectTimer = Math.max(0, p.reflectTimer - simDt);
    if (p.reflectCd > 0) p.reflectCd = Math.max(0, p.reflectCd - dt);
    if (hadReflectState) {
      this.reflectUiSyncCd -= dt;
      if (this.reflectUiSyncCd <= 0 || (p.reflectCd <= 0 && p.reflectTimer <= 0)) {
        this.reflectUiSyncCd = 0.08;
        this.hooks?.onUpdateReflectBtn?.();
      }
    }
    p.orbitAngle += simDt * 3.6;

    const kSpd = 380 * (1 + saveSys.getUpg('spd') * 0.04);
    const keys = this.input.keys;
    if (keys['ArrowLeft'] || keys['KeyA']) p.x -= kSpd * simDt;
    if (keys['ArrowRight'] || keys['KeyD']) p.x += kSpd * simDt;
    if (keys['ArrowUp'] || keys['KeyW']) p.y -= kSpd * simDt;
    if (keys['ArrowDown'] || keys['KeyS']) p.y += kSpd * simDt;

    // Bluetooth / USB Gamepad left analog stick & D-pad movement
    if (gp.moveX !== 0 || gp.moveY !== 0) {
      p.x += gp.moveX * kSpd * simDt;
      p.y += gp.moveY * kSpd * simDt;
    }

    p.x = Math.max(28, Math.min(CANVAS_W - 40, p.x));
    p.y = Math.max(26, Math.min(CANVAS_H - 26, p.y));

    const safeDt = Math.max(0.001, simDt);
    const vxEst = (p.x - p.prevX) / safeDt;
    const vyEst = (p.y - p.prevY) / safeDt;
    p.bank += (Math.max(-1, Math.min(1, vyEst / 260)) - p.bank) * Math.min(1, simDt * 12);
    const targetThrust = Math.max(0, Math.min(1, vxEst / 260 + (s.feverTimer > 0 ? 0.55 : 0)));
    p.thrustBoost += (targetThrust - p.thrustBoost) * Math.min(1, simDt * 10);
    p.prevX = p.x;
    p.prevY = p.y;

    // 動態殘影拖尾（高速機動或 FEVER 狂熱狀態下產生霓虹半透明殘影）
    for (let i = s.afterimages.length - 1; i >= 0; i--) {
      s.afterimages[i].life -= simDt;
      if (s.afterimages[i].life <= 0) s.afterimages.splice(i, 1);
    }
    s.afterimageCd -= simDt;
    const speedMag = Math.hypot(vxEst, vyEst);
    if (s.afterimageCd <= 0 && (speedMag > 145 || Math.abs(p.bank) > 0.32 || s.feverTimer > 0)) {
      const ghostLife = s.feverTimer > 0 ? 0.2 : 0.16;
      s.afterimages.push({
        x: p.x,
        y: p.y,
        bank: p.bank,
        life: ghostLife,
        maxLife: ghostLife,
        color: s.feverTimer > 0 ? '#fde047' : SHIP_GLOW_COLORS[s.selectedShip] || '#38bdf8',
      });
      if (s.afterimages.length > 8) s.afterimages.shift();
      s.afterimageCd = s.feverTimer > 0 ? 0.026 : 0.036;
    }

    const chipFireMul = getChipFireRateMul(s);
    const feverMul =
      (s.feverTimer > 0 ? 1.32 : 1.0) * (s.selectedShip === 'emerald' ? 1.18 : 1.0) * chipFireMul;
    p.shootCd -= simDt * feverMul;
    if (p.shootCd <= 0) p.shootCd = firePrimaryWeapon(s, this.pools, this.handleUltChanged);
    p.subCd -= simDt * chipFireMul;
    if (p.subCd <= 0) p.subCd = fireSecondaryWeapon(s, this.pools);
    updateTacticalDrones(s, this.pools, simDt);

    for (let i = s.lightningArcs.length - 1; i >= 0; i--) {
      s.lightningArcs[i].life -= simDt;
      if (s.lightningArcs[i].life <= 0) s.lightningArcs.splice(i, 1);
    }
    for (let i = s.bossArcs.length - 1; i >= 0; i--) {
      s.bossArcs[i].life -= simDt;
      if (s.bossArcs[i].life <= 0) s.bossArcs.splice(i, 1);
    }

    // 3-Layer Parallax background & high-speed foreground atmosphere props
    const fgSpeedMul = s.feverTimer > 0 ? 1.38 : 1.0;
    for (const star of this.bg.stars) {
      star.x -= star.speed * simDt;
      if (star.x < 0) {
        star.x = CANVAS_W;
        star.y = Math.random() * CANVAS_H;
      }
    }
    for (const st of this.bg.structures) {
      st.x -= st.speed * simDt;
      if (st.x + st.w < -20) st.x = CANVAS_W + 40;
    }
    for (const cl of this.bg.clouds) {
      cl.x -= cl.speed * simDt;
      if (cl.x + cl.w < -40) cl.x = CANVAS_W + 40;
    }
    for (const em of this.bg.embers) {
      em.x += em.vx * simDt;
      em.y += em.vy * simDt;
      if (em.y < -10 || em.x < -10) {
        em.x = Math.random() * (CANVAS_W + 120);
        em.y = CANVAS_H + 10;
      }
    }
    for (const wl of this.bg.windLines) {
      wl.x -= wl.speed * fgSpeedMul * simDt;
      if (wl.x + wl.len < 0) {
        wl.x = CANVAS_W + Math.random() * 120;
        wl.y = Math.random() * CANVAS_H;
      }
    }
    for (const fp of this.bg.fgParticles) {
      fp.x -= fp.speed * fgSpeedMul * simDt;
      fp.y += fp.vy * simDt;
      if (fp.x < -fp.len - 40) {
        fp.x = CANVAS_W + 20 + Math.random() * 140;
        fp.y = Math.random() * CANVAS_H;
      }
      if (fp.y < -30) fp.y = CANVAS_H + 20;
      else if (fp.y > CANVAS_H + 30) fp.y = -20;
    }

    updateCurrentStage(s, this.pools, simDt);
    updateStageHazards(s, this.pools, simDt);
    updateHazards(s, this.pools, simDt, this.handlePlayerDamage);
    updateActiveUlt(s, this.pools, simDt, this.handleUltChanged);
    updatePlayerBullets(s, this.pools, simDt, this.handleUltChanged);
    updateEnemies(s, this.pools, simDt, this.handlePlayerDamage, this.handleUltChanged);
    updateMiniBoss(s, this.pools, simDt, this.handlePlayerDamage);
    updateBoss(s, this.pools, simDt, this.handlePlayerDamage, () => this.onStageClear());
    updateEnemyBullets(s, this.pools, simDt, this.handlePlayerDamage, this.handleUltChanged);
    updateItems(s, this.pools, simDt, this.handleSyncArmory, this.handleUltChanged);
    audioSys.syncBgmIntensity(s.feverTimer > 0, Boolean(s.boss && !s.boss.dying && s.boss.berserk));

    // Pooled VFX updates
    this.pools.particles.forEachActive((pt) => {
      pt.life -= simDt;
      if (pt.life <= 0) {
        pt.active = false;
        return;
      }
      pt.x += pt.vx * simDt;
      pt.y += pt.vy * simDt;
      if (pt.kind === 'smoke') {
        pt.r += simDt * 11;
        const smokeDrag = Math.max(0, 1 - simDt * 0.8);
        pt.vx *= smokeDrag;
        pt.vy *= smokeDrag;
      } else {
        // Subtle aerodynamic drag for punchy arcade explosions
        const drag = Math.max(0, 1 - simDt * 2.2);
        pt.vx *= drag;
        pt.vy *= drag;
      }
    });
    this.pools.shockwaves.forEachActive((sw) => {
      sw.life -= simDt;
      if (sw.life <= 0) {
        sw.active = false;
        return;
      }
      sw.r = Math.max(1, sw.maxR * (1 - sw.life / sw.maxLife));
    });
    this.pools.floatTexts.forEachActive((ft) => {
      ft.life -= simDt;
      if (ft.life <= 0) {
        ft.active = false;
        return;
      }
      ft.y += ft.vy * simDt;
    });
  }
}
