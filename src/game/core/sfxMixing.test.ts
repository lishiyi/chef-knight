import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_BGM_VOLUME, DEFAULT_SFX_VOLUME } from '@/config/constants';
import { resolveSfxBus, SFX_MIXING_CONFIG, type SfxKind, SoundManager } from './SoundManager';

interface MockAudioParam {
  value: number;
  setValueAtTime: ReturnType<typeof vi.fn>;
  setTargetAtTime: ReturnType<typeof vi.fn>;
  linearRampToValueAtTime: ReturnType<typeof vi.fn>;
  exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
  cancelScheduledValues: ReturnType<typeof vi.fn>;
}

interface MockGainNode {
  kind: 'gain';
  gain: MockAudioParam;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  connectedTo: unknown[];
}

interface MockFilterNode {
  kind: 'filter';
  type: BiquadFilterType;
  frequency: MockAudioParam;
  Q: MockAudioParam;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  connectedTo: unknown[];
}

interface MockCompressorNode {
  kind: 'compressor';
  threshold: MockAudioParam;
  knee: MockAudioParam;
  ratio: MockAudioParam;
  attack: MockAudioParam;
  release: MockAudioParam;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  connectedTo: unknown[];
}

interface MockOscillatorNode {
  type: OscillatorType;
  frequency: MockAudioParam;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  onended: (() => void) | null;
}

function createMockAudioParam(initial = 1): MockAudioParam {
  const param: MockAudioParam = {
    value: initial,
    setValueAtTime: vi.fn((v: number) => {
      param.value = v;
      return param;
    }),
    setTargetAtTime: vi.fn((v: number) => {
      param.value = v;
      return param;
    }),
    linearRampToValueAtTime: vi.fn((v: number) => {
      param.value = v;
      return param;
    }),
    exponentialRampToValueAtTime: vi.fn((v: number) => {
      param.value = v;
      return param;
    }),
    cancelScheduledValues: vi.fn(() => param),
  };
  return param;
}

function createMockAudioEnvironment() {
  const gains: MockGainNode[] = [];
  const filters: MockFilterNode[] = [];
  const compressors: MockCompressorNode[] = [];
  const oscillators: MockOscillatorNode[] = [];

  const mockCtx = {
    state: 'running' as AudioContextState,
    currentTime: 1.0,
    sampleRate: 44100,
    destination: { kind: 'destination' },
    close: vi.fn(() => Promise.resolve()),
    suspend: vi.fn(() => Promise.resolve()),
    resume: vi.fn(() => Promise.resolve()),
    createGain: vi.fn(() => {
      const node: MockGainNode = {
        kind: 'gain',
        gain: createMockAudioParam(1),
        connectedTo: [],
        connect: vi.fn((dest: unknown) => {
          node.connectedTo.push(dest);
          return dest;
        }),
        disconnect: vi.fn(),
      };
      gains.push(node);
      return node;
    }),
    createBiquadFilter: vi.fn(() => {
      const node: MockFilterNode = {
        kind: 'filter',
        type: 'lowpass',
        frequency: createMockAudioParam(20000),
        Q: createMockAudioParam(1),
        connectedTo: [],
        connect: vi.fn((dest: unknown) => {
          node.connectedTo.push(dest);
          return dest;
        }),
        disconnect: vi.fn(),
      };
      filters.push(node);
      return node;
    }),
    createDynamicsCompressor: vi.fn(() => {
      const node: MockCompressorNode = {
        kind: 'compressor',
        threshold: createMockAudioParam(-24),
        knee: createMockAudioParam(30),
        ratio: createMockAudioParam(12),
        attack: createMockAudioParam(0.003),
        release: createMockAudioParam(0.25),
        connectedTo: [],
        connect: vi.fn((dest: unknown) => {
          node.connectedTo.push(dest);
          return dest;
        }),
        disconnect: vi.fn(),
      };
      compressors.push(node);
      return node;
    }),
    createOscillator: vi.fn(() => {
      const osc: MockOscillatorNode = {
        type: 'sine',
        frequency: createMockAudioParam(440),
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null,
      };
      oscillators.push(osc);
      return osc;
    }),
    createBuffer: vi.fn((channels: number, length: number, sampleRate: number) => {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        duration: length / sampleRate,
        getChannelData: (ch: number) => data[ch]!,
      };
    }),
    createBufferSource: vi.fn(() => ({
      buffer: null,
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
      onended: null,
    })),
    createStereoPanner: vi.fn(() => ({
      pan: createMockAudioParam(0),
      connect: vi.fn(),
      disconnect: vi.fn(),
    })),
  };

  const prevWindow = globalThis.window;
  (globalThis as unknown as { window: Record<string, unknown> }).window = {
    AudioContext: function MockAudioContext() {
      return mockCtx;
    },
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };

  const restoreWindow = () => {
    if (prevWindow === undefined) {
      delete (globalThis as unknown as { window?: unknown }).window;
    } else {
      (globalThis as unknown as { window: unknown }).window = prevWindow;
    }
  };

  return {
    mockCtx,
    gains,
    filters,
    compressors,
    oscillators,
    restoreWindow,
  };
}

