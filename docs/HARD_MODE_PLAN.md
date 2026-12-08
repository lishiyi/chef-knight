# Hard Mode (Spicy / 猛火模式) Phase 1 Implementation Plan

> Baseline: `main` (`4462b84`, 2026-12-08).  
> Strategy: **Option A (Conservative Phase 1)** — Keep the 25 HP (1 Chef Hat) health model, regular mob behavior, and 2.5× Elite HP completely unchanged. Introduce combat pressure exclusively through trap cadence/reach, Boss projectile volume/cadence, and post-hit i-frame scaling, while keeping the original experience (`relaxed`) 100% untouched.

---

## 1. Future-Proof Architecture (Zero-Migration Default Promotion)

Goal: Eventually promote this new mode to the **default Standard mode**, and make the original low-damage mode an optional **Casual mode** — **without SaveData schema migration or engine refactoring**.

1. **Promotion-Invariant IDs**:
   - Use `export type DungeonDifficulty = 'relaxed' | 'spicy';` (never `'normal' | 'hard'`).
   - `'relaxed'` = original low-threat baseline (all combat multipliers `1.0`).
   - `'spicy'` = enhanced-threat combat mode.
2. **Single Default Switch**:
   - `export const DEFAULT_DUNGEON_DIFFICULTY: DungeonDifficulty = 'relaxed';`
   - Store `preferredDifficulty: DungeonDifficulty | null` in `SaveData` (`null` = follow `DEFAULT_DUNGEON_DIFFICULTY`).
   - Resolve via `resolveDungeonDifficulty(pref: DungeonDifficulty | null): DungeonDifficulty => pref ?? DEFAULT_DUNGEON_DIFFICULTY`.
3. **Future Flip Checklist (2-file change when ready)**:
   - Change `DEFAULT_DUNGEON_DIFFICULTY` in `src/data/difficulty.ts` from `'relaxed'` to `'spicy'` (and tune reward multipliers there if desired).
   - Swap display copy in `src/data/i18n.ts`: `'spicy'` → 标准模式 (默认), `'relaxed'` → 休闲模式 (轻松采材).
   - Existing saves with `preferredDifficulty: null` automatically adopt `'spicy'`; explicit selections and `spicyClearedBiomes` remain valid with zero migration.

---

## 2. Centralized Config Specification (`src/data/difficulty.ts`)

| Parameter | `'relaxed'` (Current Default) | `'spicy'` (Phase 1 Hard / 猛火) | Guardrails |
|---|---:|---:|---|
| `trapCooldownMult` | `1.0` | `0.72` | Clamp final cooldown to safe floor (`>= 0.5s`) |
| `trapRadiusMult` | `1.0` | `1.20` | Scale stored trap dimensions on spawn/init so hitbox & visual telegraph stay 1:1 |
| `trapTelegraphMult` | `1.0` | `0.85` | Clamp final telegraph duration to `>= trapTelegraphMinSec` (`0.35s`) |
| `bossCooldownMult` | `1.0` | `0.75` | Clamp final Boss skill cooldown to a safe floor (`>= 0.6s`) |
| `bossProjectileCountMult` | `1.0` | `1.50` | `Math.ceil(baseCount * mult)` with safe cap per volley (`12`); no array/pool overflow |
| `playerIframesMult` | `1.0` | `0.70` | Apply **after** base + skill-tree i-frame sum; clamp to `>= playerIframesMinSec` (`0.40s`) |
| `coinRewardMult` | `1.0` | `1.35` | Applied to dungeon Green Gem rewards (chests, Elites, Bosses, treasure rooms); `relaxed` remains exact `1.0` |
| `ingredientDropMult` | `1.0` | `1.25` | Fractional-carry safe; `relaxed` remains exact `1.0` |
| `weaponMasteryMult` | `1.0` | `1.50` | Composes with `DAILY_FEATURED_WEAPON_MASTERY_MULT` via `runState.masteryCarryFrac` |

**Explicit Non-Goals (Phase 1)**:
- Do **NOT** modify 25 HP / Chef Hat damage units or health bar UI.
- Do **NOT** add regular mob contact/ranged attacks or change Elite 2.5× HP.
- Do **NOT** alter skill-tree node values in `src/data/upgrades.ts`.
- Do **NOT** gate `'spicy'` behind clearing `'relaxed'` — all unlocked biomes can toggle `'spicy'` immediately.

---

## 3. Atomic Sessions

### Session 1A — Difficulty Config & Combat Mechanics Hooks ✅ Completed (`eff1bbd`)
- **Recommended Model**: `Gemini 4 Neon` (`medium`)
- **Status**: Delivered in `eff1bbd` (`src/data/difficulty.ts`, `src/data/index.ts`, `EngineTypes.ts`, `DungeonSessionController.ts`, `GameEngine.ts`, `TrapSystem.ts`, `BossPatternSystem.ts`, `CombatSystem.ts`, `difficulty.test.ts`).

---

