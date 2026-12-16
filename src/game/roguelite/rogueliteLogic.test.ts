import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { SAVE_STORAGE_KEY } from '@/config/constants';
import { ENEMIES_BY_ID, getAllCanvasAssetUrls, getCoreCanvasAssetUrls } from '@/data';
import { BIOME_BOSS_BY_BIOME, BIOME_BOSSES } from '@/data/bosses';
import { I18N_MESSAGES, pickLocaleText, type TranslationKey, t } from '@/data/i18n';
import {
  CHEF_ARCHETYPES,
  DEFAULT_CHEF_ARCHETYPE_ID,
  getRogueliteRangedWeaponProfile,
  getRogueliteWeaponCombatStyle,
  getRogueliteWeaponDef,
  getRogueliteWeaponModsForRun,
  getRogueliteWeaponSpriteUrl,
  getWeaponModsForWeapon,
  IRON_SPATULA_MODS,
  isRogueliteWeaponId,
  RANGED_STYLE_MODS,
  ROGUELITE_AUTO_MODULES,
  ROGUELITE_FLOORS_PER_STAGE,
  ROGUELITE_MAX_MODULE_SLOTS,
  ROGUELITE_MAX_MODULE_TIER,
  ROGUELITE_MELEE_WEAPONS,
  ROGUELITE_RANGED_WEAPONS,
  ROGUELITE_RARITY_META,
  ROGUELITE_RARITY_ORDER,
  ROGUELITE_SHOP_ITEMS,
  ROGUELITE_STAGE_COUNT,
  ROGUELITE_TOTAL_WAVES,
  ROGUELITE_WAVES,
  ROGUELITE_WEAPON_MOD_WAVES,
  ROGUELITE_WEAPONS,
  type RogueliteEquippedModule,
  type RogueliteRunState,
  type RogueliteShopOffer,
  WEAPON_MODS_BY_WEAPON,
} from '@/data/roguelite';
import { BIOMES } from '@/data/stages';
import { DEFAULT_WEAPON_ID, WEAPONS } from '@/data/weapons';
import {
  formatComputedStatForKey,
  formatStatNumericValue,
  formatStatPreviewPair,
  getDisplayStatValue,
} from '@/ui/roguelite/rogueliteUiHelpers';
import {
  createEmptyRogueliteRunStats,
  ROGUELITE_MAX_RUN_HISTORY,
  ROGUELITE_SAVE_SCHEMA_VERSION,
  ROGUELITE_STORAGE_KEY,
  RogueliteSaveStore,
  type RogueliteStorageBackend,
} from './RogueliteSaveStore';
import { getRogueliteWaveSpawnLayer, pickWeightedSpawnEntry } from './RogueliteSessionController';
import {
  autoMergeModules,
  buyShopOffer,
  computeLeftoverBountyPayout,
  computeLevelUpRerollCost,
  computeModuleSellRefund,
  computeOfferPrice,
  computeRerollCost,
  countOwnedMythics,
  generateShopOffers,
  getShopRarityWeights,
  mergeTwoModules,
  ROGUELITE_BASE_REROLL_COST,
  ROGUELITE_LEFTOVER_BOUNTY_BOOST_MULT,
  ROGUELITE_LEVELUP_REROLL_BASE,
  ROGUELITE_LEVELUP_REROLL_INCREMENT,
  ROGUELITE_LEVELUP_REROLL_MIN_COST,
  ROGUELITE_LEVELUP_REROLL_WAVE_FACTOR,
  ROGUELITE_PRICE_LATE_WAVE_ACCELERATION,
  ROGUELITE_PRICE_WAVE_SCALING,
  ROGUELITE_REROLL_COST_INCREMENT,
  ROGUELITE_SHOP_MYTHIC_MIN_WAVE,
  ROGUELITE_SHOP_SLOT_COUNT,
  resolveEquippedModuleSlots,
  rollBossKillReward,
  sellEquippedModule,
  toggleShopSlotLock,
} from './rogueliteShopLogic';
import {
  computeArmorDamageReduction,
  computeRogueliteStats,
  computeRogueliteStatsFromRun,
  ROGUELITE_BASE_STATS,
  ROGUELITE_STAT_CAPS,
} from './rogueliteStats';

function createMemoryStorage(): {
  backend: RogueliteStorageBackend;
  store: Map<string, string>;
  getSpy: ReturnType<typeof vi.fn>;
  setSpy: ReturnType<typeof vi.fn>;
  removeSpy: ReturnType<typeof vi.fn>;
} {
  const store = new Map<string, string>();
  const getSpy = vi.fn((key: string) => store.get(key) ?? null);
  const setSpy = vi.fn((key: string, value: string) => {
    store.set(key, value);
  });
  const removeSpy = vi.fn((key: string) => {
    store.delete(key);
  });
  return {
    backend: {
      getItem: getSpy,
      setItem: setSpy,
      removeItem: removeSpy,
    },
    store,
    getSpy,
    setSpy,
    removeSpy,
  };
}

