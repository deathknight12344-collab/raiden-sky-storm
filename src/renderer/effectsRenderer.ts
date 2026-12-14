import { CANVAS_H, CANVAS_W } from '../config/constants';
import {
  PRIMARY_ORDER,
  PRIMARY_WEAPONS,
  SECONDARY_ORDER,
  SECONDARY_WEAPONS,
} from '../config/weapons';
import type { GamePools } from '../entities/pools';
import { currentStage, type GameState } from '../game/gameState';
import { getComboMul } from '../systems/grazeFeverSystem';
import { saveSys } from '../systems/saveSystem';
import { drawGlowSprite, drawNeonBeam } from './glowCache';

export function drawHazards(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  pools: GamePools
): void {
  pools.hazards.forEachActive((h) => {
    if (h.type === 'lava') {
      if (h.phase === 'warn') {
        ctx.fillStyle =
          Math.floor(state.time * 16) % 2 === 0
            ? 'rgba(239,68,68,0.28)'
            : 'rgba(251,146,60,0.14)';
        ctx.fillRect(h.x - h.w / 2, CANVAS_H - h.h, h.w, h.h);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.strokeRect(h.x - h.w / 2, CANVAS_H - h.h, h.w, h.h);
      } else {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(249,115,22,0.55)';
        ctx.fillRect(h.x - h.w * 0.65, CANVAS_H - h.h, h.w * 1.3, h.h);
        ctx.fillStyle = 'rgba(249,115,22,0.9)';
        ctx.fillRect(h.x - h.w / 2, CANVAS_H - h.h, h.w, h.h);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(h.x - h.w * 0.24, CANVAS_H - h.h, h.w * 0.48, h.h);
        ctx.restore();
      }
    } else if (h.type === 'mine') {
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(h.x, h.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawGlowSprite(ctx, '#ef4444', h.x, h.y, 12, 0.75);
      ctx.restore();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(h.x, h.y, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (h.type === 'cross_laser') {
      if (h.phase === 'warn') {
        ctx.fillStyle =
          Math.floor(state.time * 18) % 2 === 0
            ? 'rgba(239,68,68,0.28)'
            : 'rgba(129,140,248,0.14)';
        ctx.fillRect(0, h.y - h.h / 2, CANVAS_W, h.h);
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 2;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.moveTo(0, h.y);
        ctx.lineTo(CANVAS_W, h.y);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        drawNeonBeam(ctx, 0, h.y, CANVAS_W, h.h, '#818cf8', '#a5b4fc', '#ffffff');
      }
    } else if (h.type === 'spore') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawGlowSprite(ctx, '#4ade80', h.x, h.y, 26 + Math.sin(state.time * 10) * 3, 0.55);
      ctx.restore();
      ctx.fillStyle = h.hitFlash > 0 ? '#ffffff' : 'rgba(74,222,128,0.38)';
      ctx.beginPath();
      ctx.arc(h.x, h.y, 17 + Math.sin(state.time * 10) * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4ade80';
      ctx.strokeStyle = '#bef264';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(h.x, h.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (h.type === 'gear') {
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(state.time * 9);
      ctx.fillStyle = '#fcd34d';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = ((Math.PI * 2) / 10) * i;
        const r = i % 2 === 0 ? 16 : 10;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (h.type === 'ice') {
      ctx.fillStyle = '#bae6fd';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(h.x - 12, h.y + 16);
      ctx.lineTo(h.x + 4, h.y - 16);
      ctx.lineTo(h.x + 14, h.y - 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (h.type === 'debris') {
      ctx.fillStyle = '#64748b';
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(h.x, h.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  });
}

export function drawItems(ctx: CanvasRenderingContext2D, pools: GamePools): void {
  pools.items.forEachActive((it) => {
    if (it.type === 'C') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawGlowSprite(ctx, '#fde047', it.x, it.y, 14, 0.55);
      ctx.restore();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(it.x, it.y - 8);
      ctx.lineTo(it.x + 6, it.y);
      ctx.lineTo(it.x, it.y + 8);
      ctx.lineTo(it.x - 6, it.y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      return;
    }
    if (it.type === 'G') {
      const spin = 0.55 + 0.45 * Math.abs(Math.cos(it.t * 10));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawGlowSprite(ctx, '#fbbf24', it.x, it.y, 18, 0.75);
      ctx.restore();
      ctx.save();
      ctx.translate(it.x, it.y);
      ctx.scale(spin, 1);
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', 0, 0.5);
      ctx.restore();
      return;
    }
    let color = '#0284c7';
    let label: string = it.type;
    if (it.type === 'W') {
      const w = PRIMARY_WEAPONS[PRIMARY_ORDER[it.subIdx]];
      color = w.color;
      label = w.name[0];
    } else if (it.type === 'S') {
      const s = SECONDARY_WEAPONS[SECONDARY_ORDER[it.subIdx]];
      color = s.color;
      label = 'S';
    } else if (it.type === 'B') {
      color = '#d97706';
      label = 'B';
    } else if (it.type === 'H') {
      color = '#16a34a';
      label = '+H';
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawGlowSprite(ctx, color, it.x, it.y, 26, 0.45);
    ctx.restore();

    ctx.fillStyle = color;
    ctx.beginPath();
    if (it.type === 'W' || it.type === 'S') {
      ctx.roundRect(it.x - 17, it.y - 14, 34, 28, 7);
    } else {
      ctx.arc(it.x, it.y, 15, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, it.x, it.y + 1);
  });
}

export function drawLightningArcs(ctx: CanvasRenderingContext2D, state: GameState): void {
  if (state.lightningArcs.length === 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const arc of state.lightningArcs) {
    const alpha = Math.max(0, arc.life / 0.12);
    const pts: [number, number][] = [[arc.x1, arc.y1]];
    for (let i = 1; i < 4; i++) {
      const t = i / 4;
      pts.push([
        arc.x1 + (arc.x2 - arc.x1) * t + (Math.random() - 0.5) * 22,
        arc.y1 + (arc.y2 - arc.y1) * t + (Math.random() - 0.5) * 22,
      ]);
    }
    pts.push([arc.x2, arc.y2]);

    // Outer neon violet aura
    ctx.globalAlpha = alpha * 0.42;
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();

    // Mid electric magenta arc
    ctx.globalAlpha = alpha * 0.92;
    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 4;
    ctx.stroke();

    // White-hot plasma core
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Endpoint impact bloom
    drawGlowSprite(ctx, '#c084fc', arc.x2, arc.y2, 22, alpha * 0.85);
  }
  ctx.restore();
}

export function drawPlayerBullets(ctx: CanvasRenderingContext2D, pools: GamePools): void {
  // Pass 1: Batched additive neon bloom halos & beams (60 FPS zero shadowBlur)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  pools.pBullets.forEachActive((b) => {
    const ang = Math.atan2(b.vy, b.vx);
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(ang);

    if (b.type === 'vulcan') {
      drawGlowSprite(ctx, '#38bdf8', 0, 0, 17, 0.55);
      ctx.fillStyle = 'rgba(56,189,248,0.68)';
      ctx.beginPath();
      ctx.roundRect(-15, -4.5, 30, 9, 4.5);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(-11, -1.9, 24, 3.8, 2);
      ctx.fill();
    } else if (b.type === 'laser') {
      // Wide neon outer glow + electric cyan mid + blinding white filament
      ctx.fillStyle = 'rgba(14,165,233,0.32)';
      ctx.fillRect(-38, -b.r * 1.9, 76, b.r * 3.8);
      ctx.fillStyle = 'rgba(56,189,248,0.72)';
      ctx.fillRect(-33, -b.r * 1.05, 66, b.r * 2.1);
      ctx.fillStyle = '#f0f9ff';
      ctx.fillRect(-30, -b.r * 0.45, 60, b.r * 0.9);
      drawGlowSprite(ctx, '#38bdf8', 24, 0, b.r * 2.6, 0.78);
    } else if (b.type === 'wave') {
      const r = Math.max(1, b.r);
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(74,222,128,0.34)';
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.arc(-8, 0, r, -0.98, 0.98);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(74,222,128,0.85)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(-8, 0, r, -0.95, 0.95);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(-8, 0, r, -0.85, 0.85);
      ctx.stroke();
    } else if (b.type === 'magma') {
      const r = Math.max(1, b.r);
      drawGlowSprite(ctx, '#f97316', 0, 0, r * 2.5, 0.85);
      ctx.fillStyle = 'rgba(251,146,60,0.72)';
      ctx.beginPath();
      ctx.arc(0, 0, r + 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(2, 0, Math.max(1, r * 0.68), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(3, 0, Math.max(1, r * 0.34), 0, Math.PI * 2);
      ctx.fill();
    } else if (b.type === 'nuke_m') {
      drawGlowSprite(ctx, '#fbbf24', -6, 0, 22, 0.8);
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(15, 0);
      ctx.lineTo(-10, -6.5);
      ctx.lineTo(-10, 6.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-6, -2.2, 11, 4.4);
    } else if (b.type === 'missile') {
      drawGlowSprite(ctx, '#38bdf8', -8, 0, 15, 0.7);
      ctx.fillStyle = 'rgba(56,189,248,0.85)';
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.lineTo(-5, -3.5);
      ctx.lineTo(-5, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-5, -3.5);
      ctx.lineTo(-5, 3.5);
      ctx.closePath();
      ctx.fill();
    } else {
      drawGlowSprite(ctx, b.color, 0, 0, 15, 0.55);
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.roundRect(-11, -3, 22, 6, 3);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(-7, -1.3, 14, 2.6, 2);
      ctx.fill();
    }

    ctx.restore();
  });
  ctx.restore();
}

export function drawEnemyBullets(ctx: CanvasRenderingContext2D, pools: GamePools): void {
  // Pass 1: Soft additive neon glow aura behind every enemy bullet
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  pools.eBullets.forEachActive((b) => {
    drawGlowSprite(ctx, b.color, b.x, b.y, b.r * 2.25, 0.52);
  });
  ctx.restore();

  // Pass 2: Crisp dark-bordered bullet cores for crystal-clear danmaku visibility
  pools.eBullets.forEachActive((b) => {
    ctx.save();
    ctx.translate(b.x, b.y);
    if (b.shape === 'diamond') {
      ctx.rotate(b.rot);
      ctx.fillStyle = b.color;
      ctx.strokeStyle = '#18040c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.r + 3, 0);
      ctx.lineTo(0, -b.r * 0.8);
      ctx.lineTo(-b.r - 3, 0);
      ctx.lineTo(0, b.r * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, b.r * 0.44, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.shape === 'star') {
      ctx.rotate(b.rot);
      ctx.fillStyle = b.color;
      ctx.strokeStyle = '#18040c';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? b.r + 2.5 : b.r * 0.45;
        const a = (Math.PI / 4) * i;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, b.r * 0.42, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = b.color;
      ctx.strokeStyle = '#18040c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, b.r * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });
}

export function drawActiveUlt(ctx: CanvasRenderingContext2D, state: GameState): void {
  const u = state.ultActive;
  if (!u) return;
  const p = state.player;

  if (u.type === 'nuke') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (!u.exploded) {
      const r = Math.max(2, 42 * (u.delay / 0.35));
      drawGlowSprite(ctx, '#fbbf24', u.x, u.y, r * 1.8, 0.85);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(u.x, u.y, r, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      const a = Math.max(0, 1 - u.r / u.maxR);
      const rad = Math.max(1, u.r);
      ctx.fillStyle = `rgba(254,240,138,${a * 0.52})`;
      ctx.beginPath();
      ctx.arc(u.x, u.y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(245,158,11,${a})`;
      ctx.lineWidth = 14;
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,255,${a * 0.9})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(u.x, u.y, Math.max(1, rad * 0.92), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  } else if (u.type === 'beam') {
    const pulse = Math.sin(state.time * 40) * 10;
    const h = 150 + pulse;
    drawNeonBeam(ctx, p.x + 20, p.y, CANVAS_W, h, '#0ea5e9', '#7dd3fc', '#ffffff');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawGlowSprite(ctx, '#38bdf8', p.x + 28, p.y, Math.max(20, 62 + pulse * 0.5), 0.95);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(p.x + 28, p.y, Math.max(4, 28 + pulse * 0.3), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (u.type === 'emp') {
    const a = Math.max(0, u.timer / u.maxTimer);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(168,85,247,${a * 0.28})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.strokeStyle = `rgba(192,132,252,${a * 0.55})`;
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(1, u.r), 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(243,232,255,${a})`;
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.restore();
  }
}

export function drawParticlesAndShockwaves(
  ctx: CanvasRenderingContext2D,
  pools: GamePools
): void {
  // Pass 1: Dark billowing smoke clouds in standard blending (not additive)
  ctx.save();
  pools.particles.forEachActive((pt) => {
    if (pt.kind !== 'smoke') return;
    const a = Math.max(0, pt.life / pt.maxLife);
    const r = Math.max(2, pt.r);
    ctx.globalAlpha = a * 0.72;
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = a * 0.45;
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.arc(pt.x - r * 0.18, pt.y - r * 0.15, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();

  // Pass 2: Additive neon shockwaves, explosion glows, and crackling sparks
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Dual-ring neon shockwaves
  pools.shockwaves.forEachActive((sw) => {
    const a = Math.max(0, sw.life / sw.maxLife);
    const r = Math.max(1, sw.r);
    ctx.globalAlpha = a * 0.42;
    ctx.strokeStyle = sw.color;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = a * 0.95;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Neon bloom explosion particles + luminous spark streaks
  pools.particles.forEachActive((pt) => {
    if (pt.kind === 'smoke') return;
    const a = Math.max(0, pt.life / pt.maxLife);
    const r = Math.max(0.6, pt.r * (0.45 + 0.55 * a));
    if (pt.kind === 'spark') {
      const tailX = pt.x - pt.vx * 0.032;
      const tailY = pt.y - pt.vy * 0.032;
      ctx.globalAlpha = a * 0.85;
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = Math.max(1.5, r * 1.4);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();

      ctx.globalAlpha = a;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(0.8, r * 0.6);
      ctx.stroke();
    } else {
      ctx.globalAlpha = 1;
      drawGlowSprite(ctx, pt.color, pt.x, pt.y, r * 2.8, a * 0.88);
      ctx.globalAlpha = a;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(0.5, r * 0.48), 0, Math.PI * 2);
      ctx.fill();
    }
  });

  ctx.restore();

  // Float texts
  pools.floatTexts.forEachActive((ft) => {
    ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
    ctx.fillStyle = ft.color;
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(ft.text, ft.x, ft.y);
  });
  ctx.globalAlpha = 1;
}

export function drawHudAndOverlays(ctx: CanvasRenderingContext2D, state: GameState): void {
  const p = state.player;

  if (state.bannerTimer > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, state.bannerTimer * 1.5);
    ctx.fillStyle = 'rgba(15,23,42,0.84)';
    ctx.beginPath();
    ctx.roundRect(CANVAS_W / 2 - 220, CANVAS_H - 58, 440, 32, 16);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.bannerMsg, CANVAS_W / 2, CANVAS_H - 42);
    ctx.restore();
  }

  if (state.warningTimer > 0 && Math.floor(state.time * 8) % 2 === 0) {
    const st = currentStage(state);
    ctx.fillStyle = 'rgba(220,38,38,0.82)';
    ctx.fillRect(0, CANVAS_H / 2 - 38, CANVAS_W, 76);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`⚠ WARNING! ${st.boss.name} 接近中 ⚠`, CANVAS_W / 2, CANVAS_H / 2);
  }

  if (state.running) {
    const st = currentStage(state);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(
      `SCORE: ${state.score.toLocaleString()}  (HI: ${saveSys.data.highScore.toLocaleString()})`,
      16,
      10
    );
    const pwObj = PRIMARY_WEAPONS[p.primary];
    const swObj = SECONDARY_WEAPONS[p.secondary];
    ctx.fillStyle = pwObj.color;
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(`主武：${pwObj.name} Lv.${p.weaponLv} ｜ 次武：${swObj.name}`, 16, 30);

    for (let i = 0; i < p.maxHp; i++) {
      ctx.fillStyle = i < p.hp ? '#38bdf8' : 'rgba(255,255,255,0.22)';
      ctx.fillRect(16 + i * 25, 49, 19, 8);
    }

    ctx.fillStyle = state.combo >= 5 ? '#fde047' : '#94a3b8';
    ctx.font = 'bold 12px sans-serif';
    const feverTxt = state.feverTimer > 0 ? ` ｜ 🔥FEVER ${state.feverTimer.toFixed(1)}s` : '';
    ctx.fillText(
      `COMBO: ${state.combo} (x${getComboMul(state).toFixed(2)}) ｜ GRAZE: ${state.grazeCount}${feverTxt}`,
      16,
      63
    );

    if (state.mode === 'boss_rush') {
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(
        `🔥 BOSS RUSH ${st.id}/20 ｜ 連勝：${state.bossRushStreak} (最佳：${saveSys.data.bossRushBest})`,
        16,
        80
      );
    }

    if (!state.boss) {
      const pw = 240;
      const px = (CANVAS_W - pw) / 2;
      const py = 14;
      const pct = Math.min(1, state.stageElapsed / st.duration);
      ctx.fillStyle = 'rgba(15,23,42,0.65)';
      ctx.fillRect(px, py, pw, 8);
      ctx.fillStyle = st.palette.accent;
      ctx.fillRect(px, py, pw * pct, 8);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px, py, pw, 8);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        `STAGE ${st.id} ${st.name} (${Math.floor(state.stageElapsed)}s / ${st.duration}s)`,
        CANVAS_W / 2,
        py + 11
      );
    }
  }
}
