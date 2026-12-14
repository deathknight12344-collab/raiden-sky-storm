import { STAGES } from '../config/stages';
import type { StageTheme } from '../game/types';

export type BgmMode = 'normal' | 'boss';
export type AudioChannel = 'sfx' | 'bgm';
export type TrackStatus = 'unknown' | 'loading' | 'available' | 'missing';
export type ActiveBgmSource = 'mp3' | 'synth' | 'idle';

export type SynthTrackId =
  | 'hard_rock'
  | 'cyber_rock'
  | 'symphonic_metal'
  | 'cosmic_synth_rock'
  | 'boss_metal';

export interface BgmIntensityState {
  fever: boolean;
  bossBerserk: boolean;
}

export const AUDIO_SETTINGS_KEY = 'raiden_sky_storm_audio_v1';
export const BOSS_CROSSFADE_MS = 800;

const SCHEDULER_INTERVAL_MS = 25;
const SCHEDULE_AHEAD_SEC = 0.11;
const TRACK_LENGTH_STEPS = 128; // 8 bars * 16 sixteenth-note steps

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}

interface HTMLAudioElementWithPitch extends HTMLAudioElement {
  mozPreservesPitch?: boolean;
  webkitPreservesPitch?: boolean;
}

interface TrackSlot {
  mode: BgmMode;
  filename: string;
  status: TrackStatus;
  audio: HTMLAudioElement | null;
  gainFactor: number;
}

interface AudioSettingsData {
  bgmVolume: number;
  sfxVolume: number;
  muted: boolean;
}

interface SoloNote {
  midi: number;
  len: number; // duration in 16th-note steps
  slideFrom?: number; // optional MIDI pitch to slide/hammer-on from
  vibrato?: boolean;
  gain?: number;
}

interface RhythmHit {
  midi: number;
  palmMute: boolean;
  len: number; // duration in 16th-note steps
  gain?: number;
}

interface SynthTrackDef {
  id: SynthTrackId;
  title: string;
  genre: string;
  baseBpm: number;
  guitarStyle: 'crunch' | 'metal';
  bassStyle: 'rock' | 'synth';
  barRoots: readonly number[]; // 8 bars, bass root MIDI
  guitarBarRoots: readonly number[]; // 8 bars, guitar power chord root MIDI
  padChords?: ReadonlyArray<readonly number[]>; // optional 8-bar symphonic / synthwave chords
  arpChords?: ReadonlyArray<readonly number[]>; // optional 8-bar 16th-note arp chord tones
  doubleKickBars: readonly number[]; // bar indices (0..7) with double-bass 16th pedal bursts
  hiHatStyle: 'rock16' | 'cyber16' | 'metal16';
  getRhythmHit: (bar: number, stepInBar: number, rootMidi: number, overdrive: boolean) => RhythmHit | null;
  getBassNote: (bar: number, stepInBar: number, rootMidi: number, overdrive: boolean) => { midi: number; len: number; accent: boolean } | null;
  soloMap: Readonly<Record<number, SoloNote>>;
}

const STAGE_THEME_TO_TRACK: Record<StageTheme, Exclude<SynthTrackId, 'boss_metal'>> = {
  clouds: 'hard_rock',
  canyon: 'symphonic_metal',
  cyber: 'cyber_rock',
  ocean: 'hard_rock',
  lava: 'symphonic_metal',
  orbital: 'cyber_rock',
  space: 'cosmic_synth_rock',
  hive: 'cyber_rock',
  glacier: 'hard_rock',
  rift: 'cosmic_synth_rock',
  solar: 'hard_rock',
  abyss_throne: 'symphonic_metal',
  junkyard: 'hard_rock',
  matrix: 'cyber_rock',
  toxic: 'symphonic_metal',
  blackhole: 'cosmic_synth_rock',
  crimson_nebula: 'symphonic_metal',
  clockwork: 'cyber_rock',
  void_edge: 'symphonic_metal',
  genesis: 'cosmic_synth_rock',
};

const STAGE_TRACK_FALLBACK_ORDER: ReadonlyArray<Exclude<SynthTrackId, 'boss_metal'>> = [
  'hard_rock',
  'symphonic_metal',
  'cyber_rock',
  'cosmic_synth_rock',
];

function getBaseUrl(): string {
  const meta = import.meta as ImportMeta & { env?: { BASE_URL?: string } };
  const raw = meta.env?.BASE_URL ?? './';
  return raw.endsWith('/') ? raw : `${raw}/`;
}

function clamp01(v: number): number {
  if (Number.isNaN(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Generates an asymmetric vacuum-tube guitar distortion transfer curve for WaveShaperNode.
 * Asymmetry introduces warm even-order harmonics alongside crisp odd-order clipping.
 */
function createTubeDistortionCurve(drive: number, asymmetry = 0.16): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const norm = Math.tanh((1 + asymmetry) * drive) || 1;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    const shaped = Math.tanh((x + asymmetry * x * x) * drive) / norm;
    curve[i] = Math.max(-1, Math.min(1, shaped));
  }
  return curve;
}

/**
 * Generates a compact stereo plate/gated reverb impulse response for punchy arcade rock snare & solos.
 */
function createRockReverbImpulse(ctx: AudioContext, durationSec = 0.34, decay = 3.2): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      // Subtle early-reflection density + fast rock gated-plate tail
      const env = Math.pow(1 - t, decay);
      data[i] = (Math.random() * 2 - 1) * env;
    }
  }
  return impulse;
}

// ============================================================================
// 5 Original Arcade Rock & Synthwave Tracks (4 Stage Themes + 176 BPM Boss)
// ============================================================================