function createSeededRng(seed = 42): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('Roguelite data catalog & 24-wave integrity', () => {
  it('defines exactly 24 waves (8 stages x 3 floors) aligned 1:1 with mainline stages.ts and bosses.ts', () => {
    expect(ROGUELITE_WAVES).toHaveLength(ROGUELITE_TOTAL_WAVES);
    expect(ROGUELITE_TOTAL_WAVES).toBe(ROGUELITE_STAGE_COUNT * ROGUELITE_FLOORS_PER_STAGE);

    const orderedBiomes = [...BIOMES].sort((a, b) => a.order - b.order);
    expect(orderedBiomes).toHaveLength(ROGUELITE_STAGE_COUNT);

    for (let i = 0; i < ROGUELITE_WAVES.length; i += 1) {
      const wave = ROGUELITE_WAVES[i]!;
      const expectedStageIdx = Math.floor(i / ROGUELITE_FLOORS_PER_STAGE);
      const expectedFloor = ((i % ROGUELITE_FLOORS_PER_STAGE) + 1) as 1 | 2 | 3;
      const expectedBiome = orderedBiomes[expectedStageIdx]!;
      const expectedBoss = BIOME_BOSS_BY_BIOME.get(expectedBiome.id);

      expect(wave.waveNumber).toBe(i + 1);
      expect(wave.stageIndex).toBe(expectedStageIdx + 1);
      expect(wave.floorIndex).toBe(expectedFloor);
      expect(wave.biomeId).toBe(expectedBiome.id);

      if (expectedFloor === 3) {
        expect(wave.isBossWave).toBe(true);
        expect(wave.bossId).toBe(expectedBoss?.id);
        expect(wave.durationSec).toBeGreaterThanOrEqual(75);
        expect(wave.durationSec).toBeLessThanOrEqual(90);
        expect(wave.bossKillBonusGold).toBeGreaterThan(0);
      } else {
        expect(wave.isBossWave).toBe(false);
        expect(wave.bossId).toBeUndefined();
        expect(wave.durationSec).toBeGreaterThanOrEqual(40);
        expect(wave.durationSec).toBeLessThanOrEqual(65);
        expect(wave.bossKillBonusGold).toBe(0);
      }

      expect(wave.grantsWeaponMod).toBe(ROGUELITE_WEAPON_MOD_WAVES.includes(wave.waveNumber));
    }

    // v1.5-B: weapon mods drop from Mythic Boss loot chests rather than fixed wave popups
    const weaponModWaves = ROGUELITE_WAVES.filter((w) => w.grantsWeaponMod).map(
      (w) => `${w.stageIndex}-${w.floorIndex}`,
    );
    expect(ROGUELITE_WEAPON_MOD_WAVES).toEqual([]);
    expect(weaponModWaves).toEqual([]);
  });

  it('scales enemy HP, damage, trap density, and bullet density smoothly upward across stages 1..8', () => {
    for (let stage = 1; stage < ROGUELITE_STAGE_COUNT; stage += 1) {
      const curFloor1 = ROGUELITE_WAVES.find((w) => w.stageIndex === stage && w.floorIndex === 1)!;
      const nextFloor1 = ROGUELITE_WAVES.find(
        (w) => w.stageIndex === stage + 1 && w.floorIndex === 1,
      )!;
      expect(nextFloor1.enemyHpMult).toBeGreaterThan(curFloor1.enemyHpMult);
      expect(nextFloor1.enemyDamageMult).toBeGreaterThan(curFloor1.enemyDamageMult);
      expect(nextFloor1.trapDensityMult).toBeGreaterThan(curFloor1.trapDensityMult);
      expect(nextFloor1.bulletDensityMult).toBeGreaterThan(curFloor1.bulletDensityMult);
    }
  });

  it('defines 9 auto modules (T1–T5 Mythic), 35 shop items across 4 categories, and 6 Mythic weapon mods with melee parity and valid i18n keys', () => {
    expect(ROGUELITE_AUTO_MODULES).toHaveLength(9);
    expect(ROGUELITE_AUTO_MODULES.filter((m) => m.kind === 'signature_auto')).toHaveLength(6);
    expect(ROGUELITE_AUTO_MODULES.filter((m) => m.kind === 'goblin_summon')).toHaveLength(3);
    expect(ROGUELITE_MAX_MODULE_TIER).toBe(5);
    expect(ROGUELITE_RARITY_ORDER).toEqual(['common', 'uncommon', 'rare', 'epic', 'mythic']);
    expect(t('zh', ROGUELITE_RARITY_META.epic.labelKey)).toBe('史诗');
    expect(t('en', ROGUELITE_RARITY_META.epic.labelKey)).toBe('Epic');
    expect(t('zh', ROGUELITE_RARITY_META.mythic.labelKey)).toBe('神话');
    expect(t('en', ROGUELITE_RARITY_META.mythic.labelKey)).toBe('Mythic');

    for (const mod of ROGUELITE_AUTO_MODULES) {
      expect(mod.nameKey in I18N_MESSAGES.zh).toBe(true);
      expect(mod.nameKey in I18N_MESSAGES.en).toBe(true);
      expect(mod.descKey in I18N_MESSAGES.zh).toBe(true);
      expect(mod.descKey in I18N_MESSAGES.en).toBe(true);
      // Verify Tier 1 -> 5 monotonic progression
      for (const tier of [1, 2, 3, 4] as const) {
        const cur = mod.tiers[tier];
        const next = mod.tiers[(tier + 1) as 2 | 3 | 4 | 5];
        expect(next.damageMult).toBeGreaterThan(cur.damageMult);
        expect(next.cooldownSec).toBeLessThan(cur.cooldownSec);
        expect(next.basePrice).toBeGreaterThan(cur.basePrice);
      }
      expect(mod.tiers[5].rarity).toBe('mythic');
      expect(mod.tiers[5].basePrice).toBeGreaterThan(mod.tiers[4].basePrice * 2);
    }

    expect(ROGUELITE_SHOP_ITEMS).toHaveLength(35);
    const categories = new Set(ROGUELITE_SHOP_ITEMS.map((item) => item.category));
    expect(categories).toEqual(new Set(['offense', 'survival', 'economy', 'counter']));
    const uniqueItemIds = new Set(ROGUELITE_SHOP_ITEMS.map((i) => i.id));
    expect(uniqueItemIds.size).toBe(35);

    // Rarity base prices must be strictly monotonically ordered across common < uncommon < rare < epic < mythic
    const rarityOrder = ['common', 'uncommon', 'rare', 'epic', 'mythic'] as const;
    let prevMaxPrice = 0;
    for (const rarity of rarityOrder) {
      const prices = ROGUELITE_SHOP_ITEMS.filter((i) => i.rarity === rarity).map(
        (i) => i.basePrice,
      );
      expect(prices.length).toBeGreaterThan(0);
      expect(Math.min(...prices)).toBeGreaterThan(prevMaxPrice);
      prevMaxPrice = Math.max(...prices);
    }

    for (const item of ROGUELITE_SHOP_ITEMS) {
      expect(t('zh', item.nameKey).length).toBeGreaterThan(0);
      expect(t('en', item.nameKey).length).toBeGreaterThan(0);
      expect(t('zh', item.descKey).length).toBeGreaterThan(0);
      expect(t('en', item.descKey).length).toBeGreaterThan(0);
    }

    // Simplified item wording check (no redundant "肉鸽道具" prefix)
    expect(t('zh', 'rl_shop_type_item')).toBe('道具');
    expect(t('zh', 'rl_biome_card_subtitle')).not.toContain('肉鸽道具');

    expect(IRON_SPATULA_MODS).toHaveLength(3);
    expect(RANGED_STYLE_MODS).toHaveLength(3);
    for (const mod of [...IRON_SPATULA_MODS, ...RANGED_STYLE_MODS]) {
      expect(mod.rarity).toBe('mythic');
    }
    expect(getWeaponModsForWeapon('iron_spatula')).toHaveLength(3);
    for (const weapon of WEAPONS) {
      expect(WEAPON_MODS_BY_WEAPON[weapon.id]).toBeDefined();
      // v1.5-B: all 6 weapons gain full access to all 3 melee & 3 ranged Mythic weapon mods
      expect(getRogueliteWeaponModsForRun(weapon.id, 'melee')).toHaveLength(3);
      expect(getRogueliteWeaponModsForRun(weapon.id, 'ranged')).toHaveLength(3);
    }

    expect(CHEF_ARCHETYPES.map((a) => a.id)).toContain(DEFAULT_CHEF_ARCHETYPE_ID);
  });

  it('v1.6-A/C: defines 8 roguelite weapons (5 melee + 3 ranged) with valid i18n, hand-painted WebP sprites + preloading, mainline isolation, and auto-healed save migration', () => {
    // 1) Mainline WEAPONS remains strictly 6 weapons (100% untouched)
    expect(WEAPONS).toHaveLength(6);

    // 2) Roguelite catalog has 8 weapons: 5 melee + 3 ranged
    expect(ROGUELITE_WEAPONS).toHaveLength(8);
    expect(ROGUELITE_MELEE_WEAPONS).toHaveLength(5);
    expect(ROGUELITE_RANGED_WEAPONS).toHaveLength(3);
    expect(ROGUELITE_RANGED_WEAPONS.map((w) => w.id)).toEqual([
      'starlight_ladle',
      'pepper_mill_blaster',
      'frost_spit_carbine',
    ]);

    for (const w of ROGUELITE_WEAPONS) {
      expect(isRogueliteWeaponId(w.id)).toBe(true);
      expect(getRogueliteWeaponDef(w.id).id).toBe(w.id);
      expect(getRogueliteWeaponCombatStyle(w.id)).toBe(w.combatStyle);
      expect(WEAPON_MODS_BY_WEAPON[w.id]).toBeDefined();
      expect(getRogueliteWeaponModsForRun(w.id)).toHaveLength(3);
      if (w.nameKey) {
        expect(w.nameKey in I18N_MESSAGES.zh).toBe(true);
        expect(w.nameKey in I18N_MESSAGES.en).toBe(true);
      }
      if (w.taglineKey) {
        expect(w.taglineKey in I18N_MESSAGES.zh).toBe(true);
        expect(w.taglineKey in I18N_MESSAGES.en).toBe(true);
      }
      if (w.descKey) {
        expect(w.descKey in I18N_MESSAGES.zh).toBe(true);
        expect(w.descKey in I18N_MESSAGES.en).toBe(true);
      }
    }

    // 3) New exclusive ranged weapons use formal hand-painted WebP sprites registered in Core & All Canvas asset manifests
    const coreAssetUrls = new Set(getCoreCanvasAssetUrls());
    const allAssetUrls = new Set(getAllCanvasAssetUrls());
    for (const exclusiveId of ['pepper_mill_blaster', 'frost_spit_carbine'] as const) {
      const spriteUrl = getRogueliteWeaponSpriteUrl(exclusiveId);
      const expectedFilename = `weapon_${exclusiveId}.webp`;
      expect(spriteUrl).toContain(expectedFilename);
      expect(spriteUrl.startsWith('data:image/svg+xml')).toBe(false);
      expect(coreAssetUrls.has(spriteUrl)).toBe(true);
      expect(allAssetUrls.has(spriteUrl)).toBe(true);

      const diskPath = path.resolve(process.cwd(), 'public/assets/sprites', expectedFilename);
      expect(fs.existsSync(diskPath), `${expectedFilename} must exist on disk`).toBe(true);
      const bytes = fs.readFileSync(diskPath);
      expect(bytes.byteLength).toBeGreaterThan(100);
      expect(bytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
      expect(bytes.subarray(8, 12).toString('ascii')).toBe('WEBP');

      const profile = getRogueliteRangedWeaponProfile(exclusiveId);
      expect(profile.weaponId).toBe(exclusiveId);
      expect(profile.descKey in I18N_MESSAGES.zh).toBe(true);
      expect(profile.descKey in I18N_MESSAGES.en).toBe(true);
    }

    // Melee weapon IDs safely fall back to starlight_ladle ranged profile if ever queried
    expect(getRogueliteRangedWeaponProfile('iron_spatula').weaponId).toBe('starlight_ladle');

    // 4) Legacy active save auto-healing & new exclusive weapon save round-trip
    const mem = createMemoryStorage();
    const store = new RogueliteSaveStore(ROGUELITE_STORAGE_KEY, mem.backend);

    // Legacy iron_spatula saved with combatStyle='ranged' auto-heals to 'melee'
    mem.store.set(
      ROGUELITE_STORAGE_KEY,
      JSON.stringify({
        version: ROGUELITE_SAVE_SCHEMA_VERSION,
        meta: {
          version: ROGUELITE_SAVE_SCHEMA_VERSION,
          updatedAtIso: new Date().toISOString(),
          bestScore: 0,
          highestWave: 0,
          totalClears: 0,
          totalRuns: 0,
        },
        activeRun: {
          runId: 'legacy_spatula_ranged',
          version: ROGUELITE_SAVE_SCHEMA_VERSION,
          startedAtIso: new Date().toISOString(),
          updatedAtIso: new Date().toISOString(),
          archetypeId: DEFAULT_CHEF_ARCHETYPE_ID,
          weaponId: 'iron_spatula',
          combatStyle: 'ranged',
          currentWave: 3,
          phase: 'shop',
          level: 4,
          xp: 10,
          gold: 50,
          leftoverBountyPool: 0,
          currentHp: 80,
          rerollCountThisShop: 0,
          levelUpStatDeltas: [],
          ownedItems: {},
          equippedModules: [],
          weaponModIds: [],
          shopOffers: [],
          totalKills: 15,
          bossesSlain: 0,
          score: 300,
        },
        history: [],
      }),
    );
    const healedSpatula = store.loadActiveRun();
    expect(healedSpatula?.weaponId).toBe('iron_spatula');
    expect(healedSpatula?.combatStyle).toBe('melee');

    // Legacy starlight_ladle saved with combatStyle='melee' auto-heals to 'ranged'
    mem.store.set(
      ROGUELITE_STORAGE_KEY,
      JSON.stringify({
        version: ROGUELITE_SAVE_SCHEMA_VERSION,
        meta: {
          version: ROGUELITE_SAVE_SCHEMA_VERSION,
          updatedAtIso: new Date().toISOString(),
          bestScore: 0,
          highestWave: 0,
          totalClears: 0,
          totalRuns: 0,
        },
        activeRun: {
          runId: 'legacy_starlight_melee',
          version: ROGUELITE_SAVE_SCHEMA_VERSION,
          startedAtIso: new Date().toISOString(),
          updatedAtIso: new Date().toISOString(),
          archetypeId: DEFAULT_CHEF_ARCHETYPE_ID,
          weaponId: 'starlight_ladle',
          combatStyle: 'melee',
          currentWave: 2,
          phase: 'combat',
          level: 2,
          xp: 0,
          gold: 20,
          leftoverBountyPool: 0,
          currentHp: 90,
          rerollCountThisShop: 0,
          levelUpStatDeltas: [],
          ownedItems: {},
          equippedModules: [],
          weaponModIds: [],
          shopOffers: [],
          totalKills: 10,
          bossesSlain: 0,
          score: 120,
        },
        history: [],
      }),
    );
    const healedStarlight = store.loadActiveRun();
    expect(healedStarlight?.weaponId).toBe('starlight_ladle');
    expect(healedStarlight?.combatStyle).toBe('ranged');

    // New exclusive ranged weapons persist cleanly through saveActiveRun + loadActiveRun
    for (const exclusiveId of ['pepper_mill_blaster', 'frost_spit_carbine'] as const) {
      const savedRun: RogueliteRunState = {
        runId: `save_${exclusiveId}`,
        version: ROGUELITE_SAVE_SCHEMA_VERSION,
        startedAtIso: new Date().toISOString(),
        updatedAtIso: new Date().toISOString(),
        archetypeId: DEFAULT_CHEF_ARCHETYPE_ID,
        weaponId: exclusiveId,
        combatStyle: 'ranged',
        currentWave: 4,
        phase: 'shop',
        level: 5,
        xp: 0,
        gold: 100,
        leftoverBountyPool: 0,
        currentHp: 100,
        rerollCountThisShop: 0,
        levelUpStatDeltas: [],
        ownedItems: {},
        equippedModules: [],
        weaponModIds: [],
        shopOffers: [],
        totalKills: 25,
        bossesSlain: 1,
        score: 800,
      };
      expect(store.saveActiveRun(savedRun)).toBe(true);
      const reloaded = store.loadActiveRun();
      expect(reloaded?.weaponId).toBe(exclusiveId);
      expect(reloaded?.combatStyle).toBe('ranged');
    }
  });
});

describe('Roguelite stat aggregator (rogueliteStats.ts)', () => {
  it('returns pure Roguelite baseline stats with empty build inputs', () => {
    const stats = computeRogueliteStats({});
    expect(stats.maxHp).toBe(ROGUELITE_BASE_STATS.maxHp);
    expect(stats.finalDamage).toBe(ROGUELITE_BASE_STATS.baseDamage);
    expect(stats.attackSpeed).toBe(ROGUELITE_BASE_STATS.attackSpeed);
    expect(stats.dodgePct).toBe(ROGUELITE_BASE_STATS.dodgePct);
    expect(stats.armor).toBe(ROGUELITE_BASE_STATS.armor);
    expect(stats.armorDamageReduction).toBe(0);
    expect(stats.damageTakenMult).toBe(1);
    expect(stats.activeSpecialEffects).toEqual([]);
  });

  it('aggregates level-ups, items, module passives, and weapon mods cleanly', () => {
    const soupT2Spec = ROGUELITE_AUTO_MODULES.find((m) => m.id === 'mod_soup_patrol_goblin')
      ?.tiers[2];
    const soupT2SummonPower = soupT2Spec?.statDelta?.summonPowerPct ?? 0;
    const soupT2HpRegen = soupT2Spec?.statDelta?.hpRegenPerSec ?? 0;
    const boneBrothDef = ROGUELITE_SHOP_ITEMS.find((i) => i.id === 'rl_item_simmering_bone_broth')!;
    const skilletDef = ROGUELITE_SHOP_ITEMS.find((i) => i.id === 'rl_item_cast_iron_skillet')!;
    const parryWokLidDef = ROGUELITE_SHOP_ITEMS.find((i) => i.id === 'rl_item_parry_wok_lid')!;
    const stats = computeRogueliteStats({
      archetypeId: DEFAULT_CHEF_ARCHETYPE_ID,
      levelUpStatDeltas: [{ maxHp: 15, flatDamage: 4, damagePct: 0.1 }],
      ownedItems: {
        rl_item_cast_iron_skillet: 2, // 2 * (+flatDamage, +16% dmg, -4% moveSpeed)
        rl_item_parry_wok_lid: 5, // maxStacks = 1 -> clamped to 1
        rl_item_simmering_bone_broth: 1,
      },
      equippedModules: [{ instanceId: 'm1', moduleId: 'mod_soup_patrol_goblin', tier: 2 }],
      weaponModIds: ['wmod_spatula_flame_stirfry'], // +18% dmg, +10% atkSpeed
    });

    // Dual-multiplier check: finalDamage = (baseDamage + flatDamage) * damageMult
    const expectedFlat = 4 + (skilletDef.statDelta.flatDamage ?? 0) * 2;
    const expectedDamageMult = 1 + 0.1 + (skilletDef.statDelta.damagePct ?? 0) * 2 + 0.18;
    expect(stats.flatDamage).toBeCloseTo(expectedFlat, 4);
    expect(stats.damageMult).toBeCloseTo(expectedDamageMult, 4);
    expect(stats.finalDamage).toBeCloseTo(
      (ROGUELITE_BASE_STATS.baseDamage + expectedFlat) * expectedDamageMult,
      4,
    );
    expect(stats.maxHp).toBe(
      ROGUELITE_BASE_STATS.maxHp +
        15 +
        (boneBrothDef.statDelta.maxHp ?? 0) +
        (parryWokLidDef.statDelta.maxHp ?? 0),
    );
    expect(stats.hpRegenPerSec).toBeCloseTo(
      (boneBrothDef.statDelta.hpRegenPerSec ?? 0) + soupT2HpRegen,
      4,
    );
    expect(stats.summonPowerMult).toBeCloseTo(1 + soupT2SummonPower, 4);
    // Armor: parry_wok_lid clamped to 1 stack
    expect(stats.armor).toBe(parryWokLidDef.statDelta.armor ?? 0);
    expect(stats.activeSpecialEffects).toEqual([
      'reflect_projectile_on_slash',
      'spatula_flame_dot',
    ]);
  });

  it('enforces hard stat caps (dodge, armor reduction, crit, lifesteal, CDR, bullet slow floor, min HP/baseDamage) and armor curve', () => {
    expect(ROGUELITE_BASE_STATS.maxHp).toBeGreaterThanOrEqual(ROGUELITE_STAT_CAPS.minMaxHp);
    expect(ROGUELITE_BASE_STATS.baseDamage).toBeGreaterThanOrEqual(
      ROGUELITE_STAT_CAPS.minBaseDamage,
    );
    expect(ROGUELITE_STAT_CAPS.maxDodgePct).toBeGreaterThan(0);
    expect(ROGUELITE_STAT_CAPS.maxDodgePct).toBeLessThan(1);
    expect(ROGUELITE_STAT_CAPS.armorCurveK).toBeGreaterThan(0);
    expect(ROGUELITE_STAT_CAPS.maxArmorReduction).toBeGreaterThan(0);
    expect(ROGUELITE_STAT_CAPS.maxArmorReduction).toBeLessThan(1);

    const maxed = computeRogueliteStats({
      levelUpStatDeltas: [
        {
          dodgePct: 1.5,
          critChancePct: 2.0,
          critDamagePct: 10.0,
          lifestealPct: 1.0,
          skillCooldownPct: 0.95,
          shopDiscountPct: 0.9,
          enemyBulletSpeedPct: -0.95,
          armor: 500,
        },
      ],
    });

    expect(maxed.dodgePct).toBe(ROGUELITE_STAT_CAPS.maxDodgePct);
    expect(maxed.critChancePct).toBe(ROGUELITE_STAT_CAPS.maxCritChancePct);
    expect(maxed.critDamageMult).toBe(ROGUELITE_STAT_CAPS.maxCritDamageMult);
    expect(maxed.lifestealPct).toBe(ROGUELITE_STAT_CAPS.maxLifestealPct);
    expect(maxed.skillCooldownPct).toBe(ROGUELITE_STAT_CAPS.maxSkillCooldownPct);
    expect(maxed.shopDiscountPct).toBe(ROGUELITE_STAT_CAPS.maxShopDiscountPct);
    expect(maxed.enemyBulletSpeedMult).toBe(ROGUELITE_STAT_CAPS.minEnemyBulletSpeedMult);
    expect(maxed.armorDamageReduction).toBe(ROGUELITE_STAT_CAPS.maxArmorReduction);

    // Armor curve diminishing returns check (K=25 => 25/(25+25) = 0.5)
    const rK = computeArmorDamageReduction(ROGUELITE_STAT_CAPS.armorCurveK);
    expect(rK).toBeCloseTo(0.5, 4);
    const rNegK = computeArmorDamageReduction(-ROGUELITE_STAT_CAPS.armorCurveK);
    expect(rNegK).toBeCloseTo(-0.5, 4);

    // Negative stat floors (including minBaseDamage)
    const fragile = computeRogueliteStats({
      levelUpStatDeltas: [
        { maxHp: -500, hpRegenPerSec: -20, flatDamage: -999, damagePct: -2.0, dodgePct: -0.5 },
      ],
    });
    expect(fragile.maxHp).toBe(ROGUELITE_STAT_CAPS.minMaxHp);
    expect(fragile.hpRegenPerSec).toBe(ROGUELITE_STAT_CAPS.minHpRegenPerSec);
    expect(fragile.damageMult).toBe(ROGUELITE_STAT_CAPS.minDamageMult);
    expect(fragile.finalDamage).toBeCloseTo(
      ROGUELITE_STAT_CAPS.minBaseDamage * ROGUELITE_STAT_CAPS.minDamageMult,
      4,
    );
    expect(fragile.dodgePct).toBe(ROGUELITE_STAT_CAPS.minDodgePct);
  });

  it('computes stats directly from a RogueliteRunState via computeRogueliteStatsFromRun', () => {
    const run: RogueliteRunState = {
      runId: 'run_test_1',
      version: ROGUELITE_SAVE_SCHEMA_VERSION,
      startedAtIso: '2026-01-01T00:00:00.000Z',
      updatedAtIso: '2026-01-01T00:00:00.000Z',
      archetypeId: DEFAULT_CHEF_ARCHETYPE_ID,
      weaponId: DEFAULT_WEAPON_ID,
      combatStyle: 'melee',
      currentWave: 3,
      phase: 'shop',
      level: 2,
      xp: 0,
      gold: 50,
      leftoverBountyPool: 0,
      currentHp: 80,
      rerollCountThisShop: 0,
      levelUpStatDeltas: [{ luck: 10, flatDamage: 6 }],
      ownedItems: { rl_item_wholesale_voucher: 1 },
      equippedModules: [],
      weaponModIds: [],
      shopOffers: [],
      totalKills: 10,
      bossesSlain: 0,
      score: 100,
    };

    const voucherDef = ROGUELITE_SHOP_ITEMS.find((i) => i.id === 'rl_item_wholesale_voucher')!;
    const stats = computeRogueliteStatsFromRun(run);
    expect(stats.luck).toBe(10 + (voucherDef.statDelta.luck ?? 0));
    expect(stats.flatDamage).toBe(6);
    expect(stats.finalDamage).toBe(ROGUELITE_BASE_STATS.baseDamage + 6);
    expect(stats.shopDiscountPct).toBeCloseTo(voucherDef.statDelta.shopDiscountPct ?? 0, 4);
  });
});

describe('Roguelite shop, 2-into-1 merging & leftover bounty pool', () => {
  it('enforces monotonic rarity pricing tiers, positive integer prices, and 2-into-1 merge value advantage', () => {
    const rarityOrder = ['common', 'uncommon', 'rare', 'epic', 'mythic'] as const;
    const statsByRarity = rarityOrder.map((rarity) => {
      const prices = ROGUELITE_SHOP_ITEMS.filter((item) => item.rarity === rarity).map(
        (item) => item.basePrice,
      );
      expect(prices.length, `rarity ${rarity} must have shop items`).toBeGreaterThan(0);
      for (const price of prices) {
        expect(Number.isInteger(price) && price > 0, `${rarity} basePrice=${price}`).toBe(true);
      }
      const avg = prices.reduce((sum, p) => sum + p, 0) / prices.length;
      return {
        rarity,
        min: Math.min(...prices),
        max: Math.max(...prices),
        avg,
      };
    });

    for (let i = 1; i < statsByRarity.length; i += 1) {
      const prev = statsByRarity[i - 1]!;
      const cur = statsByRarity[i]!;
      expect(cur.avg, `${cur.rarity} avg price > ${prev.rarity} avg price`).toBeGreaterThan(
        prev.avg,
      );
      expect(cur.min, `${cur.rarity} min price > ${prev.rarity} max price`).toBeGreaterThan(
        prev.max,
      );
    }

    for (const mod of ROGUELITE_AUTO_MODULES) {
      for (const tier of [1, 2, 3, 4, 5] as const) {
        const price = mod.tiers[tier].basePrice;
        expect(Number.isInteger(price) && price > 0, `${mod.id} T${tier} basePrice=${price}`).toBe(
          true,
        );
      }
      // Direct purchase of T(n+1) is strictly more expensive than merging 2x T(n)
      for (const tier of [1, 2, 3, 4] as const) {
        const curPrice = mod.tiers[tier].basePrice;
        const nextPrice = mod.tiers[(tier + 1) as 2 | 3 | 4 | 5].basePrice;
        expect(nextPrice, `${mod.id} T${tier + 1} > 2*T${tier}`).toBeGreaterThan(curPrice * 2);
      }
    }
  });

  it('applies per-wave inflation plus post-wave-10 acceleration to offer prices', () => {
    const base = 100;
    const p1 = computeOfferPrice(base, 1, 0);
    const p10 = computeOfferPrice(base, 10, 0);
    const p15 = computeOfferPrice(base, 15, 0);
    const p24 = computeOfferPrice(base, 24, 0);

    expect(p1).toBe(100);
    // Wave 10: 1 + 9 * ROGUELITE_PRICE_WAVE_SCALING
    expect(p10).toBe(Math.round(base * (1 + 9 * ROGUELITE_PRICE_WAVE_SCALING)));
    // Wave 15: 1 + 14 * ROGUELITE_PRICE_WAVE_SCALING + 5 * ROGUELITE_PRICE_LATE_WAVE_ACCELERATION
    expect(p15).toBe(
      Math.round(
        base * (1 + 14 * ROGUELITE_PRICE_WAVE_SCALING + 5 * ROGUELITE_PRICE_LATE_WAVE_ACCELERATION),
      ),
    );
    expect(p24).toBeGreaterThan(p15);
    // Acceleration: slope after wave 10 exceeds slope before wave 10
    expect((p24 - p10) / 14).toBeGreaterThan((p10 - p1) / 9);
    // Shop discount clamp aligns with ROGUELITE_STAT_CAPS.maxShopDiscountPct
    const pCappedDiscount = computeOfferPrice(base, 1, 0.9);
    const pAtCapDiscount = computeOfferPrice(base, 1, ROGUELITE_STAT_CAPS.maxShopDiscountPct);
    expect(pCappedDiscount).toBe(pAtCapDiscount);
  });

  it('generates 4 shop offers and preserves locked slots on reroll', () => {
    const rng = createSeededRng(12345);
    const initial = generateShopOffers({
      waveNumber: 4,
      luck: 10,
      shopDiscountPct: 0.1,
      ownedItems: {},
      equippedModules: [],
      rng,
    });

    expect(initial).toHaveLength(ROGUELITE_SHOP_SLOT_COUNT);
    expect(initial.some((o) => o.offerType === 'module')).toBe(true);

    // Lock slot 1 and reroll
    const locked = toggleShopSlotLock(initial, 1);
    expect(locked[1]!.locked).toBe(true);
    expect(locked[0]!.locked).toBe(false);

    const rerolled = generateShopOffers({
      waveNumber: 4,
      luck: 10,
      shopDiscountPct: 0.1,
      ownedItems: {},
      equippedModules: [],
      previousOffers: locked,
      rng,
    });

    expect(rerolled).toHaveLength(ROGUELITE_SHOP_SLOT_COUNT);
    expect(rerolled[1]).toEqual(locked[1]);
  });

  it('scales reroll costs incrementally with wave and reroll count and respects free_first_reroll', () => {
    expect(computeRerollCost(1, 0, false)).toBe(ROGUELITE_BASE_REROLL_COST);
    expect(computeRerollCost(1, 1, false)).toBe(
      ROGUELITE_BASE_REROLL_COST + ROGUELITE_REROLL_COST_INCREMENT,
    );
    expect(computeRerollCost(1, 0, true)).toBe(0);
    expect(computeRerollCost(1, 1, true)).toBe(
      ROGUELITE_BASE_REROLL_COST + ROGUELITE_REROLL_COST_INCREMENT,
    );
    // Later waves have both higher starting cost and steeper per-reroll step
    const w1Step = computeRerollCost(1, 1, false) - computeRerollCost(1, 0, false);
    const w12Step = computeRerollCost(12, 1, false) - computeRerollCost(12, 0, false);
    expect(computeRerollCost(12, 0, false)).toBeGreaterThan(computeRerollCost(1, 0, false));
    expect(w12Step).toBeGreaterThan(w1Step);
  });

  it('supports manual and automatic cascading 2-into-1 module merging up to Tier 4', () => {
    const start: RogueliteEquippedModule[] = [
      { instanceId: 'a', moduleId: 'mod_chain_lightning_stove', tier: 1 },
      { instanceId: 'b', moduleId: 'mod_chain_lightning_stove', tier: 1 },
      { instanceId: 'c', moduleId: 'mod_chain_lightning_stove', tier: 2 },
    ];

    // Manual single merge: T1 + T1 -> T2
    const manual = mergeTwoModules(start, 0, 1);
    expect(manual.ok).toBe(true);
    expect(manual.modules).toHaveLength(2);
    expect(manual.mergedModule?.tier).toBe(2);

    // Cascading auto-merge: (T1 + T1 -> T2) + T2 -> T3
    const cascaded = autoMergeModules(start);
    expect(cascaded.mergeCount).toBe(2);
    expect(cascaded.modules).toHaveLength(1);
    expect(cascaded.modules[0]!.tier).toBe(3);

    // Supports T4 + T4 -> T5 Mythic promotion
    const t4Pair: RogueliteEquippedModule[] = [
      { instanceId: 'm1', moduleId: 'mod_schnitzel_hammer', tier: 4 },
      { instanceId: 'm2', moduleId: 'mod_schnitzel_hammer', tier: 4 },
    ];
    const t5Merge = mergeTwoModules(t4Pair, 0, 1);
    expect(t5Merge.ok).toBe(true);
    expect(t5Merge.modules).toHaveLength(1);
    expect(t5Merge.mergedModule?.tier).toBe(5);

    // Cannot merge two Tier 5 (max tier) modules
    const maxPair: RogueliteEquippedModule[] = [
      { instanceId: 'x', moduleId: 'mod_schnitzel_hammer', tier: ROGUELITE_MAX_MODULE_TIER },
      { instanceId: 'y', moduleId: 'mod_schnitzel_hammer', tier: ROGUELITE_MAX_MODULE_TIER },
    ];
    const maxRes = mergeTwoModules(maxPair, 0, 1);
    expect(maxRes.ok).toBe(false);
    expect(maxRes.reason).toBe('max_tier');
  });

  it('v1.5-B Monte Carlo (100 full 24-wave runs): enforces Mythic expected <= 2.0 & >= 0.8, 0 common Boss drops, and <= 1 Mythic per shelf', () => {
    let seed = 20260515;
    const nextRng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    // Before wave 8, Mythic shop weight must be strictly 0
    for (let w = 1; w < ROGUELITE_SHOP_MYTHIC_MIN_WAVE; w += 1) {
      expect(getShopRarityWeights(w, 50, 0)[4]).toBe(0);
    }

    const RUN_COUNT = 100;
    let totalMythicsAcrossRuns = 0;
    let totalBossDrops = 0;
    let totalMythicWeaponModsDropped = 0;

    for (let runIdx = 0; runIdx < RUN_COUNT; runIdx += 1) {
      const ownedItems: Record<string, number> = {};
      const equippedModules: RogueliteEquippedModule[] = [];
      const weaponModIds: string[] = [];
      const combatStyle = runIdx % 2 === 0 ? 'melee' : 'ranged';
      let bossesSinceLastMythic = 0;

      for (let wave = 1; wave <= ROGUELITE_TOTAL_WAVES; wave += 1) {
        const stageIndex = Math.ceil(wave / 3);
        const isBossWave = wave % 3 === 0;

        // 1) Simulate Boss kill chest drop on every floor-3 Boss wave (8 per run)
        if (isBossWave) {
          totalBossDrops += 1;
          const roll = rollBossKillReward({
            stageIndex,
            weaponId: 'butcher_cleaver',
            combatStyle,
            ownedItems,
            equippedModules,
            weaponModIds,
            bossesSinceLastMythic,
            rng: nextRng,
          });
          expect(roll.rarity).not.toBe('common');
          if (roll.isMythicDrop) {
            bossesSinceLastMythic = 0;
            expect(roll.rarity).toBe('mythic');
          } else {
            bossesSinceLastMythic += 1;
          }
          if (roll.rewardKind === 'weapon_mod' && roll.weaponModId) {
            weaponModIds.push(roll.weaponModId);
            totalMythicWeaponModsDropped += 1;
          } else if (roll.itemId) {
            ownedItems[roll.itemId] = (ownedItems[roll.itemId] ?? 0) + 1;
          }
        }

        // 2) Simulate shop visits (waves 1..23, 1 initial shelf + 1 reroll on late waves)
        if (wave < ROGUELITE_TOTAL_WAVES) {
          const shelves = wave >= 10 ? 2 : 1;
          for (let s = 0; s < shelves; s += 1) {
            const offers = generateShopOffers({
              waveNumber: wave,
              luck: wave * 1.5,
              shopDiscountPct: 0,
              ownedItems,
              equippedModules,
              weaponModIds,
              rng: nextRng,
            });
            const mythicOffers = offers.filter((o) => o.rarity === 'mythic');
            expect(mythicOffers.length).toBeLessThanOrEqual(1);
            if (wave < ROGUELITE_SHOP_MYTHIC_MIN_WAVE) {
              expect(mythicOffers.length).toBe(0);
            }
            // Simulate player buying any rolled Mythic offer (upper bound on shop Mythic acquisition)
            for (const mo of mythicOffers) {
              if (mo.offerType === 'item') {
                ownedItems[mo.refId] = (ownedItems[mo.refId] ?? 0) + 1;
              } else if (mo.offerType === 'module' && mo.tier === 5 && equippedModules.length < 6) {
                equippedModules.push({
                  instanceId: `mc_${runIdx}_${wave}_${s}`,
                  moduleId: mo.refId as RogueliteEquippedModule['moduleId'],
                  tier: 5,
                });
              }
            }
          }
        }
      }

      totalMythicsAcrossRuns += countOwnedMythics(ownedItems, equippedModules, weaponModIds);
    }

    const avgMythicsPerRun = totalMythicsAcrossRuns / RUN_COUNT;
    expect(totalBossDrops).toBe(RUN_COUNT * 8);
    expect(totalMythicWeaponModsDropped).toBeGreaterThan(0);
    expect(avgMythicsPerRun).toBeGreaterThanOrEqual(0.8);
    expect(avgMythicsPerRun).toBeLessThanOrEqual(2.0);
  });

  it('allows buying a mergeable module even when all 6 module slots are full, and refunds gold on sell', () => {
    const distinctModuleIds = ROGUELITE_AUTO_MODULES.map((m) => m.id);
    const fullSlots: RogueliteEquippedModule[] = Array.from(
      { length: ROGUELITE_MAX_MODULE_SLOTS },
      (_, idx) => ({
        instanceId: `slot_${idx}`,
        moduleId:
          idx === 0 ? 'mod_orbiting_spatulas' : distinctModuleIds[idx % distinctModuleIds.length]!,
        tier: idx === 0 ? 1 : 4,
      }),
    );

    const offers: RogueliteShopOffer[] = [
      {
        slotIndex: 0,
        offerType: 'module',
        refId: 'mod_orbiting_spatulas',
        rarity: 'common',
        tier: 1,
        price: 20,
        locked: false,
        purchased: false,
      },
      {
        slotIndex: 1,
        offerType: 'module',
        refId: 'mod_bouncing_rolling_pin',
        rarity: 'common',
        tier: 1,
        price: 20,
        locked: false,
        purchased: false,
      },
    ];

    // Non-mergeable module blocked when slots full
    const blocked = buyShopOffer({
      offers,
      slotIndex: 1,
      gold: 100,
      ownedItems: {},
      equippedModules: fullSlots,
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.reason).toBe('module_slots_full');

    // Mergeable module succeeds and upgrades slot_0 to Tier 2
    const mergedBuy = buyShopOffer({
      offers,
      slotIndex: 0,
      gold: 100,
      ownedItems: {},
      equippedModules: fullSlots,
    });
    expect(mergedBuy.ok).toBe(true);
    expect(mergedBuy.gold).toBe(80);
    expect(mergedBuy.mergeCount).toBe(1);
    expect(
      mergedBuy.equippedModules.find((m) => m.moduleId === 'mod_orbiting_spatulas')?.tier,
    ).toBe(2);

    // Sell module refunds gold
    const expectedRefund = computeModuleSellRefund('mod_orbiting_spatulas', 2, 5);
    const sold = sellEquippedModule({
      equippedModules: mergedBuy.equippedModules,
      moduleIndex: 0,
      gold: mergedBuy.gold,
      waveNumber: 5,
    });
    expect(sold.ok).toBe(true);
    expect(sold.refundGold).toBe(expectedRefund);
    expect(sold.gold).toBe(mergedBuy.gold + expectedRefund);
    expect(sold.equippedModules).toHaveLength(mergedBuy.equippedModules.length - 1);
  });

  it('keeps fixed 6-slot positions on sell/buy/merge and prevents duplicate instanceIds', () => {
    const distinctModuleIds = ROGUELITE_AUTO_MODULES.map((m) => m.id);
    const fullSlots: RogueliteEquippedModule[] = Array.from(
      { length: ROGUELITE_MAX_MODULE_SLOTS },
      (_, idx) => ({
        instanceId: `mod_${idx + 10}`,
        moduleId: distinctModuleIds[idx % distinctModuleIds.length]!,
        tier: idx === 4 ? 1 : ROGUELITE_MAX_MODULE_TIER,
        slotIndex: idx,
      }),
    );

    // Sell slot 1 -> slot 1 becomes empty while slots 0, 2, 3, 4, 5 stay at their exact positions
    const afterSell1 = sellEquippedModule({
      equippedModules: fullSlots,
      moduleIndex: 1,
      gold: 100,
      waveNumber: 4,
    });
    expect(afterSell1.ok).toBe(true);
    const slotsAfterSell1 = resolveEquippedModuleSlots(afterSell1.equippedModules);
    expect(slotsAfterSell1).toHaveLength(ROGUELITE_MAX_MODULE_SLOTS);
    expect(slotsAfterSell1[1]).toBeNull();
    expect(slotsAfterSell1[0]?.instanceId).toBe('mod_10');
    expect(slotsAfterSell1[2]?.instanceId).toBe('mod_12');
    expect(slotsAfterSell1[5]?.instanceId).toBe('mod_15');

    // Selling already-empty slot 1 fails
    const sellEmptyAgain = sellEquippedModule({
      equippedModules: afterSell1.equippedModules,
      moduleIndex: 1,
      gold: afterSell1.gold,
      waveNumber: 4,
    });
    expect(sellEmptyAgain.ok).toBe(false);
    expect(sellEmptyAgain.reason).toBe('invalid_index');

    // Buying a mergeable module matching slot 4 upgrades slot 4 in-place without occupying empty slot 1
    const mergeOffer: RogueliteShopOffer[] = [
      {
        slotIndex: 0,
        offerType: 'module',
        refId: fullSlots[4]!.moduleId,
        rarity: 'common',
        tier: 1,
        price: 20,
        locked: false,
        purchased: false,
      },
    ];
    const inPlaceMerge = buyShopOffer({
      offers: mergeOffer,
      slotIndex: 0,
      gold: afterSell1.gold,
      ownedItems: {},
      equippedModules: afterSell1.equippedModules,
    });
    expect(inPlaceMerge.ok).toBe(true);
    const slotsAfterMerge = resolveEquippedModuleSlots(inPlaceMerge.equippedModules);
    expect(slotsAfterMerge[1]).toBeNull();
    expect(slotsAfterMerge[4]?.tier).toBe(2);
    expect(slotsAfterMerge[4]?.instanceId).toBe('mod_14');

    // Buying a non-mergeable module fills empty slot 1 even if caller returns a colliding instanceId
    const replaceOffer: RogueliteShopOffer[] = [
      {
        slotIndex: 0,
        offerType: 'module',
        refId: 'mod_schnitzel_hammer',
        rarity: 'mythic',
        tier: ROGUELITE_MAX_MODULE_TIER,
        price: 40,
        locked: false,
        purchased: false,
      },
    ];
    const refilled = buyShopOffer({
      offers: replaceOffer,
      slotIndex: 0,
      gold: inPlaceMerge.gold,
      ownedItems: {},
      equippedModules: inPlaceMerge.equippedModules,
      nextInstanceId: () => 'mod_10', // intentionally colliding with slot 0!
    });
    expect(refilled.ok).toBe(true);
    expect(refilled.equippedModules).toHaveLength(ROGUELITE_MAX_MODULE_SLOTS);
    const slotsAfterRefill = resolveEquippedModuleSlots(refilled.equippedModules);
    expect(slotsAfterRefill[1]?.moduleId).toBe('mod_schnitzel_hammer');
    expect(slotsAfterRefill[1]?.slotIndex).toBe(1);
    expect(new Set(refilled.equippedModules.map((m) => m.instanceId)).size).toBe(
      ROGUELITE_MAX_MODULE_SLOTS,
    );
  });

  it('banks uncollected coins into leftover bounty pool and pays out bonus gold on collection', () => {
    const wave1 = computeLeftoverBountyPayout({
      collectedGoldThisWave: 20,
      uncollectedGoldThisWave: 15,
      existingPool: 0,
      hasBountyBoost: false,
    });
    expect(wave1.payoutGold).toBe(0);
    expect(wave1.newlyBanked).toBe(15);
    expect(wave1.nextPool).toBe(15);

    const wave2 = computeLeftoverBountyPayout({
      collectedGoldThisWave: 10,
      uncollectedGoldThisWave: 4,
      existingPool: wave1.nextPool,
      hasBountyBoost: false,
    });
    expect(wave2.payoutGold).toBe(10);
    expect(wave2.nextPool).toBe(9); // (15 - 10) + 4

    const boosted = computeLeftoverBountyPayout({
      collectedGoldThisWave: 10,
      uncollectedGoldThisWave: 10,
      existingPool: 10,
      hasBountyBoost: true,
    });
    expect(boosted.payoutGold).toBe(Math.round(10 * ROGUELITE_LEFTOVER_BOUNTY_BOOST_MULT));
    expect(boosted.newlyBanked).toBe(Math.round(10 * ROGUELITE_LEFTOVER_BOUNTY_BOOST_MULT));
  });
});

describe('RogueliteSaveStore isolation & fault tolerance', () => {
  it('saves and loads activeRun and meta state without ever touching mainline SAVE_STORAGE_KEY', () => {
    const { backend, store, getSpy, setSpy, removeSpy } = createMemoryStorage();
    const mainlineSentinel = JSON.stringify({ version: 6, currencies: { gold: 99999 } });
    store.set(SAVE_STORAGE_KEY, mainlineSentinel);

    const rlStore = new RogueliteSaveStore(ROGUELITE_STORAGE_KEY, backend);
    expect(rlStore.getStorageKey()).toBe(ROGUELITE_STORAGE_KEY);
    expect(ROGUELITE_STORAGE_KEY).not.toBe(SAVE_STORAGE_KEY);

    const run: RogueliteRunState = {
      runId: 'run_iso_1',
      version: ROGUELITE_SAVE_SCHEMA_VERSION,
      startedAtIso: '2026-01-01T00:00:00.000Z',
      updatedAtIso: '2026-01-01T00:05:00.000Z',
      archetypeId: DEFAULT_CHEF_ARCHETYPE_ID,
      weaponId: DEFAULT_WEAPON_ID,
      combatStyle: 'melee',
      currentWave: 6,
      phase: 'shop',
      level: 5,
      xp: 42,
      gold: 88,
      leftoverBountyPool: 12,
      currentHp: 90,
      rerollCountThisShop: 1,
      levelUpStatDeltas: [{ maxHp: 10 }],
      ownedItems: { rl_item_cast_iron_skillet: 2 },
      equippedModules: [{ instanceId: 'm1', moduleId: 'mod_chain_lightning_stove', tier: 2 }],
      weaponModIds: ['wmod_spatula_heavy_parry'],
      shopOffers: [],
      totalKills: 120,
      bossesSlain: 2,
      score: 2400,
      runStats: createEmptyRogueliteRunStats(),
    };

    expect(rlStore.saveActiveRun(run)).toBe(true);
    const loadedRun = rlStore.loadActiveRun();
    expect(loadedRun).toEqual(run);

    const clearResult = rlStore.recordRunFinished({
      score: 5200,
      highestWave: ROGUELITE_TOTAL_WAVES,
      cleared: true,
    });
    expect(clearResult.saved).toBe(true);
    expect(clearResult.activeRunCleared).toBe(true);
    const metaAfterClear = clearResult.meta;
    expect(metaAfterClear.bestScore).toBe(5200);
    expect(metaAfterClear.highestWave).toBe(ROGUELITE_TOTAL_WAVES);
    expect(metaAfterClear.totalClears).toBe(1);
    expect(metaAfterClear.totalRuns).toBe(1);
    expect(rlStore.loadActiveRun()).toBeNull();

    // Verify mainline SaveManager key was NEVER read, written, or removed
    for (const call of getSpy.mock.calls) {
      expect(call[0]).not.toBe(SAVE_STORAGE_KEY);
    }
    for (const call of setSpy.mock.calls) {
      expect(call[0]).not.toBe(SAVE_STORAGE_KEY);
    }
    for (const call of removeSpy.mock.calls) {
      expect(call[0]).not.toBe(SAVE_STORAGE_KEY);
    }
    expect(store.get(SAVE_STORAGE_KEY)).toBe(mainlineSentinel);
  });

  it('recovers gracefully from corrupt JSON and sanitizes malformed or out-of-range fields', () => {
    const { backend, store } = createMemoryStorage();
    const rlStore = new RogueliteSaveStore(ROGUELITE_STORAGE_KEY, backend);

    // 1. Corrupt raw JSON string
    store.set(ROGUELITE_STORAGE_KEY, '{not valid json!!!');
    const fromCorrupt = rlStore.load();
    expect(fromCorrupt.activeRun).toBeNull();
    expect(fromCorrupt.meta.bestScore).toBe(0);

    // 2. Malformed payload with invalid IDs, NaN, out-of-range wave & stack overflow
    store.set(
      ROGUELITE_STORAGE_KEY,
      JSON.stringify({
        version: 99,
        meta: {
          bestScore: -50,
          highestWave: 999,
          totalClears: 'bad',
          totalRuns: 3.9,
        },
        activeRun: {
          runId: 'run_dirty',
          archetypeId: 'unknown_archetype',
          weaponId: 'nonexistent_weapon',
          currentWave: 999,
          phase: 'invalid_phase',
          level: -2,
          gold: -100,
          currentHp: Number.NaN,
          ownedItems: {
            rl_item_emergency_souffle: 99, // maxStacks = 1
            fake_item_id: 5,
          },
          equippedModules: [
            { instanceId: 'ok1', moduleId: 'mod_schnitzel_hammer', tier: 99 },
            { instanceId: 'bad1', moduleId: 'not_a_module', tier: 1 },
          ],
          weaponModIds: ['wmod_spatula_flame_stirfry', 'wmod_spatula_flame_stirfry', 'fake_mod'],
          hearthBlessings: [{ blessingId: 'fake_blessing', rarity: 'epic', statDelta: {} }],
        },
      }),
    );

    const sanitized = rlStore.load();
    expect(sanitized.meta.bestScore).toBe(0);
    expect(sanitized.meta.highestWave).toBe(ROGUELITE_TOTAL_WAVES);
    expect(sanitized.meta.totalClears).toBe(0);
    expect(sanitized.meta.totalRuns).toBe(3);

    expect(sanitized.activeRun).not.toBeNull();
    expect(sanitized.activeRun!.archetypeId).toBe(DEFAULT_CHEF_ARCHETYPE_ID);
    expect(sanitized.activeRun!.weaponId).toBe(DEFAULT_WEAPON_ID);
    expect(sanitized.activeRun!.currentWave).toBe(ROGUELITE_TOTAL_WAVES);
    expect(sanitized.activeRun!.phase).toBe('combat');
    expect(sanitized.activeRun!.level).toBe(1);
    expect(sanitized.activeRun!.gold).toBe(0);
    expect(sanitized.activeRun!.currentHp).toBe(ROGUELITE_BASE_STATS.maxHp);
    expect(sanitized.activeRun!.ownedItems).toEqual({ rl_item_emergency_souffle: 1 });
    expect(sanitized.activeRun!.equippedModules).toEqual([
      {
        instanceId: 'ok1',
        moduleId: 'mod_schnitzel_hammer',
        tier: ROGUELITE_MAX_MODULE_TIER,
      },
    ]);
    expect(sanitized.activeRun!.weaponModIds).toEqual(['wmod_spatula_flame_stirfry']);
  });

  it('gracefully downgrades legacy v1.0 saves with phase blessing_pick and hearthBlessings to shop without crashing', () => {
    const { backend, store } = createMemoryStorage();
    const rlStore = new RogueliteSaveStore(ROGUELITE_STORAGE_KEY, backend);

    store.set(
      ROGUELITE_STORAGE_KEY,
      JSON.stringify({
        version: ROGUELITE_SAVE_SCHEMA_VERSION,
        meta: { bestScore: 1200, highestWave: 6, totalClears: 0, totalRuns: 2 },
        activeRun: {
          runId: 'run_legacy_blessing_pick',
          currentWave: 6,
          phase: 'blessing_pick',
          level: 4,
          gold: 85,
          currentHp: 64,
          hearthBlessings: [
            {
              blessingId: 'blessing_fierce_flame',
              rarity: 'rare',
              statDelta: { damagePct: 0.2 },
            },
          ],
          weaponModIds: ['wmod_spatula_heavy_parry'],
        },
      }),
    );

    const loaded = rlStore.loadActiveRun();
    expect(loaded).not.toBeNull();
    expect(loaded!.runId).toBe('run_legacy_blessing_pick');
    expect(loaded!.phase).toBe('shop');
    expect(loaded!.currentWave).toBe(6);
    expect(loaded!.gold).toBe(85);
    expect(loaded!.weaponModIds).toEqual(['wmod_spatula_heavy_parry']);
    expect('hearthBlessings' in loaded!).toBe(false);
  });

  it('computes level-up reroll costs monotonically across waves and reroll counts', () => {
    const expectedWave1First = Math.max(
      ROGUELITE_LEVELUP_REROLL_MIN_COST,
      Math.round(ROGUELITE_LEVELUP_REROLL_BASE + 1 * ROGUELITE_LEVELUP_REROLL_WAVE_FACTOR),
    );
    expect(computeLevelUpRerollCost(1, 0)).toBe(expectedWave1First);
    expect(computeLevelUpRerollCost(1, 1)).toBe(
      expectedWave1First + ROGUELITE_LEVELUP_REROLL_INCREMENT,
    );
    expect(computeLevelUpRerollCost(1, 3)).toBe(
      expectedWave1First + 3 * ROGUELITE_LEVELUP_REROLL_INCREMENT,
    );

    const expectedWave10First = Math.max(
      ROGUELITE_LEVELUP_REROLL_MIN_COST,
      Math.round(ROGUELITE_LEVELUP_REROLL_BASE + 10 * ROGUELITE_LEVELUP_REROLL_WAVE_FACTOR),
    );
    expect(computeLevelUpRerollCost(10, 0)).toBe(expectedWave10First);
    expect(computeLevelUpRerollCost(10, 0)).toBeGreaterThan(computeLevelUpRerollCost(1, 0));
    expect(computeLevelUpRerollCost(Number.NaN, -5)).toBe(expectedWave1First);
  });

  it('deduplicates colliding equipped module instanceIds and preserves valid unique slotIndex values', () => {
    const { backend, store } = createMemoryStorage();
    const rlStore = new RogueliteSaveStore(ROGUELITE_STORAGE_KEY, backend);

    store.set(
      ROGUELITE_STORAGE_KEY,
      JSON.stringify({
        version: ROGUELITE_SAVE_SCHEMA_VERSION,
        meta: {},
        activeRun: {
          runId: 'run_dup_ids',
          phase: 'shop',
          equippedModules: [
            { instanceId: 'rl_mod_8', moduleId: 'mod_soup_patrol_goblin', tier: 2, slotIndex: 1 },
            { instanceId: 'rl_mod_8', moduleId: 'mod_schnitzel_hammer', tier: 4, slotIndex: 4 },
            { instanceId: 'rl_mod_8', moduleId: 'mod_orbiting_spatulas', tier: 3, slotIndex: 4 },
          ],
        },
      }),
    );

    const loaded = rlStore.loadActiveRun();
    expect(loaded).not.toBeNull();
    expect(loaded!.equippedModules).toHaveLength(3);
    const ids = loaded!.equippedModules.map((m) => m.instanceId);
    expect(new Set(ids).size).toBe(3);
    expect(loaded!.equippedModules[0]!.slotIndex).toBe(1);
    expect(loaded!.equippedModules[1]!.slotIndex).toBe(4);
    expect(loaded!.equippedModules[2]!.slotIndex).toBeUndefined();
  });

  it('persists and sanitizes flatDamage inside levelUpStatDeltas', () => {
    const { backend } = createMemoryStorage();
    const rlStore = new RogueliteSaveStore(ROGUELITE_STORAGE_KEY, backend);
    const run: RogueliteRunState = {
      runId: 'run_flat_dmg',
      version: ROGUELITE_SAVE_SCHEMA_VERSION,
      startedAtIso: '2026-01-01T00:00:00.000Z',
      updatedAtIso: '2026-01-01T00:01:00.000Z',
      archetypeId: DEFAULT_CHEF_ARCHETYPE_ID,
      weaponId: DEFAULT_WEAPON_ID,
      combatStyle: 'melee',
      currentWave: 4,
      phase: 'shop',
      level: 3,
      xp: 0,
      gold: 40,
      leftoverBountyPool: 0,
      currentHp: 75,
      rerollCountThisShop: 0,
      levelUpStatDeltas: [{ flatDamage: 6, damagePct: 0.14 }],
      ownedItems: {},
      equippedModules: [],
      weaponModIds: [],
      shopOffers: [],
      totalKills: 25,
      bossesSlain: 1,
      score: 400,
    };

    expect(rlStore.saveActiveRun(run)).toBe(true);
    const loaded = rlStore.loadActiveRun();
    expect(loaded?.levelUpStatDeltas[0]?.flatDamage).toBe(6);
  });

  it('caps persisted run history strictly at ROGUELITE_MAX_RUN_HISTORY (FIFO), degrades legacy saves without history/runStats, and never pollutes mainline save key', () => {
    const { backend, store, setSpy } = createMemoryStorage();
    const mainlineBefore = JSON.stringify({ version: 1, gold: 777, stage: 'mainline' });
    store.set(SAVE_STORAGE_KEY, mainlineBefore);

    const rlStore = new RogueliteSaveStore(ROGUELITE_STORAGE_KEY, backend);

    // 1) Legacy save envelope lacking `history` and `activeRun.runStats` loads cleanly
    store.set(
      ROGUELITE_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        meta: { bestScore: 1200, highestWave: 6, totalClears: 0, totalRuns: 2 },
        activeRun: {
          runId: 'legacy_no_stats',
          weaponId: DEFAULT_WEAPON_ID,
          currentWave: 5,
          phase: 'shop',
          gold: 50,
          currentHp: 70,
        },
      }),
    );
    const legacyEnvelope = rlStore.load();
    expect(legacyEnvelope.history).toEqual([]);
    expect(legacyEnvelope.activeRun?.runId).toBe('legacy_no_stats');
    expect(legacyEnvelope.activeRun?.runStats).toEqual(createEmptyRogueliteRunStats());

    // 2) Record 25 finished runs -> strictly truncated to latest ROGUELITE_MAX_RUN_HISTORY (20) in FIFO order
    const baseStats = computeRogueliteStats({});
    const totalToInsert = ROGUELITE_MAX_RUN_HISTORY + 5;
    for (let i = 1; i <= totalToInsert; i += 1) {
      const waveNum = Math.min(ROGUELITE_TOTAL_WAVES, i);
      const waveCfg = ROGUELITE_WAVES[waveNum - 1]!;
      rlStore.recordRunFinished({
        score: i * 100,
        highestWave: waveNum,
        cleared: i === totalToInsert,
        historyEntry: {
          runId: `run_hist_${i}`,
          finishedAtIso: `2026-12-14T00:${String(i).padStart(2, '0')}:00.000Z`,
          cleared: i === totalToInsert,
          reachedWave: waveNum,
          stageIndex: waveCfg.stageIndex,
          floorIndex: waveCfg.floorIndex,
          biomeId: waveCfg.biomeId,
          weaponId: DEFAULT_WEAPON_ID,
          combatStyle: 'melee',
          level: i,
          score: i * 100,
          totalKills: i * 10,
          bossesSlain: Math.floor(waveNum / 3),
          equippedModules: [],
          weaponModIds: [],
          ownedItems: { rl_item_cast_iron_skillet: 1 },
          runStats: {
            ...createEmptyRogueliteRunStats(),
            totalCombatSec: i * 30,
            weaponDamage: i * 500,
          },
          finalStats: baseStats,
        },
      });
    }

    const history = rlStore.loadHistory();
    expect(history).toHaveLength(ROGUELITE_MAX_RUN_HISTORY);
    expect(history[0]?.runId).toBe(`run_hist_${totalToInsert}`);
    expect(history[ROGUELITE_MAX_RUN_HISTORY - 1]?.runId).toBe('run_hist_6');
    expect(history.some((e) => e.runId === 'run_hist_1')).toBe(false);

    // 3) Corrupted history entries (unknown items, NaN fields, invalid defeatCause) sanitize safely
    store.set(
      ROGUELITE_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        meta: {},
        activeRun: null,
        history: [
          null,
          { runId: '' },
          {
            runId: 'corrupt_entry',
            cleared: false,
            reachedWave: 999,
            score: Number.NaN,
            ownedItems: { unknown_bogus_item: 9, rl_item_cast_iron_skillet: 99 },
            runStats: { weaponDamage: -50, moduleDamage: 'bad', defeatCause: 'invalid_source' },
            finalStats: { maxHp: 'bad' },
          },
        ],
      }),
    );
    const sanitizedHistory = rlStore.loadHistory();
    expect(sanitizedHistory).toHaveLength(1);
    expect(sanitizedHistory[0]?.runId).toBe('corrupt_entry');
    expect(sanitizedHistory[0]?.reachedWave).toBe(ROGUELITE_TOTAL_WAVES);
    expect(sanitizedHistory[0]?.score).toBe(0);
    expect(sanitizedHistory[0]?.ownedItems['unknown_bogus_item']).toBeUndefined();
    expect(sanitizedHistory[0]?.ownedItems['rl_item_cast_iron_skillet']).toBe(
      ROGUELITE_SHOP_ITEMS.find((it) => it.id === 'rl_item_cast_iron_skillet')!.maxStacks,
    );
    expect(sanitizedHistory[0]?.runStats.weaponDamage).toBe(0);
    expect(sanitizedHistory[0]?.runStats.defeatCause).toBeUndefined();
    expect(sanitizedHistory[0]?.finalStats.maxHp).toBeGreaterThan(0);

    // 4) Mainline save key was NEVER read/written/polluted
    expect(store.get(SAVE_STORAGE_KEY)).toBe(mainlineBefore);
    for (const call of setSpy.mock.calls) {
      expect(call[0]).toBe(ROGUELITE_STORAGE_KEY);
    }
  });

  it('signals failure and prevents finished-run resurrection when storage.setItem throws on recordRunFinished', () => {
    const { store } = createMemoryStorage();
    let failSetItem = false;
    const flakyBackend = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (failSetItem) {
          throw new Error('QuotaExceededError');
        }
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    };
    const rlStore = new RogueliteSaveStore(ROGUELITE_STORAGE_KEY, flakyBackend);

    const activeRun: RogueliteRunState = {
      runId: 'run_no_resurrect',
      version: ROGUELITE_SAVE_SCHEMA_VERSION,
      startedAtIso: '2026-01-01T00:00:00.000Z',
      updatedAtIso: '2026-01-01T00:02:00.000Z',
      archetypeId: DEFAULT_CHEF_ARCHETYPE_ID,
      weaponId: DEFAULT_WEAPON_ID,
      combatStyle: 'melee',
      currentWave: 5,
      phase: 'shop',
      level: 4,
      xp: 10,
      gold: 60,
      leftoverBountyPool: 0,
      currentHp: 72,
      rerollCountThisShop: 0,
      levelUpStatDeltas: [],
      ownedItems: {},
      equippedModules: [],
      weaponModIds: [],
      shopOffers: [],
      totalKills: 45,
      bossesSlain: 1,
      score: 900,
      runStats: createEmptyRogueliteRunStats(),
    };
    expect(rlStore.saveActiveRun(activeRun)).toBe(true);
    expect(rlStore.loadActiveRun()?.runId).toBe('run_no_resurrect');

    // Simulate persistent setItem failure on run settlement
    failSetItem = true;
    const result = rlStore.recordRunFinished({
      score: 1500,
      highestWave: 5,
      cleared: false,
    });
    expect(result.saved).toBe(false);
    expect(rlStore.loadActiveRun()).toBeNull();

    // Simulate tight-quota failure where full history write throws but minimal clear envelope succeeds
    failSetItem = false;
    const quotaStore = new Map<string, string>();
    const waveCfg = ROGUELITE_WAVES[0]!;
    let quotaLimit = Number.POSITIVE_INFINITY;
    const quotaBackend = {
      getItem: (key: string) => quotaStore.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (value.length > quotaLimit) {
          throw new Error('QuotaExceededError');
        }
        quotaStore.set(key, value);
      },
      removeItem: (key: string) => {
        quotaStore.delete(key);
      },
    };
    const quotaRlStore = new RogueliteSaveStore(ROGUELITE_STORAGE_KEY, quotaBackend);
    expect(quotaRlStore.saveActiveRun(activeRun)).toBe(true);
    // Allow minimal clear envelope (~200 bytes) while rejecting full history entry payload
    quotaLimit = 400;
    const degraded = quotaRlStore.recordRunFinished({
      score: 2100,
      highestWave: 6,
      cleared: true,
      historyEntry: {
        runId: activeRun.runId,
        finishedAtIso: '2026-01-01T00:05:00.000Z',
        cleared: true,
        reachedWave: 6,
        stageIndex: waveCfg.stageIndex,
        floorIndex: waveCfg.floorIndex,
        biomeId: waveCfg.biomeId,
        weaponId: DEFAULT_WEAPON_ID,
        combatStyle: 'melee',
        level: 4,
        score: 2100,
        totalKills: 60,
        bossesSlain: 2,
        equippedModules: [],
        weaponModIds: [],
        ownedItems: {},
        runStats: createEmptyRogueliteRunStats(),
        finalStats: computeRogueliteStats({}),
      },
    });
    expect(degraded.saved).toBe(false);
    expect(degraded.activeRunCleared).toBe(true);
    // Even a fresh store instance (simulating page reload) must not resurrect the finished run
    const reloadedStore = new RogueliteSaveStore(ROGUELITE_STORAGE_KEY, quotaBackend);
    expect(reloadedStore.loadActiveRun()).toBeNull();
    expect(reloadedStore.loadMeta().bestScore).toBe(2100);
  });

  it('preserves meta and history when getItem transiently throws and rejects invalid runId on saveActiveRun', () => {
    const { store } = createMemoryStorage();
    const waveCfg = ROGUELITE_WAVES[2]!;
    const existingEnvelope = {
      version: ROGUELITE_SAVE_SCHEMA_VERSION,
      meta: {
        version: ROGUELITE_SAVE_SCHEMA_VERSION,
        updatedAtIso: '2026-01-01T00:00:00.000Z',
        bestScore: 8888,
        highestWave: 18,
        totalClears: 3,
        totalRuns: 7,
      },
      activeRun: null,
      history: [
        {
          runId: 'hist_precious_1',
          finishedAtIso: '2026-01-01T00:00:00.000Z',
          cleared: true,
          reachedWave: 3,
          stageIndex: waveCfg.stageIndex,
          floorIndex: waveCfg.floorIndex,
          biomeId: waveCfg.biomeId,
          weaponId: DEFAULT_WEAPON_ID,
          combatStyle: 'melee',
          level: 10,
          score: 8888,
          totalKills: 300,
          bossesSlain: 4,
          equippedModules: [],
          weaponModIds: [],
          ownedItems: {},
          runStats: createEmptyRogueliteRunStats(),
          finalStats: computeRogueliteStats({}),
        },
      ],
    };
    store.set(ROGUELITE_STORAGE_KEY, JSON.stringify(existingEnvelope));

    let throwOnGetCount = 1;
    const setSpy = vi.fn((key: string, value: string) => {
      store.set(key, value);
    });
    const transientBackend = {
      getItem: (key: string) => {
        if (throwOnGetCount > 0) {
          throwOnGetCount -= 1;
          throw new Error('Transient storage read failure');
        }
        return store.get(key) ?? null;
      },
      setItem: setSpy,
      removeItem: (key: string) => {
        store.delete(key);
      },
    };
    const rlStore = new RogueliteSaveStore(ROGUELITE_STORAGE_KEY, transientBackend);

    const validRun: RogueliteRunState = {
      runId: 'run_valid_after_error',
      version: ROGUELITE_SAVE_SCHEMA_VERSION,
      startedAtIso: '2026-01-02T00:00:00.000Z',
      updatedAtIso: '2026-01-02T00:01:00.000Z',
      archetypeId: DEFAULT_CHEF_ARCHETYPE_ID,
      weaponId: DEFAULT_WEAPON_ID,
      combatStyle: 'melee',
      currentWave: 2,
      phase: 'combat',
      level: 2,
      xp: 5,
      gold: 20,
      leftoverBountyPool: 0,
      currentHp: 70,
      rerollCountThisShop: 0,
      levelUpStatDeltas: [],
      ownedItems: {},
      equippedModules: [],
      weaponModIds: [],
      shopOffers: [],
      totalKills: 12,
      bossesSlain: 0,
      score: 120,
      runStats: createEmptyRogueliteRunStats(),
    };

    // First getItem throws -> saveActiveRun aborts without overwriting existing storage
    expect(rlStore.saveActiveRun(validRun)).toBe(false);
    expect(setSpy).not.toHaveBeenCalled();

    // Backend has now recovered -> original meta and history remain completely intact
    const recovered = rlStore.load();
    expect(recovered.meta.bestScore).toBe(8888);
    expect(recovered.meta.highestWave).toBe(18);
    expect(recovered.meta.totalClears).toBe(3);
    expect(recovered.meta.totalRuns).toBe(7);
    expect(recovered.history).toHaveLength(1);
    expect(recovered.history[0]?.runId).toBe('hist_precious_1');

    // Invalid runId is rejected immediately without writing activeRun: null
    const callsBeforeInvalid = setSpy.mock.calls.length;
    expect(rlStore.saveActiveRun({ ...validRun, runId: '   ' })).toBe(false);
    expect(rlStore.saveActiveRun({ ...validRun, runId: '' })).toBe(false);
    expect(setSpy.mock.calls.length).toBe(callsBeforeInvalid);
  });

  it('rejects terminal defeat/victory checkpoints, clamps currentHp to [0, maxHp], and deduplicates shopOffers by slotIndex', () => {
    const { backend, store } = createMemoryStorage();
    const rlStore = new RogueliteSaveStore(ROGUELITE_STORAGE_KEY, backend);

    // 1) Terminal phases ('defeat' and 'victory') must never restore as active checkpoints
    for (const terminalPhase of ['defeat', 'victory'] as const) {
      store.set(
        ROGUELITE_STORAGE_KEY,
        JSON.stringify({
          version: ROGUELITE_SAVE_SCHEMA_VERSION,
          meta: { bestScore: 500, highestWave: 4, totalClears: 0, totalRuns: 1 },
          activeRun: {
            runId: `run_${terminalPhase}`,
            phase: terminalPhase,
            currentWave: 4,
            currentHp: 50,
          },
          history: [],
        }),
      );
      expect(rlStore.loadActiveRun()).toBeNull();
    }

    // 2) Excessive currentHp clamped to computed maxHp & duplicate shopOffers slotIndex deduplicated
    const expectedMaxHp = computeRogueliteStats({
      archetypeId: DEFAULT_CHEF_ARCHETYPE_ID,
      levelUpStatDeltas: [{ maxHp: 20 }],
    }).maxHp;
    store.set(
      ROGUELITE_STORAGE_KEY,
      JSON.stringify({
        version: ROGUELITE_SAVE_SCHEMA_VERSION,
        meta: {},
        activeRun: {
          runId: 'run_dirty_hp_and_offers',
          phase: 'shop',
          currentWave: 3,
          currentHp: 99999,
          levelUpStatDeltas: [{ maxHp: 20 }],
          shopOffers: [
            {
              slotIndex: 0,
              offerType: 'item',
              refId: 'rl_item_cast_iron_skillet',
              rarity: 'common',
              price: 25,
              locked: false,
              purchased: false,
            },
            {
              slotIndex: 0,
              offerType: 'item',
              refId: 'rl_item_emergency_souffle',
              rarity: 'epic',
              price: 150,
              locked: false,
              purchased: false,
            },
            {
              slotIndex: 2,
              offerType: 'module',
              refId: 'mod_schnitzel_hammer',
              rarity: 'rare',
              tier: 2,
              price: 60,
              locked: true,
              purchased: false,
            },
            {
              slotIndex: 2,
              offerType: 'item',
              refId: 'rl_item_cast_iron_skillet',
              rarity: 'uncommon',
              price: 30,
              locked: false,
              purchased: false,
            },
          ],
        },
        history: [],
      }),
    );

    const loaded = rlStore.loadActiveRun();
    expect(loaded).not.toBeNull();
    expect(loaded!.currentHp).toBe(expectedMaxHp);
    expect(loaded!.shopOffers).toHaveLength(2);
    expect(loaded!.shopOffers.map((o) => o.slotIndex)).toEqual([0, 2]);
    expect(loaded!.shopOffers[0]?.refId).toBe('rl_item_cast_iron_skillet');
    expect(loaded!.shopOffers[1]?.refId).toBe('mod_schnitzel_hammer');
  });
});

