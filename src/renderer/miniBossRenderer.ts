import { CANVAS_W } from '../config/constants';
import type { GameState, MiniBossState } from '../game/gameState';
import { drawAdditiveRing, drawGlowSprite } from './glowCache';

function drawWarshipThruster(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  halfH: number,
  color: string,
  t: number
): void {
  const pulse = len * (0.82 + 0.32 * Math.abs(Math.sin(t * 28 + y)));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawGlowSprite(ctx, color, x + pulse * 0.35, y, halfH * 3.1, 0.65);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - halfH);
  ctx.lineTo(x + pulse, y);
  ctx.lineTo(x, y + halfH);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(x, y - halfH * 0.45);
  ctx.lineTo(x + pulse * 0.55, y);
  ctx.lineTo(x, y + halfH * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawMiniBoss(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  mb: MiniBossState
): void {
  const flash = mb.hitFlash > 0;
  const hullMain = flash ? '#ffffff' : '#1e293b';
  const hullMid = flash ? '#fef08a' : '#334155';
  const trim = flash ? '#ffffff' : mb.color;
  const accent = mb.accent;

  ctx.save();
  ctx.translate(mb.x, mb.y);

  // Pulsing golden bounty target reticle behind the warship
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.rotate(state.time * 1.4);
  ctx.strokeStyle = 'rgba(251,191,36,0.45)';
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(mb.w, mb.h) * 0.56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Rear thrusters
  drawWarshipThruster(ctx, mb.w * 0.45, -18, 28, 7, trim, mb.t);
  drawWarshipThruster(ctx, mb.w * 0.45, 18, 28, 7, trim, mb.t);
  drawWarshipThruster(ctx, mb.w * 0.48, 0, 36, 9, accent, mb.t);

  if (mb.archetype === 'twin_laser') {
    // Twin-barrel catamaran laser frigate
    ctx.fillStyle = hullMain;
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2.4;

    // Upper & lower laser prongs
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-60, dir * 24);
      ctx.lineTo(28, dir * 34);
      ctx.lineTo(54, dir * 22);
      ctx.lineTo(44, dir * 10);
      ctx.lineTo(-42, dir * 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing laser emitter tips
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawGlowSprite(ctx, '#38bdf8', -58, dir * 22, 16, 0.85);
      ctx.restore();
    }

    // Center command bridge
    ctx.fillStyle = hullMid;
    ctx.beginPath();
    ctx.roundRect(-24, -18, 66, 36, 8);
    ctx.fill();
    ctx.stroke();
  } else if (mb.archetype === 'aegis_carrier') {
    // Hex-armored assault carrier
    ctx.fillStyle = hullMain;
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-62, 0);
    ctx.lineTo(-34, -40);
    ctx.lineTo(36, -42);
    ctx.lineTo(62, -20);
    ctx.lineTo(62, 20);
    ctx.lineTo(36, 42);
    ctx.lineTo(-34, 40);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = hullMid;
    ctx.beginPath();
    ctx.roundRect(-36, -24, 72, 48, 10);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else if (mb.archetype === 'plasma_destroyer') {
    // Aggressive swept-wing destroyer
    ctx.fillStyle = hullMain;
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-62, 0);
    ctx.lineTo(-10, -38);
    ctx.lineTo(44, -32);
    ctx.lineTo(28, -12);
    ctx.lineTo(58, 0);
    ctx.lineTo(28, 12);
    ctx.lineTo(44, 32);
    ctx.lineTo(-10, 38);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = hullMid;
    ctx.beginPath();
    ctx.moveTo(-42, 0);
    ctx.lineTo(8, -16);
    ctx.lineTo(34, 0);
    ctx.lineTo(8, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // heavy_cruiser: Armored dual-wing cruiser
    ctx.fillStyle = hullMain;
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-62, -10);
    ctx.lineTo(-22, -40);
    ctx.lineTo(36, -34);
    ctx.lineTo(58, -16);
    ctx.lineTo(58, 16);
    ctx.lineTo(36, 34);
    ctx.lineTo(-22, 40);
    ctx.lineTo(-62, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Armor deck plating + heavy cannon barrels
    ctx.fillStyle = hullMid;
    ctx.fillRect(-48, -22, 22, 8);
    ctx.fillRect(-48, 14, 22, 8);
    ctx.beginPath();
    ctx.roundRect(-24, -20, 64, 40, 6);
    ctx.fill();
    ctx.stroke();
  }

  // Glowing central power reactor core
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawGlowSprite(ctx, accent, -6, 0, 26 + Math.sin(mb.t * 14) * 3, 0.9);
  ctx.restore();
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(-6, 0, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-8, -2, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Independent Energy Shield Bubble
  if (mb.shield > 0) {
    const shieldPulse = Math.sin(mb.t * 10) * 2.5;
    const rx = mb.w * 0.62 + shieldPulse;
    const ry = mb.h * 0.66 + shieldPulse;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle =
      mb.shieldFlash > 0 ? 'rgba(186,230,253,0.42)' : 'rgba(56,189,248,0.16)';
    ctx.strokeStyle = mb.shieldFlash > 0 ? '#ffffff' : '#38bdf8';
    ctx.lineWidth = mb.shieldFlash > 0 ? 4 : 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    drawAdditiveRing(ctx, 0, 0, Math.min(rx, ry) * 0.85, '#7dd3fc', 1.4, 0.45);
  }

  // Compact local HP + Shield bar under the ship
  const bw = 96;
  const by = mb.h * 0.5 + 12;
  ctx.fillStyle = 'rgba(2,6,23,0.78)';
  ctx.fillRect(-bw / 2, by, bw, 6);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(-bw / 2, by, bw * Math.max(0, mb.hp / mb.maxHp), 6);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(-bw / 2, by, bw, 6);

  if (mb.shield > 0) {
    ctx.fillStyle = 'rgba(2,6,23,0.78)';
    ctx.fillRect(-bw / 2, by + 8, bw, 4);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-bw / 2, by + 8, bw * Math.max(0, mb.shield / mb.maxShield), 4);
  }

  ctx.restore();
}

