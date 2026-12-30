import { CANVAS_W } from '../config/constants';
import {
  CHIP_SYNERGY_DEFS,
  TACTICAL_CHIPS,
  TACTICAL_CHIP_ORDER,
} from '../config/tacticalChips';
import {
  spawnArmorHitFX,
  spawnExplosion,
  spawnFloatText,
  spawnShockwave,
  type EnemyEntity,
  type GamePools,
} from '../entities/pools';
import { showBanner, type GameState } from '../game/gameState';
import type { ChipElement, ChipSynergyDef, TacticalChipId } from '../game/types';
import { audioSys } from './audioSystem';
import { trackBountyChipCount } from './bountySystem';

export interface DronePosition {
  x: number;
  y: number;
  idx: number;
}

export function getChipStacks(state: GameState, id: TacticalChipId): number {
  return state.tacticalChips[id] || 0;
}

export function getActiveElements(state: GameState): Set<ChipElement> {
  const elems = new Set<ChipElement>();
  for (const id of TACTICAL_CHIP_ORDER) {
    if ((state.tacticalChips[id] || 0) > 0) {
      elems.add(TACTICAL_CHIPS[id].element);
    }
  }
  return elems;
}

export function getActiveSynergies(state: GameState): ChipSynergyDef[] {
  const elems = getActiveElements(state);
  return CHIP_SYNERGY_DEFS.filter(
    (syn) => elems.has(syn.elements[0]) && elems.has(syn.elements[1])
  );
}

export function hasChipSynergy(state: GameState, synergyId: string): boolean {
  return getActiveSynergies(state).some((s) => s.id === synergyId);
}

export function wouldTriggerSynergy(
  state: GameState,
  candidateId: TacticalChipId
): ChipSynergyDef[] {
  const curElems = getActiveElements(state);
  const candElem = TACTICAL_CHIPS[candidateId].element;
  if (curElems.has(candElem)) return [];
  const nextElems = new Set(curElems);
  nextElems.add(candElem);
  return CHIP_SYNERGY_DEFS.filter(
    (syn) =>
      nextElems.has(syn.elements[0]) &&
      nextElems.has(syn.elements[1]) &&
      !(curElems.has(syn.elements[0]) && curElems.has(syn.elements[1]))
  );
}

export function getTotalChipCount(state: GameState): number {
  let total = 0;
  for (const id of TACTICAL_CHIP_ORDER) {
    total += state.tacticalChips[id] || 0;
  }
  return total;
}

export function getEquippedChipEntries(state: GameState): Array<{ id: TacticalChipId; stacks: number }> {
  const entries: Array<{ id: TacticalChipId; stacks: number }> = [];
  for (const id of TACTICAL_CHIP_ORDER) {
    const stacks = state.tacticalChips[id] || 0;
    if (stacks > 0) entries.push({ id, stacks });
  }
  return entries;
}

export function rollChipChoices(state: GameState, count = 3): TacticalChipId[] {
  const available = TACTICAL_CHIP_ORDER.filter(
    (id) => getChipStacks(state, id) < TACTICAL_CHIPS[id].maxStacks
  );
  const pool = available.length >= count ? [...available] : [...TACTICAL_CHIP_ORDER];
  // Fisher-Yates shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, count);
}

/** 1. 【暴擊核心】全武器暴擊率 +15% per stack (max 75%) */
export function getChipCritChance(state: GameState): number {
  const synBonus = hasChipSynergy(state, 'bastion_salvo') ? 0.08 : 0;
  return Math.min(0.83, getChipStacks(state, 'crit_core') * 0.15 + synBonus);
}

export function rollChipCrit(
  state: GameState,
  pools: GamePools,
  baseDmg: number,
  hitX: number,
  hitY: number,
  alreadyCrit = false
): { dmg: number; isCrit: boolean } {
  if (alreadyCrit) return { dmg: baseDmg, isCrit: true };
  const chance = getChipCritChance(state);
  if (chance > 0 && Math.random() < chance) {
    if (state.floatCd <= 0) {
      spawnFloatText(pools, hitX, hitY - 8, '⚡CRIT!', '#facc15');
      state.floatCd = 0.11;
    }
    return { dmg: baseDmg * 1.65, isCrit: true };
  }
  return { dmg: baseDmg, isCrit: false };
}

/** 3. 【吸血力場】每擊殺 N 敵機回復 1 格護盾 */
export function getVampiricThreshold(state: GameState): number {
  const stacks = getChipStacks(state, 'vampiric_field');
  if (stacks <= 0) return 0;
  const table = [30, 24, 18, 14];
  return table[Math.min(table.length - 1, stacks - 1)];
}

