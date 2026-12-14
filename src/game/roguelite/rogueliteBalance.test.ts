import { describe, expect, it } from 'vitest';
import { BIOME_BOSS_BY_BIOME, DEFAULT_WEAPON_ID, ENEMIES_BY_ID } from '@/data';
import {
  DEFAULT_CHEF_ARCHETYPE_ID,
  getRogueliteAutoModuleDef,
  getRogueliteShopItemDef,
  getWeaponModsForWeapon,
  ROGUELITE_AUTO_MODULES,
  ROGUELITE_FLOORS_PER_STAGE,
  ROGUELITE_MAX_MODULE_SLOTS,
  ROGUELITE_MAX_MODULE_TIER,
  ROGUELITE_SHOP_ITEMS,
  ROGUELITE_STAGE_COUNT,
  ROGUELITE_TOTAL_WAVES,
  ROGUELITE_WAVES,
  ROGUELITE_WEAPON_MOD_WAVES,
  type RogueliteEquippedModule,
  type RogueliteStatDelta,
} from '@/data/roguelite';
import { GameEngine } from '@/game/core/GameEngine';
import { SaveManager } from '@/game/core/SaveManager';
import { createMemoryStorageWithStore } from '@/test/testHelpers';
import { computeGoblinSummonPowerMult } from './RogueliteAutoModuleSystem';
import { RogueliteSaveStore } from './RogueliteSaveStore';
import {
  computeRogueliteEnemyHp,
  computeRogueliteEnemyXp,
  computeRogueliteLevelWeaponMult,
  computeRogueliteXpForNextLevel,
  computeWaveKillGoldSoftCap,
  getRogueliteWaveSpawnLayer,
  RARITY_STAT_MULT,
  ROGUELITE_EMPTY_SLOT_WEAPON_DAMAGE_BONUS,
  ROGUELITE_TIP_JAR_INTEREST_CAP_PER_STACK,
  ROGUELITE_TIP_JAR_INTEREST_RATE,
  ROGUELITE_WAVE_KILL_GOLD_SOFT_CAP_MULT,
} from './RogueliteSessionController';
import {
  buyShopOffer,
  computeOfferPrice,
  computeRerollCost,
  generateShopOffers,
  mergeTwoModules,
  rollBossKillReward,
  rollShopRarity,
} from './rogueliteShopLogic';
import {
  computeRogueliteStats,
  ROGUELITE_STAT_CAPS,
  type RogueliteComputedStats,
} from './rogueliteStats';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function assertAllComputedStatsFinite(stats: RogueliteComputedStats, contextLabel: string): void {
  const numericEntries: Array<[string, number]> = [
    ['maxHp', stats.maxHp],
    ['hpRegenPerSec', stats.hpRegenPerSec],
    ['armor', stats.armor],
    ['armorDamageReduction', stats.armorDamageReduction],
    ['damageTakenMult', stats.damageTakenMult],
    ['dodgePct', stats.dodgePct],
    ['flatDamage', stats.flatDamage],
    ['damageMult', stats.damageMult],
    ['finalDamage', stats.finalDamage],
    ['attackSpeedMult', stats.attackSpeedMult],
    ['attackSpeed', stats.attackSpeed],
    ['critChancePct', stats.critChancePct],
    ['critDamageMult', stats.critDamageMult],
    ['lifestealPct', stats.lifestealPct],
    ['moveSpeedMult', stats.moveSpeedMult],
    ['moveSpeed', stats.moveSpeed],
    ['attackRangeMult', stats.attackRangeMult],
    ['attackRange', stats.attackRange],
    ['pickupRadiusMult', stats.pickupRadiusMult],
    ['pickupRadius', stats.pickupRadius],
    ['luck', stats.luck],
    ['skillCooldownPct', stats.skillCooldownPct],
    ['skillCooldownMult', stats.skillCooldownMult],
    ['summonPowerMult', stats.summonPowerMult],
    ['shopDiscountPct', stats.shopDiscountPct],
    ['enemyBulletSpeedMult', stats.enemyBulletSpeedMult],
  ];

  for (const [key, value] of numericEntries) {
    expect(Number.isFinite(value), `${contextLabel}: ${key}=${value} must be finite`).toBe(true);
  }
  expect(stats.maxHp).toBeGreaterThanOrEqual(ROGUELITE_STAT_CAPS.minMaxHp);
  expect(stats.dodgePct).toBeLessThanOrEqual(ROGUELITE_STAT_CAPS.maxDodgePct);
  expect(stats.critChancePct).toBeLessThanOrEqual(ROGUELITE_STAT_CAPS.maxCritChancePct);
  expect(stats.damageTakenMult).toBeGreaterThan(0);
}

function estimateWeaponDps(
  stats: RogueliteComputedStats,
  equippedModules: readonly RogueliteEquippedModule[],
  level = 1,
): number {
  const emptySlots = Math.max(0, ROGUELITE_MAX_MODULE_SLOTS - equippedModules.length);
  const emptyBonus = 1 + emptySlots * ROGUELITE_EMPTY_SLOT_WEAPON_DAMAGE_BONUS;
  const levelWeaponMult = computeRogueliteLevelWeaponMult(level);
  const critEv = 1 + stats.critChancePct * (stats.critDamageMult - 1);
  return stats.finalDamage * emptyBonus * levelWeaponMult * stats.attackSpeed * critEv;
}

