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
  getRogueliteShopItemDef,
  ROGUELITE_MAX_MODULE_TIER,
  type RogueliteAutoModuleId,
  type RogueliteEquippedModule,
  type RogueliteModuleTier,
  type RogueliteRarity,
  type RogueliteShopItemCategory,
  type RogueliteShopOffer,
  type RogueliteStatDelta,
  type WeaponModSpecialEffectId,
} from '@/data/roguelite';
import { buyShopOffer, resolveEquippedModuleSlots } from '@/game/roguelite/rogueliteShopLogic';
import {
  computeRogueliteStats,
  ROGUELITE_BASE_STATS,
  ROGUELITE_STAT_CAPS,
  type RogueliteComputedStats,
} from '@/game/roguelite/rogueliteStats';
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
    cardBorder: 'border-emerald-500/85',
    cardBg: 'bg-gradient-to-b from-[#ecfdf5] to-[#d1fae5]',
    badgeClass: 'border-emerald-600 bg-emerald-100 text-emerald-900',
    slotBorder: 'border-emerald-400',
    glowClass: 'shadow-[0_0_12px_rgba(16,185,129,0.22)]',
  },
  rare: {
    cardBorder: 'border-purple-500/90',
    cardBg: 'bg-gradient-to-b from-[#eef2ff] via-[#f5f3ff] to-[#ede9fe]',
    badgeClass: 'border-purple-600 bg-purple-100 text-purple-900',
    slotBorder: 'border-purple-400',
    glowClass: 'shadow-[0_0_14px_rgba(168,85,247,0.28)]',
  },
  epic: {
    cardBorder: 'border-[#d97706] ring-1 ring-amber-400/80',
    cardBg: 'bg-gradient-to-br from-[#fef3c7] via-[#fde047]/75 to-[#fbbf24]/80',
    badgeClass: 'border-amber-700 bg-gradient-to-r from-amber-300 to-yellow-200 text-amber-950',
    slotBorder: 'border-amber-400 ring-1 ring-amber-300/80 shadow-[0_0_10px_rgba(251,191,36,0.55)]',
    glowClass: 'shadow-[0_0_18px_rgba(245,158,11,0.48),inset_0_1px_0_rgba(255,255,255,0.65)]',
  },
  mythic: {
    cardBorder: 'border-fuchsia-500 ring-2 ring-amber-300/90',
    cardBg: 'bg-gradient-to-br from-[#fdf2f8] via-[#fae8ff] to-[#fef3c7]',
    badgeClass:
      'border-fuchsia-800 bg-gradient-to-r from-fuchsia-600 via-rose-500 to-amber-400 text-white shadow-xs',
    slotBorder:
      'border-fuchsia-400 ring-2 ring-amber-300/90 shadow-[0_0_14px_rgba(217,70,239,0.65)]',
    glowClass:
      'shadow-[0_0_24px_rgba(217,70,239,0.52),0_0_10px_rgba(251,191,36,0.45),inset_0_1px_0_rgba(255,255,255,0.85)]',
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

function normalizeZero(n: number): number {
  return Object.is(n, -0) || Math.abs(n) < 1e-9 ? 0 : n;
}

/**
 * Returns the player-facing numeric stat value for UI display.
 * For zero-floored stats (dodge, HP regen, crit chance, lifesteal), preserves negative raw debt
 * below 0 while still respecting upper hard caps so players clearly see e.g. `-8%` instead of `0%`.
 */
export function getDisplayStatValue(
  stats: RogueliteComputedStats,
  key: keyof RogueliteStatDelta,
): number {
  switch (key) {
    case 'maxHp':
      return stats.maxHp;
    case 'hpRegenPerSec':
      return normalizeZero(ROGUELITE_BASE_STATS.hpRegenPerSec + stats.rawDeltas.hpRegenPerSec);
    case 'armor':
      return normalizeZero(stats.armor);
    case 'dodgePct':
      return normalizeZero(
        Math.min(
          ROGUELITE_STAT_CAPS.maxDodgePct,
          ROGUELITE_BASE_STATS.dodgePct + stats.rawDeltas.dodgePct,
        ),
      );
    case 'flatDamage':
      return Math.max(
        ROGUELITE_STAT_CAPS.minBaseDamage,
        ROGUELITE_BASE_STATS.baseDamage + stats.flatDamage,
      );
    case 'damagePct':
      return stats.damageMult;
    case 'attackSpeedPct':
      return stats.attackSpeedMult;
    case 'critChancePct':
      return normalizeZero(
        Math.min(
          ROGUELITE_STAT_CAPS.maxCritChancePct,
          ROGUELITE_BASE_STATS.critChancePct + stats.rawDeltas.critChancePct,
        ),
      );
    case 'critDamagePct':
      return stats.critDamageMult;
    case 'lifestealPct':
      return normalizeZero(
        Math.min(
          ROGUELITE_STAT_CAPS.maxLifestealPct,
          ROGUELITE_BASE_STATS.lifestealPct + stats.rawDeltas.lifestealPct,
        ),
      );
    case 'moveSpeedPct':
      return stats.moveSpeedMult;
    case 'attackRangePct':
      return stats.attackRangeMult;
    case 'pickupRadiusPct':
      return stats.pickupRadiusMult;
    case 'luck':
      return normalizeZero(stats.luck);
    case 'skillCooldownPct':
      return normalizeZero(stats.skillCooldownPct);
    case 'summonPowerPct':
      return stats.summonPowerMult;
    case 'shopDiscountPct':
      return normalizeZero(stats.shopDiscountPct);
    case 'enemyBulletSpeedPct':
      return stats.enemyBulletSpeedMult;
  }
}

function getRawUnclampedStatValue(
  stats: RogueliteComputedStats,
  key: keyof RogueliteStatDelta,
): number {
  switch (key) {
    case 'maxHp':
      return Math.round(ROGUELITE_BASE_STATS.maxHp + stats.rawDeltas.maxHp);
    case 'hpRegenPerSec':
      return normalizeZero(ROGUELITE_BASE_STATS.hpRegenPerSec + stats.rawDeltas.hpRegenPerSec);
    case 'armor':
      return normalizeZero(ROGUELITE_BASE_STATS.armor + stats.rawDeltas.armor);
    case 'dodgePct':
      return normalizeZero(ROGUELITE_BASE_STATS.dodgePct + stats.rawDeltas.dodgePct);
    case 'flatDamage':
      return ROGUELITE_BASE_STATS.baseDamage + stats.flatDamage;
    case 'damagePct':
      return 1 + stats.rawDeltas.damagePct;
    case 'attackSpeedPct':
      return 1 + stats.rawDeltas.attackSpeedPct;
    case 'critChancePct':
      return normalizeZero(ROGUELITE_BASE_STATS.critChancePct + stats.rawDeltas.critChancePct);
    case 'critDamagePct':
      return ROGUELITE_BASE_STATS.critDamageMult + stats.rawDeltas.critDamagePct;
    case 'lifestealPct':
      return normalizeZero(ROGUELITE_BASE_STATS.lifestealPct + stats.rawDeltas.lifestealPct);
    case 'moveSpeedPct':
      return 1 + stats.rawDeltas.moveSpeedPct;
    case 'attackRangePct':
      return 1 + stats.rawDeltas.attackRangePct;
    case 'pickupRadiusPct':
      return 1 + stats.rawDeltas.pickupRadiusPct;
    case 'luck':
      return normalizeZero(ROGUELITE_BASE_STATS.luck + stats.rawDeltas.luck);
    case 'skillCooldownPct':
      return normalizeZero(
        ROGUELITE_BASE_STATS.skillCooldownPct + stats.rawDeltas.skillCooldownPct,
      );
    case 'summonPowerPct':
      return ROGUELITE_BASE_STATS.summonPowerMult + stats.rawDeltas.summonPowerPct;
    case 'shopDiscountPct':
      return normalizeZero(ROGUELITE_BASE_STATS.shopDiscountPct + stats.rawDeltas.shopDiscountPct);
    case 'enemyBulletSpeedPct':
      return ROGUELITE_BASE_STATS.enemyBulletSpeedMult + stats.rawDeltas.enemyBulletSpeedPct;
  }
}

export function formatStatNumericValue(value: number, key: keyof RogueliteStatDelta): string {
  switch (key) {
    case 'maxHp':
    case 'armor':
    case 'flatDamage':
    case 'luck':
      return `${normalizeZero(Math.round(value))}`;
    case 'hpRegenPerSec':
      return `${normalizeZero(Math.round(value * 10) / 10).toFixed(1)}/s`;
    case 'damagePct':
    case 'attackSpeedPct':
    case 'moveSpeedPct':
    case 'attackRangePct':
    case 'pickupRadiusPct':
    case 'summonPowerPct':
    case 'enemyBulletSpeedPct': {
      const pct = normalizeZero(Math.round((value - 1) * 100));
      return pct >= 0 ? `+${pct}%` : `${pct}%`;
    }
    case 'dodgePct':
    case 'critChancePct':
    case 'critDamagePct':
    case 'lifestealPct':
    case 'skillCooldownPct':
    case 'shopDiscountPct':
      return `${normalizeZero(Math.round(value * 100))}%`;
  }
}

/** Formats a single stat value from RogueliteComputedStats for level-up before -> after previews. */
export function formatComputedStatForKey(
  stats: RogueliteComputedStats,
  key: keyof RogueliteStatDelta,
): string {
  return formatStatNumericValue(getDisplayStatValue(stats, key), key);
}

/**
 * Formats a before -> after stat preview pair for level-up cards.
 * If both values would collapse to the same lower-floor clamp despite a non-zero raw delta,
 * displays the underlying raw values so the upgrade progress remains transparent.
 */
export function formatStatPreviewPair(
  beforeStats: RogueliteComputedStats,
  afterStats: RogueliteComputedStats,
  key: keyof RogueliteStatDelta,
): { readonly beforeVal: string; readonly afterVal: string } {
  const beforeDisplay = getDisplayStatValue(beforeStats, key);
  const afterDisplay = getDisplayStatValue(afterStats, key);
  const beforeVal = formatStatNumericValue(beforeDisplay, key);
  const afterVal = formatStatNumericValue(afterDisplay, key);
  if (
    beforeVal === afterVal &&
    Math.abs(afterStats.rawDeltas[key] - beforeStats.rawDeltas[key]) > 1e-9
  ) {
    const rawBefore = getRawUnclampedStatValue(beforeStats, key);
    const rawAfter = getRawUnclampedStatValue(afterStats, key);
    // Only fall back to unclamped raw values when clamped at the lower floor (raw < display),
    // never when saturated at an upper hard cap (raw > display).
    if (rawBefore < beforeDisplay - 1e-6) {
      return {
        beforeVal: formatStatNumericValue(rawBefore, key),
        afterVal: formatStatNumericValue(rawAfter, key),
      };
    }
  }
  return { beforeVal, afterVal };
}

const CAP_EPSILON = 1e-4;

/**
 * Returns true when the given stat has reached its beneficial hard cap in `ROGUELITE_STAT_CAPS`.
 */
export function isRogueliteStatAtCap(
  stats: RogueliteComputedStats,
  key: keyof RogueliteStatDelta,
): boolean {
  switch (key) {
    case 'armor':
      return stats.armorDamageReduction >= ROGUELITE_STAT_CAPS.maxArmorReduction - CAP_EPSILON;
    case 'dodgePct':
      return stats.dodgePct >= ROGUELITE_STAT_CAPS.maxDodgePct - CAP_EPSILON;
    case 'attackSpeedPct':
      return stats.attackSpeedMult >= ROGUELITE_STAT_CAPS.maxAttackSpeedMult - CAP_EPSILON;
    case 'critChancePct':
      return stats.critChancePct >= ROGUELITE_STAT_CAPS.maxCritChancePct - CAP_EPSILON;
    case 'critDamagePct':
      return stats.critDamageMult >= ROGUELITE_STAT_CAPS.maxCritDamageMult - CAP_EPSILON;
    case 'lifestealPct':
      return stats.lifestealPct >= ROGUELITE_STAT_CAPS.maxLifestealPct - CAP_EPSILON;
    case 'moveSpeedPct':
      return stats.moveSpeedMult >= ROGUELITE_STAT_CAPS.maxMoveSpeedMult - CAP_EPSILON;
    case 'attackRangePct':
      return stats.attackRangeMult >= ROGUELITE_STAT_CAPS.maxAttackRangeMult - CAP_EPSILON;
    case 'pickupRadiusPct':
      return stats.pickupRadiusMult >= ROGUELITE_STAT_CAPS.maxPickupRadiusMult - CAP_EPSILON;
    case 'skillCooldownPct':
      return stats.skillCooldownPct >= ROGUELITE_STAT_CAPS.maxSkillCooldownPct - CAP_EPSILON;
    case 'shopDiscountPct':
      return stats.shopDiscountPct >= ROGUELITE_STAT_CAPS.maxShopDiscountPct - CAP_EPSILON;
    case 'enemyBulletSpeedPct':
      return (
        stats.enemyBulletSpeedMult <= ROGUELITE_STAT_CAPS.minEnemyBulletSpeedMult + CAP_EPSILON
      );
    default:
      return false;
  }
}

/** Formats a signed numeric difference between two `getDisplayStatValue` readings. */
export function formatStatDeltaChange(diff: number, key: keyof RogueliteStatDelta): string {
  switch (key) {
    case 'maxHp':
    case 'armor':
    case 'flatDamage':
    case 'luck': {
      const rounded = normalizeZero(Math.round(diff));
      return rounded > 0 ? `+${rounded}` : `${rounded}`;
    }
    case 'hpRegenPerSec': {
      const rounded = normalizeZero(Math.round(diff * 10) / 10);
      return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)}/s`;
    }
    default: {
      const pct = normalizeZero(Math.round(diff * 100));
      return pct > 0 ? `+${pct}%` : `${pct}%`;
    }
  }
}

export interface OfferMergeSlotHighlight {
  readonly slotIndex: number;
  readonly fromTier: RogueliteModuleTier;
  readonly toTier: RogueliteModuleTier;
  readonly role: 'primary' | 'cascade';
}

export interface RogueliteOfferPreviewResult {
  readonly offer: RogueliteShopOffer;
  readonly previewStats: RogueliteComputedStats;
  readonly mergeHighlights: ReadonlyMap<number, OfferMergeSlotHighlight>;
}

function sumEquippedModuleDeltas(
  modules: readonly RogueliteEquippedModule[],
): Record<keyof RogueliteStatDelta, number> {
  const totals: Record<keyof RogueliteStatDelta, number> = {
    maxHp: 0,
    hpRegenPerSec: 0,
    armor: 0,
    dodgePct: 0,
    flatDamage: 0,
    damagePct: 0,
    attackSpeedPct: 0,
    critChancePct: 0,
    critDamagePct: 0,
    lifestealPct: 0,
    moveSpeedPct: 0,
    attackRangePct: 0,
    pickupRadiusPct: 0,
    luck: 0,
    skillCooldownPct: 0,
    summonPowerPct: 0,
    shopDiscountPct: 0,
    enemyBulletSpeedPct: 0,
  };
  for (const mod of modules) {
    const spec = getRogueliteAutoModuleDef(mod.moduleId)?.tiers[mod.tier];
    if (!spec?.statDelta) continue;
    for (const meta of STAT_META) {
      const val = spec.statDelta[meta.key];
      if (typeof val === 'number' && Number.isFinite(val)) {
        totals[meta.key] += val;
      }
    }
  }
  return totals;
}

function traceOfferMergeHighlights(
  offer: RogueliteShopOffer,
  equippedModules: readonly RogueliteEquippedModule[],
): Map<number, OfferMergeSlotHighlight> {
  const highlights = new Map<number, OfferMergeSlotHighlight>();
  if (offer.purchased || offer.offerType !== 'module') return highlights;
  const tier: RogueliteModuleTier = offer.tier ?? 1;
  if (tier >= ROGUELITE_MAX_MODULE_TIER) return highlights;

  const slots = resolveEquippedModuleSlots(equippedModules);
  const matchSlot = slots.findIndex(
    (m) => m !== null && m.moduleId === offer.refId && m.tier === tier,
  );
  if (matchSlot === -1) return highlights;

  const working: Array<RogueliteEquippedModule | null> = slots.map((m) => (m ? { ...m } : null));
  const primaryInitialTier = working[matchSlot]!.tier;
  let survivorSlot = matchSlot;
  let currentTier = (primaryInitialTier + 1) as RogueliteModuleTier;
  working[survivorSlot] = { ...working[survivorSlot]!, tier: currentTier };
  highlights.set(survivorSlot, {
    slotIndex: survivorSlot,
    fromTier: primaryInitialTier,
    toTier: currentTier,
    role: 'primary',
  });

  // Trace any cascading 2-into-1 upgrades triggered after the initial merge
  while (currentTier < ROGUELITE_MAX_MODULE_TIER) {
    const partnerSlot = working.findIndex(
      (m, idx) =>
        m !== null && idx !== survivorSlot && m.moduleId === offer.refId && m.tier === currentTier,
    );
    if (partnerSlot === -1) break;
    const partnerInitialTier = slots[partnerSlot]?.tier ?? currentTier;
    const nextTier = (currentTier + 1) as RogueliteModuleTier;
    const nextSurvivor = Math.min(survivorSlot, partnerSlot);
    const consumed = Math.max(survivorSlot, partnerSlot);
    working[nextSurvivor] = { ...working[nextSurvivor]!, tier: nextTier, slotIndex: nextSurvivor };
    working[consumed] = null;

    const existingPrimary = highlights.get(matchSlot);
    if (existingPrimary) {
      highlights.set(matchSlot, { ...existingPrimary, toTier: nextTier });
    }
    highlights.set(partnerSlot, {
      slotIndex: partnerSlot,
      fromTier: partnerInitialTier,
      toTier: nextTier,
      role: 'cascade',
    });
    survivorSlot = nextSurvivor;
    currentTier = nextTier;
  }

  return highlights;
}

/**
 * Pure frontend purchase preview for a Roguelite shop offer:
 * - Zero engine mutation: reuses `computeRogueliteStats` and `buyShopOffer` to compute exact
 *   post-purchase clamped stats (respecting `ROGUELITE_STAT_CAPS`) and cascading 2-into-1 merge targets.
 */
export function simulateRogueliteOfferPreview(params: {
  readonly offer: RogueliteShopOffer;
  readonly currentStats: RogueliteComputedStats;
  readonly ownedItems: Readonly<Record<string, number>>;
  readonly equippedModules: readonly RogueliteEquippedModule[];
}): RogueliteOfferPreviewResult | null {
  const { offer, currentStats, ownedItems, equippedModules } = params;
  if (offer.purchased) return null;

  if (offer.offerType === 'item') {
    const itemDef = getRogueliteShopItemDef(offer.refId);
    if (!itemDef) return null;
    if ((ownedItems[itemDef.id] ?? 0) >= itemDef.maxStacks) return null;
    const previewStats = computeRogueliteStats({
      extraDeltas: [currentStats.rawDeltas as RogueliteStatDelta, itemDef.statDelta],
    });
    return {
      offer,
      previewStats,
      mergeHighlights: new Map(),
    };
  }

  const modDef = getRogueliteAutoModuleDef(offer.refId);
  if (!modDef) return null;
  const sim = buyShopOffer({
    offers: [offer],
    slotIndex: offer.slotIndex,
    gold: Math.max(offer.price, 0),
    ownedItems,
    equippedModules,
    autoMerge: true,
  });
  if (!sim.ok) return null;

  const beforeSums = sumEquippedModuleDeltas(equippedModules);
  const afterSums = sumEquippedModuleDeltas(sim.equippedModules);
  const netDelta: Record<string, number> = {};
  for (const meta of STAT_META) {
    const diff = afterSums[meta.key] - beforeSums[meta.key];
    if (Math.abs(diff) > 1e-9) {
      netDelta[meta.key] = diff;
    }
  }
  const previewStats = computeRogueliteStats({
    extraDeltas: [currentStats.rawDeltas as RogueliteStatDelta, netDelta as RogueliteStatDelta],
  });
  return {
    offer,
    previewStats,
    mergeHighlights: traceOfferMergeHighlights(offer, equippedModules),
  };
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
  if (moduleId === 'mod_frost_shaved_ice') {
    return (
      <RoomPortalIcon
        className={`${className} hue-rotate-[-20deg] brightness-110 drop-shadow-[0_0_3px_rgba(56,189,248,0.55)]`}
      />
    );
  }
  if (moduleId === 'mod_skewer_crossbow') {
    return (
      <FlameBladesIcon
        className={`${className} hue-rotate-[175deg] brightness-115 drop-shadow-[0_0_3px_rgba(56,189,248,0.6)]`}
      />
    );
  }
  if (moduleId === 'mod_chili_turret_goblin') {
    return <SpiceChiliIcon className={className} />;
  }
  if (moduleId === 'mod_soup_patrol_goblin') {
    return <RoomSanctuaryIcon className={className} />;
  }
  if (moduleId === 'mod_pepper_mortar_goblin') {
    return (
      <BossHornIcon
        className={`${className} hue-rotate-[210deg] saturate-125 drop-shadow-[0_0_3px_rgba(167,139,250,0.55)]`}
      />
    );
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
    case 'rl_item_double_edge_cleaver':
      return <FlameBladesIcon className={className} />;
    case 'rl_item_fermented_soy_glaze':
      return <RoomCurioIcon className={className} />;
    case 'rl_item_bamboo_blowpipe':
      return <RoomPortalIcon className={`${className} hue-rotate-[90deg] brightness-105`} />;
    case 'rl_item_telescopic_monocle':
      return <SynergyStarIcon className={`${className} hue-rotate-[165deg] brightness-110`} />;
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
    case 'rl_item_ginger_tea_thermos':
      return <RoomSanctuaryIcon className={className} />;
    case 'rl_item_bamboo_steamer_shield':
      return <HandShieldIcon className={className} />;
    case 'rl_item_heavy_cleaver_grip':
      return <CrossedBladesIcon className={className} />;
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
    case 'rl_item_spice_abacus':
      return <GreenGemIcon className={className} />;
    case 'rl_item_michelin_fork':
      return <SynergyStarIcon className={className} />;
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
    case 'rl_item_oil_skimmer_net':
      return <LinkChainIcon className={className} />;
    case 'rl_item_turbo_bellows':
      return <LightningBoltIcon className={className} />;
    // Mythic Relics
    case 'rl_item_starfire_crown_wok':
      return (
        <CrownEliteIcon className={`${className} drop-shadow-[0_0_5px_rgba(217,70,239,0.65)]`} />
      );
    case 'rl_item_phoenix_broth_cauldron':
      return (
        <RoomSanctuaryIcon className={`${className} drop-shadow-[0_0_5px_rgba(251,191,36,0.7)]`} />
      );
    case 'rl_item_grand_brigade_bell':
      return <BossHornIcon className={`${className} drop-shadow-[0_0_5px_rgba(251,191,36,0.7)]`} />;
    case 'rl_item_chronos_spice_hourglass':
      return (
        <TempoHourglassIcon
          className={`${className} drop-shadow-[0_0_5px_rgba(56,189,248,0.75)]`}
        />
      );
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

/** Hand-drawn / sprite icon for each of the 18 roguelite stat rows (zero system emojis). */
export function RogueliteStatKeyIcon({
  statKey,
  className = 'h-3.5 w-3.5',
}: {
  readonly statKey: keyof RogueliteStatDelta;
  readonly className?: string;
}) {
  switch (statKey) {
    case 'maxHp':
      return (
        <img
          src={CORE_SPRITES.heart}
          alt=""
          draggable={false}
          className={`${className} object-contain`}
        />
      );
    case 'hpRegenPerSec':
      return <RoomSanctuaryIcon className={className} />;
    case 'armor':
      return <HandShieldIcon className={className} />;
    case 'dodgePct':
      return <CasualLeafIcon className={className} />;
    case 'flatDamage':
      return <CrossedBladesIcon className={className} />;
    case 'damagePct':
      return <HearthFlameIcon className={className} />;
    case 'attackSpeedPct':
      return <LightningBoltIcon className={className} />;
    case 'critChancePct':
      return <FlameBladesIcon className={className} />;
    case 'critDamagePct':
      return <SynergyStarIcon className={className} />;
    case 'lifestealPct':
      return <SpiceChiliIcon className={className} />;
    case 'moveSpeedPct':
      return <CasualLeafIcon className={`${className} hue-rotate-[145deg] brightness-110`} />;
    case 'attackRangePct':
      return <RoomPortalIcon className={className} />;
    case 'pickupRadiusPct':
      return <HarvestBasketIcon className={className} />;
    case 'skillCooldownPct':
      return <TempoHourglassIcon className={className} />;
    case 'summonPowerPct':
      return <BossHornIcon className={className} />;
    case 'luck':
      return <TrophyCupIcon className={className} />;
    case 'shopDiscountPct':
      return <UmamiCoinIcon className={className} />;
    case 'enemyBulletSpeedPct':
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
    case 'ranged_multishot':
      return <LightningBoltIcon className={`${className} hue-rotate-[155deg] brightness-110`} />;
    case 'ranged_pierce_burn':
      return <FlameBladesIcon className={`${className} hue-rotate-[175deg] brightness-115`} />;
    case 'ranged_ricochet':
      return <RoomPortalIcon className={`${className} hue-rotate-[-15deg] brightness-110`} />;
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
