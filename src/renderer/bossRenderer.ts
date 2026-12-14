import { CANVAS_W } from '../config/constants';
import type { BossState, GameState } from '../game/gameState';
import { drawGlowSprite, drawNeonBeam } from './glowCache';
import { spriteLoader } from './spriteLoader';

/** 全 20 關卡專屬大魔王、獨立可破壞副砲與三階段霓虹巨砲繪製 */
export function drawBossDreadnought(
  c: CanvasRenderingContext2D,
  state: GameState,
  bs: BossState
): void {
  const enraged = bs.phase === 3;
  const flash = bs.hitFlash > 0;
  const accent = bs.stunTimer > 0 ? '#c084fc' : enraged ? '#ef4444' : bs.color;

  // 三階段極光巨砲（Stage 5 / 19 / 20 為上下雙軌夾擊巨砲）
  const isDualLaser =
    bs.style === 'twins' || bs.style === 'void_twins' || bs.style === 'genesis_emperor';
  const laserOffsets = isDualLaser ? [-58, 58] : [0];

  if (bs.laserState === 'charge') {
    c.save();
    c.strokeStyle =
      Math.floor(state.time * 24) % 2 === 0 ? 'rgba(255,23,68,0.95)' : 'rgba(251,191,36,0.75)';
    c.lineWidth = 3;
    c.setLineDash([14, 10]);
    laserOffsets.forEach((oy) => {
      c.beginPath();
      c.moveTo(bs.x - 65, bs.y + oy);
      c.lineTo(0, bs.y + oy);
      c.stroke();
    });
    c.setLineDash([]);
    c.globalCompositeOperation = 'lighter';
    laserOffsets.forEach((oy) => {
      const chargeR = Math.max(8, 28 + Math.sin(state.time * 32) * 8);
      drawGlowSprite(c, '#ef4444', bs.x - 65, bs.y + oy, chargeR, 0.92);
      drawGlowSprite(c, '#fde047', bs.x - 65, bs.y + oy, chargeR * 0.55, 0.95);
    });
    c.restore();
  } else if (bs.laserState === 'fire') {
    const lh = (isDualLaser ? 46 : 64) + Math.sin(state.time * 50) * 7;
    const beamLen = Math.max(0, bs.x - 55);
    laserOffsets.forEach((oy) => {
      drawNeonBeam(c, 0, bs.y + oy, beamLen, lh, '#ef4444', '#fb923c', '#ffffff');
      c.save();
      c.globalCompositeOperation = 'lighter';
      drawGlowSprite(c, '#fb923c', bs.x - 58, bs.y + oy, lh * 0.72, 0.95);
      c.restore();
    });
  }

  c.save();
  c.translate(bs.x, bs.y);
  if (bs.style === 'stealth' && !bs.dying) {
    c.globalAlpha = 0.42 + 0.58 * Math.abs(Math.sin(bs.t * 2.8));
  }

  const hullColor = flash ? '#ffffff' : enraged ? '#5c1010' : '#1e293b';
  c.fillStyle = hullColor;
  c.strokeStyle = accent;
  c.lineWidth = 3;

  const bossSprite = spriteLoader.getBossSprite(bs.stageId);
  if (bossSprite) {
    const maxW = bs.w * 1.18;
    const maxH = bs.h * 1.18;
    const scale = Math.min(
      maxW / Math.max(1, bossSprite.naturalWidth),
      maxH / Math.max(1, bossSprite.naturalHeight)
    );
    const drawW = bossSprite.naturalWidth * scale;
    const drawH = bossSprite.naturalHeight * scale;
    c.drawImage(bossSprite, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
    if (flash) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      drawGlowSprite(c, '#ffffff', 0, 0, Math.max(drawW, drawH) * 0.45, 0.55);
      c.restore();
    }
  } else if (bs.style === 'carrier') {
    const thrust = 22 + Math.sin(state.time * 40) * 8;
    [-48, 0, 48].forEach((oy) => {
      c.fillStyle = accent;
      c.beginPath();
      c.moveTo(85, oy - 9);
      c.lineTo(112 + thrust, oy);
      c.lineTo(85, oy + 9);
      c.closePath();
      c.fill();
    });
    c.fillStyle = hullColor;
    c.beginPath();
    c.moveTo(-104, -52);
    c.lineTo(-42, -86);
    c.lineTo(68, -78);
    c.lineTo(94, -40);
    c.lineTo(94, 40);
    c.lineTo(68, 78);
    c.lineTo(-42, 86);
    c.lineTo(-104, 52);
    c.lineTo(-68, 28);
    c.lineTo(-86, 0);
    c.lineTo(-68, -28);
    c.closePath();
    c.fill();
    c.stroke();
  } else if (bs.style === 'mech') {
    c.fillStyle = flash ? '#ffffff' : '#451a03';
    c.fillRect(-20, 50, 26, 38);
    c.fillRect(24, 50, 26, 38);
    c.beginPath();
    c.roundRect(-64, -56, 128, 112, 12);
    c.fill();
    c.stroke();
    c.fillStyle = '#78350f';
    c.fillRect(-105, -76, 85, 26);
    c.strokeRect(-105, -76, 85, 26);
    c.fillRect(-105, 50, 85, 26);
    c.strokeRect(-105, 50, 85, 26);
    c.fillStyle = '#ef4444';
    c.fillRect(-52, -14, 34, 14);
  } else if (bs.style === 'stealth') {
    c.fillStyle = flash ? '#ffffff' : '#0f0724';
    c.beginPath();
    c.moveTo(-112, 0);
    c.lineTo(35, -88);
    c.lineTo(88, -68);
    c.lineTo(42, 0);
    c.lineTo(88, 68);
    c.lineTo(35, 88);
    c.closePath();
    c.fill();
    c.stroke();
    c.strokeStyle = '#22d3ee';
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(-90, 0);
    c.lineTo(45, -52);
    c.moveTo(-90, 0);
    c.lineTo(45, 52);
    c.stroke();
  } else if (bs.style === 'kraken') {
    c.strokeStyle = accent;
    c.lineWidth = 10;
    c.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const baseY = -55 + i * 22;
      const wave = Math.sin(bs.t * 4.5 + i * 1.1) * 26;
      c.beginPath();
      c.moveTo(-20, baseY);
      c.quadraticCurveTo(-75, baseY + wave, -112, baseY - wave * 0.6);
      c.stroke();
    }
    c.lineWidth = 3;
    c.fillStyle = flash ? '#ffffff' : '#115e59';
    c.beginPath();
    c.arc(16, 0, 68, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = '#fb7185';
    c.beginPath();
    c.arc(-18, -22, 10, 0, Math.PI * 2);
    c.arc(-18, 22, 10, 0, Math.PI * 2);
    c.fill();
  } else if (bs.style === 'twins') {
    const gap = 58;
    c.strokeStyle = '#fde047';
    c.lineWidth = 8 + Math.sin(state.time * 30) * 3;
    c.beginPath();
    c.moveTo(0, -gap);
    c.lineTo(0, gap);
    c.stroke();
    [-gap, gap].forEach((oy) => {
      c.fillStyle = flash ? '#ffffff' : '#450a0a';
      c.beginPath();
      c.moveTo(-88, oy);
      c.lineTo(-42, oy - 30);
      c.lineTo(74, oy - 26);
      c.lineTo(84, oy);
      c.lineTo(74, oy + 26);
      c.lineTo(-42, oy + 30);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = '#f97316';
      c.beginPath();
      c.arc(-28, oy, 13, 0, Math.PI * 2);
      c.fill();
    });
  } else if (bs.style === 'train') {
    [-58, 0, 58].forEach((oy) => {
      c.fillStyle = flash ? '#ffffff' : '#1e3a8a';
      c.beginPath();
      c.roundRect(-78, oy - 24, 156, 48, 8);
      c.fill();
      c.stroke();
      c.fillStyle = '#93c5fd';
      c.fillRect(-98, oy - 6, 26, 12);
      c.fillStyle = '#f43f5e';
      c.beginPath();
      c.arc(0, oy, 9, 0, Math.PI * 2);
      c.fill();
    });
  } else if (bs.style === 'flagship') {
    c.fillStyle = flash ? '#ffffff' : '#1e1b4b';
    c.beginPath();
    c.moveTo(-118, 0);
    c.lineTo(94, -84);
    c.lineTo(78, -32);
    c.lineTo(100, 0);
    c.lineTo(78, 32);
    c.lineTo(94, 84);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = '#6366f1';
    c.fillRect(-30, -28, 88, 12);
    c.fillRect(-30, 16, 88, 12);
  } else if (bs.style === 'frost_dragon') {
    c.fillStyle = flash ? '#ffffff' : '#0369a1';
    c.beginPath();
    c.moveTo(-116, 0);
    c.lineTo(-30, -86);
    c.lineTo(80, -56);
    c.lineTo(35, 0);
    c.lineTo(80, 56);
    c.lineTo(-30, 86);
    c.closePath();
    c.fill();
    c.stroke();
  } else if (bs.style === 'dimension') {
    c.save();
    c.rotate(bs.t * 1.4);
    c.fillStyle = flash ? '#ffffff' : '#4a044e';
    c.beginPath();
    c.moveTo(0, -92);
    c.lineTo(92, 0);
    c.lineTo(0, 92);
    c.lineTo(-92, 0);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
  } else if (bs.style === 'solar_god') {
    c.save();
    c.rotate(bs.t * 0.9);
    c.fillStyle = flash ? '#ffffff' : '#92400e';
    c.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = ((Math.PI * 2) / 16) * i;
      const r = i % 2 === 0 ? 98 : 60;
      if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
  } else if (bs.style === 'god_omega') {
    c.fillStyle = flash ? '#ffffff' : '#18181b';
    c.beginPath();
    c.moveTo(-120, 0);
    c.lineTo(-20, -94);
    c.lineTo(96, -72);
    c.lineTo(54, 0);
    c.lineTo(96, 72);
    c.lineTo(-20, 94);
    c.closePath();
    c.fill();
    c.stroke();
    c.strokeStyle = '#fbbf24';
    c.lineWidth = 4;
    c.beginPath();
    c.arc(0, 0, 74, 0, Math.PI * 2);
    c.stroke();
  } else if (bs.style === 'scrap_titan') {
    c.fillStyle = flash ? '#ffffff' : '#292524';
    c.beginPath();
    c.roundRect(-84, -70, 168, 140, 10);
    c.fill();
    c.stroke();
    c.fillStyle = '#d97706';
    c.fillRect(-124, -66, 52, 22);
    c.fillRect(-124, 44, 52, 22);
  } else if (bs.style === 'quantum_core') {
    for (let k = 0; k < 2; k++) {
      c.save();
      c.rotate(bs.t * (k === 0 ? 1.5 : -1.5));
      c.fillStyle = flash ? '#ffffff' : '#022c22';
      c.fillRect(-66 + k * 12, -66 + k * 12, 132 - k * 24, 132 - k * 24);
      c.strokeRect(-66 + k * 12, -66 + k * 12, 132 - k * 24, 132 - k * 24);
      c.restore();
    }
  } else if (bs.style === 'hydra_mech') {
    c.strokeStyle = '#a3e635';
    c.lineWidth = 12;
    c.lineCap = 'round';
    [-46, 0, 46].forEach((oy, i) => {
      const w = Math.sin(bs.t * 5 + i * 1.4) * 20;
      c.beginPath();
      c.moveTo(20, oy);
      c.quadraticCurveTo(-50, oy + w, -112, oy - w * 0.5);
      c.stroke();
    });
    c.lineWidth = 3;
    c.fillStyle = flash ? '#ffffff' : '#1a2e05';
    c.beginPath();
    c.ellipse(26, 0, 62, 76, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  } else if (bs.style === 'blackhole_lord') {
    c.fillStyle = '#000000';
    c.beginPath();
    c.arc(0, 0, 58, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.strokeStyle = '#fb923c';
    c.lineWidth = 5;
    c.beginPath();
    c.ellipse(0, 0, 112, 28, bs.t * 0.8, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = '#c084fc';
    c.beginPath();
    c.ellipse(0, 0, 112, 28, -bs.t * 0.8, 0, Math.PI * 2);
    c.stroke();
  } else if (bs.style === 'valkyrie_boss') {
    c.fillStyle = flash ? '#ffffff' : '#4c0519';
    c.beginPath();
    c.moveTo(-116, 0);
    c.lineTo(-10, -96);
    c.lineTo(92, -76);
    c.lineTo(40, 0);
    c.lineTo(92, 76);
    c.lineTo(-10, 96);
    c.closePath();
    c.fill();
    c.stroke();
  } else if (bs.style === 'clock_titan') {
    c.save();
    c.rotate(bs.t * 1.2);
    c.fillStyle = flash ? '#ffffff' : '#451a03';
    c.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = ((Math.PI * 2) / 16) * i;
      const r = i % 2 === 0 ? 96 : 72;
      if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
    c.strokeStyle = '#fde047';
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(Math.cos(bs.t * 3) * 56, Math.sin(bs.t * 3) * 56);
    c.stroke();
  } else if (bs.style === 'void_twins') {
    c.fillStyle = flash ? '#ffffff' : '#000000';
    c.strokeStyle = '#ffffff';
    c.beginPath();
    c.arc(0, -52, 44, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = flash ? '#ffffff' : '#f8fafc';
    c.strokeStyle = '#000000';
    c.beginPath();
    c.arc(0, 52, 44, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  } else if (bs.style === 'genesis_emperor') {
    for (let r = 0; r < 3; r++) {
      c.save();
      c.rotate(bs.t * (r % 2 === 0 ? 1.6 : -2.1));
      c.strokeStyle = r === 0 ? '#fde047' : r === 1 ? '#38bdf8' : '#e879f9';
      c.lineWidth = 4;
      c.setLineDash([22, 12]);
      c.beginPath();
      c.arc(0, 0, 104 - r * 18, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }
    c.fillStyle = flash ? '#ffffff' : '#1e1b4b';
    c.beginPath();
    c.moveTo(-124, 0);
    c.lineTo(-15, -98);
    c.lineTo(98, -76);
    c.lineTo(56, 0);
    c.lineTo(98, 76);
    c.lineTo(-15, 98);
    c.closePath();
    c.fill();
    c.stroke();
  } else {
    // Stage 8：母巢主宰「虛空核心・歐米茄」
    for (let ring = 0; ring < 3; ring++) {
      c.save();
      c.rotate(bs.t * (ring % 2 === 0 ? 1.8 : -2.4));
      c.strokeStyle = ring === 0 ? '#4ade80' : ring === 1 ? '#c084fc' : '#f43f5e';
      c.lineWidth = 4;
      c.setLineDash([18, 10]);
      c.beginPath();
      c.arc(0, 0, 86 - ring * 16, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }
    c.fillStyle = flash ? '#ffffff' : '#2e1065';
    c.beginPath();
    c.arc(0, 0, 44, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = '#bef264';
    c.beginPath();
    c.arc(-10, 0, 20, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#000000';
    c.beginPath();
    c.arc(-16, 0, 9, 0, Math.PI * 2);
    c.fill();
  }

  // 共用多層霓虹疊加旋轉能量核心（Additive Glow）
  if (!bossSprite && bs.style !== 'twins' && bs.style !== 'omega') {
    c.save();
    c.translate(-18, 0);
    c.save();
    c.globalCompositeOperation = 'lighter';
    const corePulse = Math.sin(state.time * (enraged ? 18 : 8)) * 5;
    drawGlowSprite(c, accent, 0, 0, (enraged ? 58 : 38) + corePulse, enraged ? 0.92 : 0.72);
    drawGlowSprite(c, '#ffffff', 0, 0, (enraged ? 24 : 16) + corePulse * 0.35, 0.85);
    c.restore();

    // 外層順時針旋轉光環
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.rotate(bs.t * (enraged ? 5.8 : 2.6));
    c.strokeStyle = accent;
    c.lineWidth = 3.2;
    c.setLineDash([12, 6]);
    c.beginPath();
    c.arc(0, 0, 28, 0, Math.PI * 2);
    c.stroke();
    c.restore();

    // 內層逆時針高亮光環
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.rotate(-bs.t * (enraged ? 7.2 : 3.8));
    c.strokeStyle = '#ffffff';
    c.globalAlpha = 0.72;
    c.lineWidth = 1.8;
    c.setLineDash([7, 7]);
    c.beginPath();
    c.arc(0, 0, 19, 0, Math.PI * 2);
    c.stroke();
    c.restore();

    const coreGrad = c.createRadialGradient(0, 0, 2, 0, 0, 16);
    coreGrad.addColorStop(0, '#ffffff');
    coreGrad.addColorStop(0.5, accent);
    coreGrad.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = coreGrad;
    c.beginPath();
    c.arc(0, 0, 16, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  // 魔王狂暴模式常駐紅色氣場光暈
  if (bs.berserk && !bs.dying) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    const bPulse = Math.sin(state.time * 16) * 14;
    drawGlowSprite(c, '#ef4444', 0, 0, 128 + bPulse, 0.36);
    c.strokeStyle = 'rgba(239, 68, 68, 0.55)';
    c.lineWidth = 3;
    c.setLineDash([18, 14]);
    c.beginPath();
    c.arc(0, 0, 108 + bPulse * 0.25, state.time * 2, state.time * 2 + Math.PI * 2);
    c.stroke();
    c.restore();
  }

  // 上下獨立可破壞副砲塔（完好顯示裝甲砲塔＋血條；打爆後顯示焦黑殘骸與餘燼）
  for (const turret of bs.turrets) {
    c.save();
    c.translate(turret.ox, turret.oy);
    if (turret.destroyed) {
      // 焦黑炸毀殘骸底座
      c.fillStyle = '#0f172a';
      c.strokeStyle = '#475569';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, 15, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.strokeStyle = '#f97316';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(-9, -6);
      c.lineTo(4, 5);
      c.moveTo(-5, 7);
      c.lineTo(8, -5);
      c.stroke();
      c.save();
      c.globalCompositeOperation = 'lighter';
      drawGlowSprite(c, '#f97316', 0, 0, 14 + Math.sin(state.time * 24 + turret.id) * 3, 0.55);
      c.restore();
    } else {
      const tFlash = turret.hitFlash > 0;
      c.save();
      c.globalCompositeOperation = 'lighter';
      drawGlowSprite(c, '#e040fb', -12, 0, 18, 0.45);
      c.restore();
      // 雙管砲口
      c.fillStyle = tFlash ? '#ffffff' : '#94a3b8';
      c.fillRect(-26, -7, 18, 4.5);
      c.fillRect(-26, 2.5, 18, 4.5);
      // 副砲裝甲本體
      c.fillStyle = tFlash ? '#ffffff' : '#1e293b';
      c.strokeStyle = '#e040fb';
      c.lineWidth = 2;
      c.beginPath();
      c.roundRect(-14, -15, 30, 30, 7);
      c.fill();
      c.stroke();
      // 副砲發光核心
      c.fillStyle = tFlash ? '#fde047' : '#e040fb';
      c.beginPath();
      c.arc(0, 0, 6.5, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(-1, 0, 2.8, 0, Math.PI * 2);
      c.fill();
      // 獨立部位血條
      const hpRatio = Math.max(0, turret.hp / Math.max(1, turret.maxHp));
      const bw = 36;
      const barOffsetY = turret.id === 0 ? -24 : 19;
      c.fillStyle = 'rgba(0,0,0,0.75)';
      c.fillRect(-bw / 2, barOffsetY, bw, 4.5);
      c.fillStyle = hpRatio > 0.45 ? '#e879f9' : '#fb923c';
      c.fillRect(-bw / 2, barOffsetY, bw * hpRatio, 4.5);
      c.strokeStyle = 'rgba(255,255,255,0.55)';
      c.lineWidth = 0.8;
      c.strokeRect(-bw / 2, barOffsetY, bw, 4.5);
    }
    c.restore();
  }

  if (bs.shield > 0) {
    c.strokeStyle = 'rgba(129, 140, 248, 0.85)';
    c.lineWidth = 4;
    c.fillStyle = 'rgba(129, 140, 248, 0.16)';
    c.beginPath();
    c.arc(0, 0, 114, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
  if (bs.stunTimer > 0) {
    c.fillStyle = '#e9d5ff';
    c.font = 'bold 14px sans-serif';
    c.textAlign = 'center';
    c.fillText(`⚡ EMP 癱瘓 ${bs.stunTimer.toFixed(1)}s`, 0, -98);
  }
  c.restore();

  // Boss 4-Bar HP HUD
  const barW = 490;
  const barX = (CANVAS_W - barW) / 2;
  const barY = 12;
  const barColors: Record<number, string> = {
    4: '#38bdf8',
    3: '#f59e0b',
    2: '#c084fc',
    1: '#ef4444',
  };
  const nextBgColors: Record<number, string> = {
    4: '#78350f',
    3: '#4c1d95',
    2: '#7f1d1d',
    1: 'rgba(0,0,0,0.78)',
  };
  c.fillStyle = nextBgColors[bs.barsLeft] || 'rgba(0,0,0,0.78)';
  c.fillRect(barX, barY, barW, 16);
  c.fillStyle = barColors[bs.barsLeft] || '#ef4444';
  c.fillRect(barX, barY, barW * Math.max(0, bs.hp / bs.maxHp), 16);
  if (bs.shield > 0) {
    c.fillStyle = '#818cf8';
    c.fillRect(barX, barY, barW * Math.max(0, bs.shield / bs.maxShield), 5);
  }
  c.strokeStyle = bs.berserk ? '#fde047' : '#ffffff';
  c.lineWidth = 1.8;
  c.strokeRect(barX, barY, barW, 16);
  c.fillStyle = bs.berserk ? '#fde047' : '#ffffff';
  c.font = 'bold 12.5px sans-serif';
  c.textAlign = 'center';
  const defPct = Math.round(Math.min(0.42, bs.armorDef + (bs.berserk ? 0.05 : 0)) * 100);
  const modeTag = bs.berserk ? '🔥 狂暴模式 (HP x1)' : `🛡 HP x${bs.barsLeft}`;
  c.fillText(
    `S${state.stageIdx + 1} BOSS：${bs.name} ｜ ${modeTag} ｜ 防禦 ${defPct}%`,
    CANVAS_W / 2,
    barY + 28
  );
}
