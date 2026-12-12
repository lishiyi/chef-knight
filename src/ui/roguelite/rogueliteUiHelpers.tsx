import {
  CORE_SPRITES,
  getCurrencySpriteUrl,
  getSignatureSpriteUrl,
  type Locale,
  type TranslationKey,
  t,
} from '@/data';
import {
  getRogueliteAutoModuleDef,
  type RogueliteAutoModuleId,
  type RogueliteRarity,
  type RogueliteShopItemCategory,
  type RogueliteStatDelta,
  type WeaponModSpecialEffectId,
} from '@/data/roguelite';
import { ROGUELITE_BASE_STATS, type RogueliteComputedStats } from '@/game/roguelite/rogueliteStats';
import {
  BossHornIcon,
  CasualLeafIcon,
  CrossedBladesIcon,
  CrownEliteIcon,
  FlameBladesIcon,
  GreenGemIcon,
  HandShieldIcon,
  HarvestBasketIcon,
  HearthFlameIcon,
  LightningBoltIcon,
  LinkChainIcon,
  MapScrollIcon,
  RoomCurioIcon,
  RoomPortalIcon,
  RoomSanctuaryIcon,
  RoomTreasureIcon,
  SpiceChiliIcon,
  SynergyStarIcon,
  TempoHourglassIcon,
  TrophyCupIcon,
} from '@/ui/components/HandDrawnIcons';

export interface RogueliteRarityStyle {
  readonly cardBorder: string;
  readonly cardBg: string;
  readonly badgeClass: string;
  readonly slotBorder: string;
  readonly glowClass: string;
}

export const ROGUELITE_RARITY_STYLES: Readonly<Record<RogueliteRarity, RogueliteRarityStyle>> = {
  common: {
    cardBorder: 'border-[#a6835c]',
    cardBg: 'bg-[#fff9ec]',
    badgeClass: 'border-[#8b6b46] bg-[#f3e4c3] text-[#4a2b13]',
    slotBorder: 'border-[#c5a47e]',
    glowClass: '',
  },
  uncommon: {
    cardBorder: 'border-sky-500/85',
    cardBg: 'bg-gradient-to-b from-[#f0f9ff] to-[#e0f2fe]',
    badgeClass: 'border-sky-600 bg-sky-100 text-sky-900',
    slotBorder: 'border-sky-400',
    glowClass: 'shadow-[0_0_12px_rgba(56,189,248,0.22)]',
  },
  rare: {
    cardBorder: 'border-purple-500/90',
    cardBg: 'bg-gradient-to-b from-[#faf5ff] to-[#f3e8ff]',
    badgeClass: 'border-purple-600 bg-purple-100 text-purple-900',
    slotBorder: 'border-purple-400',
    glowClass: 'shadow-[0_0_14px_rgba(192,132,252,0.28)]',
  },
  epic: {
    cardBorder: 'border-amber-500',
    cardBg: 'bg-gradient-to-b from-[#fffbeb] to-[#fef3c7]',
    badgeClass: 'border-amber-600 bg-amber-200 text-amber-950',
    slotBorder: 'border-amber-400',
    glowClass: 'shadow-[0_0_18px_rgba(251,146,60,0.38)]',
  },
};

export interface FormattedStatDeltaEntry {
  readonly key: keyof RogueliteStatDelta;
  readonly label: string;
  readonly valueText: string;
  readonly isBeneficial: boolean;
}

const STAT_META: ReadonlyArray<{
  readonly key: keyof RogueliteStatDelta;
  readonly labelKey: TranslationKey;
  readonly isPct: boolean;
  readonly suffix?: string;
  readonly lowerIsBetter?: boolean;
}> = [
  { key: 'maxHp', labelKey: 'rl_stat_max_hp', isPct: false },
  { key: 'hpRegenPerSec', labelKey: 'rl_stat_hp_regen', isPct: false, suffix: '/s' },
  { key: 'armor', labelKey: 'rl_stat_armor', isPct: false },
  { key: 'dodgePct', labelKey: 'rl_stat_dodge', isPct: true },
  { key: 'flatDamage', labelKey: 'rl_stat_flat_damage', isPct: false },
  { key: 'damagePct', labelKey: 'rl_stat_damage', isPct: true },
  { key: 'attackSpeedPct', labelKey: 'rl_stat_attack_speed', isPct: true },
  { key: 'critChancePct', labelKey: 'rl_stat_crit_chance', isPct: true },
  { key: 'critDamagePct', labelKey: 'rl_stat_crit_damage', isPct: true },
  { key: 'lifestealPct', labelKey: 'rl_stat_lifesteal', isPct: true },
  { key: 'moveSpeedPct', labelKey: 'rl_stat_move_speed', isPct: true },
  { key: 'attackRangePct', labelKey: 'rl_stat_attack_range', isPct: true },
  { key: 'pickupRadiusPct', labelKey: 'rl_stat_pickup_radius', isPct: true },
  { key: 'luck', labelKey: 'rl_stat_luck', isPct: false },
  { key: 'skillCooldownPct', labelKey: 'rl_stat_skill_cd', isPct: true },
  { key: 'summonPowerPct', labelKey: 'rl_stat_summon_power', isPct: true },
  { key: 'shopDiscountPct', labelKey: 'rl_stat_shop_discount', isPct: true },
  {
    key: 'enemyBulletSpeedPct',
    labelKey: 'rl_stat_enemy_bullet_speed',
    isPct: true,
    lowerIsBetter: true,
  },
];

