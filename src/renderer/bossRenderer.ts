import { CANVAS_W } from '../config/constants';
import type { BossState, BossTurret, GameState } from '../game/gameState';
import { drawAdditiveRing, drawGlowSprite, drawNeonBeam } from './glowCache';
import { spriteLoader } from './spriteLoader';

// ============================================================================
// Flagship Commercial Arcade Boss Art Kit (Zero shadowBlur, locked 60 FPS)
// ============================================================================

/** Multi-stop vertical metallic armor gradient with automatic Berserk heat tint */
function makeArmorGrad(
  c: CanvasRenderingContext2D,
  y0: number,
  y1: number,
  light: string,
  mid: string,
  dark: string,
  flash: boolean,
  berserk: boolean
): CanvasGradient | string {
  if (flash) return '#ffffff';
  const g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, light);
  g.addColorStop(0.28, mid);
  g.addColorStop(0.76, berserk ? '#450a0a' : dark);
  g.addColorStop(1, berserk ? '#7f1d1d' : mid);
  return g;
}

/** 3D spherical/domed metallic radial gradient offset toward upper-left specular highlight */
function makeDomeGrad(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  light: string,
  mid: string,
  dark: string,
  flash: boolean,
  berserk: boolean
): CanvasGradient | string {
  if (flash) return '#ffffff';
  const g = c.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.08, cx, cy, r);
  g.addColorStop(0, light);
  g.addColorStop(0.42, mid);
  g.addColorStop(0.88, berserk ? '#450a0a' : dark);
  g.addColorStop(1, '#090d16');
  return g;
}

/** Machined chamfered bevel specular highlight along armor ridges */
function drawBevelHighlight(
  c: CanvasRenderingContext2D,
  pts: ReadonlyArray<[number, number]>,
  color = 'rgba(255,255,255,0.48)',
  width = 1.6
): void {
  if (pts.length < 2) return;
  c.save();
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.stroke();
  c.restore();
}

/** Recessed cooling louver grille with glowing inner heat/energy bleed */
function drawCoolingGrille(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  slats: number,
  glowColor: string,
  berserk: boolean
): void {
  const innerColor = berserk ? '#ef4444' : glowColor;
  c.save();
  c.fillStyle = '#070b14';
  c.fillRect(x, y, w, h);

  // Subtle internal heat/energy bleed inside the vent cavity
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = berserk ? 0.55 : 0.32;
  c.fillStyle = innerColor;
  c.fillRect(x + 2, y + 2, w - 4, h - 4);
  c.restore();

  // Machined metallic louver slats
  c.fillStyle = '#334155';
  const step = w / Math.max(2, slats);
  for (let i = 1; i < slats; i++) {
    c.fillRect(x + i * step - 1.2, y + 1, 2.4, h - 2);
  }
  c.strokeStyle = 'rgba(255,255,255,0.28)';
  c.lineWidth = 1;
  c.strokeRect(x, y, w, h);
  c.restore();
}

/** Recessed additive glowing plasma energy conduit channel */
function drawEnergyConduit(
  c: CanvasRenderingContext2D,
  pts: ReadonlyArray<[number, number]>,
  color: string,
  width = 2.4,
  pulse = 1
): void {
  if (pts.length < 2) return;
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  // Dark recessed armor trench
  c.strokeStyle = '#090d16';
  c.lineWidth = width + 2.4;
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.stroke();

  // Additive neon plasma tube
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = Math.max(0.35, Math.min(1, 0.72 + pulse * 0.28));
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();

  c.strokeStyle = '#ffffff';
  c.globalAlpha = 0.65;
  c.lineWidth = Math.max(0.9, width * 0.42);
  c.stroke();
  c.restore();
}

