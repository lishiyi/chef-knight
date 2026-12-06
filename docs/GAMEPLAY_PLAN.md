# GAMEPLAY_PLAN.md — chef-knight

Execute **ONE Session per fresh AGY chat**. Commit & push after local verification, then stop. Delete this file once all 4 sessions pass CI.

---

## Session 1A: 6-Weapon Mastery (1–3★) — Data, Save, Combat/Speed Bonus & Unit Tests
- **Goal**: Add 1–3★ mastery progression for all 6 weapons (mirroring Recipe Mastery) with restrained global passive bonuses that encourage trying every weapon, while keeping default/0-kill balance 100% unchanged.
- **Allowed Files (Scope Guard)**:
  - `src/data/weapons.ts` (add `WEAPON_MASTERY_THRESHOLDS`, `WEAPON_MASTERY_BOSS_KILL_WEIGHT = 10`, `getWeaponMastery(kills)`, `computeWeaponMasteryBonuses(weaponKillCounts)`)
  - `src/data/index.ts` (re-export new mastery types/helpers if barrel-exported)
  - `src/game/core/SaveManager.ts` (add `weaponKillCounts: Record<string, number>` defaulting to `{}` in `createDefaultSaveData` & backward-compatible `migrateAndNormalize`)
  - `src/game/core/Snapshot.ts` & `src/game/core/SnapshotBuilder.ts` (expose `weaponKillCounts` and cached `weaponMasteryBonuses` using the existing low-frequency reference-reuse pattern)
  - `src/game/systems/combatFormulas.ts` (accept optional weapon mastery damage bonus with default `0` so all existing callers stay unchanged)
  - `src/game/core/DungeonSessionController.ts` & `src/game/core/GameEngine.ts` (surgical grep + ±60-line reads ONLY: increment `saveData.weaponKillCounts[equippedWeaponId]` by `1` on enemy kills and `10` on boss kills, apply mastery damage bonus into combat stats and mastery move-speed bonus into player movement speed, emit brief notice when a weapon hits a new ★ tier)
  - `src/game/systems/MovementSystem.ts` (optional, ONLY if move-speed scaling requires a parameter there; keep default `0`/`1`)
  - `src/game/systems/weaponMastery.test.ts` (new focused unit test)
  - `AGENTS.md` (add `weaponMastery.test.ts` to Combat/weapons test map line per Section 5)
- **Design & Balance Rules (Scheme C — Restrained Long-Term)**:
  - **Star thresholds** (per weapon, weighted kill count while equipped: enemy = `+1`, boss = `+10`): `1★ = 60`, `2★ = 200`, `3★ = 500`.
  - **Global passive resonance** (all earned stars stack globally across all 6 weapons, max 18★): `+0.75%` attack damage per ★ (max `+13.5%`) and `+1.5%` movement speed per 3★ weapon mastered (max `+9%`).
  - **Zero regression at 0 kills**: When `weaponKillCounts` is empty (`{}`), bonuses are strictly `0`, preserving all existing `economyBalance.test.ts`, `weapons.test.ts`, `movement.test.ts`, and `v1baseline.test.ts` assertions.
- **Forbidden**: Do NOT touch `src/ui/*`, `src/data/i18n.ts`, `CombatSystem.ts`, `CookingSystem.ts`, or `SoundManager.ts`.
- **Local Verification**:
  - `npx tsc --noEmit`
  - `npx biome check src/data/weapons.ts src/data/index.ts src/game/core/SaveManager.ts src/game/core/Snapshot.ts src/game/core/SnapshotBuilder.ts src/game/systems/combatFormulas.ts src/game/core/DungeonSessionController.ts src/game/core/GameEngine.ts src/game/systems/weaponMastery.test.ts` (add `src/game/systems/MovementSystem.ts` if touched)
  - `npx vitest run src/game/systems/weaponMastery.test.ts src/game/systems/weapons.test.ts src/game/systems/movement.test.ts src/game/core/saveBackup.test.ts src/game/core/architectureOptimizations.test.ts --reporter=dot`

---

## Session 1B: 6-Weapon Mastery (1–3★) — Weapon Rack & Quickbar UI
- **Goal**: Display each weapon's 1–3★ mastery frame/badge, kill progress bar, and total global mastery bonus (`+damage%` & `+moveSpeed%`) in the Weapon Rack (`TrophyCabinetModal`) and compact star indicators on the Biome Select weapon quickbar.
- **Allowed Files (Scope Guard)**:
  - `src/ui/TrophyCabinetModal.tsx` (Weapons tab `⚔️ 兵器架` ONLY: add 1–3★ Bronze/Silver/Gold badge, kill progress `kills / nextThreshold`, and compact header summary of total stars `X/18 ★` + active global damage & move-speed bonus; keep existing `data-testid` attributes and gamepad focus order intact)
  - `src/ui/BiomeSelectModal.tsx` (optional tiny ★ overlay pill on `quick-weapon-*` buttons ONLY)
  - `src/data/i18n.ts` (add minimal `zh`/`en` labels if needed)
