export type DifficultyKey = 'easy' | 'normal' | 'hell';

export type PrimaryWeaponId = 'vulcan' | 'laser' | 'lightning' | 'wave' | 'magma';
export type SecondaryWeaponId = 'homing' | 'nuke_missile' | 'orbit' | 'diagonal' | 'rear';
export type UltId = 'nuke' | 'beam' | 'emp';
export type ShipId = 'valkyrie' | 'crimson' | 'emerald' | 'violet' | 'seraph';
export type UpgradeId =
  | 'hp'
  | 'def'
  | 'atk'
  | 'spd'
  | 'ult'
  | 'phase_cd'
  | 'graze_area'
  | 'start_lv'
  | 'part_break'
  | 'coin_magnet';
export type StageRank = 'SSS' | 'SS' | 'S' | 'A' | 'B' | 'C';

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

export type GameMode = 'campaign' | 'boss_rush' | 'endless';

export type AceContractId = 'fast_bullets' | 'no_shield' | 'double_elite';

export interface AceContractDef {
  id: AceContractId;
  name: string;
  icon: string;
  penalty: string;
  reward: string;
}

export type ChipElement = 'electro' | 'flame' | 'rail' | 'shield';

export interface ChipSynergyDef {
  id: string;
  name: string;
  icon: string;
  elements: [ChipElement, ChipElement];
  color: string;
  desc: string;
}

export type TacticalChipId =
  | 'crit_core'
  | 'chain_lightning'
  | 'vampiric_field'
  | 'drone_squad'
  | 'overclock_reactor'
  | 'rapid_autoloader'
  | 'armor_piercer'
  | 'aegis_plating'
  | 'fever_catalyst'
  | 'graze_magnet'
  | 'bounty_hunter'
  | 'berserk_nova';

export type ChipRarity = 'rare' | 'epic' | 'legendary';

export interface TacticalChipDef {
  id: TacticalChipId;
  name: string;
  icon: string;
  rarity: ChipRarity;
  element: ChipElement;
  color: string;
  maxStacks: number;
  summary: string;
  stackNote: string;
}

export type MiniBossArchetype =
  | 'heavy_cruiser'
  | 'twin_laser'
  | 'aegis_carrier'
  | 'plasma_destroyer';

export type BountyId =
  | 'graze_50'
  | 'no_damage_stage'
  | 'combo_100'
  | 'boss_rush_5'
  | 'miniboss_3'
  | 'chips_5'
  | 'kills_500'
  | 'boss_clear_5';

export interface BountyStats {
  bestRunGraze: number;
  noDamageStages: number;
  bestCombo: number;
  minibossKills: number;
  maxChipsInRun: number;
  totalKills: number;
  bossesDefeated: number;
}

export interface BountySaveData {
  completed: Record<BountyId, boolean>;
  claimed: Record<BountyId, boolean>;
  stats: BountyStats;
}

export interface BountyDef {
  id: BountyId;
  icon: string;
  title: string;
  category: 'daily' | 'career';
  desc: string;
  target: number;
  rewardCoins: number;
  unit: string;
}

export interface SaveData {
  highScore: number;
  coins: number;
  bossRushBest: number;
  stageRanks: Record<number, StageRank>;
  clearedDiffs: Record<DifficultyKey, boolean>;
  lockResetV14: boolean;
  upgrades: Record<UpgradeId, number>;
  bounties: BountySaveData;
  touchOffsetPx?: number;
  showHitboxCore?: number;
  endlessBestWave?: number;
  aceTitles?: string[];
  showFps?: number;
}