/** 4. 【無人機編隊】額外自動追蹤僚機數量 (每層 +2，上限 6) */
export function getTacticalDroneCount(state: GameState): number {
  return Math.min(6, getChipStacks(state, 'drone_squad') * 2);
}

export function getTacticalDronePositions(state: GameState): DronePosition[] {
  const count = getTacticalDroneCount(state);
  if (count <= 0) return [];
  const p = state.player;
  const res: DronePosition[] = [];
  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const tier = Math.floor(i / 2);
    const sway = Math.sin(state.time * 4.5 + i * 1.7) * 6;
    const ox = -14 - tier * 18 + Math.cos(state.time * 3.4 + i) * 4;
    const oy = side * (36 + tier * 20) + sway;
    res.push({ x: p.x + ox, y: p.y + oy, idx: i });
  }
  return res;
}

/** 5. 【超載反應爐】大絕招充能速度 +25% per stack */
export function getChipUltChargeMul(state: GameState): number {
  return 1 + getChipStacks(state, 'overclock_reactor') * 0.25;
}

/** 6. 【極速填裝】主武／次武射速 +18% per stack */
export function getChipFireRateMul(state: GameState): number {
  return 1 + getChipStacks(state, 'rapid_autoloader') * 0.18;
}

/** 7. 【穿甲核心】額外無視魔王裝甲 & 護盾增傷 */
export function getChipArmorPierce(state: GameState): number {
  const s = getChipStacks(state, 'armor_piercer');
  if (s <= 0) return 0;
  return Math.min(0.85, 0.25 + (s - 1) * 0.2);
}

export function getChipShieldDmgMul(state: GameState): number {
  return 1 + getChipStacks(state, 'armor_piercer') * 0.35;
}

/** 8. 【宙斯盾裝甲】護盾上限 +1 格 & 格擋閃避率 +8% */
export function getChipMaxHpBonus(state: GameState): number {
  return getChipStacks(state, 'aegis_plating');
}

export function getChipDodgeBonus(state: GameState): number {
  return getChipStacks(state, 'aegis_plating') * 0.08;
}

/** 9. 【狂熱催化劑】FEVER 持續時間 +3s & 連擊門檻降低 */
export function getChipFeverInterval(state: GameState): number {
  return Math.max(12, 25 - getChipStacks(state, 'fever_catalyst') * 5);
}

export function getChipFeverDuration(state: GameState): number {
  return 6.0 + getChipStacks(state, 'fever_catalyst') * 3.0;
}

/** 10. 【電磁擦彈場】擦彈半徑 +16px、擦彈獎勵 +25%、道具磁吸倍率 */
export function getChipGrazeRadiusBonus(state: GameState): number {
  return getChipStacks(state, 'graze_magnet') * 16;
}

export function getChipGrazeRewardMul(state: GameState): number {
  return 1 + getChipStacks(state, 'graze_magnet') * 0.25;
}

export function getChipItemMagnetMul(state: GameState): number {
  return 1 + getChipStacks(state, 'graze_magnet') * 0.9;
}

/** 11. 【賞金獵人】金幣加成 +30% & 頭目增傷 +15% */
export function getChipCoinMul(state: GameState): number {
  return 1 + getChipStacks(state, 'bounty_hunter') * 0.3;
}

export function getChipBossDmgMul(state: GameState): number {
  const synBonus = hasChipSynergy(state, 'thermal_pierce') ? 0.12 : 0;
  return 1 + getChipStacks(state, 'bounty_hunter') * 0.15 + synBonus;
}

/** Apply selected tactical chip to current campaign/boss-rush run */
export function applyChipSelection(state: GameState, id: TacticalChipId): void {
  const cur = state.tacticalChips[id] || 0;
  const max = TACTICAL_CHIPS[id].maxStacks;
  state.tacticalChips[id] = Math.min(max, cur + 1);
  state.pendingChipChoices = [];

  // Immediate acquisition bonuses
  if (id === 'aegis_plating') {
    state.player.maxHp += 1;
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + 1);
  } else if (id === 'overclock_reactor') {
    const p = state.player;
    if (p.ultStocks < p.maxUltStocks) {
      p.ultCharge += 35;
      while (p.ultCharge >= 100 && p.ultStocks < p.maxUltStocks) {
        p.ultCharge -= 100;
        p.ultStocks++;
      }
      if (p.ultStocks >= p.maxUltStocks) p.ultCharge = 0;
    }
  }

  trackBountyChipCount(state, getTotalChipCount(state));
  audioSys.powerup();
}