- **Layout & E2E Guardrails**:
  - **Mobile 844x390 guard**: In `BiomeSelectModal`, `headerBox.height` MUST remain `<= 56px` (`e2e/mobile.spec.ts` asserts this strictly), and all 6 weapon images in `weapon-arsenal-panel` must remain intact (`imgs.length === 6` in `e2e/kitchen-systems.spec.ts`).
  - Add `data-testid="weapon-mastery-summary"` and `data-testid="weapon-mastery-badge-${weaponId}"`.
- **Forbidden**: Do NOT touch `src/game/*` or trophy tab layout.
- **Local Verification**:
  - `npx tsc --noEmit`
  - `npx biome check src/ui/TrophyCabinetModal.tsx src/ui/BiomeSelectModal.tsx src/data/i18n.ts`
  - `npx vitest run src/game/core/mobileOptimizations.test.ts --reporter=dot`

---

## Session 2A: Per-Run Damage Breakdown — Zero-Alloc Combat Telemetry & Snapshot
- **Goal**: Track per-run damage dealt across 4 clean categories (`basic`, `signature`, `blessing`, `other`) with zero per-frame object allocations and expose the final breakdown in `Snapshot` / run result summary.
- **Allowed Files (Scope Guard)**:
  - `src/game/core/Snapshot.ts` & `src/game/core/SnapshotBuilder.ts` (add `RunDamageBreakdown` type `{ basic: number; signature: number; blessing: number; other: number; total: number }` to run result / snapshot)
  - `src/game/systems/CombatSystem.ts` (surgical grep + ±60-line reads ONLY: hold a pre-allocated mutable `damageBreakdown` accumulator, increment in central enemy/boss damage helper(s) by source category, expose `getDamageBreakdown()` and `resetDamageBreakdown()`)
  - `src/game/systems/SignatureSkillSystem.ts` (surgical grep + ±60-line reads ONLY if signature skill hits apply damage directly rather than through `CombatSystem`)
  - `src/game/core/DungeonSessionController.ts` & `src/game/core/GameEngine.ts` (surgical grep + ±60-line reads ONLY: reset breakdown on dungeon entry and freeze final numbers into the run settlement summary)
  - `src/game/systems/damageBreakdown.test.ts` (new focused unit test)
  - `AGENTS.md` (add `damageBreakdown.test.ts` to Combat test map line per Section 5)
- **Requirements**:
  - **4 buckets**:
    1. `basic`: Primary weapon slashes/thrusts/whirlwinds & weapon passive hits.
    2. `signature`: The 4 signature skills (Chain Lightning, Rolling Pin, Schnitzel Hammer, Spinning Spatulas).
    3. `blessing`: Stove blessing & dual-blessing synergy proc damage (burn, lightning proc, nova, etc.).
    4. `other`: Any remaining direct/misc damage source.
  - Count actual post-mitigation positive damage dealt to enemies & bosses (clamped to enemy remaining HP or actual damage applied consistently, integers via `Math.round` on readout so `total === basic + signature + blessing + other`).
  - Zero per-hit heap allocations and zero changes to damage formulas or combat balance.
- **Forbidden**: Do NOT touch `src/ui/*`, `src/data/*`, `CookingSystem.ts`, or `SoundManager.ts`.
- **Local Verification**:
  - `npx tsc --noEmit`
  - `npx biome check src/game/core/Snapshot.ts src/game/core/SnapshotBuilder.ts src/game/systems/CombatSystem.ts src/game/systems/SignatureSkillSystem.ts src/game/core/DungeonSessionController.ts src/game/core/GameEngine.ts src/game/systems/damageBreakdown.test.ts`
  - `npx vitest run src/game/systems/damageBreakdown.test.ts src/game/systems/combat.test.ts src/game/systems/blessingAndBoss.test.ts --reporter=dot`

---

## Session 2B: Per-Run Damage Breakdown — Compact ResultScreen Recap Bar
- **Goal**: Display a sleek, single-glance damage breakdown bar and MVP damage source tag on `ResultScreen.tsx` without crowding mobile viewports or breaking existing ResultScreen tests.
- **Allowed Files (Scope Guard)**:
  - `src/ui/ResultScreen.tsx`
  - `src/data/i18n.ts` (add concise `zh`/`en` labels for breakdown title, 4 buckets, and MVP tag)
- **Requirements**:
  - Render only when `breakdown && breakdown.total > 0`.
  - Keep it ultra-compact: 1 slim rounded multi-segment horizontal bar (distinct colors for Basic / Signature / Blessing / Other) + 1 compact wrapping legend row showing `icon + label + % + formatNumber(amount)` + MVP highlight on the top source.
  - Must fit cleanly on both desktop (`1280x720`) and mobile landscape (`844x390`) without pushing the Return to Kitchen button off-screen or altering gamepad navigation / Spacebar settlement shortcut.
  - Add `data-testid="result-damage-breakdown"`.
- **Forbidden**: Do NOT touch `src/game/*`, `src/ui/ModalHost.tsx`, or other modals.
- **Local Verification**:
  - `npx tsc --noEmit`
  - `npx biome check src/ui/ResultScreen.tsx src/data/i18n.ts`
  - `npm run build`
  - `npx playwright test e2e/boot.spec.ts --reporter=line`
