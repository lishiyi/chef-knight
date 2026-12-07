# AGENTS.md — chef-knight

## 1. Token & Scope Guardrails (Mandatory)
- **Never scan or read**: `public/assets/`, `public/icons/`, `package-lock.json`, `dist/`, `docs/playtest_log.md`.
- **Large-file rule**: Never whole-file read these files unless explicitly scoped to split them. Use targeted search (`rg`/`grep`) + line ranges (±60 lines):
  - `src/game/core/GameEngine.ts` (104 KB)
  - `src/game/systems/CombatSystem.ts` (76 KB)
  - `src/game/core/SoundManager.ts` (73 KB)
  - `src/game/systems/CookingSystem.ts` (46 KB)
- **Surgical edits only**: Touch only files in the task's Scope Guard. Do not reformat untouched lines, rename unrelated symbols, or refactor outside scope.
- **Concise output**: Summarize changes in <= 8 bullets. Do not paste long test logs.

## 2. Architecture Map
- `src/data/*.ts` — Pure balance & content tables (biomes, enemies, bosses, recipes, upgrades, weapons, blessings, critic).
- `src/config/constants.ts` & `featureFlags.ts` — Tunable constants and flags.
- `src/game/core/` — `GameEngine`, `DungeonSessionController`, `KitchenController`, `SaveManager`, `SnapshotBuilder`, `SoundManager`, `InputManager`.
- `src/game/systems/` — Combat, Cooking, Movement, Progression, Spawn, Trap, BossPattern, EnemyAI, SignatureSkill.
- `src/game/render/` — `CanvasRenderer` + split renderers (`EntityRenderer` + `src/game/render/entities/*`, `KitchenRenderer`, `DungeonTrapsRenderer`, `BossTelegraphRenderer`, `WeaponVfxRenderer`, `EffectsRenderer`, `AssetManager`).
- `src/ui/` — `ModalHost.tsx` (lazy-loaded modals), `HUD.tsx`, `src/ui/hud/*`, and `src/ui/skillTree/*`. Reference `src/debug/LazyDebugPanel.tsx` for lazy-loading pattern.

## 3. Change-to-Test Map (Run ONLY matching tests locally)
- `src/data/*` or economy/balance → `npx vitest run src/game/systems/economyBalance.test.ts --reporter=dot`
- Combat / weapons / traps / bosses → `npx vitest run src/game/systems/combat.test.ts src/game/systems/weapons.test.ts src/game/systems/weaponMastery.test.ts src/game/systems/blessingAndBoss.test.ts src/game/systems/damageBreakdown.test.ts --reporter=dot`
- Cooking / critic / synergy → `npx vitest run src/game/systems/cooking.test.ts src/game/systems/synergyAndCritic.test.ts --reporter=dot`
- Save / architecture / core → `npx vitest run src/game/core/saveBackup.test.ts src/game/core/architectureOptimizations.test.ts src/game/core/optimizations.test.ts src/game/core/gamepadSupport.test.ts src/game/core/crashReporter.test.ts --reporter=dot`
- Mobile / UI layout → `npx vitest run src/game/core/mobileOptimizations.test.ts --reporter=dot`

## 4. Verification Ladder
1. Always run locally: `npx tsc --noEmit` + `npx biome check <changed_files>` + matched Vitest file(s) with `--reporter=dot`.
2. **Do NOT run full Playwright E2E locally** unless the task explicitly specifies a single `e2e/*.spec.ts`. Let GitHub Actions CI run the full suite.
3. **Auto-commit & push**: After local verification passes, automatically commit and push changes to `origin/main` by default unless the user explicitly asks not to.

## 5. Self-Maintenance
- Sync only the affected line(s) in `AGENTS.md` **ONLY** when splitting a listed large file or adding/renaming a test file (permitted even if `AGENTS.md` is not listed in a task's Scope Guard). Do not modify `AGENTS.md` for routine bug fixes, balance tweaks, or in-place feature changes; keep this file <= 100 lines.