describe('Roguelite biome floor spawn tier distribution & weighted selection', () => {
  it('maps floor 1 to tiers 1+2, floor 2 to all 3 tiers, and floor 3 to all 3 tiers with higher mid/high weights across all 8 biomes', () => {
    for (let stage = 1; stage <= ROGUELITE_STAGE_COUNT; stage += 1) {
      const f1Wave = ROGUELITE_WAVES.find((w) => w.stageIndex === stage && w.floorIndex === 1)!;
      const f2Wave = ROGUELITE_WAVES.find((w) => w.stageIndex === stage && w.floorIndex === 2)!;
      const f3Wave = ROGUELITE_WAVES.find((w) => w.stageIndex === stage && w.floorIndex === 3)!;

      const l1 = getRogueliteWaveSpawnLayer(f1Wave)!;
      const l2 = getRogueliteWaveSpawnLayer(f2Wave)!;
      const l3 = getRogueliteWaveSpawnLayer(f3Wave)!;

      const tiersOf = (pool: readonly { enemyId: string }[]) =>
        new Set(pool.map((e) => ENEMIES_BY_ID.get(e.enemyId)?.tierInBiome));

      // Floor 1 -> tier 1 + tier 2 (no tier 3 yet)
      expect(tiersOf(l1.spawnPool)).toEqual(new Set([1, 2]));
      // Floor 2 -> all 3 tiers (low + mid + high)
      expect(tiersOf(l2.spawnPool)).toEqual(new Set([1, 2, 3]));
      // Floor 3 -> all 3 tiers with higher high-tier weight than floor 2
      expect(tiersOf(l3.spawnPool)).toEqual(new Set([1, 2, 3]));
      const tier3WeightL2 =
        l2.spawnPool.find((e) => ENEMIES_BY_ID.get(e.enemyId)?.tierInBiome === 3)?.weight ?? 0;
      const tier3WeightL3 =
        l3.spawnPool.find((e) => ENEMIES_BY_ID.get(e.enemyId)?.tierInBiome === 3)?.weight ?? 0;
      expect(tier3WeightL3).toBeGreaterThanOrEqual(tier3WeightL2);
    }
  });

  it('draws from spawnPool proportionally to entry.weight via pickWeightedSpawnEntry', () => {
    const pool = [
      { enemyId: 'mushroom', weight: 10 },
      { enemyId: 'tomato', weight: 30 },
      { enemyId: 'spider_eggs', weight: 60 },
    ];
    expect(pickWeightedSpawnEntry(pool, () => 0.05)?.enemyId).toBe('mushroom');
    expect(pickWeightedSpawnEntry(pool, () => 0.25)?.enemyId).toBe('tomato');
    expect(pickWeightedSpawnEntry(pool, () => 0.75)?.enemyId).toBe('spider_eggs');
  });
});

