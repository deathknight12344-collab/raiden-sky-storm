const SPRITE_SIZE = 64;

const glowSpriteCache = new Map<string, HTMLCanvasElement>();

export function parseHexToRgb(color: string): [number, number, number] {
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
 * Returns a cached 64x64 multi-stop radial neon bloom canvas for a color.
 * Drawing via `drawImage` with `globalCompositeOperation = 'lighter'` yields
 * arcade-grade additive luminescence at locked 60 FPS on mobile and desktop.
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
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    grad.addColorStop(0.18, `rgba(${r}, ${g}, ${b}, 0.92)`);
    grad.addColorStop(0.48, `rgba(${r}, ${g}, ${b}, 0.36)`);
    grad.addColorStop(0.78, `rgba(${r}, ${g}, ${b}, 0.10)`);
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

const smokeSpriteCache = new Map<string, HTMLCanvasElement>();

/**
 * Returns a cached 64x64 soft translucent multi-stop radial smoke puff canvas.
 * Renders volumetric semi-transparent explosion smoke at 60 FPS with zero shadowBlur.
 */
export function getSmokeSprite(color: string): HTMLCanvasElement {
  let cached = smokeSpriteCache.get(color);
  if (cached) return cached;

  const off = document.createElement('canvas');
  off.width = SPRITE_SIZE;
  off.height = SPRITE_SIZE;
  const sctx = off.getContext('2d');
  if (sctx) {
    const half = SPRITE_SIZE / 2;
    const [r, g, b] = parseHexToRgb(color);
    const grad = sctx.createRadialGradient(half * 0.88, half * 0.88, 2, half, half, half);
    grad.addColorStop(0, `rgba(${Math.min(255, r + 28)}, ${Math.min(255, g + 28)}, ${Math.min(255, b + 32)}, 0.72)`);
    grad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, 0.52)`);
    grad.addColorStop(0.78, `rgba(${Math.max(0, r - 18)}, ${Math.max(0, g - 18)}, ${Math.max(0, b - 18)}, 0.22)`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  }
  smokeSpriteCache.set(color, off);
  return off;
}

export function drawSmokeSprite(
  ctx: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  radius: number,
  alpha = 1
): void {
  if (radius <= 0.5 || alpha <= 0.01) return;
  const sprite = getSmokeSprite(color);
  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = prevAlpha * alpha;
  ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalAlpha = prevAlpha;
}

export function drawAdditiveRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  lineWidth = 3,
  alpha = 0.9
): void {
  if (radius <= 0.5 || alpha <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  ctx.globalAlpha = alpha * 0.35;
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth * 3.1;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.globalAlpha = alpha * 0.85;
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth * 1.3;
  ctx.stroke();

  ctx.globalAlpha = alpha;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1, lineWidth * 0.45);
  ctx.stroke();
  ctx.restore();
}

export function drawMuzzleFlash(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  intensity: number
): void {
  if (intensity <= 0.02) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const r = 18 + intensity * 16;
  drawGlowSprite(ctx, color, x, y, r, intensity * 0.92);

  // Horizontal & vertical arcade starburst spikes
  ctx.globalAlpha = intensity * 0.95;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - 6, y);
  ctx.lineTo(x + 2, y - 3 - intensity * 4);
  ctx.lineTo(x + 18 + intensity * 14, y);
  ctx.lineTo(x + 2, y + 3 + intensity * 4);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(x - 3, y);
  ctx.lineTo(x + 2, y - 8 - intensity * 6);
  ctx.lineTo(x + 8 + intensity * 7, y);
  ctx.lineTo(x + 2, y + 8 + intensity * 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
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
  const grad = ctx.createLinearGradient(0, y - height * 0.88, 0, y + height * 0.88);
  grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
  grad.addColorStop(0.22, `rgba(${r}, ${g}, ${b}, 0.42)`);
  grad.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.82)`);
  grad.addColorStop(0.78, `rgba(${r}, ${g}, ${b}, 0.42)`);
  grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(x, y - height * 0.88, width, height * 1.76);

  ctx.fillStyle = midColor;
  ctx.globalAlpha = 0.88;
  ctx.fillRect(x, y - height * 0.3, width, height * 0.6);

  ctx.fillStyle = coreColor;
  ctx.globalAlpha = 0.98;
  ctx.fillRect(x, y - height * 0.14, width, height * 0.28);
  ctx.restore();
}
