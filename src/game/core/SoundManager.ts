import { DEFAULT_BGM_VOLUME, DEFAULT_MASTER_VOLUME, DEFAULT_SFX_VOLUME } from '@/config/constants';
import type { BiomeId, TrapMechanic, WeaponId } from '@/data';
import { BgmPlayer, type BgmSceneMode, type DungeonRoomAcoustics } from './BgmPlayer';
import {
  BIOME_TRAP_MATERIAL_MAP,
  BOSS_DEFEAT_SWEEP_CONFIG,
  type CombatSfxKind,
  getEnemyDeathSfx,
  getTrapSfxKind,
  getWeaponSwingSfx,
  type HitKillSfxTier,
  resolveTrapSfxMaterial,
  resolveWeaponSfxProfile,
  SfxCombatSynth,
  THREAT_ALERT_SFX_CONFIG,
  TRAP_MECHANIC_MATERIAL_MAP,
  TRAP_SFX_PROFILES,
  type TrapSfxMaterial,
  type TrapSfxProfile,
  WEAPON_SFX_PROFILES,
  type WeaponSfxProfile,
} from './SfxCombatSynth';
import { KITCHEN_SFX_CONFIG, type KitchenUiSfxKind, SfxKitchenUiSynth } from './SfxKitchenUiSynth';

export type {
  BgmSceneMode,
  CombatSfxKind,
  DungeonRoomAcoustics,
  HitKillSfxTier,
  KitchenUiSfxKind,
  TrapSfxMaterial,
  TrapSfxProfile,
  WeaponSfxProfile,
};
export {
  BIOME_TRAP_MATERIAL_MAP,
  BOSS_DEFEAT_SWEEP_CONFIG,
  getEnemyDeathSfx,
  getTrapSfxKind,
  getWeaponSwingSfx,
  KITCHEN_SFX_CONFIG,
  resolveTrapSfxMaterial,
  resolveWeaponSfxProfile,
  THREAT_ALERT_SFX_CONFIG,
  TRAP_MECHANIC_MATERIAL_MAP,
  TRAP_SFX_PROFILES,
  WEAPON_SFX_PROFILES,
};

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

export type SfxKind = CombatSfxKind | KitchenUiSfxKind;

export type SfxBusChannel = 'combatPlayer' | 'threatAlert' | 'lootUi';

export interface SfxVoiceLimitRule {
  readonly cooldownMs: number;
  readonly activeWindowMs: number;
  readonly maxVoices: number;
}

/**
 * Centralized readonly audio mixing & throttling configuration (zero magic numbers).
 */
