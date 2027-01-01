import { CANVAS_H, CANVAS_W } from '../config/constants';
import { currentStage, type BackgroundProps, type GameState } from '../game/gameState';
import type { RGBTuple, StageTheme } from '../game/types';
import { packLoader } from '../systems/packLoader';
import { parseHexToRgb } from './glowCache';

const STAGE_RAIDEN_BG_MAP: Record<StageTheme, string> = {
  clouds: 'bg_raiden_07_storm_clouds',
  canyon: 'bg_raiden_04_desert_canyon',
  cyber: 'bg_raiden_02_neon_city',
  ocean: 'bg_raiden_01_night_ocean',
  lava: 'bg_raiden_05_industrial_foundry',
  orbital: 'bg_raiden_09_orbital_shipyard',
  space: 'bg_raiden_03_airbase_runway',
  hive: 'bg_raiden_10_alien_core',
  glacier: 'bg_raiden_06_arctic_glacier',
  rift: 'bg_raiden_08_stratosphere_fire',
  solar: 'raiden_bg2_08_solar_flare_sky',
  abyss_throne: 'raiden_bg2_01_abyss_trench',
  junkyard: 'raiden_bg2_03_missile_silo',
  matrix: 'raiden_bg2_02_cyber_highway',
  toxic: 'raiden_bg2_05_plasma_refinery',
  blackhole: 'raiden_bg2_10_singularity_hull',
  crimson_nebula: 'raiden_bg2_07_eye_of_storm',
  clockwork: 'raiden_bg2_04_salt_flats',
  void_edge: 'raiden_bg2_06_aurora_ice',
  genesis: 'raiden_bg2_09_ring_station',
};

const STAGE_BG33_MAP: Record<StageTheme, string> = {
  clouds: 'bg_sc_raiden_clouds',
  ocean: 'bg_sc_raiden_clouds',
  space: 'bg_sc_space_nebula',
  crimson_nebula: 'bg_sc_space_nebula',
  blackhole: 'bg_sc_space_nebula',
  rift: 'bg_sc_space_nebula',
  void_edge: 'bg_sc_space_nebula',
  genesis: 'bg_sc_space_nebula',
  orbital: 'bg_sc_orbital_hull',
  clockwork: 'bg_sc_orbital_hull',
  abyss_throne: 'bg_sc_orbital_hull',
  canyon: 'bg_sc_terran_deck',
  junkyard: 'bg_sc_terran_deck',
  lava: 'bg_sc_char_volcano',
  solar: 'bg_sc_char_volcano',
  hive: 'bg_sc_char_volcano',
  toxic: 'bg_sc_char_volcano',
  glacier: 'bg_sc_ice_planet',
  cyber: 'bg_sc_cyber_grid',
  matrix: 'bg_sc_cyber_grid',
};

const bgTileCache = new Map<string, OffscreenCanvas | HTMLCanvasElement>();

function getCachedBgTile(bgKey: string): OffscreenCanvas | HTMLCanvasElement | null {
  const existing = bgTileCache.get(bgKey);
  if (existing) return existing;

  const sprite = packLoader.get(bgKey);
  if (!sprite) return null;

  const sw = sprite instanceof HTMLImageElement ? sprite.naturalWidth || sprite.width : sprite.width;
  const sh = sprite instanceof HTMLImageElement ? sprite.naturalHeight || sprite.height : sprite.height;
  if (sw <= 0 || sh <= 0) return null;

  try {
    const canOffscreen = typeof OffscreenCanvas !== 'undefined';
    const tileCanvas = canOffscreen
      ? new OffscreenCanvas(CANVAS_W, CANVAS_H)
      : document.createElement('canvas');
    if (!canOffscreen) {
      tileCanvas.width = CANVAS_W;
      tileCanvas.height = CANVAS_H;
    }
    const tctx = tileCanvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
    if (!tctx) return null;

    const tileScale = Math.max(0.5, Math.min(1.5, CANVAS_H / sh));
    const drawW = Math.max(64, Math.round(sw * tileScale));
    const drawH = Math.max(64, Math.round(sh * tileScale));
    for (let x = 0; x < CANVAS_W; x += drawW) {
      for (let y = 0; y < CANVAS_H; y += drawH) {
        tctx.drawImage(sprite as CanvasImageSource, x, y, drawW, drawH);
      }
    }
    bgTileCache.set(bgKey, tileCanvas);
    return tileCanvas;
  } catch {
    return null;
  }
}

