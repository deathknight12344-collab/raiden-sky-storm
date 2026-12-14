import type {
  PrimaryWeaponConfig,
  PrimaryWeaponId,
  SecondaryWeaponConfig,
  SecondaryWeaponId,
  UltId,
  UltimateConfig,
} from '../game/types';

export const PRIMARY_WEAPONS: Record<PrimaryWeaponId, PrimaryWeaponConfig> = {
  vulcan: { id: 'vulcan', name: '火神散彈', short: '紅・散彈', color: '#ef4444' },
  laser: { id: 'laser', name: '電漿雷射', short: '藍・雷射', color: '#38bdf8' },
  lightning: { id: 'lightning', name: '脈衝電弧', short: '紫・電弧', color: '#c084fc' },
  wave: { id: 'wave', name: '重裝波動砲', short: '綠・波動', color: '#4ade80' },
  magma: { id: 'magma', name: '爆裂火球', short: '橘・火球', color: '#fb923c' },
};

export const PRIMARY_ORDER: PrimaryWeaponId[] = ['vulcan', 'laser', 'lightning', 'wave', 'magma'];

export const SECONDARY_WEAPONS: Record<SecondaryWeaponId, SecondaryWeaponConfig> = {
  homing: { id: 'homing', name: '追蹤飛彈', short: '追蹤彈', color: '#38bdf8' },
  nuke_missile: { id: 'nuke_missile', name: '核能重彈', short: '核重彈', color: '#fbbf24' },
  orbit: { id: 'orbit', name: '護衛浮游砲', short: '浮游砲(擋彈)', color: '#4ade80' },
  diagonal: { id: 'diagonal', name: '上下斜射砲', short: '斜射砲', color: '#c084fc' },
  rear: { id: 'rear', name: '後方尾砲', short: '後方尾砲', color: '#f472b6' },
};

export const SECONDARY_ORDER: SecondaryWeaponId[] = [
  'homing',
  'nuke_missile',
  'orbit',
  'diagonal',
  'rear',
];

export const ULTIMATES: Record<UltId, UltimateConfig> = {
  nuke: { id: 'nuke', name: '軌道核爆', color: '#f59e0b' },
  beam: { id: 'beam', name: '極光殲滅砲', color: '#38bdf8' },
  emp: { id: 'emp', name: '時空電磁風暴', color: '#c084fc' },
};

export const ULT_ORDER: UltId[] = ['nuke', 'beam', 'emp'];