const SYNTH_TRACKS: Record<SynthTrackId, SynthTrackDef> = {
  // 1. 高速疾走硬式搖滾 — 154 BPM, E Minor
  hard_rock: {
    id: 'hard_rock',
    title: '疾風蒼穹 (Sky Storm Overdrive)',
    genre: '高速疾走硬式搖滾',
    baseBpm: 154,
    guitarStyle: 'crunch',
    bassStyle: 'rock',
    barRoots: [40, 36, 38, 35, 40, 43, 45, 47],
    guitarBarRoots: [40, 48, 50, 47, 40, 43, 45, 47],
    doubleKickBars: [3, 7],
    hiHatStyle: 'rock16',
    getRhythmHit: (bar, step, root, overdrive) => {
      // Classic arcade hard rock: open power chords on accents + tight palm-muted chugs
      if (bar === 7 && step >= 12) {
        return step % 2 === 0 ? { midi: root + (step === 14 ? 2 : 0), palmMute: false, len: 2, gain: 0.95 } : null;
      }
      if (step === 0) return { midi: root, palmMute: false, len: 3, gain: 1.0 };
      if (step === 3 || step === 4 || step === 5) return { midi: root, palmMute: true, len: 1, gain: 0.72 };
      if (step === 6) return { midi: root, palmMute: false, len: 2, gain: 0.95 };
      if (step === 8 || step === 9) return { midi: root, palmMute: true, len: 1, gain: 0.7 };
      if (step === 10) return { midi: root + (bar % 2 === 0 ? 3 : 2), palmMute: false, len: 2, gain: 0.92 };
      if (step === 12 || step === 14 || (overdrive && (step === 13 || step === 15))) {
        return { midi: root, palmMute: true, len: 1, gain: 0.74 };
      }
      return null;
    },
    getBassNote: (_bar, step, root, overdrive) => {
      if (step % 2 !== 0 && !overdrive) return null;
      const octave = step === 6 || step === 10 || step === 14 ? 12 : 0;
      const accent = step === 0 || step === 6 || step === 10;
      return { midi: root + octave, len: step % 2 === 0 ? 1.8 : 1, accent };
    },
    soloMap: {
      // Section A: Heroic arcade E-minor rock theme
      0: { midi: 76, len: 3, slideFrom: 74, vibrato: true }, // E5
      3: { midi: 79, len: 3 }, // G5
      6: { midi: 81, len: 4, vibrato: true }, // A5
      10: { midi: 79, len: 2 }, // G5
      12: { midi: 78, len: 2 }, // F#5
      14: { midi: 76, len: 2 }, // E5

      16: { midi: 79, len: 3, slideFrom: 76 }, // G5
      19: { midi: 83, len: 3, vibrato: true }, // B5
      22: { midi: 84, len: 4, vibrato: true }, // C6
      26: { midi: 83, len: 2 }, // B5
      28: { midi: 79, len: 4, vibrato: true }, // G5

      32: { midi: 81, len: 3, slideFrom: 79 }, // A5
      35: { midi: 83, len: 3 }, // B5
      38: { midi: 86, len: 4, vibrato: true }, // D6
      42: { midi: 84, len: 2 }, // C6
      44: { midi: 83, len: 2 }, // B5
      46: { midi: 81, len: 2 }, // A5

      48: { midi: 83, len: 6, slideFrom: 81, vibrato: true }, // B5
      54: { midi: 79, len: 2 }, // G5
      56: { midi: 78, len: 4, vibrato: true }, // F#5
      60: { midi: 76, len: 2 }, // E5
      62: { midi: 74, len: 2 }, // D5

      // Section B: Soaring high-register shred solo!
      64: { midi: 88, len: 4, slideFrom: 86, vibrato: true, gain: 1.05 }, // E6
      68: { midi: 86, len: 2 }, // D6
      70: { midi: 83, len: 2 }, // B5
      72: { midi: 81, len: 2 }, // A5
      74: { midi: 79, len: 2 }, // G5
      76: { midi: 81, len: 4, vibrato: true }, // A5

      80: { midi: 83, len: 2 }, // B5
      82: { midi: 86, len: 2 }, // D6
      84: { midi: 88, len: 2 }, // E6
      86: { midi: 86, len: 2 }, // D6
      88: { midi: 83, len: 4, vibrato: true }, // B5
      92: { midi: 79, len: 4 }, // G5

      96: { midi: 81, len: 2 }, // A5
      98: { midi: 83, len: 2 }, // B5
      100: { midi: 84, len: 2 }, // C6
      102: { midi: 86, len: 2 }, // D6
      104: { midi: 88, len: 4, vibrato: true }, // E6
      108: { midi: 86, len: 2 }, // D6
      110: { midi: 84, len: 2 }, // C6

      112: { midi: 83, len: 6, slideFrom: 81, vibrato: true, gain: 1.05 }, // B5
      118: { midi: 81, len: 2 }, // A5
      120: { midi: 83, len: 2 }, // B5
      122: { midi: 86, len: 2 }, // D6
      124: { midi: 88, len: 4, vibrato: true, gain: 1.08 }, // E6 climax
    },
  },

  // 2. 賽博龐克重低音搖滾 — 144 BPM, C# Minor
  cyber_rock: {
    id: 'cyber_rock',
    title: '霓虹超載 (Neon Cyberdrive)',
    genre: '賽博龐克重低音搖滾',
    baseBpm: 144,
    guitarStyle: 'metal',
    bassStyle: 'synth',
    barRoots: [37, 33, 35, 32, 37, 40, 42, 44],
    guitarBarRoots: [49, 45, 47, 44, 49, 52, 42, 44],
    arpChords: [
      [61, 64, 68, 73], // C#m
      [57, 61, 64, 69], // A
      [59, 63, 66, 71], // B
      [56, 59, 63, 68], // G#m
      [61, 64, 68, 73], // C#m
      [64, 68, 71, 76], // E
      [54, 57, 61, 66], // F#m
      [56, 61, 63, 68], // G#sus/5
    ],
    doubleKickBars: [3, 6, 7],
    hiHatStyle: 'cyber16',
    getRhythmHit: (bar, step, root, overdrive) => {
      // Heavy syncopated industrial / cyberpunk power-chord stabs
      if (step === 0) return { midi: root, palmMute: false, len: 2, gain: 1.0 };
      if (step === 2 || step === 3) return { midi: root, palmMute: true, len: 1, gain: 0.72 };
      if (step === 6) return { midi: root, palmMute: false, len: 2, gain: 0.96 };
      if (step === 8 || step === 10) return { midi: root, palmMute: true, len: 1, gain: 0.76 };
      if (step === 11) return { midi: root + (bar % 2 === 0 ? 3 : 2), palmMute: false, len: 2, gain: 0.94 };
      if (step === 14 || (overdrive && step === 15)) {
        return { midi: root, palmMute: true, len: 1, gain: 0.8 };
      }
      return null;
    },
    getBassNote: (_bar, step, root) => {
      // Relentless rolling 16th-note cyberpunk heavy bassline
      const octave = step % 4 === 2 || step === 15 ? 12 : 0;
      const accent = step % 4 === 0 || step === 6 || step === 14;
      return { midi: root + octave, len: 0.95, accent };
    },
    soloMap: {
      // Section A: Cutting neon guitar stabs answering the 16th synth arps
      0: { midi: 73, len: 4, vibrato: true }, // C#5
      6: { midi: 76, len: 2 }, // E5
      8: { midi: 75, len: 2 }, // D#5
      10: { midi: 73, len: 2 }, // C#5
      12: { midi: 71, len: 4, vibrato: true }, // B4

      16: { midi: 73, len: 2 }, // C#5
      18: { midi: 76, len: 2 }, // E5
      20: { midi: 80, len: 4, slideFrom: 78, vibrato: true }, // G#5
      26: { midi: 76, len: 2 }, // E5
      28: { midi: 73, len: 4 }, // C#5

      32: { midi: 75, len: 3, slideFrom: 73 }, // D#5
      35: { midi: 78, len: 3 }, // F#5
      38: { midi: 80, len: 4, vibrato: true }, // G#5
      42: { midi: 78, len: 2 }, // F#5
      44: { midi: 75, len: 4 }, // D#5

      48: { midi: 80, len: 6, slideFrom: 78, vibrato: true }, // G#5
      56: { midi: 78, len: 2 }, // F#5
      58: { midi: 76, len: 2 }, // E5
      60: { midi: 75, len: 4, vibrato: true }, // D#5

      // Section B: High-voltage cyberpunk solo hook
      64: { midi: 85, len: 3, slideFrom: 83, vibrato: true, gain: 1.05 }, // C#6
      67: { midi: 83, len: 3 }, // B5
      70: { midi: 80, len: 4, vibrato: true }, // G#5
      74: { midi: 76, len: 2 }, // E5
      76: { midi: 78, len: 2 }, // F#5
      78: { midi: 80, len: 2 }, // G#5

      80: { midi: 83, len: 4, slideFrom: 80, vibrato: true }, // B5
      84: { midi: 85, len: 2 }, // C#6
      86: { midi: 88, len: 4, vibrato: true }, // E6
      90: { midi: 87, len: 2 }, // D#6
      92: { midi: 85, len: 4, vibrato: true }, // C#6

      96: { midi: 81, len: 2 }, // A5
      98: { midi: 83, len: 2 }, // B5
      100: { midi: 85, len: 2 }, // C#6
      102: { midi: 81, len: 2 }, // A5
      104: { midi: 80, len: 4, vibrato: true }, // G#5
      108: { midi: 78, len: 4 }, // F#5

      112: { midi: 80, len: 4, slideFrom: 78, vibrato: true }, // G#5
      116: { midi: 83, len: 2 }, // B5
      118: { midi: 85, len: 2 }, // C#6
      120: { midi: 87, len: 4, vibrato: true }, // D#6
      124: { midi: 85, len: 4, vibrato: true, gain: 1.08 }, // C#6
    },
  },

  // 3. 史詩交響金屬 — 164 BPM, D Harmonic Minor
  symphonic_metal: {
    id: 'symphonic_metal',
    title: '熾焰神殿 (Crimson Valkyrie)',
    genre: '史詩交響金屬',
    baseBpm: 164,
    guitarStyle: 'metal',
    bassStyle: 'rock',
    barRoots: [38, 34, 36, 33, 38, 43, 46, 45],
    guitarBarRoots: [50, 46, 48, 45, 50, 43, 46, 45],
    padChords: [
      [62, 65, 69], // Dm
      [58, 62, 65], // Bb
      [60, 64, 67], // C
      [57, 61, 64], // A (harmonic minor V!)
      [62, 65, 69], // Dm
      [55, 58, 62], // Gm
      [58, 62, 65], // Bb
      [57, 61, 67], // A7
    ],
    doubleKickBars: [0, 2, 3, 4, 6, 7],
    hiHatStyle: 'metal16',
    getRhythmHit: (_bar, step, root, overdrive) => {
      // Power metal gallop: 8th + two 16ths (0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15)
      const isDownbeat = step % 4 === 0;
      if (isDownbeat) {
        return { midi: root, palmMute: step !== 0 && step !== 8, len: step === 0 ? 2 : 1.5, gain: step === 0 ? 1.0 : 0.85 };
      }
      if (step % 4 === 2 || step % 4 === 3 || overdrive) {
        return { midi: root, palmMute: true, len: 1, gain: 0.72 };
      }
      return null;
    },
    getBassNote: (_bar, step, root) => {
      // Galloping double-time power metal bass
      if (step % 4 === 1) return null;
      const octave = step === 10 || step === 14 ? 12 : 0;
      return { midi: root + octave, len: 1, accent: step % 4 === 0 };
    },
    soloMap: {
      // Section A: Dramatic neoclassical D harmonic minor theme
      0: { midi: 74, len: 4, vibrato: true }, // D5
      4: { midi: 77, len: 2 }, // F5
      6: { midi: 81, len: 4, vibrato: true }, // A5
      10: { midi: 82, len: 2 }, // Bb5
      12: { midi: 81, len: 2 }, // A5
      14: { midi: 79, len: 2 }, // G5

      16: { midi: 77, len: 4, slideFrom: 79, vibrato: true }, // F5
      20: { midi: 74, len: 2 }, // D5
      22: { midi: 82, len: 4, vibrato: true }, // Bb5
      26: { midi: 81, len: 2 }, // A5
      28: { midi: 77, len: 4 }, // F5

      32: { midi: 79, len: 4, slideFrom: 77, vibrato: true }, // G5
      36: { midi: 76, len: 2 }, // E5
      38: { midi: 84, len: 4, vibrato: true }, // C6
      42: { midi: 82, len: 2 }, // Bb5
      44: { midi: 79, len: 2 }, // G5
      46: { midi: 76, len: 2 }, // E5

      48: { midi: 81, len: 4, vibrato: true }, // A5
      52: { midi: 79, len: 2 }, // G5
      54: { midi: 77, len: 2 }, // F5
      56: { midi: 76, len: 4, vibrato: true }, // E5
      60: { midi: 73, len: 4, vibrato: true }, // C#5 (harmonic minor tension!)

      // Section B: Blazing neoclassical arpeggio shred!
      64: { midi: 86, len: 2, gain: 1.05 }, // D6
      66: { midi: 81, len: 2 }, // A5
      68: { midi: 77, len: 2 }, // F5
      70: { midi: 81, len: 2 }, // A5
      72: { midi: 86, len: 2 }, // D6
      74: { midi: 89, len: 4, vibrato: true, gain: 1.08 }, // F6
      78: { midi: 88, len: 2 }, // E6

      80: { midi: 86, len: 2 }, // D6
      82: { midi: 82, len: 2 }, // Bb5
      84: { midi: 79, len: 2 }, // G5
      86: { midi: 82, len: 2 }, // Bb5
      88: { midi: 86, len: 4, vibrato: true }, // D6
      92: { midi: 84, len: 2 }, // C6
      94: { midi: 82, len: 2 }, // Bb5

      96: { midi: 82, len: 4, slideFrom: 81, vibrato: true }, // Bb5
      100: { midi: 81, len: 2 }, // A5
      102: { midi: 79, len: 2 }, // G5
      104: { midi: 77, len: 2 }, // F5
      106: { midi: 79, len: 2 }, // G5
      108: { midi: 81, len: 4, vibrato: true }, // A5

      112: { midi: 85, len: 2, gain: 1.06 }, // C#6
      114: { midi: 81, len: 2 }, // A5
      116: { midi: 85, len: 2 }, // C#6
      118: { midi: 88, len: 2 }, // E6
      120: { midi: 85, len: 2 }, // C#6
      122: { midi: 86, len: 2 }, // D6
      124: { midi: 88, len: 4, vibrato: true, gain: 1.08 }, // E6 -> resolves to D
    },
  },

  // 4. 宇宙合成器搖滾 — 150 BPM, A Minor / C Major Heroic Synthwave Rock
  cosmic_synth_rock: {
    id: 'cosmic_synth_rock',
    title: '星際超音速 (Starlight Hyperdrive)',
    genre: '宇宙合成器搖滾',
    baseBpm: 150,
    guitarStyle: 'crunch',
    bassStyle: 'synth',
    barRoots: [33, 41, 36, 43, 41, 43, 45, 40],
    guitarBarRoots: [45, 41, 48, 43, 41, 43, 45, 40],
    padChords: [
      [57, 60, 64], // Am
      [53, 57, 60], // F
      [60, 64, 67], // C
      [55, 59, 62], // G
      [53, 57, 60], // F
      [55, 59, 62], // G
      [57, 60, 64], // Am
      [52, 56, 59], // E
    ],
    arpChords: [
      [69, 72, 76, 81], // Am
      [65, 69, 72, 77], // F
      [67, 72, 76, 79], // C
      [67, 71, 74, 79], // G
      [65, 69, 72, 77], // F
      [67, 71, 74, 79], // G
      [69, 72, 76, 81], // Am
      [64, 68, 71, 76], // E
    ],
    doubleKickBars: [3, 7],
    hiHatStyle: 'rock16',
    getRhythmHit: (_bar, step, root, overdrive) => {
      // Anthemic open synth-rock chords + driving 8th chugs
      if (step === 0) return { midi: root, palmMute: false, len: 4, gain: 0.96 };
      if (step === 6) return { midi: root, palmMute: false, len: 2, gain: 0.9 };
      if (step === 8) return { midi: root, palmMute: true, len: 1.5, gain: 0.72 };
      if (step === 10) return { midi: root, palmMute: false, len: 2, gain: 0.9 };
      if (step === 12 || step === 14 || (overdrive && step === 15)) {
        return { midi: root, palmMute: true, len: 1, gain: 0.74 };
      }
      return null;
    },
    getBassNote: (_bar, step, root) => {
      // Classic Outrun / Cosmic Synthwave bouncing octave bass
      if (step % 2 !== 0) return null;
      const octave = step % 4 === 2 ? 12 : 0;
      return { midi: root + octave, len: 1.7, accent: step % 4 === 0 };
    },
    soloMap: {
      // Section A: Uplifting starlight synth-rock lead
      0: { midi: 81, len: 4, slideFrom: 79, vibrato: true }, // A5
      4: { midi: 79, len: 2 }, // G5
      6: { midi: 76, len: 4, vibrato: true }, // E5
      10: { midi: 79, len: 2 }, // G5
      12: { midi: 81, len: 4, vibrato: true }, // A5

      16: { midi: 84, len: 4, slideFrom: 81, vibrato: true }, // C6
      20: { midi: 81, len: 2 }, // A5
      22: { midi: 77, len: 4, vibrato: true }, // F5
      26: { midi: 79, len: 2 }, // G5
      28: { midi: 81, len: 4 }, // A5

      32: { midi: 79, len: 3 }, // G5
      35: { midi: 84, len: 3, vibrato: true }, // C6
      38: { midi: 88, len: 4, slideFrom: 86, vibrato: true }, // E6
      42: { midi: 86, len: 2 }, // D6
      44: { midi: 84, len: 4, vibrato: true }, // C6

      48: { midi: 83, len: 6, slideFrom: 81, vibrato: true }, // B5
      54: { midi: 79, len: 2 }, // G5
      56: { midi: 83, len: 4, vibrato: true }, // B5
      60: { midi: 86, len: 4, vibrato: true }, // D6

      // Section B: Heroic twin-lead cosmic climax
      64: { midi: 84, len: 3, vibrato: true, gain: 1.04 }, // C6
      67: { midi: 86, len: 3 }, // D6
      70: { midi: 88, len: 6, vibrato: true, gain: 1.06 }, // E6
      76: { midi: 84, len: 2 }, // C6
      78: { midi: 86, len: 2 }, // D6

      80: { midi: 86, len: 4, slideFrom: 84, vibrato: true }, // D6
      84: { midi: 83, len: 2 }, // B5
      86: { midi: 79, len: 4, vibrato: true }, // G5
      90: { midi: 83, len: 2 }, // B5
      92: { midi: 86, len: 4, vibrato: true }, // D6

      96: { midi: 88, len: 4, slideFrom: 86, vibrato: true, gain: 1.06 }, // E6
      100: { midi: 86, len: 2 }, // D6
      102: { midi: 84, len: 2 }, // C6
      104: { midi: 81, len: 4, vibrato: true }, // A5
      108: { midi: 84, len: 4 }, // C6

      112: { midi: 83, len: 4, vibrato: true }, // B5
      116: { midi: 80, len: 2 }, // G#5
      118: { midi: 83, len: 2 }, // B5
      120: { midi: 88, len: 6, slideFrom: 86, vibrato: true, gain: 1.08 }, // E6
    },
  },

  // 5. 魔王戰重金屬主題曲 — 176 BPM, E Phrygian Dominant / Thrash Metal
  boss_metal: {
    id: 'boss_metal',
    title: '鋼鐵審判 (IRON JUDGMENT)',
    genre: '魔王戰重金屬主題曲',
    baseBpm: 176,
    guitarStyle: 'metal',
    bassStyle: 'rock',
    barRoots: [40, 40, 40, 41, 48, 50, 40, 43],
    guitarBarRoots: [40, 40, 40, 41, 48, 50, 52, 43],
    doubleKickBars: [0, 1, 2, 3, 4, 5, 6, 7], // Full double-bass pedal assault!
    hiHatStyle: 'metal16',
    getRhythmHit: (bar, step, root) => {
      // Bar 0..2: Ferocious E-F-G Phrygian thrash metal chug riff
      if (bar <= 2) {
        if (step === 0) return { midi: 40, palmMute: false, len: 2, gain: 1.05 };
        if (step === 2 || step === 3 || step === 4 || step === 5) return { midi: 40, palmMute: true, len: 1, gain: 0.78 };
        if (step === 6) return { midi: bar === 1 ? 43 : 41, palmMute: false, len: 2, gain: 1.05 }; // F5 or G5 accent!
        if (step === 8 || step === 9) return { midi: 40, palmMute: true, len: 1, gain: 0.78 };
        if (step === 10) return { midi: bar === 2 ? 45 : 41, palmMute: false, len: 2, gain: 1.02 };
        if (step === 12 || step === 13) return { midi: 40, palmMute: true, len: 1, gain: 0.8 };
        if (step === 14) return { midi: bar === 2 ? 43 : 41, palmMute: false, len: 2, gain: 1.05 };
        return null;
      }
      // Bar 3: Chromatic thrash descent turnaround (F -> E -> D# -> B)
      if (bar === 3) {
        if (step === 0) return { midi: 41, palmMute: false, len: 3, gain: 1.06 };
        if (step === 4) return { midi: 40, palmMute: false, len: 3, gain: 1.06 };
        if (step === 8) return { midi: 39, palmMute: false, len: 3, gain: 1.06 };
        if (step === 12 || step === 14) return { midi: 47, palmMute: false, len: 2, gain: 1.08 };
        return { midi: 40, palmMute: true, len: 1, gain: 0.72 };
      }
      // Bar 7: Dramatic chromatic boss breakdown (G -> F# -> F -> B!)
      if (bar === 7) {
        if (step === 0) return { midi: 43, palmMute: false, len: 3, gain: 1.06 };
        if (step === 4) return { midi: 42, palmMute: false, len: 3, gain: 1.06 };
        if (step === 8) return { midi: 41, palmMute: false, len: 3, gain: 1.06 };
        if (step === 12 || step === 14) return { midi: 47, palmMute: false, len: 2, gain: 1.1 };
        return null;
      }
      // Bars 4..6: Relentless machine-gun power metal gallop
      if (step === 0 || step === 6 || step === 10) {
        return { midi: root, palmMute: false, len: 2, gain: 1.04 };
      }
      return { midi: root, palmMute: true, len: 1, gain: 0.76 };
    },
    getBassNote: (bar, step, root) => {
      // Tight heavy metal 16th/8th bass locking with thrash guitar
      if (bar === 3) {
        const m = step < 4 ? 41 : step < 8 ? 40 : step < 12 ? 39 : 35;
        return step % 2 === 0 ? { midi: m, len: 1.5, accent: step % 4 === 0 } : null;
      }
      if (bar === 7) {
        const m = step < 4 ? 43 : step < 8 ? 42 : step < 12 ? 41 : 35;
        return step % 2 === 0 ? { midi: m, len: 1.5, accent: step % 4 === 0 } : null;
      }
      const bassMidi =
        bar <= 2 && (step === 6 || step === 14)
          ? bar === 1 && step === 6
            ? 43
            : 41
          : root;
      const octave = step === 10 ? 12 : 0;
      return { midi: bassMidi + octave, len: 0.9, accent: step % 4 === 0 || step === 6 };
    },
    soloMap: {
      // Section A: Menacing Phrygian Dominant Boss Metal Lead
      0: { midi: 76, len: 3, vibrato: true, gain: 1.06 }, // E5
      3: { midi: 77, len: 3 }, // F5 (Phrygian b2!)
      6: { midi: 80, len: 4, slideFrom: 77, vibrato: true }, // G#5
      10: { midi: 77, len: 2 }, // F5
      12: { midi: 76, len: 2 }, // E5
      14: { midi: 74, len: 2 }, // D5

      16: { midi: 76, len: 2 }, // E5
      18: { midi: 77, len: 2 }, // F5
      20: { midi: 80, len: 2 }, // G#5
      22: { midi: 83, len: 4, slideFrom: 80, vibrato: true }, // B5
      26: { midi: 84, len: 2 }, // C6
      28: { midi: 83, len: 2 }, // B5
      30: { midi: 80, len: 2 }, // G#5

      32: { midi: 81, len: 3, vibrato: true }, // A5
      35: { midi: 80, len: 3 }, // G#5
      38: { midi: 77, len: 4, vibrato: true }, // F5
      42: { midi: 76, len: 2 }, // E5
      44: { midi: 77, len: 2 }, // F5
      46: { midi: 80, len: 2 }, // G#5

      48: { midi: 84, len: 4, slideFrom: 83, vibrato: true, gain: 1.08 }, // C6
      52: { midi: 83, len: 4, vibrato: true }, // B5
      56: { midi: 80, len: 4, vibrato: true }, // G#5
      60: { midi: 83, len: 4, vibrato: true }, // B5

      // Section B: Blistering 176 BPM High-Register Metal Shred Solo!
      64: { midi: 84, len: 2, gain: 1.08 }, // C6
      66: { midi: 83, len: 2 }, // B5
      68: { midi: 84, len: 2 }, // C6
      70: { midi: 88, len: 4, slideFrom: 86, vibrato: true, gain: 1.1 }, // E6
      74: { midi: 86, len: 2 }, // D6
      76: { midi: 84, len: 2 }, // C6
      78: { midi: 83, len: 2 }, // B5

      80: { midi: 86, len: 2, gain: 1.08 }, // D6
      82: { midi: 84, len: 2 }, // C6
      84: { midi: 86, len: 2 }, // D6
      86: { midi: 89, len: 4, slideFrom: 88, vibrato: true, gain: 1.1 }, // F6
      90: { midi: 88, len: 2 }, // E6
      92: { midi: 86, len: 2 }, // D6
      94: { midi: 84, len: 2 }, // C6

      96: { midi: 88, len: 2, gain: 1.1 }, // E6
      98: { midi: 86, len: 2 }, // D6
      100: { midi: 84, len: 2 }, // C6
      102: { midi: 83, len: 2 }, // B5
      104: { midi: 80, len: 2 }, // G#5
      106: { midi: 83, len: 2 }, // B5
      108: { midi: 84, len: 2 }, // C6
      110: { midi: 88, len: 2 }, // E6

      112: { midi: 89, len: 4, slideFrom: 88, vibrato: true, gain: 1.12 }, // F6 scream!
      116: { midi: 88, len: 4, vibrato: true, gain: 1.1 }, // E6
      120: { midi: 87, len: 4, vibrato: true, gain: 1.1 }, // D#6
      124: { midi: 83, len: 4, vibrato: true, gain: 1.12 }, // B5 turnaround
    },
  },
};

