import { BOUNTY_DEFS, BOUNTY_MAP } from '../config/bounties';
import { SHIPS } from '../config/ships';
import type {
  BountyId,
  BountySaveData,
  BountyStats,
  DifficultyKey,
  SaveData,
  ShipId,
  StageRank,
  UpgradeId,
} from '../game/types';

export const SAVE_STORAGE_KEY = 'raiden_sky_storm_save_v2';

const RANK_ORDER: Record<StageRank, number> = { SSS: 6, SS: 5, S: 4, A: 3, B: 2, C: 1 };

function createDefaultUpgrades(): Record<UpgradeId, number> {
  return {
    hp: 0,
    def: 0,
    atk: 0,
    spd: 0,
    ult: 0,
    phase_cd: 0,
    graze_area: 0,
    start_lv: 0,
    part_break: 0,
    coin_magnet: 0,
  };
}

function createDefaultBountyFlags(): Record<BountyId, boolean> {
  return {
    graze_50: false,
    no_damage_stage: false,
    combo_100: false,
    boss_rush_5: false,
    miniboss_3: false,
    chips_5: false,
    kills_500: false,
    boss_clear_5: false,
  };
}

function createDefaultBountyStats(): BountyStats {
  return {
    bestRunGraze: 0,
    noDamageStages: 0,
    bestCombo: 0,
    minibossKills: 0,
    maxChipsInRun: 0,
    totalKills: 0,
    bossesDefeated: 0,
  };
}

function createDefaultBounties(): BountySaveData {
  return {
    completed: createDefaultBountyFlags(),
    claimed: createDefaultBountyFlags(),
    stats: createDefaultBountyStats(),
  };
}

export class SaveSystem {
  readonly key = SAVE_STORAGE_KEY;
  data: SaveData = {
    highScore: 0,
    coins: 0,
    bossRushBest: 0,
    stageRanks: {},
    clearedDiffs: { easy: false, normal: false, hell: false },
    lockResetV14: true,
    upgrades: createDefaultUpgrades(),
    bounties: createDefaultBounties(),
    touchOffsetPx: 48,
    showHitboxCore: 1,
    endlessBestWave: 0,
    aceTitles: [],
    showFps: 0,
  };

  constructor() {
    this.load();
  }

