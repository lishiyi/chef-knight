# GAMEPLAY_PLAN.md — chef-knight

Execute **ONE Session per fresh AGY chat**. Commit after local verification and stop. Delete this file once all 4 sessions pass CI.

---

## Session 1A: One-Time Mechanic Hints — Core State, Persistence & Triggers
- **Goal**: Persist seen onboarding hints and queue non-intrusive first-time hints for 5 easily missed mechanics without touching UI or i18n yet.
- **Allowed Files (Scope Guard)**:
  - `src/data/mechanicHints.ts` (new: registry of 5 hint IDs, scene tag, i18n title/body keys, display duration)
  - `src/game/core/SaveManager.ts` (add `seenMechanicHints: string[]` with `[]` default in `createDefaultSaveData` & backward-compatible `migrateAndNormalize`)
  - `src/game/core/Snapshot.ts` & `src/game/core/SnapshotBuilder.ts` (expose `activeMechanicHint: { id: MechanicHintId; remainingSec: number } | null`)
  - `src/game/core/KitchenController.ts` & `src/game/core/DungeonSessionController.ts` (trigger hooks)
  - `src/game/core/GameEngine.ts` (surgical glue ONLY via grep + ±60-line reads: tick timer, `dismissMechanicHint()`, wire triggers)
  - `src/game/core/mechanicHints.test.ts` (new: unit tests)
  - `AGENTS.md` (add `mechanicHints.test.ts` to Save/core test map line per Section 5)
- **Target 5 Hint IDs & First-Time Triggers**:
  1. `manual_pot_pickup` — First time a cooked dish sits ready in a pot in Kitchen.
  2. `critic_cook_priority` — First time Gourmet Critic arrives while kitchen has queued/cookable dishes.
  3. `side_room_bounty` — First time player enters a side chamber (treasure / curio / lair) in Dungeon.
  4. `trophy_cook_resonance` — First time player unlocks their first trophy (or opens kitchen with >= 1 trophy).
  5. `harvest_rush` — First time Harvest Rush / urgent sprint phase activates in a run.
- **Requirements**:
  - Queue at most 1 active hint at a time (FIFO queue for simultaneous triggers), auto-dismiss after 6.5s, and support manual `dismissMechanicHint()`.
  - Mark hint ID as seen in `SaveData.seenMechanicHints` immediately on display (and mark save dirty) so it never repeats across reloads.
  - Zero changes to existing save validity, `saveBackup.test.ts`, or gameplay balance.
- **Forbidden**: Do NOT touch `src/ui/*`, `src/data/i18n.ts`, `CombatSystem.ts`, `CookingSystem.ts`, or `SoundManager.ts`.
- **Local Verification**:
  - `npx tsc --noEmit`
  - `npx biome check src/data/mechanicHints.ts src/game/core/SaveManager.ts src/game/core/Snapshot.ts src/game/core/SnapshotBuilder.ts src/game/core/KitchenController.ts src/game/core/DungeonSessionController.ts src/game/core/GameEngine.ts src/game/core/mechanicHints.test.ts`
  - `npx vitest run src/game/core/mechanicHints.test.ts src/game/core/saveBackup.test.ts src/game/core/architectureOptimizations.test.ts --reporter=dot`

---

## Session 1B: One-Time Mechanic Hints — Toast UI & Bilingual Copy
- **Goal**: Render `snapshot.activeMechanicHint` as a compact, non-blocking, tap-to-dismiss bubble matching existing parchment/wood HUD style on desktop and mobile.
- **Allowed Files (Scope Guard)**:
  - `src/ui/hud/MechanicHintToast.tsx` (new, `React.memo`, modeled on `src/ui/hud/AchievementToast.tsx`)
  - `src/ui/HUD.tsx` (mount `MechanicHintToast`, pass `onDismissMechanicHint`)
  - `src/App.tsx` (only if wiring `onDismissMechanicHint={() => engine.dismissMechanicHint()}` to `<HUD />` is needed)
  - `src/data/i18n.ts` (add concise `zh` and `en` title + 1-line tip keys for all 5 hint IDs)
- **Requirements**:
  - Must NOT block movement/joystick/action buttons (`pointer-events-none` container, `pointer-events-auto` only on the compact toast pill to tap-dismiss).
  - Position cleanly so it never overlaps `BossHealthBar`, `GourmetCriticCard`, `TouchJoystick`, or `AchievementToast`.
  - Add stable `data-testid="mechanic-hint-toast"` for future E2E checks.
- **Forbidden**: Do NOT touch `src/game/*` or other modals.
- **Local Verification**:
  - `npx tsc --noEmit`
  - `npx biome check src/ui/hud/MechanicHintToast.tsx src/ui/HUD.tsx src/App.tsx src/data/i18n.ts`
  - `npx vitest run src/game/core/mobileOptimizations.test.ts --reporter=dot`

---

