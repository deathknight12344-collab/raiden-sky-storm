export type DifficultyKey = 'easy' | 'normal' | 'hell';

export type PrimaryWeaponId = 'vulcan' | 'laser' | 'lightning' | 'wave' | 'magma';
export type SecondaryWeaponId = 'homing' | 'nuke_missile' | 'orbit' | 'diagonal' | 'rear';
export type UltId = 'nuke' | 'beam' | 'emp';
export type ShipId = 'valkyrie' | 'crimson' | 'emerald' | 'violet' | 'seraph';
export type UpgradeId = 'hp' | 'def' | 'atk' | 'spd' | 'ult';
export type StageRank = 'S' | 'A' | 'B' | 'C';

export type StageTheme =
  | 'clouds'
  | 'canyon'
  | 'cyber'
  | 'ocean'
  | 'lava'
  | 'orbital'
  | 'space'
  | 'hive'
  | 'glacier'
  | 'rift'
  | 'solar'
  | 'abyss_throne'
  | 'junkyard'
  | 'matrix'
  | 'toxic'
  | 'blackhole'
  | 'crimson_nebula'
  | 'clockwork'
  | 'void_edge'
  | 'genesis';

export type StageHazardType =
  | 'none'
  | 'turrets'
  | 'rear_ambush'
  | 'sea_mines'
  | 'lava_geyser'
  | 'debris'
  | 'fleet_cross'
  | 'hive_spores'
  | 'ice_spikes'
  | 'warp_ambush'
  | 'solar_flare'
  | 'divine_pillar'
  | 'arc_storm'
  | 'data_grid'
  | 'acid_rain'
  | 'gravity_well'
  | 'supernova_wave'
  | 'gear_blades'
  | 'void_beam'
  | 'genesis_judgment';

export type BossStyle =
  | 'carrier'
  | 'mech'
  | 'stealth'
  | 'kraken'
  | 'twins'
  | 'train'
  | 'flagship'
  | 'omega'
  | 'frost_dragon'
  | 'dimension'
  | 'solar_god'
  | 'god_omega'
  | 'scrap_titan'
  | 'quantum_core'
  | 'hydra_mech'
  | 'blackhole_lord'
  | 'valkyrie_boss'
  | 'clock_titan'
  | 'void_twins'
  | 'genesis_emperor';

export interface DifficultyConfig {
  name: string;
  maxHp: number;
  bulletSpeedMul: number;
  fireRateMul: number;
  ultGainMul: number;
  bossHpMul: number;
  extraBullets: number;
}

export type RGBTuple = [number, number, number];

export interface StagePalette {
  top: RGBTuple;
  mid: RGBTuple;
  bot: RGBTuple;
  accent: string;
}

export interface StageEnemyStyle {
  body: string;
  dark: string;
  trim: string;
  core: string;
}

export interface StageBossConfig {
  name: string;
  style: BossStyle;
  hp: number;
  color: string;
}

export interface StageConfig {
  id: number;
  name: string;
  duration: number;
  theme: StageTheme;
  hazard: StageHazardType;
  palette: StagePalette;
  enemyStyle: StageEnemyStyle;
  boss: StageBossConfig;
}

export interface PrimaryWeaponConfig {
  id: PrimaryWeaponId;
  name: string;
  short: string;
  color: string;
}

export interface SecondaryWeaponConfig {
  id: SecondaryWeaponId;
  name: string;
  short: string;
  color: string;
}

export interface UltimateConfig {
  id: UltId;
  name: string;
  color: string;
}

export interface ShipConfig {
  id: ShipId;
  name: string;
  cls: string;
  unlockDiff: DifficultyKey | null;
  primary: PrimaryWeaponId;
  secondary: SecondaryWeaponId;
  desc: string;
  lockMsg?: string;
}

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  maxLv: number;
  desc: (lv: number) => string;
}

export type GameMode = 'campaign' | 'boss_rush';

export interface SaveData {
  highScore: number;
  coins: number;
  bossRushBest: number;
  stageRanks: Record<number, StageRank>;
  clearedDiffs: Record<DifficultyKey, boolean>;
  lockResetV14: boolean;
  upgrades: Record<UpgradeId, number>;
}
