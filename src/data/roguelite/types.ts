/**
 * Core data types for the standalone Roguelite mode ("Hearth Trial" / 灶火试炼).
 * Completely isolated from mainline tavern management and progression tables.
 * Zero React dependencies.
 */
import type { BossId } from '../bosses';
import type { TranslationKey } from '../i18n';
import type { BiomeId, SignatureSkillId } from '../types';
import type { WeaponId } from '../weapons';

export type RogueliteRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'mythic';

export type RogueliteCombatStyle = 'melee' | 'ranged';

export const DEFAULT_ROGUELITE_COMBAT_STYLE: RogueliteCombatStyle = 'melee';

export type RogueliteExclusiveWeaponId = 'pepper_mill_blaster' | 'frost_spit_carbine';

export type RogueliteWeaponId = WeaponId | RogueliteExclusiveWeaponId;

export type RogueliteRangedWeaponId = 'starlight_ladle' | RogueliteExclusiveWeaponId;

export const ROGUELITE_RARITY_ORDER: readonly RogueliteRarity[] = [
  'common',
  'uncommon',
  'rare',
  'epic',
  'mythic',
] as const;

export const ROGUELITE_RARITY_META: Readonly<
  Record<
    RogueliteRarity,
    {
      readonly tier: RogueliteModuleTier;
      readonly labelKey: TranslationKey;
      readonly color: string;
    }
  >
> = {
  common: { tier: 1, labelKey: 'roguelite_rarity_common', color: '#e2e8f0' },
  uncommon: { tier: 2, labelKey: 'roguelite_rarity_uncommon', color: '#34d399' },
  rare: { tier: 3, labelKey: 'roguelite_rarity_rare', color: '#a78bfa' },
  epic: { tier: 4, labelKey: 'roguelite_rarity_epic', color: '#fbbf24' },
  mythic: { tier: 5, labelKey: 'rl_rarity_mythic', color: '#f0abfc' },
};

export type RogueliteModuleTier = 1 | 2 | 3 | 4 | 5;

/**
 * Additive stat delta vector used across level-ups, shop items, weapon mods,
 * chef archetypes, auto-module passives, and hearth blessings.
 *
 * Convention:
 * - Flat stats: `maxHp`, `hpRegenPerSec`, `armor`, `luck`
 * - Fractional percentages (0.15 = +15%, -0.10 = -10%): all `*Pct` fields.
 */
export interface RogueliteStatDelta {
  readonly maxHp?: number;
  readonly hpRegenPerSec?: number;
  readonly armor?: number;
  readonly dodgePct?: number;
  /** Flat base damage added before percentage damage multiplier (dual-multiplier scaling). */
  readonly flatDamage?: number;
  readonly damagePct?: number;
  readonly attackSpeedPct?: number;
  readonly critChancePct?: number;
  readonly critDamagePct?: number;
  readonly lifestealPct?: number;
  readonly moveSpeedPct?: number;
  readonly attackRangePct?: number;
  readonly pickupRadiusPct?: number;
  readonly luck?: number;
  /** Positive = cooldown reduction (e.g. 0.12 = -12% CD). */
  readonly skillCooldownPct?: number;
  readonly summonPowerPct?: number;
  /** Positive = cheaper shop prices (e.g. 0.10 = -10% cost). */
  readonly shopDiscountPct?: number;
  /** Negative = slower enemy projectiles (e.g. -0.15 = -15% bullet speed). */
  readonly enemyBulletSpeedPct?: number;
}

