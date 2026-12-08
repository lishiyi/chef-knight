import { DEFAULT_BGM_VOLUME, DEFAULT_MASTER_VOLUME, DEFAULT_SFX_VOLUME } from '@/config/constants';
import { BGM_TRACKS, type BgmTrackSpec, type BiomeId, getBgmTrackSpec } from '@/data';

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
  | 'swing_heavy'
  | 'swing_light'
  | 'swing_thrust'
  | 'swing_wok'
  | 'swing_starlight'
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
  | 'season'
  | 'coin'
  | 'upgrade'
  | 'hurt'
  | 'shield_block'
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
  | 'ui_close'
  | 'result_victory'
  | 'result_return';

export interface PlaySfxOptions {
  /** Stereo pan from -1 (left) to +1 (right), clamped to [-0.82, 0.82]. */
  readonly pan?: number;
  /** Optional pitch multiplier (e.g. escalating timer tick pitch). */
  readonly pitchScale?: number;
  /** Optional gain multiplier (0..1.5). */
  readonly volumeScale?: number;
}

export type BgmSceneMode = 'none' | 'title' | 'kitchen' | 'dungeon' | 'result';

/** Maps each equipped weapon to its tailored swing foley sound. */
export function getWeaponSwingSfx(weaponId?: string): SfxKind {
  switch (weaponId) {
    case 'butcher_cleaver':
      return 'swing_heavy';
    case 'twin_whisks':
      return 'swing_light';
    case 'skewer_lance':
      return 'swing_thrust';
    case 'cast_iron_wok':
      return 'swing_wok';
    case 'starlight_ladle':
      return 'swing_starlight';
    default:
      return 'swing';
  }
}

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
    case 'lava_steak':
    case 'ice_cube_slime':
    case 'snow_cone_yeti':
      return 'kill_crunch';
    case 'sewer_prawn':
    case 'ink_squid':
    case 'carnivorous_plant':
    case 'frost_salmon':
      return 'kill_splash';
    case 'marshmallow_puff':
    case 'spider_eggs':
    case 'chili_imp':
    case 'ember_dragonet':
      return 'kill_pop';
    default:
      return 'kill';
  }
}

// Cozy 32-step F-major / Lydian Kitchen melody (0 = rest)
const KITCHEN_MELODY_HZ: readonly number[] = [
  349.23, 0, 440.0, 523.25, 659.25, 0, 587.33, 523.25, 440.0, 0, 392.0, 440.0, 523.25, 0, 0, 440.0,
  349.23, 0, 523.25, 587.33, 698.46, 0, 659.25, 587.33, 523.25, 440.0, 392.0, 440.0, 349.23, 0, 0,
  0,
];
const KITCHEN_BASS_HZ: readonly number[] = [
  174.61, 174.61, 220.0, 220.0, 196.0, 196.0, 130.81, 130.81, 174.61, 174.61, 233.08, 233.08, 196.0,
  130.81, 174.61, 174.61,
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
      0,
      null,
      3,
      7,
      10,
      null,
      9,
      7,
      5,
      null,
      3,
      5,
      7,
      null,
      3,
      null,
      0,
      3,
      7,
      12,
      10,
      null,
      9,
      7,
      5,
      7,
      3,
      2,
      0,
      null,
      null,
      null,
    ],
    bassOffsets: [-12, -12, -9, -9, -5, -5, -7, -7, -12, -12, -10, -10, -7, -5, -12, -12],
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
      0,
      4,
      null,
      7,
      10,
      null,
      7,
      4,
      5,
      null,
      7,
      10,
      12,
      null,
      10,
      7,
      0,
      null,
      4,
      7,
      14,
      12,
      10,
      null,
      7,
      5,
      4,
      2,
      0,
      null,
      7,
      null,
    ],
    bassOffsets: [-12, -12, -10, -8, -7, -7, -5, -7, -12, -12, -7, -5, -10, -7, -12, -12],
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
      0,
      4,
      7,
      null,
      9,
      7,
      4,
      null,
      2,
      4,
      7,
      12,
      9,
      null,
      7,
      4,
      0,
      4,
      7,
      9,
      12,
      null,
      14,
      12,
      9,
      7,
      4,
      2,
      0,
      null,
      4,
      null,
    ],
    bassOffsets: [-12, -8, -5, -8, -10, -5, -7, -5, -12, -8, -5, -3, -7, -5, -12, -12],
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
      0,
      4,
      7,
      12,
      11,
      9,
      7,
      null,
      5,
      9,
      12,
      11,
      9,
      7,
      4,
      null,
      0,
      4,
      7,
      12,
      14,
      12,
      11,
      9,
      7,
      9,
      11,
      12,
      12,
      null,
      7,
      null,
    ],
    bassOffsets: [-12, -12, -5, -5, -7, -7, -3, -3, -12, -12, -8, -8, -5, -7, -12, -12],
    chords: [
      [0, 4, 7],
      [5, 9, 12],
      [7, 11, 14],
      [0, 4, 7],
    ],
    swingFactor: 0.03,
  },
  // D Phrygian fiery volcanic brass-pulse groove (fallback before bgm_volcano.mp3 loads)
  sizzling_volcano: {
    rootHz: 293.66,
    baseStepSec: 0.182,
    leadWave: 'sawtooth',
    leadFilterHz: 1950,
    leadOffsets: [
      0,
      1,
      null,
      5,
      7,
      null,
      8,
      7,
      5,
      null,
      3,
      1,
      0,
      null,
      7,
      null,
      0,
      1,
      5,
      7,
      12,
      null,
      10,
      8,
      7,
      5,
      3,
      1,
      0,
      null,
      1,
      null,
    ],
    bassOffsets: [-12, -12, -11, -11, -7, -7, -11, -9, -12, -12, -5, -7, -11, -7, -12, -12],
    chords: [
      [0, 3, 7],
      [1, 5, 8],
      [-2, 1, 5],
      [0, 3, 7],
    ],
    swingFactor: 0.05,
  },
  // F# Natural Minor sparkling crystalline winter dance (fallback before bgm_freezer.mp3 loads)
  frostbite_freezer: {
    rootHz: 369.99,
    baseStepSec: 0.214,
    leadWave: 'sine',
    leadFilterHz: 2750,
    leadOffsets: [
      0,
      null,
      3,
      7,
      10,
      null,
      12,
      10,
      7,
      null,
      5,
      3,
      2,
      null,
      7,
      null,
      0,
      3,
      7,
      12,
      15,
      null,
      14,
      12,
      10,
      7,
      5,
      3,
      0,
      null,
      null,
      null,
    ],
    bassOffsets: [-12, -12, -9, -9, -5, -5, -7, -7, -12, -12, -4, -4, -5, -7, -12, -12],
    chords: [
      [0, 3, 7],
      [-4, 0, 3],
      [-5, -2, 2],
      [-7, -4, 0],
    ],
    swingFactor: 0.02,
  },
  // D Major warm cellar tavern waltz (fallback before bgm_honey.mp3 loads)
  amber_honey_cellar: {
    rootHz: 293.66,
    baseStepSec: 0.254,
    leadWave: 'triangle',
    leadFilterHz: 2150,
    leadOffsets: [
      0,
      null,
      4,
      7,
      12,
      null,
      7,
      4,
      2,
      null,
      6,
      9,
      7,
      null,
      4,
      null,
      0,
      4,
      7,
      11,
      12,
      null,
      9,
      7,
      6,
      4,
      2,
      0,
      0,
      null,
      null,
      null,
    ],
    bassOffsets: [-12, -12, -5, -5, -7, -7, -12, -12, -10, -10, -5, -5, -7, -7, -12, -12],
    chords: [
      [0, 4, 7],
      [-5, -1, 2],
      [-3, 0, 4],
      [-5, -1, 2],
    ],
    swingFactor: 0.04,
  },
  // E Minor majestic starlight royal finale (fallback before bgm_starlight.mp3 loads)
  starlight_royal_kitchen: {
    rootHz: 329.63,
    baseStepSec: 0.238,
    leadWave: 'sine',
    leadFilterHz: 2950,
    leadOffsets: [
      0,
      null,
      3,
      7,
      10,
      null,
      12,
      10,
      7,
      null,
      5,
      3,
      7,
      null,
      10,
      null,
      12,
      10,
      7,
      12,
      15,
      null,
      14,
      12,
      10,
      7,
      5,
      3,
      0,
      null,
      null,
      null,
    ],
    bassOffsets: [-12, -12, -4, -4, -9, -9, -2, -2, -7, -7, -12, -12, -4, -5, -12, -12],
    chords: [
      [0, 3, 7],
      [-4, 0, 3],
      [-9, -5, -2],
      [-5, -1, 2],
    ],
    swingFactor: 0.01,
  },
};

const LOOKAHEAD_INTERVAL_MS = 25;
const SCHEDULE_AHEAD_SEC = 0.12;