/** 2. 【連鎖閃電】子彈命中 20% 機率觸發電弧彈射鄰近目標 */
export interface ChainLightningCallbacks {
  damageEnemy: (enemy: EnemyEntity, dmg: number, shock: number) => void;
  damageMiniBoss: (dmg: number) => void;
  damageBoss: (dmg: number) => void;
}

export function tryTriggerChainLightning(
  state: GameState,
  pools: GamePools,
  originX: number,
  originY: number,
  baseDmg: number,
  excludeId: number | 'MINIBOSS' | 'BOSS' | null,
  callbacks: ChainLightningCallbacks
): void {
  const stacks = getChipStacks(state, 'chain_lightning');
  if (stacks <= 0) return;
  const chance = Math.min(0.68, 0.2 + (stacks - 1) * 0.12);
  if (Math.random() >= chance) return;

  type ArcTarget =
    | { kind: 'enemy'; ref: EnemyEntity; x: number; y: number; d: number }
    | { kind: 'miniboss'; x: number; y: number; d: number }
    | { kind: 'boss'; x: number; y: number; d: number };

  const maxRange = 240 + stacks * 35;
  const maxJumps = 1 + stacks;
  const candidates: ArcTarget[] = [];

  pools.enemies.forEachActive((e) => {
    if (e.id === excludeId) return;
    const d = Math.hypot(e.x - originX, e.y - originY);
    if (d <= maxRange) {
      candidates.push({ kind: 'enemy', ref: e, x: e.x, y: e.y, d });
    }
  });

  if (state.miniBoss && !state.miniBoss.retreating && excludeId !== 'MINIBOSS') {
    const mb = state.miniBoss;
    const d = Math.hypot(mb.x - originX, mb.y - originY);
    if (d <= maxRange + 50) {
      candidates.push({ kind: 'miniboss', x: mb.x, y: mb.y, d });
    }
  }

  if (state.boss && !state.boss.dying && excludeId !== 'BOSS') {
    const bs = state.boss;
    const d = Math.hypot(bs.x - originX, bs.y - originY);
    if (d <= maxRange + 80) {
      candidates.push({ kind: 'boss', x: bs.x, y: bs.y, d });
    }
  }

  if (candidates.length === 0) return;
  candidates.sort((a, b) => a.d - b.d);

  const arcDmg = Math.max(1.2, baseDmg * (0.65 + (stacks - 1) * 0.12));
  let prevX = originX;
  let prevY = originY;
  const picked = candidates.slice(0, maxJumps);
  for (const t of picked) {
    if (state.lightningArcs.length < 18) {
      state.lightningArcs.push({
        x1: prevX,
        y1: prevY,
        x2: t.x,
        y2: t.y,
        life: 0.12,
      });
    }
    spawnArmorHitFX(pools, t.x, t.y, '#c084fc', 2);
    if (t.kind === 'enemy') {
      callbacks.damageEnemy(t.ref, arcDmg, 1.1);
    } else if (t.kind === 'miniboss') {
      callbacks.damageMiniBoss(arcDmg);
    } else {
      callbacks.damageBoss(arcDmg);
    }
    prevX = t.x;
    prevY = t.y;
  }
}

