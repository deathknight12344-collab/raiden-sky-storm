import { CANVAS_W } from '../config/constants';
import type { BossState, BossTurret, GameState } from '../game/gameState';
import { drawBossWeakpointReticle } from './effectsRenderer';
import { drawAdditiveRing, drawGlowSprite, drawNeonBeam, parseHexToRgb } from './glowCache';
import { getSpriteDimensions, spriteLoader } from './spriteLoader';

// ============================================================================
// Commercial Precision Mecha Boss Rendering Kit (Zero shadowBlur, 60 FPS)
// Core Reusable Primitives:
//   1. drawArmorPlate  — Metallic gradient + light/dark bevels + seams + rivets
//   2. drawGlowVent    — Beat-pulsing cooling louver grilles & energy conduits
//   3. drawHeavyTurret — Bolted base + twin recoiling barrels + armored mantlet
//   4. drawEnergyCore  — Counter-rotating rings + lens glint + plasma pulsation
// ============================================================================

export type Vec2 = readonly [number, number];
export type SeamSegment = readonly [Vec2, Vec2];

export interface ArmorPlateOpts {
  light: string;
  mid: string;
  dark: string;
  border?: string;
  borderWidth?: number;
  flash?: boolean;
  berserk?: boolean;
  seams?: ReadonlyArray<SeamSegment>;
  rivets?: ReadonlyArray<Vec2>;
  bevel?: boolean;
  bevelLight?: string;
  bevelDark?: string;
}

export interface GlowVentOpts {
  kind?: 'grille' | 'conduit';
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  slats?: number;
  pts?: ReadonlyArray<Vec2>;
  width?: number;
  color: string;
  time: number;
  berserk?: boolean;
}

export interface HeavyTurretOpts {
  x: number;
  y: number;
  angle?: number;
  scale?: number;
  recoil?: number; // 0..1 normalized firing kickback + barrel scale compression
  light: string;
  mid: string;
  dark: string;
  accent: string;
  flash?: boolean;
  berserk?: boolean;
  time?: number;
}

export interface EnergyCoreOpts {
  x: number;
  y: number;
  radius: number;
  color: string;
  secondaryColor?: string;
  t: number;
  time: number;
  enraged?: boolean;
  berserk?: boolean;
}

/** Beat-synchronized pulse (140 BPM normal / 164 BPM berserk) */
function getBeatPulse(time: number, berserk: boolean): number {
  const freq = berserk ? 8.59 : 7.33; // ~164 BPM / 140 BPM radians/sec half-wave
  return 0.35 + 0.65 * Math.pow(Math.abs(Math.sin(time * freq)), 2.2);
}

/** Helper to generate a chamfered octagonal/beveled rectangle point list */
function rectPts(x: number, y: number, w: number, h: number, ch = 5): Vec2[] {
  const c = Math.min(ch, Math.abs(w) * 0.35, Math.abs(h) * 0.35);
  return [
    [x + c, y],
    [x + w - c, y],
    [x + w, y + c],
    [x + w, y + h - c],
    [x + w - c, y + h],
    [x + c, y + h],
    [x, y + h - c],
    [x, y + c],
  ];
}

/** Helper to generate an N-sided metallic dome/ring polygon */
function polyCirclePts(cx: number, cy: number, rx: number, ry: number, sides = 12, rot = 0): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i < sides; i++) {
    const a = rot + ((Math.PI * 2) / sides) * i;
    out.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return out;
}

/** Helper to generate a gear polygon centered at (0, 0) */
function gearPts(teeth: number, outerR: number, innerR: number): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i < teeth * 2; i++) {
    const a = ((Math.PI * 2) / (teeth * 2)) * i;
    const r = i % 2 === 0 ? outerR : innerR;
    out.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return out;
}

/** 3D spherical metallic radial gradient offset toward upper-left key light */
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
  const g = c.createRadialGradient(cx - r * 0.3, cy - r * 0.3, Math.max(1, r * 0.08), cx, cy, r);
  g.addColorStop(0, light);
  g.addColorStop(0.45, mid);
  g.addColorStop(0.86, berserk ? '#450a0a' : dark);
  g.addColorStop(1, '#070b14');
  return g;
}

/**
 * 1) drawArmorPlate:
 * Renders a sculpted 3D mecha armor plate with:
 * - Multi-stop directional metallic gradient (automatic berserk heat tint & hit flash)
 * - Automatic chamfered light bevels (top/left) & shadow bevels (bottom/right)
 * - Machined engraved panel seam lines (dark groove + bright ridge)
 * - Dual-tone recessed metallic rivets
 */
export function drawArmorPlate(
  c: CanvasRenderingContext2D,
  pts: ReadonlyArray<Vec2>,
  opts: ArmorPlateOpts
): void {
  if (pts.length < 3) return;
  let minY = pts[0][1];
  let maxY = pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (pts[i][1] < minY) minY = pts[i][1];
    if (pts[i][1] > maxY) maxY = pts[i][1];
  }
  const spanY = Math.max(4, maxY - minY);

  c.save();
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath();

  if (opts.flash) {
    c.fillStyle = '#ffffff';
  } else {
    const grad = c.createLinearGradient(0, minY, 0, minY + spanY);
    grad.addColorStop(0, opts.light);
    grad.addColorStop(0.24, opts.mid);
    grad.addColorStop(0.76, opts.berserk ? '#450a0a' : opts.dark);
    grad.addColorStop(1, opts.berserk ? '#7f1d1d' : opts.mid);
    c.fillStyle = grad;
  }
  c.fill();

  // Clip interior details (bevels + seams) to armor silhouette
  if (!opts.flash) {
    c.save();
    c.clip();

    // Subtle upper metallic sheen band
    const sheen = c.createLinearGradient(0, minY, 0, minY + spanY * 0.42);
    sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = sheen;
    c.fill();

    // Engraved armor panel seam lines (recessed dark groove + specular ridge)
    if (opts.seams && opts.seams.length > 0) {
      c.lineCap = 'round';
      for (const [p0, p1] of opts.seams) {
        c.strokeStyle = 'rgba(2,6,23,0.72)';
        c.lineWidth = 1.8;
        c.beginPath();
        c.moveTo(p0[0], p0[1]);
        c.lineTo(p1[0], p1[1]);
        c.stroke();

        c.strokeStyle = 'rgba(255,255,255,0.26)';
        c.lineWidth = 0.9;
        c.beginPath();
        c.moveTo(p0[0] + 0.9, p0[1] + 0.9);
        c.lineTo(p1[0] + 0.9, p1[1] + 0.9);
        c.stroke();
      }
    }

    // Automatic directional light/dark bevel edges along polygon perimeter
    if (opts.bevel !== false) {
      let cx = 0;
      let cy = 0;
      for (const p of pts) {
        cx += p[0];
        cy += p[1];
      }
      cx /= pts.length;
      cy /= pts.length;

      c.lineCap = 'round';
      c.lineWidth = 2.2;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const mx = (a[0] + b[0]) * 0.5;
        const my = (a[1] + b[1]) * 0.5;
        // Vector from plate center to edge midpoint indicates outward normal bias
        const nx = mx - cx;
        const ny = my - cy;
        const lightDot = -nx * 0.42 - ny * 0.9;
        c.strokeStyle =
          lightDot >= 0
            ? opts.bevelLight ?? 'rgba(255,255,255,0.48)'
            : opts.bevelDark ?? 'rgba(2,6,23,0.68)';
        c.beginPath();
        c.moveTo(a[0], a[1]);
        c.lineTo(b[0], b[1]);
        c.stroke();
      }
    }
    c.restore();

    // Dual-tone machined rivets
    if (opts.rivets && opts.rivets.length > 0) {
      for (const [rx, ry] of opts.rivets) {
        c.fillStyle = 'rgba(2,6,23,0.8)';
        c.beginPath();
        c.arc(rx + 0.5, ry + 0.5, 1.8, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = 'rgba(226,232,240,0.72)';
        c.beginPath();
        c.arc(rx - 0.3, ry - 0.3, 1.25, 0, Math.PI * 2);
        c.fill();
      }
    }
  }

  // Crisp outer plate edge border
  if (opts.border) {
    c.strokeStyle = opts.flash ? '#ffffff' : opts.border;
    c.lineWidth = opts.borderWidth ?? 1.6;
    c.lineJoin = 'round';
    c.stroke();
  }
  c.restore();
}

/**
 * 2) drawGlowVent:
 * Renders beat-pulsing glowing cooling louver grilles ('grille') or recessed plasma energy conduits ('conduit').
 * Uses globalCompositeOperation = 'lighter' + multi-stop gradients (zero shadowBlur).
 */
export function drawGlowVent(c: CanvasRenderingContext2D, opts: GlowVentOpts): void {
  const pulse = getBeatPulse(opts.time, Boolean(opts.berserk));
  const glowColor = opts.berserk ? '#ef4444' : opts.color;
  const [r, g, b] = parseHexToRgb(glowColor);

  if (opts.kind === 'conduit' && opts.pts && opts.pts.length >= 2) {
    const pts = opts.pts;
    const width = opts.width ?? 2.4;
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';

    // Dark recessed armor channel trench
    c.strokeStyle = '#070b14';
    c.lineWidth = width + 2.8;
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.stroke();

    // Additive multi-layer glowing energy conduit
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = `rgba(${r},${g},${b},${(0.28 + pulse * 0.32).toFixed(3)})`;
    c.lineWidth = width * 2.5;
    c.stroke();

    c.strokeStyle = glowColor;
    c.globalAlpha = 0.62 + pulse * 0.38;
    c.lineWidth = width;
    c.stroke();

    c.strokeStyle = '#ffffff';
    c.globalAlpha = 0.48 + pulse * 0.44;
    c.lineWidth = Math.max(0.9, width * 0.4);
    c.stroke();
    c.restore();
    return;
  }

  // Default: 'grille' — recessed glowing cooling radiator vent with metallic louver fins
  const x = opts.x ?? 0;
  const y = opts.y ?? 0;
  const w = opts.w ?? 32;
  const h = opts.h ?? 12;
  const slats = Math.max(3, opts.slats ?? 5);

  c.save();
  // Deep recessed vent box
  c.fillStyle = '#050811';
  c.fillRect(x, y, w, h);

  // Additive rhythm-pulsing internal thermal core bleed
  c.save();
  c.globalCompositeOperation = 'lighter';
  const vGrad = c.createLinearGradient(x, y, x, y + h);
  vGrad.addColorStop(0, `rgba(${r},${g},${b},${(0.18 + pulse * 0.36).toFixed(3)})`);
  vGrad.addColorStop(0.5, `rgba(${r},${g},${b},${(0.45 + pulse * 0.5).toFixed(3)})`);
  vGrad.addColorStop(1, `rgba(${r},${g},${b},${(0.18 + pulse * 0.36).toFixed(3)})`);
  c.fillStyle = vGrad;
  c.fillRect(x + 1.5, y + 1.5, w - 3, h - 3);

  // Subtle center hot filament bar
  c.fillStyle = `rgba(255,255,255,${(0.22 + pulse * 0.38).toFixed(3)})`;
  c.fillRect(x + 3, y + h * 0.38, w - 6, h * 0.24);
  c.restore();

  // Machined metallic louver slats with bright top bevel
  const step = w / slats;
  for (let i = 1; i < slats; i++) {
    const sx = x + i * step;
    c.fillStyle = '#1e293b';
    c.fillRect(sx - 1.5, y + 1, 3, h - 2);
    c.fillStyle = 'rgba(226,232,240,0.42)';
    c.fillRect(sx - 1.5, y + 1, 1, h - 2);
  }

  // Beveled metallic vent frame
  c.strokeStyle = 'rgba(148,163,184,0.65)';
  c.lineWidth = 1.2;
  c.strokeRect(x, y, w, h);
  c.strokeStyle = 'rgba(2,6,23,0.9)';
  c.lineWidth = 0.9;
  c.strokeRect(x - 1, y - 1, w + 2, h + 2);
  c.restore();
}

/**
 * 3) drawHeavyTurret:
 * Renders a 3D precision armored gun turret with:
 * - Bolted octagonal base ring
 * - Twin reinforced barrels with metallic cylindrical gradients & firing recoil compression/kickback
 * - Multi-layer beveled turret mantlet & top hatch
 * - Glowing targeting optic sensor
 */