export interface RogueliteWaveConfig {
  /** Global wave index (1..24). */
  readonly waveNumber: number;
  /** Stage / biome order (1..8). */
  readonly stageIndex: number;
  /** Floor within the stage (1..3; floor 3 is always Boss Execution). */
  readonly floorIndex: 1 | 2 | 3;
  /** Canonical biome ID from src/data/stages.ts. */
  readonly biomeId: BiomeId;
  /** Localized wave label template key (accepts {stage} and {floor}). */
  readonly labelKey: TranslationKey;
  readonly isBossWave: boolean;
  /** Canonical boss ID from src/data/bosses.ts (set on floor 3). */
  readonly bossId?: BossId;
  /** Countdown duration in seconds (40–63s normal, 75–90s boss). */
  readonly durationSec: number;
  readonly enemyHpMult: number;
  /** Standalone Roguelite base HP for normal enemies (replaces mainline def.maxHp * enemyHpMult). */
  readonly normalEnemyBaseHp: number;
  /** Standalone Roguelite base HP for the stage Boss on floor 3 (0 on non-boss waves). */
  readonly bossBaseHp: number;
  readonly enemyDamageMult: number;
  readonly trapDensityMult: number;
  readonly bulletDensityMult: number;
  readonly spawnIntervalMult: number;
  readonly maxConcurrentEnemies: number;
  /** Base gold reward granted upon surviving/clearing the wave. */
  readonly clearBountyGold: number;
  /** Extra gold bounty awarded when slaying the Boss before the timer expires. */
  readonly bossKillBonusGold: number;
  /** True on waves 2-3 (wave 6) and 5-3 (wave 15) to award a weapon mod choice. */
  readonly grantsWeaponMod: boolean;
}

export type RogueliteShopItemCategory = 'offense' | 'survival' | 'economy' | 'counter';

export type RogueliteSpecialEffectId =
  | 'burn_on_crit'
  | 'overheal_shield'
  | 'fatal_revive_once'
  | 'wave_clear_interest'
  | 'bounty_pool_boost'
  | 'free_first_reroll'
  | 'bullet_slow_aura'
  | 'trap_damage_halved'
  | 'reflect_projectile_on_slash'
  | 'shockwave_on_hit'
  | 'boss_execute_threshold'
  | 'mythic_crit_starburst'
  | 'mythic_phoenix_aegis'
  | 'mythic_summon_overdrive'
  | 'mythic_chrono_purge';

export interface RogueliteShopItemDef {
  readonly id: string;
  readonly nameKey: TranslationKey;
  readonly descKey: TranslationKey;
  readonly category: RogueliteShopItemCategory;
  readonly rarity: RogueliteRarity;
  readonly icon: string;
  readonly basePrice: number;
  readonly maxStacks: number;
  readonly statDelta: RogueliteStatDelta;
  readonly specialEffectId?: RogueliteSpecialEffectId;
}

export type RogueliteAutoModuleId =
  | 'mod_chain_lightning_stove'
  | 'mod_bouncing_rolling_pin'
  | 'mod_schnitzel_hammer'
  | 'mod_orbiting_spatulas'
  | 'mod_frost_shaved_ice'
  | 'mod_skewer_crossbow'
  | 'mod_chili_turret_goblin'
  | 'mod_soup_patrol_goblin'
  | 'mod_pepper_mortar_goblin';

export type RogueliteModuleKind = 'signature_auto' | 'goblin_summon';

export interface RogueliteAutoModuleTierSpec {
  readonly tier: RogueliteModuleTier;
  readonly rarity: RogueliteRarity;
  readonly basePrice: number;
  readonly damageMult: number;
  readonly cooldownSec: number;
  readonly projectileOrUnitCount: number;
  readonly rangePx: number;
  readonly statDelta?: RogueliteStatDelta;
}

export interface RogueliteAutoModuleDef {
  readonly id: RogueliteAutoModuleId;
  readonly nameKey: TranslationKey;
  readonly descKey: TranslationKey;
  readonly kind: RogueliteModuleKind;
  readonly icon: string;
  readonly linkedSignatureSkillId?: SignatureSkillId;
  readonly tiers: Readonly<Record<RogueliteModuleTier, RogueliteAutoModuleTierSpec>>;
}

export type WeaponModSpecialEffectId =
  | 'spatula_clear_bullets'
  | 'spatula_flame_dot'
  | 'spatula_bouncing_pancake'
  | 'ranged_multishot'
  | 'ranged_pierce_burn'
  | 'ranged_ricochet';

export type RogueliteRangedVisualStyle =
  | 'blade'
  | 'crescent'
  | 'twin_bolt'
  | 'lance_needle'
  | 'wok_wave'
  | 'starlight_orb';

export interface RogueliteRangedWeaponProfile {
  readonly weaponId: RogueliteWeaponId;
  readonly damageMult: number;
  readonly rangeMult: number;
  readonly projectileSpeed: number;
  readonly projectileRadius: number;
  readonly projectileCount: number;
  readonly parallelOffsetPx?: number;
  readonly pierceCount: number;
  readonly knockSpeed: number;
  readonly homingTurnRateRad?: number;
  readonly visualStyle: RogueliteRangedVisualStyle;
  readonly color: string;
  readonly descKey: TranslationKey;
}

