class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;
  public haptic = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public vibrate(ms = 12) {
    if (!this.haptic) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(ms);
      } catch {
        // ignore unsupported
      }
    }
  }

  private tone(freq: number, duration: number, type: OscillatorType = 'triangle', gainPeak = 0.08, endFreq?: number) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public tap() {
    this.vibrate(8);
    this.tone(240, 0.055, 'triangle', 0.045, 160);
  }

  public hit() {
    this.vibrate(14);
    this.tone(150, 0.09, 'sawtooth', 0.07, 65);
  }

  public shield() {
    this.vibrate(14);
    this.tone(420, 0.14, 'triangle', 0.06, 260);
  }

  public flame() {
    this.vibrate(18);
    this.tone(210, 0.22, 'sawtooth', 0.06, 360);
  }

  public coin() {
    this.vibrate(10);
    this.tone(880, 0.08, 'sine', 0.05, 1180);
  }

  public heal() {
    this.tone(440, 0.18, 'sine', 0.05, 620);
  }

  public victory() {
    this.vibrate(25);
    this.tone(330, 0.14, 'triangle', 0.06, 440);
    setTimeout(() => this.tone(495, 0.24, 'triangle', 0.06, 660), 110);
  }

  public warn() {
    this.vibrate(30);
    this.tone(180, 0.22, 'sawtooth', 0.07, 110);
  }
}

export const sound = new SoundEngine();
