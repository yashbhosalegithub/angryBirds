import type { BirdKind, BlockMaterial } from './types';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastStretchTime = 0;
  private lastHitTime = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public playStretchCreak(tension: number): void {
    const now = performance.now();
    if (now - this.lastStretchTime < 140) return;
    this.lastStretchTime = now;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = 115 + tension * 155;
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.18, t + 0.08);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.055 + tension * 0.04, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  public playLaunch(tension: number, bird: BirdKind): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    // Elastic rubber twang
    const twang = ctx.createOscillator();
    const twangGain = ctx.createGain();
    twang.type = 'sawtooth';
    twang.frequency.setValueAtTime(160 + tension * 90, t);
    twang.frequency.exponentialRampToValueAtTime(62, t + 0.18);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, t);

    twangGain.gain.setValueAtTime(0.14, t);
    twangGain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);

    twang.connect(filter);
    filter.connect(twangGain);
    twangGain.connect(ctx.destination);
    twang.start(t);
    twang.stop(t + 0.21);

    // Expressive bird launch chirp
    const chirp = ctx.createOscillator();
    const chirpGain = ctx.createGain();
    chirp.type = 'sine';
    const pitch = bird === 'trio' ? 880 : bird === 'falcon' ? 680 : bird === 'bomb' ? 320 : 540;
    chirp.frequency.setValueAtTime(pitch * 0.85, t + 0.03);
    chirp.frequency.exponentialRampToValueAtTime(pitch * 1.45, t + 0.14);
    chirp.frequency.exponentialRampToValueAtTime(pitch * 0.95, t + 0.26);

    chirpGain.gain.setValueAtTime(0.001, t + 0.03);
    chirpGain.gain.linearRampToValueAtTime(0.11, t + 0.06);
    chirpGain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

    chirp.connect(chirpGain);
    chirpGain.connect(ctx.destination);
    chirp.start(t + 0.03);
    chirp.stop(t + 0.29);
  }

  public playSpecial(bird: BirdKind): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    if (bird === 'falcon') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420, t);
      osc.frequency.exponentialRampToValueAtTime(1450, t + 0.14);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.19);
    } else if (bird === 'trio') {
      [0, 0.045, 0.09].forEach((offset, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(760 + idx * 190, t + offset);
        osc.frequency.exponentialRampToValueAtTime(1180 + idx * 210, t + offset + 0.08);
        gain.gain.setValueAtTime(0.09, t + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.1);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t + offset);
        osc.stop(t + offset + 0.11);
      });
    }
  }

  public playMaterialHit(material: BlockMaterial, intensity: number, destroyed: boolean): void {
    const now = performance.now();
    if (!destroyed && now - this.lastHitTime < 55) return;
    this.lastHitTime = now;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const vol = Math.min(0.18, 0.05 + intensity * 0.012);
    const jitter = 0.92 + Math.random() * 0.16;

    if (material === 'glass') {
      // Crystalline high chime / shatter
      const notes = destroyed ? [1850, 2420, 3150] : [2100];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * jitter, t + idx * 0.018);
        gain.gain.setValueAtTime(vol * 0.85, t + idx * 0.018);
        gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.018 + (destroyed ? 0.16 : 0.08));
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t + idx * 0.018);
        osc.stop(t + idx * 0.018 + 0.17);
      });
      return;
    }

    // Wood knock or heavy stone thud
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = material === 'stone' || material === 'boulder' ? 'triangle' : 'square';
    const startFreq = material === 'stone' || material === 'boulder' ? 118 * jitter : 220 * jitter;
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 0.35, t + (destroyed ? 0.16 : 0.09));

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(material === 'wood' ? 780 : 380, t);

    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (destroyed ? 0.17 : 0.1));

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  public playExplosion(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    // Deep sub-bass boom
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(115, t);
    sub.frequency.exponentialRampToValueAtTime(28, t + 0.45);
    subGain.gain.setValueAtTime(0.32, t);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(t);
    sub.stop(t + 0.5);

    // Filtered noise blast
    const bufferSize = Math.floor(ctx.sampleRate * 0.42);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.5);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, t);
    filter.frequency.exponentialRampToValueAtTime(160, t + 0.4);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.26, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(t);
  }

  public playPigDefeat(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    // Comedic snort + cheerful pop
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, t);
    osc.frequency.exponentialRampToValueAtTime(660, t + 0.09);
    osc.frequency.exponentialRampToValueAtTime(220, t + 0.18);

    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.21);
  }

  public playVictory(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const start = t + i * 0.085;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.45);
    });
  }

  public playDefeat(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(700, t + i * 0.14);

      const start = t + i * 0.14;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.09, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.26);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.28);
    });
  }
}

export const soundEngine = new SoundEngine();
