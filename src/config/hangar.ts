import type { UpgradeDef } from '../game/types';

export const UPGRADE_DEFS: UpgradeDef[] = [
  {
    id: 'hp',
    name: '裝甲強化 (血量)',
    maxLv: 10,
    desc: (lv) => `護盾上限 +${Math.floor(lv / 2)} (每2級+1格，Lv.10共+5格)`,
  },
  {
    id: 'def',
    name: '力場防禦 (格擋)',
    maxLv: 10,
    desc: (lv) => `受傷格擋率 ${lv * 3}% ｜ 無敵時間 +${(lv * 0.1).toFixed(1)}s`,
  },
  {
    id: 'atk',
    name: '武器出力 (攻擊)',
    maxLv: 10,
    desc: (lv) => `主武/次武全傷害 +${lv * 6}%`,
  },
  {
    id: 'spd',
    name: '推進引擎 (速度)',
    maxLv: 10,
    desc: (lv) => `移動速度 +${lv * 4}% ｜ 擦彈判定範圍 +${lv * 2}px`,
  },
  {
    id: 'ult',
    name: '反應爐心 (充能)',
    maxLv: 10,
    desc: (lv) => `大絕充能 +${lv * 8}% ｜ 大絕傷害 +${lv * 5}%`,
  },
];

// 10段階梯式費用，避免過快改滿
export const UPGRADE_COSTS: readonly number[] = [
  180, 400, 750, 1300, 2100, 3300, 5000, 7500, 11000, 16000,
];
