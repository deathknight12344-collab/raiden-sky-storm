import type { BountyDef, BountyId } from '../game/types';

export const BOUNTY_DEFS: BountyDef[] = [
  {
    id: 'graze_50',
    icon: '⚡',
    title: '彈幕舞者',
    category: 'daily',
    desc: '單局戰役累積擦彈達 50 次',
    target: 50,
    rewardCoins: 350,
    unit: '次',
  },
  {
    id: 'no_damage_stage',
    icon: '🛡',
    title: '完美飛行員',
    category: 'daily',
    desc: '無傷通過任一關卡（未損失護盾）',
    target: 1,
    rewardCoins: 500,
    unit: '關',
  },
  {
    id: 'combo_100',
    icon: '🔥',
    title: '百連擊王牌',
    category: 'daily',
    desc: '單局達成 100 連擊（COMBO ≥ 100）',
    target: 100,
    rewardCoins: 450,
    unit: '連擊',
  },
  {
    id: 'boss_rush_5',
    icon: '👑',
    title: '魔王剋星',
    category: 'career',
    desc: '通關「魔王連戰」達成 5 連勝',
    target: 5,
    rewardCoins: 800,
    unit: '連勝',
  },
  {
    id: 'miniboss_3',
    icon: '🎯',
    title: '精英獵人',
    category: 'daily',
    desc: '於限時 15 秒內累計擊破 3 艘懸賞精英戰艦',
    target: 3,
    rewardCoins: 600,
    unit: '艘',
  },
  {
    id: 'chips_5',
    icon: '🧩',
    title: '戰術構築大師',
    category: 'career',
    desc: '單局戰役累計裝備 5 張戰術強化晶片',
    target: 5,
    rewardCoins: 500,
    unit: '張',
  },
  {
    id: 'kills_500',
    icon: '💥',
    title: '蒼穹清道夫',
    category: 'career',
    desc: '生涯累計擊墜 500 架敵機',
    target: 500,
    rewardCoins: 400,
    unit: '架',
  },
  {
    id: 'boss_clear_5',
    icon: '🏆',
    title: '艦隊終結者',
    category: 'career',
    desc: '生涯累計擊破 5 隻關卡魔王',
    target: 5,
    rewardCoins: 700,
    unit: '隻',
  },
];

export const BOUNTY_MAP: Record<BountyId, BountyDef> = BOUNTY_DEFS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<BountyId, BountyDef>
);
