# Promote Spicy Mode to Default Standard Plan

## Objective
Promote `'spicy'` to `DEFAULT_DUNGEON_DIFFICULTY` ("Standard / 标准") and reposition `'relaxed'` as an optional "Casual / 休闲" mode:
1. Unify reward multipliers (`coinRewardMult`, `ingredientDropMult`, `weaponMasteryMult`) to `1.0` for both modes so the tuned 10–12 run economy curve remains intact and Casual mode carries zero reward penalty.
2. Add a fallback difficulty toggle in `SettingsModal.tsx` (so players stuck in Biome 1 before unlocking the expedition map can switch to Casual anytime), with an in-dungeon notice that changes apply on the next run.
3. Add a gentle Casual-mode hint + one-click switch banner at the bottom of `ResultScreen.tsx` when defeated by HP loss (`reason === 'defeated'`) in Standard mode (`difficulty === 'spicy'`), ensuring first-biome players discover the safety valve without cluttering normal runs.
4. Flip UI badges and toggle hierarchy so Standard (`spicy`) is the clean default and Casual (`relaxed`) shows a gentle indicator; deduplicate Biome Select clear badges into a single badge per biome card.

## Scope Guard (Single Atomic Session)
- **Allowed files**:
  - `src/data/difficulty.ts`
  - `src/data/i18n.ts`
  - `src/App.tsx`
  - `src/ui/ModalHost.tsx`
  - `src/ui/SettingsModal.tsx`
  - `src/ui/BiomeSelectModal.tsx`
  - `src/ui/hud/DungeonHUD.tsx`
  - `src/ui/ResultScreen.tsx`
  - `src/game/systems/difficulty.test.ts`
  - Existing unit test files *only if* flipping `DEFAULT_DUNGEON_DIFFICULTY` causes base-formula assertions to fail (fix test setup by passing `'relaxed'` or reading config; never alter combat/engine behavior).
- **Do NOT modify**:
  - `SaveManager.ts` schema version or field names (`preferredDifficulty: DungeonDifficulty | null` and `spicyClearedBiomes: BiomeId[]` remain zero-migration).
  - Combat / engine runtime logic in `GameEngine.ts`, `CombatSystem.ts`, `DungeonSessionController.ts`, `BossPatternSystem.ts`, `EnemyAISystem.ts`, `TrapSystem.ts`.

---

## Detailed Changes

### 1. `src/data/difficulty.ts`
- Change `DEFAULT_DUNGEON_DIFFICULTY: DungeonDifficulty = 'spicy'`.
- Keep `'relaxed' | 'spicy'` union IDs and all `DungeonDifficultyConfig` fields intact.
- Set `DUNGEON_DIFFICULTY_CONFIG.spicy` reward multipliers to `1.0`:
  - `coinRewardMult: 1.0`
  - `ingredientDropMult: 1.0`
  - `weaponMasteryMult: 1.0`
- Keep all tuned combat/trap/boss/elite/iframe values in `spicy` and all `1.0` / `false` baseline values in `relaxed` untouched.

### 2. `src/data/i18n.ts`
- Update existing difficulty translation keys (both `zh` and `en`):
  - `difficulty_spicy_label`: `'标准'` / `'Standard'`
  - `difficulty_relaxed_label`: `'🌿 休闲'` / `'🌿 Casual'`
  - `difficulty_spicy_badge`: `'标准'` / `'Standard'`
  - `difficulty_spicy_tooltip`: `'标准模式：完整机关、黄金精英反击与 Boss 狂暴二阶段体验（全收益 100%）'` / `'Standard Mode: full trap cadence, Golden Elite counterattacks & Boss Enraged Phase 2 (100% rewards)'`
  - `difficulty_relaxed_tooltip`: `'休闲模式：缓和机关与 Boss 节奏、精英不反击、受击无敌更长，轻松采材（全收益 100%）'` / `'Casual Mode: gentler traps & Boss pace, passive elites, longer i-frames for relaxed foraging (100% rewards)'`
  - `difficulty_spicy_cleared_title`: `'已在标准模式通关'` / `'Cleared on Standard Mode'`
- Add new keys (both `zh` and `en`):
  - `difficulty_relaxed_badge`: `'🌿 休闲'` / `'🌿 Casual'`
  - `difficulty_relaxed_cleared_label`: `'🌿 休闲通关'` / `'🌿 Casual Clear'`
  - `difficulty_relaxed_cleared_title`: `'已在休闲模式通关（在标准模式击败头领可升级为 👑 已通关）'` / `'Cleared on Casual Mode (defeat Boss on Standard Mode to earn 👑 Cleared)'`
  - `settings_difficulty`: `'地牢难度'` / `'Dungeon Difficulty'`
  - `settings_difficulty_next_run_hint`: `'当前地牢进行中，切换难度将在下次进入地牢时生效。'` / `'Run in progress — difficulty change takes effect on your next dungeon run.'`
  - `result_defeated_casual_hint`: `'觉得战斗偏紧张？可切至 🌿 休闲模式（全收益 100%，随时可在设置切回）'` / `'Combat feeling intense? Switch to 🌿 Casual Mode (100% rewards, reversible anytime in Settings).'`
  - `result_defeated_switch_casual_btn`: `'切换至 🌿 休闲'` / `'Switch to 🌿 Casual'`
  - `result_defeated_switched_casual`: `'✓ 已切换至 🌿 休闲模式，下次进入地牢生效'` / `'✓ Switched to 🌿 Casual Mode — active on your next run'`
  - `result_defeated_undo_standard_btn`: `'切回标准'` / `'Undo'`

