import { STAGES } from '../config/stages';
import type { StageTheme } from '../game/types';

export type BgmMode = 'normal' | 'boss';
export type BgmScene = 'lobby' | 'normal' | 'boss' | 'victory';
export type AudioTrackMode = 'mp3' | 'synth';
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

const REMOTE_AUDIO_BASE = 'https://deathknight12344-collab.github.io/taojinke-assets/audio/';
const REMOTE_MP3_TRACKS: Record<BgmScene, readonly string[]> = {
  lobby: [`${REMOTE_AUDIO_BASE}bgm_real_09_tactical_lobby.mp3`],
  normal: [
    `${REMOTE_AUDIO_BASE}bgm_real_08_raiden_mach_barrage.mp3`,
    `${REMOTE_AUDIO_BASE}bgm_real_01_sci_fi_assault.mp3`,
    `${REMOTE_AUDIO_BASE}bgm_real_03_cyber_overdrive.mp3`,
    `${REMOTE_AUDIO_BASE}bgm_real_12_megaman_cyber_run.mp3`,
    `${REMOTE_AUDIO_BASE}bgm_real_16_ro_castle_epic.mp3`,
    `${REMOTE_AUDIO_BASE}bgm_real_02_terran_frontier.mp3`,
    `${REMOTE_AUDIO_BASE}bgm_real_10_protoss_sanctum.mp3`,
    `${REMOTE_AUDIO_BASE}bgm_real_11_icecrown_citadel.mp3`,
  ],
  boss: [
    `${REMOTE_AUDIO_BASE}bgm_real_17_space_dreadnought_boss.mp3`,
    `${REMOTE_AUDIO_BASE}bgm_real_04_boss_apocalypse.mp3`,
    `${REMOTE_AUDIO_BASE}bgm_real_14_reactor_meltdown.mp3`,
  ],
  victory: [`${REMOTE_AUDIO_BASE}bgm_real_18_victory_triumph.mp3`],
};

export interface RemoteTrackEntry {
  id: string;
  scene: BgmScene;
  title: string;
  url: string;
}

export const REMOTE_TRACK_CATALOG: readonly RemoteTrackEntry[] = [
  {
    id: '#09',
    scene: 'lobby',
    title: '#09 戰術大廳',
    url: `${REMOTE_AUDIO_BASE}bgm_real_09_tactical_lobby.mp3`,
  },
  {
    id: '#08',
    scene: 'normal',
    title: '#08 音速彈幕',
    url: `${REMOTE_AUDIO_BASE}bgm_real_08_raiden_mach_barrage.mp3`,
  },
  {
    id: '#01',
    scene: 'normal',
    title: '#01 星際突擊',
    url: `${REMOTE_AUDIO_BASE}bgm_real_01_sci_fi_assault.mp3`,
  },
  {
    id: '#03',
    scene: 'normal',
    title: '#03 賽博超載',
    url: `${REMOTE_AUDIO_BASE}bgm_real_03_cyber_overdrive.mp3`,
  },
  {
    id: '#12',
    scene: 'normal',
    title: '#12 疾走核心',
    url: `${REMOTE_AUDIO_BASE}bgm_real_12_megaman_cyber_run.mp3`,
  },
  {
    id: '#16',
    scene: 'normal',
    title: '#16 古城史詩',
    url: `${REMOTE_AUDIO_BASE}bgm_real_16_ro_castle_epic.mp3`,
  },
  {
    id: '#02',
    scene: 'normal',
    title: '#02 鋼鐵邊境',
    url: `${REMOTE_AUDIO_BASE}bgm_real_02_terran_frontier.mp3`,
  },
  {
    id: '#10',
    scene: 'normal',
    title: '#10 星靈聖殿',
    url: `${REMOTE_AUDIO_BASE}bgm_real_10_protoss_sanctum.mp3`,
  },
  {
    id: '#11',
    scene: 'normal',
    title: '#11 冰封要塞',
    url: `${REMOTE_AUDIO_BASE}bgm_real_11_icecrown_citadel.mp3`,
  },
  {
    id: '#17',
    scene: 'boss',
    title: '#17 星際無畏艦',
    url: `${REMOTE_AUDIO_BASE}bgm_real_17_space_dreadnought_boss.mp3`,
  },
  {
    id: '#04',
    scene: 'boss',
    title: '#04 末日降臨',
    url: `${REMOTE_AUDIO_BASE}bgm_real_04_boss_apocalypse.mp3`,
  },
  {
    id: '#14',
    scene: 'boss',
    title: '#14 反應爐熔毀',
    url: `${REMOTE_AUDIO_BASE}bgm_real_14_reactor_meltdown.mp3`,
  },
  {
    id: '#18',
    scene: 'victory',
    title: '#18 凱旋榮光',
    url: `${REMOTE_AUDIO_BASE}bgm_real_18_victory_triumph.mp3`,
  },
];

const SCHEDULER_INTERVAL_MS = 25;
const SCHEDULE_AHEAD_SEC = 0.11;
const TRACK_LENGTH_STEPS = 64; // 4 bars * 16 sixteenth-note steps (Dm -> Bb -> C -> A)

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
  trackMode?: AudioTrackMode;
}

interface GuitarHit {
  midi: number;
  palmMute: boolean;
  len: number; // duration in 16th-note steps
  gain: number;
}

interface BassHit {
  midi: number;
  len: number;
  accent: boolean;
}

interface WarmTrackDef {
  id: SynthTrackId;
  title: string;
  genre: string;
  baseBpm: number;
  isBoss: boolean;
  /** 4-bar D minor epic rock roots: Dm -> Bb -> C -> A */
  bassRoots: readonly [number, number, number, number];
  /** 4-bar guitar power chord roots sitting cleanly in low-mid body */
  guitarRoots: readonly [number, number, number, number];
  /** 4-bar warm dark gothic synth strings chords (low-mid voiced, zero harsh highs) */
  stringChords: readonly [
    readonly number[],
    readonly number[],
    readonly number[],
    readonly number[],
  ];
  /** Variant index for subtle groove flavor across stage themes while keeping RO Glast Heim identity */
  grooveVariant: 0 | 1 | 2 | 3;
}

// D Minor Epic Rock Progression: Dm (38/50) -> Bb (34/46) -> C (36/48) -> A (33/45)
const DM_BASS_ROOTS: readonly [number, number, number, number] = [38, 34, 36, 33];
const DM_GUITAR_ROOTS: readonly [number, number, number, number] = [50, 46, 48, 45];
const DM_STRING_CHORDS: readonly [
  readonly number[],
  readonly number[],
  readonly number[],
  readonly number[],
] = [
  [50, 57, 62, 65], // Bar 0: Dm  (D3, A3, D4, F4)
  [46, 53, 58, 62], // Bar 1: Bb  (Bb2, F3, Bb3, D4)
  [48, 55, 60, 64], // Bar 2: C   (C3, G3, C4, E4)
  [45, 52, 57, 61], // Bar 3: A   (A2, E3, A3, C#4 - harmonic minor tension into Dm)
];

const DM_BOSS_STRING_CHORDS: readonly [
  readonly number[],
  readonly number[],
  readonly number[],
  readonly number[],
] = [
  [50, 57, 62, 65], // Dm
  [46, 53, 58, 62], // Bb
  [48, 55, 60, 67], // C5/G (broader epic tension)
  [45, 52, 57, 61], // A (gothic dominant turnaround)
];