export function resolveSynthTrackId(
  mode: BgmMode,
  stageIdx: number,
  stageTheme?: StageTheme
): SynthTrackId {
  if (mode === 'boss') return 'boss_metal';
  const theme = stageTheme ?? STAGES[stageIdx]?.theme;
  if (theme && STAGE_THEME_TO_TRACK[theme]) {
    return STAGE_THEME_TO_TRACK[theme];
  }
  const safeIdx = Math.abs(Math.floor(stageIdx)) % STAGE_TRACK_FALLBACK_ORDER.length;
  return STAGE_TRACK_FALLBACK_ORDER[safeIdx];
}

export class AudioSystem {
  ctx: AudioContext | null = null;
  muted = false;
  bgmVolume = 0.7;
  sfxVolume = 0.8;

  private synthTimer: number | null = null;
  private bgmStep = 0;
  private nextStepTime = 0;
  private bgmMode: BgmMode = 'normal';
  private bgmStageIdx = 0;
  private bgmStageTheme: StageTheme | undefined = undefined;
  private currentSynthTrackId: SynthTrackId = 'hard_rock';
  private bgmActive = false;
  private bgmPaused = false;
  private bgmIsActiveCb: (() => boolean) | null = null;

  // Dynamic situational overdrive state (FEVER & Boss Berserk)
  private bgmFever = false;
  private bgmBossBerserk = false;
  private pendingOverdriveCrash = false;

