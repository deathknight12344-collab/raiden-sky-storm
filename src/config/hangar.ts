import type { AceContractDef, UpgradeDef } from '../game/types';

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
  {
    id: 'phase_cd',
    name: '相位減 CD',
    maxLv: 5,
    desc: (lv) => `相位反射冷卻 -${lv * 10}%（滿級 -50%）`,
  },
  {
    id: 'graze_area',
    name: '擦彈擴大',
    maxLv: 5,
    desc: (lv) => `擦彈半徑 +${lv * 8}px ｜ Just Graze 判定 +${lv * 2}px`,
  },
  {
    id: 'start_lv',
    name: '開場主武 Lv.+1',
    maxLv: 3,
    desc: (lv) => `開場主武器等級 Lv.${1 + lv}（最高 Lv.4 開場）`,
  },
  {
    id: 'part_break',
    name: '副砲破防增傷',
    maxLv: 5,
    desc: (lv) => `對魔王副砲塔與護盾傷害 +${lv * 15}%`,
  },
  {
    id: 'coin_magnet',
    name: '金幣磁鐵加成',
    maxLv: 5,
    desc: (lv) => `金幣磁吸範圍 +${lv * 25}% ｜ 金幣收益 +${lv * 8}%`,
  },
];

// 10段階梯式費用，避免過快改滿
export const UPGRADE_COSTS: readonly number[] = [
  180, 400, 750, 1300, 2100, 3300, 5000, 7500, 11000, 16000,
];

export const ACE_CONTRACTS: readonly AceContractDef[] = [
  {
    id: 'fast_bullets',
    name: '狂風彈雨',
    icon: '💨',
    penalty: '敵彈加速 +20%',
    reward: '金幣收益 +40%',
  },
  {
    id: 'no_shield',
    name: '鐵血禁盾',
    icon: '⚠',
    penalty: '禁用護盾 (1 HP)',
    reward: '結算積分 ×1.5',
  },
  {
    id: 'double_elite',
    name: '雙倍精英',
    icon: '☠',
    penalty: '雙倍精英艦威脅',
    reward: '雙倍晶片 (連選 2 張)',
  },
];