const WARM_TRACKS: Record<SynthTrackId, WarmTrackDef> = {
  hard_rock: {
    id: 'hard_rock',
    title: '古城風暴 (TeMP Warm Break)',
    genre: 'RO 古城暖聲工業搖滾',
    baseBpm: 138,
    isBoss: false,
    bassRoots: DM_BASS_ROOTS,
    guitarRoots: DM_GUITAR_ROOTS,
    stringChords: DM_STRING_CHORDS,
    grooveVariant: 0,
  },
  cyber_rock: {
    id: 'cyber_rock',
    title: '暗影要塞 (Glast Pulse Rock)',
    genre: 'RO 古城暖聲工業搖滾',
    baseBpm: 138,
    isBoss: false,
    bassRoots: DM_BASS_ROOTS,
    guitarRoots: DM_GUITAR_ROOTS,
    stringChords: DM_STRING_CHORDS,
    grooveVariant: 1,
  },
  symphonic_metal: {
    id: 'symphonic_metal',
    title: '修道院鎮魂曲 (Cathedral Drive)',
    genre: 'RO 古城暖聲工業搖滾',
    baseBpm: 138,
    isBoss: false,
    bassRoots: DM_BASS_ROOTS,
    guitarRoots: DM_GUITAR_ROOTS,
    stringChords: DM_STRING_CHORDS,
    grooveVariant: 2,
  },
  cosmic_synth_rock: {
    id: 'cosmic_synth_rock',
    title: '蒼穹騎士團 (Chivalry Breakbeat)',
    genre: 'RO 古城暖聲工業搖滾',
    baseBpm: 138,
    isBoss: false,
    bassRoots: DM_BASS_ROOTS,
    guitarRoots: DM_GUITAR_ROOTS,
    stringChords: DM_STRING_CHORDS,
    grooveVariant: 3,
  },
  boss_metal: {
    id: 'boss_metal',
    title: '古城霸主覺醒 (TeMP Boss Overdrive)',
    genre: 'RO 古城魔王暖聲工業搖滾',
    baseBpm: 156,
    isBoss: true,
    bassRoots: DM_BASS_ROOTS,
    guitarRoots: DM_GUITAR_ROOTS,
    stringChords: DM_BOSS_STRING_CHORDS,
    grooveVariant: 0,
  },
};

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

function resolveSynthTrackId(
  mode: BgmMode,
  stageIdx: number,
  stageTheme?: StageTheme
): SynthTrackId {
  if (mode === 'boss') return 'boss_metal';
  const theme = stageTheme ?? STAGES[stageIdx]?.theme;
  if (theme && STAGE_THEME_TO_TRACK[theme]) {
    return STAGE_THEME_TO_TRACK[theme];
  }
  return STAGE_TRACK_FALLBACK_ORDER[Math.abs(stageIdx) % STAGE_TRACK_FALLBACK_ORDER.length];
}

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
 * Generates a gentle, warm tube overdrive curve for WaveShaperNode.
 * Soft-clips smoothly without brittle high-frequency fizz.
 */