export function drawHeavyTurret(c: CanvasRenderingContext2D, opts: HeavyTurretOpts): void {
  const scale = opts.scale ?? 1.0;
  const recoil = Math.max(0, Math.min(1, opts.recoil ?? 0));
  const angle = opts.angle ?? Math.PI; // default facing left toward player
  const kickX = -recoil * 6.5;
  const barrelScaleX = 1 - recoil * 0.16;

  c.save();
  c.translate(opts.x, opts.y);
  c.rotate(angle);
  c.scale(scale, scale);

  // 1. Armored circular/octagonal turret mounting ring base
  drawArmorPlate(c, polyCirclePts(0, 0, 17, 17, 8, Math.PI / 8), {
    light: '#475569',
    mid: '#1e293b',
    dark: '#090d16',
    border: '#64748b',
    borderWidth: 1.5,
    flash: opts.flash,
    berserk: opts.berserk,
    rivets: [
      [-11, -11],
      [11, -11],
      [11, 11],
      [-11, 11],
    ],
  });

  // 2. Twin heavy recoiling gun barrels (oriented along +X in turret local space)
  c.save();
  c.translate(kickX, 0);
  c.scale(barrelScaleX, 1);

  for (const by of [-6.8, 6.8]) {
    // Barrel cooling jacket
    const bGrad = c.createLinearGradient(0, by - 3.4, 0, by + 3.4);
    bGrad.addColorStop(0, opts.flash ? '#ffffff' : '#e2e8f0');
    bGrad.addColorStop(0.45, opts.flash ? '#ffffff' : '#64748b');
    bGrad.addColorStop(1, opts.flash ? '#ffffff' : '#0f172a');
    c.fillStyle = bGrad;
    c.fillRect(6, by - 3.0, 24, 6.0);
    c.strokeStyle = '#090d16';
    c.lineWidth = 1.1;
    c.strokeRect(6, by - 3.0, 24, 6.0);

    // Reinforced barrel collar & muzzle brake
    c.fillStyle = opts.flash ? '#ffffff' : '#334155';
    c.fillRect(14, by - 3.6, 4.5, 7.2);
    c.fillRect(27, by - 3.7, 5, 7.4);
    c.strokeStyle = opts.accent;
    c.lineWidth = 0.9;
    c.strokeRect(27, by - 3.7, 5, 7.4);

    // Muzzle heat / firing flash glow
    if (recoil > 0.04 || opts.berserk) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      drawGlowSprite(
        c,
        opts.accent,
        32,
        by,
        8 + recoil * 11,
        Math.min(1, 0.4 + recoil * 0.65)
      );
      c.restore();
    }
  }
  c.restore();

  // 3. Sculpted beveled turret mantlet & armored cowl
  drawArmorPlate(
    c,
    [
      [15, -11],
      [-6, -15],
      [-16, -9],
      [-16, 9],
      [-6, 15],
      [15, 11],
    ],
    {
      light: opts.light,
      mid: opts.mid,
      dark: opts.dark,
      border: opts.accent,
      borderWidth: 1.7,
      flash: opts.flash,
      berserk: opts.berserk,
      seams: [
        [
          [-12, -5],
          [11, -5],
        ],
        [
          [-12, 5],
          [11, 5],
        ],
      ],
      rivets: [
        [-10, -9],
        [9, -8],
        [-10, 9],
        [9, 8],
      ],
    }
  );

  // 4. Raised upper armor hatch plate
  drawArmorPlate(c, rectPts(-9, -8, 17, 16, 3.5), {
    light: '#cbd5e1',
    mid: opts.light,
    dark: opts.mid,
    border: 'rgba(255,255,255,0.45)',
    borderWidth: 1,
    flash: opts.flash,
    berserk: opts.berserk,
  });

  // 5. Glowing targeting optic lens
  c.save();
  c.globalCompositeOperation = 'lighter';
  drawGlowSprite(c, opts.accent, 2, 0, 11, 0.78);
  c.restore();
  c.fillStyle = '#090d16';
  c.beginPath();
  c.arc(2, 0, 5.2, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = opts.flash ? '#fde047' : opts.accent;
  c.beginPath();
  c.arc(2, 0, 4.1, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.arc(3.2, -1.3, 1.7, 0, Math.PI * 2);
  c.fill();

  c.restore();
}

/**
 * 4) drawEnergyCore:
 * Renders a precision mecha plasma reactor with:
 * - Armored containment collar + 6 radial clamps
 * - 3 counter-rotating segmented energy rings (CW / CCW / fast inner CW)
 * - Multi-layer additive plasma pulsation
 * - Glossy optical lens specular crescent + pinpoint star glint
 */
export function drawEnergyCore(c: CanvasRenderingContext2D, opts: EnergyCoreOpts): void {
  const { x, y, radius, t, time } = opts;
  const enraged = Boolean(opts.enraged);
  const berserk = Boolean(opts.berserk);
  const coreColor = berserk ? '#ef4444' : opts.color;
  const secColor = berserk ? '#fde047' : opts.secondaryColor ?? '#ffffff';
  const beat = getBeatPulse(time, berserk);
  const pulse = (enraged ? 4.5 : 2.5) * beat;

  c.save();
  c.translate(x, y);

  // 1. Armored recessed reactor collar + 6 radial containment clamps
  c.fillStyle = '#060912';
  c.strokeStyle = '#64748b';
  c.lineWidth = 2.4;
  c.beginPath();
  c.arc(0, 0, radius + 7.5, 0, Math.PI * 2);
  c.fill();
  c.stroke();

  for (let i = 0; i < 6; i++) {
    c.save();
    c.rotate((Math.PI / 3) * i + Math.PI / 6);
    c.fillStyle = '#334155';
    c.fillRect(radius + 2.5, -3, 8.5, 6);
    c.fillStyle = 'rgba(255,255,255,0.42)';
    c.fillRect(radius + 3, -2.5, 7, 1.4);
    c.restore();
  }

  // 2. Multi-layer additive plasma glow (zero shadowBlur)
  c.save();
  c.globalCompositeOperation = 'lighter';
  drawGlowSprite(
    c,
    coreColor,
    0,
    0,
    radius * (enraged ? 3.1 : 2.35) + pulse,
    enraged ? 0.94 : 0.78
  );
  drawGlowSprite(c, secColor, 0, 0, radius * 1.45 + pulse * 0.4, 0.82);

  // Ring 1: Outer heavy clockwise segmented containment ring
  c.save();
  c.rotate(t * (enraged ? 4.8 : 2.2));
  c.strokeStyle = coreColor;
  c.lineWidth = 3.2;
  c.setLineDash([12, 6]);
  c.beginPath();
  c.arc(0, 0, radius + 11.5, 0, Math.PI * 2);
  c.stroke();
  c.restore();

  // Ring 2: Middle counter-clockwise razor plasma ring
  c.save();
  c.rotate(-t * (enraged ? 6.8 : 3.6));
  c.strokeStyle = secColor;
  c.globalAlpha = 0.82;
  c.lineWidth = 2.1;
  c.setLineDash([8, 6]);
  c.beginPath();
  c.arc(0, 0, radius + 5.2, 0, Math.PI * 2);
  c.stroke();
  c.restore();

  // Ring 3: Fast inner clockwise harmonic ring
  c.save();
  c.rotate(t * (enraged ? 9.5 : 5.4));
  c.strokeStyle = '#ffffff';
  c.globalAlpha = 0.68;
  c.lineWidth = 1.4;
  c.setLineDash([5, 8]);
  c.beginPath();
  c.arc(0, 0, Math.max(4, radius * 0.76), 0, Math.PI * 2);
  c.stroke();
  c.restore();
  c.restore();

  // 3. Pulsing plasma sphere core
  const coreGrad = c.createRadialGradient(-radius * 0.22, -radius * 0.22, 1.5, 0, 0, radius);
  coreGrad.addColorStop(0, '#ffffff');
  coreGrad.addColorStop(0.36, secColor);
  coreGrad.addColorStop(0.75, coreColor);
  coreGrad.addColorStop(1, '#090d16');
  c.fillStyle = coreGrad;
  c.beginPath();
  c.arc(0, 0, radius, 0, Math.PI * 2);
  c.fill();

  // 4. Curved optical lens glass specular highlight & pinpoint glint
  c.fillStyle = 'rgba(255,255,255,0.76)';
  c.beginPath();
  c.ellipse(-radius * 0.26, -radius * 0.32, radius * 0.42, radius * 0.2, -0.55, 0, Math.PI * 2);
  c.fill();

  c.save();
  c.globalCompositeOperation = 'lighter';
  const glint = radius * (0.45 + beat * 0.35);
  c.strokeStyle = 'rgba(255,255,255,0.88)';
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(-glint, 0);
  c.lineTo(glint, 0);
  c.moveTo(0, -glint);
  c.lineTo(0, glint);
  c.stroke();
  c.restore();

  c.restore();
}

/**
 * Dark Mechanical Inner Chassis / Endoskeleton (Layer 0 beneath 4+ armor layers):
 * Draws deep gunmetal structural frame, recessed cross-trusses, and metallic hydraulic rods.
 */
function drawMechanicalChassis(
  c: CanvasRenderingContext2D,
  pts: ReadonlyArray<Vec2>,
  trusses: ReadonlyArray<SeamSegment> = [],
  pistons: ReadonlyArray<SeamSegment> = []
): void {
  if (pts.length < 3) return;
  c.save();
  c.fillStyle = '#060912';
  c.strokeStyle = '#334155';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath();
  c.fill();
  c.stroke();

  // Structural dark steel rib trusses
  if (trusses.length > 0) {
    c.strokeStyle = '#1e293b';
    c.lineWidth = 3.2;
    c.lineCap = 'round';
    for (const [a, b] of trusses) {
      c.beginPath();
      c.moveTo(a[0], a[1]);
      c.lineTo(b[0], b[1]);
      c.stroke();
    }
  }

  // Exposed chrome/titanium hydraulic actuator pistons
  if (pistons.length > 0) {
    c.lineCap = 'round';
    for (const [a, b] of pistons) {
      c.strokeStyle = '#475569';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(a[0], a[1]);
      c.lineTo(b[0], b[1]);
      c.stroke();
      c.strokeStyle = '#cbd5e1';
      c.lineWidth = 2;
      c.stroke();
    }
  }
  c.restore();
}

/**
 * Dynamic flagship plasma thruster nozzle with armored exhaust bell, heat collar & Mach shock diamonds.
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

  c.save();
  // Armored nozzle bell with metallic gradient
  const nozGrad = c.createLinearGradient(0, y - halfH, 0, y + halfH);
  nozGrad.addColorStop(0, '#64748b');
  nozGrad.addColorStop(0.5, '#1e293b');
  nozGrad.addColorStop(1, '#090d16');
  c.fillStyle = nozGrad;
  c.strokeStyle = '#94a3b8';
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(x - 12, y - halfH * 0.92);
  c.lineTo(x + 4, y - halfH * 1.2);
  c.lineTo(x + 4, y + halfH * 1.2);
  c.lineTo(x - 12, y + halfH * 0.92);
  c.closePath();
  c.fill();
  c.stroke();

  // Inner nozzle heat collar
  c.fillStyle = flameColor;
  c.fillRect(x + 1, y - halfH * 0.88, 3, halfH * 1.76);

  // Additive layered supersonic plasma plume
  c.globalCompositeOperation = 'lighter';
  drawGlowSprite(c, flameColor, x + 4 + len * 0.28, y, halfH * 3.1 + len * 0.22, 0.75);

  const grad = c.createLinearGradient(x + 3, y, x + 4 + len, y);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.26, midColor);
  grad.addColorStop(0.62, flameColor);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = grad;
  c.beginPath();
  c.moveTo(x + 3, y - halfH * 1.08);
  c.lineTo(x + 4 + len, y);
  c.lineTo(x + 3, y + halfH * 1.08);
  c.closePath();
  c.fill();

  // White-hot supersonic inner spike
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.moveTo(x + 3, y - halfH * 0.45);
  c.lineTo(x + 4 + len * 0.54, y);
  c.lineTo(x + 3, y + halfH * 0.45);
  c.closePath();
  c.fill();

  // Supersonic Mach shock diamond
  if (berserk || thrustFactor > 1.15) {
    c.fillStyle = berserk ? 'rgba(254,240,138,0.88)' : 'rgba(255,255,255,0.76)';
    const dx = x + 4 + len * 0.48;
    c.beginPath();
    c.moveTo(dx - len * 0.14, y);
    c.lineTo(dx, y - halfH * 0.56);
    c.lineTo(dx + len * 0.16, y);
    c.lineTo(dx, y + halfH * 0.56);
    c.closePath();
    c.fill();
  }
  c.restore();
}

/**
 * Half-HP Molten Red Armor Fractures:
 * - Below 50% total HP (totalHpRatio <= 0.5): crimson stress cracks appear glowing through armor seams
 * - Below 25% / Berserk: deep shattered magma hull fractures blazing red-orange-yellow!
 */
function drawArmorDamageCracks(
  c: CanvasRenderingContext2D,
  bs: BossState,
  time: number
): void {
  if (bs.dying) return;
  const totalHpRatio =
    ((bs.barsLeft - 1) + Math.max(0, bs.hp / Math.max(1, bs.maxHp))) /
    Math.max(1, bs.totalBars);

  if (totalHpRatio > 0.5 && !bs.berserk) return;

  const severe = bs.berserk || totalHpRatio <= 0.25;
  const pulse = 0.68 + 0.32 * Math.sin(time * (severe ? 20 : 12));

  const crackPaths: ReadonlyArray<ReadonlyArray<Vec2>> = [
    [
      [-64, -26],
      [-40, -14],
      [-24, -23],
      [-6, -8],
      [18, -19],
      [44, -8],
    ],
    [
      [-56, 30],
      [-28, 16],
      [-10, 27],
      [14, 12],
      [38, 23],
      [60, 10],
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
      [-78, 4],
      [-48, -2],
      [-32, 9],
      [-14, 2],
    ],
  ];

  const activePaths = severe ? crackPaths : crackPaths.slice(0, 3);

  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';

  // Deep charred fracture grooves carved into armor
  c.strokeStyle = '#070408';
  c.lineWidth = severe ? 5.4 : 3.4;
  for (const path of activePaths) {
    c.beginPath();
    c.moveTo(path[0][0], path[0][1]);
    for (let i = 1; i < path.length; i++) c.lineTo(path[i][0], path[i][1]);
    c.stroke();
  }

  // Molten crimson-red additive light bleeding out of fractured armor
  c.globalCompositeOperation = 'lighter';
  for (const path of activePaths) {
    c.beginPath();
    c.moveTo(path[0][0], path[0][1]);
    for (let i = 1; i < path.length; i++) c.lineTo(path[i][0], path[i][1]);

    c.globalAlpha = (severe ? 0.92 : 0.62) * pulse;
    c.strokeStyle = '#ef4444';
    c.lineWidth = severe ? 8.2 : 5.0;
    c.stroke();

    c.globalAlpha = (severe ? 0.98 : 0.78) * pulse;
    c.strokeStyle = '#fb923c';
    c.lineWidth = severe ? 3.4 : 2.1;
    c.stroke();

    c.globalAlpha = (severe ? 0.95 : 0.5) * pulse;
    c.strokeStyle = '#fef08a';
    c.lineWidth = severe ? 1.4 : 0.9;
    c.stroke();
  }

  drawGlowSprite(c, '#ef4444', -24, -12, severe ? 38 : 24, (severe ? 0.56 : 0.34) * pulse);
  drawGlowSprite(c, '#f97316', 18, 16, severe ? 34 : 20, (severe ? 0.5 : 0.3) * pulse);
  c.restore();
}

/**
 * High-detail destructible upper/lower sub-turrets built with drawHeavyTurret:
 * - Intact: Armored hydraulic pylon + precision drawHeavyTurret + recoil + independent HP bar
 * - Destroyed: Blown-open scorched blast crater + bent snapped barrel + sparking arcs + embers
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

  // Armored mounting pylon strut linking turret to boss endoskeleton
  drawArmorPlate(
    c,
    [
      [8, -dir * 5],
      [28, -dir * 23],
      [39, -dir * 16],
      [18, dir * 5],
    ],
    {
      light: turret.destroyed ? '#334155' : '#64748b',
      mid: '#1e293b',
      dark: '#090d16',
      border: turret.destroyed ? '#475569' : '#94a3b8',
      borderWidth: 1.4,
      flash: !turret.destroyed && turret.hitFlash > 0,
      berserk: bs.berserk,
    }
  );

  if (turret.destroyed) {
    // Charred blown-open blast crater socket
    c.fillStyle = '#07090f';
    c.strokeStyle = '#475569';
    c.lineWidth = 2.2;
    c.beginPath();
    c.arc(0, 0, 17, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // Jagged torn scorched armor petals
    c.fillStyle = '#1e293b';
    for (let i = 0; i < 7; i++) {
      const a = ((Math.PI * 2) / 7) * i + turret.id;
      c.beginPath();
      c.moveTo(Math.cos(a) * 9, Math.sin(a) * 9);
      c.lineTo(Math.cos(a - 0.24) * 19, Math.sin(a - 0.24) * 19);
      c.lineTo(Math.cos(a + 0.24) * 15, Math.sin(a + 0.24) * 15);
      c.closePath();
      c.fill();
    }

    // Bent snapped barrel wreckage stub
    c.save();
    c.rotate(dir * 0.34);
    c.fillStyle = '#334155';
    c.fillRect(-22, -3, 13, 5);
    c.strokeStyle = '#090d16';
    c.lineWidth = 1;
    c.strokeRect(-22, -3, 13, 5);
    c.restore();

    // Glowing molten embers + short-circuit sparks inside crater
    c.save();
    c.globalCompositeOperation = 'lighter';
    const emberPulse = Math.sin(time * 24 + turret.id * 2) * 4;
    drawGlowSprite(c, '#ef4444', 0, 0, 20 + emberPulse, 0.78);
    drawGlowSprite(c, '#fbbf24', -2, 1, 10 + emberPulse * 0.4, 0.82);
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
    const recoilNorm = bs.turretCd > 1.7 ? Math.min(1, (bs.turretCd - 1.7) * 1.45) : 0;
    const turretSprite = spriteLoader.getBossTurretSprite();
    if (turretSprite) {
      const dim = getSpriteDimensions(turretSprite);
      const scale = Math.min(48 / dim.h, 42 / dim.w);
      const dw = dim.w * scale;
      const dh = dim.h * scale;
      c.save();
      c.translate(recoilNorm * 4, 0);
      c.rotate(Math.PI / 2);
      c.drawImage(turretSprite, -dw * 0.5, -dh * 0.5, dw, dh);
      c.restore();
      if (tFlash) {
        c.save();
        c.globalCompositeOperation = 'lighter';
        drawGlowSprite(c, '#ffffff', 0, 0, 22, 0.6);
        c.restore();
      }
    } else {
      drawHeavyTurret(c, {
        x: 0,
        y: 0,
        angle: Math.PI,
        scale: 1.04,
        recoil: recoilNorm,
        light: '#cbd5e1',
        mid: '#475569',
        dark: '#0f172a',
        accent,
        flash: tFlash,
        berserk: bs.berserk,
        time,
      });
    }

    // #23 weakpoint red reticle & accent lock-on ring
    drawBossWeakpointReticle(c, 0, 0, 30, time, 0.78);
    c.save();
    c.globalCompositeOperation = 'lighter';
    drawGlowSprite(c, accent, -1, 0, 10, 0.45);
    c.restore();

    // Independent sub-turret HP bar
    const hpRatio = Math.max(0, turret.hp / Math.max(1, turret.maxHp));
    const bw = 42;
    const barOffsetY = turret.id === 0 ? -26 : 21;
    c.fillStyle = 'rgba(0,0,0,0.8)';
    c.fillRect(-bw / 2, barOffsetY, bw, 4.8);
    c.fillStyle = hpRatio > 0.45 ? '#e879f9' : '#fb923c';
    c.fillRect(-bw / 2, barOffsetY, bw * hpRatio, 4.8);
    c.strokeStyle = 'rgba(255,255,255,0.6)';
    c.lineWidth = 0.8;
    c.strokeRect(-bw / 2, barOffsetY, bw, 4.8);
  }
  c.restore();
}

/** 全 20 關卡「商用精密機甲」旗艦級魔王渲染主控函式 */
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
  const entranceBoost = bs.x > bs.targetX + 6 ? 0.45 : 0;
  const maneuverBoost = Math.abs(Math.cos(bs.t * moveSpd)) * 0.38;
  const thrustFactor = 0.92 + entranceBoost + maneuverBoost + (bs.phase - 1) * 0.14;
  const mainRecoil = Math.max(0, Math.min(1, (bs.fanCd > 0.7 ? (bs.fanCd - 0.7) * 0.9 : 0)));
  const time = state.time;

  // 1. 渲染 S10 / S20 次元傳送門
  for (const portal of bs.portals) {
    const ratio = Math.max(0, portal.life / Math.max(0.01, portal.maxLife));
    const pr = 36 * Math.min(1, ratio * 2.5);
    c.save();
    c.translate(portal.x, portal.y);
    c.globalCompositeOperation = 'lighter';
    drawGlowSprite(c, portal.color, 0, 0, pr * 1.9, ratio * 0.85);
    c.rotate(time * 4.5);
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
      Math.floor(time * 24) % 2 === 0 ? 'rgba(255,23,68,0.95)' : 'rgba(251,191,36,0.75)';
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
      const chargeR = Math.max(8, 28 + Math.sin(time * 32) * 8);
      drawGlowSprite(c, '#ef4444', bs.x - 65, bs.y + oy, chargeR, 0.92);
      drawGlowSprite(c, '#fde047', bs.x - 65, bs.y + oy, chargeR * 0.55, 0.95);
    });
    c.restore();
  } else if (bs.laserState === 'fire') {
    const lh = (isDualLaser ? 46 : 64) + Math.sin(time * 50) * 7;
    const beamLen = Math.max(0, bs.x - 55);
    laserOffsets.forEach((oy) => {
      drawNeonBeam(c, 0, bs.y + oy, beamLen, lh, '#ef4444', '#fb923c', '#ffffff');
      c.save();
      c.globalCompositeOperation = 'lighter';
      drawGlowSprite(c, '#fb923c', bs.x - 58, bs.y + oy, lh * 0.72, 0.95);
      c.restore();
    });
  }

  // 3.5 0.65 秒紅線預警貫穿雷射
  if (bs.pierceLaserState === 'warn') {
    c.save();
    const blink = Math.floor(time * 28) % 2 === 0;
    c.strokeStyle = blink ? 'rgba(255,23,68,0.96)' : 'rgba(254,202,202,0.75)';
    c.lineWidth = blink ? 3.2 : 1.8;
    c.setLineDash([12, 8]);
    c.beginPath();
    c.moveTo(bs.x - 65, bs.pierceLaserY);
    c.lineTo(0, bs.pierceLaserY);
    c.stroke();
    c.setLineDash([]);
    c.globalCompositeOperation = 'lighter';
    drawGlowSprite(c, '#ef4444', bs.x - 65, bs.pierceLaserY, 22, 0.92);
    c.restore();
  } else if (bs.pierceLaserState === 'fire') {
    const beamLen = Math.max(0, bs.x - 55);
    drawNeonBeam(c, 0, bs.pierceLaserY, beamLen, 34, '#ff1744', '#fb7185', '#ffffff');
  }

  c.save();
  c.translate(bs.x, bs.y);
  if (bs.style === 'stealth' && !bs.dying) {
    c.globalAlpha = 0.52 + 0.48 * Math.abs(Math.sin(bs.t * 2.8));
  }

  if (bs.phaseInvulnTimer > 0) {
    const invPulse = 0.65 + 0.35 * Math.sin(time * 26);
    drawAdditiveRing(c, 0, 0, Math.max(bs.w, bs.h) * 0.58 + invPulse * 6, '#ef4444', 3.2, 0.85);
  }

  const bossSprite = spriteLoader.getBossSprite(bs.stageId);
  if (bossSprite) {
    drawFlagshipThruster(c, 84, -36, 30, 9, accent, time, thrustFactor, bs.berserk);
    drawFlagshipThruster(c, 84, 36, 30, 9, accent, time, thrustFactor, bs.berserk);
    const dim = getSpriteDimensions(bossSprite);
    const maxW = bs.w * 1.18;
    const maxH = bs.h * 1.18;
    const scale = Math.min(maxW / dim.h, maxH / dim.w);
    const drawW = dim.w * scale;
    const drawH = dim.h * scale;
    c.save();
    c.rotate(Math.PI / 2);
    c.drawImage(bossSprite, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
    c.restore();
    if (flash) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      drawGlowSprite(c, '#ffffff', 0, 0, Math.max(drawW, drawH) * 0.45, 0.55);
      c.restore();
    }
  } else {
    switch (bs.style) {
      // ======================================================================
      // S1 無畏級天空母艦「暴風之眼・改」
      // ======================================================================
      case 'carrier': {
        drawFlagshipThruster(c, 92, -52, 36, 10, '#38bdf8', time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 98, 0, 46, 13, '#7dd3fc', time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 92, 52, 36, 10, '#38bdf8', time, thrustFactor, bs.berserk);

        // Layer 0: Dark mechanical endoskeleton frame + cross-trusses
        drawMechanicalChassis(
          c,
          rectPts(-96, -86, 192, 172, 20),
          [
            [
              [-76, -68],
              [76, 68],
            ],
            [
              [-76, 68],
              [76, -68],
            ],
          ],
          [
            [
              [-62, -52],
              [-62, 52],
            ],
            [
              [52, -62],
              [52, 62],
            ],
          ]
        );

        // Layer 1: Primary catamaran armored flight-deck hull
        drawArmorPlate(
          c,
          [
            [-112, -52],
            [-42, -92],
            [74, -84],
            [96, -44],
            [96, 44],
            [74, 84],
            [-42, 92],
            [-112, 52],
            [-74, 28],
            [-90, 0],
            [-74, -28],
          ],
          {
            light: '#94a3b8',
            mid: '#334155',
            dark: '#0f172a',
            border: accent,
            borderWidth: 2.6,
            flash,
            berserk: bs.berserk,
            seams: [
              [
                [-40, -86],
                [-40, 86],
              ],
              [
                [36, -80],
                [36, 80],
              ],
            ],
            rivets: [
              [-40, -84],
              [14, -80],
              [66, -76],
              [-40, 84],
              [14, 80],
              [66, 76],
            ],
          }
        );

        // Layer 2: Dual armored flight decks & catapult rail bays
        for (const dy of [-76, 54]) {
          drawArmorPlate(c, rectPts(-54, dy, 118, 22, 4), {
            light: '#334155',
            mid: '#1e293b',
            dark: '#070b14',
            border: '#38bdf8',
            borderWidth: 1.3,
            flash,
            berserk: bs.berserk,
          });
          c.strokeStyle = '#7dd3fc';
          c.lineWidth = 1.6;
          c.setLineDash([10, 7]);
          c.beginPath();
          c.moveTo(-46, dy + 11);
          c.lineTo(56, dy + 11);
          c.stroke();
          c.setLineDash([]);
        }

        // Layer 3: Raised armored central superstructure citadel
        drawArmorPlate(
          c,
          [
            [-80, -28],
            [-24, -48],
            [80, -40],
            [86, 0],
            [80, 40],
            [-24, 48],
            [-80, 28],
          ],
          {
            light: '#e2e8f0',
            mid: '#64748b',
            dark: '#1e293b',
            border: '#94a3b8',
            borderWidth: 1.8,
            flash,
            berserk: bs.berserk,
            seams: [
              [
                [-20, -44],
                [-20, 44],
              ],
              [
                [22, -40],
                [22, 40],
              ],
            ],
            rivets: [
              [-22, -40],
              [70, -34],
              [-22, 40],
              [70, 34],
            ],
          }
        );

        // Layer 4: Opening forward armored bow-cannon bay doors + dorsal bridge crown
        const baySlide = 11 + doorOpen * 16;
        drawArmorPlate(c, rectPts(-102, -baySlide - 15, 38, 15, 3), {
          light: '#f8fafc',
          mid: '#94a3b8',
          dark: '#334155',
          border: accent,
          borderWidth: 1.6,
          flash,
          berserk: bs.berserk,
          rivets: [
            [-96, -baySlide - 8],
            [-70, -baySlide - 8],
          ],
        });
        drawArmorPlate(c, rectPts(-102, baySlide, 38, 15, 3), {
          light: '#f8fafc',
          mid: '#94a3b8',
          dark: '#334155',
          border: accent,
          borderWidth: 1.6,
          flash,
          berserk: bs.berserk,
          rivets: [
            [-96, baySlide + 8],
            [-70, baySlide + 8],
          ],
        });

        // Pulsing radiator vents & plasma conduits
        drawGlowVent(c, { x: 20, y: -33, w: 38, h: 12, slats: 6, color: '#38bdf8', time, berserk: bs.berserk });
        drawGlowVent(c, { x: 20, y: 21, w: 38, h: 12, slats: 6, color: '#38bdf8', time, berserk: bs.berserk });
        drawGlowVent(c, {
          kind: 'conduit',
          pts: [
            [-64, -36],
            [-18, -43],
            [68, -36],
          ],
          color: accent,
          width: 2.3,
          time,
          berserk: bs.berserk,
        });
        drawGlowVent(c, {
          kind: 'conduit',
          pts: [
            [-64, 36],
            [-18, 43],
            [68, 36],
          ],
          color: accent,
          width: 2.3,
          time,
          berserk: bs.berserk,
        });

        // Integrated deck AA heavy turrets + rotating phased-array radar dome
        drawHeavyTurret(c, {
          x: 6,
          y: -58,
          angle: Math.PI,
          scale: 0.72,
          recoil: mainRecoil,
          light: '#cbd5e1',
          mid: '#475569',
          dark: '#0f172a',
          accent: '#38bdf8',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawHeavyTurret(c, {
          x: 6,
          y: 58,
          angle: Math.PI,
          scale: 0.72,
          recoil: mainRecoil,
          light: '#cbd5e1',
          mid: '#475569',
          dark: '#0f172a',
          accent: '#38bdf8',
          flash,
          berserk: bs.berserk,
          time,
        });

        c.save();
        c.translate(54, 0);
        c.rotate(bs.t * 2.8);
        c.strokeStyle = '#7dd3fc';
        c.lineWidth = 2.6;
        c.beginPath();
        c.arc(0, 0, 15, -1.1, 1.1);
        c.moveTo(-15, 0);
        c.lineTo(15, 0);
        c.stroke();
        c.restore();
        break;
      }

      // ======================================================================
      // S2 雙足裝甲砲台「鐵壁巨神」
      // ======================================================================
      case 'mech': {
        const armRecoilL = Math.max(0, Math.sin(bs.t * 6));
        const armRecoilR = Math.max(0, Math.sin(bs.t * 6 + Math.PI));
        const step = Math.sin(bs.t * 3.5) * 6;

        drawFlagshipThruster(c, 74, -34, 34, 10, '#fb923c', time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 74, 34, 34, 10, '#fb923c', time, thrustFactor, bs.berserk);

        // Layer 0: Heavy industrial walker endoskeleton & knee hydraulics
        drawMechanicalChassis(
          c,
          rectPts(-66, -64, 136, 128, 12),
          [
            [
              [-48, -52],
              [48, 52],
            ],
            [
              [-48, 52],
              [48, -52],
            ],
          ],
          [
            [
              [-14, 48],
              [-14, 86 + step],
            ],
            [
              [34, 48],
              [34, 86 - step],
            ],
          ]
        );

        // Layer 1: Articulated armored walker legs
        drawArmorPlate(c, rectPts(-30, 50 + step, 32, 42, 5), {
          light: '#b45309',
          mid: '#78350f',
          dark: '#1c0a02',
          border: '#fbbf24',
          borderWidth: 1.8,
          flash,
          berserk: bs.berserk,
          seams: [
            [
              [-28, 70 + step],
              [0, 70 + step],
            ],
          ],
          rivets: [
            [-24, 56 + step],
            [-4, 56 + step],
          ],
        });
        drawArmorPlate(c, rectPts(20, 50 - step, 32, 42, 5), {
          light: '#b45309',
          mid: '#78350f',
          dark: '#1c0a02',
          border: '#fbbf24',
          borderWidth: 1.8,
          flash,
          berserk: bs.berserk,
          seams: [
            [
              [22, 70 - step],
              [50, 70 - step],
            ],
          ],
          rivets: [
            [26, 56 - step],
            [46, 56 - step],
          ],
        });

        // Layer 2: Heavy fortress torso chassis armor
        drawArmorPlate(c, rectPts(-70, -62, 142, 124, 14), {
          light: '#b45309',
          mid: '#78350f',
          dark: '#291002',
          border: accent,
          borderWidth: 2.6,
          flash,
          berserk: bs.berserk,
          seams: [
            [
              [-66, 0],
              [68, 0],
            ],
            [
              [0, -58],
              [0, 58],
            ],
          ],
          rivets: [
            [-60, -52],
            [60, -52],
            [-60, 52],
            [60, 52],
          ],
        });

        // Layer 3: Layered sloped chest bastion shield plate
        drawArmorPlate(
          c,
          [
            [-54, -36],
            [-18, -48],
            [52, -44],
            [58, 0],
            [52, 44],
            [-18, 48],
            [-54, 36],
          ],
          {
            light: '#f59e0b',
            mid: '#92400e',
            dark: '#451a03',
            border: '#fde047',
            borderWidth: 1.7,
            flash,
            berserk: bs.berserk,
            seams: [
              [
                [-46, -24],
                [46, -24],
              ],
              [
                [-46, 24],
                [46, 24],
              ],
            ],
            rivets: [
              [-44, -30],
              [44, -34],
              [-44, 30],
              [44, 34],
            ],
          }
        );

        // Layer 4: Shoulder pauldrons + articulated twin heavy siege turrets
        drawArmorPlate(c, rectPts(-24, -84, 72, 28, 6), {
          light: '#fbbf24',
          mid: '#b45309',
          dark: '#451a03',
          border: '#fef08a',
          borderWidth: 1.8,
          flash,
          berserk: bs.berserk,
        });
        drawArmorPlate(c, rectPts(-24, 56, 72, 28, 6), {
          light: '#fbbf24',
          mid: '#b45309',
          dark: '#451a03',
          border: '#fef08a',
          borderWidth: 1.8,
          flash,
          berserk: bs.berserk,
        });

        drawHeavyTurret(c, {
          x: -64,
          y: -66,
          angle: Math.PI,
          scale: 1.18,
          recoil: armRecoilL,
          light: '#f59e0b',
          mid: '#78350f',
          dark: '#291002',
          accent: '#fde047',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawHeavyTurret(c, {
          x: -64,
          y: 66,
          angle: Math.PI,
          scale: 1.18,
          recoil: armRecoilR,
          light: '#f59e0b',
          mid: '#78350f',
          dark: '#291002',
          accent: '#fde047',
          flash,
          berserk: bs.berserk,
          time,
        });

        // Glowing radiator grilles & conduits
        drawGlowVent(c, { x: 16, y: -36, w: 30, h: 14, slats: 5, color: '#fb923c', time, berserk: bs.berserk });
        drawGlowVent(c, { x: 16, y: 22, w: 30, h: 14, slats: 5, color: '#fb923c', time, berserk: bs.berserk });
        drawGlowVent(c, {
          kind: 'conduit',
          pts: [
            [-42, -38],
            [0, -42],
            [44, -36],
          ],
          color: '#fbbf24',
          width: 2.4,
          time,
          berserk: bs.berserk,
        });

        // Armored crimson scanning mono-eye visor slit
        c.fillStyle = '#070b14';
        c.fillRect(-56, -24, 38, 16);
        c.strokeStyle = '#fbbf24';
        c.lineWidth = 1.4;
        c.strokeRect(-56, -24, 38, 16);
        c.save();
        c.globalCompositeOperation = 'lighter';
        const scanX = -51 + (Math.sin(bs.t * 5) * 0.5 + 0.5) * 20;
        drawGlowSprite(c, '#ef4444', scanX + 4, -16, 15, 0.92);
        c.fillStyle = '#ef4444';
        c.fillRect(scanX, -20, 8, 8);
        c.restore();
        break;
      }

      // ======================================================================
      // S3 變形隱形戰機「幻影死神」
      // ======================================================================
      case 'stealth': {
        const wingSweep = Math.sin(bs.t * 3.5) * 14;
        drawFlagshipThruster(c, 80, -32, 38, 9.5, '#e879f9', time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 80, 32, 38, 9.5, '#e879f9', time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 54, 0, 30, 7.5, '#22d3ee', time, thrustFactor, bs.berserk);

        // Layer 0: Obsidian carbon-titanium stealth endoskeleton
        drawMechanicalChassis(
          c,
          [
            [-116, 0],
            [44, -84],
            [92, -62],
            [52, 0],
            [92, 62],
            [44, 84],
          ],
          [
            [
              [-76, 0],
              [62, -52],
            ],
            [
              [-76, 0],
              [62, 52],
            ],
          ]
        );

        // Layer 1: Primary forward-swept stealth wing armor
        drawArmorPlate(
          c,
          [
            [-124, 0],
            [12, -46],
            [-22, -92 - wingSweep * 0.45],
            [44, -96],
            [98, -66],
            [50, 0],
            [98, 66],
            [44, 96],
            [-22, 92 + wingSweep * 0.45],
            [12, 46],
          ],
          {
            light: '#5b21b6',
            mid: '#1e1b4b',
            dark: '#070415',
            border: accent,
            borderWidth: 2.5,
            flash,
            berserk: bs.berserk,
            seams: [
              [
                [-100, 0],
                [56, -68],
              ],
              [
                [-100, 0],
                [56, 68],
              ],
            ],
            rivets: [
              [42, -88],
              [84, -62],
              [42, 88],
              [84, 62],
            ],
          }
        );

        // Layer 2: Faceted stealth wing strakes
        for (const dir of [-1, 1]) {
          drawArmorPlate(
            c,
            [
              [-14, dir * 32],
              [34, dir * (78 + wingSweep * 0.2)],
              [78, dir * 56],
              [40, dir * 24],
            ],
            {
              light: '#9333ea',
              mid: '#3b0764',
              dark: '#140324',
              border: '#22d3ee',
              borderWidth: 1.5,
              flash,
              berserk: bs.berserk,
            }
          );
        }

        // Layer 3: Sculpted stealth dorsal spine fuselage
        drawArmorPlate(
          c,
          [
            [-104, 0],
            [18, -36],
            [66, -24],
            [42, 0],
            [66, 24],
            [18, 36],
          ],
          {
            light: '#a855f7',
            mid: '#4c1d95',
            dark: '#1e1b4b',
            border: '#f0abfc',
            borderWidth: 1.8,
            flash,
            berserk: bs.berserk,
            seams: [
              [
                [-82, 0],
                [38, 0],
              ],
            ],
          }
        );

        // Layer 4: Nose stealth canopy shield & concealed heavy nose cannons
        drawArmorPlate(
          c,
          [
            [-92, 0],
            [-36, -16],
            [10, -12],
            [10, 12],
            [-36, 16],
          ],
          {
            light: '#e879f9',
            mid: '#6b21a8',
            dark: '#2e1065',
            border: '#22d3ee',
            borderWidth: 1.4,
            flash,
            berserk: bs.berserk,
          }
        );

        drawHeavyTurret(c, {
          x: -24,
          y: -44,
          angle: Math.PI,
          scale: 0.72,
          recoil: mainRecoil,
          light: '#c084fc',
          mid: '#4c1d95',
          dark: '#0f0724',
          accent: '#22d3ee',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawHeavyTurret(c, {
          x: -24,
          y: 44,
          angle: Math.PI,
          scale: 0.72,
          recoil: mainRecoil,
          light: '#c084fc',
          mid: '#4c1d95',
          dark: '#0f0724',
          accent: '#22d3ee',
          flash,
          berserk: bs.berserk,
          time,
        });

        drawGlowVent(c, { x: 20, y: -18, w: 26, h: 10, slats: 5, color: '#22d3ee', time, berserk: bs.berserk });
        drawGlowVent(c, { x: 20, y: 8, w: 26, h: 10, slats: 5, color: '#22d3ee', time, berserk: bs.berserk });
        drawGlowVent(c, {
          kind: 'conduit',
          pts: [
            [-98, 0],
            [48, -58],
            [82, -52],
          ],
          color: '#22d3ee',
          width: 2.5,
          time,
          berserk: bs.berserk,
        });
        drawGlowVent(c, {
          kind: 'conduit',
          pts: [
            [-98, 0],
            [48, 58],
            [82, 52],
          ],
          color: '#22d3ee',
          width: 2.5,
          time,
          berserk: bs.berserk,
        });
        break;
      }

      // ======================================================================
      // S4 機械巨型章魚「深淵海怪」
      // ======================================================================
      case 'kraken': {
        drawFlagshipThruster(c, 96, -28, 34, 9.5, '#2dd4bf', time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 96, 28, 34, 9.5, '#2dd4bf', time, thrustFactor, bs.berserk);

        // Layer 0: 6 articulated armored hydraulic tentacles + endoskeleton mount
        c.lineCap = 'round';
        for (let i = 0; i < 6; i++) {
          const baseY = -60 + i * 24;
          const w1 = Math.sin(bs.t * 4.5 + i * 1.1) * 24;
          const w2 = Math.cos(bs.t * 5.2 + i * 0.9) * 18;
          const mx = -64;
          const my = baseY + w1;
          const tx = -124;
          const ty = baseY - w2;
          c.strokeStyle = '#071c1c';
          c.lineWidth = 15;
          c.beginPath();
          c.moveTo(-12, baseY);
          c.quadraticCurveTo(mx, my, tx, ty);
          c.stroke();
          c.strokeStyle = '#0f766e';
          c.lineWidth = 8;
          c.stroke();
          c.strokeStyle = '#5eead4';
          c.lineWidth = 2.2;
          c.stroke();

          // Armored tentacle joint cuff & glowing claw tip
          drawArmorPlate(c, polyCirclePts(mx, my, 7, 7, 6), {
            light: '#5eead4',
            mid: '#0f766e',
            dark: '#042f2e',
            border: '#99f6e4',
            borderWidth: 1.2,
            flash,
            berserk: bs.berserk,
          });
          c.fillStyle = '#99f6e4';
          c.beginPath();
          c.arc(tx, ty, 4, 0, Math.PI * 2);
          c.fill();
        }

        drawMechanicalChassis(c, polyCirclePts(22, 0, 78, 72, 12), [
          [
            [-36, -42],
            [74, 42],
          ],
          [
            [-36, 42],
            [74, -42],
          ],
        ]);

        // Layer 1: Primary bathysphere outer carapace armor
        drawArmorPlate(c, polyCirclePts(22, 0, 76, 68, 12), {
          light: '#2dd4bf',
          mid: '#0f766e',
          dark: '#042f2e',
          border: accent,
          borderWidth: 2.8,
          flash,
          berserk: bs.berserk,
          seams: [
            [
              [-48, 0],
              [92, 0],
            ],
            [
              [22, -64],
              [22, 64],
            ],
          ],
          rivets: [
            [0, -54],
            [44, -54],
            [0, 54],
            [44, 54],
          ],
        });

        // Layer 2: Upper/lower hydro-stabilizer dorsal fin armor plates
        for (const dir of [-1, 1]) {
          drawArmorPlate(
            c,
            [
              [-24, dir * 32],
              [14, dir * 74],
              [78, dir * 56],
              [52, dir * 24],
            ],
            {
              light: '#5eead4',
              mid: '#115e59',
              dark: '#042f2e',
              border: '#99f6e4',
              borderWidth: 1.6,
              flash,
              berserk: bs.berserk,
            }
          );
        }

        // Layer 3: Raised armored dorsal pressure dome
        drawArmorPlate(c, polyCirclePts(32, 0, 52, 46, 10), {
          light: '#99f6e4',
          mid: '#14b8a6',
          dark: '#064e3b',
          border: '#5eead4',
          borderWidth: 1.8,
          flash,
          berserk: bs.berserk,
          rivets: [
            [8, -36],
            [56, -34],
            [8, 36],
            [56, 34],
          ],
        });

        // Layer 4: Forward armored mandible brow & twin harpoon turrets
        drawArmorPlate(
          c,
          [
            [-46, -32],
            [-14, -44],
            [12, -26],
            [12, 26],
            [-14, 44],
            [-46, 32],
          ],
          {
            light: '#5eead4',
            mid: '#0d9488',
            dark: '#042f2e',
            border: '#ccfbf1',
            borderWidth: 1.6,
            flash,
            berserk: bs.berserk,
          }
        );

        drawHeavyTurret(c, {
          x: 2,
          y: -52,
          angle: Math.PI,
          scale: 0.72,
          recoil: mainRecoil,
          light: '#5eead4',
          mid: '#0f766e',
          dark: '#042f2e',
          accent: '#fb7185',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawHeavyTurret(c, {
          x: 2,
          y: 52,
          angle: Math.PI,
          scale: 0.72,
          recoil: mainRecoil,
          light: '#5eead4',
          mid: '#0f766e',
          dark: '#042f2e',
          accent: '#fb7185',
          flash,
          berserk: bs.berserk,
          time,
        });

        drawGlowVent(c, { x: 40, y: -26, w: 28, h: 12, slats: 5, color: '#2dd4bf', time, berserk: bs.berserk });
        drawGlowVent(c, { x: 40, y: 14, w: 28, h: 12, slats: 5, color: '#2dd4bf', time, berserk: bs.berserk });

        // Twin glowing crimson deep-sea sonar optic eyes
        for (const ey of [-22, 22]) {
          c.save();
          c.globalCompositeOperation = 'lighter';
          drawGlowSprite(c, '#fb7185', -18, ey, 19, 0.88);
          c.restore();
          c.fillStyle = '#090d16';
          c.beginPath();
          c.arc(-18, ey, 12.5, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = '#fb7185';
          c.beginPath();
          c.arc(-18, ey, 10, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = '#ffffff';
          c.beginPath();
          c.arc(-21, ey - 2.5, 3.8, 0, Math.PI * 2);
          c.fill();
        }
        break;
      }

      // ======================================================================
      // S5 雙核熔爐戰車「炎獄雙子」
      // ======================================================================
      case 'twins': {
        const gap = 58;
        drawFlagshipThruster(c, 88, -gap, 38, 10.5, '#f97316', time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 88, gap, 38, 10.5, '#f97316', time, thrustFactor, bs.berserk);

        // Layer 0: Magnetic armored bridge spine linking twin chariots
        drawMechanicalChassis(
          c,
          rectPts(-16, -gap, 32, gap * 2, 4),
          [],
          [
            [
              [-8, -gap + 14],
              [-8, gap - 14],
            ],
            [
              [8, -gap + 14],
              [8, gap - 14],
            ],
          ]
        );

        // High-voltage oscillating plasma-lightning arc tether
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = '#f97316';
        c.lineWidth = 11 + Math.sin(time * 30) * 3;
        c.beginPath();
        c.moveTo(0, -gap);
        c.lineTo(Math.sin(time * 40) * 12, 0);
        c.lineTo(0, gap);
        c.stroke();
        c.strokeStyle = '#fef08a';
        c.lineWidth = 3.8;
        c.stroke();
        drawGlowSprite(c, '#f97316', 0, 0, 38, 0.85);
        c.restore();

        const finOpen = 6 + Math.abs(Math.sin(bs.t * 4)) * 8;
        [-gap, gap].forEach((oy, idx) => {
          const dir = idx === 0 ? -1 : 1;

          // Layer 1: Unfolding thermal radiator wing fins
          drawArmorPlate(c, rectPts(-18, oy + dir * (24 + finOpen * 0.5) - 5, 62, 10, 3), {
            light: '#fde047',
            mid: '#f97316',
            dark: '#7c2d12',
            border: '#fef08a',
            borderWidth: 1.4,
            flash,
            berserk: bs.berserk,
          });

          // Layer 2: Primary chariot armored hull
          drawArmorPlate(
            c,
            [
              [-98, oy],
              [-44, oy - 34],
              [76, oy - 30],
              [92, oy],
              [76, oy + 30],
              [-44, oy + 34],
            ],
            {
              light: '#b91c1c',
              mid: '#450a0a',
              dark: '#1c0505',
              border: accent,
              borderWidth: 2.5,
              flash,
              berserk: bs.berserk,
              seams: [
                [
                  [-42, oy - 30],
                  [-42, oy + 30],
                ],
                [
                  [20, oy - 28],
                  [20, oy + 28],
                ],
              ],
              rivets: [
                [-40, oy - 26],
                [66, oy - 22],
                [-40, oy + 26],
                [66, oy + 22],
              ],
            }
          );

          // Layer 3: Sloped scarlet upper shield carapace
          drawArmorPlate(c, rectPts(-48, oy - 20, 110, 40, 7), {
            light: '#ef4444',
            mid: '#7f1d1d',
            dark: '#2b0707',
            border: '#fb923c',
            borderWidth: 1.6,
            flash,
            berserk: bs.berserk,
          });

          // Layer 4: Nose heavy magma cannon + furnace grille + twin energy cores
          drawHeavyTurret(c, {
            x: -66,
            y: oy,
            angle: Math.PI,
            scale: 0.78,
            recoil: mainRecoil,
            light: '#fb923c',
            mid: '#991b1b',
            dark: '#2b0707',
            accent: '#fde047',
            flash,
            berserk: bs.berserk,
            time,
          });
          drawGlowVent(c, { x: 16, y: oy - 10, w: 36, h: 20, slats: 6, color: '#f97316', time, berserk: bs.berserk });
          drawEnergyCore(c, {
            x: -22,
            y: oy,
            radius: 12,
            color: idx === 0 ? '#ef4444' : '#f97316',
            secondaryColor: '#fde047',
            t: bs.t * (idx === 0 ? 1 : -1),
            time,
            enraged,
            berserk: bs.berserk,
          });
        });
        break;
      }

      // ======================================================================
      // S6 軌道列車砲「星環守衛」
      // ======================================================================
      case 'train': {
        // Layer 0: Twin vertical electromagnetic accelerator rails & coupling trusses
        drawMechanicalChassis(c, rectPts(-54, -88, 108, 176, 6), [
          [
            [-46, -86],
            [-46, 86],
          ],
          [
            [46, -86],
            [46, 86],
          ],
        ]);
        drawGlowVent(c, {
          kind: 'conduit',
          pts: [
            [46, -90],
            [46, 90],
          ],
          color: '#38bdf8',
          width: 3.4,
          time,
          berserk: bs.berserk,
        });
        drawGlowVent(c, {
          kind: 'conduit',
          pts: [
            [-46, -90],
            [-46, 90],
          ],
          color: '#38bdf8',
          width: 3.4,
          time,
          berserk: bs.berserk,
        });

        [-58, 0, 58].forEach((oy, idx) => {
          const bob = Math.sin(bs.t * 6 + idx * 1.6) * 4;
          drawFlagshipThruster(c, 84 + bob, oy, 32, 8.5, '#60a5fa', time, thrustFactor, bs.berserk);

          // Layer 1: Heavy armored orbital railcar lower hull
          drawArmorPlate(c, rectPts(-82 + bob, oy - 25, 168, 50, 8), {
            light: '#60a5fa',
            mid: '#1e3a8a',
            dark: '#0f172a',
            border: accent,
            borderWidth: 2.4,
            flash,
            berserk: bs.berserk,
            seams: [
              [
                [-20 + bob, oy - 23],
                [-20 + bob, oy + 23],
              ],
              [
                [38 + bob, oy - 23],
                [38 + bob, oy + 23],
              ],
            ],
            rivets: [
              [-74 + bob, oy - 19],
              [76 + bob, oy - 19],
              [-74 + bob, oy + 19],
              [76 + bob, oy + 19],
            ],
          });

          // Layer 2: Layered titanium upper turret deck
          drawArmorPlate(c, rectPts(-60 + bob, oy - 17, 126, 34, 5), {
            light: '#e2e8f0',
            mid: '#3b82f6',
            dark: '#1e3a8a',
            border: '#93c5fd',
            borderWidth: 1.5,
            flash,
            berserk: bs.berserk,
          });

          // Layer 3 & 4: Forward heavy railgun turret + cooling radiator + spinning flywheel
          drawHeavyTurret(c, {
            x: -66 + bob,
            y: oy,
            angle: Math.PI,
            scale: 0.78,
            recoil: bs.carIdx % 3 === idx ? mainRecoil : 0,
            light: '#e0f2fe',
            mid: '#3b82f6',
            dark: '#1e3a8a',
            accent: '#7dd3fc',
            flash,
            berserk: bs.berserk,
            time,
          });
          drawGlowVent(c, { x: 26 + bob, y: oy - 10, w: 30, h: 20, slats: 5, color: '#60a5fa', time, berserk: bs.berserk });

          c.save();
          c.translate(6 + bob, oy);
          c.rotate(bs.t * (idx % 2 === 0 ? 5 : -5));
          drawArmorPlate(c, gearPts(6, 15, 10), {
            light: '#bae6fd',
            mid: '#3b82f6',
            dark: '#0f172a',
            border: '#93c5fd',
            borderWidth: 1.4,
            flash,
            berserk: bs.berserk,
          });
          c.restore();
        });
        break;
      }

      // ======================================================================
      // S7 無畏級旗艦「蒼穹霸主」
      // ======================================================================
      case 'flagship': {
        drawFlagshipThruster(c, 102, -34, 44, 12, '#818cf8', time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 108, 0, 52, 14, '#a78bfa', time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 102, 34, 44, 12, '#818cf8', time, thrustFactor, bs.berserk);

        // Layer 0: Imperial star-dreadnought dark internal superstructure truss
        drawMechanicalChassis(
          c,
          [
            [-124, 0],
            [96, -88],
            [106, 0],
            [96, 88],
          ],
          [
            [
              [-84, 0],
              [84, -64],
            ],
            [
              [-84, 0],
              [84, 64],
            ],
            [
              [14, -56],
              [14, 56],
            ],
          ]
        );

        // Layer 1: Colossal wedge hull armor
        drawArmorPlate(
          c,
          [
            [-128, 0],
            [96, -92],
            [82, -34],
            [108, 0],
            [82, 34],
            [96, 92],
          ],
          {
            light: '#6366f1',
            mid: '#1e1b4b',
            dark: '#090720',
            border: accent,
            borderWidth: 2.8,
            flash,
            berserk: bs.berserk,
            seams: [
              [
                [-108, 0],
                [88, 0],
              ],
              [
                [10, -56],
                [10, 56],
              ],
              [
                [52, -72],
                [52, 72],
              ],
            ],
            rivets: [
              [84, -80],
              [22, -52],
              [84, 80],
              [22, 52],
            ],
          }
        );

        // Layer 2: Mid-tier sloped royal-indigo armor wing decks
        drawArmorPlate(
          c,
          [
            [-96, 0],
            [72, -62],
            [78, -22],
            [78, 22],
            [72, 62],
          ],
          {
            light: '#818cf8',
            mid: '#312e81',
            dark: '#1e1b4b',
            border: '#a5b4fc',
            borderWidth: 1.8,
            flash,
            berserk: bs.berserk,
          }
        );

        // Layer 3: Terraced command superstructure citadel
        drawArmorPlate(
          c,
          [
            [-64, 0],
            [56, -38],
            [68, -20],
            [68, 20],
            [56, 38],
          ],
          {
            light: '#c7d2fe',
            mid: '#4f46e5',
            dark: '#1e1b4b',
            border: '#e0e7ff',
            borderWidth: 1.6,
            flash,
            berserk: bs.berserk,
            rivets: [
              [48, -30],
              [48, 30],
              [-18, -14],
              [-18, 14],
            ],
          }
        );

        // Layer 4: Broadside heavy ion turrets + dorsal conduits & vents
        drawHeavyTurret(c, {
          x: -10,
          y: -44,
          angle: Math.PI,
          scale: 0.76,
          recoil: mainRecoil,
          light: '#c7d2fe',
          mid: '#4338ca',
          dark: '#1e1b4b',
          accent: '#38bdf8',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawHeavyTurret(c, {
          x: -10,
          y: 44,
          angle: Math.PI,
          scale: 0.76,
          recoil: mainRecoil,
          light: '#c7d2fe',
          mid: '#4338ca',
          dark: '#1e1b4b',
          accent: '#38bdf8',
          flash,
          berserk: bs.berserk,
          time,
        });

        drawGlowVent(c, { x: 18, y: -26, w: 38, h: 13, slats: 6, color: '#818cf8', time, berserk: bs.berserk });
        drawGlowVent(c, { x: 18, y: 13, w: 38, h: 13, slats: 6, color: '#818cf8', time, berserk: bs.berserk });
        drawGlowVent(c, {
          kind: 'conduit',
          pts: [
            [-106, 0],
            [74, -64],
          ],
          color: '#a78bfa',
          width: 2.6,
          time,
          berserk: bs.berserk,
        });
        drawGlowVent(c, {
          kind: 'conduit',
          pts: [
            [-106, 0],
            [74, 64],
          ],
          color: '#a78bfa',
          width: 2.6,
          time,
          berserk: bs.berserk,
        });
        break;
      }

      // ======================================================================
      // S8 母巢主宰「虛空核心・歐米茄」
      // ======================================================================
      case 'omega': {
        drawFlagshipThruster(c, 86, -32, 34, 9.5, '#4ade80', time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 86, 32, 34, 9.5, '#c084fc', time, thrustFactor, bs.berserk);

        // Counter-rotating bio-void energy rings
        for (let ring = 0; ring < 3; ring++) {
          c.save();
          c.globalCompositeOperation = 'lighter';
          c.rotate(bs.t * (ring % 2 === 0 ? 1.8 : -2.4));
          c.strokeStyle = ring === 0 ? '#4ade80' : ring === 1 ? '#c084fc' : '#f43f5e';
          c.lineWidth = 4.0;
          c.setLineDash([18, 10]);
          c.beginPath();
          c.arc(0, 0, 94 - ring * 16, 0, Math.PI * 2);
          c.stroke();
          c.restore();
        }

        // Layer 0: Dark bio-mech endoskeleton hub
        drawMechanicalChassis(c, polyCirclePts(0, 0, 56, 56, 12), [
          [
            [-44, 0],
            [44, 0],
          ],
          [
            [0, -44],
            [0, 44],
          ],
        ]);

        // Layer 1 & 2: 6 articulated 2-tier armored carapace petals
        const petalOpen = 4 + Math.sin(bs.t * 4) * 5;
        for (let i = 0; i < 6; i++) {
          c.save();
          c.rotate(((Math.PI * 2) / 6) * i + bs.t * 0.5);
          drawArmorPlate(
            c,
            [
              [30 + petalOpen, -16],
              [74 + petalOpen, 0],
              [30 + petalOpen, 16],
              [22 + petalOpen, 0],
            ],
            {
              light: '#9333ea',
              mid: '#3b0764',
              dark: '#140324',
              border: '#4ade80',
              borderWidth: 2,
              flash,
              berserk: bs.berserk,
            }
          );
          drawGlowVent(c, {
            kind: 'conduit',
            pts: [
              [34 + petalOpen, 0],
              [64 + petalOpen, 0],
            ],
            color: '#4ade80',
            width: 2.2,
            time,
            berserk: bs.berserk,
          });
          c.restore();
        }

        // Layer 3: Octagonal bio-carapace collar armor
        drawArmorPlate(c, polyCirclePts(0, 0, 50, 50, 10), {
          light: '#7e22ce',
          mid: '#3b0764',
          dark: '#140324',
          border: accent,
          borderWidth: 2.8,
          flash,
          berserk: bs.berserk,
          rivets: [
            [-36, -24],
            [36, -24],
            [-36, 24],
            [36, 24],
          ],
        });

        // Layer 4: Twin integrated bio-plasma turrets + central tracking alien optic eye
        drawHeavyTurret(c, {
          x: -28,
          y: -42,
          angle: Math.PI,
          scale: 0.68,
          recoil: mainRecoil,
          light: '#c084fc',
          mid: '#581c87',
          dark: '#140324',
          accent: '#4ade80',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawHeavyTurret(c, {
          x: -28,
          y: 42,
          angle: Math.PI,
          scale: 0.68,
          recoil: mainRecoil,
          light: '#c084fc',
          mid: '#581c87',
          dark: '#140324',
          accent: '#4ade80',
          flash,
          berserk: bs.berserk,
          time,
        });

        const lookAng = Math.atan2(state.player.y - bs.y, state.player.x - bs.x);
        const ex = Math.cos(lookAng) * 7;
        const ey = Math.sin(lookAng) * 7;
        c.fillStyle = '#070b14';
        c.beginPath();
        c.arc(0, 0, 29, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = makeDomeGrad(c, ex, ey, 24, '#ecfccb', '#bef264', '#3f6212', false, false);
        c.beginPath();
        c.arc(ex, ey, 24, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#090d16';
        c.beginPath();
        c.ellipse(ex * 1.65, ey * 1.65, 8, 13, lookAng, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#ffffff';
        c.beginPath();
        c.arc(ex - 6, ey - 6, 4.4, 0, Math.PI * 2);
        c.fill();
        break;
      }

      // ======================================================================
      // S9 極地冰龍「霜寒利維坦」
      // ======================================================================
      case 'frost_dragon': {
        const wingFlap = Math.sin(bs.t * 4.2) * 18;
        const jawOpen = 7 + doorOpen * 16 + Math.abs(Math.sin(bs.t * 3.5)) * 8;

        drawFlagshipThruster(c, 86, -22, 36, 9.5, '#7dd3fc', time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 86, 22, 36, 9.5, '#7dd3fc', time, thrustFactor, bs.berserk);

        // Layer 0: Cryo-titanium dragon spine endoskeleton
        drawMechanicalChassis(
          c,
          rectPts(-62, -34, 114, 68, 10),
          [
            [
              [-48, -24],
              [42, 24],
            ],
            [
              [-48, 24],
              [42, -24],
            ],
          ]
        );

        // Layer 1 & 2: Sweeping 2-tier crystalline mechanical dragon wings
        for (const dir of [-1, 1]) {
          drawArmorPlate(
            c,
            [
              [-24, dir * 18],
              [-12, dir * (96 + wingFlap)],
              [56, dir * (82 + wingFlap * 0.6)],
              [90, dir * (44 + wingFlap * 0.3)],
              [30, dir * 14],
            ],
            {
              light: '#e0f2fe',
              mid: '#0284c7',
              dark: '#0c4a6e',
              border: '#bae6fd',
              borderWidth: 2.3,
              flash,
              berserk: bs.berserk,
              seams: [
                [
                  [-6, dir * 24],
                  [22, dir * (84 + wingFlap * 0.7)],
                ],
                [
                  [18, dir * 20],
                  [64, dir * (64 + wingFlap * 0.45)],
                ],
              ],
            }
          );
          drawArmorPlate(
            c,
            [
              [-14, dir * 22],
              [-4, dir * (66 + wingFlap * 0.6)],
              [42, dir * (56 + wingFlap * 0.4)],
              [22, dir * 18],
            ],
            {
              light: '#ffffff',
              mid: '#7dd3fc',
              dark: '#0369a1',
              border: '#e0f2fe',
              borderWidth: 1.4,
              flash,
              berserk: bs.berserk,
            }
          );
          drawGlowVent(c, {
            kind: 'conduit',
            pts: [
              [-8, dir * 24],
              [6, dir * (78 + wingFlap * 0.8)],
              [50, dir * (66 + wingFlap * 0.5)],
            ],
            color: '#7dd3fc',
            width: 2.3,
            time,
            berserk: bs.berserk,
          });
        }

        // Articulated armored cryo-tail segments
        for (let s = 0; s < 4; s++) {
          const sx = 36 + s * 19;
          const sy = Math.sin(bs.t * 5 + s * 0.8) * (4 + s * 3);
          drawArmorPlate(
            c,
            [
              [sx - 12, sy],
              [sx, sy - 14],
              [sx + 14, sy],
              [sx, sy + 14],
            ],
            {
              light: '#ffffff',
              mid: '#7dd3fc',
              dark: '#0369a1',
              border: '#bae6fd',
              borderWidth: 1.5,
              flash,
              berserk: bs.berserk,
            }
          );
        }

        // Layer 3 & 4: Hinged cryo-dragon skull jaws + armored cranial crest + cheek cannons
        drawArmorPlate(
          c,
          [
            [-124, -jawOpen],
            [-54, -38],
            [40, -28],
            [40, -6],
            [-68, -4],
          ],
          {
            light: '#bae6fd',
            mid: '#0369a1',
            dark: '#082f49',
            border: accent,
            borderWidth: 2.4,
            flash,
            berserk: bs.berserk,
            rivets: [
              [-52, -30],
              [28, -22],
            ],
          }
        );
        drawArmorPlate(
          c,
          [
            [-124, jawOpen],
            [-54, 38],
            [40, 28],
            [40, 6],
            [-68, 4],
          ],
          {
            light: '#7dd3fc',
            mid: '#0369a1',
            dark: '#082f49',
            border: accent,
            borderWidth: 2.4,
            flash,
            berserk: bs.berserk,
            rivets: [
              [-52, 30],
              [28, 22],
            ],
          }
        );
        drawHeavyTurret(c, {
          x: -24,
          y: -36,
          angle: Math.PI,
          scale: 0.68,
          recoil: mainRecoil,
          light: '#e0f2fe',
          mid: '#0284c7',
          dark: '#082f49',
          accent: '#7dd3fc',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawHeavyTurret(c, {
          x: -24,
          y: 36,
          angle: Math.PI,
          scale: 0.68,
          recoil: mainRecoil,
          light: '#e0f2fe',
          mid: '#0284c7',
          dark: '#082f49',
          accent: '#7dd3fc',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawGlowVent(c, { x: -16, y: -14, w: 34, h: 28, slats: 6, color: '#38bdf8', time, berserk: bs.berserk });
        break;
      }

      // ======================================================================
      // S10 次元撕裂者「虛空幻影・賽特」
      // ======================================================================
      case 'dimension': {
        drawFlagshipThruster(c, 88, -34, 36, 9.5, '#e879f9', time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 88, 34, 36, 9.5, '#38bdf8', time, thrustFactor, bs.berserk);

        // Layer 0: Dark dimensional inner gyroscope frame
        drawMechanicalChassis(c, polyCirclePts(0, 0, 74, 74, 8));

        // Layer 1, 2 & 3: Counter-rotating 3-tier faceted hyper-dimensional armor octahedra
        for (let k = 0; k < 3; k++) {
          c.save();
          c.rotate(bs.t * (k === 0 ? 1.2 : k === 1 ? -2.0 : 2.8));
          const r = k === 0 ? 96 : k === 1 ? 68 : 44;
          drawArmorPlate(
            c,
            [
              [0, -r],
              [r, 0],
              [0, r],
              [-r, 0],
            ],
            {
              light: k === 0 ? '#a21caf' : k === 1 ? '#e879f9' : '#38bdf8',
              mid: k === 0 ? '#4a044e' : k === 1 ? '#701a75' : '#0369a1',
              dark: '#14021c',
              border: k === 1 ? '#38bdf8' : '#f0abfc',
              borderWidth: 2.5 - k * 0.3,
              flash,
              berserk: bs.berserk,
              seams: [
                [
                  [-r * 0.7, 0],
                  [r * 0.7, 0],
                ],
                [
                  [0, -r * 0.7],
                  [0, r * 0.7],
                ],
              ],
              rivets: [
                [0, -r * 0.78],
                [r * 0.78, 0],
                [0, r * 0.78],
                [-r * 0.78, 0],
              ],
            }
          );
          c.restore();
        }

        // Layer 4: Twin phase-cannon turrets + 6 orbiting tethered rift-shard funnels
        drawHeavyTurret(c, {
          x: -52,
          y: -38,
          angle: Math.PI,
          scale: 0.72,
          recoil: mainRecoil,
          light: '#f0abfc',
          mid: '#701a75',
          dark: '#180222',
          accent: '#38bdf8',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawHeavyTurret(c, {
          x: -52,
          y: 38,
          angle: Math.PI,
          scale: 0.72,
          recoil: mainRecoil,
          light: '#f0abfc',
          mid: '#701a75',
          dark: '#180222',
          accent: '#38bdf8',
          flash,
          berserk: bs.berserk,
          time,
        });

        drawGlowVent(c, { x: 24, y: -22, w: 28, h: 10, slats: 5, color: '#e879f9', time, berserk: bs.berserk });
        drawGlowVent(c, { x: 24, y: 12, w: 28, h: 10, slats: 5, color: '#38bdf8', time, berserk: bs.berserk });

        for (let i = 0; i < 6; i++) {
          const a = bs.t * 2.4 + ((Math.PI * 2) / 6) * i;
          const rx = Math.cos(a) * 108;
          const ry = Math.sin(a) * 80;
          drawGlowVent(c, {
            kind: 'conduit',
            pts: [
              [rx * 0.55, ry * 0.55],
              [rx, ry],
            ],
            color: i % 2 === 0 ? '#e879f9' : '#38bdf8',
            width: 1.8,
            time,
            berserk: bs.berserk,
          });
          drawArmorPlate(
            c,
            [
              [rx - 12, ry],
              [rx, ry - 8],
              [rx + 12, ry],
              [rx, ry + 8],
            ],
            {
              light: '#f5d0fe',
              mid: '#a21caf',
              dark: '#3b0764',
              border: '#ffffff',
              borderWidth: 1.3,
              flash,
              berserk: bs.berserk,
            }
          );
        }
        break;
      }

      // ======================================================================
      // S11 太陽神機「赫利俄斯・核心」
      // ======================================================================
      case 'solar_god': {
        const sailOpen = Math.sin(bs.t * 3) * 10;
        drawFlagshipThruster(c, 96, -30, 40, 10.5, '#fbbf24', time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 96, 30, 40, 10.5, '#f97316', time, thrustFactor, bs.berserk);

        // Layer 0: Obsidian-brass solar turbine inner chassis
        drawMechanicalChassis(c, polyCirclePts(0, 0, 68, 68, 10));

        // Layer 1: Unfolding golden solar-collector wing sails
        for (const dir of [-1, 1]) {
          drawArmorPlate(
            c,
            [
              [8, dir * 24],
              [92, dir * (92 + sailOpen)],
              [110, dir * (48 + sailOpen)],
              [36, dir * 16],
            ],
            {
              light: '#fef08a',
              mid: '#d97706',
              dark: '#451a03',
              border: '#fde047',
              borderWidth: 2.2,
              flash,
              berserk: bs.berserk,
              seams: [
                [
                  [24, dir * 26],
                  [94, dir * (68 + sailOpen)],
                ],
              ],
            }
          );
          drawGlowVent(c, {
            kind: 'conduit',
            pts: [
              [20, dir * 24],
              [96, dir * (66 + sailOpen)],
            ],
            color: '#fde047',
            width: 2.3,
            time,
            berserk: bs.berserk,
          });
        }

        // Layer 2: Rotating 10-point sculpted golden solar corona wreath
        c.save();
        c.rotate(bs.t * 1.1);
        drawArmorPlate(c, gearPts(10, 102, 66), {
          light: '#fde047',
          mid: '#b45309',
          dark: '#451a03',
          border: '#fef08a',
          borderWidth: 2.4,
          flash,
          berserk: bs.berserk,
        });
        c.restore();

        // Layer 3: Inner octagonal burnished-gold furnace ring
        drawArmorPlate(c, polyCirclePts(0, 0, 56, 56, 12), {
          light: '#fbbf24',
          mid: '#92400e',
          dark: '#291002',
          border: '#fde047',
          borderWidth: 2.2,
          flash,
          berserk: bs.berserk,
          rivets: [
            [-40, -24],
            [40, -24],
            [-40, 24],
            [40, 24],
          ],
        });

        // Layer 4: Twin coronal heavy plasma turrets + thermal radiator grilles
        drawHeavyTurret(c, {
          x: -44,
          y: -36,
          angle: Math.PI,
          scale: 0.74,
          recoil: mainRecoil,
          light: '#fef08a',
          mid: '#d97706',
          dark: '#451a03',
          accent: '#f97316',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawHeavyTurret(c, {
          x: -44,
          y: 36,
          angle: Math.PI,
          scale: 0.74,
          recoil: mainRecoil,
          light: '#fef08a',
          mid: '#d97706',
          dark: '#451a03',
          accent: '#f97316',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawGlowVent(c, { x: 18, y: -22, w: 28, h: 12, slats: 5, color: '#fbbf24', time, berserk: bs.berserk });
        drawGlowVent(c, { x: 18, y: 10, w: 28, h: 12, slats: 5, color: '#f97316', time, berserk: bs.berserk });

        c.save();
        c.globalCompositeOperation = 'lighter';
        c.rotate(-bs.t * 2.2);
        c.strokeStyle = '#fb923c';
        c.lineWidth = 4;
        c.setLineDash([14, 8]);
        c.beginPath();
        c.arc(0, 0, 63, 0, Math.PI * 2);
        c.stroke();
        c.restore();
        break;
      }

      // ======================================================================
      // S12 神殿審判機「阿爾法・零」
      // ======================================================================
      case 'god_omega': {
        drawFlagshipThruster(c, 76, -24, 36, 9.5, '#fbbf24', time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 76, 24, 36, 9.5, '#fbbf24', time, thrustFactor, bs.berserk);

        // Radiant cathedral golden halo ring
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.rotate(bs.t * 1.5);
        c.strokeStyle = '#fbbf24';
        c.lineWidth = 4.5;
        c.setLineDash([24, 10]);
        c.beginPath();
        c.arc(10, 0, 92, 0, Math.PI * 2);
        c.stroke();
        c.restore();

        // Layer 0: Dark obsidian cathedral endoskeleton
        drawMechanicalChassis(c, rectPts(-54, -42, 118, 84, 10));

        // Layer 1: Six gilded obsidian cathedral wing-blades
        for (const dir of [-1, 1]) {
          for (let w = 0; w < 3; w++) {
            const spread = Math.sin(bs.t * 3 + w) * 6;
            drawArmorPlate(
              c,
              [
                [-24 + w * 22, dir * 18],
                [26 + w * 24, dir * (100 - w * 14 + spread)],
                [88 + w * 10, dir * (78 - w * 14 + spread)],
                [22 + w * 12, dir * 16],
              ],
              {
                light: w === 0 ? '#71717a' : '#52525b',
                mid: w === 0 ? '#27272a' : '#18181b',
                dark: '#09090b',
                border: '#fbbf24',
                borderWidth: 2.1,
                flash,
                berserk: bs.berserk,
              }
            );
          }
        }

        // Layer 2: Central Judgment Ark armored obsidian hull
        drawArmorPlate(
          c,
          [
            [-120, 0],
            [-26, -46],
            [70, -38],
            [76, 0],
            [70, 38],
            [-26, 46],
          ],
          {
            light: '#71717a',
            mid: '#27272a',
            dark: '#09090b',
            border: '#fbbf24',
            borderWidth: 2.8,
            flash,
            berserk: bs.berserk,
            seams: [
              [
                [-24, -42],
                [-24, 42],
              ],
              [
                [30, -36],
                [30, 36],
              ],
            ],
            rivets: [
              [-22, -36],
              [58, -30],
              [-22, 36],
              [58, 30],
            ],
          }
        );

        // Layer 3: Sculpted golden-filigree inner sanctum plate
        drawArmorPlate(
          c,
          [
            [-86, 0],
            [-20, -28],
            [50, -24],
            [50, 24],
            [-20, 28],
          ],
          {
            light: '#fef08a',
            mid: '#b45309',
            dark: '#451a03',
            border: '#fde047',
            borderWidth: 1.6,
            flash,
            berserk: bs.berserk,
          }
        );

        // Layer 4: Twin Judgment heavy cannons + golden glow vents & runic conduits
        drawHeavyTurret(c, {
          x: -44,
          y: -36,
          angle: Math.PI,
          scale: 0.72,
          recoil: mainRecoil,
          light: '#fef08a',
          mid: '#b45309',
          dark: '#27272a',
          accent: '#ef4444',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawHeavyTurret(c, {
          x: -44,
          y: 36,
          angle: Math.PI,
          scale: 0.72,
          recoil: mainRecoil,
          light: '#fef08a',
          mid: '#b45309',
          dark: '#27272a',
          accent: '#ef4444',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawGlowVent(c, { x: 14, y: -22, w: 34, h: 12, slats: 6, color: '#fbbf24', time, berserk: bs.berserk });
        drawGlowVent(c, { x: 14, y: 10, w: 34, h: 12, slats: 6, color: '#fbbf24', time, berserk: bs.berserk });
        drawGlowVent(c, {
          kind: 'conduit',
          pts: [
            [-96, 0],
            [-24, -30],
            [56, -26],
          ],
          color: '#fbbf24',
          width: 2.3,
          time,
          berserk: bs.berserk,
        });
        drawGlowVent(c, {
          kind: 'conduit',
          pts: [
            [-96, 0],
            [-24, 30],
            [56, 26],
          ],
          color: '#fbbf24',
          width: 2.3,
          time,
          berserk: bs.berserk,
        });
        break;
      }

      // ======================================================================
      // S13 廢鐵巨獸「鋼鐵吞噬者」
      // ======================================================================
      case 'scrap_titan': {
        const bite = Math.sin(bs.t * 6.5) * 16;
        drawFlagshipThruster(c, 82, -44, 34, 10, '#f59e0b', time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 82, 44, 34, 10, '#f59e0b', time, thrustFactor, bs.berserk);

        // Layer 0: Dark industrial girder frame + meshing salvage gears
        drawMechanicalChassis(c, rectPts(-80, -70, 158, 140, 8), [
          [
            [-68, -60],
            [68, 60],
          ],
          [
            [-68, 60],
            [68, -60],
          ],
        ]);
        for (const [gy, dir] of [
          [-44, 3.5],
          [44, -3.5],
        ]) {
          c.save();
          c.translate(60, gy);
          c.rotate(bs.t * dir);
          drawArmorPlate(c, gearPts(8, 32, 22), {
            light: '#a8a29e',
            mid: '#57534e',
            dark: '#1c1917',
            border: '#f59e0b',
            borderWidth: 2,
            flash,
            berserk: bs.berserk,
          });
          c.restore();
        }

        // Layer 1: Main bolted slag-steel crusher hull
        drawArmorPlate(c, rectPts(-78, -68, 154, 136, 10), {
          light: '#78716c',
          mid: '#44403c',
          dark: '#1c1917',
          border: '#f59e0b',
          borderWidth: 2.8,
          flash,
          berserk: bs.berserk,
          seams: [
            [
              [-74, 0],
              [72, 0],
            ],
            [
              [-14, -64],
              [-14, 64],
            ],
          ],
          rivets: [
            [-68, -58],
            [64, -58],
            [-68, 58],
            [64, 58],
          ],
        });

        // Layer 2: Riveted salvage patch armor + hazard warning strip
        drawArmorPlate(c, rectPts(-52, -48, 100, 96, 6), {
          light: '#a8a29e',
          mid: '#57534e',
          dark: '#292524',
          border: '#d97706',
          borderWidth: 1.8,
          flash,
          berserk: bs.berserk,
          rivets: [
            [-46, -42],
            [40, -42],
            [-46, 42],
            [40, 42],
          ],
        });

        // Layer 3: Articulated hydraulic giant clamping jaws
        drawArmorPlate(
          c,
          [
            [-68, -66],
            [-136, -48 + bite * 0.5],
            [-118, -18 + bite],
            [-68, -32],
          ],
          {
            light: '#fbbf24',
            mid: '#d97706',
            dark: '#78350f',
            border: '#fef08a',
            borderWidth: 2.2,
            flash,
            berserk: bs.berserk,
            rivets: [
              [-78, -56],
              [-112, -40 + bite * 0.45],
            ],
          }
        );
        drawArmorPlate(
          c,
          [
            [-68, 66],
            [-136, 48 - bite * 0.5],
            [-118, 18 - bite],
            [-68, 32],
          ],
          {
            light: '#fbbf24',
            mid: '#d97706',
            dark: '#78350f',
            border: '#fef08a',
            borderWidth: 2.2,
            flash,
            berserk: bs.berserk,
            rivets: [
              [-78, 56],
              [-112, 40 - bite * 0.45],
            ],
          }
        );

        // Layer 4: Twin heavy salvage cannons + glowing furnace exhaust vents
        drawHeavyTurret(c, {
          x: -24,
          y: -52,
          angle: Math.PI,
          scale: 0.74,
          recoil: mainRecoil,
          light: '#d6d3d1',
          mid: '#57534e',
          dark: '#1c1917',
          accent: '#f59e0b',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawHeavyTurret(c, {
          x: -24,
          y: 52,
          angle: Math.PI,
          scale: 0.74,
          recoil: mainRecoil,
          light: '#d6d3d1',
          mid: '#57534e',
          dark: '#1c1917',
          accent: '#f59e0b',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawGlowVent(c, { x: 10, y: -38, w: 32, h: 22, slats: 6, color: '#f97316', time, berserk: bs.berserk });
        drawGlowVent(c, { x: 10, y: 16, w: 32, h: 22, slats: 6, color: '#f97316', time, berserk: bs.berserk });
        break;
      }

      // ======================================================================
      // S14 中樞智腦「量子主宰・ZERO」
      // ======================================================================
      case 'quantum_core': {
        drawFlagshipThruster(c, 84, -32, 34, 9, '#34d399', time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 84, 32, 34, 9, '#34d399', time, thrustFactor, bs.berserk);

        // Layer 0: Cybernetic mainframe endoskeleton
        drawMechanicalChassis(c, rectPts(-76, -76, 152, 152, 12));

        // Layer 1, 2 & 3: 3 concentric counter-rotating beveled quantum cube shells
        for (let k = 0; k < 3; k++) {
          c.save();
          c.rotate(bs.t * (k % 2 === 0 ? 1.3 + k * 0.35 : -1.8));
          const sz = 76 - k * 16;
          drawArmorPlate(c, rectPts(-sz, -sz, sz * 2, sz * 2, 7 - k), {
            light: k === 2 ? '#34d399' : '#059669',
            mid: k === 0 ? '#022c22' : '#064e3b',
            dark: '#021712',
            border: k === 1 ? '#fef08a' : '#34d399',
            borderWidth: 2.4,
            flash,
            berserk: bs.berserk,
            seams: [
              [
                [-sz + 6, 0],
                [sz - 6, 0],
              ],
              [
                [0, -sz + 6],
                [0, sz - 6],
              ],
            ],
            rivets: [
              [-sz + 10, -sz + 10],
              [sz - 10, -sz + 10],
              [-sz + 10, sz - 10],
              [sz - 10, sz - 10],
            ],
          });
          c.restore();
        }

        // Layer 4: Twin matrix defense turrets + server vents + 4 orbiting armored data nodes
        drawHeavyTurret(c, {
          x: -54,
          y: -36,
          angle: Math.PI,
          scale: 0.7,
          recoil: mainRecoil,
          light: '#6ee7b7',
          mid: '#065f46',
          dark: '#022c22',
          accent: '#fef08a',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawHeavyTurret(c, {
          x: -54,
          y: 36,
          angle: Math.PI,
          scale: 0.7,
          recoil: mainRecoil,
          light: '#6ee7b7',
          mid: '#065f46',
          dark: '#022c22',
          accent: '#fef08a',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawGlowVent(c, { x: 24, y: -22, w: 28, h: 12, slats: 5, color: '#34d399', time, berserk: bs.berserk });
        drawGlowVent(c, { x: 24, y: 10, w: 28, h: 12, slats: 5, color: '#34d399', time, berserk: bs.berserk });

        for (let i = 0; i < 4; i++) {
          const a = bs.t * 2.2 + (Math.PI / 2) * i;
          const nx = Math.cos(a) * 100;
          const ny = Math.sin(a) * 82;
          drawGlowVent(c, {
            kind: 'conduit',
            pts: [
              [nx * 0.48, ny * 0.48],
              [nx, ny],
            ],
            color: '#34d399',
            width: 2.2,
            time,
            berserk: bs.berserk,
          });
          drawArmorPlate(c, rectPts(nx - 11, ny - 11, 22, 22, 4), {
            light: '#a7f3d0',
            mid: '#059669',
            dark: '#022c22',
            border: '#fef08a',
            borderWidth: 1.5,
            flash,
            berserk: bs.berserk,
          });
        }
        break;
      }

      // ======================================================================
      // S15 生化巨龍「劇毒九頭蛇」
      // ======================================================================
      case 'hydra_mech': {
        drawFlagshipThruster(c, 96, -28, 36, 9.5, '#a3e635', time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 96, 28, 36, 9.5, '#a3e635', time, thrustFactor, bs.berserk);

        // Layer 0: Dark armored bio-dragon thoracic endoskeleton
        drawMechanicalChassis(c, polyCirclePts(34, 0, 62, 80, 12));

        // 3 articulated serpentine hydraulic necks & mechanical viper heads
        const heads = [-54, 0, 54];
        heads.forEach((oy, i) => {
          const sway = Math.sin(bs.t * 4.5 + i * 1.6) * 20;
          const hx = -112 + Math.cos(bs.t * 3.5 + i) * 10;
          const hy = oy + sway * 0.6;
          c.strokeStyle = '#142404';
          c.lineWidth = 19;
          c.lineCap = 'round';
          c.beginPath();
          c.moveTo(22, oy * 0.65);
          c.quadraticCurveTo(-46, oy + sway, hx, hy);
          c.stroke();
          c.strokeStyle = '#4d7c0f';
          c.lineWidth = 10;
          c.stroke();
          c.strokeStyle = '#bef264';
          c.lineWidth = 2.4;
          c.stroke();

          // Armored articulated viper head with glowing crimson sensor eyes
          c.save();
          c.translate(hx, hy);
          drawArmorPlate(
            c,
            [
              [-26, -5],
              [4, -17],
              [17, 0],
              [4, 17],
              [-26, 5],
              [-10, 0],
            ],
            {
              light: '#84cc16',
              mid: '#365314',
              dark: '#1a2e05',
              border: '#bef264',
              borderWidth: 2,
              flash,
              berserk: bs.berserk,
              rivets: [
                [2, -10],
                [2, 10],
              ],
            }
          );
          c.fillStyle = '#f43f5e';
          c.beginPath();
          c.arc(-4, -5.5, 3.6, 0, Math.PI * 2);
          c.fill();
          c.restore();
        });

        // Layer 1, 2 & 3: Layered bio-mech scaled thorax carapace + shoulder plates
        drawArmorPlate(c, polyCirclePts(34, 0, 62, 80, 12), {
          light: '#65a30d',
          mid: '#365314',
          dark: '#111f03',
          border: '#a3e635',
          borderWidth: 2.8,
          flash,
          berserk: bs.berserk,
          seams: [
            [
              [-22, 0],
              [88, 0],
            ],
            [
              [34, -72],
              [34, 72],
            ],
          ],
          rivets: [
            [12, -56],
            [58, -54],
            [12, 56],
            [58, 54],
          ],
        });
        drawArmorPlate(c, polyCirclePts(36, 0, 44, 56, 8), {
          light: '#a3e635',
          mid: '#4d7c0f',
          dark: '#1a2e05',
          border: '#d9f99d',
          borderWidth: 1.7,
          flash,
          berserk: bs.berserk,
        });

        // Layer 4: Twin toxic venom turrets + pulsing acid cooling vents
        drawHeavyTurret(c, {
          x: 6,
          y: -52,
          angle: Math.PI,
          scale: 0.72,
          recoil: mainRecoil,
          light: '#bef264',
          mid: '#4d7c0f',
          dark: '#1a2e05',
          accent: '#f43f5e',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawHeavyTurret(c, {
          x: 6,
          y: 52,
          angle: Math.PI,
          scale: 0.72,
          recoil: mainRecoil,
          light: '#bef264',
          mid: '#4d7c0f',
          dark: '#1a2e05',
          accent: '#f43f5e',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawGlowVent(c, { x: 26, y: -30, w: 32, h: 14, slats: 5, color: '#a3e635', time, berserk: bs.berserk });
        drawGlowVent(c, { x: 26, y: 16, w: 32, h: 14, slats: 5, color: '#a3e635', time, berserk: bs.berserk });
        break;
      }

      // ======================================================================
      // S16 視界吞噬者「暗星・克羅諾斯」
      // ======================================================================
      case 'blackhole_lord': {
        drawFlagshipThruster(c, 90, -38, 34, 9.5, '#c084fc', time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 90, 38, 34, 9.5, '#fb923c', time, thrustFactor, bs.berserk);

        // Relativistic dual-spectrum additive accretion disks
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = '#fb923c';
        c.lineWidth = 7.5;
        c.beginPath();
        c.ellipse(0, 0, 124, 33, bs.t * 0.9, 0, Math.PI * 2);
        c.stroke();
        c.strokeStyle = '#c084fc';
        c.lineWidth = 5.8;
        c.beginPath();
        c.ellipse(0, 0, 118, 30, -bs.t * 0.9, 0, Math.PI * 2);
        c.stroke();
        drawGlowSprite(c, '#a855f7', 0, 0, 92, 0.78);
        c.restore();

        // Layer 0: Dark singularity containment chassis ring
        drawMechanicalChassis(c, polyCirclePts(0, 0, 68, 68, 12));

        // Layer 1 & 2: 4 armored containment collar quadrants
        for (let q = 0; q < 4; q++) {
          c.save();
          c.rotate((Math.PI / 2) * q + Math.PI / 4);
          drawArmorPlate(
            c,
            [
              [46, -24],
              [70, -16],
              [70, 16],
              [46, 24],
            ],
            {
              light: '#6366f1',
              mid: '#1e1b4b',
              dark: '#020617',
              border: '#c084fc',
              borderWidth: 2,
              flash,
              berserk: bs.berserk,
              rivets: [
                [58, -14],
                [58, 14],
              ],
            }
          );
          drawGlowVent(c, { x: 50, y: -7, w: 14, h: 14, slats: 3, color: q % 2 === 0 ? '#c084fc' : '#fb923c', time, berserk: bs.berserk });
          c.restore();
        }

        // Layer 3: 4 orbiting armored gravity-stabilizer pylons
        for (let i = 0; i < 4; i++) {
          const a = bs.t * 1.4 + (Math.PI / 2) * i;
          const px = Math.cos(a) * 92;
          const py = Math.sin(a) * 92;
          c.save();
          c.translate(px, py);
          c.rotate(a);
          drawArmorPlate(c, rectPts(-12, -20, 24, 40, 4), {
            light: '#818cf8',
            mid: '#1e1b4b',
            dark: '#020617',
            border: '#f0abfc',
            borderWidth: 2,
            flash,
            berserk: bs.berserk,
            rivets: [
              [0, -13],
              [0, 13],
            ],
          });
          c.restore();
        }

        // Layer 4: Twin gravity-lance turrets + abyssal event-horizon sphere
        drawHeavyTurret(c, {
          x: -54,
          y: -36,
          angle: Math.PI,
          scale: 0.72,
          recoil: mainRecoil,
          light: '#a5b4fc',
          mid: '#312e81',
          dark: '#020617',
          accent: '#fb923c',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawHeavyTurret(c, {
          x: -54,
          y: 36,
          angle: Math.PI,
          scale: 0.72,
          recoil: mainRecoil,
          light: '#a5b4fc',
          mid: '#312e81',
          dark: '#020617',
          accent: '#c084fc',
          flash,
          berserk: bs.berserk,
          time,
        });

        c.fillStyle = '#000000';
        c.strokeStyle = '#f0abfc';
        c.lineWidth = 3.5;
        c.beginPath();
        c.arc(0, 0, 48, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        break;
      }

      // ======================================================================
      // S17 紅蓮戰神「緋紅女武神」
      // ======================================================================
      case 'valkyrie_boss': {
        const slashSwing = Math.sin(bs.t * 5.2) * 0.35;
        drawFlagshipThruster(c, 60, -22, 36, 9.5, '#fb7185', time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 60, 22, 36, 9.5, '#fb7185', time, thrustFactor, bs.berserk);

        // Layer 0: Articulated ace battle-valkyrie dark aero-endoskeleton
        drawMechanicalChassis(c, rectPts(-54, -40, 106, 80, 12));

        // Twin glowing crimson plasma saber arms + armored gauntlets
        for (const dir of [-1, 1]) {
          c.save();
          c.translate(-42, dir * 46);
          c.rotate(dir * (0.35 + slashSwing));
          drawArmorPlate(c, rectPts(-10, -8, 22, 16, 4), {
            light: '#fda4af',
            mid: '#be123c',
            dark: '#4c0519',
            border: '#fde047',
            borderWidth: 1.6,
            flash,
            berserk: bs.berserk,
          });
          c.globalCompositeOperation = 'lighter';
          drawGlowSprite(c, '#fb7185', -44, 0, 28, 0.76);
          c.fillStyle = '#fb7185';
          c.beginPath();
          c.moveTo(-4, -6.5);
          c.lineTo(-88, 0);
          c.lineTo(-4, 6.5);
          c.closePath();
          c.fill();
          c.fillStyle = '#ffffff';
          c.fillRect(-70, -2.2, 66, 4.4);
          c.restore();
        }

        // Layer 1: 6 sweeping scarlet-titanium mechanical feathers
        for (const dir of [-1, 1]) {
          for (let f = 0; f < 3; f++) {
            const flutter = Math.sin(bs.t * 4.5 + f) * 8;
            drawArmorPlate(
              c,
              [
                [-18 + f * 18, dir * 16],
                [14 + f * 24, dir * (102 - f * 14 + flutter)],
                [98 - f * 6, dir * (78 - f * 16 + flutter)],
                [36, dir * 14],
              ],
              {
                light: '#fb7185',
                mid: f === 0 ? '#9f1239' : '#4c0519',
                dark: '#27020c',
                border: '#fda4af',
                borderWidth: 2,
                flash,
                berserk: bs.berserk,
              }
            );
          }
        }

        // Layer 2 & 3: Sculpted scarlet torso + gilded breastplate armor
        drawArmorPlate(
          c,
          [
            [-112, 0],
            [-22, -42],
            [58, -32],
            [44, 0],
            [58, 32],
            [-22, 42],
          ],
          {
            light: '#f43f5e',
            mid: '#881337',
            dark: '#3b0415',
            border: '#fde047',
            borderWidth: 2.5,
            flash,
            berserk: bs.berserk,
            seams: [
              [
                [-86, 0],
                [40, 0],
              ],
            ],
            rivets: [
              [-20, -34],
              [48, -24],
              [-20, 34],
              [48, 24],
            ],
          }
        );
        drawArmorPlate(
          c,
          [
            [-78, 0],
            [-16, -24],
            [34, -18],
            [34, 18],
            [-16, 24],
          ],
          {
            light: '#fef08a',
            mid: '#e11d48',
            dark: '#4c0519',
            border: '#fde047',
            borderWidth: 1.6,
            flash,
            berserk: bs.berserk,
          }
        );

        // Layer 4: Twin shoulder rail-cannons + golden conduits & vents
        drawHeavyTurret(c, {
          x: 8,
          y: -44,
          angle: Math.PI,
          scale: 0.7,
          recoil: mainRecoil,
          light: '#fda4af',
          mid: '#9f1239',
          dark: '#3b0415',
          accent: '#fde047',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawHeavyTurret(c, {
          x: 8,
          y: 44,
          angle: Math.PI,
          scale: 0.7,
          recoil: mainRecoil,
          light: '#fda4af',
          mid: '#9f1239',
          dark: '#3b0415',
          accent: '#fde047',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawGlowVent(c, { x: 14, y: -16, w: 26, h: 10, slats: 5, color: '#fb7185', time, berserk: bs.berserk });
        drawGlowVent(c, { x: 14, y: 6, w: 26, h: 10, slats: 5, color: '#fb7185', time, berserk: bs.berserk });
        drawGlowVent(c, {
          kind: 'conduit',
          pts: [
            [-90, 0],
            [-18, -26],
            [38, -20],
          ],
          color: '#fde047',
          width: 2.2,
          time,
          berserk: bs.berserk,
        });
        drawGlowVent(c, {
          kind: 'conduit',
          pts: [
            [-90, 0],
            [-18, 26],
            [38, 20],
          ],
          color: '#fde047',
          width: 2.2,
          time,
          berserk: bs.berserk,
        });
        break;
      }

      // ======================================================================
      // S18 時光守衛「永恆鐘擺・泰坦」
      // ======================================================================
      case 'clock_titan': {
        drawFlagshipThruster(c, 94, -32, 36, 9.5, '#fcd34d', time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 94, 32, 36, 9.5, '#fcd34d', time, thrustFactor, bs.berserk);

        // Swinging gilded armored pendulum blade
        const pendAngle = Math.sin(bs.t * 2.8) * 0.65;
        c.save();
        c.rotate(pendAngle);
        c.strokeStyle = '#fcd34d';
        c.lineWidth = 6;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(0, 112);
        c.stroke();
        drawArmorPlate(c, polyCirclePts(0, 112, 21, 21, 8), {
          light: '#fef08a',
          mid: '#f59e0b',
          dark: '#78350f',
          border: '#ffffff',
          borderWidth: 2,
          flash,
          berserk: bs.berserk,
        });
        c.restore();

        // Layer 0: Dark clockwork inner gear housing
        drawMechanicalChassis(c, polyCirclePts(0, 0, 82, 82, 12));

        // Meshing corner brass gears
        for (const [gx, gy, dir] of [
          [66, -54, -2.6],
          [66, 54, -2.6],
        ]) {
          c.save();
          c.translate(gx, gy);
          c.rotate(bs.t * dir);
          drawArmorPlate(c, gearPts(8, 34, 24), {
            light: '#fbbf24',
            mid: '#92400e',
            dark: '#451a03',
            border: '#fcd34d',
            borderWidth: 2,
            flash,
            berserk: bs.berserk,
          });
          c.restore();
        }

        // Layer 1: Giant central brass clock-gear wheel
        c.save();
        c.rotate(bs.t * 1.1);
        drawArmorPlate(c, gearPts(12, 98, 76), {
          light: '#f59e0b',
          mid: '#78350f',
          dark: '#291002',
          border: '#fcd34d',
          borderWidth: 2.8,
          flash,
          berserk: bs.berserk,
        });
        c.restore();

        // Layer 2 & 3: Beveled chronometer bezel ring + recessed dial
        drawArmorPlate(c, polyCirclePts(0, 0, 68, 68, 12), {
          light: '#fde047',
          mid: '#92400e',
          dark: '#451a03',
          border: '#fef08a',
          borderWidth: 2,
          flash,
          berserk: bs.berserk,
          rivets: [
            [-54, 0],
            [54, 0],
            [0, -54],
            [0, 54],
          ],
        });
        drawArmorPlate(c, polyCirclePts(0, 0, 52, 52, 12), {
          light: '#44403c',
          mid: '#1c1917',
          dark: '#09090b',
          border: '#fde047',
          borderWidth: 2,
          flash: false,
          berserk: bs.berserk,
        });

        // Layer 4: Twin chronometer heavy turrets + glowing clock hands & vents
        drawHeavyTurret(c, {
          x: -54,
          y: -36,
          angle: Math.PI,
          scale: 0.72,
          recoil: mainRecoil,
          light: '#fde047',
          mid: '#b45309',
          dark: '#451a03',
          accent: '#38bdf8',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawHeavyTurret(c, {
          x: -54,
          y: 36,
          angle: Math.PI,
          scale: 0.72,
          recoil: mainRecoil,
          light: '#fde047',
          mid: '#b45309',
          dark: '#451a03',
          accent: '#38bdf8',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawGlowVent(c, { x: 24, y: -20, w: 26, h: 12, slats: 5, color: '#fcd34d', time, berserk: bs.berserk });
        drawGlowVent(c, { x: 24, y: 8, w: 26, h: 12, slats: 5, color: '#38bdf8', time, berserk: bs.berserk });

        c.strokeStyle = '#fde047';
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(Math.cos(bs.t * 3.4) * 48, Math.sin(bs.t * 3.4) * 48);
        c.stroke();
        c.strokeStyle = '#38bdf8';
        c.lineWidth = 5.2;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(Math.cos(bs.t * 0.9) * 34, Math.sin(bs.t * 0.9) * 34);
        c.stroke();
        break;
      }

      // ======================================================================
      // S19 雙生虛空王「混沌與秩序」
      // ======================================================================
      case 'void_twins': {
        drawFlagshipThruster(c, 58, -54, 36, 9.5, '#f43f5e', time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 58, 54, 36, 9.5, '#f8fafc', time, thrustFactor, bs.berserk);

        // Rotating dual-polarity outer halo
        c.save();
        c.rotate(bs.t * 1.4);
        c.strokeStyle = '#f8fafc';
        c.lineWidth = 4.2;
        c.beginPath();
        c.arc(0, 0, 96, 0, Math.PI);
        c.stroke();
        c.strokeStyle = '#475569';
        c.beginPath();
        c.arc(0, 0, 96, Math.PI, Math.PI * 2);
        c.stroke();
        c.restore();

        // Layer 0: Dark equilibrium spine + high-voltage crimson conduit
        drawMechanicalChassis(c, rectPts(-14, -56, 28, 112, 4));
        drawGlowVent(c, {
          kind: 'conduit',
          pts: [
            [0, -54],
            [0, 54],
          ],
          color: '#f43f5e',
          width: 4.4,
          time,
          berserk: bs.berserk,
        });

        // Upper Chaos Sovereign Dreadnought (Obsidian / Crimson 4-layer armor)
        drawArmorPlate(c, polyCirclePts(0, -54, 48, 46, 10), {
          light: '#475569',
          mid: '#0f172a',
          dark: '#020617',
          border: '#f8fafc',
          borderWidth: 2.6,
          flash,
          berserk: bs.berserk,
          rivets: [
            [-32, -68],
            [32, -68],
            [-32, -40],
            [32, -40],
          ],
        });
        drawArmorPlate(c, rectPts(-32, -74, 68, 40, 8), {
          light: '#64748b',
          mid: '#1e293b',
          dark: '#090d16',
          border: '#f43f5e',
          borderWidth: 1.6,
          flash,
          berserk: bs.berserk,
        });
        drawHeavyTurret(c, {
          x: -36,
          y: -54,
          angle: Math.PI,
          scale: 0.72,
          recoil: mainRecoil,
          light: '#64748b',
          mid: '#0f172a',
          dark: '#020617',
          accent: '#f43f5e',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawGlowVent(c, { x: 10, y: -62, w: 22, h: 16, slats: 4, color: '#f43f5e', time, berserk: bs.berserk });
        drawEnergyCore(c, {
          x: -4,
          y: -54,
          radius: 13,
          color: '#f8fafc',
          secondaryColor: '#f43f5e',
          t: bs.t,
          time,
          enraged,
          berserk: bs.berserk,
        });

        // Lower Order Sovereign Dreadnought (Pearl Titanium / White 4-layer armor)
        drawArmorPlate(c, polyCirclePts(0, 54, 48, 46, 10), {
          light: '#ffffff',
          mid: '#cbd5e1',
          dark: '#475569',
          border: '#0f172a',
          borderWidth: 2.6,
          flash,
          berserk: bs.berserk,
          rivets: [
            [-32, 40],
            [32, 40],
            [-32, 68],
            [32, 68],
          ],
        });
        drawArmorPlate(c, rectPts(-32, 34, 68, 40, 8), {
          light: '#ffffff',
          mid: '#e2e8f0',
          dark: '#64748b',
          border: '#334155',
          borderWidth: 1.6,
          flash,
          berserk: bs.berserk,
        });
        drawHeavyTurret(c, {
          x: -36,
          y: 54,
          angle: Math.PI,
          scale: 0.72,
          recoil: mainRecoil,
          light: '#ffffff',
          mid: '#cbd5e1',
          dark: '#475569',
          accent: '#f43f5e',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawGlowVent(c, { x: 10, y: 46, w: 22, h: 16, slats: 4, color: '#f8fafc', time, berserk: bs.berserk });
        drawEnergyCore(c, {
          x: -4,
          y: 54,
          radius: 13,
          color: '#f43f5e',
          secondaryColor: '#ffffff',
          t: -bs.t,
          time,
          enraged,
          berserk: bs.berserk,
        });
        break;
      }

      // ======================================================================
      // S20 萬象終極神「創世機皇・歐米茄改」
      // ======================================================================
      case 'genesis_emperor': {
        drawFlagshipThruster(c, 82, -36, 44, 11.5, '#38bdf8', time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 88, 0, 56, 14.5, '#fde047', time, thrustFactor, bs.berserk);
        drawFlagshipThruster(c, 82, 36, 44, 11.5, '#e879f9', time, thrustFactor, bs.berserk);

        // Triple counter-rotating tri-spectrum celestial rings
        for (let r = 0; r < 3; r++) {
          c.save();
          c.globalCompositeOperation = 'lighter';
          c.rotate(bs.t * (r % 2 === 0 ? 1.6 : -2.2));
          c.strokeStyle = r === 0 ? '#fde047' : r === 1 ? '#38bdf8' : '#e879f9';
          c.lineWidth = 4.4;
          c.setLineDash([24, 12]);
          c.beginPath();
          c.arc(0, 0, 114 - r * 18, 0, Math.PI * 2);
          c.stroke();
          c.restore();
        }

        // Layer 0: Dark astral sovereign endoskeleton
        drawMechanicalChassis(c, rectPts(-76, -50, 148, 100, 14), [
          [
            [-64, -40],
            [62, 40],
          ],
          [
            [-64, 40],
            [62, -40],
          ],
        ]);

        // Layer 1: Six unfolding iridescent celestial armored wing-blades with conduits
        for (const dir of [-1, 1]) {
          for (let w = 0; w < 3; w++) {
            const lift = Math.sin(bs.t * 3.8 + w * 0.9) * 8;
            const wingColor = w === 0 ? '#fde047' : w === 1 ? '#38bdf8' : '#e879f9';
            drawArmorPlate(
              c,
              [
                [-26 + w * 22, dir * 16],
                [14 + w * 26, dir * (112 - w * 16 + lift)],
                [108 - w * 10, dir * (84 - w * 16 + lift)],
                [42, dir * 14],
              ],
              {
                light: w === 0 ? '#fef08a' : w === 1 ? '#7dd3fc' : '#f0abfc',
                mid: w === 0 ? '#312e81' : '#1e1b4b',
                dark: '#090720',
                border: wingColor,
                borderWidth: 2.4,
                flash,
                berserk: bs.berserk,
              }
            );
            drawGlowVent(c, {
              kind: 'conduit',
              pts: [
                [-6 + w * 20, dir * 24],
                [24 + w * 22, dir * (92 - w * 14 + lift)],
              ],
              color: wingColor,
              width: 2.0,
              time,
              berserk: bs.berserk,
            });
          }
        }

        // Layer 2: Sovereign royal-indigo & burnished-gold imperial citadel hull
        drawArmorPlate(
          c,
          [
            [-130, 0],
            [-32, -52],
            [78, -44],
            [56, 0],
            [78, 44],
            [-32, 52],
          ],
          {
            light: '#818cf8',
            mid: '#1e1b4b',
            dark: '#090720',
            border: '#fde047',
            borderWidth: 3.0,
            flash,
            berserk: bs.berserk,
            seams: [
              [
                [-30, -48],
                [-30, 48],
              ],
              [
                [26, -42],
                [26, 42],
              ],
            ],
            rivets: [
              [-28, -42],
              [66, -34],
              [-28, 42],
              [66, 34],
            ],
          }
        );

        // Layer 3: Sculpted burnished-gold imperial crest shield
        drawArmorPlate(
          c,
          [
            [-92, 0],
            [-22, -32],
            [52, -26],
            [40, 0],
            [52, 26],
            [-22, 32],
          ],
          {
            light: '#fef08a',
            mid: '#d97706',
            dark: '#451a03',
            border: '#ffffff',
            borderWidth: 1.7,
            flash,
            berserk: bs.berserk,
          }
        );

        // Layer 4: Opening Genesis Cathedral Bow Cannon Doors + Twin Sovereign Turrets
        const gDoor = 9 + doorOpen * 18;
        drawArmorPlate(c, rectPts(-106, -gDoor - 12, 50, 12, 3), {
          light: '#fef08a',
          mid: '#f59e0b',
          dark: '#78350f',
          border: '#ffffff',
          borderWidth: 1.5,
          flash,
          berserk: bs.berserk,
        });
        drawArmorPlate(c, rectPts(-106, gDoor, 50, 12, 3), {
          light: '#fef08a',
          mid: '#f59e0b',
          dark: '#78350f',
          border: '#ffffff',
          borderWidth: 1.5,
          flash,
          berserk: bs.berserk,
        });

        drawHeavyTurret(c, {
          x: -24,
          y: -46,
          angle: Math.PI,
          scale: 0.78,
          recoil: mainRecoil,
          light: '#fef08a',
          mid: '#4338ca',
          dark: '#090720',
          accent: '#38bdf8',
          flash,
          berserk: bs.berserk,
          time,
        });
        drawHeavyTurret(c, {
          x: -24,
          y: 46,
          angle: Math.PI,
          scale: 0.78,
          recoil: mainRecoil,
          light: '#fef08a',
          mid: '#4338ca',
          dark: '#090720',
          accent: '#e879f9',
          flash,
          berserk: bs.berserk,
          time,
        });

        drawGlowVent(c, { x: 16, y: -30, w: 38, h: 14, slats: 6, color: '#38bdf8', time, berserk: bs.berserk });
        drawGlowVent(c, { x: 16, y: 16, w: 38, h: 14, slats: 6, color: '#e879f9', time, berserk: bs.berserk });
        break;
      }
    }
  }

  // 4. 半血以下裝甲裂縫透出熔岩紅光（狂暴模式全面龜裂）
  if (!bossSprite) {
    drawArmorDamageCracks(c, bs, time);
  }

  // 5. 中央多層反向旋轉光環、核心透鏡高光與電漿脈動反應爐
  if (!bossSprite && bs.style !== 'twins' && bs.style !== 'omega' && bs.style !== 'void_twins') {
    drawEnergyCore(c, {
      x: bs.style === 'blackhole_lord' ? 0 : -18,
      y: 0,
      radius: bs.style === 'genesis_emperor' ? 19 : 17,
      color: accent,
      secondaryColor: bs.style === 'genesis_emperor' ? '#38bdf8' : '#ffffff',
      t: bs.t,
      time,
      enraged,
      berserk: bs.berserk,
    });
  }

  // 6. 魔王狂暴模式常駐紅色氣場光暈
  if (bs.berserk && !bs.dying) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    const bPulse = Math.sin(time * 16) * 14;
    drawGlowSprite(c, '#ef4444', 0, 0, 134 + bPulse, 0.4);
    c.restore();
    drawAdditiveRing(c, 0, 0, 112 + bPulse * 0.25, '#ef4444', 3, 0.6);
  }

  // 7. 高精細上下獨立可摧毀副砲塔（完好：drawHeavyTurret 雙砲管後座力＋血條；打爆：焦黑破口殘骸＋火星餘燼）
  for (const turret of bs.turrets) {
    drawBossSubTurret(c, turret, bs, time, accent);
  }

  // 8. 能量護盾與 EMP 癱瘓標示
  if (bs.shield > 0) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    drawAdditiveRing(c, 0, 0, 118, '#818cf8', 2.4, 0.68);
    c.restore();
    c.strokeStyle = 'rgba(129, 140, 248, 0.85)';
    c.lineWidth = 3.5;
    c.fillStyle = 'rgba(129, 140, 248, 0.14)';
    c.beginPath();
    c.arc(0, 0, 116, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
  if (bs.breakTimer > 0) {
    drawBossWeakpointReticle(c, 0, 0, 78, time, 0.92);
    c.save();
    c.globalCompositeOperation = 'lighter';
    const brPulse = Math.sin(time * 28) * 10;
    drawGlowSprite(c, '#fde047', 0, 0, 138 + brPulse, 0.45);
    drawAdditiveRing(c, 0, 0, 118 + brPulse * 0.25, '#fde047', 3.4, 0.82);
    drawAdditiveRing(c, 0, 0, 102 - brPulse * 0.2, '#38bdf8', 2.2, 0.68);
    c.restore();
    c.fillStyle = '#fef08a';
    c.font = 'bold 15px sans-serif';
    c.textAlign = 'center';
    c.fillText(`⚡ ARMOR BREAK! 2.0x 暴擊 (${bs.breakTimer.toFixed(1)}s)`, 0, -104);
  } else {
    if (bs.breakGauge >= bs.breakMax * 0.75) {
      drawBossWeakpointReticle(c, 0, 0, 54, time, 0.55);
    }
    if (bs.stunTimer > 0) {
      c.fillStyle = '#e9d5ff';
      c.font = 'bold 14px sans-serif';
      c.textAlign = 'center';
      c.fillText(`⚡ EMP 癱瘓 ${bs.stunTimer.toFixed(1)}s`, 0, -98);
    }
  }
  c.restore();

  // Boss 4-Bar HP HUD
  const barW = 490;
  const barX = (CANVAS_W - barW) / 2;
  const barY = 10;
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
  c.fillRect(barX, barY, barW, 15);
  c.fillStyle = barColors[bs.barsLeft] || '#ef4444';
  c.fillRect(barX, barY, barW * Math.max(0, bs.hp / bs.maxHp), 15);
  if (bs.shield > 0) {
    c.fillStyle = '#818cf8';
    c.fillRect(barX, barY, barW * Math.max(0, bs.shield / bs.maxShield), 5);
  }
  c.strokeStyle = bs.breakTimer > 0 ? '#fde047' : bs.berserk ? '#fde047' : '#ffffff';
  c.lineWidth = 1.8;
  c.strokeRect(barX, barY, barW, 15);

  // Thin Yellow Boss BREAK Gauge Bar directly below HP bar
  const breakY = barY + 18;
  const breakH = 6;
  const isBroken = bs.breakTimer > 0;
  const breakRatio = isBroken
    ? Math.max(0, bs.breakTimer / 3.5)
    : Math.max(0, Math.min(1, bs.breakGauge / Math.max(1, bs.breakMax)));
  c.fillStyle = 'rgba(15, 23, 42, 0.84)';
  c.fillRect(barX, breakY, barW, breakH);
  if (breakRatio > 0) {
    const brGrad = c.createLinearGradient(barX, breakY, barX + barW, breakY);
    if (isBroken) {
      const blink = Math.floor(time * 18) % 2 === 0;
      brGrad.addColorStop(0, blink ? '#ffffff' : '#fde047');
      brGrad.addColorStop(0.5, '#facc15');
      brGrad.addColorStop(1, blink ? '#38bdf8' : '#fef08a');
    } else {
      brGrad.addColorStop(0, '#ca8a04');
      brGrad.addColorStop(0.55, '#facc15');
      brGrad.addColorStop(1, '#fef08a');
    }
    c.fillStyle = brGrad;
    c.fillRect(barX, breakY, barW * breakRatio, breakH);
  }
  c.strokeStyle = isBroken ? '#fef08a' : 'rgba(250, 204, 21, 0.72)';
  c.lineWidth = 1;
  c.strokeRect(barX, breakY, barW, breakH);

  // Compact BREAK label + percentage on the bar edges
  c.font = 'bold 9.5px sans-serif';
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  c.fillStyle = isBroken ? '#fef08a' : '#fde047';
  c.fillText(
    isBroken ? `⚡ ARMOR BREAK! 2.0x (${bs.breakTimer.toFixed(1)}s)` : 'BREAK',
    barX + 4,
    breakY + breakH * 0.5 + 0.5
  );
  if (!isBroken) {
    c.textAlign = 'right';
    c.fillStyle = '#fef9c3';
    c.fillText(`${Math.floor(bs.breakGauge)}%`, barX + barW - 4, breakY + breakH * 0.5 + 0.5);
  }

  c.textBaseline = 'alphabetic';
  c.fillStyle = isBroken ? '#fef08a' : bs.berserk ? '#fde047' : '#ffffff';
  c.font = 'bold 12.5px sans-serif';
  c.textAlign = 'center';
  const defPct = isBroken
    ? 0
    : Math.round(Math.min(0.42, bs.armorDef + (bs.berserk ? 0.05 : 0)) * 100);
  const modeTag = isBroken
    ? '⚡ 破防暈眩 (2.0x暴擊!)'
    : bs.berserk
      ? '🔥 狂暴模式 (HP x1)'
      : `🛡 HP x${bs.barsLeft}`;
  c.fillText(
    `S${state.stageIdx + 1} BOSS：${bs.name} ｜ ${modeTag} ｜ 防禦 ${defPct}%`,
    CANVAS_W / 2,
    breakY + 18
  );
}
