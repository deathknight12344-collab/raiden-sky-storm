import type { StageConfig } from '../game/types';

export const STAGES: StageConfig[] = [
  {
    id: 1, name: '雲海前線', duration: 50, theme: 'clouds', hazard: 'none',
    palette: { top: [7, 22, 56], mid: [20, 62, 120], bot: [56, 128, 188], accent: '#38bdf8' },
    enemyStyle: { body: '#64748b', dark: '#334155', trim: '#94a3b8', core: '#ff2e63' },
    boss: { name: '無畏級天空母艦「暴風之眼・改」', style: 'carrier', hp: 760, color: '#38bdf8' },
  },
  {
    id: 2, name: '峽谷基地', duration: 50, theme: 'canyon', hazard: 'turrets',
    palette: { top: [46, 16, 10], mid: [136, 48, 20], bot: [214, 104, 38], accent: '#fb923c' },
    enemyStyle: { body: '#92400e', dark: '#451a03', trim: '#fbbf24', core: '#ef4444' },
    boss: { name: '雙足裝甲砲台「鐵壁巨神」', style: 'mech', hp: 920, color: '#fb923c' },
  },
  {
    id: 3, name: '霓虹都會', duration: 52, theme: 'cyber', hazard: 'rear_ambush',
    palette: { top: [8, 4, 24], mid: [28, 10, 64], bot: [72, 14, 98], accent: '#e879f9' },
    enemyStyle: { body: '#1e1b4b', dark: '#09081c', trim: '#e879f9', core: '#22d3ee' },
    boss: { name: '變形隱形戰機「幻影死神」', style: 'stealth', hp: 1050, color: '#e879f9' },
  },
  {
    id: 4, name: '深海平台', duration: 52, theme: 'ocean', hazard: 'sea_mines',
    palette: { top: [3, 22, 38], mid: [6, 68, 94], bot: [14, 126, 148], accent: '#2dd4bf' },
    enemyStyle: { body: '#0f766e', dark: '#115e59', trim: '#5eead4', core: '#fb7185' },
    boss: { name: '機械巨型章魚「深淵海怪」', style: 'kraken', hp: 1180, color: '#2dd4bf' },
  },
  {
    id: 5, name: '熔岩工廠', duration: 54, theme: 'lava', hazard: 'lava_geyser',
    palette: { top: [22, 5, 5], mid: [82, 16, 10], bot: [192, 52, 14], accent: '#f97316' },
    enemyStyle: { body: '#3f1d1d', dark: '#1c0a0a', trim: '#f97316', core: '#fde047' },
    boss: { name: '雙核熔爐戰車「炎獄雙子」', style: 'twins', hp: 1320, color: '#ef4444' },
  },
  {
    id: 6, name: '軌道電梯', duration: 54, theme: 'orbital', hazard: 'debris',
    palette: { top: [3, 8, 22], mid: [14, 34, 74], bot: [42, 84, 148], accent: '#60a5fa' },
    enemyStyle: { body: '#e2e8f0', dark: '#475569', trim: '#3b82f6', core: '#f43f5e' },
    boss: { name: '軌道列車砲「星環守衛」', style: 'train', hp: 1460, color: '#60a5fa' },
  },
  {
    id: 7, name: '宇宙艦隊', duration: 56, theme: 'space', hazard: 'fleet_cross',
    palette: { top: [2, 3, 12], mid: [14, 10, 44], bot: [30, 14, 68], accent: '#818cf8' },
    enemyStyle: { body: '#312e81', dark: '#1e1b4b', trim: '#a5b4fc', core: '#f43f5e' },
    boss: { name: '無畏級旗艦「蒼穹霸主」', style: 'flagship', hp: 1620, color: '#a78bfa' },
  },
  {
    id: 8, name: '異星母巢', duration: 56, theme: 'hive', hazard: 'hive_spores',
    palette: { top: [14, 4, 24], mid: [46, 12, 62], bot: [20, 66, 44], accent: '#4ade80' },
    enemyStyle: { body: '#581c87', dark: '#2e1065', trim: '#4ade80', core: '#bef264' },
    boss: { name: '母巢主宰「虛空核心・歐米茄」', style: 'omega', hp: 1750, color: '#4ade80' },
  },
  {
    id: 9, name: '極地冰原', duration: 56, theme: 'glacier', hazard: 'ice_spikes',
    palette: { top: [6, 24, 48], mid: [18, 68, 112], bot: [125, 211, 252], accent: '#7dd3fc' },
    enemyStyle: { body: '#bae6fd', dark: '#0369a1', trim: '#e0f2fe', core: '#0284c7' },
    boss: { name: '極地冰龍「霜寒利維坦」', style: 'frost_dragon', hp: 1920, color: '#38bdf8' },
  },
  {
    id: 10, name: '超維裂隙', duration: 58, theme: 'rift', hazard: 'warp_ambush',
    palette: { top: [18, 4, 36], mid: [68, 12, 92], bot: [134, 25, 143], accent: '#f0abfc' },
    enemyStyle: { body: '#701a75', dark: '#3b0764', trim: '#f0abfc', core: '#38bdf8' },
    boss: { name: '次元撕裂者「虛空幻影・賽特」', style: 'dimension', hp: 2100, color: '#e879f9' },
  },
  {
    id: 11, name: '恆星日冕', duration: 58, theme: 'solar', hazard: 'solar_flare',
    palette: { top: [38, 8, 4], mid: [138, 32, 10], bot: [245, 158, 11], accent: '#fde047' },
    enemyStyle: { body: '#b45309', dark: '#451a03', trim: '#fef08a', core: '#ffffff' },
    boss: { name: '太陽神機「赫利俄斯・核心」', style: 'solar_god', hp: 2300, color: '#fbbf24' },
  },
  {
    id: 12, name: '終焉神殿', duration: 56, theme: 'abyss_throne', hazard: 'divine_pillar',
    palette: { top: [12, 10, 6], mid: [42, 32, 14], bot: [120, 88, 24], accent: '#fbbf24' },
    enemyStyle: { body: '#27272a', dark: '#09090b', trim: '#fbbf24', core: '#ef4444' },
    boss: { name: '神殿審判機「阿爾法・零」', style: 'god_omega', hp: 2650, color: '#fbbf24' },
  },
  {
    id: 13, name: '機械墳場', duration: 56, theme: 'junkyard', hazard: 'arc_storm',
    palette: { top: [22, 18, 16], mid: [62, 48, 38], bot: [118, 86, 58], accent: '#d97706' },
    enemyStyle: { body: '#78716c', dark: '#292524', trim: '#f59e0b', core: '#ef4444' },
    boss: { name: '廢鐵巨獸「鋼鐵吞噬者」', style: 'scrap_titan', hp: 2850, color: '#f59e0b' },
  },
  {
    id: 14, name: '量子矩陣', duration: 56, theme: 'matrix', hazard: 'data_grid',
    palette: { top: [2, 18, 12], mid: [6, 52, 32], bot: [12, 96, 58], accent: '#10b981' },
    enemyStyle: { body: '#064e3b', dark: '#022c22', trim: '#34d399', core: '#fef08a' },
    boss: { name: '中樞智腦「量子主宰・ZERO」', style: 'quantum_core', hp: 3050, color: '#34d399' },
  },
  {
    id: 15, name: '酸雨荒原', duration: 58, theme: 'toxic', hazard: 'acid_rain',
    palette: { top: [18, 26, 6], mid: [54, 78, 14], bot: [101, 148, 22], accent: '#a3e635' },
    enemyStyle: { body: '#4d7c0f', dark: '#1a2e05', trim: '#bef264', core: '#f43f5e' },
    boss: { name: '生化巨龍「劇毒九頭蛇」', style: 'hydra_mech', hp: 3300, color: '#a3e635' },
  },
  {
    id: 16, name: '重力黑洞', duration: 58, theme: 'blackhole', hazard: 'gravity_well',
    palette: { top: [4, 2, 10], mid: [20, 6, 38], bot: [52, 12, 78], accent: '#c084fc' },
    enemyStyle: { body: '#1e1b4b', dark: '#020617', trim: '#c084fc', core: '#fb923c' },
    boss: { name: '視界吞噬者「暗星・克羅諾斯」', style: 'blackhole_lord', hp: 3550, color: '#c084fc' },
  },
  {
    id: 17, name: '緋紅星雲', duration: 58, theme: 'crimson_nebula', hazard: 'supernova_wave',
    palette: { top: [32, 4, 10], mid: [96, 12, 28], bot: [172, 22, 48], accent: '#fb7185' },
    enemyStyle: { body: '#881337', dark: '#4c0519', trim: '#fda4af', core: '#fde047' },
    boss: { name: '紅蓮戰神「緋紅女武神」', style: 'valkyrie_boss', hp: 3800, color: '#fb7185' },
  },
  {
    id: 18, name: '時間齒輪', duration: 60, theme: 'clockwork', hazard: 'gear_blades',
    palette: { top: [24, 18, 8], mid: [76, 56, 22], bot: [152, 114, 42], accent: '#fcd34d' },
    enemyStyle: { body: '#92400e', dark: '#451a03', trim: '#fcd34d', core: '#38bdf8' },
    boss: { name: '時光守衛「永恆鐘擺・泰坦」', style: 'clock_titan', hp: 4100, color: '#fcd34d' },
  },
  {
    id: 19, name: '虛空邊境', duration: 60, theme: 'void_edge', hazard: 'void_beam',
    palette: { top: [8, 8, 14], mid: [28, 24, 42], bot: [64, 58, 88], accent: '#e2e8f0' },
    enemyStyle: { body: '#0f172a', dark: '#020617', trim: '#f8fafc', core: '#f43f5e' },
    boss: { name: '雙生虛空王「混沌與秩序」', style: 'void_twins', hp: 4450, color: '#f8fafc' },
  },
  {
    id: 20, name: '創世星海', duration: 62, theme: 'genesis', hazard: 'genesis_judgment',
    palette: { top: [4, 10, 32], mid: [32, 20, 86], bot: [124, 58, 237], accent: '#fde047' },
    enemyStyle: { body: '#f8fafc', dark: '#312e81', trim: '#fde047', core: '#38bdf8' },
    boss: { name: '萬象終極神「創世機皇・歐米茄改」', style: 'genesis_emperor', hp: 5000, color: '#fde047' },
  },
];
