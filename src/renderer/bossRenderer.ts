import { CANVAS_W } from '../config/constants';
import type { BossState, GameState } from '../game/gameState';
import { drawAdditiveRing, drawGlowSprite, drawNeonBeam } from './glowCache';
import { spriteLoader } from './spriteLoader';

/** Helper: draws an additive thruster nozzle on a boss hull */
function drawBossThruster(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  halfH: number,
  color: string
): void {
  c.save();
  c.globalCompositeOperation = 'lighter';
  drawGlowSprite(c, color, x + len * 0.35, y, halfH * 2.8, 0.72);
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x, y - halfH);
  c.lineTo(x + len, y);
  c.lineTo(x, y + halfH);
  c.closePath();
  c.fill();
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.moveTo(x, y - halfH * 0.45);
  c.lineTo(x + len * 0.52, y);
  c.lineTo(x, y + halfH * 0.45);
  c.closePath();
  c.fill();
  c.restore();
}

/** Helper: draws a gear polygon centered at (0,0) */
function drawGearShape(
  c: CanvasRenderingContext2D,
  teeth: number,
  outerR: number,
  innerR: number
): void {
  c.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const a = ((Math.PI * 2) / (teeth * 2)) * i;
    const r = i % 2 === 0 ? outerR : innerR;
    if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  c.closePath();
}

