import { useEffect, useRef, useState } from 'react';
import {
  BIOMES,
  BIOMES_BY_ID,
  BOSS_TROPHY_PITY_GUARANTEE,
  CORE_SPRITES,
  ELITE_TROPHY_PITY_GUARANTEE,
  getTrophyDropChance,
  getTrophySpriteUrl,
  getWeaponMastery,
  getWeaponSpriteUrl,
  TROPHIES,
  type TrophyDef,
  t,
  WEAPONS,
  type WeaponId,
} from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';

interface TrophyCabinetModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly initialTab?: 'trophies' | 'weapons';
  readonly onEquipWeapon?: (weaponId: WeaponId) => void;
  readonly onClose: () => void;
}

/**
 * Hand-painted dark-walnut & golden glass museum cabinet displaying:
 * - Tab 1: All 32 rare monster & boss trophies grouped by 8 biome shelves
 * - Tab 2: Chef Arsenal ("大厨兵器架") for inspecting & equipping all 6 handcrafted weapons
 */
export function TrophyCabinetModal({
  open,
  snapshot,
  initialTab = 'trophies',
  onEquipWeapon,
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
    locale,
  } = snapshot;
  const completedBiomeSet = new Set(trophyBonuses.completedBiomeIds);
  const damagePctText = (trophyBonuses.damageBonusPct * 100).toFixed(1).replace(/\.0$/, '');
  const pricePctText = Math.round(trophyBonuses.dishPriceBonusPct * 100);
  const masteryDamagePctText = Number((weaponMasteryBonuses.damageBonusPct * 100).toFixed(2));
  const masteryMoveSpeedPctText = Number((weaponMasteryBonuses.moveSpeedBonusPct * 100).toFixed(2));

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
                : '自由切换 6 把特色厨具兵器，体验不同挥砍手感与专属被动'}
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
            {/* Compact Weapon Mastery Global Resonance Summary */}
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
              <div className="font-mono text-[10.5px] text-amber-300/90 [@media(max-height:480px)]:text-[9.5px]">
                3★ {weaponMasteryBonuses.masteredWeaponCount}/{WEAPONS.length}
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
                  const mastery = getWeaponMastery(weaponKillCounts[weapon.id] ?? 0);
                  const unlockBiome = weapon.unlockByClearingBiome
                    ? BIOMES_BY_ID.get(weapon.unlockByClearingBiome)
                    : null;
                  const bars: readonly [string, number, string][] = [
                    ['威力', weapon.ratings.power, 'bg-rose-400'],
                    ['攻速', weapon.ratings.speed, 'bg-sky-400'],
                    ['射程', weapon.ratings.range, 'bg-amber-400'],
                    ['范围', weapon.ratings.area, 'bg-emerald-400'],
                  ];
                  const iconFrameStyle =
                    mastery.frameTone === 'gold'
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
                      className={`flex flex-col justify-between gap-2.5 rounded-2xl border-2 p-3 ${
                        equipped
                          ? 'border-amber-400 bg-gradient-to-b from-[#4f2f14] via-[#3c220e] to-[#2c1709] shadow-[0_0_20px_rgba(251,191,36,0.25)]'
                          : unlocked
                            ? 'border-[#7a4b21] bg-[#2e1a0d]/95'
                            : 'border-[#573619]/75 bg-[#1f1209]/85 opacity-75'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border-2 p-1.5 ${iconFrameStyle}`}
                        >
                          <img
                            src={getWeaponSpriteUrl(weapon.id)}
                            alt={weapon.nameZh}
                            className={`h-full w-full object-contain ${
                              unlocked ? 'drop-shadow' : 'opacity-40 grayscale'
                            }`}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <span className="truncate text-sm font-black text-amber-100">
                              {weapon.icon} {weapon.nameZh}
                            </span>
                            <div className="flex shrink-0 items-center gap-1">
                              <span
                                data-testid={`weapon-mastery-badge-${weapon.id}`}
                                className={`rounded-full border px-1.5 py-0.5 text-[10px] font-black leading-none ${badgeStyle}`}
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
                          <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1">
                            {bars.map(([label, val, color]) => (
                              <div key={label} className="flex items-center gap-1.5">
                                <span className="w-7 text-[10px] font-bold text-amber-200/80">
                                  {label}
                                </span>
                                <div className="flex flex-1 gap-0.5">
                                  {[1, 2, 3, 4, 5].map((pip) => (
                                    <span
                                      key={pip}
                                      className={`h-1.5 flex-1 rounded-full ${
                                        pip <= val ? color : 'bg-amber-950/90'
                                      }`}
                                    />
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl border border-[#7c4d21]/60 bg-[#1d1007]/85 px-2.5 py-1.5 text-[11px] leading-snug text-amber-100/90">
                        <span className="font-black text-amber-300">
                          【{weapon.passiveNameZh}】
                        </span>{' '}
                        {weapon.passiveDescZh}
                      </div>

                      {/* Weapon Mastery Kill Progress Bar */}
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
                            ⚔️ 装备 {weapon.nameZh}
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
                  ⚔️ 全局伤害 +{damagePctText}%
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
                                ? '✨ 本区套装已激活（+1.5%伤害 · +1%菜价 · +1s · +2%烹煮）'
                                : '集齐本区 4/4 件激活（+1.5%伤害 · +1%菜价 · +1s · +2%烹煮）'}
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
                    每件奇珍：+1% 烹煮/上菜速度 ｜ 每集齐 1 区（4/4）：+1.5% 伤害 · +1% 菜价 · +1s ·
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
