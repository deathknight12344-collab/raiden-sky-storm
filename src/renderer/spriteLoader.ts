import { SHIP_ORDER } from '../config/ships';
import type { ShipId } from '../game/types';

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

/**
 * Transparent PNG sprite loader with seamless vector fallback.
 * - Ships:  public/assets/ships/<shipId>.png  (e.g. valkyrie.png)
 * - Bosses: public/assets/bosses/boss_<stageId>.png  (e.g. boss_1.png .. boss_20.png)
 */
export class SpriteLoader {
  private readonly cache = new Map<string, SpriteEntry>();
  private readonly shipLoadListeners: Array<() => void> = [];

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

  getShipSprite(shipId: ShipId): HTMLImageElement | null {
    return this.load(`ship:${shipId}`, `assets/ships/${shipId}.png`, true);
  }

  getBossSprite(stageId: number): HTMLImageElement | null {
    return this.load(`boss:${stageId}`, `assets/bosses/boss_${stageId}.png`, false);
  }

  preloadShips(): void {
    for (const id of SHIP_ORDER) {
      this.getShipSprite(id);
    }
  }

  preloadBoss(stageId: number): void {
    this.getBossSprite(stageId);
  }
}

export const spriteLoader = new SpriteLoader();
