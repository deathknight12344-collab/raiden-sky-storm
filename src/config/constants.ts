import type { DifficultyConfig, DifficultyKey } from '../game/types';

export const CANVAS_W = 960;
export const CANVAS_H = 540;

export const DIFFICULTY: Record<DifficultyKey, DifficultyConfig> = {
  easy: {
    name: '簡單',
    maxHp: 6,
    bulletSpeedMul: 0.72,
    fireRateMul: 0.78,
    ultGainMul: 1.35,
    bossHpMul: 0.75,
    extraBullets: 0,
  },
  normal: {
    name: '普通',
    maxHp: 5,
    bulletSpeedMul: 0.95,
    fireRateMul: 0.96,
    ultGainMul: 1.05,
    bossHpMul: 0.98,
    extraBullets: 0,
  },
  hell: {
    name: '地獄',
    maxHp: 3,
    bulletSpeedMul: 1.32,
    fireRateMul: 1.35,
    ultGainMul: 0.82,
    bossHpMul: 1.45,
    extraBullets: 2,
  },
};
