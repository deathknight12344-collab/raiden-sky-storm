import { BOUNTY_MAP } from '../config/bounties';
import { showBanner, type GameState } from '../game/gameState';
import type { BountyId } from '../game/types';
import { audioSys } from './audioSystem';
import { saveSys } from './saveSystem';

function completeBountyIfReached(
  state: GameState | null,
  id: BountyId,
  currentVal: number
): boolean {
  const def = BOUNTY_MAP[id];
  if (saveSys.data.bounties.completed[id]) return false;
  if (currentVal >= def.target) {
    saveSys.data.bounties.completed[id] = true;
    saveSys.save();
    if (state) {
      audioSys.powerup();
      showBanner(state, `🏆 懸賞達成！【${def.title}】可至主選單領取 +${def.rewardCoins} 🪙！`);
    }
    return true;
  }
  return false;
}

export function trackBountyGraze(state: GameState): void {
  const stats = saveSys.data.bounties.stats;
  if (state.grazeCount > stats.bestRunGraze) {
    stats.bestRunGraze = state.grazeCount;
    if (!completeBountyIfReached(state, 'graze_50', stats.bestRunGraze)) {
      if (state.grazeCount % 5 === 0) saveSys.save();
    }
  }
}

export function trackBountyCombo(state: GameState): void {
  const stats = saveSys.data.bounties.stats;
  if (state.combo > stats.bestCombo) {
    stats.bestCombo = state.combo;
    if (!completeBountyIfReached(state, 'combo_100', stats.bestCombo)) {
      if (state.combo % 10 === 0) saveSys.save();
    }
  }
}

export function trackBountyEnemyKill(state: GameState): void {
  const stats = saveSys.data.bounties.stats;
  stats.totalKills += 1;
  if (!completeBountyIfReached(state, 'kills_500', stats.totalKills)) {
    if (stats.totalKills % 10 === 0) saveSys.save();
  }
}

export function trackBountyMiniBossKill(state: GameState): void {
  const stats = saveSys.data.bounties.stats;
  stats.minibossKills += 1;
  if (!completeBountyIfReached(state, 'miniboss_3', stats.minibossKills)) {
    saveSys.save();
  }
}

export function trackBountyChipCount(state: GameState, totalChips: number): void {
  const stats = saveSys.data.bounties.stats;
  if (totalChips > stats.maxChipsInRun) {
    stats.maxChipsInRun = totalChips;
    if (!completeBountyIfReached(state, 'chips_5', stats.maxChipsInRun)) {
      saveSys.save();
    }
  }
}

export function trackBountyStageClear(
  state: GameState,
  tookDamage: boolean,
  bossRushStreak: number
): void {
  const stats = saveSys.data.bounties.stats;
  stats.bossesDefeated += 1;
  completeBountyIfReached(state, 'boss_clear_5', stats.bossesDefeated);

  if (!tookDamage) {
    stats.noDamageStages += 1;
    completeBountyIfReached(state, 'no_damage_stage', stats.noDamageStages);
  }

  if (bossRushStreak > 0) {
    completeBountyIfReached(state, 'boss_rush_5', Math.max(saveSys.data.bossRushBest, bossRushStreak));
  }

  // Persist latest run peak graze & combo on stage end as well
  if (state.grazeCount > stats.bestRunGraze) {
    stats.bestRunGraze = state.grazeCount;
    completeBountyIfReached(state, 'graze_50', stats.bestRunGraze);
  }
  if (state.combo > stats.bestCombo) {
    stats.bestCombo = state.combo;
    completeBountyIfReached(state, 'combo_100', stats.bestCombo);
  }
  saveSys.save();
}
