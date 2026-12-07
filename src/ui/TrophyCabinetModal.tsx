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
  TROPHIES,
  type TrophyDef,
  t,
  WEAPONS,
  type WeaponId,
} from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';
import { computeEffectivePlayerCombatStats } from '@/game/systems/combatFormulas';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';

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
 * - Tab 2: Chef Arsenal ("大厨兵器架") for inspecting, equipping, & refining all 6 handcrafted weapons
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
      data-testid="trophy-cabinet-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#120905]/82 p-1.5 backdrop-blur-sm sm:p-3 [@media(max-height:480px)]:p-1"
    >
      <div
        data-testid="trophy-cabinet-panel"
        className="flex h-[min(672px,94dvh)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border-[3.5px] border-[#6b3c18] bg-gradient-to-b from-[#2b180c] via-[#221208] to-[#1a0d06] text-amber-50 shadow-[0_24px_70px_rgba(0,0,0,0.78)] sm:rounded-3xl [@media(max-height:480px)]:h-[94dvh]"
      >
        {/* Ornate Carved Walnut Header + Dual Tabs (Trophies | Weapons) */}
        <div className="ck-wood-header flex shrink-0 items-center justify-between gap-2 border-b-2 border-[#b47b33]/55 px-3.5 py-2 sm:px-5 sm:py-2 [@media(max-height:480px)]:px-3 [@media(max-height:480px)]:py-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <img
              src={CORE_SPRITES.stationTrophyCabinet}
              alt=""
              className="h-7 w-7 shrink-0 object-contain drop-shadow sm:h-9 sm:w-9 [@media(max-height:480px)]:h-6 [@media(max-height:480px)]:w-6"
            />
            <div className="flex items-center gap-1.5 rounded-xl border border-[#8c5a26]/65 bg-[#1b0e07]/75 p-0.5">
              <button
                type="button"
                data-testid="cabinet-tab-trophies"
                onClick={() => setActiveTab('trophies')}
                className={`rounded-lg px-2.5 py-1 text-xs font-black transition sm:px-3 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[11px] ${
                  activeTab === 'trophies'
                    ? 'bg-amber-400 text-[#2b1507] shadow'
                    : 'text-amber-200/80 hover:text-amber-100'
                }`}
              >
                🏆 奇珍 ({trophyBonuses.collectedCount}/{trophyBonuses.totalCount})
              </button>
              <button
                type="button"
                data-testid="cabinet-tab-weapons"
                onClick={() => setActiveTab('weapons')}
                className={`rounded-lg px-2.5 py-1 text-xs font-black transition sm:px-3 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[11px] ${
                  activeTab === 'weapons'
                    ? 'bg-amber-400 text-[#2b1507] shadow'
                    : 'text-amber-200/80 hover:text-amber-100'
                }`}
              >
                ⚔️ 兵器架 ({snapshot.unlockedWeapons.length}/{WEAPONS.length})
              </button>
            </div>
            <span className="hidden truncate text-[11px] font-bold text-amber-200/75 lg:inline">
              {activeTab === 'trophies'
                ? '集齐单区全部 4 件奇珍可点亮金框并激活区域套装加成'
                : '自由切换 6 把特色厨具兵器 · 提升专属精通并精炼觉醒普攻样式'}
            </span>
          </div>

          <button
            type="button"
            data-testid="trophy-cabinet-close-btn"
            onClick={onClose}
            aria-label="关闭奇珍展示柜"
            title="关闭 (Esc)"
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
                <span className="rounded-lg border border-rose-400/45 bg-rose-950/65 px-2 py-0.5 text-rose-200">
                  ⚔️ {t(locale, 'weapon_mastery_damage')} +{masteryDamagePctText}%
                </span>
                <span className="rounded-lg border border-sky-400/45 bg-sky-950/65 px-2 py-0.5 text-sky-200">
                  👟 {t(locale, 'weapon_mastery_move_speed')} +{masteryMoveSpeedPctText}%
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono text-[10.5px] text-amber-300/90 [@media(max-height:480px)]:text-[9.5px]">
                <span>
                  ✦ 精炼 {refinedCount}/{WEAPONS.length}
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
                        ? `宽 ${liveStats.hitGeometry.corridorHalfWidth * 2}px`
                        : `${Math.round(liveStats.attackArcDeg)}°`;

                  const activeBonusParts: string[] = [];
                  if (activeMastery.damageBonusPct > 0) {
                    activeBonusParts.push(
                      `伤害 +${Number((activeMastery.damageBonusPct * 100).toFixed(1))}%`,
                    );
                  }
                  if (activeMastery.rangeBonusPx > 0) {
                    activeBonusParts.push(`射程 +${activeMastery.rangeBonusPx}px`);
                  }
                  if (activeMastery.arcBonusDeg > 0) {
                    activeBonusParts.push(`扇角 +${activeMastery.arcBonusDeg}°`);
                  }

                  const iconFrameStyle = isRefined
                    ? 'border-amber-300 bg-gradient-to-b from-[#5e3810] via-[#41240a] to-[#261406] shadow-[0_0_16px_rgba(251,191,36,0.52)]'
                    : mastery.frameTone === 'gold'
                      ? 'border-amber-300 bg-gradient-to-b from-[#4c3310] to-[#261606] shadow-[0_0_12px_rgba(251,191,36,0.35)]'
                      : mastery.frameTone === 'silver'
                        ? 'border-slate-300 bg-gradient-to-b from-[#334155] to-[#1e293b] shadow-[0_0_10px_rgba(203,213,225,0.28)]'
                        : mastery.frameTone === 'bronze'
                          ? 'border-amber-600 bg-gradient-to-b from-[#452411] to-[#231107] shadow-[0_0_8px_rgba(217,119,6,0.25)]'
                          : 'border-[#8c5a26]/70 bg-[#1a0d06]/85';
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
                          ? 'border-amber-400 bg-gradient-to-b from-[#4f2f14] via-[#3c220e] to-[#2c1709] shadow-[0_0_20px_rgba(251,191,36,0.25)]'
                          : isRefined
                            ? 'border-amber-400/75 bg-gradient-to-b from-[#3d230e] to-[#261409] shadow-[0_0_14px_rgba(251,191,36,0.16)]'
                            : unlocked
                              ? 'border-[#7a4b21] bg-[#2e1a0d]/95'
                              : 'border-[#573619]/75 bg-[#1f1209]/85 opacity-75'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`relative flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border-2 p-1.5 ${iconFrameStyle}`}
                        >
                          <img
                            src={getWeaponSpriteUrl(weapon.id)}
                            alt={weapon.nameZh}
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
                              {weapon.icon} {isRefined ? refDef.refinedTitleZh : weapon.nameZh}
                            </span>
                            <div className="flex shrink-0 flex-wrap items-center gap-1">
                              {isFeaturedToday && (
                                <span
                                  data-testid={`weapon-featured-badge-${weapon.id}`}
                                  title={
                                    dailyFeaturedWeaponClaimed
                                      ? '今日趁手神兵：本局精通获取 +35%（今日首战香料袋已领）'
                                      : '今日趁手神兵：携此兵器出征精通获取 +35%，首战满10杀或通关额外 +1 香料袋！'
                                  }
                                  className="rounded-full border border-orange-300/80 bg-gradient-to-r from-orange-500 to-amber-500 px-1.5 py-0.5 text-[9.5px] leading-none font-black text-white shadow-sm"
                                >
                                  🔥 {t(locale, 'weapon_featured_today')} +35%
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
                                {mastery.stars > 0
                                  ? mastery.tierLabelZh
                                  : `0★ ${mastery.tierLabelZh}`}
                              </span>
                              {equipped && (
                                <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-[#2b1507]">
                                  ✓ 已装备
                                </span>
                              )}
                            </div>
                          </div>
                          <p className="mt-0.5 text-[11px] font-bold text-amber-200/75">
                            {weapon.taglineZh}
                          </p>
                          {/* Live Effective Stats Comparison Strip */}
                          <div
                            data-testid={`weapon-live-stats-${weapon.id}`}
                            className="mt-1.5 grid grid-cols-4 gap-1 rounded-lg border border-[#7c4d21]/55 bg-[#180c05]/80 px-1.5 py-1 text-center text-[10px] font-bold"
                          >
                            <div>
                              <div className="text-[9px] text-amber-200/60">伤害</div>
                              <div className="font-mono font-black text-rose-300">
                                {liveStats.damage}
                              </div>
                            </div>
                            <div>
                              <div className="text-[9px] text-amber-200/60">攻速</div>
                              <div className="font-mono font-black text-sky-300">
                                {attacksPerSec}/s
                              </div>
                            </div>
                            <div>
                              <div className="text-[9px] text-amber-200/60">射程</div>
                              <div className="font-mono font-black text-amber-300">
                                {liveStats.attackRange}
                              </div>
                            </div>
                            <div>
                              <div className="text-[9px] text-amber-200/60">范围</div>
                              <div className="font-mono font-black text-emerald-300">
                                {areaStatText}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl border border-[#7c4d21]/60 bg-[#1d1007]/85 px-2.5 py-1.5 text-[11px] leading-snug text-amber-100/90">
                        <span className="font-black text-amber-300">
                          【{weapon.passiveNameZh}】
                        </span>{' '}
                        {weapon.passiveDescZh}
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
                              : `每星：${weapon.masteryPerStar.perStarDescZh}`}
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
                              ✦ 精炼觉醒【{refDef.refinedTitleZh}】：
                            </span>
                            {refDef.refinedDescZh}
                          </div>
                        ) : hasMaterial ? (
                          <div className="flex flex-col gap-1.5">
                            <div>
                              <span className="font-black text-yellow-300">
                                ✨ 已持秘材「{refDef.materialNameZh}」：
                              </span>
                              {refDef.refinedDescZh}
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
                                <span>⚒️ {t(locale, 'weapon_refine_btn')}</span>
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
                                解锁该兵器后即可精炼觉醒
                              </div>
                            )}
                          </div>
                        ) : (
                          <div>
                            <span className="font-black text-amber-300/90">
                              ⚒️ 精炼秘材「{refDef.materialNameZh}」
                            </span>
                            <span className="text-amber-200/65">
                              （击败「{dropBiome?.nameZh ?? ''} · {dropBoss?.nameZh ?? '指定头领'}
                              」极低概率掉落）
                            </span>
                            <div className="mt-0.5 text-[10px] text-amber-200/60">
                              觉醒效果：{refDef.refinedDescZh}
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
                            ✓ 当前正在使用
                          </div>
                        ) : (
                          <button
                            type="button"
                            data-testid={`equip-weapon-btn-${weapon.id}`}
                            onClick={() => onEquipWeapon?.(weapon.id)}
                            className="ck-gold-btn w-full rounded-xl py-1.5 text-xs font-black transition active:scale-[0.99]"
                          >
                            ⚔️ 装备 {isRefined ? refDef.refinedTitleZh : weapon.nameZh}
                          </button>
                        )
                      ) : (
                        <div className="rounded-xl border border-[#6e4621] bg-[#2a170b] py-1.5 text-center text-[11px] font-bold text-amber-200/70">
                          🔒 通关「{unlockBiome?.nameZh ?? '指定区域'}」第 4 层解锁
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
                <span className="rounded-lg border border-amber-400/45 bg-amber-950/75 px-2 py-0.5 text-amber-200">
                  ⚔️ 普攻伤害 +{damagePctText}%
                </span>
                <span className="rounded-lg border border-emerald-400/45 bg-emerald-950/70 px-2 py-0.5 text-emerald-200">
                  🪙 全菜售价 +{pricePctText}%
                </span>
                <span className="rounded-lg border border-sky-400/45 bg-sky-950/70 px-2 py-0.5 text-sky-200">
                  ⏱ 探险时长 +{trophyBonuses.runDurationBonusSec}s
                </span>
                <span className="rounded-lg border border-orange-400/45 bg-orange-950/70 px-2 py-0.5 text-orange-200">
                  🔥 烹煮 +{Math.round(trophyBonuses.cookSpeedBonusPct * 100)}% · 上菜 +
                  {Math.round(trophyBonuses.serveSpeedBonusPct * 100)}%
                </span>
              </div>
              <div className="font-mono text-[10.5px] text-amber-300/90 [@media(max-height:480px)]:text-[9.5px]">
                已激活套装 {trophyBonuses.completedBiomeCount}/{trophyBonuses.totalBiomeCount} 区
              </div>
            </div>

            {/* 8 Biome Museum Shelves Grid */}
            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2 sm:px-4 sm:py-2.5 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-2">
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2 sm:gap-2.5">
                {BIOMES.map((biome) => {
                  const shelfTrophies = TROPHIES.filter((t) => t.biomeId === biome.id);
                  const ownedCount = shelfTrophies.filter(
                    (t) => (collectedTrophies[t.id] ?? 0) > 0,
                  ).length;
                  const isBiomeComplete = completedBiomeSet.has(biome.id);

                  return (
                    <section
                      key={biome.id}
                      data-testid={`trophy-shelf-${biome.id}`}
                      data-complete={isBiomeComplete ? 'true' : 'false'}
                      className={`relative overflow-hidden rounded-2xl border-2 p-2 shadow-inner transition sm:p-2.5 ${
                        isBiomeComplete
                          ? 'border-amber-400 bg-gradient-to-b from-[#4c2e14] via-[#3a210d] to-[#2b1708] shadow-[0_0_20px_rgba(251,191,36,0.22)]'
                          : 'border-[#6d4220]/75 bg-gradient-to-b from-[#341e0f] to-[#261409]'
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
                            {biome.nameZh}
                          </h3>
                          {isBiomeComplete && (
                            <span className="shrink-0 rounded-full border border-amber-300/75 bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-black text-amber-200">
                              ✨ 套装已激活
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

                          return (
                            <button
                              key={trophy.id}
                              type="button"
                              data-testid={`trophy-slot-${trophy.id}`}
                              data-collected={collected ? 'true' : 'false'}
                              onClick={() => setSelectedTrophy(trophy)}
                              title={
                                collected
                                  ? `${trophy.nameZh}（${trophy.sourceNameZh}）`
                                  : `未收集 · 源自 ${trophy.sourceNameZh}（当前掉率 ${nextPct}%）`
                              }
                              className={`group relative flex flex-col items-center rounded-xl border p-1 text-center transition sm:p-1.5 ${
                                isPicked
                                  ? 'border-amber-300 bg-[#563317] ring-2 ring-amber-400/70'
                                  : collected
                                    ? isBoss
                                      ? 'border-amber-400/80 bg-gradient-to-b from-[#4f2e12] to-[#321b0a] hover:border-amber-300'
                                      : 'border-[#9a6734]/80 bg-gradient-to-b from-[#432713] to-[#2c180a] hover:border-amber-400/75'
                                    : 'border-[#543219]/70 bg-[#1e1007]/85 hover:border-[#855529]'
                              }`}
                            >
                              {isBoss && (
                                <span className="absolute top-0.5 right-1 text-[9px] font-black text-amber-300">
                                  👑
                                </span>
                              )}

                              <div
                                className={`relative flex h-10 w-10 items-center justify-center rounded-lg sm:h-11 sm:w-11 ${
                                  collected
                                    ? isBoss
                                      ? 'bg-[radial-gradient(circle,rgba(251,191,36,0.28)_0%,transparent_72%)]'
                                      : 'bg-[radial-gradient(circle,rgba(253,230,138,0.18)_0%,transparent_72%)]'
                                    : ''
                                }`}
                              >
                                <img
                                  src={getTrophySpriteUrl(trophy.id)}
                                  alt={collected ? trophy.nameZh : '未收集藏品'}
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
                                {collected ? trophy.nameZh : '？？？'}
                              </div>
                              <div className="w-full truncate text-[8.5px] font-bold text-amber-300/65">
                                {collected
                                  ? isBoss
                                    ? '首领珍藏'
                                    : '精英珍藏'
                                  : isBoss
                                    ? '首领掉落'
                                    : '精英掉落'}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Carved oak shelf ledge highlight */}
                      <div
                        aria-hidden="true"
                        className="mt-1.5 h-1 w-full rounded-full bg-gradient-to-r from-[#5a3316] via-[#a36a35] to-[#5a3316] opacity-75"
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
                              {collected ? selectedTrophy.nameZh : '未收集奇珍'}
                            </span>
                            <span className="rounded border border-amber-400/35 bg-amber-950/70 px-1.5 py-0.5 text-[10px] font-bold text-amber-200/90">
                              来源：{selectedTrophy.sourceNameZh}
                            </span>
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                                setActive
                                  ? 'border-emerald-400/45 bg-emerald-950/65 text-emerald-200'
                                  : 'border-amber-500/35 bg-[#3a2210] text-amber-200/80'
                              }`}
                            >
                              {setActive
                                ? '✨ 本区套装已激活（+2%普攻 · +1%菜价 · +1s · +2%烹煮）'
                                : '集齐本区 4/4 件激活（+2%普攻 · +1%菜价 · +1s · +2%烹煮）'}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-amber-100/80">
                            {collected
                              ? `${selectedTrophy.flavorZh}（每件奇珍 +1% 烹煮/上菜速度）`
                              : `当前掉落概率 ${dropPct}%（保底进度 ${Math.min(missCount, pityCap - 1)}/${pityCap} · 收集即享 +1% 烹煮速度）`}
                          </p>
                        </div>
                      </div>
                    </>
                  );
                })()
              ) : (
                <div className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] font-bold text-amber-200/80">
                  <span>点击任意陈列格查看藏品典故、掉落来源与保底进度</span>
                  <span className="shrink-0 text-amber-300/90">
                    每件奇珍：+1% 烹煮/上菜速度 ｜ 每集齐 1 区（4/4）：+2% 普攻 · +1% 菜价 · +1s ·
                    +2% 烹煮
                  </span>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
