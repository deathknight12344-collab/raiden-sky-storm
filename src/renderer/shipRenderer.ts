import type { PlayerAfterimage } from '../game/gameState';
import type { ShipId } from '../game/types';
import { drawAdditiveRing, drawGlowSprite } from './glowCache';
import { getSpriteDimensions, spriteLoader } from './spriteLoader';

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
  c.globalAlpha = ratio * 0.44;

  drawGlowSprite(c, ghost.color, -6, 0, 28, 0.72);

  const sprite = spriteLoader.getShipSprite(type);
  if (sprite) {
    const dim = getSpriteDimensions(sprite);
    const fit = Math.min(64 / dim.h, 58 / dim.w);
    const drawW = dim.w * fit;
    const drawH = dim.h * fit;
    c.save();
    c.rotate(Math.PI / 2);
    c.drawImage(sprite, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
    c.restore();
  } else {
    c.fillStyle = ghost.color;
    c.strokeStyle = '#ffffff';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(30, 0);
    c.lineTo(10, -8);
    c.lineTo(-4, -24);
    c.lineTo(-19, -16);
    c.lineTo(-13, 0);
    c.lineTo(-19, 16);
    c.lineTo(-4, 24);
    c.lineTo(10, 8);
    c.closePath();
    c.fill();
    c.stroke();
  }
  c.restore();
}

/** Helper: draws an additive layered plasma thruster plume with shock diamonds */
function drawThrusterPlume(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  halfW: number,
  color: string,
  feverActive: boolean
): void {
  const totalLen = len * (feverActive ? 1.85 : 1.0);
  const outerColor = feverActive ? '#fbbf24' : color;
  c.save();
  c.globalCompositeOperation = 'lighter';

  drawGlowSprite(c, outerColor, x - totalLen * 0.25, y, halfW * 3.4 + totalLen * 0.28, 0.72);

  // Outer plasma envelope
  const grad = c.createLinearGradient(x, y, x - totalLen, y);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.28, outerColor);
  grad.addColorStop(0.7, feverActive ? 'rgba(249,115,22,0.45)' : 'rgba(56,189,248,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = grad;
  c.beginPath();
  c.moveTo(x, y - halfW * 1.15);
  c.lineTo(x - totalLen, y);
  c.lineTo(x, y + halfW * 1.15);
  c.closePath();
  c.fill();

  // Inner white-hot supersonic core + shock diamond
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.moveTo(x + 1, y - halfW * 0.5);
  c.lineTo(x - totalLen * 0.52, y);
  c.lineTo(x + 1, y + halfW * 0.5);
  c.closePath();
  c.fill();

  if (feverActive) {
    // Secondary superheated golden shock ring
    c.fillStyle = 'rgba(254,240,138,0.85)';
    c.beginPath();
    c.moveTo(x - totalLen * 0.35, y);
    c.lineTo(x - totalLen * 0.52, y - halfW * 0.65);
    c.lineTo(x - totalLen * 0.72, y);
    c.lineTo(x - totalLen * 0.52, y + halfW * 0.65);
    c.closePath();
    c.fill();
  }
  c.restore();
}

