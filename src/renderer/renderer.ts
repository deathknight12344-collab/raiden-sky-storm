import { getOrbitPodPositions } from '../entities/player';
import type { GamePools } from '../entities/pools';
import type { BackgroundProps, GameState } from '../game/gameState';
import { drawBackground } from './backgroundRenderer';
import { drawBossDreadnought } from './bossRenderer';
import {
  drawActiveUlt,
  drawEnemyBullets,
  drawHazards,
  drawHudAndOverlays,
  drawItems,
  drawLightningArcs,
  drawParticlesAndShockwaves,
  drawPlayerBullets,
} from './effectsRenderer';
import { drawEnemy } from './enemyRenderer';
import { drawGlowSprite } from './glowCache';
import { drawPlayerShip } from './shipRenderer';

export class GameRenderer {
  private readonly ctx: CanvasRenderingContext2D;

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
  }

  draw(state: GameState, pools: GamePools, bg: BackgroundProps): void {
    const ctx = this.ctx;
    ctx.save();
    if (state.shake > 0) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    }

    drawBackground(ctx, state, bg);
    drawHazards(ctx, state, pools);
    drawItems(ctx, pools);
    drawLightningArcs(ctx, state);
    drawPlayerBullets(ctx, pools);

    pools.enemies.forEachActive((e) => drawEnemy(ctx, state, e));
    if (state.boss) {
      drawBossDreadnought(ctx, state, state.boss);
    }

    const p = state.player;
    if (state.running) {
      if (p.secondary === 'orbit') {
        for (const pod of getOrbitPodPositions(state)) {
          ctx.save();
          ctx.translate(pod.x, pod.y);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          drawGlowSprite(ctx, '#4ade80', 0, 0, 18, 0.72);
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
      if (state.feverTimer > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.9)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 32 + Math.sin(state.time * 20) * 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      if (state.grazeFlash > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(125,211,252,0.9)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        ctx.save();
        ctx.fillStyle = '#7dd3fc';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('GRAZE!', p.x, p.y - 30);
        ctx.restore();
      }
      if (p.invuln <= 0 || Math.floor(state.time * 20) % 2 === 0) {
        drawPlayerShip(ctx, state.selectedShip, p.x, p.y, p.bank, state.time, 1.05, true);
      }
    }

    drawActiveUlt(ctx, state);
    drawEnemyBullets(ctx, pools);
    drawParticlesAndShockwaves(ctx, pools);
    drawHudAndOverlays(ctx, state);

    ctx.restore();
  }
}
