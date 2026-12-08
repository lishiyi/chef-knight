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
| `trapCooldownMult` | `1.0` | `0.72` | Clamp final cooldown to safe floor (e.g. `>= 0.5s`) |
| `trapRadiusMult` | `1.0` | `1.20` | Scale stored trap dimensions on spawn/init so hitbox & visual telegraph stay 1:1 |
| `trapTelegraphMult` | `1.0` | `0.85` | Clamp final telegraph duration to `>= trapTelegraphMinSec` (`0.35s`) |
| `bossCooldownMult` | `1.0` | `0.75` | Clamp final Boss skill cooldown to a safe floor (e.g. `>= 0.6s`) |
| `bossProjectileCountMult` | `1.0` | `1.50` | `Math.ceil(baseCount * mult)` with safe cap per volley; no array/pool overflow |
| `playerIframesMult` | `1.0` | `0.70` | Apply **after** base + skill-tree i-frame sum; clamp to `>= playerIframesMinSec` (`0.40s`) |
| `coinRewardMult` | `1.0` | `1.35` | Applied only in `spicy`; `relaxed` remains exact `1.0` |
| `ingredientDropMult` | `1.0` | `1.25` | Integer/fractional-carry safe; `relaxed` remains exact `1.0` |
| `weaponMasteryMult` | `1.0` | `1.50` | Composes with `DAILY_FEATURED_WEAPON_MASTERY_MULT` via `runState.masteryCarryFrac` |

**Explicit Non-Goals (Phase 1)**:
- Do **NOT** modify 25 HP / Chef Hat damage units or health bar UI.
- Do **NOT** add regular mob contact/ranged attacks or change Elite 2.5× HP.
- Do **NOT** alter skill-tree node values in `src/data/upgrades.ts`.
- Do **NOT** gate `'spicy'` behind clearing `'relaxed'` — all unlocked biomes can toggle `'spicy'` immediately.

---

## 3. Atomic Sessions

### Session 1A — Difficulty Config & Combat Mechanics Hooks
- **Recommended Model**: `Gemini 4 Neon` (`medium`)
- **Scope Guard (Allowed Files)**:
  - **Create**: `src/data/difficulty.ts`, `src/game/systems/difficulty.test.ts`
  - **Modify**: `src/data/index.ts`, `src/game/core/EngineTypes.ts`, `src/game/core/DungeonSessionController.ts`, `src/game/core/GameEngine.ts`, `src/game/systems/TrapSystem.ts`, `src/game/systems/BossPatternSystem.ts`, `src/game/systems/CombatSystem.ts`
  - **Large-File Rule**: For `GameEngine.ts` and `CombatSystem.ts`, use **grep + targeted line reads only** (never read whole files).
  - **Out of Scope**: Do NOT edit `SaveManager.ts`, `Snapshot*.ts`, `src/ui/*`, `src/data/i18n.ts`, `src/data/upgrades.ts`, or `e2e/*`.
- **Deliverables**:
  1. Create `src/data/difficulty.ts` exporting `DungeonDifficulty`, `DEFAULT_DUNGEON_DIFFICULTY`, `DungeonDifficultyConfig`, `DUNGEON_DIFFICULTY_CONFIG`, `getDifficultyConfig(difficulty)`, and `resolveDungeonDifficulty(pref)`. Re-export from `src/data/index.ts`.
  2. Add `difficulty: DungeonDifficulty` to active run state in `EngineTypes.ts` / `DungeonSessionController.ts` (default `DEFAULT_DUNGEON_DIFFICULTY`), and allow `GameEngine.enterBiomeDungeon(biomeId, difficulty?: DungeonDifficulty)` to accept an optional override (backwards-compatible with all existing callers).
  3. **TrapSystem.ts**: Pass or read `difficultyConfig` so `spicy` scales trap trigger cooldown (`×0.72`), telegraph duration (`×0.85`, floor `0.35s`), and trap hitbox/size (`×1.20`) without per-frame allocations. Verify rendered telegraph matches scaled trap geometry (if any trap stores radius/width on creation, scale it there).
  4. **BossPatternSystem.ts**: Apply `bossCooldownMult` (`×0.75` with safe floor) and `bossProjectileCountMult` (`×1.5` rounded up with safe volley cap) across projectile/barrage patterns in `spicy`. Zero behavioral change when multipliers are `1.0`.
  5. **CombatSystem.ts**: Apply `playerIframesMult` (`×0.70`, floor `0.40s`) when granting post-hit player invulnerability in `spicy`, after existing base + skill-tree i-frame calculation. Apply `coinRewardMult`, `ingredientDropMult`, and `weaponMasteryMult` (composing cleanly with `DAILY_FEATURED_WEAPON_MASTERY_MULT` and `masteryCarryFrac`) in run reward/kill paths.
  6. **Unit Tests (`src/game/systems/difficulty.test.ts`)**:
     - Verify `relaxed` produces identical trap/boss/i-frame/reward values (`1.0` parity).
     - Verify `spicy` applies trap cooldown/radius/telegraph floor, boss cooldown/projectile count scaling, player i-frame `×0.70` + `0.40s` floor (including with maxed skill-tree i-frame node), and reward/mastery multipliers (including stacking with daily featured weapon).
