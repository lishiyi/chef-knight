import { DEFAULT_BGM_VOLUME, DEFAULT_MASTER_VOLUME, DEFAULT_SFX_VOLUME } from '@/config/constants';
import type { BiomeId } from '@/data';
import { BgmPlayer, type BgmSceneMode, type DungeonRoomAcoustics } from './BgmPlayer';

export type { BgmSceneMode, DungeonRoomAcoustics };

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
  | 'ember_stoke'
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
  private masterVolume = DEFAULT_MASTER_VOLUME;
  private sfxVolume = DEFAULT_SFX_VOLUME;
  private bgmVolume = DEFAULT_BGM_VOLUME;

  private lastSfxTime: Partial<Record<SfxKind, number>> = {};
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
    playTone: (
      ctx,
      type,
      startFreq,
      endFreq,
      startTime,
      durationSec,
      peakGain,
      channel,
      lowpassHz,
      pan,
      reverbSend,
    ) => {
      this.tone(
        ctx,
        type,
        startFreq,
        endFreq,
        startTime,
        durationSec,
        peakGain,
        channel,
        lowpassHz,
        pan,
        reverbSend,
      );
    },
    playNoiseBurst: (
      ctx,
      startTime,
      durationSec,
      peakGain,
      filterType,
      startHz,
      endHz,
      q,
      pan,
      channel,
    ) => {
      this.noiseBurst(
        ctx,
        startTime,
        durationSec,
        peakGain,
        filterType,
        startHz,
        endHz,
        q,
        pan,
        channel,
      );
    },
    isPlaybackEnabled: () => !this.muted && this.bgmEnabled,
    isAudible: () => !this.muted && this.bgmEnabled && this.masterVolume * this.bgmVolume > 0.001,
  });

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
    this.bgm.setBossActive(active);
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

  /** Clears transient BGM fetch/decode failure records so tracks can retry immediately (e.g. on network recovery). */
  resetFailedBgmLoads(): void {
    this.bgm.resetFailedBgmLoads();
  }

  suspend(): void {
    this.bgm.onContextSuspended();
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
          if (this.bgmEnabled && this.bgm.getSceneMusicMode() !== 'none') {
            this.bgm.syncLoop();
          }
        })
        .catch(() => {});
      this.bgm.onContextResumed(this.ctx.currentTime);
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
    this.bgm.onContextReset();
    this.ctx = null;
    this.masterBus = null;
    this.sfxBus = null;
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
        case 'ember_stoke': {
          // Crisp charcoal bellows flare-up: rising bandpass fire whoosh + ember crackle pop + warm hearth swell
          const p = humanize(0.035) * (options?.pitchScale ?? 1);
          this.noiseBurst(
            ctx,
            now,
            0.16,
            0.085 * volScale,
            'bandpass',
            520 * p,
            1650 * p,
            1.4,
            pan,
          );
          this.noiseBurst(
            ctx,
            now + 0.024,
            0.045,
            0.055 * volScale,
            'highpass',
            2200 * p,
            1350 * p,
            1.1,
            pan,
          );
          this.tone(
            ctx,
            'triangle',
            260 * p,
            440 * p,
            now,
            0.13,
            0.072 * volScale,
            'sfx',
            1500,
            pan,
            0.12,
          );
          this.tone(
            ctx,
            'sine',
            660 * p,
            880 * p,
            now + 0.055,
            0.09,
            0.058 * volScale,
            'sfx',
            2000,
            pan,
            0.14,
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
    const bgmDiag = this.bgm.getDiagnostics();
    return {
      hasContext: this.ctx !== null,
      hasBuses: this.masterBus !== null && this.sfxBus !== null && this.bgmBus !== null,
      hasCompressor: this.compressor !== null,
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
    this.bgm.dispose();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterBus = null;
    this.sfxBus = null;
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
    const sfx = ctx.createGain();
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
    sfx.gain.value = this.sfxVolume;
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
    this.sfxBus = sfx;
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