export function lerpColor(c1: RGBTuple, c2: RGBTuple, t: number): string {
  return `rgb(${Math.round(c1[0] + (c2[0] - c1[0]) * t)},${Math.round(
    c1[1] + (c2[1] - c1[1]) * t
  )},${Math.round(c1[2] + (c2[2] - c1[2]) * t)})`;
}

/**
 * Layer 1 (Far dynamic atmospheric glow & sky) + Layer 2 (Mid-ground parallax silhouettes & landmarks)
 */
export function drawBackground(
  c: CanvasRenderingContext2D,
  state: GameState,
  bg: BackgroundProps
): void {
  const st = currentStage(state);
  const pal = st.palette;
  const ph = state.skyPhase;
  const topCol = lerpColor(pal.top, [22, 6, 16], ph * 0.55);
  const midCol = lerpColor(pal.mid, [76, 14, 28], ph * 0.55);
  const botCol = lerpColor(pal.bot, [120, 24, 32], ph * 0.55);

  const grad = c.createLinearGradient(0, 0, 0, CANVAS_H);
  grad.addColorStop(0, topCol);
  grad.addColorStop(0.58, midCol);
  grad.addColorStop(1, botCol);
  c.fillStyle = grad;
  c.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Layer 1A: Raiden 20-stage seamless backdrop (pack_raiden_bg_01/02), falling back to #33
  const primaryBgKey = STAGE_RAIDEN_BG_MAP[st.theme];
  const fallbackBgKey = STAGE_BG33_MAP[st.theme] || 'bg_sc_space_nebula';
  const bgKey = packLoader.has(primaryBgKey) ? primaryBgKey : fallbackBgKey;
  const bgTile = getCachedBgTile(bgKey);
  if (bgTile) {
    const scrollX = -((state.time * 28) % CANVAS_W);
    c.save();
    c.globalAlpha = bgKey === primaryBgKey ? 0.52 : 0.42;
    c.drawImage(bgTile as CanvasImageSource, scrollX, 0, CANVAS_W, CANVAS_H);
    c.drawImage(bgTile as CanvasImageSource, scrollX + CANVAS_W, 0, CANVAS_W, CANVAS_H);
    c.restore();
    // v16.4: Darkening scrim over PBR scrolling background to maximize enemy bullet contrast
    c.fillStyle = 'rgba(0, 0, 0, 0.32)';
    c.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }

  // === Layer 1: Far Dynamic Atmospheric Glow & Horizon Band ===
  const [ar, ag, ab] = parseHexToRgb(pal.accent);
  const atmoPulse = 0.14 + Math.sin(state.time * 1.4) * 0.04;
  c.save();
  c.globalCompositeOperation = 'lighter';
  const farGlow = c.createRadialGradient(
    CANVAS_W * 0.72 + Math.sin(state.time * 0.35) * 45,
    CANVAS_H * 0.42,
    25,
    CANVAS_W * 0.72,
    CANVAS_H * 0.42,
    420
  );
  farGlow.addColorStop(0, `rgba(${ar}, ${ag}, ${ab}, ${atmoPulse})`);
  farGlow.addColorStop(0.55, `rgba(${ar}, ${ag}, ${ab}, ${atmoPulse * 0.35})`);
  farGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  c.fillStyle = farGlow;
  c.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Subtle horizon atmospheric sheen
  const horizonGrad = c.createLinearGradient(0, CANVAS_H * 0.65, 0, CANVAS_H);
  horizonGrad.addColorStop(0, 'rgba(0,0,0,0)');
  horizonGrad.addColorStop(1, `rgba(${ar}, ${ag}, ${ab}, ${0.14 + ph * 0.08})`);
  c.fillStyle = horizonGrad;
  c.fillRect(0, CANVAS_H * 0.65, CANVAS_W, CANVAS_H * 0.35);
  c.restore();

  const { stars, structures, clouds, embers, windLines } = bg;

  // Subtle distant parallax ridge silhouettes behind main mid-ground landmarks
  c.fillStyle = 'rgba(2, 6, 23, 0.24)';
  c.beginPath();
  c.moveTo(0, CANVAS_H);
  for (let x = 0; x <= CANVAS_W; x += 64) {
    const wave =
      Math.sin((x + state.time * 18) * 0.0085) * 34 +
      Math.cos((x + state.time * 12) * 0.017) * 18;
    c.lineTo(x, CANVAS_H - 92 + wave);
  }
  c.lineTo(CANVAS_W, CANVAS_H);
  c.closePath();
  c.fill();

  // === Layer 2: Mid-Ground 20 Unique Stage Themes ===
  if (st.theme === 'clouds') {
    const sunG = c.createRadialGradient(730, 140, 10, 730, 140, 195);
    sunG.addColorStop(0, '#ffffff');
    sunG.addColorStop(0.28, 'rgba(186,230,253,0.42)');
    sunG.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = sunG;
    c.beginPath();
    c.arc(730, 140, 195, 0, Math.PI * 2);
    c.fill();
    for (const cl of clouds) {
      const ba = cl.layer === 0 ? 0.16 : cl.layer === 1 ? 0.25 : 0.34;
      c.fillStyle = `rgba(241,245,249,${ba})`;
      c.beginPath();
      c.roundRect(cl.x, cl.y, cl.w, cl.h * 0.8, cl.h * 0.5);
      c.fill();
      c.beginPath();
      c.arc(cl.x + cl.w * 0.3, cl.y + 4, cl.h * 0.44, 0, Math.PI * 2);
      c.arc(cl.x + cl.w * 0.65, cl.y + 2, cl.h * 0.5, 0, Math.PI * 2);
      c.fill();
    }
  } else if (st.theme === 'canyon') {
    c.fillStyle = 'rgba(253, 186, 116, 0.38)';
    c.beginPath();
    c.arc(760, 220, 88, 0, Math.PI * 2);
    c.fill();
    for (const s of structures) {
      c.fillStyle = '#451a03';
      c.beginPath();
      c.moveTo(s.x, 0);
      c.lineTo(s.x + s.w * 0.5, s.topH * 0.85);
      c.lineTo(s.x + s.w + 15, 0);
      c.closePath();
      c.fill();
      c.fillStyle = '#7c2d12';
      c.beginPath();
      c.moveTo(s.x - 10, CANVAS_H);
      c.lineTo(s.x + s.w * 0.3, CANVAS_H - s.h * 0.65);
      c.lineTo(s.x + s.w * 0.75, CANVAS_H - s.h * 0.5);
      c.lineTo(s.x + s.w + 15, CANVAS_H);
      c.closePath();
      c.fill();
      c.strokeStyle = '#fb923c';
      c.lineWidth = 1.5;
      c.stroke();
    }
  } else if (st.theme === 'cyber') {
    c.strokeStyle = 'rgba(232, 121, 249, 0.16)';
    c.lineWidth = 1;
    for (let y = 360; y < CANVAS_H; y += 24) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(CANVAS_W, y);
      c.stroke();
    }
    for (const s of structures) {
      const bh = s.h * 1.45;
      const by = CANVAS_H - bh;
      c.fillStyle = '#0f0a24';
      c.fillRect(s.x, by, s.w, bh);
      c.strokeStyle = s.neon;
      c.lineWidth = 1.8;
      c.strokeRect(s.x, by, s.w, bh);
      c.fillStyle = s.neon;
      for (let wy = by + 12; wy < CANVAS_H - 12; wy += 18) {
        c.fillRect(s.x + 8, wy, s.w - 16, 4);
      }
    }
  } else if (st.theme === 'ocean') {
    c.fillStyle = '#083344';
    for (const s of structures) {
      if (Math.floor(s.seed) % 2 === 0) {
        c.fillRect(s.x + 15, CANVAS_H - 150, 8, 95);
        c.fillRect(s.x + 55, CANVAS_H - 150, 8, 95);
        c.fillRect(s.x, CANVAS_H - 160, 80, 18);
        c.fillStyle = '#2dd4bf';
        c.fillRect(s.x + 12, CANVAS_H - 154, 14, 5);
        c.fillStyle = '#083344';
      }
    }
    c.fillStyle = 'rgba(13, 148, 136, 0.55)';
    c.beginPath();
    c.moveTo(0, CANVAS_H);
    for (let x = 0; x <= CANVAS_W; x += 32) {
      c.lineTo(x, CANVAS_H - 58 + Math.sin(x * 0.025 + state.time * 4) * 10);
    }
    c.lineTo(CANVAS_W, CANVAS_H);
    c.closePath();
    c.fill();
  } else if (st.theme === 'lava') {
    c.strokeStyle = 'rgba(120, 53, 15, 0.55)';
    c.lineWidth = 4;
    for (const s of structures) {
      c.strokeRect(s.x, 0, s.w, 60);
      c.beginPath();
      c.moveTo(s.x, 0);
      c.lineTo(s.x + s.w, 60);
      c.stroke();
    }
    const lg = c.createLinearGradient(0, CANVAS_H - 65, 0, CANVAS_H);
    lg.addColorStop(0, '#f97316');
    lg.addColorStop(0.5, '#ea580c');
    lg.addColorStop(1, '#fef08a');
    c.fillStyle = lg;
    c.fillRect(0, CANVAS_H - 55, CANVAS_W, 55);
    for (const em of embers) {
      c.fillStyle = '#fde047';
      c.beginPath();
      c.arc(em.x, em.y, em.r, 0, Math.PI * 2);
      c.fill();
    }
  } else if (st.theme === 'orbital') {
    c.fillStyle = 'rgba(56, 189, 248, 0.16)';
    c.beginPath();
    c.arc(CANVAS_W * 0.5, CANVAS_H + 540, 620, Math.PI * 1.1, Math.PI * 1.9);
    c.fill();
    for (const s of structures) {
      c.fillStyle = 'rgba(30, 58, 138, 0.45)';
      c.fillRect(s.x, 0, 22, CANVAS_H);
      const ringY = (state.time * 260 + s.seed * 80) % CANVAS_H;
      c.fillStyle = '#60a5fa';
      c.fillRect(s.x - 4, ringY, 30, 8);
    }
  } else if (st.theme === 'space') {
    const neb = c.createRadialGradient(320, 220, 20, 320, 220, 260);
    neb.addColorStop(0, 'rgba(129, 140, 248, 0.28)');
    neb.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = neb;
    c.fillRect(0, 0, CANVAS_W, CANVAS_H);
    c.fillStyle = '#312e81';
    c.beginPath();
    c.arc(740, 160, 68, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(165, 180, 252, 0.55)';
    c.lineWidth = 6;
    c.beginPath();
    c.ellipse(740, 160, 118, 22, -0.25, 0, Math.PI * 2);
    c.stroke();
    for (const s of stars) {
      c.fillStyle = `rgba(255,255,255,${0.3 + 0.7 * Math.abs(Math.sin(state.time * 2 + s.twinkle))})`;
      c.beginPath();
      c.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      c.fill();
    }
  } else if (st.theme === 'hive') {
    const pulse = Math.sin(state.time * 3) * 8;
    c.fillStyle = '#2e1065';
    for (const s of structures) {
      c.beginPath();
      c.arc(s.x + s.w / 2, 10, 48 + pulse * 0.4, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.arc(s.x + s.w / 2, CANVAS_H - 10, 52 + pulse * 0.4, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#4ade80';
      c.beginPath();
      c.arc(
        s.x + s.w / 2,
        CANVAS_H - 26,
        7 + Math.sin(state.time * 5 + s.seed) * 2,
        0,
        Math.PI * 2
      );
      c.fill();
      c.fillStyle = '#2e1065';
    }
    for (const em of embers) {
      c.fillStyle = 'rgba(74, 222, 128, 0.65)';
      c.beginPath();
      c.arc(em.x, em.y, em.r + 1, 0, Math.PI * 2);
      c.fill();
    }
  } else if (st.theme === 'glacier') {
    c.fillStyle = 'rgba(56, 189, 248, 0.16)';
    c.beginPath();
    c.moveTo(0, 120);
    for (let x = 0; x <= CANVAS_W; x += 48) {
      c.lineTo(x, 100 + Math.sin(x * 0.01 + state.time * 1.5) * 28);
    }
    c.lineTo(CANVAS_W, 0);
    c.lineTo(0, 0);
    c.closePath();
    c.fill();
    for (const s of structures) {
      c.fillStyle = 'rgba(186, 230, 253, 0.35)';
      c.beginPath();
      c.moveTo(s.x, CANVAS_H);
      c.lineTo(s.x + s.w * 0.5, CANVAS_H - s.h * 1.1);
      c.lineTo(s.x + s.w + 20, CANVAS_H);
      c.closePath();
      c.fill();
    }
    for (const em of embers) {
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(em.x, CANVAS_H - em.y, em.r, 0, Math.PI * 2);
      c.fill();
    }
  } else if (st.theme === 'rift') {
    c.save();
    c.translate(CANVAS_W * 0.65, CANVAS_H * 0.5);
    c.rotate(state.time * 0.4);
    for (let r = 60; r <= 260; r += 50) {
      c.strokeStyle = 'rgba(240, 171, 252, 0.24)';
      c.lineWidth = 3;
      c.setLineDash([24, 16]);
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();
  } else if (st.theme === 'solar') {
    const sg = c.createRadialGradient(
      CANVAS_W * 0.8,
      CANVAS_H * 0.5,
      40,
      CANVAS_W * 0.8,
      CANVAS_H * 0.5,
      360
    );
    sg.addColorStop(0, '#fef08a');
    sg.addColorStop(0.45, 'rgba(249,115,22,0.55)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = sg;
    c.fillRect(0, 0, CANVAS_W, CANVAS_H);
    for (const em of embers) {
      c.fillStyle = '#fef08a';
      c.beginPath();
      c.arc(em.x, em.y, em.r + 1, 0, Math.PI * 2);
      c.fill();
    }
  } else if (st.theme === 'abyss_throne') {
    for (const s of structures) {
      c.fillStyle = 'rgba(24, 24, 27, 0.72)';
      c.fillRect(s.x, 0, 26, CANVAS_H);
      c.strokeStyle = 'rgba(251, 191, 36, 0.45)';
      c.lineWidth = 1.5;
      c.strokeRect(s.x, 0, 26, CANVAS_H);
    }
    for (const em of embers) {
      c.fillStyle = 'rgba(251, 191, 36, 0.65)';
      c.beginPath();
      c.arc(em.x, em.y, em.r, 0, Math.PI * 2);
      c.fill();
    }
  } else if (st.theme === 'junkyard') {
    for (const s of structures) {
      c.fillStyle = 'rgba(41, 37, 36, 0.75)';
      c.beginPath();
      c.moveTo(s.x, CANVAS_H);
      c.lineTo(s.x + s.w * 0.2, CANVAS_H - s.h);
      c.lineTo(s.x + s.w, CANVAS_H - s.h * 0.6);
      c.lineTo(s.x + s.w + 15, CANVAS_H);
      c.closePath();
      c.fill();
      c.strokeStyle = '#d97706';
      c.lineWidth = 1.2;
      c.stroke();
    }
  } else if (st.theme === 'matrix') {
    c.strokeStyle = 'rgba(16, 185, 129, 0.16)';
    c.lineWidth = 1;
    for (let x = 0; x < CANVAS_W; x += 40) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, CANVAS_H);
      c.stroke();
    }
    for (const s of structures) {
      const y = (state.time * 180 + s.seed * 90) % CANVAS_H;
      c.fillStyle = 'rgba(52, 211, 153, 0.48)';
      c.fillRect(s.x, y, 4, 42);
    }
  } else if (st.theme === 'toxic') {
    c.fillStyle = 'rgba(101, 163, 13, 0.55)';
    c.fillRect(0, CANVAS_H - 52, CANVAS_W, 52);
    for (const em of embers) {
      c.strokeStyle = 'rgba(190, 242, 100, 0.6)';
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(em.x, em.y, em.r + 3, 0, Math.PI * 2);
      c.stroke();
    }
  } else if (st.theme === 'blackhole') {
    const bx = CANVAS_W * 0.68;
    const by = CANVAS_H * 0.5;
    const ag = c.createRadialGradient(bx, by, 42, bx, by, 210);
    ag.addColorStop(0, '#000000');
    ag.addColorStop(0.28, '#c084fc');
    ag.addColorStop(0.5, 'rgba(249,115,22,0.35)');
    ag.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = ag;
    c.beginPath();
    c.arc(bx, by, 210, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#000';
    c.beginPath();
    c.arc(bx, by, 44, 0, Math.PI * 2);
    c.fill();
  } else if (st.theme === 'crimson_nebula') {
    const ng = c.createRadialGradient(420, 250, 30, 420, 250, 320);
    ng.addColorStop(0, 'rgba(251, 113, 133, 0.34)');
    ng.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = ng;
    c.fillRect(0, 0, CANVAS_W, CANVAS_H);
    for (const s of stars) {
      c.fillStyle = '#fda4af';
      c.beginPath();
      c.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      c.fill();
    }
  } else if (st.theme === 'clockwork') {
    const gears: [number, number, number, number][] = [
      [260, 140, 95, 1],
      [680, 390, 130, -0.7],
    ];
    gears.forEach(([gx, gy, gr, dir]) => {
      c.save();
      c.translate(gx, gy);
      c.rotate(state.time * 0.5 * dir);
      c.strokeStyle = 'rgba(252, 211, 77, 0.24)';
      c.lineWidth = 8;
      c.setLineDash([18, 12]);
      c.beginPath();
      c.arc(0, 0, gr, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.arc(0, 0, gr * 0.55, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    });
  } else if (st.theme === 'void_edge') {
    for (const s of structures) {
      c.save();
      c.translate(s.x, (s.seed * 110) % CANVAS_H);
      c.rotate(state.time * 0.6 + s.seed);
      c.strokeStyle = 'rgba(248, 250, 252, 0.25)';
      c.lineWidth = 2;
      c.strokeRect(-24, -24, 48, 48);
      c.restore();
    }
  } else if (st.theme === 'genesis') {
    c.save();
    c.translate(CANVAS_W * 0.62, CANVAS_H * 0.5);
    c.rotate(state.time * 0.25);
    c.strokeStyle = 'rgba(253, 224, 71, 0.3)';
    c.lineWidth = 5;
    c.setLineDash([36, 18]);
    c.beginPath();
    c.arc(0, 0, 220, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = 'rgba(125, 211, 252, 0.26)';
    c.beginPath();
    c.arc(0, 0, 150, 0, Math.PI * 2);
    c.stroke();
    c.restore();
    for (const s of stars) {
      c.fillStyle = '#fef08a';
      c.beginPath();
      c.arc(s.x, s.y, s.r + 0.4, 0, Math.PI * 2);
      c.fill();
    }
  }

  // 共用速度感氣流
  c.strokeStyle = 'rgba(255,255,255,0.12)';
  c.lineWidth = 1.2;
  for (const w of windLines) {
    c.beginPath();
    c.moveTo(w.x, w.y);
    c.lineTo(w.x + w.len, w.y);
    c.stroke();
  }
  if (state.lightningAlpha > 0) {
    c.fillStyle = `rgba(255,240,245,${state.lightningAlpha})`;
    c.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }
}

/**
 * Layer 3: High-speed Foreground Parallax Atmospheric Particles (tailored per 20 stage themes).
 * Drawn with subtle alpha / additive streaks for intense forward velocity without hurting bullet clarity.
 */
export function drawForegroundAtmosphere(
  c: CanvasRenderingContext2D,
  state: GameState,
  bg: BackgroundProps
): void {
  const st = currentStage(state);
  const theme = st.theme;
  const accent = st.palette.accent;
  const feverBoost = state.feverTimer > 0 ? 1.35 : 1.0;

  c.save();
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';

  const fgStep = state.lodReduced ? 2 : 1;
  for (let i = 0; i < bg.fgParticles.length; i += fgStep) {
    const fp = bg.fgParticles[i];
    const a = fp.alpha * (state.feverTimer > 0 ? 1.25 : 1.0);
    if (theme === 'clouds') {
      // 高速掠過雲霧氣流帶
      c.globalAlpha = a * 0.65;
      c.fillStyle = '#e0f2fe';
      c.beginPath();
      c.roundRect(fp.x, fp.y, fp.len * 1.45, fp.size * 2.4, fp.size * 1.2);
      c.fill();
    } else if (theme === 'cyber' || theme === 'matrix' || theme === 'orbital') {
      // 霓虹數位光束 / 軌道高速雷射線
      const col =
        theme === 'matrix' ? '#34d399' : theme === 'orbital' ? '#60a5fa' : fp.phase > 3.1 ? '#e879f9' : '#22d3ee';
      c.globalAlpha = a * 0.9;
      c.strokeStyle = col;
      c.lineWidth = Math.max(1.2, fp.size * 0.65);
      c.beginPath();
      c.moveTo(fp.x, fp.y);
      c.lineTo(fp.x + fp.len * feverBoost, fp.y);
      c.stroke();
    } else if (theme === 'ocean' || theme === 'glacier') {
      // 暴風雨斜雨 / 暴風雪晶體
      c.globalAlpha = a * 0.85;
      if (theme === 'ocean') {
        c.strokeStyle = '#99f6e4';
        c.lineWidth = 1.3;
        c.beginPath();
        c.moveTo(fp.x, fp.y);
        c.lineTo(fp.x + fp.len * 0.45, fp.y + 18);
        c.stroke();
      } else {
        c.fillStyle = '#e0f2fe';
        c.beginPath();
        c.arc(fp.x, fp.y, fp.size * 0.95, 0, Math.PI * 2);
        c.fill();
      }
    } else if (theme === 'lava' || theme === 'solar' || theme === 'junkyard' || theme === 'canyon') {
      // 熾熱火星與高速餘燼拖尾
      const col = theme === 'canyon' ? '#fdba74' : fp.phase > 3.1 ? '#fde047' : '#f97316';
      c.globalAlpha = a * 0.95;
      c.strokeStyle = col;
      c.lineWidth = Math.max(1.4, fp.size * 0.75);
      c.beginPath();
      c.moveTo(fp.x, fp.y);
      c.lineTo(fp.x + fp.len * 0.5, fp.y + 5);
      c.stroke();
    } else if (theme === 'hive' || theme === 'toxic') {
      // 發光異星孢子與腐蝕霧滴
      c.globalAlpha = a * 0.85;
      c.fillStyle = theme === 'hive' ? '#4ade80' : '#bef264';
      c.beginPath();
      c.arc(fp.x, fp.y + Math.sin(state.time * 4 + fp.phase) * 6, fp.size * 1.05, 0, Math.PI * 2);
      c.fill();
    } else {
      // 深空星塵 / 裂隙碎片 / 創世金光高速流線
      c.globalAlpha = a * 0.85;
      c.strokeStyle = accent;
      c.lineWidth = Math.max(1.1, fp.size * 0.6);
      c.beginPath();
      c.moveTo(fp.x, fp.y);
      c.lineTo(fp.x + fp.len * 0.85 * feverBoost, fp.y);
      c.stroke();
    }
  }
  c.restore();
}
