import { useRef } from 'react';
import { type TranslationKey, t } from '@/data';
import {
  getRogueliteAutoModuleDef,
  getRogueliteShopItemDef,
  getRogueliteWaveConfig,
  ROGUELITE_MAX_MODULE_SLOTS,
  ROGUELITE_MAX_MODULE_TIER,
  ROGUELITE_RARITY_META,
  type RogueliteModuleTier,
} from '@/data/roguelite';
import type { ReadonlyGameSnapshot } from '@/game/core';
import { computeModuleSellRefund } from '@/game/roguelite/rogueliteShopLogic';
import { ROGUELITE_BASE_STATS } from '@/game/roguelite/rogueliteStats';
import {
  CrossedBladesIcon,
  HearthFlameIcon,
  PadlockIcon,
  SynergyStarIcon,
} from '@/ui/components/HandDrawnIcons';
import { useDialogA11y } from '@/ui/useDialogA11y';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';
import {
  formatStatDeltaEntries,
  ROGUELITE_RARITY_STYLES,
  RogueliteModuleIcon,
  RogueliteShopItemIcon,
  UmamiCoinIcon,
} from './rogueliteUiHelpers';

export interface RogueliteShopModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly compact?: boolean;
  readonly onBuyOffer: (slotIndex: number) => void;
  readonly onReroll: () => void;
  readonly onToggleLock: (slotIndex: number) => void;
  readonly onMergeModules: (indexA: number, indexB: number) => void;
  readonly onSellModule: (moduleIndex: number) => void;
  readonly onStartNextWave: () => void;
}

interface StatDisplayRow {
  readonly key: string;
  readonly labelKey: TranslationKey;
  readonly valueText: string;
  readonly tone: 'positive' | 'negative' | 'neutral';
}

/**
 * Brotato-inspired Hearth Special Shop modal:
 * - Left/Main: 4-slot shop shelf (buy, per-slot lock/unlock, incremental reroll) +
 *   Off-hand auto module management bar (inspect, 1-click 2-into-1 merge, sell for gold).
 * - Right: Real-time aggregated stats sidebar with green/red positive/negative highlights.
 * - Footer: Prominent "Start Next Wave (X-Y)" CTA.
 */
