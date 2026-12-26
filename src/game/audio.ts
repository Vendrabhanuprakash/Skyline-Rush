import type { PowerUpId, SurfaceMaterial } from './types';

/**
 * Original procedural Web Audio API sound & music engine.
 * Synthesizes an upbeat rooftop rally synth soundtrack plus surface-varied
 * footsteps, crystal chimes, power-up activations, collisions, and UI cues.
 */
class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicVolume = 0.55;
  private sfxVolume = 0.8;
  private musicMuted = false;
  private sfxMuted = false;
  private externalMuted = false; // Platform / tab / ad mute gate
  private musicTimer: number | null = null;
  private stepIdx = 0;
  private musicPlaying = false;
  private intensity = 0; // 0..1 rises with speed / overdrive
  private noiseBuffer: AudioBuffer | null = null;

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer();
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    const len = this.ctx.sampleRate * 0.5;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  setConfig(opts: { musicVolume?: number; sfxVolume?: number; musicMuted?: boolean; sfxMuted?: boolean }) {
    if (opts.musicVolume !== undefined) this.musicVolume = opts.musicVolume;
    if (opts.sfxVolume !== undefined) this.sfxVolume = opts.sfxVolume;
    if (opts.musicMuted !== undefined) this.musicMuted = opts.musicMuted;
    if (opts.sfxMuted !== undefined) this.sfxMuted = opts.sfxMuted;
    this.applyVolumes();
  }

  setExternalMuted(muted: boolean) {
    this.externalMuted = muted;
    this.applyVolumes();
    if (muted && this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    } else if (!muted && this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setIntensity(val: number) {
    this.intensity = Math.max(0, Math.min(1, val));
  }

  private applyVolumes() {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.externalMuted ? 0 : 1, t, 0.03);
    this.musicGain.gain.setTargetAtTime(this.musicMuted ? 0 : this.musicVolume * 0.32, t, 0.05);
    this.sfxGain.gain.setTargetAtTime(this.sfxMuted ? 0 : this.sfxVolume * 0.6, t, 0.03);
  }

  startMusic() {
    if (this.musicPlaying) return;
    this.musicPlaying = true;
    this.stepIdx = 0;
    const tick = () => {
      if (!this.musicPlaying) return;
      if (this.ctx && this.ctx.state === 'running' && !this.externalMuted && !this.musicMuted) {
        this.playMusicStep(this.stepIdx);
      }
      this.stepIdx = (this.stepIdx + 1) % 32;
      // Upbeat 126–140 BPM sixteenth-note step
      const bpm = 126 + this.intensity * 14;
      const stepMs = (60 / bpm / 2) * 1000;
      this.musicTimer = window.setTimeout(tick, stepMs);
    };
    tick();
  }

  stopMusic() {
    this.musicPlaying = false;
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private playMusicStep(step: number) {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;

    // Uplifting original progression: Fmaj7 -> G6 -> Em7 -> Am9 (in MIDI notes)
    const bassProg = [41, 43, 40, 45];
    const chordProg = [
      [60, 64, 67, 72],
      [62, 67, 71, 74],
      [59, 64, 67, 71],
      [60, 64, 69, 72],
    ];
    const bar = Math.floor(step / 8);
    const beat = step % 8;

    // Soft punchy kick on 0, 4
    if (beat === 0 || beat === 4) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(132, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      g.gain.setValueAtTime(0.45, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.14);
    }

    // Crisp offbeat hi-hat
    if (beat % 2 === 1 && this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 7200;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.08 + this.intensity * 0.05, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);
      src.start(now);
      src.stop(now + 0.05);
    }

    // Driving warm bass on even eighths
    if (beat % 2 === 0) {
      const midi = bassProg[bar] + (beat === 6 ? 12 : 0);
      const freq = 440 * Math.pow(2, (midi - 69) / 12);
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(380 + this.intensity * 420, now);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.19);
    }

    // Sparkling skyline synth arpeggio
    const chord = chordProg[bar];
    const arpIdx = [0, 2, 1, 3, 2, 1, 3, 0][beat];
    const arpMidi = chord[arpIdx] + (this.intensity > 0.55 && beat % 4 === 3 ? 12 : 0);
    const arpFreq = 440 * Math.pow(2, (arpMidi - 69) / 12);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = arpFreq;
    g.gain.setValueAtTime(0.09 + this.intensity * 0.04, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playFootstep(surface: SurfaceMaterial) {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.sfxMuted || this.externalMuted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    const jitter = 0.92 + Math.random() * 0.16;

    if (surface === 'limestone') {
      filter.type = 'bandpass';
      filter.frequency.value = 650 * jitter;
      filter.Q.value = 1.6;
      g.gain.setValueAtTime(0.11, now);
    } else if (surface === 'composite') {
      filter.type = 'bandpass';
      filter.frequency.value = 1150 * jitter;
      filter.Q.value = 2.1;
      g.gain.setValueAtTime(0.09, now);
    } else if (surface === 'steel') {
      filter.type = 'bandpass';
      filter.frequency.value = 1650 * jitter;
      filter.Q.value = 4.2;
      g.gain.setValueAtTime(0.1, now);
    } else {
      // ice / snow crunch
      filter.type = 'highpass';
      filter.frequency.value = 2100 * jitter;
      g.gain.setValueAtTime(0.085, now);
    }

    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.075);
  }

  playJump() {
    this.sweep(230, 560, 0.14, 'triangle', 0.22);
  }

  playLand(hard = false) {
    this.sweep(hard ? 150 : 120, 48, hard ? 0.15 : 0.09, 'sine', hard ? 0.34 : 0.2);
  }

  playSlide() {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.sfxMuted || this.externalMuted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.24);
    filter.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.26);
  }

  playLaneSwitch() {
    this.sweep(320, 420, 0.065, 'sine', 0.09);
  }

  playCrystal(combo = 1) {
    const pitchBoost = Math.min(12, Math.floor(combo / 2));
    const base = 740 * Math.pow(2, pitchBoost / 12);
    this.tone(base, 0.1, 'sine', 0.18);
    this.tone(base * 1.5, 0.12, 'triangle', 0.12, 0.035);
  }

  playCoreDelivery() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(f, 0.24, 'triangle', 0.2, i * 0.055);
    });
  }

  playNearMiss() {
    this.sweep(620, 1280, 0.12, 'sine', 0.14);
  }

  playPowerUp(id: PowerUpId) {
    if (id === 'phase_shield') {
      this.tone(440, 0.25, 'sine', 0.22);
      this.tone(660, 0.28, 'triangle', 0.18, 0.06);
    } else if (id === 'overdrive') {
      this.sweep(220, 980, 0.28, 'sawtooth', 0.12);
    } else if (id === 'aero_wings') {
      this.sweep(480, 880, 0.22, 'triangle', 0.16);
    } else {
      this.tone(587.3, 0.14, 'triangle', 0.2);
      this.tone(880, 0.22, 'sine', 0.2, 0.06);
    }
  }

  playShieldBreak() {
    this.sweep(720, 140, 0.24, 'sawtooth', 0.22);
  }

  playCrash() {
    this.sweep(160, 36, 0.34, 'sawtooth', 0.32);
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.sfxMuted || this.externalMuted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    src.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.27);
  }

  playAchievement() {
    [587.33, 739.99, 880, 1174.66].forEach((f, i) => {
      this.tone(f, 0.28, 'triangle', 0.2, i * 0.075);
    });
  }

  playClick() {
    this.tone(560, 0.045, 'triangle', 0.1);
  }

  private tone(freq: number, duration: number, type: OscillatorType, vol: number, delay = 0) {
    if (!this.ctx || !this.sfxGain || this.sfxMuted || this.externalMuted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + duration + 0.01);
  }

  private sweep(startFreq: number, endFreq: number, duration: number, type: OscillatorType, vol: number) {
    if (!this.ctx || !this.sfxGain || this.sfxMuted || this.externalMuted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + duration + 0.01);
  }

  dispose() {
    this.stopMusic();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const audio = new AudioEngine();
