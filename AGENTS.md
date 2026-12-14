# AGENTS.md — chef-knight

## 1. Token & Scope Guardrails (Mandatory)
- **Never scan or read**: `public/assets/`, `public/icons/`, `package-lock.json`, `dist/`, `docs/playtest_log.md`.
- **Large-file rule**: Never whole-file read these files unless explicitly scoped to split them. Use targeted search (`rg`/`grep`) + line ranges (±60 lines):
  - `src/game/core/GameEngine.ts` (104 KB)
  - `src/game/systems/CombatSystem.ts` (76 KB)
  - `src/game/systems/CookingSystem.ts` (46 KB)
- **Surgical edits only**: Touch only files in the task's Scope Guard. Do not reformat untouched lines, rename unrelated symbols, or refactor outside scope.
- **Concise output**: Summarize changes in <= 8 bullets. Do not paste long test logs.

## 2. Architecture Map
- `src/data/*.ts` — Pure balance & content tables (biomes, enemies, bosses, recipes, upgrades, weapons, blessings, critic).
- `src/config/constants.ts` & `featureFlags.ts` — Tunable constants and flags.
- `src/game/core/` — `GameEngine`, `DungeonSessionController`, `KitchenController`, `SaveManager`, `SnapshotBuilder`, `SoundManager`, `BgmPlayer`, `SfxCombatSynth`, `SfxKitchenUiSynth`, `InputManager`.
- `src/game/systems/` — Combat, Cooking, Movement, Progression, Spawn, Trap, BossPattern, EnemyAI, SignatureSkill.
- `src/game/render/` — `CanvasRenderer` + split renderers (`EntityRenderer` + `src/game/render/entities/*`, `KitchenRenderer`, `DungeonTrapsRenderer`, `BossTelegraphRenderer`, `WeaponVfxRenderer`, `EffectsRenderer`, `AssetManager`).
- `src/ui/` — `ModalHost.tsx` (lazy-loaded modals), `HUD.tsx`, `src/ui/hud/*`, and `src/ui/skillTree/*`. Reference `src/debug/LazyDebugPanel.tsx` for lazy-loading pattern.

## 3. Test Hygiene & CI-Failure Prevention (Mandatory)
- **Never hardcode tunable balance numbers** (bonuses, drop rates, pity caps, guard counts, stay days) in unit or E2E tests — import constants from `src/data/*` or `src/config/constants.ts`.
- **Structural guardrails over tuning red-lines**: numeric/simulation tests in `npm run test` must only guard structural invariants, formula contracts, mainline isolation, and anti-NaN/collapse floors — never fail CI on iterative balance targets or `playtest.warnings === []`; observe feel/economy trends via `npm run playtest:roguelite`.
- **Never write unseeded RNG-sensitive assertions**: mock `Math.random` with `vi.spyOn(Math, 'random')` when asserting probabilistic drops, room rolls, or SFX counts that can be affected by bonus drops.
- **UI / modal / HUD flow changes**: whenever changing modal transitions, entry dialogs, or `data-testid`/HUD text in `src/ui/*`, inspect and update matching `e2e/*.spec.ts` assertions in the same commit.

## 4. Verification Ladder
1. **Sync before edits & push**: Run `git pull --rebase` to sync with `origin/main` before starting edits and again before pushing.
2. Always run locally before committing: `npx tsc --noEmit` + `npx biome check <changed_files>` + **full unit test suite** (`npm run test -- --reporter=dot`). Never skip the full unit suite — partial test runs miss cross-file regressions.
3. When modifying `src/ui/*`, modal flows, or `e2e/*.spec.ts`, also run `npx biome check e2e` and (if Playwright Chromium is available locally) the matching `npx playwright test e2e/<spec>.spec.ts`.
4. **Auto-commit & push**: After local verification passes, automatically commit and push changes to `origin/main` by default unless the user explicitly asks not to.
5. **Post-push CI & deployment confirmation (Mandatory)**: After pushing to `origin/main`, always monitor the triggered GitHub Actions workflow (`gh run list` / `gh run watch`) until deployment completes with `success`. If CI or deployment fails, inspect `--log-failed`, fix the root cause, re-run local checks, push again, and repeat until deployment succeeds before concluding.

## 5. Self-Maintenance
- Sync only the affected line(s) in `AGENTS.md` **ONLY** when splitting a listed large file or updating verification guardrails (permitted even if `AGENTS.md` is not listed in a task's Scope Guard). Do not modify `AGENTS.md` for routine bug fixes, balance tweaks, or in-place feature changes; keep this file <= 100 lines.