export function RogueliteShopModal({
  open,
  snapshot,
  compact = false,
  onBuyOffer,
  onReroll,
  onToggleLock,
  onMergeModules,
  onSellModule,
  onStartNextWave,
}: RogueliteShopModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useDialogA11y({ open, containerRef, closeOnEscape: false });
  useGamepadNavigation({
    enabled: open,
    containerRef,
    autoFocusSelector: '[data-testid="roguelite-shop-buy-0"]',
    onSecondary: onReroll,
    onStart: onStartNextWave,
  });

  if (!open) return null;

  const locale = snapshot.locale;
  const rl = snapshot.rogueliteCold;
  const gold = snapshot.rogueliteHot.gold;
  const bountyPool = snapshot.rogueliteHot.leftoverBountyPool;
  const stats = rl.computedStats;
  const canReroll = gold >= rl.rerollCost;
  const isFinalWave = rl.currentWave >= rl.totalWaves;
  const nextWave = !isFinalWave ? getRogueliteWaveConfig(rl.currentWave + 1) : null;

  const totalOwnedItems = Object.values(rl.ownedItems).reduce((sum, n) => sum + n, 0);

  const toneFromDiff = (
    diff: number,
    lowerIsBetter = false,
  ): 'positive' | 'negative' | 'neutral' => {
    if (Math.abs(diff) < 0.0005) return 'neutral';
    const good = lowerIsBetter ? diff < 0 : diff > 0;
    return good ? 'positive' : 'negative';
  };

  const statRows: StatDisplayRow[] = [
    {
      key: 'maxHp',
      labelKey: 'rl_stat_max_hp',
      valueText: `${Math.round(stats.maxHp)}`,
      tone: toneFromDiff(stats.maxHp - ROGUELITE_BASE_STATS.maxHp),
    },
    {
      key: 'hpRegen',
      labelKey: 'rl_stat_hp_regen',
      valueText: `${stats.hpRegenPerSec.toFixed(1)}/s`,
      tone: toneFromDiff(stats.hpRegenPerSec - ROGUELITE_BASE_STATS.hpRegenPerSec),
    },
    {
      key: 'armor',
      labelKey: 'rl_stat_armor',
      valueText: `${Math.round(stats.armor)} (${Math.round(stats.armorDamageReduction * 100)}%)`,
      tone: toneFromDiff(stats.armor - ROGUELITE_BASE_STATS.armor),
    },
    {
      key: 'dodge',
      labelKey: 'rl_stat_dodge',
      valueText: `${Math.round(stats.dodgePct * 100)}%`,
      tone: toneFromDiff(stats.dodgePct - ROGUELITE_BASE_STATS.dodgePct),
    },
    {
      key: 'damage',
      labelKey: 'rl_stat_damage',
      valueText: `${Math.round(stats.damageMult * 100)}%`,
      tone: toneFromDiff(stats.damageMult - 1),
    },
    {
      key: 'attackSpeed',
      labelKey: 'rl_stat_attack_speed',
      valueText: `${Math.round(stats.attackSpeedMult * 100)}%`,
      tone: toneFromDiff(stats.attackSpeedMult - 1),
    },
    {
      key: 'critChance',
      labelKey: 'rl_stat_crit_chance',
      valueText: `${Math.round(stats.critChancePct * 100)}%`,
      tone: toneFromDiff(stats.critChancePct - ROGUELITE_BASE_STATS.critChancePct),
    },
    {
      key: 'critDamage',
      labelKey: 'rl_stat_crit_damage',
      valueText: `${Math.round(stats.critDamageMult * 100)}%`,
      tone: toneFromDiff(stats.critDamageMult - ROGUELITE_BASE_STATS.critDamageMult),
    },
    {
      key: 'lifesteal',
      labelKey: 'rl_stat_lifesteal',
      valueText: `${Math.round(stats.lifestealPct * 100)}%`,
      tone: toneFromDiff(stats.lifestealPct - ROGUELITE_BASE_STATS.lifestealPct),
    },
    {
      key: 'moveSpeed',
      labelKey: 'rl_stat_move_speed',
      valueText: `${Math.round(stats.moveSpeedMult * 100)}%`,
      tone: toneFromDiff(stats.moveSpeedMult - 1),
    },
    {
      key: 'attackRange',
      labelKey: 'rl_stat_attack_range',
      valueText: `${Math.round(stats.attackRangeMult * 100)}%`,
      tone: toneFromDiff(stats.attackRangeMult - 1),
    },
    {
      key: 'pickupRadius',
      labelKey: 'rl_stat_pickup_radius',
      valueText: `${Math.round(stats.pickupRadiusMult * 100)}%`,
      tone: toneFromDiff(stats.pickupRadiusMult - 1),
    },
    {
      key: 'skillCd',
      labelKey: 'rl_stat_skill_cd',
      valueText: `${Math.round(stats.skillCooldownPct * 100)}%`,
      tone: toneFromDiff(stats.skillCooldownPct - ROGUELITE_BASE_STATS.skillCooldownPct),
    },
    {
      key: 'summonPower',
      labelKey: 'rl_stat_summon_power',
      valueText: `${Math.round(stats.summonPowerMult * 100)}%`,
      tone: toneFromDiff(stats.summonPowerMult - ROGUELITE_BASE_STATS.summonPowerMult),
    },
    {
      key: 'luck',
      labelKey: 'rl_stat_luck',
      valueText: `${Math.round(stats.luck)}`,
      tone: toneFromDiff(stats.luck - ROGUELITE_BASE_STATS.luck),
    },
    {
      key: 'shopDiscount',
      labelKey: 'rl_stat_shop_discount',
      valueText: `${Math.round(stats.shopDiscountPct * 100)}%`,
      tone: toneFromDiff(stats.shopDiscountPct - ROGUELITE_BASE_STATS.shopDiscountPct),
    },
    {
      key: 'enemyBulletSpeed',
      labelKey: 'rl_stat_enemy_bullet_speed',
      valueText: `${Math.round(stats.enemyBulletSpeedMult * 100)}%`,
      tone: toneFromDiff(
        stats.enemyBulletSpeedMult - ROGUELITE_BASE_STATS.enemyBulletSpeedMult,
        true,
      ),
    },
  ];

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="roguelite-shop-title"
      tabIndex={-1}
      data-testid="roguelite-shop-modal"
      className={`pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#0f0704]/86 backdrop-blur-sm ${
        compact ? 'p-1' : 'p-1.5 sm:p-3.5'
      }`}
    >
      <div
        className={`ck-parchment flex w-full max-w-6xl flex-col overflow-hidden border-[3px] border-[#b45309] shadow-[0_24px_70px_rgba(0,0,0,0.88)] ${
          compact ? 'h-[97dvh] rounded-2xl' : 'h-[96dvh] rounded-2xl sm:h-[92dvh] sm:rounded-3xl'
        }`}
      >
        {/* Top Wood Header: Wave Cleared + Gold + Reroll */}
        <div
          className={`ck-wood-header flex shrink-0 items-center justify-between ${
            compact
              ? 'flex-nowrap gap-1.5 px-3 py-1.5'
              : 'flex-wrap gap-2 px-3 py-2 sm:px-5 sm:py-2.5 [@media(max-height:480px)]:py-1.5'
          }`}
        >
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <HearthFlameIcon className={compact ? 'h-4 w-4 shrink-0' : 'h-5 w-5 shrink-0'} />
            <h2
              id="roguelite-shop-title"
              className={`truncate font-black text-amber-100 ${
                compact ? 'text-sm' : 'text-sm sm:text-lg'
              }`}
            >
              {t(locale, 'rl_shop_title')}
            </h2>
            <span
              className={`shrink-0 rounded-full border border-amber-400/60 bg-[#241209]/90 font-mono font-black text-amber-200 ${
                compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[10.5px]'
              }`}
            >
              {t(locale, 'rl_shop_wave_cleared', { stage: rl.stageIndex, floor: rl.floorIndex })}
            </span>
          </div>

          <div className={`flex shrink-0 items-center ${compact ? 'gap-1.5' : 'gap-2'}`}>
            {bountyPool > 0 && (
              <span
                title={t(locale, 'rl_hud_bounty_pool_title')}
                className={`hidden items-center gap-1 rounded-xl border border-orange-400/60 bg-orange-950/85 font-mono font-black text-orange-200 sm:inline-flex ${
                  compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-1 text-[11px]'
                }`}
              >
                <HearthFlameIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{t(locale, 'rl_hud_bounty_pool', { pool: bountyPool })}</span>
              </span>
            )}

            <div
              data-testid="roguelite-shop-gold"
              className={`inline-flex items-center rounded-xl border-2 border-amber-400/80 bg-[#2a170c] font-mono font-black text-amber-200 tabular-nums ${
                compact ? 'gap-1 px-2.5 py-0.5 text-xs' : 'gap-1.5 px-3 py-1 text-sm'
              }`}
            >
              <UmamiCoinIcon className={compact ? 'h-3.5 w-3.5' : 'h-4.5 w-4.5'} />
              <span>{gold}</span>
            </div>

            <button
              type="button"
              data-testid="roguelite-shop-reroll-btn"
              disabled={!canReroll}
              onClick={onReroll}
              className={`inline-flex items-center gap-1 rounded-xl font-black transition ${
                compact ? 'px-2.5 py-1 text-[11px]' : 'gap-1.5 px-3 py-1.5 text-xs'
              } ${
                canReroll
                  ? 'ck-gold-btn'
                  : 'cursor-not-allowed border-2 border-[#5c4028] bg-[#4a3220]/70 text-amber-100/50'
              }`}
            >
              <span>
                {rl.rerollCost === 0
                  ? t(locale, 'rl_shop_reroll_free')
                  : t(locale, 'rl_shop_reroll_btn')}
              </span>
              {rl.rerollCost > 0 && (
                <span className="inline-flex items-center gap-0.5 font-mono tabular-nums">
                  <UmamiCoinIcon className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
                  <span>{rl.rerollCost}</span>
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Main Split Body: Shelf + Modules (Left) | Live Stats Sidebar (Right) */}
        <div
          className={`flex min-h-0 flex-1 overflow-hidden ${
            compact ? 'flex-row' : 'flex-col sm:flex-row'
          }`}
        >
          {/* Left Primary Area */}
          <div
            data-gp-scroll="true"
            data-testid="roguelite-shop-main-pane"
            className={`flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain ${
              compact ? 'gap-2 p-2' : 'gap-2.5 p-2.5 sm:gap-3.5 sm:p-4'
            }`}
          >
            {/* 4-Slot Shop Shelf */}
            <div
              data-testid="roguelite-shop-shelf"
              className={`grid grid-cols-2 min-[800px]:grid-cols-4 ${
                compact ? 'gap-1.5' : 'gap-2 sm:gap-2.5'
              }`}
            >
              {rl.shopOffers.map((offer) => {
                const style = ROGUELITE_RARITY_STYLES[offer.rarity];
                const rarityLabel = t(locale, ROGUELITE_RARITY_META[offer.rarity].labelKey);
                const isItem = offer.offerType === 'item';
                const itemDef = isItem ? getRogueliteShopItemDef(offer.refId) : undefined;
                const modDef = !isItem ? getRogueliteAutoModuleDef(offer.refId) : undefined;
                const modTier: RogueliteModuleTier = offer.tier ?? 1;
                const modSpec = modDef?.tiers[modTier];

                const name = itemDef
                  ? t(locale, itemDef.nameKey)
                  : modDef
                    ? t(locale, modDef.nameKey)
                    : offer.refId;
                const desc = itemDef
                  ? t(locale, itemDef.descKey)
                  : modDef
                    ? t(locale, modDef.descKey)
                    : '';
                const statDelta = itemDef ? itemDef.statDelta : modSpec?.statDelta;
                const deltaEntries = formatStatDeltaEntries(statDelta, locale);

                const ownedStacks = itemDef ? (rl.ownedItems[itemDef.id] ?? 0) : 0;
                const canAutoMerge =
                  !isItem &&
                  modDef !== undefined &&
                  modTier < ROGUELITE_MAX_MODULE_TIER &&
                  rl.equippedModules.some((m) => m.moduleId === modDef.id && m.tier === modTier);
                const slotsFullBlocked =
                  !isItem &&
                  rl.equippedModules.length >= ROGUELITE_MAX_MODULE_SLOTS &&
                  !canAutoMerge;
                const maxStacksBlocked =
                  isItem && itemDef !== undefined && ownedStacks >= itemDef.maxStacks;
                const canBuy =
                  !offer.purchased && gold >= offer.price && !slotsFullBlocked && !maxStacksBlocked;

                return (
                  <div
                    key={offer.slotIndex}
                    data-testid={`roguelite-shop-offer-${offer.slotIndex}`}
                    data-offer-type={offer.offerType}
                    data-ref-id={offer.refId}
                    data-tier={offer.tier ?? ''}
                    data-locked={offer.locked ? 'true' : 'false'}
                    data-purchased={offer.purchased ? 'true' : 'false'}
                    className={`flex flex-col justify-between border-2 transition ${
                      compact ? 'rounded-xl p-1.5' : 'rounded-2xl p-2.5 sm:p-3'
                    } ${
                      offer.purchased
                        ? 'border-[#b0895c]/50 bg-[#e9d9b8]/65 opacity-60'
                        : `${style.cardBorder} ${style.cardBg} ${style.glowClass} ${
                            offer.locked ? 'ring-2 ring-amber-400' : ''
                          }`
                    }`}
                  >
                    <div>
                      {/* Top Rarity & Type Row */}
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`inline-flex shrink-0 items-center gap-0.5 rounded-full border font-black ${
                            compact ? 'px-1.5 py-px text-[9px]' : 'px-1.5 py-0.5 text-[9.5px]'
                          } ${style.badgeClass}`}
                        >
                          {offer.rarity === 'epic' && <SynergyStarIcon className="h-2.5 w-2.5" />}
                          <span>{rarityLabel}</span>
                        </span>
                        <span
                          className={`min-w-0 truncate rounded-md bg-[#3b2314]/10 font-black text-[#5c361a] ${
                            compact ? 'px-1 py-px text-[9px]' : 'px-1.5 py-0.5 text-[9.5px]'
                          }`}
                        >
                          {isItem
                            ? t(locale, 'rl_shop_type_item')
                            : `${t(locale, 'rl_shop_type_module')} ${t(locale, 'rl_shop_module_tier', { tier: modTier })}`}
                        </span>
                      </div>

                      {/* Icon + Title */}
                      <div className={`flex items-center ${compact ? 'mt-1 gap-1' : 'mt-2 gap-2'}`}>
                        <div
                          className={`flex shrink-0 items-center justify-center border border-[#b0895c]/70 bg-white/85 ${
                            compact ? 'h-7 w-7 rounded-lg p-0.5' : 'h-10 w-10 rounded-xl p-1'
                          }`}
                        >
                          {itemDef ? (
                            <RogueliteShopItemIcon
                              category={itemDef.category}
                              className={compact ? 'h-5 w-5' : 'h-6.5 w-6.5'}
                            />
                          ) : modDef ? (
                            <RogueliteModuleIcon
                              moduleId={modDef.id}
                              className={compact ? 'h-5.5 w-5.5' : 'h-7 w-7'}
                            />
                          ) : null}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div
                            className={`line-clamp-2 leading-tight font-black text-[#3b200c] ${
                              compact ? 'text-[11px]' : 'text-xs sm:text-sm'
                            }`}
                          >
                            {name}
                          </div>
                          {itemDef && (
                            <div
                              className={`mt-0.5 truncate font-mono font-bold text-[#7c5130] ${
                                compact ? 'text-[8.5px]' : 'text-[9.5px]'
                              }`}
                            >
                              {t(locale, 'rl_shop_stacks', {
                                owned: ownedStacks,
                                max: itemDef.maxStacks,
                              })}
                            </div>
                          )}
                          {modSpec && (
                            <div
                              className={`mt-0.5 truncate font-mono font-bold text-[#7c5130] ${
                                compact ? 'text-[8.5px] tracking-tight' : 'text-[9.5px]'
                              }`}
                            >
                              {t(locale, 'rl_shop_module_stats', {
                                dmg: modSpec.damageMult.toFixed(2),
                                cd: modSpec.cooldownSec.toFixed(1),
                              })}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Description */}
                      <p
                        className={`line-clamp-2 leading-snug font-semibold text-[#5c361a] ${
                          compact ? 'mt-1 text-[9.5px]' : 'mt-1.5 text-[10.5px]'
                        }`}
                      >
                        {desc}
                      </p>

                      {/* Stat Delta Pills */}
                      {deltaEntries.length > 0 && (
                        <div
                          className={`flex flex-wrap ${compact ? 'mt-1 gap-0.5' : 'mt-1.5 gap-1'}`}
                        >
                          {deltaEntries.map((entry) => (
                            <span
                              key={entry.key}
                              className={`rounded-md border font-mono font-black ${
                                compact ? 'px-1 py-px text-[8.5px]' : 'px-1.5 py-px text-[9.5px]'
                              } ${
                                entry.isBeneficial
                                  ? 'border-emerald-600/45 bg-emerald-50 text-emerald-800'
                                  : 'border-rose-500/45 bg-rose-50 text-rose-800'
                              }`}
                            >
                              {entry.label} {entry.valueText}
                            </span>
                          ))}
                        </div>
                      )}

                      {canAutoMerge && !offer.purchased && (
                        <div
                          className={`inline-flex items-center gap-1 rounded-full border border-amber-500 bg-amber-100 font-black text-amber-900 ${
                            compact
                              ? 'mt-1 px-1.5 py-px text-[8.5px]'
                              : 'mt-1.5 px-2 py-0.5 text-[9.5px]'
                          }`}
                        >
                          <SynergyStarIcon className="h-2.5 w-2.5 shrink-0" />
                          <span className="truncate">{t(locale, 'rl_shop_auto_merge_hint')}</span>
                        </div>
                      )}
                    </div>

                    {/* Buy + Lock Row */}
                    <div
                      className={`flex items-center ${compact ? 'mt-1.5 gap-1' : 'mt-2.5 gap-1.5'}`}
                    >
                      <button
                        type="button"
                        data-testid={`roguelite-shop-buy-${offer.slotIndex}`}
                        disabled={!canBuy}
                        onClick={() => onBuyOffer(offer.slotIndex)}
                        className={`flex flex-1 items-center justify-center gap-1 font-black transition ${
                          compact ? 'rounded-lg py-1 text-[11px]' : 'rounded-xl py-1.5 text-xs'
                        } ${
                          offer.purchased
                            ? 'cursor-default border border-[#a6835c]/60 bg-[#e6d5b8] text-[#7c5130]'
                            : canBuy
                              ? 'ck-gold-btn'
                              : 'cursor-not-allowed border border-[#a6835c]/70 bg-[#e5d6ba] text-[#8c6b4a]'
                        }`}
                      >
                        {offer.purchased ? (
                          <span>{t(locale, 'rl_shop_sold_badge')}</span>
                        ) : slotsFullBlocked ? (
                          <span>{t(locale, 'rl_shop_slots_full')}</span>
                        ) : (
                          <>
                            <span>{t(locale, 'rl_shop_buy_btn')}</span>
                            <UmamiCoinIcon className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
                            <span className="font-mono tabular-nums">{offer.price}</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        data-testid={`roguelite-shop-lock-${offer.slotIndex}`}
                        disabled={offer.purchased}
                        aria-pressed={offer.locked}
                        title={
                          offer.locked
                            ? t(locale, 'rl_shop_unlock_btn')
                            : t(locale, 'rl_shop_lock_btn')
                        }
                        onClick={() => onToggleLock(offer.slotIndex)}
                        className={`flex shrink-0 items-center justify-center border-2 transition ${
                          compact ? 'h-7 w-7 rounded-lg' : 'h-8 w-8 rounded-xl'
                        } ${
                          offer.purchased
                            ? 'cursor-not-allowed border-[#b0895c]/40 bg-[#e6d5b8]/60 opacity-40'
                            : offer.locked
                              ? 'border-amber-500 bg-amber-300 text-[#3b200c] shadow-sm'
                              : 'border-[#8b6b46] bg-[#f3e4c3] text-[#5c361a] hover:bg-amber-100'
                        }`}
                      >
                        <PadlockIcon className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Off-hand Module Management Bar */}
            <div
              data-testid="roguelite-shop-modules"
              className={`border-2 border-[#b0895c] bg-[#f3e4c3]/85 ${
                compact ? 'rounded-xl p-2' : 'rounded-2xl p-2.5 sm:p-3'
              }`}
            >
              <div
                className={`flex items-center justify-between gap-2 ${compact ? 'mb-1.5' : 'mb-2'}`}
              >
                <h3
                  className={`font-black text-[#4a2b13] ${
                    compact ? 'text-[11px]' : 'text-xs sm:text-sm'
                  }`}
                >
                  {t(locale, 'rl_shop_modules_title', {
                    count: rl.equippedModules.length,
                    max: ROGUELITE_MAX_MODULE_SLOTS,
                  })}
                </h3>
              </div>

              <div className={`grid grid-cols-2 sm:grid-cols-3 ${compact ? 'gap-1.5' : 'gap-2'}`}>
                {Array.from({ length: ROGUELITE_MAX_MODULE_SLOTS }).map((_, idx) => {
                  const mod = rl.equippedModules[idx];
                  if (!mod) {
                    return (
                      <div
                        key={`empty-mod-${idx}`}
                        data-testid={`roguelite-shop-module-slot-${idx}`}
                        className={`flex items-center justify-center border-2 border-dashed border-[#b0895c]/60 bg-[#fff9ec]/45 font-bold text-[#8c6b4a] ${
                          compact
                            ? 'min-h-[52px] rounded-lg text-[11px]'
                            : 'min-h-[74px] rounded-xl text-xs'
                        }`}
                      >
                        {t(locale, 'rl_shop_module_empty')}
                      </div>
                    );
                  }

                  const def = getRogueliteAutoModuleDef(mod.moduleId);
                  const spec = def?.tiers[mod.tier];
                  const rarity = spec?.rarity ?? 'common';
                  const style = ROGUELITE_RARITY_STYLES[rarity];
                  const refund = computeModuleSellRefund(mod.moduleId, mod.tier, rl.currentWave);
                  const mergePartnerIdx =
                    mod.tier < ROGUELITE_MAX_MODULE_TIER
                      ? rl.equippedModules.findIndex(
                          (other, oIdx) =>
                            oIdx !== idx &&
                            other.moduleId === mod.moduleId &&
                            other.tier === mod.tier,
                        )
                      : -1;

                  return (
                    <div
                      key={mod.instanceId}
                      data-testid={`roguelite-shop-module-slot-${idx}`}
                      className={`flex flex-col justify-between border-2 ${
                        compact ? 'gap-1 rounded-lg p-1.5' : 'gap-1.5 rounded-xl p-2'
                      } ${style.cardBorder} ${style.cardBg}`}
                    >
                      <div className={`flex items-center ${compact ? 'gap-1.5' : 'gap-2'}`}>
                        <div
                          className={`flex shrink-0 items-center justify-center border border-[#b0895c]/70 bg-white/85 ${
                            compact ? 'h-7 w-7 rounded-md p-0.5' : 'h-8 w-8 rounded-lg p-1'
                          }`}
                        >
                          <RogueliteModuleIcon
                            moduleId={mod.moduleId}
                            className={compact ? 'h-5 w-5' : 'h-6 w-6'}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1">
                            <span
                              className={`truncate font-black text-[#3b200c] ${
                                compact ? 'text-[11px]' : 'text-xs'
                              }`}
                            >
                              {def ? t(locale, def.nameKey) : mod.moduleId}
                            </span>
                            <span
                              className={`shrink-0 rounded px-1 py-px font-mono text-[9px] font-black ${style.badgeClass}`}
                            >
                              {t(locale, 'rl_shop_module_tier', { tier: mod.tier })}
                            </span>
                          </div>
                          {spec && (
                            <div
                              className={`truncate font-mono font-bold text-[#7c5130] ${
                                compact ? 'text-[9px]' : 'text-[9.5px]'
                              }`}
                            >
                              {t(locale, 'rl_shop_module_stats', {
                                dmg: spec.damageMult.toFixed(2),
                                cd: spec.cooldownSec.toFixed(1),
                              })}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        {mergePartnerIdx >= 0 && (
                          <button
                            type="button"
                            data-testid={`roguelite-module-merge-${idx}`}
                            onClick={() => onMergeModules(idx, mergePartnerIdx)}
                            className={`ck-gold-btn flex-1 rounded-lg font-black ${
                              compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-1 text-[10.5px]'
                            }`}
                          >
                            {t(locale, 'rl_shop_module_merge_btn')}
                          </button>
                        )}
                        <button
                          type="button"
                          data-testid={`roguelite-module-sell-${idx}`}
                          onClick={() => onSellModule(idx)}
                          className={`ck-wood-btn flex-1 rounded-lg font-mono font-bold text-amber-100 ${
                            compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-1 text-[10.5px]'
                          }`}
                        >
                          {t(locale, 'rl_shop_module_sell_btn', { gold: refund })}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Live Stats Sidebar (always right-docked on mobile landscape & >=640px) */}
          <aside
            data-testid="roguelite-shop-stats-panel"
            className={`flex shrink-0 flex-col overflow-hidden border-[#b0895c] bg-[#f7ebd1]/95 ${
              compact
                ? 'w-[156px] border-l-2 min-[800px]:w-[162px] min-[900px]:w-[180px]'
                : 'max-h-[26dvh] border-t-2 sm:max-h-none sm:w-48 sm:border-t-0 sm:border-l-2 md:w-56 lg:w-64 xl:w-72'
            }`}
          >
            <div
              className={`shrink-0 border-b border-[#d6b98c]/80 bg-[#f1e1bc]/90 ${
                compact ? 'px-2.5 py-1.5' : 'px-2.5 py-1.5 sm:px-3 sm:py-2'
              }`}
            >
              <h3
                className={`font-black text-[#4a2b13] ${
                  compact ? 'text-[11px]' : 'text-xs sm:text-sm'
                }`}
              >
                {t(locale, 'rl_shop_stats_title')}
              </h3>
            </div>
            <div
              className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${
                compact ? 'px-2.5 py-1' : 'px-2.5 py-1.5 sm:px-3 sm:py-2'
              }`}
            >
              <div
                className={`grid gap-y-0.5 ${
                  compact ? 'grid-cols-1' : 'grid-cols-2 gap-x-3 sm:grid-cols-1'
                }`}
              >
                {statRows.map((row) => (
                  <div
                    key={row.key}
                    className={`flex items-center justify-between gap-1.5 border-b border-[#d6b98c]/55 last:border-b-0 ${
                      compact ? 'py-0.5 text-[10.5px] leading-tight' : 'py-0.5 text-[11px]'
                    }`}
                  >
                    <span className="truncate font-bold text-[#6b4226]">
                      {t(locale, row.labelKey)}
                    </span>
                    <span
                      className={`shrink-0 font-mono tabular-nums ${
                        row.tone === 'positive'
                          ? 'font-black text-emerald-700'
                          : row.tone === 'negative'
                            ? 'font-black text-rose-700'
                            : 'font-bold text-[#3b200c]'
                      }`}
                    >
                      {row.valueText}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>

        {/* Bottom Primary CTA Bar */}
        <div
          className={`flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-[#b0895c] bg-[#efe0be] ${
            compact
              ? 'px-3 py-1.5'
              : 'px-3.5 py-2 sm:px-5 sm:py-2.5 [@media(max-height:480px)]:py-1.5'
          }`}
        >
          <div
            className={`flex items-center gap-2 font-bold text-[#5c361a] ${
              compact ? 'text-[11px]' : 'text-xs'
            }`}
          >
            <span>
              {t(locale, 'rl_shop_owned_items_label')}:{' '}
              <strong className="font-mono text-[#3b200c]">{totalOwnedItems}</strong>
            </span>
            {rl.weaponModIds.length > 0 && (
              <>
                <span className="opacity-45">·</span>
                <span>
                  {t(locale, 'rl_result_mods_label')}:{' '}
                  <strong className="font-mono text-[#9a3412]">{rl.weaponModIds.length}</strong>
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            data-testid="roguelite-shop-next-wave-btn"
            onClick={onStartNextWave}
            className={`ck-gold-btn inline-flex items-center gap-1.5 rounded-xl font-black shadow-md ${
              compact
                ? 'px-4 py-1 text-xs'
                : 'gap-2 px-6 py-2 text-sm sm:px-8 sm:py-2.5 sm:text-base [@media(max-height:480px)]:py-1.5'
            }`}
          >
            <CrossedBladesIcon
              className={compact ? 'h-3.5 w-3.5 shrink-0' : 'h-4.5 w-4.5 shrink-0'}
            />
            <span>
              {nextWave
                ? t(locale, 'rl_shop_next_wave_btn', {
                    stage: nextWave.stageIndex,
                    floor: nextWave.floorIndex,
                  })
                : t(locale, 'rl_shop_finish_run_btn')}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
