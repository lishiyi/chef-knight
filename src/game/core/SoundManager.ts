import {
  DEFAULT_BGM_VOLUME,
  DEFAULT_MASTER_VOLUME,
  DEFAULT_SFX_VOLUME,
} from '@/config/constants';
import type { BiomeId } from '@/data';

/**
 * Procedural studio-grade Web Audio API sound & dynamic music synthesizer.
 * Architecture:
 * - Dedicated SFX Bus & BGM Bus (with smooth scene fade & fanfare ducking)
 * - Short warm procedural ConvolverNode room reverb send
 * - Master Bus -> DynamicsCompressorNode soft limiter -> destination
 * - Sample-accurate Chris Wilson lookahead BGM sequencer (eliminates setInterval jitter)
 * - Noise-layered foley + per-hit pitch humanization + 2D StereoPanner spatialization
 * - 32-step multi-track Kitchen & per-Biome Dungeon arrangements with low-timer urgency
 * Safely degrades to a no-op in headless/Node environments.
 */

export type SfxKind =
  | 'swing'
  | 'hit'
  | 'crit'
  | 'kill'
  | 'kill_squish'
  | 'kill_crunch'
  | 'kill_splash'
  | 'kill_pop'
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
  | 'timer_tick'
  | 'footstep'
  | 'heartbeat'
  | 'ui_click'
  | 'ui_open'
  | 'ui_close';

export interface PlaySfxOptions {
  /** Stereo pan from -1 (left) to +1 (right), clamped to [-0.82, 0.82]. */
  readonly pan?: number;
  /** Optional pitch multiplier (e.g. escalating timer tick pitch). */
  readonly pitchScale?: number;
  /** Optional gain multiplier (0..1.5). */
  readonly volumeScale?: number;
}

export type BgmSceneMode = 'none' | 'kitchen' | 'dungeon';

/** Maps each enemy archetype to its tailored satisfying death foley sound. */
export function getEnemyDeathSfx(enemyDefId: string): SfxKind {
  switch (enemyDefId) {
    case 'tomato':
    case 'mushroom':
    case 'pepperoni_slime':
      return 'kill_squish';
    case 'clam_snapper':
    case 'pineapple_golem':
    case 'melon_boar':
    case 'gummy_knight':
      return 'kill_crunch';
    case 'sewer_prawn':
    case 'ink_squid':
    case 'carnivorous_plant':
      return 'kill_splash';
    case 'marshmallow_puff':
    case 'spider_eggs':
      return 'kill_pop';
    default:
      return 'kill';
  }
}

// Cozy 32-step F-major / Lydian Kitchen melody (0 = rest)
const KITCHEN_MELODY_HZ: readonly number[] = [
  349.23, 0, 440.0, 523.25, 659.25, 0, 587.33, 523.25,
  440.0, 0, 392.0, 440.0, 523.25, 0, 0, 440.0,
  349.23, 0, 523.25, 587.33, 698.46, 0, 659.25, 587.33,
  523.25, 440.0, 392.0, 440.0, 349.23, 0, 0, 0,
];
const KITCHEN_BASS_HZ: readonly number[] = [
  174.61, 174.61, 220.0, 220.0, 196.0, 196.0, 130.81, 130.81,
  174.61, 174.61, 233.08, 233.08, 196.0, 130.81, 174.61, 174.61,
];
const KITCHEN_CHORDS_HZ: readonly (readonly number[])[] = [
  [349.23, 440.0, 523.25], // Fmaj
  [220.0, 261.63, 329.63], // Am
  [196.0, 233.08, 293.66], // Gm
  [261.63, 329.63, 392.0], // Cmaj
];

interface BiomeMusicProfile {
  readonly rootHz: number;
  readonly baseStepSec: number;
  readonly leadWave: OscillatorType;
  readonly leadFilterHz: number;
  readonly leadOffsets: readonly (number | null)[];
  readonly bassOffsets: readonly number[];
  readonly chords: readonly (readonly number[])[];
  readonly swingFactor: number;
}

