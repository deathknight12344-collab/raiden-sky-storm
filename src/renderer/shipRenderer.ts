import type { PlayerAfterimage } from '../game/gameState';
import type { ShipId } from '../game/types';
import { drawGlowSprite } from './glowCache';
import { spriteLoader } from './spriteLoader';

export const SHIP_GLOW_COLORS: Record<ShipId, string> = {
  valkyrie: '#38bdf8',
  crimson: '#f97316',
  emerald: '#4ade80',
  violet: '#c084fc',
  seraph: '#fbbf24',
};

/** Draws a sleek additive neon afterimage silhouette behind high-speed or FEVER fighters */
export function drawPlayerAfterimage(
  c: CanvasRenderingContext2D,
  type: ShipId,
  ghost: PlayerAfterimage
): void {
  const ratio = Math.max(0, ghost.life / Math.max(0.001, ghost.maxLife));
  c.save();
  c.translate(ghost.x, ghost.y);
  c.scale(1.04, 1.04 * (1 - Math.abs(ghost.bank) * 0.14));
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = ratio * 0.42;

  drawGlowSprite(c, ghost.color, -6, 0, 26, 0.72);

  const sprite = spriteLoader.getShipSprite(type);
  if (sprite) {
    const aspect = sprite.naturalHeight / Math.max(1, sprite.naturalWidth);
    const drawW = 64;
    const drawH = Math.min(58, drawW * aspect);
    c.drawImage(sprite, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
  } else {
    c.fillStyle = ghost.color;
    c.strokeStyle = '#ffffff';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(28, 0);
    c.lineTo(8, -8);
    c.lineTo(-4, -22);
    c.lineTo(-17, -15);
    c.lineTo(-12, 0);
    c.lineTo(-17, 15);
    c.lineTo(-4, 22);
    c.lineTo(8, 8);
    c.closePath();
    c.fill();
    c.stroke();
  }
  c.restore();
}

export function drawPlayerShip(
  c: CanvasRenderingContext2D,
  type: ShipId,
  x: number,
  y: number,
  bank = 0,
  time = 0,
  scale = 1,
  showCore = true,
  thrustBoost = 0,
  feverActive = false
): void {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale * (1 - Math.abs(bank) * 0.14));

  const boostScale = 1 + Math.max(0, thrustBoost) * 0.65 + (feverActive ? 0.35 : 0);
  const flameLen = (18 + Math.sin(time * 48) * 6) * boostScale;
  const glowColor = feverActive ? '#fde047' : SHIP_GLOW_COLORS[type] || '#38bdf8';

  // Multi-layer additive plasma thruster plume & exhaust glow
  c.save();
  c.globalCompositeOperation = 'lighter';
  drawGlowSprite(c, glowColor, -20 - flameLen * 0.25, 0, 24 + flameLen * 0.45, 0.72);
  const plumeGrad = c.createLinearGradient(-15, 0, -24 - flameLen * 1.45, 0);
  plumeGrad.addColorStop(0, '#ffffff');
  plumeGrad.addColorStop(0.32, glowColor);
  plumeGrad.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = plumeGrad;
  c.beginPath();
  c.moveTo(-15, -7);
  c.lineTo(-24 - flameLen * 1.45, 0);
  c.lineTo(-15, 7);
  c.closePath();
  c.fill();
  c.restore();

  const sprite = spriteLoader.getShipSprite(type);
  if (sprite) {
    const aspect = sprite.naturalHeight / Math.max(1, sprite.naturalWidth);
    const drawW = 64;
    const drawH = Math.min(58, drawW * aspect);
    c.drawImage(sprite, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
  } else if (type === 'valkyrie') {
    const fGrad = c.createLinearGradient(-16, 0, -16 - flameLen, 0);
    fGrad.addColorStop(0, '#ffffff');
    fGrad.addColorStop(0.4, '#38bdf8');
    fGrad.addColorStop(1, 'rgba(2,132,199,0)');
    c.fillStyle = fGrad;
    [-6, 6].forEach((oy) => {
      c.beginPath();
      c.moveTo(-16, oy - 3.2);
      c.lineTo(-18 - flameLen, oy);
      c.lineTo(-16, oy + 3.2);
      c.closePath();
      c.fill();
    });
    c.fillStyle = '#0ea5e9';
    c.beginPath();
    c.moveTo(10, -4);
    c.lineTo(2, -23);
    c.lineTo(-12, -19);
    c.lineTo(-4, -5);
    c.moveTo(10, 4);
    c.lineTo(2, 23);
    c.lineTo(-12, 19);
    c.lineTo(-4, 5);
    c.fill();
    const hullGrad = c.createLinearGradient(0, -16, 0, 16);
    hullGrad.addColorStop(0, '#f8fafc');
    hullGrad.addColorStop(0.5, '#cbd5e1');
    hullGrad.addColorStop(1, '#64748b');
    c.fillStyle = hullGrad;
    c.beginPath();
    c.moveTo(28, 0);
    c.lineTo(10, -7);
    c.lineTo(-2, -19);
    c.lineTo(-14, -15);
    c.lineTo(-10, -6);
    c.lineTo(-20, -9);
    c.lineTo(-17, 0);
    c.lineTo(-20, 9);
    c.lineTo(-10, 6);
    c.lineTo(-14, 15);
    c.lineTo(-2, 19);
    c.lineTo(10, 7);
    c.closePath();
    c.fill();
    c.strokeStyle = '#38bdf8';
    c.lineWidth = 1.4;
    c.stroke();
    const glass = c.createLinearGradient(4, -4, 16, 4);
    glass.addColorStop(0, '#bae6fd');
    glass.addColorStop(1, '#0284c7');
    c.fillStyle = glass;
    c.beginPath();
    c.ellipse(9, 0, 8, 3.3, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#7dd3fc';
    c.beginPath();
    c.arc(1, -21, 2, 0, Math.PI * 2);
    c.arc(1, 21, 2, 0, Math.PI * 2);
    c.fill();
  } else if (type === 'emerald') {
    const fGrad = c.createLinearGradient(-18, 0, -18 - flameLen, 0);
    fGrad.addColorStop(0, '#ffffff');
    fGrad.addColorStop(0.4, '#4ade80');
    fGrad.addColorStop(1, 'rgba(22,163,74,0)');
    c.fillStyle = fGrad;
    [-8, 8].forEach((oy) => {
      c.beginPath();
      c.moveTo(-16, oy - 3.2);
      c.lineTo(-18 - flameLen, oy);
      c.lineTo(-16, oy + 3.2);
      c.closePath();
      c.fill();
    });
    c.fillStyle = '#065f46';
    c.beginPath();
    c.moveTo(28, 0);
    c.lineTo(2, -24);
    c.lineTo(-18, -18);
    c.lineTo(-8, 0);
    c.lineTo(-18, 18);
    c.lineTo(2, 24);
    c.closePath();
    c.fill();
    c.strokeStyle = '#4ade80';
    c.lineWidth = 1.8;
    c.stroke();
    c.fillStyle = '#a7f3d0';
    c.beginPath();
    c.ellipse(8, 0, 8, 3, 0, 0, Math.PI * 2);
    c.fill();
  } else if (type === 'violet') {
    const fGrad = c.createLinearGradient(-18, 0, -18 - flameLen * 1.1, 0);
    fGrad.addColorStop(0, '#ffffff');
    fGrad.addColorStop(0.45, '#c084fc');
    fGrad.addColorStop(1, 'rgba(126,34,206,0)');
    c.fillStyle = fGrad;
    [-6, 6].forEach((oy) => {
      c.beginPath();
      c.moveTo(-16, oy - 3.6);
      c.lineTo(-20 - flameLen, oy);
      c.lineTo(-16, oy + 3.6);
      c.closePath();
      c.fill();
    });
    c.fillStyle = '#4c1d95';
    c.beginPath();
    c.moveTo(27, 0);
    c.lineTo(12, -8);
    c.lineTo(-2, -24);
    c.lineTo(-16, -14);
    c.lineTo(-12, 0);
    c.lineTo(-16, 14);
    c.lineTo(-2, 24);
    c.lineTo(12, 8);
    c.closePath();
    c.fill();
    c.strokeStyle = '#e879f9';
    c.lineWidth = 1.8;
    c.stroke();
    c.fillStyle = '#fde047';
    c.beginPath();
    c.ellipse(9, 0, 7.5, 3.2, 0, 0, Math.PI * 2);
    c.fill();
  } else if (type === 'seraph') {
    const fGrad = c.createLinearGradient(-20, 0, -20 - flameLen * 1.3, 0);
    fGrad.addColorStop(0, '#ffffff');
    fGrad.addColorStop(0.45, '#fbbf24');
    fGrad.addColorStop(1, 'rgba(245,158,11,0)');
    c.fillStyle = fGrad;
    [-9, 0, 9].forEach((oy) => {
      c.beginPath();
      c.moveTo(-17, oy - 3.2);
      c.lineTo(-22 - flameLen * 1.2, oy);
      c.lineTo(-17, oy + 3.2);
      c.closePath();
      c.fill();
    });
    c.fillStyle = '#fef3c7';
    c.beginPath();
    c.moveTo(30, 0);
    c.lineTo(8, -8);
    c.lineTo(-4, -26);
    c.lineTo(-16, -20);
    c.lineTo(-8, -8);
    c.lineTo(-22, -13);
    c.lineTo(-16, 0);
    c.lineTo(-22, 13);
    c.lineTo(-8, 8);
    c.lineTo(-16, 20);
    c.lineTo(-4, 26);
    c.lineTo(8, 8);
    c.closePath();
    c.fill();
    c.strokeStyle = '#f59e0b';
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = '#38bdf8';
    c.beginPath();
    c.ellipse(10, 0, 8.5, 3.5, 0, 0, Math.PI * 2);
    c.fill();
  } else {
    const fGrad = c.createLinearGradient(-18, 0, -18 - flameLen * 1.15, 0);
    fGrad.addColorStop(0, '#fef08a');
    fGrad.addColorStop(0.45, '#f97316');
    fGrad.addColorStop(1, 'rgba(220,38,38,0)');
    c.fillStyle = fGrad;
    [-7, 7].forEach((oy) => {
      c.beginPath();
      c.moveTo(-17, oy - 3.6);
      c.lineTo(-20 - flameLen * 1.15, oy);
      c.lineTo(-17, oy + 3.6);
      c.closePath();
      c.fill();
    });
    c.fillStyle = '#fbbf24';
    c.fillRect(4, -14, 14, 2.5);
    c.fillRect(4, 11.5, 14, 2.5);
    const hullGrad = c.createLinearGradient(-20, -20, 26, 20);
    hullGrad.addColorStop(0, '#ef4444');
    hullGrad.addColorStop(0.5, '#991b1b');
    hullGrad.addColorStop(1, '#1e293b');
    c.fillStyle = hullGrad;
    c.beginPath();
    c.moveTo(27, 0);
    c.lineTo(12, -6);
    c.lineTo(-4, -22);
    c.lineTo(-16, -20);
    c.lineTo(-12, -9);
    c.lineTo(-22, -12);
    c.lineTo(-18, -3);
    c.lineTo(-18, 3);
    c.lineTo(-22, 12);
    c.lineTo(-12, 9);
    c.lineTo(-16, 20);
    c.lineTo(-4, 22);
    c.lineTo(12, 6);
    c.closePath();
    c.fill();
    c.strokeStyle = '#fbbf24';
    c.lineWidth = 1.5;
    c.stroke();
    c.strokeStyle = '#f97316';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-10, -14);
    c.lineTo(6, -5);
    c.moveTo(-10, 14);
    c.lineTo(6, 5);
    c.stroke();
    const glass = c.createLinearGradient(4, -4, 16, 4);
    glass.addColorStop(0, '#fef08a');
    glass.addColorStop(1, '#ea580c');
    c.fillStyle = glass;
    c.beginPath();
    c.ellipse(8, 0, 7.5, 3.2, 0, 0, Math.PI * 2);
    c.fill();
  }

  if (showCore) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    drawGlowSprite(c, type === 'valkyrie' ? '#38bdf8' : '#34d399', 0, 0, 13, 0.82);
    c.restore();
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(0, 0, 4.2, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = type === 'valkyrie' ? '#38bdf8' : '#34d399';
    c.lineWidth = 2;
    c.stroke();
  }
  c.restore();
}
