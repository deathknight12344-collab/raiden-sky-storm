import { spawnExplosion, type EnemyBullet, type GamePools } from '../entities/pools';
import { showBanner, type GameState } from '../game/gameState';
import { audioSys } from './audioSystem';
import { trackBountyCombo, trackBountyGraze } from './bountySystem';
import { saveSys } from './saveSystem';
import {
  getChipFeverDuration,
  getChipFeverInterval,
  getChipGrazeRadiusBonus,
  getChipGrazeRewardMul,
  getChipUltChargeMul,
  hasChipSynergy,
} from './tacticalChipSystem';

export function getComboMul(state: GameState): number {
  return (1 + Math.min(3.0, Math.floor(state.combo / 5) * 0.25)) * (state.feverTimer > 0 ? 1.5 : 1.0);
}

export function getAtkMul(state: GameState): number {
  return (1 + saveSys.getUpg('atk') * 0.06) * (state.selectedShip === 'seraph' ? 1.25 : 1.0);
}

export function getUltDmgMul(state: GameState): number {
  return (state.selectedShip === 'crimson' ? 1.2 : 1.0) * (1 + saveSys.getUpg('ult') * 0.05);
}

export function addScore(state: GameState, pts: number): void {
  state.score += Math.round(pts * getComboMul(state));
  saveSys.recordScore(state.score);
}

export function addUltCharge(
  state: GameState,
  amount: number,
  onUltChanged?: () => void
): void {
  const p = state.player;
  if (p.ultStocks >= p.maxUltStocks) {
    p.ultCharge = 0;
    return;
  }
  p.ultCharge +=
    amount *
    state.diff.ultGainMul *
    (1 + saveSys.getUpg('ult') * 0.08) *
    (state.selectedShip === 'violet' ? 1.4 : 1.0) *
    getChipUltChargeMul(state);
  while (p.ultCharge >= 100 && p.ultStocks < p.maxUltStocks) {
    p.ultCharge -= 100;
    p.ultStocks++;
    audioSys.powerup();
  }
  if (p.ultStocks >= p.maxUltStocks) {
    p.ultCharge = 0;
  }
  onUltChanged?.();
}

export function activateFeverOverdrive(
  state: GameState,
  extraDuration = 0,
  customBanner?: string
): void {
  const dur = getChipFeverDuration(state) + extraDuration;
  state.feverTimer = Math.max(state.feverTimer, dur);
  audioSys.powerup();
  audioSys.syncBgmIntensity(true, Boolean(state.boss && !state.boss.dying && state.boss.berserk));
  showBanner(
    state,
    customBanner ?? `🔥 FEVER OVERDRIVE！${Math.round(dur)}秒火力加速＋分數 1.5x！`
  );
}

export function registerComboKill(state: GameState): void {
  state.combo++;
  if (state.combo > state.stageMaxCombo) {
    state.stageMaxCombo = state.combo;
  }
  state.comboTimer = state.selectedShip === 'violet' ? 5.0 : 3.2;
  trackBountyCombo(state);

  const feverStep = getChipFeverInterval(state);
  if (state.combo > 0 && state.combo % feverStep === 0) {
    activateFeverOverdrive(state);
  }
}

export function updateGrazeFeverTimers(state: GameState, dt: number): void {
  if (state.grazeFlash > 0) state.grazeFlash -= dt;
  if (state.combo > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) state.combo = 0;
  }
  if (state.feverTimer > 0) {
    state.feverTimer -= dt;
  }
}

export function getGrazeRadius(bulletRadius: number, state?: GameState): number {
  return (
    bulletRadius +
    28 +
    saveSys.getUpg('spd') * 2 +
    saveSys.getUpg('graze_area') * 8 +
    (state ? getChipGrazeRadiusBonus(state) : 0)
  );
}

export function triggerBulletGraze(
  state: GameState,
  pools: GamePools,
  bullet: EnemyBullet,
  onUltChanged?: () => void
): void {
  const p = state.player;
  bullet.grazed = true;
  state.grazeCount++;
  state.stageGrazeCount++;
  state.grazeFlash = 0.16;
  const rewardMul = getChipGrazeRewardMul(state);
  const empSynergyMul = hasChipSynergy(state, 'aegis_emp') ? 1.25 : 1.0;
  addScore(state, Math.round(50 * rewardMul));
  addUltCharge(
    state,
    (state.selectedShip === 'valkyrie' ? 4.6 : 3.5) * rewardMul * empSynergyMul,
    onUltChanged
  );
  trackBountyGraze(state);
  spawnExplosion(pools, (p.x + bullet.x) / 2, (p.y + bullet.y) / 2, 3, '#7dd3fc', 120);
  audioSys.graze();
}