const BIOME_MUSIC_PROFILES: Record<BiomeId, BiomeMusicProfile> = {
  // D Dorian warm mysterious adventure
  fungal_foyer: {
    rootHz: 293.66,
    baseStepSec: 0.215,
    leadWave: 'triangle',
    leadFilterHz: 1850,
    leadOffsets: [
      0, null, 3, 7, 10, null, 9, 7,
      5, null, 3, 5, 7, null, 3, null,
      0, 3, 7, 12, 10, null, 9, 7,
      5, 7, 3, 2, 0, null, null, null,
    ],
    bassOffsets: [
      -12, -12, -9, -9, -5, -5, -7, -7,
      -12, -12, -10, -10, -7, -5, -12, -12,
    ],
    chords: [
      [0, 3, 7],
      [-2, 2, 5],
      [-5, 0, 3],
      [-7, -2, 2],
    ],
    swingFactor: 0.04,
  },
  // C Mixolydian funky aquatic groove
  seafood_sewers: {
    rootHz: 261.63,
    baseStepSec: 0.205,
    leadWave: 'sine',
    leadFilterHz: 2100,
    leadOffsets: [
      0, 4, null, 7, 10, null, 7, 4,
      5, null, 7, 10, 12, null, 10, 7,
      0, null, 4, 7, 14, 12, 10, null,
      7, 5, 4, 2, 0, null, 7, null,
    ],
    bassOffsets: [
      -12, -12, -10, -8, -7, -7, -5, -7,
      -12, -12, -7, -5, -10, -7, -12, -12,
    ],
    chords: [
      [0, 4, 7],
      [-2, 2, 5],
      [-5, 0, 4],
      [-7, -2, 2],
    ],
    swingFactor: 0.08,
  },
  // E Major pentatonic lively tropical percussion
  juicy_jungle: {
    rootHz: 329.63,
    baseStepSec: 0.195,
    leadWave: 'triangle',
    leadFilterHz: 2300,
    leadOffsets: [
      0, 4, 7, null, 9, 7, 4, null,
      2, 4, 7, 12, 9, null, 7, 4,
      0, 4, 7, 9, 12, null, 14, 12,
      9, 7, 4, 2, 0, null, 4, null,
    ],
    bassOffsets: [
      -12, -8, -5, -8, -10, -5, -7, -5,
      -12, -8, -5, -3, -7, -5, -12, -12,
    ],
    chords: [
      [0, 4, 7],
      [2, 5, 9],
      [-3, 0, 4],
      [-5, -1, 2],
    ],
    swingFactor: 0.06,
  },
  // G Major bright sparkling finale
  candy_caverns: {
    rootHz: 392.0,
    baseStepSec: 0.185,
    leadWave: 'triangle',
    leadFilterHz: 2600,
    leadOffsets: [
      0, 4, 7, 12, 11, 9, 7, null,
      5, 9, 12, 11, 9, 7, 4, null,
      0, 4, 7, 12, 14, 12, 11, 9,
      7, 9, 11, 12, 12, null, 7, null,
    ],
    bassOffsets: [
      -12, -12, -5, -5, -7, -7, -3, -3,
      -12, -12, -8, -8, -5, -7, -12, -12,
    ],
    chords: [
      [0, 4, 7],
      [5, 9, 12],
      [7, 11, 14],
      [0, 4, 7],
    ],
    swingFactor: 0.03,
  },
};

const LOOKAHEAD_INTERVAL_MS = 25;
const SCHEDULE_AHEAD_SEC = 0.12;

function semitoneHz(rootHz: number, semis: number): number {
  return rootHz * Math.pow(2, semis / 12);
}

function clampVol(v: number): number {
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
}

