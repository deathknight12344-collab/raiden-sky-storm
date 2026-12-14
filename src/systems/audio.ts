export type BgmMode = 'normal' | 'boss';
export type AudioChannel = 'sfx' | 'bgm';
export type TrackStatus = 'unknown' | 'loading' | 'available' | 'missing';
export type ActiveBgmSource = 'mp3' | 'synth' | 'idle';

export const AUDIO_SETTINGS_KEY = 'raiden_sky_storm_audio_v1';
export const BOSS_CROSSFADE_MS = 800;

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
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

function getBaseUrl(): string {
  const meta = import.meta as ImportMeta & { env?: { BASE_URL?: string } };
  const raw = meta.env?.BASE_URL ?? './';
  return raw.endsWith('/') ? raw : `${raw}/`;
}

function clamp01(v: number): number {
  if (Number.isNaN(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

export class AudioSystem {
  ctx: AudioContext | null = null;
  muted = false;
  bgmVolume = 0.7;
  sfxVolume = 0.8;

  private synthTimer: number | null = null;
  private bgmStep = 0;
  private bgmMode: BgmMode = 'normal';
  private bgmStageIdx = 0;
  private bgmActive = false;
  private bgmPaused = false;
  private bgmIsActiveCb: (() => boolean) | null = null;
  private noiseBuffer: AudioBuffer | null = null;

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
  }

  init(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        const len = Math.floor(this.ctx.sampleRate * 0.5);
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1;
        }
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
      this.startSynthBgm(mode, this.bgmStageIdx, this.bgmIsActiveCb || (() => true));
      return;
    }

    this.stopSynthBgm();

    const isOutgoingPlaying = !!(outgoing.audio && !outgoing.audio.paused && outgoing.gainFactor > 0);
    if (incoming.audio.paused) {
      incoming.audio.currentTime = 0;
      incoming.gainFactor = 0;
    }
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
          this.startSynthBgm(mode, this.bgmStageIdx, this.bgmIsActiveCb || (() => true));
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

  private startSynthBgm(
    mode: BgmMode,
    stageIdx: number,
    isActive: () => boolean
  ): void {
    this.stopSynthBgm();
    this.bgmMode = mode;
    this.bgmStep = 0;
    this.activeSource = 'synth';
    this.notifyStateChange();

    const bpm = mode === 'boss' ? 168 : 146 + (stageIdx % 3) * 4;
    const stepMs = (60 / bpm / 4) * 1000;

    const normalBass = [
      73.4, 73.4, 146.8, 73.4, 73.4, 73.4, 146.8, 110.0,
      58.3, 58.3, 116.5, 58.3, 65.4, 65.4, 130.8, 98.0,
      73.4, 73.4, 146.8, 73.4, 87.3, 87.3, 174.6, 87.3,
      65.4, 65.4, 130.8, 65.4, 55.0, 55.0, 110.0, 130.8,
    ];
    const normalLead = [
      293.7, 0, 349.2, 0, 440.0, 0, 392.0, 349.2,
      329.6, 0, 293.7, 0, 261.6, 0, 329.6, 0,
      293.7, 0, 349.2, 440.0, 523.3, 0, 440.0, 0,
      392.0, 349.2, 329.6, 293.7, 329.6, 0, 220.0, 0,
    ];
    const bossBass = [
      82.4, 82.4, 164.8, 82.4, 82.4, 164.8, 82.4, 98.0,
      77.8, 77.8, 155.6, 77.8, 73.4, 73.4, 146.8, 110.0,
    ];
    const bossLead = [
      329.6, 392.0, 493.9, 329.6, 523.3, 493.9, 392.0, 329.6,
      311.1, 370.0, 493.9, 311.1, 587.3, 523.3, 493.9, 440.0,
    ];

    this.synthTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || !isActive() || this.bgmVolume <= 0.001) return;
      const isBoss = this.bgmMode === 'boss';
      const step = this.bgmStep;
      const bFreq = (isBoss ? bossBass : normalBass)[step % (isBoss ? 16 : 32)];
      this.playTone(bFreq, bFreq * 0.98, 0.085, 'sawtooth', isBoss ? 0.072 : 0.056, 0, 'bgm');

      const lFreq = (isBoss ? bossLead : normalLead)[step % (isBoss ? 16 : 32)];
      if (lFreq > 0) {
        this.playTone(lFreq, lFreq, isBoss ? 0.08 : 0.11, 'square', isBoss ? 0.042 : 0.035, 0, 'bgm');
      }

      const beat16 = step % 16;
      if (beat16 % 4 === 0 || (isBoss && (beat16 === 2 || beat16 === 10 || beat16 === 14))) {
        this.playTone(135, 38, 0.09, 'sine', 0.13, 0, 'bgm');
      }
      if (beat16 === 4 || beat16 === 12) {
        this.playNoise(0.08, 0.07, 1200, 'bgm');
        this.playTone(210, 110, 0.06, 'triangle', 0.055, 0, 'bgm');
      }
      if (beat16 % 2 === 0) {
        this.playNoise(0.025, 0.025, 6000, 'bgm');
      }
      this.bgmStep++;
    }, stepMs);
  }

  private stopSynthBgm(): void {
    if (this.synthTimer !== null) {
      clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
  }

  startBgm(mode: BgmMode, stageIdx: number, isActive: () => boolean): void {
    this.init();
    this.bgmActive = true;
    this.bgmPaused = false;
    this.bgmMode = mode;
    this.bgmStageIdx = stageIdx;
    this.bgmIsActiveCb = isActive;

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
    this.startSynthBgm(mode, stageIdx, isActive);
  }

  setPaused(paused: boolean): void {
    this.bgmPaused = paused;
    if (!this.bgmActive) return;
    const current = this.tracks[this.bgmMode];
    if (this.activeSource === 'mp3' && current.audio) {
      if (paused) {
        current.audio.pause();
      } else {
        this.applyTrackVolumes();
        const p = current.audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {});
        }
      }
    }
  }

  stopBgm(): void {
    this.bgmActive = false;
    this.bgmPaused = false;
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
