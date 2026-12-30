// src/systems/packLoader.ts - taojinke-assets 遠端主題包非同步載入器 (v16.0)
// 分批錯開載入 #35(晶片徽章) / #36(相位護盾與雷射VFX) / #33(無縫雲海背景) / #04(科幻戰機與無畏艦) / #23(弱點靶心)

const PACKS_BASE = 'https://deathknight12344-collab.github.io/taojinke-assets/packs/';

export type PackKey = 'badges35' | 'vfx36' | 'bg33' | 'mechs04' | 'vfx23';

const PACK_FILES: Record<PackKey, string> = {
  badges35: 'pack_roguelike_badges_3d.json',
  vfx36: 'pack_vfx_scifi_danmaku_3d.json',
  bg33: 'pack_pbr_floors_scifi_3d.json',
  mechs04: 'pack_scifi_mechs.json',
  vfx23: 'pack_vfx_combat_3d.json',
};

class RemotePackLoader {
  private sprites: Record<string, HTMLImageElement | HTMLCanvasElement> = {};
  private loadedPacks = new Set<PackKey>();
  private loadingPacks = new Set<PackKey>();
  private started = false;
  private isMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);

  /** 啟動分批錯開載入，避免進入遊戲瞬間掉幀 */
  public initStaggeredLoad(): void {
    if (this.started) return;
    this.started = true;

    // 第一批 (450ms): 戰術晶片徽章 (#35) 與相位護盾/雷射 VFX (#36)
    window.setTimeout(() => {
      this.loadPack('badges35');
      this.loadPack('vfx36');
    }, 450);

    // 第二批 (850ms): 無縫暗色雲海/星雲背景 (#33)
    window.setTimeout(() => {
      this.loadPack('bg33');
    }, 850);

    // 第三批 (1300ms): 科幻戰機/砲台/無畏艦 (#04) 與魔王弱點靶心 (#23)
    window.setTimeout(() => {
      this.loadPack('mechs04');
      this.loadPack('vfx23');
    }, 1300);
  }

  public async loadPack(key: PackKey): Promise<void> {
    if (this.loadedPacks.has(key) || this.loadingPacks.has(key)) return;
    this.loadingPacks.add(key);

    try {
      const res = await fetch(`${PACKS_BASE}${PACK_FILES[key]}`, { cache: 'force-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      // 兼容 { assets: { id: dataUrl } } 或頂層 { id: dataUrl } 兩種格式
      const map: Record<string, string> = data.assets || data.items || data;
      const entries = Object.entries(map).filter(
        ([, val]) => typeof val === 'string' && val.startsWith('data:image/')
      );

      const maxDim = this.isMobile ? 256 : 384;

      await Promise.all(
        entries.map(([id, dataUrl]) => this.decodeAndStore(id, dataUrl, maxDim))
      );

      this.loadedPacks.add(key);
    } catch {
      // 離線或載入失敗時靜默降級回原本程式繪圖
    } finally {
      this.loadingPacks.delete(key);
    }
  }

  private decodeAndStore(id: string, dataUrl: string, maxDim: number): Promise<void> {
    return new Promise((resolve) => {
      const img = new Image();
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

  public has(id: string): boolean {
    return Boolean(this.sprites[id]);
  }
}

export const packLoader = new RemotePackLoader();
export default packLoader;
