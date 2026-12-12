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
import { RogueliteSaveStore } from './RogueliteSaveStore';
import {
  computeRogueliteEnemyHp,
  computeRogueliteXpForNextLevel,
  getRogueliteWaveSpawnLayer,
  ROGUELITE_EMPTY_SLOT_WEAPON_DAMAGE_BONUS,
} from './RogueliteSessionController';
import {
  buyShopOffer,
  computeOfferPrice,
  computeRerollCost,
  generateShopOffers,
  mergeTwoModules,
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
): number {
  const emptySlots = Math.max(0, ROGUELITE_MAX_MODULE_SLOTS - equippedModules.length);
  const emptyBonus = 1 + emptySlots * ROGUELITE_EMPTY_SLOT_WEAPON_DAMAGE_BONUS;
  const critEv = 1 + stats.critChancePct * (stats.critDamageMult - 1);
  return stats.finalDamage * emptyBonus * stats.attackSpeed * critEv;
}

function estimateBuildDps(
  stats: RogueliteComputedStats,
  equippedModules: readonly RogueliteEquippedModule[],
): number {
  const weaponDps = estimateWeaponDps(stats, equippedModules);

  let moduleDps = 0;
  for (const mod of equippedModules) {
    const def = getRogueliteAutoModuleDef(mod.moduleId);
    const spec = def?.tiers[mod.tier];
    if (!spec) continue;
    const effectiveCd = Math.max(0.18, spec.cooldownSec * stats.skillCooldownMult);
    const perCastDmg =
      stats.finalDamage *
      spec.damageMult *
      stats.summonPowerMult *
      Math.max(1, spec.projectileOrUnitCount * 0.65);
    moduleDps += perCastDmg / effectiveCd;
  }

  return weaponDps + moduleDps;
}

/**
 * Single-target Boss DPS estimate:
 * - Main weapon contributes full single-target DPS.
 * - Signature auto-modules hit a single Boss at most once per cast/hit-cooldown
 *   (multi-target chains/orbits/bounces scale AoE clear, not single-target hits).
 * - Goblin summons focus their active units onto the Boss.
 */
function estimateBossSingleTargetDps(
  stats: RogueliteComputedStats,
  equippedModules: readonly RogueliteEquippedModule[],
): number {
  const weaponDps = estimateWeaponDps(stats, equippedModules);

  let moduleBossDps = 0;
  let bestOrbitBossDps = 0;
  for (const mod of equippedModules) {
    const def = getRogueliteAutoModuleDef(mod.moduleId);
    const spec = def?.tiers[mod.tier];
    if (!def || !spec) continue;
    const effectiveCd = Math.max(0.18, spec.cooldownSec * stats.skillCooldownMult);
    if (mod.moduleId === 'mod_orbiting_spatulas') {
      // Orbiting spatulas share a single per-enemy hit cooldown (spatulaHitCooldowns)
      // and only connect during close-range melee windows (~30% of a bullet-hell Boss fight).
      const orbitDps =
        (stats.finalDamage * spec.damageMult * stats.summonPowerMult * 0.3) / effectiveCd;
      bestOrbitBossDps = Math.max(bestOrbitBossDps, orbitDps);
      continue;
    }
    const singleTargetHits =
      def.kind === 'goblin_summon' ? Math.max(1, spec.projectileOrUnitCount * 0.65) : 1;
    const perCastDmg =
      stats.finalDamage * spec.damageMult * stats.summonPowerMult * singleTargetHits;
    moduleBossDps += perCastDmg / effectiveCd;
  }

  return weaponDps + moduleBossDps + bestOrbitBossDps;
}

function estimateEffectiveHp(stats: RogueliteComputedStats, waveDurationSec: number): number {
  const mitigationDenom = Math.max(0.1, stats.damageTakenMult * (1 - stats.dodgePct));
  const sustainHp = stats.hpRegenPerSec * waveDurationSec * 0.5;
  return (stats.maxHp + sustainHp) / mitigationDenom;
}

