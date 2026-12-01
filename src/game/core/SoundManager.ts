/**
 * Zero-asset procedural Web Audio API sound synthesizer (Phase 3 Juice).
 * Safely degrades to a no-op in headless/Node environments and honors mute state.
 */

export type SfxKind =
  | 'swing'
  | 'hit'
  | 'kill'
  | 'pickup'
  | 'chest'
  | 'cook_complete'
  | 'coin'
  | 'upgrade'
  | 'hurt'
  | 'lightning'
  | 'rolling_pin'
  | 'hammer'
  | 'achievement';

export class SoundManager {
  private ctx: AudioContext | null = null;
  private muted = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  play(kind: SfxKind): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    try {
      switch (kind) {
        case 'swing':
          this.tone(ctx, 'triangle', 320, 140, now, 0.08, 0.08);
          break;
        case 'hit':
          this.tone(ctx, 'square', 210, 95, now, 0.06, 0.09);
          break;
        case 'kill':
          this.tone(ctx, 'triangle', 420, 680, now, 0.09, 0.11);
          break;
        case 'pickup':
          this.tone(ctx, 'sine', 660, 990, now, 0.08, 0.09);
          break;
        case 'chest':
          this.tone(ctx, 'triangle', 523, 659, now, 0.1, 0.11);
          this.tone(ctx, 'triangle', 659, 1046, now + 0.09, 0.16, 0.12);
          break;
        case 'cook_complete':
          this.tone(ctx, 'sine', 587, 880, now, 0.12, 0.11);
          this.tone(ctx, 'sine', 880, 1175, now + 0.1, 0.15, 0.1);
          break;
        case 'coin':
          this.tone(ctx, 'sine', 988, 1319, now, 0.07, 0.1);
          this.tone(ctx, 'sine', 1319, 1568, now + 0.06, 0.1, 0.09);
          break;
        case 'upgrade':
          this.tone(ctx, 'triangle', 440, 554, now, 0.08, 0.1);
          this.tone(ctx, 'triangle', 554, 659, now + 0.07, 0.08, 0.1);
          this.tone(ctx, 'triangle', 659, 880, now + 0.14, 0.16, 0.11);
          break;
        case 'hurt':
          this.tone(ctx, 'sawtooth', 180, 72, now, 0.14, 0.12);
          break;
        case 'lightning':
          this.tone(ctx, 'sawtooth', 1200, 320, now, 0.11, 0.09);
          break;
        case 'rolling_pin':
          this.tone(ctx, 'triangle', 160, 110, now, 0.16, 0.12);
          break;
        case 'hammer':
          this.tone(ctx, 'sawtooth', 120, 48, now, 0.2, 0.16);
          break;
        case 'achievement':
          this.tone(ctx, 'triangle', 523, 659, now, 0.1, 0.12);
          this.tone(ctx, 'triangle', 659, 784, now + 0.09, 0.1, 0.12);
          this.tone(ctx, 'triangle', 784, 1046, now + 0.18, 0.22, 0.14);
          break;
      }
    } catch {
      // Ignore audio autoplay or decode failures cleanly.
    }
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') {
      return null;
    }
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) {
      return null;
    }
    if (!this.ctx) {
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    ctx: AudioContext,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    startTime: number,
    durationSec: number,
    peakGain: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, endFreq),
      startTime + durationSec,
    );

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.015);
  }
}
