import { useEffect, useRef, useState } from 'react';
import {
  BIOME_BOSSES_BY_ID,
  BIOMES,
  BIOMES_BY_ID,
  BOSS_TROPHY_PITY_GUARANTEE,
  CORE_SPRITES,
  ELITE_TROPHY_PITY_GUARANTEE,
  getCurrencySpriteUrl,
  getTrophyDropChance,
  getTrophySpriteUrl,
  getWeaponActiveMasteryBonus,
  getWeaponMastery,
  getWeaponSpriteUrl,
  pickLocaleText,
  TROPHIES,
  type TrophyDef,
  t,
  WEAPONS,
  type WeaponId,
} from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';
import { computeEffectivePlayerCombatStats } from '@/game/systems/combatFormulas';
import {
  CrossedBladesIcon,
  CrownEliteIcon,
  ForgeHammerIcon,
  HearthFlameIcon,
  PadlockIcon,
  SpeedBootIcon,
  SynergyStarIcon,
  stripLeadingEmojiPrefix,
  TempoHourglassIcon,
  TrophyCupIcon,
} from '@/ui/components/HandDrawnIcons';
import { useDialogA11y } from '@/ui/useDialogA11y';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';
import './TrophyCabinetModal.css';

interface TrophyCabinetModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly initialTab?: 'trophies' | 'weapons';
  readonly onEquipWeapon?: (weaponId: WeaponId) => void;
  readonly onRefineWeapon?: (weaponId: WeaponId) => void;
  readonly onClose: () => void;
}

/**
 * Hand-painted dark-walnut & golden glass museum cabinet displaying:
 * - Tab 1: All 32 rare monster & boss trophies grouped by 8 biome shelves
 * - Tab 2: Chef Arsenal for inspecting, equipping, & refining all 6 handcrafted weapons
 */
