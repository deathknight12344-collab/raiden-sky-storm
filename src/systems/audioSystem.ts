export type BgmMode = 'normal' | 'boss';

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}

export class AudioSystem {
  ctx: AudioContext | null = null;
  muted = false;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmMode: BgmMode = 'normal';
  private noiseBuffer: AudioBuffer | null = null;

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

  playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'square',
    vol = 0.08,
    timeOffset = 0
  ): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime + timeOffset;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playNoise(duration: number, vol = 0.08, highpass = 1000): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = highpass;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + duration);
  }

  startBgm(
    mode: BgmMode,
    stageIdx: number,
    isActive: () => boolean
  ): void {
    this.init();
    this.stopBgm();
    this.bgmMode = mode;
    this.bgmStep = 0;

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

    this.bgmTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || !isActive()) return;
      const isBoss = this.bgmMode === 'boss';
      const step = this.bgmStep;
      const bFreq = (isBoss ? bossBass : normalBass)[step % (isBoss ? 16 : 32)];
      this.playTone(bFreq, bFreq * 0.98, 0.085, 'sawtooth', isBoss ? 0.072 : 0.056);

      const lFreq = (isBoss ? bossLead : normalLead)[step % (isBoss ? 16 : 32)];
      if (lFreq > 0) {
        this.playTone(lFreq, lFreq, isBoss ? 0.08 : 0.11, 'square', isBoss ? 0.042 : 0.035);
      }

      const beat16 = step % 16;
      if (beat16 % 4 === 0 || (isBoss && (beat16 === 2 || beat16 === 10 || beat16 === 14))) {
        this.playTone(135, 38, 0.09, 'sine', 0.13);
      }
      if (beat16 === 4 || beat16 === 12) {
        this.playNoise(0.08, 0.07, 1200);
        this.playTone(210, 110, 0.06, 'triangle', 0.055);
      }
      if (beat16 % 2 === 0) {
        this.playNoise(0.025, 0.025, 6000);
      }
      this.bgmStep++;
    }, stepMs);
  }

  stopBgm(): void {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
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
