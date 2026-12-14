import type { ShipConfig, ShipId } from '../game/types';

export const SHIPS: Record<ShipId, ShipConfig> = {
  valkyrie: {
    id: 'valkyrie',
    name: '蒼穹幻影',
    cls: '',
    unlockDiff: null,
    primary: 'vulcan',
    secondary: 'homing',
    desc: '高機動・極小核心・擦彈充能+30%',
  },
  crimson: {
    id: 'crimson',
    name: '赤紅獵隼',
    cls: 'crimson',
    unlockDiff: null,
    primary: 'laser',
    secondary: 'orbit',
    desc: '重裝・護盾+1・大絕對王+20%',
  },
  emerald: {
    id: 'emerald',
    name: '翠綠幽靈',
    cls: 'emerald',
    unlockDiff: 'easy',
    primary: 'wave',
    secondary: 'diagonal',
    desc: '幽靈・主武射速+18%・12%相位閃避',
    lockMsg: '🔒 簡單難度全破(S20)解鎖',
  },
  violet: {
    id: 'violet',
    name: '紫電雷神',
    cls: 'violet',
    unlockDiff: 'normal',
    primary: 'lightning',
    secondary: 'rear',
    desc: '雷神・充能+40%・開局2顆大絕',
    lockMsg: '🔒 普通難度全破(S20)解鎖',
  },
  seraph: {
    id: 'seraph',
    name: '黃金女武神',
    cls: 'seraph',
    unlockDiff: 'hell',
    primary: 'magma',
    secondary: 'nuke_missile',
    desc: '神機・全傷+25%・護盾+2・過關FEVER',
    lockMsg: '🔒 地獄難度全破(S20)解鎖',
  },
};

export const SHIP_ORDER: ShipId[] = ['valkyrie', 'crimson', 'emerald', 'violet', 'seraph'];
