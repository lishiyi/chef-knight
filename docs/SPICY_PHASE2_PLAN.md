# Spicy Mode Phase 2 Implementation Plan (Boss Phase 2 + Golden Elite Attacks)

> Baseline: `main` (`cd1a851`, 2026-12-08).  
> Strategy: **Module 2A (Boss 50% HP Enraged Phase 2)** + **Scheme B1 (Golden Elite Telegraphed Lunge/Shot only; regular mobs stay 0 damage)**.  
> All Phase 2 mechanics are gated inside `src/data/difficulty.ts` so `'relaxed'` maintains 100% parity and future promotion of `'spicy'` to default Standard mode stays a 2-file flip.

---

## 1. Global Guardrails (Phase 2)

1. **`relaxed` 100% Parity**: Every Phase 2 flag/multiplier is neutral in `'relaxed'` (`bossPhase2Enabled: false`, `eliteAttackEnabled: false`, all multipliers `1.0`). Zero behavioral change in `'relaxed'`.
2. **25 HP (1 Chef Hat) Damage Model Preserved**: All Boss Phase 2 and Elite attacks deal `25` HP. No health-bar or HP-system refactor.
3. **No Extra Economy Multipliers**: Keep existing Spicy reward multipliers unchanged (`coinRewardMult: 1.35`, `ingredientDropMult: 1.25`, `weaponMasteryMult: 1.50`).
4. **Zero New Art & Zero Hot-Path Allocations**: Reuse `gradientCache`, `drawPrimitives`, `BossTelegraphRenderer`, and the existing `enemyProjectiles` pipeline. Never call `createRadialGradient` / `createLinearGradient` per frame.
5. **Test Hygiene**: Import all tunable constants from `src/data/difficulty.ts` (no hardcoded numeric literals in tests). Mock `Math.random` if any test touches probabilistic paths.

---

## 2. Config Extensions (`src/data/difficulty.ts`)

Add the following fields to `DungeonDifficultyConfig` (and `DUNGEON_DIFFICULTY_CONFIG`):

| Parameter | `'relaxed'` | `'spicy'` | Purpose & Guardrail |
|---|---:|---:|---|
| `bossPhase2Enabled` | `false` | `true` | Enables 50% HP Boss Enraged Phase 2 |
| `bossPhase2HpThreshold` | `0.5` | `0.5` | Triggers once when `hp > 0 && hp <= maxHp * threshold` |
| `bossPhase2CooldownMult` | `1.0` | `0.85` | Stacks with `bossCooldownMult` (`0.75 * 0.85 ≈ 0.6375`), clamped to `bossCooldownMinSec` (`0.6s`) |
| `bossPhase2ProjectileSpeedMult` | `1.0` | `1.12` | Mild speed boost while keeping projectiles readable/dodgeable |
| `bossPhase2ProjectileVolleyCap` | `12` | `14` | Slightly wider volley ceiling during enraged phase |
| `bossPhase2AngleOffsetRad` | `0` | `Math.PI / 12` | Alternates ring/fan angle every other volley to prevent dead-angle camping |
| `eliteAttackEnabled` | `false` | `true` | Enables telegraphed attacks for **Golden Elites only** (regular mobs remain 0 damage) |
| `eliteAttackDamage` | `0` | `25` | Strictly 1 Chef Hat (`25` HP) |
| `eliteInitialAttackDelaySec` | `0` | `1.6` | Grace delay after spawn/room entry so players are never hit on frame 1 |
| `eliteLungeMaxBiomeOrder` | `3` | `3` | Biomes 1–3 Elites perform telegraphed lunge |
| `eliteLungeRangePx` | `0` | `230` | Trigger distance for Biome 1–3 Elite lunge |
| `eliteLungeTelegraphSec` | `0` | `0.7` | Pause + locked red lane warning before dash |
| `eliteLungeDurationSec` | `0` | `0.34` | Dash duration (stops cleanly at room bounds) |
| `eliteLungeSpeed` | `0` | `420` | Lunge dash speed (px/sec) |
| `eliteLungeCooldownSec` | `0` | `4.0` | Post-lunge cooldown |
| `eliteShotRangePx` | `0` | `340` | Trigger distance for Biome 4–8 Elite shot |
| `eliteShotTelegraphSec` | `0` | `0.65` | Pause + glowing aim telegraph before firing |
| `eliteShotSpeed` | `0` | `230` | Readable high-contrast slow projectile speed (px/sec) |
| `eliteShotSpreadRad` | `0` | `0.42` | Narrow 3-shot fan spread for Biomes 6–8 (`order >= 6`) |
| `eliteShotCooldownSec` | `0` | `3.8` | Post-shot cooldown |

---

## 3. Atomic Sessions

