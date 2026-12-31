// src/systems/packLoader.ts - taojinke-assets 遠端主題包非同步載入器 (v16.3)
// 整合 6 組雷電專屬滿配素材包（raidenBg01/02 20 張無縫背景、raidenBoss01/02 20 隻魔王、raidenMobs 20 種敵機/僚機、raidenVfx 10 種自發光 VFX）
// 並保留 #35(晶片徽章) / #36(相位護盾與雷射VFX) / #33(無縫雲海背景) / #04(科幻戰機與無畏艦) / #23(弱點靶心) / #49(預留正俯視戰機包) 作為備援

const PACKS_BASE = 'https://deathknight12344-collab.github.io/taojinke-assets/packs/';

export type PackKey =
  | 'badges35'
  | 'vfx36'
  | 'bg33'
  | 'mechs04'
  | 'vfx23'
  | 'jets49'
  | 'raidenBg01'
  | 'raidenBg02'
  | 'raidenBoss01'
  | 'raidenBoss02'
  | 'raidenMobs'
  | 'raidenVfx';

const PACK_FILES: Record<PackKey, string> = {
  badges35: 'pack_roguelike_badges_3d.json',
  vfx36: 'pack_vfx_scifi_danmaku_3d.json',
  bg33: 'pack_pbr_floors_scifi_3d.json',
  mechs04: 'pack_scifi_mechs.json',
  vfx23: 'pack_vfx_combat_3d.json',
  jets49: 'pack_raiden_jets_3d.json',
  raidenBg01: 'pack_raiden_bg_01.json',
  raidenBg02: 'pack_raiden_bg_02.json',
  raidenBoss01: 'pack_raiden_bosses_01.json',
  raidenBoss02: 'pack_raiden_bosses_02.json',
  raidenMobs: 'pack_raiden_mobs.json',
  raidenVfx: 'pack_raiden_vfx.json',
};

const BG_PACK_KEYS = new Set<PackKey>(['raidenBg01', 'raidenBg02', 'bg33']);