  load(): void {
    try {
      const raw = localStorage.getItem(this.key);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SaveData> | null;
        if (parsed && typeof parsed === 'object') {
          this.data.highScore = Number.isFinite(Number(parsed.highScore))
            ? Number(parsed.highScore)
            : 0;
          this.data.coins = Number.isFinite(Number(parsed.coins)) ? Number(parsed.coins) : 0;
          this.data.bossRushBest = Number.isFinite(Number(parsed.bossRushBest))
            ? Number(parsed.bossRushBest)
            : 0;
          this.data.endlessBestWave = Number.isFinite(Number(parsed.endlessBestWave))
            ? Math.max(0, Math.floor(Number(parsed.endlessBestWave)))
            : 0;
          this.data.aceTitles = Array.isArray(parsed.aceTitles)
            ? parsed.aceTitles.filter((t): t is string => typeof t === 'string')
            : [];
          this.data.showFps = Number.isFinite(Number(parsed.showFps))
            ? Number(parsed.showFps) > 0
              ? 1
              : 0
            : 0;
          this.data.touchOffsetPx = Number.isFinite(parsed.touchOffsetPx)
            ? Math.max(0, Math.min(96, Number(parsed.touchOffsetPx)))
            : 48;
          this.data.showHitboxCore = Number.isFinite(parsed.showHitboxCore)
            ? Number(parsed.showHitboxCore) > 0
              ? 1
              : 0
            : 1;
          this.data.stageRanks = parsed.stageRanks || {};
          this.data.upgrades = Object.assign(createDefaultUpgrades(), parsed.upgrades || {});
          if (!parsed.lockResetV14) {
            this.data.clearedDiffs = { easy: false, normal: false, hell: false };
            this.data.lockResetV14 = true;
            this.save();
          } else {
            this.data.clearedDiffs = Object.assign(
              { easy: false, normal: false, hell: false },
              parsed.clearedDiffs || {}
            );
          }

          // Backward-compatible merge for Ace Challenges (bounties) without touching existing fields
          const parsedBounties = parsed.bounties as Partial<BountySaveData> | undefined;
          const defaults = createDefaultBounties();
          if (parsedBounties && typeof parsedBounties === 'object') {
            this.data.bounties = {
              completed: Object.assign(defaults.completed, parsedBounties.completed || {}),
              claimed: Object.assign(defaults.claimed, parsedBounties.claimed || {}),
              stats: Object.assign(defaults.stats, parsedBounties.stats || {}),
            };
          } else {
            this.data.bounties = defaults;
          }

          // Retroactively honor existing Boss Rush best record
          if (this.data.bossRushBest >= BOUNTY_MAP.boss_rush_5.target) {
            this.data.bounties.completed.boss_rush_5 = true;
          }
        }
      }
    } catch {
      // Ignore storage access or parse failures cleanly
    }
  }

  save(): void {
    try {
      localStorage.setItem(this.key, JSON.stringify(this.data));
    } catch {
      // Ignore storage write errors (e.g. private browsing quota)
    }
  }

  recordScore(score: number): void {
    if (score > this.data.highScore) {
      this.data.highScore = score;
      this.save();
    }
  }

  recordBossRushBest(streak: number): boolean {
    if (streak > this.data.bossRushBest) {
      this.data.bossRushBest = streak;
      if (streak >= BOUNTY_MAP.boss_rush_5.target) {
        this.data.bounties.completed.boss_rush_5 = true;
      }
      this.save();
      return true;
    }
    return false;
  }

  addCoins(amount: number): void {
    if (amount > 0) {
      this.data.coins += amount;
      this.save();
    }
  }

  recordRank(stageId: number, rank: StageRank): void {
    const cur = this.data.stageRanks[stageId];
    if (!cur || (RANK_ORDER[rank] || 0) > (RANK_ORDER[cur] || 0)) {
      this.data.stageRanks[stageId] = rank;
      this.save();
    }
  }

  markDiffCleared(diffKey: DifficultyKey): boolean {
    if (!this.data.clearedDiffs[diffKey]) {
      this.data.clearedDiffs[diffKey] = true;
      this.save();
      return true;
    }
    return false;
  }

  getUpg(id: UpgradeId): number {
    return this.data.upgrades[id] || 0;
  }

  isShipUnlocked(id: ShipId): boolean {
    const s = SHIPS[id];
    if (!s || !s.unlockDiff) return true;
    return !!(this.data.clearedDiffs && this.data.clearedDiffs[s.unlockDiff]);
  }

  getBountyCurrentValue(id: BountyId): number {
    const stats = this.data.bounties.stats;
    switch (id) {
      case 'graze_50':
        return stats.bestRunGraze;
      case 'no_damage_stage':
        return stats.noDamageStages;
      case 'combo_100':
        return stats.bestCombo;
      case 'boss_rush_5':
        return this.data.bossRushBest;
      case 'miniboss_3':
        return stats.minibossKills;
      case 'chips_5':
        return stats.maxChipsInRun;
      case 'kills_500':
        return stats.totalKills;
      case 'boss_clear_5':
        return stats.bossesDefeated;
    }
  }

  isBountyCompleted(id: BountyId): boolean {
    return (
      Boolean(this.data.bounties.completed[id]) ||
      this.getBountyCurrentValue(id) >= BOUNTY_MAP[id].target
    );
  }

  isBountyClaimed(id: BountyId): boolean {
    return Boolean(this.data.bounties.claimed[id]);
  }

  getUnclaimedBountyCount(): number {
    return BOUNTY_DEFS.filter((b) => this.isBountyCompleted(b.id) && !this.isBountyClaimed(b.id))
      .length;
  }

  claimBounty(id: BountyId): number {
    if (!this.isBountyCompleted(id) || this.isBountyClaimed(id)) return 0;
    const reward = BOUNTY_MAP[id].rewardCoins;
    this.data.bounties.completed[id] = true;
    this.data.bounties.claimed[id] = true;
    this.data.coins += reward;
    this.save();
    return reward;
  }

  claimAllBounties(): number {
    let total = 0;
    for (const def of BOUNTY_DEFS) {
      if (this.isBountyCompleted(def.id) && !this.isBountyClaimed(def.id)) {
        this.data.bounties.completed[def.id] = true;
        this.data.bounties.claimed[def.id] = true;
        total += def.rewardCoins;
      }
    }
    if (total > 0) {
      this.data.coins += total;
      this.save();
    }
    return total;
  }

  isTouchOffsetEnabled(): boolean {
    return (Number.isFinite(this.data.touchOffsetPx) ? Number(this.data.touchOffsetPx) : 48) > 0;
  }

  toggleTouchOffset(): boolean {
    this.data.touchOffsetPx = this.isTouchOffsetEnabled() ? 0 : 48;
    this.save();
    return this.isTouchOffsetEnabled();
  }

  isHitboxCoreEnabled(): boolean {
    return (Number.isFinite(this.data.showHitboxCore) ? Number(this.data.showHitboxCore) : 1) > 0;
  }

  toggleHitboxCore(): boolean {
    this.data.showHitboxCore = this.isHitboxCoreEnabled() ? 0 : 1;
    this.save();
    return this.isHitboxCoreEnabled();
  }

  recordEndlessBestWave(wave: number): boolean {
    const cur = this.data.endlessBestWave || 0;
    if (wave > cur) {
      this.data.endlessBestWave = Math.floor(wave);
      this.save();
      return true;
    }
    return false;
  }

  grantAceTitle(title: string): boolean {
    if (!this.data.aceTitles) this.data.aceTitles = [];
    if (!this.data.aceTitles.includes(title)) {
      this.data.aceTitles.push(title);
      this.save();
      return true;
    }
    return false;
  }

  isFpsEnabled(): boolean {
    return (Number.isFinite(this.data.showFps) ? Number(this.data.showFps) : 0) > 0;
  }

  toggleFps(): boolean {
    this.data.showFps = this.isFpsEnabled() ? 0 : 1;
    this.save();
    return this.isFpsEnabled();
  }
}

export const saveSys = new SaveSystem();