### Session 2A — Boss 50% HP Enraged Phase 2 (`spicy` only)
- **Recommended Model**: `Gemini 4 Neon` (`medium`)
- **Scope Guard (Allowed Files)**:
  - **Modify**: `src/data/difficulty.ts`, `src/data/i18n.ts`, `src/game/core/DungeonEntities.ts`, `src/game/core/Snapshot.ts`, `src/game/core/SnapshotBuilder.ts`, `src/game/systems/BossPatternSystem.ts`, `src/game/render/entities/EnemyBossRenderer.ts`, `src/ui/hud/BossHealthBar.tsx`, `src/game/systems/difficulty.test.ts`
  - **Out of Scope**: Do NOT edit `EnemyAISystem.ts`, `CombatSystem.ts`, `TrapSystem.ts`, `SaveManager.ts`, `BiomeSelectModal.tsx`, `SpawnSystem.ts`, `upgrades.ts`, or `e2e/*` (preserve all existing `data-testid`s and `'relaxed'` behavior).
- **Deliverables**:
  1. **`src/data/difficulty.ts`**: Add the 6 `bossPhase2*` fields from Section 2 (leave `elite*` fields for Session 2B so Session 2A stays minimal and crisp).
  2. **`src/game/core/DungeonEntities.ts`**: Add optional `bossEnraged?: boolean` on `EnemyEntity`.
  3. **`src/game/systems/BossPatternSystem.ts`**:
     - Export pure helper `shouldTriggerBossPhase2(boss, config): boolean` (`config.bossPhase2Enabled && !boss.bossEnraged && boss.hp > 0 && boss.hp <= boss.maxHp * config.bossPhase2HpThreshold`).
     - Update `scaleBossCooldown(baseCooldownSec, config, enraged = false)` and `scaleBossProjectileCount(baseCount, config, enraged = false)` to incorporate `bossPhase2CooldownMult` (clamped by `bossCooldownMinSec`) and `bossPhase2ProjectileVolleyCap` while keeping `relaxed` exact identity.
     - In `stepBossAI`:
       - When `shouldTriggerBossPhase2(enemy, difficultyConfig)` is true, set `enemy.bossEnraged = true`, and emit non-blocking feedback using existing `CombatStepCallbacks` (floating text `'🔥 狂暴！'`, light screen shake / roar SFX via existing callback methods — no invulnerability lock or DPS stall).
       - While `enemy.bossEnraged`, scale projectile speed by `bossPhase2ProjectileSpeedMult`, apply `enraged = true` to cooldown & volley cap, and alternate angular offset (`(enemy.bossSkillCount ?? 0) % 2 === 1 ? bossPhase2AngleOffsetRad : 0`) on `effectiveFireRing` (and small alternating offset on `effectiveFireFan` when volley count >= 3) to break static dead-angle camping.
  4. **Snapshot & HUD (`Snapshot.ts`, `SnapshotBuilder.ts`, `BossHealthBar.tsx`, `i18n.ts`)**:
     - Add `readonly enraged: boolean` to `ActiveBossSnapshot` and populate from `Boolean(activeBoss.bossEnraged)`.
     - Add `boss_enraged_badge` (`zh: '🔥 狂暴'`, `en: '🔥 Enraged'`) to `src/data/i18n.ts`.
     - In `BossHealthBar.tsx`, when `boss.enraged` is true, apply an enraged crimson-orange pulse border/bar accent and render a compact badge (`data-testid="boss-enraged-badge"`). Keep all existing `data-testid`s intact.
  5. **Canvas Aura (`src/game/render/entities/EnemyBossRenderer.ts`)**:
     - When `enemy.isBoss && enemy.bossEnraged`, draw a pulsing red-orange enraged aura beneath the Boss using cached sprites/primitives (`gradientCache` / `drawPrimitives`) with **zero per-frame gradient creation**.
  6. **Unit Tests (`src/game/systems/difficulty.test.ts`)**:
     - Assert `relaxed` never triggers `bossEnraged` even below 50% HP and keeps cooldown/speed/cap unchanged.
     - Assert `spicy` triggers `bossEnraged` once at `<= 50%` HP (idempotent on subsequent ticks), stacks cooldown (`bossCooldownMult * bossPhase2CooldownMult` with `bossCooldownMinSec` floor), scales projectile speed by `bossPhase2ProjectileSpeedMult`, caps volleys at `bossPhase2ProjectileVolleyCap`, and alternates volley angle offset.
     - Assert `ActiveBossSnapshot.enraged` reflects live Boss enraged state.
- **Local Verification**:
  - `npx tsc --noEmit`
  - `npx biome check src/data/difficulty.ts src/data/i18n.ts src/game/core/DungeonEntities.ts src/game/core/Snapshot.ts src/game/core/SnapshotBuilder.ts src/game/systems/BossPatternSystem.ts src/game/render/entities/EnemyBossRenderer.ts src/ui/hud/BossHealthBar.tsx src/game/systems/difficulty.test.ts`
  - `npm run test -- --reporter=dot`

---

### Session 2B — Golden Elite Telegraphed Lunge / Shot (`spicy` only, Scheme B1)
- **Recommended Model**: `Gemini 4 Neon` (`medium`)
- **Scope Guard (Allowed Files)**:
  - **Modify**: `src/data/difficulty.ts`, `src/game/core/DungeonEntities.ts`, `src/game/systems/EnemyAISystem.ts`, `src/game/systems/CombatSystem.ts` (grep + targeted line reads only), `src/game/render/BossTelegraphRenderer.ts`, `src/game/render/entities/EnemyBossRenderer.ts`, `src/game/systems/difficulty.test.ts`
  - **Out of Scope**: Do NOT edit `BossPatternSystem.ts`, `TrapSystem.ts`, `SaveManager.ts`, `SpawnSystem.ts`, `src/ui/*`, `upgrades.ts`, or `e2e/*`. Regular mobs MUST remain 0 contact damage / 0 projectiles.