### Session 1B — Save Persistence, Expedition Map Toggle, HUD/Result Badges & i18n
- **Recommended Model**: `Gemini 4 Neon` (`low`)
- **Scope Guard (Allowed Files)**:
  - **Modify**: `src/game/core/SaveManager.ts`, `src/game/core/Snapshot.ts`, `src/game/core/SnapshotBuilder.ts`, `src/game/core/DungeonSessionController.ts`, `src/game/core/GameEngine.ts` (grep + targeted line reads only), `src/ui/BiomeSelectModal.tsx`, `src/ui/ModalHost.tsx`, `src/ui/hud/DungeonHUD.tsx`, `src/ui/ResultScreen.tsx`, `src/data/i18n.ts`, `src/game/systems/difficulty.test.ts`, `src/game/core/saveBackup.test.ts`
  - **Out of Scope**: Do NOT edit `CombatSystem.ts`, `TrapSystem.ts`, `BossPatternSystem.ts`, `src/data/upgrades.ts`, or `e2e/*` (preserve existing `data-testid`s and default `'relaxed'` flow so E2E passes unchanged).
- **Deliverables**:
  1. **SaveManager.ts**:
     - Add `preferredDifficulty: DungeonDifficulty | null` (default `null`) and `spicyClearedBiomes: BiomeId[]` (default `[]`) to `SaveData` & `createDefaultSaveData()`.
     - Sanitize/validate both fields during save load & JSON import/export (invalid values fall back to `null`; unknown biome IDs filtered and deduplicated).
  2. **GameEngine.ts + DungeonSessionController.ts + Snapshot + SnapshotBuilder**:
     - Add `setPreferredDifficulty(difficulty: DungeonDifficulty)` on `GameEngine` (saves immediately & flushes snapshot).
     - When entering a dungeon via `enterBiomeDungeon(biomeId)` or `goToScene('dungeon')`, default to `resolveDungeonDifficulty(this.saveData.preferredDifficulty)` if no explicit override is passed.
     - In `DungeonSessionController.ts`:
       - On Boss victory during a `'spicy'` run, record `biomeId` into `saveData.spicyClearedBiomes` (deduplicated).
       - Include `difficulty: this.ctx.runState.difficulty` on `lastRunSummary` when settling the run.
     - Expose `preferredDifficulty` (resolved `DungeonDifficulty`, plus raw/effective as clean snapshot fields), `spicyClearedBiomes`, `run.difficulty`, and `lastRunSummary.difficulty` on `ReadonlyGameSnapshot`.
  3. **UI & i18n**:
     - `src/data/i18n.ts`: Add centralized difficulty strings (`difficulty_relaxed_label`, `difficulty_spicy_label`, short badge, tooltip/summary copy describing actual Spicy modifiers: 机关更频更广、Boss 弹幕增强、受击无敌缩短，奖励绿宝石 +35%、食材 +25%、兵器精通 +50%) so future default promotion only edits copy here.
     - `src/ui/BiomeSelectModal.tsx` & `src/ui/ModalHost.tsx`: Add a compact 2-segment difficulty toggle (`标准` / `🔥 猛火`) in the expedition map header/toolbar (coexisting cleanly with `biome-weapon-quickbar` and `featured-weapon-confirm-dialog`, focusable via `useGamepadNavigation`, with `data-testid="difficulty-toggle-relaxed"` / `data-testid="difficulty-toggle-spicy"`). All unlocked biomes can enter `'spicy'` directly. Show a compact `🔥` badge on biome cards already cleared in `'spicy'`.
     - `src/ui/hud/DungeonHUD.tsx`: Show a compact `🔥 猛火` badge chip (`data-testid="hud-difficulty-badge"`) when `snapshot.run.difficulty === 'spicy'`.
     - `src/ui/ResultScreen.tsx`: Show the run's difficulty badge (`🔥 猛火`) when `summary.difficulty === 'spicy'`.
  4. **Tests**:
     - Extend `difficulty.test.ts` and `saveBackup.test.ts` to verify: `null` default resolves to `DEFAULT_DUNGEON_DIFFICULTY`, `setPreferredDifficulty` persists across reload and applies to `enterBiomeDungeon(biomeId)` without explicit override, `spicyClearedBiomes` records on Boss clear and survives backup/import round-trip, `lastRunSummary.difficulty` is populated, and `relaxed` runs do not mark `spicyClearedBiomes`.
- **Local Verification**:
  - `npx tsc --noEmit`
  - `npx biome check src/game/core/SaveManager.ts src/game/core/Snapshot.ts src/game/core/SnapshotBuilder.ts src/game/core/DungeonSessionController.ts src/game/core/GameEngine.ts src/ui/BiomeSelectModal.tsx src/ui/ModalHost.tsx src/ui/hud/DungeonHUD.tsx src/ui/ResultScreen.tsx src/data/i18n.ts src/game/systems/difficulty.test.ts src/game/core/saveBackup.test.ts`
  - `npx vitest run src/game/systems/difficulty.test.ts src/game/core/saveBackup.test.ts src/game/systems/weaponMastery.test.ts --reporter=dot`
