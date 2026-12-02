import {
  DEFAULT_BGM_VOLUME,
  DEFAULT_MASTER_VOLUME,
  DEFAULT_SFX_VOLUME,
} from '@/config/constants';
import type { BiomeId } from '@/data';

/**
 * Zero-asset procedural Web Audio API sound & music synthesizer (Phase 3.5 Juice).
 * Synthesizes 15 crunchy SFX plus warm cozy Kitchen BGM and upbeat Dungeon BGM
 * tailored per biome with independent Master / SFX / BGM volume controls.
 * Safely degrades to a no-op in headless/Node environments.
 */

export type SfxKind =
  | 'swing'
  | 'hit'
  | 'kill'
  | 'pickup'
  | 'ingredient_plop'
  | 'chest'
  | 'cook_complete'
  | 'coin'
  | 'upgrade'
  | 'hurt'
  | 'lightning'
  | 'rolling_pin'
  | 'hammer'
  | 'achievement'
  | 'portal'
  | 'timer_tick';

export type BgmSceneMode = 'none' | 'kitchen' | 'dungeon';

// Cozy F-major pentatonic arpeggio pattern for Kitchen (Hz)
const KITCHEN_MELODY_HZ: readonly number[] = [
  349.23, 440.0, 523.25, 659.25, 587.33, 523.25, 440.0, 392.0,
  349.23, 523.25, 587.33, 698.46, 659.25, 587.33, 523.25, 440.0,
];
const KITCHEN_BASS_HZ: readonly number[] = [
  174.61, 174.61, 220.0, 220.0, 196.0, 196.0, 130.81, 130.81,
];

// Upbeat dungeon adventure lead scales (semitone offsets from biome root)
const DUNGEON_LEAD_OFFSETS: readonly number[] = [
  0, 3, 7, 10, 12, 10, 7, 5,
  0, 5, 7, 12, 15, 12, 10, 7,
];
const DUNGEON_BASS_OFFSETS: readonly number[] = [
  -12, -12, -9, -9, -5, -5, -7, -7,
];

const BIOME_ROOT_HZ: Record<BiomeId, number> = {
  fungal_foyer: 293.66, // D4 warm mysterious
  seafood_sewers: 261.63, // C4 aquatic groovy
  juicy_jungle: 329.63, // E4 lively tropical
  candy_caverns: 392.0, // G4 bright sweet finale
};

function semitoneHz(rootHz: number, semis: number): number {
  return rootHz * Math.pow(2, semis / 12);
}

function clampVol(v: number): number {
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
}

