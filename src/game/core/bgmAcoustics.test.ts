import { afterEach, describe, expect, it, vi } from 'vitest';
import { BGM_TRACKS, type BgmTrackSpec, DEFAULT_BGM_TRACK_BEATS } from '@/data';
import {
  type BgmInputNodes,
  BgmPlayer,
  type BgmPlayerHost,
  computeBgmEntryOffsetSec,
  computeBgmHalfBeatSec,
  type DungeonRoomAcoustics,
  KITCHEN_BREATHING_CONFIG,
  MENU_BGM_FOCUS_PROFILE,
  ROOM_ACOUSTICS_PROFILES,
  ROOM_ACOUSTICS_TIME_CONST_SEC,
} from './BgmPlayer';
import { SoundManager } from './SoundManager';

interface MockAudioParam {
  value: number;
  setValueAtTime: ReturnType<typeof vi.fn>;
  setTargetAtTime: ReturnType<typeof vi.fn>;
  exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
  cancelScheduledValues: ReturnType<typeof vi.fn>;
  setValueCurveAtTime: ReturnType<typeof vi.fn>;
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
    exponentialRampToValueAtTime: vi.fn((v: number) => {
      param.value = v;
      return param;
    }),
    cancelScheduledValues: vi.fn(() => param),
    setValueCurveAtTime: vi.fn(() => param),
  };
  return param;
}

function createMockGainNode(initial = 1) {
  return {
    gain: createMockAudioParam(initial),
    connect: vi.fn(),
    disconnect: vi.fn(),
  };
}

function createMockFilterNode(type: BiquadFilterType, initialHz: number) {
  return {
    type,
    frequency: createMockAudioParam(initialHz),
    Q: createMockAudioParam(1),
    connect: vi.fn(),
    disconnect: vi.fn(),
  };
}

function createMockBgmHarness() {
  const createdSources: Array<{
    buffer: AudioBuffer | null;
    loop: boolean;
    loopStart: number;
    loopEnd: number;
    playbackRate: MockAudioParam;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    onended: (() => void) | null;
  }> = [];

  const mockNodes = {
    bgmBus: createMockGainNode(1),
    bgmBreathGain: createMockGainNode(1),
    bgmSceneGain: createMockGainNode(1),
    bgmRoomHighpass: createMockFilterNode('highpass', ROOM_ACOUSTICS_PROFILES.hub.highpassHz),
    bgmFocusFilter: createMockFilterNode('lowpass', ROOM_ACOUSTICS_PROFILES.hub.lowpassHz),
    bgmFocusGain: createMockGainNode(ROOM_ACOUSTICS_PROFILES.hub.roomGain),
    bgmDuckGain: createMockGainNode(1),
    bgmReverbSendGain: createMockGainNode(ROOM_ACOUSTICS_PROFILES.hub.reverbSend),
  };

  const mockCtx = {
    state: 'running' as AudioContextState,
    currentTime: 10,
    destination: {},
    createGain: vi.fn(() => createMockGainNode(1)),
    createBiquadFilter: vi.fn(() => createMockFilterNode('lowpass', 20000)),
    createBufferSource: vi.fn(() => {
      const src = {
        buffer: null as AudioBuffer | null,
        loop: false,
        loopStart: 0,
        loopEnd: 0,
        playbackRate: createMockAudioParam(1),
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null as (() => void) | null,
      };
      createdSources.push(src);
      return src;
    }),
  } as unknown as AudioContext;

  let playbackEnabled = true;
  let audible = true;
  const playTone = vi.fn();
  const playNoiseBurst = vi.fn();

  const host: BgmPlayerHost = {
    getContext: () => mockCtx,
    getBgmInputNodes: () => mockNodes as unknown as BgmInputNodes,
    getNoiseBuffer: () => null,
    playTone,
    playNoiseBurst,
    isPlaybackEnabled: () => playbackEnabled,
    isAudible: () => audible,
  };

  const player = new BgmPlayer(host);

  return {
    player,
    mockCtx,
    mockNodes,
    createdSources,
    playTone,
    playNoiseBurst,
    setPlaybackEnabled: (v: boolean) => {
      playbackEnabled = v;
    },
    setAudible: (v: boolean) => {
      audible = v;
    },
  };
}