  // Shared buffers & Web Audio rock rig buses
  private noiseBuffer: AudioBuffer | null = null;
  private bgmMasterGain: GainNode | null = null;
  private rhythmInput: GainNode | null = null;
  private rhythmShaper: WaveShaperNode | null = null;
  private rhythmCabFilter: BiquadFilterNode | null = null;
  private soloInput: GainNode | null = null;
  private soloCabFilter: BiquadFilterNode | null = null;
  private bassBus: GainNode | null = null;
  private bassDriveShaper: WaveShaperNode | null = null;
  private drumBus: GainNode | null = null;
  private drumReverbSend: GainNode | null = null;
  private synthBus: GainNode | null = null;

  // Precomputed WaveShaper distortion curves
  private crunchCurve: Float32Array<ArrayBuffer> | null = null;
  private metalCurve: Float32Array<ArrayBuffer> | null = null;
  private soloCurve: Float32Array<ArrayBuffer> | null = null;
  private bassDriveCurve: Float32Array<ArrayBuffer> | null = null;

  private fadeTimer: number | null = null;
  private activeSource: ActiveBgmSource = 'idle';
  private readonly statusListeners: Array<() => void> = [];

  private readonly tracks: Record<BgmMode, TrackSlot> = {
    normal: {
      mode: 'normal',
      filename: 'bgm_stage.mp3',
      status: 'unknown',
      audio: null,
      gainFactor: 0,
    },
    boss: {
      mode: 'boss',
      filename: 'bgm_boss.mp3',
      status: 'unknown',
      audio: null,
      gainFactor: 0,
    },
  };

  constructor() {
    this.loadSettings();
  }

  onStateChange(listener: () => void): void {
    this.statusListeners.push(listener);
  }

  private notifyStateChange(): void {
    for (const fn of this.statusListeners) fn();
  }

