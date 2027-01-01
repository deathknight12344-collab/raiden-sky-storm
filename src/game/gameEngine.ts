import { CANVAS_H, CANVAS_W, DIFFICULTY } from '../config/constants';
import { SHIPS } from '../config/ships';
import { STAGES } from '../config/stages';
import { PRIMARY_WEAPONS, SECONDARY_WEAPONS, ULTIMATES, ULT_ORDER } from '../config/weapons';
import { spawnBoss, triggerBipolarResonance, updateBoss } from '../entities/boss';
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
import { coopSys } from '../systems/coopSystem';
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
  AceContractId,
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
  noDamage: boolean;
  grazeCount: number;
  partsDestroyed: number;
  partBonusMul: number;
  maxCombo: number;
  coopMvp: 'P1' | 'P2' | null;
  activeContracts: AceContractId[];
  bonusCoins: number;
  awardedTitle: string | null;
  endlessWave: number;
  endlessBestWave: number;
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
  endlessWave: number;
  endlessBestWave: number;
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
  onReturnToLobby?: () => void;
}

const SESSION_STORAGE_KEY = 'raiden_sky_storm_session_v16';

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
  private sessionSaveCd = 2.0;
  private lastClientInputAt = 0;
  private reflectBufferTimer = 0;
  private ultBufferTimer = 0;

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
      onOrientationPause: () => {
        this.saveSessionSnapshot();
        this.autoPauseGame();
      },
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
      const rawDt = Math.max(0.001, (now - this.lastTime) / 1000);
      const dt = Math.min(0.05, rawDt);
      this.lastTime = now;
      // Smooth FPS monitoring & dynamic LOD safeguard
      const instFps = Math.min(120, 1 / rawDt);
      this.state.fpsCurrent = this.state.fpsCurrent * 0.9 + instFps * 0.1;
      if (this.state.running && !this.state.paused) {
        if (this.state.fpsCurrent < 48) {
          this.state.lowFpsDuration += dt;
          this.state.highFpsDuration = 0;
          if (this.state.lowFpsDuration >= 2.0 && !this.state.lodReduced) {
            this.state.lodReduced = true;
          }
        } else if (this.state.fpsCurrent >= 55) {
          this.state.highFpsDuration += dt;
          this.state.lowFpsDuration = 0;
          if (this.state.highFpsDuration >= 3.0 && this.state.lodReduced) {
            this.state.lodReduced = false;
          }
        }
      }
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

  toggleAceContract(id: AceContractId): boolean {
    const idx = this.state.activeContracts.indexOf(id);
    if (idx >= 0) {
      this.state.activeContracts.splice(idx, 1);
      return false;
    }
    this.state.activeContracts.push(id);
    return true;
  }

  cyclePrimaryForm(): PrimaryWeaponId {
    const forms: PrimaryWeaponId[] = ['vulcan', 'lightning', 'laser'];
    const cur = forms.indexOf(this.state.player.primary);
    const next = forms[(cur + 1) % forms.length];
    this.state.player.primary = next;
    showBanner(this.state, `🔄 切換主武型態：${PRIMARY_WEAPONS[next].name}`);
    audioSys.powerup();
    this.hooks?.onSyncArmory();
    return next;
  }

  startGame(diffKey: DifficultyKey): void {
    audioSys.init();
    this.state.mode = 'campaign';
    this.state.bossRushStreak = 0;
    this.state.diffKey = diffKey;
    const baseDiff = DIFFICULTY[diffKey];
    const bulletMul = this.state.activeContracts.includes('fast_bullets') ? 1.2 : 1.0;
    this.state.diff = {
      ...baseDiff,
      bulletSpeedMul: baseDiff.bulletSpeedMul * bulletMul,
    };
    this.loadStage(this.state.selectedStartStage - 1, false);
  }

  startBossRush(diffKey: DifficultyKey = 'normal'): void {
    audioSys.init();
    this.state.mode = 'boss_rush';
    this.state.bossRushStreak = 0;
    this.state.diffKey = diffKey;
    const baseDiff = DIFFICULTY[diffKey];
    const bulletMul = this.state.activeContracts.includes('fast_bullets') ? 1.2 : 1.0;
    this.state.diff = {
      ...baseDiff,
      bulletSpeedMul: baseDiff.bulletSpeedMul * bulletMul,
    };
    this.loadStage(0, false, true);
  }

  startEndless(diffKey: DifficultyKey = 'normal'): void {
    audioSys.init();
    this.state.mode = 'endless';
    this.state.endlessWave = 1;
    this.state.endlessKillsInWave = 0;
    this.state.bossRushStreak = 0;
    this.state.diffKey = diffKey;
    const baseDiff = DIFFICULTY[diffKey];
    const bulletMul = this.state.activeContracts.includes('fast_bullets') ? 1.2 : 1.0;
    this.state.diff = {
      ...baseDiff,
      bulletSpeedMul: baseDiff.bulletSpeedMul * bulletMul,
    };
    const randStage = Math.floor(Math.random() * STAGES.length);
    this.loadStage(randStage, false, false);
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
    this.reflectBufferTimer = 0;
    this.ultBufferTimer = 0;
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
    const rawMaxHp =
      s.diff.maxHp + shipBonusHp + Math.floor(saveSys.getUpg('hp') / 2) + getChipMaxHpBonus(s);
    const shipMaxHp = s.activeContracts.includes('no_shield') ? 1 : rawMaxHp;
    const startWeaponLv = Math.min(
      5,
      (isBossRush ? 2 : 1) + saveSys.getUpg('start_lv')
    );
    const reflectCdMul = Math.max(0.5, 1 - saveSys.getUpg('phase_cd') * 0.1);

    if (!keepPlayer) {
      s.time = 0;
      s.score = 0;
      s.combo = 0;
      s.comboTimer = 0;
      s.grazeCount = 0;
      s.feverTimer = 0;
      s.maxOverdriveTimer = 0;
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
        weaponLv: startWeaponLv,
        secondary: sCfg.secondary,
        ultType: s.selectedStartUlt,
        ultStocks: isBossRush ? 2 : s.selectedShip === 'violet' ? 2 : 1,
        maxUltStocks: 3,
        ultCharge: 0,
        shootCd: 0,
        subCd: 0.3,
        orbitAngle: 0,
        reflectCd: 0,
        reflectMaxCd: 5.0 * reflectCdMul,
        reflectTimer: 0,
        reflectMaxTimer: 0.6,
        reflectRadius: 130,
        reflectFlash: 0,
        reflectUltGranted: false,
        hitShakeTimer: 0,
        hitFlashTimer: 0,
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
      s.player.hitShakeTimer = 0;
      s.player.hitFlashTimer = 0;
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
    s.bipolarFocusTimer = 0;
    s.bipolarP1HitAt = -10;
    s.bipolarP2HitAt = -10;
    s.bipolarBurstTimer = 0;
    s.player2.alive = s.coopActive;
    s.player2.active = s.coopActive;
    s.player2.x = 140;
    s.player2.y = Math.min(CANVAS_H - 40, CANVAS_H / 2 + 88);
    s.player2.prevX = s.player2.x;
    s.player2.prevY = s.player2.y;
    s.player2.hp = shipMaxHp;
    s.player2.maxHp = shipMaxHp;
    s.player2.hitShakeTimer = 0;
    s.player2.hitFlashTimer = 0;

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

  togglePause(fromRemote = false): boolean {
    this.state.paused = !this.state.paused;
    audioSys.setPaused(this.state.paused);
    if (!fromRemote && this.state.coopActive) {
      coopSys.sendPauseRequest(this.state.paused);
    }
    if (this.state.paused) {
      this.saveSessionSnapshot();
    }
    this.hooks?.onPauseChanged(this.state.paused);
    return this.state.paused;
  }

  setPausedFromRemote(paused: boolean): void {
    if (!this.state.running || this.state.paused === paused) return;
    this.state.paused = paused;
    audioSys.setPaused(paused);
    this.hooks?.onPauseChanged(paused);
  }

  autoPauseGame(): void {
    this.input.resetPointer();
    if (this.state.running && !this.state.paused) {
      this.state.paused = true;
      audioSys.setPaused(true);
      this.saveSessionSnapshot();
      this.hooks?.onPauseChanged(true);
    }
  }

  saveSessionSnapshot(): void {
    if (!this.state.running || typeof sessionStorage === 'undefined') return;
    try {
      const snap = {
        stageIdx: this.state.stageIdx,
        score: this.state.score,
        stageElapsed: this.state.stageElapsed,
        mode: this.state.mode,
        diffKey: this.state.diffKey,
        selectedShip: this.state.selectedShip,
        hp: this.state.player.hp,
        weaponLv: this.state.player.weaponLv,
        primary: this.state.player.primary,
        secondary: this.state.player.secondary,
        ultType: this.state.player.ultType,
        ultStocks: this.state.player.ultStocks,
        px: this.state.player.x,
        py: this.state.player.y,
        savedAt: Date.now(),
      };
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(snap));
    } catch {
      // ignore storage errors
    }
  }

  hasSessionSnapshot(): boolean {
    if (typeof sessionStorage === 'undefined') return false;
    try {
      return Boolean(sessionStorage.getItem(SESSION_STORAGE_KEY));
    } catch {
      return false;
    }
  }

  clearSessionSnapshot(): void {
    if (typeof sessionStorage === 'undefined') return;
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  restoreSessionSnapshot(): boolean {
    if (typeof sessionStorage === 'undefined') return false;
    try {
      const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return false;
      const snap = JSON.parse(raw) as Record<string, unknown>;
      const stageIdx = Number.isFinite(Number(snap.stageIdx)) ? Number(snap.stageIdx) : 0;
      const diffKey = (snap.diffKey as DifficultyKey) || 'normal';
      this.state.diffKey = DIFFICULTY[diffKey] ? diffKey : 'normal';
      this.state.diff = DIFFICULTY[this.state.diffKey];
      this.state.mode = snap.mode === 'boss_rush' ? 'boss_rush' : 'campaign';
      if (snap.selectedShip && SHIPS[snap.selectedShip as ShipId]) {
        this.state.selectedShip = snap.selectedShip as ShipId;
      }
      this.loadStage(stageIdx, false, this.state.mode === 'boss_rush');
      this.state.score = Number.isFinite(Number(snap.score)) ? Number(snap.score) : 0;
      this.state.stageElapsed = Number.isFinite(Number(snap.stageElapsed))
        ? Number(snap.stageElapsed)
        : 0;
      if (Number.isFinite(Number(snap.hp))) {
        this.state.player.hp = Math.max(1, Math.min(this.state.player.maxHp, Number(snap.hp)));
      }
      if (Number.isFinite(Number(snap.weaponLv))) {
        this.state.player.weaponLv = Math.max(1, Math.min(5, Number(snap.weaponLv)));
      }
      if (snap.primary) this.state.player.primary = snap.primary as PrimaryWeaponId;
      if (snap.secondary) this.state.player.secondary = snap.secondary as SecondaryWeaponId;
      if (snap.ultType) this.state.player.ultType = snap.ultType as UltId;
      if (Number.isFinite(Number(snap.ultStocks))) {
        this.state.player.ultStocks = Math.max(0, Math.min(3, Number(snap.ultStocks)));
      }
      if (Number.isFinite(Number(snap.px))) this.state.player.x = Number(snap.px);
      if (Number.isFinite(Number(snap.py))) this.state.player.y = Number(snap.py);
      showBanner(this.state, '♻️ 已恢復先前中斷的戰局進度！');
      this.hooks?.onSyncArmory();
      return true;
    } catch {
      return false;
    }
  }

  returnToLobby(): void {
    this.state.running = false;
    this.state.paused = false;
    this.reflectBufferTimer = 0;
    this.ultBufferTimer = 0;
    this.state.boss = null;
    this.state.miniBoss = null;
    this.state.ultActive = null;
    this.pools.clearAll();
    this.clearSessionSnapshot();
    this.hooks?.onPauseChanged(false);
    this.hooks?.onReturnToLobby?.();
  }

  advanceToNextStage(): void {
    const s = this.state;
    if (s.mode === 'boss_rush') {
      this.loadStage(s.stageIdx + 1, true, true);
    } else if (s.mode === 'endless') {
      const nextIdx = (s.stageIdx + 1) % STAGES.length;
      this.loadStage(nextIdx, true);
    } else {
      this.loadStage(s.stageIdx + 1, true);
    }
  }

  triggerPlayerUlt(): void {
    if (!this.state.running || this.state.paused) return;
    const fired = triggerUlt(this.state, this.pools, () => this.hooks?.onUpdateUltBtn());
    if (!fired) {
      this.ultBufferTimer = 0.12;
    } else {
      this.ultBufferTimer = 0;
    }
  }

  triggerPlayerReflect(): void {
    if (!this.state.running || this.state.paused) return;
    const intent = this.input.getMoveIntent();
    const fired = triggerPhaseReflect(
      this.state,
      this.pools,
      intent.x,
      intent.y,
      () => this.hooks?.onUpdateUltBtn(),
      () => this.hooks?.onUpdateReflectBtn?.()
    );
    if (!fired) {
      this.reflectBufferTimer = 0.12;
    } else {
      this.reflectBufferTimer = 0;
    }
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

  triggerBipolarResonanceTest(): void {
    if (!this.state.running) return;
    if (!this.state.boss) {
      this.pools.enemies.clear();
      this.pools.hazards.clear();
      this.state.miniBoss = null;
      this.state.miniBossSpawned = true;
      this.state.scheduledEvents = [];
      this.state.stageElapsed = currentStage(this.state).duration;
      this.state.wave = 5;
      spawnBoss(this.state);
      const spawnedBoss = this.state.boss as GameState['boss'];
      if (spawnedBoss) {
        spawnedBoss.x = spawnedBoss.targetX;
      }
    }
    if (!this.state.coopActive) {
      this.state.coopActive = true;
      this.state.player2.alive = true;
      this.state.player2.active = true;
      this.state.player2.aiTakeover = true;
      this.state.player2.x = this.state.player.x;
      this.state.player2.y = Math.min(CANVAS_H - 40, this.state.player.y + 72);
    }
    this.state.paused = false;
    audioSys.setPaused(false);
    this.hooks?.onPauseChanged(false);
    triggerBipolarResonance(this.state, this.pools);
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
    if (isFinal) {
      this.clearSessionSnapshot();
    }
    const isBossRush = s.mode === 'boss_rush';
    const stagePts = Math.max(0, s.score - s.stageScoreStart);

    const bonusTags: string[] = [];
    const isEndless = s.mode === 'endless';
    let earnedCoins = isBossRush
      ? 60 + st.id * 18
      : isEndless
        ? 50 + s.endlessWave * 16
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
    if (s.stagePartsDestroyed > 0) {
      earnedCoins = Math.round(earnedCoins * s.stagePartBonusMul);
      bonusTags.push(`部位破壞+${Math.round((s.stagePartBonusMul - 1) * 100)}%`);
    }
    if (s.activeContracts.includes('fast_bullets')) {
      earnedCoins = Math.round(earnedCoins * 1.4);
      bonusTags.push('狂風契約+40%🪙');
    }
    if (s.activeContracts.includes('no_shield')) {
      s.score = Math.round(s.score * 1.5);
      bonusTags.push('禁盾契約積分×1.5');
    }

    const coinMul = getChipCoinMul(s) * (1 + saveSys.getUpg('coin_magnet') * 0.08);
    if (coinMul > 1.001) {
      earnedCoins = Math.round(earnedCoins * coinMul);
      bonusTags.push(`金幣加成+${Math.round((coinMul - 1) * 100)}%`);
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
    } else if (isEndless) {
      saveSys.recordEndlessBestWave(s.endlessWave);
      s.endlessWave += 3;
      const beforeHp = s.player.hp;
      s.player.hp = Math.min(s.player.maxHp, s.player.hp + 1);
      healedShield = s.player.hp - beforeHp;
    }

    // SS / SSS 評級計算＋額外金幣與稱號
    const noDamage = !s.stageTookDamage;
    const rankScore =
      (noDamage ? 3 : s.player.hp >= s.player.maxHp ? 2 : s.player.hp >= 2 ? 1 : 0) +
      (s.stageGrazeCount >= 30 ? 1 : 0) +
      (s.stageMaxCombo >= 40 ? 1 : 0) +
      (s.stagePartsDestroyed >= 2 ? 1 : 0) +
      (s.activeContracts.length >= 2 ? 1 : 0);

    const rank: StageRank =
      noDamage && rankScore >= 6
        ? 'SSS'
        : rankScore >= 5
          ? 'SS'
          : s.player.hp >= s.player.maxHp
            ? 'S'
            : s.player.hp >= 2
              ? 'A'
              : 'B';

    let bonusCoins = 0;
    let awardedTitle: string | null = null;
    if (rank === 'SSS') {
      bonusCoins = 800;
      awardedTitle = '雷電傳奇';
      saveSys.grantAceTitle(awardedTitle);
      bonusTags.push('SSS 獎勵+800🪙');
    } else if (rank === 'SS') {
      bonusCoins = 300;
      awardedTitle = '蒼穹王牌';
      saveSys.grantAceTitle(awardedTitle);
      bonusTags.push('SS 獎勵+300🪙');
    }
    earnedCoins += bonusCoins;

    saveSys.addCoins(earnedCoins);
    trackBountyStageClear(s, s.stageTookDamage, isBossRush ? s.bossRushStreak : 0);

    let unlockedShipName: string | null = null;
    if (isFinal && !isBossRush && !isEndless) {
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

    saveSys.recordScore(s.score);
    if (!isBossRush && !isEndless) {
      saveSys.recordRank(st.id, rank);
    }

    const chipChoices = isFinal && !isEndless ? [] : rollChipChoices(s, 3);
    s.pendingChipChoices = chipChoices;
    s.chipPicksRemaining = s.activeContracts.includes('double_elite') ? 2 : 1;

    const coopMvp: 'P1' | 'P2' | null = s.coopActive
      ? s.p2StageDamage > s.p1StageDamage
        ? 'P2'
        : 'P1'
      : null;

    this.hooks?.onStageClear({
      mode: s.mode,
      stageId: st.id,
      stageName: isEndless ? `無盡深淵 W${s.endlessWave - 3}` : st.name,
      nextStageName: isFinal && !isEndless ? null : STAGES[(s.stageIdx + 1) % STAGES.length].name,
      nextBossName: isFinal && !isEndless ? null : STAGES[(s.stageIdx + 1) % STAGES.length].boss.name,
      bossName: st.boss.name,
      isFinal: isFinal && !isEndless,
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
      noDamage,
      grazeCount: s.stageGrazeCount,
      partsDestroyed: s.stagePartsDestroyed,
      partBonusMul: s.stagePartBonusMul,
      maxCombo: s.stageMaxCombo,
      coopMvp,
      activeContracts: [...s.activeContracts],
      bonusCoins,
      awardedTitle,
      endlessWave: s.endlessWave,
      endlessBestWave: saveSys.data.endlessBestWave || 0,
    });
  }

  private onGameOver(): void {
    const s = this.state;
    s.running = false;
    s.scheduledEvents = [];
    this.clearSessionSnapshot();
    audioSys.stopBgm();
    saveSys.recordScore(s.score);

    const st = currentStage(s);
    const stagePts = Math.max(0, s.score - s.stageScoreStart);
    const earnedCoins = Math.floor(stagePts / 600);
    saveSys.addCoins(earnedCoins);

    if (s.mode === 'boss_rush') {
      saveSys.recordBossRushBest(s.bossRushStreak);
    } else if (s.mode === 'endless') {
      saveSys.recordEndlessBestWave(s.endlessWave);
    }
    saveSys.save();

    this.hooks?.onGameOver({
      mode: s.mode,
      stageId: st.id,
      stageName: s.mode === 'endless' ? `無盡深淵 W${s.endlessWave}` : st.name,
      diffName: s.diff.name,
      score: s.score,
      earnedCoins,
      totalCoins: saveSys.data.coins,
      bossRushStreak: s.bossRushStreak,
      bossRushBest: saveSys.data.bossRushBest,
      endlessWave: s.endlessWave,
      endlessBestWave: saveSys.data.endlessBestWave || 0,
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
    } else if (s.slowMoTimer > 0) {
      s.slowMoTimer = Math.max(0, s.slowMoTimer - dt);
      simDt = dt * s.slowMoScale;
    }
    if (s.bossBerserkWaveTimer > 0) {
      s.bossBerserkWaveTimer = Math.max(0, s.bossBerserkWaveTimer - dt);
    }
    if (s.maxOverdriveTimer > 0) {
      s.maxOverdriveTimer = Math.max(0, s.maxOverdriveTimer - dt);
    }

    // 關卡 35% / 65% 異象：雷暴預警（雷柱）或 隕石帶（高速碎片）
    if (s.mode === 'campaign' && !s.boss) {
      const st = currentStage(s);
      const prog = st.duration > 0 ? s.stageElapsed / st.duration : 0;
      if (!s.anomaly35Done && prog >= 0.35) {
        s.anomaly35Done = true;
        s.lightningAlpha = 0.45;
        showBanner(s, '⚡ 異象警告：高空雷暴區逼近！');
        for (let i = 0; i < 3; i++) {
          this.pools.hazards.spawn((h) => {
            h.type = 'v_pillar';
            h.x = 240 + i * 210;
            h.y = CANVAS_H * 0.5;
            h.vx = 0;
            h.vy = 0;
            h.w = 48;
            h.h = CANVAS_H;
            h.hp = 999;
            h.hitFlash = 0;
            h.phase = 'warn';
            h.timer = 1.15;
          });
        }
      } else if (!s.anomaly65Done && prog >= 0.65) {
        s.anomaly65Done = true;
        showBanner(s, '☄ 異象警告：高速隕石帶穿越！');
        for (let i = 0; i < 7; i++) {
          this.pools.hazards.spawn((h) => {
            h.type = 'debris';
            h.x = CANVAS_W + 40 + i * 65;
            h.y = 55 + ((i * 73) % (CANVAS_H - 110));
            h.vx = -290 - (i % 3) * 55;
            h.vy = (i % 2 === 0 ? 1 : -1) * 28;
            h.w = 26;
            h.h = 26;
            h.hp = 8;
            h.hitFlash = 0;
            h.phase = 'active';
            h.timer = 5.0;
          });
        }
      }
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
    if (p.hitShakeTimer > 0) p.hitShakeTimer = Math.max(0, p.hitShakeTimer - dt);
    if (p.hitFlashTimer > 0) p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
    if (s.bipolarBurstTimer > 0) s.bipolarBurstTimer = Math.max(0, s.bipolarBurstTimer - dt);
    if (p.muzzleFlashTimer > 0) p.muzzleFlashTimer = Math.max(0, p.muzzleFlashTimer - simDt);

    // 2-second sessionStorage autosave (prevents losing progress on mobile rotation/reload)
    this.sessionSaveCd -= dt;
    if (this.sessionSaveCd <= 0) {
      this.sessionSaveCd = 2.0;
      this.saveSessionSnapshot();
    }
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
    if (this.reflectBufferTimer > 0) {
      this.reflectBufferTimer = Math.max(0, this.reflectBufferTimer - dt);
      if (p.reflectCd <= 0 && p.reflectTimer <= 0) {
        this.reflectBufferTimer = 0;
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
    }
    if (this.ultBufferTimer > 0) {
      this.ultBufferTimer = Math.max(0, this.ultBufferTimer - dt);
      if (p.ultStocks > 0 && !s.ultActive) {
        this.ultBufferTimer = 0;
        triggerUlt(this.state, this.pools, () => this.hooks?.onUpdateUltBtn());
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
    const overdriveMul = s.maxOverdriveTimer > 0 ? 1.35 : 1.0;
    p.shootCd -= simDt * feverMul * overdriveMul;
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
    this.updatePlayer2(simDt);
    if (s.coopActive && s.boss && !s.boss.dying) {
      const bothHitting =
        s.time - s.bipolarP1HitAt < 0.35 && s.time - s.bipolarP2HitAt < 0.35;
      if (bothHitting) {
        s.bipolarFocusTimer += simDt;
        if (s.bipolarFocusTimer >= 1.5) {
          triggerBipolarResonance(s, this.pools);
        }
      } else {
        s.bipolarFocusTimer = Math.max(0, s.bipolarFocusTimer - simDt * 1.4);
      }
    } else {
      s.bipolarFocusTimer = Math.max(0, s.bipolarFocusTimer - simDt * 2);
    }
    if (s.coopActive && coopSys.connected && coopSys.role === 'host') {
      coopSys.sendSnapshotThrottled({
        p1x: p.x,
        p1y: p.y,
        p2x: s.player2.x,
        p2y: s.player2.y,
        score: s.score,
        stageIdx: s.stageIdx,
        paused: s.paused,
        bossHp: s.boss?.hp,
        bossBars: s.boss?.barsLeft,
        bipolarFocus: s.bipolarFocusTimer,
        bipolarBurst: s.bipolarBurstTimer,
      });
    } else if (s.coopActive && coopSys.connected && coopSys.role === 'client') {
      const now = performance.now();
      if (now - this.lastClientInputAt >= 50) {
        this.lastClientInputAt = now;
        coopSys.sendMessage({ type: 'input', payload: { x: p.x, y: p.y } });
      }
    }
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

  private updatePlayer2(simDt: number): void {
    const s = this.state;
    const p2 = s.player2;
    if (!s.coopActive || !p2.alive) return;

    if (p2.invuln > 0) p2.invuln -= simDt;
    if (p2.hitShakeTimer > 0) p2.hitShakeTimer = Math.max(0, p2.hitShakeTimer - simDt);
    if (p2.hitFlashTimer > 0) p2.hitFlashTimer = Math.max(0, p2.hitFlashTimer - simDt);

    const kSpd = 380;
    if (coopSys.connected && coopSys.role === 'host' && coopSys.remoteInput && !p2.aiTakeover) {
      p2.x += (coopSys.remoteInput.x - p2.x) * Math.min(1, simDt * 14);
      p2.y += (coopSys.remoteInput.y - p2.y) * Math.min(1, simDt * 14);
    } else if (p2.aiTakeover) {
      // AI Wingman: smoothly escort near 1P and align Y with Boss when present
      const targetX = Math.max(60, Math.min(CANVAS_W * 0.45, s.player.x + 28));
      const targetY = s.boss && !s.boss.dying
        ? s.boss.y
        : Math.max(40, Math.min(CANVAS_H - 40, s.player.y + 64));
      p2.x += (targetX - p2.x) * Math.min(1, simDt * 3.5);
      p2.y += (targetY - p2.y) * Math.min(1, simDt * 4.0);
    } else {
      // Local 2P: Gamepad 2 + I/J/K/L keys (multi-touch writes p2.x/p2.y directly)
      const gp2 = this.input.pollGamepad2();
      const kb2 = this.input.getP2KeyboardIntent();
      p2.x += (gp2.moveX + kb2.x) * kSpd * simDt;
      p2.y += (gp2.moveY + kb2.y) * kSpd * simDt;
    }

    p2.x = Math.max(28, Math.min(CANVAS_W - 40, p2.x));
    p2.y = Math.max(26, Math.min(CANVAS_H - 26, p2.y));

    const safeDt = Math.max(0.001, simDt);
    const vyEst = (p2.y - p2.prevY) / safeDt;
    const vxEst = (p2.x - p2.prevX) / safeDt;
    p2.bank += (Math.max(-1, Math.min(1, vyEst / 260)) - p2.bank) * Math.min(1, simDt * 12);
    p2.thrustBoost += (Math.max(0, Math.min(1, vxEst / 260)) - p2.thrustBoost) * Math.min(1, simDt * 10);
    p2.prevX = p2.x;
    p2.prevY = p2.y;

    p2.shootCd -= simDt;
    if (p2.shootCd <= 0) {
      p2.shootCd = 0.14;
      for (const oy of [-8, 8]) {
        this.pools.pBullets.spawn((b) => {
          b.x = p2.x + 24;
          b.y = p2.y + oy;
          b.vx = 980;
          b.vy = 0;
          b.dmg = 1.6;
          b.type = 'vulcan';
          b.r = 5;
          b.life = 1.8;
          b.pierce = false;
          b.hitIds = null;
          b.aoe = 0;
          b.burn = 0;
          b.pierceDef = 0;
          b.color = '#fbbf24';
          b.owner = 2;
        });
      }
    }
  }
}
