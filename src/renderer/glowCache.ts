const SPRITE_SIZE = 64;

const glowSpriteCache = new Map<string, HTMLCanvasElement>();

function parseHexToRgb(color: string): [number, number, number] {
  const hex = color.trim();
  if (hex.startsWith('#')) {
    const raw = hex.slice(1);
    if (raw.length === 3) {
      const r = parseInt(raw[0] + raw[0], 16);
      const g = parseInt(raw[1] + raw[1], 16);
      const b = parseInt(raw[2] + raw[2], 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
    } else if (raw.length === 6) {
      const r = parseInt(raw.slice(0, 2), 16);
      const g = parseInt(raw.slice(2, 4), 16);
      const b = parseInt(raw.slice(4, 6), 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
    }
  }
  return [56, 189, 248];
}

/**
 * Returns a cached 64x64 radial neon bloom canvas for a color.
 * Drawing via `drawImage` with `globalCompositeOperation = 'lighter'` provides
 * vivid arcade neon glow at locked 60 FPS without per-particle `shadowBlur` stalls.
 */
export function getGlowSprite(color: string): HTMLCanvasElement {
  let cached = glowSpriteCache.get(color);
  if (cached) return cached;

  const off = document.createElement('canvas');
  off.width = SPRITE_SIZE;
  off.height = SPRITE_SIZE;
  const gctx = off.getContext('2d');
  if (gctx) {
    const half = SPRITE_SIZE / 2;
    const [r, g, b] = parseHexToRgb(color);
    const grad = gctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, `rgba(255, 255, 255, 0.95)`);
    grad.addColorStop(0.22, `rgba(${r}, ${g}, ${b}, 0.85)`);
    grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0.30)`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  }
  glowSpriteCache.set(color, off);
  return off;
}

export function drawGlowSprite(
  ctx: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  radius: number,
  alpha = 1
): void {
  if (radius <= 0.5 || alpha <= 0.01) return;
  const sprite = getGlowSprite(color);
  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = prevAlpha * alpha;
  ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalAlpha = prevAlpha;
}

export function drawNeonBeam(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  outerColor: string,
  midColor: string,
  coreColor = '#ffffff'
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const [r, g, b] = parseHexToRgb(outerColor);
  const grad = ctx.createLinearGradient(0, y - height * 0.75, 0, y + height * 0.75);
  grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
  grad.addColorStop(0.25, `rgba(${r}, ${g}, ${b}, 0.45)`);
  grad.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.75)`);
  grad.addColorStop(0.75, `rgba(${r}, ${g}, ${b}, 0.45)`);
  grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(x, y - height * 0.75, width, height * 1.5);

  ctx.fillStyle = midColor;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(x, y - height * 0.28, width, height * 0.56);

  ctx.fillStyle = coreColor;
  ctx.globalAlpha = 0.98;
  ctx.fillRect(x, y - height * 0.13, width, height * 0.26);
  ctx.restore();
}