  private loadSettings(): void {
    try {
      const raw = localStorage.getItem(AUDIO_SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AudioSettingsData> | null;
        if (parsed && typeof parsed === 'object') {
          if (typeof parsed.bgmVolume === 'number') this.bgmVolume = clamp01(parsed.bgmVolume);
          if (typeof parsed.sfxVolume === 'number') this.sfxVolume = clamp01(parsed.sfxVolume);
          if (typeof parsed.muted === 'boolean') this.muted = parsed.muted;
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }

  private saveSettings(): void {
    try {
      const data: AudioSettingsData = {
        bgmVolume: this.bgmVolume,
        sfxVolume: this.sfxVolume,
        muted: this.muted,
      };
      localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage write errors
    }
  }

  getActiveBgmSource(): ActiveBgmSource {
    return this.activeSource;
  }

  getTrackStatus(mode: BgmMode): TrackStatus {
    return this.tracks[mode].status;
  }

  getCurrentSynthTrackId(): SynthTrackId {
    return this.currentSynthTrackId;
  }

  getCurrentSynthTrackInfo(): {
    id: SynthTrackId;
    title: string;
    genre: string;
    bpm: number;
    semitoneShift: number;
    overdrive: boolean;
  } {
    const track = SYNTH_TRACKS[this.currentSynthTrackId];
    return {
      id: track.id,
      title: track.title,
      genre: track.genre,
      bpm: Math.round(this.getEffectiveBpm(track)),
      semitoneShift: this.getSemitoneShift(),
      overdrive: this.isOverdriveActive(),
    };
  }

  getBgmIntensity(): BgmIntensityState {
    return {
      fever: this.bgmFever,
      bossBerserk: this.bgmBossBerserk,
    };
  }

  private isOverdriveActive(): boolean {
    return this.bgmFever || this.bgmBossBerserk;
  }

  private getSemitoneShift(): number {
    if (this.bgmFever && this.bgmBossBerserk) return 3;
    if (this.bgmFever || this.bgmBossBerserk) return 2;
    return 0;
  }

  private getTempoMultiplier(): number {
    if (this.bgmFever && this.bgmBossBerserk) return 1.14;
    if (this.bgmFever) return 1.09;
    if (this.bgmBossBerserk) return 1.08;
    return 1.0;
  }

  private getEffectiveBpm(track: SynthTrackDef): number {
    return track.baseBpm * this.getTempoMultiplier();
  }

  /**
   * Synchronizes real-time FEVER and Boss Berserk state with the BGM engine.
   * Safe to call every frame; only updates audio parameters on state transitions.
   */
  syncBgmIntensity(fever: boolean, bossBerserk: boolean): void {
    if (fever === this.bgmFever && bossBerserk === this.bgmBossBerserk) return;
    const wasOverdrive = this.isOverdriveActive();
    this.bgmFever = fever;
    this.bgmBossBerserk = bossBerserk;
    const isOverdrive = this.isOverdriveActive();

    if (isOverdrive && !wasOverdrive && this.bgmActive && !this.bgmPaused) {
      this.pendingOverdriveCrash = true;
    }

    this.applySynthRigTone();
    this.applyMp3PlaybackRate();
    this.notifyStateChange();
  }

  setBgmIntensity(intensity: Partial<BgmIntensityState>): void {
    this.syncBgmIntensity(
      intensity.fever ?? this.bgmFever,
      intensity.bossBerserk ?? this.bgmBossBerserk
    );
  }

  setBgmVolume(vol: number): void {
    this.bgmVolume = clamp01(vol);
    this.applyTrackVolumes();
    this.saveSettings();
    this.notifyStateChange();
  }

  setSfxVolume(vol: number): void {
    this.sfxVolume = clamp01(vol);
    this.saveSettings();
    this.notifyStateChange();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyTrackVolumes();
    this.saveSettings();
    this.notifyStateChange();
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private applyTrackVolumes(): void {
    const master = this.muted ? 0 : this.bgmVolume;
    for (const mode of ['normal', 'boss'] as BgmMode[]) {
      const slot = this.tracks[mode];
      if (slot.audio) {
        slot.audio.volume = clamp01(slot.gainFactor * master);
      }
    }
    if (this.bgmMasterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.bgmMasterGain.gain.cancelScheduledValues(now);
      this.bgmMasterGain.gain.setTargetAtTime(master * 0.72, now, 0.015);
    }
  }

  private applyMp3PlaybackRate(): void {
    const rate =
      this.bgmFever && this.bgmBossBerserk
        ? 1.1
        : this.bgmFever || this.bgmBossBerserk
          ? 1.06
          : 1.0;
    for (const mode of ['normal', 'boss'] as BgmMode[]) {
      const audio = this.tracks[mode].audio as HTMLAudioElementWithPitch | null;
      if (!audio) continue;
      try {
        audio.playbackRate = rate;
        if ('preservesPitch' in audio) audio.preservesPitch = false;
        if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = false;
        if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = false;
      } catch {
        // Ignore browser restrictions on playbackRate/preservesPitch
      }
    }
  }

  private applySynthRigTone(): void {
    if (!this.ctx || !this.rhythmShaper || !this.rhythmCabFilter || !this.soloCabFilter) return;
    const track = SYNTH_TRACKS[this.currentSynthTrackId];
    const overdrive = this.isOverdriveActive();
    const useMetalCurve = track.guitarStyle === 'metal' || overdrive;
    this.rhythmShaper.curve = useMetalCurve ? this.metalCurve : this.crunchCurve;

    const now = this.ctx.currentTime;
    const targetRhythmCut = overdrive ? 4450 : track.guitarStyle === 'metal' ? 3900 : 3550;
    const targetSoloCut = overdrive ? 5400 : 4750;
    this.rhythmCabFilter.frequency.setTargetAtTime(targetRhythmCut, now, 0.04);
    this.soloCabFilter.frequency.setTargetAtTime(targetSoloCut, now, 0.04);
  }

  private setupRockRig(ctx: AudioContext): void {
    this.crunchCurve = createTubeDistortionCurve(9.0, 0.19);
    this.metalCurve = createTubeDistortionCurve(19.5, 0.12);
    this.soloCurve = createTubeDistortionCurve(13.5, 0.23);
    this.bassDriveCurve = createTubeDistortionCurve(3.4, 0.1);

    // Master BGM Bus + Arcade Punch Compressor
    const masterGain = ctx.createGain();
    masterGain.gain.value = (this.muted ? 0 : this.bgmVolume) * 0.72;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 12;
    compressor.ratio.value = 4.2;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.14;
    masterGain.connect(compressor);
    compressor.connect(ctx.destination);
    this.bgmMasterGain = masterGain;

    // 1) Rhythm Electric Guitar Amp + 4x12 Cabinet Bus
    const rInput = ctx.createGain();
    rInput.gain.value = 1.0;
    const rShaper = ctx.createWaveShaper();
    rShaper.curve = this.crunchCurve;
    rShaper.oversample = '2x';
    const rHighpass = ctx.createBiquadFilter();
    rHighpass.type = 'highpass';
    rHighpass.frequency.value = 95;
    const rMid = ctx.createBiquadFilter();
    rMid.type = 'peaking';
    rMid.frequency.value = 1520;
    rMid.Q.value = 1.15;
    rMid.gain.value = 4.5;
    const rCab = ctx.createBiquadFilter();
    rCab.type = 'lowpass';
    rCab.frequency.value = 3650;
    rCab.Q.value = 1.05;
    const rOut = ctx.createGain();
    rOut.gain.value = 0.34;
    rInput.connect(rShaper);
    rShaper.connect(rHighpass);
    rHighpass.connect(rMid);
    rMid.connect(rCab);
    rCab.connect(rOut);
    rOut.connect(masterGain);
    this.rhythmInput = rInput;
    this.rhythmShaper = rShaper;
    this.rhythmCabFilter = rCab;

    // 2) Lead Solo Guitar Amp + Presence + Arena Slapback Delay Bus
    const sInput = ctx.createGain();
    sInput.gain.value = 1.0;
    const sShaper = ctx.createWaveShaper();
    sShaper.curve = this.soloCurve;
    sShaper.oversample = '2x';
    const sHighpass = ctx.createBiquadFilter();
    sHighpass.type = 'highpass';
    sHighpass.frequency.value = 210;
    const sPresence = ctx.createBiquadFilter();
    sPresence.type = 'peaking';
    sPresence.frequency.value = 2350;
    sPresence.Q.value = 1.35;
    sPresence.gain.value = 5.5;
    const sCab = ctx.createBiquadFilter();
    sCab.type = 'lowpass';
    sCab.frequency.value = 4750;
    sCab.Q.value = 0.9;
    const sOut = ctx.createGain();
    sOut.gain.value = 0.31;

    sInput.connect(sShaper);
    sShaper.connect(sHighpass);
    sHighpass.connect(sPresence);
    sPresence.connect(sCab);
    sCab.connect(sOut);
    sOut.connect(masterGain);

    // Arena Solo Delay Send
    const sDelay = ctx.createDelay(0.5);
    sDelay.delayTime.value = 0.185;
    const sDelayFilter = ctx.createBiquadFilter();
    sDelayFilter.type = 'lowpass';
    sDelayFilter.frequency.value = 2700;
    const sDelayFb = ctx.createGain();
    sDelayFb.gain.value = 0.27;
    const sDelayWet = ctx.createGain();
    sDelayWet.gain.value = 0.22;
    sCab.connect(sDelay);
    sDelay.connect(sDelayFilter);
    sDelayFilter.connect(sDelayFb);
    sDelayFb.connect(sDelay);
    sDelayFilter.connect(sDelayWet);
    sDelayWet.connect(masterGain);

    this.soloInput = sInput;
    this.soloCabFilter = sCab;

    // 3) Rock Bass Bus (Clean Sub + Driven Mid-Bass Growl)
    const bassBus = ctx.createGain();
    bassBus.gain.value = 0.72;
    bassBus.connect(masterGain);
    this.bassBus = bassBus;

    const bassShaper = ctx.createWaveShaper();
    bassShaper.curve = this.bassDriveCurve;
    bassShaper.oversample = '2x';
    const bassMidOut = ctx.createGain();
    bassMidOut.gain.value = 0.56;
    bassShaper.connect(bassMidOut);
    bassMidOut.connect(bassBus);
    this.bassDriveShaper = bassShaper;

    // 4) Rock Drum Kit Bus + Plate/Gated Snare Reverb Send
    const drumBus = ctx.createGain();
    drumBus.gain.value = 0.95;
    drumBus.connect(masterGain);
    this.drumBus = drumBus;

    const revSend = ctx.createGain();
    revSend.gain.value = 0.34;
    if (typeof ctx.createConvolver === 'function') {
      try {
        const convolver = ctx.createConvolver();
        convolver.buffer = createRockReverbImpulse(ctx, 0.34, 3.1);
        const revHp = ctx.createBiquadFilter();
        revHp.type = 'highpass';
        revHp.frequency.value = 380;
        const revLp = ctx.createBiquadFilter();
        revLp.type = 'lowpass';
        revLp.frequency.value = 4600;
        revSend.connect(convolver);
        convolver.connect(revHp);
        revHp.connect(revLp);
        revLp.connect(masterGain);
      } catch {
        revSend.connect(masterGain);
      }
    } else {
      revSend.connect(masterGain);
    }
    this.drumReverbSend = revSend;

    // 5) Synthwave Arpeggio & Symphonic Pad Bus
    const synthBus = ctx.createGain();
    synthBus.gain.value = 0.54;
    synthBus.connect(masterGain);
    this.synthBus = synthBus;
  }

  init(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        // 1.2s white noise buffer for snare reverb tails, open hi-hats, crash cymbals & SFX
        const len = Math.floor(this.ctx.sampleRate * 1.2);
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        this.setupRockRig(this.ctx);
        this.applySynthRigTone();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  preloadBgm(): void {
    this.probeTrack('normal');
    this.probeTrack('boss');
  }

  private probeTrack(mode: BgmMode): void {
    const slot = this.tracks[mode];
    if (slot.status !== 'unknown') return;
    if (typeof Audio === 'undefined') {
      slot.status = 'missing';
      return;
    }

    slot.status = 'loading';
    const audio = new Audio();
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = 0;
    slot.audio = audio;

    const onReady = () => {
      if (slot.status === 'available') return;
      slot.status = 'available';
      // 若正在以合成音播放同一曲目模式，立即平滑切換為 MP3
      if (
        this.bgmActive &&
        !this.bgmPaused &&
        this.bgmMode === mode &&
        this.activeSource !== 'mp3'
      ) {
        this.playMp3WithCrossfade(mode);
      }
      this.notifyStateChange();
    };

    const onFail = () => {
      if (slot.status === 'available') return;
      slot.status = 'missing';
      slot.audio = null;
      slot.gainFactor = 0;
    };

    audio.addEventListener('canplaythrough', onReady, { once: true });
    audio.addEventListener('loadeddata', onReady, { once: true });
    audio.addEventListener('error', onFail, { once: true });
    audio.src = `${getBaseUrl()}audio/${slot.filename}`;
    if (typeof audio.load === 'function') {
      audio.load();
    }
  }

  private clearFadeTimer(): void {
    if (this.fadeTimer !== null) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
  }

  private startCrossfade(
    incoming: TrackSlot | null,
    outgoing: TrackSlot | null,
    durationMs: number
  ): void {
    this.clearFadeTimer();

    const startOutGain = outgoing ? outgoing.gainFactor : 0;
    const startInGain = incoming ? incoming.gainFactor : 0;
    const stepMs = 20;
    const totalSteps = Math.max(1, Math.round(durationMs / stepMs));
    let step = 0;

    this.fadeTimer = window.setInterval(() => {
      step++;
      const t = Math.min(1, step / totalSteps);
      if (incoming) {
        incoming.gainFactor = startInGain + (1 - startInGain) * t;
      }
      if (outgoing) {
        outgoing.gainFactor = startOutGain * (1 - t);
      }
      this.applyTrackVolumes();

      if (t >= 1) {
        if (outgoing && outgoing.audio) {
          outgoing.audio.pause();
          outgoing.audio.currentTime = 0;
          outgoing.gainFactor = 0;
        }
        this.clearFadeTimer();
      }
    }, stepMs);
  }

  private playMp3WithCrossfade(mode: BgmMode): void {
    const incoming = this.tracks[mode];
    const otherMode: BgmMode = mode === 'boss' ? 'normal' : 'boss';
    const outgoing = this.tracks[otherMode];

    if (!incoming.audio || incoming.status !== 'available') {
      this.startSynthBgm(
        mode,
        this.bgmStageIdx,
        this.bgmIsActiveCb || (() => true),
        this.bgmStageTheme
      );
      return;
    }

    this.stopSynthBgm();

    const isOutgoingPlaying = !!(outgoing.audio && !outgoing.audio.paused && outgoing.gainFactor > 0);
    if (incoming.audio.paused) {
      incoming.audio.currentTime = 0;
      incoming.gainFactor = 0;
    }
    this.applyMp3PlaybackRate();
    this.applyTrackVolumes();

    const playPromise = incoming.audio.play();
    const onPlayStarted = () => {
      this.activeSource = 'mp3';
      this.startCrossfade(incoming, isOutgoingPlaying ? outgoing : null, BOSS_CROSSFADE_MS);
      this.notifyStateChange();
    };

    if (playPromise && typeof playPromise.then === 'function') {
      playPromise.then(onPlayStarted).catch(() => {
        // 瀏覽器自動播放或解碼失敗時無縫退回合成音
        incoming.gainFactor = 0;
        this.applyTrackVolumes();
        if (this.bgmActive && this.bgmMode === mode) {
          this.startSynthBgm(
            mode,
            this.bgmStageIdx,
            this.bgmIsActiveCb || (() => true),
            this.bgmStageTheme
          );
        }
      });
    } else {
      onPlayStarted();
    }
  }

  playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'square',
    vol = 0.08,
    timeOffset = 0,
    channel: AudioChannel = 'sfx'
  ): void {
    if (this.muted || !this.ctx) return;
    const chVol = channel === 'bgm' ? this.bgmVolume : this.sfxVolume;
    const scaledVol = vol * chVol;
    if (scaledVol <= 0.0005) return;

    const now = this.ctx.currentTime + timeOffset;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(scaledVol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playNoise(
    duration: number,
    vol = 0.08,
    highpass = 1000,
    channel: AudioChannel = 'sfx'
  ): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const chVol = channel === 'bgm' ? this.bgmVolume : this.sfxVolume;
    const scaledVol = vol * chVol;
    if (scaledVol <= 0.0005) return;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = highpass;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(scaledVol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + duration);
  }

  // ==========================================================================
  // Realistic Arcade Rock & Synthwave Instrument Synthesizers
  // ==========================================================================

  /**
   * Distorted Electric Guitar Power Chord (Root + Perfect 5th + Octave)
   * Fed simultaneously into the WaveShaperNode amp rig for authentic intermodulation crunch.
   */
  private triggerPowerChord(
    time: number,
    rootMidi: number,
    durationSec: number,
    palmMute: boolean,
    velocity = 1.0
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.rhythmInput) return;

    const rootFreq = midiToFreq(rootMidi);
    const fifthFreq = rootFreq * 1.498307; // Perfect 5th
    const octaveFreq = rootFreq * 2.0;

    const dur = palmMute ? Math.min(0.11, Math.max(0.065, durationSec * 0.72)) : Math.max(0.14, durationSec);

    const chordFilter = ctx.createBiquadFilter();
    chordFilter.type = 'lowpass';
    if (palmMute) {
      chordFilter.frequency.setValueAtTime(2200, time);
      chordFilter.frequency.exponentialRampToValueAtTime(480, time + dur);
      chordFilter.Q.value = 1.8;
    } else {
      chordFilter.frequency.setValueAtTime(3800, time);
      chordFilter.frequency.exponentialRampToValueAtTime(2150, time + dur);
      chordFilter.Q.value = 0.85;
    }

    const env = ctx.createGain();
    const peak = (palmMute ? 0.56 : 0.44) * velocity;
    env.gain.setValueAtTime(0.0008, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.005);
    if (palmMute) {
      env.gain.exponentialRampToValueAtTime(0.001, time + dur);
    } else {
      env.gain.setValueAtTime(peak * 0.84, time + Math.min(0.04, dur * 0.35));
      env.gain.exponentialRampToValueAtTime(0.001, time + dur + 0.03);
    }

    chordFilter.connect(env);
    env.connect(this.rhythmInput);

    const voices: Array<{ freq: number; type: OscillatorType; detune: number; gain: number }> = [
      { freq: rootFreq, type: 'sawtooth', detune: -5, gain: 0.62 },
      { freq: fifthFreq, type: 'sawtooth', detune: 4, gain: 0.52 },
      { freq: octaveFreq, type: palmMute ? 'triangle' : 'sawtooth', detune: 6, gain: palmMute ? 0.2 : 0.32 },
    ];

    const stopAt = time + dur + 0.04;
    for (const v of voices) {
      const osc = ctx.createOscillator();
      const vGain = ctx.createGain();
      osc.type = v.type;
      osc.frequency.setValueAtTime(v.freq, time);
      osc.detune.setValueAtTime(v.detune, time);
      vGain.gain.value = v.gain;
      osc.connect(vGain);
      vGain.connect(chordFilter);
      osc.start(time);
      osc.stop(stopAt);
    }

    // Subtle plectrum pick-attack transient
    if (this.noiseBuffer) {
      const pick = ctx.createBufferSource();
      pick.buffer = this.noiseBuffer;
      const pickBp = ctx.createBiquadFilter();
      pickBp.type = 'bandpass';
      pickBp.frequency.value = palmMute ? 1900 : 2800;
      pickBp.Q.value = 1.4;
      const pickGain = ctx.createGain();
      pickGain.gain.setValueAtTime(0.22 * velocity, time);
      pickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.011);
      pick.connect(pickBp);
      pickBp.connect(pickGain);
      pickGain.connect(this.rhythmInput);
      pick.start(time);
      pick.stop(time + 0.014);
    }
  }

  /**
   * High-Register Distorted Electric Guitar Solo with Hammer-On Slide & Delayed Vibrato.
   */
  private triggerGuitarSolo(
    time: number,
    midi: number,
    durationSec: number,
    options: { slideFrom?: number; vibrato?: boolean; gain?: number } = {}
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.soloInput) return;

    const targetFreq = midiToFreq(midi);
    const dur = Math.max(0.08, durationSec);
    const velocity = options.gain ?? 1.0;

    const env = ctx.createGain();
    const peak = 0.42 * velocity;
    env.gain.setValueAtTime(0.0008, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.008);
    env.gain.setValueAtTime(peak * 0.86, time + Math.min(0.05, dur * 0.4));
    env.gain.exponentialRampToValueAtTime(0.001, time + dur + 0.045);

    const toneFilter = ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.frequency.setValueAtTime(5200, time);
    toneFilter.frequency.exponentialRampToValueAtTime(2900, time + dur);

    toneFilter.connect(env);
    env.connect(this.soloInput);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const g1 = ctx.createGain();
    const g2 = ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'square';
    g1.gain.value = 0.68;
    g2.gain.value = 0.28;

    const startFreq = options.slideFrom !== undefined ? midiToFreq(options.slideFrom) : targetFreq * 0.992;
    const slideDur = options.slideFrom !== undefined ? Math.min(0.045, dur * 0.35) : 0.012;

    osc1.frequency.setValueAtTime(startFreq, time);
    osc1.frequency.exponentialRampToValueAtTime(targetFreq, time + slideDur);
    osc2.frequency.setValueAtTime(startFreq, time);
    osc2.frequency.exponentialRampToValueAtTime(targetFreq, time + slideDur);

    osc1.detune.setValueAtTime(-4, time);
    osc2.detune.setValueAtTime(5, time);

    const stopAt = time + dur + 0.055;

    // Singing lead vibrato on sustained solo notes
    if (options.vibrato && dur >= 0.16) {
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 5.9;
      const vibDelay = Math.min(0.08, dur * 0.3);
      lfoGain.gain.setValueAtTime(0, time);
      lfoGain.gain.setValueAtTime(0, time + vibDelay);
      lfoGain.gain.linearRampToValueAtTime(24, time + vibDelay + 0.08);
      lfo.connect(lfoGain);
      lfoGain.connect(osc1.detune);
      lfoGain.connect(osc2.detune);
      lfo.start(time);
      lfo.stop(stopAt);
    }

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(toneFilter);
    g2.connect(toneFilter);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
  }

  /**
   * Heavy Punchy Rock & Synthwave Bassline (Clean Sub Layer + Overdriven Picked Mid-Bass).
   */
  private triggerRockBass(
    time: number,
    midi: number,
    durationSec: number,
    style: 'rock' | 'synth',
    accent: boolean
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.bassBus || !this.bassDriveShaper) return;

    const freq = midiToFreq(midi);
    const dur = Math.max(0.06, durationSec);
    const vel = accent ? 1.0 : 0.78;

    // Layer 1: Tight Sub-Bass weight
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = freq < 62 ? 'sine' : 'triangle';
    subOsc.frequency.setValueAtTime(freq, time);
    subGain.gain.setValueAtTime(0.001, time);
    subGain.gain.linearRampToValueAtTime(0.46 * vel, time + 0.005);
    subGain.gain.exponentialRampToValueAtTime(0.001, time + dur + 0.02);
    subOsc.connect(subGain);
    subGain.connect(this.bassBus);
    subOsc.start(time);
    subOsc.stop(time + dur + 0.025);

    // Layer 2: Picked / Synth Resonant Mid-Bass Growl through Bass Amp Drive
    const midOsc = ctx.createOscillator();
    const midFilter = ctx.createBiquadFilter();
    const midGain = ctx.createGain();
    midOsc.type = 'sawtooth';
    midOsc.frequency.setValueAtTime(freq, time);
    midFilter.type = 'lowpass';
    midFilter.Q.value = style === 'synth' ? 3.4 : 1.7;
    const filterStart = style === 'synth' ? (accent ? 2300 : 1450) : accent ? 1350 : 880;
    const filterEnd = style === 'synth' ? 240 : 210;
    midFilter.frequency.setValueAtTime(filterStart, time);
    midFilter.frequency.exponentialRampToValueAtTime(filterEnd, time + dur);

    midGain.gain.setValueAtTime(0.001, time);
    midGain.gain.linearRampToValueAtTime((style === 'synth' ? 0.34 : 0.3) * vel, time + 0.004);
    midGain.gain.exponentialRampToValueAtTime(0.001, time + dur + 0.015);

    midOsc.connect(midFilter);
    midFilter.connect(midGain);
    midGain.connect(this.bassDriveShaper);
    midOsc.start(time);
    midOsc.stop(time + dur + 0.02);
  }

  /**
   * Punchy Rock Kick Drum with Beater Click (supports crisp 16th-note double-bass pedal).
   */
  private triggerRockKick(time: number, velocity = 1.0, doublePedal = false): void {
    const ctx = this.ctx;
    if (!ctx || !this.drumBus) return;

    const decay = doublePedal ? 0.095 : 0.14;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(doublePedal ? 170 : 155, time);
    osc.frequency.exponentialRampToValueAtTime(48, time + 0.038);
    osc.frequency.exponentialRampToValueAtTime(32, time + decay);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.72 * velocity, time + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.001, time + decay);

    osc.connect(gain);
    gain.connect(this.drumBus);
    osc.start(time);
    osc.stop(time + decay + 0.01);

    // Metal / Rock beater click transient so double-kick cuts cleanly through distorted guitars
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(520, time);
    clickOsc.frequency.exponentialRampToValueAtTime(95, time + 0.016);
    clickGain.gain.setValueAtTime(0.24 * velocity, time);
    clickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.018);
    clickOsc.connect(clickGain);
    clickGain.connect(this.drumBus);
    clickOsc.start(time);
    clickOsc.stop(time + 0.02);

