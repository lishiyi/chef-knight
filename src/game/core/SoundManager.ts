import { DEFAULT_BGM_VOLUME, DEFAULT_MASTER_VOLUME, DEFAULT_SFX_VOLUME } from '@/config/constants';
import type { BiomeId } from '@/data';
import { BgmPlayer, type BgmSceneMode, type DungeonRoomAcoustics } from './BgmPlayer';
import {
  type CombatSfxKind,
  getEnemyDeathSfx,
  getWeaponSwingSfx,
  SfxCombatSynth,
} from './SfxCombatSynth';
import { type KitchenUiSfxKind, SfxKitchenUiSynth } from './SfxKitchenUiSynth';

export type { BgmSceneMode, CombatSfxKind, DungeonRoomAcoustics, KitchenUiSfxKind };
export { getEnemyDeathSfx, getWeaponSwingSfx };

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

export interface PlaySfxOptions {
  /** Stereo pan from -1 (left) to +1 (right), clamped to [-0.82, 0.82]. */
  readonly pan?: number;
  /** Optional pitch multiplier (e.g. escalating timer tick pitch). */
  readonly pitchScale?: number;
  /** Optional gain multiplier (0..1.5). */
  readonly volumeScale?: number;
}

export interface SfxPlayParams {
  readonly ctx: AudioContext;
  readonly now: number;
  readonly pan: number;
  readonly basePitch: number;
  readonly volScale: number;
  readonly rawPitchScale: number | undefined;
  readonly humanize: (range?: number) => number;
  readonly gainHuman: () => number;
}

export interface SfxSynthHost {
  getContext(): AudioContext | null;
  getSfxDestination(): AudioNode | null;
  getNoiseBuffer(): AudioBuffer | null;
  isAudible(): boolean;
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
    playTone: (...args) => this.tone(...args),
    playNoiseBurst: (...args) => this.noiseBurst(...args),
    isPlaybackEnabled: () => !this.muted && this.bgmEnabled,
    isAudible: () => !this.muted && this.bgmEnabled && this.masterVolume * this.bgmVolume > 0.001,
  });

  private readonly sfxHost: SfxSynthHost = {
    getContext: () => this.ctx,
    getSfxDestination: () => this.sfxBus ?? this.ctx?.destination ?? null,
    getNoiseBuffer: () => this.noiseBuffer,
    isAudible: () => !this.muted && this.masterVolume * this.sfxVolume > 0.001,
    playTone: (...args) => this.tone(...args),
    playNoiseBurst: (...args) => this.noiseBurst(...args),
    duckBgm: (duckRatio, holdSec) => this.duckBgm(duckRatio, holdSec),
    getComboPitchMultiplier: (group, nowSec) => this.getComboPitchMultiplier(group, nowSec),
  };

  private readonly combatSfx = new SfxCombatSynth(this.sfxHost);
  private readonly kitchenUiSfx = new SfxKitchenUiSynth(this.sfxHost);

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

    const params: SfxPlayParams = {
      ctx,
      now,
      pan,
      basePitch,
      volScale,
      rawPitchScale: options?.pitchScale,
      humanize,
      gainHuman,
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
