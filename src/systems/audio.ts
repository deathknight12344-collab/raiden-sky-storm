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
  guitarStyle: 'industrial' | 'metal';
  bassStyle: 'industrial' | 'synth';
  barRoots: readonly number[]; // 8 bars, bass root MIDI
  guitarBarRoots: readonly number[]; // 8 bars, guitar power chord root MIDI
  /** Dramatic synth strings chords triggered on 4-bar phrases (bars 0 & 4) with harmonic shift on bars 2 & 6 */
  stringChords: ReadonlyArray<readonly number[]>;
  /** Optional industrial pulse synth texture (pure sawtooth/triangle, zero harsh square) */
  arpChords?: ReadonlyArray<readonly number[]>;
  /** Breakbeat kick accent profile */
  breakbeatStyle: 'industrial_break' | 'cyber_break' | 'dark_break' | 'boss_assault';
  getRhythmHit: (
    bar: number,
    stepInBar: number,
    rootMidi: number,
    pressure: boolean
  ) => RhythmHit | null;
  getBassNote: (
    bar: number,
    stepInBar: number,
    rootMidi: number,
    pressure: boolean
  ) => { midi: number; len: number; accent: boolean } | null;
  /** High-register distorted Lead Guitar Solo (engaged during Boss Battle or FEVER) */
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
 * Generates an asymmetric tube-industrial guitar distortion transfer curve for WaveShaperNode.
 * Soft-saturates harmonics warmly without brittle digital fizz.
 */
function createTubeDistortionCurve(drive: number, asymmetry = 0.14): Float32Array<ArrayBuffer> {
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
 * Generates a tight short stereo plate reverb impulse for crisp breakbeat snare snap.
 */
function createTightBreakReverb(ctx: AudioContext, durationSec = 0.21, decay = 3.8): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decay);
      data[i] = (Math.random() * 2 - 1) * env;
    }
  }
  return impulse;
}

// ============================================================================
// Scheme B: 90s Korean Classic Online-Game Industrial Electronic Rock × Breakbeat
// Stage Tracks: 140 BPM | Boss Battle Track: 164 BPM
// ============================================================================