export interface RogueliteWeaponDef {
  readonly id: RogueliteWeaponId;
  readonly order: number;
  readonly combatStyle: RogueliteCombatStyle;
  readonly name: string;
  readonly nameZh: string;
  readonly nameKey?: TranslationKey;
  readonly taglineKey?: TranslationKey;
  readonly descKey?: TranslationKey;
  readonly icon: string;
  readonly tagline: string;
  readonly taglineZh: string;
  readonly passiveDescZh?: string;
  readonly damageMult: number;
  readonly attackSpeedMult: number;
  readonly rangeDeltaPx: number;
  readonly arcDeltaDeg: number;
  readonly forceFullCircle?: boolean;
  readonly knockbackMult: number;
  readonly sfxPitchMult: number;
  /** WebP sprite URL or zero-404 inline SVG Data URL placeholder. */
  readonly spriteUrl: string;
  /** Canonical mainline weapon ID when backed by a mainline WeaponDef. */
  readonly mainlineWeaponId?: WeaponId;
  /** Present on all ranged weapons (`combatStyle === 'ranged'`). */
  readonly rangedProfile?: RogueliteRangedWeaponProfile;
}

export interface WeaponModDef {
  readonly id: string;
  readonly weaponId: RogueliteWeaponId | 'any';
  readonly combatStyle?: RogueliteCombatStyle;
  readonly rarity: RogueliteRarity;
  readonly nameKey: TranslationKey;
  readonly descKey: TranslationKey;
  readonly icon: string;
  readonly statDelta: RogueliteStatDelta;
  readonly specialEffectId: WeaponModSpecialEffectId;
}

export type ChefArchetypeId = 'default_chef';

export interface ChefArchetypeDef {
  readonly id: ChefArchetypeId;
  readonly nameKey: TranslationKey;
  readonly descKey: TranslationKey;
  readonly icon: string;
  readonly startingWeaponId: RogueliteWeaponId;
  readonly startingStatDelta: RogueliteStatDelta;
}

export interface RogueliteShopOffer {
  readonly slotIndex: number;
  readonly offerType: 'item' | 'module';
  readonly refId: string;
  readonly rarity: RogueliteRarity;
  readonly tier?: RogueliteModuleTier;
  readonly price: number;
  readonly locked: boolean;
  readonly purchased: boolean;
}

export interface RogueliteEquippedModule {
  readonly instanceId: string;
  readonly moduleId: RogueliteAutoModuleId;
  readonly tier: RogueliteModuleTier;
  /** Fixed off-hand slot index (0..ROGUELITE_MAX_MODULE_SLOTS - 1). */
  readonly slotIndex?: number;
}

export type RogueliteRunPhase =
  | 'combat'
  | 'level_up'
  | 'weapon_mod_pick'
  | 'shop'
  | 'victory'
  | 'defeat';

export interface RogueliteLevelUpOption {
  readonly id: string;
  readonly rarity: RogueliteRarity;
  readonly titleZh: string;
  readonly titleEn: string;
  readonly descZh: string;
  readonly descEn: string;
  readonly icon: string;
  readonly statDelta: RogueliteStatDelta;
}

export interface RogueliteModuleCooldownSnapshot {
  readonly instanceId: string;
  readonly moduleId: RogueliteAutoModuleId;
  readonly tier: RogueliteModuleTier;
  readonly cooldownRatio: number;
}

export interface RogueliteRawStatSums {
  readonly maxHp: number;
  readonly hpRegenPerSec: number;
  readonly armor: number;
  readonly dodgePct: number;
  readonly flatDamage: number;
  readonly damagePct: number;
  readonly attackSpeedPct: number;
  readonly critChancePct: number;
  readonly critDamagePct: number;
  readonly lifestealPct: number;
  readonly moveSpeedPct: number;
  readonly attackRangePct: number;
  readonly pickupRadiusPct: number;
  readonly luck: number;
  readonly skillCooldownPct: number;
  readonly summonPowerPct: number;
  readonly shopDiscountPct: number;
  readonly enemyBulletSpeedPct: number;
}