function estimateBuildDps(
  stats: RogueliteComputedStats,
  equippedModules: readonly RogueliteEquippedModule[],
  level = 1,
): number {
  const weaponDps = estimateWeaponDps(stats, equippedModules, level);

  let moduleDps = 0;
  for (const mod of equippedModules) {
    const def = getRogueliteAutoModuleDef(mod.moduleId);
    const spec = def?.tiers[mod.tier];
    if (!def || !spec) continue;
    const effectiveCd = Math.max(0.18, spec.cooldownSec * stats.skillCooldownMult);
    const powerMult =
      def.kind === 'goblin_summon'
        ? computeGoblinSummonPowerMult(stats.summonPowerMult)
        : stats.summonPowerMult;
    const boltCritMult =
      mod.moduleId === 'mod_skewer_crossbow'
        ? 1 + stats.critChancePct * (stats.critDamageMult - 1)
        : 1;
    const perCastDmg =
      stats.finalDamage *
      spec.damageMult *
      powerMult *
      boltCritMult *
      Math.max(1, spec.projectileOrUnitCount * 0.65);
    moduleDps += perCastDmg / effectiveCd;
  }

  return weaponDps + moduleDps;
}

/**
 * Single-target Boss DPS breakdown:
 * - Main weapon contributes single-target DPS during active melee windows (~0.55–0.65 uptime).
 * - Auto-modules & goblin summons keep firing while dodging (~0.85–0.95 uptime):
 *   - Chain lightning hits the Boss once per cast.
 *   - Rolling pin, hammer, and goblin turrets scale with projectile/unit count (~0.85 connect rate).
 *   - Orbiting spatulas share a per-enemy hit cooldown during close-range windows (~0.35).
 */
function estimateBossDpsBreakdown(
  stats: RogueliteComputedStats,
  equippedModules: readonly RogueliteEquippedModule[],
  level = 1,
): { readonly weaponDps: number; readonly moduleBossDps: number } {
  const weaponDps = estimateWeaponDps(stats, equippedModules, level);

  let moduleBossDps = 0;
  let bestOrbitBossDps = 0;
  for (const mod of equippedModules) {
    const def = getRogueliteAutoModuleDef(mod.moduleId);
    const spec = def?.tiers[mod.tier];
    if (!def || !spec) continue;
    const effectiveCd = Math.max(0.18, spec.cooldownSec * stats.skillCooldownMult);
    if (mod.moduleId === 'mod_orbiting_spatulas') {
      const orbitDps =
        (stats.finalDamage * spec.damageMult * stats.summonPowerMult * 0.35) / effectiveCd;
      bestOrbitBossDps = Math.max(bestOrbitBossDps, orbitDps);
      continue;
    }
    const powerMult =
      def.kind === 'goblin_summon'
        ? computeGoblinSummonPowerMult(stats.summonPowerMult)
        : stats.summonPowerMult;
    const boltCritMult =
      mod.moduleId === 'mod_skewer_crossbow'
        ? (1 + stats.critChancePct * (stats.critDamageMult - 1)) * (mod.tier >= 4 ? 1.2 : 1)
        : 1;
    const singleTargetHits =
      mod.moduleId === 'mod_chain_lightning_stove'
        ? 1
        : mod.moduleId === 'mod_skewer_crossbow'
          ? Math.max(1, spec.projectileOrUnitCount * 0.92)
          : mod.moduleId === 'mod_frost_shaved_ice'
            ? Math.max(1, Math.min(2.2, spec.projectileOrUnitCount * 0.4))
            : mod.moduleId === 'mod_soup_patrol_goblin'
              ? Math.max(0.35, spec.projectileOrUnitCount * 0.35)
              : mod.moduleId === 'mod_chili_turret_goblin'
                ? Math.max(0.65, spec.projectileOrUnitCount * 0.55)
                : mod.moduleId === 'mod_pepper_mortar_goblin'
                  ? Math.max(0.75, spec.projectileOrUnitCount * 0.65)
                  : Math.max(1, spec.projectileOrUnitCount * 0.85);
    const perCastDmg =
      stats.finalDamage * spec.damageMult * powerMult * boltCritMult * singleTargetHits;
    moduleBossDps += perCastDmg / effectiveCd;
  }

  return { weaponDps, moduleBossDps: moduleBossDps + bestOrbitBossDps };
}

function estimateEffectiveHp(stats: RogueliteComputedStats, waveDurationSec: number): number {
  const mitigationDenom = Math.max(0.1, stats.damageTakenMult * (1 - stats.dodgePct));
  const sustainHp = stats.hpRegenPerSec * waveDurationSec * 0.5;
  return (stats.maxHp + sustainHp) / mitigationDenom;
}

