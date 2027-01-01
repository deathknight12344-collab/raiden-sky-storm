import type { EnemyEntity } from '../entities/pools';
import { currentStage, type GameState } from '../game/gameState';
import { drawGlowSprite } from './glowCache';
import { getSpriteDimensions, spriteLoader } from './spriteLoader';

/** Helper: draws an additive rear engine thruster flame facing right (since enemies fly left) */
function drawEnemyThruster(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  halfH: number,
  color: string,
  t: number
): void {
  const pulse = len * (0.8 + 0.35 * Math.abs(Math.sin(t * 28 + y)));
  c.save();
  c.globalCompositeOperation = 'lighter';
  drawGlowSprite(c, color, x + pulse * 0.3, y, halfH * 2.8, 0.55);
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x, y - halfH);
  c.lineTo(x + pulse, y);
  c.lineTo(x, y + halfH);
  c.closePath();
  c.fill();
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.moveTo(x, y - halfH * 0.45);
  c.lineTo(x + pulse * 0.52, y);
  c.lineTo(x, y + halfH * 0.45);
  c.closePath();
  c.fill();
  c.restore();
}

/** Helper: draws a glowing additive sensor/reactor eye */
function drawEnemyCore(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string
): void {
  c.save();
  c.globalCompositeOperation = 'lighter';
  drawGlowSprite(c, color, x, y, r * 2.5, 0.72);
  c.restore();
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.arc(x - r * 0.2, y - r * 0.2, r * 0.42, 0, Math.PI * 2);
  c.fill();
}