### 3. `src/ui/ModalHost.tsx` & `src/ui/SettingsModal.tsx`
- In `ModalHost.tsx`, pass the existing `handleSelectDifficulty` callback to `<SettingsModal onSelectDifficulty={handleSelectDifficulty} ... />`.
- In `SettingsModal.tsx`:
  - Add `readonly onSelectDifficulty: (difficulty: DungeonDifficulty) => void;` to `SettingsModalProps`.
  - Add a prominent parchment card near the top (`data-testid="settings-difficulty-section"`):
    - Title: `⚔️ {t(locale, 'settings_difficulty')}`.
    - 2-segment toggle ordered **Left: Standard (`spicy`) / Right: 🌿 Casual (`relaxed`)** with `data-testid="settings-difficulty-spicy"` and `data-testid="settings-difficulty-relaxed"`, `aria-pressed={snapshot.preferredDifficulty === ...}`.
    - Concise 1-line description below reflecting the active mode (`difficulty_spicy_tooltip` or `difficulty_relaxed_tooltip`).
    - When `snapshot.scene === 'dungeon'`, render an inline amber hint (`data-testid="settings-difficulty-next-run-hint"`) with `t(locale, 'settings_difficulty_next_run_hint')`.

### 4. `src/ui/BiomeSelectModal.tsx`
- Reorder the header 2-segment toggle to **Left: Standard (`spicy`) / Right: 🌿 Casual (`relaxed`)** while keeping `data-testid="difficulty-toggle-spicy"` and `data-testid="difficulty-toggle-relaxed"`.
- Styling: active `'spicy'` (Standard) uses warm gold (`bg-amber-300 text-[#2b1507] shadow-sm`); active `'relaxed'` (Casual) uses calm emerald (`bg-emerald-600 text-white shadow-sm`).
- Single clear badge per biome card (top-right, mutually exclusive):
  - If `isSpicyCleared`: render `👑 已通关` (`data-testid={`biome-spicy-badge-${biome.id}`}`, `title={t(snapshot.locale, 'difficulty_spicy_cleared_title')}`, gold pill).
  - Else if `isCleared`: render `{t(snapshot.locale, 'difficulty_relaxed_cleared_label')}` (`data-testid={`biome-relaxed-badge-${biome.id}`}`, `title={t(snapshot.locale, 'difficulty_relaxed_cleared_title')}`, soft emerald pill).

### 5. `src/ui/hud/DungeonHUD.tsx`, `src/App.tsx` & `src/ui/ResultScreen.tsx`
- Flip difficulty pill visibility in both `DungeonHUD.tsx` and `ResultScreen.tsx`:
  - Standard (`spicy`) renders **no** difficulty pill (zero HUD/result clutter).
  - Casual (`relaxed`) renders a calm emerald pill displaying `{t(locale, 'difficulty_relaxed_badge')}` with `title={t(locale, 'difficulty_relaxed_tooltip')}` (keep `data-testid="hud-difficulty-badge"` in `DungeonHUD.tsx` and `data-testid="result-difficulty-badge"` in `ResultScreen.tsx`).
- Wire `onSelectDifficulty` from `src/App.tsx` (calling `engine.setPreferredDifficulty(difficulty)`) into `<ResultScreen />`:
  - Add `readonly onSelectDifficulty?: (difficulty: DungeonDifficulty) => void;` to `ResultScreenProps`.
  - When `summary?.reason === 'defeated' && summary.difficulty === 'spicy' && onSelectDifficulty`:
    - Render a compact calm emerald-tinted card (`data-testid="result-casual-guidance"`) at the bottom of the scrollable summary body (above the fixed return-to-kitchen footer button), so it never triggers on `timeout` or `biome_cleared` runs.
    - If `snapshot.preferredDifficulty !== 'relaxed'`: show `{t(locale, 'result_defeated_casual_hint')}` alongside a compact one-click button (`data-testid="result-switch-casual-btn"`) labeled `{t(locale, 'result_defeated_switch_casual_btn')}` calling `onSelectDifficulty('relaxed')`.
    - If `snapshot.preferredDifficulty === 'relaxed'`: show confirmation `{t(locale, 'result_defeated_switched_casual')}` (`data-testid="result-switched-casual-state"`) alongside a small subtle undo button (`data-testid="result-undo-standard-btn"`) labeled `{t(locale, 'result_defeated_undo_standard_btn')}` calling `onSelectDifficulty('spicy')`.

### 6. Tests & Verification
- Update `src/game/systems/difficulty.test.ts`:
  - Assert `DEFAULT_DUNGEON_DIFFICULTY === 'spicy'`.
  - Assert both `'relaxed'` and `'spicy'` have `coinRewardMult === 1`, `ingredientDropMult === 1`, `weaponMasteryMult === 1` (1:1 reward parity), while continuing to verify `DAILY_FEATURED_WEAPON_MASTERY_MULT` composes cleanly on `'spicy'`.
  - Update persistence test to verify `preferredDifficulty: null` resolves to `'spicy'`, switching to `'relaxed'` persists across reload and applies on dungeon entry, and switching back to `'spicy'` restores Standard.
  - Keep `spicyClearedBiomes` separation test (`relaxed` clear does not add to `spicyClearedBiomes`; `spicy` clear adds once and deduplicates).
- Run full test suite (`npm run test -- --reporter=dot`). If any pre-existing unit test assumed `'relaxed'` as implicit default when testing raw base values, update only the affected test to pass `'relaxed'` explicitly or derive expected values from `getDifficultyConfig(DEFAULT_DUNGEON_DIFFICULTY)`.
- Run `npx tsc --noEmit` and `npx biome check` on all modified files.
