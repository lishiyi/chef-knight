/**
 * Initial 20 run-only shop items for Roguelite mode ("Hearth Trial").
 * Covers 4 categories: offense (5), survival (5), economy (5), counter (5).
 * Features Brotato-style positive/negative stat tradeoffs and specialEffectId hooks.
 * Zero React dependencies.
 */
import type { RogueliteShopItemDef } from './types';

export const ROGUELITE_SHOP_ITEMS: readonly RogueliteShopItemDef[] = [
  // ===================== OFFENSE (5) =====================
  {
    id: 'rl_item_cast_iron_skillet',
    nameKey: 'rl_item_cast_iron_skillet_name',
    descKey: 'rl_item_cast_iron_skillet_desc',
    category: 'offense',
    rarity: 'common',
    icon: '🍳',
    basePrice: 24,
    maxStacks: 5,
    statDelta: {
      flatDamage: 2,
      damagePct: 0.12,
      moveSpeedPct: -0.04,
    },
  },
  {
    id: 'rl_item_pepper_grinder',
    nameKey: 'rl_item_pepper_grinder_name',
    descKey: 'rl_item_pepper_grinder_desc',
    category: 'offense',
    rarity: 'common',
    icon: '🧂',
    basePrice: 26,
    maxStacks: 5,
    statDelta: {
      attackSpeedPct: 0.11,
      critChancePct: 0.04,
      maxHp: -8,
    },
  },
  {
    id: 'rl_item_cleaver_whetstone',
    nameKey: 'rl_item_cleaver_whetstone_name',
    descKey: 'rl_item_cleaver_whetstone_desc',
    category: 'offense',
    rarity: 'uncommon',
    icon: '🪨',
    basePrice: 54,
    maxStacks: 4,
    statDelta: {
      flatDamage: 3,
      critChancePct: 0.07,
      critDamagePct: 0.18,
    },
  },
  {
    id: 'rl_item_blazing_chili_oil',
    nameKey: 'rl_item_blazing_chili_oil_name',
    descKey: 'rl_item_blazing_chili_oil_desc',
    category: 'offense',
    rarity: 'rare',
    icon: '🌶️',
    basePrice: 105,
    maxStacks: 3,
    statDelta: {
      flatDamage: 3,
      damagePct: 0.16,
      skillCooldownPct: 0.07,
      armor: -2,
    },
    specialEffectId: 'burn_on_crit',
  },
  {
    id: 'rl_item_sous_chef_whistle',
    nameKey: 'rl_item_sous_chef_whistle_name',
    descKey: 'rl_item_sous_chef_whistle_desc',
    category: 'offense',
    rarity: 'uncommon',
    icon: '📯',
    basePrice: 56,
    maxStacks: 4,
    statDelta: {
      summonPowerPct: 0.26,
      attackSpeedPct: 0.08,
      damagePct: -0.06,
    },
  },

  // ===================== SURVIVAL (5) =====================
  {
    id: 'rl_item_thick_chef_apron',
    nameKey: 'rl_item_thick_chef_apron_name',
    descKey: 'rl_item_thick_chef_apron_desc',
    category: 'survival',
    rarity: 'common',
    icon: '🦺',
    basePrice: 24,
    maxStacks: 5,
    statDelta: {
      maxHp: 24,
      armor: 3,
      moveSpeedPct: -0.04,
    },
  },
  {
    id: 'rl_item_simmering_bone_broth',
    nameKey: 'rl_item_simmering_bone_broth_name',
    descKey: 'rl_item_simmering_bone_broth_desc',
    category: 'survival',
    rarity: 'common',
    icon: '🍲',
    basePrice: 26,
    maxStacks: 5,
    statDelta: {
      hpRegenPerSec: 0.8,
      maxHp: 12,
    },
  },
  {
    id: 'rl_item_greased_kitchen_clogs',
    nameKey: 'rl_item_greased_kitchen_clogs_name',
    descKey: 'rl_item_greased_kitchen_clogs_desc',
    category: 'survival',
    rarity: 'uncommon',
    icon: '👞',
    basePrice: 48,
    maxStacks: 4,
    statDelta: {
      moveSpeedPct: 0.12,
      dodgePct: 0.07,
      armor: -1,
    },
  },
  {
    id: 'rl_item_vampiric_truffle_sauce',
    nameKey: 'rl_item_vampiric_truffle_sauce_name',
    descKey: 'rl_item_vampiric_truffle_sauce_desc',
    category: 'survival',
    rarity: 'rare',
    icon: '🍷',
    basePrice: 112,
    maxStacks: 3,
    statDelta: {
      lifestealPct: 0.08,
      damagePct: 0.1,
      hpRegenPerSec: -0.6,
    },
    specialEffectId: 'overheal_shield',
  },
  {
    id: 'rl_item_emergency_souffle',
    nameKey: 'rl_item_emergency_souffle_name',
    descKey: 'rl_item_emergency_souffle_desc',
    category: 'survival',
    rarity: 'epic',
    icon: '🧁',
    basePrice: 195,
    maxStacks: 1,
    statDelta: {
      maxHp: 35,
      dodgePct: 0.08,
    },
    specialEffectId: 'fatal_revive_once',
  },

  // ===================== ECONOMY (5) =====================
  {
    id: 'rl_item_golden_tip_jar',
    nameKey: 'rl_item_golden_tip_jar_name',
    descKey: 'rl_item_golden_tip_jar_desc',
    category: 'economy',
    rarity: 'uncommon',
    icon: '🏺',
    basePrice: 58,
    maxStacks: 3,
    statDelta: {
      luck: 12,
      pickupRadiusPct: 0.15,
    },
    specialEffectId: 'wave_clear_interest',
  },
  {
    id: 'rl_item_wholesale_voucher',
    nameKey: 'rl_item_wholesale_voucher_name',
    descKey: 'rl_item_wholesale_voucher_desc',
    category: 'economy',
    rarity: 'common',
    icon: '🎟️',
    basePrice: 28,
    maxStacks: 4,
    statDelta: {
      shopDiscountPct: 0.06,
      luck: 6,
    },
  },
  {
    id: 'rl_item_magnet_soup_ladle',
    nameKey: 'rl_item_magnet_soup_ladle_name',
    descKey: 'rl_item_magnet_soup_ladle_desc',
    category: 'economy',
    rarity: 'common',
    icon: '🥄',
    basePrice: 22,
    maxStacks: 4,
    statDelta: {
      pickupRadiusPct: 0.35,
      attackRangePct: 0.08,
    },
  },
  {
    id: 'rl_item_leftover_bounty_box',
    nameKey: 'rl_item_leftover_bounty_box_name',
    descKey: 'rl_item_leftover_bounty_box_desc',
    category: 'economy',
    rarity: 'rare',
    icon: '🥡',
    basePrice: 95,
    maxStacks: 2,
    statDelta: {
      luck: 20,
      maxHp: -12,
    },
    specialEffectId: 'bounty_pool_boost',
  },
  {
    id: 'rl_item_vip_tasting_pass',
    nameKey: 'rl_item_vip_tasting_pass_name',
    descKey: 'rl_item_vip_tasting_pass_desc',
    category: 'economy',
    rarity: 'rare',
    icon: '💳',
    basePrice: 110,
    maxStacks: 1,
    statDelta: {
      shopDiscountPct: 0.08,
      moveSpeedPct: 0.06,
    },
    specialEffectId: 'free_first_reroll',
  },

  // ===================== COUNTER / MECHANISM (5) =====================
  {
    id: 'rl_item_honey_slow_glaze',
    nameKey: 'rl_item_honey_slow_glaze_name',
    descKey: 'rl_item_honey_slow_glaze_desc',
    category: 'counter',
    rarity: 'uncommon',
    icon: '🍯',
    basePrice: 55,
    maxStacks: 3,
    statDelta: {
      enemyBulletSpeedPct: -0.18,
      armor: 2,
    },
    specialEffectId: 'bullet_slow_aura',
  },
  {
    id: 'rl_item_asbestos_oven_mitts',
    nameKey: 'rl_item_asbestos_oven_mitts_name',
    descKey: 'rl_item_asbestos_oven_mitts_desc',
    category: 'counter',
    rarity: 'uncommon',
    icon: '🧤',
    basePrice: 50,
    maxStacks: 2,
    statDelta: {
      armor: 3,
      dodgePct: 0.06,
    },
    specialEffectId: 'trap_damage_halved',
  },
  {
    id: 'rl_item_parry_wok_lid',
    nameKey: 'rl_item_parry_wok_lid_name',
    descKey: 'rl_item_parry_wok_lid_desc',
    category: 'counter',
    rarity: 'rare',
    icon: '🛡️',
    basePrice: 118,
    maxStacks: 1,
    statDelta: {
      armor: 2,
      attackRangePct: 0.08,
      attackSpeedPct: -0.06,
    },
    specialEffectId: 'reflect_projectile_on_slash',
  },
  {
    id: 'rl_item_pressure_relief_valve',
    nameKey: 'rl_item_pressure_relief_valve_name',
    descKey: 'rl_item_pressure_relief_valve_desc',
    category: 'counter',
    rarity: 'rare',
    icon: '⚙️',
    basePrice: 110,
    maxStacks: 2,
    statDelta: {
      skillCooldownPct: 0.09,
      enemyBulletSpeedPct: -0.12,
    },
    specialEffectId: 'shockwave_on_hit',
  },
  {
    id: 'rl_item_starlight_seasoning_rack',
    nameKey: 'rl_item_starlight_seasoning_rack_name',
    descKey: 'rl_item_starlight_seasoning_rack_desc',
    category: 'counter',
    rarity: 'epic',
    icon: '✨',
    basePrice: 220,
    maxStacks: 1,
    statDelta: {
      flatDamage: 5,
      damagePct: 0.2,
      critDamagePct: 0.24,
      summonPowerPct: 0.2,
      luck: 15,
      dodgePct: -0.08,
    },
    specialEffectId: 'boss_execute_threshold',
  },
];

export const ROGUELITE_SHOP_ITEMS_BY_ID: ReadonlyMap<string, RogueliteShopItemDef> = new Map(
  ROGUELITE_SHOP_ITEMS.map((item) => [item.id, item]),
);

export function getRogueliteShopItemDef(
  id: string | undefined | null,
): RogueliteShopItemDef | undefined {
  if (!id) return undefined;
  return ROGUELITE_SHOP_ITEMS_BY_ID.get(id);
}