/** 3. 【吸血力場】 & 12. 【處決衝擊波】 triggered when an enemy is destroyed */
export function handleChipOnEnemyKill(
  state: GameState,
  pools: GamePools,
  enemyX: number,
  enemyY: number,
  damageNearbyEnemy: (enemy: EnemyEntity, dmg: number) => void,
  allowNova = true
): void {
  // Vampiric field shield recovery
  const vampThreshold = getVampiricThreshold(state);
  if (vampThreshold > 0) {
    state.tacticalKillCounter += 1;
    if (state.tacticalKillCounter >= vampThreshold) {
      state.tacticalKillCounter = 0;
      const p = state.player;
      if (p.hp < p.maxHp) {
        p.hp = Math.min(p.maxHp, p.hp + 1);
        audioSys.powerup();
        spawnShockwave(pools, p.x, p.y, 58, '#4ade80');
        spawnFloatText(pools, p.x, p.y - 24, '💚 吸血護盾 +1', '#4ade80');
        showBanner(state, '💚 吸血力場啟動！回復 1 格護盾！');
      } else {
        spawnFloatText(pools, p.x, p.y - 24, '💚 護盾滿載', '#4ade80');
      }
    }
  }

  // Elemental Synergy: plasma_splash (electro + flame)
  if (allowNova && hasChipSynergy(state, 'plasma_splash')) {
    const splashR = 74;
    const splashDmg = 3.2;
    spawnShockwave(pools, enemyX, enemyY, splashR, '#fb923c');
    spawnExplosion(pools, enemyX, enemyY, 5, '#c084fc', 135);
    pools.eBullets.forEachActive((eb) => {
      if (eb.r <= 6.8 && Math.hypot(eb.x - enemyX, eb.y - enemyY) < splashR) {
        eb.active = false;
      }
    });
    pools.enemies.forEachActive((other) => {
      if (Math.hypot(other.x - enemyX, other.y - enemyY) < splashR) {
        damageNearbyEnemy(other, splashDmg);
      }
    });
  }

  // Berserk Nova plasma blast on kill
  const novaStacks = getChipStacks(state, 'berserk_nova');
  if (allowNova && novaStacks > 0) {
    const chance = Math.min(0.8, 0.35 + (novaStacks - 1) * 0.15);
    if (Math.random() < chance) {
      const radius = 85 + (novaStacks - 1) * 20;
      const dmg = 4.2 + novaStacks * 1.8;
      spawnShockwave(pools, enemyX, enemyY, radius, '#fb7185');
      spawnExplosion(pools, enemyX, enemyY, 8, '#fb7185', 160);
      // Clear nearby small enemy bullets
      pools.eBullets.forEachActive((eb) => {
        if (eb.r <= 7.2 && Math.hypot(eb.x - enemyX, eb.y - enemyY) < radius) {
          eb.active = false;
          spawnExplosion(pools, eb.x, eb.y, 2, '#fda4af', 70);
        }
      });
      // Splash damage to nearby enemies (non-recursive)
      pools.enemies.forEachActive((other) => {
        if (Math.hypot(other.x - enemyX, other.y - enemyY) < radius) {
          damageNearbyEnemy(other, dmg);
        }
      });
    }
  }
}

/** 4. 【無人機編隊】Autonomous tracking wingmen firing loop */
export function updateTacticalDrones(
  state: GameState,
  pools: GamePools,
  dt: number
): void {
  const count = getTacticalDroneCount(state);
  if (count <= 0) return;

  state.droneShootCd -= dt * getChipFireRateMul(state);
  if (state.droneShootCd > 0) return;

  const drones = getTacticalDronePositions(state);
  const lv = state.player.weaponLv;
  let fired = false;

  for (const d of drones) {
    // Acquire nearest valid target on screen
    let targetX = CANVAS_W;
    let targetY = d.y;
    let minD = 999999;
    let hasTarget = false;

    pools.enemies.forEachActive((e) => {
      if (e.x < -10 || e.x > CANVAS_W + 20) return;
      const distSq = (e.x - d.x) ** 2 + (e.y - d.y) ** 2;
      if (distSq < minD) {
        minD = distSq;
        targetX = e.x;
        targetY = e.y;
        hasTarget = true;
      }
    });

    if (state.miniBoss && !state.miniBoss.retreating) {
      const distSq = (state.miniBoss.x - d.x) ** 2 + (state.miniBoss.y - d.y) ** 2;
      if (distSq < minD) {
        minD = distSq;
        targetX = state.miniBoss.x;
        targetY = state.miniBoss.y;
        hasTarget = true;
      }
    }

    if (state.boss && !state.boss.dying) {
      const distSq = (state.boss.x - d.x) ** 2 + (state.boss.y - d.y) ** 2;
      if (distSq < minD) {
        minD = distSq;
        targetX = state.boss.x;
        targetY = state.boss.y;
        hasTarget = true;
      }
    }

    if (!hasTarget) continue;
    fired = true;
    const ang = Math.atan2(targetY - d.y, targetX - d.x);
    const spd = 620;
    pools.pBullets.spawn((b) => {
      b.x = d.x + 8;
      b.y = d.y;
      b.vx = Math.cos(ang) * spd;
      b.vy = Math.sin(ang) * spd;
      b.dmg = 1.65 + lv * 0.25;
      b.type = 'drone_bolt';
      b.r = 4.5;
      b.life = 2.0;
      b.pierce = false;
      b.hitIds = null;
      b.aoe = 0;
      b.burn = 0;
      b.pierceDef = 0;
      b.color = '#38bdf8';
    });
  }

  state.droneShootCd = fired ? 0.44 : 0.2;
}