    if (this.noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 3400;
      bp.Q.value = 1.6;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.18 * velocity, time);
      ng.gain.exponentialRampToValueAtTime(0.001, time + 0.012);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.drumBus);
      n.start(time);
      n.stop(time + 0.014);
    }
  }

  /**
   * Punchy Arcade Rock Snare with Shell Crack + Snare Wire Snap + Gated Noise Reverb Tail.
   */
  private triggerRockSnare(time: number, velocity = 1.0): void {
    const ctx = this.ctx;
    if (!ctx || !this.drumBus || !this.noiseBuffer) return;

    // 1. Snare shell body crack
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(235, time);
    bodyOsc.frequency.exponentialRampToValueAtTime(122, time + 0.075);
    bodyGain.gain.setValueAtTime(0.38 * velocity, time);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.095);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(this.drumBus);
    bodyOsc.start(time);
    bodyOsc.stop(time + 0.1);

    // 2. Crisp snare wire snap
    const snapSrc = ctx.createBufferSource();
    snapSrc.buffer = this.noiseBuffer;
    const snapHp = ctx.createBiquadFilter();
    snapHp.type = 'highpass';
    snapHp.frequency.value = 1350;
    const snapPeak = ctx.createBiquadFilter();
    snapPeak.type = 'peaking';
    snapPeak.frequency.value = 2900;
    snapPeak.gain.value = 4.5;
    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(0.46 * velocity, time);
    snapGain.gain.exponentialRampToValueAtTime(0.001, time + 0.145);

    snapSrc.connect(snapHp);
    snapHp.connect(snapPeak);
    snapPeak.connect(snapGain);
    snapGain.connect(this.drumBus);
    if (this.drumReverbSend) {
      snapGain.connect(this.drumReverbSend);
    }
    snapSrc.start(time);
    snapSrc.stop(time + 0.155);

    // 3. Classic 80s/90s Arcade Rock Gated Noise Reverb Tail (噪訊殘響)
    const tailSrc = ctx.createBufferSource();
    tailSrc.buffer = this.noiseBuffer;
    const tailBp = ctx.createBiquadFilter();
    tailBp.type = 'bandpass';
    tailBp.frequency.value = 1750;
    tailBp.Q.value = 0.7;
    const tailGain = ctx.createGain();
    tailGain.gain.setValueAtTime(0.001, time);
    tailGain.gain.linearRampToValueAtTime(0.18 * velocity, time + 0.018);
    tailGain.gain.exponentialRampToValueAtTime(0.001, time + 0.23);
    tailSrc.connect(tailBp);
    tailBp.connect(tailGain);
    tailGain.connect(this.drumBus);
    tailSrc.start(time);
    tailSrc.stop(time + 0.24);
  }

  /**
   * Rapid 16th-note Hi-hat (Closed & Open) with Metallic Shimmer.
   */
  private triggerRockHiHat(time: number, velocity = 0.7, open = false): void {
    const ctx = this.ctx;
    if (!ctx || !this.drumBus || !this.noiseBuffer) return;

    const dur = open ? 0.19 : 0.036;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = open ? 6800 : 8200;
    const shimmer = ctx.createBiquadFilter();
    shimmer.type = 'peaking';
    shimmer.frequency.value = 10400;
    shimmer.Q.value = 1.6;
    shimmer.gain.value = 5.0;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime((open ? 0.21 : 0.17) * velocity, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    src.connect(hp);
    hp.connect(shimmer);
    shimmer.connect(gain);
    gain.connect(this.drumBus);
    src.start(time);
    src.stop(time + dur + 0.01);
  }

  /**
   * Explosive Rock Crash Cymbal for Phrase Downbeats, Boss Intros & Overdrive Transitions.
   */
  private triggerRockCrash(time: number, velocity = 0.85): void {
    const ctx = this.ctx;
    if (!ctx || !this.drumBus || !this.noiseBuffer) return;

    const dur = 0.68;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 4600;
    const peak = ctx.createBiquadFilter();
    peak.type = 'peaking';
    peak.frequency.value = 8200;
    peak.gain.value = 4.0;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.28 * velocity, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    src.connect(hp);
    hp.connect(peak);
    peak.connect(gain);
    gain.connect(this.drumBus);
    if (this.drumReverbSend) {
      gain.connect(this.drumReverbSend);
    }
    src.start(time);
    src.stop(time + dur + 0.02);
  }

  /**
   * Rock Rack/Floor Tom for Energetic End-of-Bar Drum Fills.
   */
  private triggerRockTom(time: number, freq: number, velocity = 0.85): void {
    const ctx = this.ctx;
    if (!ctx || !this.drumBus) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 1.4, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.72, time + 0.13);
    gain.gain.setValueAtTime(0.38 * velocity, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);

    osc.connect(gain);
    gain.connect(this.drumBus);
    if (this.drumReverbSend) {
      gain.connect(this.drumReverbSend);
    }
    osc.start(time);
    osc.stop(time + 0.16);
  }

  /**
   * Cyberpunk & Cosmic Synthwave Resonant 16th-Note Arpeggio Pluck.
   */
  private triggerSynthArp(time: number, midi: number, durationSec: number, velocity = 0.7): void {
    const ctx = this.ctx;
    if (!ctx || !this.synthBus) return;

    const freq = midiToFreq(midi);
    const dur = Math.max(0.06, durationSec);
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.Q.value = 3.2;
    filter.frequency.setValueAtTime(3400, time);
    filter.frequency.exponentialRampToValueAtTime(620, time + dur);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.18 * velocity, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur + 0.02);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.synthBus);
    osc.start(time);
    osc.stop(time + dur + 0.025);
  }

  /**
   * Epic Symphonic Brass / Cosmic Synthwave Swelling Pad Chord.
   */
  private triggerSymphonicPad(time: number, midiNotes: readonly number[], durationSec: number, velocity = 0.65): void {
    const ctx = this.ctx;
    if (!ctx || !this.synthBus) return;

    const dur = Math.max(0.35, durationSec);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, time);
    filter.frequency.linearRampToValueAtTime(2450, time + Math.min(0.28, dur * 0.35));
    filter.frequency.exponentialRampToValueAtTime(1100, time + dur);
    filter.Q.value = 1.2;

    const env = ctx.createGain();
    const peak = 0.14 * velocity;
    env.gain.setValueAtTime(0.001, time);
    env.gain.linearRampToValueAtTime(peak, time + Math.min(0.12, dur * 0.25));
    env.gain.setValueAtTime(peak * 0.85, time + dur * 0.72);
    env.gain.exponentialRampToValueAtTime(0.001, time + dur + 0.08);

    filter.connect(env);
    env.connect(this.synthBus);

    const stopAt = time + dur + 0.1;
    for (let i = 0; i < midiNotes.length; i++) {
      const freq = midiToFreq(midiNotes[i]);
      for (const det of [-6, 6]) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, time);
        osc.detune.setValueAtTime(det, time);
        osc.connect(filter);
        osc.start(time);
        osc.stop(stopAt);
      }
    }
  }

  // ==========================================================================
  // Lookahead Step Sequencer (Sample-Accurate Timing + Instant Tempo/Key Shift)
  // ==========================================================================

  private scheduleSynthStep(step: number, time: number, stepDur: number): void {
    const track = SYNTH_TRACKS[this.currentSynthTrackId];
    const bar = Math.floor(step / 16) % 8;
    const stepInBar = step % 16;
    const shift = this.getSemitoneShift();
    const overdrive = this.isOverdriveActive();

    // Instant hype crash when FEVER or Boss Berserk engages!
    if (this.pendingOverdriveCrash) {
      this.pendingOverdriveCrash = false;
      this.triggerRockCrash(time, 0.98);
    }

    // 1) Rhythm Electric Guitar (WaveShaper Power Chords + Palm-Muted Chugs)
    const guitarRoot = track.guitarBarRoots[bar];
    const rhythmHit = track.getRhythmHit(bar, stepInBar, guitarRoot, overdrive);
    if (rhythmHit) {
      this.triggerPowerChord(
        time,
        rhythmHit.midi + shift,
        rhythmHit.len * stepDur,
        rhythmHit.palmMute,
        (rhythmHit.gain ?? 0.9) * (overdrive ? 1.08 : 1.0)
      );
    }

    // 2) Punchy Heavy Bassline
    const bassRoot = track.barRoots[bar];
    const bassNote = track.getBassNote(bar, stepInBar, bassRoot, overdrive);
    if (bassNote) {
      this.triggerRockBass(
        time,
        bassNote.midi + shift,
        bassNote.len * stepDur,
        track.bassStyle,
        bassNote.accent || overdrive
      );
    }

    // 3) High-Register Distorted Guitar Solo
    const soloNote = track.soloMap[step];
    if (soloNote) {
      this.triggerGuitarSolo(time, soloNote.midi + shift, soloNote.len * stepDur, {
        slideFrom: soloNote.slideFrom !== undefined ? soloNote.slideFrom + shift : undefined,
        vibrato: soloNote.vibrato,
        gain: (soloNote.gain ?? 1.0) * (overdrive ? 1.08 : 1.0),
      });
    }

    // 4) Optional Symphonic Brass/String Pad (on bar starts)
    if (track.padChords && stepInBar === 0) {
      const chord = track.padChords[bar];
      if (chord) {
        const transposed = chord.map((m) => m + shift);
        this.triggerSymphonicPad(time, transposed, stepDur * 15.5, overdrive ? 0.78 : 0.65);
      }
    }

    // 5) Optional Cyberpunk / Cosmic Synthwave 16th-Note Arpeggio
    if (track.arpChords) {
      const arpNotes = track.arpChords[bar];
      if (arpNotes && arpNotes.length > 0) {
        const arpPattern = [0, 1, 2, 3, 2, 1, 3, 2];
        const noteIdx = arpPattern[stepInBar % arpPattern.length] % arpNotes.length;
        const arpMidi = arpNotes[noteIdx] + shift;
        const arpVel = stepInBar % 4 === 0 ? 0.82 : stepInBar % 2 === 0 ? 0.62 : 0.45;
        this.triggerSynthArp(time, arpMidi, stepDur * 0.95, arpVel * (overdrive ? 1.1 : 1.0));
      }
    }

    // 6) Rock Drum Kit (Double-Pedal Kick, Gated Reverb Snare, 16th Hi-Hat, Crashes & Tom Fills)
    const isPhraseEndFill = (bar === 3 || bar === 7) && stepInBar >= 12;
    const isDoubleKickBar = overdrive || track.doubleKickBars.includes(bar);

    // Crash cymbal on major downbeats (bar 0, bar 4, and bar 2/6 during boss or overdrive)
    if (stepInBar === 0 && (bar === 0 || bar === 4 || ((track.id === 'boss_metal' || overdrive) && bar % 2 === 0))) {
      this.triggerRockCrash(time, bar === 0 || bar === 4 ? 0.92 : 0.72);
    }

    if (isPhraseEndFill) {
      // Energetic arcade rock tom + snare fill leading into the next 4-bar phrase
      const fillToms = [210, 175, 145, 118];
      const tomFreq = fillToms[stepInBar - 12];
      this.triggerRockTom(time, tomFreq, 0.92);
      if (stepInBar === 12 || stepInBar === 14) {
        this.triggerRockSnare(time, 0.75);
      }
      if (stepInBar === 12 || stepInBar === 15) {
        this.triggerRockKick(time, 0.9, true);
      }
    } else {
      // Kick drum with double-bass pedal 16th-note bursts
      let kickHit = false;
      let doublePedalKick = false;
      if (track.id === 'boss_metal') {
        // Relentless heavy metal double-kick pedal!
        kickHit =
          stepInBar === 0 ||
          stepInBar === 1 ||
          stepInBar === 2 ||
          stepInBar === 6 ||
          stepInBar === 7 ||
          stepInBar === 8 ||
          stepInBar === 9 ||
          stepInBar === 10 ||
          stepInBar === 14 ||
          stepInBar === 15 ||
          (overdrive && (stepInBar === 3 || stepInBar === 11));
        doublePedalKick = true;
      } else if (isDoubleKickBar) {
        kickHit =
          stepInBar === 0 ||
          stepInBar === 1 ||
          stepInBar === 6 ||
          stepInBar === 8 ||
          stepInBar === 9 ||
          stepInBar === 10 ||
          stepInBar === 14 ||
          (overdrive && stepInBar === 15);
        doublePedalKick = stepInBar === 1 || stepInBar === 9 || stepInBar === 15;
      } else if (track.hiHatStyle === 'cyber16') {
        kickHit = stepInBar === 0 || stepInBar === 4 || stepInBar === 6 || stepInBar === 8 || stepInBar === 10 || stepInBar === 14;
      } else {
        kickHit = stepInBar === 0 || stepInBar === 6 || stepInBar === 8 || stepInBar === 10 || (bar % 2 === 1 && stepInBar === 14);
      }
      if (kickHit) {
        this.triggerRockKick(time, stepInBar === 0 || stepInBar === 8 ? 1.0 : 0.84, doublePedalKick);
      }

      // Snare backbeat on 4 & 12 (with occasional ghost/pickup snare on 15 in metal/overdrive)
      if (stepInBar === 4 || stepInBar === 12) {
        this.triggerRockSnare(time, 1.0);
      } else if ((track.id === 'boss_metal' || overdrive) && bar % 2 === 1 && stepInBar === 15) {
        this.triggerRockSnare(time, 0.52);
      }

      // 16th-note rapid-fire Hi-hat连擊 with dynamic accents & open hi-hat lifts
      const openHat = stepInBar === 14 || (track.hiHatStyle === 'cyber16' && stepInBar === 6);
      const hatVel =
        stepInBar % 4 === 0
          ? 0.92
          : stepInBar % 2 === 0
            ? 0.68
            : overdrive || track.hiHatStyle === 'metal16'
              ? 0.56
              : 0.42;
      this.triggerRockHiHat(time, hatVel, openHat);
    }
  }

  private startSynthBgm(
    mode: BgmMode,
    stageIdx: number,
    isActive: () => boolean,
    stageTheme?: StageTheme
  ): void {
    this.stopSynthBgm();
    this.bgmMode = mode;
    this.bgmStageIdx = stageIdx;
    this.bgmStageTheme = stageTheme;
    this.currentSynthTrackId = resolveSynthTrackId(mode, stageIdx, stageTheme);
    this.bgmStep = 0;
    this.activeSource = 'synth';
    this.applySynthRigTone();
    this.applyTrackVolumes();
    this.notifyStateChange();

    if (this.ctx) {
      this.nextStepTime = this.ctx.currentTime + 0.03;
    }

    this.synthTimer = window.setInterval(() => {
      if (!this.ctx || !this.bgmActive) return;
      if (this.muted || this.bgmPaused || !isActive() || this.bgmVolume <= 0.001) {
        // Keep clock aligned so unpausing/unmuting resumes smoothly without burst scheduling
        this.nextStepTime = this.ctx.currentTime + 0.03;
        return;
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
        this.nextStepTime = this.ctx.currentTime + 0.03;
        return;
      }

      const now = this.ctx.currentTime;
      // Guard against browser tab background throttling causing huge catch-up bursts
      if (this.nextStepTime < now - 0.15) {
        this.nextStepTime = now + 0.02;
      }

      while (this.nextStepTime < now + SCHEDULE_AHEAD_SEC) {
        const track = SYNTH_TRACKS[this.currentSynthTrackId];
        const bpm = this.getEffectiveBpm(track);
        const stepDur = 60 / bpm / 4; // 16th-note duration
        this.scheduleSynthStep(this.bgmStep, this.nextStepTime, stepDur);
        this.nextStepTime += stepDur;
        this.bgmStep = (this.bgmStep + 1) % TRACK_LENGTH_STEPS;
      }
    }, SCHEDULER_INTERVAL_MS);
  }

  private stopSynthBgm(): void {
    if (this.synthTimer !== null) {
      clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
  }

  startBgm(
    mode: BgmMode,
    stageIdx: number,
    isActive: () => boolean,
    stageTheme?: StageTheme
  ): void {
    this.init();
    this.bgmActive = true;
    this.bgmPaused = false;
    this.bgmMode = mode;
    this.bgmStageIdx = stageIdx;
    this.bgmStageTheme = stageTheme ?? STAGES[stageIdx]?.theme;
    this.currentSynthTrackId = resolveSynthTrackId(mode, stageIdx, this.bgmStageTheme);
    this.bgmIsActiveCb = isActive;
    if (mode !== 'boss') {
      this.bgmBossBerserk = false;
    }

    const target = this.tracks[mode];
    const otherMode: BgmMode = mode === 'boss' ? 'normal' : 'boss';
    const other = this.tracks[otherMode];

    if (target.status === 'unknown') {
      this.probeTrack(mode);
    }

    if (target.status === 'available' && target.audio) {
      this.playMp3WithCrossfade(mode);
      return;
    }

    // 目標 MP3 不存在或尚未就緒：若另一軌 MP3 正在播放則做 0.8 秒淡出，並以合成音無縫接手
    if (other.audio && !other.audio.paused && other.gainFactor > 0) {
      this.startCrossfade(null, other, BOSS_CROSSFADE_MS);
    }
    this.startSynthBgm(mode, stageIdx, isActive, this.bgmStageTheme);
  }

  setPaused(paused: boolean): void {
    this.bgmPaused = paused;
    if (!this.bgmActive) return;
    const current = this.tracks[this.bgmMode];
    if (this.activeSource === 'mp3' && current.audio) {
      if (paused) {
        current.audio.pause();
      } else {
        this.applyMp3PlaybackRate();
        this.applyTrackVolumes();
        const p = current.audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {});
        }
      }
    } else if (!paused && this.ctx) {
      this.nextStepTime = this.ctx.currentTime + 0.03;
    }
  }

  stopBgm(): void {
    this.bgmActive = false;
    this.bgmPaused = false;
    this.bgmFever = false;
    this.bgmBossBerserk = false;
    this.pendingOverdriveCrash = false;
    this.stopSynthBgm();
    this.clearFadeTimer();
    for (const mode of ['normal', 'boss'] as BgmMode[]) {
      const slot = this.tracks[mode];
      if (slot.audio) {
        slot.audio.pause();
        slot.audio.currentTime = 0;
        slot.gainFactor = 0;
      }
    }
    this.applyMp3PlaybackRate();
    this.activeSource = 'idle';
    this.notifyStateChange();
  }

  shoot(): void { this.playTone(720, 240, 0.05, 'triangle', 0.03); }
  laser(): void { this.playTone(1040, 680, 0.07, 'sine', 0.032); }
  zap(): void { this.playTone(1320, 480, 0.07, 'sawtooth', 0.028); }
  wave(): void { this.playTone(380, 760, 0.09, 'sine', 0.035); }
  magma(): void { this.playTone(220, 90, 0.11, 'sawtooth', 0.045); }
  missile(): void { this.playTone(320, 660, 0.09, 'sawtooth', 0.026); }
  shieldBlock(): void { this.playTone(900, 1400, 0.05, 'sine', 0.045); }
  laserWarn(): void { this.playTone(980, 1420, 0.18, 'sine', 0.065); }
  bossLaser(): void {
    this.playNoise(0.7, 0.16, 300);
    this.playTone(420, 90, 0.7, 'sawtooth', 0.14);
  }
  hit(): void { this.playTone(190, 95, 0.045, 'square', 0.04); }
  powerup(): void {
    this.playTone(523, 880, 0.1, 'sine', 0.1);
    this.playTone(880, 1318, 0.15, 'sine', 0.1, 0.08);
  }
  explosion(big = false): void {
    this.playNoise(big ? 0.35 : 0.15, big ? 0.14 : 0.08, big ? 200 : 500);
    this.playTone(big ? 130 : 180, 28, big ? 0.38 : 0.16, 'sawtooth', big ? 0.12 : 0.07);
  }
  nuke(): void {
    this.playNoise(0.8, 0.2, 120);
    this.playTone(240, 22, 0.85, 'sawtooth', 0.2);
  }
  graze(): void { this.playTone(1680, 2250, 0.035, 'sine', 0.032); }
  emp(): void {
    this.playTone(1200, 140, 0.7, 'sine', 0.18);
    this.playTone(880, 220, 0.6, 'triangle', 0.14, 0.08);
  }
}

export const audioSys = new AudioSystem();