export class SoundManager {
  private ctx: AudioContext | null = null;
  private muted = false;
  private bgmEnabled = true;
  private masterVolume = DEFAULT_MASTER_VOLUME;
  private sfxVolume = DEFAULT_SFX_VOLUME;
  private bgmVolume = DEFAULT_BGM_VOLUME;
  private bgmMode: BgmSceneMode = 'none';
  private bgmBiome: BiomeId = 'fungal_foyer';
  private bgmTimer: ReturnType<typeof setInterval> | null = null;
  private bgmStep = 0;
  private lastSfxTime: Partial<Record<SfxKind, number>> = {};

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopBgmLoop();
    } else {
      this.syncBgmLoop();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setBgmEnabled(enabled: boolean): void {
    this.bgmEnabled = enabled;
    if (!enabled) {
      this.stopBgmLoop();
    } else {
      this.syncBgmLoop();
    }
  }

  isBgmEnabled(): boolean {
    return this.bgmEnabled;
  }

  setVolumes(volumes: {
    master?: number;
    sfx?: number;
    bgm?: number;
  }): void {
    if (volumes.master !== undefined) {
      this.masterVolume = clampVol(volumes.master);
    }
    if (volumes.sfx !== undefined) {
      this.sfxVolume = clampVol(volumes.sfx);
    }
    if (volumes.bgm !== undefined) {
      this.bgmVolume = clampVol(volumes.bgm);
    }
  }

  getVolumes(): { master: number; sfx: number; bgm: number } {
    return {
      master: this.masterVolume,
      sfx: this.sfxVolume,
      bgm: this.bgmVolume,
    };
  }

  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {});
    }
  }

  resume(): void {
    const state = this.ctx?.state as string | undefined;
    if (this.ctx && (state === 'suspended' || state === 'interrupted') && !this.muted) {
      void this.ctx.resume().catch(() => {});
      if (this.bgmEnabled && this.bgmMode !== 'none' && !this.bgmTimer) {
        this.syncBgmLoop();
      }
    }
  }

  /** Creates and resumes the WebAudio context on user touch/click gestures (required by iOS Safari). */
  unlock(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    const state = ctx?.state as string | undefined;
    if (ctx && (state === 'suspended' || state === 'interrupted')) {
      void ctx.resume().catch(() => {});
    }
    if (this.bgmEnabled && this.bgmMode !== 'none' && !this.bgmTimer) {
      this.syncBgmLoop();
    }
  }

  setSceneMusic(mode: BgmSceneMode, biomeId: BiomeId = 'fungal_foyer'): void {
    const changed = this.bgmMode !== mode || this.bgmBiome !== biomeId;
    this.bgmMode = mode;
    this.bgmBiome = biomeId;
    if (changed) {
      this.bgmStep = 0;
      this.stopBgmLoop();
      this.syncBgmLoop();
    }
  }

  getSceneMusicMode(): BgmSceneMode {
    return this.bgmMode;
  }

  play(kind: SfxKind): void {
    const sfxScale = this.masterVolume * this.sfxVolume;
    if (this.muted || sfxScale <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Ensure BGM resumes cleanly once browser unlocks AudioContext on interaction
    if (this.bgmEnabled && this.bgmMode !== 'none' && !this.bgmTimer) {
      this.syncBgmLoop();
    }

    const now = ctx.currentTime;
    // Prevent overlapping multi-hit spikes from stacking raw oscillators and clipping
    const minGapSec =
      kind === 'hit' || kind === 'kill' || kind === 'pickup'
        ? 0.045
        : kind === 'lightning' || kind === 'hammer' || kind === 'hurt'
          ? 0.08
          : 0.025;
    const prevTime = this.lastSfxTime[kind] ?? -1;
    if (prevTime >= 0 && now - prevTime < minGapSec) {
      return;
    }
    this.lastSfxTime[kind] = now;

    try {
      switch (kind) {
        case 'swing':
          this.tone(ctx, 'triangle', 310, 145, now, 0.075, 0.065, 'sfx', 950);
          break;
        case 'hit':
          // Warm woody cleaver thump (no harsh raw square buzz)
          this.tone(ctx, 'triangle', 220, 92, now, 0.065, 0.07, 'sfx', 680);
          this.tone(ctx, 'sine', 135, 68, now, 0.055, 0.055, 'sfx', 480);
          break;
        case 'kill':
          this.tone(ctx, 'triangle', 400, 620, now, 0.085, 0.085, 'sfx', 1500);
          break;
        case 'pickup':
          this.tone(ctx, 'sine', 640, 920, now, 0.075, 0.075, 'sfx', 2200);
          break;
        case 'ingredient_plop':
          // Cozy water-drop "plop!" when an ingredient arcs into the boiling pot
          this.tone(ctx, 'sine', 340, 620, now, 0.07, 0.08, 'sfx', 1600);
          break;
        case 'chest':
          this.tone(ctx, 'triangle', 523, 659, now, 0.1, 0.095, 'sfx', 1800);
          this.tone(ctx, 'triangle', 659, 1046, now + 0.09, 0.15, 0.1, 'sfx', 2200);
          break;
        case 'cook_complete':
          this.tone(ctx, 'sine', 587, 880, now, 0.11, 0.095, 'sfx', 2200);
          this.tone(ctx, 'sine', 880, 1175, now + 0.1, 0.14, 0.085, 'sfx', 2400);
          break;
        case 'coin':
          this.tone(ctx, 'sine', 960, 1280, now, 0.065, 0.085, 'sfx', 2600);
          this.tone(ctx, 'sine', 1280, 1520, now + 0.055, 0.09, 0.075, 'sfx', 2600);
          break;
        case 'upgrade':
          this.tone(ctx, 'triangle', 440, 554, now, 0.08, 0.09, 'sfx', 1800);
          this.tone(ctx, 'triangle', 554, 659, now + 0.07, 0.08, 0.09, 'sfx', 2000);
          this.tone(ctx, 'triangle', 659, 880, now + 0.14, 0.15, 0.1, 'sfx', 2200);
          break;
        case 'hurt':
          // Soft muffled knock (no harsh sawtooth screech)
          this.tone(ctx, 'triangle', 165, 76, now, 0.13, 0.085, 'sfx', 520);
          break;
        case 'lightning':
          // Filtered crisp electric sparkle (replaces piercing 1200Hz raw sawtooth)
          this.tone(ctx, 'triangle', 740, 390, now, 0.09, 0.055, 'sfx', 1350);
          this.tone(ctx, 'sine', 960, 620, now + 0.02, 0.07, 0.04, 'sfx', 1800);
          break;
        case 'rolling_pin':
          this.tone(ctx, 'triangle', 160, 108, now, 0.15, 0.095, 'sfx', 640);
          break;
        case 'hammer':
          // Warm deep sub-bass slam (replaces harsh loud raw sawtooth explosion)
          this.tone(ctx, 'sine', 118, 42, now, 0.18, 0.11, 'sfx', 380);
          this.tone(ctx, 'triangle', 195, 68, now, 0.12, 0.07, 'sfx', 540);
          break;
        case 'achievement':
          this.tone(ctx, 'triangle', 523, 659, now, 0.1, 0.1, 'sfx', 2000);
          this.tone(ctx, 'triangle', 659, 784, now + 0.09, 0.1, 0.1, 'sfx', 2200);
          this.tone(ctx, 'triangle', 784, 1046, now + 0.18, 0.2, 0.12, 'sfx', 2400);
          break;
        case 'portal':
          this.tone(ctx, 'sine', 330, 660, now, 0.17, 0.095, 'sfx', 1800);
          this.tone(ctx, 'triangle', 660, 990, now + 0.12, 0.2, 0.085, 'sfx', 2000);
          break;
        case 'timer_tick':
          this.tone(ctx, 'sine', 840, 640, now, 0.055, 0.06, 'sfx', 1800);
          break;
      }
    } catch {
      // Ignore audio autoplay or decode failures cleanly.
    }
  }

  dispose(): void {
    this.stopBgmLoop();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  private syncBgmLoop(): void {
    if (
      typeof window === 'undefined' ||
      this.muted ||
      !this.bgmEnabled ||
      this.bgmMode === 'none'
    ) {
      this.stopBgmLoop();
      return;
    }
    if (this.bgmTimer) return;

    const stepMs = this.bgmMode === 'kitchen' ? 325 : 225;
    this.bgmTimer = setInterval(() => {
      this.playBgmStep();
    }, stepMs);
  }

  private stopBgmLoop(): void {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private playBgmStep(): void {
    const bgmScale = this.masterVolume * this.bgmVolume;
    if (this.muted || !this.bgmEnabled || this.bgmMode === 'none' || bgmScale <= 0.001) {
      return;
    }
    if (typeof document !== 'undefined' && document.hidden) {
      return;
    }
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') {
      return;
    }

    const now = ctx.currentTime;
    const step = this.bgmStep;
    this.bgmStep += 1;

    try {
      if (this.bgmMode === 'kitchen') {
        const noteHz = KITCHEN_MELODY_HZ[step % KITCHEN_MELODY_HZ.length]!;
        this.tone(ctx, 'sine', noteHz, noteHz * 0.998, now, 0.26, 0.024, 'bgm');
        if (step % 2 === 0) {
          const bassHz = KITCHEN_BASS_HZ[(step / 2) % KITCHEN_BASS_HZ.length]!;
          this.tone(ctx, 'triangle', bassHz, bassHz, now, 0.42, 0.022, 'bgm');
        }
      } else if (this.bgmMode === 'dungeon') {
        const rootHz = BIOME_ROOT_HZ[this.bgmBiome] ?? 293.66;
        const leadSemi =
          DUNGEON_LEAD_OFFSETS[step % DUNGEON_LEAD_OFFSETS.length]!;
        const leadHz = semitoneHz(rootHz, leadSemi);
        this.tone(ctx, 'triangle', leadHz, leadHz * 0.995, now, 0.16, 0.024, 'bgm');
        if (step % 2 === 0) {
          const bassSemi =
            DUNGEON_BASS_OFFSETS[(step / 2) % DUNGEON_BASS_OFFSETS.length]!;
          const bassHz = semitoneHz(rootHz, bassSemi);
          this.tone(ctx, 'sine', bassHz, bassHz * 0.98, now, 0.22, 0.03, 'bgm');
        }
      }
    } catch {
      // Safely ignore Web Audio scheduling errors.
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
    channel: 'sfx' | 'bgm' = 'sfx',
    lowpassHz?: number,
  ): void {
    const channelScale =
      this.masterVolume * (channel === 'bgm' ? this.bgmVolume : this.sfxVolume);
    const scaledGain = peakGain * channelScale;
    if (scaledGain <= 0.0002) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, endFreq),
      startTime + durationSec,
    );

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(scaledGain, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    if (lowpassHz && typeof ctx.createBiquadFilter === 'function') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(lowpassHz, startTime);
      filter.Q.setValueAtTime(0.7, startTime);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.015);
  }
}