/** Machined armor seam rivets */
function drawArmorRivets(
  c: CanvasRenderingContext2D,
  pts: ReadonlyArray<[number, number]>,
  color = 'rgba(226,232,240,0.55)'
): void {
  c.save();
  c.fillStyle = color;
  for (const [rx, ry] of pts) {
    c.beginPath();
    c.arc(rx, ry, 1.5, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

/** Gear polygon helper centered at (0,0) */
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

/**
 * Dynamic flagship plasma thruster nozzle:
 * - Armored exhaust bell + heat collar
 * - Flame stretches dynamically with boss movement & berserk overdrive
 * - Shifts color toward crimson-gold superheated plasma in Berserk mode
 */
function drawFlagshipThruster(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  baseLen: number,
  halfH: number,
  normalColor: string,
  time: number,
  thrustFactor: number,
  berserk: boolean
): void {
  const flameColor = berserk ? '#ef4444' : normalColor;
  const midColor = berserk ? '#fbbf24' : '#ffffff';
  const flicker = 0.86 + 0.24 * Math.sin(time * 42 + y * 0.17);
  const len = baseLen * thrustFactor * (berserk ? 1.52 : 1.0) * flicker;

  // Armored thruster nozzle housing
  c.save();
  c.fillStyle = '#0f172a';
  c.strokeStyle = '#64748b';
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(x - 10, y - halfH * 0.95);
  c.lineTo(x + 4, y - halfH * 1.18);
  c.lineTo(x + 4, y + halfH * 1.18);
  c.lineTo(x - 10, y + halfH * 0.95);
  c.closePath();
  c.fill();
  c.stroke();

  // Inner nozzle heat ring
  c.fillStyle = flameColor;
  c.fillRect(x + 1, y - halfH * 0.88, 3, halfH * 1.76);

  // Additive layered supersonic plasma plume
  c.globalCompositeOperation = 'lighter';
  drawGlowSprite(c, flameColor, x + 4 + len * 0.28, y, halfH * 3.1 + len * 0.2, 0.72);

  const grad = c.createLinearGradient(x + 3, y, x + 4 + len, y);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.26, midColor);
  grad.addColorStop(0.62, flameColor);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = grad;
  c.beginPath();
  c.moveTo(x + 3, y - halfH * 1.05);
  c.lineTo(x + 4 + len, y);
  c.lineTo(x + 3, y + halfH * 1.05);
  c.closePath();
  c.fill();

  // White-hot supersonic inner spike + Mach shock diamond
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.moveTo(x + 3, y - halfH * 0.45);
  c.lineTo(x + 4 + len * 0.52, y);
  c.lineTo(x + 3, y + halfH * 0.45);
  c.closePath();
  c.fill();

  if (berserk || thrustFactor > 1.18) {
    c.fillStyle = berserk ? 'rgba(254,240,138,0.85)' : 'rgba(255,255,255,0.72)';
    const dx = x + 4 + len * 0.48;
    c.beginPath();
    c.moveTo(dx - len * 0.14, y);
    c.lineTo(dx, y - halfH * 0.55);
    c.lineTo(dx + len * 0.16, y);
    c.lineTo(dx, y + halfH * 0.55);
    c.closePath();
    c.fill();
  }
  c.restore();
}

/** Central multi-ring rotating energy core reactor with armored socket */
function drawFlagshipReactor(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  accent: string,
  t: number,
  time: number,
  enraged: boolean,
  berserk: boolean
): void {
  const coreColor = berserk ? '#ef4444' : accent;
  const pulse = Math.sin(time * (enraged ? 18 : 9)) * 4;

  c.save();
  c.translate(x, y);

  // Machined dark armored containment collar
  c.fillStyle = '#090d16';
  c.strokeStyle = '#64748b';
  c.lineWidth = 2.4;
  c.beginPath();
  c.arc(0, 0, radius + 7, 0, Math.PI * 2);
  c.fill();
  c.stroke();

  // 4 radial containment clamps
  c.fillStyle = '#475569';
  for (let i = 0; i < 4; i++) {
    c.save();
    c.rotate((Math.PI / 2) * i + Math.PI / 4);
    c.fillRect(radius + 2, -3.5, 9, 7);
    c.restore();
  }

  // Multi-layer additive reactor radiance
  c.save();
  c.globalCompositeOperation = 'lighter';
  drawGlowSprite(c, coreColor, 0, 0, (enraged ? radius * 2.9 : radius * 2.15) + pulse, enraged ? 0.94 : 0.76);
  drawGlowSprite(c, '#ffffff', 0, 0, radius * 1.15 + pulse * 0.3, 0.88);
  c.restore();

  // Outer clockwise segmented energy ring
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.rotate(t * (enraged ? 5.8 : 2.6));
  c.strokeStyle = coreColor;
  c.lineWidth = 3.2;
  c.setLineDash([12, 6]);
  c.beginPath();
  c.arc(0, 0, radius + 11, 0, Math.PI * 2);
  c.stroke();
  c.restore();

  // Middle counter-rotating high-contrast plasma ring
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.rotate(-t * (enraged ? 7.6 : 4.0));
  c.strokeStyle = berserk ? '#fde047' : '#ffffff';
  c.globalAlpha = 0.78;
  c.lineWidth = 2;
  c.setLineDash([7, 7]);
  c.beginPath();
  c.arc(0, 0, radius + 3, 0, Math.PI * 2);
  c.stroke();
  c.restore();

  // Glowing reactor plasma sphere
  const coreGrad = c.createRadialGradient(-radius * 0.2, -radius * 0.2, 2, 0, 0, radius);
  coreGrad.addColorStop(0, '#ffffff');
  coreGrad.addColorStop(0.45, berserk ? '#fde047' : coreColor);
  coreGrad.addColorStop(0.85, coreColor);
  coreGrad.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = coreGrad;
  c.beginPath();
  c.arc(0, 0, radius, 0, Math.PI * 2);
  c.fill();

  c.restore();
}

/**
 * Molten magma hull fissures:
 * - At barsLeft === 2: faint glowing stress cracks appear on armor
 * - In final Berserk mode (barsLeft === 1): deep shattered hull cracks glowing bright molten lava-red!
 */
function drawArmorDamageCracks(
  c: CanvasRenderingContext2D,
  bs: BossState,
  time: number
): void {
  if (bs.dying || (bs.barsLeft > 2 && !bs.berserk)) return;
  const isBerserk = bs.berserk;
  const pulse = 0.72 + 0.28 * Math.sin(time * 18);

  const crackPaths: ReadonlyArray<ReadonlyArray<[number, number]>> = [
    [
      [-62, -26],
      [-38, -14],
      [-24, -22],
      [-6, -8],
      [18, -18],
      [42, -8],
    ],
    [
      [-54, 30],
      [-28, 16],
      [-10, 26],
      [14, 12],
      [38, 22],
      [58, 10],
    ],
    [
      [-12, -52],
      [-4, -30],
      [8, -18],
      [2, 4],
      [16, 26],
      [8, 48],
    ],
    [
      [-76, 4],
      [-48, -2],
      [-32, 8],
      [-14, 2],
    ],
  ];

  const activePaths = isBerserk ? crackPaths : crackPaths.slice(0, 2);

  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';

  // Dark jagged fracture edges carved into the armor plates
  c.strokeStyle = '#090d16';
  c.lineWidth = isBerserk ? 5.2 : 3.0;
  for (const path of activePaths) {
    c.beginPath();
    c.moveTo(path[0][0], path[0][1]);
    for (let i = 1; i < path.length; i++) c.lineTo(path[i][0], path[i][1]);
    c.stroke();
  }

  // Molten lava-red additive glow radiating out of the shattered hull
  c.globalCompositeOperation = 'lighter';
  for (const path of activePaths) {
    c.beginPath();
    c.moveTo(path[0][0], path[0][1]);
    for (let i = 1; i < path.length; i++) c.lineTo(path[i][0], path[i][1]);

    c.globalAlpha = (isBerserk ? 0.85 : 0.45) * pulse;
    c.strokeStyle = '#ef4444';
    c.lineWidth = isBerserk ? 7.5 : 4.2;
    c.stroke();

    c.globalAlpha = (isBerserk ? 0.96 : 0.65) * pulse;
    c.strokeStyle = '#fb923c';
    c.lineWidth = isBerserk ? 3.2 : 1.8;
    c.stroke();

    if (isBerserk) {
      c.globalAlpha = 0.92 * pulse;
      c.strokeStyle = '#fef08a';
      c.lineWidth = 1.3;
      c.stroke();
    }
  }

  if (isBerserk) {
    drawGlowSprite(c, '#ef4444', -22, -12, 34, 0.48 * pulse);
    drawGlowSprite(c, '#f97316', 18, 16, 30, 0.44 * pulse);
  }
  c.restore();
}

/**
 * High-detail destructible upper/lower sub-turret:
 * - Intact: armored pylon strut, multi-layer beveled metallic cowl, twin recoiling barrels, optic sensor & HP bar
 * - Destroyed: blown-open charred crater socket, snapped barrel stub, sparking arcs & glowing embers
 */
function drawBossSubTurret(
  c: CanvasRenderingContext2D,
  turret: BossTurret,
  bs: BossState,
  time: number,
  accent: string
): void {
  const dir = turret.id === 0 ? -1 : 1;
  c.save();
  c.translate(turret.ox, turret.oy);

  // Armored mounting pylon strut linking turret to boss chassis
  c.fillStyle = '#0f172a';
  c.strokeStyle = turret.destroyed ? '#475569' : '#64748b';
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(10, -dir * 4);
  c.lineTo(28, -dir * 22);
  c.lineTo(38, -dir * 16);
  c.lineTo(18, dir * 4);
  c.closePath();
  c.fill();
  c.stroke();

  if (turret.destroyed) {
    // Charred blast crater rim
    c.fillStyle = '#090d16';
    c.strokeStyle = '#475569';
    c.lineWidth = 2.2;
    c.beginPath();
    c.arc(0, 0, 17, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // Jagged scorched metal tear petals
    c.fillStyle = '#1e293b';
    for (let i = 0; i < 6; i++) {
      const a = ((Math.PI * 2) / 6) * i + turret.id;
      c.beginPath();
      c.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
      c.lineTo(Math.cos(a - 0.25) * 18, Math.sin(a - 0.25) * 18);
      c.lineTo(Math.cos(a + 0.25) * 15, Math.sin(a + 0.25) * 15);
      c.closePath();
      c.fill();
    }

    // Broken snapped barrel stub
    c.fillStyle = '#334155';
    c.save();
    c.rotate(dir * 0.28);
    c.fillRect(-21, -3, 12, 5);
    c.restore();

    // Glowing molten wreckage embers + short-circuit sparks
    c.save();
    c.globalCompositeOperation = 'lighter';
    const emberPulse = Math.sin(time * 24 + turret.id * 2) * 4;
    drawGlowSprite(c, '#ef4444', 0, 0, 19 + emberPulse, 0.72);
    drawGlowSprite(c, '#fbbf24', -2, 1, 9 + emberPulse * 0.4, 0.78);
    c.strokeStyle = '#fb923c';
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(-10, -6);
    c.lineTo(2, 2);
    c.lineTo(9, -5);
    c.moveTo(-6, 8);
    c.lineTo(5, 3);
    c.stroke();
    c.restore();
  } else {
    const tFlash = turret.hitFlash > 0;
    const recoil = bs.turretCd > 1.7 ? (bs.turretCd - 1.7) * 8 : 0;

    // Twin armored gun barrels with glowing muzzles
    c.save();
    c.globalCompositeOperation = 'lighter';
    drawGlowSprite(c, '#e040fb', -28 + recoil, -6, 9, 0.55);
    drawGlowSprite(c, '#e040fb', -28 + recoil, 6, 9, 0.55);
    c.restore();

    const barrelGrad = c.createLinearGradient(0, -10, 0, 10);
    barrelGrad.addColorStop(0, '#e2e8f0');
    barrelGrad.addColorStop(0.5, '#64748b');
    barrelGrad.addColorStop(1, '#1e293b');
    c.fillStyle = tFlash ? '#ffffff' : barrelGrad;
    c.strokeStyle = '#0f172a';
    c.lineWidth = 1.2;
    c.fillRect(-30 + recoil, -9.5, 22, 5.5);
    c.strokeRect(-30 + recoil, -9.5, 22, 5.5);
    c.fillRect(-30 + recoil, 4, 22, 5.5);
    c.strokeRect(-30 + recoil, 4, 22, 5.5);

    // Armored turret base + beveled metallic cowl cover
    c.fillStyle = makeArmorGrad(c, -17, 17, '#64748b', '#1e293b', '#090d16', tFlash, bs.berserk);
    c.strokeStyle = tFlash ? '#ffffff' : '#e879f9';
    c.lineWidth = 2.1;
    c.beginPath();
    c.moveTo(-15, -13);
    c.lineTo(8, -17);
    c.lineTo(18, -10);
    c.lineTo(18, 10);
    c.lineTo(8, 17);
    c.lineTo(-15, 13);
    c.closePath();
    c.fill();
    c.stroke();

    // Raised armored hatch plate + top specular chamfer
    c.fillStyle = makeArmorGrad(c, -11, 11, '#94a3b8', '#334155', '#0f172a', tFlash, false);
    c.beginPath();
    c.roundRect(-9, -10, 21, 20, 4);
    c.fill();
    drawBevelHighlight(
      c,
      [
        [-13, -12],
        [7, -15],
        [16, -9],
      ],
      'rgba(255,255,255,0.52)',
      1.3
    );

    // Glowing plasma targeting optic
    c.save();
    c.globalCompositeOperation = 'lighter';
    drawGlowSprite(c, accent, -1, 0, 12, 0.78);
    c.restore();
    c.fillStyle = tFlash ? '#fde047' : '#e040fb';
    c.beginPath();
    c.arc(-1, 0, 5.8, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(-2.2, -1.2, 2.3, 0, Math.PI * 2);
    c.fill();

    // Independent sub-turret HP bar
    const hpRatio = Math.max(0, turret.hp / Math.max(1, turret.maxHp));
    const bw = 40;
    const barOffsetY = turret.id === 0 ? -25 : 20;
    c.fillStyle = 'rgba(0,0,0,0.78)';
    c.fillRect(-bw / 2, barOffsetY, bw, 4.8);
    c.fillStyle = hpRatio > 0.45 ? '#e879f9' : '#fb923c';
    c.fillRect(-bw / 2, barOffsetY, bw * hpRatio, 4.8);
    c.strokeStyle = 'rgba(255,255,255,0.6)';
    c.lineWidth = 0.8;
    c.strokeRect(-bw / 2, barOffsetY, bw, 4.8);
  }
  c.restore();
}

/** 全 20 關卡「商用街機旗艦級」高精細魔王、分身／次元門、可破壞副砲與破甲狂暴演出 */
export function drawBossDreadnought(
  c: CanvasRenderingContext2D,
  state: GameState,
  bs: BossState
): void {
  const enraged = bs.phase === 3;
  const flash = bs.hitFlash > 0;
  const accent = bs.stunTimer > 0 ? '#c084fc' : enraged ? '#ef4444' : bs.color;
  const doorOpen = bs.laserState === 'fire' ? 1 : bs.laserState === 'charge' ? 0.65 : 0.12;
  const moveSpd =
    (bs.style === 'stealth' || bs.style === 'valkyrie_boss'
      ? 2.2
      : bs.style === 'train'
        ? 0.85
        : 1.15) +
    (bs.phase - 1) * 0.35;
  // Dynamic thrust scales with live maneuver acceleration, entrance thrust, and Berserk
  const entranceBoost = bs.x > bs.targetX + 6 ? 0.45 : 0;
  const maneuverBoost = Math.abs(Math.cos(bs.t * moveSpd)) * 0.38;
  const thrustFactor = 0.92 + entranceBoost + maneuverBoost + (bs.phase - 1) * 0.14;
  const conduitPulse = Math.sin(state.time * (bs.berserk ? 18 : 7));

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
    c.globalAlpha = m.alpha * 0.74;
    drawGlowSprite(c, m.color, 0, 0, 78, 0.65);
    c.fillStyle = 'rgba(192,132,252,0.28)';
    c.strokeStyle = m.color;
    c.lineWidth = 2.6;
    c.beginPath();
    c.moveTo(-102, 0);
    c.lineTo(28, -78);
    c.lineTo(76, -56);
    c.lineTo(36, 0);
    c.lineTo(76, 56);
    c.lineTo(28, 78);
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
    c.globalAlpha = 0.48 + 0.52 * Math.abs(Math.sin(bs.t * 2.8));
  }

  const bossSprite = spriteLoader.getBossSprite(bs.stageId);
  if (bossSprite) {
    drawFlagshipThruster(c, 84, -36, 30, 9, accent, state.time, thrustFactor, bs.berserk);
    drawFlagshipThruster(c, 84, 36, 30, 9, accent, state.time, thrustFactor, bs.berserk);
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
        // S1 無畏級天空母艦「暴風之眼・改」
        drawFlagshipThruster(c, 92, -52, 34, 10, '#38bdf8', state.time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 98, 0, 44, 13, '#7dd3fc', state.time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 92, 52, 34, 10, '#38bdf8', state.time, thrustFactor, bs.berserk);

        // Primary titanium-slate dual-deck hull
        c.fillStyle = makeArmorGrad(c, -88, 88, '#94a3b8', '#334155', '#0f172a', flash, bs.berserk);
        c.strokeStyle = accent;
        c.lineWidth = 2.8;
        c.beginPath();
        c.moveTo(-110, -54);
        c.lineTo(-42, -90);
        c.lineTo(74, -82);
        c.lineTo(96, -42);
        c.lineTo(96, 42);
        c.lineTo(74, 82);
        c.lineTo(-42, 90);
        c.lineTo(-110, 54);
        c.lineTo(-70, 28);
        c.lineTo(-86, 0);
        c.lineTo(-70, -28);
        c.closePath();
        c.fill();
        c.stroke();

        // Raised armored central superstructure spine
        c.fillStyle = makeArmorGrad(c, -44, 44, '#e2e8f0', '#64748b', '#1e293b', flash, bs.berserk);
        c.beginPath();
        c.moveTo(-78, -28);
        c.lineTo(-22, -46);
        c.lineTo(78, -40);
        c.lineTo(78, 40);
        c.lineTo(-22, 46);
        c.lineTo(-78, 28);
        c.closePath();
        c.fill();
        c.strokeStyle = '#475569';
        c.lineWidth = 1.6;
        c.stroke();

        // Dual armored flight decks with launch rail stripes
        c.fillStyle = '#0b1220';
        c.fillRect(-52, -76, 118, 22);
        c.fillRect(-52, 54, 118, 22);
        c.strokeStyle = '#38bdf8';
        c.lineWidth = 1.6;
        c.setLineDash([10, 8]);
        c.beginPath();
        c.moveTo(-46, -65);
        c.lineTo(60, -65);
        c.moveTo(-46, 65);
        c.lineTo(60, 65);
        c.stroke();
        c.setLineDash([]);

        // Cooling grilles & glowing plasma conduits
        drawCoolingGrille(c, 22, -32, 38, 12, 6, '#38bdf8', bs.berserk);
        drawCoolingGrille(c, 22, 20, 38, 12, 6, '#38bdf8', bs.berserk);
        drawEnergyConduit(
          c,
          [
            [-64, -36],
            [-18, -42],
            [68, -36],
          ],
          accent,
          2.2,
          conduitPulse
        );
        drawEnergyConduit(
          c,
          [
            [-64, 36],
            [-18, 42],
            [68, 36],
          ],
          accent,
          2.2,
          conduitPulse
        );

        // Opening front main-cannon bay doors
        const baySlide = 11 + doorOpen * 16;
        c.fillStyle = makeArmorGrad(c, -26, 26, '#cbd5e1', '#475569', '#0f172a', flash, bs.berserk);
        c.strokeStyle = accent;
        c.lineWidth = 1.8;
        c.fillRect(-98, -baySlide - 14, 36, 14);
        c.strokeRect(-98, -baySlide - 14, 36, 14);
        c.fillRect(-98, baySlide, 36, 14);
        c.strokeRect(-98, baySlide, 36, 14);

        // Beveled specular armor edges & rivets
        drawBevelHighlight(c, [
          [-108, -53],
          [-42, -88],
          [72, -80],
        ]);
        drawArmorRivets(c, [
          [-38, -80],
          [16, -78],
          [66, -74],
          [-38, 80],
          [16, 78],
          [66, 74],
        ]);

        // Rotating command bridge radar dish
        c.save();
        c.translate(42, 0);
        c.rotate(bs.t * 2.8);
        c.strokeStyle = '#7dd3fc';
        c.lineWidth = 2.6;
        c.beginPath();
        c.arc(0, 0, 17, -1.1, 1.1);
        c.moveTo(-17, 0);
        c.lineTo(17, 0);
        c.stroke();
        c.restore();
        break;
      }

      case 'mech': {
        // S2 雙足裝甲砲台「鐵壁巨神」
        const armRecoilL = Math.max(0, Math.sin(bs.t * 6)) * 12;
        const armRecoilR = Math.max(0, Math.sin(bs.t * 6 + Math.PI)) * 12;
        const step = Math.sin(bs.t * 3.5) * 6;

        drawFlagshipThruster(c, 70, -34, 32, 10, '#fb923c', state.time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 70, 34, 32, 10, '#fb923c', state.time, thrustFactor, bs.berserk);

        // Twin armored hydraulic walker legs
        c.fillStyle = makeArmorGrad(c, 46, 94, '#78350f', '#451a03', '#1c0a02', flash, bs.berserk);
        c.strokeStyle = '#fbbf24';
        c.lineWidth = 2;
        c.fillRect(-26, 50 + step, 30, 40);
        c.strokeRect(-26, 50 + step, 30, 40);
        c.fillRect(22, 50 - step, 30, 40);
        c.strokeRect(22, 50 - step, 30, 40);

        // Main heavy desert-bronze fortress torso
        c.fillStyle = makeArmorGrad(c, -60, 60, '#b45309', '#78350f', '#291002', flash, bs.berserk);
        c.strokeStyle = accent;
        c.lineWidth = 2.8;
        c.beginPath();
        c.roundRect(-68, -60, 138, 120, 12);
        c.fill();
        c.stroke();

        // Secondary layered chest shield plate
        c.fillStyle = makeArmorGrad(c, -42, 42, '#d97706', '#92400e', '#451a03', flash, bs.berserk);
        c.beginPath();
        c.roundRect(-48, -42, 98, 84, 8);
        c.fill();
        c.strokeStyle = '#fbbf24';
        c.lineWidth = 1.6;
        c.stroke();

        drawCoolingGrille(c, 16, -34, 28, 14, 5, '#fb923c', bs.berserk);
        drawCoolingGrille(c, 16, 20, 28, 14, 5, '#fb923c', bs.berserk);

        // Articulated heavy twin cannon arms with piston housings
        for (const [oy, rec] of [
          [-78, armRecoilL],
          [50, armRecoilR],
        ]) {
          c.fillStyle = makeArmorGrad(c, oy, oy + 28, '#d97706', '#78350f', '#291002', flash, bs.berserk);
          c.strokeStyle = '#fbbf24';
          c.lineWidth = 2;
          c.fillRect(-116 + rec, oy, 96, 28);
          c.strokeRect(-116 + rec, oy, 96, 28);
          drawBevelHighlight(c, [
            [-114 + rec, oy + 2],
            [-22 + rec, oy + 2],
          ]);
          c.fillStyle = '#fde047';
          c.fillRect(-124 + rec, oy + 5, 16, 6);
          c.fillRect(-124 + rec, oy + 17, 16, 6);
        }

        drawEnergyConduit(
          c,
          [
            [-42, -36],
            [0, -40],
            [42, -34],
          ],
          '#fbbf24',
          2.2,
          conduitPulse
        );
        drawArmorRivets(c, [
          [-58, -50],
          [58, -50],
          [-58, 50],
          [58, 50],
        ]);

        // Glowing crimson visor eye + scanning bar
        c.fillStyle = '#090d16';
        c.fillRect(-56, -20, 40, 18);
        c.strokeStyle = '#fbbf24';
        c.lineWidth = 1.4;
        c.strokeRect(-56, -20, 40, 18);
        c.save();
        c.globalCompositeOperation = 'lighter';
        const scanX = -50 + (Math.sin(bs.t * 5) * 0.5 + 0.5) * 20;
        drawGlowSprite(c, '#ef4444', scanX + 5, -11, 14, 0.9);
        c.fillStyle = '#ef4444';
        c.fillRect(scanX, -16, 10, 10);
        c.restore();
        break;
      }

      case 'stealth': {
        // S3 變形隱形戰機「幻影死神」
        const wingSweep = Math.sin(bs.t * 3.5) * 14;
        drawFlagshipThruster(c, 78, -32, 36, 9, '#e879f9', state.time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 78, 32, 36, 9, '#e879f9', state.time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 52, 0, 28, 7, '#22d3ee', state.time, thrustFactor, bs.berserk);

        // Obsidian-violet faceted stealth hull
        c.fillStyle = makeArmorGrad(c, -94, 94, '#4c1d95', '#1e1b4b', '#070415', flash, bs.berserk);
        c.strokeStyle = accent;
        c.lineWidth = 2.6;
        c.beginPath();
        c.moveTo(-120, 0);
        c.lineTo(14, -46);
        c.lineTo(-20, -90 - wingSweep * 0.4);
        c.lineTo(44, -94);
        c.lineTo(96, -66);
        c.lineTo(48, 0);
        c.lineTo(96, 66);
        c.lineTo(44, 94);
        c.lineTo(-20, 90 + wingSweep * 0.4);
        c.lineTo(14, 46);
        c.closePath();
        c.fill();
        c.stroke();

        // Inner stealth faceted spine armor
        c.fillStyle = makeArmorGrad(c, -40, 40, '#6d28d9', '#2e1065', '#0f0724', flash, bs.berserk);
        c.beginPath();
        c.moveTo(-102, 0);
        c.lineTo(20, -34);
        c.lineTo(60, -24);
        c.lineTo(36, 0);
        c.lineTo(60, 24);
        c.lineTo(20, 34);
        c.closePath();
        c.fill();

        drawCoolingGrille(c, 22, -16, 24, 10, 4, '#22d3ee', bs.berserk);
        drawCoolingGrille(c, 22, 6, 24, 10, 4, '#22d3ee', bs.berserk);

        drawEnergyConduit(
          c,
          [
            [-98, 0],
            [48, -58],
            [80, -52],
          ],
          '#22d3ee',
          2.6,
          conduitPulse
        );
        drawEnergyConduit(
          c,
          [
            [-98, 0],
            [48, 58],
            [80, 52],
          ],
          '#22d3ee',
          2.6,
          conduitPulse
        );
        drawBevelHighlight(c, [
          [-118, -1],
          [14, -44],
          [44, -90],
        ]);
        break;
      }

      case 'kraken': {
        // S4 機械巨型章魚「深淵海怪」
        drawFlagshipThruster(c, 92, -26, 32, 9, '#2dd4bf', state.time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 92, 26, 32, 9, '#2dd4bf', state.time, thrustFactor, bs.berserk);

        // 6 articulated multi-joint glowing mechanical tentacles
        c.lineCap = 'round';
        for (let i = 0; i < 6; i++) {
          const baseY = -58 + i * 23;
          const w1 = Math.sin(bs.t * 4.5 + i * 1.1) * 24;
          const w2 = Math.cos(bs.t * 5.2 + i * 0.9) * 18;
          const mx = -62;
          const my = baseY + w1;
          const tx = -120;
          const ty = baseY - w2;
          c.strokeStyle = '#092e2d';
          c.lineWidth = 14;
          c.beginPath();
          c.moveTo(-14, baseY);
          c.quadraticCurveTo(mx, my, tx, ty);
          c.stroke();
          c.strokeStyle = '#14b8a6';
          c.lineWidth = 6.5;
          c.stroke();
          c.strokeStyle = '#99f6e4';
          c.lineWidth = 2;
          c.stroke();
          // Glowing articulated joint & suction tip
          c.fillStyle = '#5eead4';
          c.beginPath();
          c.arc(mx, my, 5, 0, Math.PI * 2);
          c.arc(tx, ty, 3.8, 0, Math.PI * 2);
          c.fill();
        }

        // Layered 3D domed submarine head
        c.fillStyle = makeDomeGrad(c, 22, 0, 76, '#2dd4bf', '#0f766e', '#042f2e', flash, bs.berserk);
        c.strokeStyle = accent;
        c.lineWidth = 3;
        c.beginPath();
        c.ellipse(22, 0, 76, 68, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();

        // Segmented dorsal pressure-hull plating
        c.fillStyle = makeArmorGrad(c, -46, 46, '#14b8a6', '#115e59', '#042f2e', flash, bs.berserk);
        c.beginPath();
        c.ellipse(32, 0, 52, 46, 0, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = '#5eead4';
        c.lineWidth = 1.6;
        c.stroke();

        drawCoolingGrille(c, 42, -26, 26, 12, 5, '#2dd4bf', bs.berserk);
        drawCoolingGrille(c, 42, 14, 26, 12, 5, '#2dd4bf', bs.berserk);
        drawArmorRivets(c, [
          [6, -42],
          [32, -46],
          [58, -36],
          [6, 42],
          [32, 46],
          [58, 36],
        ]);

        // Twin glowing crimson sonar eyes
        for (const ey of [-22, 22]) {
          c.save();
          c.globalCompositeOperation = 'lighter';
          drawGlowSprite(c, '#fb7185', -18, ey, 18, 0.85);
          c.restore();
          c.fillStyle = '#fb7185';
          c.beginPath();
          c.arc(-18, ey, 11, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = '#ffffff';
          c.beginPath();
          c.arc(-21, ey - 2.5, 4, 0, Math.PI * 2);
          c.fill();
        }
        break;
      }

      case 'twins': {
        // S5 雙核熔爐戰車「炎獄雙子」
        const gap = 58;
        drawFlagshipThruster(c, 86, -gap, 36, 10, '#f97316', state.time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 86, gap, 36, 10, '#f97316', state.time, thrustFactor, bs.berserk);

        // High-voltage oscillating plasma-lightning arc tether connecting twin hulls
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = '#f97316';
        c.lineWidth = 12 + Math.sin(state.time * 30) * 3;
        c.beginPath();
        c.moveTo(0, -gap);
        c.lineTo(Math.sin(state.time * 40) * 12, 0);
        c.lineTo(0, gap);
        c.stroke();
        c.strokeStyle = '#fef08a';
        c.lineWidth = 4;
        c.stroke();
        drawGlowSprite(c, '#f97316', 0, 0, 36, 0.82);
        c.restore();

        const finOpen = 6 + Math.abs(Math.sin(bs.t * 4)) * 8;
        [-gap, gap].forEach((oy, idx) => {
          const dir = idx === 0 ? -1 : 1;
          c.fillStyle = '#fb923c';
          c.fillRect(-16, oy + dir * (25 + finOpen * 0.5) - 4, 58, 8);

          c.fillStyle = makeArmorGrad(c, oy - 32, oy + 32, '#991b1b', '#450a0a', '#1c0505', flash, bs.berserk);
          c.strokeStyle = accent;
          c.lineWidth = 2.6;
          c.beginPath();
          c.moveTo(-96, oy);
          c.lineTo(-42, oy - 32);
          c.lineTo(76, oy - 28);
          c.lineTo(90, oy);
          c.lineTo(76, oy + 28);
          c.lineTo(-42, oy + 32);
          c.closePath();
          c.fill();
          c.stroke();

          // Upper beveled bronze-red armor shield
          c.fillStyle = makeArmorGrad(c, oy - 20, oy + 20, '#ef4444', '#7f1d1d', '#2b0707', flash, bs.berserk);
          c.beginPath();
          c.roundRect(-48, oy - 18, 108, 36, 6);
          c.fill();
          drawCoolingGrille(c, 16, oy - 10, 34, 20, 6, '#f97316', bs.berserk);
          drawBevelHighlight(c, [
            [-94, oy - 1],
            [-42, oy - 30],
            [74, oy - 26],
          ]);

          // Dedicated reactor core per chariot
          drawFlagshipReactor(c, -28, oy, 12, '#f97316', bs.t, state.time, enraged, bs.berserk);
        });
        break;
      }

      case 'train': {
        // S6 軌道列車砲「星環守衛」
        drawEnergyConduit(
          c,
          [
            [46, -88],
            [46, 88],
          ],
          '#38bdf8',
          3.4,
          conduitPulse
        );
        drawEnergyConduit(
          c,
          [
            [-46, -88],
            [-46, 88],
          ],
          '#38bdf8',
          3.4,
          conduitPulse
        );

        [-58, 0, 58].forEach((oy, idx) => {
          const bob = Math.sin(bs.t * 6 + idx * 1.6) * 4;
          drawFlagshipThruster(c, 82 + bob, oy, 30, 8.5, '#60a5fa', state.time, thrustFactor, bs.berserk);

          c.fillStyle = makeArmorGrad(c, oy - 24, oy + 24, '#60a5fa', '#1e3a8a', '#0f172a', flash, bs.berserk);
          c.strokeStyle = accent;
          c.lineWidth = 2.6;
          c.beginPath();
          c.roundRect(-80 + bob, oy - 24, 164, 48, 8);
          c.fill();
          c.stroke();

          // Layered upper turret deck
          c.fillStyle = makeArmorGrad(c, oy - 16, oy + 16, '#cbd5e1', '#3b82f6', '#1e3a8a', flash, bs.berserk);
          c.fillRect(-58 + bob, oy - 15, 122, 30);
          drawCoolingGrille(c, 28 + bob, oy - 9, 28, 18, 5, '#60a5fa', bs.berserk);
          drawBevelHighlight(c, [
            [-76 + bob, oy - 22],
            [78 + bob, oy - 22],
          ]);

          // Twin forward railgun barrels
          c.fillStyle = '#e0f2fe';
          c.fillRect(-108 + bob, oy - 9, 30, 5.5);
          c.fillRect(-108 + bob, oy + 3.5, 30, 5.5);

          // Rotating energy flywheel
          c.save();
          c.translate(4 + bob, oy);
          c.rotate(bs.t * (idx % 2 === 0 ? 5 : -5));
          c.strokeStyle = '#93c5fd';
          c.lineWidth = 2.4;
          drawGearShape(c, 6, 15, 10);
          c.stroke();
          c.restore();
        });
        break;
      }

      case 'flagship': {
        // S7 無畏級旗艦「蒼穹霸主」
        drawFlagshipThruster(c, 100, -34, 42, 12, '#818cf8', state.time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 104, 0, 48, 13, '#a78bfa', state.time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 100, 34, 42, 12, '#818cf8', state.time, thrustFactor, bs.berserk);

        // Colossal wedge dreadnought base hull
        c.fillStyle = makeArmorGrad(c, -90, 90, '#6366f1', '#1e1b4b', '#090720', flash, bs.berserk);
        c.strokeStyle = accent;
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(-126, 0);
        c.lineTo(96, -90);
        c.lineTo(82, -34);
        c.lineTo(106, 0);
        c.lineTo(82, 34);
        c.lineTo(96, 90);
        c.closePath();
        c.fill();
        c.stroke();

        // Tiered command superstructure
        c.fillStyle = makeArmorGrad(c, -52, 52, '#a5b4fc', '#312e81', '#1e1b4b', flash, bs.berserk);
        c.beginPath();
        c.moveTo(-78, 0);
        c.lineTo(68, -50);
        c.lineTo(68, 50);
        c.closePath();
        c.fill();
        c.strokeStyle = '#c4b5fd';
        c.lineWidth = 1.6;
        c.stroke();

        drawCoolingGrille(c, 18, -26, 36, 14, 6, '#818cf8', bs.berserk);
        drawCoolingGrille(c, 18, 12, 36, 14, 6, '#818cf8', bs.berserk);
        drawEnergyConduit(
          c,
          [
            [-104, 0],
            [72, -62],
          ],
          '#a78bfa',
          2.6,
          conduitPulse
        );
        drawEnergyConduit(
          c,
          [
            [-104, 0],
            [72, 62],
          ],
          '#a78bfa',
          2.6,
          conduitPulse
        );
        drawBevelHighlight(c, [
          [-124, -1],
          [94, -88],
        ]);

        // Glowing broadside beam emitter batteries
        c.fillStyle = '#e0e7ff';
        for (let i = 0; i < 4; i++) {
          c.fillRect(-38 + i * 24, -36 - i * 4, 14, 7);
          c.fillRect(-38 + i * 24, 29 + i * 4, 14, 7);
        }
        break;
      }

      case 'omega': {
        // S8 母巢主宰「虛空核心・歐米茄」
        drawFlagshipThruster(c, 82, -32, 32, 9, '#4ade80', state.time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 82, 32, 32, 9, '#c084fc', state.time, thrustFactor, bs.berserk);

        for (let ring = 0; ring < 3; ring++) {
          c.save();
          c.globalCompositeOperation = 'lighter';
          c.rotate(bs.t * (ring % 2 === 0 ? 1.8 : -2.4));
          c.strokeStyle = ring === 0 ? '#4ade80' : ring === 1 ? '#c084fc' : '#f43f5e';
          c.lineWidth = 4.2;
          c.setLineDash([18, 10]);
          c.beginPath();
          c.arc(0, 0, 92 - ring * 16, 0, Math.PI * 2);
          c.stroke();
          c.restore();
        }
        // 6 shaded bio-carapace petals opening & pulsing
        const petalOpen = 4 + Math.sin(bs.t * 4) * 5;
        for (let i = 0; i < 6; i++) {
          c.save();
          c.rotate(((Math.PI * 2) / 6) * i + bs.t * 0.5);
          c.fillStyle = makeArmorGrad(c, -14, 14, '#7e22ce', '#3b0764', '#160426', flash, bs.berserk);
          c.strokeStyle = '#4ade80';
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(32 + petalOpen, -14);
          c.lineTo(68 + petalOpen, 0);
          c.lineTo(32 + petalOpen, 14);
          c.closePath();
          c.fill();
          c.stroke();
          c.restore();
        }

        // 3D domed bio-mech shell
        c.fillStyle = makeDomeGrad(c, 0, 0, 48, '#7e22ce', '#3b0764', '#140324', flash, bs.berserk);
        c.strokeStyle = accent;
        c.lineWidth = 3;
        c.beginPath();
        c.arc(0, 0, 46, 0, Math.PI * 2);
        c.fill();
        c.stroke();

        // Player-tracking giant glowing alien iris & slit pupil
        const lookAng = Math.atan2(state.player.y - bs.y, state.player.x - bs.x);
        const ex = Math.cos(lookAng) * 8;
        const ey = Math.sin(lookAng) * 8;
        c.fillStyle = makeDomeGrad(c, ex, ey, 23, '#ecfccb', '#bef264', '#4d7c0f', false, false);
        c.beginPath();
        c.arc(ex, ey, 23, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#090d16';
        c.beginPath();
        c.ellipse(ex * 1.65, ey * 1.65, 8, 12, lookAng, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#ffffff';
        c.beginPath();
        c.arc(ex - 6, ey - 6, 4.2, 0, Math.PI * 2);
        c.fill();
        break;
      }

      case 'frost_dragon': {
        // S9 極地冰龍「霜寒利維坦」
        const wingFlap = Math.sin(bs.t * 4.2) * 18;
        const jawOpen = 6 + doorOpen * 16 + Math.abs(Math.sin(bs.t * 3.5)) * 8;

        drawFlagshipThruster(c, 84, -22, 34, 9, '#7dd3fc', state.time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 84, 22, 34, 9, '#7dd3fc', state.time, thrustFactor, bs.berserk);

        // Faceted crystalline ice dragon wings
        for (const dir of [-1, 1]) {
          c.fillStyle = makeArmorGrad(
            c,
            dir < 0 ? -96 : 12,
            dir < 0 ? -12 : 96,
            '#e0f2fe',
            '#0284c7',
            '#0c4a6e',
            flash,
            bs.berserk
          );
          c.strokeStyle = '#bae6fd';
          c.lineWidth = 2.4;
          c.beginPath();
          c.moveTo(-22, dir * 18);
          c.lineTo(-10, dir * (94 + wingFlap));
          c.lineTo(54, dir * (80 + wingFlap * 0.6));
          c.lineTo(88, dir * (44 + wingFlap * 0.3));
          c.lineTo(28, dir * 14);
          c.closePath();
          c.fill();
          c.stroke();

          drawEnergyConduit(
            c,
            [
              [-8, dir * 24],
              [6, dir * (78 + wingFlap * 0.8)],
              [50, dir * (66 + wingFlap * 0.5)],
            ],
            '#7dd3fc',
            2.2,
            conduitPulse
          );
        }

        // Articulated cryo tail crystal spine
        for (let s = 0; s < 4; s++) {
          const sx = 34 + s * 18;
          const sy = Math.sin(bs.t * 5 + s * 0.8) * (4 + s * 3);
          c.fillStyle = makeArmorGrad(c, sy - 14, sy + 14, '#ffffff', '#7dd3fc', '#0369a1', flash, bs.berserk);
          c.beginPath();
          c.moveTo(sx - 11, sy);
          c.lineTo(sx, sy - 13);
          c.lineTo(sx + 13, sy);
          c.lineTo(sx, sy + 13);
          c.closePath();
          c.fill();
        }

        // Armored cryo-dragon skull & articulated jaws
        c.fillStyle = makeArmorGrad(c, -38, 38, '#7dd3fc', '#0369a1', '#082f49', flash, bs.berserk);
        c.strokeStyle = accent;
        c.lineWidth = 2.8;
        c.beginPath();
        c.moveTo(-122, -jawOpen);
        c.lineTo(-54, -36);
        c.lineTo(38, -26);
        c.lineTo(38, 26);
        c.lineTo(-54, 36);
        c.lineTo(-122, jawOpen);
        c.lineTo(-70, 0);
        c.closePath();
        c.fill();
        c.stroke();
        drawCoolingGrille(c, -18, -14, 34, 28, 6, '#38bdf8', bs.berserk);
        drawBevelHighlight(c, [
          [-120, -jawOpen],
          [-54, -34],
          [36, -24],
        ]);
        break;
      }

      case 'dimension': {
        // S10 次元撕裂者「虛空幻影・賽特」
        drawFlagshipThruster(c, 84, -34, 34, 9, '#e879f9', state.time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 84, 34, 34, 9, '#38bdf8', state.time, thrustFactor, bs.berserk);

        for (let k = 0; k < 2; k++) {
          c.save();
          c.rotate(bs.t * (k === 0 ? 1.4 : -2.2));
          const r = k === 0 ? 96 : 64;
          c.fillStyle = makeArmorGrad(
            c,
            -r,
            r,
            k === 0 ? '#a21caf' : '#e879f9',
            k === 0 ? '#4a044e' : '#701a75',
            '#180222',
            flash,
            bs.berserk
          );
          c.strokeStyle = k === 0 ? '#e879f9' : '#38bdf8';
          c.lineWidth = 3;
          c.beginPath();
          c.moveTo(0, -r);
          c.lineTo(r, 0);
          c.lineTo(0, r);
          c.lineTo(-r, 0);
          c.closePath();
          c.fill();
          c.stroke();
          drawBevelHighlight(c, [
            [0, -r + 3],
            [r - 3, 0],
          ]);
          c.restore();
        }
        // Floating orbiting dimensional rift shards with additive halos
        for (let i = 0; i < 6; i++) {
          const a = bs.t * 2.4 + ((Math.PI * 2) / 6) * i;
          const rx = Math.cos(a) * 106;
          const ry = Math.sin(a) * 78;
          c.save();
          c.globalCompositeOperation = 'lighter';
          drawGlowSprite(c, '#f0abfc', rx, ry, 14, 0.72);
          c.restore();
          c.fillStyle = '#f5d0fe';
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
        // S11 太陽神機「赫利俄斯・核心」
        const sailOpen = Math.sin(bs.t * 3) * 10;
        drawFlagshipThruster(c, 92, -30, 38, 10, '#fbbf24', state.time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 92, 30, 38, 10, '#f97316', state.time, thrustFactor, bs.berserk);

        for (const dir of [-1, 1]) {
          c.fillStyle = makeArmorGrad(
            c,
            dir < 0 ? -96 : 16,
            dir < 0 ? -16 : 96,
            '#fde047',
            '#b45309',
            '#451a03',
            flash,
            bs.berserk
          );
          c.strokeStyle = '#fef08a';
          c.lineWidth = 2.4;
          c.beginPath();
          c.moveTo(10, dir * 24);
          c.lineTo(90, dir * (90 + sailOpen));
          c.lineTo(106, dir * (48 + sailOpen));
          c.lineTo(36, dir * 16);
          c.closePath();
          c.fill();
          c.stroke();
        }

        // Rotating 10-point golden solar corona wreath
        c.save();
        c.rotate(bs.t * 1.1);
        c.fillStyle = makeDomeGrad(c, 0, 0, 102, '#fde047', '#b45309', '#451a03', flash, bs.berserk);
        c.strokeStyle = '#fef08a';
        c.lineWidth = 2.6;
        drawGearShape(c, 10, 102, 64);
        c.fill();
        c.stroke();
        c.restore();

        // Inner armored heat-dissipation ring
        c.fillStyle = makeDomeGrad(c, 0, 0, 56, '#f59e0b', '#78350f', '#291002', flash, bs.berserk);
        c.beginPath();
        c.arc(0, 0, 54, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = '#fde047';
        c.lineWidth = 2;
        c.stroke();

        c.save();
        c.globalCompositeOperation = 'lighter';
        c.rotate(-bs.t * 2.2);
        c.strokeStyle = '#fb923c';
        c.lineWidth = 4;
        c.setLineDash([14, 8]);
        c.beginPath();
        c.arc(0, 0, 62, 0, Math.PI * 2);
        c.stroke();
        c.restore();
        break;
      }

      case 'god_omega': {
        // S12 神殿審判機「阿爾法・零」
        drawFlagshipThruster(c, 74, -22, 34, 9, '#fbbf24', state.time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 74, 22, 34, 9, '#fbbf24', state.time, thrustFactor, bs.berserk);

        c.save();
        c.globalCompositeOperation = 'lighter';
        c.rotate(bs.t * 1.5);
        c.strokeStyle = '#fbbf24';
        c.lineWidth = 4.5;
        c.setLineDash([24, 10]);
        c.beginPath();
        c.arc(10, 0, 90, 0, Math.PI * 2);
        c.stroke();
        c.restore();

        // Six gilded obsidian cathedral wings with metallic gradients
        for (const dir of [-1, 1]) {
          for (let w = 0; w < 3; w++) {
            const spread = Math.sin(bs.t * 3 + w) * 6;
            c.fillStyle = makeArmorGrad(
              c,
              dir < 0 ? -96 : 16,
              dir < 0 ? -16 : 96,
              '#52525b',
              w === 0 ? '#18181b' : '#27272a',
              '#09090b',
              flash,
              bs.berserk
            );
            c.strokeStyle = '#fbbf24';
            c.lineWidth = 2.2;
            c.beginPath();
            c.moveTo(-24 + w * 22, dir * 18);
            c.lineTo(26 + w * 24, dir * (98 - w * 14 + spread));
            c.lineTo(86 + w * 10, dir * (76 - w * 14 + spread));
            c.lineTo(22 + w * 12, dir * 16);
            c.closePath();
            c.fill();
            c.stroke();
          }
        }

        // Central Judgment Ark obsidian-gold fuselage
        c.fillStyle = makeArmorGrad(c, -44, 44, '#52525b', '#18181b', '#09090b', flash, bs.berserk);
        c.strokeStyle = '#fbbf24';
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(-118, 0);
        c.lineTo(-26, -44);
        c.lineTo(68, -36);
        c.lineTo(68, 36);
        c.lineTo(-26, 44);
        c.closePath();
        c.fill();
        c.stroke();

        drawCoolingGrille(c, 16, -24, 34, 14, 6, '#fbbf24', bs.berserk);
        drawCoolingGrille(c, 16, 10, 34, 14, 6, '#fbbf24', bs.berserk);
        drawEnergyConduit(
          c,
          [
            [-94, 0],
            [-24, -30],
            [56, -26],
          ],
          '#fbbf24',
          2.2,
          conduitPulse
        );
        drawEnergyConduit(
          c,
          [
            [-94, 0],
            [-24, 30],
            [56, 26],
          ],
          '#fbbf24',
          2.2,
          conduitPulse
        );
        break;
      }

      case 'scrap_titan': {
        // S13 廢鐵巨獸「鋼鐵吞噬者」
        const bite = Math.sin(bs.t * 6.5) * 16;
        drawFlagshipThruster(c, 80, -44, 32, 10, '#f59e0b', state.time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 80, 44, 32, 10, '#f59e0b', state.time, thrustFactor, bs.berserk);

        // Exposed meshed salvage gears
        for (const [gy, dir] of [
          [-44, 3.5],
          [44, -3.5],
        ]) {
          c.save();
          c.translate(58, gy);
          c.rotate(bs.t * dir);
          c.fillStyle = makeDomeGrad(c, 0, 0, 32, '#a8a29e', '#57534e', '#1c1917', flash, bs.berserk);
          c.strokeStyle = '#f59e0b';
          c.lineWidth = 2;
          drawGearShape(c, 8, 31, 21);
          c.fill();
          c.stroke();
          c.restore();
        }

        // Main bolted slag-steel crusher hull
        c.fillStyle = makeArmorGrad(c, -68, 68, '#78716c', '#44403c', '#1c1917', flash, bs.berserk);
        c.strokeStyle = '#f59e0b';
        c.lineWidth = 2.8;
        c.beginPath();
        c.roundRect(-78, -68, 154, 136, 10);
        c.fill();
        c.stroke();

        // Asymmetric riveted salvage armor patch
        c.fillStyle = makeArmorGrad(c, -46, 46, '#a8a29e', '#57534e', '#292524', flash, bs.berserk);
        c.fillRect(-52, -46, 98, 92);
        c.strokeStyle = '#d97706';
        c.lineWidth = 1.6;
        c.strokeRect(-52, -46, 98, 92);
        drawCoolingGrille(c, 12, -36, 30, 22, 6, '#f97316', bs.berserk);
        drawCoolingGrille(c, 12, 14, 30, 22, 6, '#f97316', bs.berserk);
        drawArmorRivets(c, [
          [-46, -40],
          [38, -40],
          [-46, 40],
          [38, 40],
        ]);

        // Twin giant clamping hydraulic crusher jaws
        c.fillStyle = makeArmorGrad(c, -64, -18, '#fbbf24', '#d97706', '#78350f', flash, bs.berserk);
        c.beginPath();
        c.moveTo(-68, -64);
        c.lineTo(-134, -48 + bite * 0.5);
        c.lineTo(-118, -20 + bite);
        c.lineTo(-68, -32);
        c.closePath();
        c.fill();
        c.stroke();

        c.fillStyle = makeArmorGrad(c, 18, 64, '#fbbf24', '#d97706', '#78350f', flash, bs.berserk);
        c.beginPath();
        c.moveTo(-68, 64);
        c.lineTo(-134, 48 - bite * 0.5);
        c.lineTo(-118, 20 - bite);
        c.lineTo(-68, 32);
        c.closePath();
        c.fill();
        c.stroke();
        break;
      }

      case 'quantum_core': {
        // S14 中樞智腦「量子主宰・ZERO」
        drawFlagshipThruster(c, 82, -32, 32, 8.5, '#34d399', state.time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 82, 32, 32, 8.5, '#34d399', state.time, thrustFactor, bs.berserk);

        for (let k = 0; k < 3; k++) {
          c.save();
          c.rotate(bs.t * (k % 2 === 0 ? 1.4 + k * 0.4 : -1.8));
          const sz = 74 - k * 16;
          c.fillStyle = makeArmorGrad(
            c,
            -sz,
            sz,
            k === 2 ? '#10b981' : '#065f46',
            k === 0 ? '#022c22' : '#064e3b',
            '#021712',
            flash,
            bs.berserk
          );
          c.strokeStyle = k === 1 ? '#fef08a' : '#34d399';
          c.lineWidth = 2.6;
          c.fillRect(-sz, -sz, sz * 2, sz * 2);
          c.strokeRect(-sz, -sz, sz * 2, sz * 2);
          drawBevelHighlight(c, [
            [-sz + 2, -sz + 2],
            [sz - 2, -sz + 2],
          ]);
          c.restore();
        }
        // 4 orbiting quantum nodes linked by additive data lasers
        c.save();
        c.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 4; i++) {
          const a = bs.t * 2.2 + (Math.PI / 2) * i;
          const nx = Math.cos(a) * 98;
          const ny = Math.sin(a) * 80;
          c.strokeStyle = 'rgba(52,211,153,0.72)';
          c.lineWidth = 2.4;
          c.beginPath();
          c.moveTo(0, 0);
          c.lineTo(nx, ny);
          c.stroke();
          drawGlowSprite(c, '#34d399', nx, ny, 16, 0.8);
          c.fillStyle = '#a7f3d0';
          c.fillRect(nx - 9, ny - 9, 18, 18);
        }
        c.restore();
        break;
      }

      case 'hydra_mech': {
        // S15 生化巨龍「劇毒九頭蛇」
        drawFlagshipThruster(c, 92, -28, 34, 9.5, '#a3e635', state.time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 92, 28, 34, 9.5, '#a3e635', state.time, thrustFactor, bs.berserk);

        const heads = [-54, 0, 54];
        heads.forEach((oy, i) => {
          const sway = Math.sin(bs.t * 4.5 + i * 1.6) * 20;
          const hx = -110 + Math.cos(bs.t * 3.5 + i) * 10;
          const hy = oy + sway * 0.6;
          c.strokeStyle = '#1a2e05';
          c.lineWidth = 18;
          c.lineCap = 'round';
          c.beginPath();
          c.moveTo(22, oy * 0.65);
          c.quadraticCurveTo(-46, oy + sway, hx, hy);
          c.stroke();
          c.strokeStyle = '#65a30d';
          c.lineWidth = 9;
          c.stroke();
          c.strokeStyle = '#d9f99d';
          c.lineWidth = 2.4;
          c.stroke();

          // Articulated armored viper head with glowing acid eyes & fangs
          c.save();
          c.translate(hx, hy);
          c.fillStyle = makeArmorGrad(c, -15, 15, '#65a30d', '#365314', '#1a2e05', flash, bs.berserk);
          c.strokeStyle = '#bef264';
          c.lineWidth = 2.2;
          c.beginPath();
          c.moveTo(-24, -4);
          c.lineTo(4, -15);
          c.lineTo(15, 0);
          c.lineTo(4, 15);
          c.lineTo(-24, 4);
          c.lineTo(-8, 0);
          c.closePath();
          c.fill();
          c.stroke();
          c.fillStyle = '#f43f5e';
          c.beginPath();
          c.arc(-4, -5, 3.4, 0, Math.PI * 2);
          c.fill();
          c.restore();
        });

        // Scaled bio-mech thorax
        c.fillStyle = makeDomeGrad(c, 34, 0, 78, '#65a30d', '#365314', '#111f03', flash, bs.berserk);
        c.strokeStyle = '#a3e635';
        c.lineWidth = 3;
        c.beginPath();
        c.ellipse(34, 0, 60, 78, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        drawCoolingGrille(c, 30, -28, 30, 14, 5, '#a3e635', bs.berserk);
        drawCoolingGrille(c, 30, 14, 30, 14, 5, '#a3e635', bs.berserk);
        break;
      }

      case 'blackhole_lord': {
        // S16 視界吞噬者「暗星・克羅諾斯」
        drawFlagshipThruster(c, 86, -38, 32, 9, '#c084fc', state.time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 86, 38, 32, 9, '#fb923c', state.time, thrustFactor, bs.berserk);

        c.save();
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = '#fb923c';
        c.lineWidth = 7;
        c.beginPath();
        c.ellipse(0, 0, 120, 32, bs.t * 0.9, 0, Math.PI * 2);
        c.stroke();
        c.strokeStyle = '#c084fc';
        c.lineWidth = 5.5;
        c.beginPath();
        c.ellipse(0, 0, 116, 29, -bs.t * 0.9, 0, Math.PI * 2);
        c.stroke();
        drawGlowSprite(c, '#a855f7', 0, 0, 90, 0.78);
        c.restore();

        // 4 floating metallic gravity anchor pylons
        for (let i = 0; i < 4; i++) {
          const a = bs.t * 1.4 + (Math.PI / 2) * i;
          const px = Math.cos(a) * 88;
          const py = Math.sin(a) * 88;
          c.save();
          c.translate(px, py);
          c.rotate(a);
          c.fillStyle = makeArmorGrad(c, -16, 16, '#6366f1', '#1e1b4b', '#020617', flash, bs.berserk);
          c.strokeStyle = '#c084fc';
          c.lineWidth = 2;
          c.fillRect(-10, -17, 20, 34);
          c.strokeRect(-10, -17, 20, 34);
          c.restore();
        }

        // Event horizon core with luminous photon-ring edge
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
        // S17 紅蓮戰神「緋紅女武神」
        const slashSwing = Math.sin(bs.t * 5.2) * 0.35;
        drawFlagshipThruster(c, 58, -22, 34, 9, '#fb7185', state.time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 58, 22, 34, 9, '#fb7185', state.time, thrustFactor, bs.berserk);

        // Twin glowing crimson plasma saber arms
        for (const dir of [-1, 1]) {
          c.save();
          c.translate(-42, dir * 44);
          c.rotate(dir * (0.35 + slashSwing));
          c.globalCompositeOperation = 'lighter';
          drawGlowSprite(c, '#fb7185', -42, 0, 26, 0.72);
          c.fillStyle = '#fb7185';
          c.beginPath();
          c.moveTo(0, -6);
          c.lineTo(-84, 0);
          c.lineTo(0, 6);
          c.closePath();
          c.fill();
          c.fillStyle = '#ffffff';
          c.fillRect(-66, -2, 66, 4);
          c.restore();
        }

        // 6 sweeping metallic scarlet mechanical feathers
        for (const dir of [-1, 1]) {
          for (let f = 0; f < 3; f++) {
            const flutter = Math.sin(bs.t * 4.5 + f) * 8;
            c.fillStyle = makeArmorGrad(
              c,
              dir < 0 ? -100 : 14,
              dir < 0 ? -14 : 100,
              '#fb7185',
              f === 0 ? '#9f1239' : '#4c0519',
              '#27020c',
              flash,
              bs.berserk
            );
            c.strokeStyle = '#fda4af';
            c.lineWidth = 2.2;
            c.beginPath();
            c.moveTo(-18 + f * 18, dir * 16);
            c.lineTo(14 + f * 24, dir * (100 - f * 14 + flutter));
            c.lineTo(96 - f * 6, dir * (78 - f * 16 + flutter));
            c.lineTo(36, dir * 14);
            c.closePath();
            c.fill();
            c.stroke();
          }
        }

        // Valkyrie armored torso & gilded crown crest
        c.fillStyle = makeArmorGrad(c, -40, 40, '#e11d48', '#881337', '#3b0415', flash, bs.berserk);
        c.strokeStyle = '#fde047';
        c.lineWidth = 2.6;
        c.beginPath();
        c.moveTo(-110, 0);
        c.lineTo(-22, -40);
        c.lineTo(56, -30);
        c.lineTo(42, 0);
        c.lineTo(56, 30);
        c.lineTo(-22, 40);
        c.closePath();
        c.fill();
        c.stroke();
        drawEnergyConduit(
          c,
          [
            [-88, 0],
            [-18, -26],
            [38, -20],
          ],
          '#fde047',
          2.2,
          conduitPulse
        );
        drawEnergyConduit(
          c,
          [
            [-88, 0],
            [-18, 26],
            [38, 20],
          ],
          '#fde047',
          2.2,
          conduitPulse
        );
        break;
      }

      case 'clock_titan': {
        // S18 時光守衛「永恆鐘擺・泰坦」
        drawFlagshipThruster(c, 92, -32, 34, 9, '#fcd34d', state.time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 92, 32, 34, 9, '#fcd34d', state.time, thrustFactor, bs.berserk);

        // Live swinging gilded pendulum
        const pendAngle = Math.sin(bs.t * 2.8) * 0.65;
        c.save();
        c.rotate(pendAngle);
        c.strokeStyle = '#fcd34d';
        c.lineWidth = 5.5;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(0, 110);
        c.stroke();
        c.fillStyle = makeDomeGrad(c, 0, 110, 20, '#fef08a', '#f59e0b', '#78350f', flash, bs.berserk);
        c.strokeStyle = '#fef08a';
        c.lineWidth = 2.4;
        c.beginPath();
        c.arc(0, 110, 19, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.restore();

        // Meshed corner brass gears
        for (const [gx, gy, dir] of [
          [66, -54, -2.6],
          [66, 54, -2.6],
        ]) {
          c.save();
          c.translate(gx, gy);
          c.rotate(bs.t * dir);
          c.fillStyle = makeDomeGrad(c, 0, 0, 34, '#fbbf24', '#92400e', '#451a03', flash, bs.berserk);
          c.strokeStyle = '#fcd34d';
          c.lineWidth = 2.2;
          drawGearShape(c, 8, 33, 23);
          c.fill();
          c.stroke();
          c.restore();
        }

        // Giant central metallic brass clock-face gear
        c.save();
        c.rotate(bs.t * 1.1);
        c.fillStyle = makeDomeGrad(c, 0, 0, 98, '#d97706', '#78350f', '#291002', flash, bs.berserk);
        c.strokeStyle = '#fcd34d';
        c.lineWidth = 3;
        drawGearShape(c, 12, 98, 76);
        c.fill();
        c.stroke();
        c.restore();

        // Recessed clock face dial + dual rotating hands
        c.fillStyle = makeDomeGrad(c, 0, 0, 58, '#292524', '#1c1917', '#09090b', false, false);
        c.strokeStyle = '#fde047';
        c.lineWidth = 2.2;
        c.beginPath();
        c.arc(0, 0, 56, 0, Math.PI * 2);
        c.fill();
        c.stroke();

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
        // S19 雙生虛空王「混沌與秩序」
        drawFlagshipThruster(c, 52, -54, 34, 9, '#f43f5e', state.time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 52, 54, 34, 9, '#f8fafc', state.time, thrustFactor, bs.berserk);

        c.save();
        c.rotate(bs.t * 1.4);
        c.strokeStyle = '#f8fafc';
        c.lineWidth = 4;
        c.beginPath();
        c.arc(0, 0, 94, 0, Math.PI);
        c.stroke();
        c.strokeStyle = '#475569';
        c.beginPath();
        c.arc(0, 0, 94, Math.PI, Math.PI * 2);
        c.stroke();
        c.restore();

        drawEnergyConduit(
          c,
          [
            [0, -54],
            [0, 54],
          ],
          '#f43f5e',
          4.2,
          conduitPulse
        );

        // Upper Chaos metallic obsidian sphere
        c.fillStyle = makeDomeGrad(c, 0, -54, 48, '#475569', '#0f172a', '#020617', flash, bs.berserk);
        c.strokeStyle = '#f8fafc';
        c.lineWidth = 3;
        c.beginPath();
        c.arc(0, -54, 46, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        drawFlagshipReactor(c, -12, -54, 12, '#f8fafc', bs.t, state.time, enraged, bs.berserk);

        // Lower Order pearl-white armored sphere
        c.fillStyle = makeDomeGrad(c, 0, 54, 48, '#ffffff', '#e2e8f0', '#64748b', flash, bs.berserk);
        c.strokeStyle = '#0f172a';
        c.lineWidth = 3;
        c.beginPath();
        c.arc(0, 54, 46, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        drawFlagshipReactor(c, -12, 54, 12, '#f43f5e', -bs.t, state.time, enraged, bs.berserk);
        break;
      }

      case 'genesis_emperor': {
        // S20 萬象終極神「創世機皇・歐米茄改」
        drawFlagshipThruster(c, 78, -36, 42, 11, '#38bdf8', state.time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 84, 0, 52, 14, '#fde047', state.time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 78, 36, 42, 11, '#e879f9', state.time, thrustFactor, bs.berserk);

        for (let r = 0; r < 3; r++) {
          c.save();
          c.globalCompositeOperation = 'lighter';
          c.rotate(bs.t * (r % 2 === 0 ? 1.6 : -2.2));
          c.strokeStyle = r === 0 ? '#fde047' : r === 1 ? '#38bdf8' : '#e879f9';
          c.lineWidth = 4.4;
          c.setLineDash([24, 12]);
          c.beginPath();
          c.arc(0, 0, 112 - r * 18, 0, Math.PI * 2);
          c.stroke();
          c.restore();
        }

        // Six unfolding iridescent celestial metallic wings
        for (const dir of [-1, 1]) {
          for (let w = 0; w < 3; w++) {
            const lift = Math.sin(bs.t * 3.8 + w * 0.9) * 8;
            c.fillStyle = makeArmorGrad(
              c,
              dir < 0 ? -110 : 14,
              dir < 0 ? -14 : 110,
              w === 0 ? '#fef08a' : w === 1 ? '#7dd3fc' : '#f0abfc',
              w === 0 ? '#312e81' : '#1e1b4b',
              '#0b0924',
              flash,
              bs.berserk
            );
            c.strokeStyle = w === 0 ? '#fde047' : w === 1 ? '#38bdf8' : '#e879f9';
            c.lineWidth = 2.6;
            c.beginPath();
            c.moveTo(-26 + w * 22, dir * 16);
            c.lineTo(14 + w * 26, dir * (110 - w * 16 + lift));
            c.lineTo(106 - w * 10, dir * (84 - w * 16 + lift));
            c.lineTo(42, dir * 14);
            c.closePath();
            c.fill();
            c.stroke();
          }
        }

        // Sovereign royal-indigo & burnished-gold chassis
        c.fillStyle = makeArmorGrad(c, -50, 50, '#818cf8', '#1e1b4b', '#090720', flash, bs.berserk);
        c.strokeStyle = '#fde047';
        c.lineWidth = 3.2;
        c.beginPath();
        c.moveTo(-128, 0);
        c.lineTo(-32, -50);
        c.lineTo(76, -42);
        c.lineTo(54, 0);
        c.lineTo(76, 42);
        c.lineTo(-32, 50);
        c.closePath();
        c.fill();
        c.stroke();

        drawCoolingGrille(c, 16, -30, 38, 14, 6, '#38bdf8', bs.berserk);
        drawCoolingGrille(c, 16, 16, 38, 14, 6, '#e879f9', bs.berserk);
        drawBevelHighlight(c, [
          [-126, -1],
          [-32, -48],
          [74, -40],
        ]);

        // Opening Genesis Main Cannon cathedral doors
        const gDoor = 9 + doorOpen * 18;
        c.fillStyle = makeArmorGrad(c, -30, 30, '#fef08a', '#f59e0b', '#78350f', flash, bs.berserk);
        c.fillRect(-104, -gDoor - 11, 48, 11);
        c.fillRect(-104, gDoor, 48, 11);
        break;
      }
    }
  }

  // 4. 破甲／最終狂暴模式：機身裝甲裂開透出熔岩紅光！
  if (!bossSprite) {
    drawArmorDamageCracks(c, bs, state.time);
  }

  // 5. 中央多層旋轉光環與脈動能量反應爐
  if (!bossSprite && bs.style !== 'twins' && bs.style !== 'omega' && bs.style !== 'void_twins') {
    drawFlagshipReactor(c, -18, 0, 17, accent, bs.t, state.time, enraged, bs.berserk);
  }

  // 6. 魔王狂暴模式常駐紅色氣場光暈
  if (bs.berserk && !bs.dying) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    const bPulse = Math.sin(state.time * 16) * 14;
    drawGlowSprite(c, '#ef4444', 0, 0, 132 + bPulse, 0.38);
    c.restore();
    drawAdditiveRing(c, 0, 0, 110 + bPulse * 0.25, '#ef4444', 3, 0.58);
  }

  // 7. 高精細上下獨立可摧毀副砲塔（完好：裝甲蓋＋雙砲管＋血條；打爆：焦黑破口殘骸＋火星餘燼）
  for (const turret of bs.turrets) {
    drawBossSubTurret(c, turret, bs, state.time, accent);
  }

  // 8. 能量護盾與 EMP 癱瘓標示
  if (bs.shield > 0) {
    c.strokeStyle = 'rgba(129, 140, 248, 0.85)';
    c.lineWidth = 4;
    c.fillStyle = 'rgba(129, 140, 248, 0.16)';
    c.beginPath();
    c.arc(0, 0, 116, 0, Math.PI * 2);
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