export const SFX_MIXING_CONFIG = {
  sfxLimiter: {
    thresholdDb: -12,
    kneeDb: 12,
    ratio: 6,
    attackSec: 0.003,
    releaseSec: 0.12,
  },
  masterLimiter: {
    thresholdDb: -12,
    kneeDb: 12,
    ratio: 8,
    attackSec: 0.004,
    releaseSec: 0.16,
  },
  softCombat: {
    normalLowpassHz: 20000,
    softLowpassHz: 3400,
    normalGain: 1.0,
    softGain: 0.82,
    transitionTimeConstSec: 0.03,
  },
  combatDuck: {
    duckGain: 0.55,
    holdMs: 140,
    attackTimeConstSec: 0.012,
    releaseTimeConstSec: 0.06,
  },
  humanize: {
    pitchJitterRange: 0.05,
    filterJitterRange: 0.06,
    gainJitterMin: 0.92,
    gainJitterMax: 1.08,
  },
  lootPentatonic: {
    windowSec: 0.65,
    multipliers: [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3] as const,
  },
  killComboSemitones: [0, 2, 4, 7, 9, 12] as const,
  criticalSfxKinds: [
    'hurt',
    'shield_block',
    'kill_elite',
    'boss_defeat',
    'result_victory',
    'result_return',
    'upgrade',
    'skill_upgrade',
    'recipe_star_up',
    'weapon_star_up',
    'curio_unlock',
    'critic_praise',
    'achievement',
    'chest',
    'portal',
    'heartbeat',
  ] as const satisfies readonly SfxKind[],
  defaultVoiceLimit: {
    cooldownMs: 35,
    activeWindowMs: 180,
    maxVoices: 3,
  } satisfies SfxVoiceLimitRule,
  voiceLimits: {
    hit: { cooldownMs: 45, activeWindowMs: 180, maxVoices: 3 },
    crit: { cooldownMs: 45, activeWindowMs: 200, maxVoices: 3 },
    swing: { cooldownMs: 40, activeWindowMs: 180, maxVoices: 3 },
    swing_heavy: { cooldownMs: 40, activeWindowMs: 180, maxVoices: 3 },
    swing_light: { cooldownMs: 40, activeWindowMs: 180, maxVoices: 3 },
    swing_thrust: { cooldownMs: 40, activeWindowMs: 180, maxVoices: 3 },
    swing_wok: { cooldownMs: 40, activeWindowMs: 180, maxVoices: 3 },
    swing_starlight: { cooldownMs: 40, activeWindowMs: 180, maxVoices: 3 },
    kill: { cooldownMs: 42, activeWindowMs: 200, maxVoices: 3 },
    kill_squish: { cooldownMs: 42, activeWindowMs: 200, maxVoices: 3 },
    kill_crunch: { cooldownMs: 42, activeWindowMs: 200, maxVoices: 3 },
    kill_splash: { cooldownMs: 42, activeWindowMs: 200, maxVoices: 3 },
    kill_pop: { cooldownMs: 42, activeWindowMs: 200, maxVoices: 3 },
    threat_melee: {
      cooldownMs: THREAT_ALERT_SFX_CONFIG.cooldownMs,
      activeWindowMs: THREAT_ALERT_SFX_CONFIG.activeWindowMs,
      maxVoices: THREAT_ALERT_SFX_CONFIG.maxVoices,
    },
    threat_ranged: {
      cooldownMs: THREAT_ALERT_SFX_CONFIG.cooldownMs,
      activeWindowMs: THREAT_ALERT_SFX_CONFIG.activeWindowMs,
      maxVoices: THREAT_ALERT_SFX_CONFIG.maxVoices,
    },
    trap_trigger: { cooldownMs: 90, activeWindowMs: 260, maxVoices: 2 },
    trap_fire: { cooldownMs: 90, activeWindowMs: 260, maxVoices: 2 },
    trap_ice: { cooldownMs: 90, activeWindowMs: 260, maxVoices: 2 },
    trap_slime: { cooldownMs: 90, activeWindowMs: 260, maxVoices: 2 },
    trap_water: { cooldownMs: 120, activeWindowMs: 320, maxVoices: 2 },
    trap_spike: { cooldownMs: 90, activeWindowMs: 260, maxVoices: 2 },
    trap_arcane: { cooldownMs: 90, activeWindowMs: 260, maxVoices: 2 },
    lightning: { cooldownMs: 55, activeWindowMs: 220, maxVoices: 3 },
    rolling_pin: { cooldownMs: 55, activeWindowMs: 220, maxVoices: 3 },
    hammer: { cooldownMs: 55, activeWindowMs: 220, maxVoices: 3 },
    pickup: { cooldownMs: 38, activeWindowMs: 180, maxVoices: 4 },
    coin: { cooldownMs: 45, activeWindowMs: 200, maxVoices: 4 },
    ingredient_plop: { cooldownMs: 55, activeWindowMs: 200, maxVoices: 3 },
    cook_sizzle: {
      cooldownMs: KITCHEN_SFX_CONFIG.throttling.cookSizzleCooldownMs,
      activeWindowMs: KITCHEN_SFX_CONFIG.throttling.cookSizzleActiveWindowMs,
      maxVoices: KITCHEN_SFX_CONFIG.throttling.cookSizzleMaxVoices,
    },
    footstep: { cooldownMs: 140, activeWindowMs: 220, maxVoices: 2 },
    season: {
      cooldownMs: KITCHEN_SFX_CONFIG.throttling.spiceSprinkleCooldownMs,
      activeWindowMs: KITCHEN_SFX_CONFIG.throttling.spiceSprinkleActiveWindowMs,
      maxVoices: KITCHEN_SFX_CONFIG.throttling.spiceSprinkleMaxVoices,
    },
    cook_complete: {
      cooldownMs: KITCHEN_SFX_CONFIG.throttling.dishReadyCooldownMs,
      activeWindowMs: KITCHEN_SFX_CONFIG.throttling.dishReadyActiveWindowMs,
      maxVoices: KITCHEN_SFX_CONFIG.throttling.dishReadyMaxVoices,
    },
    serve_dish: {
      cooldownMs: KITCHEN_SFX_CONFIG.throttling.serveDishCooldownMs,
      activeWindowMs: KITCHEN_SFX_CONFIG.throttling.serveDishActiveWindowMs,
      maxVoices: KITCHEN_SFX_CONFIG.throttling.serveDishMaxVoices,
    },
    vip_arrive: {
      cooldownMs: KITCHEN_SFX_CONFIG.throttling.vipArriveCooldownMs,
      activeWindowMs: KITCHEN_SFX_CONFIG.throttling.vipArriveActiveWindowMs,
      maxVoices: KITCHEN_SFX_CONFIG.throttling.vipArriveMaxVoices,
    },
    critic_arrive: {
      cooldownMs: KITCHEN_SFX_CONFIG.throttling.criticArriveCooldownMs,
      activeWindowMs: KITCHEN_SFX_CONFIG.throttling.criticArriveActiveWindowMs,
      maxVoices: KITCHEN_SFX_CONFIG.throttling.criticArriveMaxVoices,
    },
    ember_stoke: { cooldownMs: 80, activeWindowMs: 220, maxVoices: 2 },
    ui_click: { cooldownMs: 40, activeWindowMs: 160, maxVoices: 3 },
    ui_open: { cooldownMs: 35, activeWindowMs: 160, maxVoices: 3 },
    ui_close: { cooldownMs: 35, activeWindowMs: 160, maxVoices: 3 },
    timer_tick: { cooldownMs: 35, activeWindowMs: 160, maxVoices: 3 },
  } as const satisfies Partial<Record<SfxKind, SfxVoiceLimitRule>>,
} as const;

const CRITICAL_SFX_SET: ReadonlySet<SfxKind> = new Set(SFX_MIXING_CONFIG.criticalSfxKinds);

const THREAT_ALERT_SFX_SET: ReadonlySet<SfxKind> = new Set<SfxKind>([
  'hurt',
  'shield_block',
  'heartbeat',
  'timer_tick',
  'threat_melee',
  'threat_ranged',
  'boss_defeat',
]);

const LOOT_UI_SFX_SET: ReadonlySet<SfxKind> = new Set<SfxKind>([
  'pickup',
  'chest',
  'kill_elite',
  'portal',
  'ingredient_plop',
  'cook_sizzle',
  'cook_complete',
  'season',
  'serve_dish',
  'ember_stoke',
  'vip_arrive',
  'critic_arrive',
  'critic_praise',
  'skill_upgrade',
  'recipe_star_up',
  'weapon_star_up',
  'curio_unlock',
  'coin',
  'upgrade',
  'achievement',
  'ui_click',
  'ui_open',
  'ui_close',
  'result_victory',
  'result_return',
]);

/** Resolves the semantic SFX sub-bus for any SfxKind. */
export function resolveSfxBus(kind: SfxKind): SfxBusChannel {
  if (THREAT_ALERT_SFX_SET.has(kind)) return 'threatAlert';
  if (LOOT_UI_SFX_SET.has(kind)) return 'lootUi';
  return 'combatPlayer';
}

interface VoiceThrottleState {
  lastPlayedMs: number;
  /** Fixed-length ring buffer of recent acquisition timestamps (allocated once per key). */
  readonly ring: Float64Array;
  cursor: number;
}

