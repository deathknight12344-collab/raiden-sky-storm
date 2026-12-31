import { CANVAS_H, CANVAS_W } from '../config/constants';
import { TACTICAL_CHIPS } from '../config/tacticalChips';
import {
  PRIMARY_ORDER,
  PRIMARY_WEAPONS,
  SECONDARY_ORDER,
  SECONDARY_WEAPONS,
} from '../config/weapons';
import type { GamePools } from '../entities/pools';
import { currentStage, type GameState } from '../game/gameState';
import { getComboMul } from '../systems/grazeFeverSystem';
import { packLoader } from '../systems/packLoader';
import { saveSys } from '../systems/saveSystem';
import { getEquippedChipEntries, getVampiricThreshold } from '../systems/tacticalChipSystem';
import {
  drawAdditiveRing,
  drawGlowSprite,
  drawNeonBeam,
  drawSmokeSprite,
  parseHexToRgb,
} from './glowCache';
import { drawMiniBossHud } from './miniBossRenderer';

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
    } else if (h.type === 'v_pillar') {
      if (h.phase === 'warn') {
        ctx.fillStyle =
          Math.floor(state.time * 18) % 2 === 0
            ? 'rgba(251,191,36,0.28)'
            : 'rgba(239,68,68,0.14)';
        ctx.fillRect(h.x - h.w / 2, 0, h.w, CANVAS_H);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.moveTo(h.x, 0);
        ctx.lineTo(h.x, CANVAS_H);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const vGrad = ctx.createLinearGradient(h.x - h.w, 0, h.x + h.w, 0);
        vGrad.addColorStop(0, 'rgba(251,191,36,0)');
        vGrad.addColorStop(0.28, 'rgba(251,191,36,0.55)');
        vGrad.addColorStop(0.5, 'rgba(254,240,138,0.95)');
        vGrad.addColorStop(0.72, 'rgba(251,191,36,0.55)');
        vGrad.addColorStop(1, 'rgba(251,191,36,0)');
        ctx.fillStyle = vGrad;
        ctx.fillRect(h.x - h.w, 0, h.w * 2, CANVAS_H);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(h.x - h.w * 0.24, 0, h.w * 0.48, CANVAS_H);
        ctx.restore();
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
    if (it.type === 'U') {
      const pulse = 1 + 0.1 * Math.sin(it.t * 10);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawGlowSprite(ctx, '#fde047', it.x, it.y, 34 * pulse, 0.78);
      drawGlowSprite(ctx, '#38bdf8', it.x, it.y, 24, 0.55);
      ctx.restore();

      ctx.save();
      ctx.translate(it.x, it.y);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(-20, -15, 40, 30, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(-15, -10, 30, 20);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('UP+', 0, 0.5);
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
  const hasPlayerArcs = state.lightningArcs.length > 0;
  const hasBossArcs = state.bossArcs.length > 0;
  if (!hasPlayerArcs && !hasBossArcs) return;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const arc of state.lightningArcs) {
    const alpha = Math.max(0, arc.life / 0.13);
    const pts: [number, number][] = [[arc.x1, arc.y1]];
    for (let i = 1; i < 5; i++) {
      const t = i / 5;
      pts.push([
        arc.x1 + (arc.x2 - arc.x1) * t + (Math.random() - 0.5) * 24,
        arc.y1 + (arc.y2 - arc.y1) * t + (Math.random() - 0.5) * 24,
      ]);
    }
    pts.push([arc.x2, arc.y2]);

    // Multi-layer additive violet/magenta/white lightning bolt
    ctx.globalAlpha = alpha * 0.35;
    ctx.strokeStyle = '#9333ea';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();

    ctx.globalAlpha = alpha * 0.9;
    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 4.6;
    ctx.stroke();

    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Branching secondary micro-arc from midpoint
    const mid = pts[2];
    ctx.globalAlpha = alpha * 0.65;
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(mid[0], mid[1]);
    ctx.lineTo(mid[0] + (Math.random() - 0.5) * 34, mid[1] + (Math.random() - 0.5) * 34);
    ctx.stroke();

    drawGlowSprite(ctx, '#c084fc', arc.x1, arc.y1, 14, alpha * 0.65);
    drawGlowSprite(ctx, '#e879f9', arc.x2, arc.y2, 28, alpha * 0.92);
  }

  // 魔王狂暴周身常駐紅色高壓閃電
  for (const arc of state.bossArcs) {
    const alpha = Math.max(0, arc.life / Math.max(0.01, arc.maxLife));
    const pts: [number, number][] = [[arc.x1, arc.y1]];
    for (let i = 1; i < 4; i++) {
      const t = i / 4;
      pts.push([
        arc.x1 + (arc.x2 - arc.x1) * t + (Math.random() - 0.5) * 20,
        arc.y1 + (arc.y2 - arc.y1) * t + (Math.random() - 0.5) * 20,
      ]);
    }
    pts.push([arc.x2, arc.y2]);

    ctx.globalAlpha = alpha * 0.4;
    ctx.strokeStyle = arc.color;
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();

    ctx.globalAlpha = alpha * 0.92;
    ctx.strokeStyle = arc.color === '#ef4444' || arc.color === '#f97316' ? '#fb7185' : arc.color;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    drawGlowSprite(ctx, arc.color, arc.x2, arc.y2, 18, alpha * 0.8);
  }

  ctx.restore();
}

export function drawPlayerBullets(ctx: CanvasRenderingContext2D, pools: GamePools): void {
  // Batched additive neon bloom pass (locked 60 FPS, zero shadowBlur)
  // v16.1: 0.65 opacity so player gunfire never obscures enemy danmaku
  const laserSprite = packLoader.getFirst(
    'vfx_raiden_blue_laser',
    'vfx_laser_beam_cyan',
    'vfx_laser_beam'
  );
  const missileTrailSprite = packLoader.getFirst(
    'vfx_raiden_homing_missile',
    'vfx_missile_trail',
    'vfx_thruster_plume'
  );
  const vulcanSprite = packLoader.get('vfx_raiden_vulcan_spread');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.65;
  pools.pBullets.forEachActive((b) => {
    const ang = Math.atan2(b.vy, b.vx);
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(ang);

    if (b.type === 'vulcan') {
      if (vulcanSprite) {
        ctx.drawImage(vulcanSprite, -22, -11, 44, 22);
      }
      drawGlowSprite(ctx, '#38bdf8', 0, 0, 19, 0.62);
      ctx.fillStyle = 'rgba(56,189,248,0.34)';
      ctx.beginPath();
      ctx.roundRect(-20, -6, 36, 12, 6);
      ctx.fill();
      ctx.fillStyle = 'rgba(125,211,252,0.82)';
      ctx.beginPath();
      ctx.roundRect(-15, -4.2, 30, 8.4, 4.2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(-11, -1.9, 24, 3.8, 2);
      ctx.fill();
    } else if (b.type === 'laser') {
      // Multi-layer high-contrast additive plasma laser beam (pack_raiden_vfx / #36 sprite overlay)
      if (laserSprite) {
        ctx.drawImage(laserSprite, -42, -b.r * 2.2, 84, b.r * 4.4);
      }
      const laserGrad = ctx.createLinearGradient(0, -b.r * 2.5, 0, b.r * 2.5);
      laserGrad.addColorStop(0, 'rgba(14,165,233,0)');
      laserGrad.addColorStop(0.28, 'rgba(14,165,233,0.45)');
      laserGrad.addColorStop(0.5, 'rgba(125,211,252,0.92)');
      laserGrad.addColorStop(0.72, 'rgba(14,165,233,0.45)');
      laserGrad.addColorStop(1, 'rgba(14,165,233,0)');
      ctx.fillStyle = laserGrad;
      ctx.fillRect(-42, -b.r * 2.5, 84, b.r * 5.0);

      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(-34, -b.r * 0.62, 68, b.r * 1.24);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-30, -b.r * 0.32, 62, b.r * 0.64);
      drawGlowSprite(ctx, '#38bdf8', 28, 0, b.r * 3.1, 0.9);
    } else if (b.type === 'wave') {
      const r = Math.max(1, b.r);
      ctx.lineCap = 'round';
      // Trailing emerald energy wake + triple-layer additive crescent
      ctx.strokeStyle = 'rgba(34,197,94,0.22)';
      ctx.lineWidth = 24;
      ctx.beginPath();
      ctx.arc(-11, 0, r, -1.0, 1.0);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(74,222,128,0.52)';
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.arc(-8, 0, r, -0.96, 0.96);
      ctx.stroke();

      ctx.strokeStyle = '#86efac';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(-8, 0, r, -0.92, 0.92);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(-8, 0, r, -0.84, 0.84);
      ctx.stroke();
      drawGlowSprite(ctx, '#4ade80', r - 8, 0, r * 0.85, 0.55);
    } else if (b.type === 'magma') {
      const r = Math.max(1, b.r);
      drawGlowSprite(ctx, '#ef4444', -3, 0, r * 3.1, 0.72);
      drawGlowSprite(ctx, '#fb923c', 1, 0, r * 2.4, 0.92);
      ctx.fillStyle = 'rgba(251,146,60,0.82)';
      ctx.beginPath();
      ctx.arc(0, 0, r + 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(2, 0, Math.max(1, r * 0.72), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(3, 0, Math.max(1, r * 0.38), 0, Math.PI * 2);
      ctx.fill();
    } else if (b.type === 'nuke_m') {
      drawGlowSprite(ctx, '#fbbf24', -6, 0, 26, 0.88);
      if (missileTrailSprite) {
        ctx.drawImage(missileTrailSprite, -34, -12, 28, 24);
      }
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(-10, -6.5);
      ctx.lineTo(-10, 6.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-6, -2.2, 11, 4.4);
    } else if (b.type === 'missile') {
      drawGlowSprite(ctx, '#38bdf8', -9, 0, 18, 0.78);
      if (missileTrailSprite) {
        ctx.drawImage(missileTrailSprite, -28, -9, 24, 18);
      } else {
        ctx.fillStyle = 'rgba(56,189,248,0.88)';
        ctx.beginPath();
        ctx.moveTo(-18, 0);
        ctx.lineTo(-5, -3.5);
        ctx.lineTo(-5, 3.5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-5, -3.5);
      ctx.lineTo(-5, 3.5);
      ctx.closePath();
      ctx.fill();
    } else if (b.type === 'drone_bolt') {
      drawGlowSprite(ctx, '#38bdf8', -4, 0, 16, 0.8);
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-9, -3.2);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-9, 3.2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(-4, -1.2, 11, 2.4, 1.2);
      ctx.fill();
    } else if (b.type === 'reflect_missile') {
      drawGlowSprite(ctx, '#22d3ee', -8, 0, 24, 0.92);
      drawGlowSprite(ctx, '#fef08a', 4, 0, 14, 0.72);
      // Glowing counter-missile contrail
      const trailSprite = packLoader.getFirst('vfx_raiden_homing_missile', 'vfx_missile_trail');
      if (trailSprite) {
        ctx.drawImage(trailSprite, -30, -10, 30, 20);
      } else {
        ctx.fillStyle = 'rgba(34,211,238,0.88)';
        ctx.beginPath();
        ctx.moveTo(-24, 0);
        ctx.lineTo(-5, -4.4);
        ctx.lineTo(-5, 4.4);
        ctx.closePath();
        ctx.fill();
      }
      // Sleek diamond counter-warhead
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-4, -5);
      ctx.lineTo(-1, 0);
      ctx.lineTo(-4, 5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(4, 0, 2.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      drawGlowSprite(ctx, b.color, 0, 0, 17, 0.62);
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

  // Pass 2: v16.1 Unified high-contrast white core + thick red/purple outer border
  pools.eBullets.forEachActive((b) => {
    const isPurple =
      b.shape === 'gravity' ||
      b.shape === 'star' ||
      b.color === '#c084fc' ||
      b.color === '#a855f7' ||
      b.color === '#e879f9' ||
      b.color === '#818cf8' ||
      b.color === '#d946ef';
    const outerStroke = isPurple ? '#d946ef' : '#ff1744';

    ctx.save();
    ctx.translate(b.x, b.y);
    if (b.shape === 'diamond') {
      ctx.rotate(b.rot);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = outerStroke;
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(b.r + 3, 0);
      ctx.lineTo(0, -b.r * 0.85);
      ctx.lineTo(-b.r - 3, 0);
      ctx.lineTo(0, b.r * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (b.shape === 'star') {
      ctx.rotate(b.rot);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = outerStroke;
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? b.r + 2.5 : b.r * 0.48;
        const a = (Math.PI / 4) * i;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (b.shape === 'slash') {
      ctx.rotate(b.rot);
      ctx.lineCap = 'round';
      ctx.strokeStyle = outerStroke;
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.arc(-b.r * 0.5, 0, b.r * 1.45, -1.05, 1.05);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(-b.r * 0.4, 0, b.r * 1.42, -0.92, 0.92);
      ctx.stroke();
    } else if (b.shape === 'gravity') {
      ctx.rotate(b.rot);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = outerStroke;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, b.r * 1.75, b.r * 0.65, 0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = outerStroke;
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.arc(0, 0, b.r * 0.98, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = outerStroke;
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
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
      const novaSprite = packLoader.getFirst('vfx_raiden_nuke_blast', 'vfx_nova_shockwave');
      if (novaSprite) {
        ctx.globalAlpha = a * 0.85;
        ctx.drawImage(novaSprite, u.x - rad, u.y - rad, rad * 2, rad * 2);
        ctx.globalAlpha = 1;
      }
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
    const laserSprite = packLoader.getFirst('vfx_raiden_blue_laser', 'vfx_laser_beam_cyan');
    if (laserSprite) {
      ctx.globalAlpha = 0.72;
      ctx.drawImage(laserSprite, p.x + 20, p.y - h * 0.55, CANVAS_W - p.x, h * 1.1);
      ctx.globalAlpha = 1;
    }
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
    const empSprite = packLoader.getFirst('vfx_raiden_plasma_whip', 'vfx_emp_ring');
    const empR = Math.max(1, u.r);
    if (empSprite) {
      ctx.globalAlpha = a * 0.8;
      ctx.drawImage(empSprite, p.x - empR, p.y - empR, empR * 2, empR * 2);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = `rgba(168,85,247,${a * 0.28})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.strokeStyle = `rgba(192,132,252,${a * 0.55})`;
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(p.x, p.y, empR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(243,232,255,${a})`;
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.restore();
  }
}

/** Phase Reflect Tactical Energy Shield Field (pack_raiden_vfx / #36 vfx_phase_shield additive overlay, zero shadowBlur) */
export function drawPhaseReflectShield(
  ctx: CanvasRenderingContext2D,
  state: GameState
): void {
  const p = state.player;
  if (p.reflectTimer <= 0) return;
  const ratio = Math.max(0, Math.min(1, p.reflectTimer / Math.max(0.05, p.reflectMaxTimer)));
  const fieldR = p.reflectRadius;
  const flashBoost = p.reflectFlash > 0 ? Math.min(1, p.reflectFlash / 0.22) : 0;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Multi-layer translucent dome (no per-frame gradient allocation)
  ctx.fillStyle = `rgba(34,211,238,${(0.11 + flashBoost * 0.14).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(p.x, p.y, fieldR, 0, Math.PI * 2);
  ctx.fill();

  const shieldSprite = packLoader.getFirst('vfx_raiden_phase_shield', 'vfx_phase_shield');
  if (shieldSprite) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(state.time * 2.4);
    ctx.globalAlpha = Math.min(1, 0.72 * ratio + 0.2 + flashBoost * 0.25);
    ctx.drawImage(shieldSprite, -fieldR, -fieldR, fieldR * 2, fieldR * 2);
    ctx.restore();
  }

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

/** #23 Boss Weakpoint Red Reticle overlay (destructible turrets & BREAK core) */
export function drawBossWeakpointReticle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  time: number,
  alpha = 0.82
): void {
  const pulse = 1 + Math.sin(time * 10) * 0.09;
  const r = Math.max(8, radius * pulse);
  ctx.save();
  ctx.translate(x, y);
  ctx.globalCompositeOperation = 'lighter';
  const weakSprite = packLoader.get('vfx_boss_weakpoint');
  if (weakSprite) {
    ctx.rotate(time * 2.2);
    ctx.globalAlpha = alpha;
    ctx.drawImage(weakSprite, -r, -r, r * 2, r * 2);
  } else {
    ctx.globalAlpha = alpha * 0.72;
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([8, 6]);
    ctx.rotate(time * 3.0);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

export function drawParticlesAndShockwaves(
  ctx: CanvasRenderingContext2D,
  pools: GamePools
): void {
  // Pass 1: Soft translucent billowing smoke clouds in standard blending (cached radial sprite, zero shadowBlur)
  ctx.save();
  pools.particles.forEachActive((pt) => {
    if (pt.kind !== 'smoke') return;
    const a = Math.max(0, pt.life / Math.max(0.001, pt.maxLife));
    const r = Math.max(3, pt.r);
    drawSmokeSprite(ctx, pt.color, pt.x, pt.y, r * 1.45, a * 0.72);
  });
  ctx.restore();

  // Pass 2: Additive shockwaves, incandescent core flashes, fireballs & directional metallic sparks
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  const novaSprite = packLoader.getFirst(
    'vfx_raiden_boss_break',
    'vfx_nova_shockwave',
    'vfx_armor_break',
    'vfx_shockwave'
  );
  // Multi-layer additive shockwave rings (zero per-frame gradient allocation)
  pools.shockwaves.forEachActive((sw) => {
    const a = Math.max(0, sw.life / Math.max(0.001, sw.maxLife));
    const r = Math.max(2, sw.r);

    if (r > 28 && novaSprite) {
      ctx.globalAlpha = a * 0.55;
      ctx.drawImage(novaSprite, sw.x - r, sw.y - r, r * 2, r * 2);
    }

    ctx.globalAlpha = a * 0.46;
    ctx.strokeStyle = sw.color;
    ctx.lineWidth = Math.max(6, Math.min(15, r * 0.14));
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = a * 0.96;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Additive explosion particles: white-hot core flash, flying metallic sparks, plasma embers
  pools.particles.forEachActive((pt) => {
    if (pt.kind === 'smoke') return;
    const a = Math.max(0, pt.life / Math.max(0.001, pt.maxLife));

    if (pt.kind === 'flash') {
      // Blinding white-hot explosion core flash + 4-point arcade starburst glint
      const expand = 1.35 - a * 0.55;
      const rad = Math.max(4, pt.r * expand);
      ctx.globalAlpha = 1;
      drawGlowSprite(ctx, pt.color, pt.x, pt.y, rad * 1.85, a * 0.92);
      drawGlowSprite(ctx, '#ffffff', pt.x, pt.y, rad * 1.15, a);

      // Crisp 4-point starburst cross glint
      const spikeLen = rad * (1.25 + (1 - a) * 0.5);
      const spikeW = Math.max(1.8, rad * 0.16 * a);
      ctx.globalAlpha = a * 0.95;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(pt.x - spikeLen, pt.y);
      ctx.lineTo(pt.x - spikeW, pt.y - spikeW);
      ctx.lineTo(pt.x, pt.y - spikeLen * 0.82);
      ctx.lineTo(pt.x + spikeW, pt.y - spikeW);
      ctx.lineTo(pt.x + spikeLen, pt.y);
      ctx.lineTo(pt.x + spikeW, pt.y + spikeW);
      ctx.lineTo(pt.x, pt.y + spikeLen * 0.82);
      ctx.lineTo(pt.x - spikeW, pt.y + spikeW);
      ctx.closePath();
      ctx.fill();
      return;
    }

    const r = Math.max(0.6, pt.r * (0.45 + 0.55 * a));
    if (pt.kind === 'spark') {
      // High-speed tapered directional metallic spark streak
      const tailX = pt.x - pt.vx * 0.042;
      const tailY = pt.y - pt.vy * 0.042;
      ctx.globalAlpha = a * 0.88;
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = Math.max(1.6, r * 1.45);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();

      ctx.globalAlpha = a;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(0.9, r * 0.65);
      ctx.beginPath();
      ctx.moveTo((pt.x + tailX) * 0.5, (pt.y + tailY) * 0.5);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    } else {
      ctx.globalAlpha = 1;
      drawGlowSprite(ctx, pt.color, pt.x, pt.y, r * 2.9, a * 0.88);
      ctx.globalAlpha = a;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(0.5, r * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
  });

  ctx.restore();

  // Float texts (supports oversized bold golden ARMOR BREAK critical numbers)
  pools.floatTexts.forEachActive((ft) => {
    const sc = ft.scale || 1.0;
    const fontSize = Math.round(13 * sc);
    ctx.save();
    ctx.globalAlpha = Math.max(0, ft.life / Math.max(0.001, ft.maxLife));
    ctx.font = `900 ${fontSize}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (sc > 1.15) {
      ctx.lineWidth = Math.max(2.5, sc * 2.2);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.strokeText(ft.text, ft.x, ft.y);
    }
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  });
  ctx.globalAlpha = 1;
}

/**
 * Full-screen radial light burst & starburst impact rays on Boss Armor Breaks and Player Ultimates.
 * Pure additive radial gradients + rays (zero shadowBlur, 60 FPS).
 */
export function drawRadialImpactFlash(
  ctx: CanvasRenderingContext2D,
  state: GameState
): void {
  if (state.radialFlashTimer <= 0) return;
  const ratio = Math.max(0, Math.min(1, state.radialFlashTimer / Math.max(0.05, state.radialFlashMax)));
  const easeOut = 1 - Math.pow(1 - ratio, 2);
  const cx = state.radialFlashX;
  const cy = state.radialFlashY;
  const maxDist = Math.hypot(CANVAS_W, CANVAS_H);
  const waveRadius = maxDist * (0.28 + (1 - ratio) * 0.88);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Cached additive glow burst radiating from impact epicenter (zero per-frame gradient allocation)
  drawGlowSprite(ctx, state.radialFlashColor, cx, cy, waveRadius * 0.7, easeOut * 0.62);
  ctx.fillStyle = `rgba(255,255,255,${(easeOut * 0.2).toFixed(3)})`;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Dynamic high-contrast radial sunburst speed rays on initial impact peak
  if (ratio > 0.25) {
    const rayAlpha = ((ratio - 0.25) / 0.75) * 0.34;
    const rayCount = 12;
    ctx.fillStyle = `rgba(255,255,255,${rayAlpha.toFixed(3)})`;
    for (let i = 0; i < rayCount; i++) {
      const a = ((Math.PI * 2) / rayCount) * i + (1 - ratio) * 0.28;
      const spread = i % 2 === 0 ? 0.048 : 0.026;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a - spread) * maxDist, cy + Math.sin(a - spread) * maxDist);
      ctx.lineTo(cx + Math.cos(a + spread) * maxDist, cy + Math.sin(a + spread) * maxDist);
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.restore();
}

export function drawChromaticShockFlash(
  ctx: CanvasRenderingContext2D,
  state: GameState
): void {
  if (state.chromaticFlashTimer <= 0) return;
  const ratio = Math.max(0, Math.min(1, state.chromaticFlashTimer / 0.36));
  const split = 10 + ratio * 22;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Full-screen chromatic core pulse
  ctx.globalAlpha = ratio * 0.24;
  ctx.fillStyle = state.chromaticColor;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Cyan / Red RGB chromatic aberration edge bands (arcade impact split)
  const leftGrad = ctx.createLinearGradient(0, 0, split * 4.5, 0);
  leftGrad.addColorStop(0, `rgba(56,189,248,${(ratio * 0.65).toFixed(3)})`);
  leftGrad.addColorStop(1, 'rgba(56,189,248,0)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = leftGrad;
  ctx.fillRect(0, 0, split * 4.5, CANVAS_H);

  const rightGrad = ctx.createLinearGradient(CANVAS_W - split * 4.5, 0, CANVAS_W, 0);
  rightGrad.addColorStop(0, 'rgba(239,68,68,0)');
  rightGrad.addColorStop(1, `rgba(239,68,68,${(ratio * 0.68).toFixed(3)})`);
  ctx.fillStyle = rightGrad;
  ctx.fillRect(CANVAS_W - split * 4.5, 0, split * 4.5, CANVAS_H);

  // Top & bottom chromatic rim flash
  const topGrad = ctx.createLinearGradient(0, 0, 0, split * 2.5);
  topGrad.addColorStop(0, `rgba(56,189,248,${(ratio * 0.42).toFixed(3)})`);
  topGrad.addColorStop(1, 'rgba(56,189,248,0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, CANVAS_W, split * 2.5);

  const botGrad = ctx.createLinearGradient(0, CANVAS_H - split * 2.5, 0, CANVAS_H);
  botGrad.addColorStop(0, 'rgba(239,68,68,0)');
  botGrad.addColorStop(1, `rgba(239,68,68,${(ratio * 0.45).toFixed(3)})`);
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, CANVAS_H - split * 2.5, CANVAS_W, split * 2.5);

  // Sharp RGB glitch scanline tears during the initial hit-stop impact peak
  if (ratio > 0.45) {
    const tearAlpha = (ratio - 0.45) * 0.85;
    for (let i = 0; i < 4; i++) {
      const sy = ((state.time * 920 + i * 137) % (CANVAS_H - 40)) + 20;
      const sh = 3 + (i % 3) * 3;
      ctx.fillStyle = `rgba(56,189,248,${(tearAlpha * 0.45).toFixed(3)})`;
      ctx.fillRect(0, sy - 2, CANVAS_W, sh);
      ctx.fillStyle = `rgba(244,63,94,${(tearAlpha * 0.45).toFixed(3)})`;
      ctx.fillRect(0, sy + 2, CANVAS_W, sh);
    }
  }

  ctx.restore();
}

export function drawHudAndOverlays(ctx: CanvasRenderingContext2D, state: GameState): void {
  const p = state.player;

  if (state.bannerTimer > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, state.bannerTimer * 1.5);
    ctx.fillStyle = 'rgba(15,23,42,0.86)';
    ctx.beginPath();
    ctx.roundRect(CANVAS_W / 2 - 255, CANVAS_H - 58, 510, 32, 16);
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

  // Dynamic Stage Event Announcement Banner (25% / 75% progress)
  if (state.eventBannerTimer > 0 && state.warningTimer <= 0) {
    const alpha = Math.min(1, state.eventBannerTimer * 1.6);
    const [er, eg, eb] = parseHexToRgb(state.eventBannerColor);
    ctx.save();
    ctx.globalAlpha = alpha;
    const bandY = 76;
    const bandH = 54;
    const bgGrad = ctx.createLinearGradient(0, bandY, CANVAS_W, bandY);
    bgGrad.addColorStop(0, `rgba(${er},${eg},${eb},0)`);
    bgGrad.addColorStop(0.18, 'rgba(10, 18, 36, 0.88)');
    bgGrad.addColorStop(0.5, 'rgba(15, 23, 42, 0.94)');
    bgGrad.addColorStop(0.82, 'rgba(10, 18, 36, 0.88)');
    bgGrad.addColorStop(1, `rgba(${er},${eg},${eb},0)`);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, bandY, CANVAS_W, bandH);

    ctx.strokeStyle = state.eventBannerColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(CANVAS_W * 0.14, bandY);
    ctx.lineTo(CANVAS_W * 0.86, bandY);
    ctx.moveTo(CANVAS_W * 0.14, bandY + bandH);
    ctx.lineTo(CANVAS_W * 0.86, bandY + bandH);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = state.eventBannerColor;
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(state.eventBannerTitle, CANVAS_W / 2, bandY + 19);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(state.eventBannerSub, CANVAS_W / 2, bandY + 39);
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

    let leftHudY = 80;
    if (state.mode === 'boss_rush') {
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(
        `🔥 BOSS RUSH ${st.id}/20 ｜ 連勝：${state.bossRushStreak} (最佳：${saveSys.data.bossRushBest})`,
        16,
        leftHudY
      );
      leftHudY += 17;
    }

    const equippedChips = getEquippedChipEntries(state);
    if (equippedChips.length > 0) {
      const vampNeed = getVampiricThreshold(state);
      const chipSummary = equippedChips
        .slice(0, 6)
        .map((c) => `${TACTICAL_CHIPS[c.id].icon}×${c.stacks}`)
        .join(' ');
      const extraMore = equippedChips.length > 6 ? ` +${equippedChips.length - 6}` : '';
      const vampSuffix =
        vampNeed > 0 ? ` ｜ 💚${state.tacticalKillCounter}/${vampNeed}` : '';
      ctx.fillStyle = '#7dd3fc';
      ctx.font = 'bold 11.5px sans-serif';
      ctx.fillText(`🧩 晶片：${chipSummary}${extraMore}${vampSuffix}`, 16, leftHudY);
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

      // 25% & 75% Dynamic Event markers + 50% mid-stage Bounty Elite Warship marker notch
      if (state.mode === 'campaign') {
        const e25X = px + pw * 0.25;
        ctx.fillStyle = state.dynamicEvent25Done ? '#4ade80' : '#38bdf8';
        ctx.fillRect(e25X - 1, py - 1, 2, 10);

        const midX = px + pw * 0.5;
        ctx.fillStyle = state.miniBossSpawned ? '#4ade80' : '#fbbf24';
        ctx.fillRect(midX - 1.5, py - 2, 3, 12);

        const e75X = px + pw * 0.75;
        ctx.fillStyle = state.dynamicEvent75Done ? '#4ade80' : '#38bdf8';
        ctx.fillRect(e75X - 1, py - 1, 2, 10);
      }

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        `STAGE ${st.id} ${st.name} (${Math.floor(state.stageElapsed)}s / ${st.duration}s)`,
        CANVAS_W / 2,
        py + 11
      );
    }

    drawMiniBossHud(ctx, state);
  }

  // Boss Phase 2 berserk awakening red weakpoint wave (vfx_boss_weakpoint, zero shadowBlur)
  if (state.bossBerserkWaveTimer > 0) {
    const progress = 1 - Math.min(1, state.bossBerserkWaveTimer / 1.0);
    const waveR = 90 + progress * 240;
    const alpha = Math.max(0, (1 - progress) * 0.72);
    ctx.save();
    ctx.globalAlpha = alpha;
    const weakImg = packLoader.get('vfx_boss_weakpoint');
    if (weakImg) {
      ctx.drawImage(
        weakImg,
        state.bossBerserkWaveX - waveR,
        state.bossBerserkWaveY - waveR,
        waveR * 2,
        waveR * 2
      );
    } else {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(state.bossBerserkWaveX, state.bossBerserkWaveY, waveR, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // MAX Overdrive golden-red player aura & timer badge
  if (state.maxOverdriveTimer > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawGlowSprite(ctx, '#fb923c', state.player.x, state.player.y, 44, 0.52);
    drawAdditiveRing(ctx, state.player.x, state.player.y, 34 + Math.sin(state.time * 18) * 3, '#fde047', 2, 0.7);
    ctx.restore();
    ctx.fillStyle = '#fb923c';
    ctx.font = 'bold 11.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`🔥 MAX 超載 ${state.maxOverdriveTimer.toFixed(1)}s`, state.player.x, state.player.y - 36);
  }

  // Optional top-right mini FPS monitor & dynamic LOD indicator
  if (saveSys.isFpsEnabled()) {
    const fpsVal = Math.round(state.fpsCurrent || 60);
    const fpsColor = fpsVal >= 52 ? '#4ade80' : fpsVal >= 45 ? '#fde047' : '#f87171';
    const label = state.lodReduced ? `${fpsVal} FPS · LOD` : `${fpsVal} FPS`;
    ctx.save();
    ctx.fillStyle = 'rgba(15,23,42,0.72)';
    ctx.fillRect(CANVAS_W - 102, 40, 92, 18);
    ctx.strokeStyle = fpsColor;
    ctx.lineWidth = 1;
    ctx.strokeRect(CANVAS_W - 102, 40, 92, 18);
    ctx.fillStyle = fpsColor;
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, CANVAS_W - 14, 49);
    ctx.restore();
  }
}