export interface RogueliteComputedStats {
  readonly maxHp: number;
  readonly hpRegenPerSec: number;
  readonly armor: number;
  /** Fraction of incoming damage mitigated by armor (positive = reduction, negative = vulnerability). */
  readonly armorDamageReduction: number;
  /** Final incoming damage multiplier = 1 - armorDamageReduction. */
  readonly damageTakenMult: number;
  readonly dodgePct: number;
  /** Accumulated flat base damage bonus applied before `damageMult`. */
  readonly flatDamage: number;
  readonly damageMult: number;
  readonly finalDamage: number;
  readonly attackSpeedMult: number;
  readonly attackSpeed: number;
  readonly critChancePct: number;
  readonly critDamageMult: number;
  readonly lifestealPct: number;
  readonly moveSpeedMult: number;
  readonly moveSpeed: number;
  readonly attackRangeMult: number;
  readonly attackRange: number;
  readonly pickupRadiusMult: number;
  readonly pickupRadius: number;
  readonly luck: number;
  readonly skillCooldownPct: number;
  /** Cooldown multiplier = 1 - skillCooldownPct. */
  readonly skillCooldownMult: number;
  readonly summonPowerMult: number;
  readonly shopDiscountPct: number;
  readonly enemyBulletSpeedMult: number;
  readonly activeSpecialEffects: readonly string[];
  readonly rawDeltas: RogueliteRawStatSums;
}

export type RogueliteDefeatCause = 'enemy' | 'projectile' | 'trap' | 'boss';

export interface RogueliteRunStats {
  readonly totalCombatSec: number;
  readonly eliteKills: number;
  readonly weaponDamage: number;
  readonly moduleDamage: number;
  readonly totalGoldEarned: number;
  readonly totalGoldSpent: number;
  readonly totalHitsTaken: number;
  readonly totalDodges: number;
  readonly totalHealing: number;
  readonly fastestBossKillSec: number | null;
  readonly bossSpeedBonusGold: number;
  readonly defeatCause?: RogueliteDefeatCause;
}

export interface RogueliteRunHistoryEntry {
  readonly runId: string;
  readonly finishedAtIso: string;
  readonly cleared: boolean;
  readonly reachedWave: number;
  readonly stageIndex: number;
  readonly floorIndex: 1 | 2 | 3;
  readonly biomeId: BiomeId;
  readonly weaponId: RogueliteWeaponId;
  readonly combatStyle: RogueliteCombatStyle;
  readonly level: number;
  readonly score: number;
  readonly totalKills: number;
  readonly bossesSlain: number;
  readonly equippedModules: readonly RogueliteEquippedModule[];
  readonly weaponModIds: readonly string[];
  readonly ownedItems: Readonly<Record<string, number>>;
  readonly runStats: RogueliteRunStats;
  readonly finalStats: RogueliteComputedStats;
}

export interface RogueliteRunState {
  readonly runId: string;
  readonly version: number;
  readonly startedAtIso: string;
  readonly updatedAtIso: string;
  readonly archetypeId: ChefArchetypeId;
  readonly weaponId: RogueliteWeaponId;
  readonly combatStyle: RogueliteCombatStyle;
  readonly currentWave: number;
  readonly phase: RogueliteRunPhase;
  readonly level: number;
  readonly xp: number;
  readonly gold: number;
  /** Uncollected wave coins stored as bonus bounty pool for subsequent wave clears. */
  readonly leftoverBountyPool: number;
  readonly currentHp: number;
  readonly rerollCountThisShop: number;
  readonly levelUpStatDeltas: readonly RogueliteStatDelta[];
  readonly ownedItems: Readonly<Record<string, number>>;
  readonly equippedModules: readonly RogueliteEquippedModule[];
  readonly weaponModIds: readonly string[];
  readonly shopOffers: readonly RogueliteShopOffer[];
  readonly totalKills: number;
  readonly bossesSlain: number;
  readonly score: number;
  /** Consecutive Boss kills without receiving a Mythic chest drop (pity counter; optional for legacy saves). */
  readonly bossesSinceLastMythic?: number;
  /** Cumulative run-level combat telemetry persisted across shop checkpoints (optional for legacy saves). */
  readonly runStats?: RogueliteRunStats;
}

export interface RogueliteMetaState {
  readonly version: number;
  readonly updatedAtIso: string;
  readonly bestScore: number;
  readonly highestWave: number;
  readonly totalClears: number;
  readonly totalRuns: number;
}
