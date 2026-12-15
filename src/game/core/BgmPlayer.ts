import {
  BGM_TRACKS,
  type BgmTrackSpec,
  type BiomeId,
  DEFAULT_BGM_TRACK_BEATS,
  getBgmTrackSpec,
} from '@/data';

export type BgmSceneMode = 'none' | 'title' | 'kitchen' | 'dungeon' | 'result';

export type DungeonRoomAcoustics =
  | 'hub'
  | 'sanctuary'
  | 'sanctuary_cleared'
  | 'treasure'
  | 'curio'
  | 'lair';

export interface RoomAcousticsProfile {
  readonly lowpassHz: number;
  readonly highpassHz: number;
  readonly reverbSend: number;
  readonly roomGain: number;
  readonly ambientBed: 'none' | 'sanctuary_warm' | 'sanctuary_light';
}

export const ROOM_ACOUSTICS_TIME_CONST_SEC = 0.18;

export const ROOM_ACOUSTICS_PROFILES: Readonly<Record<DungeonRoomAcoustics, RoomAcousticsProfile>> =
  {
    hub: {
      lowpassHz: 20000,
      highpassHz: 20,
      reverbSend: 0.03,
      roomGain: 1.0,
      ambientBed: 'none',
    },
    sanctuary: {
      lowpassHz: 20000,
      highpassHz: 20,
      reverbSend: 0.03,
      roomGain: 1.0,
      ambientBed: 'none',
    },
    sanctuary_cleared: {
      lowpassHz: 20000,
      highpassHz: 20,
      reverbSend: 0.03,
      roomGain: 1.0,
      ambientBed: 'none',
    },
    treasure: {
      lowpassHz: 14000,
      highpassHz: 135,
      reverbSend: 0.14,
      roomGain: 0.98,
      ambientBed: 'none',
    },
    curio: {
      lowpassHz: 14000,
      highpassHz: 135,
      reverbSend: 0.14,
      roomGain: 0.98,
      ambientBed: 'none',
    },
    lair: {
      lowpassHz: 20000,
      highpassHz: 20,
      reverbSend: 0.015,
      roomGain: 1.05,
      ambientBed: 'none',
    },
  };

export const MENU_BGM_FOCUS_PROFILE = {
  lowpassHz: 20000,
  highpassHz: 20,
  gain: 0.55,
  titleLowpassHz: 1750,
  titleGain: 0.42,
  resultLowpassHz: 1350,
  resultGain: 0.35,
  timeConstSec: 0.08,
} as const;

export const KITCHEN_BREATHING_CONFIG = {
  enabled: false,
  shortLoopCyclesBeforePause: 2,
  longLoopThresholdSec: 45,
  longLoopCyclesBeforePause: 1,
  dipTargetGain: 0.06,
  fadeOutSec: 1.6,
  holdSec: 3.5,
  fadeInSec: 1.5,
  ambientTickMs: 420,
} as const;

export const SANCTUARY_AMBIENT_TICK_MS = {
  warm: 680,
  light: 980,
} as const;

/** Computes half-beat duration for beat-aligned crossfades, decoupled from 32-beat loops. */
export function computeBgmHalfBeatSec(
  loopDurationSec: number,
  beats: number = DEFAULT_BGM_TRACK_BEATS,
): number {
  const safeBeats = Number.isFinite(beats) && beats > 0 ? beats : DEFAULT_BGM_TRACK_BEATS;
  return loopDurationSec / (safeBeats * 2);
}

/** Computes a bar-aligned starting offset within [loopStart, loopEnd) for tracks with alternate entryBeats. */
export function computeBgmEntryOffsetSec(
  spec: BgmTrackSpec,
  loopStart: number,
  loopEnd: number,
  cursor: number,
): number {
  const entries = spec.entryBeats;
  if (!entries || entries.length === 0) return loopStart;
  const totalBeats =
    spec.beats && Number.isFinite(spec.beats) && spec.beats > 0
      ? spec.beats
      : DEFAULT_BGM_TRACK_BEATS;
  const idx = ((cursor % entries.length) + entries.length) % entries.length;
  const beatOffset = entries[idx] ?? 0;
  if (beatOffset <= 0 || beatOffset >= totalBeats) return loopStart;
  const span = Math.max(0, loopEnd - loopStart);
  if (span <= 0.2) return loopStart;
  return Math.min(loopEnd - 0.1, loopStart + (beatOffset / totalBeats) * span);
}

export interface BgmInputNodes {
  readonly bgmBus: GainNode | null;
  readonly bgmBreathGain?: GainNode | null;
  readonly bgmSceneGain: GainNode | null;
  readonly bgmRoomHighpass?: BiquadFilterNode | null;
  readonly bgmFocusFilter: BiquadFilterNode | null;
  readonly bgmFocusGain: GainNode | null;
  readonly bgmDuckGain: GainNode | null;
  readonly bgmReverbSendGain: GainNode | null;
}

export interface BgmPlayerHost {
  getContext(): AudioContext | null;
  getBgmInputNodes(): BgmInputNodes;
  getNoiseBuffer(): AudioBuffer | null;
  playTone(
    ctx: AudioContext,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    startTime: number,
    durationSec: number,
    peakGain: number,
    channel?: 'sfx' | 'bgm',
    lowpassHz?: number,
    pan?: number,
    reverbSend?: number,
  ): void;
  playNoiseBurst(
    ctx: AudioContext,
    startTime: number,
    durationSec: number,
    peakGain: number,
    filterType: BiquadFilterType,
    startHz: number,
    endHz: number,
    q: number,
    pan?: number,
    channel?: 'sfx' | 'bgm',
  ): void;
  isPlaybackEnabled(): boolean;
  isAudible(): boolean;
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

/**
 * Manages BGM playback, decoded PCM LRU caching, beat-aligned equal-power crossfades,
 * focus/muffle filtering, transition stingers, and procedural BGM fallback.
 */
export class BgmPlayer {
  static readonly MAX_RESIDENT_BIOME_BGMS = 2;
  static readonly MAX_RESIDENT_BIOME_DURATION_SEC = 90;
  static readonly MAX_RESIDENT_TOTAL_DURATION_SEC = 185;
  static readonly MAX_BGM_LOAD_RETRIES = 3;
  static readonly BGM_RETRY_COOLDOWN_MS = 20_000;
  static readonly BGM_FETCH_TIMEOUT_MS = 12_000;

