import type { EnemyEntity } from '../entities/pools';
import { currentStage, type GameState } from '../game/gameState';
import { drawGlowSprite } from './glowCache';

/** 20 大關卡主題小怪與中型敵機外型繪製 */
export function drawEnemy(
  c: CanvasRenderingContext2D,
  state: GameState,
  e: EnemyEntity
): void {
  const st = currentStage(state);
  const es = st.enemyStyle;
  const theme = st.theme;
  c.save();
  c.translate(e.x, e.y);

  if (e.type === 'sniper' && e.aimTimer > 0) {
    c.save();
    c.strokeStyle = 'rgba(255,23,68,0.88)';
    c.lineWidth = 1.8;
    c.setLineDash([8, 6]);
    c.beginPath();
    c.moveTo(-22, 0);
    c.lineTo(state.player.x - e.x, e.aimY - e.y);
    c.stroke();
    c.restore();
  }

  const flash = e.hitFlash > 0;
  if (e.type === 'supply') {
    c.fillStyle = flash ? '#ffffff' : '#15803d';
    c.beginPath();
    c.roundRect(-22, -15, 44, 30, 7);
    c.fill();
    c.strokeStyle = '#86efac';
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = '#ffffff';
    c.font = 'bold 12px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('CHIP', 0, 1);
    c.restore();
    return;
  }

  const isMed = e.sizeClass === 'medium';
  c.fillStyle = flash ? '#ffffff' : isMed ? es.dark : es.body;
  c.strokeStyle = es.trim;
  c.lineWidth = isMed ? 2.2 : 1.6;

  if (theme === 'clouds') {
    if (!isMed) {
      c.beginPath();
      c.moveTo(-19, 0);
      c.lineTo(14, -13);
      c.lineTo(8, 0);
      c.lineTo(14, 13);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = es.core;
      c.beginPath();
      c.arc(-4, 0, 3.2, 0, Math.PI * 2);
      c.fill();
    } else {
      c.beginPath();
      c.moveTo(-e.w * 0.5, 0);
      c.lineTo(-e.w * 0.2, -e.h * 0.48);
      c.lineTo(e.w * 0.42, -e.h * 0.4);
      c.lineTo(e.w * 0.5, 0);
      c.lineTo(e.w * 0.42, e.h * 0.4);
      c.lineTo(-e.w * 0.2, e.h * 0.48);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = es.core;
      c.fillRect(-e.w * 0.32, -5, 16, 10);
    }
  } else if (theme === 'canyon') {
    if (!isMed) {
      c.beginPath();
      c.roundRect(-15, -11, 30, 22, 4);
      c.fill();
      c.stroke();
      c.fillStyle = es.trim;
      c.fillRect(-23, -3, 10, 6);
      c.fillStyle = es.core;
      c.beginPath();
      c.arc(2, 0, 4, 0, Math.PI * 2);
      c.fill();
    } else {
      c.beginPath();
      c.roundRect(-e.w * 0.44, -e.h * 0.44, e.w * 0.88, e.h * 0.88, 6);
      c.fill();
      c.stroke();
      c.fillStyle = es.trim;
      c.fillRect(-e.w * 0.56, -14, 18, 7);
      c.fillRect(-e.w * 0.56, 7, 18, 7);
      c.fillStyle = es.core;
      c.beginPath();
      c.arc(0, 0, 8, 0, Math.PI * 2);
      c.fill();
    }
  } else if (theme === 'cyber') {
    if (!isMed) {
      c.save();
      c.rotate(e.t * 4);
      c.beginPath();
      c.moveTo(0, -16);
      c.lineTo(6, -5);
      c.lineTo(16, 0);
      c.lineTo(6, 5);
      c.lineTo(0, 16);
      c.lineTo(-6, 5);
      c.lineTo(-16, 0);
      c.lineTo(-6, -5);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = es.core;
      c.beginPath();
      c.arc(0, 0, 4, 0, Math.PI * 2);
      c.fill();
      c.restore();
    } else {
      c.beginPath();
      c.moveTo(-e.w * 0.52, 0);
      c.lineTo(0, -e.h * 0.52);
      c.lineTo(e.w * 0.46, -e.h * 0.2);
      c.lineTo(e.w * 0.2, 0);
      c.lineTo(e.w * 0.46, e.h * 0.2);
      c.lineTo(0, e.h * 0.52);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = es.core;
      c.beginPath();
      c.arc(-8, 0, 6, 0, Math.PI * 2);
      c.fill();
    }
  } else if (theme === 'ocean') {
    if (!isMed) {
      c.beginPath();
      c.ellipse(-2, 0, 16, 10, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      const tail = Math.sin(e.t * 16) * 4;
      c.beginPath();
      c.moveTo(12, 0);
      c.lineTo(23, -9 + tail);
      c.lineTo(23, 9 + tail);
      c.closePath();
      c.fill();
      c.fillStyle = es.core;
      c.beginPath();
      c.arc(-9, -2, 3.2, 0, Math.PI * 2);
      c.fill();
    } else {
      c.beginPath();
      c.arc(-4, 0, e.h * 0.45, Math.PI * 0.5, Math.PI * 1.5);
      c.lineTo(e.w * 0.35, -e.h * 0.45);
      c.lineTo(e.w * 0.35, e.h * 0.45);
      c.closePath();
      c.fill();
      c.stroke();
      c.strokeStyle = es.trim;
      for (let ty = -14; ty <= 14; ty += 7) {
        c.beginPath();
        c.moveTo(e.w * 0.35, ty);
        c.lineTo(e.w * 0.55, ty + Math.sin(e.t * 10 + ty) * 5);
        c.stroke();
      }
      c.fillStyle = es.core;
      c.beginPath();
      c.arc(-10, 0, 6.5, 0, Math.PI * 2);
      c.fill();
    }
  } else if (theme === 'lava') {
    if (!isMed) {
      c.save();
      c.rotate(e.t * 7);
      c.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = ((Math.PI * 2) / 12) * i;
        const r = i % 2 === 0 ? 16 : 10;
        if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
      c.fillStyle = es.core;
      c.beginPath();
      c.arc(0, 0, 5, 0, Math.PI * 2);
      c.fill();
    } else {
      c.beginPath();
      c.moveTo(-e.w * 0.56, 0);
      c.lineTo(-e.w * 0.15, -e.h * 0.48);
      c.lineTo(e.w * 0.45, -e.h * 0.42);
      c.lineTo(e.w * 0.45, e.h * 0.42);
      c.lineTo(-e.w * 0.15, e.h * 0.48);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = es.core;
      c.beginPath();
      c.arc(-8, 0, 9, 0, Math.PI * 2);
      c.fill();
    }
  } else if (theme === 'orbital') {
    c.fillStyle = '#1d4ed8';
    c.fillRect(-6, -e.h * 0.65, 12, e.h * 1.3);
    c.strokeStyle = '#93c5fd';
    c.strokeRect(-6, -e.h * 0.65, 12, e.h * 1.3);
    c.fillStyle = flash ? '#ffffff' : isMed ? es.dark : es.body;
    c.strokeStyle = es.trim;
    c.beginPath();
    c.arc(0, 0, isMed ? e.h * 0.42 : 11, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = es.core;
    c.beginPath();
    c.arc(-4, 0, isMed ? 6 : 3.5, 0, Math.PI * 2);
    c.fill();
  } else if (theme === 'space') {
    if (!isMed) {
      c.beginPath();
      c.ellipse(0, 0, 18, 8, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = es.core;
      c.beginPath();
      c.arc(0, -2, 5, Math.PI, 0);
      c.fill();
    } else {
      c.beginPath();
      c.moveTo(-e.w * 0.54, 0);
      c.lineTo(e.w * 0.48, -e.h * 0.5);
      c.lineTo(e.w * 0.32, 0);
      c.lineTo(e.w * 0.48, e.h * 0.5);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = es.core;
      c.beginPath();
      c.arc(-4, 0, 7, 0, Math.PI * 2);
      c.fill();
    }
  } else if (theme === 'glacier') {
    c.beginPath();
    c.moveTo(-e.w * 0.5, 0);
    c.lineTo(0, -e.h * 0.5);
    c.lineTo(e.w * 0.5, 0);
    c.lineTo(0, e.h * 0.5);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = es.core;
    c.beginPath();
    c.arc(0, 0, isMed ? 7 : 4, 0, Math.PI * 2);
    c.fill();
  } else if (theme === 'rift') {
    c.globalAlpha = 0.65 + 0.35 * Math.abs(Math.sin(e.t * 8));
    c.beginPath();
    c.moveTo(-e.w * 0.5, 0);
    c.lineTo(e.w * 0.4, -e.h * 0.5);
    c.lineTo(e.w * 0.2, 0);
    c.lineTo(e.w * 0.4, e.h * 0.5);
    c.closePath();
    c.fill();
    c.stroke();
    c.globalAlpha = 1;
  } else if (theme === 'solar') {
    c.beginPath();
    c.arc(0, 0, isMed ? e.h * 0.45 : 13, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = '#fef08a';
    c.beginPath();
    c.arc(-4, 0, isMed ? 8 : 5, 0, Math.PI * 2);
    c.fill();
  } else if (theme === 'abyss_throne') {
    c.beginPath();
    c.moveTo(-e.w * 0.52, 0);
    c.lineTo(0, -e.h * 0.55);
    c.lineTo(e.w * 0.45, -e.h * 0.25);
    c.lineTo(e.w * 0.45, e.h * 0.25);
    c.lineTo(0, e.h * 0.55);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = '#ef4444';
    c.beginPath();
    c.arc(-6, 0, isMed ? 7 : 4, 0, Math.PI * 2);
    c.fill();
  } else if (theme === 'junkyard') {
    c.beginPath();
    c.roundRect(-e.w * 0.35, -e.h * 0.42, e.w * 0.8, e.h * 0.84, 4);
    c.fill();
    c.stroke();
    c.fillStyle = es.trim;
    c.fillRect(-e.w * 0.56, -e.h * 0.35, e.w * 0.26, 6);
    c.fillRect(-e.w * 0.56, e.h * 0.35 - 6, e.w * 0.26, 6);
  } else if (theme === 'matrix') {
    c.save();
    c.rotate(e.t * 3);
    c.strokeRect(-e.h * 0.4, -e.h * 0.4, e.h * 0.8, e.h * 0.8);
    c.fillRect(-e.h * 0.25, -e.h * 0.25, e.h * 0.5, e.h * 0.5);
    c.restore();
  } else if (theme === 'toxic') {
    c.beginPath();
    c.ellipse(0, 0, e.w * 0.46, e.h * 0.44, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = '#bef264';
    c.beginPath();
    c.arc(4, 0, isMed ? 9 : 5, 0, Math.PI * 2);
    c.fill();
  } else if (theme === 'blackhole') {
    c.beginPath();
    c.arc(0, 0, isMed ? e.h * 0.38 : 10, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.strokeStyle = '#fb923c';
    c.beginPath();
    c.ellipse(0, 0, e.w * 0.5, e.h * 0.2, e.t * 2, 0, Math.PI * 2);
    c.stroke();
  } else if (theme === 'crimson_nebula') {
    c.beginPath();
    c.moveTo(-e.w * 0.54, 0);
    c.lineTo(e.w * 0.2, -e.h * 0.55);
    c.lineTo(e.w * 0.48, -e.h * 0.18);
    c.lineTo(0, 0);
    c.lineTo(e.w * 0.48, e.h * 0.18);
    c.lineTo(e.w * 0.2, e.h * 0.55);
    c.closePath();
    c.fill();
    c.stroke();
  } else if (theme === 'clockwork') {
    c.save();
    c.rotate(e.t * 5);
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = ((Math.PI * 2) / 10) * i;
      const r = i % 2 === 0 ? e.h * 0.52 : e.h * 0.32;
      if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
  } else if (theme === 'void_edge') {
    c.beginPath();
    c.moveTo(-e.w * 0.5, 0);
    c.lineTo(-e.w * 0.1, -e.h * 0.5);
    c.lineTo(e.w * 0.5, -e.h * 0.2);
    c.lineTo(e.w * 0.1, e.h * 0.5);
    c.closePath();
    c.fill();
    c.stroke();
  } else if (theme === 'genesis') {
    c.beginPath();
    c.moveTo(-e.w * 0.5, 0);
    c.lineTo(0, -e.h * 0.55);
    c.lineTo(e.w * 0.5, 0);
    c.lineTo(0, e.h * 0.55);
    c.closePath();
    c.fill();
    c.stroke();
    c.strokeStyle = '#fde047';
    c.beginPath();
    c.arc(0, 0, isMed ? 14 : 7, 0, Math.PI * 2);
    c.stroke();
  } else {
    const flap = Math.sin(e.t * 18) * 7;
    if (!isMed) {
      c.beginPath();
      c.ellipse(0, 0, 15, 10, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.strokeStyle = '#4ade80';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(0, -8);
      c.lineTo(14, -18 + flap);
      c.moveTo(0, 8);
      c.lineTo(14, 18 - flap);
      c.stroke();
      c.fillStyle = '#bef264';
      c.beginPath();
      c.arc(-6, 0, 4.5, 0, Math.PI * 2);
      c.fill();
    } else {
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = ((Math.PI * 2) / 10) * i + e.t;
        const r = i % 2 === 0 ? e.w * 0.46 : e.w * 0.3;
        if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = '#bef264';
      c.beginPath();
      c.arc(-4, 0, 10, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#000';
      c.beginPath();
      c.arc(-7, 0, 4.5, 0, Math.PI * 2);
      c.fill();
    }
  }

  // Subtle status aura for shocked / burning enemies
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
    c.fillStyle = 'rgba(0,0,0,0.65)';
    c.fillRect(-bw / 2, by, bw, 5);
    c.fillStyle = es.trim;
    c.fillRect(-bw / 2, by, bw * Math.max(0, e.hp / e.maxHp), 5);
  }
  c.restore();
}