export function drawMiniBossHud(ctx: CanvasRenderingContext2D, state: GameState): void {
  const mb = state.miniBoss;
  if (!mb || mb.retreating) return;

  const w = 360;
  const x = (CANVAS_W - w) / 2;
  const y = 42;
  const urgent = mb.timeLeft <= 5.0;

  ctx.save();
  // Dark translucent bounty plate
  ctx.fillStyle = 'rgba(7, 13, 28, 0.86)';
  ctx.beginPath();
  ctx.roundRect(x - 10, y - 4, w + 20, 46, 10);
  ctx.fill();
  ctx.strokeStyle = urgent && Math.floor(state.time * 12) % 2 === 0 ? '#ef4444' : '#f59e0b';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Header: Warship name + 15s countdown timer
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText(`🎯 懸賞精英艦：${mb.name}`, x, y);

  ctx.textAlign = 'right';
  ctx.fillStyle = urgent ? '#f87171' : '#38bdf8';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText(`⏱ ${mb.timeLeft.toFixed(1)}s`, x + w, y);

  // Independent HP Bar
  const hpY = y + 17;
  const hpPct = Math.max(0, Math.min(1, mb.hp / mb.maxHp));
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.fillRect(x, hpY, w, 10);
  const hpGrad = ctx.createLinearGradient(x, hpY, x + w, hpY);
  hpGrad.addColorStop(0, '#ef4444');
  hpGrad.addColorStop(0.5, '#f59e0b');
  hpGrad.addColorStop(1, '#fde047');
  ctx.fillStyle = hpGrad;
  ctx.fillRect(x, hpY, w * hpPct, 10);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, hpY, w, 10);

  // Independent Shield Bar
  const shY = y + 30;
  const shPct = mb.maxShield > 0 ? Math.max(0, Math.min(1, mb.shield / mb.maxShield)) : 0;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.fillRect(x, shY, w, 6);
  if (shPct > 0) {
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(x, shY, w * shPct, 6);
  }
  ctx.strokeStyle = 'rgba(56,189,248,0.5)';
  ctx.strokeRect(x, shY, w, 6);

  ctx.restore();
}