/** Helper: draws glossy glass cockpit canopy with crisp specular glint */
function drawGlassCanopy(
  c: CanvasRenderingContext2D,
  cx: number,
  rx: number,
  ry: number,
  topColor: string,
  botColor: string,
  rimColor: string
): void {
  const glass = c.createLinearGradient(cx - rx * 0.4, -ry, cx + rx * 0.5, ry);
  glass.addColorStop(0, '#ffffff');
  glass.addColorStop(0.22, topColor);
  glass.addColorStop(0.78, botColor);
  glass.addColorStop(1, '#0f172a');
  c.fillStyle = glass;
  c.beginPath();
  c.ellipse(cx, 0, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = rimColor;
  c.lineWidth = 1.1;
  c.stroke();

  // Specular glass highlight arc
  c.fillStyle = 'rgba(255,255,255,0.82)';
  c.beginPath();
  c.ellipse(cx + rx * 0.14, -ry * 0.36, rx * 0.48, ry * 0.24, -0.15, 0, Math.PI * 2);
  c.fill();
}

/** Helper: draws pulsing Lv.5 additive energy wings */
function drawEnergyWings(
  c: CanvasRenderingContext2D,
  time: number,
  primaryColor: string,
  secondaryColor: string,
  spanY: number,
  backX: number,
  feathers = 2
): void {
  const pulse = Math.sin(time * 16) * 2.2;
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const dir of [-1, 1]) {
    for (let f = 0; f < feathers; f++) {
      const fOffset = f * 5;
      const tipY = dir * (spanY + pulse - f * 4);
      const tipX = backX - f * 7;
      const g = c.createLinearGradient(4, dir * 10, tipX, tipY);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.35, f === 0 ? primaryColor : secondaryColor);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(6 - fOffset, dir * 9);
      c.lineTo(tipX + 6, tipY);
      c.lineTo(tipX - 8, tipY * 0.86);
      c.lineTo(-10 - fOffset, dir * 12);
      c.closePath();
      c.fill();
    }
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
  feverActive = false,
  weaponLv = 1
): void {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale * (1 - Math.abs(bank) * 0.14));

  const lv = Math.max(1, Math.min(5, Math.floor(weaponLv)));
  const boostScale = 1 + Math.max(0, thrustBoost) * 0.65 + (feverActive ? 0.35 : 0);
  const flameLen = (19 + Math.sin(time * 48) * 5.5) * boostScale;
  const glowColor = feverActive ? '#fde047' : SHIP_GLOW_COLORS[type] || '#38bdf8';
  const wingSpread = lv >= 5 ? 4.5 : lv >= 3 ? 2.4 : 0;
  const hoverFloat = Math.sin(time * 9) * 1.4;

  // FEVER Overclock Golden Halo Backdrop
  if (feverActive) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    drawGlowSprite(c, '#fbbf24', 0, 0, 38 + Math.sin(time * 20) * 4, 0.58);
    c.restore();
    drawAdditiveRing(c, 0, 0, 29 + Math.sin(time * 18) * 2, '#fde047', 2.0, 0.78);
  }

  const sprite = spriteLoader.getShipSprite(type);
  if (sprite) {
    drawThrusterPlume(c, -17, -6, flameLen, 3.6, glowColor, feverActive);
    drawThrusterPlume(c, -17, 6, flameLen, 3.6, glowColor, feverActive);
    const dim = getSpriteDimensions(sprite);
    const fit = Math.min(64 / dim.h, 58 / dim.w);
    const drawW = dim.w * fit;
    const drawH = dim.h * fit;
    c.save();
    c.rotate(Math.PI / 2);
    c.drawImage(sprite, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
    c.restore();

    // Lv.1–5 floating wingmen using raiden_sub_mirror_drone / raiden_sub_plasma_pod
    const drawWingman = (
      kind: 'drone' | 'pod',
      wx: number,
      wy: number,
      size: number
    ): void => {
      const ws = spriteLoader.getWingmanSprite(kind);
      if (!ws) return;
      const wdim = getSpriteDimensions(ws);
      const wfit = Math.min(size / wdim.h, size / wdim.w);
      const ww = wdim.w * wfit;
      const wh = wdim.h * wfit;
      c.save();
      c.translate(wx, wy);
      c.rotate(Math.PI / 2);
      c.drawImage(ws, -ww * 0.5, -wh * 0.5, ww, wh);
      c.restore();
    };

    if (lv >= 5) {
      for (const dir of [-1, 1]) {
        drawWingman('drone', -4, dir * (27 + hoverFloat), 22);
        drawWingman('pod', -14, dir * (38 - hoverFloat), 17);
      }
    } else if (lv >= 3) {
      for (const dir of [-1, 1]) {
        drawWingman('drone', -4, dir * (28 + hoverFloat), 22);
      }
    } else {
      for (const dir of [-1, 1]) {
        drawWingman('pod', -6, dir * (26 + hoverFloat), 18);
      }
    }
  } else if (type === 'valkyrie') {
    // ================= 1. 蒼穹幻影 (Aerospace Precision Interceptor) =================
    if (lv >= 5) {
      drawEnergyWings(c, time, '#38bdf8', '#7dd3fc', 34, -22, 2);
    }
    // Dual vectored plasma thrusters (plus center overdrive nozzle at Lv.3+)
    drawThrusterPlume(c, -17, -6.5, flameLen, 3.6, '#38bdf8', feverActive);
    drawThrusterPlume(c, -17, 6.5, flameLen, 3.6, '#38bdf8', feverActive);
    if (lv >= 3 || feverActive) {
      drawThrusterPlume(c, -19, 0, flameLen * 1.25, 4.2, '#7dd3fc', feverActive);
    }

    // Lv.3+ Floating Aero-Flaps & Twin Underwing Rail-Barrels
    if (lv >= 3) {
      const podY = 23 + wingSpread + hoverFloat * 0.6;
      for (const dir of [-1, 1]) {
        // Energy tether linking floating sub-wing to main hull
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = 'rgba(56,189,248,0.75)';
        c.lineWidth = 1.6;
        c.beginPath();
        c.moveTo(-2, dir * 16);
        c.lineTo(-4, dir * podY);
        c.stroke();
        c.restore();

        // Floating sub-wing armor pod
        c.fillStyle = '#0c4a6e';
        c.strokeStyle = '#38bdf8';
        c.lineWidth = 1.3;
        c.beginPath();
        c.moveTo(14, dir * (podY - 1.5));
        c.lineTo(-2, dir * (podY + 4.5));
        c.lineTo(-14, dir * (podY + 2));
        c.lineTo(-8, dir * (podY - 2.5));
        c.closePath();
        c.fill();
        c.stroke();

        // Glowing rail barrel
        c.fillStyle = '#e0f2fe';
        c.fillRect(6, dir * (podY - 1.2) - 1.1, lv >= 5 ? 16 : 11, 2.2);
        c.save();
        c.globalCompositeOperation = 'lighter';
        drawGlowSprite(c, '#38bdf8', lv >= 5 ? 21 : 16, dir * (podY - 1.2), 6.5, 0.85);
        c.restore();
      }
    }

    // Back swept cobalt armor sub-wings
    c.fillStyle = '#0369a1';
    c.strokeStyle = '#38bdf8';
    c.lineWidth = 1.2;
    for (const dir of [-1, 1]) {
      c.beginPath();
      c.moveTo(13, dir * 4);
      c.lineTo(1, dir * (22 + wingSpread * 0.5));
      c.lineTo(-14, dir * (18 + wingSpread * 0.4));
      c.lineTo(-6, dir * 5);
      c.closePath();
      c.fill();
      c.stroke();
    }

    // Layered sculpted titanium main fuselage
    const hullGrad = c.createLinearGradient(0, -18, 0, 18);
    hullGrad.addColorStop(0, '#f8fafc');
    hullGrad.addColorStop(0.45, '#cbd5e1');
    hullGrad.addColorStop(0.85, '#64748b');
    hullGrad.addColorStop(1, '#334155');
    c.fillStyle = hullGrad;
    c.beginPath();
    c.moveTo(31, 0);
    c.lineTo(14, -6.5);
    c.lineTo(1, -19 - wingSpread * 0.4);
    c.lineTo(-13, -15 - wingSpread * 0.3);
    c.lineTo(-10, -6.5);
    c.lineTo(-21, -9.5);
    c.lineTo(-17, 0);
    c.lineTo(-21, 9.5);
    c.lineTo(-10, 6.5);
    c.lineTo(-13, 15 + wingSpread * 0.3);
    c.lineTo(1, 19 + wingSpread * 0.4);
    c.lineTo(14, 6.5);
    c.closePath();
    c.fill();
    c.strokeStyle = feverActive ? '#fde047' : '#38bdf8';
    c.lineWidth = 1.4;
    c.stroke();

    // Upper bevel highlight plate (3D armor depth)
    c.fillStyle = 'rgba(255,255,255,0.45)';
    c.beginPath();
    c.moveTo(28, 0);
    c.lineTo(10, -5);
    c.lineTo(-8, -4.5);
    c.lineTo(-14, 0);
    c.lineTo(-8, 1.5);
    c.closePath();
    c.fill();

    // Glowing cyan energy circuit veins
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = '#7dd3fc';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(19, 0);
    c.lineTo(6, -13);
    c.lineTo(-9, -11);
    c.moveTo(19, 0);
    c.lineTo(6, 13);
    c.lineTo(-9, 11);
    c.stroke();
    c.restore();

    // Forward nose twin laser needles at Lv.5
    if (lv >= 5) {
      c.fillStyle = '#bae6fd';
      c.fillRect(14, -5.5, 16, 1.8);
      c.fillRect(14, 3.7, 16, 1.8);
    }

    drawGlassCanopy(c, 9.5, 8.2, 3.4, '#bae6fd', '#0284c7', '#e0f2fe');
  } else if (type === 'emerald') {
    // ================= 3. 翠綠幽靈 (Stealth Cyber-Phantom Delta) =================
    if (lv >= 5) {
      drawEnergyWings(c, time, '#4ade80', '#2dd4bf', 35, -20, 2);
    }
    drawThrusterPlume(c, -16, -8, flameLen * 1.05, 3.4, '#4ade80', feverActive);
    drawThrusterPlume(c, -16, 8, flameLen * 1.05, 3.4, '#4ade80', feverActive);
    if (lv >= 3 || feverActive) {
      drawThrusterPlume(c, -12, 0, flameLen * 1.15, 3.5, '#2dd4bf', feverActive);
    }

    // Lv.3+ Detached Floating Prism Bit-Wings
    if (lv >= 3) {
      const bitY = 24 + wingSpread + hoverFloat;
      for (const dir of [-1, 1]) {
        c.fillStyle = '#064e3b';
        c.strokeStyle = '#4ade80';
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(16, dir * (bitY - 2));
        c.lineTo(0, dir * (bitY + 4));
        c.lineTo(-14, dir * bitY);
        c.lineTo(-3, dir * (bitY - 4));
        c.closePath();
        c.fill();
        c.stroke();

        c.save();
        c.globalCompositeOperation = 'lighter';
        drawGlowSprite(c, '#4ade80', 14, dir * (bitY - 2), lv >= 5 ? 8 : 5.5, 0.9);
        c.restore();
      }
    }

    // Deep obsidian-emerald lower stealth wing
    const hullGrad = c.createLinearGradient(-18, -24, 28, 24);
    hullGrad.addColorStop(0, '#047857');
    hullGrad.addColorStop(0.5, '#064e3b');
    hullGrad.addColorStop(1, '#022c22');
    c.fillStyle = hullGrad;
    c.beginPath();
    c.moveTo(31, 0);
    c.lineTo(7, -11);
    c.lineTo(14, -20 - wingSpread * 0.5);
    c.lineTo(-2, -25 - wingSpread * 0.5);
    c.lineTo(-20, -18);
    c.lineTo(-10, -4);
    c.lineTo(-15, 0);
    c.lineTo(-10, 4);
    c.lineTo(-20, 18);
    c.lineTo(-2, 25 + wingSpread * 0.5);
    c.lineTo(14, 20 + wingSpread * 0.5);
    c.lineTo(7, 11);
    c.closePath();
    c.fill();
    c.strokeStyle = feverActive ? '#fde047' : '#4ade80';
    c.lineWidth = 1.6;
    c.stroke();

    // Faceted stealth upper armor spine
    c.fillStyle = '#10b981';
    c.beginPath();
    c.moveTo(26, 0);
    c.lineTo(4, -7);
    c.lineTo(-12, -12);
    c.lineTo(-8, 0);
    c.lineTo(-12, 12);
    c.lineTo(4, 7);
    c.closePath();
    c.fill();

    // Glowing cyber-mint energy conduits
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = '#86efac';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(22, 0);
    c.lineTo(3, -17);
    c.lineTo(-13, -15);
    c.moveTo(22, 0);
    c.lineTo(3, 17);
    c.lineTo(-13, 15);
    c.stroke();
    c.restore();

    drawGlassCanopy(c, 8.5, 8.2, 3.1, '#bbf7d0', '#059669', '#86efac');
  } else if (type === 'violet') {
    // ================= 4. 紫電雷神 (Twin-Prong Tesla Rail-Interceptor) =================
    if (lv >= 5) {
      drawEnergyWings(c, time, '#e879f9', '#a855f7', 35, -22, 2);
    }
    drawThrusterPlume(c, -17, -6.5, flameLen * 1.12, 3.8, '#c084fc', feverActive);
    drawThrusterPlume(c, -17, 6.5, flameLen * 1.12, 3.8, '#c084fc', feverActive);

    // Lv.3+ Floating Tesla Pylons with crackling arc lines
    if (lv >= 3) {
      const py = 24 + wingSpread + hoverFloat * 0.7;
      for (const dir of [-1, 1]) {
        c.fillStyle = '#3b0764';
        c.strokeStyle = '#e879f9';
        c.lineWidth = 1.4;
        c.beginPath();
        c.roundRect(-10, dir * py - 3, 24, 6, 3);
        c.fill();
        c.stroke();

        // Live Tesla coil arc from hull to pylon
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = '#f0abfc';
        c.lineWidth = 1.6;
        const jx = Math.sin(time * 36 + dir) * 4;
        c.beginPath();
        c.moveTo(0, dir * 15);
        c.lineTo(jx, dir * (py - 5));
        c.lineTo(14, dir * py);
        c.stroke();
        drawGlowSprite(c, '#e879f9', 15, dir * py, lv >= 5 ? 9 : 6, 0.92);
        c.restore();
      }
    }

    // Layered dark-indigo/royal-violet wing armor
    const hullGrad = c.createLinearGradient(-20, -24, 28, 24);
    hullGrad.addColorStop(0, '#7e22ce');
    hullGrad.addColorStop(0.5, '#4c1d95');
    hullGrad.addColorStop(1, '#1e1b4b');
    c.fillStyle = hullGrad;
    c.beginPath();
    c.moveTo(28, -4.5);
    c.lineTo(16, -8);
    c.lineTo(-2, -24 - wingSpread * 0.4);
    c.lineTo(-18, -16);
    c.lineTo(-13, 0);
    c.lineTo(-18, 16);
    c.lineTo(-2, 24 + wingSpread * 0.4);
    c.lineTo(16, 8);
    c.lineTo(28, 4.5);
    c.lineTo(20, 2.5);
    c.lineTo(20, -2.5);
    c.closePath();
    c.fill();
    c.strokeStyle = feverActive ? '#fde047' : '#e879f9';
    c.lineWidth = 1.6;
    c.stroke();

    // Forward electromagnetic Tesla prongs
    c.fillStyle = '#f5d0fe';
    const prongLen = lv >= 5 ? 16 : 11;
    c.fillRect(16, -6.5, prongLen, 2.4);
    c.fillRect(16, 4.1, prongLen, 2.4);

    // Ionized plasma core arc between forward prongs
    c.save();
    c.globalCompositeOperation = 'lighter';
    drawGlowSprite(c, '#e879f9', 22 + prongLen * 0.5, 0, 7 + Math.sin(time * 30) * 2, 0.78);
    c.strokeStyle = '#ffffff';
    c.lineWidth = 1.3;
    c.beginPath();
    c.moveTo(18 + prongLen, -5);
    c.lineTo(20 + prongLen + Math.sin(time * 42) * 2.5, 0);
    c.lineTo(18 + prongLen, 5);
    c.stroke();
    c.restore();

    drawGlassCanopy(c, 7.5, 7.6, 3.2, '#fef08a', '#a855f7', '#f0abfc');
  } else if (type === 'seraph') {
    // ================= 5. 黃金女武神 (Celestial Six-Winged Archangel) =================
    if (lv >= 5) {
      drawEnergyWings(c, time, '#fde047', '#38bdf8', 38, -24, 3);
    }
    // Triple celestial golden-white thrusters
    drawThrusterPlume(c, -18, -9.5, flameLen * 1.15, 3.4, '#fbbf24', feverActive);
    drawThrusterPlume(c, -18, 0, flameLen * 1.38, 4.4, '#fde047', feverActive);
    drawThrusterPlume(c, -18, 9.5, flameLen * 1.15, 3.4, '#fbbf24', feverActive);

    // Rotating sacred golden halo ring behind wings at Lv.3+
    if (lv >= 3) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.rotate(time * 2.4);
      c.strokeStyle = 'rgba(253,224,71,0.72)';
      c.lineWidth = 1.8;
      c.setLineDash([8, 6]);
      c.beginPath();
      c.arc(-4, 0, 22 + wingSpread * 0.8, 0, Math.PI * 2);
      c.stroke();
      c.restore();

      // Secondary feathered golden sub-wings + gilded lances
      const subY = 24 + wingSpread + hoverFloat * 0.6;
      for (const dir of [-1, 1]) {
        c.fillStyle = '#fef3c7';
        c.strokeStyle = '#f59e0b';
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(16, dir * (subY - 3));
        c.lineTo(-4, dir * (subY + 5));
        c.lineTo(-18, dir * (subY + 1));
        c.lineTo(-6, dir * (subY - 4));
        c.closePath();
        c.fill();
        c.stroke();
        c.save();
        c.globalCompositeOperation = 'lighter';
        drawGlowSprite(c, '#38bdf8', 15, dir * (subY - 3), 7, 0.85);
        c.restore();
      }
    }

    // Pearl-white & burnished-gold layered cathedral armor
    const hullGrad = c.createLinearGradient(0, -26, 0, 26);
    hullGrad.addColorStop(0, '#fffbeb');
    hullGrad.addColorStop(0.5, '#fef3c7');
    hullGrad.addColorStop(1, '#d97706');
    c.fillStyle = hullGrad;
    c.beginPath();
    c.moveTo(33, 0);
    c.lineTo(11, -8);
    c.lineTo(-3, -27 - wingSpread * 0.4);
    c.lineTo(-18, -21);
    c.lineTo(-9, -8);
    c.lineTo(-23, -13);
    c.lineTo(-17, 0);
    c.lineTo(-23, 13);
    c.lineTo(-9, 8);
    c.lineTo(-18, 21);
    c.lineTo(-3, 27 + wingSpread * 0.4);
    c.lineTo(11, 8);
    c.closePath();
    c.fill();
    c.strokeStyle = '#f59e0b';
    c.lineWidth = 1.8;
    c.stroke();

    // Inner gold filigree armor spine
    c.fillStyle = '#fbbf24';
    c.beginPath();
    c.moveTo(25, 0);
    c.lineTo(6, -5.5);
    c.lineTo(-12, -14);
    c.lineTo(-9, 0);
    c.lineTo(-12, 14);
    c.lineTo(6, 5.5);
    c.closePath();
    c.fill();

    // Glowing azure-gold divine circuit lines
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = '#7dd3fc';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(20, 0);
    c.lineTo(2, -19);
    c.moveTo(20, 0);
    c.lineTo(2, 19);
    c.stroke();
    c.restore();

    drawGlassCanopy(c, 10.5, 8.8, 3.6, '#bae6fd', '#0284c7', '#fde047');
  } else {
    // ================= 2. 赤紅獵隼 (Heavy Crimson Assault Striker) =================
    if (lv >= 5) {
      drawEnergyWings(c, time, '#f97316', '#fde047', 35, -22, 2);
    }
    drawThrusterPlume(c, -18, -7.5, flameLen * 1.15, 4.0, '#f97316', feverActive);
    drawThrusterPlume(c, -18, 7.5, flameLen * 1.15, 4.0, '#f97316', feverActive);

    // Lv.3+ Unfolding Heavy Shoulder Missile Pods & Twin Rotary Cannons
    if (lv >= 3) {
      const podY = 22 + wingSpread + hoverFloat * 0.5;
      for (const dir of [-1, 1]) {
        c.fillStyle = '#450a0a';
        c.strokeStyle = '#fbbf24';
        c.lineWidth = 1.4;
        c.beginPath();
        c.roundRect(-12, dir * podY - 4, 22, 8, 2.5);
        c.fill();
        c.stroke();

        // Twin heavy rotary barrels
        c.fillStyle = '#fbbf24';
        c.fillRect(8, dir * podY - 2.6, lv >= 5 ? 16 : 11, 2);
        c.fillRect(8, dir * podY + 0.8, lv >= 5 ? 16 : 11, 2);
        c.save();
        c.globalCompositeOperation = 'lighter';
        drawGlowSprite(c, '#fb923c', lv >= 5 ? 23 : 18, dir * podY, 7, 0.85);
        c.restore();
      }
    }

    // Forward assault gold-plated cannon rails
    c.fillStyle = '#fbbf24';
    c.fillRect(6, -15, 16, 2.8);
    c.fillRect(6, 12.2, 16, 2.8);

    // Layered crimson & gunmetal heavy hull
    const hullGrad = c.createLinearGradient(-22, -22, 28, 22);
    hullGrad.addColorStop(0, '#ef4444');
    hullGrad.addColorStop(0.5, '#991b1b');
    hullGrad.addColorStop(1, '#1e293b');
    c.fillStyle = hullGrad;
    c.beginPath();
    c.moveTo(30, 0);
    c.lineTo(13, -7);
    c.lineTo(-3, -23 - wingSpread * 0.4);
    c.lineTo(-17, -20);
    c.lineTo(-13, -9);
    c.lineTo(-23, -12);
    c.lineTo(-18, -3);
    c.lineTo(-18, 3);
    c.lineTo(-23, 12);
    c.lineTo(-13, 9);
    c.lineTo(-17, 20);
    c.lineTo(-3, 23 + wingSpread * 0.4);
    c.lineTo(13, 7);
    c.closePath();
    c.fill();
    c.strokeStyle = '#fbbf24';
    c.lineWidth = 1.6;
    c.stroke();

    // Secondary raised dorsal armor plate
    c.fillStyle = '#dc2626';
    c.beginPath();
    c.moveTo(22, 0);
    c.lineTo(6, -5.5);
    c.lineTo(-11, -13);
    c.lineTo(-9, 0);
    c.lineTo(-11, 13);
    c.lineTo(6, 5.5);
    c.closePath();
    c.fill();

    // Glowing magma circuit ribs
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = '#fb923c';
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(-11, -14);
    c.lineTo(7, -5);
    c.moveTo(-11, 14);
    c.lineTo(7, 5);
    c.stroke();
    c.restore();

    drawGlassCanopy(c, 8.5, 7.8, 3.3, '#fef08a', '#ea580c', '#fde047');
  }

  // Central Hitbox Reactor Core (crisp arcade bullet-hell readability)
  if (showCore) {
    const coreColor = feverActive
      ? '#fde047'
      : type === 'valkyrie'
        ? '#38bdf8'
        : type === 'crimson'
          ? '#fb923c'
          : type === 'violet'
            ? '#e879f9'
            : type === 'seraph'
              ? '#fbbf24'
              : '#34d399';
    c.save();
    c.globalCompositeOperation = 'lighter';
    drawGlowSprite(c, coreColor, 0, 0, 13 + Math.sin(time * 22) * 1.5, 0.78);
    c.restore();
    // High-contrast dark rim -> neon ring -> crisp white pinpoint core
    c.fillStyle = '#020617';
    c.beginPath();
    c.arc(0, 0, 6.0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(0, 0, 3.8, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = coreColor;
    c.lineWidth = 2.2;
    c.stroke();
  }
  c.restore();
}
