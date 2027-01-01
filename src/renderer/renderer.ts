import { getOrbitPodPositions } from '../entities/player';
import type { GamePools } from '../entities/pools';
import type { BackgroundProps, GameState } from '../game/gameState';
import { saveSys } from '../systems/saveSystem';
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
  drawPhaseReflectShield,
  drawPlayerBullets,
  drawRadialImpactFlash,
} from './effectsRenderer';
import { drawEnemy } from './enemyRenderer';
import { drawAdditiveRing, drawGlowSprite, drawMuzzleFlash } from './glowCache';
import { drawMiniBoss } from './miniBossRenderer';
import { drawPlayerAfterimage, drawPlayerShip } from './shipRenderer';
import { getSpriteDimensions, spriteLoader } from './spriteLoader';

export class GameRenderer {
  private readonly ctx: CanvasRenderingContext2D;

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
  }

  draw(state: GameState, pools: GamePools, bg: BackgroundProps): void {
    const ctx = this.ctx;
    ctx.save();
    // v16.1: Violent full-screen camera shake disabled (replaced by local ship micro-shake & flash).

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
    const showCore = saveSys.isHitboxCoreEnabled();
    if (state.running) {
      // Dynamic afterimages trailing behind the fighter during high-speed / FEVER
      for (let i = 0; i < state.afterimages.length; i++) {
        drawPlayerAfterimage(ctx, state.selectedShip, state.afterimages[i]);
      }

      // Autonomous Tactical Drone Squad wingmen (from 【無人機編隊】 chip)
      const drones = getTacticalDronePositions(state);
      const droneSprite = spriteLoader.getWingmanSprite('drone');
      for (const drone of drones) {
        ctx.save();
        ctx.translate(drone.x, drone.y);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        drawGlowSprite(ctx, '#38bdf8', 0, 0, 18, 0.72);
        ctx.restore();
        if (droneSprite) {
          const dDim = getSpriteDimensions(droneSprite);
          const dFit = Math.min(26 / dDim.h, 26 / dDim.w);
          const dw = dDim.w * dFit;
          const dh = dDim.h * dFit;
          ctx.save();
          ctx.rotate(Math.PI / 2);
          ctx.drawImage(droneSprite, -dw * 0.5, -dh * 0.5, dw, dh);
          ctx.restore();
        } else {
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
        }
        ctx.restore();
      }

      if (p.secondary === 'orbit') {
        const podSprite = spriteLoader.getWingmanSprite('pod');
        for (const pod of getOrbitPodPositions(state)) {
          ctx.save();
          ctx.translate(pod.x, pod.y);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          drawGlowSprite(ctx, '#4ade80', 0, 0, 20, 0.8);
          ctx.restore();
          if (podSprite) {
            const pDim = getSpriteDimensions(podSprite);
            const pFit = Math.min(28 / pDim.h, 28 / pDim.w);
            const pw = pDim.w * pFit;
            const ph = pDim.h * pFit;
            ctx.save();
            ctx.rotate(Math.PI / 2);
            ctx.drawImage(podSprite, -pw * 0.5, -ph * 0.5, pw, ph);
            ctx.restore();
          } else {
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
          }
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
      drawPhaseReflectShield(ctx, state);

      // 1P fighter with local hit micro-shake & flash ring (no full-screen shake)
      const pShakeX = p.hitShakeTimer > 0 ? Math.sin(state.time * 95) * 4.5 : 0;
      const pShakeY = p.hitShakeTimer > 0 ? Math.cos(state.time * 110) * 3.5 : 0;
      if (p.invuln <= 0 || Math.floor(state.time * 20) % 2 === 0) {
        drawPlayerShip(
          ctx,
          state.selectedShip,
          p.x + pShakeX,
          p.y + pShakeY,
          p.bank,
          state.time,
          1.05,
          showCore,
          p.thrustBoost,
          state.feverTimer > 0,
          p.weaponLv
        );
        // Primary weapon muzzle flash right on nose cone
        if (p.muzzleFlashTimer > 0) {
          const intensity = Math.min(1, p.muzzleFlashTimer / 0.065);
          drawMuzzleFlash(ctx, p.x + pShakeX + 28, p.y + pShakeY, p.muzzleFlashColor, intensity);
        }
      }
      if (p.hitFlashTimer > 0) {
        const fRatio = Math.min(1, p.hitFlashTimer / 0.3);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        drawGlowSprite(ctx, '#ff1744', p.x + pShakeX, p.y + pShakeY, 38, fRatio * 0.72);
        drawAdditiveRing(ctx, p.x + pShakeX, p.y + pShakeY, 30 + (1 - fRatio) * 18, '#ffffff', 2.8, fRatio);
        ctx.restore();
      }

      // 2P fighter (Co-op / AI Wingman)
      const p2 = state.player2;
      if (state.coopActive && p2.alive) {
        const p2ShakeX = p2.hitShakeTimer > 0 ? Math.sin(state.time * 98) * 4.5 : 0;
        const p2ShakeY = p2.hitShakeTimer > 0 ? Math.cos(state.time * 112) * 3.5 : 0;
        drawPlayerShip(
          ctx,
          p2.shipId,
          p2.x + p2ShakeX,
          p2.y + p2ShakeY,
          p2.bank,
          state.time,
          1.0,
          showCore,
          p2.thrustBoost,
          false,
          Math.max(1, p.weaponLv - 1)
        );
        ctx.save();
        ctx.fillStyle = p2.aiTakeover ? '#fde047' : '#38bdf8';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(p2.aiTakeover ? '2P AI' : '2P', p2.x + p2ShakeX, p2.y + p2ShakeY - 26);
        ctx.restore();
        if (p2.hitFlashTimer > 0) {
          const f2 = Math.min(1, p2.hitFlashTimer / 0.3);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          drawAdditiveRing(ctx, p2.x + p2ShakeX, p2.y + p2ShakeY, 28 + (1 - f2) * 16, '#fbbf24', 2.5, f2);
          ctx.restore();
        }
      }

      // Bipolar Resonance convergence indicator & Gold-Blue Double Helix burst
      if (state.boss && !state.boss.dying) {
        if (state.bipolarFocusTimer > 0.15) {
          const pct = Math.min(1, state.bipolarFocusTimer / 1.5);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          drawAdditiveRing(ctx, state.boss.x, state.boss.y, 68 - pct * 28, '#38bdf8', 2.4, 0.5 + pct * 0.45);
          drawAdditiveRing(ctx, state.boss.x, state.boss.y, 74 - pct * 30, '#fde047', 2.0, 0.45 + pct * 0.45);
          ctx.restore();
        }
        if (state.bipolarBurstTimer > 0) {
          const bAlpha = Math.min(1, state.bipolarBurstTimer / 1.5);
          const bx = state.boss.x;
          const by = state.boss.y;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = bAlpha;
          for (let strand = 0; strand < 2; strand++) {
            const phase = strand === 0 ? 0 : Math.PI;
            ctx.strokeStyle = strand === 0 ? '#fde047' : '#38bdf8';
            ctx.lineWidth = 4.5;
            ctx.beginPath();
            for (let i = 0; i <= 28; i++) {
              const t = i / 28;
              const x = p.x + (bx - p.x) * t;
              const baseY = p.y + (by - p.y) * t;
              const wave = Math.sin(t * 14 - state.time * 18 + phase) * (24 * Math.sin(t * Math.PI));
              if (i === 0) ctx.moveTo(x, baseY + wave);
              else ctx.lineTo(x, baseY + wave);
            }
            ctx.stroke();
          }
          drawGlowSprite(ctx, '#fde047', bx, by, 145 * bAlpha + 24, 0.65);
          drawGlowSprite(ctx, '#38bdf8', bx, by, 125 * bAlpha + 18, 0.6);
          ctx.restore();
        }
      }
    }

    drawActiveUlt(ctx, state);
    drawParticlesAndShockwaves(ctx, pools);

    // Layer 3: High-speed Foreground Parallax Atmospheric Particles
    drawForegroundAtmosphere(ctx, state, bg);

    // Full-screen radial light burst & chromatic aberration impact flash on Boss Armor Break / Ultimates
    drawRadialImpactFlash(ctx, state);
    drawChromaticShockFlash(ctx, state);

    // v16.1: Enemy bullets ALWAYS drawn on the topmost gameplay layer for crystal-clear danmaku dodging
    drawEnemyBullets(ctx, pools);

    // Razor-sharp HUD always on top
    drawHudAndOverlays(ctx, state);

    ctx.restore();
  }
}
