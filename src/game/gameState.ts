import { CANVAS_H, CANVAS_W, DIFFICULTY } from '../config/constants';
import { STAGES } from '../config/stages';
import type { LightningArc } from '../entities/pools';
import type {
  AceContractId,
  BossStyle,
  DifficultyConfig,
  DifficultyKey,
  GameMode,
  MiniBossArchetype,
  PrimaryWeaponId,
  SecondaryWeaponId,
  ShipId,
  StageConfig,
  TacticalChipId,
  UltId,
} from './types';

export interface PlayerState {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  bank: number;
  thrustBoost: number;
  hp: number;
  maxHp: number;
  invuln: number;
  primary: PrimaryWeaponId;
  weaponLv: number;
  secondary: SecondaryWeaponId;
  ultType: UltId;
  ultStocks: number;
  maxUltStocks: number;
  ultCharge: number;
  shootCd: number;
  subCd: number;
  orbitAngle: number;
  muzzleFlashTimer: number;
  muzzleFlashColor: string;
  reflectCd: number;
  reflectMaxCd: number;
  reflectTimer: number;
  reflectMaxTimer: number;
  reflectRadius: number;
  reflectFlash: number;
  reflectUltGranted: boolean;
  hitShakeTimer: number;
  hitFlashTimer: number;
}

export interface Player2State {
  active: boolean;
  alive: boolean;
  aiTakeover: boolean;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  bank: number;
  thrustBoost: number;
  hp: number;
  maxHp: number;
  invuln: number;
  shipId: ShipId;
  shootCd: number;
  subCd: number;
  hitShakeTimer: number;
  hitFlashTimer: number;
}

