// src/systems/audio.ts - 雙軌音訊引擎 (v16.0: taojinke-assets 真實 MP3 串流 + 0.8s Crossfade + 低通工業搖滾降級)

export type BgmScene = 'lobby' | 'stage' | 'boss' | 'victory';
export type AudioTrackMode = 'mp3' | 'synth';

const ASSETS_BASE = 'https://deathknight12344-collab.github.io/taojinke-assets/audio/';

const MP3_TRACKS: Record<BgmScene, string[]> = {
  lobby: [`${ASSETS_BASE}bgm_real_09_tactical_lobby.mp3`],
  stage: [
    `${ASSETS_BASE}bgm_real_08_raiden_mach_barrage.mp3`,
    `${ASSETS_BASE}bgm_real_16_ro_castle_epic.mp3`,
  ],
  boss: [`${ASSETS_BASE}bgm_real_17_space_dreadnought_boss.mp3`],
  victory: [`${ASSETS_BASE}bgm_real_18_victory_triumph.mp3`],
};

class SoundSystem {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private guitarFilter: BiquadFilterNode | null = null;
  private warmFilter: BiquadFilterNode | null = null;
  private distortion: WaveShaperNode | null = null;

  private muted = false;
  private trackMode: AudioTrackMode = 'mp3';
  private currentScene: BgmScene | null = null;
  private stageTrackIdx = 0;

  // MP3 雙聲道交叉淡入淡出控制器
  private activeAudio: HTMLAudioElement | null = null;
  private fadingAudio: HTMLAudioElement | null = null;
  private fadeTimer: number | null = null;
  private mp3Volume = 0.55;

  // 合成器降級排程器
  private synthTimer: number | null = null;
  private synthStep = 0;
  private lastSfxTime: Record<string, number> = {};

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      // 共用總線（零音符洩漏紅線）
      this.warmFilter = this.ctx.createBiquadFilter();
      this.warmFilter.type = 'lowpass';
      this.warmFilter.frequency.value = 2100;

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 12;
      comp.ratio.value = 6;
      comp.attack.value = 0.005;
      comp.release.value = 0.15;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.35;

      this.warmFilter.connect(comp);
      comp.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // 電吉他專用 680Hz 低通箱體模擬
      this.guitarFilter = this.ctx.createBiquadFilter();
      this.guitarFilter.type = 'lowpass';
      this.guitarFilter.frequency.value = 680;

      this.distortion = this.ctx.createWaveShaper();
      this.distortion.curve = this.makeDistortionCurve(28);
      this.distortion.oversample = '2x';

