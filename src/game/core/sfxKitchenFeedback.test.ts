import { afterEach, describe, expect, it, vi } from 'vitest';
import { KITCHEN_SFX_CONFIG, resolveSfxBus, type SfxKind, SoundManager } from './SoundManager';

interface MockAudioParam {
  value: number;
  setValueAtTime: ReturnType<typeof vi.fn>;
  setTargetAtTime: ReturnType<typeof vi.fn>;
  linearRampToValueAtTime: ReturnType<typeof vi.fn>;
  exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
  cancelScheduledValues: ReturnType<typeof vi.fn>;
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

interface MockFilterNode {
  type: BiquadFilterType;
  frequency: MockAudioParam;
  Q: MockAudioParam;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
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
  const oscillators: MockOscillatorNode[] = [];
  const filters: MockFilterNode[] = [];

  const mockCtx = {
    state: 'running' as AudioContextState,
    currentTime: 1.0,
    sampleRate: 44100,
    destination: { kind: 'destination' },
    close: vi.fn(() => Promise.resolve()),
    suspend: vi.fn(() => Promise.resolve()),
    resume: vi.fn(() => Promise.resolve()),
    createGain: vi.fn(() => ({
      gain: createMockAudioParam(1),
      connect: vi.fn((dest: unknown) => dest),
      disconnect: vi.fn(),
    })),
    createBiquadFilter: vi.fn(() => {
      const node: MockFilterNode = {
        type: 'lowpass',
        frequency: createMockAudioParam(20000),
        Q: createMockAudioParam(1),
        connect: vi.fn((dest: unknown) => dest),
        disconnect: vi.fn(),
      };
      filters.push(node);
      return node;
    }),
    createDynamicsCompressor: vi.fn(() => ({
      threshold: createMockAudioParam(-24),
      knee: createMockAudioParam(30),
      ratio: createMockAudioParam(12),
      attack: createMockAudioParam(0.003),
      release: createMockAudioParam(0.25),
      connect: vi.fn((dest: unknown) => dest),
      disconnect: vi.fn(),
    })),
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

  return { mockCtx, oscillators, filters, restoreWindow };
}

describe('Phase 2B: Kitchen ASMR, VIP/Critic Cues & Progression Celebration SFX', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('climbs skill-tree upgrade pitch along the pentatonic ladder, clamps at cap, and resets on idle/scene change/dispose', () => {
    const sound = new SoundManager();
    const { pentatonicMultipliers, resetWindowSec } = KITCHEN_SFX_CONFIG.skillTreeCombo;
    const stepSec = resetWindowSec * 0.25;

    // 1) Pure ladder progression across every configured pentatonic step
    let t = 5.0;
    for (let i = 0; i < pentatonicMultipliers.length; i += 1) {
      expect(sound.getSkillUpgradePitchMultiplier(t)).toBeCloseTo(pentatonicMultipliers[i]!, 6);
      t += stepSec;
    }

    // 2) Further rapid upgrades clamp at the top multiplier without turning shrill
    const maxMult = pentatonicMultipliers[pentatonicMultipliers.length - 1]!;
    expect(sound.getSkillUpgradePitchMultiplier(t)).toBeCloseTo(maxMult, 6);
    expect(sound.getSkillUpgradePitchMultiplier(t + stepSec)).toBeCloseTo(maxMult, 6);

    // 3) Silence beyond resetWindowSec resets back to root step 0
    const afterIdle = t + stepSec + resetWindowSec + 0.05;
    expect(sound.getSkillUpgradePitchMultiplier(afterIdle)).toBeCloseTo(
      pentatonicMultipliers[0]!,
      6,
    );

    // 4) Scene transition resets streak back to step 0
    expect(sound.getSkillUpgradePitchMultiplier(afterIdle + 0.2)).toBeCloseTo(
      pentatonicMultipliers[1]!,
      6,
    );
    sound.setSceneMusic('kitchen');
    expect(sound.getSkillUpgradePitchMultiplier(afterIdle + 0.3)).toBeCloseTo(
      pentatonicMultipliers[0]!,
      6,
    );

    // 5) dispose() resets streak back to step 0
    expect(sound.getSkillUpgradePitchMultiplier(afterIdle + 0.5)).toBeCloseTo(
      pentatonicMultipliers[1]!,
      6,
    );
    sound.dispose();
    expect(sound.getSkillUpgradePitchMultiplier(afterIdle + 0.6)).toBeCloseTo(
      pentatonicMultipliers[0]!,
      6,
    );
  });

  it('synthesizes ascending frequencies on consecutive playSkillUpgrade() calls and resets after idle window', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const env = createMockAudioEnvironment();
    const sound = new SoundManager();

    try {
      const { baseFreqHz, pentatonicMultipliers, resetWindowSec } =
        KITCHEN_SFX_CONFIG.skillTreeCombo;
      const recordedPrimaryFreqs: number[] = [];

      env.mockCtx.currentTime = 2.0;
      for (let i = 0; i < pentatonicMultipliers.length + 1; i += 1) {
        const before = env.oscillators.length;
        sound.playSkillUpgrade();
        const primaryOsc = env.oscillators[before]!;
        const startHz = primaryOsc.frequency.setValueAtTime.mock.calls[0]![0] as number;
        recordedPrimaryFreqs.push(startHz);
        env.mockCtx.currentTime += 0.2;
      }

      // Strictly climbs up to the cap, then stays clamped
      for (let i = 0; i < pentatonicMultipliers.length; i += 1) {
        expect(recordedPrimaryFreqs[i]!).toBeCloseTo(baseFreqHz * pentatonicMultipliers[i]!, 3);
      }
      expect(recordedPrimaryFreqs[pentatonicMultipliers.length]!).toBeCloseTo(
        baseFreqHz * pentatonicMultipliers[pentatonicMultipliers.length - 1]!,
        3,
      );

      // After idle window, frequency resets back to root baseFreqHz
      env.mockCtx.currentTime += resetWindowSec + 0.1;
      const beforeReset = env.oscillators.length;
      sound.playSkillUpgrade();
      const resetHz = env.oscillators[beforeReset]!.frequency.setValueAtTime.mock
        .calls[0]![0] as number;
      expect(resetHz).toBeCloseTo(baseFreqHz, 3);
    } finally {
      sound.dispose();
      env.restoreWindow();
    }
  });