function clampPan(pan: number | undefined): number {
  if (typeof pan !== 'number' || !Number.isFinite(pan)) return 0;
  return Math.max(-0.82, Math.min(0.82, pan));
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private bgmSceneGain: GainNode | null = null;
  private bgmDuckGain: GainNode | null = null;
  private reverbInput: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private bgmEnabled = true;
  private masterVolume = DEFAULT_MASTER_VOLUME;
  private sfxVolume = DEFAULT_SFX_VOLUME;
  private bgmVolume = DEFAULT_BGM_VOLUME;

  private bgmMode: BgmSceneMode = 'none';
  private bgmBiome: BiomeId = 'fungal_foyer';
  private pendingSceneTimer: ReturnType<typeof setTimeout> | null = null;
  private bgmTimer: ReturnType<typeof setInterval> | null = null;
  private bgmStep = 0;
  private nextNoteTimeSec = 0;
  private urgencyLevel = 0;
  private lastSfxTime: Partial<Record<SfxKind, number>> = {};

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncBusGains();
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
    this.syncBusGains();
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
    this.syncBusGains();
  }

  getVolumes(): { master: number; sfx: number; bgm: number } {
    return {
      master: this.masterVolume,
      sfx: this.sfxVolume,
      bgm: this.bgmVolume,
    };
  }

  /**
   * Controls dungeon countdown urgency (0 = calm, 1 = final second).
   * Subtly speeds up dungeon BGM tempo and adds tense percussion pulses.
   */
  setUrgency(level: number): void {
    this.urgencyLevel = Number.isFinite(level)
      ? Math.max(0, Math.min(1, level))
      : 0;
  }

  getUrgency(): number {
    return this.urgencyLevel;
  }

  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {});
    }
  }

  resume(): void {
    const state = this.ctx?.state as string | undefined;
    if (
      this.ctx &&
      (state === 'suspended' || state === 'interrupted') &&
      !this.muted
    ) {
      void this.ctx.resume().catch(() => {});
      this.nextNoteTimeSec = this.ctx.currentTime + 0.04;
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

  /**
   * Smoothly crossfades/transitions BGM between Kitchen, Dungeon biomes, and silence.
   */
  setSceneMusic(mode: BgmSceneMode, biomeId: BiomeId = 'fungal_foyer'): void {
    const changed = this.bgmMode !== mode || this.bgmBiome !== biomeId;
    if (!changed) {
      return;
    }

    if (this.pendingSceneTimer !== null) {
      clearTimeout(this.pendingSceneTimer);
      this.pendingSceneTimer = null;
    }

    const hadActiveMusic = this.bgmMode !== 'none' && this.bgmTimer !== null;
    this.bgmMode = mode;
    this.bgmBiome = biomeId;
    if (mode !== 'dungeon') {
      this.urgencyLevel = 0;
    }

    const ctx = this.ctx;
    const sceneGain = this.bgmSceneGain;

    if (!ctx || !sceneGain || !hadActiveMusic) {
      this.bgmStep = 0;
      this.stopBgmLoop();
      if (mode !== 'none') {
        this.fadeSceneGain(0.0001, 1, 0.42);
        this.syncBgmLoop();
      }
      return;
    }

    // Smooth fade-out of previous track, then crisp fade-in of new scene
    const fadeOutSec = 0.22;
    this.fadeSceneGain(null, 0.0001, fadeOutSec);
    if (mode === 'none') {
      this.pendingSceneTimer = setTimeout(() => {
        this.pendingSceneTimer = null;
        if (this.bgmMode === 'none') {
          this.stopBgmLoop();
        }
      }, fadeOutSec * 1000 + 20);
      return;
    }

    this.pendingSceneTimer = setTimeout(() => {
      this.pendingSceneTimer = null;
      this.bgmStep = 0;
      this.stopBgmLoop();
      if (this.bgmMode !== 'none' && this.bgmEnabled && !this.muted) {
        this.fadeSceneGain(0.0001, 1, 0.45);
        this.syncBgmLoop();
      }
    }, fadeOutSec * 1000);
  }

  getSceneMusicMode(): BgmSceneMode {
    return this.bgmMode;
  }

  play(kind: SfxKind, options?: PlaySfxOptions): void {
    const sfxScale = this.masterVolume * this.sfxVolume;
    if (this.muted || sfxScale <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Ensure BGM resumes cleanly once browser unlocks AudioContext on interaction
    if (this.bgmEnabled && this.bgmMode !== 'none' && !this.bgmTimer) {
      this.fadeSceneGain(0.0001, 1, 0.4);
      this.syncBgmLoop();
    }

    const now = ctx.currentTime;
    // Prevent overlapping multi-hit spikes from stacking oscillators excessively
    const minGapSec =
      kind === 'hit' ||
      kind === 'crit' ||
      kind === 'kill' ||
      kind === 'kill_squish' ||
      kind === 'kill_crunch' ||
      kind === 'kill_splash' ||
      kind === 'kill_pop' ||
      kind === 'pickup'
        ? 0.04
        : kind === 'lightning' || kind === 'hammer' || kind === 'hurt'
          ? 0.075
          : kind === 'footstep'
            ? 0.16
            : kind === 'ui_click'
              ? 0.04
              : 0.025;
    const prevTime = this.lastSfxTime[kind] ?? -1;
    if (prevTime >= 0 && now - prevTime < minGapSec) {
      return;
    }
    this.lastSfxTime[kind] = now;

    const pan = clampPan(options?.pan);
    const basePitch =
      typeof options?.pitchScale === 'number' &&
      Number.isFinite(options.pitchScale)
        ? Math.max(0.5, Math.min(2.0, options.pitchScale))
        : 1;
    const volScale =
      typeof options?.volumeScale === 'number' &&
      Number.isFinite(options.volumeScale)
        ? Math.max(0.1, Math.min(1.5, options.volumeScale))
        : 1;

    // Humanize repetitive combat/foley sounds with ±5–7% pitch & ±8% gain jitter
    const humanize = (range = 0.06) => basePitch * randRange(1 - range, 1 + range);
    const gainHuman = () => volScale * randRange(0.92, 1.08);

    try {
      switch (kind) {
        case 'swing': {
          const p = humanize(0.07);
          const g = gainHuman();
          this.tone(ctx, 'triangle', 320 * p, 140 * p, now, 0.07, 0.055 * g, 'sfx', 980, pan);
          this.noiseBurst(ctx, now, 0.085, 0.075 * g, 'bandpass', 1350 * p, 420 * p, 1.4, pan);
          break;
        }
        case 'hit': {
          const p = humanize(0.07);
          const g = gainHuman();
          this.tone(ctx, 'triangle', 225 * p, 88 * p, now, 0.065, 0.085 * g, 'sfx', 720, pan);
          this.tone(ctx, 'sine', 140 * p, 62 * p, now, 0.06, 0.075 * g, 'sfx', 480, pan);
          this.noiseBurst(ctx, now, 0.042, 0.09 * g, 'highpass', 1400 * p, 800, 0.8, pan);
          break;
        }
        case 'crit': {
          const p = humanize(0.05);
          const g = gainHuman();
          this.tone(ctx, 'triangle', 260 * p, 95 * p, now, 0.085, 0.11 * g, 'sfx', 1100, pan);
          this.tone(ctx, 'sine', 920 * p, 1380 * p, now + 0.01, 0.12, 0.08 * g, 'sfx', 3200, pan, 0.25);
          this.noiseBurst(ctx, now, 0.055, 0.12 * g, 'bandpass', 2400 * p, 1100, 1.1, pan);
          break;
        }
        case 'kill': {
          const p = humanize(0.06);
          const g = gainHuman();
          this.tone(ctx, 'triangle', 410 * p, 650 * p, now, 0.09, 0.095 * g, 'sfx', 1600, pan, 0.18);
          this.noiseBurst(ctx, now, 0.05, 0.065 * g, 'bandpass', 1800 * p, 900, 1.2, pan);
          break;
        }
        case 'kill_squish': {
          // Juicy wet tomato/mushroom/slime pop
          const p = humanize(0.08);
          const g = gainHuman();
          this.tone(ctx, 'sine', 260 * p, 540 * p, now, 0.085, 0.095 * g, 'sfx', 1400, pan);
          this.tone(ctx, 'triangle', 175 * p, 75 * p, now + 0.02, 0.075, 0.065 * g, 'sfx', 600, pan);
          this.noiseBurst(ctx, now, 0.07, 0.085 * g, 'bandpass', 950 * p, 2200 * p, 2.2, pan);
          break;
        }
        case 'kill_crunch': {
          // Crispy shell / golem / armored shatter
          const p = humanize(0.07);
          const g = gainHuman();
          this.tone(ctx, 'triangle', 340 * p, 120 * p, now, 0.09, 0.1 * g, 'sfx', 1400, pan);
          this.noiseBurst(ctx, now, 0.075, 0.13 * g, 'bandpass', 2800 * p, 950, 1.5, pan);
          this.noiseBurst(ctx, now + 0.032, 0.05, 0.09 * g, 'highpass', 3200 * p, 1800, 1.0, pan);
          break;
        }
        case 'kill_splash': {
          // Aquatic sewer / juicy plant burst
          const p = humanize(0.08);
          const g = gainHuman();
          this.tone(ctx, 'sine', 380 * p, 740 * p, now, 0.095, 0.08 * g, 'sfx', 1800, pan, 0.2);
          this.noiseBurst(ctx, now, 0.11, 0.095 * g, 'bandpass', 1600 * p, 520, 1.8, pan);
          break;
        }
        case 'kill_pop': {
          // Fluffy marshmallow / egg hollow pop
          const p = humanize(0.08);
          const g = gainHuman();
          this.tone(ctx, 'sine', 290 * p, 790 * p, now, 0.07, 0.11 * g, 'sfx', 2400, pan, 0.2);
          this.noiseBurst(ctx, now + 0.012, 0.03, 0.07 * g, 'highpass', 2200, 1600, 0.9, pan);
          break;
        }
        case 'pickup': {
          const p = humanize(0.06);
          const g = gainHuman();
          this.tone(ctx, 'sine', 660 * p, 960 * p, now, 0.075, 0.085 * g, 'sfx', 2400, pan, 0.2);
          break;
        }
        case 'ingredient_plop': {
          const p = humanize(0.08);
          const g = gainHuman();
          this.tone(ctx, 'sine', 330 * p, 640 * p, now, 0.075, 0.09 * g, 'sfx', 1700, pan, 0.15);
          this.noiseBurst(ctx, now + 0.015, 0.04, 0.045 * g, 'bandpass', 1100, 1800, 2.5, pan);
          break;
        }
        case 'chest': {
          this.duckBgm(0.36, 0.42);
          this.noiseBurst(ctx, now, 0.06, 0.09 * volScale, 'bandpass', 1600, 650, 1.3, pan);
          this.tone(ctx, 'triangle', 523 * basePitch, 659 * basePitch, now, 0.11, 0.11 * volScale, 'sfx', 2200, pan, 0.3);
          this.tone(ctx, 'triangle', 659 * basePitch, 1046 * basePitch, now + 0.09, 0.18, 0.12 * volScale, 'sfx', 2800, pan, 0.35);
          break;
        }
        case 'cook_complete': {
          this.duckBgm(0.42, 0.36);
          this.tone(ctx, 'sine', 587 * basePitch, 880 * basePitch, now, 0.11, 0.11 * volScale, 'sfx', 2400, pan, 0.3);
          this.tone(ctx, 'sine', 880 * basePitch, 1175 * basePitch, now + 0.1, 0.16, 0.1 * volScale, 'sfx', 2800, pan, 0.35);
          this.noiseBurst(ctx, now, 0.09, 0.045 * volScale, 'highpass', 3200, 2400, 0.7, pan);
          break;
        }
        case 'coin': {
          const p = humanize(0.04);
          this.tone(ctx, 'sine', 988 * p, 1318 * p, now, 0.065, 0.095 * volScale, 'sfx', 3200, pan, 0.25);
          this.tone(ctx, 'sine', 1318 * p, 1568 * p, now + 0.055, 0.1, 0.085 * volScale, 'sfx', 3400, pan, 0.28);
          break;
        }
        case 'upgrade': {
          this.duckBgm(0.35, 0.48);
          this.tone(ctx, 'triangle', 440, 554, now, 0.085, 0.105 * volScale, 'sfx', 2100, 0, 0.28);
          this.tone(ctx, 'triangle', 554, 659, now + 0.075, 0.085, 0.105 * volScale, 'sfx', 2400, 0, 0.3);
          this.tone(ctx, 'triangle', 659, 880, now + 0.15, 0.19, 0.12 * volScale, 'sfx', 2800, 0, 0.35);
          break;
        }
        case 'hurt': {
          const p = humanize(0.05);
          this.tone(ctx, 'triangle', 170 * p, 68 * p, now, 0.14, 0.11 * volScale, 'sfx', 560, pan);
          this.noiseBurst(ctx, now, 0.09, 0.11 * volScale, 'lowpass', 620, 220, 1.0, pan);
          break;
        }
        case 'lightning': {
          const p = humanize(0.07);
          this.tone(ctx, 'triangle', 760 * p, 360 * p, now, 0.095, 0.065 * volScale, 'sfx', 1650, pan, 0.22);
          this.tone(ctx, 'sine', 1020 * p, 620 * p, now + 0.02, 0.08, 0.05 * volScale, 'sfx', 2400, pan, 0.22);
          this.noiseBurst(ctx, now, 0.09, 0.11 * volScale, 'bandpass', 3400 * p, 1200, 1.8, pan);
          break;
        }
        case 'rolling_pin': {
          const p = humanize(0.05);
          this.tone(ctx, 'triangle', 165 * p, 102 * p, now, 0.16, 0.105 * volScale, 'sfx', 680, pan);
          this.noiseBurst(ctx, now, 0.16, 0.085 * volScale, 'lowpass', 480, 260, 1.2, pan);
          break;
        }
        case 'hammer': {
          const p = humanize(0.05);
          this.tone(ctx, 'sine', 124 * p, 38 * p, now, 0.22, 0.14 * volScale, 'sfx', 380, pan, 0.2);
          this.tone(ctx, 'triangle', 205 * p, 64 * p, now, 0.13, 0.085 * volScale, 'sfx', 620, pan);
          this.noiseBurst(ctx, now, 0.15, 0.14 * volScale, 'lowpass', 720, 180, 0.9, pan);
          break;
        }
        case 'achievement': {
          this.duckBgm(0.32, 0.6);
          this.tone(ctx, 'triangle', 523, 659, now, 0.11, 0.11 * volScale, 'sfx', 2200, 0, 0.35);
          this.tone(ctx, 'triangle', 659, 784, now + 0.09, 0.11, 0.11 * volScale, 'sfx', 2400, 0, 0.35);
          this.tone(ctx, 'triangle', 784, 1046, now + 0.18, 0.24, 0.13 * volScale, 'sfx', 2800, 0, 0.42);
          break;
        }
        case 'portal': {
          this.duckBgm(0.4, 0.45);
          this.tone(ctx, 'sine', 330, 660, now, 0.18, 0.105 * volScale, 'sfx', 2000, pan, 0.38);
          this.tone(ctx, 'triangle', 660, 990, now + 0.12, 0.22, 0.095 * volScale, 'sfx', 2400, pan, 0.4);
          this.noiseBurst(ctx, now, 0.22, 0.06 * volScale, 'bandpass', 600, 2200, 1.6, pan);
          break;
        }
        case 'timer_tick': {
          const p = basePitch;
          this.tone(ctx, 'sine', 840 * p, 640 * p, now, 0.055, 0.075 * volScale, 'sfx', 2200, 0);
          this.noiseBurst(ctx, now, 0.018, 0.035 * volScale, 'highpass', 2600, 2600, 1.0, 0);
          break;
        }
        case 'footstep': {
          const p = humanize(0.1);
          const g = volScale * randRange(0.85, 1.12);
          this.tone(ctx, 'sine', 135 * p, 68 * p, now, 0.036, 0.028 * g, 'sfx', 380, pan);
          this.noiseBurst(ctx, now, 0.032, 0.026 * g, 'bandpass', 720 * p, 420 * p, 1.4, pan);
          break;
        }
        case 'heartbeat': {
          // Soft rhythmic low-HP double pulse ("lub-dub")
          this.tone(ctx, 'sine', 68, 42, now, 0.11, 0.13 * volScale, 'sfx', 180, 0);
          this.tone(ctx, 'sine', 62, 38, now + 0.16, 0.12, 0.105 * volScale, 'sfx', 160, 0);
          break;
        }
        case 'ui_click': {
          const p = humanize(0.04);
          this.tone(ctx, 'triangle', 620 * p, 420 * p, now, 0.035, 0.055 * volScale, 'sfx', 1800, 0);
          this.noiseBurst(ctx, now, 0.018, 0.03 * volScale, 'bandpass', 2200, 1400, 1.2, 0);
          break;
        }
        case 'ui_open': {
          this.tone(ctx, 'sine', 420, 680, now, 0.085, 0.055 * volScale, 'sfx', 2000, 0, 0.2);
          this.noiseBurst(ctx, now, 0.055, 0.035 * volScale, 'bandpass', 1200, 2200, 1.4, 0);
          break;
        }
        case 'ui_close': {
          this.tone(ctx, 'sine', 560, 360, now, 0.07, 0.048 * volScale, 'sfx', 1600, 0, 0.15);
          this.noiseBurst(ctx, now, 0.04, 0.025 * volScale, 'bandpass', 1600, 900, 1.4, 0);
          break;
        }
      }
    } catch {
      // Ignore audio autoplay or decode failures cleanly.
    }
  }

  /** Exposes audio graph diagnostics for tests and debugging. */
  getDiagnostics(): {
    hasContext: boolean;
    hasBuses: boolean;
    hasCompressor: boolean;
    bgmMode: BgmSceneMode;
    bgmBiome: BiomeId;
    urgencyLevel: number;
  } {
    return {
      hasContext: this.ctx !== null,
      hasBuses: this.masterBus !== null && this.sfxBus !== null && this.bgmBus !== null,
      hasCompressor: this.compressor !== null,
      bgmMode: this.bgmMode,
      bgmBiome: this.bgmBiome,
      urgencyLevel: this.urgencyLevel,
    };
  }

  dispose(): void {
    this.stopBgmLoop();
    if (this.pendingSceneTimer !== null) {
      clearTimeout(this.pendingSceneTimer);
      this.pendingSceneTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterBus = null;
    this.sfxBus = null;
    this.bgmBus = null;
    this.bgmSceneGain = null;
    this.bgmDuckGain = null;
    this.reverbInput = null;
    this.compressor = null;
    this.noiseBuffer = null;
  }

  private syncBusGains(): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterBus || !this.sfxBus || !this.bgmBus) {
      return;
    }
    const now = ctx.currentTime;
    const masterTarget = this.muted ? 0 : this.masterVolume;
    const sfxTarget = this.sfxVolume;
    const bgmTarget = this.bgmEnabled ? this.bgmVolume : 0;

    try {
      this.masterBus.gain.setTargetAtTime(masterTarget, now, 0.025);
      this.sfxBus.gain.setTargetAtTime(sfxTarget, now, 0.025);
      this.bgmBus.gain.setTargetAtTime(bgmTarget, now, 0.03);
    } catch {
      // Ignore mocked AudioParam errors in headless environments.
    }
  }

  private fadeSceneGain(
    from: number | null,
    to: number,
    durationSec: number,
  ): void {
    const ctx = this.ctx;
    const gainNode = this.bgmSceneGain;
    if (!ctx || !gainNode) return;
    const now = ctx.currentTime;
    try {
      gainNode.gain.cancelScheduledValues(now);
      if (from !== null) {
        gainNode.gain.setValueAtTime(Math.max(0.0001, from), now);
      } else {
        gainNode.gain.setValueAtTime(
          Math.max(0.0001, gainNode.gain.value || 1),
          now,
        );
      }
      gainNode.gain.linearRampToValueAtTime(
        Math.max(0.0001, to),
        now + Math.max(0.02, durationSec),
      );
    } catch {
      // Ignore AudioParam edge cases.
    }
  }

  /** Smoothly ducks BGM briefly so key fanfares (chest, upgrade, achievement) pop clearly. */
  private duckBgm(duckRatio: number, holdSec: number): void {
    const ctx = this.ctx;
    const duck = this.bgmDuckGain;
    if (!ctx || !duck) return;
    const now = ctx.currentTime;
    try {
      duck.gain.cancelScheduledValues(now);
      duck.gain.setValueAtTime(Math.max(0.15, duck.gain.value || 1), now);
      duck.gain.linearRampToValueAtTime(duckRatio, now + 0.04);
      duck.gain.setValueAtTime(duckRatio, now + 0.04 + holdSec);
      duck.gain.linearRampToValueAtTime(1, now + 0.04 + holdSec + 0.42);
    } catch {
      // Ignore AudioParam edge cases.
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

    if (this.ctx) {
      this.nextNoteTimeSec = this.ctx.currentTime + 0.03;
    }
    this.bgmTimer = setInterval(() => {
      this.scheduleLookaheadSteps();
    }, LOOKAHEAD_INTERVAL_MS);
  }

  private stopBgmLoop(): void {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  /** Sample-accurate lookahead scheduler: queues all beats within the next 120ms. */
  private scheduleLookaheadSteps(): void {
    if (
      this.muted ||
      !this.bgmEnabled ||
      this.bgmMode === 'none' ||
      this.masterVolume * this.bgmVolume <= 0.001
    ) {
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
    // Prevent note bursts after tab unfocus or debugger pause
    if (this.nextNoteTimeSec < now - 0.15 || this.nextNoteTimeSec === 0) {
      this.nextNoteTimeSec = now + 0.025;
    }

    let safety = 0;
    while (this.nextNoteTimeSec < now + SCHEDULE_AHEAD_SEC && safety < 6) {
      const stepDur = this.scheduleBgmStep(ctx, this.bgmStep, this.nextNoteTimeSec);
      this.nextNoteTimeSec += stepDur;
      this.bgmStep = (this.bgmStep + 1) % 32;
      safety += 1;
    }
  }

  private scheduleBgmStep(
    ctx: AudioContext,
    step: number,
    time: number,
  ): number {
    try {
      if (this.bgmMode === 'kitchen') {
        const stepSec = 0.285;
        const noteHz = KITCHEN_MELODY_HZ[step % KITCHEN_MELODY_HZ.length]!;
        if (noteHz > 0) {
          // Warm plucked marimba/kalimba tone with subtle room reverb
          this.tone(ctx, 'sine', noteHz, noteHz * 0.997, time, 0.26, 0.028, 'bgm', 2200, 0.1, 0.25);
          this.tone(ctx, 'triangle', noteHz * 2, noteHz * 1.99, time, 0.09, 0.008, 'bgm', 2800, 0.1);
        }
        if (step % 2 === 0) {
          const bassHz = KITCHEN_BASS_HZ[(step / 2) % KITCHEN_BASS_HZ.length]!;
          this.tone(ctx, 'triangle', bassHz, bassHz * 0.995, time, 0.44, 0.026, 'bgm', 620, -0.08);
        }
        // Soft warm chord pad every 8 steps (1 bar)
        if (step % 8 === 0) {
          const chord = KITCHEN_CHORDS_HZ[(step / 8) % KITCHEN_CHORDS_HZ.length]!;
          for (let c = 0; c < chord.length; c += 1) {
            const hz = chord[c]!;
            this.tone(ctx, 'sine', hz, hz, time, 1.85, 0.011, 'bgm', 950, (c - 1) * 0.25, 0.3);
          }
        }
        // Cozy gentle brushed shaker on offbeats
        if (step % 2 === 1) {
          this.noiseBurst(ctx, time, 0.032, 0.011, 'highpass', 5200, 5200, 0.8, 0.15, 'bgm');
        }
        return stepSec;
      }

      if (this.bgmMode === 'dungeon') {
        const profile =
          BIOME_MUSIC_PROFILES[this.bgmBiome] ?? BIOME_MUSIC_PROFILES.fungal_foyer;
        // Urgency speeds up tempo up to +14% and brightens the mix
        const tempoMult = 1 - this.urgencyLevel * 0.14;
        const baseStep = profile.baseStepSec * tempoMult;
        const swingOffset =
          step % 2 === 0
            ? baseStep * (1 + profile.swingFactor)
            : baseStep * (1 - profile.swingFactor);

        const filterBoost = 1 + this.urgencyLevel * 0.35;

        // 1) Lead melody
        const leadSemi = profile.leadOffsets[step % profile.leadOffsets.length];
        if (leadSemi !== null && leadSemi !== undefined) {
          const leadHz = semitoneHz(profile.rootHz, leadSemi);
          this.tone(
            ctx,
            profile.leadWave,
            leadHz,
            leadHz * 0.996,
            time,
            baseStep * 0.88,
            0.026,
            'bgm',
            profile.leadFilterHz * filterBoost,
            0.08,
            0.2,
          );
        }

        // 2) Bassline on even steps
        if (step % 2 === 0) {
          const bassSemi =
            profile.bassOffsets[(step / 2) % profile.bassOffsets.length]!;
          const bassHz = semitoneHz(profile.rootHz, bassSemi);
          this.tone(
            ctx,
            'triangle',
            bassHz,
            bassHz * 0.985,
            time,
            baseStep * 1.4,
            0.034,
            'bgm',
            560 * filterBoost,
            -0.08,
          );
        }

        // 3) Chord stab on bar downbeats & upbeat syncopation
        if (step % 8 === 0 || step % 8 === 6) {
          const chord = profile.chords[Math.floor(step / 8) % profile.chords.length]!;
          const stabDur = step % 8 === 0 ? baseStep * 3.2 : baseStep * 1.1;
          for (let c = 0; c < chord.length; c += 1) {
            const hz = semitoneHz(profile.rootHz, chord[c]!);
            this.tone(
              ctx,
              'sine',
              hz,
              hz,
              time,
              stabDur,
              0.01,
              'bgm',
              1250 * filterBoost,
              (c - 1) * 0.22,
              0.24,
            );
          }
        }

        // 4) Procedural drum groove (soft punchy kick + crisp snare/rim + hi-hat)
        const beatInBar = step % 8;
        if (beatInBar === 0 || beatInBar === 4) {
          // Punchy sub kick
          this.tone(ctx, 'sine', 118, 42, time, 0.11, 0.052, 'bgm', 260, 0);
        }
        if (beatInBar === 2 || beatInBar === 6) {
          // Light snappy snare / rimshot
          this.noiseBurst(ctx, time, 0.055, 0.022, 'bandpass', 2100, 1200, 1.3, -0.1, 'bgm');
          this.tone(ctx, 'triangle', 210, 115, time, 0.045, 0.018, 'bgm', 900, -0.1);
        }
        // Hi-hat (adds double-time urgency pulse in last 5 seconds!)
        if (beatInBar % 2 === 1 || this.urgencyLevel > 0.25) {
          const hatGain =
            beatInBar % 2 === 1 ? 0.014 : 0.008 + this.urgencyLevel * 0.01;
          this.noiseBurst(ctx, time, 0.024, hatGain, 'highpass', 6400, 6400, 0.9, 0.14, 'bgm');
        }

        return swingOffset;
      }
    } catch {
      // Safely ignore Web Audio scheduling errors.
    }
    return 0.25;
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
        const ctx = new Ctor();
        this.ctx = ctx;
        this.initAudioGraph(ctx);
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private initAudioGraph(ctx: AudioContext): void {
    const master = ctx.createGain();
    const sfx = ctx.createGain();
    const bgm = ctx.createGain();
    const bgmScene = ctx.createGain();
    const bgmDuck = ctx.createGain();

    master.gain.value = this.muted ? 0 : this.masterVolume;
    sfx.gain.value = this.sfxVolume;
    bgm.gain.value = this.bgmEnabled ? this.bgmVolume : 0;
    bgmScene.gain.value = 1;
    bgmDuck.gain.value = 1;

    // Master limiter / DynamicsCompressor prevents clipping during chaotic multi-hits
    if (typeof ctx.createDynamicsCompressor === 'function') {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 12;
      comp.ratio.value = 8;
      comp.attack.value = 0.003;
      comp.release.value = 0.15;
      master.connect(comp);
      comp.connect(ctx.destination);
      this.compressor = comp;
    } else {
      master.connect(ctx.destination);
    }

    sfx.connect(master);
    bgm.connect(bgmScene);
    bgmScene.connect(bgmDuck);
    bgmDuck.connect(master);

    // Subtle warm procedural room reverb send
    if (
      typeof ctx.createConvolver === 'function' &&
      typeof ctx.createBuffer === 'function'
    ) {
      try {
        const reverbIn = ctx.createGain();
        reverbIn.gain.value = 0.22;
        const convolver = ctx.createConvolver();
        convolver.buffer = this.createRoomImpulse(ctx, 0.45, 2.8);
        const reverbFilter =
          typeof ctx.createBiquadFilter === 'function'
            ? ctx.createBiquadFilter()
            : null;
        if (reverbFilter) {
          reverbFilter.type = 'lowpass';
          reverbFilter.frequency.value = 2600;
          reverbIn.connect(convolver);
          convolver.connect(reverbFilter);
          reverbFilter.connect(master);
        } else {
          reverbIn.connect(convolver);
          convolver.connect(master);
        }
        this.reverbInput = reverbIn;
      } catch {
        this.reverbInput = null;
      }
    }

    // Reusable 1-second noise buffer for foley & percussion
    if (typeof ctx.createBuffer === 'function') {
      try {
        const len = Math.max(1, Math.floor(ctx.sampleRate * 1.0));
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i += 1) {
          data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buf;
      } catch {
        this.noiseBuffer = null;
      }
    }

    this.masterBus = master;
    this.sfxBus = sfx;
    this.bgmBus = bgm;
    this.bgmSceneGain = bgmScene;
    this.bgmDuckGain = bgmDuck;
  }

  private createRoomImpulse(
    ctx: AudioContext,
    durationSec: number,
    decay: number,
  ): AudioBuffer {
    const sampleRate = ctx.sampleRate || 44100;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const impulse = ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch += 1) {
      const channelData = impulse.getChannelData(ch);
      for (let i = 0; i < length; i += 1) {
        const env = Math.pow(1 - i / length, decay);
        channelData[i] = (Math.random() * 2 - 1) * env;
      }
    }
    return impulse;
  }

  private routeToChannel(
    ctx: AudioContext,
    sourceOutput: AudioNode,
    channel: 'sfx' | 'bgm',
    pan: number,
    reverbSendAmount: number,
  ): void {
    const targetBus =
      channel === 'bgm'
        ? (this.bgmBus ?? ctx.destination)
        : (this.sfxBus ?? ctx.destination);

    let lastNode: AudioNode = sourceOutput;
    if (
      Math.abs(pan) > 0.01 &&
      typeof ctx.createStereoPanner === 'function'
    ) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      sourceOutput.connect(panner);
      lastNode = panner;
    }

    lastNode.connect(targetBus);

    if (reverbSendAmount > 0 && this.reverbInput) {
      const sendGain = ctx.createGain();
      sendGain.gain.value = reverbSendAmount;
      lastNode.connect(sendGain);
      sendGain.connect(this.reverbInput);
    }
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
    pan = 0,
    reverbSend = 0,
  ): void {
    if (peakGain <= 0.0002) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), startTime);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, endFreq),
      startTime + durationSec,
    );

    const attackSec = Math.min(0.014, durationSec * 0.25);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + attackSec);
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

    this.routeToChannel(ctx, gain, channel, pan, reverbSend);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.015);
  }

  private noiseBurst(
    ctx: AudioContext,
    startTime: number,
    durationSec: number,
    peakGain: number,
    filterType: BiquadFilterType,
    startHz: number,
    endHz: number,
    q: number,
    pan = 0,
    channel: 'sfx' | 'bgm' = 'sfx',
  ): void {
    if (
      !this.noiseBuffer ||
      peakGain <= 0.0002 ||
      typeof ctx.createBufferSource !== 'function'
    ) {
      return;
    }

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const gain = ctx.createGain();
    const attackSec = Math.min(0.008, durationSec * 0.2);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + attackSec);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    if (typeof ctx.createBiquadFilter === 'function') {
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(Math.max(40, startHz), startTime);
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(40, endHz),
        startTime + durationSec,
      );
      filter.Q.setValueAtTime(q, startTime);
      src.connect(filter);
      filter.connect(gain);
    } else {
      src.connect(gain);
    }

    this.routeToChannel(ctx, gain, channel, pan, 0);
    // Start at a random offset in the 1s buffer so consecutive hits never sound identical
    const offset = Math.random() * Math.max(0.05, 0.9 - durationSec);
    src.start(startTime, offset, durationSec + 0.02);
  }
}