const SYNTH_TRACKS: Record<SynthTrackId, SynthTrackDef> = {
  // 1. 工業碎拍疾走搖滾 — 140 BPM, E Minor
  hard_rock: {
    id: 'hard_rock',
    title: '鋼鐵蒼穹 (Steel Horizon Break)',
    genre: '工業電子搖滾 × Breakbeat',
    baseBpm: 140,
    guitarStyle: 'industrial',
    bassStyle: 'industrial',
    barRoots: [40, 40, 36, 38, 40, 43, 36, 35],
    guitarBarRoots: [40, 40, 48, 50, 40, 43, 48, 47],
    // 4-bar dramatic orchestral synth strings (bars 0 & 4 long epic swells, harmonic resolution)
    stringChords: [
      [52, 59, 64, 67], // Em (Bars 0-3 epic minor tension)
      [52, 59, 64, 67],
      [48, 55, 60, 64], // Cmaj
      [50, 57, 62, 66], // D
      [52, 59, 64, 71], // Em9 (Bars 4-7 soaring climax)
      [55, 62, 67, 71], // G
      [48, 55, 60, 67], // C5/G
      [47, 54, 59, 66], // B5 tension turnaround
    ],
    breakbeatStyle: 'industrial_break',
    getRhythmHit: (bar, step, root, pressure) => {
      // Syncopated 8th/16th Palm-Muted Power-Chord Chug locked to Beat 1 (0) & Beat 2.5 (6)
      if (bar === 7 && step >= 12) {
        return step % 2 === 0
          ? { midi: root + (step === 14 ? 2 : 0), palmMute: true, len: 1.5, gain: 0.96 }
          : null;
      }
      if (step === 0) return { midi: root, palmMute: true, len: 1.8, gain: 1.0 };
      if (step === 2 || step === 3) return { midi: root, palmMute: true, len: 1, gain: 0.78 };
      if (step === 6) return { midi: root + (bar % 2 === 1 ? 3 : 0), palmMute: false, len: 2, gain: 0.95 };
      if (step === 8 || step === 9) return { midi: root, palmMute: true, len: 1, gain: 0.76 };
      if (step === 10) return { midi: root + (bar % 2 === 0 ? 3 : 2), palmMute: true, len: 1.5, gain: 0.92 };
      if (step === 12) return { midi: root, palmMute: true, len: 1, gain: 0.8 };
      if (step === 14 || (pressure && (step === 5 || step === 13 || step === 15))) {
        return { midi: root, palmMute: true, len: 1, gain: 0.78 };
      }
      return null;
    },
    getBassNote: (_bar, step, root, pressure) => {
      // Heavy industrial breakbeat bass hugging Beat 1 (0), Beat 2.5 (6), Beat 3.5 (10), and 16th pickups
      if (step === 0 || step === 6 || step === 10) {
        return { midi: root, len: 1.8, accent: true };
      }
      if (step === 2 || step === 8 || step === 12 || step === 14) {
        return { midi: root + (step === 14 ? 12 : 0), len: 1.2, accent: false };
      }
      if (pressure && (step === 3 || step === 9 || step === 15)) {
        return { midi: root, len: 0.9, accent: false };
      }
      return null;
    },
    soloMap: {
      // High-register distorted lead solo (activates on FEVER / Boss)
      0: { midi: 76, len: 3, slideFrom: 74, vibrato: true },
      3: { midi: 79, len: 3 },
      6: { midi: 81, len: 4, vibrato: true },
      10: { midi: 79, len: 2 },
      12: { midi: 78, len: 2 },
      14: { midi: 76, len: 2 },

      16: { midi: 79, len: 3, slideFrom: 76 },
      19: { midi: 83, len: 3, vibrato: true },
      22: { midi: 84, len: 4, vibrato: true },
      26: { midi: 83, len: 2 },
      28: { midi: 79, len: 4, vibrato: true },

      32: { midi: 81, len: 3, slideFrom: 79 },
      35: { midi: 83, len: 3 },
      38: { midi: 86, len: 4, vibrato: true },
      42: { midi: 84, len: 2 },
      44: { midi: 83, len: 2 },
      46: { midi: 81, len: 2 },

      48: { midi: 83, len: 6, slideFrom: 81, vibrato: true },
      54: { midi: 79, len: 2 },
      56: { midi: 78, len: 4, vibrato: true },
      60: { midi: 76, len: 2 },
      62: { midi: 74, len: 2 },

      64: { midi: 88, len: 4, slideFrom: 86, vibrato: true, gain: 1.05 },
      68: { midi: 86, len: 2 },
      70: { midi: 83, len: 2 },
      72: { midi: 81, len: 2 },
      74: { midi: 79, len: 2 },
      76: { midi: 81, len: 4, vibrato: true },

      80: { midi: 83, len: 2 },
      82: { midi: 86, len: 2 },
      84: { midi: 88, len: 2 },
      86: { midi: 86, len: 2 },
      88: { midi: 83, len: 4, vibrato: true },
      92: { midi: 79, len: 4 },

      96: { midi: 81, len: 2 },
      98: { midi: 83, len: 2 },
      100: { midi: 84, len: 2 },
      102: { midi: 86, len: 2 },
      104: { midi: 88, len: 4, vibrato: true },
      108: { midi: 86, len: 2 },
      110: { midi: 84, len: 2 },

      112: { midi: 83, len: 6, slideFrom: 81, vibrato: true, gain: 1.05 },
      118: { midi: 81, len: 2 },
      120: { midi: 83, len: 2 },
      122: { midi: 86, len: 2 },
      124: { midi: 88, len: 4, vibrato: true, gain: 1.08 },
    },
  },

  // 2. 賽博工業碎拍電子搖滾 — 140 BPM, C# Minor
  cyber_rock: {
    id: 'cyber_rock',
    title: '霓虹碎拍矩陣 (Cyber Break Matrix)',
    genre: '賽博工業電子搖滾 × Breakbeat',
    baseBpm: 140,
    guitarStyle: 'metal',
    bassStyle: 'synth',
    barRoots: [37, 37, 33, 35, 37, 40, 42, 44],
    guitarBarRoots: [49, 49, 45, 47, 49, 52, 42, 44],
    stringChords: [
      [49, 56, 61, 64], // C#m
      [49, 56, 61, 64],
      [45, 52, 57, 61], // A
      [47, 54, 59, 63], // B
      [49, 56, 61, 68], // C#m
      [52, 59, 64, 68], // E
      [54, 61, 66, 69], // F#m
      [56, 61, 63, 68], // G#sus
    ],
    arpChords: [
      [61, 64, 68, 73],
      [61, 64, 68, 73],
      [57, 61, 64, 69],
      [59, 63, 66, 71],
      [61, 64, 68, 73],
      [64, 68, 71, 76],
      [54, 57, 61, 66],
      [56, 61, 63, 68],
    ],
    breakbeatStyle: 'cyber_break',
    getRhythmHit: (bar, step, root, pressure) => {
      // Razor-tight industrial syncopated palm-muted power chugs
      if (step === 0) return { midi: root, palmMute: true, len: 1.6, gain: 1.0 };
      if (step === 2 || step === 3) return { midi: root, palmMute: true, len: 1, gain: 0.78 };
      if (step === 6) return { midi: root, palmMute: false, len: 2, gain: 0.96 };
      if (step === 8 || step === 10) return { midi: root, palmMute: true, len: 1, gain: 0.82 };
      if (step === 11) return { midi: root + (bar % 2 === 0 ? 3 : 2), palmMute: true, len: 1.4, gain: 0.92 };
      if (step === 14 || (pressure && (step === 5 || step === 9 || step === 15))) {
        return { midi: root, palmMute: true, len: 1, gain: 0.82 };
      }
      return null;
    },
    getBassNote: (_bar, step, root, pressure) => {
      if (step === 0 || step === 6 || step === 10) {
        return { midi: root, len: 1.5, accent: true };
      }
      if (step % 2 === 0 || (pressure && (step === 3 || step === 7 || step === 15))) {
        const octave = step === 14 ? 12 : 0;
        return { midi: root + octave, len: 0.95, accent: step === 14 };
      }
      return null;
    },
    soloMap: {
      0: { midi: 73, len: 4, vibrato: true },
      6: { midi: 76, len: 2 },
      8: { midi: 75, len: 2 },
      10: { midi: 73, len: 2 },
      12: { midi: 71, len: 4, vibrato: true },

      16: { midi: 73, len: 2 },
      18: { midi: 76, len: 2 },
      20: { midi: 80, len: 4, slideFrom: 78, vibrato: true },
      26: { midi: 76, len: 2 },
      28: { midi: 73, len: 4 },

      32: { midi: 75, len: 3, slideFrom: 73 },
      35: { midi: 78, len: 3 },
      38: { midi: 80, len: 4, vibrato: true },
      42: { midi: 78, len: 2 },
      44: { midi: 75, len: 4 },

      48: { midi: 80, len: 6, slideFrom: 78, vibrato: true },
      56: { midi: 78, len: 2 },
      58: { midi: 76, len: 2 },
      60: { midi: 75, len: 4, vibrato: true },

      64: { midi: 85, len: 3, slideFrom: 83, vibrato: true, gain: 1.05 },
      67: { midi: 83, len: 3 },
      70: { midi: 80, len: 4, vibrato: true },
      74: { midi: 76, len: 2 },
      76: { midi: 78, len: 2 },
      78: { midi: 80, len: 2 },

      80: { midi: 83, len: 4, slideFrom: 80, vibrato: true },
      84: { midi: 85, len: 2 },
      86: { midi: 88, len: 4, vibrato: true },
      90: { midi: 87, len: 2 },
      92: { midi: 85, len: 4, vibrato: true },

      96: { midi: 81, len: 2 },
      98: { midi: 83, len: 2 },
      100: { midi: 85, len: 2 },
      102: { midi: 81, len: 2 },
      104: { midi: 80, len: 4, vibrato: true },
      108: { midi: 78, len: 4 },

      112: { midi: 80, len: 4, slideFrom: 78, vibrato: true },
      116: { midi: 83, len: 2 },
      118: { midi: 85, len: 2 },
      120: { midi: 87, len: 4, vibrato: true },
      124: { midi: 85, len: 4, vibrato: true, gain: 1.08 },
    },
  },

  // 3. 史詩暗黑工業弦樂搖滾 — 140 BPM, D Harmonic Minor
  symphonic_metal: {
    id: 'symphonic_metal',
    title: '熾焰神殿碎拍 (Crimson Industrial)',
    genre: '暗黑交響工業搖滾 × Breakbeat',
    baseBpm: 140,
    guitarStyle: 'metal',
    bassStyle: 'industrial',
    barRoots: [38, 38, 34, 33, 38, 43, 46, 45],
    guitarBarRoots: [50, 50, 46, 45, 50, 43, 46, 45],
    stringChords: [
      [50, 57, 62, 65], // Dm
      [50, 57, 62, 65],
      [46, 53, 58, 62], // Bb
      [45, 52, 57, 61], // A (Harmonic Minor V!)
      [50, 57, 62, 69], // Dm high
      [55, 58, 62, 67], // Gm
      [46, 53, 58, 65], // Bb
      [45, 52, 61, 67], // A7 dramatic pull
    ],
    breakbeatStyle: 'dark_break',
    getRhythmHit: (_bar, step, root, pressure) => {
      // Tight galloping palm-muted industrial power chords
      if (step === 0 || step === 6) {
        return { midi: root, palmMute: step === 0, len: step === 6 ? 2 : 1.5, gain: 1.0 };
      }
      if (step === 2 || step === 3 || step === 8 || step === 10 || step === 11 || step === 14) {
        return { midi: root, palmMute: true, len: 1, gain: 0.78 };
      }
      if (pressure && (step === 4 || step === 12 || step === 15)) {
        return { midi: root, palmMute: true, len: 1, gain: 0.74 };
      }
      return null;
    },
    getBassNote: (_bar, step, root, pressure) => {
      if (step === 0 || step === 6 || step === 10) {
        return { midi: root, len: 1.4, accent: true };
      }
      if (step === 2 || step === 3 || step === 8 || step === 14 || (pressure && step === 11)) {
        return { midi: root + (step === 14 ? 12 : 0), len: 0.95, accent: false };
      }
      return null;
    },
    soloMap: {
      0: { midi: 74, len: 4, vibrato: true },
      4: { midi: 77, len: 2 },
      6: { midi: 81, len: 4, vibrato: true },
      10: { midi: 82, len: 2 },
      12: { midi: 81, len: 2 },
      14: { midi: 79, len: 2 },

      16: { midi: 77, len: 4, slideFrom: 79, vibrato: true },
      20: { midi: 74, len: 2 },
      22: { midi: 82, len: 4, vibrato: true },
      26: { midi: 81, len: 2 },
      28: { midi: 77, len: 4 },

      32: { midi: 79, len: 4, slideFrom: 77, vibrato: true },
      36: { midi: 76, len: 2 },
      38: { midi: 84, len: 4, vibrato: true },
      42: { midi: 82, len: 2 },
      44: { midi: 79, len: 2 },
      46: { midi: 76, len: 2 },

      48: { midi: 81, len: 4, vibrato: true },
      52: { midi: 79, len: 2 },
      54: { midi: 77, len: 2 },
      56: { midi: 76, len: 4, vibrato: true },
      60: { midi: 73, len: 4, vibrato: true },

      64: { midi: 86, len: 2, gain: 1.05 },
      66: { midi: 81, len: 2 },
      68: { midi: 77, len: 2 },
      70: { midi: 81, len: 2 },
      72: { midi: 86, len: 2 },
      74: { midi: 89, len: 4, vibrato: true, gain: 1.08 },
      78: { midi: 88, len: 2 },

      80: { midi: 86, len: 2 },
      82: { midi: 82, len: 2 },
      84: { midi: 79, len: 2 },
      86: { midi: 82, len: 2 },
      88: { midi: 86, len: 4, vibrato: true },
      92: { midi: 84, len: 2 },
      94: { midi: 82, len: 2 },

      96: { midi: 82, len: 4, slideFrom: 81, vibrato: true },
      100: { midi: 81, len: 2 },
      102: { midi: 79, len: 2 },
      104: { midi: 77, len: 2 },
      106: { midi: 79, len: 2 },
      108: { midi: 81, len: 4, vibrato: true },

      112: { midi: 85, len: 2, gain: 1.06 },
      114: { midi: 81, len: 2 },
      116: { midi: 85, len: 2 },
      118: { midi: 88, len: 2 },
      120: { midi: 85, len: 2 },
      122: { midi: 86, len: 2 },
      124: { midi: 88, len: 4, vibrato: true, gain: 1.08 },
    },
  },

  // 4. 星際電子工業碎拍 — 140 BPM, A Minor
  cosmic_synth_rock: {
    id: 'cosmic_synth_rock',
    title: '星海超頻脈衝 (Astral Break Pulse)',
    genre: '宇宙工業電子搖滾 × Breakbeat',
    baseBpm: 140,
    guitarStyle: 'industrial',
    bassStyle: 'synth',
    barRoots: [33, 33, 41, 43, 41, 43, 45, 40],
    guitarBarRoots: [45, 45, 41, 43, 41, 43, 45, 40],
    stringChords: [
      [45, 52, 57, 60], // Am
      [45, 52, 57, 60],
      [41, 48, 53, 57], // F
      [43, 50, 55, 59], // G
      [41, 48, 53, 60], // Fmaj
      [43, 50, 55, 62], // G
      [45, 52, 57, 64], // Am
      [40, 47, 52, 56], // E major dramatic resolution
    ],
    arpChords: [
      [69, 72, 76, 81],
      [69, 72, 76, 81],
      [65, 69, 72, 77],
      [67, 71, 74, 79],
      [65, 69, 72, 77],
      [67, 71, 74, 79],
      [69, 72, 76, 81],
      [64, 68, 71, 76],
    ],
    breakbeatStyle: 'cyber_break',
    getRhythmHit: (_bar, step, root, pressure) => {
      if (step === 0) return { midi: root, palmMute: true, len: 1.8, gain: 0.96 };
      if (step === 3) return { midi: root, palmMute: true, len: 1, gain: 0.74 };
      if (step === 6) return { midi: root, palmMute: false, len: 2, gain: 0.94 };
      if (step === 8 || step === 10 || step === 12 || step === 14) {
        return { midi: root, palmMute: true, len: 1, gain: step === 10 ? 0.88 : 0.76 };
      }
      if (pressure && (step === 2 || step === 9 || step === 15)) {
        return { midi: root, palmMute: true, len: 1, gain: 0.76 };
      }
      return null;
    },
    getBassNote: (_bar, step, root, pressure) => {
      if (step === 0 || step === 6 || step === 10) {
        return { midi: root, len: 1.5, accent: true };
      }
      if (step % 2 === 0 || (pressure && step === 15)) {
        const octave = step === 6 || step === 14 ? 12 : 0;
        return { midi: root + octave, len: 1.1, accent: false };
      }
      return null;
    },
    soloMap: {
      0: { midi: 81, len: 4, slideFrom: 79, vibrato: true },
      4: { midi: 79, len: 2 },
      6: { midi: 76, len: 4, vibrato: true },
      10: { midi: 79, len: 2 },
      12: { midi: 81, len: 4, vibrato: true },

      16: { midi: 84, len: 4, slideFrom: 81, vibrato: true },
      20: { midi: 81, len: 2 },
      22: { midi: 77, len: 4, vibrato: true },
      26: { midi: 79, len: 2 },
      28: { midi: 81, len: 4 },

      32: { midi: 79, len: 3 },
      35: { midi: 84, len: 3, vibrato: true },
      38: { midi: 88, len: 4, slideFrom: 86, vibrato: true },
      42: { midi: 86, len: 2 },
      44: { midi: 84, len: 4, vibrato: true },

      48: { midi: 83, len: 6, slideFrom: 81, vibrato: true },
      54: { midi: 79, len: 2 },
      56: { midi: 83, len: 4, vibrato: true },
      60: { midi: 86, len: 4, vibrato: true },

      64: { midi: 84, len: 3, vibrato: true, gain: 1.04 },
      67: { midi: 86, len: 3 },
      70: { midi: 88, len: 6, vibrato: true, gain: 1.06 },
      76: { midi: 84, len: 2 },
      78: { midi: 86, len: 2 },

      80: { midi: 86, len: 4, slideFrom: 84, vibrato: true },
      84: { midi: 83, len: 2 },
      86: { midi: 79, len: 4, vibrato: true },
      90: { midi: 83, len: 2 },
      92: { midi: 86, len: 4, vibrato: true },

      96: { midi: 88, len: 4, slideFrom: 86, vibrato: true, gain: 1.06 },
      100: { midi: 86, len: 2 },
      102: { midi: 84, len: 2 },
      104: { midi: 81, len: 4, vibrato: true },
      108: { midi: 84, len: 4 },

      112: { midi: 83, len: 4, vibrato: true },
      116: { midi: 80, len: 2 },
      118: { midi: 83, len: 2 },
      120: { midi: 88, len: 6, slideFrom: 86, vibrato: true, gain: 1.08 },
    },
  },

  // 5. 魔王戰高速工業碎拍搖滾 — 164 BPM, E Phrygian Dominant
  boss_metal: {
    id: 'boss_metal',
    title: '鋼鐵審判・碎拍超載 (IRON BREAKDOWN)',
    genre: '魔王戰 164 BPM 工業電子搖滾',
    baseBpm: 164,
    guitarStyle: 'metal',
    bassStyle: 'industrial',
    barRoots: [40, 40, 40, 41, 48, 50, 40, 43],
    guitarBarRoots: [40, 40, 40, 41, 48, 50, 52, 43],
    stringChords: [
      [52, 59, 64, 68], // E Phrygian Dominant dramatic swell
      [52, 59, 64, 68],
      [53, 60, 65, 69], // Fmaj dark tension
      [51, 58, 63, 66], // D#dim tension
      [48, 55, 60, 64], // C
      [50, 57, 62, 65], // Dm
      [52, 59, 64, 68], // E
      [47, 54, 59, 66], // B5 climax turnaround
    ],
    breakbeatStyle: 'boss_assault',
    getRhythmHit: (bar, step, root, pressure) => {
      if (bar <= 2) {
        if (step === 0) return { midi: 40, palmMute: true, len: 1.6, gain: 1.05 };
        if (step === 2 || step === 3 || step === 4 || step === 5) {
          return { midi: 40, palmMute: true, len: 1, gain: 0.82 };
        }
        if (step === 6) return { midi: bar === 1 ? 43 : 41, palmMute: false, len: 2, gain: 1.06 };
        if (step === 8 || step === 9) return { midi: 40, palmMute: true, len: 1, gain: 0.82 };
        if (step === 10) return { midi: bar === 2 ? 45 : 41, palmMute: true, len: 1.6, gain: 1.0 };
        if (step === 12 || step === 13) return { midi: 40, palmMute: true, len: 1, gain: 0.84 };
        if (step === 14 || (pressure && step === 15)) {
          return { midi: bar === 2 ? 43 : 41, palmMute: step === 15, len: 1.5, gain: 1.02 };
        }
        return null;
      }
      if (bar === 3) {
        if (step === 0) return { midi: 41, palmMute: false, len: 2.5, gain: 1.05 };
        if (step === 4) return { midi: 40, palmMute: false, len: 2.5, gain: 1.05 };
        if (step === 8) return { midi: 39, palmMute: false, len: 2.5, gain: 1.05 };
        if (step === 12 || step === 14) return { midi: 47, palmMute: true, len: 1.5, gain: 1.08 };
        return { midi: 40, palmMute: true, len: 1, gain: 0.78 };
      }
      if (bar === 7) {
        if (step === 0) return { midi: 43, palmMute: false, len: 2.5, gain: 1.06 };
        if (step === 4) return { midi: 42, palmMute: false, len: 2.5, gain: 1.06 };
        if (step === 8) return { midi: 41, palmMute: false, len: 2.5, gain: 1.06 };
        if (step === 12 || step === 14) return { midi: 47, palmMute: true, len: 1.5, gain: 1.1 };
        return null;
      }
      if (step === 0 || step === 6 || step === 10) {
        return { midi: root, palmMute: step !== 6, len: 1.8, gain: 1.04 };
      }
      return { midi: root, palmMute: true, len: 1, gain: 0.8 };
    },
    getBassNote: (bar, step, root) => {
      if (bar === 3) {
        const m = step < 4 ? 41 : step < 8 ? 40 : step < 12 ? 39 : 35;
        return step % 2 === 0 ? { midi: m, len: 1.4, accent: step % 4 === 0 } : null;
      }
      if (bar === 7) {
        const m = step < 4 ? 43 : step < 8 ? 42 : step < 12 ? 41 : 35;
        return step % 2 === 0 ? { midi: m, len: 1.4, accent: step % 4 === 0 } : null;
      }
      const bassMidi =
        bar <= 2 && (step === 6 || step === 14)
          ? bar === 1 && step === 6
            ? 43
            : 41
          : root;
      const octave = step === 10 ? 12 : 0;
      return { midi: bassMidi + octave, len: 0.9, accent: step === 0 || step === 6 || step === 10 };
    },
    soloMap: {
      // High-energy Phrygian Dominant distorted guitar lead throughout Boss battle
      0: { midi: 76, len: 3, vibrato: true, gain: 1.05 },
      3: { midi: 77, len: 3 },
      6: { midi: 80, len: 4, slideFrom: 77, vibrato: true },
      10: { midi: 77, len: 2 },
      12: { midi: 76, len: 2 },
      14: { midi: 74, len: 2 },

      16: { midi: 76, len: 2 },
      18: { midi: 77, len: 2 },
      20: { midi: 80, len: 2 },
      22: { midi: 83, len: 4, slideFrom: 80, vibrato: true },
      26: { midi: 84, len: 2 },
      28: { midi: 83, len: 2 },
      30: { midi: 80, len: 2 },

      32: { midi: 81, len: 3, vibrato: true },
      35: { midi: 80, len: 3 },
      38: { midi: 77, len: 4, vibrato: true },
      42: { midi: 76, len: 2 },
      44: { midi: 77, len: 2 },
      46: { midi: 80, len: 2 },

      48: { midi: 84, len: 4, slideFrom: 83, vibrato: true, gain: 1.08 },
      52: { midi: 83, len: 4, vibrato: true },
      56: { midi: 80, len: 4, vibrato: true },
      60: { midi: 83, len: 4, vibrato: true },

      64: { midi: 84, len: 2, gain: 1.08 },
      66: { midi: 83, len: 2 },
      68: { midi: 84, len: 2 },
      70: { midi: 88, len: 4, slideFrom: 86, vibrato: true, gain: 1.1 },
      74: { midi: 86, len: 2 },
      76: { midi: 84, len: 2 },
      78: { midi: 83, len: 2 },

      80: { midi: 86, len: 2, gain: 1.08 },
      82: { midi: 84, len: 2 },
      84: { midi: 86, len: 2 },
      86: { midi: 89, len: 4, slideFrom: 88, vibrato: true, gain: 1.1 },
      90: { midi: 88, len: 2 },
      92: { midi: 86, len: 2 },
      94: { midi: 84, len: 2 },

      96: { midi: 88, len: 2, gain: 1.1 },
      98: { midi: 86, len: 2 },
      100: { midi: 84, len: 2 },
      102: { midi: 83, len: 2 },
      104: { midi: 80, len: 2 },
      106: { midi: 83, len: 2 },
      108: { midi: 84, len: 2 },
      110: { midi: 88, len: 2 },

      112: { midi: 89, len: 4, slideFrom: 88, vibrato: true, gain: 1.12 },
      116: { midi: 88, len: 4, vibrato: true, gain: 1.1 },
      120: { midi: 87, len: 4, vibrato: true, gain: 1.1 },
      124: { midi: 83, len: 4, vibrato: true, gain: 1.12 },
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

  // SFX micro-throttling timestamps (prevents rapid-fire audio clipping on mobile)
  private lastHitSfxAt = 0;
  private lastCritSfxAt = 0;
  private lastShootSfxAt = 0;

  // Shared buffers & Web Audio industrial rock rig buses
  private noiseBuffer: AudioBuffer | null = null;
  private bgmMasterGain: GainNode | null = null;
  private sfxMasterGain: GainNode | null = null;
  private rhythmInput: GainNode | null = null;
  private rhythmShaper: WaveShaperNode | null = null;
  private rhythmCabFilter: BiquadFilterNode | null = null;
  private soloInput: GainNode | null = null;
  private soloCabFilter: BiquadFilterNode | null = null;
  private bassBus: GainNode | null = null;
  private bassDriveShaper: WaveShaperNode | null = null;
  private drumBus: GainNode | null = null;
  private drumReverbSend: GainNode | null = null;
  private stringsBus: GainNode | null = null;
  private synthBus: GainNode | null = null;

  // Precomputed WaveShaper distortion curves
  private industrialCurve: Float32Array<ArrayBuffer> | null = null;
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

  /** Lead distorted guitar solo activates during Boss Battle OR FEVER / Boss Berserk */
  private isLeadSoloActive(): boolean {
    return this.bgmMode === 'boss' || this.bgmFever || this.bgmBossBerserk;
  }

  private getSemitoneShift(): number {
    if (this.bgmFever && this.bgmBossBerserk) return 3;
    if (this.bgmFever || this.bgmBossBerserk) return 2;
    return 0;
  }

  private getTempoMultiplier(): number {
    if (this.bgmFever && this.bgmBossBerserk) return 1.1;
    if (this.bgmFever || this.bgmBossBerserk) return 1.06;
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
    this.applyTrackVolumes();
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
    const masterBgm = this.muted ? 0 : this.bgmVolume;
    const masterSfx = this.muted ? 0 : this.sfxVolume;
    for (const mode of ['normal', 'boss'] as BgmMode[]) {
      const slot = this.tracks[mode];
      if (slot.audio) {
        slot.audio.volume = clamp01(slot.gainFactor * masterBgm);
      }
    }
    if (this.bgmMasterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.bgmMasterGain.gain.cancelScheduledValues(now);
      this.bgmMasterGain.gain.setTargetAtTime(masterBgm * 0.74, now, 0.015);
    }
    if (this.sfxMasterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.sfxMasterGain.gain.cancelScheduledValues(now);
      this.sfxMasterGain.gain.setTargetAtTime(masterSfx, now, 0.01);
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
    const useMetalCurve = track.guitarStyle === 'metal' || overdrive || this.bgmMode === 'boss';
    this.rhythmShaper.curve = useMetalCurve ? this.metalCurve : this.industrialCurve;

    const now = this.ctx.currentTime;
    // Keep rhythm cabinet warm and tight (palm-muted chugs filtered tightly at 750Hz per-voice)
    const targetRhythmCut = overdrive || this.bgmMode === 'boss' ? 2850 : 2450;
    const targetSoloCut = overdrive ? 4600 : 4100;
    this.rhythmCabFilter.frequency.setTargetAtTime(targetRhythmCut, now, 0.04);
    this.soloCabFilter.frequency.setTargetAtTime(targetSoloCut, now, 0.04);
  }

  private setupRockRig(ctx: AudioContext): void {
    this.industrialCurve = createTubeDistortionCurve(11.5, 0.17);
    this.metalCurve = createTubeDistortionCurve(18.0, 0.13);
    this.soloCurve = createTubeDistortionCurve(13.0, 0.22);
    this.bassDriveCurve = createTubeDistortionCurve(3.8, 0.1);

    // Master BGM Bus + Tight Industrial Bus Compressor
    const masterGain = ctx.createGain();
    masterGain.gain.value = (this.muted ? 0 : this.bgmVolume) * 0.74;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -15;
    compressor.knee.value = 10;
    compressor.ratio.value = 4.6;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.12;
    masterGain.connect(compressor);
    compressor.connect(ctx.destination);
    this.bgmMasterGain = masterGain;

    // Master SFX Bus with Soft Limiter (keeps layered explosions & rapid-fire crisp and punchy)
    const sfxMaster = ctx.createGain();
    sfxMaster.gain.value = this.muted ? 0 : this.sfxVolume;
    const sfxLimiter = ctx.createDynamicsCompressor();
    sfxLimiter.threshold.value = -9;
    sfxLimiter.knee.value = 6;
    sfxLimiter.ratio.value = 8;
    sfxLimiter.attack.value = 0.002;
    sfxLimiter.release.value = 0.08;
    sfxMaster.connect(sfxLimiter);
    sfxLimiter.connect(ctx.destination);
    this.sfxMasterGain = sfxMaster;

    // 1) Industrial Rhythm Electric Guitar Amp (WaveShaper -> Tight Mid-Low Cabinet)
    const rInput = ctx.createGain();
    rInput.gain.value = 1.0;
    const rShaper = ctx.createWaveShaper();
    rShaper.curve = this.industrialCurve;
    rShaper.oversample = '2x';
    const rHighpass = ctx.createBiquadFilter();
    rHighpass.type = 'highpass';
    rHighpass.frequency.value = 88;
    const rMid = ctx.createBiquadFilter();
    rMid.type = 'peaking';
    rMid.frequency.value = 520;
    rMid.Q.value = 1.1;
    rMid.gain.value = 3.8;
    const rCab = ctx.createBiquadFilter();
    rCab.type = 'lowpass';
    rCab.frequency.value = 2450;
    rCab.Q.value = 0.9;
    const rOut = ctx.createGain();
    rOut.gain.value = 0.36;
    rInput.connect(rShaper);
    rShaper.connect(rHighpass);
    rHighpass.connect(rMid);
    rMid.connect(rCab);
    rCab.connect(rOut);
    rOut.connect(masterGain);
    this.rhythmInput = rInput;
    this.rhythmShaper = rShaper;
    this.rhythmCabFilter = rCab;

    // 2) Lead Solo Electric Guitar Amp (Boss / FEVER — warm singing sawtooth/triangle, zero square)
    const sInput = ctx.createGain();
    sInput.gain.value = 1.0;
    const sShaper = ctx.createWaveShaper();
    sShaper.curve = this.soloCurve;
    sShaper.oversample = '2x';
    const sHighpass = ctx.createBiquadFilter();
    sHighpass.type = 'highpass';
    sHighpass.frequency.value = 220;
    const sPresence = ctx.createBiquadFilter();
    sPresence.type = 'peaking';
    sPresence.frequency.value = 2100;
    sPresence.Q.value = 1.25;
    sPresence.gain.value = 5.0;
    const sCab = ctx.createBiquadFilter();
    sCab.type = 'lowpass';
    sCab.frequency.value = 4100;
    sCab.Q.value = 0.85;
    const sOut = ctx.createGain();
    sOut.gain.value = 0.32;

    sInput.connect(sShaper);
    sShaper.connect(sHighpass);
    sHighpass.connect(sPresence);
    sPresence.connect(sCab);
    sCab.connect(sOut);
    sOut.connect(masterGain);

    // Arena Slapback Delay Send for Lead Solos
    const sDelay = ctx.createDelay(0.5);
    sDelay.delayTime.value = 0.214; // ~16th/8th dotted feel at 140 BPM
    const sDelayFilter = ctx.createBiquadFilter();
    sDelayFilter.type = 'lowpass';
    sDelayFilter.frequency.value = 2400;
    const sDelayFb = ctx.createGain();
    sDelayFb.gain.value = 0.26;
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

    // 3) Industrial Heavy Bass Bus (Clean Sub + Driven Mid-Bass Growl)
    const bassBus = ctx.createGain();
    bassBus.gain.value = 0.74;
    bassBus.connect(masterGain);
    this.bassBus = bassBus;

    const bassShaper = ctx.createWaveShaper();
    bassShaper.curve = this.bassDriveCurve;
    bassShaper.oversample = '2x';
    const bassMidOut = ctx.createGain();
    bassMidOut.gain.value = 0.54;
    bassShaper.connect(bassMidOut);
    bassMidOut.connect(bassBus);
    this.bassDriveShaper = bassShaper;

    // 4) Breakbeat Heavy Drum Kit Bus + Crisp Short Snare Reverb Send
    const drumBus = ctx.createGain();
    drumBus.gain.value = 0.98;
    drumBus.connect(masterGain);
    this.drumBus = drumBus;

    const revSend = ctx.createGain();
    revSend.gain.value = 0.28;
    if (typeof ctx.createConvolver === 'function') {
      try {
        const convolver = ctx.createConvolver();
        convolver.buffer = createTightBreakReverb(ctx, 0.21, 3.8);
        const revHp = ctx.createBiquadFilter();
        revHp.type = 'highpass';
        revHp.frequency.value = 460;
        const revLp = ctx.createBiquadFilter();
        revLp.type = 'lowpass';
        revLp.frequency.value = 4400;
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

    // 5) Dramatic Low-Volume Orchestral Synth Strings Bus (lush epic tension pad)
    const stringsBus = ctx.createGain();
    stringsBus.gain.value = 0.34;
    const stringsHp = ctx.createBiquadFilter();
    stringsHp.type = 'highpass';
    stringsHp.frequency.value = 180;
    const stringsLp = ctx.createBiquadFilter();
    stringsLp.type = 'lowpass';
    stringsLp.frequency.value = 1850;
    stringsBus.connect(stringsHp);
    stringsHp.connect(stringsLp);
    stringsLp.connect(masterGain);
    this.stringsBus = stringsBus;

    // 6) Industrial Synth Pulse / Arp Bus (warm lowpass-filtered sawtooth)
    const synthBus = ctx.createGain();
    synthBus.gain.value = 0.38;
    synthBus.connect(masterGain);
    this.synthBus = synthBus;
  }

  init(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        // 1.4s white noise buffer for breakbeat snare, hi-hats, crash cymbals & layered SFX
        const len = Math.floor(this.ctx.sampleRate * 1.4);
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

  private getSfxDest(): AudioNode | null {
    if (!this.ctx) return null;
    return this.sfxMasterGain ?? this.ctx.destination;
  }

  playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    vol = 0.08,
    timeOffset = 0,
    channel: AudioChannel = 'sfx'
  ): void {
    if (this.muted || !this.ctx) return;
    const chVol = channel === 'bgm' ? this.bgmVolume : 1.0;
    const scaledVol = vol * chVol;
    if (scaledVol <= 0.0005) return;

    const now = this.ctx.currentTime + timeOffset;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(scaledVol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    const dest = channel === 'sfx' ? this.getSfxDest() : this.ctx.destination;
    if (!dest) return;
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + duration + 0.005);
  }

  playNoise(
    duration: number,
    vol = 0.08,
    cutoff = 1000,
    channel: AudioChannel = 'sfx',
    filterType: BiquadFilterType = 'highpass',
    timeOffset = 0
  ): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const chVol = channel === 'bgm' ? this.bgmVolume : 1.0;
    const scaledVol = vol * chVol;
    if (scaledVol <= 0.0005) return;

    const now = this.ctx.currentTime + timeOffset;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = cutoff;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(scaledVol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    const dest = channel === 'sfx' ? this.getSfxDest() : this.ctx.destination;
    if (!dest) return;
    gain.connect(dest);
    src.start(now);
    src.stop(now + duration + 0.005);
  }

  // ==========================================================================
  // Industrial Electronic Rock × Breakbeat Instrument Synthesizers
  // (Zero harsh square oscillators — pure sawtooth/triangle + WaveShaper + LP)
  // ==========================================================================

  /**
   * Palm-Muted Electric Guitar Chug & Power Chord (Root + Perfect 5th).
   * Uses sawtooth oscillators driven into WaveShaper distortion, shaped by a tight
   * Lowpass 750Hz filter with short Decay envelope for authentic industrial palm-mute chugs.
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
    const fifthFreq = rootFreq * 1.498307; // Exact equal-tempered Perfect 5th

    // Short tight decay envelope for palm-muted chug; controlled sustain for open accents
    const dur = palmMute
      ? Math.min(0.105, Math.max(0.062, durationSec * 0.68))
      : Math.max(0.13, Math.min(0.28, durationSec * 0.9));

    // Per-voice pre-amp & post-chug Lowpass 750Hz resonant envelope
    const voiceShaper = ctx.createWaveShaper();
    voiceShaper.curve = this.isOverdriveActive() ? this.metalCurve : this.industrialCurve;

    const chugFilter = ctx.createBiquadFilter();
    chugFilter.type = 'lowpass';
    if (palmMute) {
      // Tight industrial palm-mute chug anchored at 750Hz Lowpass with rapid percussive decay
      chugFilter.frequency.setValueAtTime(1180, time);
      chugFilter.frequency.exponentialRampToValueAtTime(750, time + 0.022);
      chugFilter.frequency.exponentialRampToValueAtTime(420, time + dur);
      chugFilter.Q.value = 1.65;
    } else {
      // Open accented power chord: fuller midrange bite without harsh fizz
      chugFilter.frequency.setValueAtTime(2150, time);
      chugFilter.frequency.exponentialRampToValueAtTime(980, time + dur);
      chugFilter.Q.value = 0.95;
    }

    const env = ctx.createGain();
    const peak = (palmMute ? 0.58 : 0.48) * velocity;
    env.gain.setValueAtTime(0.0008, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.004);
    if (palmMute) {
      env.gain.exponentialRampToValueAtTime(0.001, time + dur);
    } else {
      env.gain.setValueAtTime(peak * 0.82, time + Math.min(0.035, dur * 0.35));
      env.gain.exponentialRampToValueAtTime(0.001, time + dur + 0.025);
    }

    voiceShaper.connect(chugFilter);
    chugFilter.connect(env);
    env.connect(this.rhythmInput);

    // Pure sawtooth Power Chord (Root + Perfect 5th + subtle detuned double-tracked sawtooth)
    const voices: Array<{ freq: number; detune: number; gain: number }> = [
      { freq: rootFreq, detune: -5, gain: 0.58 },
      { freq: rootFreq, detune: 5, gain: 0.38 },
      { freq: fifthFreq, detune: 4, gain: 0.52 },
    ];

    const stopAt = time + dur + 0.035;
    for (const v of voices) {
      const osc = ctx.createOscillator();
      const vGain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(v.freq, time);
      osc.detune.setValueAtTime(v.detune, time);
      vGain.gain.value = v.gain;
      osc.connect(vGain);
      vGain.connect(voiceShaper);
      osc.start(time);
      osc.stop(stopAt);
    }

    // Crisp muted pick-scrape transient
    if (this.noiseBuffer) {
      const pick = ctx.createBufferSource();
      pick.buffer = this.noiseBuffer;
      const pickBp = ctx.createBiquadFilter();
      pickBp.type = 'bandpass';
      pickBp.frequency.value = palmMute ? 1350 : 2100;
      pickBp.Q.value = 1.6;
      const pickGain = ctx.createGain();
      pickGain.gain.setValueAtTime(0.18 * velocity, time);
      pickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.01);
      pick.connect(pickBp);
      pickBp.connect(pickGain);
      pickGain.connect(this.rhythmInput);
      pick.start(time);
      pick.stop(time + 0.013);
    }
  }

  /**
   * High-Register Distorted Electric Guitar Lead Solo (Boss Battle / FEVER).
   * Dual detuned sawtooth + warm triangle harmonic core (zero harsh square waves)
   * with expressive hammer-on slide and delayed vibrato.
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
    env.gain.setValueAtTime(peak * 0.85, time + Math.min(0.05, dur * 0.4));
    env.gain.exponentialRampToValueAtTime(0.001, time + dur + 0.045);

    const toneFilter = ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.frequency.setValueAtTime(4400, time);
    toneFilter.frequency.exponentialRampToValueAtTime(2550, time + dur);

    toneFilter.connect(env);
    env.connect(this.soloInput);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const osc3 = ctx.createOscillator();
    const g1 = ctx.createGain();
    const g2 = ctx.createGain();
    const g3 = ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc3.type = 'triangle';
    g1.gain.value = 0.56;
    g2.gain.value = 0.34;
    g3.gain.value = 0.28;

    const startFreq =
      options.slideFrom !== undefined ? midiToFreq(options.slideFrom) : targetFreq * 0.992;
    const slideDur = options.slideFrom !== undefined ? Math.min(0.045, dur * 0.35) : 0.012;

    osc1.frequency.setValueAtTime(startFreq, time);
    osc1.frequency.exponentialRampToValueAtTime(targetFreq, time + slideDur);
    osc2.frequency.setValueAtTime(startFreq, time);
    osc2.frequency.exponentialRampToValueAtTime(targetFreq, time + slideDur);
    osc3.frequency.setValueAtTime(startFreq * 0.5, time);
    osc3.frequency.exponentialRampToValueAtTime(targetFreq * 0.5, time + slideDur);

    osc1.detune.setValueAtTime(-5, time);
    osc2.detune.setValueAtTime(6, time);

    const stopAt = time + dur + 0.055;

    if (options.vibrato && dur >= 0.16) {
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 5.8;
      const vibDelay = Math.min(0.08, dur * 0.3);
      lfoGain.gain.setValueAtTime(0, time);
      lfoGain.gain.setValueAtTime(0, time + vibDelay);
      lfoGain.gain.linearRampToValueAtTime(22, time + vibDelay + 0.08);
      lfo.connect(lfoGain);
      lfoGain.connect(osc1.detune);
      lfoGain.connect(osc2.detune);
      lfo.start(time);
      lfo.stop(stopAt);
    }

    osc1.connect(g1);
    osc2.connect(g2);
    osc3.connect(g3);
    g1.connect(toneFilter);
    g2.connect(toneFilter);
    g3.connect(toneFilter);

    osc1.start(time);
    osc2.start(time);
    osc3.start(time);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
    osc3.stop(stopAt);
  }

  /**
   * Industrial Heavy Bassline (Clean Sub-Weight + Driven Sawtooth Growl).
   */
  private triggerIndustrialBass(
    time: number,
    midi: number,
    durationSec: number,
    style: 'industrial' | 'synth',
    accent: boolean
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.bassBus || !this.bassDriveShaper) return;

    const freq = midiToFreq(midi);
    const dur = Math.max(0.06, durationSec);
    const vel = accent ? 1.0 : 0.76;

    // Layer 1: Tight Sub-Bass weight
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = freq < 62 ? 'sine' : 'triangle';
    subOsc.frequency.setValueAtTime(freq, time);
    subGain.gain.setValueAtTime(0.001, time);
    subGain.gain.linearRampToValueAtTime(0.48 * vel, time + 0.005);
    subGain.gain.exponentialRampToValueAtTime(0.001, time + dur + 0.02);
    subOsc.connect(subGain);
    subGain.connect(this.bassBus);
    subOsc.start(time);
    subOsc.stop(time + dur + 0.025);

    // Layer 2: Gritty Industrial Mid-Bass Growl through Bass Drive
    const midOsc = ctx.createOscillator();
    const midFilter = ctx.createBiquadFilter();
    const midGain = ctx.createGain();
    midOsc.type = 'sawtooth';
    midOsc.frequency.setValueAtTime(freq, time);
    midFilter.type = 'lowpass';
    midFilter.Q.value = style === 'synth' ? 3.0 : 1.8;
    const filterStart = style === 'synth' ? (accent ? 1900 : 1200) : accent ? 1180 : 760;
    const filterEnd = 200;
    midFilter.frequency.setValueAtTime(filterStart, time);
    midFilter.frequency.exponentialRampToValueAtTime(filterEnd, time + dur);

    midGain.gain.setValueAtTime(0.001, time);
    midGain.gain.linearRampToValueAtTime((style === 'synth' ? 0.34 : 0.31) * vel, time + 0.004);
    midGain.gain.exponentialRampToValueAtTime(0.001, time + dur + 0.015);

    midOsc.connect(midFilter);
    midFilter.connect(midGain);
    midGain.connect(this.bassDriveShaper);
    midOsc.start(time);
    midOsc.stop(time + dur + 0.02);
  }

  /**
   * Breakbeat Sub-Heavy Kick Drum (emphasizing Beat 1 and Beat 2.5 punch).
   */
  private triggerBreakKick(time: number, velocity = 1.0, tight = false): void {
    const ctx = this.ctx;
    if (!ctx || !this.drumBus) return;

    const decay = tight ? 0.105 : 0.165;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(tight ? 165 : 158, time);
    osc.frequency.exponentialRampToValueAtTime(52, time + 0.036);
    osc.frequency.exponentialRampToValueAtTime(30, time + decay);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.78 * velocity, time + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.001, time + decay);

    osc.connect(gain);
    gain.connect(this.drumBus);
    osc.start(time);
    osc.stop(time + decay + 0.012);

    // Industrial beater punch transient
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(480, time);
    clickOsc.frequency.exponentialRampToValueAtTime(88, time + 0.017);
    clickGain.gain.setValueAtTime(0.24 * velocity, time);
    clickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.019);
    clickOsc.connect(clickGain);
    clickGain.connect(this.drumBus);
    clickOsc.start(time);
    clickOsc.stop(time + 0.022);

    if (this.noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2800;
      bp.Q.value = 1.5;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.16 * velocity, time);
      ng.gain.exponentialRampToValueAtTime(0.001, time + 0.012);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.drumBus);
      n.start(time);
      n.stop(time + 0.015);
    }
  }

  /**
   * Crisp Breakbeat Snare on Beats 2 & 4 with punchy shell crack + short gated plate reverb.
   */
  private triggerBreakSnare(time: number, velocity = 1.0, ghost = false): void {
    const ctx = this.ctx;
    if (!ctx || !this.drumBus || !this.noiseBuffer) return;

    const shellDur = ghost ? 0.055 : 0.095;
    const wireDur = ghost ? 0.075 : 0.135;

    // 1. Snare shell crack
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(ghost ? 265 : 242, time);
    bodyOsc.frequency.exponentialRampToValueAtTime(128, time + shellDur * 0.8);
    bodyGain.gain.setValueAtTime((ghost ? 0.22 : 0.42) * velocity, time);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, time + shellDur);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(this.drumBus);
    bodyOsc.start(time);
    bodyOsc.stop(time + shellDur + 0.01);

    // 2. Crisp snare wire snap + short reverb send
    const snapSrc = ctx.createBufferSource();
    snapSrc.buffer = this.noiseBuffer;
    const snapHp = ctx.createBiquadFilter();
    snapHp.type = 'highpass';
    snapHp.frequency.value = ghost ? 1850 : 1450;
    const snapPeak = ctx.createBiquadFilter();
    snapPeak.type = 'peaking';
    snapPeak.frequency.value = 3100;
    snapPeak.gain.value = 5.0;
    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime((ghost ? 0.24 : 0.48) * velocity, time);
    snapGain.gain.exponentialRampToValueAtTime(0.001, time + wireDur);

    snapSrc.connect(snapHp);
    snapHp.connect(snapPeak);
    snapPeak.connect(snapGain);
    snapGain.connect(this.drumBus);
    if (!ghost && this.drumReverbSend) {
      snapGain.connect(this.drumReverbSend);
    }
    snapSrc.start(time);
    snapSrc.stop(time + wireDur + 0.012);

    // 3. Tight short industrial room tail on main Beat 2 & 4 hits
    if (!ghost) {
      const tailSrc = ctx.createBufferSource();
      tailSrc.buffer = this.noiseBuffer;
      const tailBp = ctx.createBiquadFilter();
      tailBp.type = 'bandpass';
      tailBp.frequency.value = 1850;
      tailBp.Q.value = 0.85;
      const tailGain = ctx.createGain();
      tailGain.gain.setValueAtTime(0.001, time);
      tailGain.gain.linearRampToValueAtTime(0.15 * velocity, time + 0.014);
      tailGain.gain.exponentialRampToValueAtTime(0.001, time + 0.175);
      tailSrc.connect(tailBp);
      tailBp.connect(tailGain);
      tailGain.connect(this.drumBus);
      tailSrc.start(time);
      tailSrc.stop(time + 0.185);
    }
  }

  /**
   * Dynamic 16th-note Hi-hat with strong/weak groove velocity and crisp metallic shimmer.
   */
  private triggerBreakHiHat(time: number, velocity = 0.7, open = false): void {
    const ctx = this.ctx;
    if (!ctx || !this.drumBus || !this.noiseBuffer) return;

    const dur = open ? 0.16 : 0.034;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = open ? 7000 : 8400;
    const shimmer = ctx.createBiquadFilter();
    shimmer.type = 'peaking';
    shimmer.frequency.value = 10600;
    shimmer.Q.value = 1.5;
    shimmer.gain.value = 4.5;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime((open ? 0.2 : 0.16) * velocity, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    src.connect(hp);
    hp.connect(shimmer);
    shimmer.connect(gain);
    gain.connect(this.drumBus);
    src.start(time);
    src.stop(time + dur + 0.01);
  }

  /**
   * Industrial Crash Cymbal for 4-bar phrase entrances, Boss intros & FEVER ignition.
   */
  private triggerBreakCrash(time: number, velocity = 0.85): void {
    const ctx = this.ctx;
    if (!ctx || !this.drumBus || !this.noiseBuffer) return;

    const dur = 0.62;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 4800;
    const peak = ctx.createBiquadFilter();
    peak.type = 'peaking';
    peak.frequency.value = 8200;
    peak.gain.value = 3.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.26 * velocity, time);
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
   * Industrial Drum Fill Tom for phrase turnarounds.
   */
  private triggerBreakTom(time: number, freq: number, velocity = 0.85): void {
    const ctx = this.ctx;
    if (!ctx || !this.drumBus) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 1.38, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.7, time + 0.12);
    gain.gain.setValueAtTime(0.36 * velocity, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.14);

    osc.connect(gain);
    gain.connect(this.drumBus);
    if (this.drumReverbSend) {
      gain.connect(this.drumReverbSend);
    }
    osc.start(time);
    osc.stop(time + 0.15);
  }

  /**
   * Dramatic Low-Volume Orchestral Synth Strings Pad (4-bar epic tension bed).
   * Layered detuned sawtooth + warm triangle string voices with slow bow swell.
   */
  private triggerDramaticStrings(
    time: number,
    midiNotes: readonly number[],
    durationSec: number,
    velocity = 0.7
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.stringsBus) return;

    const dur = Math.max(0.5, durationSec);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(720, time);
    filter.frequency.linearRampToValueAtTime(1680, time + Math.min(0.45, dur * 0.35));
    filter.frequency.exponentialRampToValueAtTime(860, time + dur);
    filter.Q.value = 0.9;

    const env = ctx.createGain();
    const peak = 0.115 * velocity;
    const attack = Math.min(0.28, dur * 0.22);
    env.gain.setValueAtTime(0.001, time);
    env.gain.linearRampToValueAtTime(peak, time + attack);
    env.gain.setValueAtTime(peak * 0.88, time + dur * 0.78);
    env.gain.exponentialRampToValueAtTime(0.001, time + dur + 0.16);

    filter.connect(env);
    env.connect(this.stringsBus);

    const stopAt = time + dur + 0.18;
    for (let i = 0; i < midiNotes.length; i++) {
      const freq = midiToFreq(midiNotes[i]);
      // Dual gently detuned sawtooth string ensemble + warm triangle body
      for (const [wave, det, gainScale] of [
        ['sawtooth', -7, 0.42],
        ['sawtooth', 7, 0.42],
        ['triangle', 0, 0.36],
      ] as const) {
        const osc = ctx.createOscillator();
        const vg = ctx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(freq, time);
        osc.detune.setValueAtTime(det, time);
        vg.gain.value = gainScale;
        osc.connect(vg);
        vg.connect(filter);
        osc.start(time);
        osc.stop(stopAt);
      }
    }
  }

  /**
   * Subtle Industrial Electro 16th-Note Pulse Arp (warm lowpass-filtered sawtooth).
   */
  private triggerIndustrialArp(
    time: number,
    midi: number,
    durationSec: number,
    velocity = 0.65
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.synthBus) return;

    const freq = midiToFreq(midi);
    const dur = Math.max(0.055, durationSec);
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.Q.value = 2.6;
    filter.frequency.setValueAtTime(2400, time);
    filter.frequency.exponentialRampToValueAtTime(520, time + dur);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.14 * velocity, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur + 0.015);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.synthBus);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  // ==========================================================================
  // Lookahead Breakbeat Step Sequencer
  // ==========================================================================

  private scheduleSynthStep(step: number, time: number, stepDur: number): void {
    const track = SYNTH_TRACKS[this.currentSynthTrackId];
    const bar = Math.floor(step / 16) % 8;
    const stepInBar = step % 16;
    const shift = this.getSemitoneShift();
    const overdrive = this.isOverdriveActive();
    const isBoss = this.bgmMode === 'boss' || track.id === 'boss_metal';
    const pressure = overdrive || isBoss;

    // Instant hype crash when FEVER or Boss Berserk engages!
    if (this.pendingOverdriveCrash) {
      this.pendingOverdriveCrash = false;
      this.triggerBreakCrash(time, 0.98);
    }

    // 1) Palm-Muted Electric Guitar Syncopated Chug Riff (Sawtooth + WaveShaper + 750Hz LP)
    const guitarRoot = track.guitarBarRoots[bar];
    const rhythmHit = track.getRhythmHit(bar, stepInBar, guitarRoot, pressure);
    if (rhythmHit) {
      this.triggerPowerChord(
        time,
        rhythmHit.midi + shift,
        rhythmHit.len * stepDur,
        rhythmHit.palmMute,
        (rhythmHit.gain ?? 0.9) * (pressure ? 1.08 : 1.0)
      );
    }

    // 2) Heavy Industrial Bassline
    const bassRoot = track.barRoots[bar];
    const bassNote = track.getBassNote(bar, stepInBar, bassRoot, pressure);
    if (bassNote) {
      this.triggerIndustrialBass(
        time,
        bassNote.midi + shift,
        bassNote.len * stepDur,
        track.bassStyle,
        bassNote.accent || pressure
      );
    }

    // 3) High-Register Distorted Electric Guitar Lead Solo (Engages during Boss Battle or FEVER!)
    if (this.isLeadSoloActive()) {
      const soloNote = track.soloMap[step];
      if (soloNote) {
        this.triggerGuitarSolo(time, soloNote.midi + shift, soloNote.len * stepDur, {
          slideFrom: soloNote.slideFrom !== undefined ? soloNote.slideFrom + shift : undefined,
          vibrato: soloNote.vibrato,
          gain: (soloNote.gain ?? 1.0) * (overdrive ? 1.1 : 1.0),
        });
      }
    }

    // 4) Dramatic Low-Volume Orchestral Synth Strings Pad (swells across every 4-bar phrase!)
    if (stepInBar === 0 && (bar === 0 || bar === 2 || bar === 4 || bar === 6)) {
      const chord = track.stringChords[bar];
      if (chord) {
        const transposed = chord.map((m) => m + shift);
        const isPhraseStart = bar === 0 || bar === 4;
        // 2-bar lush overlapping swell, extra dramatic weight on every 4-bar phrase downbeat (bar 0 & 4)
        this.triggerDramaticStrings(
          time,
          transposed,
          stepDur * 31.5,
          (isPhraseStart ? 0.92 : 0.72) * (pressure ? 1.12 : 1.0)
        );
      }
    }

    // 5) Optional Industrial Electro 16th-Note Pulse Arp (subtle texture under cyber/cosmic stages)
    if (track.arpChords) {
      const arpNotes = track.arpChords[bar];
      if (arpNotes && arpNotes.length > 0) {
        const arpPattern = [0, 1, 2, 3, 2, 1, 3, 2];
        const noteIdx = arpPattern[stepInBar % arpPattern.length] % arpNotes.length;
        const arpMidi = arpNotes[noteIdx] + shift;
        const arpVel = stepInBar % 4 === 0 ? 0.72 : stepInBar % 2 === 0 ? 0.52 : 0.36;
        this.triggerIndustrialArp(time, arpMidi, stepDur * 0.92, arpVel * (pressure ? 1.1 : 0.9));
      }
    }

    // 6) Breakbeat Heavy Drum Kit
    //    - Beat 1 (step 0) & Beat 2.5 (step 6) heavy sub-bass Kick
    //    - Beat 2 (step 4) & Beat 4 (step 12) crisp Snare with short reverb + ghost breakbeat taps
    //    - Dynamic 16th-note Hi-hat groove
    const isPhraseEndFill = (bar === 3 || bar === 7) && stepInBar >= 12;

    if (stepInBar === 0 && (bar === 0 || bar === 4 || (pressure && bar % 2 === 0))) {
      this.triggerBreakCrash(time, bar === 0 || bar === 4 ? 0.92 : 0.72);
    }

    if (isPhraseEndFill) {
      // Punchy Breakbeat turnaround fill into next 4-bar phrase
      const fillToms = [205, 172, 142, 114];
      const tomFreq = fillToms[stepInBar - 12];
      this.triggerBreakTom(time, tomFreq, 0.9);
      if (stepInBar === 12 || stepInBar === 14) {
        this.triggerBreakSnare(time, 0.88, false);
      }
      if (stepInBar === 12 || stepInBar === 15) {
        this.triggerBreakKick(time, 0.95, true);
      }
    } else {
      // Core Breakbeat Kick: strong Beat 1 (step 0) + signature Beat 2.5 (step 6)!
      let kickVel = 0;
      let tightKick = false;

      if (stepInBar === 0) {
        kickVel = 1.05; // Beat 1 anchor
      } else if (stepInBar === 6) {
        kickVel = 1.0; // Beat 2.5 signature breakbeat syncopation!
      } else if (stepInBar === 10 && (bar % 2 === 0 || pressure)) {
        kickVel = 0.88; // Beat 3.5 breakbeat bounce
        tightKick = true;
      } else if (stepInBar === 14 && (bar % 2 === 1 || pressure)) {
        kickVel = 0.84; // Pickup kick before next bar
        tightKick = true;
      } else if (pressure && (stepInBar === 3 || stepInBar === 8 || stepInBar === 15)) {
        // Boss / FEVER rhythmic pressure kicks
        kickVel = stepInBar === 8 ? 0.9 : 0.78;
        tightKick = true;
      } else if (track.breakbeatStyle === 'boss_assault' && (stepInBar === 1 || stepInBar === 9)) {
        kickVel = 0.82;
        tightKick = true;
      }

      if (kickVel > 0) {
        this.triggerBreakKick(time, kickVel, tightKick);
      }

      // Snare on Beat 2 (step 4) & Beat 4 (step 12) + authentic breakbeat ghost notes
      if (stepInBar === 4 || stepInBar === 12) {
        this.triggerBreakSnare(time, 1.02, false);
      } else if (stepInBar === 7 || stepInBar === 9) {
        // Classic breakbeat syncopated ghost snare taps
        if (bar % 2 === 1 || pressure) {
          this.triggerBreakSnare(time, 0.42, true);
        }
      } else if (stepInBar === 15 && (bar % 2 === 1 || pressure)) {
        this.triggerBreakSnare(time, 0.56, true);
      }

      // Dynamic 16th-Note Hi-hat Pattern (clear strong/weak groove velocity)
      const openHat =
        stepInBar === 14 ||
        (stepInBar === 6 && track.breakbeatStyle === 'cyber_break' && bar % 2 === 1);
      const hatAccentMap = [
        0.92, 0.34, 0.72, 0.38,
        0.86, 0.32, 0.82, 0.42,
        0.9, 0.34, 0.76, 0.4,
        0.88, 0.36, 0.94, 0.46,
      ];
      const baseHatVel = hatAccentMap[stepInBar];
      const hatVel = pressure ? Math.min(1.0, baseHatVel * 1.12) : baseHatVel;
      this.triggerBreakHiHat(time, hatVel, openHat);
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
        this.nextStepTime = this.ctx.currentTime + 0.03;
        return;
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
        this.nextStepTime = this.ctx.currentTime + 0.03;
        return;
      }

      const now = this.ctx.currentTime;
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

  // ==========================================================================
  // Arcade-Grade Layered Combat SFX
  // ==========================================================================

  /** Heavy punchy Vulcan cannon fire: ballistic low-mid thump + crisp mechanical snap */
  shoot(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastShootSfxAt < 0.038) return;
    this.lastShootSfxAt = now;
    // Low-mid ballistic body thump
    this.playTone(230, 68, 0.062, 'triangle', 0.075);
    // Crisp bolt snap
    this.playTone(680, 210, 0.042, 'sawtooth', 0.028);
    this.playNoise(0.028, 0.045, 2200, 'sfx', 'bandpass');
  }

  /** Deep plasma laser beam fire: punchy sub-ignition + focused harmonic zing */
  laser(): void {
    if (this.muted || !this.ctx) return;
    this.playTone(260, 95, 0.075, 'triangle', 0.065);
    this.playTone(1180, 560, 0.085, 'sawtooth', 0.034);
    this.playTone(1640, 880, 0.065, 'sine', 0.032);
  }

  /** High-voltage chain lightning discharge: electric crackle + arc snap */
  zap(): void {
    if (this.muted || !this.ctx) return;
    this.playTone(1580, 420, 0.075, 'sawtooth', 0.036);
    this.playTone(290, 82, 0.06, 'triangle', 0.055);
    this.playNoise(0.055, 0.065, 3400, 'sfx', 'bandpass');
  }

  /** Heavy crescent plasma wave cannon: low booming resonance + sweeping pulse */
  wave(): void {
    if (this.muted || !this.ctx) return;
    this.playTone(185, 68, 0.12, 'sine', 0.085);
    this.playTone(340, 740, 0.11, 'triangle', 0.055);
    this.playNoise(0.08, 0.045, 1100, 'sfx', 'bandpass');
  }

  /** Volcanic magma mortar blast: deep ignition kick + thermal crackle */
  magma(): void {
    if (this.muted || !this.ctx) return;
    this.playTone(175, 48, 0.135, 'sine', 0.11);
    this.playTone(280, 92, 0.115, 'sawtooth', 0.055);
    this.playNoise(0.09, 0.065, 720, 'sfx', 'lowpass');
  }

  /** Pressurized homing missile launch: thruster whoosh + sharp booster sweep */
  missile(): void {
    if (this.muted || !this.ctx) return;
    this.playTone(290, 720, 0.095, 'triangle', 0.045);
    this.playNoise(0.095, 0.052, 1900, 'sfx', 'bandpass');
  }

  /** Energy shield deflection shimmer */
  shieldBlock(): void {
    if (this.muted || !this.ctx) return;
    this.playTone(860, 1480, 0.065, 'sine', 0.055);
    this.playTone(1290, 1920, 0.05, 'triangle', 0.032, 0.01);
  }

  /** Laser lock-on charge warning sweep */
  laserWarn(): void {
    if (this.muted || !this.ctx) return;
    this.playTone(620, 1380, 0.22, 'triangle', 0.08);
    this.playTone(930, 1860, 0.2, 'sine', 0.055, 0.02);
  }

  /**
   * Industrial Boss Entrance Rising Warning Klaxon Siren!
   * Sweeps upward with resonant industrial brass/sawtooth bite + sub-drone pulse.
   */
  bossWarningSiren(): void {
    if (this.muted || !this.ctx) return;
    const ctx = this.ctx;
    const dest = this.getSfxDest();
    if (!dest) return;
    const now = ctx.currentTime;

    const triggerSweep = (startOffset: number) => {
      const t0 = now + startOffset;
      const dur = 0.52;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(480, t0);
      filter.frequency.exponentialRampToValueAtTime(1650, t0 + dur * 0.85);
      filter.Q.value = 2.2;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.19, t0 + 0.05);
      gain.gain.setValueAtTime(0.17, t0 + dur * 0.78);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

      filter.connect(gain);
      gain.connect(dest);

      for (const [det, mult] of [
        [-6, 1.0],
        [6, 1.0],
        [0, 1.5],
      ] as const) {
        const osc = ctx.createOscillator();
        osc.type = mult === 1.5 ? 'triangle' : 'sawtooth';
        osc.frequency.setValueAtTime(245 * mult, t0);
        osc.frequency.exponentialRampToValueAtTime(740 * mult, t0 + dur * 0.88);
        osc.detune.setValueAtTime(det, t0);
        osc.connect(filter);
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
      }

      // Low menacing sub-pulse beneath the siren
      const sub = ctx.createOscillator();
      const subG = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(64, t0);
      sub.frequency.linearRampToValueAtTime(86, t0 + dur);
      subG.gain.setValueAtTime(0.001, t0);
      subG.gain.linearRampToValueAtTime(0.16, t0 + 0.06);
      subG.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      sub.connect(subG);
      subG.connect(dest);
      sub.start(t0);
      sub.stop(t0 + dur + 0.02);
    };

    triggerSweep(0);
    triggerSweep(0.6);
  }

  /** Boss mega-beam firing roar */
  bossLaser(): void {
    if (this.muted || !this.ctx) return;
    this.playNoise(0.75, 0.2, 650, 'sfx', 'lowpass');
    this.playTone(380, 74, 0.75, 'sawtooth', 0.14);
    this.playTone(110, 38, 0.78, 'sine', 0.18);
  }

  /**
   * Crisp Metallic Armor Ricochet / Impact Ping.
   * Dual inharmonic high-mid metallic partials + tight body thud.
   */
  hit(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastHitSfxAt < 0.028) return;
    this.lastHitSfxAt = now;

    // Slight pitch jitter so rapid impacts feel organic and tactile
    const jitter = 0.92 + Math.random() * 0.18;
    // Crisp metallic ricochet ping
    this.playTone(1680 * jitter, 1180 * jitter, 0.044, 'triangle', 0.052);
    this.playTone(2840 * jitter, 2240 * jitter, 0.032, 'sine', 0.032);
    // Solid impact punch
    this.playTone(215, 78, 0.045, 'triangle', 0.062);
  }

  /** Alias for explicit armored hull impacts */
  armorHit(): void {
    this.hit();
  }

  /**
   * Sharp Armor-Piercing Critical Hit SFX!
   * Bright metallic ring + crisp punchy crack so crits feel immediately rewarding.
   */
  critHit(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastCritSfxAt < 0.045) return;
    this.lastCritSfxAt = now;

    const jitter = 0.96 + Math.random() * 0.09;
    this.playTone(2350 * jitter, 3280 * jitter, 0.068, 'triangle', 0.072);
    this.playTone(3620 * jitter, 4680 * jitter, 0.055, 'sine', 0.052, 0.008);
    this.playTone(280, 62, 0.075, 'sine', 0.11);
    this.playNoise(0.035, 0.07, 3600, 'sfx', 'bandpass');
  }

  powerup(): void {
    if (this.muted || !this.ctx) return;
    this.playTone(523, 880, 0.1, 'triangle', 0.095);
    this.playTone(880, 1318, 0.16, 'sine', 0.095, 0.075);
  }

  /**
   * Multi-layered Explosion SFX (crisp punch for regular foes; heavy sub-rumble for big ships).
   */
  explosion(big = false): void {
    if (this.muted || !this.ctx) return;
    if (big) {
      // Heavy multi-layer explosion with sub-bass punch
      this.playTone(112, 26, 0.44, 'sine', 0.24);
      this.playTone(175, 42, 0.34, 'triangle', 0.13);
      this.playNoise(0.42, 0.18, 680, 'sfx', 'lowpass');
      this.playNoise(0.08, 0.12, 2200, 'sfx', 'bandpass');
    } else {
      this.playTone(185, 48, 0.16, 'triangle', 0.1);
      this.playNoise(0.15, 0.09, 950, 'sfx', 'lowpass');
      this.playNoise(0.04, 0.06, 2600, 'sfx', 'bandpass');
    }
  }

  /**
   * Earth-shattering Sub-Bass Boom for Boss Armor Breaks, Elite Ship / Boss Kills & Ultimates!
   */
  subBassBoom(intensity = 1.0): void {
    if (this.muted || !this.ctx) return;
    const ctx = this.ctx;
    const dest = this.getSfxDest();
    if (!dest) return;
    const now = ctx.currentTime;
    const scale = Math.max(0.5, Math.min(1.4, intensity));
    const dur = 0.85 * scale;

    // 1. Massive Sub-Bass Sine Drop (96Hz -> 24Hz)
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(96, now);
    subOsc.frequency.exponentialRampToValueAtTime(38, now + 0.18);
    subOsc.frequency.exponentialRampToValueAtTime(24, now + dur);

    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.36 * scale, now + 0.008);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    subOsc.connect(subGain);
    subGain.connect(dest);
    subOsc.start(now);
    subOsc.stop(now + dur + 0.03);

    // 2. Warm Saturated Mid-Bass Shockwave Punch
    const bodyOsc = ctx.createOscillator();
    const bodyFilter = ctx.createBiquadFilter();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'sawtooth';
    bodyOsc.frequency.setValueAtTime(145, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(32, now + dur * 0.72);
    bodyFilter.type = 'lowpass';
    bodyFilter.frequency.setValueAtTime(620, now);
    bodyFilter.frequency.exponentialRampToValueAtTime(95, now + dur * 0.72);
    bodyGain.gain.setValueAtTime(0.18 * scale, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.75);
    bodyOsc.connect(bodyFilter);
    bodyFilter.connect(bodyGain);
    bodyGain.connect(dest);
    bodyOsc.start(now);
    bodyOsc.stop(now + dur * 0.78);

    // 3. Sweeping Lowpass Blast Roar + Crisp Initial Crack
    if (this.noiseBuffer) {
      const roar = ctx.createBufferSource();
      roar.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1400, now);
      lp.frequency.exponentialRampToValueAtTime(140, now + dur * 0.9);
      const rg = ctx.createGain();
      rg.gain.setValueAtTime(0.24 * scale, now);
      rg.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.92);
      roar.connect(lp);
      lp.connect(rg);
      rg.connect(dest);
      roar.start(now);
      roar.stop(now + dur);

      // Sharp detonation crack transient
      const crack = ctx.createBufferSource();
      crack.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2400;
      bp.Q.value = 0.9;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.16 * scale, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      crack.connect(bp);
      bp.connect(cg);
      cg.connect(dest);
      crack.start(now);
      crack.stop(now + 0.075);
    }
  }

  /** Massive Nuclear / Boss Death Detonation */
  nuke(): void {
    this.subBassBoom(1.18);
  }

  graze(): void {
    if (this.muted || !this.ctx) return;
    this.playTone(1720, 2420, 0.038, 'sine', 0.038);
  }

  emp(): void {
    if (this.muted || !this.ctx) return;
    this.subBassBoom(0.85);
    this.playTone(1340, 160, 0.68, 'sine', 0.16);
    this.playTone(920, 210, 0.56, 'triangle', 0.12, 0.06);
  }
}

export const audioSys = new AudioSystem();
