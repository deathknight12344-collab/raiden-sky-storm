import { SHIP_ORDER } from '../config/ships';
import type { ShipId } from '../game/types';
import { packLoader } from '../systems/packLoader';

export type DrawableSprite = HTMLImageElement | HTMLCanvasElement;

type SpriteStatus = 'loading' | 'loaded' | 'missing';

interface SpriteEntry {
  img: HTMLImageElement;
  status: SpriteStatus;
}

function getBaseUrl(): string {
  const meta = import.meta as ImportMeta & { env?: { BASE_URL?: string } };
  const raw = meta.env?.BASE_URL ?? './';
  return raw.endsWith('/') ? raw : `${raw}/`;
}

export function getSpriteDimensions(sprite: DrawableSprite): { w: number; h: number } {
  if (sprite instanceof HTMLImageElement) {
    return {
      w: Math.max(1, sprite.naturalWidth || sprite.width),
      h: Math.max(1, sprite.naturalHeight || sprite.height),
    };
  }
  return {
    w: Math.max(1, sprite.width),
    h: Math.max(1, sprite.height),
  };
}

/**
 * Unified sprite loader with seamless fallback chain:
 * 1. Future #49 top-down jets & carriers pack (pack_raiden_jets_3d.json)
 * 2. Local transparent PNG assets (public/assets/ships|bosses/)
 * 3. Remote #04 sci-fi mechs pack (pack_scifi_mechs.json)
 * 4. Procedural high-precision vector/mecha fallback (returns null)
 */
export class SpriteLoader {
  private readonly cache = new Map<string, SpriteEntry>();
  private readonly shipLoadListeners: Array<() => void> = [];

  constructor() {
    packLoader.onPackLoaded((key) => {
      if (key === 'mechs04' || key === 'jets49') {
        for (const fn of this.shipLoadListeners) fn();
      }
    });
  }

  onShipSpriteLoaded(listener: () => void): void {
    this.shipLoadListeners.push(listener);
  }

  private load(key: string, relPath: string, isShip: boolean): HTMLImageElement | null {
    const existing = this.cache.get(key);
    if (existing) {
      if (existing.status === 'loaded' && existing.img.complete && existing.img.naturalWidth > 0) {
        return existing.img;
      }
      return null;
    }

    if (typeof Image === 'undefined') {
      return null;
    }

    const img = new Image();
    img.decoding = 'async';
    const entry: SpriteEntry = { img, status: 'loading' };
    this.cache.set(key, entry);

    img.onload = () => {
      entry.status = img.naturalWidth > 0 ? 'loaded' : 'missing';
      if (isShip && entry.status === 'loaded') {
        for (const fn of this.shipLoadListeners) fn();
      }
    };
    img.onerror = () => {
      entry.status = 'missing';
    };
    img.src = `${getBaseUrl()}${relPath}`;
    return null;
  }

  getShipSprite(shipId: ShipId): DrawableSprite | null {
    // Reserved #49 top-down jet pack slots
    const jet49 = packLoader.get(`jet_${shipId}`) || packLoader.get(`jet_hero_${shipId}`);
    if (jet49) return jet49;

    const local = this.load(`ship:${shipId}`, `assets/ships/${shipId}.png`, true);
    if (local) return local;

    // Fallback to #04 sci-fi mechs hero fighter
    return packLoader.get('hero_fighter');
  }

  getBossSprite(stageId: number): DrawableSprite | null {
    // Reserved #49 top-down carrier/boss pack slots
    const jet49 =
      packLoader.get(`jet_boss_${stageId}`) ||
      packLoader.get('jet_boss_carrier');
    if (jet49) return jet49;

    const local = this.load(`boss:${stageId}`, `assets/bosses/boss_${stageId}.png`, false);
    if (local) return local;

    // Fallback to #04 sci-fi mechs boss dreadnought
    return packLoader.get('boss_dreadnought');
  }

  getEnemySprite(enemyType: string, sizeClass: string): DrawableSprite | null {
    if (enemyType === 'supply' || enemyType === 'golden_vault') {
      return null;
    }
    // Reserved #49 top-down enemy jet slot
    const jet49 = packLoader.get(`jet_enemy_${enemyType}`);
    if (jet49) return jet49;

    // Fallback to #04 sci-fi mechs enemy sprites
    if (enemyType === 'turret' || enemyType === 'sniper' || sizeClass === 'medium') {
      return packLoader.get('enemy_turret') || packLoader.get('enemy_drone');
    }
    return packLoader.get('enemy_drone');
  }

  preloadShips(): void {
    packLoader.initStaggeredLoad();
    for (const id of SHIP_ORDER) {
      this.load(`ship:${id}`, `assets/ships/${id}.png`, true);
    }
  }

  preloadBoss(stageId: number): void {
    this.load(`boss:${stageId}`, `assets/bosses/boss_${stageId}.png`, false);
  }
}

export const spriteLoader = new SpriteLoader();