describe('SFX Sub-Buses, Soft Limiter, Voice Throttling, Pentatonic Pickups & Hurt Ducking', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('enforces per-key micro-cooldown and concurrent voice caps while never dropping critical cues', () => {
    const sound = new SoundManager();
    const hitRule = SFX_MIXING_CONFIG.voiceLimits.hit;

    // First hit acquires voice at t = 1000ms
    expect(sound.tryAcquireSfxVoice('hit', 1000)).toBe(true);
    // Repeated trigger inside micro-cooldown is dropped
    expect(sound.tryAcquireSfxVoice('hit', 1000 + hitRule.cooldownMs - 1)).toBe(false);

    // Fill remaining concurrent voice slots spaced >= cooldownMs apart within activeWindowMs
    let t = 1000;
    for (let i = 1; i < hitRule.maxVoices; i += 1) {
      t += hitRule.cooldownMs;
      expect(sound.tryAcquireSfxVoice('hit', t)).toBe(true);
    }

    // Next trigger even after cooldownMs is blocked by concurrent voice cap within activeWindowMs
    const blockedAt = t + hitRule.cooldownMs;
    expect(blockedAt - 1000).toBeLessThan(hitRule.activeWindowMs);
    expect(sound.tryAcquireSfxVoice('hit', blockedAt)).toBe(false);

    // Once earliest voice ages past activeWindowMs, voice acquisition recovers cleanly
    const recoveredAt = 1000 + hitRule.activeWindowMs;
    expect(sound.tryAcquireSfxVoice('hit', recoveredAt)).toBe(true);

    // Critical cues (hurt, shield_block, result_victory, upgrade, achievement, etc.) are never dropped
    for (const criticalKind of SFX_MIXING_CONFIG.criticalSfxKinds) {
      for (let burst = 0; burst < 6; burst += 1) {
        expect(sound.tryAcquireSfxVoice(criticalKind, 2000)).toBe(true);
      }
    }

    sound.dispose();
  });

  it('escalates loot pickup and coin pitch along the major pentatonic scale, caps at top step, and resets on idle/scene change/dispose', () => {
    const sound = new SoundManager();
    const { multipliers, windowSec } = SFX_MIXING_CONFIG.lootPentatonic;
    const stepSec = windowSec * 0.25;

    // Escalate through every pentatonic step for 'pickup'
    let nowSec = 10.0;
    for (let i = 0; i < multipliers.length; i += 1) {
      expect(sound.getComboPitchMultiplier('pickup', nowSec)).toBeCloseTo(multipliers[i]!, 6);
      nowSec += stepSec;
    }

    // Additional rapid pickups (8+ consecutive) stay clamped at the top multiplier 5/3 (<=1.67)
    const maxMult = multipliers[multipliers.length - 1]!;
    expect(maxMult).toBeCloseTo(5 / 3, 6);
    expect(maxMult).toBeLessThanOrEqual(1.67);
    for (let extra = 0; extra < 5; extra += 1) {
      expect(sound.getComboPitchMultiplier('pickup', nowSec)).toBeCloseTo(maxMult, 6);
      nowSec += stepSec;
    }

    // Silence longer than windowSec resets back to root (index 0)
    const afterIdleSec = nowSec + windowSec + 0.05;
    expect(sound.getComboPitchMultiplier('pickup', afterIdleSec)).toBeCloseTo(multipliers[0]!, 6);

    // Coin pickups also follow the pentatonic ladder and reset on scene change
    expect(sound.getComboPitchMultiplier('coin', 20.0)).toBeCloseTo(multipliers[0]!, 6);
    expect(sound.getComboPitchMultiplier('coin', 20.2)).toBeCloseTo(multipliers[1]!, 6);
    sound.setSceneMusic('kitchen');
    expect(sound.getComboPitchMultiplier('coin', 20.3)).toBeCloseTo(multipliers[0]!, 6);

    // dispose() resets streak back to index 0
    expect(sound.getComboPitchMultiplier('pickup', 30.0)).toBeCloseTo(multipliers[0]!, 6);
    expect(sound.getComboPitchMultiplier('pickup', 30.2)).toBeCloseTo(multipliers[1]!, 6);
    sound.dispose();
    expect(sound.getComboPitchMultiplier('pickup', 30.3)).toBeCloseTo(multipliers[0]!, 6);

    // Synthesized pickup frequencies remain hard-clamped <= 1350 Hz even after 8+ rapid pickups
    vi.spyOn(Math, 'random').mockReturnValue(1.0);
    const env = createMockAudioEnvironment();
    const synthSound = new SoundManager();
    try {
      let tSec = 1.0;
      for (let i = 0; i < 9; i += 1) {
        env.mockCtx.currentTime = tSec;
        synthSound.play('pickup');
        tSec += 0.08;
      }
      expect(env.oscillators.length).toBeGreaterThanOrEqual(5);
      for (const osc of env.oscillators) {
        const startHz = osc.frequency.setValueAtTime.mock.calls[0]![0] as number;
        const endHz = osc.frequency.exponentialRampToValueAtTime.mock.calls[0]![0] as number;
        expect(startHz).toBeLessThanOrEqual(1350);
        expect(endHz).toBeLessThanOrEqual(1350);
      }
    } finally {
      synthSound.dispose();
      env.restoreWindow();
    }
  });

  it('ducks combatPlayer on player hurt/shield_block, restores after holdMs, resets safely on re-trigger, and cleans up timers on suspend/dispose', () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const env = createMockAudioEnvironment();
    const sound = new SoundManager();

    try {
      // Trigger player hurt to initialize audio graph and duck combatPlayer sub-bus
      sound.play('hurt');
      expect(sound.isCombatSfxDucked()).toBe(true);
      expect(sound.getDiagnostics().combatDucked).toBe(true);
      expect(sound.getDiagnostics().hasSfxSubBuses).toBe(true);
      expect(sound.getDiagnostics().hasSfxLimiter).toBe(true);

      // Verify SFX soft limiter parameters match SFX_MIXING_CONFIG.sfxLimiter
      expect(env.compressors.length).toBeGreaterThanOrEqual(2);
      const sfxLimiter = env.compressors[1]!;
      expect(sfxLimiter.threshold.value).toBe(SFX_MIXING_CONFIG.sfxLimiter.thresholdDb);
      expect(sfxLimiter.knee.value).toBe(SFX_MIXING_CONFIG.sfxLimiter.kneeDb);
      expect(sfxLimiter.ratio.value).toBe(SFX_MIXING_CONFIG.sfxLimiter.ratio);
      expect(sfxLimiter.attack.value).toBe(SFX_MIXING_CONFIG.sfxLimiter.attackSec);
      expect(sfxLimiter.release.value).toBe(SFX_MIXING_CONFIG.sfxLimiter.releaseSec);

      // combatDuckGain is gain index 4 (master=0, sfxUserVolume=1, combatPlayer=2, combatDuck=3)
      const combatDuckGain = env.gains[3]!;
      expect(combatDuckGain.gain.setTargetAtTime).toHaveBeenLastCalledWith(
        SFX_MIXING_CONFIG.combatDuck.duckGain,
        expect.any(Number),
        SFX_MIXING_CONFIG.combatDuck.attackTimeConstSec,
      );

      // Re-triggering hurt partway through extends hold window without leaking extra timers
      vi.advanceTimersByTime(Math.floor(SFX_MIXING_CONFIG.combatDuck.holdMs * 0.6));
      expect(sound.isCombatSfxDucked()).toBe(true);
      sound.play('shield_block');
      expect(vi.getTimerCount()).toBe(1);

      // Advance past holdMs -> recovers smoothly to 1.0
      vi.advanceTimersByTime(SFX_MIXING_CONFIG.combatDuck.holdMs + 5);
      expect(sound.isCombatSfxDucked()).toBe(false);
      expect(combatDuckGain.gain.setTargetAtTime).toHaveBeenLastCalledWith(
        1.0,
        expect.any(Number),
        SFX_MIXING_CONFIG.combatDuck.releaseTimeConstSec,
      );
      expect(vi.getTimerCount()).toBe(0);

      // suspend() during active duck immediately clears pending timer & restores state
      sound.play('hurt');
      expect(sound.isCombatSfxDucked()).toBe(true);
      expect(vi.getTimerCount()).toBe(1);
      sound.suspend();
      expect(sound.isCombatSfxDucked()).toBe(false);
      expect(vi.getTimerCount()).toBe(0);

      // dispose() during active duck clears pending timer cleanly
      sound.play('hurt');
      expect(vi.getTimerCount()).toBe(1);
      sound.dispose();
      expect(sound.isCombatSfxDucked()).toBe(false);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      sound.dispose();
      env.restoreWindow();
    }
  });

  it('supports soft combat SFX filtering, independent BGM/SFX volume clamping, diagnostics, and organic pitch/filter jitter', () => {
    const env = createMockAudioEnvironment();
    const sound = new SoundManager();

    try {
      // Initial defaults & clamping (<0, >1, NaN, Infinity)
      expect(sound.getBgmVolume()).toBe(DEFAULT_BGM_VOLUME);
      expect(sound.getSfxVolume()).toBe(DEFAULT_SFX_VOLUME);
      expect(sound.isSoftCombatSfxEnabled()).toBe(false);

      sound.setBgmVolume(-0.4);
      expect(sound.getBgmVolume()).toBe(0);
      sound.setBgmVolume(2.5);
      expect(sound.getBgmVolume()).toBe(1);
      sound.setBgmVolume(Number.NaN);
      expect(sound.getBgmVolume()).toBe(0);
      sound.setBgmVolume(0.65);
      expect(sound.getBgmVolume()).toBeCloseTo(0.65, 6);

      sound.setSfxVolume(-1);
      expect(sound.getSfxVolume()).toBe(0);
      sound.setSfxVolume(1.8);
      expect(sound.getSfxVolume()).toBe(1);
      sound.setSfxVolume(Number.POSITIVE_INFINITY);
      expect(sound.getSfxVolume()).toBe(0);
      sound.setSfxVolume(0.8);
      expect(sound.getSfxVolume()).toBeCloseTo(0.8, 6);

      expect(sound.getVolumes()).toMatchObject({ bgm: 0.65, sfx: 0.8 });

      // Initialize audio graph via unlock and toggle softCombatSfx
      sound.unlock();
      const combatPlayerBus = env.gains[2]!;
      const threatAlertBus = env.gains[4]!;
      const lootUiBus = env.gains[5]!;
      const combatSoftFilter = env.filters[0]!;

      sound.setSoftCombatSfx(true);
      expect(sound.isSoftCombatSfxEnabled()).toBe(true);
      expect(combatSoftFilter.frequency.setTargetAtTime).toHaveBeenLastCalledWith(
        SFX_MIXING_CONFIG.softCombat.softLowpassHz,
        expect.any(Number),
        SFX_MIXING_CONFIG.softCombat.transitionTimeConstSec,
      );
      expect(combatPlayerBus.gain.setTargetAtTime).toHaveBeenLastCalledWith(
        SFX_MIXING_CONFIG.softCombat.softGain,
        expect.any(Number),
        SFX_MIXING_CONFIG.softCombat.transitionTimeConstSec,
      );
      // threatAlert and lootUi remain 100% transparent
      expect(threatAlertBus.gain.value).toBe(1);
      expect(lootUiBus.gain.value).toBe(1);

      sound.setSoftCombatSfx(false);
      expect(sound.isSoftCombatSfxEnabled()).toBe(false);
      expect(combatSoftFilter.frequency.setTargetAtTime).toHaveBeenLastCalledWith(
        SFX_MIXING_CONFIG.softCombat.normalLowpassHz,
        expect.any(Number),
        SFX_MIXING_CONFIG.softCombat.transitionTimeConstSec,
      );
      expect(combatPlayerBus.gain.setTargetAtTime).toHaveBeenLastCalledWith(
        SFX_MIXING_CONFIG.softCombat.normalGain,
        expect.any(Number),
        SFX_MIXING_CONFIG.softCombat.transitionTimeConstSec,
      );

      // Diagnostics include both legacy fields and new read-only mixing fields
      const diag = sound.getDiagnostics();
      expect(diag).toMatchObject({
        hasContext: true,
        hasBuses: true,
        hasCompressor: true,
        hasSfxSubBuses: true,
        hasSfxLimiter: true,
        bgmVolume: 0.65,
        sfxVolume: 0.8,
        softCombatSfx: false,
        combatDucked: false,
      });

      // Semantic bus resolution
      expect(resolveSfxBus('swing')).toBe('combatPlayer');
      expect(resolveSfxBus('hit')).toBe('combatPlayer');
      expect(resolveSfxBus('hurt')).toBe('threatAlert');
      expect(resolveSfxBus('shield_block')).toBe('threatAlert');
      expect(resolveSfxBus('pickup')).toBe('lootUi');
      expect(resolveSfxBus('coin')).toBe('lootUi');

      // Organic micro-jitter varies swing pitch across distinct random rolls
      const randSpy = vi.spyOn(Math, 'random').mockReturnValue(0.0);
      env.mockCtx.currentTime = 2.0;
      sound.play('swing');
      const lowSwingFreq = env.oscillators[env.oscillators.length - 1]!.frequency.setValueAtTime
        .mock.calls[0]![0] as number;

      randSpy.mockReturnValue(1.0);
      env.mockCtx.currentTime = 2.0 + SFX_MIXING_CONFIG.voiceLimits.swing.cooldownMs / 1000 + 0.01;
      sound.play('swing');
      const highSwingFreq = env.oscillators[env.oscillators.length - 1]!.frequency.setValueAtTime
        .mock.calls[0]![0] as number;

      const expectedRatio =
        (1 + SFX_MIXING_CONFIG.humanize.pitchJitterRange) /
        (1 - SFX_MIXING_CONFIG.humanize.pitchJitterRange);
      expect(highSwingFreq / lowSwingFreq).toBeCloseTo(expectedRatio, 4);
    } finally {
      sound.dispose();
      env.restoreWindow();
    }
  });

  it('degrades cleanly to a zero-error, zero-timer no-op across the full API in headless Node', () => {
    vi.useFakeTimers();
    const sound = new SoundManager();

    const allKinds: readonly SfxKind[] = [
      'swing',
      'hit',
      'crit',
      'kill',
      'pickup',
      'coin',
      'hurt',
      'shield_block',
      'lightning',
      'rolling_pin',
      'hammer',
      'cook_complete',
      'ui_click',
      'result_victory',
    ];

    expect(() => {
      sound.setSoftCombatSfx(true);
      sound.setBgmVolume(0.5);
      sound.setSfxVolume(0.75);
      sound.setBossActive(true);
      for (const kind of allKinds) {
        sound.play(kind, { pan: 0.25, pitchScale: 1.0, volumeScale: 1.0 });
      }
      sound.suspend();
      sound.resume();
      sound.unlock();
      expect(sound.getDiagnostics().hasContext).toBe(false);
      expect(sound.getDiagnostics().hasSfxSubBuses).toBe(false);
      expect(sound.getDiagnostics().softCombatSfx).toBe(true);
      sound.dispose();
    }).not.toThrow();

    expect(vi.getTimerCount()).toBe(0);
  });
});