/** 20 大關卡獨立高精細小兵與中型敵機繪製（雙層裝甲陰影、發光推進器、動態零件與折躍殘影） */
export function drawEnemy(
  c: CanvasRenderingContext2D,
  state: GameState,
  e: EnemyEntity
): void {
  const st = currentStage(state);
  const es = st.enemyStyle;
  const theme = st.theme;

  // 折躍殘影（S3 霓虹都會 / S10 超維裂隙瞬移殘像）
  if (e.ghostAlpha > 0.02) {
    c.save();
    c.translate(e.ghostX, e.ghostY);
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = e.ghostAlpha * 0.6;
    drawGlowSprite(c, es.trim, 0, 0, e.sizeClass === 'medium' ? 32 : 20, 0.85);
    c.strokeStyle = es.trim;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-e.w * 0.5, 0);
    c.lineTo(e.w * 0.35, -e.h * 0.45);
    c.lineTo(e.w * 0.15, 0);
    c.lineTo(e.w * 0.35, e.h * 0.45);
    c.closePath();
    c.stroke();
    c.restore();
  }

  c.save();
  c.translate(e.x, e.y);

  // 狙擊機紅外線鎖定線
  if (e.type === 'sniper' && e.aimTimer > 0) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = 'rgba(255,23,68,0.92)';
    c.lineWidth = 2;
    c.setLineDash([8, 6]);
    c.beginPath();
    c.moveTo(-22, 0);
    c.lineTo(state.player.x - e.x, e.aimY - e.y);
    c.stroke();
    drawGlowSprite(c, '#ff1744', -22, 0, 12, 0.85);
    c.restore();
  }

  const flash = e.hitFlash > 0;
  if (e.type === 'supply') {
    drawEnemyThruster(c, 22, -7, 13, 3, '#4ade80', e.t);
    drawEnemyThruster(c, 22, 7, 13, 3, '#4ade80', e.t);
    c.fillStyle = flash ? '#ffffff' : '#14532d';
    c.beginPath();
    c.roundRect(-24, -16, 48, 32, 7);
    c.fill();
    c.strokeStyle = '#86efac';
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = flash ? '#ffffff' : '#16a34a';
    c.fillRect(-18, -11, 36, 22);
    c.fillStyle = '#ffffff';
    c.font = 'bold 12px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('CHIP', 0, 1);
    c.restore();
    return;
  }

  const enemySprite = spriteLoader.getEnemySprite(e.type, e.sizeClass);
  if (enemySprite && e.type !== 'golden_vault') {
    const dim = getSpriteDimensions(enemySprite);
    const maxW = Math.max(36, e.w * 1.25);
    const maxH = Math.max(30, e.h * 1.25);
    const scale = Math.min(maxW / dim.h, maxH / dim.w);
    const drawW = dim.w * scale;
    const drawH = dim.h * scale;
    drawEnemyThruster(c, maxW * 0.36, 0, e.sizeClass === 'medium' ? 20 : 12, e.sizeClass === 'medium' ? 5 : 3, es.trim, e.t);
    c.save();
    c.rotate(Math.PI / 2);
    c.drawImage(enemySprite, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
    c.restore();
    if (flash) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      drawGlowSprite(c, '#ffffff', 0, 0, Math.max(drawW, drawH) * 0.45, 0.55);
      c.restore();
    }
    c.restore();
    return;
  }

  if (e.type === 'golden_vault') {
    // 【黃金運輸機攔截】：高速閃耀裝甲金庫機＋倒數計時
    const shimmer = 0.72 + 0.28 * Math.sin(e.t * 14);
    c.save();
    c.globalCompositeOperation = 'lighter';
    drawGlowSprite(c, '#fde047', 0, 0, 62, 0.52 * shimmer);
    c.restore();

    drawEnemyThruster(c, 42, -13, 24, 5.5, '#fde047', e.t);
    drawEnemyThruster(c, 42, 13, 24, 5.5, '#fb923c', e.t);

    // Heavy armored golden vault hull
    const hullGrad = c.createLinearGradient(-44, -26, 44, 26);
    hullGrad.addColorStop(0, flash ? '#ffffff' : '#fef08a');
    hullGrad.addColorStop(0.5, flash ? '#ffffff' : '#eab308');
    hullGrad.addColorStop(1, flash ? '#ffffff' : '#854d0e');
    c.fillStyle = hullGrad;
    c.strokeStyle = '#fef9c3';
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(-44, 0);
    c.lineTo(-26, -24);
    c.lineTo(34, -22);
    c.lineTo(44, -10);
    c.lineTo(44, 10);
    c.lineTo(34, 22);
    c.lineTo(-26, 24);
    c.closePath();
    c.fill();
    c.stroke();

    // Inner vault safe door & rivets
    c.fillStyle = flash ? '#ffffff' : '#713f12';
    c.beginPath();
    c.roundRect(-20, -14, 46, 28, 5);
    c.fill();
    c.strokeStyle = '#fde047';
    c.lineWidth = 1.6;
    c.stroke();

    // Spinning golden vault crest
    c.save();
    c.translate(3, 0);
    c.fillStyle = '#fde047';
    c.font = 'bold 17px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('🪙', 0, 1);
    c.restore();

    // HP Bar + 10s Escape Countdown
    const bw = 72;
    const by = -35;
    c.fillStyle = 'rgba(0,0,0,0.75)';
    c.fillRect(-bw / 2, by, bw, 6);
    c.fillStyle = '#fde047';
    c.fillRect(-bw / 2, by, bw * Math.max(0, e.hp / e.maxHp), 6);
    c.strokeStyle = '#fef9c3';
    c.lineWidth = 1;
    c.strokeRect(-bw / 2, by, bw, 6);

    c.fillStyle = e.escapeTimer < 3 ? '#f87171' : '#fef08a';
    c.font = 'bold 11px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'bottom';
    c.fillText(`💰 黃金金庫 ${Math.max(0, e.escapeTimer).toFixed(1)}s`, 0, by - 3);
    c.restore();
    return;
  }

  if (e.type === 'ace_elite') {
    // 【王牌小隊伏擊】：帶閃耀金色光環的精英包夾戰機
    const pulse = Math.sin(e.t * 14) * 3;
    c.save();
    c.globalCompositeOperation = 'lighter';
    drawGlowSprite(c, '#fbbf24', 0, 0, 42 + pulse, 0.56);
    // Rotating golden aura ring
    c.rotate(e.t * 4.5);
    c.strokeStyle = '#fde047';
    c.lineWidth = 2.4;
    c.setLineDash([12, 8]);
    c.beginPath();
    c.arc(0, 0, 30 + pulse * 0.4, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
    c.restore();

    drawEnemyThruster(c, 22, -8, 19, 3.8, '#fde047', e.t);
    drawEnemyThruster(c, 22, 8, 19, 3.8, '#fb923c', e.t);

    // Sleek crimson-gold swept-wing ace interceptor chassis
    c.fillStyle = flash ? '#ffffff' : '#7c2d12';
    c.strokeStyle = '#fde047';
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(-28, 0);
    c.lineTo(-4, -10);
    c.lineTo(14, -22);
    c.lineTo(24, -14);
    c.lineTo(16, 0);
    c.lineTo(24, 14);
    c.lineTo(14, 22);
    c.lineTo(-4, 10);
    c.closePath();
    c.fill();
    c.stroke();

    c.fillStyle = flash ? '#ffffff' : '#f59e0b';
    c.beginPath();
    c.moveTo(-20, 0);
    c.lineTo(8, -8);
    c.lineTo(12, 0);
    c.lineTo(8, 8);
    c.closePath();
    c.fill();
    drawEnemyCore(c, -8, 0, 4.4, '#fef08a');

    // HP Bar + ACE tag
    const bw = 46;
    const by = -28;
    c.fillStyle = 'rgba(0,0,0,0.72)';
    c.fillRect(-bw / 2, by, bw, 5);
    c.fillStyle = '#fde047';
    c.fillRect(-bw / 2, by, bw * Math.max(0, e.hp / e.maxHp), 5);
    c.fillStyle = '#fef08a';
    c.font = 'bold 10px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'bottom';
    c.fillText('★ ACE', 0, by - 2);
    c.restore();
    return;
  }

  const isMed = e.sizeClass === 'medium';
  const baseFill = flash ? '#ffffff' : es.dark;
  const topFill = flash ? '#ffffff' : es.body;
  c.strokeStyle = es.trim;
  c.lineWidth = isMed ? 2.1 : 1.5;

  if (theme === 'clouds') {
    // S1 雲海前線：動態副翼噴射截擊機 / 雙尾撐空中重巡洋艦
    drawEnemyThruster(c, e.w * 0.42, isMed ? -11 : 0, isMed ? 18 : 13, isMed ? 4 : 3, '#38bdf8', e.t);
    if (isMed) drawEnemyThruster(c, e.w * 0.42, 11, 18, 4, '#38bdf8', e.t);
    const flap = Math.sin(e.t * 14) * 3;
    if (!isMed) {
      c.fillStyle = baseFill;
      c.beginPath();
      c.moveTo(-20, 0);
      c.lineTo(10, -15 - flap * 0.4);
      c.lineTo(16, -9);
      c.lineTo(8, 0);
      c.lineTo(16, 9);
      c.lineTo(10, 15 + flap * 0.4);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = topFill;
      c.beginPath();
      c.moveTo(-16, 0);
      c.lineTo(6, -7);
      c.lineTo(10, 0);
      c.lineTo(6, 7);
      c.closePath();
      c.fill();
      drawEnemyCore(c, -6, 0, 3.4, es.core);
    } else {
      const recoil = Math.max(0, Math.sin(e.t * 8)) * 4;
      c.fillStyle = es.trim;
      c.fillRect(-e.w * 0.56 + recoil, -14, 16, 4);
      c.fillRect(-e.w * 0.56 + recoil, 10, 16, 4);
      c.fillStyle = baseFill;
      c.beginPath();
      c.moveTo(-e.w * 0.48, 0);
      c.lineTo(-e.w * 0.16, -e.h * 0.52);
      c.lineTo(e.w * 0.46, -e.h * 0.42);
      c.lineTo(e.w * 0.34, 0);
      c.lineTo(e.w * 0.46, e.h * 0.42);
      c.lineTo(-e.w * 0.16, e.h * 0.52);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = topFill;
      c.beginPath();
      c.roundRect(-e.w * 0.28, -e.h * 0.28, e.w * 0.56, e.h * 0.56, 5);
      c.fill();
      c.stroke();
      drawEnemyCore(c, -e.w * 0.22, 0, 5.5, es.core);
    }
  } else if (theme === 'canyon') {
    // S2 峽谷基地：往復後座懸浮砲艇 / 旋轉雷達雙砲堡壘
    drawEnemyThruster(c, e.w * 0.44, 0, isMed ? 18 : 12, isMed ? 5 : 3.2, '#fb923c', e.t);
    const recoil = Math.sin(e.t * 9) * 3;
    if (!isMed) {
      c.fillStyle = es.trim;
      c.fillRect(-24 + recoil, -3.2, 13, 6.4);
      c.fillStyle = baseFill;
      c.beginPath();
      c.roundRect(-15, -12, 30, 24, 5);
      c.fill();
      c.stroke();
      c.fillStyle = topFill;
      c.beginPath();
      c.roundRect(-10, -7.5, 20, 15, 3);
      c.fill();
      drawEnemyCore(c, -2, 0, 3.8, es.core);
    } else {
      c.fillStyle = es.trim;
      c.fillRect(-e.w * 0.58 + recoil, -15, 20, 6.5);
      c.fillRect(-e.w * 0.58 - recoil, 8.5, 20, 6.5);
      c.fillStyle = baseFill;
      c.beginPath();
      c.roundRect(-e.w * 0.44, -e.h * 0.46, e.w * 0.88, e.h * 0.92, 6);
      c.fill();
      c.stroke();
      c.fillStyle = topFill;
      c.fillRect(-e.w * 0.3, -e.h * 0.32, e.w * 0.6, e.h * 0.64);
      // Rotating dorsal radar dish
      c.save();
      c.rotate(e.t * 4);
      c.strokeStyle = '#fbbf24';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, 11, -0.9, 0.9);
      c.moveTo(0, 0);
      c.lineTo(11, 0);
      c.stroke();
      c.restore();
      drawEnemyCore(c, 0, 0, 5.2, es.core);
    }
  } else if (theme === 'cyber') {
    // S3 霓虹都會：雙層反旋光刃手裡劍 / 開合霓虹翼螳螂戰機
    if (!isMed) {
      c.save();
      c.rotate(e.t * 5.2);
      c.fillStyle = baseFill;
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI / 4) * i;
        const r = i % 2 === 0 ? 17 : 6.5;
        if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
      c.save();
      c.rotate(-e.t * 6.5);
      c.strokeStyle = '#22d3ee';
      c.lineWidth = 1.6;
      c.strokeRect(-7, -7, 14, 14);
      c.restore();
      drawEnemyCore(c, 0, 0, 4, es.core);
    } else {
      const wingOpen = Math.sin(e.t * 5) * 6;
      drawEnemyThruster(c, e.w * 0.34, 0, 18, 4.5, '#e879f9', e.t);
      c.fillStyle = baseFill;
      c.beginPath();
      c.moveTo(-e.w * 0.54, 0);
      c.lineTo(0, -e.h * 0.52 - wingOpen);
      c.lineTo(e.w * 0.46, -e.h * 0.24 - wingOpen * 0.5);
      c.lineTo(e.w * 0.2, 0);
      c.lineTo(e.w * 0.46, e.h * 0.24 + wingOpen * 0.5);
      c.lineTo(0, e.h * 0.52 + wingOpen);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = topFill;
      c.beginPath();
      c.moveTo(-e.w * 0.36, 0);
      c.lineTo(e.w * 0.16, -e.h * 0.24);
      c.lineTo(e.w * 0.16, e.h * 0.24);
      c.closePath();
      c.fill();
      drawEnemyCore(c, -9, 0, 6, es.core);
    }
  } else if (theme === 'ocean') {
    // S4 深海平台：擺動胸鰭仿生鬼蝠魟 / 五觸手裝甲鸚鵡螺
    drawEnemyThruster(c, e.w * 0.42, 0, 12, 3.2, '#2dd4bf', e.t);
    if (!isMed) {
      const fin = Math.sin(e.t * 12) * 5;
      c.fillStyle = baseFill;
      c.beginPath();
      c.moveTo(-18, 0);
      c.quadraticCurveTo(-4, -18 - fin, 14, -8);
      c.lineTo(22, fin * 0.5);
      c.lineTo(14, 8);
      c.quadraticCurveTo(-4, 18 + fin, -18, 0);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = topFill;
      c.beginPath();
      c.ellipse(-2, 0, 11, 6, 0, 0, Math.PI * 2);
      c.fill();
      drawEnemyCore(c, -9, 0, 3.4, es.core);
    } else {
      c.strokeStyle = es.trim;
      c.lineWidth = 2.6;
      c.lineCap = 'round';
      for (let i = -2; i <= 2; i++) {
        const ty = i * 7.5;
        const wv = Math.sin(e.t * 8 + i * 1.1) * 7;
        c.beginPath();
        c.moveTo(e.w * 0.26, ty);
        c.quadraticCurveTo(e.w * 0.45, ty + wv, e.w * 0.62, ty - wv * 0.5);
        c.stroke();
      }
      c.fillStyle = baseFill;
      c.beginPath();
      c.arc(-4, 0, e.h * 0.46, Math.PI * 0.5, Math.PI * 1.5);
      c.lineTo(e.w * 0.32, -e.h * 0.46);
      c.lineTo(e.w * 0.32, e.h * 0.46);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = topFill;
      c.beginPath();
      c.arc(-4, 0, e.h * 0.3, 0, Math.PI * 2);
      c.fill();
      drawEnemyCore(c, -12, 0, 6.2, es.core);
    }
  } else if (theme === 'lava') {
    // S5 熔岩工廠：高速旋轉熔岩鋸刃 / 開合爐膛重裝巡艦
    if (!isMed) {
      c.save();
      c.rotate(e.t * 8.5);
      c.fillStyle = baseFill;
      c.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = ((Math.PI * 2) / 12) * i;
        const r = i % 2 === 0 ? 17.5 : 10;
        if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
      c.fillStyle = topFill;
      c.beginPath();
      c.arc(0, 0, 8.5, 0, Math.PI * 2);
      c.fill();
      drawEnemyCore(c, 0, 0, 4.6, es.core);
    } else {
      const vent = Math.abs(Math.sin(e.t * 4)) * 5;
      drawEnemyThruster(c, e.w * 0.44, -10, 18, 4.5, '#f97316', e.t);
      drawEnemyThruster(c, e.w * 0.44, 10, 18, 4.5, '#f97316', e.t);
      c.fillStyle = baseFill;
      c.beginPath();
      c.moveTo(-e.w * 0.56, 0);
      c.lineTo(-e.w * 0.14, -e.h * 0.48 - vent);
      c.lineTo(e.w * 0.44, -e.h * 0.42);
      c.lineTo(e.w * 0.44, e.h * 0.42);
      c.lineTo(-e.w * 0.14, e.h * 0.48 + vent);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = topFill;
      c.fillRect(-e.w * 0.26, -e.h * 0.25, e.w * 0.56, e.h * 0.5);
      drawEnemyCore(c, -8, 0, 8, es.core);
    }
  } else if (theme === 'orbital') {
    // S6 軌道電梯：折疊太陽能板衛星 / 旋轉離心環軌道護衛艦
    const panelTilt = Math.sin(e.t * 4.5) * 0.18;
    c.save();
    c.rotate(panelTilt);
    c.fillStyle = '#1d4ed8';
    c.strokeStyle = '#93c5fd';
    c.lineWidth = 1.4;
    c.fillRect(-6, -e.h * 0.72, 12, e.h * 1.44);
    c.strokeRect(-6, -e.h * 0.72, 12, e.h * 1.44);
    c.restore();
    if (isMed) {
      c.save();
      c.rotate(e.t * 3.5);
      c.strokeStyle = '#60a5fa';
      c.lineWidth = 3;
      c.setLineDash([10, 6]);
      c.beginPath();
      c.arc(0, 0, e.h * 0.52, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }
    c.fillStyle = baseFill;
    c.beginPath();
    c.arc(0, 0, isMed ? e.h * 0.38 : 11.5, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = topFill;
    c.beginPath();
    c.arc(0, 0, isMed ? e.h * 0.25 : 7.5, 0, Math.PI * 2);
    c.fill();
    drawEnemyCore(c, -4, 0, isMed ? 5.5 : 3.5, es.core);
  } else if (theme === 'space') {
    // S7 宇宙艦隊：雙離子尾楔翼星際戰機 / 側舷光束驅逐艦
    drawEnemyThruster(c, e.w * 0.44, -6, isMed ? 20 : 14, 3.2, '#818cf8', e.t);
    drawEnemyThruster(c, e.w * 0.44, 6, isMed ? 20 : 14, 3.2, '#818cf8', e.t);
    if (!isMed) {
      c.fillStyle = baseFill;
      c.beginPath();
      c.moveTo(-20, 0);
      c.lineTo(14, -14);
      c.lineTo(18, -5);
      c.lineTo(10, 0);
      c.lineTo(18, 5);
      c.lineTo(14, 14);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = topFill;
      c.beginPath();
      c.ellipse(-2, 0, 12, 5.5, 0, 0, Math.PI * 2);
      c.fill();
      drawEnemyCore(c, -7, 0, 3.4, es.core);
    } else {
      c.fillStyle = baseFill;
      c.beginPath();
      c.moveTo(-e.w * 0.56, 0);
      c.lineTo(e.w * 0.48, -e.h * 0.52);
      c.lineTo(e.w * 0.34, -e.h * 0.16);
      c.lineTo(e.w * 0.46, 0);
      c.lineTo(e.w * 0.34, e.h * 0.16);
      c.lineTo(e.w * 0.48, e.h * 0.52);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = topFill;
      c.fillRect(-e.w * 0.24, -e.h * 0.18, e.w * 0.52, e.h * 0.36);
      drawEnemyCore(c, -10, 0, 6.2, es.core);
    }
  } else if (theme === 'hive') {
    // S8 異星母巢：高速振翅異星毒蜂 / 旋轉甲殼瓣膜母蟲
    const flap = Math.sin(e.t * 22) * 8;
    if (!isMed) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = '#4ade80';
      c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(0, -7);
      c.lineTo(15, -18 + flap);
      c.moveTo(0, 7);
      c.lineTo(15, 18 - flap);
      c.stroke();
      c.restore();
      c.fillStyle = baseFill;
      c.beginPath();
      c.ellipse(0, 0, 16, 10, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = topFill;
      c.beginPath();
      c.ellipse(-2, 0, 10, 6, 0, 0, Math.PI * 2);
      c.fill();
      drawEnemyCore(c, -7, 0, 4.2, '#bef264');
    } else {
      c.save();
      c.rotate(e.t * 1.4);
      c.fillStyle = baseFill;
      c.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = ((Math.PI * 2) / 12) * i;
        const r = i % 2 === 0 ? e.w * 0.48 : e.w * 0.31;
        if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
      c.fillStyle = '#bef264';
      c.beginPath();
      c.arc(-4, 0, 11, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#090d16';
      c.beginPath();
      c.arc(-7, Math.sin(e.t * 3) * 2, 4.8, 0, Math.PI * 2);
      c.fill();
    }
  } else if (theme === 'glacier') {
    // S9 極地冰原：懸浮冰晶稜鏡 / 展開霜翼冰川巨獸
    drawEnemyThruster(c, e.w * 0.46, 0, 14, 3.5, '#7dd3fc', e.t);
    const orbitR = isMed ? e.h * 0.56 : 16;
    for (let i = 0; i < (isMed ? 4 : 2); i++) {
      const a = e.t * 3.8 + ((Math.PI * 2) / (isMed ? 4 : 2)) * i;
      c.fillStyle = '#e0f2fe';
      c.beginPath();
      c.arc(Math.cos(a) * orbitR, Math.sin(a) * orbitR, isMed ? 3.8 : 2.5, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = baseFill;
    c.beginPath();
    c.moveTo(-e.w * 0.54, 0);
    c.lineTo(-e.w * 0.05, -e.h * 0.52);
    c.lineTo(e.w * 0.5, 0);
    c.lineTo(-e.w * 0.05, e.h * 0.52);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = topFill;
    c.beginPath();
    c.moveTo(-e.w * 0.34, 0);
    c.lineTo(0, -e.h * 0.3);
    c.lineTo(e.w * 0.3, 0);
    c.lineTo(0, e.h * 0.3);
    c.closePath();
    c.fill();
    drawEnemyCore(c, -2, 0, isMed ? 6.5 : 3.8, es.core);
  } else if (theme === 'rift') {
    // S10 超維裂隙：相位閃爍菱形幽影 / 旋轉次元傳送門護衛艦
    c.globalAlpha = 0.7 + 0.3 * Math.abs(Math.sin(e.t * 9));
    c.save();
    c.rotate(e.t * 3.2);
    c.strokeStyle = '#f0abfc';
    c.lineWidth = 1.6;
    c.setLineDash([6, 4]);
    c.beginPath();
    c.arc(0, 0, isMed ? e.h * 0.54 : 15, 0, Math.PI * 2);
    c.stroke();
    c.restore();
    c.fillStyle = baseFill;
    c.beginPath();
    c.moveTo(-e.w * 0.52, 0);
    c.lineTo(e.w * 0.4, -e.h * 0.5);
    c.lineTo(e.w * 0.16, 0);
    c.lineTo(e.w * 0.4, e.h * 0.5);
    c.closePath();
    c.fill();
    c.stroke();
    drawEnemyCore(c, -4, 0, isMed ? 6.5 : 3.8, es.core);
    c.globalAlpha = 1;
  } else if (theme === 'solar') {
    // S11 恆星日冕：旋轉日珥火輪 / 展開黃金太陽帆戰車
    c.save();
    c.rotate(e.t * 4);
    c.fillStyle = '#f59e0b';
    const spikes = isMed ? 12 : 8;
    c.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const a = ((Math.PI * 2) / (spikes * 2)) * i;
      const r = i % 2 === 0 ? (isMed ? e.h * 0.58 : 17) : isMed ? e.h * 0.38 : 11;
      if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath();
    c.fill();
    c.restore();
    c.fillStyle = baseFill;
    c.beginPath();
    c.arc(0, 0, isMed ? e.h * 0.38 : 11, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    drawEnemyCore(c, -2, 0, isMed ? 7 : 4.6, '#fef08a');
  } else if (theme === 'abyss_throne') {
    // S12 終焉神殿：黑金聖環審判機 / 開合聖櫃方尖艦
    const open = Math.sin(e.t * 5) * 4;
    drawEnemyThruster(c, e.w * 0.44, 0, 16, 4, '#fbbf24', e.t);
    c.fillStyle = baseFill;
    c.beginPath();
    c.moveTo(-e.w * 0.54, 0);
    c.lineTo(0, -e.h * 0.56 - open * 0.5);
    c.lineTo(e.w * 0.46, -e.h * 0.25);
    c.lineTo(e.w * 0.46, e.h * 0.25);
    c.lineTo(0, e.h * 0.56 + open * 0.5);
    c.closePath();
    c.fill();
    c.stroke();
    c.strokeStyle = '#fbbf24';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(-e.w * 0.35, 0);
    c.lineTo(e.w * 0.3, 0);
    c.moveTo(0, -e.h * 0.34);
    c.lineTo(0, e.h * 0.34);
    c.stroke();
    drawEnemyCore(c, -5, 0, isMed ? 6.8 : 4, '#ef4444');
  } else if (theme === 'junkyard') {
    // S13 機械墳場：電焊鋸齒廢鐵機 / 開合液壓粉碎爪巨艇
    drawEnemyThruster(c, e.w * 0.46, 0, 14, 4, '#f59e0b', e.t);
    const jaw = Math.sin(e.t * 8) * 5;
    c.fillStyle = es.trim;
    c.fillRect(-e.w * 0.58, -e.h * 0.36 - jaw * 0.4, e.w * 0.28, 6);
    c.fillRect(-e.w * 0.58, e.h * 0.36 - 6 + jaw * 0.4, e.w * 0.28, 6);
    c.fillStyle = baseFill;
    c.beginPath();
    c.roundRect(-e.w * 0.36, -e.h * 0.44, e.w * 0.82, e.h * 0.88, 4);
    c.fill();
    c.stroke();
    c.fillStyle = topFill;
    c.fillRect(-e.w * 0.2, -e.h * 0.26, e.w * 0.48, e.h * 0.52);
    drawEnemyCore(c, -4, 0, isMed ? 6 : 3.5, es.core);
  } else if (theme === 'matrix') {
    // S14 量子矩陣：嵌套反旋超立方體 / 軌道位元演算中樞
    const sz = isMed ? e.h * 0.44 : 13;
    c.save();
    c.rotate(e.t * 3.4);
    c.fillStyle = baseFill;
    c.fillRect(-sz, -sz, sz * 2, sz * 2);
    c.strokeRect(-sz, -sz, sz * 2, sz * 2);
    c.restore();
    c.save();
    c.rotate(-e.t * 4.8);
    c.fillStyle = topFill;
    c.strokeStyle = '#34d399';
    c.lineWidth = 1.6;
    c.fillRect(-sz * 0.62, -sz * 0.62, sz * 1.24, sz * 1.24);
    c.strokeRect(-sz * 0.62, -sz * 0.62, sz * 1.24, sz * 1.24);
    c.restore();
    drawEnemyCore(c, 0, 0, isMed ? 5.5 : 3.4, es.core);
  } else if (theme === 'toxic') {
    // S15 酸雨荒原：脈動劇毒胞囊 / 旋轉酸液噴灑重艦
    const pulse = 1 + Math.sin(e.t * 10) * 0.1;
    drawEnemyThruster(c, e.w * 0.44, 0, 14, 3.8, '#a3e635', e.t);
    c.save();
    c.scale(pulse, 2 - pulse);
    c.fillStyle = baseFill;
    c.beginPath();
    c.ellipse(0, 0, e.w * 0.46, e.h * 0.44, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = '#bef264';
    c.beginPath();
    c.arc(5, -5, isMed ? 7 : 4, 0, Math.PI * 2);
    c.arc(5, 6, isMed ? 6 : 3.5, 0, Math.PI * 2);
    c.fill();
    c.restore();
    drawEnemyCore(c, -9, 0, isMed ? 5.5 : 3.5, es.core);
  } else if (theme === 'blackhole') {
    // S16 重力黑洞：斜交吸積盤奇點球 / 雙重力錨艦
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = '#fb923c';
    c.lineWidth = 2.4;
    c.beginPath();
    c.ellipse(0, 0, e.w * 0.56, e.h * 0.22, e.t * 2.5, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = '#c084fc';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(0, 0, e.w * 0.52, e.h * 0.2, -e.t * 2.2, 0, Math.PI * 2);
    c.stroke();
    c.restore();
    c.fillStyle = '#020617';
    c.strokeStyle = '#c084fc';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 0, isMed ? e.h * 0.36 : 10, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  } else if (theme === 'crimson_nebula') {
    // S17 緋紅星雲：紅蓮光刃飛翼機 / 開合羽翼女武神親衛艦
    const blade = Math.sin(e.t * 9) * 4;
    drawEnemyThruster(c, e.w * 0.42, 0, 16, 4, '#fb7185', e.t);
    c.fillStyle = baseFill;
    c.beginPath();
    c.moveTo(-e.w * 0.56, 0);
    c.lineTo(e.w * 0.14, -e.h * 0.56 - blade * 0.5);
    c.lineTo(e.w * 0.5, -e.h * 0.2);
    c.lineTo(0, 0);
    c.lineTo(e.w * 0.5, e.h * 0.2);
    c.lineTo(e.w * 0.14, e.h * 0.56 + blade * 0.5);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = topFill;
    c.beginPath();
    c.moveTo(-e.w * 0.38, 0);
    c.lineTo(e.w * 0.14, -e.h * 0.26);
    c.lineTo(e.w * 0.14, e.h * 0.26);
    c.closePath();
    c.fill();
    drawEnemyCore(c, -8, 0, isMed ? 5.8 : 3.6, '#fde047');
  } else if (theme === 'clockwork') {
    // S18 時間齒輪：雙嚙合黃金齒輪 / 擺動鐘擺蒸汽飛艦
    c.save();
    c.rotate(e.t * 4.5);
    c.fillStyle = baseFill;
    c.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = ((Math.PI * 2) / 12) * i;
      const r = i % 2 === 0 ? e.h * 0.54 : e.h * 0.34;
      if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
    if (isMed) {
      const swing = Math.sin(e.t * 4.5) * 0.65;
      c.save();
      c.rotate(swing);
      c.strokeStyle = '#fcd34d';
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(0, e.h * 0.58);
      c.stroke();
      c.fillStyle = '#fde047';
      c.beginPath();
      c.arc(0, e.h * 0.58, 5, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    drawEnemyCore(c, 0, 0, isMed ? 6 : 3.8, es.core);
  } else if (theme === 'void_edge') {
    // S19 虛空邊境：黑白陰陽雙生裂片機 / 雙極反轉鏡艦
    c.save();
    c.rotate(Math.sin(e.t * 4) * 0.2);
    // Upper dark chaos half
    c.fillStyle = flash ? '#ffffff' : '#020617';
    c.strokeStyle = '#f8fafc';
    c.beginPath();
    c.moveTo(-e.w * 0.52, 0);
    c.lineTo(0, -e.h * 0.52);
    c.lineTo(e.w * 0.48, 0);
    c.closePath();
    c.fill();
    c.stroke();
    // Lower white order half
    c.fillStyle = flash ? '#ffffff' : '#f8fafc';
    c.strokeStyle = '#0f172a';
    c.beginPath();
    c.moveTo(-e.w * 0.52, 0);
    c.lineTo(0, e.h * 0.52);
    c.lineTo(e.w * 0.48, 0);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
    drawEnemyCore(c, 0, 0, isMed ? 5.8 : 3.5, '#f43f5e');
  } else {
    // S20 創世星海：雙星環創世八面體 / 四翼天界主權戰艦
    c.save();
    c.rotate(e.t * 2.8);
    c.strokeStyle = '#fde047';
    c.lineWidth = 1.8;
    c.setLineDash([8, 5]);
    c.beginPath();
    c.arc(0, 0, isMed ? e.h * 0.58 : 16, 0, Math.PI * 2);
    c.stroke();
    c.restore();
    c.fillStyle = topFill;
    c.beginPath();
    c.moveTo(-e.w * 0.54, 0);
    c.lineTo(0, -e.h * 0.54);
    c.lineTo(e.w * 0.52, 0);
    c.lineTo(0, e.h * 0.54);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = baseFill;
    c.beginPath();
    c.moveTo(-e.w * 0.28, 0);
    c.lineTo(0, -e.h * 0.28);
    c.lineTo(e.w * 0.28, 0);
    c.lineTo(0, e.h * 0.28);
    c.closePath();
    c.fill();
    drawEnemyCore(c, 0, 0, isMed ? 6.5 : 4, '#38bdf8');
  }

  // 感電／燃燒異常光暈
  if (e.shockTimer > 0 || e.burnTimer > 0) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    if (e.shockTimer > 0) drawGlowSprite(c, '#c084fc', 0, 0, isMed ? 28 : 16, 0.45);
    if (e.burnTimer > 0) drawGlowSprite(c, '#fb923c', 0, 0, isMed ? 26 : 15, 0.42);
    c.restore();
  }

  if (isMed) {
    const bw = Math.max(40, e.w * 0.72);
    const by = -e.h * 0.5 - 10;
    c.fillStyle = 'rgba(0,0,0,0.68)';
    c.fillRect(-bw / 2, by, bw, 5);
    c.fillStyle = es.trim;
    c.fillRect(-bw / 2, by, bw * Math.max(0, e.hp / e.maxHp), 5);
  }
  c.restore();
}
