import { CANVAS_H, CANVAS_W } from '../config/constants';
import { getOrbitPodPositions } from '../entities/player';
import type { GamePools } from '../entities/pools';
import type { BackgroundProps, GameState } from '../game/gameState';
import { getTacticalDronePositions } from '../systems/tacticalChipSystem';
import { drawBackground, drawForegroundAtmosphere } from './backgroundRenderer';
import { drawBossDreadnought } from './bossRenderer';
import {
  drawActiveUlt,
  drawChromaticShockFlash,
  drawEnemyBullets,
  drawHazards,
  drawHudAndOverlays,
  drawItems,
  drawLightningArcs,
  drawParticlesAndShockwaves,
  drawPlayerBullets,
  drawRadialImpactFlash,
} from './effectsRenderer';
import { drawEnemy } from './enemyRenderer';
import { drawAdditiveRing, drawGlowSprite, drawMuzzleFlash } from './glowCache';
import { drawMiniBoss } from './miniBossRenderer';
import { drawPlayerAfterimage, drawPlayerShip } from './shipRenderer';

export class GameRenderer {
  private readonly ctx: CanvasRenderingContext2D;

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
  }

  draw(state: GameState, pools: GamePools, bg: BackgroundProps): void {
    const ctx = this.ctx;
    ctx.save();
    // High-tension arcade camera shake + micro zoom kick + slight rotational punch on heavy impacts
    if (state.shake > 0.05 || state.cameraZoomKick > 0.0005) {
      const mag = state.shake;
      const ox = (Math.random() - 0.5) * mag * 1.15;
      const oy = (Math.random() - 0.5) * mag * 1.15;
      const zoom = 1 + state.cameraZoomKick;
      const tilt = mag > 10 ? (Math.random() - 0.5) * Math.min(0.016, (mag - 10) * 0.00075) : 0;
      ctx.translate(CANVAS_W * 0.5 + ox, CANVAS_H * 0.5 + oy);
      if (tilt !== 0) ctx.rotate(tilt);
      if (zoom !== 1) ctx.scale(zoom, zoom);
      ctx.translate(-CANVAS_W * 0.5, -CANVAS_H * 0.5);
    }

    // Layer 1 & 2: Far atmospheric glow + Mid-ground 20-stage parallax silhouettes
    drawBackground(ctx, state, bg);
    drawHazards(ctx, state, pools);
    drawItems(ctx, pools);
    drawPlayerBullets(ctx, pools);

    pools.enemies.forEachActive((e) => drawEnemy(ctx, state, e));
    if (state.miniBoss) {
      drawMiniBoss(ctx, state, state.miniBoss);
    }
    if (state.boss) {
      drawBossDreadnought(ctx, state, state.boss);
    }
    drawLightningArcs(ctx, state);

    const p = state.player;
    if (state.running) {
      // Dynamic afterimages trailing behind the fighter during high-speed / FEVER
      for (let i = 0; i < state.afterimages.length; i++) {
        drawPlayerAfterimage(ctx, state.selectedShip, state.afterimages[i]);
      }

      // Autonomous Tactical Drone Squad wingmen (from 【無人機編隊】 chip)
      const drones = getTacticalDronePositions(state);
      for (const drone of drones) {
        ctx.save();
        ctx.translate(drone.x, drone.y);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        drawGlowSprite(ctx, '#38bdf8', 0, 0, 18, 0.72);
        ctx.restore();
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(11, 0);
        ctx.lineTo(-6, -7);
        ctx.lineTo(-3, 0);
        ctx.lineTo(-6, 7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.arc(2, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (p.secondary === 'orbit') {
        for (const pod of getOrbitPodPositions(state)) {
          ctx.save();
          ctx.translate(pod.x, pod.y);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          drawGlowSprite(ctx, '#4ade80', 0, 0, 20, 0.8);
          ctx.restore();
          ctx.fillStyle = 'rgba(74,222,128,0.35)';
          ctx.beginPath();
          ctx.arc(0, 0, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#4ade80';
          ctx.beginPath();
          ctx.arc(0, 0, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.restore();
        }
      }

      // FEVER Golden Additive Aura (dual rotating energy rings + solar radiance)
      if (state.feverTimer > 0) {
        const pulse = Math.sin(state.time * 22) * 3.5;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        drawGlowSprite(ctx, '#fbbf24', p.x, p.y, 48 + pulse, 0.55);
        ctx.restore();
        drawAdditiveRing(ctx, p.x, p.y, 34 + pulse, '#fde047', 2.8, 0.92);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(state.time * 5.2);
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([12, 10]);
        ctx.beginPath();
        ctx.arc(0, 0, 42 - pulse * 0.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Graze Electric Cyan Additive Halo
      if (state.grazeFlash > 0) {
        const gRatio = Math.min(1, state.grazeFlash / 0.16);
        const gRadius = 24 + (1 - gRatio) * 14;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        drawGlowSprite(ctx, '#38bdf8', p.x, p.y, 34, gRatio * 0.65);
        ctx.restore();
        drawAdditiveRing(ctx, p.x, p.y, gRadius, '#7dd3fc', 2.6, gRatio * 0.95);
        ctx.save();
        ctx.fillStyle = '#e0f2fe';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('GRAZE!', p.x, p.y - 32);
        ctx.restore();
      }

      // Phase Reflect Tactical Energy Shield Field (radius 130px, 0.6s active window)
      if (p.reflectTimer > 0) {
        const ratio = Math.max(0, Math.min(1, p.reflectTimer / Math.max(0.05, p.reflectMaxTimer)));
        const fieldR = p.reflectRadius;
        const flashBoost = p.reflectFlash > 0 ? Math.min(1, p.reflectFlash / 0.22) : 0;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const domeGrad = ctx.createRadialGradient(p.x, p.y, fieldR * 0.22, p.x, p.y, fieldR);
        domeGrad.addColorStop(0, `rgba(34,211,238,${(0.06 + flashBoost * 0.16).toFixed(3)})`);
        domeGrad.addColorStop(0.72, `rgba(56,189,248,${(0.18 + flashBoost * 0.24).toFixed(3)})`);
        domeGrad.addColorStop(1, `rgba(165,243,252,${(0.45 * ratio + flashBoost * 0.35).toFixed(3)})`);
        ctx.fillStyle = domeGrad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, fieldR, 0, Math.PI * 2);
        ctx.fill();

        // Outer crisp 130px perimeter ring
        drawAdditiveRing(ctx, p.x, p.y, fieldR, flashBoost > 0.2 ? '#fef08a' : '#22d3ee', 3.4, 0.85 * ratio + 0.15);
        // Inner counter-rotating phase arcs
        ctx.translate(p.x, p.y);
        ctx.rotate(state.time * 7.5);
        ctx.strokeStyle = `rgba(103,232,249,${(0.72 * ratio + 0.2).toFixed(3)})`;
        ctx.lineWidth = 2.6;
        ctx.setLineDash([28, 18]);
        ctx.beginPath();
        ctx.arc(0, 0, fieldR - 7, 0, Math.PI * 2);
        ctx.stroke();

        ctx.rotate(-state.time * 13.0);
        ctx.strokeStyle = `rgba(224,242,254,${(0.6 * ratio).toFixed(3)})`;
        ctx.lineWidth = 1.8;
        ctx.setLineDash([14, 16]);
        ctx.beginPath();
        ctx.arc(0, 0, fieldR * 0.68, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      if (p.invuln <= 0 || Math.floor(state.time * 20) % 2 === 0) {
        drawPlayerShip(
          ctx,
          state.selectedShip,
          p.x,
          p.y,
          p.bank,
          state.time,
          1.05,
          true,
          p.thrustBoost,
          state.feverTimer > 0,
          p.weaponLv
        );
        // Primary weapon muzzle flash right on nose cone
        if (p.muzzleFlashTimer > 0) {
          const intensity = Math.min(1, p.muzzleFlashTimer / 0.065);
          drawMuzzleFlash(ctx, p.x + 28, p.y, p.muzzleFlashColor, intensity);
        }
      }
    }

    drawActiveUlt(ctx, state);
    drawEnemyBullets(ctx, pools);
    drawParticlesAndShockwaves(ctx, pools);

    // Layer 3: High-speed Foreground Parallax Atmospheric Particles
    drawForegroundAtmosphere(ctx, state, bg);

    // Full-screen radial light burst & chromatic aberration impact flash on Boss Armor Break / Ultimates
    drawRadialImpactFlash(ctx, state);
    drawChromaticShockFlash(ctx, state);

    // Razor-sharp HUD always on top
    drawHudAndOverlays(ctx, state);

    ctx.restore();
  }
}