## Session 2A: Post-B8 Daily Seeded Challenge — Core Engine, Save & Unit Tests
- **Goal**: Add a deterministic post-game Daily Challenge mode unlocked after clearing Biome 8, reusing existing biomes, 6 balanced weapons, and run loop with zero changes to `CombatSystem.ts`.
- **Allowed Files (Scope Guard)**:
  - `src/game/core/DailyChallenge.ts` (new pure module: UTC `YYYY-MM-DD` date key, deterministic FNV-1a + Mulberry32 PRNG, daily spec builder, score formula)
  - `src/game/core/SaveManager.ts` (add optional backward-compatible `dailyChallenge` record: `lastCompletedDate`, `streak`, `totalClears`, `bestScores` capped to latest 14 dates)
  - `src/game/core/Snapshot.ts` & `src/game/core/SnapshotBuilder.ts` (expose `dailyChallengeStatus` summary + `activeDailyChallenge` run metadata)
  - `src/game/core/DungeonSessionController.ts` (support seeded daily run entry, modifier application via existing run/player/timer/reward multipliers, first-clear daily bounty, score calculation, and restoring previous equipped weapon on run exit)
  - `src/game/core/GameEngine.ts` (surgical facade `enterDailyChallenge(dateKey?: string)` via grep + ±60-line reads)
  - `src/game/core/dailyChallenge.test.ts` (new: unit tests)
  - `AGENTS.md` (add `dailyChallenge.test.ts` to Save/core test map line per Section 5)
- **Daily Spec Design (Pure & Deterministic)**:
  - Same `YYYY-MM-DD` always yields the exact same `{ dateKey, seed, biomeId, weaponId, modifierId }` across devices.
  - 3 lightweight run-level modifiers (implemented purely via existing timer/reward/stat scaling without modifying `CombatSystem.ts` internals):
    1. `swift_service`: -15% run timer, +30% run score & gold.
    2. `rich_harvest`: +20% enemy HP, +1 bonus Spice + extra ingredient drop weight.
    3. `iron_palate`: -20% player max HP, +20% attack damage & +25% score.
  - **Unlock Rule**: Unlocked once Biome 8 is cleared (check existing B8 clear / unlocked-all-biomes state in `SaveData`).
  - **Loadout Safety**: Temporarily equip the daily `weaponId` for the run and always restore the player's previously equipped weapon when returning to Kitchen/Result (even on defeat or early exit).
  - **Rewards**: First clear per `dateKey` grants a modest daily bonus (e.g., +3 Green Gems & +1 Spice) and increments `streak` (resets to 1 if previous `lastCompletedDate` is not yesterday); repeat clears on the same day update `bestScores[dateKey]` without re-granting currency.
- **Forbidden**: Do NOT touch `src/ui/*`, `src/data/i18n.ts`, `CombatSystem.ts`, `CookingSystem.ts`, or `SoundManager.ts`.
- **Local Verification**:
  - `npx tsc --noEmit`
  - `npx biome check src/game/core/DailyChallenge.ts src/game/core/SaveManager.ts src/game/core/Snapshot.ts src/game/core/SnapshotBuilder.ts src/game/core/DungeonSessionController.ts src/game/core/GameEngine.ts src/game/core/dailyChallenge.test.ts`
  - `npx vitest run src/game/core/dailyChallenge.test.ts src/game/core/saveBackup.test.ts src/game/core/runloop.test.ts --reporter=dot`

---

## Session 2B: Post-B8 Daily Seeded Challenge — Entry UI, HUD Badge & Result Screen
- **Goal**: Surface the Daily Challenge in the UI after Biome 8 clear, show active run badge in Dungeon HUD, and display score/streak/first-clear reward on ResultScreen.
- **Allowed Files (Scope Guard)**:
  - `src/ui/ModalHost.tsx` (pass `onEnterDailyChallenge={() => engine.enterDailyChallenge()}` to `BiomeSelectModal` and `EndingModal`)
  - `src/ui/BiomeSelectModal.tsx` (render compact "Daily Challenge" card at top when unlocked: date, seed tag, biome, assigned weapon, modifier, streak, completed/rewarded state, focusable Start button compatible with existing gamepad spatial nav)
  - `src/ui/EndingModal.tsx` (add 1-line notice that Daily Challenge is now unlocked in the Biome Portal)
  - `src/ui/hud/DungeonHUD.tsx` (render compact `DAILY` pill + modifier label when `snapshot.activeDailyChallenge` is non-null)
  - `src/ui/ResultScreen.tsx` (show Daily Challenge score, best score, streak, and first-clear reward badge when the finished run was a Daily Challenge)
  - `src/data/i18n.ts` (add bilingual `zh`/`en` strings for Daily Challenge title, 3 modifiers, streak, score, and unlocked notice)
- **Requirements**:
  - Keep `BiomeSelectModal` and `DungeonHUD` mobile-friendly (compact landscape + portrait safe, no overlap).
  - Do not display the Daily Challenge entry card before Biome 8 is cleared (avoid spoiling late biomes/weapons for new players).
  - Add `data-testid="daily-challenge-card"` and `data-testid="daily-challenge-start-btn"`.
- **Forbidden**: Do NOT touch `src/game/*` or `src/data/*.ts` other than `src/data/i18n.ts`.
- **Local Verification**:
  - `npx tsc --noEmit`
  - `npx biome check src/ui/ModalHost.tsx src/ui/BiomeSelectModal.tsx src/ui/EndingModal.tsx src/ui/hud/DungeonHUD.tsx src/ui/ResultScreen.tsx src/data/i18n.ts`
  - `npm run build`
  - `npx playwright test e2e/boot.spec.ts --reporter=line`