  private readonly host: BgmPlayerHost;

  private bgmMode: BgmSceneMode = 'none';
  private bgmBiome: BiomeId = 'fungal_foyer';
  private roomAcoustics: DungeonRoomAcoustics = 'hub';
  private pendingSceneTimer: ReturnType<typeof setTimeout> | null = null;
  private bgmTimer: ReturnType<typeof setInterval> | null = null;
  private bgmStep = 0;
  private nextNoteTimeSec = 0;
  private urgencyLevel = 0;
  private bossActive = false;
  private bossBgmPreloadedForRun = false;
  private bgmMuffled = false;
  private decodedBgmBuffers = new Map<string, AudioBuffer>();
  private readonly recentBiomeBgmKeys: string[] = [];
  private loadingBgmTracks = new Set<string>();
  private failedBgmAttempts = new Map<string, { count: number; retryAfterMs: number }>();
  private onlineRetryHandler: (() => void) | null = null;
  private activeSampleKey: string | null = null;
  private activeSampleSource: AudioBufferSourceNode | null = null;
  private activeSampleGain: GainNode | null = null;
  private activeSampleFilter: BiquadFilterNode | null = null;
  private activeSampleStartedAtSec = 0;
  private activeSampleLoopDurSec = 16;
  private activeSampleBeats = DEFAULT_BGM_TRACK_BEATS;
  private readonly trackEntryCursor = new Map<string, number>();
  private readonly fadingSampleSources = new Set<AudioBufferSourceNode>();
  private kitchenBreathTimer: ReturnType<typeof setTimeout> | null = null;
  private kitchenAmbientTimer: ReturnType<typeof setInterval> | null = null;
  private kitchenBreathingActive = false;
  private sanctuaryAmbientTimer: ReturnType<typeof setInterval> | null = null;
  private sanctuaryAmbientMode: 'none' | 'sanctuary_warm' | 'sanctuary_light' = 'none';

  constructor(host: BgmPlayerHost) {
    this.host = host;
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
      this.syncLoop();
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
    this.syncFocus();
    this.syncBgmReverbSend(this.activeSampleSource !== null);
    this.syncSanctuaryAmbientBed();
    if (this.bgmMode === 'dungeon') {
      this.syncLoop();
    }
  }

  isBossActive(): boolean {
    return this.bossActive;
  }

  /**
   * Sets the active dungeon side-room acoustic profile (lowpass, highpass, reverb send, room gain, and sanctuary simmer).
   * Composes cleanly with `bgmMuffled` (pause/modal takes precedence) and `bossActive` (overrides back to crisp `'hub'`).
   */
  setRoomAcoustics(profile: DungeonRoomAcoustics): void {
    if (this.roomAcoustics === profile) return;
    this.roomAcoustics = profile;
    this.syncFocus();
    this.syncBgmReverbSend(this.activeSampleSource !== null);
    this.syncSanctuaryAmbientBed();
  }

  getRoomAcoustics(): DungeonRoomAcoustics {
    return this.roomAcoustics;
  }

  /** Returns the effective acoustic profile after applying scene and Boss overrides. */
  getEffectiveRoomAcoustics(): DungeonRoomAcoustics {
    if (this.bgmMode !== 'dungeon' || this.bossActive) {
      return 'hub';
    }
    return this.roomAcoustics;
  }

  isKitchenBreathingActive(): boolean {
    return this.kitchenBreathingActive;
  }

  /**
   * Softly muffles BGM with a warm lowpass filter + gentle attenuation during pause or modal overlays.
   */
  setBgmMuffled(muffled: boolean): void {
    const next = Boolean(muffled);
    if (this.bgmMuffled === next) return;
    this.bgmMuffled = next;
    this.syncFocus();
    this.syncBgmReverbSend(this.activeSampleSource !== null);
    this.syncKitchenBreathing();
    this.syncSanctuaryAmbientBed();
  }

  isBgmMuffled(): boolean {
    return this.bgmMuffled;
  }

  /**
   * Pre-fetches and decodes a biome's BGM in the background (e.g. while in Kitchen or selecting on Stage Map)
   * so entering the dungeon starts the acoustic MP3 immediately without procedural fallback flash.
   */
  preloadBiomeBgm(biomeId: BiomeId): void {
    if (!this.host.isPlaybackEnabled()) return;
    const spec = getBgmTrackSpec('dungeon', biomeId, false, false);
    if (!spec) return;
    this.touchBgmTrackLru(spec.key);
    const ctx = this.host.getContext();
    if (ctx && ctx.state === 'running') {
      this.loadSampledBgm(spec);
    }
  }

  /**
   * Pre-fetches and decodes the Boss BGM on demand when entering Layer 4,
   * avoiding ~24MB PCM residency during Kitchen and Dungeon Layers 1–3.
   */
  preloadBossBgm(): void {
    this.bossBgmPreloadedForRun = true;
    if (!this.host.isPlaybackEnabled()) return;
    const ctx = this.host.getContext();
    if (ctx && ctx.state === 'running') {
      this.loadSampledBgm(BGM_TRACKS.boss);
    }
  }