describe('BGM Beat Config, Duration-Budget LRU, Room Acoustics & Kitchen Breathing', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('defines explicit beats metadata on all 11 tracks and computes half-beat durations for 32-beat and 128-beat specs', () => {
    const allTracks = Object.values(BGM_TRACKS);
    expect(allTracks.length).toBe(11);
    for (const track of allTracks) {
      const beats = track.beats ?? 0;
      expect(beats).toBeGreaterThanOrEqual(DEFAULT_BGM_TRACK_BEATS);
      expect(beats % 4).toBe(0);
      expect(track.loopDurationSec).toBeGreaterThan(0);
      if (track.entryBeats) {
        for (const entryBeat of track.entryBeats) {
          expect(entryBeat).toBeGreaterThanOrEqual(0);
          expect(entryBeat).toBeLessThan(beats);
          expect(entryBeat % 4).toBe(0);
        }
      }
    }

    // Kitchen + 8 biome tracks expose bar-aligned entryBeats for phrase alternation
    const alternatingKeys: ReadonlyArray<BgmTrackSpec['key']> = [
      'kitchen',
      'fungal',
      'seafood',
      'jungle',
      'candy',
      'volcano',
      'freezer',
      'honey',
      'starlight',
    ];
    for (const key of alternatingKeys) {
      expect(BGM_TRACKS[key].entryBeats?.length ?? 0).toBeGreaterThanOrEqual(2);
    }

    // 32-beat 120 BPM track (16s loop) -> 1 beat = 0.5s -> half-beat = 0.25s
    const shortBeats = DEFAULT_BGM_TRACK_BEATS;
    const shortLoopSec = shortBeats * (60 / 120);
    expect(computeBgmHalfBeatSec(shortLoopSec, shortBeats)).toBeCloseTo(0.25, 6);

    // 128-beat 120 BPM long MP3 (64s loop) -> half-beat is still 0.25s (not 64/64 = 1.0s)
    const longBeats = DEFAULT_BGM_TRACK_BEATS * 4;
    const longLoopSec = longBeats * (60 / 120);
    expect(computeBgmHalfBeatSec(longLoopSec, longBeats)).toBeCloseTo(0.25, 6);

    // Bar-aligned entry offset alternates cleanly across all configured entryBeats
    const kitchenSpec = BGM_TRACKS.kitchen;
    const kitchenBeats = kitchenSpec.beats ?? DEFAULT_BGM_TRACK_BEATS;
    const kitchenEntries = kitchenSpec.entryBeats ?? [0];
    for (let cursor = 0; cursor < kitchenEntries.length; cursor += 1) {
      const expectedSec = (kitchenEntries[cursor]! / kitchenBeats) * kitchenSpec.loopDurationSec;
      expect(
        computeBgmEntryOffsetSec(kitchenSpec, 0, kitchenSpec.loopDurationSec, cursor),
      ).toBeCloseTo(expectedSec, 6);
    }
  });

  it('evicts oldest non-active biome buffer when total biome duration exceeds MAX_RESIDENT_BIOME_DURATION_SEC while preserving 2-biome cache for short buffers', () => {
    const sound = new SoundManager();
    const shortBuf = { duration: 16, numberOfChannels: 2, sampleRate: 44100 } as AudioBuffer;

    sound.storeDecodedBgmBuffer('kitchen', shortBuf);
    sound.storeDecodedBgmBuffer('urgent', shortBuf);
    sound.storeDecodedBgmBuffer('boss', shortBuf);
    sound.storeDecodedBgmBuffer('fungal', shortBuf);
    sound.storeDecodedBgmBuffer('seafood', shortBuf);

    // Short buffers (32s total <= MAX_RESIDENT_BIOME_DURATION_SEC) retain MAX_RESIDENT_BIOME_BGMS biomes + 3 permanent tracks
    expect(sound.getDecodedBgmCount()).toBe(3 + BgmPlayer.MAX_RESIDENT_BIOME_BGMS);
    expect(sound.getDecodedBgmKeys()).toContain('fungal');
    expect(sound.getDecodedBgmKeys()).toContain('seafood');

    // Long buffers (> MAX_RESIDENT_BIOME_DURATION_SEC combined) evict oldest biome down to 1 resident biome
    const longDurationSec = Math.ceil(BgmPlayer.MAX_RESIDENT_BIOME_DURATION_SEC * 0.65);
    const longBuf = {
      duration: longDurationSec,
      numberOfChannels: 2,
      sampleRate: 44100,
    } as AudioBuffer;

    sound.storeDecodedBgmBuffer('jungle', longBuf);
    sound.storeDecodedBgmBuffer('volcano', longBuf);

    const keys = sound.getDecodedBgmKeys();
    expect(keys).toContain('kitchen');
    expect(keys).toContain('urgent');
    expect(keys).toContain('boss');
    expect(keys).toContain('volcano');
    expect(keys).not.toContain('jungle');
    expect(sound.getDecodedBgmCount()).toBe(4);

    sound.dispose();
    expect(sound.getDecodedBgmCount()).toBe(0);
  });

  it('applies all room acoustics profiles with smooth ramps, respects bgmMuffled and bossActive priority, and resets on leaving dungeon', () => {
    vi.useFakeTimers();
    const { player, mockNodes } = createMockBgmHarness();

    player.setSceneMusic('dungeon', 'fungal_foyer');
    expect(player.getRoomAcoustics()).toBe('hub');

    const profilesToCheck: readonly DungeonRoomAcoustics[] = [
      'sanctuary',
      'sanctuary_cleared',
      'treasure',
      'curio',
      'lair',
      'hub',
    ];

    for (const room of profilesToCheck) {
      player.setRoomAcoustics(room);
      expect(player.getRoomAcoustics()).toBe(room);
      expect(player.getEffectiveRoomAcoustics()).toBe(room);
      const spec = ROOM_ACOUSTICS_PROFILES[room];
      expect(mockNodes.bgmFocusFilter.frequency.setTargetAtTime).toHaveBeenLastCalledWith(
        spec.lowpassHz,
        expect.any(Number),
        ROOM_ACOUSTICS_TIME_CONST_SEC,
      );
      expect(mockNodes.bgmRoomHighpass.frequency.setTargetAtTime).toHaveBeenLastCalledWith(
        spec.highpassHz,
        expect.any(Number),
        ROOM_ACOUSTICS_TIME_CONST_SEC,
      );
      expect(mockNodes.bgmFocusGain.gain.setTargetAtTime).toHaveBeenLastCalledWith(
        spec.roomGain,
        expect.any(Number),
        ROOM_ACOUSTICS_TIME_CONST_SEC,
      );
      if (room !== 'hub') {
        expect(mockNodes.bgmReverbSendGain.gain.setTargetAtTime).toHaveBeenLastCalledWith(
          spec.reverbSend,
          expect.any(Number),
          ROOM_ACOUSTICS_TIME_CONST_SEC,
        );
      }
    }

    // Sanctuary keeps hub BGM completely unchanged (no lowpass muffle, gain drop, reverb shift, or ambient bed)
    expect(ROOM_ACOUSTICS_PROFILES.sanctuary).toEqual(ROOM_ACOUSTICS_PROFILES.hub);
    expect(ROOM_ACOUSTICS_PROFILES.sanctuary_cleared).toEqual(ROOM_ACOUSTICS_PROFILES.hub);

    // Pause/modal attenuation lowers gain cleanly without lowpass muffling, and restores active room on close
    player.setRoomAcoustics('treasure');
    player.setBgmMuffled(true);
    expect(mockNodes.bgmFocusFilter.frequency.value).toBe(MENU_BGM_FOCUS_PROFILE.lowpassHz);
    expect(mockNodes.bgmFocusGain.gain.value).toBe(MENU_BGM_FOCUS_PROFILE.gain);
    player.setBgmMuffled(false);
    expect(mockNodes.bgmFocusFilter.frequency.value).toBe(
      ROOM_ACOUSTICS_PROFILES.treasure.lowpassHz,
    );
    expect(mockNodes.bgmFocusGain.gain.value).toBe(ROOM_ACOUSTICS_PROFILES.treasure.roomGain);

    // Boss encounter overrides room acoustics back to crisp 'hub', and leaving Boss restores it
    player.setRoomAcoustics('treasure');
    player.setBossActive(true);
    expect(player.getEffectiveRoomAcoustics()).toBe('hub');
    expect(mockNodes.bgmFocusFilter.frequency.value).toBe(ROOM_ACOUSTICS_PROFILES.hub.lowpassHz);
    expect(mockNodes.bgmRoomHighpass.frequency.value).toBe(ROOM_ACOUSTICS_PROFILES.hub.highpassHz);
    player.setBossActive(false);
    expect(player.getEffectiveRoomAcoustics()).toBe('treasure');
    expect(mockNodes.bgmRoomHighpass.frequency.value).toBe(
      ROOM_ACOUSTICS_PROFILES.treasure.highpassHz,
    );

    // Leaving dungeon automatically resets room acoustics to 'hub'
    player.setSceneMusic('kitchen');
    expect(player.getRoomAcoustics()).toBe('hub');

    player.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps Kitchen BGM looping seamlessly without breathing volume dip or ambient bed interruption', () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.2);
    const { player, mockNodes, playTone, playNoiseBurst } = createMockBgmHarness();

    // Title, Result & Kitchen modes must NOT schedule breathing dip timers
    player.setSceneMusic('title');
    expect(vi.getTimerCount()).toBe(0);
    player.setSceneMusic('result');
    expect(vi.getTimerCount()).toBe(0);

    player.setSceneMusic('kitchen');
    expect(vi.getTimerCount()).toBe(0);
    expect(player.isKitchenBreathingActive()).toBe(false);

    const cyclesBeforePause =
      BGM_TRACKS.kitchen.loopDurationSec >= KITCHEN_BREATHING_CONFIG.longLoopThresholdSec
        ? KITCHEN_BREATHING_CONFIG.longLoopCyclesBeforePause
        : KITCHEN_BREATHING_CONFIG.shortLoopCyclesBeforePause;
    const waitBeforeBreathMs = Math.round(
      BGM_TRACKS.kitchen.loopDurationSec * cyclesBeforePause * 1000,
    );
    vi.advanceTimersByTime(waitBeforeBreathMs + 5000);

    // Kitchen BGM stays at full volume (1.0) across loop boundaries with no dip or ambient bed
    expect(player.isKitchenBreathingActive()).toBe(false);
    expect(mockNodes.bgmBreathGain.gain.value).toBeCloseTo(1, 4);
    expect(playTone).not.toHaveBeenCalled();
    expect(playNoiseBurst).not.toHaveBeenCalled();

    // Muffle, suspend/resume, and scene switches leave zero leaked breathing timers
    player.setBgmMuffled(true);
    expect(vi.getTimerCount()).toBe(0);
    player.setBgmMuffled(false);
    expect(vi.getTimerCount()).toBe(0);

    player.onContextSuspended();
    expect(vi.getTimerCount()).toBe(0);
    player.onContextResumed(12);
    expect(vi.getTimerCount()).toBe(0);

    player.setSceneMusic('dungeon', 'fungal_foyer');
    expect(player.isKitchenBreathingActive()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);

    // Sanctuary keeps BGM unchanged with no ambient bed timers
    player.setRoomAcoustics('sanctuary');
    expect(vi.getTimerCount()).toBe(0);
    player.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps sampled BGM playbackRate strictly at 1.0x and safely no-ops in headless SoundManager', () => {
    vi.useFakeTimers();
    const sound = new SoundManager();
    sound.setSceneMusic('dungeon', 'fungal_foyer');
    sound.setRoomAcoustics('sanctuary');
    expect(sound.getRoomAcoustics()).toBe('sanctuary');
    sound.setSceneMusic('kitchen');
    expect(sound.getRoomAcoustics()).toBe('hub');
    // Headless SoundManager (no AudioContext) leaks zero timers
    expect(vi.getTimerCount()).toBe(0);
    sound.dispose();

    // Verify sampled BGM playbackRate is strictly 1.0x
    const { player, createdSources } = createMockBgmHarness();
    const mockBuf = {
      duration: BGM_TRACKS.fungal.loopDurationSec,
      numberOfChannels: 2,
      sampleRate: 44100,
      getChannelData: () => new Float32Array(44100),
    } as unknown as AudioBuffer;
    player.storeDecodedBgmBuffer('fungal', mockBuf);
    // Simulate browser window presence briefly so syncLoop starts sampled BGM
    const prevWindow = globalThis.window;
    (globalThis as unknown as { window: Record<string, unknown> }).window = {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    try {
      player.setSceneMusic('dungeon', 'fungal_foyer');
      expect(createdSources.length).toBeGreaterThan(0);
      expect(createdSources[0]!.playbackRate.setValueAtTime).toHaveBeenCalledWith(
        1,
        expect.any(Number),
      );
      expect(createdSources[0]!.playbackRate.value).toBe(1);
    } finally {
      player.dispose();
      if (prevWindow === undefined) {
        delete (globalThis as unknown as { window?: unknown }).window;
      } else {
        (globalThis as unknown as { window: unknown }).window = prevWindow;
      }
    }
  });

  it('removes source from fadingSampleSources when stop() throws during fade-out', () => {
    const { player, createdSources } = createMockBgmHarness();
    const mockBuf = {
      duration: BGM_TRACKS.fungal.loopDurationSec,
      numberOfChannels: 2,
      sampleRate: 44100,
      getChannelData: () => new Float32Array(44100),
    } as unknown as AudioBuffer;
    player.storeDecodedBgmBuffer('fungal', mockBuf);

    const prevWindow = globalThis.window;
    (globalThis as unknown as { window: Record<string, unknown> }).window = {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    try {
      player.setSceneMusic('dungeon', 'fungal_foyer');
      expect(createdSources.length).toBeGreaterThan(0);
      const activeSrc = createdSources[0]!;
      activeSrc.stop.mockImplementation(() => {
        throw new Error('InvalidStateError');
      });

      // Store urgent buffer (kept resident in dungeon) and trigger immediate crossfade while stop() throws
      player.storeDecodedBgmBuffer('urgent', mockBuf);
      player.setUrgency(1);

      const fadingSet = (player as unknown as { fadingSampleSources: Set<AudioBufferSourceNode> })
        .fadingSampleSources;
      expect(activeSrc.stop).toHaveBeenCalled();
      expect(fadingSet.size).toBe(0);
      expect(activeSrc.disconnect).toHaveBeenCalled();
    } finally {
      player.dispose();
      if (prevWindow === undefined) {
        delete (globalThis as unknown as { window?: unknown }).window;
      } else {
        (globalThis as unknown as { window: unknown }).window = prevWindow;
      }
    }
  });

  it('aborts hung BGM fetch after timeout, clears loadingBgmTracks, and records failed attempt', async () => {
    vi.useFakeTimers();
    const { player, mockCtx } = createMockBgmHarness();
    (mockCtx as unknown as { decodeAudioData: ReturnType<typeof vi.fn> }).decodeAudioData = vi.fn();

    const prevFetch = globalThis.fetch;
    const prevWindow = globalThis.window;
    (globalThis as unknown as { window: Record<string, unknown> }).window = {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };

    const hangingFetch = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const abortErr = new Error('The operation was aborted.');
            abortErr.name = 'AbortError';
            reject(abortErr);
          });
        }),
    );
    globalThis.fetch = hangingFetch as unknown as typeof fetch;

    try {
      player.preloadBiomeBgm('fungal_foyer');
      const internal = player as unknown as {
        loadingBgmTracks: Set<string>;
        failedBgmAttempts: Map<string, { count: number; retryAfterMs: number }>;
      };
      expect(internal.loadingBgmTracks.has('fungal')).toBe(true);

      await vi.advanceTimersByTimeAsync(BgmPlayer.BGM_FETCH_TIMEOUT_MS);
      expect(internal.loadingBgmTracks.has('fungal')).toBe(false);
      expect(internal.failedBgmAttempts.get('fungal')?.count).toBe(1);
    } finally {
      player.dispose();
      globalThis.fetch = prevFetch;
      if (prevWindow === undefined) {
        delete (globalThis as unknown as { window?: unknown }).window;
      } else {
        (globalThis as unknown as { window: unknown }).window = prevWindow;
      }
    }
  });

  it('defers bgm.onContextResumed in SoundManager.resume() until ctx.resume() resolves to running', async () => {
    const sound = new SoundManager();
    let resolveResume!: () => void;
    const resumePromise = new Promise<void>((resolve) => {
      resolveResume = resolve;
    });
    const fakeCtx = {
      state: 'suspended' as AudioContextState,
      currentTime: 5,
      resume: vi.fn(() => resumePromise),
      close: vi.fn(async () => {}),
    };
    const internal = sound as unknown as {
      ctx: typeof fakeCtx | null;
      bgm: BgmPlayer;
    };
    internal.ctx = fakeCtx;
    const onContextResumedSpy = vi.spyOn(internal.bgm, 'onContextResumed');

    sound.resume();
    // Must NOT read stale currentTime synchronously while suspended
    expect(onContextResumedSpy).not.toHaveBeenCalled();

    // Context finishes resuming with updated currentTime
    fakeCtx.state = 'running';
    fakeCtx.currentTime = 42.5;
    resolveResume();
    await Promise.resolve();
    await Promise.resolve();

    expect(onContextResumedSpy).toHaveBeenCalledTimes(1);
    expect(onContextResumedSpy).toHaveBeenCalledWith(42.5);
    sound.dispose();
  });
});