- **Deliverables**:
  1. **`src/data/difficulty.ts`**: Add the `elite*` config fields from Section 2 (`relaxed`: disabled / `0`; `spicy`: enabled with `eliteAttackDamage: 25`, grace delay `1.6s`, Biome 1–3 lunge, Biome 4–8 shot).
  2. **`src/game/core/DungeonEntities.ts`**: Add minimal optional scalar state fields on `EnemyEntity` for Elite attacks (`eliteAttackMode?: 'lunge' | 'shot'`, `eliteAttackCooldownSec?: number`, `eliteAttackTimerSec?: number`, `eliteAttackHitPlayer?: boolean`) while reusing existing `chargePhase` (`'idle' | 'telegraph' | 'charging'`), `chargeDirX`, `chargeDirY`.
  3. **`src/game/systems/EnemyAISystem.ts` + `src/game/systems/CombatSystem.ts`**:
     - Pass `difficultyConfig` and `biomeOrder` (resolved once from `BIOMES_BY_ID.get(biomeId)?.order ?? 1` in `stepCombat`) plus existing projectile fan/ring emitter callback into `EnemyAISystem`.
     - For `enemy.isElite && !enemy.isBoss && difficultyConfig.eliteAttackEnabled`:
       - Initialize `eliteAttackCooldownSec = difficultyConfig.eliteInitialAttackDelaySec` on first tick so entering a side room grants a `1.6s` reaction grace window.
       - **Biomes 1–3 (`biomeOrder <= eliteLungeMaxBiomeOrder`)**: When cooldown <= 0 and player within `eliteLungeRangePx`, enter `chargePhase = 'telegraph'` (`eliteAttackMode = 'lunge'`, `eliteAttackTimerSec = eliteLungeTelegraphSec`), locking `chargeDirX`/`chargeDirY` toward player. On timer expire, switch to `chargePhase = 'charging'` (`eliteLungeDurationSec`) moving at `eliteLungeSpeed` (clamped/stopped at room playable bounds); on overlap with player, call `damagePlayer(difficultyConfig.eliteAttackDamage)` at most once per lunge (`eliteAttackHitPlayer = true`). Then reset to `'idle'` with `eliteLungeCooldownSec`.
       - **Biomes 4–8 (`biomeOrder > eliteLungeMaxBiomeOrder`)**: When cooldown <= 0 and player within `eliteShotRangePx`, enter `chargePhase = 'telegraph'` (`eliteAttackMode = 'shot'`, `eliteAttackTimerSec = eliteShotTelegraphSec`), locking aim vector toward player. On timer expire, emit `1` aimed projectile (Biomes 4–5) or `3` narrow-fan projectiles with `eliteShotSpreadRad` (Biomes 6–8) at `eliteShotSpeed` and `eliteAttackDamage` (`25` HP) via existing `enemyProjectiles` pipeline, then reset to `'idle'` with `eliteShotCooldownSec`.
     - Regular non-elite mobs (`!enemy.isElite && !enemy.isBoss`) are 100% untouched (0 damage, 0 projectiles).
  4. **Canvas Telegraphs (`BossTelegraphRenderer.ts` / `EnemyBossRenderer.ts`)**:
     - When `enemy.isElite && !enemy.isBoss && enemy.chargePhase === 'telegraph'`, render a clear high-contrast red lunge lane (for `'lunge'`) or glowing aim line + warning ring (for `'shot'`) using existing `drawPrimitives` / `gradientCache` with zero per-frame gradient allocations.
  5. **Unit Tests (`src/game/systems/difficulty.test.ts`)**:
     - Assert `relaxed` Elites never enter telegraph/charge or spawn projectiles.
     - Assert `spicy` regular mobs (`isElite: false`) still deal 0 damage and emit 0 projectiles.
     - Assert `spicy` Elite respects `eliteInitialAttackDelaySec` grace delay on first ticks.
     - Assert Biome 1–3 `spicy` Elite executes `telegraph` → `charging` lunge and deals exactly `25` HP once per lunge (respecting i-frames/shields).
     - Assert Biome 4–5 `spicy` Elite fires `1` projectile (`25` HP) and Biome 6–8 `spicy` Elite fires `3` fan projectiles (`25` HP each) after `eliteShotTelegraphSec`.
- **Local Verification**:
  - `npx tsc --noEmit`
  - `npx biome check src/data/difficulty.ts src/game/core/DungeonEntities.ts src/game/systems/EnemyAISystem.ts src/game/systems/CombatSystem.ts src/game/render/BossTelegraphRenderer.ts src/game/render/entities/EnemyBossRenderer.ts src/game/systems/difficulty.test.ts`
  - `npm run test -- --reporter=dot`