describe('Roguelite stat display & level-up preview helpers (below-floor debt & caps)', () => {
  it('shows negative dodgePct debt and accurate before -> after progress when owning rl_item_starlight_seasoning_rack', () => {
    const rackDef = ROGUELITE_SHOP_ITEMS.find((i) => i.id === 'rl_item_starlight_seasoning_rack')!;
    const dodgePenalty = rackDef.statDelta.dodgePct ?? 0;
    expect(dodgePenalty).toBeLessThan(0);

    const before = computeRogueliteStats({
      ownedItems: { rl_item_starlight_seasoning_rack: 1 },
    });
    const after = computeRogueliteStats({
      extraDeltas: [before.rawDeltas, { dodgePct: 0.03 }],
    });

    // Combat dodge remains clamped to 0, while display preserves negative debt
    expect(before.dodgePct).toBe(ROGUELITE_STAT_CAPS.minDodgePct);
    expect(getDisplayStatValue(before, 'dodgePct')).toBeCloseTo(dodgePenalty, 4);
    expect(formatComputedStatForKey(before, 'dodgePct')).toBe(`${Math.round(dodgePenalty * 100)}%`);

    const preview = formatStatPreviewPair(before, after, 'dodgePct');
    expect(preview.beforeVal).toBe(`${Math.round(dodgePenalty * 100)}%`);
    expect(preview.afterVal).toBe(`${Math.round((dodgePenalty + 0.03) * 100)}%`);
    expect(preview.beforeVal).not.toBe(preview.afterVal);
  });

  it('shows negative hpRegenPerSec debt and accurate before -> after progress when owning rl_item_vampiric_truffle_sauce', () => {
    const sauceDef = ROGUELITE_SHOP_ITEMS.find((i) => i.id === 'rl_item_vampiric_truffle_sauce')!;
    const regenPenalty = sauceDef.statDelta.hpRegenPerSec ?? 0;
    expect(regenPenalty).toBeLessThan(0);

    const before = computeRogueliteStats({
      ownedItems: { rl_item_vampiric_truffle_sauce: 1 },
    });
    const after = computeRogueliteStats({
      extraDeltas: [before.rawDeltas, { hpRegenPerSec: 0.5 }],
    });

    expect(before.hpRegenPerSec).toBe(ROGUELITE_STAT_CAPS.minHpRegenPerSec);
    const preview = formatStatPreviewPair(before, after, 'hpRegenPerSec');
    expect(preview.beforeVal).toBe(`${regenPenalty.toFixed(1)}/s`);
    expect(preview.afterVal).toBe(`${(regenPenalty + 0.5).toFixed(1)}/s`);
    expect(preview.beforeVal).not.toBe(preview.afterVal);
  });

  it('falls back to raw values when a non-zero-floor stat stays below its floor after an upgrade, and normalizes -0', () => {
    const deepLowHp = computeRogueliteStats({
      levelUpStatDeltas: [{ maxHp: -(ROGUELITE_BASE_STATS.maxHp - 5) }],
    });
    const nextLowHp = computeRogueliteStats({
      extraDeltas: [deepLowHp.rawDeltas, { maxHp: 10 }],
    });
    expect(deepLowHp.maxHp).toBe(ROGUELITE_STAT_CAPS.minMaxHp);
    expect(nextLowHp.maxHp).toBe(ROGUELITE_STAT_CAPS.minMaxHp);

    const hpPreview = formatStatPreviewPair(deepLowHp, nextLowHp, 'maxHp');
    expect(hpPreview.beforeVal).toBe('5');
    expect(hpPreview.afterVal).toBe('15');

    // Upper cap stays capped (does not show raw values past ceiling)
    const cappedDodge = computeRogueliteStats({
      levelUpStatDeltas: [{ dodgePct: ROGUELITE_STAT_CAPS.maxDodgePct + 0.1 }],
    });
    expect(formatComputedStatForKey(cappedDodge, 'dodgePct')).toBe(
      `${Math.round(ROGUELITE_STAT_CAPS.maxDodgePct * 100)}%`,
    );

    // Zero normalization avoids "-0%" or "-0.0/s"
    const neutral = computeRogueliteStats({});
    expect(formatComputedStatForKey(neutral, 'dodgePct')).toBe('0%');
    expect(formatComputedStatForKey(neutral, 'hpRegenPerSec')).toBe('0.0/s');
  });

  it('formats 100%-baseline multiplier stats as signed offsets (+0%, +30%, -15%) while keeping non-100% stats unchanged', () => {
    const multiplierKeys = [
      'damagePct',
      'attackSpeedPct',
      'moveSpeedPct',
      'attackRangePct',
      'pickupRadiusPct',
      'summonPowerPct',
      'enemyBulletSpeedPct',
    ] as const;

    const neutral = computeRogueliteStats({});
    for (const key of multiplierKeys) {
      expect(formatComputedStatForKey(neutral, key)).toBe('+0%');
      expect(formatStatNumericValue(1.0, key)).toBe('+0%');
      expect(formatStatNumericValue(1.3, key)).toBe('+30%');
      expect(formatStatNumericValue(0.85, key)).toBe('-15%');
    }

    const boosted = computeRogueliteStats({
      levelUpStatDeltas: [{ damagePct: 0.3, enemyBulletSpeedPct: -0.15 }],
    });
    expect(formatComputedStatForKey(boosted, 'damagePct')).toBe('+30%');
    expect(formatComputedStatForKey(boosted, 'enemyBulletSpeedPct')).toBe('-15%');

    const dmgPreview = formatStatPreviewPair(neutral, boosted, 'damagePct');
    expect(dmgPreview).toEqual({ beforeVal: '+0%', afterVal: '+30%' });
    const bulletPreview = formatStatPreviewPair(neutral, boosted, 'enemyBulletSpeedPct');
    expect(bulletPreview).toEqual({ beforeVal: '+0%', afterVal: '-15%' });

    // Non-100%-baseline stats keep their original absolute/multiplier display
    expect(formatComputedStatForKey(neutral, 'critDamagePct')).toBe(
      `${Math.round(ROGUELITE_BASE_STATS.critDamageMult * 100)}%`,
    );
    expect(formatComputedStatForKey(neutral, 'critChancePct')).toBe(
      `${Math.round(ROGUELITE_BASE_STATS.critChancePct * 100)}%`,
    );
    expect(formatComputedStatForKey(neutral, 'skillCooldownPct')).toBe('0%');
    expect(formatComputedStatForKey(neutral, 'shopDiscountPct')).toBe('0%');
  });
});