      this.distortion.connect(this.guitarFilter);
      this.guitarFilter.connect(this.warmFilter);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private makeDistortionCurve(amount: number): Float32Array {
    const n = 44100;
    const curve = new Float32Array(n);
    const deg = Math.PI / 180;
    for (let i = 0; i < n; ++i) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  public unlock(): void {
    this.ensureContext();
    if (this.activeAudio && this.activeAudio.paused && !this.muted && this.trackMode === 'mp3') {
      this.activeAudio.play().catch(() => {});
    }
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.35, this.ctx.currentTime, 0.05);
    }
    if (this.activeAudio) {
      this.activeAudio.muted = mute;
    }
    if (this.fadingAudio) {
      this.fadingAudio.muted = mute;
    }
    if (mute) {
      this.stopSynth();
    } else if (this.currentScene) {
      const scene = this.currentScene;
      this.currentScene = null;
      this.playBgm(scene);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getTrackMode(): AudioTrackMode {
    return this.trackMode;
  }

  public toggleTrackMode(): AudioTrackMode {
    this.trackMode = this.trackMode === 'mp3' ? 'synth' : 'mp3';
    if (this.currentScene) {
      const scene = this.currentScene;
      this.currentScene = null;
      this.playBgm(scene);
    }
    return this.trackMode;
  }

  public playBgm(scene: BgmScene = 'stage', stageNumber = 1): void {
    if (this.currentScene === scene && scene !== 'stage') return;
    this.currentScene = scene;

    if (scene === 'stage') {
      this.stageTrackIdx = (Math.max(1, stageNumber) - 1) % MP3_TRACKS.stage.length;
    }

    if (this.muted) return;

    if (this.trackMode === 'mp3') {
      this.stopSynth();
      const list = MP3_TRACKS[scene] || MP3_TRACKS.stage;
      const url = scene === 'stage' ? list[this.stageTrackIdx] : list[0];
      this.crossfadeToMp3(url, scene !== 'victory');
    } else {
      this.stopMp3();
      this.startSynth(scene === 'boss');
    }
  }

  public playBossBgm(): void {
    this.playBgm('boss');
  }

  public playStageBgm(stageNumber = 1): void {
    this.playBgm('stage', stageNumber);
  }

  public stopBgm(): void {
    this.currentScene = null;
    this.stopMp3();
    this.stopSynth();
  }

  private crossfadeToMp3(url: string, loop: boolean): void {
    if (this.activeAudio && this.activeAudio.src === url && !this.activeAudio.paused) {
      return;
    }

    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    if (this.fadingAudio) {
      this.fadingAudio.pause();
      this.fadingAudio.src = '';
      this.fadingAudio = null;
    }

    const outgoing = this.activeAudio;
    const incoming = new Audio(url);
    incoming.crossOrigin = 'anonymous';
    incoming.loop = loop;
    incoming.volume = 0;
    incoming.muted = this.muted;

    incoming.onerror = () => {
      // 離線或總倉無法連線時自動無縫降級為合成器
      if (this.activeAudio === incoming) {
        this.activeAudio = null;
        this.startSynth(this.currentScene === 'boss');
      }
    };

    incoming.play().catch(() => {
      // 瀏覽器尚未互動解鎖時先轉合成器待命
      this.startSynth(this.currentScene === 'boss');
    });

    this.activeAudio = incoming;
    this.fadingAudio = outgoing;

    const steps = 16;
    const stepMs = 50; // 16 * 50ms = 0.8s Crossfade
    let count = 0;

    this.fadeTimer = window.setInterval(() => {
      count++;
      const ratio = Math.min(1, count / steps);
      if (this.activeAudio === incoming) {
        incoming.volume = this.mp3Volume * ratio;
      }
      if (outgoing) {
        outgoing.volume = Math.max(0, this.mp3Volume * (1 - ratio));
      }
      if (count >= steps) {
        if (this.fadeTimer !== null) {
          window.clearInterval(this.fadeTimer);
          this.fadeTimer = null;
        }
        if (outgoing) {
          outgoing.pause();
          outgoing.src = '';
        }
        this.fadingAudio = null;
      }
    }, stepMs);
  }

  private stopMp3(): void {
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    if (this.activeAudio) {
      this.activeAudio.pause();
      this.activeAudio.src = '';
      this.activeAudio = null;
    }
    if (this.fadingAudio) {
      this.fadingAudio.pause();
      this.fadingAudio.src = '';
      this.fadingAudio = null;
    }
  }

  // ==================== 降級用低通工業搖滾合成器 ====================
  private startSynth(isBoss: boolean): void {
    this.stopSynth();
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;

    const bpm = isBoss ? 162 : 140;
    const stepMs = (60 / bpm / 4) * 1000;
    this.synthStep = 0;

    // D 小調搖滾進行 (D2, F2, G2, A2, C3)
    const bassSeq = isBoss
      ? [73.42, 73.42, 87.31, 73.42, 98.0, 98.0, 110.0, 87.31, 73.42, 73.42, 110.0, 98.0, 87.31, 82.41, 73.42, 65.41]
      : [73.42, 0, 73.42, 87.31, 98.0, 0, 87.31, 73.42, 110.0, 0, 98.0, 87.31, 65.41, 73.42, 87.31, 0];

    this.synthTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || !this.warmFilter || !this.distortion) return;
      const now = this.ctx.currentTime;
      const idx = this.synthStep % 16;

      // Kick & Snare
      if (idx % 4 === 0 || (isBoss && idx === 14)) {
        this.triggerKick(now);
      }
      if (idx === 4 || idx === 12) {
        this.triggerSnare(now);
      }

      // Low-pass Rhythm Guitar / Bass
      const freq = bassSeq[idx];
      if (freq > 0) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.16, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(g);
        g.connect(this.distortion);
        osc.start(now);
        osc.stop(now + 0.17);
      }

      this.synthStep++;
    }, stepMs);
  }

  private stopSynth(): void {
    if (this.synthTimer !== null) {
      window.clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
  }

  private triggerKick(now: number): void {
    if (!this.ctx || !this.warmFilter) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.11);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.warmFilter);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  private triggerSnare(now: number): void {
    if (!this.ctx || !this.warmFilter) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.09);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.warmFilter);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  // ==================== 55ms 節流戰鬥 SFX ====================
  private canPlaySfx(key: string, minGapMs = 55): boolean {
    if (this.muted) return false;
    const now = performance.now();
    if (now - (this.lastSfxTime[key] || 0) < minGapMs) return false;
    this.lastSfxTime[key] = now;
    return true;
  }

  public playShoot(level = 1): void {
    if (!this.canPlaySfx('shoot', 65)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.warmFilter) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = level >= 4 ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(620 + level * 45, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.055);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    g.connect(this.warmFilter);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playExplosion(large = false): void {
    if (!this.canPlaySfx(large ? 'exp_lg' : 'exp_sm', 60)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.warmFilter) return;
    const now = ctx.currentTime;
    const dur = large ? 0.36 : 0.16;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(large ? 110 : 150, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + dur);
    g.gain.setValueAtTime(large ? 0.28 : 0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(this.warmFilter);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  public playPowerup(): void {
    if (!this.canPlaySfx('powerup', 80)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.warmFilter) return;
    const now = ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.045);
      g.gain.setValueAtTime(0.12, now + i * 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.12);
      osc.connect(g);
      g.connect(this.warmFilter!);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.13);
    });
  }

  public playReflect(): void {
    if (!this.canPlaySfx('reflect', 120)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.warmFilter) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.18);
    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    g.connect(this.warmFilter);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  public playBreak(): void {
    if (!this.canPlaySfx('break', 150)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.warmFilter) return;
    const now = ctx.currentTime;
    [880, 659.25, 440, 220].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + i * 0.05);
      g.gain.setValueAtTime(0.18, now + i * 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.14);
      osc.connect(g);
      g.connect(this.warmFilter!);
      osc.start(now + i * 0.05);
      osc.stop(now + i * 0.05 + 0.15);
    });
  }
}

export const soundSystem = new SoundSystem();
export default soundSystem;