class RemotePackLoader {
  private sprites: Record<string, HTMLImageElement | HTMLCanvasElement> = {};
  private dataUrls: Record<string, string> = {};
  private packSpriteIds: Partial<Record<PackKey, string[]>> = {};
  private loadedPacks = new Set<PackKey>();
  private loadingPacks = new Set<PackKey>();
  private listeners: Array<(key: PackKey) => void> = [];
  private started = false;
  private isMobile =
    typeof navigator !== 'undefined' && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);

  /** 監聽遠端主題包載入完成事件 */
  public onPackLoaded(listener: (key: PackKey) => void): void {
    this.listeners.push(listener);
  }

  /** 啟動分批錯開載入，避免進入遊戲瞬間掉幀 */
  public initStaggeredLoad(): void {
    if (this.started || typeof window === 'undefined') return;
    this.started = true;

    // 第一批 (250ms): 雷電專屬自發光 VFX 與敵機/僚機素材包
    window.setTimeout(() => {
      void this.loadPack('raidenVfx');
      void this.loadPack('raidenMobs');
    }, 250);

    // 第二批 (550ms): 戰術晶片徽章 (#35) 與雷電無縫背景組 01
    window.setTimeout(() => {
      void this.loadPack('badges35');
      void this.loadPack('raidenBg01');
    }, 550);

    // 第三批 (900ms): 雷電魔王組 01 與相位護盾/雷射備援 (#36)
    window.setTimeout(() => {
      void this.loadPack('raidenBoss01');
      void this.loadPack('vfx36');
    }, 900);

    // 第四批 (1300ms): 雷電無縫背景組 02 與究極魔王組 02
    window.setTimeout(() => {
      void this.loadPack('raidenBg02');
      void this.loadPack('raidenBoss02');
    }, 1300);

    // 第五批 (1700ms): 備援背景 (#33)、科幻戰機 (#04) 與魔王弱點靶心 (#23)
    window.setTimeout(() => {
      void this.loadPack('bg33');
      void this.loadPack('mechs04');
      void this.loadPack('vfx23');
    }, 1700);

    // 預留第六批 (2100ms): #49 正俯視戰機與航母包（尚未上架時靜默降級）
    window.setTimeout(() => {
      void this.loadPack('jets49');
    }, 2100);
  }

  public async loadPack(key: PackKey): Promise<void> {
    if (this.loadedPacks.has(key) || this.loadingPacks.has(key)) return;
    this.loadingPacks.add(key);

    try {
      const res = await fetch(`${PACKS_BASE}${PACK_FILES[key]}`, { cache: 'force-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      // 兼容 { assets: { id: dataUrl } } / { items: { id: dataUrl } } 或頂層 { id: dataUrl } 格式
      const map: Record<string, string> = data.assets || data.items || data;
      const entries = Object.entries(map).filter(
        ([, val]) => typeof val === 'string' && val.startsWith('data:image/')
      );

      const maxDim = BG_PACK_KEYS.has(key) ? (this.isMobile ? 384 : 512) : this.isMobile ? 256 : 384;
      const ids: string[] = [];

      await Promise.all(
        entries.map(([id, dataUrl]) => {
          this.dataUrls[id] = dataUrl;
          ids.push(id);
          return this.decodeAndStore(id, dataUrl, maxDim);
        })
      );

      this.packSpriteIds[key] = ids;
      this.loadedPacks.add(key);
      for (const fn of this.listeners) fn(key);
    } catch {
      // 離線或載入失敗時靜默降級回原本程式繪圖
    } finally {
      this.loadingPacks.delete(key);
    }
  }

  private decodeAndStore(id: string, dataUrl: string, maxDim: number): Promise<void> {
    return new Promise((resolve) => {
      if (typeof Image === 'undefined') {
        resolve();
        return;
      }
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        try {
          const w = img.naturalWidth || img.width;
          const h = img.naturalHeight || img.height;
          if (w > maxDim || h > maxDim) {
            const scale = maxDim / Math.max(w, h);
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(w * scale);
            canvas.height = Math.round(h * scale);
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
              this.sprites[id] = canvas;
              resolve();
              return;
            }
          }
          this.sprites[id] = img;
        } catch {
          this.sprites[id] = img;
        }
        resolve();
      };
      img.onerror = () => resolve();
      img.src = dataUrl;
    });
  }

  /** 取得已解碼貼圖（尚未載入完成時回傳 null，讓渲染器無縫使用原程式繪圖） */
  public get(id: string): HTMLImageElement | HTMLCanvasElement | null {
    return this.sprites[id] || null;
  }

  public getFirst(...ids: string[]): HTMLImageElement | HTMLCanvasElement | null {
    for (const id of ids) {
      const s = this.sprites[id];
      if (s) return s;
    }
    return null;
  }

  public getDataUrl(id: string): string | null {
    return this.dataUrls[id] || null;
  }

  public getPackIds(key: PackKey): string[] {
    return this.packSpriteIds[key] || [];
  }

  /** 取得 #35 戰術晶片立體浮雕徽章 DataURL（依鍵名優先比對，再以穩定索引對應） */
  public getBadgeDataUrl(chipId: string, fallbackIndex: number): string | null {
    const candidates = [
      `chip_${chipId}`,
      `badge_${chipId}`,
      `roguelike_${chipId}`,
      chipId,
    ];
    for (const key of candidates) {
      if (this.dataUrls[key]) return this.dataUrls[key];
    }
    const list = this.packSpriteIds.badges35;
    if (list && list.length > 0) {
      const idx = ((fallbackIndex % list.length) + list.length) % list.length;
      return this.dataUrls[list[idx]] || null;
    }
    return null;
  }

  public has(id: string): boolean {
    return Boolean(this.sprites[id]);
  }
}

export const packLoader = new RemotePackLoader();
export default packLoader;