function createWarmOverdriveCurve(drive = 3.6, asymmetry = 0.1): Float32Array<ArrayBuffer> {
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
 * Syncopated Palm-Muted Power Chord Guitar Riff locked to the RO Glast Heim breakbeat groove.
 * Strictly low-mid warm articulation (bars 0..3 = Dm -> Bb -> C -> A).
 */
function getGuitarRiffHit(
  bar: number,
  stepInBar: number,
  rootMidi: number,
  isBoss: boolean,
  overdrive: boolean,
  variant: 0 | 1 | 2 | 3
): GuitarHit | null {
  // Bar 3 (A5) classic dramatic turnaround pickup into Dm
  if (bar === 3 && stepInBar >= 12) {
    if (stepInBar === 12) return { midi: rootMidi, palmMute: true, len: 1.5, gain: 0.9 };
    if (stepInBar === 14) return { midi: rootMidi + 2, palmMute: false, len: 2.0, gain: 0.96 };
    if (isBoss && stepInBar === 15) return { midi: rootMidi, palmMute: true, len: 0.9, gain: 0.78 };
    return null;
  }

  // Primary breakbeat syncopations (Beat 1, Beat 2.5, Beat 3.5)
  if (stepInBar === 0) return { midi: rootMidi, palmMute: false, len: 2.0, gain: 0.98 };
  if (stepInBar === 2) return { midi: rootMidi, palmMute: true, len: 1.0, gain: 0.76 };
  if (stepInBar === 3) return { midi: rootMidi, palmMute: true, len: 0.9, gain: 0.7 };
  if (stepInBar === 6) {
    // Syncopated punch on beat 2.5 (classic <TeMP it Up> lift)
    return { midi: rootMidi, palmMute: false, len: 2.0, gain: 0.95 };
  }
  if (stepInBar === 8) return { midi: rootMidi, palmMute: true, len: 1.0, gain: 0.76 };
  if (stepInBar === 10) {
    const lift = variant === 1 || variant === 3 ? (bar === 0 ? 3 : 0) : 0;
    return { midi: rootMidi + lift, palmMute: true, len: 1.4, gain: 0.88 };
  }
  if (stepInBar === 12) return { midi: rootMidi, palmMute: true, len: 1.1, gain: 0.82 };
  if (stepInBar === 14) return { midi: rootMidi, palmMute: true, len: 1.4, gain: 0.85 };

  // Extra driving chugs during Boss Battle or FEVER overdrive
  if ((isBoss || overdrive) && (stepInBar === 5 || stepInBar === 9 || stepInBar === 13)) {
    return { midi: rootMidi, palmMute: true, len: 0.85, gain: 0.72 };
  }

  return null;
}

/**
 * Tight Octave-Jumping Bassline (root <-> root + 12) driving the D minor rock groove.
 */
function getOctaveBassHit(
  bar: number,
  stepInBar: number,
  rootMidi: number,
  isBoss: boolean,
  overdrive: boolean
): BassHit | null {
  // Alternating low root & upper octave for propulsive RO Glast Heim energy
  if (stepInBar === 0) return { midi: rootMidi, len: 1.6, accent: true };
  if (stepInBar === 2) return { midi: rootMidi + 12, len: 1.1, accent: false };
  if (stepInBar === 4) return { midi: rootMidi, len: 1.2, accent: false };
  if (stepInBar === 6) return { midi: rootMidi + 12, len: 1.6, accent: true };
  if (stepInBar === 8) return { midi: rootMidi, len: 1.2, accent: false };
  if (stepInBar === 10) return { midi: rootMidi + 12, len: 1.5, accent: true };
  if (stepInBar === 12) return { midi: rootMidi, len: 1.2, accent: false };
  if (stepInBar === 14) {
    // Classic bass walk-up on bar 3 leading smoothly back to Dm
    const walkMidi = bar === 3 ? rootMidi + 2 : rootMidi + 12;
    return { midi: walkMidi, len: 1.4, accent: true };
  }

  // Driving 16th-note octave bounce on Boss / Overdrive
  if ((isBoss || overdrive) && (stepInBar === 3 || stepInBar === 7 || stepInBar === 11 || stepInBar === 15)) {
    const oct = stepInBar === 3 || stepInBar === 11 ? 0 : 12;
    return { midi: rootMidi + oct, len: 0.85, accent: false };
  }
  return null;
}

export class AudioSystem {
  ctx: AudioContext | null = null;
  muted = false;
  bgmVolume = 0.80;
  sfxVolume = 0.92;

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

  // SFX micro-throttling timestamps (prevents rapid-fire audio clipping on mobile)
  private lastHitSfxAt = 0;
  private lastCritSfxAt = 0;
  private lastShootSfxAt = 0;
  private lastReflectPingAt = 0;

  // Shared noise buffer & Warm RO Industrial Rock BGM buses
  private noiseBuffer: AudioBuffer | null = null;
  private bgmMasterGain: GainNode | null = null;
  private bgmWarmMixBus: GainNode | null = null;
  private bgmWarmLowpass: BiquadFilterNode | null = null;
  private sfxMasterGain: GainNode | null = null;

  // 4 Balanced Low-to-Mid BGM Track Buses
  private drumBus: GainNode | null = null;
  private bassBus: GainNode | null = null;
  private guitarInput: GainNode | null = null;
  private guitarShaper: WaveShaperNode | null = null;
  private stringsBus: GainNode | null = null;

  // Warm overdrive curves
  private warmDriveCurve: Float32Array<ArrayBuffer> | null = null;
  private bossDriveCurve: Float32Array<ArrayBuffer> | null = null;

  private fadeTimer: number | null = null;
  private activeSource: ActiveBgmSource = 'idle';
  private trackMode: AudioTrackMode = 'mp3';
  private currentScene: BgmScene | null = null;
  private activeMp3: HTMLAudioElementWithPitch | null = null;
  private fadingMp3: HTMLAudioElementWithPitch | null = null;
  private activeMp3Gain = 0;
  private fadingMp3Gain = 0;
  private activeMp3Url = '';
  private activeTrackTitle = '#09 戰術大廳';
  private currentStageIdx = -1;
  private unlockBound = false;
  private audioUnlocked = false;
  private pendingUnlockReplay = false;
  private auditionIdx = -1;
  private remoteStatus: Record<BgmScene, TrackStatus> = {
    lobby: 'unknown',
    normal: 'unknown',
    boss: 'unknown',
    victory: 'unknown',
  };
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
    this.bindGlobalUnlock();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.activeMp3?.pause();
          this.fadingMp3?.pause();
          if (this.ctx && this.ctx.state === 'running') {
            void this.ctx.suspend().catch(() => {});
          }
        } else if (!this.bgmPaused && this.bgmActive) {
          if (this.ctx && this.ctx.state === 'suspended') {
            void this.ctx.resume().catch(() => {});
          }
          if (this.activeSource === 'mp3' && this.activeMp3 && !this.muted) {
            const p = this.activeMp3.play();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          }
        }
      });
    }
  }

  private bindGlobalUnlock(): void {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    const onUnlock = () => {
      window.removeEventListener('pointerdown', onUnlock, true);
      window.removeEventListener('touchstart', onUnlock, true);
      window.removeEventListener('keydown', onUnlock, true);
      this.audioUnlocked = true;
      this.init();
      if (this.pendingUnlockReplay || (this.bgmActive && !this.bgmPaused && this.trackMode === 'mp3' && this.currentScene)) {
        this.pendingUnlockReplay = false;
        const scene = this.currentScene;
        if (scene) {
          const overrideUrl =
            this.auditionIdx >= 0 ? REMOTE_TRACK_CATALOG[this.auditionIdx]?.url : undefined;
          const overrideTitle =
            this.auditionIdx >= 0 ? REMOTE_TRACK_CATALOG[this.auditionIdx]?.title : undefined;
          this.playRemoteMp3(
            scene,
            Math.max(0, this.bgmStageIdx),
            true,
            true,
            overrideUrl,
            overrideTitle
          );
        }
      }
    };
    window.addEventListener('pointerdown', onUnlock, { capture: true, passive: true });
    window.addEventListener('touchstart', onUnlock, { capture: true, passive: true });
    window.addEventListener('keydown', onUnlock, { capture: true, passive: true });
  }

  getActiveTrackTitle(): string {
    return this.activeTrackTitle;
  }

  auditionNextTrack(): { id: string; title: string } {
    this.init();
    this.audioUnlocked = true;
    this.auditionIdx = (this.auditionIdx + 1) % REMOTE_TRACK_CATALOG.length;
    const entry = REMOTE_TRACK_CATALOG[this.auditionIdx];
    this.trackMode = 'mp3';
    this.saveSettings();
    this.currentScene = entry.scene;
    this.bgmActive = true;
    this.bgmPaused = false;
    this.activeTrackTitle = entry.title;
    this.playRemoteMp3(entry.scene, Math.max(0, this.bgmStageIdx), true, true, entry.url, entry.title);
    this.notifyStateChange();
    return { id: entry.id, title: entry.title };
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
          if (parsed.trackMode === 'mp3' || parsed.trackMode === 'synth') {
            this.trackMode = parsed.trackMode;
          }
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
        trackMode: this.trackMode,
      };
      localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage write errors
    }
  }

  getTrackMode(): AudioTrackMode {
    return this.trackMode;
  }

  setTrackMode(mode: AudioTrackMode): void {
    if (this.trackMode === mode) return;
    this.trackMode = mode;
    this.saveSettings();
    if (this.bgmActive && !this.bgmPaused) {
      if (mode === 'synth') {
        this.stopRemoteMp3(true);
        if (this.currentScene === 'normal' || this.currentScene === 'boss') {
          this.startSynthBgm(
            this.bgmMode,
            this.bgmStageIdx,
            this.bgmIsActiveCb || (() => true),
            this.bgmStageTheme
          );
        } else {
          this.activeSource = 'idle';
        }
      } else {
        const scene: BgmScene = this.currentScene ?? this.bgmMode;
        this.playRemoteMp3(scene, this.bgmStageIdx, scene !== 'victory');
      }
    }
    this.notifyStateChange();
  }

  toggleTrackMode(): AudioTrackMode {
    const next: AudioTrackMode = this.trackMode === 'mp3' ? 'synth' : 'mp3';
    this.setTrackMode(next);
    return next;
  }

  getActiveBgmSource(): ActiveBgmSource {
    return this.activeSource;
  }

  getTrackStatus(mode: BgmMode): TrackStatus {
    const remote = this.remoteStatus[mode];
    if (remote === 'available' || this.tracks[mode].status === 'available') return 'available';
    if (remote === 'loading' || this.tracks[mode].status === 'loading') return 'loading';
    if (remote === 'missing' && this.tracks[mode].status === 'missing') return 'missing';
    return remote !== 'unknown' ? remote : this.tracks[mode].status;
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
    const track = WARM_TRACKS[this.currentSynthTrackId];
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
    // Keep D minor warm and rooted; subtle +2 semitone lift only in double overdrive
    if (this.bgmFever && this.bgmBossBerserk) return 2;
    return 0;
  }

  private getTempoMultiplier(): number {
    if (this.bgmFever && this.bgmBossBerserk) return 1.07;
    if (this.bgmFever || this.bgmBossBerserk) return 1.04;
    return 1.0;
  }

  private getEffectiveBpm(track: WarmTrackDef): number {
    return track.baseBpm * this.getTempoMultiplier();
  }

  /**
   * Synchronizes real-time FEVER and Boss Berserk state with the BGM engine.
   * Safe to call every frame; only updates audio parameters on state transitions.
   */
  syncBgmIntensity(fever: boolean, bossBerserk: boolean): void {
    if (fever === this.bgmFever && bossBerserk === this.bgmBossBerserk) return;
    this.bgmFever = fever;
    this.bgmBossBerserk = bossBerserk;
    this.applyWarmRigTone();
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
    if (this.activeMp3) {
      this.activeMp3.volume = clamp01(this.activeMp3Gain * masterBgm);
      this.activeMp3.muted = this.muted;
    }
    if (this.fadingMp3) {
      this.fadingMp3.volume = clamp01(this.fadingMp3Gain * masterBgm);
      this.fadingMp3.muted = this.muted;
    }
    if (this.bgmMasterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.bgmMasterGain.gain.cancelScheduledValues(now);
      this.bgmMasterGain.gain.setTargetAtTime(masterBgm * 0.95, now, 0.015);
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
        ? 1.07
        : this.bgmFever || this.bgmBossBerserk
          ? 1.04
          : 1.0;
    const applyTo = (audio: HTMLAudioElementWithPitch | null) => {
      if (!audio) return;
      try {
        audio.playbackRate = rate;
        if ('preservesPitch' in audio) audio.preservesPitch = false;
        if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = false;
        if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = false;
      } catch {
        // Ignore browser restrictions on playbackRate/preservesPitch
      }
    };
    for (const mode of ['normal', 'boss'] as BgmMode[]) {
      applyTo(this.tracks[mode].audio as HTMLAudioElementWithPitch | null);
    }
    applyTo(this.activeMp3);
  }

  private applyWarmRigTone(): void {
    if (!this.ctx || !this.guitarShaper || !this.bgmWarmLowpass) return;
    const hot = this.bgmMode === 'boss' || this.isOverdriveActive();
    this.guitarShaper.curve = hot ? this.bossDriveCurve : this.warmDriveCurve;
    // Master warm lowpass stays strictly warm at 2100Hz (never sharp or shrill)
    this.bgmWarmLowpass.frequency.setTargetAtTime(2100, this.ctx.currentTime, 0.04);
  }

  /**
   * Builds the Warm RO Industrial Rock Audio Graph:
   * 1) Master Warm Bus:
   *    All 4 BGM tracks -> bgmWarmMixBus (+ subtle Stereo Short Delay 0.14s, wet 0.12)
   *    -> BiquadFilterNode (lowpass, 2100Hz, Q 0.7) -> DynamicsCompressorNode -> bgmMasterGain
   * 2) Guitar Cabinet Sim:
   *    guitarInput -> mild WaveShaperNode -> lowpass 680Hz -> peaking 320Hz (+4dB) -> bgmWarmMixBus
   * 3) Balanced Octave Bass Bus, Breakbeat Drum Bus, and Warm Synth Strings Bus (1100Hz LP)
   */
  private setupWarmRockRig(ctx: AudioContext): void {
    this.warmDriveCurve = createWarmOverdriveCurve(3.4, 0.11);
    this.bossDriveCurve = createWarmOverdriveCurve(4.6, 0.12);

    // === 1. Master Warm BGM Bus (Lowpass 2100Hz Q:0.7 + Compressor + Subtle Stereo Delay 0.14s wet 0.12) ===
    const bgmMixBus = ctx.createGain();
    bgmMixBus.gain.value = 1.0;

    const masterWarmLowpass = ctx.createBiquadFilter();
    masterWarmLowpass.type = 'lowpass';
    masterWarmLowpass.frequency.value = 2100;
    masterWarmLowpass.Q.value = 0.7;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 12;
    compressor.ratio.value = 4.0;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.14;

    const masterGain = ctx.createGain();
    masterGain.gain.value = (this.muted ? 0 : this.bgmVolume) * 0.95;

    // Dry path into Master Warm Lowpass -> Compressor -> Master Gain
    bgmMixBus.connect(masterWarmLowpass);

    // Subtle Stereo Short Delay (Delay 0.14s, wet 0.12) for warm spatial thickness
    const delayWet = ctx.createGain();
    delayWet.gain.value = 0.12;
    const delayToneLp = ctx.createBiquadFilter();
    delayToneLp.type = 'lowpass';
    delayToneLp.frequency.value = 2400;
    delayToneLp.Q.value = 0.7;

    if (typeof ctx.createChannelMerger === 'function') {
      try {
        const delayL = ctx.createDelay(0.5);
        delayL.delayTime.value = 0.14;
        const delayR = ctx.createDelay(0.5);
        delayR.delayTime.value = 0.148;
        const fbL = ctx.createGain();
        fbL.gain.value = 0.14;
        const fbR = ctx.createGain();
        fbR.gain.value = 0.14;
        const merger = ctx.createChannelMerger(2);

        bgmMixBus.connect(delayL);
        bgmMixBus.connect(delayR);
        delayL.connect(fbL);
        fbL.connect(delayR);
        delayR.connect(fbR);
        fbR.connect(delayL);
        delayL.connect(merger, 0, 0);
        delayR.connect(merger, 0, 1);
        merger.connect(delayToneLp);
        delayToneLp.connect(delayWet);
        delayWet.connect(masterWarmLowpass);
      } catch {
        const delayMono = ctx.createDelay(0.5);
        delayMono.delayTime.value = 0.14;
        bgmMixBus.connect(delayMono);
        delayMono.connect(delayToneLp);
        delayToneLp.connect(delayWet);
        delayWet.connect(masterWarmLowpass);
      }
    } else {
      const delayMono = ctx.createDelay(0.5);
      delayMono.delayTime.value = 0.14;
      bgmMixBus.connect(delayMono);
      delayMono.connect(delayToneLp);
      delayToneLp.connect(delayWet);
      delayWet.connect(masterWarmLowpass);
    }

    masterWarmLowpass.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    this.bgmWarmMixBus = bgmMixBus;
    this.bgmWarmLowpass = masterWarmLowpass;
    this.bgmMasterGain = masterGain;

    // === Master SFX Bus with Soft Limiter ===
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

    // === 2. Electric Guitar Cabinet Sim ===
    // Mild WaveShaperNode -> lowpass 680Hz -> peaking 320Hz (+4dB) -> Warm Bus
    const gInput = ctx.createGain();
    gInput.gain.value = 1.0;

    const gShaper = ctx.createWaveShaper();
    gShaper.curve = this.warmDriveCurve;
    gShaper.oversample = '2x';

    const gHighpass = ctx.createBiquadFilter();
    gHighpass.type = 'highpass';
    gHighpass.frequency.value = 85;
    gHighpass.Q.value = 0.7;

    const gCabLowpass = ctx.createBiquadFilter();
    gCabLowpass.type = 'lowpass';
    gCabLowpass.frequency.value = 680;
    gCabLowpass.Q.value = 0.75;

    const gCabMidLowBoost = ctx.createBiquadFilter();
    gCabMidLowBoost.type = 'peaking';
    gCabMidLowBoost.frequency.value = 320;
    gCabMidLowBoost.Q.value = 1.0;
    gCabMidLowBoost.gain.value = 4.0;

    const gOut = ctx.createGain();
    gOut.gain.value = 0.231;

    gInput.connect(gShaper);
    gShaper.connect(gHighpass);
    gHighpass.connect(gCabLowpass);
    gCabLowpass.connect(gCabMidLowBoost);
    gCabMidLowBoost.connect(gOut);
    gOut.connect(bgmMixBus);

    this.guitarInput = gInput;
    this.guitarShaper = gShaper;

    // === 3. Octave Bass Bus ===
    const bassBus = ctx.createGain();
    bassBus.gain.value = 0.85;
    bassBus.connect(bgmMixBus);
    this.bassBus = bassBus;

    // === 4. Breakbeat Drum Bus ===
    const drumBus = ctx.createGain();
    drumBus.gain.value = 1.0;
    drumBus.connect(bgmMixBus);
    this.drumBus = drumBus;

    // === 5. Warm Dark Synth Strings Bus (Lowpass 1100Hz) ===
    const stringsBus = ctx.createGain();
    stringsBus.gain.value = 0.34;
    const stringsHp = ctx.createBiquadFilter();
    stringsHp.type = 'highpass';
    stringsHp.frequency.value = 150;
    const stringsLp = ctx.createBiquadFilter();
    stringsLp.type = 'lowpass';
    stringsLp.frequency.value = 1100;
    stringsLp.Q.value = 0.7;
    stringsBus.connect(stringsHp);
    stringsHp.connect(stringsLp);
    stringsLp.connect(bgmMixBus);
    this.stringsBus = stringsBus;
  }

  init(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        // 1.4s white noise buffer for warm lowpass snare, soft hi-hats & layered SFX
        const len = Math.floor(this.ctx.sampleRate * 1.4);
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        this.setupWarmRockRig(this.ctx);
        this.applyWarmRigTone();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  preloadBgm(): void {
    this.bindGlobalUnlock();
    // Keep legacy local probe skipped if remote MP3 mode is active, or probe remote safely
    if (typeof Audio === 'undefined') {
      this.remoteStatus.lobby = 'missing';
      this.remoteStatus.normal = 'missing';
      this.remoteStatus.boss = 'missing';
      this.remoteStatus.victory = 'missing';
      return;
    }
    this.probeRemoteScene('lobby');
    this.probeRemoteScene('normal');
    this.probeRemoteScene('boss');
    this.probeRemoteScene('victory');
  }

  private probeRemoteScene(scene: BgmScene): void {
    if (this.remoteStatus[scene] !== 'unknown') return;
    if (typeof Audio === 'undefined') {
      this.remoteStatus[scene] = 'missing';
      return;
    }
    const url = REMOTE_MP3_TRACKS[scene][0];
    this.remoteStatus[scene] = 'loading';
    const probe = new Audio();
    probe.crossOrigin = 'anonymous';
    probe.preload = 'metadata';

    const onReady = () => {
      if (this.remoteStatus[scene] === 'available') return;
      this.remoteStatus[scene] = 'available';
      this.notifyStateChange();
    };
    const onFail = () => {
      if (this.remoteStatus[scene] === 'available') return;
      this.remoteStatus[scene] = 'missing';
      if (scene === 'normal' || scene === 'boss') {
        this.probeTrack(scene);
      }
      this.notifyStateChange();
    };
    probe.addEventListener('canplay', onReady, { once: true });
    probe.addEventListener('loadedmetadata', onReady, { once: true });
    probe.addEventListener('error', onFail, { once: true });
    probe.src = url;
    if (typeof probe.load === 'function') {
      probe.load();
    }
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
    audio.addEventListener('ended', () => {
      if (slot.audio === audio && this.bgmActive && !this.bgmPaused) {
        audio.currentTime = 0;
        void audio.play().catch(() => {});
      }
    });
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
    const dest =
      channel === 'sfx' ? this.getSfxDest() : (this.bgmWarmMixBus ?? this.ctx.destination);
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
    const dest =
      channel === 'sfx' ? this.getSfxDest() : (this.bgmWarmMixBus ?? this.ctx.destination);
    if (!dest) return;
    gain.connect(dest);
    src.start(now);
    src.stop(now + duration + 0.005);
  }

  // ==========================================================================
  // Warm RO Glast Heim <TeMP it Up> 4-Track Procedural BGM Synthesizers
  // Zero square waves, zero harsh highs — warm low-to-mid balanced rock mix
  // ==========================================================================

  /**
   * Track 1A: Thick Deep Breakbeat Kick (100Hz -> 40Hz sine sweep + soft low triangle punch)
   */
  private triggerWarmKick(time: number, velocity = 1.0): void {
    if (!this.ctx || !this.drumBus) return;
    const ctx = this.ctx;

    // Deep sub-punch sine sweep: 100Hz -> 40Hz
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(100, time);
    sub.frequency.exponentialRampToValueAtTime(40, time + 0.13);

    subGain.gain.setValueAtTime(0.001, time);
    subGain.gain.linearRampToValueAtTime(0.55 * velocity, time + 0.004);
    subGain.gain.exponentialRampToValueAtTime(0.001, time + 0.21);

    sub.connect(subGain);
    subGain.connect(this.drumBus);
    sub.start(time);
    sub.stop(time + 0.23);

    // Warm low-mid beater body (triangle, zero harsh click)
    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(125, time);
    body.frequency.exponentialRampToValueAtTime(48, time + 0.045);

    bodyGain.gain.setValueAtTime(0.001, time);
    bodyGain.gain.linearRampToValueAtTime(0.18 * velocity, time + 0.002);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.065);

    body.connect(bodyGain);
    bodyGain.connect(this.drumBus);
    body.start(time);
    body.stop(time + 0.075);
  }

  /**
   * Track 1B: Non-Harsh Breakbeat Snare (warm body + lowpass 2400Hz noise wire)
   */
  private triggerWarmSnare(time: number, velocity = 1.0, ghost = false): void {
    if (!this.ctx || !this.drumBus) return;
    const ctx = this.ctx;
    const vel = ghost ? velocity * 0.42 : velocity;
    const dur = ghost ? 0.095 : 0.165;

    // Warm snare shell resonance (triangle 195Hz -> 115Hz)
    const shell = ctx.createOscillator();
    const shellGain = ctx.createGain();
    shell.type = 'triangle';
    shell.frequency.setValueAtTime(195, time);
    shell.frequency.exponentialRampToValueAtTime(115, time + 0.065);

    shellGain.gain.setValueAtTime(0.001, time);
    shellGain.gain.linearRampToValueAtTime(0.27 * vel, time + 0.003);
    shellGain.gain.exponentialRampToValueAtTime(0.001, time + 0.105);

    shell.connect(shellGain);
    shellGain.connect(this.drumBus);
    shell.start(time);
    shell.stop(time + 0.12);

    // Snare wire noise strictly filtered with Lowpass 2400Hz (zero ear fatigue)
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 340;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1800;
      lp.Q.value = 0.7;

      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.001, time);
      ng.gain.linearRampToValueAtTime(0.144 * vel, time + 0.003);
      ng.gain.exponentialRampToValueAtTime(0.001, time + dur);

      noise.connect(hp);
      hp.connect(lp);
      lp.connect(ng);
      ng.connect(this.drumBus);
      noise.start(time);
      noise.stop(time + dur + 0.015);
    }
  }

  /**
   * Track 1C: Soft 16th-Note Hi-Hat (silky gentle groove, filtered cleanly below 3200Hz)
   */
  private triggerSoftHiHat(time: number, velocity = 0.6, open = false): void {
    if (!this.ctx || !this.drumBus || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const dur = open ? 0.12 : 0.042;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1250;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1800;
    lp.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.033 * velocity, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    src.connect(hp);
    hp.connect(lp);
    lp.connect(gain);
    gain.connect(this.drumBus);
    src.start(time);
    src.stop(time + dur + 0.01);
  }

  /**
   * Track 2: Octave-Jumping Bass (Triangle + lightly filtered Sawtooth at Lowpass 550Hz)
   */
  private triggerOctaveBass(time: number, midi: number, durSec: number, accent: boolean): void {
    if (!this.ctx || !this.bassBus) return;
    const ctx = this.ctx;
    const freq = midiToFreq(midi);
    const noteDur = Math.max(0.06, durSec * 0.88);
    const vel = accent ? 1.0 : 0.82;

    // Layer A: Pure warm triangle sub-foundation
    const tri = ctx.createOscillator();
    const triGain = ctx.createGain();
    tri.type = 'triangle';
    tri.frequency.setValueAtTime(freq, time);
    triGain.gain.setValueAtTime(0.001, time);
    triGain.gain.linearRampToValueAtTime(0.34 * vel, time + 0.006);
    triGain.gain.setValueAtTime(0.27 * vel, time + noteDur * 0.65);
    triGain.gain.exponentialRampToValueAtTime(0.001, time + noteDur);
    tri.connect(triGain);
    triGain.connect(this.bassBus);
    tri.start(time);
    tri.stop(time + noteDur + 0.015);

    // Layer B: Lightly filtered sawtooth (Lowpass 550Hz) for punchy rock bass growl
    const saw = ctx.createOscillator();
    const sawLp = ctx.createBiquadFilter();
    const sawGain = ctx.createGain();
    saw.type = 'sawtooth';
    saw.frequency.setValueAtTime(freq, time);
    sawLp.type = 'lowpass';
    sawLp.frequency.setValueAtTime(accent ? 450 : 420, time);
    sawLp.Q.value = 0.85;

    sawGain.gain.setValueAtTime(0.001, time);
    sawGain.gain.linearRampToValueAtTime(0.19 * vel, time + 0.005);
    sawGain.gain.exponentialRampToValueAtTime(0.001, time + noteDur);

    saw.connect(sawLp);
    sawLp.connect(sawGain);
    sawGain.connect(this.bassBus);
    saw.start(time);
    saw.stop(time + noteDur + 0.015);
  }

  /**
   * Track 3: Palm-Muted Power Chord Electric Guitar Riff (Root + Perfect 5th)
   * Feeds directly into Guitar Cabinet Sim (WaveShaper -> LP 680Hz -> Peaking 320Hz +4dB).
   */
  private triggerPalmMutedGuitar(
    time: number,
    rootMidi: number,
    durSec: number,
    palmMute: boolean,
    gainScale: number
  ): void {
    if (!this.ctx || !this.guitarInput) return;
    const ctx = this.ctx;
    const playDur = palmMute ? Math.min(durSec * 0.72, 0.14) : durSec * 0.94;

    // Pre-cabinet palm-mute tone envelope for tight muted chunk vs open power chord
    const voiceFilter = ctx.createBiquadFilter();
    voiceFilter.type = 'lowpass';
    voiceFilter.Q.value = palmMute ? 1.1 : 0.75;
    if (palmMute) {
      voiceFilter.frequency.setValueAtTime(600, time);
      voiceFilter.frequency.exponentialRampToValueAtTime(300, time + playDur);
    } else {
      voiceFilter.frequency.setValueAtTime(680, time);
      voiceFilter.frequency.exponentialRampToValueAtTime(520, time + playDur);
    }

    const voiceGain = ctx.createGain();
    const peak = (palmMute ? 0.34 : 0.3) * gainScale;
    voiceGain.gain.setValueAtTime(0.001, time);
    voiceGain.gain.linearRampToValueAtTime(peak, time + 0.005);
    if (palmMute) {
      voiceGain.gain.exponentialRampToValueAtTime(0.001, time + playDur);
    } else {
      voiceGain.gain.setValueAtTime(peak * 0.84, time + playDur * 0.68);
      voiceGain.gain.exponentialRampToValueAtTime(0.001, time + playDur);
    }

    voiceFilter.connect(voiceGain);
    voiceGain.connect(this.guitarInput);

    // Power Chord voicing: Root + Perfect 5th (dual slightly detuned warm sawtooth pairs)
    const chordNotes = [
      { midi: rootMidi, detune: -5, amp: 0.56 },
      { midi: rootMidi, detune: 5, amp: 0.56 },
      { midi: rootMidi + 7, detune: -4, amp: 0.48 },
      { midi: rootMidi + 7, detune: 4, amp: 0.48 },
    ];

    for (const n of chordNotes) {
      const osc = ctx.createOscillator();
      const ng = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(midiToFreq(n.midi), time);
      osc.detune.setValueAtTime(n.detune, time);
      ng.gain.value = n.amp;
      osc.connect(ng);
      ng.connect(voiceFilter);
      osc.start(time);
      osc.stop(time + playDur + 0.02);
    }
  }

  /**
   * Track 4: Warm Dark Synth Strings (暗黑合聲弦樂)
   * Dual detuned (±8 cents) sawtooth waves, lowpass 1100Hz, slow attack 0.15s.
   * Zero square waves anywhere!
   */
  private triggerWarmStrings(time: number, chordMidis: readonly number[], durSec: number): void {
    if (!this.ctx || !this.stringsBus) return;
    const ctx = this.ctx;
    const attack = 0.15;
    const release = 0.24;
    const totalDur = durSec + release;

    // Per-chord gentle swell filter sitting under 1100Hz
    const chordFilter = ctx.createBiquadFilter();
    chordFilter.type = 'lowpass';
    chordFilter.frequency.setValueAtTime(720, time);
    chordFilter.frequency.linearRampToValueAtTime(1100, time + Math.min(durSec * 0.55, 0.75));
    chordFilter.frequency.linearRampToValueAtTime(840, time + totalDur);
    chordFilter.Q.value = 0.7;

    const chordGain = ctx.createGain();
    const peak = 0.2 / Math.sqrt(Math.max(1, chordMidis.length));
    chordGain.gain.setValueAtTime(0.001, time);
    chordGain.gain.linearRampToValueAtTime(peak, time + attack);
    chordGain.gain.setValueAtTime(peak * 0.9, time + Math.max(attack + 0.05, durSec * 0.84));
    chordGain.gain.exponentialRampToValueAtTime(0.001, time + totalDur);

    chordFilter.connect(chordGain);
    chordGain.connect(this.stringsBus);

    for (const midi of chordMidis) {
      const freq = midiToFreq(midi);
      for (const detuneCents of [-8, 8] as const) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, time);
        osc.detune.setValueAtTime(detuneCents, time);
        osc.connect(chordFilter);
        osc.start(time);
        osc.stop(time + totalDur + 0.025);
      }
    }
  }

  private scheduleSynthStep(step: number, time: number, stepDur: number): void {
    const track = WARM_TRACKS[this.currentSynthTrackId];
    const bar = Math.floor(step / 16) % 4; // 4-bar 64-step cycle: Dm -> Bb -> C -> A
    const stepInBar = step % 16;
    const shift = this.getSemitoneShift();
    const overdrive = this.isOverdriveActive();
    const isBoss = track.isBoss;

    // 1) Warm Synth Strings (triggered cleanly on beat 1 of each bar with Attack 0.15s)
    if (stepInBar === 0) {
      const rawChord = track.stringChords[bar];
      const shiftedChord = shift !== 0 ? rawChord.map((m) => m + shift) : rawChord;
      this.triggerWarmStrings(time, shiftedChord, stepDur * 16);
    }

    // 2) Octave-Jumping Bass (Triangle + LP 550Hz Sawtooth)
    const bassRoot = track.bassRoots[bar] + shift;
    const bassHit = getOctaveBassHit(bar, stepInBar, bassRoot, isBoss, overdrive);
    if (bassHit) {
      this.triggerOctaveBass(time, bassHit.midi, stepDur * bassHit.len, bassHit.accent);
    }

    // 3) Palm-Muted Electric Guitar Riff (Root + 5th through Cabinet Sim)
    const guitarRoot = track.guitarRoots[bar] + shift;
    const guitarHit = getGuitarRiffHit(
      bar,
      stepInBar,
      guitarRoot,
      isBoss,
      overdrive,
      track.grooveVariant
    );
    if (guitarHit) {
      this.triggerPalmMutedGuitar(
        time,
        guitarHit.midi,
        stepDur * guitarHit.len,
        guitarHit.palmMute,
        guitarHit.gain
      );
    }

    // 4) Breakbeat Drums (Deep Kick 100->40Hz + LP 2400Hz Snare + Soft 16th Hi-Hat)
    const isKick =
      stepInBar === 0 ||
      stepInBar === 6 ||
      stepInBar === 10 ||
      (bar % 2 === 1 && stepInBar === 14) ||
      (isBoss && (stepInBar === 3 || stepInBar === 11));
    if (isKick) {
      const kickVel = stepInBar === 0 || stepInBar === 6 ? 1.0 : 0.84;
      this.triggerWarmKick(time, kickVel);
    }

    const isSnareMain = stepInBar === 4 || stepInBar === 12;
    const isSnareGhost =
      stepInBar === 7 ||
      stepInBar === 9 ||
      (bar === 3 && stepInBar === 15) ||
      (isBoss && stepInBar === 15);
    if (isSnareMain) {
      this.triggerWarmSnare(time, 1.0, false);
    } else if (isSnareGhost) {
      this.triggerWarmSnare(time, 0.85, true);
    }

    // Soft 16th-note Hi-hat groove
    const hatGroove = [
      0.85, 0.36, 0.65, 0.34,
      0.88, 0.34, 0.7, 0.36,
      0.82, 0.36, 0.68, 0.34,
      0.9, 0.36, 0.74, 0.42,
    ];
    const openHat = stepInBar === 14 && (bar === 1 || bar === 3);
    this.triggerSoftHiHat(time, hatGroove[stepInBar], openHat);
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
    this.applyWarmRigTone();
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
        const track = WARM_TRACKS[this.currentSynthTrackId];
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

  private stopRemoteMp3(immediate = false): void {
    if (immediate) {
      this.clearFadeTimer();
    }
    if (this.activeMp3) {
      try {
        this.activeMp3.pause();
        this.activeMp3.src = '';
      } catch {
        // Ignore cleanup errors
      }
      this.activeMp3 = null;
    }
    if (this.fadingMp3) {
      try {
        this.fadingMp3.pause();
        this.fadingMp3.src = '';
      } catch {
        // Ignore cleanup errors
      }
      this.fadingMp3 = null;
    }
    this.activeMp3Gain = 0;
    this.fadingMp3Gain = 0;
    this.activeMp3Url = '';
  }

  private playRemoteMp3(
    scene: BgmScene,
    stageIdx: number,
    _loop = true,
    forceRestart = false,
    overrideUrl?: string,
    overrideTitle?: string
  ): void {
    if (typeof Audio === 'undefined') {
      if (scene === 'normal' || scene === 'boss') {
        this.startSynthBgm(
          scene,
          this.bgmStageIdx,
          this.bgmIsActiveCb || (() => true),
          this.bgmStageTheme
        );
      }
      return;
    }

    const list = REMOTE_MP3_TRACKS[scene];
    const url =
      overrideUrl ??
      (scene === 'normal' || scene === 'boss'
        ? list[Math.abs(stageIdx) % list.length]
        : list[0]);
    const catalogHit = REMOTE_TRACK_CATALOG.find((t) => t.url === url);
    const stageChanged =
      (scene === 'normal' || scene === 'boss') &&
      (this.currentStageIdx !== stageIdx || this.activeMp3Url !== url) &&
      !overrideUrl;
    this.currentStageIdx = stageIdx;
    if (overrideTitle) {
      this.activeTrackTitle = overrideTitle;
    } else if (catalogHit) {
      this.activeTrackTitle = catalogHit.title;
    }

    if (
      !forceRestart &&
      !stageChanged &&
      this.activeMp3 &&
      this.activeMp3Url === url &&
      !this.activeMp3.paused &&
      this.activeSource === 'mp3'
    ) {
      return;
    }

    this.stopSynthBgm();
    this.clearFadeTimer();

    if (this.fadingMp3) {
      try {
        this.fadingMp3.pause();
        this.fadingMp3.src = '';
      } catch {
        // Ignore cleanup errors
      }
      this.fadingMp3 = null;
    }

    const outgoing = this.activeMp3;
    const outgoingStartGain =
      this.activeMp3Gain > 0 ? this.activeMp3Gain : outgoing && !outgoing.paused ? 1 : 0;

    const incoming = new Audio(url) as HTMLAudioElementWithPitch;
    incoming.crossOrigin = 'anonymous';
    incoming.loop = true;
    incoming.preload = 'auto';
    incoming.volume = 0;
    incoming.muted = this.muted;
    incoming.addEventListener('ended', () => {
      if (this.activeMp3 === incoming && this.bgmActive && !this.bgmPaused) {
        incoming.currentTime = 0;
        void incoming.play().catch(() => {});
      }
    });

    this.activeMp3 = incoming;
    this.fadingMp3 = outgoing;
    this.activeMp3Gain = 0;
    this.fadingMp3Gain = outgoingStartGain;
    this.activeMp3Url = url;
    this.activeSource = 'mp3';
    this.applyMp3PlaybackRate();
    this.applyTrackVolumes();

    let handledFallback = false;
    const fallbackToSynth = () => {
      if (handledFallback || this.activeMp3 !== incoming) return;
      handledFallback = true;
      this.remoteStatus[scene] = 'missing';
      this.clearFadeTimer();
      this.activeMp3 = null;
      this.activeMp3Gain = 0;
      this.activeMp3Url = '';
      if (outgoing) {
        try {
          outgoing.pause();
          outgoing.src = '';
        } catch {
          // Ignore cleanup errors
        }
        this.fadingMp3 = null;
        this.fadingMp3Gain = 0;
      }
      if (this.bgmActive && !this.bgmPaused && (scene === 'normal' || scene === 'boss')) {
        this.startSynthBgm(
          scene,
          this.bgmStageIdx,
          this.bgmIsActiveCb || (() => true),
          this.bgmStageTheme
        );
      } else {
        this.activeSource = 'idle';
      }
      this.notifyStateChange();
    };

    incoming.addEventListener(
      'canplay',
      () => {
        if (this.remoteStatus[scene] !== 'available') {
          this.remoteStatus[scene] = 'available';
          this.notifyStateChange();
        }
      },
      { once: true }
    );
    incoming.addEventListener('error', fallbackToSynth, { once: true });

    const startFade = () => {
      if (this.activeMp3 !== incoming) return;
      this.audioUnlocked = true;
      this.pendingUnlockReplay = false;
      this.activeSource = 'mp3';
      this.remoteStatus[scene] = 'available';
      this.notifyStateChange();

      const stepMs = 20;
      const totalSteps = Math.max(1, Math.round(BOSS_CROSSFADE_MS / stepMs));
      let step = 0;
      this.fadeTimer = window.setInterval(() => {
        step++;
        const t = Math.min(1, step / totalSteps);
        if (this.activeMp3 === incoming) {
          this.activeMp3Gain = t;
        }
        if (this.fadingMp3 === outgoing && outgoing) {
          this.fadingMp3Gain = outgoingStartGain * (1 - t);
        }
        this.applyTrackVolumes();

        if (t >= 1) {
          if (this.fadingMp3 === outgoing && outgoing) {
            try {
              outgoing.pause();
              outgoing.src = '';
            } catch {
              // Ignore cleanup errors
            }
            this.fadingMp3 = null;
            this.fadingMp3Gain = 0;
          }
          this.clearFadeTimer();
        }
      }, stepMs);
    };

    const playPromise = incoming.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise.then(startFade).catch((err: { name?: string } | undefined) => {
        if (err?.name === 'NotAllowedError' || !this.audioUnlocked) {
          this.pendingUnlockReplay = true;
          this.currentScene = scene;
          this.activeSource = 'mp3';
          this.notifyStateChange();
          return;
        }
        fallbackToSynth();
      });
    } else {
      startFade();
    }
  }

  startLobbyBgm(): void {
    this.auditionIdx = -1;
    this.currentScene = 'lobby';
    this.bgmActive = true;
    this.bgmPaused = false;
    this.bgmFever = false;
    this.bgmBossBerserk = false;
    if (this.trackMode === 'mp3') {
      this.playRemoteMp3('lobby', 0, true);
    } else {
      this.stopRemoteMp3(true);
      this.stopSynthBgm();
      this.activeSource = 'idle';
      this.notifyStateChange();
    }
  }

  playVictoryBgm(): void {
    this.auditionIdx = -1;
    this.currentScene = 'victory';
    this.bgmActive = true;
    this.bgmPaused = false;
    this.bgmFever = false;
    this.bgmBossBerserk = false;
    this.stopSynthBgm();
    if (this.trackMode === 'mp3') {
      this.playRemoteMp3('victory', 0, true);
    } else {
      this.stopRemoteMp3(true);
      this.activeSource = 'idle';
      this.notifyStateChange();
    }
  }

  startBgm(
    mode: BgmMode,
    stageIdx: number,
    isActive: () => boolean,
    stageTheme?: StageTheme
  ): void {
    this.init();
    this.auditionIdx = -1;
    this.bgmActive = true;
    this.bgmPaused = false;
    this.bgmMode = mode;
    this.currentScene = mode;
    this.bgmStageIdx = stageIdx;
    this.bgmStageTheme = stageTheme ?? STAGES[stageIdx]?.theme;
    this.currentSynthTrackId = resolveSynthTrackId(mode, stageIdx, this.bgmStageTheme);
    this.bgmIsActiveCb = isActive;
    if (mode !== 'boss') {
      this.bgmBossBerserk = false;
    }

    if (this.trackMode === 'mp3') {
      this.playRemoteMp3(mode, stageIdx, true);
      return;
    }

    this.stopRemoteMp3(true);
    const target = this.tracks[mode];
    const otherMode: BgmMode = mode === 'boss' ? 'normal' : 'boss';
    const other = this.tracks[otherMode];

    if (other.audio && !other.audio.paused && other.gainFactor > 0) {
      this.startCrossfade(null, other, BOSS_CROSSFADE_MS);
    }
    if (target.status === 'available' && target.audio && this.trackMode !== 'synth') {
      this.playMp3WithCrossfade(mode);
      return;
    }
    this.startSynthBgm(mode, stageIdx, isActive, this.bgmStageTheme);
  }

  setPaused(paused: boolean): void {
    this.bgmPaused = paused;
    if (!this.bgmActive) return;
    if (this.activeSource === 'mp3' && this.activeMp3) {
      if (paused) {
        this.activeMp3.pause();
      } else {
        this.applyMp3PlaybackRate();
        this.applyTrackVolumes();
        const p = this.activeMp3.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {});
        }
      }
      return;
    }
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
    this.currentScene = null;
    this.stopSynthBgm();
    this.clearFadeTimer();
    this.stopRemoteMp3(true);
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
    this.playTone(230, 68, 0.062, 'triangle', 0.075);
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

  /** Phase Reflect Activation: sleek warp swoosh + expanding energy dome resonance */
  phaseReflectCast(): void {
    if (this.muted || !this.ctx) return;
    this.playTone(240, 620, 0.14, 'triangle', 0.1);
    this.playTone(520, 1180, 0.16, 'sine', 0.075, 0.015);
    this.playNoise(0.11, 0.065, 1800, 'sfx', 'bandpass');
  }

  /** Crisp Crystalline Bullet Deflection Ping when enemy bullets convert into homing missiles */
  phaseReflectPing(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastReflectPingAt < 0.032) return;
    this.lastReflectPingAt = now;
    const jitter = 0.94 + Math.random() * 0.16;
    this.playTone(1040 * jitter, 1780 * jitter, 0.085, 'sine', 0.085);
    this.playTone(1560 * jitter, 2320 * jitter, 0.068, 'triangle', 0.052, 0.008);
    this.playTone(320, 140, 0.05, 'triangle', 0.055);
  }

  /** Boss ARMOR BREAK: heavy shatter boom + electric paralysis crackle + triumphant golden chime */
  armorBreak(): void {
    if (this.muted || !this.ctx) return;
    this.subBassBoom(1.12);
    this.playTone(587, 880, 0.14, 'triangle', 0.11, 0.02);
    this.playTone(880, 1174, 0.22, 'sine', 0.1, 0.09);
    this.playNoise(0.24, 0.11, 2100, 'sfx', 'bandpass', 0.02);
  }

  /** Dynamic Stage Event tactical radar alert chime */
  eventAlert(): void {
    if (this.muted || !this.ctx) return;
    this.playTone(587, 880, 0.11, 'triangle', 0.095, 0);
    this.playTone(880, 1174, 0.16, 'sine', 0.09, 0.11);
    this.playTone(587, 880, 0.11, 'triangle', 0.085, 0.25);
  }

  /** Laser lock-on charge warning sweep */
  laserWarn(): void {
    if (this.muted || !this.ctx) return;
    this.playTone(620, 1380, 0.22, 'triangle', 0.08);
    this.playTone(930, 1860, 0.2, 'sine', 0.055, 0.02);
  }

  /**
   * Industrial Boss Entrance Rising Warning Klaxon Siren!
   * Sweeps upward with resonant brass/sawtooth bite + sub-drone pulse.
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

  /** Crisp Metallic Armor Ricochet / Impact Ping */
  hit(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastHitSfxAt < 0.028) return;
    this.lastHitSfxAt = now;

    const jitter = 0.92 + Math.random() * 0.18;
    this.playTone(1680 * jitter, 1180 * jitter, 0.044, 'triangle', 0.052);
    this.playTone(2840 * jitter, 2240 * jitter, 0.032, 'sine', 0.032);
    this.playTone(215, 78, 0.045, 'triangle', 0.062);
  }

  /** Alias for explicit armored hull impacts */
  armorHit(): void {
    this.hit();
  }

  /** Sharp Armor-Piercing Critical Hit SFX */
  critHit(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastCritSfxAt < 0.045) return;
    this.lastCritSfxAt = now;

    const jitter = 0.96 + Math.random() * 0.09;
    this.playTone(2150 * jitter, 2980 * jitter, 0.065, 'triangle', 0.068);
    this.playTone(3120 * jitter, 3980 * jitter, 0.052, 'sine', 0.046, 0.008);
    this.playTone(260, 62, 0.075, 'sine', 0.105);
    this.playNoise(0.032, 0.06, 2900, 'sfx', 'bandpass');
  }

  powerup(): void {
    if (this.muted || !this.ctx) return;
    this.playTone(523, 880, 0.1, 'triangle', 0.095);
    this.playTone(880, 1318, 0.16, 'sine', 0.095, 0.075);
  }

  /** Multi-layered Explosion SFX */
  explosion(big = false): void {
    if (this.muted || !this.ctx) return;
    if (big) {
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

  /** Earth-shattering Sub-Bass Boom for Boss Armor Breaks, Elite Ship / Boss Kills & Ultimates */
  subBassBoom(intensity = 1.0): void {
    if (this.muted || !this.ctx) return;
    const ctx = this.ctx;
    const dest = this.getSfxDest();
    if (!dest) return;
    const now = ctx.currentTime;
    const scale = Math.max(0.5, Math.min(1.4, intensity));
    const dur = 0.85 * scale;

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