  it('throttles simultaneous multi-pot dish ready bells and rapid automated serving without stacking', () => {
    const sound = new SoundManager();
    const tCfg = KITCHEN_SFX_CONFIG.throttling;

    // Multi-pot simultaneous dish ready bells on same frame: only 1st acquires voice
    expect(sound.tryAcquireSfxVoice('cook_complete', 1000)).toBe(true);
    expect(sound.tryAcquireSfxVoice('cook_complete', 1000)).toBe(false);
    expect(sound.tryAcquireSfxVoice('cook_complete', 1000 + tCfg.dishReadyCooldownMs - 1)).toBe(
      false,
    );
    // After cooldownMs, 2nd voice acquires cleanly
    expect(sound.tryAcquireSfxVoice('cook_complete', 1000 + tCfg.dishReadyCooldownMs)).toBe(true);

    // Automated goblin waiters rapid serving respects serveDishCooldownMs and maxVoices
    expect(sound.tryAcquireSfxVoice('serve_dish', 2000)).toBe(true);
    expect(sound.tryAcquireSfxVoice('serve_dish', 2000 + tCfg.serveDishCooldownMs - 1)).toBe(false);
    let serveAt = 2000;
    for (let i = 1; i < tCfg.serveDishMaxVoices; i += 1) {
      serveAt += tCfg.serveDishCooldownMs;
      expect(sound.tryAcquireSfxVoice('serve_dish', serveAt)).toBe(true);
    }
    const blockedServeAt = serveAt + tCfg.serveDishCooldownMs;
    if (blockedServeAt - 2000 < tCfg.serveDishActiveWindowMs) {
      expect(sound.tryAcquireSfxVoice('serve_dish', blockedServeAt)).toBe(false);
    }
    expect(sound.tryAcquireSfxVoice('serve_dish', 2000 + tCfg.serveDishActiveWindowMs)).toBe(true);

    // Sizzle, spice sprinkle, VIP, and Critic arrival also honor micro-cooldowns
    expect(sound.tryAcquireSfxVoice('cook_sizzle', 3000)).toBe(true);
    expect(sound.tryAcquireSfxVoice('cook_sizzle', 3000 + tCfg.cookSizzleCooldownMs - 1)).toBe(
      false,
    );
    expect(sound.tryAcquireSfxVoice('vip_arrive', 4000)).toBe(true);
    expect(sound.tryAcquireSfxVoice('vip_arrive', 4000 + tCfg.vipArriveCooldownMs - 1)).toBe(false);
    expect(sound.tryAcquireSfxVoice('critic_arrive', 5000)).toBe(true);
    expect(sound.tryAcquireSfxVoice('critic_arrive', 5000 + tCfg.criticArriveCooldownMs - 1)).toBe(
      false,
    );

    sound.dispose();
  });