export function TrophyCabinetModal({
  open,
  snapshot,
  initialTab = 'trophies',
  onEquipWeapon,
  onRefineWeapon,
  onClose,
}: TrophyCabinetModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeTab, setActiveTab] = useState<'trophies' | 'weapons'>(initialTab);
  const [selectedTrophy, setSelectedTrophy] = useState<TrophyDef | null>(null);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  useDialogA11y({ open, containerRef, onClose });

  useGamepadNavigation({
    enabled: open,
    containerRef,
    onPrevTab: () => setActiveTab((prev) => (prev === 'trophies' ? 'weapons' : 'trophies')),
    onNextTab: () => setActiveTab((prev) => (prev === 'trophies' ? 'weapons' : 'trophies')),
    onCancel: () => {
      if (selectedTrophy) {
        setSelectedTrophy(null);
      } else {
        onClose();
      }
    },
  });

  if (!open) {
    return null;
  }

  const {
    collectedTrophies,
    trophyPityCounts,
    trophyBonuses,
    weaponKillCounts,
    weaponMasteryBonuses,
    weaponRefinementMaterials,
    refinedWeapons,
    dailyFeaturedWeaponId,
    dailyFeaturedWeaponClaimed,
    currencies,
    effectiveStats,
    settings,
    locale,
  } = snapshot;
  const completedBiomeSet = new Set(trophyBonuses.completedBiomeIds);
  const damagePctText = (trophyBonuses.damageBonusPct * 100).toFixed(1).replace(/\.0$/, '');
  const pricePctText = Math.round(trophyBonuses.dishPriceBonusPct * 100);
  const masteryDamagePctText = Number((weaponMasteryBonuses.damageBonusPct * 100).toFixed(2));
  const masteryMoveSpeedPctText = Number((weaponMasteryBonuses.moveSpeedBonusPct * 100).toFixed(2));
  const refinedCount = WEAPONS.filter((w) => (refinedWeapons[w.id] ?? 0) > 0).length;

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={t(locale, 'kitchen_cabinet_short')}
      tabIndex={-1}
      data-testid="trophy-cabinet-modal"
      className="ck-modal-backdrop-enter fixed inset-0 z-40 flex items-center justify-center bg-[#120905]/82 p-1.5 backdrop-blur-sm sm:p-3 [@media(max-height:480px)]:p-1"
    >
      <div
        data-testid="trophy-cabinet-panel"
        className="ck-tc-panel ck-modal-panel-enter flex h-[min(672px,94dvh)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border-[3.5px] text-amber-50 sm:rounded-3xl [@media(max-height:480px)]:h-[94dvh]"
      >
        {/* Ornate Carved Walnut Header + Dual Tabs (Trophies | Weapons) */}
        <div className="ck-wood-header flex shrink-0 items-center justify-between gap-2 border-b-2 border-[#b47b33]/55 px-3.5 py-2 sm:px-5 sm:py-2 [@media(max-height:480px)]:px-3 [@media(max-height:480px)]:py-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <img
              src={CORE_SPRITES.stationTrophyCabinet}
              alt=""
              className="h-7 w-7 shrink-0 object-contain drop-shadow sm:h-9 sm:w-9 [@media(max-height:480px)]:h-6 [@media(max-height:480px)]:w-6"
            />
            <div
              role="tablist"
              aria-label={t(locale, 'kitchen_cabinet_short')}
              className="flex items-center gap-1.5 rounded-xl border border-[#8c5a26]/65 bg-[#1b0e07]/75 p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'trophies'}
                data-testid="cabinet-tab-trophies"
                onClick={() => setActiveTab('trophies')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-black transition sm:px-3 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[11px] ${
                  activeTab === 'trophies'
                    ? 'bg-amber-400 text-[#2b1507] shadow'
                    : 'text-amber-200/80 hover:text-amber-100'
                }`}
              >
                <TrophyCupIcon className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {stripLeadingEmojiPrefix(
                    t(locale, 'cabinet_tab_trophies', {
                      collected: trophyBonuses.collectedCount,
                      total: trophyBonuses.totalCount,
                    }),
                  )}
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'weapons'}
                data-testid="cabinet-tab-weapons"
                onClick={() => setActiveTab('weapons')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-black transition sm:px-3 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[11px] ${
                  activeTab === 'weapons'
                    ? 'bg-amber-400 text-[#2b1507] shadow'
                    : 'text-amber-200/80 hover:text-amber-100'
                }`}
              >
                <CrossedBladesIcon className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {stripLeadingEmojiPrefix(
                    t(locale, 'cabinet_tab_weapons', {
                      unlocked: snapshot.unlockedWeapons.length,
                      total: WEAPONS.length,
                    }),
                  )}
                </span>
              </button>
            </div>
            <span className="hidden truncate text-[11px] font-bold text-amber-200/75 lg:inline">
              {activeTab === 'trophies'
                ? t(locale, 'cabinet_hint_trophies')
                : t(locale, 'cabinet_hint_weapons')}
            </span>
          </div>

          <button
            type="button"
            data-testid="trophy-cabinet-close-btn"
            onClick={onClose}
            aria-label={t(locale, 'cabinet_close_aria')}
            title={t(locale, 'close_esc_title')}
            className="ck-wood-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-base leading-none font-black text-amber-100 sm:h-9 sm:w-9 sm:text-lg [@media(max-height:480px)]:h-8 [@media(max-height:480px)]:w-8"
          >
            ✕
          </button>
        </div>

        {activeTab === 'weapons' ? (
          <>
            {/* Compact Weapon Mastery Global Resonance & Refinement Summary */}
            <div
              data-testid="weapon-mastery-summary"
              className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-[#8c5a26]/45 bg-[#361f0f]/85 px-3.5 py-1.5 text-[11px] font-bold sm:px-5 sm:text-xs [@media(max-height:480px)]:px-3 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-[10px]"
            >
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="rounded-lg border border-amber-400/55 bg-amber-950/75 px-2 py-0.5 font-black text-amber-200">
                  ★ {weaponMasteryBonuses.totalStars}/{weaponMasteryBonuses.maxStars}{' '}
                  {t(locale, 'weapon_mastery_title')}
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg border border-rose-400/45 bg-rose-950/65 px-2 py-0.5 text-rose-200">
                  <CrossedBladesIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {t(locale, 'weapon_mastery_damage')} +{masteryDamagePctText}%
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg border border-sky-400/45 bg-sky-950/65 px-2 py-0.5 text-sky-200">
                  <SpeedBootIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {t(locale, 'weapon_mastery_move_speed')} +{masteryMoveSpeedPctText}%
                  </span>
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono text-[10.5px] text-amber-300/90 [@media(max-height:480px)]:text-[9.5px]">
                <span>
                  {t(locale, 'cabinet_refined_progress', {
                    count: refinedCount,
                    total: WEAPONS.length,
                  })}
                </span>
                <span>
                  3★ {weaponMasteryBonuses.masteredWeaponCount}/{WEAPONS.length}
                </span>
              </div>
            </div>

            <div
              data-testid="weapon-arsenal-panel"
              className="min-h-0 flex-1 overflow-y-auto px-3 py-2.5 sm:px-5 sm:py-3.5"
            >
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
                {WEAPONS.map((weapon) => {
                  const unlocked = snapshot.unlockedWeapons.includes(weapon.id);
                  const equipped = snapshot.equippedWeaponId === weapon.id;
                  const kills = weaponKillCounts[weapon.id] ?? 0;
                  const mastery = getWeaponMastery(kills);
                  const activeMastery = getWeaponActiveMasteryBonus(weapon.id, kills);
                  const isRefined = (refinedWeapons[weapon.id] ?? 0) > 0;
                  const hasMaterial = (weaponRefinementMaterials[weapon.id] ?? 0) > 0;
                  const isFeaturedToday = dailyFeaturedWeaponId === weapon.id;
                  const refDef = weapon.refinement;
                  const dropBoss = BIOME_BOSSES_BY_ID.get(refDef.dropBossId);
                  const dropBiome = dropBoss ? BIOMES_BY_ID.get(dropBoss.biomeId) : null;
                  const canAffordRefine =
                    currencies.greenGems >= refDef.cost.greenGems &&
                    currencies.redGems >= refDef.cost.redGems;
                  const unlockBiome = weapon.unlockByClearingBiome
                    ? BIOMES_BY_ID.get(weapon.unlockByClearingBiome)
                    : null;

                  // Real-time live effective combat stats preview for this weapon (includes current skill tree + weapon mastery + refinement)
                  const liveStats = computeEffectivePlayerCombatStats({
                    stats: effectiveStats,
                    weapon,
                    compactCone: settings.compactCone,
                    weaponActiveMasteryDamagePct: activeMastery.damageBonusPct,
                    weaponActiveMasteryRangePx: activeMastery.rangeBonusPx,
                    weaponActiveMasteryArcDeg: activeMastery.arcBonusDeg,
                    isWeaponRefined: isRefined,
                  });
                  const attacksPerSec = (1 / Math.max(0.08, liveStats.attackCooldownSec)).toFixed(
                    2,
                  );
                  const areaStatText =
                    liveStats.hitGeometry.kind === 'circle'
                      ? '360°'
                      : liveStats.hitGeometry.kind === 'corridor'
                        ? t(locale, 'cabinet_width_px', {
                            width: liveStats.hitGeometry.corridorHalfWidth * 2,
                          })
                        : `${Math.round(liveStats.attackArcDeg)}°`;

                  const activeBonusParts: string[] = [];
                  if (activeMastery.damageBonusPct > 0) {
                    activeBonusParts.push(
                      t(locale, 'cabinet_bonus_damage', {
                        pct: Number((activeMastery.damageBonusPct * 100).toFixed(1)),
                      }),
                    );
                  }
                  if (activeMastery.rangeBonusPx > 0) {
                    activeBonusParts.push(
                      t(locale, 'cabinet_bonus_range', { px: activeMastery.rangeBonusPx }),
                    );
                  }
                  if (activeMastery.arcBonusDeg > 0) {
                    activeBonusParts.push(
                      t(locale, 'cabinet_bonus_arc', { deg: activeMastery.arcBonusDeg }),
                    );
                  }
                  const weaponDisplayName = isRefined
                    ? pickLocaleText(locale, refDef.refinedTitleZh, refDef.refinedTitle)
                    : pickLocaleText(locale, weapon.nameZh, weapon.name);
                  const materialName = pickLocaleText(
                    locale,
                    refDef.materialNameZh,
                    refDef.materialName,
                  );
                  const refinedDesc = pickLocaleText(
                    locale,
                    refDef.refinedDescZh,
                    refDef.refinedDesc,
                  );
                  const masteryTierLabel = pickLocaleText(
                    locale,
                    mastery.tierLabelZh,
                    mastery.tierLabel,
                  );

                  const iconFrameStyle = isRefined
                    ? 'ck-tc-frame-refined'
                    : mastery.frameTone === 'gold'
                      ? 'ck-tc-frame-gold'
                      : mastery.frameTone === 'silver'
                        ? 'ck-tc-frame-silver'
                        : mastery.frameTone === 'bronze'
                          ? 'ck-tc-frame-bronze'
                          : 'ck-tc-frame-default';
                  const badgeStyle =
                    mastery.frameTone === 'gold'
                      ? 'border-amber-300 bg-gradient-to-r from-amber-300 to-yellow-200 text-[#5c2d06]'
                      : mastery.frameTone === 'silver'
                        ? 'border-slate-300 bg-gradient-to-r from-slate-200 to-slate-100 text-[#1e293b]'
                        : mastery.frameTone === 'bronze'
                          ? 'border-orange-400/80 bg-gradient-to-r from-amber-200 to-orange-200 text-[#7c2d12]'
                          : 'border-[#6e4621]/80 bg-[#241309] text-amber-200/75';
                  const progressBarFill =
                    mastery.frameTone === 'gold'
                      ? 'bg-gradient-to-r from-amber-400 to-yellow-300'
                      : mastery.frameTone === 'silver'
                        ? 'bg-gradient-to-r from-slate-300 to-slate-100'
                        : mastery.frameTone === 'bronze'
                          ? 'bg-gradient-to-r from-amber-500 to-orange-400'
                          : 'bg-amber-500/85';
                  const progressPct = Math.round(mastery.progressRatio * 100);

                  return (
                    <div
                      key={weapon.id}
                      data-testid={`weapon-card-${weapon.id}`}
                      data-mastery-stars={String(mastery.stars)}
                      data-refined={isRefined ? 'true' : 'false'}
                      className={`flex flex-col justify-between gap-2 rounded-2xl border-2 p-3 ${
                        equipped
                          ? 'ck-tc-wcard-equipped'
                          : isRefined
                            ? 'ck-tc-wcard-refined'
                            : unlocked
                              ? 'ck-tc-wcard-unlocked'
                              : 'ck-tc-wcard-locked'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`relative flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border-2 p-1.5 ${iconFrameStyle}`}
                        >
                          <img
                            src={getWeaponSpriteUrl(weapon.id)}
                            alt={pickLocaleText(locale, weapon.nameZh, weapon.name)}
                            className={`h-full w-full object-contain ${
                              unlocked ? 'drop-shadow' : 'opacity-40 grayscale'
                            }`}
                          />
                          {isRefined && (
                            <span className="absolute -top-1.5 -left-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-amber-200 bg-amber-400 text-[10px] font-black text-[#4a2104] shadow">
                              ✦
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <span className="truncate text-sm font-black text-amber-100">
                              {weapon.icon} {weaponDisplayName}
                            </span>
                            <div className="flex shrink-0 flex-wrap items-center gap-1">
                              {isFeaturedToday && (
                                <span
                                  data-testid={`weapon-featured-badge-${weapon.id}`}
                                  title={
                                    dailyFeaturedWeaponClaimed
                                      ? t(locale, 'cabinet_featured_claimed_title')
                                      : t(locale, 'cabinet_featured_unclaimed_title')
                                  }
                                  className="inline-flex items-center gap-0.5 rounded-full border border-orange-300/80 bg-gradient-to-r from-orange-500 to-amber-500 px-1.5 py-0.5 text-[9.5px] leading-none font-black text-white shadow-sm"
                                >
                                  <HearthFlameIcon className="h-3 w-3 shrink-0" />
                                  <span>{t(locale, 'weapon_featured_today')} +35%</span>
                                </span>
                              )}
                              {isRefined && (
                                <span
                                  data-testid={`weapon-refined-badge-${weapon.id}`}
                                  className="rounded-full border border-amber-200 bg-gradient-to-r from-amber-300 to-yellow-200 px-1.5 py-0.5 text-[9.5px] leading-none font-black text-[#4a2104]"
                                >
                                  {t(locale, 'weapon_refined_badge')}
                                </span>
                              )}
                              <span
                                data-testid={`weapon-mastery-badge-${weapon.id}`}
                                className={`rounded-full border px-1.5 py-0.5 text-[10px] leading-none font-black ${badgeStyle}`}
                              >
                                {mastery.stars > 0 ? masteryTierLabel : `0★ ${masteryTierLabel}`}
                              </span>
                              {equipped && (
                                <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-[#2b1507]">
                                  {t(locale, 'cabinet_equipped_badge')}
                                </span>
                              )}
                            </div>
                          </div>
                          <p className="mt-0.5 text-[11px] font-bold text-amber-200/75">
                            {pickLocaleText(locale, weapon.taglineZh, weapon.tagline)}
                          </p>
                          {/* Live Effective Stats Comparison Strip */}
                          <div
                            data-testid={`weapon-live-stats-${weapon.id}`}
                            className="mt-1.5 grid grid-cols-4 gap-1 rounded-lg border border-[#7c4d21]/55 bg-[#180c05]/80 px-1.5 py-1 text-center text-[10px] font-bold"
                          >
                            <div>
                              <div className="text-[9px] text-amber-200/60">
                                {t(locale, 'cabinet_stat_damage')}
                              </div>
                              <div className="font-mono font-black text-rose-300">
                                {liveStats.damage}
                              </div>
                            </div>
                            <div>
                              <div className="text-[9px] text-amber-200/60">
                                {t(locale, 'cabinet_stat_speed')}
                              </div>
                              <div className="font-mono font-black text-sky-300">
                                {attacksPerSec}/s
                              </div>
                            </div>
                            <div>
                              <div className="text-[9px] text-amber-200/60">
                                {t(locale, 'cabinet_stat_range')}
                              </div>
                              <div className="font-mono font-black text-amber-300">
                                {liveStats.attackRange}
                              </div>
                            </div>
                            <div>
                              <div className="text-[9px] text-amber-200/60">
                                {t(locale, 'cabinet_stat_area')}
                              </div>
                              <div className="font-mono font-black text-emerald-300">
                                {areaStatText}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl border border-[#7c4d21]/60 bg-[#1d1007]/85 px-2.5 py-1.5 text-[11px] leading-snug text-amber-100/90">
                        <span className="font-black text-amber-300">
                          {locale === 'en'
                            ? `[${weapon.passiveName}]`
                            : `【${weapon.passiveNameZh}】`}
                        </span>{' '}
                        {pickLocaleText(locale, weapon.passiveDescZh, weapon.passiveDesc)}
                      </div>

                      {/* Weapon Mastery Kill Progress Bar + Equipped-Only Mastery Bonus */}
                      <div className="flex flex-col gap-1 px-0.5">
                        <div className="flex items-center justify-between text-[10px] font-bold text-amber-200/80">
                          <span>{t(locale, 'weapon_mastery_kills')}</span>
                          <span className="font-mono text-amber-200">
                            {mastery.nextThreshold !== null
                              ? `${mastery.kills} / ${mastery.nextThreshold}`
                              : `${mastery.kills} · ${t(locale, 'weapon_mastery_max')}`}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-amber-950/90">
                          <div
                            className={`h-full rounded-full transition-all ${progressBarFill}`}
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px] font-bold">
                          <span className="text-amber-200/70">
                            {t(locale, 'weapon_active_mastery_label')}
                          </span>
                          <span
                            className={
                              activeBonusParts.length > 0 ? 'text-emerald-300' : 'text-amber-200/50'
                            }
                          >
                            {activeBonusParts.length > 0
                              ? activeBonusParts.join(' · ')
                              : t(locale, 'cabinet_per_star', {
                                  desc: pickLocaleText(
                                    locale,
                                    weapon.masteryPerStar.perStarDescZh,
                                    weapon.masteryPerStar.perStarDesc,
                                  ),
                                })}
                          </span>
                        </div>
                      </div>

                      {/* Weapon Refinement Section */}
                      <div
                        data-testid={`weapon-refinement-box-${weapon.id}`}
                        className={`rounded-xl border px-2.5 py-1.5 text-[10.5px] leading-snug ${
                          isRefined
                            ? 'border-amber-400/65 bg-amber-950/45 text-amber-100'
                            : hasMaterial
                              ? 'border-yellow-400/70 bg-gradient-to-r from-amber-950/80 to-orange-950/75 text-amber-100'
                              : 'border-[#6e4621]/55 bg-[#170b05]/80 text-amber-200/75'
                        }`}
                      >
                        {isRefined ? (
                          <div>
                            <span className="font-black text-amber-300">
                              {t(locale, 'cabinet_refined_awake_prefix', {
                                title: pickLocaleText(
                                  locale,
                                  refDef.refinedTitleZh,
                                  refDef.refinedTitle,
                                ),
                              })}
                            </span>
                            {refinedDesc}
                          </div>
                        ) : hasMaterial ? (
                          <div className="flex flex-col gap-1.5">
                            <div>
                              <span className="inline-flex items-center gap-1 font-black text-yellow-300">
                                <SynergyStarIcon className="h-3 w-3 shrink-0" />
                                <span>
                                  {stripLeadingEmojiPrefix(
                                    t(locale, 'cabinet_material_owned_prefix', {
                                      material: materialName,
                                    }),
                                  )}
                                </span>
                              </span>
                              {refinedDesc}
                            </div>
                            {unlocked ? (
                              <button
                                type="button"
                                data-testid={`refine-weapon-btn-${weapon.id}`}
                                disabled={!canAffordRefine}
                                onClick={() => onRefineWeapon?.(weapon.id)}
                                className={`flex w-full items-center justify-center gap-2 rounded-lg py-1.5 text-xs font-black transition ${
                                  canAffordRefine
                                    ? 'ck-gold-btn active:scale-[0.99]'
                                    : 'cursor-not-allowed border border-[#6e4621] bg-[#2a170b] text-amber-200/55'
                                }`}
                              >
                                <span className="inline-flex items-center gap-1">
                                  <ForgeHammerIcon className="h-3.5 w-3.5 shrink-0" />
                                  <span>{t(locale, 'weapon_refine_btn')}</span>
                                </span>
                                <span className="inline-flex items-center gap-0.5 font-mono">
                                  <img
                                    src={getCurrencySpriteUrl('greenGems')}
                                    alt=""
                                    className="h-3.5 w-3.5 object-contain"
                                  />
                                  <span
                                    className={
                                      currencies.greenGems >= refDef.cost.greenGems
                                        ? 'text-emerald-900'
                                        : 'text-rose-400'
                                    }
                                  >
                                    {refDef.cost.greenGems}
                                  </span>
                                </span>
                                <span className="inline-flex items-center gap-0.5 font-mono">
                                  <img
                                    src={getCurrencySpriteUrl('redGems')}
                                    alt=""
                                    className="h-3.5 w-3.5 object-contain"
                                  />
                                  <span
                                    className={
                                      currencies.redGems >= refDef.cost.redGems
                                        ? 'text-rose-900'
                                        : 'text-rose-400'
                                    }
                                  >
                                    {refDef.cost.redGems}
                                  </span>
                                </span>
                              </button>
                            ) : (
                              <div className="text-[10px] font-bold text-amber-300/85">
                                {t(locale, 'cabinet_unlock_to_refine')}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div>
                            <span className="inline-flex items-center gap-1 font-black text-amber-300/90">
                              <ForgeHammerIcon className="h-3 w-3 shrink-0" />
                              <span>
                                {stripLeadingEmojiPrefix(
                                  t(locale, 'cabinet_material_label', { material: materialName }),
                                )}
                              </span>
                            </span>
                            <span className="text-amber-200/65">
                              {t(locale, 'cabinet_material_drop_hint', {
                                biome: dropBiome
                                  ? pickLocaleText(locale, dropBiome.nameZh, dropBiome.name)
                                  : '',
                                boss: dropBoss
                                  ? pickLocaleText(locale, dropBoss.nameZh, dropBoss.name)
                                  : t(locale, 'cabinet_default_boss'),
                              })}
                            </span>
                            <div className="mt-0.5 text-[10px] text-amber-200/60">
                              {t(locale, 'cabinet_awake_effect', { desc: refinedDesc })}
                            </div>
                          </div>
                        )}
                      </div>

                      {unlocked ? (
                        equipped ? (
                          <div
                            data-testid={`equip-weapon-btn-${weapon.id}`}
                            className="w-full rounded-xl border border-emerald-400/60 bg-emerald-950/65 py-1.5 text-center text-xs font-black text-emerald-200"
                          >
                            {t(locale, 'cabinet_currently_equipped')}
                          </div>
                        ) : (
                          <button
                            type="button"
                            data-testid={`equip-weapon-btn-${weapon.id}`}
                            onClick={() => onEquipWeapon?.(weapon.id)}
                            className="ck-gold-btn inline-flex w-full items-center justify-center gap-1 rounded-xl py-1.5 text-xs font-black transition active:scale-[0.99]"
                          >
                            <CrossedBladesIcon className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              {stripLeadingEmojiPrefix(
                                t(locale, 'cabinet_equip_weapon', { name: weaponDisplayName }),
                              )}
                            </span>
                          </button>
                        )
                      ) : (
                        <div className="inline-flex w-full items-center justify-center gap-1 rounded-xl border border-[#6e4621] bg-[#2a170b] py-1.5 text-center text-[11px] font-bold text-amber-200/70">
                          <PadlockIcon className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {stripLeadingEmojiPrefix(
                              t(locale, 'cabinet_unlock_biome_hint', {
                                biome: unlockBiome
                                  ? pickLocaleText(locale, unlockBiome.nameZh, unlockBiome.name)
                                  : t(locale, 'cabinet_default_biome'),
                              }),
                            )}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Active Global Micro-Bonuses Ribbon */}
            <div
              data-testid="trophy-cabinet-bonuses"
              className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-[#8c5a26]/45 bg-[#361f0f]/85 px-3.5 py-1.5 text-[11px] font-bold sm:px-5 sm:py-1.5 sm:text-xs [@media(max-height:480px)]:px-3 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-[10px]"
            >
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/45 bg-amber-950/75 px-2 py-0.5 text-amber-200">
                  <CrossedBladesIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {stripLeadingEmojiPrefix(
                      t(locale, 'cabinet_trophy_damage_bonus', { pct: damagePctText }),
                    )}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/45 bg-emerald-950/70 px-2 py-0.5 text-emerald-200">
                  <img
                    src={getCurrencySpriteUrl('gold')}
                    alt=""
                    className="h-3.5 w-3.5 shrink-0 object-contain"
                  />
                  <span>
                    {stripLeadingEmojiPrefix(
                      t(locale, 'cabinet_trophy_price_bonus', { pct: pricePctText }),
                    )}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg border border-sky-400/45 bg-sky-950/70 px-2 py-0.5 text-sky-200">
                  <TempoHourglassIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {stripLeadingEmojiPrefix(
                      t(locale, 'cabinet_trophy_duration_bonus', {
                        sec: trophyBonuses.runDurationBonusSec,
                      }),
                    )}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg border border-orange-400/45 bg-orange-950/70 px-2 py-0.5 text-orange-200">
                  <HearthFlameIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {stripLeadingEmojiPrefix(
                      t(locale, 'cabinet_trophy_kitchen_bonus', {
                        cookPct: Math.round(trophyBonuses.cookSpeedBonusPct * 100),
                        servePct: Math.round(trophyBonuses.serveSpeedBonusPct * 100),
                      }),
                    )}
                  </span>
                </span>
              </div>
              <div className="font-mono text-[10.5px] text-amber-300/90 [@media(max-height:480px)]:text-[9.5px]">
                {t(locale, 'cabinet_active_sets', {
                  completed: trophyBonuses.completedBiomeCount,
                  total: trophyBonuses.totalBiomeCount,
                })}
              </div>
            </div>

            {/* 8 Biome Museum Shelves Grid */}
            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2 sm:px-4 sm:py-2.5 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-2">
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2 sm:gap-2.5">
                {BIOMES.map((biome) => {
                  const shelfTrophies = TROPHIES.filter((tr) => tr.biomeId === biome.id);
                  const ownedCount = shelfTrophies.filter(
                    (tr) => (collectedTrophies[tr.id] ?? 0) > 0,
                  ).length;
                  const isBiomeComplete = completedBiomeSet.has(biome.id);

                  return (
                    <section
                      key={biome.id}
                      data-testid={`trophy-shelf-${biome.id}`}
                      data-complete={isBiomeComplete ? 'true' : 'false'}
                      className={`relative overflow-hidden rounded-2xl border-2 p-2 shadow-inner transition sm:p-2.5 ${
                        isBiomeComplete ? 'ck-tc-shelf-complete' : 'ck-tc-shelf-default'
                      }`}
                    >
                      {/* Shelf Title Row */}
                      <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-[#8c5a26]/40 pb-1">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span
                            className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-[#1a0d06]"
                            style={{ backgroundColor: biome.palette.accent }}
                          />
                          <h3 className="truncate text-xs font-black text-amber-100">
                            {pickLocaleText(locale, biome.nameZh, biome.name)}
                          </h3>
                          {isBiomeComplete && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-amber-300/75 bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-black text-amber-200">
                              <SynergyStarIcon className="h-2.5 w-2.5 shrink-0" />
                              <span>
                                {stripLeadingEmojiPrefix(t(locale, 'cabinet_set_active_badge'))}
                              </span>
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 font-mono text-[10px] font-black text-amber-300/90">
                          {ownedCount}/{shelfTrophies.length}
                        </span>
                      </div>

                      {/* 4 Velvet Pedestal Slots (3 Elites + 1 Boss) */}
                      <div className="grid grid-cols-4 gap-1.5">
                        {shelfTrophies.map((trophy) => {
                          const count = collectedTrophies[trophy.id] ?? 0;
                          const collected = count > 0;
                          const isBoss = trophy.sourceKind === 'boss';
                          const isPicked = selectedTrophy?.id === trophy.id;
                          const missCount = trophyPityCounts[trophy.id] ?? 0;
                          const nextPct = (getTrophyDropChance(trophy.sourceKind, missCount) * 100)
                            .toFixed(1)
                            .replace(/\.0$/, '');
                          const trophyName = pickLocaleText(locale, trophy.nameZh, trophy.name);
                          const trophySource = pickLocaleText(
                            locale,
                            trophy.sourceNameZh,
                            trophy.sourceName,
                          );

                          return (
                            <button
                              key={trophy.id}
                              type="button"
                              aria-pressed={isPicked}
                              data-testid={`trophy-slot-${trophy.id}`}
                              data-collected={collected ? 'true' : 'false'}
                              onClick={() => setSelectedTrophy(trophy)}
                              title={
                                collected
                                  ? `${trophyName} (${trophySource})`
                                  : t(locale, 'cabinet_trophy_uncollected_title', {
                                      source: trophySource,
                                      pct: nextPct,
                                    })
                              }
                              className={`group relative flex flex-col items-center rounded-xl border p-1 text-center transition sm:p-1.5 ${
                                isPicked
                                  ? 'ck-tc-slot-picked'
                                  : collected
                                    ? isBoss
                                      ? 'ck-tc-slot-boss'
                                      : 'ck-tc-slot-elite'
                                    : 'ck-tc-slot-locked'
                              }`}
                            >
                              {isBoss && (
                                <span className="absolute top-0.5 right-0.5 inline-flex items-center">
                                  <CrownEliteIcon className="h-3 w-3 shrink-0" />
                                </span>
                              )}

                              <div
                                className={`relative flex h-10 w-10 items-center justify-center rounded-lg sm:h-11 sm:w-11 ${
                                  collected ? (isBoss ? 'ck-tc-halo-boss' : 'ck-tc-halo-elite') : ''
                                }`}
                              >
                                <img
                                  src={getTrophySpriteUrl(trophy.id)}
                                  alt={
                                    collected
                                      ? trophyName
                                      : t(locale, 'cabinet_trophy_uncollected_alt')
                                  }
                                  className={`h-9 w-9 object-contain transition-transform duration-200 sm:h-10 sm:w-10 ${
                                    collected
                                      ? 'drop-shadow-[0_3px_6px_rgba(0,0,0,0.6)] group-hover:scale-110'
                                      : 'opacity-30 brightness-0 invert-[0.15]'
                                  }`}
                                />
                              </div>

                              <div
                                className={`mt-0.5 w-full truncate text-[9.5px] font-black leading-tight ${
                                  collected ? 'text-amber-100' : 'text-amber-200/45'
                                }`}
                              >
                                {collected ? trophyName : '???'}
                              </div>
                              <div className="w-full truncate text-[8.5px] font-bold text-amber-300/65">
                                {collected
                                  ? isBoss
                                    ? t(locale, 'cabinet_trophy_boss_owned')
                                    : t(locale, 'cabinet_trophy_elite_owned')
                                  : isBoss
                                    ? t(locale, 'cabinet_trophy_boss_drop')
                                    : t(locale, 'cabinet_trophy_elite_drop')}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Carved oak shelf ledge highlight */}
                      <div
                        aria-hidden="true"
                        className="ck-tc-shelf-ledge mt-1.5 h-1 w-full rounded-full opacity-75"
                      />
                    </section>
                  );
                })}
              </div>
            </div>

            {/* Bottom Museum Plaque Detail Bar */}
            <div
              data-testid="trophy-cabinet-detail"
              className="flex shrink-0 items-center justify-between gap-3 border-t-2 border-[#8c5a26]/55 bg-[#29160a] px-4 py-2 text-xs sm:px-5 sm:py-2.5 [@media(max-height:480px)]:py-1.5"
            >
              {selectedTrophy ? (
                (() => {
                  const owned = collectedTrophies[selectedTrophy.id] ?? 0;
                  const collected = owned > 0;
                  const missCount = trophyPityCounts[selectedTrophy.id] ?? 0;
                  const pityCap =
                    selectedTrophy.sourceKind === 'boss'
                      ? BOSS_TROPHY_PITY_GUARANTEE
                      : ELITE_TROPHY_PITY_GUARANTEE;
                  const dropPct = (getTrophyDropChance(selectedTrophy.sourceKind, missCount) * 100)
                    .toFixed(1)
                    .replace(/\.0$/, '');
                  const setActive = completedBiomeSet.has(selectedTrophy.biomeId);
                  return (
                    <>
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <img
                          src={getTrophySpriteUrl(selectedTrophy.id)}
                          alt=""
                          className={`h-10 w-10 shrink-0 object-contain ${
                            collected ? 'drop-shadow' : 'opacity-35 brightness-0 invert-[0.15]'
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-black text-amber-200">
                              {collected
                                ? pickLocaleText(locale, selectedTrophy.nameZh, selectedTrophy.name)
                                : t(locale, 'cabinet_detail_uncollected')}
                            </span>
                            <span className="rounded border border-amber-400/35 bg-amber-950/70 px-1.5 py-0.5 text-[10px] font-bold text-amber-200/90">
                              {t(locale, 'cabinet_detail_source', {
                                source: pickLocaleText(
                                  locale,
                                  selectedTrophy.sourceNameZh,
                                  selectedTrophy.sourceName,
                                ),
                              })}
                            </span>
                            <span
                              className={`inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                                setActive
                                  ? 'border-emerald-400/45 bg-emerald-950/65 text-emerald-200'
                                  : 'border-amber-500/35 bg-[#3a2210] text-amber-200/80'
                              }`}
                            >
                              {setActive ? (
                                <>
                                  <SynergyStarIcon className="h-2.5 w-2.5 shrink-0" />
                                  <span>
                                    {stripLeadingEmojiPrefix(t(locale, 'cabinet_detail_set_done'))}
                                  </span>
                                </>
                              ) : (
                                <span>{t(locale, 'cabinet_detail_set_pending')}</span>
                              )}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-amber-100/80">
                            {collected
                              ? `${pickLocaleText(locale, selectedTrophy.flavorZh, selectedTrophy.flavor)} (${t(locale, 'cabinet_detail_owned_count', { count: owned })})`
                              : t(locale, 'cabinet_detail_drop_pity', {
                                  pct: dropPct,
                                  miss: Math.min(missCount, pityCap - 1),
                                  cap: pityCap,
                                })}
                          </p>
                        </div>
                      </div>
                    </>
                  );
                })()
              ) : (
                <div className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] font-bold text-amber-200/80">
                  <span>{t(locale, 'cabinet_detail_empty_hint')}</span>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
