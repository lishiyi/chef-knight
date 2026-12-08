# AUDIO_PLAN.md — chef-knight

Execute **ONE Session per fresh AGY chat**. First run `git pull --rebase origin main`. Commit & push to `main` after local verification, then stop.

---

## Session 1: Extract `BgmPlayer` from `SoundManager` (Zero-Behavior-Change Refactor)
- **Goal**: Split all BGM playback, caching, crossfade, focus/muffle filtering, transition stingers, and procedural BGM fallback out of `SoundManager.ts` (~95.6 KB) into `src/game/core/BgmPlayer.ts`, keeping `SoundManager` as a thin BGM facade + SFX synthesizer.
- **Allowed Files (Scope Guard)**:
  - `src/game/core/BgmPlayer.ts` (new)
  - `src/game/core/SoundManager.ts` (delegate BGM internals to `BgmPlayer`; do NOT alter any SFX synthesis logic)
  - `src/game/core/index.ts` (only if re-exporting types is needed)
  - `AGENTS.md` (add `BgmPlayer.ts` to Architecture Map and update `SoundManager.ts` size note in the large-file rule per Section 5)
- **Strict Compatibility Contract**:
  - Keep ALL existing public methods, types, and static constants on `SoundManager` identical (`BgmSceneMode`, `MAX_RESIDENT_BIOME_BGMS`, `MAX_BGM_LOAD_RETRIES`, `BGM_RETRY_COOLDOWN_MS`, `setSceneMusic`, `getSceneMusicMode`, `setUrgency`, `getUrgency`, `setBossActive`, `isBossActive`, `setBgmMuffled`, `isBgmMuffled`, `preloadBiomeBgm`, `resetFailedBgmLoads`, `getDiagnostics`, `getDecodedBgmKeys`, `getDecodedBgmCount`, `storeDecodedBgmBuffer`, `suspend`, `resume`, `dispose`, volume/mute setters).
  - Preserve exact Web Audio node graph (`bgmBus -> bgmSceneGain -> bgmFocusFilter -> bgmFocusGain -> bgmDuckGain -> masterBus`, plus dynamic `bgmReverbSendGain` into shared room reverb). Pass a minimal host interface (`getContext`, `getBgmInputNodes`, `getNoiseBuffer`, `playTone`, `playNoiseBurst`, `isAudible`) from `SoundManager` into `BgmPlayer` so `BgmPlayer` stays decoupled from SFX internals.
  - Zero behavior change, zero caller edits outside `SoundManager.ts`.
- **Forbidden**: Do NOT touch `GameEngine.ts`, `DungeonSessionController.ts`, `src/data/*`, `src/ui/*`, or any SFX sound definitions.
- **Local Verification**:
  - `npx tsc --noEmit`
  - `npx biome check src/game/core/BgmPlayer.ts src/game/core/SoundManager.ts`
  - `npm run test -- --reporter=dot`
- **Commit Message**: `refactor(audio): extract BgmPlayer from SoundManager`

---

## Session 2: Zero-Asset Dynamic Acoustics & Long-MP3 Readiness
- **Goal**: Reduce perceived BGM repetition with zero new MP3 assets by adding (1) flexible beat-length & memory-budget support for future long MP3s, (2) distinct dungeon side-room acoustic profiles, and (3) gentle Kitchen breathing pauses with a subtle procedural hearth/simmer ambient bed.
- **Allowed Files (Scope Guard)**:
  - `src/data/assets.ts` (extend `BgmTrackSpec` with optional beat/phrase metadata)
  - `src/game/core/BgmPlayer.ts` (beat decoupling, duration-budget LRU guard, room acoustics, kitchen breathing cycle + procedural ambient bed)
  - `src/game/core/SoundManager.ts` (surgical facade forwarding `setRoomAcoustics` / `getRoomAcoustics` ONLY via targeted line reads — do NOT read SFX sections)
  - `src/game/core/DungeonSessionController.ts` (targeted grep + ±60-line reads ONLY: wire room acoustics on room entry, room clear, and layer reset)
  - `src/game/core/GameEngine.ts` (targeted grep + ±60-line reads ONLY: ensure room acoustics resets to `'hub'` when leaving dungeon)
  - `src/game/core/bgmAcoustics.test.ts` (new dedicated unit tests)
