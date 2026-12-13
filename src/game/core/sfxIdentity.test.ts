import { afterEach, describe, expect, it, vi } from 'vitest';
import { BIOMES, WEAPONS } from '@/data';
import {
  BIOME_TRAP_MATERIAL_MAP,
  BOSS_DEFEAT_SWEEP_CONFIG,
  getTrapSfxKind,
  getWeaponSwingSfx,
  resolveSfxBus,
  resolveTrapSfxMaterial,
  resolveWeaponSfxProfile,
  SFX_MIXING_CONFIG,
  SoundManager,
  THREAT_ALERT_SFX_CONFIG,
  TRAP_MECHANIC_MATERIAL_MAP,
  TRAP_SFX_PROFILES,
  type TrapSfxMaterial,
  WEAPON_SFX_PROFILES,
} from './SoundManager';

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
  const oscillators: MockOscillatorNode[] = [];
  const bufferSources: Array<{ start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }> =
    [];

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
    createDynamicsCompressor: vi.fn(() => ({
      threshold: createMockAudioParam(-24),
      knee: createMockAudioParam(30),
      ratio: createMockAudioParam(12),
      attack: createMockAudioParam(0.003),
      release: createMockAudioParam(0.25),
      connect: vi.fn(),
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
    createBufferSource: vi.fn(() => {
      const src = {
        buffer: null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null,
      };
      bufferSources.push(src);
      return src;
    }),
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

  return { mockCtx, gains, filters, oscillators, bufferSources, restoreWindow };
}

describe('Phase 2A SFX Identity: 6-Weapon Profiles, 4-Tier Hits/Kills, Threat/Trap Acoustics & Boss Sweep', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('defines distinct acoustic profiles for all 6 weapons in src/data/weapons.ts with safe fallbacks', () => {
    expect(WEAPONS.length).toBe(6);

    const swingKinds = new Set<string>();
    const swingToneStartHz = new Set<number>();

    for (const weapon of WEAPONS) {
      const profile = WEAPON_SFX_PROFILES[weapon.id];
      expect(profile).toBeDefined();
      expect(profile.weaponId).toBe(weapon.id);
      expect(getWeaponSwingSfx(weapon.id)).toBe(profile.swingSfxKind);
      expect(resolveWeaponSfxProfile(weapon.id)).toBe(profile);
      expect(resolveSfxBus(profile.swingSfxKind)).toBe('combatPlayer');

      swingKinds.add(profile.swingSfxKind);
      swingToneStartHz.add(profile.swingTone.startHz);
    }

    // All 6 weapons have distinct swing SFX kinds and distinct tonal centers
    expect(swingKinds.size).toBe(WEAPONS.length);
    expect(swingToneStartHz.size).toBe(WEAPONS.length);

    // Twin Whisks auto-attenuates single-swing base gain by 15%–20% for rapid combo comfort
    expect(WEAPON_SFX_PROFILES.twin_whisks.swingGainScale).toBeGreaterThanOrEqual(0.8);
    expect(WEAPON_SFX_PROFILES.twin_whisks.swingGainScale).toBeLessThanOrEqual(0.85);

    // Skewer Lance includes a soft lowpass flame whoosh tail (<=850 Hz, no highpass sizzle)
    const lanceTail = WEAPON_SFX_PROFILES.skewer_lance.swingTail;
    expect(lanceTail?.kind).toBe('noise');
    if (lanceTail?.kind === 'noise') {
      expect(lanceTail.filterType).toBe('lowpass');
      expect(lanceTail.startHz).toBeLessThanOrEqual(850);
      expect(lanceTail.endHz).toBeLessThanOrEqual(850);
      expect(lanceTail.durationSec).toBeGreaterThanOrEqual(0.035);
      expect(lanceTail.durationSec).toBeLessThanOrEqual(0.055);
    }

    // Zero white noise on iron_spatula, twin_whisks, and starlight_ladle
    expect(WEAPON_SFX_PROFILES.iron_spatula.swingNoise.gain).toBe(0);
    expect(WEAPON_SFX_PROFILES.twin_whisks.swingNoise.gain).toBe(0);
    expect(WEAPON_SFX_PROFILES.starlight_ladle.swingNoise.gain).toBe(0);

    // Hard acoustic redline: all weapon & trap noise filter frequencies must stay <= 1200 Hz and never use highpass
    for (const weapon of WEAPONS) {
      const p = WEAPON_SFX_PROFILES[weapon.id];
      expect(p.swingNoise.filterType).not.toBe('highpass');
      expect(p.swingNoise.startHz).toBeLessThanOrEqual(1200);
      expect(p.swingNoise.endHz).toBeLessThanOrEqual(1200);
      if (p.swingTail?.kind === 'noise') {
        expect(p.swingTail.filterType).not.toBe('highpass');
        expect(p.swingTail.startHz).toBeLessThanOrEqual(1200);
        expect(p.swingTail.endHz).toBeLessThanOrEqual(1200);
      }
      expect(p.hitColor.noiseFilterType).not.toBe('highpass');
      expect(p.hitColor.noiseStartHz).toBeLessThanOrEqual(1200);
      expect(p.hitColor.noiseEndHz).toBeLessThanOrEqual(1200);
    }
    for (const prof of Object.values(TRAP_SFX_PROFILES)) {
      expect(prof.noiseFilterType).not.toBe('highpass');
      expect(prof.noiseStartHz).toBeLessThanOrEqual(1200);
      expect(prof.noiseEndHz).toBeLessThanOrEqual(1200);
    }

    // Starlight Ladle includes dual harmonic crystal overtone layers (<=1500 Hz)
    expect(WEAPON_SFX_PROFILES.starlight_ladle.swingTail?.kind).toBe('tone');
    expect(WEAPON_SFX_PROFILES.starlight_ladle.swingSecondHarmonic).toBeDefined();

    // Unknown weapon ID or undefined safely falls back to iron_spatula without throwing
    expect(resolveWeaponSfxProfile(undefined)).toBe(WEAPON_SFX_PROFILES.iron_spatula);
    expect(resolveWeaponSfxProfile('nonexistent_utensil')).toBe(WEAPON_SFX_PROFILES.iron_spatula);
    expect(getWeaponSwingSfx('nonexistent_utensil')).toBe(
      WEAPON_SFX_PROFILES.iron_spatula.swingSfxKind,
    );
  });

  it('plays all 6 weapon swings/hits and handles no-arg or unknown context safely without throwing', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const env = createMockAudioEnvironment();
    const sound = new SoundManager();

    try {
      let t = 1.0;
      for (const weapon of WEAPONS) {
        env.mockCtx.currentTime = t;
        const oscBefore = env.oscillators.length;
        sound.play(getWeaponSwingSfx(weapon.id), { weaponId: weapon.id });
        expect(env.oscillators.length).toBeGreaterThan(oscBefore);

        t += 0.1;
        env.mockCtx.currentTime = t;
        const hitOscBefore = env.oscillators.length;
        sound.play('hit', { weaponId: weapon.id, hitTier: 'normal_hit' });
        expect(env.oscillators.length).toBeGreaterThan(hitOscBefore);
        t += 0.1;
      }

      // Backward-compatible no-arg and unknown weaponId / trapMaterial calls never throw
      expect(() => {
        env.mockCtx.currentTime = t + 0.2;
        sound.play('swing');
        sound.play('hit');
        sound.play('crit');
        sound.play('kill');
        sound.play('kill_elite');
        sound.play('trap_trigger');
        sound.play('swing', { weaponId: 'unknown_weapon_id' });
        sound.play('hit', { weaponId: 'unknown_weapon_id' });
        sound.play('trap_trigger', { trapMaterial: 'unknown_material' });
      }).not.toThrow();
    } finally {
      sound.dispose();
      env.restoreWindow();
    }
  });

  it('supports 4-tier hit/kill layering, strict 240–300ms threat alert throttling, and 8-biome trap material coverage', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const env = createMockAudioEnvironment();
    const sound = new SoundManager();

    try {
      // 1) Tier 1 (hit) vs Tier 2 (crit): crit layers extra sub-punch + metallic shimmer oscillators
      env.mockCtx.currentTime = 1.0;
      const beforeHit = env.oscillators.length;
      sound.play('hit', { weaponId: 'iron_spatula', hitTier: 'normal_hit' });
      const hitOscCount = env.oscillators.length - beforeHit;

      env.mockCtx.currentTime = 1.2;
      const beforeCrit = env.oscillators.length;
      sound.play('crit', { weaponId: 'iron_spatula', hitTier: 'crit_hit' });
      const critOscCount = env.oscillators.length - beforeCrit;
      expect(critOscCount).toBeGreaterThan(hitOscCount);

      // Tier 3 (normal kill) adds rising ingredient-pop bubble layer on combatPlayer
      expect(resolveSfxBus('kill')).toBe('combatPlayer');
      env.mockCtx.currentTime = 1.4;
      const beforeKill = env.oscillators.length;
      sound.play('kill', { hitTier: 'normal_kill' });
      expect(env.oscillators.length - beforeKill).toBeGreaterThanOrEqual(2);

      // Tier 4 (golden elite kill) routes to lootUi and is critical (never dropped under burst)
      expect(resolveSfxBus('kill_elite')).toBe('lootUi');
      expect(SFX_MIXING_CONFIG.criticalSfxKinds).toContain('kill_elite');
      for (let i = 0; i < 5; i += 1) {
        expect(sound.tryAcquireSfxVoice('kill_elite', 2000)).toBe(true);
      }
      const beforeElite = env.oscillators.length;
      sound.play('kill_elite', { hitTier: 'elite_kill' });
      // 3-note major triad + 2 scattered coin chimes = 5 oscillators
      expect(env.oscillators.length - beforeElite).toBe(5);

      // 2) Enemy threat alerts route to threatAlert and enforce 240–300ms cooldown + maxVoices=2
      expect(resolveSfxBus('threat_melee')).toBe('threatAlert');
      expect(resolveSfxBus('threat_ranged')).toBe('threatAlert');
      expect(THREAT_ALERT_SFX_CONFIG.cooldownMs).toBeGreaterThanOrEqual(240);
      expect(THREAT_ALERT_SFX_CONFIG.cooldownMs).toBeLessThanOrEqual(300);
      expect(THREAT_ALERT_SFX_CONFIG.maxVoices).toBe(2);

      const cd = THREAT_ALERT_SFX_CONFIG.cooldownMs;
      const win = THREAT_ALERT_SFX_CONFIG.activeWindowMs;
      expect(sound.tryAcquireSfxVoice('threat_melee', 3000)).toBe(true);
      // Inside micro-cooldown -> blocked
      expect(sound.tryAcquireSfxVoice('threat_melee', 3000 + cd - 1)).toBe(false);
      // Second voice after cooldown -> allowed
      expect(sound.tryAcquireSfxVoice('threat_melee', 3000 + cd)).toBe(true);
      // Third voice inside activeWindowMs even after cooldown -> blocked by maxVoices=2
      expect(3000 + cd * 2 - 3000).toBeLessThan(win);
      expect(sound.tryAcquireSfxVoice('threat_melee', 3000 + cd * 2)).toBe(false);
      // Once first voice expires past activeWindowMs -> allowed again
      expect(sound.tryAcquireSfxVoice('threat_melee', 3000 + win)).toBe(true);

      // 3) All 8 biomes & all trap mechanics map cleanly to distinct TRAP_SFX_PROFILES
      expect(BIOMES.length).toBe(8);
      for (const biome of BIOMES) {
        const biomeMaterial = BIOME_TRAP_MATERIAL_MAP[biome.id];
        expect(biomeMaterial).toBeDefined();
        expect(TRAP_SFX_PROFILES[biomeMaterial]).toBeDefined();

        const mechanicMaterial = TRAP_MECHANIC_MATERIAL_MAP[biome.trap.mechanic];
        expect(mechanicMaterial).toBeDefined();
        expect(resolveTrapSfxMaterial(biome.trap.mechanic)).toBe(mechanicMaterial);
        expect(getTrapSfxKind(biome.trap.mechanic)).toBe(
          TRAP_SFX_PROFILES[mechanicMaterial].sfxKind,
        );
      }

      // Verify all 6 trap materials have distinct noise center frequencies and synthesize cleanly
      const trapMaterials = Object.keys(TRAP_SFX_PROFILES) as TrapSfxMaterial[];
      expect(trapMaterials.length).toBe(6);
      const noiseStarts = new Set(trapMaterials.map((m) => TRAP_SFX_PROFILES[m].noiseStartHz));
      expect(noiseStarts.size).toBe(trapMaterials.length);

      let trapTime = 5.0;
      for (const mat of trapMaterials) {
        env.mockCtx.currentTime = trapTime;
        const oscBefore = env.oscillators.length;
        sound.play(TRAP_SFX_PROFILES[mat].sfxKind, { trapMaterial: mat });
        expect(env.oscillators.length).toBeGreaterThan(oscBefore);
        trapTime += 0.25;
      }
    } finally {
      sound.dispose();
      env.restoreWindow();
    }
  });

  it('sweeps combatPlayer lowpass on triggerBossDefeatSweep, restores correctly for both softCombatSfx modes, and cleans up timers on scene change/dispose', () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const env = createMockAudioEnvironment();
    const sound = new SoundManager();

    try {
      sound.unlock();
      const combatSoftFilter = env.filters[0]!;

      // Mode 1: softCombatSfx = false -> sweeps to 650Hz, then restores to normalLowpassHz
      expect(sound.isSoftCombatSfxEnabled()).toBe(false);
      expect(resolveSfxBus('boss_defeat')).toBe('threatAlert');
      expect(SFX_MIXING_CONFIG.criticalSfxKinds).toContain('boss_defeat');

      const oscBefore = env.oscillators.length;
      sound.triggerBossDefeatSweep();
      expect(sound.isBossDefeatSweepActive()).toBe(true);
      expect(env.oscillators.length).toBeGreaterThan(oscBefore);
      expect(combatSoftFilter.frequency.setTargetAtTime).toHaveBeenLastCalledWith(
        BOSS_DEFEAT_SWEEP_CONFIG.sweepLowpassHz,
        expect.any(Number),
        BOSS_DEFEAT_SWEEP_CONFIG.attackTimeConstSec,
      );
      expect(vi.getTimerCount()).toBe(1);

      vi.advanceTimersByTime(BOSS_DEFEAT_SWEEP_CONFIG.holdMs + 5);
      expect(sound.isBossDefeatSweepActive()).toBe(false);
      expect(combatSoftFilter.frequency.setTargetAtTime).toHaveBeenLastCalledWith(
        SFX_MIXING_CONFIG.softCombat.normalLowpassHz,
        expect.any(Number),
        BOSS_DEFEAT_SWEEP_CONFIG.releaseTimeConstSec,
      );
      expect(vi.getTimerCount()).toBe(0);

      // Mode 2: softCombatSfx = true -> sweeps to 650Hz, then restores to softLowpassHz (NOT normalLowpassHz!)
      sound.setSoftCombatSfx(true);
      sound.triggerBossDefeatSweep();
      expect(sound.isBossDefeatSweepActive()).toBe(true);
      expect(combatSoftFilter.frequency.setTargetAtTime).toHaveBeenLastCalledWith(
        BOSS_DEFEAT_SWEEP_CONFIG.sweepLowpassHz,
        expect.any(Number),
        BOSS_DEFEAT_SWEEP_CONFIG.attackTimeConstSec,
      );

      vi.advanceTimersByTime(BOSS_DEFEAT_SWEEP_CONFIG.holdMs + 5);
      expect(sound.isBossDefeatSweepActive()).toBe(false);
      expect(combatSoftFilter.frequency.setTargetAtTime).toHaveBeenLastCalledWith(
        SFX_MIXING_CONFIG.softCombat.softLowpassHz,
        expect.any(Number),
        BOSS_DEFEAT_SWEEP_CONFIG.releaseTimeConstSec,
      );
      expect(vi.getTimerCount()).toBe(0);

      // Scene change mid-sweep cancels pending timer cleanly (disable BGM to isolate sweep timer)
      sound.setBgmEnabled(false);
      sound.setSceneMusic('dungeon', 'fungal_foyer');
      sound.triggerBossDefeatSweep();
      expect(sound.isBossDefeatSweepActive()).toBe(true);
      expect(vi.getTimerCount()).toBe(1);
      sound.setSceneMusic('kitchen');
      expect(sound.isBossDefeatSweepActive()).toBe(false);
      expect(vi.getTimerCount()).toBe(0);

      // dispose() mid-sweep cancels pending timer cleanly with zero leaks
      sound.triggerBossDefeatSweep();
      expect(sound.isBossDefeatSweepActive()).toBe(true);
      expect(vi.getTimerCount()).toBe(1);
      sound.dispose();
      expect(sound.isBossDefeatSweepActive()).toBe(false);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      sound.dispose();
      env.restoreWindow();
    }
  });

  it('degrades triggerBossDefeatSweep and new combat SFX safely to zero-timer no-op in headless Node', () => {
    vi.useFakeTimers();
    const sound = new SoundManager();

    expect(() => {
      sound.triggerBossDefeatSweep();
      sound.play('kill_elite');
      sound.play('threat_melee');
      sound.play('threat_ranged');
      sound.play('trap_fire');
      sound.play('boss_defeat');
      expect(sound.isBossDefeatSweepActive()).toBe(false);
      sound.dispose();
    }).not.toThrow();

    expect(vi.getTimerCount()).toBe(0);
  });

  it('caps shield_block oscillator frequencies <= 1350 Hz and lowpass <= 1500 Hz with zero highpass filters even at high pitchScale', () => {
    vi.spyOn(Math, 'random').mockReturnValue(1);
    const env = createMockAudioEnvironment();
    const sound = new SoundManager();

    try {
      sound.unlock();
      const pitchScales = [0.96, 1.0, 1.35, 1.8];
      let t = 2.0;

      for (const pitchScale of pitchScales) {
        env.mockCtx.currentTime = t;
        const oscStart = env.oscillators.length;
        const filterStart = env.filters.length;

        sound.play('shield_block', { pitchScale, volumeScale: 0.65 });

        const newOscs = env.oscillators.slice(oscStart);
        const newFilters = env.filters.slice(filterStart);

        expect(newOscs.length).toBeGreaterThanOrEqual(3);
        for (const osc of newOscs) {
          const scheduledFreqs: number[] = [
            ...osc.frequency.setValueAtTime.mock.calls.map((c) => Number(c[0])),
            ...osc.frequency.exponentialRampToValueAtTime.mock.calls.map((c) => Number(c[0])),
            ...osc.frequency.linearRampToValueAtTime.mock.calls.map((c) => Number(c[0])),
          ];
          expect(scheduledFreqs.length).toBeGreaterThan(0);
          for (const hz of scheduledFreqs) {
            expect(hz).toBeLessThanOrEqual(1350);
          }
        }

        expect(newFilters.some((f) => f.type === 'highpass')).toBe(false);
        const lowpassFilters = newFilters.filter((f) => f.type === 'lowpass');
        expect(lowpassFilters.length).toBeGreaterThanOrEqual(3);
        for (const lp of lowpassFilters) {
          const lpFreqs = lp.frequency.setValueAtTime.mock.calls.map((c) => Number(c[0]));
          const maxHz = lpFreqs.length > 0 ? Math.max(...lpFreqs) : lp.frequency.value;
          expect(maxHz).toBeLessThanOrEqual(1500);
        }

        t += 0.25;
      }
    } finally {
      sound.dispose();
      env.restoreWindow();
    }
  });
});