- **Local Verification**:
  - `npx tsc --noEmit`
  - `npx biome check src/data/difficulty.ts src/data/index.ts src/game/core/EngineTypes.ts src/game/core/DungeonSessionController.ts src/game/core/GameEngine.ts src/game/systems/TrapSystem.ts src/game/systems/BossPatternSystem.ts src/game/systems/CombatSystem.ts src/game/systems/difficulty.test.ts`
  - `npx vitest run src/game/systems/difficulty.test.ts src/game/systems/blessingAndBoss.test.ts src/game/systems/combat.test.ts src/game/systems/weaponMastery.test.ts src/game/systems/economyBalance.test.ts --reporter=dot`

---

### Session 1B — Save Persistence, Expedition Map Toggle, HUD/Result Badges & i18n
- **Recommended Model**: `Gemini 4 Neon` (`low`)
- **Scope Guard (Allowed Files)**:
  - **Modify**: `src/game/core/SaveManager.ts`, `src/game/core/Snapshot.ts`, `src/game/core/SnapshotBuilder.ts`, `src/game/core/GameEngine.ts` (grep + targeted line reads only), `src/ui/BiomeSelectModal.tsx`, `src/ui/ModalHost.tsx`, `src/ui/hud/DungeonHUD.tsx`, `src/ui/ResultScreen.tsx`, `src/data/i18n.ts`, `src/game/systems/difficulty.test.ts`, `src/game/core/saveBackup.test.ts`
  - **Out of Scope**: Do NOT edit `CombatSystem.ts`, `TrapSystem.ts`, `BossPatternSystem.ts`, `src/data/upgrades.ts`, or `e2e/*` (unless a selector change is strictly required; preserve existing `data-testid`s so E2E passes unchanged).
- **Deliverables**:
  1. **SaveManager.ts**:
     - Add `preferredDifficulty: DungeonDifficulty | null` (default `null`) and `spicyClearedBiomes: BiomeId[]` (default `[]`) to `SaveData` & `createDefaultSaveData()`.
     - Sanitize/validate both fields during save load & JSON import/export (invalid strings fall back to `null`; unknown biome IDs filtered and deduplicated).
  2. **GameEngine.ts + Snapshot + SnapshotBuilder**:
     - Add `setPreferredDifficulty(difficulty: DungeonDifficulty)` (saves immediately & flushes snapshot).
     - When entering a dungeon via `enterBiomeDungeon(biomeId)`, default to `resolveDungeonDifficulty(this.saveData.preferredDifficulty)` if no explicit override is passed.
     - On Boss victory during a `'spicy'` run, record `biomeId` into `saveData.spicyClearedBiomes` (deduplicated).
     - Expose `preferredDifficulty` (resolved `effectiveDifficulty`), `spicyClearedBiomes`, `run.difficulty`, and `lastRunSummary.difficulty` on `ReadonlyGameSnapshot`.
  3. **UI & i18n**:
     - `src/data/i18n.ts`: Add centralized difficulty strings (`difficulty_relaxed_label`, `difficulty_spicy_label`, short badge, tooltip/summary copy) so future promotion only edits copy here.
     - `src/ui/BiomeSelectModal.tsx` & `src/ui/ModalHost.tsx`: Add a compact 2-segment difficulty toggle (`标准` / `🔥 猛火`) in the expedition map header/toolbar (coexisting cleanly with `biome-weapon-quickbar` and `featured-weapon-confirm-dialog`, focusable via `useGamepadNavigation`, with `data-testid="difficulty-toggle-relaxed"` / `data-testid="difficulty-toggle-spicy"`). All unlocked biomes can enter `'spicy'` directly. Show a compact `🔥` badge on biome cards already cleared in `'spicy'`.
     - `src/ui/hud/DungeonHUD.tsx`: Show a compact `🔥 猛火` badge chip (`data-testid="hud-difficulty-badge"`) when `snapshot.run.difficulty === 'spicy'`.
     - `src/ui/ResultScreen.tsx`: Show the run's difficulty badge (`🔥 猛火`) when `summary.difficulty === 'spicy'`.
  4. **Tests**:
     - Extend `difficulty.test.ts` and `saveBackup.test.ts` to verify: `null` default resolves to `DEFAULT_DUNGEON_DIFFICULTY`, `setPreferredDifficulty` persists across reload, `spicyClearedBiomes` records on Boss clear and survives backup/import round-trip, and `relaxed` runs do not mark `spicyClearedBiomes`.
- **Local Verification**:
  - `npx tsc --noEmit`
  - `npx biome check src/game/core/SaveManager.ts src/game/core/Snapshot.ts src/game/core/SnapshotBuilder.ts src/game/core/GameEngine.ts src/ui/BiomeSelectModal.tsx src/ui/ModalHost.tsx src/ui/hud/DungeonHUD.tsx src/ui/ResultScreen.tsx src/data/i18n.ts src/game/systems/difficulty.test.ts src/game/core/saveBackup.test.ts`
  - `npx vitest run src/game/systems/difficulty.test.ts src/game/core/saveBackup.test.ts src/game/systems/weaponMastery.test.ts --reporter=dot`