/** Formats a RogueliteStatDelta into structured localized pills with positive/negative semantics. */
export function formatStatDeltaEntries(
  delta: RogueliteStatDelta | undefined,
  locale: Locale,
): FormattedStatDeltaEntry[] {
  if (!delta) return [];
  const entries: FormattedStatDeltaEntry[] = [];
  for (const meta of STAT_META) {
    const raw = delta[meta.key];
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw === 0) continue;
    const sign = raw > 0 ? '+' : '';
    const valueText = meta.isPct
      ? `${sign}${Math.round(raw * 100)}%`
      : `${sign}${Number.isInteger(raw) ? raw : raw.toFixed(1)}${meta.suffix ?? ''}`;
    const isBeneficial = meta.lowerIsBetter ? raw < 0 : raw > 0;
    entries.push({
      key: meta.key,
      label: t(locale, meta.labelKey),
      valueText,
      isBeneficial,
    });
  }
  return entries;
}

/** Formats a single stat value from RogueliteComputedStats for level-up before -> after previews. */
export function formatComputedStatForKey(
  stats: RogueliteComputedStats,
  key: keyof RogueliteStatDelta,
): string {
  switch (key) {
    case 'maxHp':
      return `${Math.round(stats.maxHp)}`;
    case 'hpRegenPerSec':
      return `${stats.hpRegenPerSec.toFixed(1)}/s`;
    case 'armor':
      return `${Math.round(stats.armor)}`;
    case 'dodgePct':
      return `${Math.round(stats.dodgePct * 100)}%`;
    case 'flatDamage':
      return `${Math.round(ROGUELITE_BASE_STATS.baseDamage + stats.flatDamage)}`;
    case 'damagePct':
      return `${Math.round(stats.damageMult * 100)}%`;
    case 'attackSpeedPct':
      return `${Math.round(stats.attackSpeedMult * 100)}%`;
    case 'critChancePct':
      return `${Math.round(stats.critChancePct * 100)}%`;
    case 'critDamagePct':
      return `${Math.round(stats.critDamageMult * 100)}%`;
    case 'lifestealPct':
      return `${Math.round(stats.lifestealPct * 100)}%`;
    case 'moveSpeedPct':
      return `${Math.round(stats.moveSpeedMult * 100)}%`;
    case 'attackRangePct':
      return `${Math.round(stats.attackRangeMult * 100)}%`;
    case 'pickupRadiusPct':
      return `${Math.round(stats.pickupRadiusMult * 100)}%`;
    case 'luck':
      return `${Math.round(stats.luck)}`;
    case 'skillCooldownPct':
      return `${Math.round(stats.skillCooldownPct * 100)}%`;
    case 'summonPowerPct':
      return `${Math.round(stats.summonPowerMult * 100)}%`;
    case 'shopDiscountPct':
      return `${Math.round(stats.shopDiscountPct * 100)}%`;
    case 'enemyBulletSpeedPct':
      return `${Math.round(stats.enemyBulletSpeedMult * 100)}%`;
  }
}

/** Hand-drawn / sprite icon for an off-hand auto module (zero system emojis). */
export function RogueliteModuleIcon({
  moduleId,
  className = 'h-7 w-7',
}: {
  readonly moduleId: RogueliteAutoModuleId;
  readonly className?: string;
}) {
  const def = getRogueliteAutoModuleDef(moduleId);
  if (def?.linkedSignatureSkillId) {
    return (
      <img
        src={getSignatureSpriteUrl(def.linkedSignatureSkillId)}
        alt=""
        draggable={false}
        className={`${className} object-contain`}
      />
    );
  }
  if (moduleId === 'mod_chili_turret_goblin') {
    return <SpiceChiliIcon className={className} />;
  }
  if (moduleId === 'mod_soup_patrol_goblin') {
    return <RoomSanctuaryIcon className={className} />;
  }
  return <SynergyStarIcon className={className} />;
}

/** Scales every numeric field in a RogueliteStatDelta by stack count (for stacked item totals). */
export function scaleStatDelta(delta: RogueliteStatDelta, stacks: number): RogueliteStatDelta {
  if (stacks <= 1) return delta;
  const scaled: Record<string, number> = {};
  for (const [k, v] of Object.entries(delta)) {
    if (typeof v === 'number' && Number.isFinite(v) && v !== 0) {
      scaled[k] = v * stacks;
    }
  }
  return scaled as RogueliteStatDelta;
}