/** 全 20 關卡 100% 獨立機械構造魔王、分身／次元門投影、可破壞副砲與三階段霓虹巨砲繪製 */
export function drawBossDreadnought(
  c: CanvasRenderingContext2D,
  state: GameState,
  bs: BossState
): void {
  const enraged = bs.phase === 3;
  const flash = bs.hitFlash > 0;
  const accent = bs.stunTimer > 0 ? '#c084fc' : enraged ? '#ef4444' : bs.color;
  const doorOpen = bs.laserState === 'fire' ? 1 : bs.laserState === 'charge' ? 0.65 : 0.12;

  // 1. 渲染 S10 / S20 次元傳送門（左右雙向夾擊視覺）
  for (const portal of bs.portals) {
    const ratio = Math.max(0, portal.life / Math.max(0.01, portal.maxLife));
    const pr = 36 * Math.min(1, ratio * 2.5);
    c.save();
    c.translate(portal.x, portal.y);
    c.globalCompositeOperation = 'lighter';
    drawGlowSprite(c, portal.color, 0, 0, pr * 1.9, ratio * 0.85);
    c.rotate(state.time * 4.5);
    c.strokeStyle = portal.color;
    c.lineWidth = 3.5;
    c.setLineDash([12, 8]);
    c.beginPath();
    c.ellipse(0, 0, pr * 0.55, pr * 1.25, 0, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 2;
    c.setLineDash([]);
    c.beginPath();
    c.ellipse(0, 0, pr * 0.3, pr * 0.78, 0, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }

  // 2. 渲染 S3 幻影死神分身殘像投影
  for (const m of bs.mirages) {
    if (m.alpha <= 0.02) continue;
    c.save();
    c.translate(m.x, m.y);
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = m.alpha * 0.72;
    drawGlowSprite(c, m.color, 0, 0, 74, 0.65);
    c.fillStyle = 'rgba(192,132,252,0.28)';
    c.strokeStyle = m.color;
    c.lineWidth = 2.6;
    c.beginPath();
    c.moveTo(-98, 0);
    c.lineTo(28, -76);
    c.lineTo(74, -56);
    c.lineTo(36, 0);
    c.lineTo(74, 56);
    c.lineTo(28, 76);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
  }

  // 3. 三階段極光巨砲（Stage 5 / 19 / 20 為上下雙軌夾擊巨砲）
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
    c.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(bs.t * 2.8));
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
  } else {
    switch (bs.style) {
      case 'carrier': {
        // S1 無畏級天空母艦「暴風之眼・改」：雙飛行甲板、開合主砲艙門、三具加力矢量噴嘴、旋轉艦橋雷達
        const thrust = 26 + Math.sin(state.time * 40) * 9;
        drawBossThruster(c, 92, -48, thrust, 10, accent);
        drawBossThruster(c, 96, 0, thrust * 1.25, 12, '#7dd3fc');
        drawBossThruster(c, 92, 48, thrust, 10, accent);

        // Main twin-deck hull
        c.fillStyle = hullColor;
        c.beginPath();
        c.moveTo(-108, -54);
        c.lineTo(-42, -88);
        c.lineTo(74, -80);
        c.lineTo(96, -42);
        c.lineTo(96, 42);
        c.lineTo(74, 80);
        c.lineTo(-42, 88);
        c.lineTo(-108, 54);
        c.lineTo(-70, 28);
        c.lineTo(-86, 0);
        c.lineTo(-70, -28);
        c.closePath();
        c.fill();
        c.stroke();

        // Flight deck runway strips
        c.fillStyle = flash ? '#ffffff' : '#0f172a';
        c.fillRect(-52, -74, 118, 22);
        c.fillRect(-52, 52, 118, 22);
        c.strokeStyle = '#38bdf8';
        c.lineWidth = 1.6;
        c.setLineDash([10, 8]);
        c.beginPath();
        c.moveTo(-46, -63);
        c.lineTo(60, -63);
        c.moveTo(-46, 63);
        c.lineTo(60, 63);
        c.stroke();
        c.setLineDash([]);

        // Opening front main-cannon bay doors
        const baySlide = 10 + doorOpen * 16;
        c.fillStyle = flash ? '#ffffff' : '#334155';
        c.strokeStyle = accent;
        c.lineWidth = 2;
        c.fillRect(-94, -baySlide - 14, 34, 14);
        c.strokeRect(-94, -baySlide - 14, 34, 14);
        c.fillRect(-94, baySlide, 34, 14);
        c.strokeRect(-94, baySlide, 34, 14);

        // Rotating command bridge radar
        c.save();
        c.translate(36, 0);
        c.rotate(bs.t * 2.8);
        c.strokeStyle = '#7dd3fc';
        c.lineWidth = 2.6;
        c.beginPath();
        c.arc(0, 0, 18, -1.1, 1.1);
        c.moveTo(-18, 0);
        c.lineTo(18, 0);
        c.stroke();
        c.restore();
        break;
      }

      case 'mech': {
        // S2 雙足裝甲砲台「鐵壁巨神」：雙關節往復重砲機械臂、液壓雙足、紅光目鏡、肩部飛彈倉
        const armRecoilL = Math.max(0, Math.sin(bs.t * 6)) * 12;
        const armRecoilR = Math.max(0, Math.sin(bs.t * 6 + Math.PI)) * 12;
        const step = Math.sin(bs.t * 3.5) * 6;

        // Hydraulic armored legs
        c.fillStyle = flash ? '#ffffff' : '#291002';
        c.strokeStyle = accent;
        c.lineWidth = 2.4;
        c.fillRect(-24, 52 + step, 28, 38);
        c.strokeRect(-24, 52 + step, 28, 38);
        c.fillRect(22, 52 - step, 28, 38);
        c.strokeRect(22, 52 - step, 28, 38);

        // Main fortress torso with layered armor plate
        c.fillStyle = flash ? '#ffffff' : '#451a03';
        c.beginPath();
        c.roundRect(-66, -58, 134, 116, 12);
        c.fill();
        c.stroke();
        c.fillStyle = flash ? '#ffffff' : '#78350f';
        c.beginPath();
        c.roundRect(-48, -42, 96, 84, 8);
        c.fill();
        c.stroke();

        // Articulated heavy cannon arms with piston joints
        for (const [oy, rec] of [
          [-76, armRecoilL],
          [50, armRecoilR],
        ]) {
          c.fillStyle = flash ? '#ffffff' : '#92400e';
          c.fillRect(-114 + rec, oy, 94, 26);
          c.strokeRect(-114 + rec, oy, 94, 26);
          c.fillStyle = '#fbbf24';
          c.fillRect(-122 + rec, oy + 5, 16, 6);
          c.fillRect(-122 + rec, oy + 15, 16, 6);
        }

        // Glowing crimson visor eye + scanning bar
        c.fillStyle = '#090d16';
        c.fillRect(-54, -18, 38, 16);
        c.fillStyle = '#ef4444';
        const scanX = -48 + (Math.sin(bs.t * 5) * 0.5 + 0.5) * 20;
        c.fillRect(scanX, -15, 10, 10);
        break;
      }

      case 'stealth': {
        // S3 變形隱形戰機「幻影死神」：折疊式前掠隱形雙翼、電漿導流槽、雙銳利推進尾焰
        const wingSweep = Math.sin(bs.t * 3.5) * 14;
        drawBossThruster(c, 74, -30, 32, 8, '#e879f9');
        drawBossThruster(c, 74, 30, 32, 8, '#e879f9');

        c.fillStyle = flash ? '#ffffff' : '#0f0724';
        c.beginPath();
        c.moveTo(-118, 0);
        c.lineTo(14, -46);
        c.lineTo(-18, -88 - wingSweep * 0.4);
        c.lineTo(44, -92);
        c.lineTo(94, -64);
        c.lineTo(46, 0);
        c.lineTo(94, 64);
        c.lineTo(44, 92);
        c.lineTo(-18, 88 + wingSweep * 0.4);
        c.lineTo(14, 46);
        c.closePath();
        c.fill();
        c.stroke();

        // Glowing neon-cyan stealth energy channels
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = '#22d3ee';
        c.lineWidth = 2.6;
        c.beginPath();
        c.moveTo(-98, 0);
        c.lineTo(52, -56);
        c.lineTo(78, -50);
        c.moveTo(-98, 0);
        c.lineTo(52, 56);
        c.lineTo(78, 50);
        c.stroke();
        c.restore();
        break;
      }

      case 'kraken': {
        // S4 機械巨型章魚「深淵海怪」：6 條多節點關節機械觸手、鉚釘潛艇頭甲、雙聲納巨眼
        c.lineCap = 'round';
        for (let i = 0; i < 6; i++) {
          const baseY = -58 + i * 23;
          const w1 = Math.sin(bs.t * 4.5 + i * 1.1) * 24;
          const w2 = Math.cos(bs.t * 5.2 + i * 0.9) * 18;
          const mx = -62;
          const my = baseY + w1;
          const tx = -118;
          const ty = baseY - w2;
          c.strokeStyle = '#0f766e';
          c.lineWidth = 12;
          c.beginPath();
          c.moveTo(-14, baseY);
          c.quadraticCurveTo(mx, my, tx, ty);
          c.stroke();
          c.strokeStyle = accent;
          c.lineWidth = 4;
          c.stroke();
          // Articulated glowing joint node
          c.fillStyle = '#5eead4';
          c.beginPath();
          c.arc(mx, my, 4.5, 0, Math.PI * 2);
          c.fill();
        }
        c.lineWidth = 3;
        c.fillStyle = flash ? '#ffffff' : '#115e59';
        c.strokeStyle = accent;
        c.beginPath();
        c.ellipse(22, 0, 74, 66, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.fillStyle = flash ? '#ffffff' : '#0f766e';
        c.beginPath();
        c.ellipse(28, 0, 52, 46, 0, 0, Math.PI * 2);
        c.fill();
        // Twin glowing crimson sonar eyes
        for (const ey of [-22, 22]) {
          c.fillStyle = '#fb7185';
          c.beginPath();
          c.arc(-18, ey, 11, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = '#ffffff';
          c.beginPath();
          c.arc(-21, ey - 2, 4, 0, Math.PI * 2);
          c.fill();
        }
        break;
      }

      case 'twins': {
        // S5 雙核熔爐戰車「炎獄雙子」：雙體熔爐裝甲＋高壓電漿弧鎖鏈＋開合散熱片
        const gap = 58;
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = '#fde047';
        c.lineWidth = 8 + Math.sin(state.time * 30) * 3;
        c.beginPath();
        c.moveTo(0, -gap);
        c.lineTo(Math.sin(state.time * 40) * 10, 0);
        c.lineTo(0, gap);
        c.stroke();
        drawGlowSprite(c, '#f97316', 0, 0, 32, 0.72);
        c.restore();

        const finOpen = 6 + Math.abs(Math.sin(bs.t * 4)) * 8;
        [-gap, gap].forEach((oy, idx) => {
          const dir = idx === 0 ? -1 : 1;
          c.fillStyle = '#f97316';
          c.fillRect(-16, oy + dir * (24 + finOpen * 0.5) - 4, 58, 8);
          c.fillStyle = flash ? '#ffffff' : '#450a0a';
          c.strokeStyle = accent;
          c.lineWidth = 2.6;
          c.beginPath();
          c.moveTo(-94, oy);
          c.lineTo(-42, oy - 30);
          c.lineTo(76, oy - 26);
          c.lineTo(88, oy);
          c.lineTo(76, oy + 26);
          c.lineTo(-42, oy + 30);
          c.closePath();
          c.fill();
          c.stroke();
          // Glowing magma core per chariot
          c.save();
          c.globalCompositeOperation = 'lighter';
          drawGlowSprite(c, '#f97316', -28, oy, 26, 0.9);
          c.restore();
          c.fillStyle = '#fef08a';
          c.beginPath();
          c.arc(-28, oy, 11, 0, Math.PI * 2);
          c.fill();
        });
        break;
      }

      case 'train': {
        // S6 軌道列車砲「星環守衛」：三節獨立避震裝甲車廂、電漿軌道導軌、三組旋轉能量飛輪
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = '#38bdf8';
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(46, -86);
        c.lineTo(46, 86);
        c.moveTo(-46, -86);
        c.lineTo(-46, 86);
        c.stroke();
        c.restore();

        [-58, 0, 58].forEach((oy, idx) => {
          const bob = Math.sin(bs.t * 6 + idx * 1.6) * 4;
          c.fillStyle = flash ? '#ffffff' : '#1e3a8a';
          c.strokeStyle = accent;
          c.lineWidth = 2.6;
          c.beginPath();
          c.roundRect(-80 + bob, oy - 23, 162, 46, 8);
          c.fill();
          c.stroke();
          // Twin railgun barrels extending forward
          c.fillStyle = '#93c5fd';
          c.fillRect(-104 + bob, oy - 8, 28, 5);
          c.fillRect(-104 + bob, oy + 3, 28, 5);
          // Rotating flywheel core
          c.save();
          c.translate(10 + bob, oy);
          c.rotate(bs.t * (idx % 2 === 0 ? 5 : -5));
          c.strokeStyle = '#60a5fa';
          c.lineWidth = 2.4;
          drawGearShape(c, 6, 15, 10);
          c.stroke();
          c.restore();
        });
        break;
      }

      case 'flagship': {
        // S7 無畏級旗艦「蒼穹霸主」：楔形巨艦、分層艦橋尖塔、側舷光束陣列、能量護盾翼
        drawBossThruster(c, 98, -28, 34, 11, '#818cf8');
        drawBossThruster(c, 98, 28, 34, 11, '#818cf8');

        c.fillStyle = flash ? '#ffffff' : '#1e1b4b';
        c.beginPath();
        c.moveTo(-124, 0);
        c.lineTo(96, -88);
        c.lineTo(80, -34);
        c.lineTo(104, 0);
        c.lineTo(80, 34);
        c.lineTo(96, 88);
        c.closePath();
        c.fill();
        c.stroke();

        // Tiered armored command deck
        c.fillStyle = flash ? '#ffffff' : '#312e81';
        c.beginPath();
        c.moveTo(-72, 0);
        c.lineTo(66, -48);
        c.lineTo(66, 48);
        c.closePath();
        c.fill();
        c.stroke();

        // Broadside emitter strips
        c.fillStyle = '#a5b4fc';
        for (let i = 0; i < 4; i++) {
          c.fillRect(-38 + i * 24, -34 - i * 4, 14, 7);
          c.fillRect(-38 + i * 24, 27 + i * 4, 14, 7);
        }
        break;
      }

      case 'omega': {
        // S8 母巢主宰「虛空核心・歐米茄」：三層反旋生物環、開合甲殼瓣膜、追蹤玩家的巨大異星瞳孔
        for (let ring = 0; ring < 3; ring++) {
          c.save();
          c.rotate(bs.t * (ring % 2 === 0 ? 1.8 : -2.4));
          c.strokeStyle = ring === 0 ? '#4ade80' : ring === 1 ? '#c084fc' : '#f43f5e';
          c.lineWidth = 4.2;
          c.setLineDash([18, 10]);
          c.beginPath();
          c.arc(0, 0, 90 - ring * 16, 0, Math.PI * 2);
          c.stroke();
          c.restore();
        }
        // 6 opening bio-carapace petals
        const petalOpen = 4 + Math.sin(bs.t * 4) * 5;
        for (let i = 0; i < 6; i++) {
          c.save();
          c.rotate(((Math.PI * 2) / 6) * i + bs.t * 0.5);
          c.fillStyle = flash ? '#ffffff' : '#3b0764';
          c.strokeStyle = '#4ade80';
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(34 + petalOpen, -12);
          c.lineTo(64 + petalOpen, 0);
          c.lineTo(34 + petalOpen, 12);
          c.closePath();
          c.fill();
          c.stroke();
          c.restore();
        }
        c.fillStyle = flash ? '#ffffff' : '#2e1065';
        c.beginPath();
        c.arc(0, 0, 44, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        // Player-tracking giant alien pupil
        const lookAng = Math.atan2(state.player.y - bs.y, state.player.x - bs.x);
        c.fillStyle = '#bef264';
        c.beginPath();
        c.arc(Math.cos(lookAng) * 8, Math.sin(lookAng) * 8, 22, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#090d16';
        c.beginPath();
        c.arc(Math.cos(lookAng) * 14, Math.sin(lookAng) * 14, 10, 0, Math.PI * 2);
        c.fill();
        break;
      }

      case 'frost_dragon': {
        // S9 極地冰龍「霜寒利維坦」：扇動冰晶龍翼、開合霜牙巨顎、多節冰脊尾
        const wingFlap = Math.sin(bs.t * 4.2) * 18;
        const jawOpen = 6 + doorOpen * 16 + Math.abs(Math.sin(bs.t * 3.5)) * 8;

        // Flapping crystalline dragon wings
        c.fillStyle = flash ? '#ffffff' : '#0284c7';
        c.strokeStyle = '#bae6fd';
        c.lineWidth = 2.6;
        for (const dir of [-1, 1]) {
          c.beginPath();
          c.moveTo(-20, dir * 18);
          c.lineTo(-10, dir * (92 + wingFlap));
          c.lineTo(54, dir * (78 + wingFlap * 0.6));
          c.lineTo(86, dir * (42 + wingFlap * 0.3));
          c.lineTo(28, dir * 14);
          c.closePath();
          c.fill();
          c.stroke();
        }

        // Articulated crystalline spine & tail crystals
        for (let s = 0; s < 4; s++) {
          const sx = 32 + s * 18;
          const sy = Math.sin(bs.t * 5 + s * 0.8) * (4 + s * 3);
          c.fillStyle = '#7dd3fc';
          c.beginPath();
          c.moveTo(sx - 10, sy);
          c.lineTo(sx, sy - 12);
          c.lineTo(sx + 12, sy);
          c.lineTo(sx, sy + 12);
          c.closePath();
          c.fill();
        }

        // Dragon skull + articulated frost jaws
        c.fillStyle = flash ? '#ffffff' : '#0369a1';
        c.beginPath();
        c.moveTo(-120, -jawOpen);
        c.lineTo(-54, -34);
        c.lineTo(36, -24);
        c.lineTo(36, 24);
        c.lineTo(-54, 34);
        c.lineTo(-120, jawOpen);
        c.lineTo(-70, 0);
        c.closePath();
        c.fill();
        c.stroke();
        break;
      }

      case 'dimension': {
        // S10 次元撕裂者「虛空幻影・賽特」：雙層反旋超維稜鏡框架＋懸浮裂隙碎片
        for (let k = 0; k < 2; k++) {
          c.save();
          c.rotate(bs.t * (k === 0 ? 1.4 : -2.2));
          c.fillStyle = flash ? '#ffffff' : k === 0 ? '#4a044e' : '#701a75';
          c.strokeStyle = k === 0 ? '#e879f9' : '#38bdf8';
          c.lineWidth = 3;
          const r = k === 0 ? 96 : 64;
          c.beginPath();
          c.moveTo(0, -r);
          c.lineTo(r, 0);
          c.lineTo(0, r);
          c.lineTo(-r, 0);
          c.closePath();
          c.fill();
          c.stroke();
          c.restore();
        }
        // Floating orbiting dimensional rift shards
        for (let i = 0; i < 6; i++) {
          const a = bs.t * 2.4 + ((Math.PI * 2) / 6) * i;
          const rx = Math.cos(a) * 104;
          const ry = Math.sin(a) * 76;
          c.fillStyle = '#f0abfc';
          c.beginPath();
          c.moveTo(rx - 10, ry);
          c.lineTo(rx, ry - 7);
          c.lineTo(rx + 10, ry);
          c.lineTo(rx, ry + 7);
          c.closePath();
          c.fill();
        }
        break;
      }

      case 'solar_god': {
        // S11 太陽神機「赫利俄斯・核心」：16 瓣旋轉日冕黃金甲葉＋展開雙太陽帆＋內日珥環
        const sailOpen = Math.sin(bs.t * 3) * 10;
        for (const dir of [-1, 1]) {
          c.fillStyle = flash ? '#ffffff' : '#b45309';
          c.strokeStyle = '#fde047';
          c.lineWidth = 2.4;
          c.beginPath();
          c.moveTo(10, dir * 24);
          c.lineTo(88, dir * (88 + sailOpen));
          c.lineTo(104, dir * (48 + sailOpen));
          c.lineTo(36, dir * 16);
          c.closePath();
          c.fill();
          c.stroke();
        }
        c.save();
        c.rotate(bs.t * 1.1);
        c.fillStyle = flash ? '#ffffff' : '#92400e';
        c.strokeStyle = '#fde047';
        drawGearShape(c, 10, 100, 62);
        c.fill();
        c.stroke();
        c.restore();

        c.save();
        c.globalCompositeOperation = 'lighter';
        c.rotate(-bs.t * 2.2);
        c.strokeStyle = '#fb923c';
        c.lineWidth = 4;
        c.setLineDash([14, 8]);
        c.beginPath();
        c.arc(0, 0, 52, 0, Math.PI * 2);
        c.stroke();
        c.restore();
        break;
      }

      case 'god_omega': {
        // S12 神殿審判機「阿爾法・零」：六翼黑金聖殿機甲、旋轉黃金聖環、開合審判聖櫃
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.rotate(bs.t * 1.5);
        c.strokeStyle = '#fbbf24';
        c.lineWidth = 4.5;
        c.setLineDash([24, 10]);
        c.beginPath();
        c.arc(10, 0, 88, 0, Math.PI * 2);
        c.stroke();
        c.restore();

        // Six gilded obsidian cathedral wings
        for (const dir of [-1, 1]) {
          for (let w = 0; w < 3; w++) {
            const spread = Math.sin(bs.t * 3 + w) * 6;
            c.fillStyle = flash ? '#ffffff' : w === 0 ? '#18181b' : '#27272a';
            c.strokeStyle = '#fbbf24';
            c.lineWidth = 2.2;
            c.beginPath();
            c.moveTo(-24 + w * 22, dir * 18);
            c.lineTo(26 + w * 24, dir * (96 - w * 14 + spread));
            c.lineTo(84 + w * 10, dir * (74 - w * 14 + spread));
            c.lineTo(22 + w * 12, dir * 16);
            c.closePath();
            c.fill();
            c.stroke();
          }
        }
        // Central Judgment Ark torso
        c.fillStyle = flash ? '#ffffff' : '#09090b';
        c.strokeStyle = '#fbbf24';
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(-116, 0);
        c.lineTo(-26, -42);
        c.lineTo(66, -34);
        c.lineTo(66, 34);
        c.lineTo(-26, 42);
        c.closePath();
        c.fill();
        c.stroke();
        break;
      }

      case 'scrap_titan': {
        // S13 廢鐵巨獸「鋼鐵吞噬者」：雙巨型咬合粉碎爪臂＋外露旋轉廢鐵齒輪＋爐膛電焊口
        const bite = Math.sin(bs.t * 6.5) * 16;
        // Exposed rotating salvage gears at rear
        c.save();
        c.translate(58, -42);
        c.rotate(bs.t * 3.5);
        c.fillStyle = '#57534e';
        c.strokeStyle = '#f59e0b';
        drawGearShape(c, 8, 30, 20);
        c.fill();
        c.stroke();
        c.restore();

        c.save();
        c.translate(58, 42);
        c.rotate(-bs.t * 3.5);
        c.fillStyle = '#57534e';
        c.strokeStyle = '#f59e0b';
        drawGearShape(c, 8, 30, 20);
        c.fill();
        c.stroke();
        c.restore();

        // Main bolted scrap hull
        c.fillStyle = flash ? '#ffffff' : '#292524';
        c.strokeStyle = '#f59e0b';
        c.beginPath();
        c.roundRect(-78, -66, 152, 132, 10);
        c.fill();
        c.stroke();

        // Twin giant clamping crusher jaws
        c.fillStyle = flash ? '#ffffff' : '#d97706';
        c.beginPath();
        c.moveTo(-68, -62);
        c.lineTo(-132, -48 + bite * 0.5);
        c.lineTo(-118, -22 + bite);
        c.lineTo(-68, -32);
        c.closePath();
        c.fill();
        c.stroke();

        c.beginPath();
        c.moveTo(-68, 62);
        c.lineTo(-132, 48 - bite * 0.5);
        c.lineTo(-118, 22 - bite);
        c.lineTo(-68, 32);
        c.closePath();
        c.fill();
        c.stroke();
        break;
      }

      case 'quantum_core': {
        // S14 中樞智腦「量子主宰・ZERO」：三層正交反旋翡翠超立方體＋4 軌道運算節點雷射連線
        for (let k = 0; k < 3; k++) {
          c.save();
          c.rotate(bs.t * (k % 2 === 0 ? 1.4 + k * 0.4 : -1.8));
          const sz = 72 - k * 16;
          c.fillStyle = flash ? '#ffffff' : k === 0 ? '#022c22' : '#064e3b';
          c.strokeStyle = k === 1 ? '#fef08a' : '#34d399';
          c.lineWidth = 2.6;
          c.fillRect(-sz, -sz, sz * 2, sz * 2);
          c.strokeRect(-sz, -sz, sz * 2, sz * 2);
          c.restore();
        }
        // 4 orbiting quantum nodes linked by additive data lasers
        c.save();
        c.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 4; i++) {
          const a = bs.t * 2.2 + (Math.PI / 2) * i;
          const nx = Math.cos(a) * 96;
          const ny = Math.sin(a) * 78;
          c.strokeStyle = 'rgba(52,211,153,0.65)';
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(0, 0);
          c.lineTo(nx, ny);
          c.stroke();
          c.fillStyle = '#34d399';
          c.fillRect(nx - 9, ny - 9, 18, 18);
        }
        c.restore();
        break;
      }

      case 'hydra_mech': {
        // S15 生化巨龍「劇毒九頭蛇」：3 條獨立擺動多節機械蛇頸＋張合毒牙蛇頭＋鱗片驅幹
        const heads = [-54, 0, 54];
        heads.forEach((oy, i) => {
          const sway = Math.sin(bs.t * 4.5 + i * 1.6) * 20;
          const hx = -108 + Math.cos(bs.t * 3.5 + i) * 10;
          const hy = oy + sway * 0.6;
          c.strokeStyle = '#365314';
          c.lineWidth = 16;
          c.lineCap = 'round';
          c.beginPath();
          c.moveTo(22, oy * 0.65);
          c.quadraticCurveTo(-46, oy + sway, hx, hy);
          c.stroke();
          c.strokeStyle = '#a3e635';
          c.lineWidth = 5;
          c.stroke();

          // Articulated viper head with opening fangs
          c.save();
          c.translate(hx, hy);
          c.fillStyle = flash ? '#ffffff' : '#1a2e05';
          c.strokeStyle = '#bef264';
          c.lineWidth = 2.2;
          c.beginPath();
          c.moveTo(-22, -4);
          c.lineTo(4, -14);
          c.lineTo(14, 0);
          c.lineTo(4, 14);
          c.lineTo(-22, 4);
          c.lineTo(-8, 0);
          c.closePath();
          c.fill();
          c.stroke();
          c.fillStyle = '#f43f5e';
          c.beginPath();
          c.arc(-4, -5, 3.2, 0, Math.PI * 2);
          c.fill();
          c.restore();
        });
        c.fillStyle = flash ? '#ffffff' : '#1a2e05';
        c.strokeStyle = '#a3e635';
        c.lineWidth = 3;
        c.beginPath();
        c.ellipse(34, 0, 58, 76, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        break;
      }

      case 'blackhole_lord': {
        // S16 視界吞噬者「暗星・克羅諾斯」：深邃事件視界＋雙高速斜交吸積盤＋4 懸浮重力錨柱
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = '#fb923c';
        c.lineWidth = 6;
        c.beginPath();
        c.ellipse(0, 0, 118, 30, bs.t * 0.9, 0, Math.PI * 2);
        c.stroke();
        c.strokeStyle = '#c084fc';
        c.lineWidth = 5;
        c.beginPath();
        c.ellipse(0, 0, 114, 28, -bs.t * 0.9, 0, Math.PI * 2);
        c.stroke();
        drawGlowSprite(c, '#a855f7', 0, 0, 84, 0.72);
        c.restore();

        // 4 floating gravity anchor pylons
        for (let i = 0; i < 4; i++) {
          const a = bs.t * 1.4 + (Math.PI / 2) * i;
          const px = Math.cos(a) * 86;
          const py = Math.sin(a) * 86;
          c.save();
          c.translate(px, py);
          c.rotate(a);
          c.fillStyle = flash ? '#ffffff' : '#1e1b4b';
          c.strokeStyle = '#c084fc';
          c.lineWidth = 2;
          c.fillRect(-10, -16, 20, 32);
          c.strokeRect(-10, -16, 20, 32);
          c.restore();
        }

        // Event horizon pitch-black core
        c.fillStyle = '#000000';
        c.strokeStyle = '#f0abfc';
        c.lineWidth = 3.5;
        c.beginPath();
        c.arc(0, 0, 54, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        break;
      }

      case 'valkyrie_boss': {
        // S17 紅蓮戰神「緋紅女武神」：6 片展開式紅蓮機械羽翼＋雙持發光緋紅光劍臂
        const slashSwing = Math.sin(bs.t * 5.2) * 0.35;
        // Twin glowing crimson plasma saber arms
        for (const dir of [-1, 1]) {
          c.save();
          c.translate(-42, dir * 44);
          c.rotate(dir * (0.35 + slashSwing));
          c.globalCompositeOperation = 'lighter';
          c.fillStyle = '#fb7185';
          c.beginPath();
          c.moveTo(0, -5);
          c.lineTo(-78, 0);
          c.lineTo(0, 5);
          c.closePath();
          c.fill();
          c.fillStyle = '#ffffff';
          c.fillRect(-62, -1.8, 62, 3.6);
          c.restore();
        }
        // 6 sweeping mechanical scarlet feathers
        for (const dir of [-1, 1]) {
          for (let f = 0; f < 3; f++) {
            const flutter = Math.sin(bs.t * 4.5 + f) * 8;
            c.fillStyle = flash ? '#ffffff' : f === 0 ? '#881337' : '#4c0519';
            c.strokeStyle = '#fda4af';
            c.lineWidth = 2.2;
            c.beginPath();
            c.moveTo(-18 + f * 18, dir * 16);
            c.lineTo(14 + f * 24, dir * (98 - f * 14 + flutter));
            c.lineTo(94 - f * 6, dir * (78 - f * 16 + flutter));
            c.lineTo(36, dir * 14);
            c.closePath();
            c.fill();
            c.stroke();
          }
        }
        // Valkyrie armored torso & gilded crown crest
        c.fillStyle = flash ? '#ffffff' : '#4c0519';
        c.strokeStyle = '#fb7185';
        c.beginPath();
        c.moveTo(-108, 0);
        c.lineTo(-22, -38);
        c.lineTo(54, -28);
        c.lineTo(40, 0);
        c.lineTo(54, 28);
        c.lineTo(-22, 38);
        c.closePath();
        c.fill();
        c.stroke();
        break;
      }

      case 'clock_titan': {
        // S18 時光守衛「永恆鐘擺・泰坦」：多組嚙合旋轉黃金巨齒輪＋實時擺動鐘擺＋雙時分指針
        // Live swinging golden pendulum
        const pendAngle = Math.sin(bs.t * 2.8) * 0.65;
        c.save();
        c.rotate(pendAngle);
        c.strokeStyle = '#fcd34d';
        c.lineWidth = 5;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(0, 108);
        c.stroke();
        c.fillStyle = '#fde047';
        c.strokeStyle = '#78350f';
        c.lineWidth = 3;
        c.beginPath();
        c.arc(0, 108, 18, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.restore();

        // Meshed secondary corner gears
        for (const [gx, gy, dir] of [
          [66, -54, -2.6],
          [66, 54, -2.6],
        ]) {
          c.save();
          c.translate(gx, gy);
          c.rotate(bs.t * dir);
          c.fillStyle = '#78350f';
          c.strokeStyle = '#fcd34d';
          c.lineWidth = 2.2;
          drawGearShape(c, 8, 32, 22);
          c.fill();
          c.stroke();
          c.restore();
        }

        // Giant central brass clock-face gear
        c.save();
        c.rotate(bs.t * 1.1);
        c.fillStyle = flash ? '#ffffff' : '#451a03';
        c.strokeStyle = '#fcd34d';
        c.lineWidth = 3;
        drawGearShape(c, 12, 96, 74);
        c.fill();
        c.stroke();
        c.restore();

        // Clock face dial + dual rotating hour & minute hands
        c.fillStyle = '#1c1917';
        c.beginPath();
        c.arc(0, 0, 56, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = '#fde047';
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(Math.cos(bs.t * 3.4) * 50, Math.sin(bs.t * 3.4) * 50);
        c.stroke();
        c.strokeStyle = '#38bdf8';
        c.lineWidth = 5.5;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(Math.cos(bs.t * 0.9) * 34, Math.sin(bs.t * 0.9) * 34);
        c.stroke();
        break;
      }

      case 'void_twins': {
        // S19 雙生虛空王「混沌與秩序」：上黑（混沌）下白（秩序）雙生太極核＋陰陽軌道臂
        c.save();
        c.rotate(bs.t * 1.4);
        c.strokeStyle = '#f8fafc';
        c.lineWidth = 3.5;
        c.beginPath();
        c.arc(0, 0, 92, 0, Math.PI);
        c.stroke();
        c.strokeStyle = '#334155';
        c.beginPath();
        c.arc(0, 0, 92, Math.PI, Math.PI * 2);
        c.stroke();
        c.restore();

        // Energy tether linking Chaos & Order spheres
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = '#f43f5e';
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(0, -54);
        c.lineTo(0, 54);
        c.stroke();
        c.restore();

        // Upper Chaos black core
        c.fillStyle = flash ? '#ffffff' : '#020617';
        c.strokeStyle = '#f8fafc';
        c.lineWidth = 3;
        c.beginPath();
        c.arc(0, -54, 46, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.fillStyle = '#f8fafc';
        c.beginPath();
        c.arc(-12, -54, 12, 0, Math.PI * 2);
        c.fill();

        // Lower Order white core
        c.fillStyle = flash ? '#ffffff' : '#f8fafc';
        c.strokeStyle = '#0f172a';
        c.lineWidth = 3;
        c.beginPath();
        c.arc(0, 54, 46, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.fillStyle = '#0f172a';
        c.beginPath();
        c.arc(-12, 54, 12, 0, Math.PI * 2);
        c.fill();
        break;
      }

      case 'genesis_emperor': {
        // S20 萬象終極神「創世機皇・歐米茄改」：三層逆向旋轉創世星環＋六片黃金棱鏡天翼＋開合創世主砲艙門
        for (let r = 0; r < 3; r++) {
          c.save();
          c.globalCompositeOperation = 'lighter';
          c.rotate(bs.t * (r % 2 === 0 ? 1.6 : -2.2));
          c.strokeStyle = r === 0 ? '#fde047' : r === 1 ? '#38bdf8' : '#e879f9';
          c.lineWidth = 4.2;
          c.setLineDash([24, 12]);
          c.beginPath();
          c.arc(0, 0, 110 - r * 18, 0, Math.PI * 2);
          c.stroke();
          c.restore();
        }
        // Six unfolding prismatic divine wings
        for (const dir of [-1, 1]) {
          for (let w = 0; w < 3; w++) {
            const lift = Math.sin(bs.t * 3.8 + w * 0.9) * 8;
            c.fillStyle = flash ? '#ffffff' : w === 0 ? '#312e81' : '#1e1b4b';
            c.strokeStyle = w === 0 ? '#fde047' : w === 1 ? '#38bdf8' : '#e879f9';
            c.lineWidth = 2.6;
            c.beginPath();
            c.moveTo(-26 + w * 22, dir * 16);
            c.lineTo(14 + w * 26, dir * (108 - w * 16 + lift));
            c.lineTo(104 - w * 10, dir * (84 - w * 16 + lift));
            c.lineTo(42, dir * 14);
            c.closePath();
            c.fill();
            c.stroke();
          }
        }
        // Sovereign hull + opening Genesis Cannon doors
        c.fillStyle = flash ? '#ffffff' : '#1e1b4b';
        c.strokeStyle = '#fde047';
        c.lineWidth = 3.2;
        c.beginPath();
        c.moveTo(-126, 0);
        c.lineTo(-32, -48);
        c.lineTo(74, -40);
        c.lineTo(54, 0);
        c.lineTo(74, 40);
        c.lineTo(-32, 48);
        c.closePath();
        c.fill();
        c.stroke();

        const gDoor = 8 + doorOpen * 18;
        c.fillStyle = '#fde047';
        c.fillRect(-102, -gDoor - 10, 46, 10);
        c.fillRect(-102, gDoor, 46, 10);
        break;
      }
    }
  }

  // 共用多層霓虹疊加旋轉能量核心（Additive Glow）
  if (!bossSprite && bs.style !== 'twins' && bs.style !== 'omega' && bs.style !== 'void_twins') {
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
    c.restore();
    drawAdditiveRing(c, 0, 0, 108 + bPulse * 0.25, '#ef4444', 3, 0.55);
  }

  // 上下獨立可破壞副砲塔（完好顯示裝甲砲塔＋血條；打爆後顯示焦黑殘骸與餘燼）
  for (const turret of bs.turrets) {
    c.save();
    c.translate(turret.ox, turret.oy);
    if (turret.destroyed) {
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
      c.fillStyle = tFlash ? '#ffffff' : '#94a3b8';
      c.fillRect(-26, -7, 18, 4.5);
      c.fillRect(-26, 2.5, 18, 4.5);
      c.fillStyle = tFlash ? '#ffffff' : '#1e293b';
      c.strokeStyle = '#e040fb';
      c.lineWidth = 2;
      c.beginPath();
      c.roundRect(-14, -15, 30, 30, 7);
      c.fill();
      c.stroke();
      c.fillStyle = tFlash ? '#fde047' : '#e040fb';
      c.beginPath();
      c.arc(0, 0, 6.5, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(-1, 0, 2.8, 0, Math.PI * 2);
      c.fill();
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