- **Technical Requirements**:
  1. **Long-MP3 Beat & Memory Readiness (`src/data/assets.ts` + `BgmPlayer.ts`)**:
     - Add `readonly beats?: number` (set `beats: 32` explicitly on all 11 current 8-bar tracks; default `32` if omitted) and optional `readonly entryBeats?: readonly number[]` (e.g., `[0, 16]` for `kitchen` and the 8 biome tracks so phrase re-entry can alternate between bar 1 and bar 5).
     - Replace hardcoded `activeSampleLoopDurSec / 64` beat-alignment math with `activeSampleLoopDurSec / (activeBeats * 2)` so future 64-beat / 128-beat MP3s align cleanly to half-beats.
     - Keep `MAX_RESIDENT_BIOME_BGMS = 2` (so existing `architectureOptimizations.test.ts` 5-buffer LRU assertions remain 100% green), AND export/add a duration-based eviction guard (`MAX_RESIDENT_BIOME_DURATION_SEC = 90`): when total decoded duration of cached biome tracks exceeds `90s`, evict the oldest non-active biome buffer down to 1 resident biome so future 60s MP3s stay mobile-memory safe.
  2. **Side-Room Acoustic Ambiance (`BgmPlayer.ts` + `DungeonSessionController.ts`)**:
     - Export `type DungeonRoomAcoustics = 'hub' | 'sanctuary' | 'sanctuary_cleared' | 'treasure' | 'curio' | 'lair'`.
     - Add `setRoomAcoustics(profile: DungeonRoomAcoustics)` & `getRoomAcoustics()` on `BgmPlayer` / `SoundManager`.
     - Compose room acoustics cleanly with `bgmMuffled` (pause/modal muffle always takes precedence; unpausing restores the active room's acoustics) and `bossActive` (when Boss is active, override room acoustics back to crisp `'hub'` so Boss BGM stays punchy). Never modify `playbackRate` (strictly `1.0x`).
     - Profiles (using smooth `setTargetAtTime` ramps, time constant ~`0.18s`, exported as a typed config table so tests import constants without hardcoding):
       - `'hub'`: lowpass `20000 Hz`, highpass `20 Hz`, reverbSend `0.03`, roomGain `1.0`.
       - `'sanctuary'` (Warm Soup Sanctuary while fighting): cozy warm lowpass `2400 Hz`, highpass `20 Hz`, reverbSend `0.08`, roomGain `0.94`, plus soft procedural soup-simmer/hearth ambient pulse.
       - `'sanctuary_cleared'` (after clearing Sanctuary): opens up to warm-clear lowpass `9500 Hz`, reverbSend `0.06`, roomGain `0.98`, keeping a very light soothing simmer bed.
       - `'treasure'` / `'curio'`: vaulted stone-chamber feel — highpass `135 Hz`, lowpass `14000 Hz`, reverbSend `0.14`, roomGain `0.98`.
       - `'lair'`: tight dry combat mix — lowpass `20000 Hz`, highpass `20 Hz`, reverbSend `0.015`, roomGain `1.05`.
     - Wire in `DungeonSessionController.ts` on `initializeCurrentLayerRooms` (`'hub'`), `enterRoomById` (map room `kind` + `cleared` state), and side-room clear (`sanctuary` -> `'sanctuary_cleared'`). Reset to `'hub'` on leaving dungeon.
  3. **Kitchen Breathing Pauses + Procedural Ambient Bed (`BgmPlayer.ts`)**:
     - Active ONLY when `bgmMode === 'kitchen'` (not `'title'`, `'result'`, or `'dungeon'`), unmuted, `bgmEnabled`, and not muffled/paused.
     - Track elapsed active Kitchen playback; after every `2` loops (or `1` loop if `loopDurationSec >= 45`), smoothly dip a dedicated `bgmBreathGain` node to `0.06` over `1.6s`, hold a calm `3.5s` breathing interlude where a gentle procedural kitchen ambient bed (subtle hearth crackle + soft pot-simmer bubbles via low-volume filtered noise/sine ticks, zero per-frame allocations) is audible, then fade `bgmBreathGain` back to `1.0` over `1.5s`.
     - If `entryBeats` has alternate entries and a sampled track starts fresh on a new dungeon run or returns after a breathing pause, optionally start at an alternating bar-aligned offset (snapped to zero-crossing) to break bar-1 monotony.
     - Cancel all breathing/ambient timers cleanly on scene change, mute, pause/suspend, or `dispose()`.
  4. **Headless Safety & Unit Tests (`src/game/core/bgmAcoustics.test.ts`)**:
     - All Web Audio operations must safely no-op in headless Node environments without throwing or leaking timers.
     - Import tunable constants from `src/data/assets.ts` / `src/game/core/BgmPlayer.ts` (avoid brittle magic-number assertions).
     - Test: `beats` metadata on all 11 tracks + dynamic half-beat calculation for both 32-beat and 128-beat specs; duration-based LRU eviction for long mock buffers (>90s) while preserving 2-biome cache for short buffers; `setRoomAcoustics` state transitions (`hub` / `sanctuary` / `sanctuary_cleared` / `treasure` / `curio` / `lair`), priority under `bgmMuffled` & `bossActive`, and auto-reset on leaving dungeon; Kitchen breathing timer cleanup on `dispose()` / scene change.
- **Forbidden**: Do NOT touch `src/ui/*`, `public/assets/audio/*`, `CombatSystem.ts`, `CookingSystem.ts`, `AGENTS.md`, or `playbackRate`.
- **Local Verification**:
  - `npx tsc --noEmit`
  - `npx biome check src/data/assets.ts src/game/core/BgmPlayer.ts src/game/core/SoundManager.ts src/game/core/DungeonSessionController.ts src/game/core/GameEngine.ts src/game/core/bgmAcoustics.test.ts`
  - `npm run test -- --reporter=dot`
- **Commit Message**: `feat(audio): add dynamic room acoustics, kitchen breathing ambience, and flexible BGM beat/memory config`
