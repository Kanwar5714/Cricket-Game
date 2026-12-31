/**
 * Procedural Web Audio API sound engine for Crown Series Cricket.
 * Synthesizes authentic stadium ambience, willow-on-leather bat cracks,
 * pitch thuds, stump timber rattle, and dynamic crowd reactions with zero
 * external asset downloads required.
 */

class CricketAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private ambienceStarted = false;
  private muted = false;
  private volume = 0.65;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && !this.ambienceStarted) {
      this.startAmbience();
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.08);
    }
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.06);
    }
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Soft pink/brownish spectrum for warm stadium crowd roar
      data[i] = (lastOut + 0.04 * white) / 1.04;
      lastOut = data[i];
      data[i] *= 2.4;
    }
    return buffer;
  }

  private startAmbience(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.ambienceStarted) return;
    this.ambienceStarted = true;

    const buffer = this.createNoiseBuffer(ctx, 4.0);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 540;
    filter.Q.value = 0.7;

    this.ambienceGain = ctx.createGain();
    this.ambienceGain.gain.value = 0.08;

    src.connect(filter);
    filter.connect(this.ambienceGain);
    this.ambienceGain.connect(this.masterGain);
    src.start();
  }

  /**
   * Authentic English willow bat-on-leather crack!
   * Intensity scales with exit speed & timing quality.
   */
  public playBatCrack(exitSpeedKmh: number, timing: string): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;

    const now = ctx.currentTime;
    const isPerfect = timing === 'perfect';
    const isSevereMistime = timing === 'too_early' || timing === 'too_late' || timing === 'edge';
    const isMildMistime = timing === 'early' || timing === 'late';
    const power = Math.max(0.25, Math.min(1.0, exitSpeedKmh / 132)) * (isPerfect ? 1.15 : isMildMistime ? 0.8 : 0.62);

    // Crisp wood knock body (pure resonant willow thwack for PERFECT, duller/sharper clack for mistimes)
    const osc = ctx.createOscillator();
    osc.type = isSevereMistime ? 'triangle' : 'sine';
    const baseFreq = isSevereMistime ? 1520 : isMildMistime ? 490 : 660 + power * 180;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(isSevereMistime ? 360 : 185, now + 0.08);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(isSevereMistime ? 0.24 : 0.68 * power, now + 0.002);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);

    // High-frequency leather snap transient
    const snapLen = Math.floor(ctx.sampleRate * 0.045);
    const snapBuf = ctx.createBuffer(1, snapLen, ctx.sampleRate);
    const snapData = snapBuf.getChannelData(0);
    for (let i = 0; i < snapLen; i++) {
      snapData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (snapLen * 0.16));
    }
    const snap = ctx.createBufferSource();
    snap.buffer = snapBuf;

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = isSevereMistime ? 2800 : isPerfect ? 1850 : 1400;
    hp.Q.value = isPerfect ? 1.6 : 1.1;

    const snapGain = ctx.createGain();
    snapGain.gain.value = (isSevereMistime ? 0.22 : 0.52) * power;

    snap.connect(hp);
    hp.connect(snapGain);
    snapGain.connect(this.masterGain);
    snap.start(now);
  }

  /**
   * Solid turf / pitch thud scaled by vertical impact speed.
   */
  public playPitchBounce(impactSpeed: number, isOnPitch: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;

    const now = ctx.currentTime;
    const gainAmt = Math.max(0.04, Math.min(0.28, impactSpeed / 26)) * (isOnPitch ? 1.0 : 0.55);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isOnPitch ? 145 : 95, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.065);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainAmt, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  /**
   * Dramatic timber rattle when the ball crashes into the stumps!
   */
  public playWicketTimber(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;

    const now = ctx.currentTime;
    // Layered clattering wooden impacts (stump + two flying bails)
    const hits = [
      { delay: 0, freq: 860, vol: 0.55 },
      { delay: 0.03, freq: 1120, vol: 0.35 },
      { delay: 0.075, freq: 720, vol: 0.32 },
      { delay: 0.14, freq: 1280, vol: 0.22 },
      { delay: 0.22, freq: 940, vol: 0.16 },
    ];

    for (const h of hits) {
      const t = now + h.delay;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(h.freq, t);
      osc.frequency.exponentialRampToValueAtTime(h.freq * 0.42, t + 0.09);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(h.vol, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.12);
    }

    this.playCrowdReaction('wicket');
  }

  /**
   * Swells crowd roar dynamically for boundaries, wickets, or near misses.
   */
  public playCrowdReaction(kind: 'four' | 'six' | 'wicket' | 'cheer' | 'ooh'): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;

    const now = ctx.currentTime;
    const dur = kind === 'six' || kind === 'wicket' ? 3.8 : kind === 'four' ? 2.8 : 1.4;
    const peak = kind === 'six' || kind === 'wicket' ? 0.52 : kind === 'four' ? 0.38 : 0.22;

    const buf = this.createNoiseBuffer(ctx, dur);
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(kind === 'ooh' ? 420 : 680, now);
    filter.frequency.exponentialRampToValueAtTime(kind === 'six' ? 1150 : 880, now + dur * 0.25);
    filter.Q.value = 0.65;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.18);
    gain.gain.setValueAtTime(peak * 0.85, now + dur * 0.45);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);

    if (this.ambienceGain) {
      this.ambienceGain.gain.setTargetAtTime(0.16, now, 0.2);
      this.ambienceGain.gain.setTargetAtTime(0.08, now + dur * 0.7, 0.6);
    }
  }

  public playBowlerRelease(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.08);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }
}

export const audioEngine = new CricketAudioEngine();