/** Hand-drawn / sprite icon for a roguelite shop item by itemId (with category fallback, zero system emojis). */
export function RogueliteShopItemIcon({
  category,
  itemId,
  className = 'h-7 w-7',
}: {
  readonly category: RogueliteShopItemCategory;
  readonly itemId?: string;
  readonly className?: string;
}) {
  switch (itemId) {
    // Offense
    case 'rl_item_cast_iron_skillet':
      return <HearthFlameIcon className={className} />;
    case 'rl_item_pepper_grinder':
      return <LightningBoltIcon className={className} />;
    case 'rl_item_cleaver_whetstone':
      return <CrossedBladesIcon className={className} />;
    case 'rl_item_blazing_chili_oil':
      return <SpiceChiliIcon className={className} />;
    case 'rl_item_sous_chef_whistle':
      return <BossHornIcon className={className} />;
    // Survival
    case 'rl_item_thick_chef_apron':
      return <HandShieldIcon className={className} />;
    case 'rl_item_simmering_bone_broth':
      return <RoomSanctuaryIcon className={className} />;
    case 'rl_item_greased_kitchen_clogs':
      return <CasualLeafIcon className={className} />;
    case 'rl_item_vampiric_truffle_sauce':
      return <RoomCurioIcon className={className} />;
    case 'rl_item_emergency_souffle':
      return (
        <img
          src={CORE_SPRITES.heart}
          alt=""
          draggable={false}
          className={`${className} object-contain`}
        />
      );
    // Economy
    case 'rl_item_golden_tip_jar':
      return <TrophyCupIcon className={className} />;
    case 'rl_item_wholesale_voucher':
      return <MapScrollIcon className={className} />;
    case 'rl_item_magnet_soup_ladle':
      return <HarvestBasketIcon className={className} />;
    case 'rl_item_leftover_bounty_box':
      return <RoomTreasureIcon className={className} />;
    case 'rl_item_vip_tasting_pass':
      return <CrownEliteIcon className={className} />;
    // Counter
    case 'rl_item_honey_slow_glaze':
      return <TempoHourglassIcon className={className} />;
    case 'rl_item_asbestos_oven_mitts':
      return <GreenGemIcon className={className} />;
    case 'rl_item_parry_wok_lid':
      return <FlameBladesIcon className={className} />;
    case 'rl_item_pressure_relief_valve':
      return <RoomPortalIcon className={className} />;
    case 'rl_item_starlight_seasoning_rack':
      return <SynergyStarIcon className={className} />;
    default:
      break;
  }

  switch (category) {
    case 'offense':
      return <FlameBladesIcon className={className} />;
    case 'survival':
      return <HandShieldIcon className={className} />;
    case 'economy':
      return <HarvestBasketIcon className={className} />;
    case 'counter':
      return <LinkChainIcon className={className} />;
  }
}

/** Hand-drawn icon for a level-up stat delta (zero system emojis). */
export function RogueliteStatDeltaIcon({
  delta,
  className = 'h-7 w-7',
}: {
  readonly delta: RogueliteStatDelta;
  readonly className?: string;
}) {
  if (delta.maxHp) {
    return (
      <img
        src={CORE_SPRITES.heart}
        alt=""
        draggable={false}
        className={`${className} object-contain`}
      />
    );
  }
  if (delta.flatDamage) return <CrossedBladesIcon className={className} />;
  if (delta.damagePct) return <HearthFlameIcon className={className} />;
  if (delta.attackSpeedPct) return <LightningBoltIcon className={className} />;
  if (delta.critChancePct || delta.critDamagePct) return <FlameBladesIcon className={className} />;
  if (delta.armor) return <HandShieldIcon className={className} />;
  if (delta.dodgePct || delta.moveSpeedPct) return <CasualLeafIcon className={className} />;
  if (delta.hpRegenPerSec || delta.lifestealPct) return <RoomSanctuaryIcon className={className} />;
  if (delta.skillCooldownPct) return <TempoHourglassIcon className={className} />;
  if (delta.summonPowerPct) return <CrossedBladesIcon className={className} />;
  if (delta.luck) return <TrophyCupIcon className={className} />;
  return <SynergyStarIcon className={className} />;
}

/** Hand-drawn icon for an exclusive weapon modification (zero system emojis). */
export function RogueliteWeaponModIcon({
  specialEffectId,
  className = 'h-8 w-8',
}: {
  readonly specialEffectId: WeaponModSpecialEffectId;
  readonly className?: string;
}) {
  switch (specialEffectId) {
    case 'spatula_clear_bullets':
      return <HandShieldIcon className={className} />;
    case 'spatula_flame_dot':
      return <HearthFlameIcon className={className} />;
    case 'spatula_bouncing_pancake':
      return <SynergyStarIcon className={className} />;
  }
}

/** Hand-drawn gold coin sprite for Umami Gold display across roguelite UI. */
export function UmamiCoinIcon({ className = 'h-4 w-4' }: { readonly className?: string }) {
  return (
    <img
      src={getCurrencySpriteUrl('gold')}
      alt=""
      draggable={false}
      className={`${className} shrink-0 object-contain`}
    />
  );
}