function buildScaledLevelUpDelta(
  profile: 'balanced' | 'glass_cannon',
  pickIndex: number,
  rarityMult: number,
): RogueliteStatDelta {
  const balancedBuilders: ReadonlyArray<(m: number) => RogueliteStatDelta> = [
    (m) => ({ flatDamage: Math.max(1, Math.round(2 * m)) }),
    (m) => ({ damagePct: Math.round(8 * m) / 100 }),
    (m) => ({ maxHp: Math.round(10 * m) }),
    (m) => ({ attackSpeedPct: Math.round(7 * m) / 100 }),
    (m) => ({ armor: Math.max(1, Math.round(1.3 * m)) }),
    (m) => ({ critChancePct: Math.round(4 * m) / 100 }),
    (m) => ({ hpRegenPerSec: Math.round(5 * m) / 10 }),
    (m) => ({ summonPowerPct: Math.round(8 * m) / 100 }),
    (m) => ({ dodgePct: Math.round(3 * m) / 100 }),
  ];
  const glassCannonBuilders: ReadonlyArray<(m: number) => RogueliteStatDelta> = [
    (m) => ({ flatDamage: Math.max(1, Math.round(2 * m)) }),
    (m) => ({ damagePct: Math.round(8 * m) / 100 }),
    (m) => ({ attackSpeedPct: Math.round(7 * m) / 100 }),
    (m) => ({ critChancePct: Math.round(4 * m) / 100 }),
    (m) => ({ critDamagePct: Math.round(12 * m) / 100 }),
    (m) => ({ summonPowerPct: Math.round(8 * m) / 100 }),
    (m) => ({ skillCooldownPct: Math.round(4 * m) / 100 }),
  ];
  const builders = profile === 'glass_cannon' ? glassCannonBuilders : balancedBuilders;
  return builders[pickIndex % builders.length]!(rarityMult);
}