  /** Clears transient BGM fetch/decode failure records so tracks can retry immediately (e.g. on network recovery). */
  resetFailedBgmLoads(): void {
    if (this.failedBgmAttempts.size === 0) return;
    this.failedBgmAttempts.clear();
    if (this.host.isPlaybackEnabled() && this.bgmMode !== 'none' && !this.activeSampleSource) {
      this.syncLoop();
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
      this.bossBgmPreloadedForRun = false;
      this.roomAcoustics = 'hub';
      this.evictNonResidentBgmBuffers();
    } else {
      const biomeSpec = getBgmTrackSpec('dungeon', biomeId, false);
      if (biomeSpec) {
        this.touchBgmTrackLru(biomeSpec.key);
      } else {
        this.evictNonResidentBgmBuffers();
      }
    }

    // Update focus filter/gain profile immediately (e.g. Title -> Kitchen opens lowpass smoothly)
    this.syncFocus();
    this.syncBgmReverbSend(this.activeSampleSource !== null);
    this.syncKitchenBreathing();
    this.syncSanctuaryAmbientBed();

    const ctx = this.host.getContext();
    const { bgmSceneGain: sceneGain } = this.host.getBgmInputNodes();

    if (!ctx || !sceneGain || !hadActiveMusic) {
      this.bgmStep = 0;
      this.stopLoop();
      if (mode !== 'none') {
        this.fadeSceneGain(0.0001, 1, 0.42);
        this.syncLoop();
        this.syncKitchenBreathing();
        this.syncSanctuaryAmbientBed();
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
            this.stopLoop();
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
      this.syncLoop();
      return;
    }

    // Kick off on-demand decode during the 220ms fade-out so cached MP3s finish decoding before fade-in begins
    if (nextSpec && ctx.state === 'running' && this.host.isPlaybackEnabled()) {
      this.loadSampledBgm(nextSpec);
    }

    // Fallback fade-out -> fade-in for procedural tracks or uncached MP3s
    const fadeOutSec = 0.22;
    this.fadeSceneGain(null, 0.0001, fadeOutSec);
    this.pendingSceneTimer = setTimeout(() => {
      this.pendingSceneTimer = null;
      this.bgmStep = 0;
      this.stopLoop();
      if (this.bgmMode !== 'none' && this.host.isPlaybackEnabled()) {
        this.fadeSceneGain(null, 1, 0.45);
        this.syncLoop();
      }
    }, fadeOutSec * 1000);
  }

  getSceneMusicMode(): BgmSceneMode {
    return this.bgmMode;
  }

  getDiagnostics(): {
    bgmMode: BgmSceneMode;
    bgmBiome: BiomeId;
    urgencyLevel: number;
    bossActive: boolean;
    activeBgmSource: 'none' | 'sampled' | 'procedural';
  } {
    return {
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

  /** Returns number of resident decoded PCM BGM AudioBuffers. */
  getDecodedBgmCount(): number {
    return this.decodedBgmBuffers.size;
  }

  /** Returns total decoded PCM duration in seconds currently resident in memory (for telemetry/tests). */
  getDecodedBgmTotalDurationSec(): number {
    let total = 0;
    for (const buf of this.decodedBgmBuffers.values()) {
      if (buf && Number.isFinite(buf.duration)) {
        total += Math.max(0, buf.duration);
      }
    }
    return total;
  }

  /**
   * Stores a decoded BGM AudioBuffer and enforces the PCM memory LRU bound:
   * permanently retains `kitchen`, `urgent`, and `boss`, plus at most `MAX_RESIDENT_BIOME_BGMS` (2) recent biomes
   * within `MAX_RESIDENT_BIOME_DURATION_SEC` (90s) total biome duration.
   */
  storeDecodedBgmBuffer(key: string, buffer: AudioBuffer): void {
    this.decodedBgmBuffers.set(key, buffer);
    this.touchBgmTrackLru(key);
  }

  hasActiveBgm(): boolean {
    return this.bgmTimer !== null || this.activeSampleSource !== null;
  }

  onContextSuspended(): void {
    this.stopKitchenBreathing(true);
    this.stopSanctuaryAmbientBed();
  }

  onContextResumed(ctxCurrentTime: number): void {
    this.nextNoteTimeSec = ctxCurrentTime + 0.04;
    if (this.host.isPlaybackEnabled() && this.bgmMode !== 'none' && !this.hasActiveBgm()) {
      this.syncLoop();
    }
    this.syncKitchenBreathing();
    this.syncSanctuaryAmbientBed();
  }

  ensureRunningOnInteraction(): void {
    if (this.host.isPlaybackEnabled() && this.bgmMode !== 'none' && !this.hasActiveBgm()) {
      this.fadeSceneGain(null, 1, 0.4);
      this.syncLoop();
    }
  }

  onContextReset(): void {
    this.stopLoop();
    this.decodedBgmBuffers.clear();
    this.recentBiomeBgmKeys.length = 0;
    this.loadingBgmTracks.clear();
  }

  dispose(): void {
    this.stopLoop();
    this.stopKitchenBreathing(false);
    this.stopSanctuaryAmbientBed();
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
    this.trackEntryCursor.clear();
  }

  /** Smoothly applies lowpass, highpass, and gain for pause/modals, title/result modes, and dungeon room acoustics. */
  syncFocus(): void {
    const ctx = this.host.getContext();
    const {
      bgmFocusFilter: filter,
      bgmRoomHighpass: highpass,
      bgmFocusGain: gain,
    } = this.host.getBgmInputNodes();
    if (!ctx || (!filter && !highpass && !gain)) return;

    let targetFreq = ROOM_ACOUSTICS_PROFILES.hub.lowpassHz;
    let targetHighpass = ROOM_ACOUSTICS_PROFILES.hub.highpassHz;
    let targetGain = ROOM_ACOUSTICS_PROFILES.hub.roomGain;
    let timeConst = 0.06;

    if (this.bgmMode === 'title') {
      targetFreq = this.bgmMuffled ? MENU_BGM_FOCUS_PROFILE.titleLowpassHz : 1750;
      targetGain = this.bgmMuffled ? MENU_BGM_FOCUS_PROFILE.titleGain : 0.58;
      if (this.bgmMuffled) timeConst = MENU_BGM_FOCUS_PROFILE.timeConstSec;
    } else if (this.bgmMode === 'result') {
      targetFreq = this.bgmMuffled ? MENU_BGM_FOCUS_PROFILE.resultLowpassHz : 1350;
      targetGain = this.bgmMuffled ? MENU_BGM_FOCUS_PROFILE.resultGain : 0.44;
      if (this.bgmMuffled) timeConst = MENU_BGM_FOCUS_PROFILE.timeConstSec;
    } else if (this.bgmMuffled) {
      // Pause/modal attenuation lowers volume cleanly without muffling highs
      targetFreq = MENU_BGM_FOCUS_PROFILE.lowpassHz;
      targetHighpass = MENU_BGM_FOCUS_PROFILE.highpassHz;
      targetGain = MENU_BGM_FOCUS_PROFILE.gain;
      timeConst = MENU_BGM_FOCUS_PROFILE.timeConstSec;
    } else if (this.bgmMode === 'dungeon') {
      const profile = ROOM_ACOUSTICS_PROFILES[this.getEffectiveRoomAcoustics()];
      targetFreq = profile.lowpassHz;
      targetHighpass = profile.highpassHz;
      targetGain = profile.roomGain;
      timeConst = ROOM_ACOUSTICS_TIME_CONST_SEC;
    }

    const now = ctx.currentTime;
    try {
      filter?.frequency.setTargetAtTime(targetFreq, now, timeConst);
      highpass?.frequency.setTargetAtTime(targetHighpass, now, timeConst);
      gain?.gain.setTargetAtTime(targetGain, now, timeConst);
    } catch {
      // Ignore mocked AudioParam errors in headless environments.
    }
  }

  fadeSceneGain(from: number | null, to: number, durationSec: number): void {
    const ctx = this.host.getContext();
    const { bgmSceneGain: gainNode } = this.host.getBgmInputNodes();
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
  duck(duckRatio: number, holdSec: number): void {
    const ctx = this.host.getContext();
    const { bgmDuckGain: duck } = this.host.getBgmInputNodes();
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

  syncLoop(): void {
    if (
      typeof window === 'undefined' ||
      !this.host.isPlaybackEnabled() ||
      this.bgmMode === 'none'
    ) {
      this.stopLoop();
      return;
    }

    this.syncKitchenBreathing();
    this.syncSanctuaryAmbientBed();

    const spec = this.getDesiredBgmSpec();
    const ctx = this.host.getContext();
    if (spec && ctx && ctx.state === 'running') {
      // Pre-decode lightweight final-10s sprint track (~12.8s) while in dungeon; Boss BGM (~61.7s) loads on demand at Layer 4
      if (this.bgmMode === 'dungeon' && spec.key !== 'urgent') {
        this.loadSampledBgm(BGM_TRACKS.urgent);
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

  stopLoop(): void {
    this.stopProceduralTimer();
    this.stopSampledBgm(0.12);
    this.stopKitchenBreathing(true);
    this.stopSanctuaryAmbientBed();
  }

  private touchBgmTrackLru(key: string): void {
    if (key !== 'kitchen' && key !== 'urgent' && key !== 'boss') {
      const idx = this.recentBiomeBgmKeys.indexOf(key);
      if (idx !== -1) {
        this.recentBiomeBgmKeys.splice(idx, 1);
      }
      this.recentBiomeBgmKeys.unshift(key);
      if (this.recentBiomeBgmKeys.length > BgmPlayer.MAX_RESIDENT_BIOME_BGMS) {
        this.recentBiomeBgmKeys.length = BgmPlayer.MAX_RESIDENT_BIOME_BGMS;
      }
    }
    this.evictNonResidentBgmBuffers();
  }

  private evictNonResidentBgmBuffers(): void {
    if (this.decodedBgmBuffers.size === 0) return;

    // Enforce duration-budget guard on resident biome buffers so long MP3s stay mobile-memory safe
    while (this.recentBiomeBgmKeys.length > 1) {
      let totalBiomeDurationSec = 0;
      for (const biomeKey of this.recentBiomeBgmKeys) {
        const buf = this.decodedBgmBuffers.get(biomeKey);
        if (buf && Number.isFinite(buf.duration)) {
          totalBiomeDurationSec += Math.max(0, buf.duration);
        }
      }
      if (totalBiomeDurationSec <= BgmPlayer.MAX_RESIDENT_BIOME_DURATION_SEC) {
        break;
      }
      // Evict the oldest non-active biome track from the tail of the LRU list
      let evictedIdx = -1;
      for (let i = this.recentBiomeBgmKeys.length - 1; i >= 0; i -= 1) {
        if (this.recentBiomeBgmKeys[i] !== this.activeSampleKey) {
          evictedIdx = i;
          break;
        }
      }
      if (evictedIdx === -1) break;
      const [evictedKey] = this.recentBiomeBgmKeys.splice(evictedIdx, 1);
      if (evictedKey) {
        this.decodedBgmBuffers.delete(evictedKey);
      }
    }

    const keepKeys = new Set<string>();
    const desiredKey = this.getDesiredBgmSpec()?.key ?? null;
    if (this.activeSampleKey) {
      keepKeys.add(this.activeSampleKey);
    }
    if (desiredKey) {
      keepKeys.add(desiredKey);
    }

    if (this.bgmMode === 'none') {
      // Standalone/headless LRU mode retains kitchen/urgent/boss + recent biomes within biome duration budget
      keepKeys.add('kitchen');
      keepKeys.add('urgent');
      keepKeys.add('boss');
      for (const key of this.recentBiomeBgmKeys) {
        keepKeys.add(key);
      }
    } else if (this.bgmMode === 'dungeon') {
      // Dungeon mode keeps ONLY active biome + lightweight urgent (~12.8s) + Layer-4/active boss (evicting ~37MB kitchen PCM)
      const activeBiomeKey =
        getBgmTrackSpec('dungeon', this.bgmBiome, false, false)?.key ?? this.recentBiomeBgmKeys[0];
      if (activeBiomeKey) {
        keepKeys.add(activeBiomeKey);
      }
      keepKeys.add('urgent');
      if (this.bossActive || this.bossBgmPreloadedForRun) {
        keepKeys.add('boss');
      }
    } else {
      // Title / Kitchen / Result keeps kitchen + at most 1 pre-warmed next biome (evicting boss & urgent)
      keepKeys.add('kitchen');
      if (this.bgmMode !== 'title' && this.recentBiomeBgmKeys.length > 0) {
        keepKeys.add(this.recentBiomeBgmKeys[0]!);
      }
    }

    for (const key of Array.from(this.decodedBgmBuffers.keys())) {
      if (!keepKeys.has(key)) {
        this.decodedBgmBuffers.delete(key);
      }
    }

    // Hard total PCM duration ceiling across non-active buffers in active scenes
    if (this.bgmMode !== 'none') {
      let totalDurationSec = this.getDecodedBgmTotalDurationSec();
      if (totalDurationSec > BgmPlayer.MAX_RESIDENT_TOTAL_DURATION_SEC) {
        const protectedKeys = new Set<string>();
        if (this.activeSampleKey) protectedKeys.add(this.activeSampleKey);
        if (desiredKey) protectedKeys.add(desiredKey);
        for (const key of Array.from(this.decodedBgmBuffers.keys())) {
          if (totalDurationSec <= BgmPlayer.MAX_RESIDENT_TOTAL_DURATION_SEC) break;
          if (protectedKeys.has(key)) continue;
          const buf = this.decodedBgmBuffers.get(key);
          this.decodedBgmBuffers.delete(key);
          if (buf && Number.isFinite(buf.duration)) {
            totalDurationSec -= Math.max(0, buf.duration);
          }
        }
      }
    }
  }

  /** Keeps studio-rendered MP3s crisp (with side-room reverb modulation) while procedural fallback stays warm. */
  private syncBgmReverbSend(isSampled: boolean): void {
    const ctx = this.host.getContext();
    const { bgmReverbSendGain: send } = this.host.getBgmInputNodes();
    if (!ctx || !send) return;
    const effective = this.getEffectiveRoomAcoustics();
    const profile = ROOM_ACOUSTICS_PROFILES[effective];
    const inActiveSideRoom = this.bgmMode === 'dungeon' && !this.bgmMuffled && effective !== 'hub';
    const targetSend = inActiveSideRoom
      ? profile.reverbSend
      : isSampled
        ? ROOM_ACOUSTICS_PROFILES.hub.reverbSend
        : 0.12;
    const timeConst = inActiveSideRoom ? ROOM_ACOUSTICS_TIME_CONST_SEC : 0.05;
    try {
      send.gain.setTargetAtTime(targetSend, ctx.currentTime, timeConst);
    } catch {
      // Ignore mocked AudioParam errors.
    }
  }

  private canRunKitchenBreathing(): boolean {
    return (
      KITCHEN_BREATHING_CONFIG.enabled &&
      this.bgmMode === 'kitchen' &&
      !this.bgmMuffled &&
      this.host.isPlaybackEnabled() &&
      this.host.getContext() !== null
    );
  }

  private syncKitchenBreathing(): void {
    if (!this.canRunKitchenBreathing()) {
      this.stopKitchenBreathing(true);
      return;
    }
    if (this.kitchenBreathTimer === null && !this.kitchenBreathingActive) {
      this.scheduleNextKitchenBreathing(0);
    }
  }

  private scheduleNextKitchenBreathing(extraDelayMs: number): void {
    if (!this.canRunKitchenBreathing()) return;
    if (this.kitchenBreathTimer !== null) {
      clearTimeout(this.kitchenBreathTimer);
      this.kitchenBreathTimer = null;
    }
    const loopDurSec =
      this.activeSampleKey === 'kitchen'
        ? this.activeSampleLoopDurSec
        : BGM_TRACKS.kitchen.loopDurationSec;
    const cycles =
      loopDurSec >= KITCHEN_BREATHING_CONFIG.longLoopThresholdSec
        ? KITCHEN_BREATHING_CONFIG.longLoopCyclesBeforePause
        : KITCHEN_BREATHING_CONFIG.shortLoopCyclesBeforePause;
    const waitMs = Math.max(1000, Math.round(loopDurSec * cycles * 1000 + extraDelayMs));
    this.kitchenBreathTimer = setTimeout(() => {
      this.beginKitchenBreathingInterlude();
    }, waitMs);
  }

  private beginKitchenBreathingInterlude(): void {
    this.kitchenBreathTimer = null;
    if (!this.canRunKitchenBreathing()) {
      this.stopKitchenBreathing(true);
      return;
    }
    this.kitchenBreathingActive = true;
    this.rampBreathGain(
      KITCHEN_BREATHING_CONFIG.dipTargetGain,
      KITCHEN_BREATHING_CONFIG.fadeOutSec,
    );
    this.startKitchenAmbientBed();
    const interludeMs = Math.round(
      (KITCHEN_BREATHING_CONFIG.fadeOutSec + KITCHEN_BREATHING_CONFIG.holdSec) * 1000,
    );
    this.kitchenBreathTimer = setTimeout(() => {
      this.endKitchenBreathingInterlude();
    }, interludeMs);
  }

  private endKitchenBreathingInterlude(): void {
    this.kitchenBreathTimer = null;
    this.stopKitchenAmbientBed();
    this.kitchenBreathingActive = false;
    if (!this.canRunKitchenBreathing()) {
      this.rampBreathGain(1, 0.25);
      return;
    }

    // Optionally restart sampled Kitchen BGM on an alternating bar-aligned entry beat while dipped
    const ctx = this.host.getContext();
    const kitchenBuf = this.decodedBgmBuffers.get(BGM_TRACKS.kitchen.key);
    if (
      ctx &&
      ctx.state === 'running' &&
      kitchenBuf &&
      this.activeSampleKey === BGM_TRACKS.kitchen.key &&
      (BGM_TRACKS.kitchen.entryBeats?.length ?? 0) > 1
    ) {
      this.startSampledBgm(ctx, BGM_TRACKS.kitchen, kitchenBuf, true);
    }

    this.rampBreathGain(1, KITCHEN_BREATHING_CONFIG.fadeInSec);
    this.scheduleNextKitchenBreathing(KITCHEN_BREATHING_CONFIG.fadeInSec * 1000);
  }

  private stopKitchenBreathing(restoreGain: boolean): void {
    if (this.kitchenBreathTimer !== null) {
      clearTimeout(this.kitchenBreathTimer);
      this.kitchenBreathTimer = null;
    }
    this.stopKitchenAmbientBed();
    this.kitchenBreathingActive = false;
    if (restoreGain) {
      this.rampBreathGain(1, 0.24);
    }
  }

  private rampBreathGain(target: number, durationSec: number): void {
    const ctx = this.host.getContext();
    const { bgmBreathGain: breathGain } = this.host.getBgmInputNodes();
    if (!ctx || !breathGain) return;
    const now = ctx.currentTime;
    try {
      const param = breathGain.gain as AudioParam & {
        cancelAndHoldAtTime?: (t: number) => AudioParam;
      };
      if (typeof param.cancelAndHoldAtTime === 'function') {
        param.cancelAndHoldAtTime(now);
      } else {
        param.cancelScheduledValues(now);
      }
      const timeConst = Math.max(0.02, durationSec / 3);
      param.setTargetAtTime(Math.max(0.0001, target), now, timeConst);
    } catch {
      // Ignore mocked AudioParam errors in headless environments.
    }
  }

  private startKitchenAmbientBed(): void {
    if (this.kitchenAmbientTimer !== null) return;
    this.triggerKitchenAmbientTick();
    this.kitchenAmbientTimer = setInterval(() => {
      this.triggerKitchenAmbientTick();
    }, KITCHEN_BREATHING_CONFIG.ambientTickMs);
  }

  private stopKitchenAmbientBed(): void {
    if (this.kitchenAmbientTimer !== null) {
      clearInterval(this.kitchenAmbientTimer);
      this.kitchenAmbientTimer = null;
    }
  }

  /** Subtle procedural hearth crackle + soft pot-simmer bubbles audible during Kitchen breathing interludes. */
  private triggerKitchenAmbientTick(): void {
    if (!this.canRunKitchenBreathing() || !this.host.isAudible()) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    const ctx = this.host.getContext();
    if (ctx?.state !== 'running') return;
    const now = ctx.currentTime + 0.02;
    // Soft pot-simmer bubble droplet
    const bubbleHz = 240 + Math.random() * 145;
    this.host.playTone(
      ctx,
      'sine',
      bubbleHz,
      bubbleHz * 1.52,
      now,
      0.06,
      0.011,
      'bgm',
      1100,
      -0.28 + Math.random() * 0.28,
    );
  }

  private syncSanctuaryAmbientBed(): void {
    const ctx = this.host.getContext();
    const effective = this.getEffectiveRoomAcoustics();
    const desired =
      this.bgmMode === 'dungeon' &&
      !this.bgmMuffled &&
      this.host.isPlaybackEnabled() &&
      ctx !== null
        ? ROOM_ACOUSTICS_PROFILES[effective].ambientBed
        : 'none';

    if (
      desired === this.sanctuaryAmbientMode &&
      (desired === 'none' || this.sanctuaryAmbientTimer !== null)
    ) {
      return;
    }

    this.stopSanctuaryAmbientBed();
    if (desired === 'none') return;

    this.sanctuaryAmbientMode = desired;
    const intervalMs =
      desired === 'sanctuary_warm'
        ? SANCTUARY_AMBIENT_TICK_MS.warm
        : SANCTUARY_AMBIENT_TICK_MS.light;
    this.sanctuaryAmbientTimer = setInterval(() => {
      this.triggerSanctuaryAmbientPulse();
    }, intervalMs);
  }

  private stopSanctuaryAmbientBed(): void {
    if (this.sanctuaryAmbientTimer !== null) {
      clearInterval(this.sanctuaryAmbientTimer);
      this.sanctuaryAmbientTimer = null;
    }
    this.sanctuaryAmbientMode = 'none';
  }

  private triggerSanctuaryAmbientPulse(): void {
    if (
      this.bgmMode !== 'dungeon' ||
      this.bossActive ||
      this.bgmMuffled ||
      !this.host.isAudible()
    ) {
      return;
    }
    if (typeof document !== 'undefined' && document.hidden) return;
    const ctx = this.host.getContext();
    if (ctx?.state !== 'running') return;
    const isWarm = this.sanctuaryAmbientMode === 'sanctuary_warm';
    const now = ctx.currentTime + 0.02;
    const simmerHz = 250 + Math.random() * 130;
    this.host.playTone(
      ctx,
      'sine',
      simmerHz,
      simmerHz * 1.48,
      now,
      0.065,
      isWarm ? 0.009 : 0.005,
      'bgm',
      1050,
      (Math.random() - 0.5) * 0.4,
    );
  }

  private getDesiredBgmSpec(): BgmTrackSpec | null {
    return getBgmTrackSpec(
      this.bgmMode,
      this.bgmBiome,
      this.bgmMode === 'dungeon' && this.urgencyLevel > 0,
      this.bgmMode === 'dungeon' && this.bossActive,
    );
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

    const ctx = this.host.getContext();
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
          this.evictNonResidentBgmBuffers();
        };
        src.stop(now + fadeOutSec + 0.06);
      } else {
        src.stop();
        src.disconnect();
        filter?.disconnect();
        gain?.disconnect();
      }
    } catch {
      const wasFading = this.fadingSampleSources.delete(src);
      src.onended = null;
      try {
        src.disconnect();
        filter?.disconnect();
        gain?.disconnect();
      } catch {
        // Ignore cleanup errors
      }
      if (wasFading) {
        this.evictNonResidentBgmBuffers();
      }
    }
  }

  /** Plays a warm 0.45s ascending wooden-tick + soft shimmer stinger bridging dungeon BGM into urgent sprint. */
  private playUrgencyTransitionStinger(ctx: AudioContext, startTimeSec: number): void {
    try {
      const notes = [587.33, 698.46, 880.0]; // D5 -> F5 -> A5 warm ascending triplet
      notes.forEach((hz, idx) => {
        const t = startTimeSec + idx * 0.12;
        this.host.playTone(ctx, 'triangle', hz, hz * 1.004, t, 0.18, 0.048, 'bgm', 2600, 0.12);
        this.host.playTone(ctx, 'sine', hz * 2, hz * 2, t, 0.11, 0.018, 'bgm', 3800, 0.08);
      });
    } catch {
      // Ignore Web Audio edge cases
    }
  }

  /** Plays a dramatic 0.55s orchestral brass/timpani fifth swell bridging dungeon/urgent BGM into Boss BGM. */
  private playBossTransitionStinger(ctx: AudioContext, startTimeSec: number): void {
    try {
      // Low timpani pulse + ascending D3 -> A3 -> D4 heroic brass fifth
      this.host.playTone(ctx, 'sine', 110, 73.42, startTimeSec, 0.32, 0.085, 'bgm', 320, 0);
      const hornNotes = [146.83, 220.0, 293.66]; // D3 -> A3 -> D4
      hornNotes.forEach((hz, idx) => {
        const t = startTimeSec + idx * 0.14;
        this.host.playTone(
          ctx,
          'sawtooth',
          hz,
          hz * 1.003,
          t,
          0.28,
          0.032,
          'bgm',
          1200 + idx * 420,
          -0.06,
        );
        this.host.playTone(ctx, 'triangle', hz * 2, hz * 2.002, t, 0.22, 0.022, 'bgm', 2200, 0.08);
      });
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
      (prevFailure.count >= BgmPlayer.MAX_BGM_LOAD_RETRIES || Date.now() < prevFailure.retryAfterMs)
    ) {
      return;
    }
    const ctx = this.host.getContext();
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
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId =
      controller && BgmPlayer.BGM_FETCH_TIMEOUT_MS > 0
        ? setTimeout(() => {
            controller.abort();
          }, BgmPlayer.BGM_FETCH_TIMEOUT_MS)
        : null;
    const clearFetchTimeout = () => {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
    };

    void fetch(spec.url, controller ? { signal: controller.signal } : undefined)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((arrayBuf) => {
        clearFetchTimeout();
        const activeCtx = this.host.getContext();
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
        const activeCtx = this.host.getContext();
        if (
          currentSpec?.key === spec.key &&
          this.host.isPlaybackEnabled() &&
          activeCtx &&
          activeCtx.state === 'running'
        ) {
          this.stopProceduralTimer();
          this.startSampledBgm(activeCtx, spec, audioBuf);
        }
      })
      .catch(() => {
        clearFetchTimeout();
        this.loadingBgmTracks.delete(spec.key);
        const nextCount = (this.failedBgmAttempts.get(spec.key)?.count ?? 0) + 1;
        this.failedBgmAttempts.set(spec.key, {
          count: nextCount,
          retryAfterMs: Date.now() + BgmPlayer.BGM_RETRY_COOLDOWN_MS,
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

  private startSampledBgm(
    ctx: AudioContext,
    spec: BgmTrackSpec,
    buffer: AudioBuffer,
    useAlternateEntry: boolean = false,
  ): void {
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
      const halfBeatSec = computeBgmHalfBeatSec(
        this.activeSampleLoopDurSec,
        this.activeSampleBeats,
      );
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

      // Optionally start at an alternating bar-aligned entry beat on fresh dungeon runs or Kitchen breathing returns
      let startPosSec = loopStart;
      const hasAltEntries = (spec.entryBeats?.length ?? 0) > 1;
      const shouldAlternateEntry =
        hasAltEntries &&
        (useAlternateEntry ||
          (this.bgmMode === 'dungeon' &&
            prevKey !== spec.key &&
            spec.key !== 'boss' &&
            spec.key !== 'urgent'));
      if (shouldAlternateEntry && spec.entryBeats) {
        const defaultCursor = useAlternateEntry ? 1 : 0;
        const cursor = this.trackEntryCursor.get(spec.key) ?? defaultCursor;
        this.trackEntryCursor.set(spec.key, (cursor + 1) % spec.entryBeats.length);
        startPosSec = computeBgmEntryOffsetSec(spec, loopStart, loopEnd, cursor);
        if (ch0 && startPosSec > loopStart) {
          startPosSec = Math.min(
            loopEnd - 0.05,
            Math.max(loopStart, this.findNearestZeroCrossing(ch0, buffer.sampleRate, startPosSec)),
          );
        }
      } else if (hasAltEntries && spec.key === 'kitchen' && !this.trackEntryCursor.has('kitchen')) {
        this.trackEntryCursor.set('kitchen', 1);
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
      const { bgmBus, bgmBreathGain } = this.host.getBgmInputNodes();
      gain.connect(bgmBreathGain ?? bgmBus ?? ctx.destination);
      src.start(tStart, startPosSec);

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
      this.activeSampleBeats = spec.beats ?? DEFAULT_BGM_TRACK_BEATS;
      this.syncBgmReverbSend(true);
      this.evictNonResidentBgmBuffers();
    } catch {
      this.activeSampleKey = null;
      this.activeSampleSource = null;
      this.activeSampleGain = null;
      this.activeSampleFilter = null;
    }
  }

  /** Sample-accurate lookahead scheduler: queues all beats within the next 120ms. */
  private scheduleLookaheadSteps(): void {
    if (!this.host.isAudible() || this.bgmMode === 'none') {
      return;
    }
    if (typeof document !== 'undefined' && document.hidden) {
      return;
    }
    const ctx = this.host.getContext();
    if (ctx?.state !== 'running') {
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
        if (this.bgmMode === 'kitchen' && this.kitchenBreathingActive) {
          return stepSec;
        }
        const noteHz = KITCHEN_MELODY_HZ[step % KITCHEN_MELODY_HZ.length]!;
        if (noteHz > 0) {
          // Warm acoustic marimba/kalimba voice (fundamental + fast-decaying harmonic mallet)
          this.host.playTone(
            ctx,
            'sine',
            noteHz,
            noteHz * 0.997,
            time,
            0.27,
            0.028,
            'bgm',
            2000,
            0.08,
          );
          this.host.playTone(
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
          this.host.playTone(
            ctx,
            'sine',
            noteHz * 3,
            noteHz * 2.98,
            time,
            0.04,
            0.0035,
            'bgm',
            2600,
            0.1,
          );
        }
        if (step % 2 === 0) {
          const bassHz = KITCHEN_BASS_HZ[(step / 2) % KITCHEN_BASS_HZ.length]!;
          this.host.playTone(
            ctx,
            'triangle',
            bassHz,
            bassHz * 0.995,
            time,
            0.44,
            0.026,
            'bgm',
            580,
            -0.08,
          );
        }
        // Soft warm chord pad every 8 steps (1 bar)
        if (step % 8 === 0) {
          const chord = KITCHEN_CHORDS_HZ[(step / 8) % KITCHEN_CHORDS_HZ.length]!;
          for (let c = 0; c < chord.length; c += 1) {
            const hz = chord[c]!;
            this.host.playTone(ctx, 'sine', hz, hz, time, 1.85, 0.011, 'bgm', 920, (c - 1) * 0.22);
          }
        }
        // Gentle warm wooden pulse on offbeats
        if (step % 4 === 2) {
          this.host.playTone(ctx, 'sine', 740, 520, time, 0.036, 0.008, 'bgm', 1200, 0.14);
        }
        // Cozy simmering cauldron ambience: gentle organic soup bubble droplets
        if (step % 5 === 1 || (step % 7 === 3 && Math.random() < 0.6)) {
          const bFreq = 260 + Math.random() * 140;
          this.host.playTone(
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
          this.host.playTone(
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
          this.host.playTone(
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
        this.host.playTone(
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
          this.host.playTone(ctx, 'sine', 124, 46, time, 0.13, 0.062, 'bgm', 280, 0);
        }
        if (beatInBar === 2 || beatInBar === 6) {
          this.host.playNoiseBurst(
            ctx,
            time,
            0.058,
            0.022,
            'bandpass',
            1950,
            1100,
            1.1,
            -0.08,
            'bgm',
          );
          this.host.playTone(ctx, 'triangle', 225, 120, time, 0.048, 0.018, 'bgm', 920, -0.08);
        }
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
          this.host.playTone(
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
          this.host.playTone(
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
          this.host.playTone(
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
            this.host.playTone(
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
          this.host.playTone(ctx, 'sine', 118, 42, time, 0.11, 0.05, 'bgm', 260, 0);
        }
        if (beatInBar === 2 || beatInBar === 6) {
          this.host.playNoiseBurst(
            ctx,
            time,
            0.052,
            0.018,
            'bandpass',
            1800,
            1050,
            1.1,
            -0.1,
            'bgm',
          );
          this.host.playTone(ctx, 'triangle', 210, 115, time, 0.045, 0.016, 'bgm', 850, -0.1);
        }

        // 5) Biome environmental ambience accents (water drips / jungle warbles / candy chimes / embers / ice bells)
        if (step % 11 === 5) {
          const ambPan = (Math.random() - 0.5) * 1.2;
          if (this.bgmBiome === 'seafood_sewers') {
            const dHz = 920 + Math.random() * 260;
            this.host.playTone(
              ctx,
              'sine',
              dHz,
              dHz * 1.48,
              time + 0.05,
              0.07,
              0.0085,
              'bgm',
              2200,
              ambPan,
            );
          } else if (this.bgmBiome === 'juicy_jungle') {
            const jHz = 1180 + Math.random() * 320;
            this.host.playTone(
              ctx,
              'sine',
              jHz,
              jHz * 0.84,
              time + 0.04,
              0.09,
              0.007,
              'bgm',
              2100,
              ambPan,
            );
          } else if (this.bgmBiome === 'candy_caverns') {
            const cHz = 1568 + (step % 3) * 196;
            this.host.playTone(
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
            const vHz = 195 + Math.random() * 45;
            this.host.playTone(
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
            this.host.playTone(
              ctx,
              'sine',
              iHz,
              iHz * 1.01,
              time + 0.04,
              0.24,
              0.007,
              'bgm',
              3400,
              ambPan,
            );
          } else if (this.bgmBiome === 'amber_honey_cellar') {
            const hHz = 440 + (step % 3) * 110;
            this.host.playTone(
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
            this.host.playTone(
              ctx,
              'sine',
              sHz,
              sHz * 1.006,
              time + 0.04,
              0.3,
              0.0075,
              'bgm',
              3800,
              ambPan,
            );
          } else {
            const fHz = 587.33;
            this.host.playTone(
              ctx,
              'sine',
              fHz,
              fHz * 0.99,
              time + 0.05,
              0.24,
              0.006,
              'bgm',
              1400,
              ambPan,
            );
          }
        }

        return swingOffset;
      }
    } catch {
      // Safely ignore Web Audio scheduling errors.
    }
    return 0.25;
  }
}