export interface PlaySfxOptions {
  /** Stereo pan from -1 (left) to +1 (right), clamped to [-0.82, 0.82]. */
  readonly pan?: number;
  /** Optional pitch multiplier (e.g. escalating timer tick pitch). */
  readonly pitchScale?: number;
  /** Optional gain multiplier (0..1.5). */
  readonly volumeScale?: number;
  /** Optional weapon ID for weapon-colored swings and hit/crit acoustics. */
  readonly weaponId?: WeaponId | string;
  /** Optional trap material, TrapMechanic, or BiomeId for ecological trap timbre. */
  readonly trapMaterial?: TrapSfxMaterial | TrapMechanic | BiomeId | string;
  /** Optional semantic hit/kill tier context. */
  readonly hitTier?: HitKillSfxTier;
}

export interface SfxPlayParams {
  readonly ctx: AudioContext;
  readonly now: number;
  readonly pan: number;
  readonly basePitch: number;
  readonly volScale: number;
  readonly rawPitchScale: number | undefined;
  readonly weaponId?: WeaponId | string;
  readonly trapMaterial?: TrapSfxMaterial | TrapMechanic | BiomeId | string;
  readonly hitTier?: HitKillSfxTier;
  readonly humanize: (range?: number) => number;
  readonly gainHuman: () => number;
  readonly filterHuman: (range?: number) => number;
}