describe('Roguelite shop item efficiency, stack-trap & module tier curve regression guards', () => {
  // Standardized 1.0 LU anchors aligned with LEVEL_UP_TEMPLATES + shop-only stats
  const LU_UNIT: Readonly<Record<string, number>> = {
    maxHp: 10,
    hpRegenPerSec: 0.5,
    armor: 1.3,
    dodgePct: 0.03,
    flatDamage: 2,
    damagePct: 0.08,
    attackSpeedPct: 0.07,
    critChancePct: 0.04,
    critDamagePct: 0.12,
    lifestealPct: 0.02,
    moveSpeedPct: 0.05,
    attackRangePct: 0.12,
    pickupRadiusPct: 0.25,
    luck: 5,
    skillCooldownPct: 0.04,
    summonPowerPct: 0.08,
    shopDiscountPct: 0.05,
    enemyBulletSpeedPct: -0.08,
  };

  function computeStatDeltaLU(delta: Readonly<Record<string, number | undefined>>): number {
    let total = 0;
    for (const [key, value] of Object.entries(delta)) {
      if (value === undefined) continue;
      const unit = LU_UNIT[key];
      expect(unit, `LU unit defined for stat key "${key}"`).toBeDefined();
      total += value / unit!;
    }
    return total;
  }

  it('keeps rarity price bands and per-100-gold LU efficiency free of high-rarity inversion traps', () => {
    const expectedPriceBands = {
      common: [22, 28],
      uncommon: [44, 54],
      rare: [78, 96],
      epic: [140, 170],
      mythic: [255, 300],
    } as const;
    const minAvgLuPer100 = {
      common: 6.0,
      uncommon: 5.5,
      rare: 4.5,
      epic: 4.5,
      mythic: 3.2,
    } as const;

    for (const rarity of ROGUELITE_RARITY_ORDER) {
      const items = ROGUELITE_SHOP_ITEMS.filter((it) => it.rarity === rarity);
      const [minP, maxP] = expectedPriceBands[rarity];
      for (const it of items) {
        expect(it.basePrice, `${it.id} price >= ${minP}`).toBeGreaterThanOrEqual(minP);
        expect(it.basePrice, `${it.id} price <= ${maxP}`).toBeLessThanOrEqual(maxP);
      }
      const avgLuPer100 =
        items.reduce(
          (sum, it) =>
            sum +
            (computeStatDeltaLU(it.statDelta as Record<string, number | undefined>) /
              it.basePrice) *
              100,
          0,
        ) / items.length;
      expect(
        avgLuPer100,
        `${rarity} avg LU/100g (${avgLuPer100.toFixed(2)}) >= ${minAvgLuPer100[rarity]}`,
      ).toBeGreaterThanOrEqual(minAvgLuPer100[rarity]);

      // Pure-stat items (no specialEffectId) at uncommon/rare/epic must not be stat-inefficient traps
      if (rarity === 'uncommon' || rarity === 'rare' || rarity === 'epic') {
        const pureItems = items.filter((it) => !it.specialEffectId);
        for (const it of pureItems) {
          const luPer100 =
            (computeStatDeltaLU(it.statDelta as Record<string, number | undefined>) /
              it.basePrice) *
            100;
          expect(
            luPer100,
            `Pure ${rarity} item ${it.id} LU/100g (${luPer100.toFixed(2)}) >= 5.2`,
          ).toBeGreaterThanOrEqual(5.2);
        }
      }
    }
  });

  it('prevents any pure-stat uncommon/rare/epic item from being strictly dominated by N equal-budget common items', () => {
    const commons = ROGUELITE_SHOP_ITEMS.filter((it) => it.rarity === 'common');
    const higherPureItems = ROGUELITE_SHOP_ITEMS.filter(
      (it) =>
        !it.specialEffectId &&
        (it.rarity === 'uncommon' || it.rarity === 'rare' || it.rarity === 'epic'),
    );

    const allStatKeys = Object.keys(LU_UNIT);
    for (const hi of higherPureItems) {
      const hiDelta = hi.statDelta as Record<string, number | undefined>;
      for (const lo of commons) {
        const copies = Math.floor(hi.basePrice / lo.basePrice);
        if (copies <= 0) continue;
        const loDelta = lo.statDelta as Record<string, number | undefined>;
        // Check whether `copies` of `lo` weakly dominate `hi` on EVERY stat key (higher or equal beneficial value)
        const dominatedOnEveryStat = allStatKeys.every((k) => {
          const sign = LU_UNIT[k]! < 0 ? -1 : 1;
          const loVal = (loDelta[k] ?? 0) * copies * sign;
          const hiVal = (hiDelta[k] ?? 0) * sign;
          return loVal >= hiVal - 1e-9;
        });
        expect(
          dominatedOnEveryStat,
          `${hi.id} (${hi.basePrice}g) must not be strictly dominated by ${copies}x ${lo.id} (${copies * lo.basePrice}g)`,
        ).toBe(false);
      }
    }

    // Explicit regression checks for previously dominated pairs
    const ginger = ROGUELITE_SHOP_ITEMS.find((i) => i.id === 'rl_item_ginger_tea_thermos')!;
    const broth = ROGUELITE_SHOP_ITEMS.find((i) => i.id === 'rl_item_simmering_bone_broth')!;
    expect(ginger.statDelta.maxHp ?? 0).toBeGreaterThan((broth.statDelta.maxHp ?? 0) * 2);
    expect(ginger.statDelta.hpRegenPerSec ?? 0).toBeGreaterThan(
      (broth.statDelta.hpRegenPerSec ?? 0) * 2,
    );

    const monocle = ROGUELITE_SHOP_ITEMS.find((i) => i.id === 'rl_item_telescopic_monocle')!;
    const blowpipe = ROGUELITE_SHOP_ITEMS.find((i) => i.id === 'rl_item_bamboo_blowpipe')!;
    expect(
      computeStatDeltaLU(monocle.statDelta as Record<string, number | undefined>),
    ).toBeGreaterThan(
      computeStatDeltaLU(blowpipe.statDelta as Record<string, number | undefined>) * 2,
    );
  });

  it('enforces maxStacks === 1 on all non-stacking specialEffectId items (explicit stack-scaling whitelist only)', () => {
    const STACK_SCALING_SPECIAL_EFFECTS = new Set<string>(['wave_clear_interest', 'burn_on_crit']);
    for (const item of ROGUELITE_SHOP_ITEMS) {
      if (!item.specialEffectId) continue;
      if (STACK_SCALING_SPECIAL_EFFECTS.has(item.specialEffectId)) {
        expect(item.maxStacks, `${item.id} stack-scaling effect allows >1 stacks`).toBeGreaterThan(
          1,
        );
      } else {
        expect(
          item.maxStacks,
          `${item.id} (${item.specialEffectId}) is non-stacking and must have maxStacks === 1`,
        ).toBe(1);
      }
    }
  });

  it('maintains smooth >= 1.60x raw DPS merge jumps and attainable T5 pricing across all 9 auto modules', () => {
    for (const mod of ROGUELITE_AUTO_MODULES) {
      for (const tier of [1, 2, 3, 4] as const) {
        const cur = mod.tiers[tier];
        const next = mod.tiers[(tier + 1) as 2 | 3 | 4 | 5];
        const curDps = (cur.damageMult * cur.projectileOrUnitCount) / cur.cooldownSec;
        const nextDps = (next.damageMult * next.projectileOrUnitCount) / next.cooldownSec;
        expect(
          nextDps / curDps,
          `${mod.id} T${tier}->T${tier + 1} DPS jump (${(nextDps / curDps).toFixed(2)}x) >= 1.60x`,
        ).toBeGreaterThanOrEqual(1.6);
      }
      expect(mod.tiers[5].basePrice, `${mod.id} T5 price in [480, 580]`).toBeGreaterThanOrEqual(
        480,
      );
      expect(mod.tiers[5].basePrice, `${mod.id} T5 price in [480, 580]`).toBeLessThanOrEqual(580);
    }
  });
});