describe('Roguelite ("Hearth Trial") 24-Wave Balance, Economy & Catalog Verification', () => {
  it('maintains a 24-wave total duration within 10–35 minutes and smooth monotonic wave scaling with zero cliffs', () => {
    expect(ROGUELITE_WAVES).toHaveLength(ROGUELITE_TOTAL_WAVES);
    expect(ROGUELITE_TOTAL_WAVES).toBe(ROGUELITE_STAGE_COUNT * ROGUELITE_FLOORS_PER_STAGE);

    const totalDurationSec = ROGUELITE_WAVES.reduce((sum, w) => sum + w.durationSec, 0);
    expect(totalDurationSec).toBeGreaterThanOrEqual(10 * 60);
    expect(totalDurationSec).toBeLessThanOrEqual(35 * 60);

    let prevBossHp = 0;
    for (let i = 0; i < ROGUELITE_WAVES.length; i += 1) {
      const w = ROGUELITE_WAVES[i]!;
      expect(w.waveNumber).toBe(i + 1);
      expect(Number.isFinite(w.enemyHpMult)).toBe(true);
      expect(Number.isFinite(w.normalEnemyBaseHp)).toBe(true);
      expect(Number.isFinite(w.enemyDamageMult)).toBe(true);
      expect(Number.isFinite(w.trapDensityMult)).toBe(true);
      expect(Number.isFinite(w.bulletDensityMult)).toBe(true);
      expect(w.enemyHpMult).toBeGreaterThan(0);
      expect(w.normalEnemyBaseHp).toBeGreaterThan(0);
      expect(w.enemyDamageMult).toBeGreaterThan(0);
      expect(w.clearBountyGold).toBeGreaterThan(0);
      expect(w.durationSec).toBeGreaterThan(0);

      if (i > 0) {
        const prev = ROGUELITE_WAVES[i - 1]!;
        const hpRatio = w.normalEnemyBaseHp / prev.normalEnemyBaseHp;
        const dmgRatio = w.enemyDamageMult / prev.enemyDamageMult;
        expect(hpRatio, `Wave ${prev.waveNumber}->${w.waveNumber} HP cliff`).toBeLessThanOrEqual(
          1.65,
        );
        expect(hpRatio, `Wave ${prev.waveNumber}->${w.waveNumber} HP drop`).toBeGreaterThan(1.0);
        expect(dmgRatio, `Wave ${prev.waveNumber}->${w.waveNumber} DMG cliff`).toBeLessThanOrEqual(
          1.45,
        );
        expect(
          dmgRatio,
          `Wave ${prev.waveNumber}->${w.waveNumber} DMG drop`,
        ).toBeGreaterThanOrEqual(1.0);
      }

      if (w.isBossWave) {
        expect(w.bossKillBonusGold).toBeGreaterThan(0);
        expect(w.bossBaseHp).toBeGreaterThan(prevBossHp);
        prevBossHp = w.bossBaseHp;
        expect(w.bossId).toBe(BIOME_BOSS_BY_BIOME.get(w.biomeId)?.id);
      } else {
        expect(w.bossBaseHp).toBe(0);
      }
    }

    for (const modWave of ROGUELITE_WEAPON_MOD_WAVES) {
      expect(ROGUELITE_WAVES[modWave - 1]?.grantsWeaponMod).toBe(true);
    }
  });

  it('simulates Waves 1–24 economy, level-ups, cap restraint, TTK, Boss anti-melt & executability for balanced and glass_cannon builds', () => {
    const seeds = [101, 202, 303, 404, 505, 606];
    const spatulaMods = getWeaponModsForWeapon(DEFAULT_WEAPON_ID);

    for (const profile of ['balanced', 'glass_cannon'] as const) {
      const bossTelemetryByStage: Array<
        Array<{
          bossHp: number;
          durationSec: number;
          ttk55: number;
          ttk65: number;
        }>
      > = Array.from({ length: ROGUELITE_STAGE_COUNT }, () => []);

      for (const seed of seeds) {
        const rng = mulberry32(seed + (profile === 'glass_cannon' ? 999 : 0));
        let gold = 0;
        let level = 1;
        let xp = 0;
        const levelUpStatDeltas: RogueliteStatDelta[] = [];
        let ownedItems: Record<string, number> = {};
        let equippedModules: RogueliteEquippedModule[] = [];
        let carriedShopOffers: ReturnType<typeof generateShopOffers> | undefined;
        const weaponModIds: string[] = [];
        let bossesSinceLastMythic = 0;
        let modSeq = 0;

        const dpsByWave: number[] = [];
        const ehpByWave: number[] = [];
        const ttkByWave: number[] = [];
        const incomeByWave: number[] = [];
        const spentByWave: number[] = [];
        let totalPurchases = 0;
        let bossesExecutable = 0;

        for (const wave of ROGUELITE_WAVES) {
          const stats = computeRogueliteStats({
            archetypeId: DEFAULT_CHEF_ARCHETYPE_ID,
            levelUpStatDeltas,
            ownedItems,
            equippedModules,
            weaponModIds,
          });
          assertAllComputedStatsFinite(stats, `${profile} seed=${seed} wave=${wave.waveNumber}`);

          const dps = estimateBuildDps(stats, equippedModules, level);
          const ehp = estimateEffectiveHp(stats, wave.durationSec);
          expect(Number.isFinite(dps) && dps > 0).toBe(true);
          expect(Number.isFinite(ehp) && ehp > 0).toBe(true);
          dpsByWave.push(dps);
          ehpByWave.push(ehp);

          // Estimate wave average normal enemy HP using floor-shifted biome layer & entry weights
          const layer = getRogueliteWaveSpawnLayer(wave)!;
          const totalWeight = layer.spawnPool.reduce((sum, entry) => sum + entry.weight, 0);
          const avgEnemyHp =
            layer.spawnPool.reduce((sum, entry) => {
              const eDef = ENEMIES_BY_ID.get(entry.enemyId);
              const tier = eDef?.tierInBiome ?? 1;
              return sum + computeRogueliteEnemyHp(wave, tier, false) * entry.weight;
            }, 0) / Math.max(1, totalWeight);

          // Per-mob normal TTK against main weapon single-target DPS (since modules spread across the crowd)
          const stBreakdown = estimateBossDpsBreakdown(stats, equippedModules, level);
          const avgTtkSec = avgEnemyHp / Math.max(1, stBreakdown.weaponDps);
          ttkByWave.push(avgTtkSec);

          // Spawn supply cap aligned with v1.2-E lowFieldBoost (0.6), batchSize=2, & min interval (0.32s)
          const baseWaveInterval = wave.isBossWave ? 3.0 : 1.28;
          const batchFactor = wave.isBossWave ? 1.0 : 1.35;
          const spawnSupplyCap = Math.max(
            8,
            Math.floor(
              (wave.durationSec / Math.max(0.32, baseWaveInterval * wave.spawnIntervalMult * 0.6)) *
                batchFactor,
            ),
          );
          const killsFromDps = Math.floor((dps * wave.durationSec * 0.45) / avgEnemyHp);
          const estimatedKills = Math.max(
            4,
            Math.min(spawnSupplyCap, Math.max(8, Math.round(killsFromDps))),
          );

          // Kill gold drop aligned with spawnEnemyCoinXpDrop fractional carry + per-wave soft cap
          const luckBonusMult = 1 + Math.max(0, stats.luck) * 0.004;
          const rawNormalGold = (0.92 + wave.stageIndex * 0.26) * luckBonusMult;
          const softCap = computeWaveKillGoldSoftCap(wave);
          const eliteKills = wave.isBossWave ? 0 : wave.stageIndex >= 2 ? 2 : 1;
          let killGoldThisWave = 0;
          for (let k = 0; k < estimatedKills; k += 1) {
            let dropGold = Math.floor(rawNormalGold) + (rng() < rawNormalGold % 1 ? 1 : 0);
            if (killGoldThisWave >= softCap) {
              dropGold = Math.floor(dropGold * ROGUELITE_WAVE_KILL_GOLD_SOFT_CAP_MULT);
            }
            killGoldThisWave += dropGold;
          }
          for (let e = 0; e < eliteKills; e += 1) {
            let eliteGold = Math.max(2, Math.round((4 + wave.stageIndex * 0.9) * luckBonusMult));
            if (killGoldThisWave >= softCap) {
              eliteGold = Math.floor(eliteGold * ROGUELITE_WAVE_KILL_GOLD_SOFT_CAP_MULT);
            }
            killGoldThisWave += eliteGold;
          }
          const avgNormalXp =
            layer.spawnPool.reduce((sum, entry) => {
              const eDef = ENEMIES_BY_ID.get(entry.enemyId);
              const tier = eDef?.tierInBiome ?? 1;
              return sum + computeRogueliteEnemyXp(wave, tier, false) * entry.weight;
            }, 0) / Math.max(1, totalWeight);
          const avgEliteXp =
            layer.spawnPool.reduce((sum, entry) => {
              const eDef = ENEMIES_BY_ID.get(entry.enemyId);
              const tier = eDef?.tierInBiome ?? 1;
              return sum + computeRogueliteEnemyXp(wave, tier, true) * entry.weight;
            }, 0) / Math.max(1, totalWeight);

          let waveIncome = killGoldThisWave + wave.clearBountyGold;
          const tipJarStacks = ownedItems['rl_item_golden_tip_jar'] ?? 0;
          if (tipJarStacks > 0) {
            waveIncome += Math.min(
              ROGUELITE_TIP_JAR_INTEREST_CAP_PER_STACK * tipJarStacks,
              Math.floor(gold * ROGUELITE_TIP_JAR_INTEREST_RATE * tipJarStacks),
            );
          }

          // Boss kill bonus, free reward item & TTK bounds when facing standalone bossBaseHp
          if (wave.isBossWave) {
            const bossHp = wave.bossBaseHp;
            const conservativeBossDps =
              stBreakdown.weaponDps * 0.55 + stBreakdown.moduleBossDps * 0.85;
            const aggressiveBossDps =
              stBreakdown.weaponDps * 0.65 + stBreakdown.moduleBossDps * 0.95;
            const estBossTtkAt65 = bossHp / Math.max(1, aggressiveBossDps);
            const estBossTtkAt55 = bossHp / Math.max(1, conservativeBossDps);
            bossTelemetryByStage[wave.stageIndex - 1]!.push({
              bossHp,
              durationSec: wave.durationSec,
              ttk55: estBossTtkAt55,
              ttk65: estBossTtkAt65,
            });
            if (conservativeBossDps * wave.durationSec >= bossHp) {
              bossesExecutable += 1;
              waveIncome +=
                wave.bossKillBonusGold +
                Math.max(8, Math.round((12 + wave.stageIndex * 2.5) * luckBonusMult));
              xp += computeRogueliteEnemyXp(wave, 3, false, true);
              // Mirror RogueliteSessionController.grantRandomBossKillItem()
              const eligibleRewards = ROGUELITE_SHOP_ITEMS.filter(
                (it) => (ownedItems[it.id] ?? 0) < it.maxStacks,
              );
              if (eligibleRewards.length > 0) {
                const pickedReward =
                  eligibleRewards[Math.floor(rng() * eligibleRewards.length)] ??
                  eligibleRewards[0]!;
                ownedItems = {
                  ...ownedItems,
                  [pickedReward.id]: (ownedItems[pickedReward.id] ?? 0) + 1,
                };
              }
            }
          }

          gold += waveIncome;
          incomeByWave.push(waveIncome);
          // Kill XP is granted directly on enemy defeat (100% capture, no ground orb loss)
          xp += Math.round((estimatedKills * avgNormalXp + eliteKills * avgEliteXp) * 1.0);

          // Apply level-ups gained during this wave with v1.2-B rarity multipliers & templates
          let needed = computeRogueliteXpForNextLevel(level);
          while (xp >= needed) {
            xp -= needed;
            level += 1;
            const rarity = rollShopRarity(wave.waveNumber, stats.luck, rng);
            const pickedDelta = buildScaledLevelUpDelta(
              profile,
              level - 2,
              RARITY_STAT_MULT[rarity],
            );
            levelUpStatDeltas.push(pickedDelta);
            needed = computeRogueliteXpForNextLevel(level);
          }

          // Boss kill chest drop (v1.5-B: dual-track Mythic weapon mod / Mythic relic / non-common item)
          if (wave.isBossWave) {
            const bossRoll = rollBossKillReward({
              stageIndex: wave.stageIndex,
              weaponId: DEFAULT_WEAPON_ID,
              combatStyle: 'melee',
              ownedItems,
              equippedModules,
              weaponModIds,
              bossesSinceLastMythic,
              rng,
            });
            bossesSinceLastMythic = bossRoll.isMythicDrop ? 0 : bossesSinceLastMythic + 1;
            if (bossRoll.rewardKind === 'weapon_mod' && bossRoll.weaponModId) {
              weaponModIds.push(bossRoll.weaponModId);
            } else if (bossRoll.itemId) {
              ownedItems[bossRoll.itemId] = (ownedItems[bossRoll.itemId] ?? 0) + 1;
            }
          } else if (wave.grantsWeaponMod && spatulaMods.length > weaponModIds.length) {
            weaponModIds.push(spatulaMods[weaponModIds.length]!.id);
          }

          // Shop phase spending simulation (skipped after final Wave 24 victory)
          if (wave.waveNumber < ROGUELITE_TOTAL_WAVES) {
            const postStats = computeRogueliteStats({
              archetypeId: DEFAULT_CHEF_ARCHETYPE_ID,
              levelUpStatDeltas,
              ownedItems,
              equippedModules,
              weaponModIds,
            });
            let offers = generateShopOffers({
              waveNumber: wave.waveNumber,
              luck: postStats.luck,
              shopDiscountPct: postStats.shopDiscountPct,
              ownedItems,
              equippedModules,
              previousOffers: carriedShopOffers,
              rng,
            });

            let spentThisShop = 0;
            let rerolls = 0;
            const hasFreeFirstReroll = postStats.activeSpecialEffects.includes('free_first_reroll');

            const lockMergeTargets = () => {
              offers = offers.map((o) => {
                if (o.purchased || o.offerType !== 'module' || !o.tier) return o;
                const canMerge = equippedModules.some(
                  (m) =>
                    m.moduleId === o.refId &&
                    m.tier === o.tier &&
                    o.tier! < ROGUELITE_MAX_MODULE_TIER,
                );
                return canMerge ? { ...o, locked: true } : o;
              });
            };

            for (let pass = 0; pass < 3; pass += 1) {
              const priorityOf = (o: (typeof offers)[number]): number => {
                if (o.offerType === 'module' && o.tier) {
                  const canMerge = equippedModules.some(
                    (m) =>
                      m.moduleId === o.refId &&
                      m.tier === o.tier &&
                      o.tier < ROGUELITE_MAX_MODULE_TIER,
                  );
                  if (canMerge) return 0;
                  const softModuleCap = profile === 'balanced' ? 4 : ROGUELITE_MAX_MODULE_SLOTS;
                  if (equippedModules.length < softModuleCap) return 1;
                  if (equippedModules.length < ROGUELITE_MAX_MODULE_SLOTS) return 3;
                  return 4;
                }
                const def = getRogueliteShopItemDef(o.refId);
                if (def) {
                  const hasDirectDmg =
                    (def.statDelta.flatDamage ?? 0) > 0 || (def.statDelta.damagePct ?? 0) > 0;
                  if (hasDirectDmg && (def.statDelta.flatDamage ?? 0) >= 0) return 2;
                  if (def.category === 'offense') {
                    return (def.statDelta.flatDamage ?? 0) < 0 ? 4 : 3;
                  }
                  if (profile === 'balanced' && def.category === 'survival') return 3;
                }
                return 4;
              };
              const affordable = offers
                .filter((o) => !o.purchased && o.price <= gold)
                .sort((a, b) => {
                  const pa = priorityOf(a);
                  const pb = priorityOf(b);
                  if (pa !== pb) return pa - pb;
                  return a.price - b.price;
                });

              for (const offer of affordable) {
                if (offer.price > gold) continue;
                const res = buyShopOffer({
                  offers,
                  slotIndex: offer.slotIndex,
                  gold,
                  ownedItems,
                  equippedModules,
                  autoMerge: true,
                  nextInstanceId: () => {
                    modSeq += 1;
                    return `sim_mod_${modSeq}`;
                  },
                });
                if (res.ok) {
                  spentThisShop += gold - res.gold;
                  gold = res.gold;
                  offers = res.offers;
                  ownedItems = res.ownedItems;
                  equippedModules = res.equippedModules;
                  totalPurchases += 1;
                }
              }

              lockMergeTargets();
              const rerollCost = computeRerollCost(wave.waveNumber, rerolls, hasFreeFirstReroll);
              const commonFloor = computeOfferPrice(24, wave.waveNumber, postStats.shopDiscountPct);
              if (rerolls < 2 && gold >= rerollCost + commonFloor) {
                gold -= rerollCost;
                spentThisShop += rerollCost;
                rerolls += 1;
                offers = generateShopOffers({
                  waveNumber: wave.waveNumber,
                  luck: postStats.luck,
                  shopDiscountPct: postStats.shopDiscountPct,
                  ownedItems,
                  equippedModules,
                  previousOffers: offers,
                  rng,
                });
              } else {
                break;
              }
            }
            lockMergeTargets();
            carriedShopOffers = offers;
            spentByWave.push(spentThisShop);
          }
        }

        const finalStats = computeRogueliteStats({
          archetypeId: DEFAULT_CHEF_ARCHETYPE_ID,
          levelUpStatDeltas,
          ownedItems,
          equippedModules,
          weaponModIds,
        });
        assertAllComputedStatsFinite(finalStats, `${profile} seed=${seed} final`);

        // Check smooth progression without extreme cliffs across all 24 waves
        expect(dpsByWave).toHaveLength(ROGUELITE_TOTAL_WAVES);
        for (let i = 1; i < dpsByWave.length; i += 1) {
          const dpsDropRatio = dpsByWave[i]! / Math.max(1, dpsByWave[i - 1]!);
          const ehpDropRatio = ehpByWave[i]! / Math.max(1, ehpByWave[i - 1]!);
          expect(
            dpsDropRatio,
            `${profile} seed=${seed} wave ${i}->${i + 1} DPS should not collapse`,
          ).toBeGreaterThanOrEqual(0.75);
          expect(
            ehpDropRatio,
            `${profile} seed=${seed} wave ${i}->${i + 1} EHP should not collapse`,
          ).toBeGreaterThanOrEqual(0.5);
        }

        // Normal enemy TTK stays inside anti-extreme bounds (> 0.03s and < 8.0s) across 24 waves
        const meanTtkSec = ttkByWave.reduce((s, v) => s + v, 0) / ttkByWave.length;
        expect(
          meanTtkSec,
          `${profile} seed=${seed} mean normal TTK (${meanTtkSec.toFixed(2)}s)`,
        ).toBeGreaterThan(0.03);
        expect(
          meanTtkSec,
          `${profile} seed=${seed} mean normal TTK (${meanTtkSec.toFixed(2)}s)`,
        ).toBeLessThan(8.0);
        for (let i = 0; i < ttkByWave.length; i += 1) {
          expect(
            ttkByWave[i]!,
            `${profile} seed=${seed} wave ${i + 1} TTK (${ttkByWave[i]!.toFixed(2)}s) should not collapse`,
          ).toBeGreaterThan(0.03);
          expect(
            ttkByWave[i]!,
            `${profile} seed=${seed} wave ${i + 1} TTK (${ttkByWave[i]!.toFixed(2)}s) should not become unkillable`,
          ).toBeLessThan(8.0);
        }

        // At least one Boss is executable early while all 24 waves progress cleanly
        expect(bossesExecutable, `${profile} seed=${seed} executable bosses`).toBeGreaterThan(0);

        // Positive late-game scaling, sane level bounds, and healthy finite shop economy
        expect(dpsByWave[23]!).toBeGreaterThan(dpsByWave[0]!);
        if (profile === 'balanced') {
          expect(ehpByWave[23]!).toBeGreaterThan(ehpByWave[0]!);
        }
        expect(level, `${profile} seed=${seed} final level`).toBeGreaterThanOrEqual(6);
        expect(level, `${profile} seed=${seed} final level`).toBeLessThanOrEqual(45);
        expect(totalPurchases).toBeGreaterThanOrEqual(6);
        expect(incomeByWave[23]!).toBeGreaterThan(incomeByWave[0]!);
        const totalSpent = spentByWave.reduce((s, v) => s + v, 0);
        expect(totalSpent).toBeGreaterThan(0);
        expect(Number.isFinite(gold) && gold >= 0).toBe(true);
      }

      for (let stageIdx = 0; stageIdx < bossTelemetryByStage.length; stageIdx += 1) {
        const rows = bossTelemetryByStage[stageIdx]!;
        expect(rows).toHaveLength(seeds.length);
        const meanTtk65 = rows.reduce((s, r) => s + r.ttk65, 0) / rows.length;
        const meanTtk55 = rows.reduce((s, r) => s + r.ttk55, 0) / rows.length;
        const maxTtk55 = Math.max(...rows.map((r) => r.ttk55));
        const { bossHp, durationSec } = rows[0]!;
        // Anti-insta-melt guard: mean Boss TTK@0.65 >= 4s
        expect(
          meanTtk65,
          `${profile} Stage ${stageIdx + 1}-3 (HP=${bossHp}) mean Boss TTK@0.65 (${meanTtk65.toFixed(1)}s) must be >= 4s`,
        ).toBeGreaterThanOrEqual(4);
        // Anti-unkillable structural guard: mean Boss TTK@0.55 <= 2.0x wave duration, worst-seed collapse floor <= 4.5x
        expect(
          meanTtk55,
          `${profile} Stage ${stageIdx + 1}-3 (HP=${bossHp}) mean Boss TTK@0.55 (${meanTtk55.toFixed(1)}s) must be <= ${(durationSec * 2.0).toFixed(1)}s`,
        ).toBeLessThanOrEqual(durationSec * 2.0);
        expect(
          maxTtk55,
          `${profile} Stage ${stageIdx + 1}-3 (HP=${bossHp}) worst-seed Boss TTK@0.55 (${maxTtk55.toFixed(1)}s) must be <= ${(durationSec * 4.5).toFixed(1)}s`,
        ).toBeLessThanOrEqual(durationSec * 4.5);
      }
    }
  });

  it('verifies all 35 shop items and all 9 auto modules (T1–T5) can be legitimately rolled, purchased, and take effect', () => {
    const rng = mulberry32(424242);
    const seenItemIds = new Set<string>();
    const seenModuleIds = new Set<string>();

    // Sweep shop rolls across waves 1..24 with moderate luck (plus late-wave high-luck rolls for rare Mythics)
    for (let wave = 1; wave <= ROGUELITE_TOTAL_WAVES; wave += 1) {
      const rolls = wave >= 16 ? 70 : 18;
      for (let roll = 0; roll < rolls; roll += 1) {
        const offers = generateShopOffers({
          waveNumber: wave,
          luck: wave * 2,
          shopDiscountPct: 0,
          ownedItems: {},
          equippedModules: [],
          rng,
        });
        for (const offer of offers) {
          if (offer.offerType === 'item') {
            seenItemIds.add(offer.refId);
          } else {
            seenModuleIds.add(offer.refId);
          }
        }
      }
    }

    // 1) All 35 shop items are rollable and alter computed stats or activate a special effect
    expect(ROGUELITE_SHOP_ITEMS).toHaveLength(35);
    const baseline = computeRogueliteStats({ archetypeId: DEFAULT_CHEF_ARCHETYPE_ID });
    for (const item of ROGUELITE_SHOP_ITEMS) {
      expect(seenItemIds.has(item.id), `Shop item ${item.id} must be rollable`).toBe(true);
      expect(getRogueliteShopItemDef(item.id)).toBeDefined();
      expect(computeOfferPrice(item.basePrice, 1, 0)).toBeGreaterThan(0);

      const withItem = computeRogueliteStats({
        archetypeId: DEFAULT_CHEF_ARCHETYPE_ID,
        ownedItems: { [item.id]: 1 },
      });
      assertAllComputedStatsFinite(withItem, `item=${item.id}`);

      const rawChanged = JSON.stringify(withItem.rawDeltas) !== JSON.stringify(baseline.rawDeltas);
      const effectActivated =
        item.specialEffectId !== undefined &&
        withItem.activeSpecialEffects.includes(item.specialEffectId);
      expect(
        rawChanged || effectActivated,
        `Item ${item.id} must modify stats or activate specialEffectId`,
      ).toBe(true);
    }

    // 2) All 9 auto modules are rollable, support T1->T5 merging, and scale damage monotonically
    expect(ROGUELITE_AUTO_MODULES).toHaveLength(9);
    for (const mod of ROGUELITE_AUTO_MODULES) {
      expect(seenModuleIds.has(mod.id), `Auto module ${mod.id} must be rollable`).toBe(true);
      expect(getRogueliteAutoModuleDef(mod.id)).toBeDefined();

      let prevDps = 0;
      for (let tier = 1; tier <= ROGUELITE_MAX_MODULE_TIER; tier += 1) {
        const typedTier = tier as 1 | 2 | 3 | 4 | 5;
        const equipped: RogueliteEquippedModule[] = [
          { instanceId: `${mod.id}_t${tier}`, moduleId: mod.id, tier: typedTier },
        ];
        const modStats = computeRogueliteStats({
          archetypeId: DEFAULT_CHEF_ARCHETYPE_ID,
          equippedModules: equipped,
        });
        assertAllComputedStatsFinite(modStats, `module=${mod.id} T${tier}`);
        const totalDps = estimateBuildDps(modStats, equipped);
        expect(totalDps).toBeGreaterThan(prevDps);
        prevDps = totalDps;
      }

      // Verify 2x T4 -> T5 Mythic merge via mergeTwoModules
      const merged = mergeTwoModules(
        [
          { instanceId: 'a', moduleId: mod.id, tier: 4 },
          { instanceId: 'b', moduleId: mod.id, tier: 4 },
        ],
        0,
        1,
      );
      expect(merged.ok).toBe(true);
      expect(merged.modules).toHaveLength(1);
      expect(merged.modules[0]?.tier).toBe(5);
    }
  });

  it('verifies roguelite debug helpers (gold, finish wave, jump wave, weapon mod, timerFrozen) stay isolated from mainline save', () => {
    const { storage, store } = createMemoryStorageWithStore();
    const saveManager = new SaveManager('rl_debug_mainline', storage);
    const rlStore = new RogueliteSaveStore('rl_debug_isolated', storage);
    const engine = new GameEngine(saveManager, rlStore);

    const mainlineRawBefore = store.get('rl_debug_mainline');

    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    expect(engine.grantDebugRogueliteGold(500)).toBe(true);
    expect(engine.getSnapshot().rogueliteHot.gold).toBe(500);

    // Freeze timer prevents wave countdown from ticking down
    engine.setTimerFrozen(true);
    const timeBefore = engine.getSnapshot().rogueliteHot.waveTimeRemainingSec;
    engine.stepSimulationForTest(0.5);
    expect(engine.getSnapshot().rogueliteHot.waveTimeRemainingSec).toBeCloseTo(timeBefore, 2);
    engine.setTimerFrozen(false);

    // Jump to Wave 6 (2-3 Boss) and finish wave -> enters shop directly (no forced weapon_mod_pick since v1.5-B)
    expect(engine.jumpDebugRogueliteWave(6)).toBe(true);
    expect(engine.getSnapshot().rogueliteCold.currentWave).toBe(6);
    expect(engine.getSnapshot().rogueliteCold.isBossWave).toBe(true);
    expect(engine.finishDebugRogueliteWave(true)).toBe(true);
    while (engine.getSnapshot().rogueliteCold.phase === 'level_up') {
      const lv = engine.getSnapshot().rogueliteCold.pendingLevelUpChoices[0]!;
      expect(engine.selectRogueliteLevelUp(lv.id)).toBe(true);
    }
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('shop');

    // Direct weapon mod debug trigger opens weapon_mod_pick from shop and returns to shop after selection
    expect(engine.openDebugRogueliteWeaponMod()).toBe(true);
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('weapon_mod_pick');
    const firstMod = engine.getSnapshot().rogueliteCold.pendingWeaponModChoices[0]!;
    expect(engine.selectRogueliteWeaponMod(firstMod.id)).toBe(true);
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('shop');

    // Exit to title and verify mainline save storage is byte-for-byte untouched
    expect(engine.exitRogueliteToTitle()).toBe(true);
    expect(store.get('rl_debug_mainline')).toBe(mainlineRawBefore);
    engine.destroy();
  });
});