describe('Roguelite ("Hearth Trial") 24-Wave Balance, Economy & Catalog Verification', () => {
  it('maintains a 24-wave total duration within 15–26 minutes and smooth monotonic wave scaling with zero cliffs', () => {
    expect(ROGUELITE_WAVES).toHaveLength(ROGUELITE_TOTAL_WAVES);
    expect(ROGUELITE_TOTAL_WAVES).toBe(ROGUELITE_STAGE_COUNT * ROGUELITE_FLOORS_PER_STAGE);

    const totalDurationSec = ROGUELITE_WAVES.reduce((sum, w) => sum + w.durationSec, 0);
    expect(totalDurationSec).toBeGreaterThanOrEqual(15 * 60);
    expect(totalDurationSec).toBeLessThanOrEqual(26 * 60);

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
          1.35,
        );
        expect(hpRatio, `Wave ${prev.waveNumber}->${w.waveNumber} HP drop`).toBeGreaterThan(1.0);
        expect(dmgRatio, `Wave ${prev.waveNumber}->${w.waveNumber} DMG cliff`).toBeLessThanOrEqual(
          1.25,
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

  it('simulates Waves 1–24 economy, shop spending, TTK, Boss execution & survivability with zero NaN/Infinity or balance cliffs', () => {
    const seeds = [101, 202, 303, 404, 505, 606];
    const levelUpRotation: readonly RogueliteStatDelta[] = [
      { flatDamage: 4 },
      { damagePct: 0.14 },
      { maxHp: 14 },
      { attackSpeedPct: 0.12 },
      { armor: 2 },
      { critChancePct: 0.06 },
      { hpRegenPerSec: 1.0 },
      { summonPowerPct: 0.12 },
      { dodgePct: 0.05 },
    ];
    const spatulaMods = getWeaponModsForWeapon(DEFAULT_WEAPON_ID);
    const bossTelemetryByStage: Array<
      Array<{
        bossHp: number;
        durationSec: number;
        ttk55: number;
        ttk65: number;
      }>
    > = Array.from({ length: ROGUELITE_STAGE_COUNT }, () => []);

    for (const seed of seeds) {
      const rng = mulberry32(seed);
      let gold = 0;
      let level = 1;
      let xp = 0;
      const levelUpStatDeltas: RogueliteStatDelta[] = [];
      let ownedItems: Record<string, number> = {};
      let equippedModules: RogueliteEquippedModule[] = [];
      const weaponModIds: string[] = [];
      let modSeq = 0;

      const dpsByWave: number[] = [];
      const ehpByWave: number[] = [];
      const ttkByWave: number[] = [];
      const incomeByWave: number[] = [];
      const spentByWave: number[] = [];
      let totalPurchases = 0;
      let bossesExecutable = 0;
      let shopFullClearWaves = 0;
      let goldAfterWave12Shop = 0;
      let totalIncomeBeforeFinalWave = 0;

      for (const wave of ROGUELITE_WAVES) {
        const stats = computeRogueliteStats({
          archetypeId: DEFAULT_CHEF_ARCHETYPE_ID,
          levelUpStatDeltas,
          ownedItems,
          equippedModules,
          weaponModIds,
        });
        assertAllComputedStatsFinite(stats, `seed=${seed} wave=${wave.waveNumber}`);

        const weaponDps = estimateWeaponDps(stats, equippedModules);
        const dps = estimateBuildDps(stats, equippedModules);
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

        const avgTtkSec = avgEnemyHp / Math.max(1, weaponDps);
        ttkByWave.push(avgTtkSec);

        const spawnSupplyCap = Math.max(
          8,
          Math.floor(wave.durationSec / Math.max(0.35, 1.55 * wave.spawnIntervalMult * 0.72)),
        );
        const killsFromDps = Math.floor((dps * wave.durationSec * 0.55) / avgEnemyHp);
        const estimatedKills = Math.max(
          4,
          Math.min(spawnSupplyCap, Math.max(6, Math.round(killsFromDps))),
        );

        const luckBonusMult = 1 + Math.max(0, stats.luck) * 0.004;
        const goldPerKill = Math.max(1, Math.round((2 + wave.stageIndex * 0.45) * luckBonusMult));
        const xpPerKill = 4 + Math.floor(wave.stageIndex * 0.7);

        let waveIncome = estimatedKills * goldPerKill + wave.clearBountyGold;
        const tipJarStacks = ownedItems['rl_item_golden_tip_jar'] ?? 0;
        if (tipJarStacks > 0) {
          waveIncome += Math.min(25 * tipJarStacks, Math.floor(gold * 0.1 * tipJarStacks));
        }

        // Boss kill bonus & TTK bounds when facing standalone bossBaseHp within duration
        if (wave.isBossWave) {
          const bossHp = wave.bossBaseHp;
          const bossDps = estimateBossSingleTargetDps(stats, equippedModules);
          const estBossTtkAt65 = bossHp / Math.max(1, bossDps * 0.65);
          const estBossTtkAt55 = bossHp / Math.max(1, bossDps * 0.55);
          bossTelemetryByStage[wave.stageIndex - 1]!.push({
            bossHp,
            durationSec: wave.durationSec,
            ttk55: estBossTtkAt55,
            ttk65: estBossTtkAt65,
          });
          if (bossDps * wave.durationSec * 0.55 >= bossHp) {
            bossesExecutable += 1;
            waveIncome += wave.bossKillBonusGold;
            xp += 36 + wave.stageIndex * 6;
          }
        }

        gold += waveIncome;
        incomeByWave.push(waveIncome);
        if (wave.waveNumber < ROGUELITE_TOTAL_WAVES) {
          totalIncomeBeforeFinalWave += waveIncome;
        }
        xp += estimatedKills * xpPerKill;

        // Apply level-ups gained during this wave
        let needed = computeRogueliteXpForNextLevel(level);
        while (xp >= needed) {
          xp -= needed;
          level += 1;
          const pickedDelta = levelUpRotation[(level - 2) % levelUpRotation.length]!;
          levelUpStatDeltas.push(pickedDelta);
          needed = computeRogueliteXpForNextLevel(level);
        }

        // Boss wave Weapon Mod milestones
        if (wave.grantsWeaponMod && spatulaMods.length > weaponModIds.length) {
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
            rng,
          });

          let spentThisShop = 0;
          let rerolls = 0;
          const hasFreeFirstReroll = postStats.activeSpecialEffects.includes('free_first_reroll');
          let boughtAllInitialSlots = false;

          for (let pass = 0; pass < 4; pass += 1) {
            const affordable = offers
              .filter((o) => !o.purchased && o.price <= gold)
              .sort((a, b) => a.price - b.price);

            for (const offer of affordable) {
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

            if (pass === 0 && offers.every((o) => o.purchased)) {
              boughtAllInitialSlots = true;
            }

            const rerollCost = computeRerollCost(wave.waveNumber, rerolls, hasFreeFirstReroll);
            const commonFloor = computeOfferPrice(24, wave.waveNumber, postStats.shopDiscountPct);
            if (rerolls < 3 && gold >= rerollCost + commonFloor) {
              gold -= rerollCost;
              spentThisShop += rerollCost;
              rerolls += 1;
              offers = generateShopOffers({
                waveNumber: wave.waveNumber,
                luck: postStats.luck,
                shopDiscountPct: postStats.shopDiscountPct,
                ownedItems,
                equippedModules,
                rng,
              });
            } else {
              break;
            }
          }
          if (boughtAllInitialSlots) {
            shopFullClearWaves += 1;
          }
          if (wave.waveNumber === 12) {
            goldAfterWave12Shop = gold;
          }
          spentByWave.push(spentThisShop);
        }
      }

      // Check smooth progression without cliffs across 24 waves
      for (let i = 1; i < dpsByWave.length; i += 1) {
        const dpsDropRatio = dpsByWave[i]! / Math.max(1, dpsByWave[i - 1]!);
        const ehpDropRatio = ehpByWave[i]! / Math.max(1, ehpByWave[i - 1]!);
        expect(
          dpsDropRatio,
          `seed=${seed} wave ${i}->${i + 1} DPS should not collapse`,
        ).toBeGreaterThanOrEqual(0.75);
        expect(
          ehpDropRatio,
          `seed=${seed} wave ${i}->${i + 1} EHP should not collapse`,
        ).toBeGreaterThanOrEqual(0.65);
      }

      // Normal enemy average TTK stays in juicy mowing range (0.4s ~ 2.4s)
      const meanTtkSec = ttkByWave.reduce((s, v) => s + v, 0) / ttkByWave.length;
      expect(
        meanTtkSec,
        `seed=${seed} mean normal enemy TTK (${meanTtkSec.toFixed(2)}s)`,
      ).toBeGreaterThanOrEqual(0.4);
      expect(
        meanTtkSec,
        `seed=${seed} mean normal enemy TTK (${meanTtkSec.toFixed(2)}s)`,
      ).toBeLessThanOrEqual(2.4);
      for (let i = 0; i < ttkByWave.length; i += 1) {
        expect(
          ttkByWave[i]!,
          `seed=${seed} wave ${i + 1} TTK (${ttkByWave[i]!.toFixed(2)}s) should not feel spongy`,
        ).toBeLessThanOrEqual(2.4);
      }

      // All 8 stage Bosses are executable within their timed wave duration
      expect(bossesExecutable, `seed=${seed} executable bosses`).toBe(ROGUELITE_STAGE_COUNT);

      // Late-game power scaling & healthy economy (meaningful choices, no runaway infinite gold overflow)
      expect(dpsByWave[23]!).toBeGreaterThan(dpsByWave[0]! * 4);
      expect(ehpByWave[23]!).toBeGreaterThan(ehpByWave[0]! * 1.6);
      expect(totalPurchases).toBeGreaterThanOrEqual(16);
      expect(incomeByWave[23]!).toBeGreaterThan(incomeByWave[0]! * 2);
      const totalSpent = spentByWave.reduce((s, v) => s + v, 0);
      expect(totalSpent).toBeGreaterThan(0);
      // Shop economy sanity: player should not effortlessly buy out all 4 initial slots on every single wave
      expect(
        shopFullClearWaves,
        `seed=${seed} full-clear shop waves (${shopFullClearWaves}/23) should leave meaningful purchase choices`,
      ).toBeLessThanOrEqual(14);
      // Mid-game gold remains tight (not overflowing) and cumulative shop spend absorbs > 60% of earnable gold
      expect(goldAfterWave12Shop, `seed=${seed} gold after Wave 12 shop`).toBeLessThan(600);
      expect(
        totalSpent / Math.max(1, totalIncomeBeforeFinalWave),
        `seed=${seed} cumulative shop spend ratio`,
      ).toBeGreaterThanOrEqual(0.6);
    }

    // v1.1-D Boss HP Tuning Reference (6-seed mean/max single-target Boss DPS & est. TTK):
    //   Stage 1-3 (HP   1,600 / 75s): avgDPS    87.1 | TTK@0.55 avg 34.1s (max 41.4s) | TTK@0.65 avg 28.9s
    //   Stage 2-3 (HP   4,000 / 77s): avgDPS   255.5 | TTK@0.55 avg 32.2s (max 42.7s) | TTK@0.65 avg 27.2s
    //   Stage 3-3 (HP   8,500 / 79s): avgDPS   494.7 | TTK@0.55 avg 33.3s (max 44.5s) | TTK@0.65 avg 28.2s
    //   Stage 4-3 (HP  16,000 / 81s): avgDPS   975.6 | TTK@0.55 avg 31.2s (max 42.2s) | TTK@0.65 avg 26.4s
    //   Stage 5-3 (HP  28,000 / 83s): avgDPS 1,780.5 | TTK@0.55 avg 29.7s (max 41.1s) | TTK@0.65 avg 25.1s
    //   Stage 6-3 (HP  48,000 / 85s): avgDPS 3,376.7 | TTK@0.55 avg 27.5s (max 39.0s) | TTK@0.65 avg 23.3s
    //   Stage 7-3 (HP  86,000 / 88s): avgDPS 8,666.0 | TTK@0.55 avg 22.3s (max 42.9s) | TTK@0.65 avg 18.9s
    //   Stage 8-3 (HP 138,000 / 90s): avgDPS 19,547  | TTK@0.55 avg 20.9s (max 46.5s) | TTK@0.65 avg 17.7s
    for (let stageIdx = 0; stageIdx < bossTelemetryByStage.length; stageIdx += 1) {
      const rows = bossTelemetryByStage[stageIdx]!;
      expect(rows).toHaveLength(seeds.length);
      const meanTtk65 = rows.reduce((s, r) => s + r.ttk65, 0) / rows.length;
      const maxTtk55 = Math.max(...rows.map((r) => r.ttk55));
      const { bossHp, durationSec } = rows[0]!;
      // Anti-fragile regression guard: Bosses must not melt under 15s at 0.65 effective uptime
      expect(
        meanTtk65,
        `Stage ${stageIdx + 1}-3 (HP=${bossHp}) mean Boss TTK@0.65 (${meanTtk65.toFixed(1)}s) must be >= 15s`,
      ).toBeGreaterThanOrEqual(15);
      // Anti-sponge regression guard: all seeds can execute each Boss within wave duration
      expect(
        maxTtk55,
        `Stage ${stageIdx + 1}-3 (HP=${bossHp}) worst-seed Boss TTK@0.55 (${maxTtk55.toFixed(1)}s) must fit within ${durationSec}s`,
      ).toBeLessThanOrEqual(durationSec);
    }
  });

  it('verifies all 20 shop items and all 6 auto modules can be legitimately rolled, purchased, and take effect', () => {
    const rng = mulberry32(424242);
    const seenItemIds = new Set<string>();
    const seenModuleIds = new Set<string>();

    // Sweep shop rolls across waves 1..24 with moderate luck
    for (let wave = 1; wave <= ROGUELITE_TOTAL_WAVES; wave += 1) {
      for (let roll = 0; roll < 18; roll += 1) {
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

    // 1) All 20 shop items are rollable and alter computed stats or activate a special effect
    expect(ROGUELITE_SHOP_ITEMS).toHaveLength(20);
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

    // 2) All 6 auto modules are rollable, support T1->T4 merging, and scale damage monotonically
    expect(ROGUELITE_AUTO_MODULES).toHaveLength(6);
    for (const mod of ROGUELITE_AUTO_MODULES) {
      expect(seenModuleIds.has(mod.id), `Auto module ${mod.id} must be rollable`).toBe(true);
      expect(getRogueliteAutoModuleDef(mod.id)).toBeDefined();

      let prevDps = 0;
      for (let tier = 1; tier <= ROGUELITE_MAX_MODULE_TIER; tier += 1) {
        const typedTier = tier as 1 | 2 | 3 | 4;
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

      // Verify 2x T1 -> T2 merge via mergeTwoModules
      const merged = mergeTwoModules(
        [
          { instanceId: 'a', moduleId: mod.id, tier: 1 },
          { instanceId: 'b', moduleId: mod.id, tier: 1 },
        ],
        0,
        1,
      );
      expect(merged.ok).toBe(true);
      expect(merged.modules).toHaveLength(1);
      expect(merged.modules[0]?.tier).toBe(2);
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

    // Jump to Wave 6 (2-3 Boss) and finish wave -> enters weapon_mod_pick -> shop directly
    expect(engine.jumpDebugRogueliteWave(6)).toBe(true);
    expect(engine.getSnapshot().rogueliteCold.currentWave).toBe(6);
    expect(engine.getSnapshot().rogueliteCold.isBossWave).toBe(true);
    expect(engine.finishDebugRogueliteWave(true)).toBe(true);
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('weapon_mod_pick');

    const firstMod = engine.getSnapshot().rogueliteCold.pendingWeaponModChoices[0]!;
    expect(engine.selectRogueliteWeaponMod(firstMod.id)).toBe(true);
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('shop');

    // Direct weapon mod debug trigger works from shop too
    expect(engine.openDebugRogueliteWeaponMod()).toBe(true);
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('weapon_mod_pick');

    // Exit to title and verify mainline save storage is byte-for-byte untouched
    expect(engine.exitRogueliteToTitle()).toBe(true);
    expect(store.get('rl_debug_mainline')).toBe(mainlineRawBefore);
    engine.destroy();
  });
});