describe('Roguelite v1.6-B Localization & Copy Integrity', () => {
  const CJK_REGEX = /[\u4e00-\u9fff]/;

  it('provides non-empty zh & en names, taglines, and descriptions for all 8 roguelite weapons with zero Chinese leaks in English', () => {
    expect(ROGUELITE_WEAPONS).toHaveLength(8);
    expect(ROGUELITE_MELEE_WEAPONS).toHaveLength(5);
    expect(ROGUELITE_RANGED_WEAPONS).toHaveLength(3);

    for (const weapon of ROGUELITE_WEAPONS) {
      expect(weapon.taglineKey, `${weapon.id} must define taglineKey`).toBeTruthy();
      expect(weapon.descKey, `${weapon.id} must define descKey`).toBeTruthy();

      for (const locale of ['zh', 'en'] as const) {
        const name = weapon.nameKey
          ? t(locale, weapon.nameKey)
          : pickLocaleText(locale, weapon.nameZh, weapon.name);
        const tagline = weapon.taglineKey
          ? t(locale, weapon.taglineKey)
          : pickLocaleText(locale, weapon.taglineZh, weapon.tagline);
        const desc = weapon.descKey ? t(locale, weapon.descKey) : '';

        expect(name.trim().length, `${weapon.id} ${locale} name non-empty`).toBeGreaterThan(0);
        expect(tagline.trim().length, `${weapon.id} ${locale} tagline non-empty`).toBeGreaterThan(
          0,
        );
        expect(desc.trim().length, `${weapon.id} ${locale} desc non-empty`).toBeGreaterThan(0);

        if (locale === 'en') {
          expect(CJK_REGEX.test(name), `${weapon.id} en name must not contain CJK`).toBe(false);
          expect(CJK_REGEX.test(tagline), `${weapon.id} en tagline must not contain CJK`).toBe(
            false,
          );
          expect(CJK_REGEX.test(desc), `${weapon.id} en desc must not contain CJK`).toBe(false);
          expect(
            CJK_REGEX.test(weapon.tagline),
            `${weapon.id} raw tagline field must not contain CJK`,
          ).toBe(false);
        }
      }
    }
  });

  it('keeps all v1.6-B roguelite i18n keys symmetric across zh/en, free of CJK leaks in English, and free of outdated spatula-only copy', () => {
    const newAndUpdatedKeys: readonly TranslationKey[] = [
      'rl_shop_max_stacks',
      'rl_start_spatula_mods_badge',
      'rl_start_ranged_mods_badge',
      'rl_wmod_subtitle',
      'rl_wmod_subtitle_ranged',
      'rl_start_filter_all',
      'rl_start_filter_melee',
      'rl_start_filter_ranged',
      'rl_weapon_iron_spatula_tagline',
      'rl_weapon_iron_spatula_desc',
      'rl_weapon_butcher_cleaver_tagline',
      'rl_weapon_butcher_cleaver_desc',
      'rl_weapon_twin_whisks_tagline',
      'rl_weapon_twin_whisks_desc',
      'rl_weapon_skewer_lance_tagline',
      'rl_weapon_skewer_lance_desc',
      'rl_weapon_cast_iron_wok_tagline',
      'rl_weapon_cast_iron_wok_desc',
      'rl_phoenix_aegis_float',
      'rl_parry_reflect_float',
      'rl_bounty_float_tag',
      'rl_banner_boss_slain_chest',
      'rl_banner_wave_cleared',
      'rl_banner_boss_wave_survived',
      'rl_banner_boss_wave_start',
      'rl_banner_wave_start',
      'rl_save_write_failed_notice',
      'rl_result_stats_expand',
      'rl_result_stats_collapse',
      'rl_result_build_inspect_hint',
    ];

    expect(Object.keys(I18N_MESSAGES.zh).sort()).toEqual(Object.keys(I18N_MESSAGES.en).sort());

    for (const key of newAndUpdatedKeys) {
      const zhText = I18N_MESSAGES.zh[key];
      const enText = I18N_MESSAGES.en[key];
      expect(typeof zhText === 'string' && zhText.trim().length > 0, `zh.${key} non-empty`).toBe(
        true,
      );
      expect(typeof enText === 'string' && enText.trim().length > 0, `en.${key} non-empty`).toBe(
        true,
      );
      expect(CJK_REGEX.test(enText), `en.${key} must not leak Chinese characters`).toBe(false);
    }

    // Ensure spatula-only wording is replaced with combat-style wording
    expect(I18N_MESSAGES.zh.rl_wmod_subtitle).not.toContain('精铁大厨铲');
    expect(I18N_MESSAGES.en.rl_wmod_subtitle).not.toContain('Forged Iron Spatula');
    expect(I18N_MESSAGES.zh.rl_wmod_subtitle_ranged).not.toContain('精铁大厨铲');
    expect(I18N_MESSAGES.en.rl_wmod_subtitle_ranged).not.toContain('Forged Iron Spatula');

    // Every Biome Boss must expose a non-empty English display name with zero CJK characters
    for (const boss of BIOME_BOSSES) {
      expect(boss.nameZh.trim().length, `${boss.id} nameZh non-empty`).toBeGreaterThan(0);
      expect(boss.name.trim().length, `${boss.id} English name non-empty`).toBeGreaterThan(0);
      expect(CJK_REGEX.test(boss.name), `${boss.id} English name must not contain CJK`).toBe(false);
    }
  });
});