function semitoneHz(rootHz: number, semis: number): number {
  return rootHz * 2 ** (semis / 12);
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
  private bgmFocusFilter: BiquadFilterNode | null = null;
  private bgmFocusGain: GainNode | null = null;
  private bgmDuckGain: GainNode | null = null;
  private bgmReverbSendGain: GainNode | null = null;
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
  private bossActive = false;
  private bgmMuffled = false;
  private lastSfxTime: Partial<Record<SfxKind, number>> = {};
  private decodedBgmBuffers = new Map<string, AudioBuffer>();
  private readonly recentBiomeBgmKeys: string[] = [];
  static readonly MAX_RESIDENT_BIOME_BGMS = 2;
  static readonly MAX_BGM_LOAD_RETRIES = 3;
  static readonly BGM_RETRY_COOLDOWN_MS = 20_000;
  private loadingBgmTracks = new Set<string>();
  private failedBgmAttempts = new Map<string, { count: number; retryAfterMs: number }>();
  private onlineRetryHandler: (() => void) | null = null;
  private activeSampleKey: string | null = null;
  private activeSampleSource: AudioBufferSourceNode | null = null;
  private activeSampleGain: GainNode | null = null;
  private activeSampleFilter: BiquadFilterNode | null = null;
  private activeSampleStartedAtSec = 0;
  private activeSampleLoopDurSec = 16;
  private readonly fadingSampleSources = new Set<AudioBufferSourceNode>();
  private comboStreaks: Record<'pickup' | 'coin' | 'kill', { count: number; lastAtSec: number }> = {
    pickup: { count: 0, lastAtSec: -10 },
    coin: { count: 0, lastAtSec: -10 },
    kill: { count: 0, lastAtSec: -10 },
  };

  /**
   * Advances a gentle pentatonic combo pitch ladder over a 0.85s window so rapid
   * pickups, stacked dish payouts, and cleave multi-kills feel musical without turning shrill.
   */
  getComboPitchMultiplier(group: 'pickup' | 'coin' | 'kill', nowSec: number): number {
    const scaleSemis =
      group === 'coin' ? ([0, 1, 2, 4, 5] as const) : ([0, 2, 4, 7, 9, 12] as const);
    const entry = this.comboStreaks[group];
    if (nowSec - entry.lastAtSec <= 0.85) {
      entry.count = Math.min(scaleSemis.length - 1, entry.count + 1);
    } else {
      entry.count = 0;
    }
    entry.lastAtSec = nowSec;
    return 2 ** (scaleSemis[entry.count]! / 12);
  }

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

  setVolumes(volumes: { master?: number; sfx?: number; bgm?: number }): void {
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
   * Controls dungeon countdown urgency (0 = calm, >0 = final-10s sprint track).
   * Crossfades cleanly to the dedicated `bgm_urgent.mp3` sprint track at native 1.0x pitch.
   */
  setUrgency(level: number): void {
    const next = Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 0;
    const wasUrgent = this.urgencyLevel > 0;
    const isUrgent = next > 0;
    this.urgencyLevel = next;
    if (this.bgmMode === 'dungeon' && wasUrgent !== isUrgent) {
      this.syncBgmLoop();
    }
  }

  getUrgency(): number {
    return this.urgencyLevel;
  }

  /**
   * Controls dungeon Boss encounter BGM override (takes precedence over low-time urgency BGM).
   * Crossfades smoothly between dungeon/urgent BGM and the dedicated `bgm_boss.mp3` track.
   */
  setBossActive(active: boolean): void {
    const next = Boolean(active);
    if (this.bossActive === next) return;
    this.bossActive = next;
    if (this.bgmMode === 'dungeon') {
      this.syncBgmLoop();
    }
  }

  isBossActive(): boolean {
    return this.bossActive;
  }

  /**
   * Softly muffles BGM with a warm lowpass filter + gentle attenuation during pause or modal overlays.
   */
  setBgmMuffled(muffled: boolean): void {
    const next = Boolean(muffled);
    if (this.bgmMuffled === next) return;
    this.bgmMuffled = next;
    this.syncBgmFocus();
  }

  isBgmMuffled(): boolean {
    return this.bgmMuffled;
  }

  /**
   * Pre-fetches and decodes a biome's BGM in the background (e.g. while in Kitchen or selecting on Stage Map)
   * so entering the dungeon starts the acoustic MP3 immediately without procedural fallback flash.
   */
  preloadBiomeBgm(biomeId: BiomeId): void {
    if (this.muted || !this.bgmEnabled) return;
    const spec = getBgmTrackSpec('dungeon', biomeId, false, false);
    if (!spec) return;
    this.touchBgmTrackLru(spec.key);
    if (this.ctx && this.ctx.state === 'running') {
      this.loadSampledBgm(spec);
    }
  }

  /** Clears transient BGM fetch/decode failure records so tracks can retry immediately (e.g. on network recovery). */
  resetFailedBgmLoads(): void {
    if (this.failedBgmAttempts.size === 0) return;
    this.failedBgmAttempts.clear();
    if (this.bgmEnabled && !this.muted && this.bgmMode !== 'none' && !this.activeSampleSource) {
      this.syncBgmLoop();
    }
  }

  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {});
    }
  }

  resume(): void {
    const state = this.ctx?.state as string | undefined;
    if (this.ctx && (state === 'suspended' || state === 'interrupted') && !this.muted) {
      void this.ctx
        .resume()
        .then(() => {
          if (this.bgmEnabled && this.bgmMode !== 'none') {
            this.syncBgmLoop();
          }
        })
        .catch(() => {});
      this.nextNoteTimeSec = this.ctx.currentTime + 0.04;
      if (this.bgmEnabled && this.bgmMode !== 'none' && !this.hasActiveBgm()) {
        this.syncBgmLoop();
      }
    }
  }

  /**
   * Creates, resumes, or seamlessly rebuilds the WebAudio context on user touch/click
   * gestures (recovers cleanly from iOS Safari lockscreen / phone-call `interrupted` state).
   */
  unlock(): void {
    if (this.muted) return;
    if (this.ctx && (this.ctx.state as string) === 'closed') {
      this.resetContextNodes();
    }
    const ctx = this.ensureContext();
    const state = ctx?.state as string | undefined;
    if (ctx && (state === 'suspended' || state === 'interrupted')) {
      void ctx
        .resume()
        .then(() => {
          if (this.bgmEnabled && this.bgmMode !== 'none') {
            this.syncBgmLoop();
          }
        })
        .catch(() => {
          // If iOS Safari refuses to resume an interrupted context, rebuild cleanly
          this.rebuildContext();
        });
    }
    if (this.bgmEnabled && this.bgmMode !== 'none' && !this.hasActiveBgm()) {
      this.syncBgmLoop();
    }
  }

  private hasActiveBgm(): boolean {
    return this.bgmTimer !== null || this.activeSampleSource !== null;
  }

  private resetContextNodes(): void {
    this.stopBgmLoop();
    this.decodedBgmBuffers.clear();
    this.recentBiomeBgmKeys.length = 0;
    this.loadingBgmTracks.clear();
    this.ctx = null;
    this.masterBus = null;
    this.sfxBus = null;
    this.bgmBus = null;
    this.bgmSceneGain = null;
    this.bgmFocusFilter = null;
    this.bgmFocusGain = null;
    this.bgmDuckGain = null;
    this.bgmReverbSendGain = null;
    this.reverbInput = null;
    this.compressor = null;
    this.noiseBuffer = null;
  }

  private rebuildContext(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
    }
    this.resetContextNodes();
    const fresh = this.ensureContext();
    if (fresh && this.bgmEnabled && this.bgmMode !== 'none') {
      this.syncBgmLoop();
    }
  }

  /**
   * Smoothly crossfades/transitions BGM between Title, Kitchen, Dungeon biomes, Result, and silence.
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

    const hadActiveMusic = this.bgmMode !== 'none' && this.hasActiveBgm();
    this.bgmMode = mode;
    this.bgmBiome = biomeId;
    if (mode !== 'dungeon') {
      this.urgencyLevel = 0;
      this.bossActive = false;
    } else {
      const biomeSpec = getBgmTrackSpec('dungeon', biomeId, false);
      if (biomeSpec) {
        this.touchBgmTrackLru(biomeSpec.key);
      }
    }

    // Update focus filter/gain profile immediately (e.g. Title -> Kitchen opens lowpass smoothly)
    this.syncBgmFocus();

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

    if (mode === 'none') {
      const fadeOutSec = 0.22;
      this.fadeSceneGain(null, 0.0001, fadeOutSec);
      this.pendingSceneTimer = setTimeout(
        () => {
          this.pendingSceneTimer = null;
          if (this.bgmMode === 'none') {
            this.stopBgmLoop();
          }
        },
        fadeOutSec * 1000 + 20,
      );
      return;
    }

    const nextSpec = this.getDesiredBgmSpec();
    // Same underlying sampled track (e.g. Title -> Kitchen or Kitchen -> Result): keep playing seamlessly
    if (nextSpec && this.activeSampleSource && this.activeSampleKey === nextSpec.key) {
      this.fadeSceneGain(null, 1, 0.3);
      return;
    }

    // True overlap equal-power crossfade when both outgoing & incoming sampled tracks are ready (no silent gap)
    if (nextSpec && this.activeSampleSource && this.decodedBgmBuffers.has(nextSpec.key)) {
      this.fadeSceneGain(null, 1, 0.25);
      this.bgmStep = 0;
      this.syncBgmLoop();
      return;
    }

    // Fallback fade-out -> fade-in for procedural tracks or uncached MP3s
    const fadeOutSec = 0.22;
    this.fadeSceneGain(null, 0.0001, fadeOutSec);
    this.pendingSceneTimer = setTimeout(() => {
      this.pendingSceneTimer = null;
      this.bgmStep = 0;
      this.stopBgmLoop();
      if (this.bgmMode !== 'none' && this.bgmEnabled && !this.muted) {
        this.fadeSceneGain(null, 1, 0.45);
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
    if (this.bgmEnabled && this.bgmMode !== 'none' && !this.hasActiveBgm()) {
      this.fadeSceneGain(null, 1, 0.4);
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
        : kind === 'lightning' || kind === 'hammer' || kind === 'hurt' || kind === 'shield_block'
          ? 0.075
          : kind === 'ingredient_plop'
            ? 0.11
            : kind === 'coin'
              ? 0.14
              : kind === 'footstep'
                ? 0.16
                : kind === 'season'
                  ? 0.18
                  : kind === 'cook_complete'
                    ? 0.22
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
      typeof options?.pitchScale === 'number' && Number.isFinite(options.pitchScale)
        ? Math.max(0.5, Math.min(2.0, options.pitchScale))
        : 1;
    const volScale =
      typeof options?.volumeScale === 'number' && Number.isFinite(options.volumeScale)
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
        case 'swing_heavy': {
          const p = humanize(0.05);
          const g = gainHuman();
          // Weighty low cleaver air-cleave + subtle metallic blade ring
          this.tone(ctx, 'triangle', 195 * p, 78 * p, now, 0.11, 0.085 * g, 'sfx', 640, pan);
          this.noiseBurst(ctx, now, 0.125, 0.095 * g, 'bandpass', 780 * p, 240 * p, 1.2, pan);
          this.tone(ctx, 'sine', 640 * p, 420 * p, now + 0.012, 0.06, 0.028 * g, 'sfx', 1800, pan);
          break;
        }
        case 'swing_light': {
          const p = humanize(0.08);
          const g = gainHuman();
          // Crisp high-velocity double-whip for Gale Twin Whisks
          this.noiseBurst(ctx, now, 0.055, 0.065 * g, 'bandpass', 2250 * p, 920 * p, 1.8, pan);
          this.tone(ctx, 'sine', 520 * p, 280 * p, now, 0.045, 0.038 * g, 'sfx', 1800, pan);
          break;
        }
        case 'swing_thrust': {
          const p = humanize(0.06);
          const g = gainHuman();
          // Piercing lance air-stab hiss + sharp metallic tip ping
          this.noiseBurst(ctx, now, 0.075, 0.085 * g, 'bandpass', 2600 * p, 1150 * p, 2.2, pan);
          this.tone(ctx, 'triangle', 460 * p, 840 * p, now, 0.055, 0.045 * g, 'sfx', 2400, pan);
          break;
        }
        case 'swing_wok': {
          const p = humanize(0.05);
          const g = gainHuman();
          // Resonant cast-iron 360° whoosh + wok flame sizzle
          this.tone(ctx, 'triangle', 240 * p, 115 * p, now, 0.12, 0.075 * g, 'sfx', 720, pan);
          this.noiseBurst(ctx, now, 0.13, 0.085 * g, 'bandpass', 1100 * p, 460 * p, 1.1, pan);
          this.tone(
            ctx,
            'sine',
            510 * p,
            470 * p,
            now + 0.01,
            0.09,
            0.032 * g,
            'sfx',
            1500,
            pan,
            0.18,
          );
          break;
        }
        case 'swing_starlight': {
          const p = humanize(0.06);
          const g = gainHuman();
          // Airy ladle sweep + crystalline starlight chime overtone
          this.noiseBurst(ctx, now, 0.085, 0.065 * g, 'bandpass', 1550 * p, 620 * p, 1.5, pan);
          this.tone(
            ctx,
            'sine',
            880 * p,
            1180 * p,
            now + 0.01,
            0.09,
            0.042 * g,
            'sfx',
            3200,
            pan,
            0.25,
          );
          break;
        }
        case 'hit': {
          const p = humanize(0.07);
          const g = gainHuman();
          this.tone(ctx, 'triangle', 225 * p, 88 * p, now, 0.065, 0.085 * g, 'sfx', 720, pan);
          this.tone(ctx, 'sine', 140 * p, 62 * p, now, 0.06, 0.075 * g, 'sfx', 480, pan);
          this.noiseBurst(ctx, now, 0.045, 0.08 * g, 'bandpass', 1500 * p, 750, 0.9, pan);
          break;
        }
        case 'crit': {
          const p = humanize(0.05);
          const g = gainHuman();
          this.tone(ctx, 'triangle', 260 * p, 95 * p, now, 0.085, 0.11 * g, 'sfx', 1100, pan);
          this.tone(
            ctx,
            'sine',
            920 * p,
            1380 * p,
            now + 0.01,
            0.12,
            0.08 * g,
            'sfx',
            3200,
            pan,
            0.25,
          );
          this.noiseBurst(ctx, now, 0.055, 0.12 * g, 'bandpass', 2400 * p, 1100, 1.1, pan);
          break;
        }
        case 'kill': {
          const p = humanize(0.03) * this.getComboPitchMultiplier('kill', now);
          const g = gainHuman();
          this.tone(
            ctx,
            'triangle',
            410 * p,
            650 * p,
            now,
            0.09,
            0.095 * g,
            'sfx',
            1800,
            pan,
            0.18,
          );
          this.noiseBurst(ctx, now, 0.05, 0.065 * g, 'bandpass', 1800 * p, 900, 1.2, pan);
          break;
        }
        case 'kill_squish': {
          const p = humanize(0.03) * this.getComboPitchMultiplier('kill', now);
          const g = gainHuman();
          this.tone(ctx, 'sine', 260 * p, 540 * p, now, 0.085, 0.095 * g, 'sfx', 1600, pan);
          this.tone(
            ctx,
            'triangle',
            175 * p,
            75 * p,
            now + 0.02,
            0.075,
            0.065 * g,
            'sfx',
            640,
            pan,
          );
          this.noiseBurst(ctx, now, 0.07, 0.08 * g, 'bandpass', 950 * p, 2200 * p, 2.0, pan);
          break;
        }
        case 'kill_crunch': {
          const p = humanize(0.03) * this.getComboPitchMultiplier('kill', now);
          const g = gainHuman();
          this.tone(ctx, 'triangle', 340 * p, 120 * p, now, 0.09, 0.1 * g, 'sfx', 1500, pan);
          this.noiseBurst(ctx, now, 0.075, 0.115 * g, 'bandpass', 2500 * p, 950, 1.4, pan);
          this.noiseBurst(ctx, now + 0.032, 0.05, 0.075 * g, 'bandpass', 2900 * p, 1600, 1.1, pan);
          break;
        }
        case 'kill_splash': {
          const p = humanize(0.03) * this.getComboPitchMultiplier('kill', now);
          const g = gainHuman();
          this.tone(ctx, 'sine', 380 * p, 740 * p, now, 0.095, 0.08 * g, 'sfx', 1900, pan, 0.18);
          this.noiseBurst(ctx, now, 0.11, 0.09 * g, 'bandpass', 1500 * p, 520, 1.7, pan);
          break;
        }
        case 'kill_pop': {
          const p = humanize(0.03) * this.getComboPitchMultiplier('kill', now);
          const g = gainHuman();
          this.tone(ctx, 'sine', 290 * p, 790 * p, now, 0.07, 0.105 * g, 'sfx', 2400, pan, 0.18);
          this.noiseBurst(ctx, now + 0.012, 0.03, 0.06 * g, 'bandpass', 2000, 1400, 1.0, pan);
          break;
        }
        case 'pickup': {
          const p = humanize(0.02) * this.getComboPitchMultiplier('pickup', now);
          const g = gainHuman();
          this.tone(ctx, 'sine', 620 * p, 920 * p, now, 0.075, 0.085 * g, 'sfx', 2600, pan, 0.2);
          break;
        }
        case 'ingredient_plop': {
          const p = humanize(0.08);
          const g = gainHuman();
          this.tone(ctx, 'sine', 330 * p, 640 * p, now, 0.075, 0.085 * g, 'sfx', 1500, pan, 0.12);
          this.tone(ctx, 'sine', 520 * p, 780 * p, now + 0.025, 0.05, 0.032 * g, 'sfx', 1600, pan);
          break;
        }
        case 'chest': {
          this.duckBgm(0.45, 0.38);
          this.noiseBurst(ctx, now, 0.06, 0.075 * volScale, 'bandpass', 1400, 620, 1.1, pan);
          this.tone(
            ctx,
            'triangle',
            523 * basePitch,
            659 * basePitch,
            now,
            0.11,
            0.105 * volScale,
            'sfx',
            2000,
            pan,
            0.2,
          );
          this.tone(
            ctx,
            'triangle',
            659 * basePitch,
            1046 * basePitch,
            now + 0.09,
            0.18,
            0.11 * volScale,
            'sfx',
            2400,
            pan,
            0.24,
          );
          break;
        }
        case 'cook_complete': {
          // Warm cozy kitchen chime kept strictly in mellow mid-register (no shrill upper harmonics)
          this.tone(
            ctx,
            'sine',
            440 * basePitch,
            587 * basePitch,
            now,
            0.11,
            0.078 * volScale,
            'sfx',
            1550,
            pan,
            0.12,
          );
          this.tone(
            ctx,
            'sine',
            587 * basePitch,
            784 * basePitch,
            now + 0.085,
            0.14,
            0.068 * volScale,
            'sfx',
            1650,
            pan,
            0.14,
          );
          break;
        }
        case 'season': {
          // Gentle spice-shaker sprinkle + soft warm wooden tap (never ducks BGM or escalates pitch)
          const p = humanize(0.03);
          this.noiseBurst(ctx, now, 0.048, 0.042 * volScale, 'bandpass', 1150 * p, 720, 1.3, pan);
          this.tone(
            ctx,
            'triangle',
            440 * p,
            523 * p,
            now + 0.015,
            0.065,
            0.046 * volScale,
            'sfx',
            1300,
            pan,
            0.06,
          );
          break;
        }
        case 'coin': {
          // Warm brass-marimba register chime with gentle capped +5-semitone lift (max ~880 Hz, never shrill)
          const p = humanize(0.025) * this.getComboPitchMultiplier('coin', now);
          this.tone(
            ctx,
            'triangle',
            440 * p,
            554 * p,
            now,
            0.06,
            0.068 * volScale,
            'sfx',
            1450,
            pan,
            0.08,
          );
          this.tone(
            ctx,
            'sine',
            554 * p,
            659 * p,
            now + 0.05,
            0.085,
            0.056 * volScale,
            'sfx',
            1550,
            pan,
            0.08,
          );
          break;
        }
        case 'upgrade': {
          this.duckBgm(0.42, 0.44);
          this.tone(ctx, 'triangle', 440, 554, now, 0.085, 0.1 * volScale, 'sfx', 1900, 0, 0.2);
          this.tone(
            ctx,
            'triangle',
            554,
            659,
            now + 0.075,
            0.085,
            0.1 * volScale,
            'sfx',
            2100,
            0,
            0.22,
          );
          this.tone(
            ctx,
            'triangle',
            659,
            880,
            now + 0.15,
            0.19,
            0.11 * volScale,
            'sfx',
            2400,
            0,
            0.26,
          );
          break;
        }
        case 'hurt': {
          const p = humanize(0.04);
          // 1) Heavy sub-bass body thump that cuts through dense weapon/lightning audio
          this.tone(ctx, 'sine', 135 * p, 42 * p, now, 0.21, 0.24 * volScale, 'sfx', 480, pan);
          // 2) Gritty mid-low impact crunch
          this.tone(ctx, 'sawtooth', 240 * p, 82 * p, now, 0.15, 0.14 * volScale, 'sfx', 980, pan);
          // 3) Distinct metallic pot-clang / two-step urgent warning resonance
          this.tone(
            ctx,
            'triangle',
            720 * p,
            410 * p,
            now,
            0.11,
            0.135 * volScale,
            'sfx',
            2600,
            pan,
            0.16,
          );
          this.tone(
            ctx,
            'sine',
            560 * p,
            310 * p,
            now + 0.045,
            0.13,
            0.115 * volScale,
            'sfx',
            2200,
            pan,
            0.18,
          );
          // 4) Crisp percussive impact slap
          this.noiseBurst(ctx, now, 0.11, 0.145 * volScale, 'bandpass', 950, 320, 1.1, pan);
          break;
        }
        case 'shield_block': {
          const p = humanize(0.04);
          // Crisp crystalline / iron-apron parry ring + ascending chime shimmer
          this.tone(
            ctx,
            'triangle',
            1180 * p,
            1640 * p,
            now,
            0.14,
            0.135 * volScale,
            'sfx',
            4200,
            pan,
            0.28,
          );
          this.tone(
            ctx,
            'sine',
            1760 * p,
            2120 * p,
            now + 0.02,
            0.16,
            0.095 * volScale,
            'sfx',
            4800,
            pan,
            0.32,
          );
          this.noiseBurst(ctx, now, 0.055, 0.095 * volScale, 'highpass', 2400, 1400, 1.4, pan);
          break;
        }
        case 'lightning': {
          const p = humanize(0.07);
          this.tone(
            ctx,
            'triangle',
            760 * p,
            360 * p,
            now,
            0.095,
            0.06 * volScale,
            'sfx',
            1600,
            pan,
            0.16,
          );
          this.tone(
            ctx,
            'sine',
            1080 * p,
            640 * p,
            now + 0.018,
            0.085,
            0.048 * volScale,
            'sfx',
            2400,
            pan,
            0.16,
          );
          // Secondary crisp electric snap crackle
          this.noiseBurst(ctx, now, 0.09, 0.09 * volScale, 'bandpass', 2800 * p, 1200, 1.5, pan);
          this.noiseBurst(
            ctx,
            now + 0.032,
            0.045,
            0.055 * volScale,
            'bandpass',
            3600 * p,
            1800,
            1.8,
            pan,
          );
          break;
        }
        case 'rolling_pin': {
          const p = humanize(0.05);
          // Wooden barrel thump + rolling rumble whoosh
          this.tone(ctx, 'triangle', 175 * p, 96 * p, now, 0.17, 0.105 * volScale, 'sfx', 640, pan);
          this.tone(
            ctx,
            'sine',
            110 * p,
            72 * p,
            now + 0.02,
            0.14,
            0.065 * volScale,
            'sfx',
            420,
            pan,
          );
          this.noiseBurst(ctx, now, 0.16, 0.085 * volScale, 'lowpass', 520, 240, 1.0, pan);
          break;
        }
        case 'hammer': {
          const p = humanize(0.05);
          // Deep seismic thud + metallic mallet ring + ground crackle
          this.tone(
            ctx,
            'sine',
            132 * p,
            36 * p,
            now,
            0.24,
            0.14 * volScale,
            'sfx',
            380,
            pan,
            0.18,
          );
          this.tone(
            ctx,
            'triangle',
            215 * p,
            62 * p,
            now,
            0.135,
            0.085 * volScale,
            'sfx',
            580,
            pan,
          );
          this.tone(
            ctx,
            'sine',
            690 * p,
            440 * p,
            now + 0.008,
            0.075,
            0.042 * volScale,
            'sfx',
            1900,
            pan,
            0.2,
          );
          this.noiseBurst(ctx, now, 0.15, 0.12 * volScale, 'lowpass', 740, 180, 0.9, pan);
          break;
        }
        case 'achievement': {
          this.duckBgm(0.4, 0.55);
          this.tone(ctx, 'triangle', 523, 659, now, 0.11, 0.105 * volScale, 'sfx', 2000, 0, 0.24);
          this.tone(
            ctx,
            'triangle',
            659,
            784,
            now + 0.09,
            0.11,
            0.105 * volScale,
            'sfx',
            2200,
            0,
            0.24,
          );
          this.tone(
            ctx,
            'triangle',
            784,
            1046,
            now + 0.18,
            0.24,
            0.12 * volScale,
            'sfx',
            2500,
            0,
            0.3,
          );
          break;
        }
        case 'portal': {
          this.duckBgm(0.45, 0.42);
          this.tone(ctx, 'sine', 330, 660, now, 0.18, 0.1 * volScale, 'sfx', 1900, pan, 0.26);
          this.tone(
            ctx,
            'triangle',
            660,
            990,
            now + 0.12,
            0.22,
            0.09 * volScale,
            'sfx',
            2200,
            pan,
            0.28,
          );
          this.noiseBurst(ctx, now, 0.2, 0.045 * volScale, 'bandpass', 550, 1600, 1.3, pan);
          break;
        }
        case 'timer_tick': {
          const p = basePitch;
          this.tone(ctx, 'sine', 840 * p, 640 * p, now, 0.055, 0.07 * volScale, 'sfx', 2000, 0);
          break;
        }
        case 'footstep': {
          const p = humanize(0.08);
          const g = volScale * randRange(0.85, 1.1);
          this.tone(ctx, 'sine', 132 * p, 66 * p, now, 0.04, 0.026 * g, 'sfx', 340, pan);
          this.noiseBurst(ctx, now, 0.032, 0.016 * g, 'lowpass', 520 * p, 280 * p, 0.8, pan);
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
          this.tone(
            ctx,
            'triangle',
            580 * p,
            390 * p,
            now,
            0.038,
            0.048 * volScale,
            'sfx',
            1500,
            0,
          );
          break;
        }
        case 'ui_open': {
          this.tone(ctx, 'sine', 420, 680, now, 0.085, 0.05 * volScale, 'sfx', 1800, 0, 0.14);
          break;
        }
        case 'ui_close': {
          this.tone(ctx, 'sine', 560, 360, now, 0.07, 0.044 * volScale, 'sfx', 1500, 0, 0.12);
          break;
        }
        case 'result_victory': {
          // Triumphant heroic C-major brass & celesta settlement fanfare (~3.4s)
          // Covers Boss defeat slow-mo -> full-field loot vacuum -> settlement screen reveal.
          this.duckBgm(0.18, 2.8);
          const v = volScale;
          // Part 1 (0.00s - 0.80s): Boss kill slow-mo heroic rising fanfare (G4 -> C5 -> E5 -> G5) + warm C3 bass
          this.tone(ctx, 'triangle', 130.81, 130.81, now, 0.72, 0.065 * v, 'sfx', 720, -0.18, 0.2);
          this.tone(ctx, 'triangle', 392.0, 392.0, now, 0.16, 0.095 * v, 'sfx', 1800, -0.1, 0.22);
          this.tone(
            ctx,
            'triangle',
            523.25,
            523.25,
            now + 0.15,
            0.16,
            0.1 * v,
            'sfx',
            2000,
            -0.05,
            0.22,
          );
          this.tone(
            ctx,
            'triangle',
            659.25,
            659.25,
            now + 0.3,
            0.18,
            0.105 * v,
            'sfx',
            2200,
            0.05,
            0.24,
          );
          this.tone(
            ctx,
            'triangle',
            783.99,
            783.99,
            now + 0.46,
            0.3,
            0.112 * v,
            'sfx',
            2450,
            0.1,
            0.26,
          );
          // Part 2 (0.80s - 1.88s): Soaring celebratory melody & sparkling celesta during loot vacuum
          // Warm F-major -> G-major progression underneath (F3 -> G3)
          this.tone(
            ctx,
            'triangle',
            174.61,
            174.61,
            now + 0.78,
            0.54,
            0.065 * v,
            'sfx',
            820,
            -0.16,
            0.2,
          );
          this.tone(
            ctx,
            'triangle',
            196.0,
            196.0,
            now + 1.32,
            0.56,
            0.07 * v,
            'sfx',
            900,
            0.16,
            0.22,
          );
          const part2Notes: ReadonlyArray<readonly [number, number, number, number]> = [
            [880.0, 0.78, 0.22, -0.08], // A5
            [783.99, 1.0, 0.18, 0.06], // G5
            [659.25, 1.18, 0.16, -0.06], // E5
            [698.46, 1.34, 0.16, 0.04], // F5
            [783.99, 1.5, 0.18, -0.04], // G5
            [880.0, 1.66, 0.14, 0.08], // A5
            [987.77, 1.78, 0.14, 0.12], // B5
          ];
          for (const [freq, offset, dur, pan] of part2Notes) {
            this.tone(
              ctx,
              'triangle',
              freq,
              freq,
              now + offset,
              dur,
              0.095 * v,
              'sfx',
              2500,
              pan,
              0.24,
            );
            this.tone(
              ctx,
              'sine',
              freq * 2,
              freq * 2,
              now + offset + 0.015,
              dur * 0.8,
              0.026 * v,
              'sfx',
              3600,
              -pan,
              0.26,
            );
          }
          // Part 3 (1.92s - 3.40s): Grand resolving C-major settlement chord + celesta sparkle tail
          this.tone(
            ctx,
            'triangle',
            130.81,
            130.81,
            now + 1.92,
            1.42,
            0.075 * v,
            'sfx',
            780,
            -0.2,
            0.24,
          );
          this.tone(
            ctx,
            'triangle',
            261.63,
            261.63,
            now + 1.92,
            1.38,
            0.078 * v,
            'sfx',
            1200,
            -0.16,
            0.24,
          );
          this.tone(
            ctx,
            'triangle',
            392.0,
            392.0,
            now + 1.92,
            1.36,
            0.072 * v,
            'sfx',
            1600,
            0.18,
            0.24,
          );
          this.tone(
            ctx,
            'sine',
            659.25,
            659.25,
            now + 1.94,
            1.32,
            0.078 * v,
            'sfx',
            2400,
            -0.1,
            0.26,
          );
          this.tone(
            ctx,
            'triangle',
            1046.5,
            1046.5,
            now + 1.94,
            1.4,
            0.108 * v,
            'sfx',
            3000,
            0.08,
            0.28,
          );
          // Sparkling celesta arpeggio tail (E6 -> G6 -> C7) while settlement screen is shown
          this.tone(
            ctx,
            'sine',
            1318.51,
            1318.51,
            now + 2.28,
            0.52,
            0.036 * v,
            'sfx',
            3800,
            -0.16,
            0.28,
          );
          this.tone(
            ctx,
            'sine',
            1567.98,
            1567.98,
            now + 2.48,
            0.58,
            0.038 * v,
            'sfx',
            4000,
            0.16,
            0.28,
          );
          this.tone(ctx, 'sine', 2093.0, 2093.0, now + 2.68, 0.72, 0.042 * v, 'sfx', 4200, 0, 0.3);
          break;
        }
        case 'result_return': {
          // Warm cozy F-major tavern-return marimba & chime settlement cadence (~1.05s)
          this.duckBgm(0.25, 0.9);
          const v = volScale;
          this.tone(ctx, 'sine', 523.25, 523.25, now, 0.13, 0.085 * v, 'sfx', 2000, -0.1, 0.2);
          this.tone(
            ctx,
            'sine',
            698.46,
            698.46,
            now + 0.11,
            0.13,
            0.09 * v,
            'sfx',
            2200,
            0.06,
            0.22,
          );
          this.tone(
            ctx,
            'sine',
            880.0,
            880.0,
            now + 0.22,
            0.15,
            0.095 * v,
            'sfx',
            2400,
            -0.06,
            0.24,
          );
          this.tone(
            ctx,
            'triangle',
            783.99,
            783.99,
            now + 0.36,
            0.11,
            0.075 * v,
            'sfx',
            2100,
            0.08,
            0.2,
          );
          // Resolving warm F-major triad + gentle bell sparkle
          this.tone(
            ctx,
            'triangle',
            349.23,
            349.23,
            now + 0.47,
            0.56,
            0.07 * v,
            'sfx',
            1200,
            -0.18,
            0.22,
          );
          this.tone(
            ctx,
            'sine',
            523.25,
            523.25,
            now + 0.48,
            0.54,
            0.068 * v,
            'sfx',
            1800,
            0.18,
            0.22,
          );
          this.tone(ctx, 'sine', 698.46, 698.46, now + 0.48, 0.58, 0.09 * v, 'sfx', 2400, 0, 0.26);
          this.tone(
            ctx,
            'sine',
            1396.91,
            1396.91,
            now + 0.5,
            0.3,
            0.026 * v,
            'sfx',
            3200,
            0.12,
            0.26,
          );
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
    bossActive: boolean;
    activeBgmSource: 'none' | 'sampled' | 'procedural';
  } {
    return {
      hasContext: this.ctx !== null,
      hasBuses: this.masterBus !== null && this.sfxBus !== null && this.bgmBus !== null,
      hasCompressor: this.compressor !== null,
      bgmMode: this.bgmMode,
      bgmBiome: this.bgmBiome,
      urgencyLevel: this.urgencyLevel,
      bossActive: this.bossActive,
      activeBgmSource: this.activeSampleSource ? 'sampled' : this.bgmTimer ? 'procedural' : 'none',
    };
  }

  /** Returns currently resident decoded BGM track keys (for telemetry/tests). */
  getDecodedBgmKeys(): readonly string[] {
    return Array.from(this.decodedBgmBuffers.keys());
  }

  /** Returns number of resident decoded PCM BGM AudioBuffers (bounded to kitchen + urgent + boss + 2 recent biomes). */
  getDecodedBgmCount(): number {
    return this.decodedBgmBuffers.size;
  }

  /**
   * Stores a decoded BGM AudioBuffer and enforces the PCM memory LRU bound:
   * permanently retains `kitchen`, `urgent`, and `boss`, plus at most `MAX_RESIDENT_BIOME_BGMS` (2) recent biomes.
   */
  storeDecodedBgmBuffer(key: string, buffer: AudioBuffer): void {
    this.decodedBgmBuffers.set(key, buffer);
    this.touchBgmTrackLru(key);
  }

  private touchBgmTrackLru(key: string): void {
    if (key !== 'kitchen' && key !== 'urgent' && key !== 'boss') {
      const idx = this.recentBiomeBgmKeys.indexOf(key);
      if (idx !== -1) {
        this.recentBiomeBgmKeys.splice(idx, 1);
      }
      this.recentBiomeBgmKeys.unshift(key);
      if (this.recentBiomeBgmKeys.length > SoundManager.MAX_RESIDENT_BIOME_BGMS) {
        this.recentBiomeBgmKeys.length = SoundManager.MAX_RESIDENT_BIOME_BGMS;
      }
    }
    this.evictNonResidentBgmBuffers();
  }

  private evictNonResidentBgmBuffers(): void {
    if (this.decodedBgmBuffers.size === 0) return;
    const keepKeys = new Set<string>(['kitchen', 'urgent', 'boss', ...this.recentBiomeBgmKeys]);
    if (this.activeSampleKey) {
      keepKeys.add(this.activeSampleKey);
    }
    for (const key of Array.from(this.decodedBgmBuffers.keys())) {
      if (!keepKeys.has(key)) {
        this.decodedBgmBuffers.delete(key);
      }
    }
  }

  dispose(): void {
    this.stopBgmLoop();
    if (this.pendingSceneTimer !== null) {
      clearTimeout(this.pendingSceneTimer);
      this.pendingSceneTimer = null;
    }
    if (this.onlineRetryHandler && typeof window !== 'undefined') {
      window.removeEventListener('online', this.onlineRetryHandler);
      this.onlineRetryHandler = null;
    }
    this.decodedBgmBuffers.clear();
    this.recentBiomeBgmKeys.length = 0;
    this.loadingBgmTracks.clear();
    this.failedBgmAttempts.clear();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterBus = null;
    this.sfxBus = null;
    this.bgmBus = null;
    this.bgmSceneGain = null;
    this.bgmFocusFilter = null;
    this.bgmFocusGain = null;
    this.bgmDuckGain = null;
    this.bgmReverbSendGain = null;
    this.reverbInput = null;
    this.compressor = null;
    this.noiseBuffer = null;
  }

  /** Smoothly applies lowpass + attenuation for pause/modals and title/result ambient modes. */
  private syncBgmFocus(): void {
    const ctx = this.ctx;
    const filter = this.bgmFocusFilter;
    const gain = this.bgmFocusGain;
    if (!ctx || (!filter && !gain)) return;

    let targetFreq = 20000;
    let targetGain = 1;
    if (this.bgmMode === 'title') {
      targetFreq = this.bgmMuffled ? 1050 : 1750;
      targetGain = this.bgmMuffled ? 0.42 : 0.58;
    } else if (this.bgmMode === 'result') {
      targetFreq = this.bgmMuffled ? 950 : 1350;
      targetGain = this.bgmMuffled ? 0.35 : 0.44;
    } else if (this.bgmMuffled) {
      targetFreq = 1100;
      targetGain = 0.55;
    }

    const now = ctx.currentTime;
    try {
      filter?.frequency.setTargetAtTime(targetFreq, now, 0.06);
      gain?.gain.setTargetAtTime(targetGain, now, 0.06);
    } catch {
      // Ignore mocked AudioParam errors in headless environments.
    }
  }

  /** Keeps studio-rendered MP3s crisp (minimal reverb send) while procedural fallback stays warm. */
  private syncBgmReverbSend(isSampled: boolean): void {
    const ctx = this.ctx;
    const send = this.bgmReverbSendGain;
    if (!ctx || !send) return;
    try {
      send.gain.setTargetAtTime(isSampled ? 0.03 : 0.12, ctx.currentTime, 0.05);
    } catch {
      // Ignore mocked AudioParam errors.
    }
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

  private fadeSceneGain(from: number | null, to: number, durationSec: number): void {
    const ctx = this.ctx;
    const gainNode = this.bgmSceneGain;
    if (!ctx || !gainNode) return;
    const now = ctx.currentTime;
    try {
      const param = gainNode.gain as AudioParam & {
        cancelAndHoldAtTime?: (t: number) => AudioParam;
      };
      if (typeof param.cancelAndHoldAtTime === 'function') {
        param.cancelAndHoldAtTime(now);
      } else {
        param.cancelScheduledValues(now);
      }
      if (from !== null) {
        param.setValueAtTime(Math.max(0.0001, from), now);
      }
      const timeConst = Math.max(0.015, durationSec / 3);
      param.setTargetAtTime(Math.max(0.0001, to), now, timeConst);
    } catch {
      // Ignore AudioParam edge cases.
    }
  }

  /** Smoothly ducks BGM briefly without ever snapping gain discontinuously. */
  private duckBgm(duckRatio: number, holdSec: number): void {
    const ctx = this.ctx;
    const duck = this.bgmDuckGain;
    if (!ctx || !duck) return;
    const now = ctx.currentTime;
    try {
      const param = duck.gain as AudioParam & {
        cancelAndHoldAtTime?: (t: number) => AudioParam;
      };
      if (typeof param.cancelAndHoldAtTime === 'function') {
        param.cancelAndHoldAtTime(now);
      } else {
        param.cancelScheduledValues(now);
      }
      // Smooth exponential target transitions avoid single-sample gain step clicks
      param.setTargetAtTime(duckRatio, now, 0.025);
      param.setTargetAtTime(1, now + 0.06 + holdSec, 0.14);
    } catch {
      // Ignore AudioParam edge cases.
    }
  }

  private getDesiredBgmSpec(): BgmTrackSpec | null {
    return getBgmTrackSpec(
      this.bgmMode,
      this.bgmBiome,
      this.bgmMode === 'dungeon' && this.urgencyLevel > 0,
      this.bgmMode === 'dungeon' && this.bossActive,
    );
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

    const spec = this.getDesiredBgmSpec();
    const ctx = this.ctx;
    if (spec && ctx && ctx.state === 'running') {
      // Pre-decode final-10s sprint & Boss encounter tracks eagerly while in dungeon so crossfades are instant
      if (this.bgmMode === 'dungeon') {
        if (spec.key !== 'urgent') {
          this.loadSampledBgm(BGM_TRACKS.urgent);
        }
        if (spec.key !== 'boss') {
          this.loadSampledBgm(BGM_TRACKS.boss);
        }
      }
      const cached = this.decodedBgmBuffers.get(spec.key);
      if (cached) {
        this.stopProceduralTimer();
        if (this.activeSampleKey === spec.key && this.activeSampleSource) {
          return;
        }
        this.startSampledBgm(ctx, spec, cached);
        return;
      }
      this.loadSampledBgm(spec);
    }

    // Instant procedural fallback while the acoustic MP3 fetches/decodes (or offline/headless)
    if (this.bgmTimer || this.activeSampleSource) return;

    this.syncBgmReverbSend(false);
    if (ctx) {
      this.nextNoteTimeSec = ctx.currentTime + 0.03;
    }
    this.bgmTimer = setInterval(() => {
      this.scheduleLookaheadSteps();
    }, LOOKAHEAD_INTERVAL_MS);
  }

  private stopProceduralTimer(): void {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private stopSampledBgm(fadeOutSec: number = 0.14): void {
    const src = this.activeSampleSource;
    const gain = this.activeSampleGain;
    const filter = this.activeSampleFilter;
    this.activeSampleSource = null;
    this.activeSampleGain = null;
    this.activeSampleFilter = null;
    this.activeSampleKey = null;

    if (fadeOutSec <= 0.02) {
      // Hard stop any lingering crossfading tails (e.g. mute/destroy)
      for (const oldSrc of this.fadingSampleSources) {
        try {
          oldSrc.stop();
          oldSrc.disconnect();
        } catch {
          // Ignore
        }
      }
      this.fadingSampleSources.clear();
    }

    if (!src) return;

    const ctx = this.ctx;
    try {
      if (ctx && gain && fadeOutSec > 0.02) {
        const now = ctx.currentTime;
        const param = gain.gain as AudioParam & {
          cancelAndHoldAtTime?: (t: number) => AudioParam;
        };
        if (typeof param.cancelAndHoldAtTime === 'function') {
          param.cancelAndHoldAtTime(now);
        } else {
          param.cancelScheduledValues(now);
        }
        // Smooth cosine equal-power fade-out curve eliminates volume dip during crossfades
        if (fadeOutSec >= 0.4 && typeof param.setValueCurveAtTime === 'function') {
          const steps = 16;
          const curve = new Float32Array(steps);
          const startGain = Math.max(0.001, Math.min(0.44, gain.gain.value || 0.44));
          for (let i = 0; i < steps; i += 1) {
            const frac = i / (steps - 1);
            curve[i] = Math.max(0.0001, startGain * Math.cos(frac * Math.PI * 0.5));
          }
          param.setValueCurveAtTime(curve, now, fadeOutSec);
        } else {
          param.setTargetAtTime(0.0001, now, Math.max(0.02, fadeOutSec / 3.5));
        }

        // Gentle lowpass sweep on outgoing track lets it recede naturally behind the incoming track
        if (filter && fadeOutSec >= 0.4) {
          try {
            filter.frequency.cancelScheduledValues(now);
            filter.frequency.setValueAtTime(Math.max(900, filter.frequency.value || 16000), now);
            filter.frequency.exponentialRampToValueAtTime(850, now + fadeOutSec);
          } catch {
            // Ignore filter curve edge cases
          }
        }

        this.fadingSampleSources.add(src);
        src.onended = () => {
          this.fadingSampleSources.delete(src);
          try {
            src.disconnect();
            filter?.disconnect();
            gain.disconnect();
          } catch {
            // Already disconnected
          }
        };
        src.stop(now + fadeOutSec + 0.06);
      } else {
        src.stop();
        src.disconnect();
        filter?.disconnect();
        gain?.disconnect();
      }
    } catch {
      try {
        src.disconnect();
        filter?.disconnect();
        gain?.disconnect();
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  private stopBgmLoop(): void {
    this.stopProceduralTimer();
    this.stopSampledBgm(0.12);
  }

  /** Plays a warm 0.45s ascending wooden-tick + soft shimmer stinger bridging dungeon BGM into urgent sprint. */
  private playUrgencyTransitionStinger(ctx: AudioContext, startTimeSec: number): void {
    try {
      const notes = [587.33, 698.46, 880.0]; // D5 -> F5 -> A5 warm ascending triplet
      notes.forEach((hz, idx) => {
        const t = startTimeSec + idx * 0.12;
        this.tone(ctx, 'triangle', hz, hz * 1.004, t, 0.18, 0.048, 'bgm', 2600, 0.12);
        this.tone(ctx, 'sine', hz * 2, hz * 2, t, 0.11, 0.018, 'bgm', 3800, 0.08);
      });
      // Soft cymbal/shimmer swell leading right into the 152 BPM downbeat
      if (this.noiseBuffer && this.bgmBus) {
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.setValueAtTime(3400, startTimeSec);
        hp.frequency.exponentialRampToValueAtTime(6200, startTimeSec + 0.42);
        hp.Q.setValueAtTime(1.4, startTimeSec);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.0001, startTimeSec);
        ng.gain.exponentialRampToValueAtTime(0.032, startTimeSec + 0.36);
        ng.gain.exponentialRampToValueAtTime(0.0001, startTimeSec + 0.48);
        noise.connect(hp);
        hp.connect(ng);
        ng.connect(this.bgmBus);
        noise.start(startTimeSec);
        noise.stop(startTimeSec + 0.5);
      }
    } catch {
      // Ignore Web Audio edge cases
    }
  }

  /** Plays a dramatic 0.55s orchestral brass/timpani fifth swell bridging dungeon/urgent BGM into Boss BGM. */
  private playBossTransitionStinger(ctx: AudioContext, startTimeSec: number): void {
    try {
      // Low timpani pulse + ascending D3 -> A3 -> D4 heroic brass fifth
      this.tone(ctx, 'sine', 110, 73.42, startTimeSec, 0.32, 0.085, 'bgm', 320, 0);
      const hornNotes = [146.83, 220.0, 293.66]; // D3 -> A3 -> D4
      hornNotes.forEach((hz, idx) => {
        const t = startTimeSec + idx * 0.14;
        this.tone(ctx, 'sawtooth', hz, hz * 1.003, t, 0.28, 0.032, 'bgm', 1200 + idx * 420, -0.06);
        this.tone(ctx, 'triangle', hz * 2, hz * 2.002, t, 0.22, 0.022, 'bgm', 2200, 0.08);
      });
      // Warm bronze cymbal swell bridging into the 140 BPM Boss downbeat
      if (this.noiseBuffer && this.bgmBus) {
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1800, startTimeSec);
        bp.frequency.exponentialRampToValueAtTime(4800, startTimeSec + 0.48);
        bp.Q.setValueAtTime(1.1, startTimeSec);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.0001, startTimeSec);
        ng.gain.exponentialRampToValueAtTime(0.036, startTimeSec + 0.42);
        ng.gain.exponentialRampToValueAtTime(0.0001, startTimeSec + 0.58);
        noise.connect(bp);
        bp.connect(ng);
        ng.connect(this.bgmBus);
        noise.start(startTimeSec);
        noise.stop(startTimeSec + 0.6);
      }
    } catch {
      // Ignore Web Audio edge cases
    }
  }

  private ensureOnlineRetryListener(): void {
    if (this.onlineRetryHandler || typeof window === 'undefined') return;
    this.onlineRetryHandler = () => {
      this.resetFailedBgmLoads();
    };
    window.addEventListener('online', this.onlineRetryHandler);
  }

  private loadSampledBgm(spec: BgmTrackSpec): void {
    if (this.decodedBgmBuffers.has(spec.key) || this.loadingBgmTracks.has(spec.key)) {
      return;
    }
    const prevFailure = this.failedBgmAttempts.get(spec.key);
    if (
      prevFailure &&
      (prevFailure.count >= SoundManager.MAX_BGM_LOAD_RETRIES ||
        Date.now() < prevFailure.retryAfterMs)
    ) {
      return;
    }
    const ctx = this.ctx;
    if (
      !ctx ||
      typeof fetch !== 'function' ||
      typeof ctx.decodeAudioData !== 'function' ||
      typeof ctx.createBufferSource !== 'function'
    ) {
      return;
    }

    this.ensureOnlineRetryListener();
    this.loadingBgmTracks.add(spec.key);
    void fetch(spec.url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((arrayBuf) => {
        const activeCtx = this.ctx;
        if (!activeCtx || (activeCtx.state as string) === 'closed') {
          return null;
        }
        return activeCtx.decodeAudioData(arrayBuf);
      })
      .then((audioBuf) => {
        this.loadingBgmTracks.delete(spec.key);
        if (!audioBuf) return;
        this.failedBgmAttempts.delete(spec.key);
        this.storeDecodedBgmBuffer(spec.key, audioBuf);
        const currentSpec = this.getDesiredBgmSpec();
        if (
          currentSpec?.key === spec.key &&
          !this.muted &&
          this.bgmEnabled &&
          this.ctx &&
          this.ctx.state === 'running'
        ) {
          this.stopProceduralTimer();
          this.startSampledBgm(this.ctx, spec, audioBuf);
        }
      })
      .catch(() => {
        this.loadingBgmTracks.delete(spec.key);
        const nextCount = (this.failedBgmAttempts.get(spec.key)?.count ?? 0) + 1;
        this.failedBgmAttempts.set(spec.key, {
          count: nextCount,
          retryAfterMs: Date.now() + SoundManager.BGM_RETRY_COOLDOWN_MS,
        });
      });
  }

  /** Snaps a loop boundary timestamp to the nearest zero-crossing within ±2ms to prevent seam clicks. */
  private findNearestZeroCrossing(
    channelData: Float32Array,
    sampleRate: number,
    targetSec: number,
    windowSec: number = 0.002,
  ): number {
    if (channelData.length < 2 || sampleRate <= 0) return targetSec;
    const center = Math.max(
      1,
      Math.min(channelData.length - 1, Math.round(targetSec * sampleRate)),
    );
    const radius = Math.max(1, Math.floor(windowSec * sampleRate));
    const minIdx = Math.max(1, center - radius);
    const maxIdx = Math.min(channelData.length - 1, center + radius);

    let bestIdx = center;
    let bestDist = radius + 1;
    for (let i = minIdx; i <= maxIdx; i += 1) {
      const prev = channelData[i - 1]!;
      const curr = channelData[i]!;
      if ((prev <= 0 && curr >= 0) || (prev >= 0 && curr <= 0)) {
        const dist = Math.abs(i - center);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }
    }
    return bestIdx / sampleRate;
  }

  private startSampledBgm(ctx: AudioContext, spec: BgmTrackSpec, buffer: AudioBuffer): void {
    if (typeof ctx.createBufferSource !== 'function') return;

    const prevKey = this.activeSampleKey;
    const isEnteringBoss = prevKey !== null && prevKey !== 'boss' && spec.key === 'boss';
    const isLeavingBoss = prevKey === 'boss' && spec.key !== 'boss';
    const isEnteringUrgent =
      prevKey !== null && prevKey !== 'urgent' && prevKey !== 'boss' && spec.key === 'urgent';
    const isLeavingUrgent = prevKey === 'urgent' && spec.key !== 'urgent' && spec.key !== 'boss';
    const isSceneCrossfade =
      prevKey !== null &&
      prevKey !== spec.key &&
      !isEnteringBoss &&
      !isLeavingBoss &&
      !isEnteringUrgent &&
      !isLeavingUrgent;
    const isBeatAlignedTransition =
      isEnteringBoss || isLeavingBoss || isEnteringUrgent || isLeavingUrgent;
    const isSmoothCrossfade = isBeatAlignedTransition || isSceneCrossfade;
    const crossfadeSec = isEnteringBoss
      ? 1.15
      : isLeavingBoss
        ? 1.5
        : isEnteringUrgent
          ? 1.2
          : isLeavingUrgent
            ? 1.4
            : isSceneCrossfade
              ? 0.72
              : 0.22;

    // Beat-align Boss & urgent transitions to the outgoing track's next half-beat (capped at <= 0.25s)
    const now = ctx.currentTime;
    let startOffsetDelaySec = 0.01;
    if (isBeatAlignedTransition && this.activeSampleLoopDurSec > 1) {
      const halfBeatSec = this.activeSampleLoopDurSec / 64; // 32 beats per 8-bar loop -> 64 half-beats
      if (halfBeatSec > 0.05 && halfBeatSec <= 0.4) {
        const elapsed = Math.max(0, now - this.activeSampleStartedAtSec);
        const rem = halfBeatSec - (elapsed % halfBeatSec);
        startOffsetDelaySec = Math.min(0.25, Math.max(0.015, rem));
      }
    }

    this.stopSampledBgm(crossfadeSec);

    try {
      const src = ctx.createBufferSource();
      const filter = typeof ctx.createBiquadFilter === 'function' ? ctx.createBiquadFilter() : null;
      const gain = ctx.createGain();
      src.buffer = buffer;

      // Trim MP3 encoder priming silence across all stereo channels & snap to zero-crossings
      let loopStart = 0;
      const excess = buffer.duration - spec.loopDurationSec;
      const hasChannelData =
        buffer.numberOfChannels > 0 && typeof buffer.getChannelData === 'function';
      const ch0 = hasChannelData ? buffer.getChannelData(0) : null;
      const ch1 = hasChannelData && buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
      if (excess > 0.008 && ch0) {
        const maxScan = Math.min(
          ch0.length,
          Math.floor(Math.min(0.048, excess) * buffer.sampleRate),
        );
        for (let i = 0; i < maxScan; i += 1) {
          const peak = ch1 ? Math.max(Math.abs(ch0[i]!), Math.abs(ch1[i]!)) : Math.abs(ch0[i]!);
          if (peak > 0.0008) {
            loopStart = i / buffer.sampleRate;
            break;
          }
        }
      }
      if (ch0 && loopStart > 0) {
        loopStart = this.findNearestZeroCrossing(ch0, buffer.sampleRate, loopStart);
      }
      let loopEnd = Math.min(
        buffer.duration,
        Math.max(loopStart + 1.0, loopStart + spec.loopDurationSec),
      );
      if (ch0 && loopEnd < buffer.duration) {
        loopEnd = Math.min(
          buffer.duration,
          Math.max(loopStart + 1.0, this.findNearestZeroCrossing(ch0, buffer.sampleRate, loopEnd)),
        );
      }

      src.loop = true;
      src.loopStart = loopStart;
      src.loopEnd = loopEnd;
      src.playbackRate.setValueAtTime(1, now);

      const tStart = now + startOffsetDelaySec;
      const targetGain = 0.44;
      gain.gain.setValueAtTime(0.0001, now);
      if (isSmoothCrossfade && typeof gain.gain.setValueCurveAtTime === 'function') {
        // Equal-power sine fade-in mirrors the outgoing track's cosine fade-out
        const steps = 16;
        const curve = new Float32Array(steps);
        for (let i = 0; i < steps; i += 1) {
          const frac = i / (steps - 1);
          curve[i] = Math.max(0.0001, targetGain * Math.sin(frac * Math.PI * 0.5));
        }
        gain.gain.setValueCurveAtTime(curve, tStart, crossfadeSec);
      } else {
        gain.gain.setTargetAtTime(targetGain, tStart, 0.12);
      }

      if (filter) {
        filter.type = 'lowpass';
        if (isSmoothCrossfade) {
          const startCutoffHz = isEnteringBoss
            ? 1400
            : isLeavingBoss
              ? 1600
              : isSceneCrossfade
                ? 2400
                : 1800;
          filter.frequency.setValueAtTime(startCutoffHz, tStart);
          filter.frequency.exponentialRampToValueAtTime(16000, tStart + crossfadeSec * 0.8);
        } else {
          filter.frequency.setValueAtTime(16000, now);
        }
        src.connect(filter);
        filter.connect(gain);
      } else {
        src.connect(gain);
      }
      gain.connect(this.bgmBus ?? ctx.destination);
      src.start(tStart, loopStart);

      if (isEnteringBoss) {
        this.playBossTransitionStinger(ctx, now);
      } else if (isEnteringUrgent) {
        this.playUrgencyTransitionStinger(ctx, now);
      }

      this.activeSampleKey = spec.key;
      this.activeSampleSource = src;
      this.activeSampleGain = gain;
      this.activeSampleFilter = filter;
      this.activeSampleStartedAtSec = tStart;
      this.activeSampleLoopDurSec = spec.loopDurationSec;
      this.syncBgmReverbSend(true);
    } catch {
      this.activeSampleKey = null;
      this.activeSampleSource = null;
      this.activeSampleGain = null;
      this.activeSampleFilter = null;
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

    // Automatically hand off from procedural fallback to studio acoustic BGM once running & decoded
    const spec = this.getDesiredBgmSpec();
    if (spec && !this.activeSampleSource) {
      const cached = this.decodedBgmBuffers.get(spec.key);
      if (cached) {
        this.stopProceduralTimer();
        this.startSampledBgm(ctx, spec, cached);
        return;
      }
      this.loadSampledBgm(spec);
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

  private scheduleBgmStep(ctx: AudioContext, step: number, time: number): number {
    try {
      if (this.bgmMode === 'kitchen' || this.bgmMode === 'title' || this.bgmMode === 'result') {
        const stepSec = 0.285;
        const noteHz = KITCHEN_MELODY_HZ[step % KITCHEN_MELODY_HZ.length]!;
        if (noteHz > 0) {
          // Warm acoustic marimba/kalimba voice (fundamental + fast-decaying harmonic mallet)
          this.tone(ctx, 'sine', noteHz, noteHz * 0.997, time, 0.27, 0.028, 'bgm', 2000, 0.08);
          this.tone(
            ctx,
            'triangle',
            noteHz * 2,
            noteHz * 1.99,
            time,
            0.085,
            0.008,
            'bgm',
            2400,
            0.08,
          );
          this.tone(ctx, 'sine', noteHz * 3, noteHz * 2.98, time, 0.04, 0.0035, 'bgm', 2600, 0.1);
        }
        if (step % 2 === 0) {
          const bassHz = KITCHEN_BASS_HZ[(step / 2) % KITCHEN_BASS_HZ.length]!;
          this.tone(ctx, 'triangle', bassHz, bassHz * 0.995, time, 0.44, 0.026, 'bgm', 580, -0.08);
        }
        // Soft warm chord pad every 8 steps (1 bar)
        if (step % 8 === 0) {
          const chord = KITCHEN_CHORDS_HZ[(step / 8) % KITCHEN_CHORDS_HZ.length]!;
          for (let c = 0; c < chord.length; c += 1) {
            const hz = chord[c]!;
            this.tone(ctx, 'sine', hz, hz, time, 1.85, 0.011, 'bgm', 920, (c - 1) * 0.22);
          }
        }
        // Gentle warm wooden pulse on offbeats
        if (step % 4 === 2) {
          this.tone(ctx, 'sine', 740, 520, time, 0.036, 0.008, 'bgm', 1200, 0.14);
        }
        // Cozy simmering cauldron ambience: gentle organic soup bubble droplets
        if (step % 5 === 1 || (step % 7 === 3 && Math.random() < 0.6)) {
          const bFreq = 260 + Math.random() * 140;
          this.tone(
            ctx,
            'sine',
            bFreq,
            bFreq * 1.55,
            time + 0.04 + Math.random() * 0.08,
            0.055,
            0.0075,
            'bgm',
            1100,
            -0.25 + Math.random() * 0.2,
          );
        }
        return stepSec;
      }

      if (this.bgmMode === 'dungeon' && this.bossActive) {
        // Dedicated 140 BPM D-minor heroic Boss procedural fallback (prioritized over urgency)
        const stepSec = 60 / 140 / 2; // 8th-note grid at 140 BPM
        const rootHz = 293.66; // D4
        const bossLead: readonly (number | null)[] = [
          12,
          7,
          12,
          null,
          15,
          14,
          12,
          null,
          10,
          null,
          12,
          15,
          14,
          null,
          12,
          null,
          17,
          15,
          14,
          12,
          15,
          null,
          17,
          19,
          17,
          15,
          14,
          12,
          14,
          11,
          14,
          16,
        ];
        const bossBass: readonly number[] = [
          -12, -12, -16, -16, -19, -19, -17, -17, -12, -12, -9, -9, -19, -19, -17, -17,
        ];
        const leadSemi = bossLead[step % bossLead.length];
        if (leadSemi !== null && leadSemi !== undefined) {
          const leadHz = semitoneHz(rootHz, leadSemi);
          this.tone(
            ctx,
            'sawtooth',
            leadHz,
            leadHz * 0.998,
            time,
            stepSec * 0.85,
            0.024,
            'bgm',
            1900,
            0.06,
          );
          this.tone(
            ctx,
            'triangle',
            leadHz * 0.5,
            leadHz * 0.5,
            time,
            stepSec * 0.9,
            0.018,
            'bgm',
            1100,
            -0.06,
          );
        }
        const bassSemi = bossBass[Math.floor(step / 2) % bossBass.length]!;
        const bassHz = semitoneHz(rootHz, bassSemi + (step % 2 === 1 ? 12 : 0));
        this.tone(
          ctx,
          'triangle',
          bassHz,
          bassHz * 0.99,
          time,
          stepSec * 0.85,
          0.036,
          'bgm',
          640,
          -0.05,
        );
        const beatInBar = step % 8;
        if (beatInBar === 0 || beatInBar === 3 || beatInBar === 4) {
          this.tone(ctx, 'sine', 124, 46, time, 0.13, 0.062, 'bgm', 280, 0);
        }
        if (beatInBar === 2 || beatInBar === 6) {
          this.noiseBurst(ctx, time, 0.058, 0.022, 'bandpass', 1950, 1100, 1.1, -0.08, 'bgm');
          this.tone(ctx, 'triangle', 225, 120, time, 0.048, 0.018, 'bgm', 920, -0.08);
        }
        this.noiseBurst(
          ctx,
          time,
          0.024,
          beatInBar % 2 === 0 ? 0.013 : 0.008,
          'bandpass',
          4200,
          3400,
          1.0,
          0.12,
          'bgm',
        );
        return stepSec;
      }

      if (this.bgmMode === 'dungeon') {
        const profile = BIOME_MUSIC_PROFILES[this.bgmBiome] ?? BIOME_MUSIC_PROFILES.fungal_foyer;
        // Urgency speeds up tempo up to +14% and brightens the mix
        const tempoMult = 1 - this.urgencyLevel * 0.14;
        const baseStep = profile.baseStepSec * tempoMult;
        const swingOffset =
          step % 2 === 0
            ? baseStep * (1 + profile.swingFactor)
            : baseStep * (1 - profile.swingFactor);

        const filterBoost = 1 + this.urgencyLevel * 0.35;

        // 1) Acoustic harmonic lead melody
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
            0.025,
            'bgm',
            profile.leadFilterHz * filterBoost,
            0.08,
          );
          // Subtle fast-decaying harmonic overtone gives mallet/glockenspiel shimmer
          this.tone(
            ctx,
            'sine',
            leadHz * 2,
            leadHz * 1.995,
            time,
            baseStep * 0.32,
            0.0065,
            'bgm',
            2600,
            0.12,
          );
        }

        // 2) Bassline on even steps
        if (step % 2 === 0) {
          const bassSemi = profile.bassOffsets[(step / 2) % profile.bassOffsets.length]!;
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
              1200 * filterBoost,
              (c - 1) * 0.2,
            );
          }
        }

        // 4) Procedural drum groove (soft punchy kick + warm snare/rim + smooth hi-hat)
        const beatInBar = step % 8;
        if (beatInBar === 0 || beatInBar === 4) {
          this.tone(ctx, 'sine', 118, 42, time, 0.11, 0.05, 'bgm', 260, 0);
        }
        if (beatInBar === 2 || beatInBar === 6) {
          this.noiseBurst(ctx, time, 0.052, 0.018, 'bandpass', 1800, 1050, 1.1, -0.1, 'bgm');
          this.tone(ctx, 'triangle', 210, 115, time, 0.045, 0.016, 'bgm', 850, -0.1);
        }
        // Soft bandpass hi-hat (adds double-time urgency pulse in last 5 seconds)
        if (beatInBar % 2 === 1 || this.urgencyLevel > 0.25) {
          const hatGain = beatInBar % 2 === 1 ? 0.011 : 0.007 + this.urgencyLevel * 0.008;
          this.noiseBurst(ctx, time, 0.026, hatGain, 'bandpass', 3800, 3200, 1.0, 0.12, 'bgm');
        }

        // 5) Biome environmental ambience accents (water drips / jungle warbles / candy chimes / embers / ice bells)
        if (step % 11 === 5) {
          const ambPan = (Math.random() - 0.5) * 1.2;
          if (this.bgmBiome === 'seafood_sewers') {
            const dHz = 920 + Math.random() * 260;
            this.tone(ctx, 'sine', dHz, dHz * 1.48, time + 0.05, 0.07, 0.0085, 'bgm', 2200, ambPan);
          } else if (this.bgmBiome === 'juicy_jungle') {
            const jHz = 1180 + Math.random() * 320;
            this.tone(ctx, 'sine', jHz, jHz * 0.84, time + 0.04, 0.09, 0.007, 'bgm', 2100, ambPan);
          } else if (this.bgmBiome === 'candy_caverns') {
            const cHz = 1568 + (step % 3) * 196;
            this.tone(
              ctx,
              'sine',
              cHz,
              cHz * 1.005,
              time + 0.04,
              0.18,
              0.0065,
              'bgm',
              2800,
              ambPan,
            );
          } else if (this.bgmBiome === 'sizzling_volcano') {
            this.noiseBurst(
              ctx,
              time + 0.04,
              0.055,
              0.009,
              'bandpass',
              2400,
              1400,
              1.4,
              ambPan,
              'bgm',
            );
            const vHz = 195 + Math.random() * 45;
            this.tone(
              ctx,
              'triangle',
              vHz,
              vHz * 0.72,
              time + 0.04,
              0.14,
              0.008,
              'bgm',
              750,
              ambPan,
            );
          } else if (this.bgmBiome === 'frostbite_freezer') {
            const iHz = 1480 + (step % 4) * 220;
            this.tone(ctx, 'sine', iHz, iHz * 1.01, time + 0.04, 0.24, 0.007, 'bgm', 3400, ambPan);
          } else if (this.bgmBiome === 'amber_honey_cellar') {
            const hHz = 440 + (step % 3) * 110;
            this.tone(
              ctx,
              'triangle',
              hHz,
              hHz * 0.96,
              time + 0.05,
              0.22,
              0.0065,
              'bgm',
              1500,
              ambPan,
            );
          } else if (this.bgmBiome === 'starlight_royal_kitchen') {
            const sHz = 1318.5 + (step % 4) * 263.7;
            this.tone(ctx, 'sine', sHz, sHz * 1.006, time + 0.04, 0.3, 0.0075, 'bgm', 3800, ambPan);
          } else {
            const fHz = 587.33;
            this.tone(ctx, 'sine', fHz, fHz * 0.99, time + 0.05, 0.24, 0.006, 'bgm', 1400, ambPan);
          }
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
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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
    const bgmFocusFilter =
      typeof ctx.createBiquadFilter === 'function' ? ctx.createBiquadFilter() : null;
    const bgmFocusGain = ctx.createGain();
    const bgmDuck = ctx.createGain();

    master.gain.value = this.muted ? 0 : this.masterVolume;
    sfx.gain.value = this.sfxVolume;
    bgm.gain.value = this.bgmEnabled ? this.bgmVolume : 0;
    bgmScene.gain.value = 1;
    if (bgmFocusFilter) {
      bgmFocusFilter.type = 'lowpass';
      bgmFocusFilter.frequency.value = 20000;
    }
    bgmFocusGain.gain.value = 1;
    bgmDuck.gain.value = 1;

    // Master limiter / DynamicsCompressor prevents clipping during chaotic multi-hits
    if (typeof ctx.createDynamicsCompressor === 'function') {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 12;
      comp.ratio.value = 8;
      comp.attack.value = 0.004;
      comp.release.value = 0.16;
      master.connect(comp);
      comp.connect(ctx.destination);
      this.compressor = comp;
    } else {
      master.connect(ctx.destination);
    }

    sfx.connect(master);
    bgm.connect(bgmScene);
    if (bgmFocusFilter) {
      bgmScene.connect(bgmFocusFilter);
      bgmFocusFilter.connect(bgmFocusGain);
    } else {
      bgmScene.connect(bgmFocusGain);
    }
    bgmFocusGain.connect(bgmDuck);
    bgmDuck.connect(master);

    // Subtle warm procedural room reverb send (connected post-bgmDuck so BGM volume/fades always govern reverb)
    if (typeof ctx.createConvolver === 'function' && typeof ctx.createBuffer === 'function') {
      try {
        const reverbIn = ctx.createGain();
        reverbIn.gain.value = 0.16;
        const reverbHighpass =
          typeof ctx.createBiquadFilter === 'function' ? ctx.createBiquadFilter() : null;
        const convolver = ctx.createConvolver();
        convolver.buffer = this.createRoomImpulse(ctx, 0.42, 3.0);
        const reverbFilter =
          typeof ctx.createBiquadFilter === 'function' ? ctx.createBiquadFilter() : null;

        // 250Hz highpass before convolver prevents low-end bass/kick muddiness
        if (reverbHighpass) {
          reverbHighpass.type = 'highpass';
          reverbHighpass.frequency.value = 250;
          reverbIn.connect(reverbHighpass);
          reverbHighpass.connect(convolver);
        } else {
          reverbIn.connect(convolver);
        }

        if (reverbFilter) {
          reverbFilter.type = 'lowpass';
          reverbFilter.frequency.value = 2100;
          convolver.connect(reverbFilter);
          reverbFilter.connect(master);
        } else {
          convolver.connect(master);
        }
        // Dynamic BGM room ambiance send (0.03 for crisp studio MP3s, 0.12 for procedural fallback)
        const bgmReverbSend = ctx.createGain();
        bgmReverbSend.gain.value = 0.03;
        bgmDuck.connect(bgmReverbSend);
        bgmReverbSend.connect(reverbIn);
        this.bgmReverbSendGain = bgmReverbSend;
        this.reverbInput = reverbIn;
      } catch {
        this.bgmReverbSendGain = null;
        this.reverbInput = null;
      }
    }

    // Reusable 1-second warm pink-smoothed noise buffer (eliminates harsh raw white static)
    if (typeof ctx.createBuffer === 'function') {
      try {
        const len = Math.max(1, Math.floor(ctx.sampleRate * 1.0));
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        for (let i = 0; i < len; i += 1) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99765 * b0 + white * 0.099046;
          b1 = 0.963 * b1 + white * 0.2965164;
          b2 = 0.57 * b2 + white * 1.0526913;
          data[i] = Math.max(-0.95, Math.min(0.95, (b0 + b1 + b2 + white * 0.1848) * 0.22));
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
    this.bgmFocusFilter = bgmFocusFilter;
    this.bgmFocusGain = bgmFocusGain;
    this.bgmDuckGain = bgmDuck;
    this.syncBgmFocus();
  }

  private createRoomImpulse(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const sampleRate = ctx.sampleRate || 44100;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const fadeInSamples = Math.max(1, Math.floor(sampleRate * 0.015));
    const impulse = ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch += 1) {
      const channelData = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i += 1) {
        const attack = i < fadeInSamples ? i / fadeInSamples : 1;
        const env = attack * (1 - i / length) ** decay;
        const raw = (Math.random() * 2 - 1) * env;
        // 1-pole lowpass smoothing removes gritty impulse crackle
        lp = lp * 0.65 + raw * 0.35;
        channelData[i] = lp;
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
  ): AudioNode[] {
    const createdNodes: AudioNode[] = [];
    const targetBus =
      channel === 'bgm' ? (this.bgmBus ?? ctx.destination) : (this.sfxBus ?? ctx.destination);

    let lastNode: AudioNode = sourceOutput;
    if (Math.abs(pan) > 0.01 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      sourceOutput.connect(panner);
      lastNode = panner;
      createdNodes.push(panner);
    }

    lastNode.connect(targetBus);

    // Only route per-note reverb send for SFX (BGM has dedicated post-fader reverb bus)
    if (channel === 'sfx' && reverbSendAmount > 0 && this.reverbInput) {
      const sendGain = ctx.createGain();
      sendGain.gain.value = Math.min(0.25, reverbSendAmount) * this.sfxVolume;
      lastNode.connect(sendGain);
      sendGain.connect(this.reverbInput);
      createdNodes.push(sendGain);
    }
    return createdNodes;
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

    // Guarantee start is slightly ahead of current render quantum so attack ramp never truncates/clicks
    const t0 = Math.max(startTime, ctx.currentTime + 0.006);
    const dur = Math.max(0.024, durationSec);
    const tEnd = t0 + dur;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const nodesToCleanup: AudioNode[] = [osc, gain];

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), tEnd);

    const attackSec = Math.max(0.008, Math.min(0.018, dur * 0.25));
    const releaseTailStart = Math.max(t0 + attackSec + 0.002, tEnd - 0.008);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peakGain, t0 + attackSec);
    gain.gain.exponentialRampToValueAtTime(0.0002, releaseTailStart);
    gain.gain.linearRampToValueAtTime(0, tEnd);

    if (lowpassHz && typeof ctx.createBiquadFilter === 'function') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(lowpassHz, t0);
      filter.Q.setValueAtTime(0.7, t0);
      osc.connect(filter);
      filter.connect(gain);
      nodesToCleanup.push(filter);
    } else {
      osc.connect(gain);
    }

    nodesToCleanup.push(...this.routeToChannel(ctx, gain, channel, pan, reverbSend));
    osc.onended = () => {
      for (const n of nodesToCleanup) {
        try {
          n.disconnect();
        } catch {
          // Already disconnected
        }
      }
    };
    osc.start(t0);
    osc.stop(tEnd + 0.015);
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
    if (!this.noiseBuffer || peakGain <= 0.0002 || typeof ctx.createBufferSource !== 'function') {
      return;
    }

    const t0 = Math.max(startTime, ctx.currentTime + 0.006);
    const dur = Math.max(0.02, durationSec);
    const tEnd = t0 + dur;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const gain = ctx.createGain();
    const nodesToCleanup: AudioNode[] = [src, gain];
    const attackSec = Math.max(0.006, Math.min(0.014, dur * 0.25));
    const releaseTailStart = Math.max(t0 + attackSec + 0.002, tEnd - 0.006);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peakGain, t0 + attackSec);
    gain.gain.exponentialRampToValueAtTime(0.0002, releaseTailStart);
    gain.gain.linearRampToValueAtTime(0, tEnd);

    if (typeof ctx.createBiquadFilter === 'function') {
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(Math.max(40, startHz), t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, endHz), tEnd);
      filter.Q.setValueAtTime(q, t0);
      src.connect(filter);
      filter.connect(gain);
      nodesToCleanup.push(filter);
    } else {
      src.connect(gain);
    }

    nodesToCleanup.push(...this.routeToChannel(ctx, gain, channel, pan, 0));
    src.onended = () => {
      for (const n of nodesToCleanup) {
        try {
          n.disconnect();
        } catch {
          // Already disconnected
        }
      }
    };
    const offset = Math.random() * Math.max(0.05, 0.9 - dur);
    src.start(t0, offset, dur + 0.02);
  }
}