export interface PlayerAfterimage {
  x: number;
  y: number;
  bank: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface BossLightningArc {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface BossTurret {
  id: 0 | 1;
  label: '上方' | '下方';
  ox: number;
  oy: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  hitFlash: number;
  smokeCd: number;
}

export interface BossMirage {
  x: number;
  y: number;
  alpha: number;
  color: string;
}

export interface BossPortal {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface BossState {
  stageId: number;
  name: string;
  style: BossStyle;
  color: string;
  x: number;
  y: number;
  targetX: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  barsLeft: number;
  totalBars: number;
  armorDef: number;
  berserk: boolean;
  shield: number;
  maxShield: number;
  shieldCd: number;
  t: number;
  phase: 1 | 2 | 3;
  carIdx: number;
  altToggle: number;
  fanCd: number;
  turretCd: number;
  droneCd: number;
  spiralCd: number;
  spiralAngle: number;
  specialCd: number;
  specialPhase: number;
  laserState: 'idle' | 'charge' | 'fire';
  laserTimer: number;
  laserCd: number;
  hitFlash: number;
  stunTimer: number;
  breakGauge: number;
  breakMax: number;
  breakTimer: number;
  breakArcCd: number;
  dying: boolean;
  dieTimer: number;
  berserkSmokeCd: number;
  berserkArcCd: number;
  mirages: BossMirage[];
  portals: BossPortal[];
  turrets: [BossTurret, BossTurret];
  phaseShiftTriggered: boolean;
  phaseInvulnTimer: number;
  snipeBurstCd: number;
  pierceLaserCd: number;
  pierceLaserState: 'idle' | 'warn' | 'fire';
  pierceLaserTimer: number;
  pierceLaserY: number;
  enrageTimer: number;
  breakCount: number;
}

export interface MiniBossState {
  stageId: number;
  name: string;
  archetype: MiniBossArchetype;
  color: string;
  accent: string;
  x: number;
  y: number;
  targetX: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  timeLeft: number;
  maxTime: number;
  entered: boolean;
  retreating: boolean;
  t: number;
  fireCd: number;
  altFireCd: number;
  hitFlash: number;
  shieldFlash: number;
  stunTimer: number;
  shieldBroken: boolean;
}

export type ActiveUlt =
  | { type: 'nuke'; x: number; y: number; r: number; maxR: number; delay: number; exploded: boolean }
  | { type: 'beam'; timer: number; maxTimer: number; tickCd: number }
  | { type: 'emp'; timer: number; maxTimer: number; r: number; maxR: number };

export interface ScheduledEvent {
  t: number;
  fn: () => void;
}

export interface StarProp {
  x: number;
  y: number;
  r: number;
  speed: number;
  twinkle: number;
}

export interface StructureProp {
  x: number;
  w: number;
  h: number;
  topH: number;
  speed: number;
  neon: string;
  seed: number;
}

export interface CloudProp {
  layer: number;
  x: number;
  y: number;
  w: number;
  h: number;
  speed: number;
}

export interface EmberProp {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
}

export interface WindLineProp {
  x: number;
  y: number;
  len: number;
  speed: number;
}

export interface FgParticleProp {
  x: number;
  y: number;
  speed: number;
  vy: number;
  size: number;
  len: number;
  alpha: number;
  phase: number;
}

export interface BackgroundProps {
  stars: StarProp[];
  structures: StructureProp[];
  clouds: CloudProp[];
  embers: EmberProp[];
  windLines: WindLineProp[];
  fgParticles: FgParticleProp[];
}

export interface GameState {
  running: boolean;
  paused: boolean;
  mode: GameMode;
  bossRushStreak: number;
  selectedShip: ShipId;
  selectedStartUlt: UltId;
  selectedStartStage: number;
  diffKey: DifficultyKey;
  diff: DifficultyConfig;
  stageIdx: number;
  time: number;
  stageElapsed: number;
  score: number;
  stageScoreStart: number;
  wave: number;
  waveTimer: number;
  waveSubTimer: number;
  midEventDone: boolean;
  hazardCd: number;
  skyPhase: number;
  lightningAlpha: number;
  shake: number;
  cameraZoomKick: number;
  hitStopTimer: number;
  chromaticFlashTimer: number;
  chromaticColor: string;
  radialFlashTimer: number;
  radialFlashMax: number;
  radialFlashX: number;
  radialFlashY: number;
  radialFlashColor: string;
  warningTimer: number;
  bannerMsg: string;
  bannerTimer: number;
  combo: number;
  comboTimer: number;
  grazeCount: number;
  stageGrazeCount: number;
  stageTookDamage: boolean;
  grazeFlash: number;
  feverTimer: number;
  floatCd: number;
  enemyUid: number;
  afterimageCd: number;
  afterimages: PlayerAfterimage[];
  bossArcs: BossLightningArc[];
  scheduledEvents: ScheduledEvent[];
  lightningArcs: LightningArc[];
  ultActive: ActiveUlt | null;
  boss: BossState | null;
  miniBoss: MiniBossState | null;
  miniBossSpawned: boolean;
  dynamicEvent25Done: boolean;
  dynamicEvent75Done: boolean;
  dynamicEventLastType: 'golden_transport' | 'ace_squad' | null;
  eventBannerTitle: string;
  eventBannerSub: string;
  eventBannerColor: string;
  eventBannerTimer: number;
  aceSquadActive: boolean;
  aceSquadRemaining: number;
  aceSquadTotal: number;
  aceSquadKills: number;
  tacticalChips: Partial<Record<TacticalChipId, number>>;
  tacticalKillCounter: number;
  droneShootCd: number;
  pendingChipChoices: TacticalChipId[];
  coopActive: boolean;
  coopTrack: 'none' | 'local' | 'peerjs' | 'webrtc';
  coopRole: 'solo' | 'host' | 'client';
  bipolarFocusTimer: number;
  bipolarP1HitAt: number;
  bipolarP2HitAt: number;
  bipolarBurstTimer: number;
  activeContracts: AceContractId[];
  endlessWave: number;
  endlessKillsInWave: number;
  stageMaxCombo: number;
  stagePartsDestroyed: number;
  stagePartBonusMul: number;
  p1StageDamage: number;
  p2StageDamage: number;
  slowMoTimer: number;
  slowMoScale: number;
  anomaly35Done: boolean;
  anomaly65Done: boolean;
  maxOverdriveTimer: number;
  chipPicksRemaining: number;
  fpsCurrent: number;
  lowFpsDuration: number;
  highFpsDuration: number;
  lodReduced: boolean;
  bossBerserkWaveTimer: number;
  bossBerserkWaveX: number;
  bossBerserkWaveY: number;
  player: PlayerState;
  player2: Player2State;
}

export function createBackgroundProps(): BackgroundProps {
  const neonPalette = ['#e879f9', '#38bdf8', '#f43f5e', '#facc15'];
  return {
    stars: Array.from({ length: 65 }, () => ({
      x: Math.random() * CANVAS_W,
      y: Math.random() * CANVAS_H,
      r: 0.7 + Math.random() * 1.8,
      speed: 12 + Math.random() * 32,
      twinkle: Math.random() * Math.PI * 2,
    })),
    structures: Array.from({ length: 12 }, (_, i) => ({
      x: i * 115,
      w: 68 + Math.random() * 65,
      h: 90 + Math.random() * 160,
      topH: 48 + Math.random() * 68,
      speed: 42,
      neon: neonPalette[i % 4],
      seed: i * 1.7,
    })),
    clouds: Array.from({ length: 22 }, (_, i) => {
      const layer = i % 3;
      return {
        layer,
        x: Math.random() * (CANVAS_W + 200),
        y:
          layer === 0
            ? 55 + Math.random() * 220
            : layer === 1
              ? 180 + Math.random() * 250
              : 340 + Math.random() * 180,
        w: (layer === 0 ? 110 : layer === 1 ? 160 : 220) + Math.random() * 110,
        h: (layer === 0 ? 28 : layer === 1 ? 42 : 58) + Math.random() * 22,
        speed: layer === 0 ? 35 : layer === 1 ? 75 : 145,
      };
    }),
    embers: Array.from({ length: 32 }, () => ({
      x: Math.random() * CANVAS_W,
      y: Math.random() * CANVAS_H,
      r: 1.5 + Math.random() * 3,
      vx: -40 - Math.random() * 60,
      vy: -30 - Math.random() * 55,
    })),
    windLines: Array.from({ length: 16 }, () => ({
      x: Math.random() * CANVAS_W,
      y: Math.random() * CANVAS_H,
      len: 45 + Math.random() * 95,
      speed: 420 + Math.random() * 260,
    })),
    fgParticles: Array.from({ length: 28 }, () => ({
      x: Math.random() * CANVAS_W,
      y: Math.random() * CANVAS_H,
      speed: 480 + Math.random() * 380,
      vy: (Math.random() - 0.5) * 45,
      size: 1.5 + Math.random() * 3.5,
      len: 28 + Math.random() * 88,
      alpha: 0.16 + Math.random() * 0.28,
      phase: Math.random() * Math.PI * 2,
    })),
  };
}

export function createInitialGameState(): GameState {
  return {
    running: false,
    paused: false,
    mode: 'campaign',
    bossRushStreak: 0,
    selectedShip: 'valkyrie',
    selectedStartUlt: 'nuke',
    selectedStartStage: 1,
    diffKey: 'normal',
    diff: DIFFICULTY.normal,
    stageIdx: 0,
    time: 0,
    stageElapsed: 0,
    score: 0,
    stageScoreStart: 0,
    wave: 1,
    waveTimer: 0,
    waveSubTimer: 0,
    midEventDone: false,
    hazardCd: 3.0,
    skyPhase: 0,
    lightningAlpha: 0,
    shake: 0,
    cameraZoomKick: 0,
    hitStopTimer: 0,
    chromaticFlashTimer: 0,
    chromaticColor: '#ef4444',
    radialFlashTimer: 0,
    radialFlashMax: 0.35,
    radialFlashX: CANVAS_W * 0.5,
    radialFlashY: CANVAS_H * 0.5,
    radialFlashColor: '#fde047',
    warningTimer: 0,
    bannerMsg: '',
    bannerTimer: 0,
    combo: 0,
    comboTimer: 0,
    grazeCount: 0,
    stageGrazeCount: 0,
    stageTookDamage: false,
    grazeFlash: 0,
    feverTimer: 0,
    floatCd: 0,
    enemyUid: 1,
    afterimageCd: 0,
    afterimages: [],
    bossArcs: [],
    scheduledEvents: [],
    lightningArcs: [],
    ultActive: null,
    boss: null,
    miniBoss: null,
    miniBossSpawned: false,
    dynamicEvent25Done: false,
    dynamicEvent75Done: false,
    dynamicEventLastType: null,
    eventBannerTitle: '',
    eventBannerSub: '',
    eventBannerColor: '#fbbf24',
    eventBannerTimer: 0,
    aceSquadActive: false,
    aceSquadRemaining: 0,
    aceSquadTotal: 0,
    aceSquadKills: 0,
    tacticalChips: {},
    tacticalKillCounter: 0,
    droneShootCd: 0.4,
    pendingChipChoices: [],
    coopActive: false,
    coopTrack: 'none',
    coopRole: 'solo',
    bipolarFocusTimer: 0,
    bipolarP1HitAt: -10,
    bipolarP2HitAt: -10,
    bipolarBurstTimer: 0,
    activeContracts: [],
    endlessWave: 1,
    endlessKillsInWave: 0,
    stageMaxCombo: 0,
    stagePartsDestroyed: 0,
    stagePartBonusMul: 1.0,
    p1StageDamage: 0,
    p2StageDamage: 0,
    slowMoTimer: 0,
    slowMoScale: 1.0,
    anomaly35Done: false,
    anomaly65Done: false,
    maxOverdriveTimer: 0,
    chipPicksRemaining: 1,
    fpsCurrent: 60,
    lowFpsDuration: 0,
    highFpsDuration: 0,
    lodReduced: false,
    bossBerserkWaveTimer: 0,
    bossBerserkWaveX: CANVAS_W * 0.72,
    bossBerserkWaveY: CANVAS_H * 0.5,
    player: {
      x: 140,
      y: CANVAS_H / 2,
      prevX: 140,
      prevY: CANVAS_H / 2,
      bank: 0,
      thrustBoost: 0,
      hp: 4,
      maxHp: 4,
      invuln: 0,
      primary: 'vulcan',
      weaponLv: 1,
      secondary: 'homing',
      ultType: 'nuke',
      ultStocks: 1,
      maxUltStocks: 3,
      ultCharge: 0,
      shootCd: 0,
      subCd: 0,
      orbitAngle: 0,
      muzzleFlashTimer: 0,
      muzzleFlashColor: '#38bdf8',
      reflectCd: 0,
      reflectMaxCd: 5.0,
      reflectTimer: 0,
      reflectMaxTimer: 0.6,
      reflectRadius: 130,
      reflectFlash: 0,
      reflectUltGranted: false,
      hitShakeTimer: 0,
      hitFlashTimer: 0,
    },
    player2: {
      active: false,
      alive: false,
      aiTakeover: false,
      x: 140,
      y: CANVAS_H / 2 + 88,
      prevX: 140,
      prevY: CANVAS_H / 2 + 88,
      bank: 0,
      thrustBoost: 0,
      hp: 4,
      maxHp: 4,
      invuln: 0,
      shipId: 'crimson',
      shootCd: 0,
      subCd: 0,
      hitShakeTimer: 0,
      hitFlashTimer: 0,
    },
  };
}

export function currentStage(state: GameState): StageConfig {
  return STAGES[state.stageIdx] || STAGES[0];
}

export function showBanner(state: GameState, text: string): void {
  state.bannerMsg = text;
  state.bannerTimer = 2.0;
}

export function showEventBanner(
  state: GameState,
  title: string,
  sub: string,
  color = '#fbbf24',
  duration = 3.2
): void {
  state.eventBannerTitle = title;
  state.eventBannerSub = sub;
  state.eventBannerColor = color;
  state.eventBannerTimer = duration;
}

export function scheduleEvent(state: GameState, delay: number, fn: () => void): void {
  state.scheduledEvents.push({ t: delay, fn });
}

/**
 * Triggers a synchronized arcade impact burst:
 * full-screen radial flash + chromatic split + hit-stop freeze + high-tension camera shake & zoom kick.
 */
export function triggerRadialImpactFlash(
  state: GameState,
  x: number,
  y: number,
  color: string,
  duration = 0.36,
  shake = 22,
  hitStop = 0.085,
  zoomKick = 0.032
): void {
  state.radialFlashX = x;
  state.radialFlashY = y;
  state.radialFlashColor = color;
  state.radialFlashMax = Math.max(0.08, duration);
  state.radialFlashTimer = Math.max(state.radialFlashTimer, duration);
  state.chromaticColor = color;
  state.chromaticFlashTimer = Math.max(state.chromaticFlashTimer, duration);
  state.shake = Math.max(state.shake, shake);
  state.hitStopTimer = Math.max(state.hitStopTimer, hitStop);
  state.cameraZoomKick = Math.max(state.cameraZoomKick, zoomKick);
}
