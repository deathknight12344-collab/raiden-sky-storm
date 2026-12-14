import { SHIPS } from '../config/ships';
import type { DifficultyKey, SaveData, ShipId, StageRank, UpgradeId } from '../game/types';

export const SAVE_STORAGE_KEY = 'raiden_sky_storm_save_v2';

const RANK_ORDER: Record<StageRank, number> = { S: 4, A: 3, B: 2, C: 1 };

export class SaveSystem {
  readonly key = SAVE_STORAGE_KEY;
  data: SaveData = {
    highScore: 0,
    coins: 0,
    bossRushBest: 0,
    stageRanks: {},
    clearedDiffs: { easy: false, normal: false, hell: false },
    lockResetV14: true,
    upgrades: { hp: 0, def: 0, atk: 0, spd: 0, ult: 0 },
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
          this.data.highScore = Number(parsed.highScore) || 0;
          this.data.coins = Number(parsed.coins) || 0;
          this.data.bossRushBest = Number(parsed.bossRushBest) || 0;
          this.data.stageRanks = parsed.stageRanks || {};
          this.data.upgrades = Object.assign(
            { hp: 0, def: 0, atk: 0, spd: 0, ult: 0 },
            parsed.upgrades || {}
          );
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
}

export const saveSys = new SaveSystem();
