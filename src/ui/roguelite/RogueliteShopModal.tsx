import { type FocusEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type TranslationKey, t } from '@/data';
import {
  getRogueliteAutoModuleDef,
  getRogueliteShopItemDef,
  getRogueliteWaveConfig,
  getWeaponModDef,
  ROGUELITE_MAX_MODULE_SLOTS,
  ROGUELITE_MAX_MODULE_TIER,
  ROGUELITE_RARITY_META,
  ROGUELITE_RARITY_ORDER,
  ROGUELITE_SHOP_ITEMS,
  type RogueliteModuleTier,
  type RogueliteShopItemDef,
  type RogueliteStatDelta,
  type WeaponModDef,
} from '@/data/roguelite';
import { getGamepadGlyphs, type ReadonlyGameSnapshot } from '@/game/core';
import {
  computeModuleSellRefund,
  resolveEquippedModuleSlots,
} from '@/game/roguelite/rogueliteShopLogic';
import { ROGUELITE_BASE_STATS } from '@/game/roguelite/rogueliteStats';
import {
  CrossedBladesIcon,
  HearthFlameIcon,
  PadlockIcon,
  SynergyStarIcon,
} from '@/ui/components/HandDrawnIcons';
import { supportsFineHover } from '@/ui/components/TouchInspectPopover';
import { useDialogA11y } from '@/ui/useDialogA11y';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';
import {
  formatComputedStatForKey,
  formatStatDeltaChange,
  formatStatDeltaEntries,
  getDisplayStatValue,
  isRogueliteStatAtCap,
  ROGUELITE_RARITY_STYLES,
  RogueliteModuleIcon,
  RogueliteShopItemIcon,
  RogueliteStatKeyIcon,
  RogueliteWeaponModIcon,
  scaleStatDelta,
  simulateRogueliteOfferPreview,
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
  readonly statKey: keyof RogueliteStatDelta;
  readonly labelKey: TranslationKey;
  readonly valueText: string;
  readonly tone: 'positive' | 'negative' | 'neutral';
}

type InspectedEntry =
  | { readonly kind: 'item'; readonly itemId: string }
  | { readonly kind: 'weapon_mod'; readonly modId: string }
  | { readonly kind: 'module'; readonly slotIndex: number };

const RARITY_RANK_MAP: ReadonlyMap<string, number> = new Map(
  ROGUELITE_RARITY_ORDER.map((rarity, idx) => [rarity, idx]),
);

const SHOP_ITEM_CATALOG_ORDER: ReadonlyMap<string, number> = new Map(
  ROGUELITE_SHOP_ITEMS.map((item, idx) => [item.id, idx]),
);