  it('routes all kitchen, VIP/Critic, and progression cues through lootUi and synthesizes cleanly with mocked Web Audio', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const env = createMockAudioEnvironment();
    const sound = new SoundManager();

    try {
      const kitchenKinds: readonly SfxKind[] = [
        'ingredient_plop',
        'cook_sizzle',
        'cook_complete',
        'season',
        'serve_dish',
        'vip_arrive',
        'critic_arrive',
        'critic_praise',
        'skill_upgrade',
        'recipe_star_up',
        'weapon_star_up',
        'curio_unlock',
        'upgrade',
        'coin',
      ];
      for (const kind of kitchenKinds) {
        expect(resolveSfxBus(kind)).toBe('lootUi');
      }

      // Pot sizzle, dish ready bell, and spice sprinkle are intentionally muted as safe no-ops
      env.mockCtx.currentTime = 1.0;
      sound.unlock();
      const oscBeforeMuted = env.oscillators.length;
      const filtersBeforeMuted = env.filters.length;
      const bufSourcesBeforeMuted = env.mockCtx.createBufferSource.mock.calls.length;
      sound.playCookSizzle();
      env.mockCtx.currentTime += 1.0;
      sound.playDishReadyBell();
      env.mockCtx.currentTime += 1.0;
      sound.playSpiceSprinkle();
      env.mockCtx.currentTime += 1.0;
      sound.play('season');
      expect(env.oscillators.length).toBe(oscBeforeMuted);
      expect(env.filters.length).toBe(filtersBeforeMuted);
      expect(env.mockCtx.createBufferSource.mock.calls.length).toBe(bufSourcesBeforeMuted);

      // Serve dish, ember stoke, VIP, critic, and 3 star-up cues all emit clean tone nodes without white-noise bursts
      const cues: Array<() => void> = [
        () => sound.playServeDish(),
        () => sound.play('ember_stoke'),
        () => sound.playVipArrive(),
        () => sound.playCriticArrive(),
        () => sound.playCriticPraise(),
        () => sound.playRecipeStarUp(),
        () => sound.playWeaponMasteryStarUp(),
        () => sound.playCurioUnlock(),
      ];
      for (const trigger of cues) {
        env.mockCtx.currentTime += 1.0;
        const oscBefore = env.oscillators.length;
        const bufBefore = env.mockCtx.createBufferSource.mock.calls.length;
        trigger();
        expect(env.oscillators.length).toBeGreaterThan(oscBefore);
        expect(env.mockCtx.createBufferSource.mock.calls.length).toBe(bufBefore);
      }
      // SfxKitchenUiSynth never emits any highpass white-noise bursts across kitchen/UI cues
      const sfxFiltersAfterUnlock = env.filters.slice(filtersBeforeMuted);
      expect(sfxFiltersAfterUnlock.some((f) => f.type === 'highpass')).toBe(false);
    } finally {
      sound.dispose();
      env.restoreWindow();
    }
  });

  it('degrades cleanly to a zero-error no-op in headless Node across all new and legacy methods', () => {
    const sound = new SoundManager();

    expect(() => {
      sound.playCookSizzle();
      sound.playDishReadyBell();
      sound.playSpiceSprinkle();
      sound.playServeDish();
      sound.playVipArrive();
      sound.playCriticArrive();
      sound.playCriticPraise();
      sound.playSkillUpgrade();
      sound.playRecipeStarUp();
      sound.playWeaponMasteryStarUp();
      sound.playCurioUnlock();
      // Legacy API 100% backward compatible
      sound.play('ingredient_plop');
      sound.play('cook_complete');
      sound.play('season');
      sound.play('coin');
      sound.play('upgrade');
      sound.resetSkillUpgradeStreak();
      sound.dispose();
    }).not.toThrow();
  });

  it('ends result_victory cleanly on the resolving C-major chord without a trailing 3-note ascending arpeggio', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const env = createMockAudioEnvironment();
    const sound = new SoundManager();

    try {
      const startTime = 1.0;
      env.mockCtx.currentTime = startTime;
      sound.unlock();
      const oscBefore = env.oscillators.length;

      sound.play('result_victory');

      const victoryOscs = env.oscillators.slice(oscBefore);
      expect(victoryOscs.length).toBeGreaterThan(0);

      const startTimes = victoryOscs.map((osc) => osc.start.mock.calls[0]?.[0] as number);
      // Resolving C-major chord begins at +1.92s/+1.94s
      expect(startTimes.some((t) => t >= startTime + 1.9 && t <= startTime + 2.0)).toBe(true);
      // No extra trailing notes (previously E6/G6/C7 at +2.28s/+2.48s/+2.68s) after the resolving chord
      expect(startTimes.every((t) => t <= startTime + 2.0)).toBe(true);
    } finally {
      sound.dispose();
      env.restoreWindow();
    }
  });
});