export interface SfxSynthHost {
  getContext(): AudioContext | null;
  getSfxDestination(bus?: SfxBusChannel): AudioNode | null;
  getNoiseBuffer(): AudioBuffer | null;
  isAudible(): boolean;
  tryAcquireSfxVoice(key: SfxKind, nowMs?: number): boolean;
  duckCombatSfx(duckGain?: number, holdMs?: number): void;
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
    sfxBus?: SfxBusChannel,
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
    sfxBus?: SfxBusChannel,
  ): void;
  duckBgm(duckRatio: number, holdSec: number): void;
  getComboPitchMultiplier(group: 'pickup' | 'coin' | 'kill', nowSec: number): number;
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
  static readonly MAX_RESIDENT_BIOME_BGMS = BgmPlayer.MAX_RESIDENT_BIOME_BGMS;
  static readonly MAX_RESIDENT_BIOME_DURATION_SEC = BgmPlayer.MAX_RESIDENT_BIOME_DURATION_SEC;
  static readonly MAX_BGM_LOAD_RETRIES = BgmPlayer.MAX_BGM_LOAD_RETRIES;
  static readonly BGM_RETRY_COOLDOWN_MS = BgmPlayer.BGM_RETRY_COOLDOWN_MS;

  private ctx: AudioContext | null = null;
  private masterBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private sfxUserVolumeGain: GainNode | null = null;
  private sfxLimiter: DynamicsCompressorNode | null = null;
  private combatPlayerBus: GainNode | null = null;
  private combatSoftFilter: BiquadFilterNode | null = null;
  private combatDuckGain: GainNode | null = null;
  private threatAlertBus: GainNode | null = null;
  private lootUiBus: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private bgmBreathGain: GainNode | null = null;
  private bgmSceneGain: GainNode | null = null;
  private bgmRoomHighpass: BiquadFilterNode | null = null;
  private bgmFocusFilter: BiquadFilterNode | null = null;
  private bgmFocusGain: GainNode | null = null;
  private bgmDuckGain: GainNode | null = null;
  private bgmReverbSendGain: GainNode | null = null;
  private reverbInput: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private bgmEnabled = true;
  private softCombatSfx = false;
  private combatDucked = false;
  private combatDuckTimer: ReturnType<typeof setTimeout> | null = null;
  private bossDefeatSweepActive = false;
  private bossDefeatSweepTimer: ReturnType<typeof setTimeout> | null = null;
  private masterVolume = DEFAULT_MASTER_VOLUME;
  private sfxVolume = DEFAULT_SFX_VOLUME;
  private bgmVolume = DEFAULT_BGM_VOLUME;

  private readonly voiceStates = new Map<SfxKind, VoiceThrottleState>();
  private comboStreaks: Record<'pickup' | 'coin' | 'kill', { count: number; lastAtSec: number }> = {
    pickup: { count: 0, lastAtSec: -10 },
    coin: { count: 0, lastAtSec: -10 },
    kill: { count: 0, lastAtSec: -10 },
  };

  private readonly bgm = new BgmPlayer({
    getContext: () => this.ctx,
    getBgmInputNodes: () => ({
      bgmBus: this.bgmBus,
      bgmBreathGain: this.bgmBreathGain,
      bgmSceneGain: this.bgmSceneGain,
      bgmRoomHighpass: this.bgmRoomHighpass,
      bgmFocusFilter: this.bgmFocusFilter,
      bgmFocusGain: this.bgmFocusGain,
      bgmDuckGain: this.bgmDuckGain,
      bgmReverbSendGain: this.bgmReverbSendGain,
    }),
    getNoiseBuffer: () => this.noiseBuffer,
    playTone: (...args) => this.tone(...args),
    playNoiseBurst: (...args) => this.noiseBurst(...args),
    isPlaybackEnabled: () => !this.muted && this.bgmEnabled,
    isAudible: () => !this.muted && this.bgmEnabled && this.masterVolume * this.bgmVolume > 0.001,
  });

  private readonly sfxHost: SfxSynthHost = {
    getContext: () => this.ctx,
    getSfxDestination: (bus = 'combatPlayer') =>
      this.getSfxSubBusNode(bus) ?? this.sfxUserVolumeGain ?? this.ctx?.destination ?? null,
    getNoiseBuffer: () => this.noiseBuffer,
    isAudible: () => !this.muted && this.masterVolume * this.sfxVolume > 0.001,
    tryAcquireSfxVoice: (key, nowMs) => this.tryAcquireSfxVoice(key, nowMs),
    duckCombatSfx: (duckGain, holdMs) => this.duckCombatSfx(duckGain, holdMs),
    playTone: (...args) => this.tone(...args),
    playNoiseBurst: (...args) => this.noiseBurst(...args),
    duckBgm: (duckRatio, holdSec) => this.duckBgm(duckRatio, holdSec),
    getComboPitchMultiplier: (group, nowSec) => this.getComboPitchMultiplier(group, nowSec),
  };

  private readonly combatSfx = new SfxCombatSynth(this.sfxHost);
  private readonly kitchenUiSfx = new SfxKitchenUiSynth(this.sfxHost);

  /**
   * Per-key micro-cooldown and concurrent voice cap gate (zero per-frame allocations).
   * Critical threat/celebration cues bypass strict dropping so feedback is never lost.
   */
  tryAcquireSfxVoice(key: SfxKind, nowMs?: number): boolean {
    if (CRITICAL_SFX_SET.has(key)) {
      return true;
    }
    const rule =
      (SFX_MIXING_CONFIG.voiceLimits as Partial<Record<SfxKind, SfxVoiceLimitRule>>)[key] ??
      SFX_MIXING_CONFIG.defaultVoiceLimit;
    const now =
      typeof nowMs === 'number' && Number.isFinite(nowMs)
        ? nowMs
        : this.ctx
          ? this.ctx.currentTime * 1000
          : Date.now();

    let state = this.voiceStates.get(key);
    if (!state) {
      const ring = new Float64Array(rule.maxVoices);
      ring.fill(-1);
      state = { lastPlayedMs: -1, ring, cursor: 0 };
      this.voiceStates.set(key, state);
    }

    // If clock moved backwards (e.g. context rebuild), reset history cleanly
    if (state.lastPlayedMs >= 0 && now < state.lastPlayedMs) {
      state.lastPlayedMs = -1;
      state.ring.fill(-1);
      state.cursor = 0;
    }

    // 1) Micro-cooldown window check
    if (state.lastPlayedMs >= 0 && now - state.lastPlayedMs < rule.cooldownMs) {
      return false;
    }

    // 2) Active concurrent voice cap check (fixed-size ring scan, zero allocations)
    let activeCount = 0;
    for (let i = 0; i < state.ring.length; i += 1) {
      const ts = state.ring[i]!;
      if (ts >= 0 && now - ts < rule.activeWindowMs) {
        activeCount += 1;
      }
    }
    if (activeCount >= rule.maxVoices) {
      return false;
    }

    state.lastPlayedMs = now;
    state.ring[state.cursor] = now;
    state.cursor = (state.cursor + 1) % state.ring.length;
    return true;
  }

  /**
   * Advances a major pentatonic combo pitch ladder over the configured window so rapid
   * loot pickups, coins, and multi-kills feel musical and cap cleanly without turning shrill.
   */
  getComboPitchMultiplier(group: 'pickup' | 'coin' | 'kill', nowSec: number): number {
    const entry = this.comboStreaks[group];
    const windowSec = SFX_MIXING_CONFIG.lootPentatonic.windowSec;
    if (group === 'kill') {
      const scaleSemis = SFX_MIXING_CONFIG.killComboSemitones;
      if (
        entry.lastAtSec >= 0 &&
        nowSec >= entry.lastAtSec &&
        nowSec - entry.lastAtSec <= windowSec
      ) {
        entry.count = Math.min(scaleSemis.length - 1, entry.count + 1);
      } else {
        entry.count = 0;
      }
      entry.lastAtSec = nowSec;
      return 2 ** (scaleSemis[entry.count]! / 12);
    }

    const multipliers = SFX_MIXING_CONFIG.lootPentatonic.multipliers;
    if (
      entry.lastAtSec >= 0 &&
      nowSec >= entry.lastAtSec &&
      nowSec - entry.lastAtSec <= windowSec
    ) {
      entry.count = Math.min(multipliers.length - 1, entry.count + 1);
    } else {
      entry.count = 0;
    }
    entry.lastAtSec = nowSec;
    return multipliers[entry.count]!;
  }

  /** Advances the skill-tree pentatonic streak multiplier (resets after idle window, scene change, or dispose). */
  getSkillUpgradePitchMultiplier(nowSec?: number): number {
    const t =
      typeof nowSec === 'number' && Number.isFinite(nowSec)
        ? nowSec
        : this.ctx
          ? this.ctx.currentTime
          : Date.now() / 1000;
    return this.kitchenUiSfx.advanceSkillUpgradePitch(t);
  }

  /** Resets the skill-tree upgrade pitch streak back to step 0. */
  resetSkillUpgradeStreak(): void {
    this.kitchenUiSfx.resetSkillUpgradeStreak();
  }

  private resetComboStreaks(): void {
    this.comboStreaks.pickup.count = 0;
    this.comboStreaks.pickup.lastAtSec = -10;
    this.comboStreaks.coin.count = 0;
    this.comboStreaks.coin.lastAtSec = -10;
    this.comboStreaks.kill.count = 0;
    this.comboStreaks.kill.lastAtSec = -10;
    this.kitchenUiSfx.resetSkillUpgradeStreak();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncBusGains();
    if (muted) {
      this.bgm.stopLoop();
    } else {
      this.bgm.syncLoop();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setBgmEnabled(enabled: boolean): void {
    this.bgmEnabled = enabled;
    this.syncBusGains();
    if (!enabled) {
      this.bgm.stopLoop();
    } else {
      this.bgm.syncLoop();
    }
  }

  isBgmEnabled(): boolean {
    return this.bgmEnabled;
  }

  setBgmVolume(volume: number): void {
    this.bgmVolume = clampVol(volume);
    this.syncBusGains();
  }

  getBgmVolume(): number {
    return this.bgmVolume;
  }

  setSfxVolume(volume: number): void {
    this.sfxVolume = clampVol(volume);
    this.syncBusGains();
  }

  getSfxVolume(): number {
    return this.sfxVolume;
  }

  /**
   * Toggles high-frequency soft combat SFX mode: smoothly low-passes and gently attenuates
   * the `combatPlayer` sub-bus while keeping `threatAlert` and `lootUi` 100% transparent.
   */
  setSoftCombatSfx(enabled: boolean): void {
    this.softCombatSfx = Boolean(enabled);
    this.syncSoftCombatFilter();
  }

  isSoftCombatSfxEnabled(): boolean {
    return this.softCombatSfx;
  }

  /**
   * Briefly ducks the `combatPlayer` sub-bus when high-priority threat cues fire (e.g. player hurt,
   * shield shatter, boss entrance) so danger signals cut cleanly through dense combat audio.
   */
  duckCombatSfx(
    duckGain: number = SFX_MIXING_CONFIG.combatDuck.duckGain,
    holdMs: number = SFX_MIXING_CONFIG.combatDuck.holdMs,
  ): void {
    const clampedGain = clampVol(duckGain);
    const clampedHoldMs = Number.isFinite(holdMs)
      ? Math.max(0, holdMs)
      : SFX_MIXING_CONFIG.combatDuck.holdMs;

    if (this.combatDuckTimer !== null) {
      clearTimeout(this.combatDuckTimer);
      this.combatDuckTimer = null;
    }
    this.combatDucked = true;

    const ctx = this.ctx;
    if (ctx && this.combatDuckGain) {
      try {
        const now = ctx.currentTime;
        this.combatDuckGain.gain.cancelScheduledValues?.(now);
        this.combatDuckGain.gain.setTargetAtTime(
          clampedGain,
          now,
          SFX_MIXING_CONFIG.combatDuck.attackTimeConstSec,
        );
      } catch {
        // Ignore mocked AudioParam errors in headless environments.
      }
    }

    this.combatDuckTimer = setTimeout(() => {
      this.combatDuckTimer = null;
      this.restoreCombatDuck();
    }, clampedHoldMs);
  }

  isCombatSfxDucked(): boolean {
    return this.combatDucked;
  }

  private restoreCombatDuck(): void {
    this.combatDucked = false;
    const ctx = this.ctx;
    if (ctx && this.combatDuckGain) {
      try {
        const now = ctx.currentTime;
        this.combatDuckGain.gain.cancelScheduledValues?.(now);
        this.combatDuckGain.gain.setTargetAtTime(
          1.0,
          now,
          SFX_MIXING_CONFIG.combatDuck.releaseTimeConstSec,
        );
      } catch {
        // Ignore mocked AudioParam errors in headless environments.
      }
    }
  }

  private clearCombatDuck(): void {
    if (this.combatDuckTimer !== null) {
      clearTimeout(this.combatDuckTimer);
      this.combatDuckTimer = null;
    }
    this.restoreCombatDuck();
  }

  /**
   * Triggers the Boss slow-motion defeat acoustic sweep:
   * smoothly sweeps `combatPlayer` lowpass down to `BOSS_DEFEAT_SWEEP_CONFIG.sweepLowpassHz` (~650Hz)
   * for `holdMs` (~400ms), plays the `boss_defeat` sub-drop + victory bell on `threatAlert`,
   * and smoothly restores the filter to the active `softCombatSfx` cutoff.
   * Safe zero-timer no-op in headless Node environments.
   */
  triggerBossDefeatSweep(options?: PlaySfxOptions): void {
    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }

    if (this.bossDefeatSweepTimer !== null) {
      clearTimeout(this.bossDefeatSweepTimer);
      this.bossDefeatSweepTimer = null;
    }
    this.bossDefeatSweepActive = true;

    if (this.combatSoftFilter) {
      try {
        const now = ctx.currentTime;
        this.combatSoftFilter.frequency.cancelScheduledValues?.(now);
        this.combatSoftFilter.frequency.setTargetAtTime(
          BOSS_DEFEAT_SWEEP_CONFIG.sweepLowpassHz,
          now,
          BOSS_DEFEAT_SWEEP_CONFIG.attackTimeConstSec,
        );
      } catch {
        // Ignore mocked AudioParam errors in headless environments.
      }
    }

    this.play('boss_defeat', options);

    this.bossDefeatSweepTimer = setTimeout(() => {
      this.bossDefeatSweepTimer = null;
      this.restoreBossDefeatSweep();
    }, BOSS_DEFEAT_SWEEP_CONFIG.holdMs);
  }

  isBossDefeatSweepActive(): boolean {
    return this.bossDefeatSweepActive;
  }

  private restoreBossDefeatSweep(): void {
    this.bossDefeatSweepActive = false;
    const ctx = this.ctx;
    if (ctx && this.combatSoftFilter) {
      const cfg = SFX_MIXING_CONFIG.softCombat;
      const targetHz = this.softCombatSfx ? cfg.softLowpassHz : cfg.normalLowpassHz;
      try {
        const now = ctx.currentTime;
        this.combatSoftFilter.frequency.cancelScheduledValues?.(now);
        this.combatSoftFilter.frequency.setTargetAtTime(
          targetHz,
          now,
          BOSS_DEFEAT_SWEEP_CONFIG.releaseTimeConstSec,
        );
      } catch {
        // Ignore mocked AudioParam errors in headless environments.
      }
    }
  }

  private clearBossDefeatSweep(): void {
    if (this.bossDefeatSweepTimer !== null) {
      clearTimeout(this.bossDefeatSweepTimer);
      this.bossDefeatSweepTimer = null;
    }
    if (this.bossDefeatSweepActive) {
      this.restoreBossDefeatSweep();
    }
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
    this.bgm.setUrgency(level);
  }

  getUrgency(): number {
    return this.bgm.getUrgency();
  }

  /**
   * Controls dungeon Boss encounter BGM override (takes precedence over low-time urgency BGM).
   * Crossfades smoothly between dungeon/urgent BGM and the dedicated `bgm_boss.mp3` track.
   */
  setBossActive(active: boolean): void {
    const wasActive = this.bgm.isBossActive();
    this.bgm.setBossActive(active);
    if (active && !wasActive && this.ctx) {
      this.duckCombatSfx();
    }
  }

  isBossActive(): boolean {
    return this.bgm.isBossActive();
  }

  /**
   * Softly muffles BGM with a warm lowpass filter + gentle attenuation during pause or modal overlays.
   */
  setBgmMuffled(muffled: boolean): void {
    this.bgm.setBgmMuffled(muffled);
  }

  isBgmMuffled(): boolean {
    return this.bgm.isBgmMuffled();
  }

  /**
   * Sets the active dungeon side-room acoustic profile (hub, sanctuary, treasure, curio, lair).
   */
  setRoomAcoustics(profile: DungeonRoomAcoustics): void {
    this.bgm.setRoomAcoustics(profile);
  }

  getRoomAcoustics(): DungeonRoomAcoustics {
    return this.bgm.getRoomAcoustics();
  }

  /**
   * Pre-fetches and decodes a biome's BGM in the background (e.g. while in Kitchen or selecting on Stage Map)
   * so entering the dungeon starts the acoustic MP3 immediately without procedural fallback flash.
   */
  preloadBiomeBgm(biomeId: BiomeId): void {
    this.bgm.preloadBiomeBgm(biomeId);
  }

  /** Pre-fetches and decodes the Boss encounter BGM on demand when entering Layer 4. */
  preloadBossBgm(): void {
    this.bgm.preloadBossBgm();
  }

  /** Clears transient BGM fetch/decode failure records so tracks can retry immediately (e.g. on network recovery). */
  resetFailedBgmLoads(): void {
    this.bgm.resetFailedBgmLoads();
  }

  suspend(): void {
    this.clearCombatDuck();
    this.clearBossDefeatSweep();
    this.bgm.onContextSuspended();
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {});
    }
  }

  resume(): void {
    const ctx = this.ctx;
    const state = ctx?.state as string | undefined;
    if (ctx && (state === 'suspended' || state === 'interrupted') && !this.muted) {
      void ctx
        .resume()
        .then(() => {
          if (this.ctx !== ctx || ctx.state !== 'running' || this.muted) {
            return;
          }
          this.bgm.onContextResumed(ctx.currentTime);
          if (this.bgmEnabled && this.bgm.getSceneMusicMode() !== 'none') {
            this.bgm.syncLoop();
          }
        })
        .catch(() => {});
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
          if (this.bgmEnabled && this.bgm.getSceneMusicMode() !== 'none') {
            this.bgm.syncLoop();
          }
        })
        .catch(() => {
          // If iOS Safari refuses to resume an interrupted context, rebuild cleanly
          this.rebuildContext();
        });
    }
    if (this.bgmEnabled && this.bgm.getSceneMusicMode() !== 'none' && !this.bgm.hasActiveBgm()) {
      this.bgm.syncLoop();
    }
  }

  private resetContextNodes(): void {
    this.clearCombatDuck();
    this.clearBossDefeatSweep();
    this.voiceStates.clear();
    this.bgm.onContextReset();
    this.ctx = null;
    this.masterBus = null;
    this.sfxBus = null;
    this.sfxUserVolumeGain = null;
    this.sfxLimiter = null;
    this.combatPlayerBus = null;
    this.combatSoftFilter = null;
    this.combatDuckGain = null;
    this.threatAlertBus = null;
    this.lootUiBus = null;
    this.bgmBus = null;
    this.bgmBreathGain = null;
    this.bgmSceneGain = null;
    this.bgmRoomHighpass = null;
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
    if (fresh && this.bgmEnabled && this.bgm.getSceneMusicMode() !== 'none') {
      this.bgm.syncLoop();
    }
  }

  /**
   * Smoothly crossfades/transitions BGM between Title, Kitchen, Dungeon biomes, Result, and silence.
   */
  setSceneMusic(mode: BgmSceneMode, biomeId: BiomeId = 'fungal_foyer'): void {
    if (mode !== this.bgm.getSceneMusicMode()) {
      this.resetComboStreaks();
      this.clearBossDefeatSweep();
    }
    this.bgm.setSceneMusic(mode, biomeId);
  }

  getSceneMusicMode(): BgmSceneMode {
    return this.bgm.getSceneMusicMode();
  }

  play(kind: SfxKind, options?: PlaySfxOptions): void {
    const sfxScale = this.masterVolume * this.sfxVolume;
    if (this.muted || sfxScale <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Ensure BGM resumes cleanly once browser unlocks AudioContext on interaction
    this.bgm.ensureRunningOnInteraction();

    const now = ctx.currentTime;
    // Per-key micro-cooldown & concurrent voice cap protection (critical cues bypass dropping)
    if (!this.tryAcquireSfxVoice(kind, now * 1000)) {
      return;
    }

    const pan = clampPan(options?.pan);
    const basePitch =
      typeof options?.pitchScale === 'number' && Number.isFinite(options.pitchScale)
        ? Math.max(0.5, Math.min(2.0, options.pitchScale))
        : 1;
    const volScale =
      typeof options?.volumeScale === 'number' && Number.isFinite(options.volumeScale)
        ? Math.max(0.1, Math.min(1.5, options.volumeScale))
        : 1;

    // Humanize repetitive combat/foley sounds with ±5% pitch, ±6% filter & ±8% gain jitter
    const humanize = (range: number = SFX_MIXING_CONFIG.humanize.pitchJitterRange) =>
      basePitch * randRange(1 - range, 1 + range);
    const gainHuman = () =>
      volScale *
      randRange(SFX_MIXING_CONFIG.humanize.gainJitterMin, SFX_MIXING_CONFIG.humanize.gainJitterMax);
    const filterHuman = (range: number = SFX_MIXING_CONFIG.humanize.filterJitterRange) =>
      randRange(1 - range, 1 + range);

    const params: SfxPlayParams = {
      ctx,
      now,
      pan,
      basePitch,
      volScale,
      rawPitchScale: options?.pitchScale,
      weaponId: options?.weaponId,
      trapMaterial: options?.trapMaterial,
      hitTier: options?.hitTier,
      humanize,
      gainHuman,
      filterHuman,
    };

    try {
      if (SfxCombatSynth.handles(kind)) {
        this.combatSfx.play(kind, params);
      } else {
        this.kitchenUiSfx.play(kind, params);
      }
    } catch {
      // Ignore audio autoplay or decode failures cleanly.
    }
  }

  /** Thin forwarding helpers for kitchen ASMR, VIP/Critic cues, and progression milestones. */
  playCookSizzle(options?: PlaySfxOptions): void {
    this.play('cook_sizzle', options);
  }

  playDishReadyBell(options?: PlaySfxOptions): void {
    this.play('cook_complete', options);
  }

  playSpiceSprinkle(options?: PlaySfxOptions): void {
    this.play('season', options);
  }

  playServeDish(options?: PlaySfxOptions): void {
    this.play('serve_dish', options);
  }

  playVipArrive(options?: PlaySfxOptions): void {
    this.play('vip_arrive', options);
  }

  playCriticArrive(options?: PlaySfxOptions): void {
    this.play('critic_arrive', options);
  }

  playCriticPraise(options?: PlaySfxOptions): void {
    this.play('critic_praise', options);
  }

  playSkillUpgrade(options?: PlaySfxOptions): void {
    this.play('skill_upgrade', options);
  }

  playRecipeStarUp(options?: PlaySfxOptions): void {
    this.play('recipe_star_up', options);
  }

  playWeaponMasteryStarUp(options?: PlaySfxOptions): void {
    this.play('weapon_star_up', options);
  }

  playCurioUnlock(options?: PlaySfxOptions): void {
    this.play('curio_unlock', options);
  }

  /** Exposes audio graph diagnostics for tests and debugging. */
  getDiagnostics(): {
    hasContext: boolean;
    hasBuses: boolean;
    hasCompressor: boolean;
    hasSfxSubBuses: boolean;
    hasSfxLimiter: boolean;
    bgmVolume: number;
    sfxVolume: number;
    softCombatSfx: boolean;
    combatDucked: boolean;
    bgmMode: BgmSceneMode;
    bgmBiome: BiomeId;
    urgencyLevel: number;
    bossActive: boolean;
    activeBgmSource: 'none' | 'sampled' | 'procedural';
  } {
    const bgmDiag = this.bgm.getDiagnostics();
    return {
      hasContext: this.ctx !== null,
      hasBuses: this.masterBus !== null && this.sfxBus !== null && this.bgmBus !== null,
      hasCompressor: this.compressor !== null,
      hasSfxSubBuses:
        this.combatPlayerBus !== null && this.threatAlertBus !== null && this.lootUiBus !== null,
      hasSfxLimiter: this.sfxLimiter !== null,
      bgmVolume: this.bgmVolume,
      sfxVolume: this.sfxVolume,
      softCombatSfx: this.softCombatSfx,
      combatDucked: this.combatDucked,
      ...bgmDiag,
    };
  }

  /** Returns currently resident decoded BGM track keys (for telemetry/tests). */
  getDecodedBgmKeys(): readonly string[] {
    return this.bgm.getDecodedBgmKeys();
  }

  /** Returns number of resident decoded PCM BGM AudioBuffers (bounded to kitchen + urgent + boss + 2 recent biomes). */
  getDecodedBgmCount(): number {
    return this.bgm.getDecodedBgmCount();
  }

  /**
   * Stores a decoded BGM AudioBuffer and enforces the PCM memory LRU bound:
   * permanently retains `kitchen`, `urgent`, and `boss`, plus at most `MAX_RESIDENT_BIOME_BGMS` (2) recent biomes.
   */
  storeDecodedBgmBuffer(key: string, buffer: AudioBuffer): void {
    this.bgm.storeDecodedBgmBuffer(key, buffer);
  }

  dispose(): void {
    this.clearCombatDuck();
    this.clearBossDefeatSweep();
    this.voiceStates.clear();
    this.resetComboStreaks();
    this.bgm.dispose();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterBus = null;
    this.sfxBus = null;
    this.sfxUserVolumeGain = null;
    this.sfxLimiter = null;
    this.combatPlayerBus = null;
    this.combatSoftFilter = null;
    this.combatDuckGain = null;
    this.threatAlertBus = null;
    this.lootUiBus = null;
    this.bgmBus = null;
    this.bgmBreathGain = null;
    this.bgmSceneGain = null;
    this.bgmRoomHighpass = null;
    this.bgmFocusFilter = null;
    this.bgmFocusGain = null;
    this.bgmDuckGain = null;
    this.bgmReverbSendGain = null;
    this.reverbInput = null;
    this.compressor = null;
    this.noiseBuffer = null;
  }

  private getSfxSubBusNode(bus: SfxBusChannel): AudioNode | null {
    switch (bus) {
      case 'threatAlert':
        return this.threatAlertBus;
      case 'lootUi':
        return this.lootUiBus;
      default:
        return this.combatPlayerBus;
    }
  }

  private syncBusGains(): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterBus || !this.sfxUserVolumeGain || !this.bgmBus) {
      return;
    }
    const now = ctx.currentTime;
    const masterTarget = this.muted ? 0 : this.masterVolume;
    const sfxTarget = this.sfxVolume;
    const bgmTarget = this.bgmEnabled ? this.bgmVolume : 0;

    try {
      this.masterBus.gain.setTargetAtTime(masterTarget, now, 0.025);
      this.sfxUserVolumeGain.gain.setTargetAtTime(sfxTarget, now, 0.025);
      this.bgmBus.gain.setTargetAtTime(bgmTarget, now, 0.03);
    } catch {
      // Ignore mocked AudioParam errors in headless environments.
    }
  }

  private syncSoftCombatFilter(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const cfg = SFX_MIXING_CONFIG.softCombat;
    const targetHz = this.softCombatSfx ? cfg.softLowpassHz : cfg.normalLowpassHz;
    const targetGain = this.softCombatSfx ? cfg.softGain : cfg.normalGain;

    try {
      if (this.combatSoftFilter && !this.bossDefeatSweepActive) {
        this.combatSoftFilter.frequency.setTargetAtTime(targetHz, now, cfg.transitionTimeConstSec);
      }
      if (this.combatPlayerBus) {
        this.combatPlayerBus.gain.setTargetAtTime(targetGain, now, cfg.transitionTimeConstSec);
      }
    } catch {
      // Ignore mocked AudioParam errors in headless environments.
    }
  }

  /** Smoothly ducks BGM briefly without ever snapping gain discontinuously. */
  private duckBgm(duckRatio: number, holdSec: number): void {
    this.bgm.duck(duckRatio, holdSec);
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
    const sfxUserVolume = ctx.createGain();
    const combatPlayer = ctx.createGain();
    const combatSoftFilter =
      typeof ctx.createBiquadFilter === 'function' ? ctx.createBiquadFilter() : null;
    const combatDuck = ctx.createGain();
    const threatAlert = ctx.createGain();
    const lootUi = ctx.createGain();

    const bgm = ctx.createGain();
    const bgmBreath = ctx.createGain();
    const bgmScene = ctx.createGain();
    const bgmRoomHighpass =
      typeof ctx.createBiquadFilter === 'function' ? ctx.createBiquadFilter() : null;
    const bgmFocusFilter =
      typeof ctx.createBiquadFilter === 'function' ? ctx.createBiquadFilter() : null;
    const bgmFocusGain = ctx.createGain();
    const bgmDuck = ctx.createGain();

    master.gain.value = this.muted ? 0 : this.masterVolume;
    sfxUserVolume.gain.value = this.sfxVolume;
    combatPlayer.gain.value = this.softCombatSfx
      ? SFX_MIXING_CONFIG.softCombat.softGain
      : SFX_MIXING_CONFIG.softCombat.normalGain;
    if (combatSoftFilter) {
      combatSoftFilter.type = 'lowpass';
      combatSoftFilter.frequency.value = this.softCombatSfx
        ? SFX_MIXING_CONFIG.softCombat.softLowpassHz
        : SFX_MIXING_CONFIG.softCombat.normalLowpassHz;
    }
    combatDuck.gain.value = this.combatDucked ? SFX_MIXING_CONFIG.combatDuck.duckGain : 1;
    threatAlert.gain.value = 1;
    lootUi.gain.value = 1;

    bgm.gain.value = this.bgmEnabled ? this.bgmVolume : 0;
    bgmBreath.gain.value = 1;
    bgmScene.gain.value = 1;
    if (bgmRoomHighpass) {
      bgmRoomHighpass.type = 'highpass';
      bgmRoomHighpass.frequency.value = 20;
    }
    if (bgmFocusFilter) {
      bgmFocusFilter.type = 'lowpass';
      bgmFocusFilter.frequency.value = 20000;
    }
    bgmFocusGain.gain.value = 1;
    bgmDuck.gain.value = 1;

    // Master limiter / DynamicsCompressor prevents clipping during chaotic multi-hits
    if (typeof ctx.createDynamicsCompressor === 'function') {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = SFX_MIXING_CONFIG.masterLimiter.thresholdDb;
      comp.knee.value = SFX_MIXING_CONFIG.masterLimiter.kneeDb;
      comp.ratio.value = SFX_MIXING_CONFIG.masterLimiter.ratio;
      comp.attack.value = SFX_MIXING_CONFIG.masterLimiter.attackSec;
      comp.release.value = SFX_MIXING_CONFIG.masterLimiter.releaseSec;
      master.connect(comp);
      comp.connect(ctx.destination);
      this.compressor = comp;
    } else {
      master.connect(ctx.destination);
    }

    // 3 semantic SFX sub-buses -> sfxUserVolumeGain -> soft SFX limiter -> master
    if (combatSoftFilter) {
      combatPlayer.connect(combatSoftFilter);
      combatSoftFilter.connect(combatDuck);
    } else {
      combatPlayer.connect(combatDuck);
    }
    combatDuck.connect(sfxUserVolume);
    threatAlert.connect(sfxUserVolume);
    lootUi.connect(sfxUserVolume);

    if (typeof ctx.createDynamicsCompressor === 'function') {
      const sfxLim = ctx.createDynamicsCompressor();
      sfxLim.threshold.value = SFX_MIXING_CONFIG.sfxLimiter.thresholdDb;
      sfxLim.knee.value = SFX_MIXING_CONFIG.sfxLimiter.kneeDb;
      sfxLim.ratio.value = SFX_MIXING_CONFIG.sfxLimiter.ratio;
      sfxLim.attack.value = SFX_MIXING_CONFIG.sfxLimiter.attackSec;
      sfxLim.release.value = SFX_MIXING_CONFIG.sfxLimiter.releaseSec;
      sfxUserVolume.connect(sfxLim);
      sfxLim.connect(master);
      this.sfxLimiter = sfxLim;
    } else {
      sfxUserVolume.connect(master);
      this.sfxLimiter = null;
    }

    bgmBreath.connect(bgm);
    bgm.connect(bgmScene);
    let bgmChainTail: AudioNode = bgmScene;
    if (bgmRoomHighpass) {
      bgmChainTail.connect(bgmRoomHighpass);
      bgmChainTail = bgmRoomHighpass;
    }
    if (bgmFocusFilter) {
      bgmChainTail.connect(bgmFocusFilter);
      bgmChainTail = bgmFocusFilter;
    }
    bgmChainTail.connect(bgmFocusGain);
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
    this.sfxBus = sfxUserVolume;
    this.sfxUserVolumeGain = sfxUserVolume;
    this.combatPlayerBus = combatPlayer;
    this.combatSoftFilter = combatSoftFilter;
    this.combatDuckGain = combatDuck;
    this.threatAlertBus = threatAlert;
    this.lootUiBus = lootUi;
    this.bgmBus = bgm;
    this.bgmBreathGain = bgmBreath;
    this.bgmSceneGain = bgmScene;
    this.bgmRoomHighpass = bgmRoomHighpass;
    this.bgmFocusFilter = bgmFocusFilter;
    this.bgmFocusGain = bgmFocusGain;
    this.bgmDuckGain = bgmDuck;
    this.bgm.syncFocus();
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
    sfxBus: SfxBusChannel = 'combatPlayer',
  ): AudioNode[] {
    const createdNodes: AudioNode[] = [];
    const targetBus =
      channel === 'bgm'
        ? (this.bgmBus ?? ctx.destination)
        : (this.getSfxSubBusNode(sfxBus) ?? this.sfxUserVolumeGain ?? ctx.destination);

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
    sfxBus: SfxBusChannel = 'combatPlayer',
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

    nodesToCleanup.push(...this.routeToChannel(ctx, gain, channel, pan, reverbSend, sfxBus));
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
    sfxBus: SfxBusChannel = 'combatPlayer',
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

    nodesToCleanup.push(...this.routeToChannel(ctx, gain, channel, pan, 0, sfxBus));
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