/**
 * Brotato-inspired Hearth Special Shop modal:
 * - Left/Main: 4-slot shop shelf (buy, per-slot lock/unlock, incremental reroll) +
 *   lower loadout: stacked full-width Off-hand auto modules (3x2 landscape cards) above
 *   scrollable Owned items icon tray on desktop, or side-by-side in compact landscape
 *   (tap any module card or owned item icon to inspect detailed attributes and manage).
 * - Right: Real-time aggregated stats sidebar with green/red positive/negative highlights,
 *   plus bottom-right docked "Start Next Wave (X-Y)" CTA so the left area extends full height.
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
  const detailDialogRef = useRef<HTMLDivElement>(null);
  const lastInspectedTriggerRef = useRef<HTMLElement | null>(null);
  const wasInspectingModuleRef = useRef(false);
  const pendingMergeFocusRef = useRef(false);
  const [inspectedEntry, setInspectedEntry] = useState<InspectedEntry | null>(null);
  const [hoveredOfferSlot, setHoveredOfferSlot] = useState<number | null>(null);
  const [focusedOfferSlot, setFocusedOfferSlot] = useState<number | null>(null);
  const [pinnedOfferSlot, setPinnedOfferSlot] = useState<number | null>(null);

  const clearOfferPreview = useCallback(() => {
    setHoveredOfferSlot(null);
    setFocusedOfferSlot(null);
    setPinnedOfferSlot(null);
  }, []);

  const closeInspectedDetail = useCallback(() => {
    setInspectedEntry(null);
    const trigger = lastInspectedTriggerRef.current;
    lastInspectedTriggerRef.current = null;
    if (trigger?.isConnected) {
      trigger.focus({ preventScroll: true });
    }
  }, []);

  const isInspectingDetail = inspectedEntry !== null;
  const isInspectingModule = inspectedEntry?.kind === 'module';

  const handleToggleFocusedOfferLock = useCallback(() => {
    if (typeof document === 'undefined') return;
    const active = document.activeElement as HTMLElement | null;
    if (!active || !containerRef.current?.contains(active)) return;
    const offerCard = active.closest<HTMLElement>('[data-offer-slot]');
    if (!offerCard) return;
    const slotAttr = offerCard.getAttribute('data-offer-slot');
    const slotIndex = slotAttr !== null ? Number.parseInt(slotAttr, 10) : Number.NaN;
    if (!Number.isFinite(slotIndex)) return;
    const targetOffer = snapshot.rogueliteCold.shopOffers.find((o) => o.slotIndex === slotIndex);
    if (!targetOffer || targetOffer.purchased) return;
    onToggleLock(slotIndex);
  }, [snapshot.rogueliteCold.shopOffers, onToggleLock]);

  useDialogA11y({ open, containerRef, closeOnEscape: false });
  useGamepadNavigation({
    enabled: open,
    containerRef: isInspectingDetail ? detailDialogRef : containerRef,
    autoFocusSelector: isInspectingDetail
      ? '[data-testid="roguelite-owned-item-detail-close"]'
      : '[data-testid="roguelite-shop-buy-0"]',
    onConfirm: isInspectingDetail && !isInspectingModule ? closeInspectedDetail : undefined,
    onCancel: isInspectingDetail ? closeInspectedDetail : undefined,
    onSecondary: isInspectingDetail ? undefined : onReroll,
    onTertiary: isInspectingDetail ? undefined : handleToggleFocusedOfferLock,
    onStart: isInspectingDetail ? undefined : onStartNextWave,
  });

  useEffect(() => {
    if (!open) {
      setInspectedEntry(null);
      clearOfferPreview();
      lastInspectedTriggerRef.current = null;
      wasInspectingModuleRef.current = false;
      pendingMergeFocusRef.current = false;
      return;
    }
    if (!inspectedEntry) {
      wasInspectingModuleRef.current = false;
      pendingMergeFocusRef.current = false;
      return;
    }
    const isNowModule = inspectedEntry.kind === 'module';
    if (isNowModule && !wasInspectingModuleRef.current) {
      const closeBtn = detailDialogRef.current?.querySelector<HTMLElement>(
        '[data-testid="roguelite-owned-item-detail-close"]',
      );
      closeBtn?.focus({ preventScroll: true });
    }
    wasInspectingModuleRef.current = isNowModule;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        closeInspectedDetail();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, inspectedEntry, closeInspectedDetail, clearOfferPreview]);

  const rerollCountThisShop = snapshot.rogueliteCold.rerollCountThisShop;
  useEffect(() => {
    if (rerollCountThisShop >= 0) {
      setPinnedOfferSlot(null);
    }
  }, [rerollCountThisShop]);

  useEffect(() => {
    if (!open || inspectedEntry !== null || pinnedOfferSlot === null) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-offer-slot]')) return;
      setPinnedOfferSlot(null);
      setFocusedOfferSlot(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPinnedOfferSlot(null);
        setFocusedOfferSlot(null);
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, inspectedEntry, pinnedOfferSlot]);

  const equippedModulesRef = snapshot.rogueliteCold.equippedModules;

  useEffect(() => {
    if (!open || !pendingMergeFocusRef.current || inspectedEntry?.kind !== 'module') return;
    pendingMergeFocusRef.current = false;
    const dialog = detailDialogRef.current;
    if (!dialog) return;
    const nextFocusTarget =
      dialog.querySelector<HTMLElement>('[data-testid="roguelite-module-detail-merge"]') ??
      dialog.querySelector<HTMLElement>('[data-testid^="roguelite-module-sell-"]') ??
      dialog.querySelector<HTMLElement>('[data-testid="roguelite-owned-item-detail-close"]');
    nextFocusTarget?.focus({ preventScroll: true });
  }, [open, inspectedEntry, equippedModulesRef]);

  const ownedItemsRecord = snapshot.rogueliteCold.ownedItems;
  const ownedWeaponModIds = snapshot.rogueliteCold.weaponModIds;
  const shopOffersRef = snapshot.rogueliteCold.shopOffers;
  const computedStatsRef = snapshot.rogueliteCold.computedStats;

  const activePreviewOffer = useMemo(() => {
    const slot = hoveredOfferSlot ?? focusedOfferSlot ?? pinnedOfferSlot;
    if (slot === null) return null;
    const found = shopOffersRef.find((o) => o.slotIndex === slot);
    return found && !found.purchased ? found : null;
  }, [hoveredOfferSlot, focusedOfferSlot, pinnedOfferSlot, shopOffersRef]);

  const offerPreview = useMemo(() => {
    if (!activePreviewOffer) return null;
    return simulateRogueliteOfferPreview({
      offer: activePreviewOffer,
      currentStats: computedStatsRef,
      ownedItems: ownedItemsRecord,
      equippedModules: equippedModulesRef,
    });
  }, [activePreviewOffer, computedStatsRef, ownedItemsRecord, equippedModulesRef]);

  const ownedItemEntries = useMemo(() => {
    const list: Array<{ readonly def: RogueliteShopItemDef; readonly stacks: number }> = [];
    for (const [itemId, stacks] of Object.entries(ownedItemsRecord)) {
      if (stacks <= 0) continue;
      const def = getRogueliteShopItemDef(itemId);
      if (!def) continue;
      list.push({ def, stacks });
    }
    list.sort((a, b) => {
      const rDiff =
        (RARITY_RANK_MAP.get(b.def.rarity) ?? 0) - (RARITY_RANK_MAP.get(a.def.rarity) ?? 0);
      if (rDiff !== 0) return rDiff;
      return (
        (SHOP_ITEM_CATALOG_ORDER.get(a.def.id) ?? 0) - (SHOP_ITEM_CATALOG_ORDER.get(b.def.id) ?? 0)
      );
    });
    return list;
  }, [ownedItemsRecord]);

  const ownedWeaponMods = useMemo(() => {
    const list: WeaponModDef[] = [];
    for (const modId of ownedWeaponModIds) {
      const def = getWeaponModDef(modId);
      if (def) list.push(def);
    }
    return list;
  }, [ownedWeaponModIds]);

  if (!open) return null;

  const locale = snapshot.locale;
  const rl = snapshot.rogueliteCold;
  const gold = snapshot.rogueliteHot.gold;
  const bountyPool = snapshot.rogueliteHot.leftoverBountyPool;
  const stats = rl.computedStats;
  const canReroll = gold >= rl.rerollCost;
  const isFinalWave = rl.currentWave >= rl.totalWaves;
  const nextWave = !isFinalWave ? getRogueliteWaveConfig(rl.currentWave + 1) : null;
  const showGamepadHints = snapshot.lastInputKind === 'gamepad' || snapshot.gamepadConnected;
  const gpGlyphs = getGamepadGlyphs(snapshot.gamepadLayout);

  const totalOwnedItems = Object.values(rl.ownedItems).reduce((sum, n) => sum + n, 0);
  const moduleSlots = resolveEquippedModuleSlots(rl.equippedModules);
  const occupiedModuleCount = moduleSlots.reduce((sum, mod) => sum + (mod ? 1 : 0), 0);
  const hasEmptyModuleSlot = occupiedModuleCount < ROGUELITE_MAX_MODULE_SLOTS;

  const toneFromDiff = (
    diff: number,
    lowerIsBetter = false,
  ): 'positive' | 'negative' | 'neutral' => {
    if (Math.abs(diff) < 0.0005) return 'neutral';
    const good = lowerIsBetter ? diff < 0 : diff > 0;
    return good ? 'positive' : 'negative';
  };

  const displayHpRegen = getDisplayStatValue(stats, 'hpRegenPerSec');
  const displayDodge = getDisplayStatValue(stats, 'dodgePct');
  const displayFlatDamage = getDisplayStatValue(stats, 'flatDamage');
  const displayCritChance = getDisplayStatValue(stats, 'critChancePct');
  const displayLifesteal = getDisplayStatValue(stats, 'lifestealPct');

  const statRows: StatDisplayRow[] = [
    {
      key: 'maxHp',
      statKey: 'maxHp',
      labelKey: 'rl_stat_max_hp',
      valueText: formatComputedStatForKey(stats, 'maxHp'),
      tone: toneFromDiff(stats.maxHp - ROGUELITE_BASE_STATS.maxHp),
    },
    {
      key: 'hpRegen',
      statKey: 'hpRegenPerSec',
      labelKey: 'rl_stat_hp_regen',
      valueText: formatComputedStatForKey(stats, 'hpRegenPerSec'),
      tone: toneFromDiff(displayHpRegen - ROGUELITE_BASE_STATS.hpRegenPerSec),
    },
    {
      key: 'armor',
      statKey: 'armor',
      labelKey: 'rl_stat_armor',
      valueText: `${Math.round(stats.armor)} (${Math.round(stats.armorDamageReduction * 100)}%)`,
      tone: toneFromDiff(stats.armor - ROGUELITE_BASE_STATS.armor),
    },
    {
      key: 'dodge',
      statKey: 'dodgePct',
      labelKey: 'rl_stat_dodge',
      valueText: formatComputedStatForKey(stats, 'dodgePct'),
      tone: toneFromDiff(displayDodge - ROGUELITE_BASE_STATS.dodgePct),
    },
    {
      key: 'flatDamage',
      statKey: 'flatDamage',
      labelKey: 'rl_stat_flat_damage',
      valueText: formatComputedStatForKey(stats, 'flatDamage'),
      tone: toneFromDiff(displayFlatDamage - ROGUELITE_BASE_STATS.baseDamage),
    },
    {
      key: 'damage',
      statKey: 'damagePct',
      labelKey: 'rl_stat_damage',
      valueText: formatComputedStatForKey(stats, 'damagePct'),
      tone: toneFromDiff(stats.damageMult - 1),
    },
    {
      key: 'attackSpeed',
      statKey: 'attackSpeedPct',
      labelKey: 'rl_stat_attack_speed',
      valueText: formatComputedStatForKey(stats, 'attackSpeedPct'),
      tone: toneFromDiff(stats.attackSpeedMult - 1),
    },
    {
      key: 'critChance',
      statKey: 'critChancePct',
      labelKey: 'rl_stat_crit_chance',
      valueText: formatComputedStatForKey(stats, 'critChancePct'),
      tone: toneFromDiff(displayCritChance - ROGUELITE_BASE_STATS.critChancePct),
    },
    {
      key: 'critDamage',
      statKey: 'critDamagePct',
      labelKey: 'rl_stat_crit_damage',
      valueText: formatComputedStatForKey(stats, 'critDamagePct'),
      tone: toneFromDiff(stats.critDamageMult - ROGUELITE_BASE_STATS.critDamageMult),
    },
    {
      key: 'lifesteal',
      statKey: 'lifestealPct',
      labelKey: 'rl_stat_lifesteal',
      valueText: formatComputedStatForKey(stats, 'lifestealPct'),
      tone: toneFromDiff(displayLifesteal - ROGUELITE_BASE_STATS.lifestealPct),
    },
    {
      key: 'moveSpeed',
      statKey: 'moveSpeedPct',
      labelKey: 'rl_stat_move_speed',
      valueText: formatComputedStatForKey(stats, 'moveSpeedPct'),
      tone: toneFromDiff(stats.moveSpeedMult - 1),
    },
    {
      key: 'attackRange',
      statKey: 'attackRangePct',
      labelKey: 'rl_stat_attack_range',
      valueText: formatComputedStatForKey(stats, 'attackRangePct'),
      tone: toneFromDiff(stats.attackRangeMult - 1),
    },
    {
      key: 'pickupRadius',
      statKey: 'pickupRadiusPct',
      labelKey: 'rl_stat_pickup_radius',
      valueText: formatComputedStatForKey(stats, 'pickupRadiusPct'),
      tone: toneFromDiff(stats.pickupRadiusMult - 1),
    },
    {
      key: 'skillCd',
      statKey: 'skillCooldownPct',
      labelKey: 'rl_stat_skill_cd',
      valueText: formatComputedStatForKey(stats, 'skillCooldownPct'),
      tone: toneFromDiff(stats.skillCooldownPct - ROGUELITE_BASE_STATS.skillCooldownPct),
    },
    {
      key: 'summonPower',
      statKey: 'summonPowerPct',
      labelKey: 'rl_stat_summon_power',
      valueText: formatComputedStatForKey(stats, 'summonPowerPct'),
      tone: toneFromDiff(stats.summonPowerMult - ROGUELITE_BASE_STATS.summonPowerMult),
    },
    {
      key: 'luck',
      statKey: 'luck',
      labelKey: 'rl_stat_luck',
      valueText: formatComputedStatForKey(stats, 'luck'),
      tone: toneFromDiff(stats.luck - ROGUELITE_BASE_STATS.luck),
    },
    {
      key: 'shopDiscount',
      statKey: 'shopDiscountPct',
      labelKey: 'rl_stat_shop_discount',
      valueText: formatComputedStatForKey(stats, 'shopDiscountPct'),
      tone: toneFromDiff(stats.shopDiscountPct - ROGUELITE_BASE_STATS.shopDiscountPct),
    },
    {
      key: 'enemyBulletSpeed',
      statKey: 'enemyBulletSpeedPct',
      labelKey: 'rl_stat_enemy_bullet_speed',
      valueText: formatComputedStatForKey(stats, 'enemyBulletSpeedPct'),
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
      className={`ck-modal-backdrop-enter pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#0f0704]/86 backdrop-blur-sm ${
        compact ? 'p-1' : 'p-1.5 sm:p-3.5'
      }`}
    >
      <div
        className={`ck-parchment ck-modal-panel-enter relative flex w-full max-w-6xl flex-col overflow-hidden border-[3px] border-[#b45309] shadow-[0_24px_70px_rgba(0,0,0,0.88)] ${
          compact
            ? 'h-[97dvh] rounded-2xl'
            : 'h-[96dvh] rounded-2xl sm:h-[min(94dvh,720px)] sm:rounded-3xl'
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
              {showGamepadHints && (
                <kbd
                  data-testid="roguelite-shop-reroll-gp-glyph"
                  className="rounded border border-black/25 bg-black/20 px-1 py-px font-mono text-[10px] leading-none"
                >
                  {gpGlyphs.secondary}
                </kbd>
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
          {/* Left Primary Area (Fixed >=800px so only Owned Items scrolls; single-layer scroll) */}
          <div
            data-testid="roguelite-shop-main-pane"
            className={`flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain min-[800px]:overflow-hidden ${
              compact ? 'gap-1.5 p-1.5' : 'gap-2 p-2.5 sm:p-2.5'
            }`}
          >
            {/* 4-Slot Shop Shelf */}
            <div
              data-testid="roguelite-shop-shelf"
              className={`grid shrink-0 grid-cols-2 min-[800px]:grid-cols-4 ${
                compact ? 'gap-1.5' : 'gap-2'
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
                  moduleSlots.some(
                    (m) => m !== null && m.moduleId === modDef.id && m.tier === modTier,
                  );
                const slotsFullBlocked = !isItem && !hasEmptyModuleSlot && !canAutoMerge;
                const maxStacksBlocked =
                  isItem && itemDef !== undefined && ownedStacks >= itemDef.maxStacks;
                const canAfford = gold >= offer.price;
                const canBuy =
                  !offer.purchased && canAfford && !slotsFullBlocked && !maxStacksBlocked;
                const isPreviewed =
                  !offer.purchased && activePreviewOffer?.slotIndex === offer.slotIndex;
                const isPinnedPreview = !offer.purchased && pinnedOfferSlot === offer.slotIndex;

                return (
                  <div
                    key={offer.slotIndex}
                    data-testid={`roguelite-shop-offer-${offer.slotIndex}`}
                    data-offer-slot={offer.slotIndex}
                    data-offer-type={offer.offerType}
                    data-offer-price={offer.price}
                    data-ref-id={offer.refId}
                    data-tier={offer.tier ?? ''}
                    data-locked={offer.locked ? 'true' : 'false'}
                    data-purchased={offer.purchased ? 'true' : 'false'}
                    data-preview-active={isPreviewed ? 'true' : 'false'}
                    onMouseEnter={() => {
                      if (!offer.purchased && supportsFineHover()) {
                        setHoveredOfferSlot(offer.slotIndex);
                      }
                    }}
                    onMouseLeave={() => {
                      if (supportsFineHover()) {
                        setHoveredOfferSlot((prev) => (prev === offer.slotIndex ? null : prev));
                      }
                    }}
                    onFocusCapture={() => {
                      if (!offer.purchased) {
                        setFocusedOfferSlot(offer.slotIndex);
                      }
                    }}
                    onBlurCapture={(event: FocusEvent<HTMLDivElement>) => {
                      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                        setFocusedOfferSlot((prev) => (prev === offer.slotIndex ? null : prev));
                      }
                    }}
                    className={`flex flex-col justify-between border-2 transition ${
                      compact ? 'rounded-xl p-1.5' : 'rounded-2xl p-2 sm:p-2.5'
                    } ${
                      offer.purchased
                        ? 'border-[#b0895c]/50 bg-[#e9d9b8]/65 opacity-60'
                        : `${style.cardBorder} ${style.cardBg} ${style.glowClass} ${
                            offer.locked
                              ? 'ring-2 ring-amber-400'
                              : isPreviewed
                                ? 'ring-2 ring-amber-500/85'
                                : ''
                          }`
                    }`}
                  >
                    <button
                      type="button"
                      data-testid={`roguelite-shop-preview-trigger-${offer.slotIndex}`}
                      disabled={offer.purchased}
                      aria-pressed={isPinnedPreview}
                      aria-label={t(locale, 'rl_shop_offer_preview_aria', { name })}
                      onClick={() => {
                        if (offer.purchased) return;
                        setPinnedOfferSlot((prev) => {
                          if (prev === offer.slotIndex) {
                            setFocusedOfferSlot((f) => (f === offer.slotIndex ? null : f));
                            setHoveredOfferSlot((h) => (h === offer.slotIndex ? null : h));
                            return null;
                          }
                          return offer.slotIndex;
                        });
                      }}
                      className="w-full cursor-pointer text-left focus:outline-none disabled:cursor-default"
                    >
                      {/* Top Rarity & Type Row */}
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`inline-flex shrink-0 items-center gap-0.5 rounded-full border font-black ${
                            compact ? 'px-1.5 py-px text-[9px]' : 'px-1.5 py-0.5 text-[9.5px]'
                          } ${style.badgeClass}`}
                        >
                          {(offer.rarity === 'epic' || offer.rarity === 'mythic') && (
                            <SynergyStarIcon className="h-2.5 w-2.5" />
                          )}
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
                          className={`flex shrink-0 items-center justify-center border ${
                            offer.rarity === 'mythic'
                              ? 'border-fuchsia-400 bg-fuchsia-50/95 shadow-xs'
                              : offer.rarity === 'epic'
                                ? 'border-amber-500/90 bg-amber-50/95 shadow-xs'
                                : 'border-[#b0895c]/70 bg-white/85'
                          } ${compact ? 'h-7 w-7 rounded-lg p-0.5' : 'h-10 w-10 rounded-xl p-1'}`}
                        >
                          {itemDef ? (
                            <RogueliteShopItemIcon
                              category={itemDef.category}
                              itemId={itemDef.id}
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
                              data-max-stacks={maxStacksBlocked ? 'true' : 'false'}
                              className={`mt-0.5 truncate font-mono ${
                                compact ? 'text-[8.5px]' : 'text-[9.5px]'
                              } ${
                                maxStacksBlocked
                                  ? 'inline-flex items-center rounded border border-amber-500/70 bg-amber-200/85 px-1 font-black text-[#9a3412]'
                                  : 'font-bold text-[#7c5130]'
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
                        className={`line-clamp-2 font-semibold text-[#5c361a] ${
                          compact
                            ? 'mt-0.5 text-[9.5px] leading-tight'
                            : 'mt-1.5 text-[10.5px] leading-snug'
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
                    </button>

                    {/* Buy + Lock Row */}
                    <div
                      className={`flex items-center ${compact ? 'mt-1.5 gap-1' : 'mt-2.5 gap-1.5'}`}
                    >
                      <button
                        type="button"
                        data-testid={`roguelite-shop-buy-${offer.slotIndex}`}
                        data-offer-price={offer.price}
                        data-slots-full={slotsFullBlocked ? 'true' : 'false'}
                        data-max-stacks={maxStacksBlocked ? 'true' : 'false'}
                        disabled={!canBuy}
                        onClick={() => {
                          onBuyOffer(offer.slotIndex);
                          setPinnedOfferSlot((prev) => (prev === offer.slotIndex ? null : prev));
                        }}
                        className={`flex flex-1 items-center justify-center gap-1 whitespace-nowrap font-black transition ${
                          compact
                            ? 'rounded-lg px-1 py-1 text-[10.5px]'
                            : 'rounded-xl px-1.5 py-1.5 text-xs'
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
                        ) : maxStacksBlocked ? (
                          <>
                            <span>{t(locale, 'rl_shop_max_stacks')}</span>
                            <span aria-hidden="true" className="opacity-65">
                              ·
                            </span>
                            <span
                              data-testid={`roguelite-shop-price-${offer.slotIndex}`}
                              className="inline-flex items-center gap-0.5 font-mono tabular-nums"
                            >
                              <UmamiCoinIcon
                                className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
                              />
                              <span>{offer.price}</span>
                            </span>
                          </>
                        ) : slotsFullBlocked ? (
                          <>
                            <span>{t(locale, 'rl_shop_slots_full')}</span>
                            <span aria-hidden="true" className="opacity-65">
                              ·
                            </span>
                            <span
                              data-testid={`roguelite-shop-price-${offer.slotIndex}`}
                              className={`inline-flex items-center gap-0.5 font-mono tabular-nums ${
                                canAfford ? '' : 'text-rose-700'
                              }`}
                            >
                              <UmamiCoinIcon
                                className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
                              />
                              <span>{offer.price}</span>
                            </span>
                          </>
                        ) : (
                          <>
                            <span>{t(locale, 'rl_shop_buy_btn')}</span>
                            <UmamiCoinIcon
                              className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
                            />
                            <span
                              data-testid={`roguelite-shop-price-${offer.slotIndex}`}
                              className={`font-mono tabular-nums ${canAfford ? '' : 'text-rose-700'}`}
                            >
                              {offer.price}
                            </span>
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

            {/* Lower Loadout: Compact side-by-side vs Desktop stacked full-width Modules (3x2) + Owned Items tray */}
            <div
              className={
                compact
                  ? 'grid min-h-0 grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)] items-stretch gap-1.5 min-[800px]:flex-1 min-[800px]:overflow-hidden'
                  : 'flex min-h-0 flex-1 flex-col gap-2 min-[800px]:overflow-hidden'
              }
            >
              {/* Off-hand Module Management Bar */}
              <div
                data-testid="roguelite-shop-modules"
                className={`flex min-h-0 flex-col overflow-hidden border-2 border-[#b0895c] bg-[#f3e4c3]/85 ${
                  compact
                    ? 'rounded-xl p-1.5'
                    : 'shrink-0 rounded-2xl px-2.5 py-1.5 sm:px-3 sm:py-2'
                }`}
              >
                <div
                  className={`flex shrink-0 items-center justify-between gap-2 ${
                    compact ? 'mb-1' : 'mb-1.5'
                  }`}
                >
                  <h3
                    className={`truncate leading-tight font-black text-[#4a2b13] ${
                      compact ? 'text-[10.5px]' : 'text-xs sm:text-sm'
                    }`}
                  >
                    {t(locale, 'rl_shop_modules_title', {
                      count: occupiedModuleCount,
                      max: ROGUELITE_MAX_MODULE_SLOTS,
                    })}
                  </h3>
                </div>

                <div
                  data-testid="roguelite-shop-modules-grid"
                  className={`grid min-h-0 ${
                    compact
                      ? 'flex-1 grid-cols-2 gap-1 min-[740px]:grid-cols-3 min-[800px]:grid-rows-2'
                      : 'auto-rows-fr grid-cols-2 gap-1.5 sm:grid-cols-3'
                  }`}
                >
                  {moduleSlots.map((mod, slotIdx) => {
                    if (!mod) {
                      return (
                        <div
                          key={`module-slot-${slotIdx}`}
                          data-testid={`roguelite-shop-module-slot-${slotIdx}`}
                          data-occupied="false"
                          className={`flex h-full items-center justify-center border-2 border-dashed border-[#b0895c]/60 bg-[#fff9ec]/45 font-bold text-[#8c6b4a] ${
                            compact
                              ? 'min-h-[46px] rounded-lg text-[10px] min-[800px]:min-h-0'
                              : 'min-h-[60px] rounded-xl text-xs'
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
                    const mergePartnerIdx =
                      mod.tier < ROGUELITE_MAX_MODULE_TIER
                        ? moduleSlots.findIndex(
                            (other, oIdx) =>
                              other !== null &&
                              oIdx !== slotIdx &&
                              other.moduleId === mod.moduleId &&
                              other.tier === mod.tier,
                          )
                        : -1;
                    const moduleName = def ? t(locale, def.nameKey) : mod.moduleId;
                    const mergeHighlight = offerPreview?.mergeHighlights.get(slotIdx) ?? null;
                    const mergeUpgradeLabel = mergeHighlight
                      ? t(locale, 'rl_shop_merge_upgrade_badge', {
                          from: mergeHighlight.fromTier,
                          to: mergeHighlight.toTier,
                        })
                      : null;
                    const openModuleDetail = (triggerEl: HTMLElement) => {
                      lastInspectedTriggerRef.current = triggerEl;
                      setInspectedEntry({ kind: 'module', slotIndex: slotIdx });
                    };

                    return (
                      <div
                        key={`module-slot-${slotIdx}`}
                        data-testid={`roguelite-shop-module-slot-${slotIdx}`}
                        data-occupied="true"
                        data-module-id={mod.moduleId}
                        data-tier={mod.tier}
                        data-merge-preview={mergeHighlight ? 'true' : 'false'}
                        data-merge-upgrade={mergeUpgradeLabel ?? undefined}
                        className={`flex h-full min-h-0 items-center border-2 transition hover:brightness-[0.98] hover:shadow-sm ${
                          compact ? 'rounded-lg' : 'min-h-[60px] rounded-xl'
                        } ${style.cardBorder} ${style.cardBg} ${style.glowClass} ${
                          mergeHighlight ? 'ck-merge-preview-pulse !border-amber-400' : ''
                        }`}
                      >
                        <button
                          type="button"
                          aria-label={`${moduleName} ${t(locale, 'rl_shop_module_tier', { tier: mod.tier })}${
                            mergeHighlight
                              ? ` · ${t(locale, 'rl_shop_merge_preview_hint', { to: mergeHighlight.toTier })}`
                              : ''
                          } · ${t(locale, 'rl_shop_module_inspect_hint')}`}
                          title={t(locale, 'rl_shop_module_inspect_hint')}
                          onClick={(event) => openModuleDetail(event.currentTarget)}
                          className={`flex h-full min-w-0 flex-1 cursor-pointer items-center text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/80 active:scale-[0.99] ${
                            compact
                              ? 'gap-1.5 rounded-lg px-1.5 py-1'
                              : 'gap-2 rounded-xl px-2.5 py-1.5'
                          }`}
                        >
                          <div
                            className={`relative flex shrink-0 items-center justify-center border ${
                              rarity === 'mythic'
                                ? 'border-fuchsia-400 bg-fuchsia-50/95 ring-1 ring-amber-300/80 shadow-xs'
                                : rarity === 'epic'
                                  ? 'border-amber-500/90 bg-amber-50/95 ring-1 ring-amber-300/70 shadow-xs'
                                  : 'border-[#b0895c]/70 bg-white/85'
                            } ${compact ? 'h-6 w-6 rounded-md p-0.5' : 'h-9 w-9 rounded-lg p-1'}`}
                          >
                            <RogueliteModuleIcon
                              moduleId={mod.moduleId}
                              className={compact ? 'h-4.5 w-4.5' : 'h-6.5 w-6.5'}
                            />
                            {(rarity === 'epic' || rarity === 'mythic') && (
                              <span
                                className={`pointer-events-none absolute -top-1 -right-1 flex items-center justify-center rounded-full border shadow-xs ${
                                  compact ? 'h-3 w-3' : 'h-3.5 w-3.5'
                                } ${
                                  rarity === 'mythic'
                                    ? 'border-fuchsia-800 bg-gradient-to-br from-fuchsia-400 via-rose-400 to-amber-300'
                                    : 'border-amber-700 bg-gradient-to-br from-yellow-200 to-amber-400'
                                }`}
                              >
                                <SynergyStarIcon
                                  className={`${compact ? 'h-2 w-2' : 'h-2.5 w-2.5'} ${
                                    rarity === 'mythic' ? 'text-white' : 'text-amber-950'
                                  }`}
                                />
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1 leading-tight">
                              <span
                                className={`truncate font-black text-[#3b200c] ${
                                  compact ? 'text-[10.5px]' : 'text-xs'
                                }`}
                              >
                                {moduleName}
                              </span>
                              {mergeUpgradeLabel ? (
                                <span
                                  data-testid={`roguelite-module-merge-preview-badge-${slotIdx}`}
                                  className={`inline-flex shrink-0 items-center gap-0.5 rounded-full border border-amber-700 bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-300 font-mono leading-none font-black text-[#451a03] shadow-xs ${
                                    compact
                                      ? 'px-1 py-0.5 text-[8px]'
                                      : 'px-1.5 py-0.5 text-[9.5px]'
                                  }`}
                                >
                                  <SynergyStarIcon className="h-2.5 w-2.5 shrink-0" />
                                  <span>{mergeUpgradeLabel}</span>
                                </span>
                              ) : (
                                <span
                                  className={`shrink-0 rounded px-1 py-px font-mono leading-none font-black ${
                                    compact ? 'text-[8px]' : 'text-[9.5px]'
                                  } ${style.badgeClass}`}
                                >
                                  {t(locale, 'rl_shop_module_tier', { tier: mod.tier })}
                                </span>
                              )}
                            </div>
                            {spec && (
                              <div
                                className={`mt-0.5 truncate font-mono leading-tight font-bold text-[#7c5130] ${
                                  compact ? 'text-[8.5px]' : 'text-[10px]'
                                }`}
                              >
                                {t(
                                  locale,
                                  compact ? 'rl_shop_module_stats_compact' : 'rl_shop_module_stats',
                                  {
                                    dmg: spec.damageMult.toFixed(2),
                                    cd: spec.cooldownSec.toFixed(1),
                                  },
                                )}
                              </div>
                            )}
                          </div>
                        </button>
                        {mergePartnerIdx >= 0 && (
                          <button
                            type="button"
                            data-testid={`roguelite-module-merge-${slotIdx}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              onMergeModules(slotIdx, mergePartnerIdx);
                            }}
                            className={`ck-gold-btn shrink-0 rounded-lg font-black ${
                              compact
                                ? 'mr-1 px-1.5 py-0.5 text-[8.5px] leading-tight'
                                : 'mr-2 px-2 py-1 text-[10px]'
                            }`}
                          >
                            {t(locale, 'rl_shop_module_merge_btn')}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Owned Items Square Icon Tray (Dedicated vertical scroll for growing item lists) */}
              <div
                data-testid="roguelite-shop-owned-items"
                className={`flex min-h-0 flex-col overflow-hidden border-2 border-[#b0895c] bg-[#f3e4c3]/85 ${
                  compact
                    ? 'rounded-xl p-1.5'
                    : 'min-h-[92px] flex-1 rounded-2xl px-2.5 py-1.5 sm:px-3 sm:py-2'
                }`}
              >
                <div
                  className={`flex shrink-0 items-center justify-between gap-1.5 ${
                    compact ? 'mb-1' : 'mb-1.5'
                  }`}
                >
                  <h3
                    className={`truncate leading-tight font-black text-[#4a2b13] ${
                      compact ? 'text-[10.5px]' : 'text-xs sm:text-sm'
                    }`}
                  >
                    {t(locale, 'rl_shop_owned_items_title', { count: totalOwnedItems })}
                  </h3>
                  {ownedWeaponMods.length > 0 && (
                    <span
                      className={`shrink-0 rounded-full border border-amber-600/60 bg-amber-100 font-mono leading-tight font-black text-[#9a3412] ${
                        compact ? 'px-1.5 py-px text-[8.5px]' : 'px-2 py-0.5 text-[10px]'
                      }`}
                    >
                      {t(locale, 'rl_shop_wmod_badge', { count: ownedWeaponMods.length })}
                    </span>
                  )}
                </div>

                <div
                  data-gp-scroll="true"
                  data-testid="roguelite-shop-owned-items-scroll"
                  className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5"
                >
                  {ownedItemEntries.length === 0 && ownedWeaponMods.length === 0 ? (
                    <div
                      className={`flex h-full items-center justify-center border-2 border-dashed border-[#b0895c]/60 bg-[#fff9ec]/45 font-bold text-[#8c6b4a] ${
                        compact
                          ? 'min-h-[46px] rounded-lg text-[10px]'
                          : 'min-h-[56px] rounded-xl text-xs'
                      }`}
                    >
                      {t(locale, 'rl_shop_owned_items_empty')}
                    </div>
                  ) : (
                    <div
                      className={`flex flex-wrap content-start pb-0.5 ${
                        compact ? 'gap-1' : 'gap-1.5'
                      }`}
                    >
                      {ownedItemEntries.map(({ def, stacks }) => {
                        const style = ROGUELITE_RARITY_STYLES[def.rarity];
                        const isSelected =
                          inspectedEntry?.kind === 'item' && inspectedEntry.itemId === def.id;
                        const itemName = t(locale, def.nameKey);
                        return (
                          <button
                            key={def.id}
                            type="button"
                            data-testid={`roguelite-owned-item-${def.id}`}
                            data-stacks={stacks}
                            aria-label={`${itemName} ×${stacks}`}
                            title={`${itemName} (${t(locale, 'rl_shop_stacks', { owned: stacks, max: def.maxStacks })})`}
                            onClick={(event) => {
                              lastInspectedTriggerRef.current = event.currentTarget;
                              setInspectedEntry({ kind: 'item', itemId: def.id });
                            }}
                            className={`relative flex shrink-0 items-center justify-center border-2 transition active:scale-95 ${
                              compact ? 'h-9 w-9 rounded-lg' : 'h-11 w-11 rounded-xl'
                            } ${style.cardBorder} ${style.cardBg} ${style.glowClass} ${
                              isSelected
                                ? 'ring-2 ring-amber-500 ring-offset-1 ring-offset-[#f3e4c3]'
                                : 'hover:brightness-95'
                            }`}
                          >
                            <RogueliteShopItemIcon
                              category={def.category}
                              itemId={def.id}
                              className={compact ? 'h-5.5 w-5.5' : 'h-6.5 w-6.5'}
                            />
                            {(def.rarity === 'epic' || def.rarity === 'mythic') && (
                              <span
                                className={`pointer-events-none absolute -top-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border shadow-xs ${
                                  def.rarity === 'mythic'
                                    ? 'border-fuchsia-800 bg-gradient-to-br from-fuchsia-400 via-rose-400 to-amber-300'
                                    : 'border-amber-700 bg-gradient-to-br from-yellow-200 to-amber-400'
                                }`}
                              >
                                <SynergyStarIcon
                                  className={`h-2.5 w-2.5 ${
                                    def.rarity === 'mythic' ? 'text-white' : 'text-amber-950'
                                  }`}
                                />
                              </span>
                            )}
                            {stacks > 1 && (
                              <span
                                className={`pointer-events-none absolute -right-0.5 -bottom-0.5 rounded px-1 font-mono leading-tight font-black shadow-sm ${
                                  compact ? 'text-[8.5px]' : 'text-[9.5px]'
                                } ${
                                  stacks >= def.maxStacks
                                    ? 'bg-[#7c2d12] text-amber-200'
                                    : 'bg-[#3b200c]/92 text-amber-100'
                                }`}
                              >
                                ×{stacks}
                              </span>
                            )}
                          </button>
                        );
                      })}

                      {ownedWeaponMods.map((mod) => {
                        const modStyle = ROGUELITE_RARITY_STYLES[mod.rarity];
                        const isSelected =
                          inspectedEntry?.kind === 'weapon_mod' && inspectedEntry.modId === mod.id;
                        const modName = t(locale, mod.nameKey);
                        return (
                          <button
                            key={mod.id}
                            type="button"
                            data-testid={`roguelite-owned-wmod-${mod.id}`}
                            aria-label={modName}
                            title={modName}
                            onClick={(event) => {
                              lastInspectedTriggerRef.current = event.currentTarget;
                              setInspectedEntry({ kind: 'weapon_mod', modId: mod.id });
                            }}
                            className={`relative flex shrink-0 items-center justify-center border-2 transition active:scale-95 ${
                              compact ? 'h-9 w-9 rounded-lg' : 'h-11 w-11 rounded-xl'
                            } ${modStyle.cardBorder} ${modStyle.cardBg} ${modStyle.glowClass} ${
                              isSelected
                                ? 'ring-2 ring-amber-500 ring-offset-1 ring-offset-[#f3e4c3]'
                                : 'hover:brightness-95'
                            }`}
                          >
                            <RogueliteWeaponModIcon
                              specialEffectId={mod.specialEffectId}
                              className={compact ? 'h-5.5 w-5.5' : 'h-6.5 w-6.5'}
                            />
                            <span className="pointer-events-none absolute -top-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-fuchsia-800 bg-gradient-to-br from-fuchsia-400 via-rose-400 to-amber-300 shadow-xs">
                              <SynergyStarIcon className="h-2.5 w-2.5 text-white" />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right Live Stats Sidebar + Bottom-Right Docked Next Wave CTA */}
          <aside
            data-testid="roguelite-shop-stats-panel"
            data-previewing={offerPreview ? 'true' : 'false'}
            className={`flex shrink-0 flex-col overflow-hidden border-[#b0895c] bg-[#f7ebd1]/95 ${
              compact
                ? 'w-[162px] border-l-2 min-[800px]:w-[168px] min-[900px]:w-[186px]'
                : 'max-h-[30dvh] border-t-2 sm:max-h-none sm:w-52 sm:border-t-0 sm:border-l-2 md:w-56 lg:w-64 xl:w-72'
            }`}
          >
            <div
              className={`shrink-0 border-b border-[#d6b98c]/80 bg-[#f1e1bc]/90 ${
                compact ? 'px-2.5 py-1.5' : 'px-2.5 py-1.5 sm:px-3 sm:py-2'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <h3
                  className={`truncate font-black text-[#4a2b13] ${
                    compact ? 'text-[11px]' : 'text-xs sm:text-sm'
                  }`}
                >
                  {t(locale, 'rl_shop_stats_title')}
                </h3>
                {offerPreview &&
                  (() => {
                    const previewItemDef =
                      offerPreview.offer.offerType === 'item'
                        ? getRogueliteShopItemDef(offerPreview.offer.refId)
                        : undefined;
                    const previewModDef =
                      offerPreview.offer.offerType === 'module'
                        ? getRogueliteAutoModuleDef(offerPreview.offer.refId)
                        : undefined;
                    const previewName = previewItemDef
                      ? t(locale, previewItemDef.nameKey)
                      : previewModDef
                        ? t(locale, previewModDef.nameKey)
                        : offerPreview.offer.refId;
                    return (
                      <span
                        data-testid="roguelite-shop-preview-banner"
                        className={`min-w-0 truncate rounded-full border border-amber-600/60 bg-amber-100/95 font-black text-[#9a3412] ${
                          compact
                            ? 'max-w-[82px] px-1.5 py-px text-[8.5px]'
                            : 'max-w-[130px] px-2 py-0.5 text-[9.5px]'
                        }`}
                      >
                        {t(locale, 'rl_shop_preview_label', { name: previewName })}
                      </span>
                    );
                  })()}
              </div>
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
                {statRows.map((row) => {
                  const isAtCap = isRogueliteStatAtCap(stats, row.statKey);
                  const previewStats = offerPreview?.previewStats ?? null;
                  const beforeVal = getDisplayStatValue(stats, row.statKey);
                  const afterVal = previewStats
                    ? getDisplayStatValue(previewStats, row.statKey)
                    : beforeVal;
                  const effectiveDiff = afterVal - beforeVal;
                  const rawDiff = previewStats
                    ? previewStats.rawDeltas[row.statKey] - stats.rawDeltas[row.statKey]
                    : 0;
                  const lowerIsBetter = row.statKey === 'enemyBulletSpeedPct';
                  const hasEffectiveChange =
                    previewStats !== null && Math.abs(effectiveDiff) >= 0.0005;
                  const hasCappedRawChange =
                    previewStats !== null &&
                    !hasEffectiveChange &&
                    Math.abs(rawDiff) >= 0.0005 &&
                    isAtCap;
                  const willHitCap =
                    previewStats !== null &&
                    !isAtCap &&
                    isRogueliteStatAtCap(previewStats, row.statKey);
                  const deltaBeneficial = lowerIsBetter ? effectiveDiff < 0 : effectiveDiff > 0;
                  const deltaText = hasEffectiveChange
                    ? formatStatDeltaChange(effectiveDiff, row.statKey)
                    : null;

                  return (
                    <div
                      key={row.key}
                      data-testid={`roguelite-stat-row-${row.statKey}`}
                      data-capped={isAtCap || willHitCap ? 'true' : 'false'}
                      className={`flex items-center justify-between gap-1 border-b border-[#d6b98c]/55 last:border-b-0 ${
                        compact
                          ? 'py-0.5 text-[10.5px] leading-tight'
                          : 'py-0.5 text-[11px] sm:py-[3px] sm:text-[11.5px]'
                      } ${
                        hasEffectiveChange
                          ? deltaBeneficial
                            ? 'rounded bg-emerald-500/12 px-1 -mx-1'
                            : 'rounded bg-rose-500/12 px-1 -mx-1'
                          : hasCappedRawChange
                            ? 'rounded bg-amber-500/14 px-1 -mx-1'
                            : ''
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-1 font-bold text-[#6b4226]">
                        <RogueliteStatKeyIcon
                          statKey={row.statKey}
                          className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
                        />
                        <span className="truncate">{t(locale, row.labelKey)}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1 font-mono tabular-nums">
                        <span
                          className={
                            row.tone === 'positive'
                              ? 'font-black text-emerald-700'
                              : row.tone === 'negative'
                                ? 'font-black text-rose-700'
                                : 'font-bold text-[#3b200c]'
                          }
                        >
                          {row.valueText}
                        </span>
                        {deltaText && (
                          <span
                            data-testid={`roguelite-stat-delta-${row.statKey}`}
                            data-delta-tone={deltaBeneficial ? 'positive' : 'negative'}
                            className={`rounded border px-1 py-px leading-none font-black ${
                              compact ? 'text-[8.5px]' : 'text-[9.5px]'
                            } ${
                              deltaBeneficial
                                ? 'border-emerald-600/60 bg-emerald-100 text-emerald-800'
                                : 'border-rose-500/60 bg-rose-100 text-rose-800'
                            }`}
                          >
                            {deltaText}
                          </span>
                        )}
                        {hasCappedRawChange && (
                          <span
                            data-testid={`roguelite-stat-delta-${row.statKey}`}
                            data-delta-tone="capped"
                            className={`rounded border border-amber-600/70 bg-amber-200/90 px-1 py-px leading-none font-black text-[#9a3412] ${
                              compact ? 'text-[8.5px]' : 'text-[9.5px]'
                            }`}
                          >
                            {t(locale, 'rl_shop_stat_capped')}
                          </span>
                        )}
                        {(isAtCap || willHitCap) && !hasCappedRawChange && (
                          <span
                            data-testid={`roguelite-stat-cap-${row.statKey}`}
                            className={`rounded border border-amber-600/65 bg-amber-100 px-1 py-px leading-none font-black text-[#9a3412] ${
                              compact ? 'text-[8px]' : 'text-[9px]'
                            }`}
                          >
                            {t(locale, 'rl_shop_stat_capped')}
                          </span>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bottom-Right Primary CTA (docked exclusively under stats panel) */}
            <div
              className={`shrink-0 border-t-2 border-[#b0895c] bg-[#efe0be] ${
                compact ? 'p-1.5' : 'p-2 sm:p-2.5'
              }`}
            >
              <button
                type="button"
                data-testid="roguelite-shop-next-wave-btn"
                onClick={onStartNextWave}
                className={`ck-gold-btn flex w-full items-center justify-center rounded-xl text-center leading-tight font-black shadow-md ${
                  compact
                    ? 'gap-1 px-2 py-1.5 text-[11px]'
                    : 'gap-1.5 px-3 py-2 text-xs sm:py-2.5 sm:text-sm'
                }`}
              >
                <CrossedBladesIcon
                  className={compact ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0'}
                />
                <span>
                  {nextWave
                    ? t(locale, 'rl_shop_next_wave_btn', {
                        stage: nextWave.stageIndex,
                        floor: nextWave.floorIndex,
                      })
                    : t(locale, 'rl_shop_finish_run_btn')}
                </span>
                {showGamepadHints && (
                  <kbd
                    data-testid="roguelite-shop-next-wave-gp-glyph"
                    className="rounded border border-black/25 bg-black/20 px-1.5 py-px font-mono text-[10px] leading-none"
                  >
                    {gpGlyphs.start}
                  </kbd>
                )}
              </button>
            </div>
          </aside>
        </div>

        {/* Owned Item / Weapon Mod Detail Inspector Overlay */}
        {(() => {
          if (!inspectedEntry) return null;
          const showGamepadDetailHint =
            snapshot.lastInputKind === 'gamepad' || snapshot.gamepadConnected;
          const cancelGlyph = getGamepadGlyphs(snapshot.gamepadLayout).cancel;

          if (inspectedEntry.kind === 'item') {
            const itemDef = getRogueliteShopItemDef(inspectedEntry.itemId);
            const stacks = itemDef ? (rl.ownedItems[itemDef.id] ?? 0) : 0;
            if (!itemDef || stacks <= 0) return null;

            const style = ROGUELITE_RARITY_STYLES[itemDef.rarity];
            const rarityLabel = t(locale, ROGUELITE_RARITY_META[itemDef.rarity].labelKey);
            const perStackDeltas = formatStatDeltaEntries(itemDef.statDelta, locale);
            const totalDeltas =
              stacks > 1
                ? formatStatDeltaEntries(scaleStatDelta(itemDef.statDelta, stacks), locale)
                : [];

            return (
              <div className="absolute inset-0 z-20 flex items-center justify-center p-3">
                <button
                  type="button"
                  data-testid="roguelite-owned-item-detail-backdrop"
                  aria-label={t(locale, 'close')}
                  onClick={closeInspectedDetail}
                  className="absolute inset-0 bg-[#0f0704]/55 backdrop-blur-[1px]"
                />
                <div
                  ref={detailDialogRef}
                  role="dialog"
                  aria-modal="false"
                  data-testid="roguelite-owned-item-detail"
                  className={`relative z-10 flex max-h-[88%] w-full max-w-sm flex-col overflow-y-auto border-2 shadow-2xl ${
                    compact ? 'gap-1.5 rounded-xl p-2.5' : 'gap-2.5 rounded-2xl p-4'
                  } ${style.cardBorder} ${style.cardBg}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-[10px] font-black ${style.badgeClass}`}
                      >
                        {(itemDef.rarity === 'epic' || itemDef.rarity === 'mythic') && (
                          <SynergyStarIcon className="h-2.5 w-2.5" />
                        )}
                        <span>{rarityLabel}</span>
                      </span>
                      <span className="rounded-md bg-[#3b2314]/10 px-1.5 py-0.5 text-[10px] font-black text-[#5c361a]">
                        {t(locale, 'rl_shop_type_item')}
                      </span>
                    </div>
                    <button
                      type="button"
                      data-testid="roguelite-owned-item-detail-close"
                      aria-label={t(locale, 'close')}
                      onClick={closeInspectedDetail}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[#a6835c] bg-[#f3e4c3] text-xs font-black text-[#4a2b13] transition hover:bg-amber-100"
                    >
                      ×
                    </button>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <div
                      className={`relative flex shrink-0 items-center justify-center border ${
                        itemDef.rarity === 'mythic'
                          ? 'border-fuchsia-400 bg-fuchsia-50/95 ring-1 ring-amber-300/80 shadow-xs'
                          : itemDef.rarity === 'epic'
                            ? 'border-amber-500/90 bg-amber-50/95 ring-1 ring-amber-300/70 shadow-xs'
                            : 'border-[#b0895c]/70 bg-white/90'
                      } ${compact ? 'h-10 w-10 rounded-xl p-1' : 'h-12 w-12 rounded-xl p-1.5'}`}
                    >
                      <RogueliteShopItemIcon
                        category={itemDef.category}
                        itemId={itemDef.id}
                        className={compact ? 'h-7 w-7' : 'h-8 w-8'}
                      />
                      {(itemDef.rarity === 'epic' || itemDef.rarity === 'mythic') && (
                        <span
                          className={`pointer-events-none absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border shadow-xs ${
                            itemDef.rarity === 'mythic'
                              ? 'border-fuchsia-800 bg-gradient-to-br from-fuchsia-400 via-rose-400 to-amber-300'
                              : 'border-amber-700 bg-gradient-to-br from-yellow-200 to-amber-400'
                          }`}
                        >
                          <SynergyStarIcon
                            className={`h-2.5 w-2.5 ${
                              itemDef.rarity === 'mythic' ? 'text-white' : 'text-amber-950'
                            }`}
                          />
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4
                        className={`font-black text-[#3b200c] ${compact ? 'text-sm' : 'text-base'}`}
                      >
                        {t(locale, itemDef.nameKey)}
                      </h4>
                      <div className="mt-0.5 font-mono text-[11px] font-bold text-[#7c5130]">
                        {t(locale, 'rl_shop_stacks', {
                          owned: stacks,
                          max: itemDef.maxStacks,
                        })}
                      </div>
                    </div>
                  </div>

                  <p
                    className={`leading-relaxed font-semibold text-[#5c361a] ${
                      compact ? 'text-[11px]' : 'text-xs'
                    }`}
                  >
                    {t(locale, itemDef.descKey)}
                  </p>

                  {perStackDeltas.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <div>
                        {stacks > 1 && (
                          <div className="mb-1 text-[10px] font-black text-[#7c5130]">
                            {t(locale, 'rl_shop_item_detail_per_stack')}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-1">
                          {perStackDeltas.map((entry) => (
                            <span
                              key={entry.key}
                              className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-black ${
                                entry.isBeneficial
                                  ? 'border-emerald-600/45 bg-emerald-50 text-emerald-800'
                                  : 'border-rose-500/45 bg-rose-50 text-rose-800'
                              }`}
                            >
                              {entry.label} {entry.valueText}
                            </span>
                          ))}
                        </div>
                      </div>

                      {totalDeltas.length > 0 && (
                        <div className="border-t border-[#d6b98c]/70 pt-1.5">
                          <div className="mb-1 text-[10px] font-black text-[#4a2b13]">
                            {t(locale, 'rl_shop_item_detail_total', { stacks })}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {totalDeltas.map((entry) => (
                              <span
                                key={`total-${entry.key}`}
                                className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-black ${
                                  entry.isBeneficial
                                    ? 'border-emerald-700/60 bg-emerald-100 text-emerald-900'
                                    : 'border-rose-600/60 bg-rose-100 text-rose-900'
                                }`}
                              >
                                {entry.label} {entry.valueText}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {showGamepadDetailHint && (
                    <div
                      data-testid="roguelite-owned-item-detail-gamepad-hint"
                      className="flex justify-end border-t border-[#d6b98c]/65 pt-1.5"
                    >
                      <span className="rounded-md border border-[#b0895c]/75 bg-[#f3e4c3] px-2 py-0.5 font-mono text-[10px] font-black text-[#4a2b13]">
                        {t(locale, 'rl_shop_detail_gamepad_back', { button: cancelGlyph })}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          }

          if (inspectedEntry.kind === 'module') {
            const slotIdx = inspectedEntry.slotIndex;
            const inspectedMod = moduleSlots[slotIdx];
            if (!inspectedMod) return null;
            const def = getRogueliteAutoModuleDef(inspectedMod.moduleId);
            if (!def) return null;
            const spec = def.tiers[inspectedMod.tier];
            const rarity = spec.rarity;
            const style = ROGUELITE_RARITY_STYLES[rarity];
            const rarityLabel = t(locale, ROGUELITE_RARITY_META[rarity].labelKey);
            const refund = computeModuleSellRefund(
              inspectedMod.moduleId,
              inspectedMod.tier,
              rl.currentWave,
            );
            const mergePartnerIdx =
              inspectedMod.tier < ROGUELITE_MAX_MODULE_TIER
                ? moduleSlots.findIndex(
                    (other, oIdx) =>
                      other !== null &&
                      oIdx !== slotIdx &&
                      other.moduleId === inspectedMod.moduleId &&
                      other.tier === inspectedMod.tier,
                  )
                : -1;
            const passiveDeltas = spec.statDelta
              ? formatStatDeltaEntries(spec.statDelta, locale)
              : [];

            return (
              <div className="absolute inset-0 z-20 flex items-center justify-center p-2.5 sm:p-3">
                <button
                  type="button"
                  data-testid="roguelite-owned-item-detail-backdrop"
                  aria-label={t(locale, 'close')}
                  onClick={closeInspectedDetail}
                  className="absolute inset-0 bg-[#0f0704]/55 backdrop-blur-[1px]"
                />
                <div
                  ref={detailDialogRef}
                  role="dialog"
                  aria-modal="false"
                  data-testid="roguelite-owned-item-detail"
                  className={`relative z-10 flex max-h-[92%] w-full max-w-sm flex-col overflow-y-auto border-2 shadow-2xl ${
                    compact ? 'gap-1.5 rounded-xl p-2.5' : 'gap-2.5 rounded-2xl p-4'
                  } ${style.cardBorder} ${style.cardBg}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-[10px] font-black ${style.badgeClass}`}
                      >
                        {(rarity === 'epic' || rarity === 'mythic') && (
                          <SynergyStarIcon className="h-2.5 w-2.5" />
                        )}
                        <span>{rarityLabel}</span>
                      </span>
                      <span className="rounded-md bg-[#3b2314]/10 px-1.5 py-0.5 text-[10px] font-black text-[#5c361a]">
                        {t(locale, 'rl_shop_type_module')}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-black ${style.badgeClass}`}
                      >
                        {t(locale, 'rl_shop_module_tier', { tier: inspectedMod.tier })}
                      </span>
                    </div>
                    <button
                      type="button"
                      data-testid="roguelite-owned-item-detail-close"
                      aria-label={t(locale, 'close')}
                      onClick={closeInspectedDetail}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[#a6835c] bg-[#f3e4c3] text-xs font-black text-[#4a2b13] transition hover:bg-amber-100"
                    >
                      ×
                    </button>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <div
                      className={`relative flex shrink-0 items-center justify-center border ${
                        rarity === 'mythic'
                          ? 'border-fuchsia-400 bg-fuchsia-50/95 ring-1 ring-amber-300/80 shadow-xs'
                          : rarity === 'epic'
                            ? 'border-amber-500/90 bg-amber-50/95 ring-1 ring-amber-300/70 shadow-xs'
                            : 'border-[#b0895c]/70 bg-white/90'
                      } ${compact ? 'h-9 w-9 rounded-xl p-1' : 'h-12 w-12 rounded-xl p-1.5'}`}
                    >
                      <RogueliteModuleIcon
                        moduleId={inspectedMod.moduleId}
                        className={compact ? 'h-6.5 w-6.5' : 'h-8 w-8'}
                      />
                      {(rarity === 'epic' || rarity === 'mythic') && (
                        <span
                          className={`pointer-events-none absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border shadow-xs ${
                            rarity === 'mythic'
                              ? 'border-fuchsia-800 bg-gradient-to-br from-fuchsia-400 via-rose-400 to-amber-300'
                              : 'border-amber-700 bg-gradient-to-br from-yellow-200 to-amber-400'
                          }`}
                        >
                          <SynergyStarIcon
                            className={`h-2.5 w-2.5 ${
                              rarity === 'mythic' ? 'text-white' : 'text-amber-950'
                            }`}
                          />
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4
                        className={`font-black text-[#3b200c] ${compact ? 'text-sm' : 'text-base'}`}
                      >
                        {t(locale, def.nameKey)}
                      </h4>
                    </div>
                  </div>

                  <p
                    className={`leading-relaxed font-semibold text-[#5c361a] ${
                      compact ? 'text-[10.5px]' : 'text-xs'
                    }`}
                  >
                    {t(locale, def.descKey)}
                  </p>

                  <div
                    className={`grid grid-cols-2 border border-[#d6b98c]/80 bg-[#fff9ec]/75 ${
                      compact ? 'gap-1 rounded-lg p-1.5' : 'gap-1.5 rounded-xl p-2'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 rounded bg-[#f3e4c3]/75 px-1.5 py-0.5">
                      <span className="text-[10px] font-bold text-[#7c5130]">
                        {t(locale, 'rl_shop_module_detail_power')}
                      </span>
                      <span className="font-mono text-[10.5px] font-black text-[#3b200c]">
                        ×{spec.damageMult.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1 rounded bg-[#f3e4c3]/75 px-1.5 py-0.5">
                      <span className="text-[10px] font-bold text-[#7c5130]">
                        {t(locale, 'rl_shop_module_detail_cooldown')}
                      </span>
                      <span className="font-mono text-[10.5px] font-black text-[#3b200c]">
                        {spec.cooldownSec.toFixed(1)}s
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1 rounded bg-[#f3e4c3]/75 px-1.5 py-0.5">
                      <span className="text-[10px] font-bold text-[#7c5130]">
                        {t(locale, 'rl_shop_module_detail_count')}
                      </span>
                      <span className="font-mono text-[10.5px] font-black text-[#3b200c]">
                        {spec.projectileOrUnitCount}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1 rounded bg-[#f3e4c3]/75 px-1.5 py-0.5">
                      <span className="text-[10px] font-bold text-[#7c5130]">
                        {t(locale, 'rl_shop_module_detail_range')}
                      </span>
                      <span className="font-mono text-[10.5px] font-black text-[#3b200c]">
                        {spec.rangePx}px
                      </span>
                    </div>
                  </div>

                  {passiveDeltas.length > 0 && (
                    <div className="flex flex-col gap-1">
                      <div className="text-[10px] font-black text-[#7c5130]">
                        {t(locale, 'rl_shop_module_detail_passive')}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {passiveDeltas.map((entry) => (
                          <span
                            key={entry.key}
                            className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-black ${
                              entry.isBeneficial
                                ? 'border-emerald-600/45 bg-emerald-50 text-emerald-800'
                                : 'border-rose-500/45 bg-rose-50 text-rose-800'
                            }`}
                          >
                            {entry.label} {entry.valueText}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div
                    className={`flex items-center gap-2 border-t border-[#d6b98c]/70 ${
                      compact ? 'pt-1.5' : 'pt-2'
                    }`}
                  >
                    {mergePartnerIdx >= 0 && (
                      <button
                        type="button"
                        data-testid="roguelite-module-detail-merge"
                        onClick={() => {
                          pendingMergeFocusRef.current = true;
                          const mergedTargetSlot = Math.min(slotIdx, mergePartnerIdx);
                          onMergeModules(slotIdx, mergePartnerIdx);
                          setInspectedEntry({ kind: 'module', slotIndex: mergedTargetSlot });
                        }}
                        className={`ck-gold-btn flex-1 rounded-xl font-black ${
                          compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'
                        }`}
                      >
                        {t(locale, 'rl_shop_module_merge_btn')}
                      </button>
                    )}
                    <button
                      type="button"
                      data-testid={`roguelite-module-sell-${slotIdx}`}
                      onClick={() => {
                        onSellModule(slotIdx);
                        closeInspectedDetail();
                      }}
                      className={`inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-rose-800/40 bg-rose-950/10 font-bold text-rose-950 transition hover:bg-rose-900/15 focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                        compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'
                      }`}
                    >
                      <UmamiCoinIcon className="h-3.5 w-3.5 shrink-0" />
                      <span>{t(locale, 'rl_shop_module_sell_detail_btn', { gold: refund })}</span>
                    </button>
                  </div>

                  {showGamepadDetailHint && (
                    <div
                      data-testid="roguelite-owned-item-detail-gamepad-hint"
                      className="flex justify-end border-t border-[#d6b98c]/65 pt-1"
                    >
                      <span className="rounded-md border border-[#b0895c]/75 bg-[#f3e4c3] px-2 py-0.5 font-mono text-[10px] font-black text-[#4a2b13]">
                        {t(locale, 'rl_shop_detail_gamepad_back', { button: cancelGlyph })}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          }

          const modDef = getWeaponModDef(inspectedEntry.modId);
          if (!modDef) return null;
          const modDeltas = formatStatDeltaEntries(modDef.statDelta, locale);
          const modStyle = ROGUELITE_RARITY_STYLES[modDef.rarity];

          return (
            <div className="absolute inset-0 z-20 flex items-center justify-center p-3">
              <button
                type="button"
                data-testid="roguelite-owned-item-detail-backdrop"
                aria-label={t(locale, 'close')}
                onClick={closeInspectedDetail}
                className="absolute inset-0 bg-[#0f0704]/55 backdrop-blur-[1px]"
              />
              <div
                ref={detailDialogRef}
                role="dialog"
                aria-modal="false"
                data-testid="roguelite-owned-item-detail"
                className={`relative z-10 flex max-h-[88%] w-full max-w-sm flex-col overflow-y-auto border-2 shadow-2xl ${
                  compact ? 'gap-1.5 rounded-xl p-2.5' : 'gap-2.5 rounded-2xl p-4'
                } ${modStyle.cardBorder} ${modStyle.cardBg}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-black ${modStyle.badgeClass}`}
                  >
                    <SynergyStarIcon className="h-2.5 w-2.5" />
                    <span>
                      {t(locale, ROGUELITE_RARITY_META[modDef.rarity].labelKey)} ·{' '}
                      {t(locale, 'rl_result_mods_label')}
                    </span>
                  </span>
                  <button
                    type="button"
                    data-testid="roguelite-owned-item-detail-close"
                    aria-label={t(locale, 'close')}
                    onClick={closeInspectedDetail}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[#a6835c] bg-[#f3e4c3] text-xs font-black text-[#4a2b13] transition hover:bg-amber-100"
                  >
                    ×
                  </button>
                </div>

                <div className="flex items-center gap-2.5">
                  <div
                    className={`flex shrink-0 items-center justify-center border border-amber-500/80 bg-white/90 ${
                      compact ? 'h-10 w-10 rounded-xl p-1' : 'h-12 w-12 rounded-xl p-1.5'
                    }`}
                  >
                    <RogueliteWeaponModIcon
                      specialEffectId={modDef.specialEffectId}
                      className={compact ? 'h-7 w-7' : 'h-8 w-8'}
                    />
                  </div>
                  <h4 className={`font-black text-[#3b200c] ${compact ? 'text-sm' : 'text-base'}`}>
                    {t(locale, modDef.nameKey)}
                  </h4>
                </div>

                <p
                  className={`leading-relaxed font-semibold text-[#5c361a] ${
                    compact ? 'text-[11px]' : 'text-xs'
                  }`}
                >
                  {t(locale, modDef.descKey)}
                </p>

                {modDeltas.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {modDeltas.map((entry) => (
                      <span
                        key={entry.key}
                        className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-black ${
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

                {showGamepadDetailHint && (
                  <div
                    data-testid="roguelite-owned-item-detail-gamepad-hint"
                    className="flex justify-end border-t border-[#d6b98c]/65 pt-1.5"
                  >
                    <span className="rounded-md border border-[#b0895c]/75 bg-[#f3e4c3] px-2 py-0.5 font-mono text-[10px] font-black text-[#4a2b13]">
                      {t(locale, 'rl_shop_detail_gamepad_back', { button: cancelGlyph })}
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
