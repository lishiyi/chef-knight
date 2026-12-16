import { memo, type ReactNode, useEffect } from 'react';
import { BIOMES_BY_ID, CORE_SPRITES, pickLocaleText, t } from '@/data';
import {
  getRogueliteAutoModuleDef,
  getRogueliteShopItemDef,
  getRogueliteWeaponDef,
  getRogueliteWeaponSpriteUrl,
  getWeaponModDef,
  ROGUELITE_RARITY_META,
} from '@/data/roguelite';
import {
  type ColdGameSnapshot,
  type GameEngine,
  getGamepadGlyphs,
  type HotGameSnapshot,
} from '@/game/core';
import {
  ROGUELITE_BOSS_VICTORY_DISMISS_MIN_HOLD_SEC,
  ROGUELITE_BOSS_VICTORY_POST_COLLECT_HOLD_SEC,
} from '@/game/roguelite/RogueliteSessionController';
import { resolveEquippedModuleSlots } from '@/game/roguelite/rogueliteShopLogic';
import {
  BossHornIcon,
  CrossedBladesIcon,
  CrownEliteIcon,
  HandShieldIcon,
  HearthFlameIcon,
  LightningBoltIcon,
  PadlockIcon,
  RoomTreasureIcon,
  SynergyStarIcon,
  TempoHourglassIcon,
  TrophyCupIcon,
} from '@/ui/components/HandDrawnIcons';
import { HudAutoBladeIcon, HudPauseIcon, HudReturnKitchenIcon } from '@/ui/hud/HudIcons';
import {
  useEngineColdShallowSlice,
  useEngineColdSlice,
  useEngineHotShallowSlice,
  useRogueliteHotSlice,
} from '@/ui/useEngineStore';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';
import {
  formatStatDeltaEntries,
  ROGUELITE_RARITY_STYLES,
  RogueliteModuleIcon,
  RogueliteShopItemIcon,
  RogueliteWeaponModIcon,
  UmamiCoinIcon,
} from './rogueliteUiHelpers';

export interface RogueliteHUDProps {
  readonly engine: GameEngine;
  readonly isTouchDevice: boolean;
  readonly isCompactLandscape: boolean;
  readonly utilityControls: ReactNode;
  readonly onPause: () => void;
  readonly onSetAutoAttack: (enabled: boolean) => void;
  readonly onExitRoguelite: () => void;
}

const selectLocale = (cold: ColdGameSnapshot) => cold.locale;

const selectTopLeftHot = (hot: HotGameSnapshot) => ({
  hp: hot.rogueliteHot.hp,
  maxHp: hot.rogueliteHot.maxHp,
  shieldHp: hot.rogueliteHot.shieldHp,
  gold: hot.rogueliteHot.gold,
  leftoverBountyPool: hot.rogueliteHot.leftoverBountyPool,
  level: hot.rogueliteHot.level,
  xp: hot.rogueliteHot.xp,
  xpToNextLevel: hot.rogueliteHot.xpToNextLevel,
  xpRatio: hot.rogueliteHot.xpRatio,
});

const selectTopCenterHot = (hot: HotGameSnapshot) => ({
  timeSec: hot.rogueliteHot.waveTimeRemainingSec,
  timeText: Math.max(0, Math.ceil(hot.rogueliteHot.waveTimeRemainingSec)),
  lowTime: hot.rogueliteHot.waveTimeRemainingSec <= 10,
  waveKills: hot.rogueliteHot.waveKills,
  activeBoss: hot.rogueliteHot.activeBoss,
  waveClearActive: hot.rogueliteHot.waveClearActive,
  bossVictoryActive: hot.rogueliteHot.bossVictoryActive,
  bossVictoryRewardItemId: hot.rogueliteHot.bossVictoryRewardItemId,
  bossVictoryRewardWeaponModId: hot.rogueliteHot.bossVictoryRewardWeaponModId,
  bossVictoryRewardCollected: hot.rogueliteHot.bossVictoryRewardCollected,
  bossVictoryFallbackGold: hot.rogueliteHot.bossVictoryFallbackGold,
  bossVictoryHoldProgress: hot.rogueliteHot.bossVictoryHoldProgress,
  bossVictorySpeedBonusGold: hot.rogueliteHot.bossVictorySpeedBonusGold,
  bossVictorySpeedBonusXp: hot.rogueliteHot.bossVictorySpeedBonusXp,
  bossVictorySpeedBonusSec: hot.rogueliteHot.bossVictorySpeedBonusSec,
  paused: hot.diagnostics.paused,
});

const selectTopCenterCold = (cold: ColdGameSnapshot) => ({
  locale: cold.locale,
  stageIndex: cold.rogueliteCold.stageIndex,
  floorIndex: cold.rogueliteCold.floorIndex,
  isBossWave: cold.rogueliteCold.isBossWave,
  biomeId: cold.rogueliteCold.biomeId,
  gamepadConnected: cold.gamepadConnected,
  lastInputKind: cold.lastInputKind,
  gamepadLayout: cold.gamepadLayout,
});

const selectTopRightCold = (cold: ColdGameSnapshot) => ({
  locale: cold.locale,
  autoAttack: cold.autoAttack,
  lastInputKind: cold.lastInputKind,
  gamepadLayout: cold.gamepadLayout,
});

const selectBottomLoadoutCold = (cold: ColdGameSnapshot) => ({
  locale: cold.locale,
  weaponId: cold.rogueliteCold.weaponId,
  equippedModules: cold.rogueliteCold.equippedModules,
  weaponModIds: cold.rogueliteCold.weaponModIds,
});

const selectModuleCooldowns = (hot: HotGameSnapshot['rogueliteHot']) => hot.moduleCooldowns;

const RogueliteTopLeftVitals = memo(function RogueliteTopLeftVitals({
  engine,
  isCompactLandscape,
}: {
  readonly engine: GameEngine;
  readonly isCompactLandscape: boolean;
}) {
  const locale = useEngineColdSlice(engine, selectLocale);
  const { hp, maxHp, shieldHp, gold, leftoverBountyPool, level, xp, xpToNextLevel, xpRatio } =
    useEngineHotShallowSlice(engine, selectTopLeftHot);

  const hpPct = Math.max(0, Math.min(100, Math.round((hp / Math.max(1, maxHp)) * 100)));
  const xpPct = Math.max(0, Math.min(100, Math.round(xpRatio * 100)));
  const lowHp = hp > 0 && hpPct <= 25;

  return (
    <div
      data-testid="roguelite-hud-vitals"
      className={`pointer-events-auto flex shrink-0 flex-col rounded-2xl border-2 border-[#3b2314] bg-[#1e130e]/88 shadow-lg backdrop-blur-[2px] ${
        isCompactLandscape ? 'w-44 gap-1 px-2 py-1.5' : 'w-56 gap-1.5 px-3 py-2'
      }`}
    >
      {/* HP Bar + Shield */}
      <div className="flex items-center gap-1.5">
        <img
          src={CORE_SPRITES.heart}
          alt=""
          draggable={false}
          className={isCompactLandscape ? 'h-4 w-4 shrink-0' : 'h-5 w-5 shrink-0'}
        />
        <div className="relative flex-1 overflow-hidden rounded-full border border-[#3b2314] bg-[#2a1510]">
          <div
            data-testid="roguelite-hud-hp-bar"
            className={`transition-[width] duration-150 ${isCompactLandscape ? 'h-3.5' : 'h-4.5'} ${
              lowHp
                ? 'animate-pulse bg-gradient-to-r from-rose-700 to-rose-400'
                : 'bg-gradient-to-r from-[#b91c1c] via-[#dc2626] to-[#f87171]'
            }`}
            style={{ width: `${hpPct}%` }}
          />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-between px-2 font-mono text-[10px] font-black text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
            <span>
              {hp}/{maxHp}
            </span>
            {shieldHp > 0 && (
              <span className="inline-flex items-center gap-0.5 text-sky-200">
                <HandShieldIcon className="h-3 w-3 shrink-0" />+{shieldHp}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* XP Bar + Level */}
      <div className="flex items-center gap-1.5">
        <span
          data-testid="roguelite-hud-level"
          className={`shrink-0 rounded-md border border-amber-400/70 bg-amber-950/90 font-mono font-black text-amber-200 ${
            isCompactLandscape ? 'px-1 py-px text-[9.5px]' : 'px-1.5 py-0.5 text-[10.5px]'
          }`}
        >
          {t(locale, 'rl_hud_level_short', { level })}
        </span>
        <div className="relative flex-1 overflow-hidden rounded-full border border-[#3b2314] bg-[#16212c]">
          <div
            className={`bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-300 transition-[width] duration-150 ${
              isCompactLandscape ? 'h-2.5' : 'h-3'
            }`}
            style={{ width: `${xpPct}%` }}
          />
          {!isCompactLandscape && (
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center font-mono text-[9px] font-black text-white/95 drop-shadow">
              {xp}/{xpToNextLevel}
            </span>
          )}
        </div>
      </div>

      {/* Umami Gold + Leftover Bounty Pool */}
      <div className="flex items-center justify-between gap-1.5">
        <div
          data-testid="roguelite-hud-gold"
          className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-[#2b1a0e]/90 px-2 py-0.5 font-mono text-xs font-black text-amber-200 tabular-nums"
        >
          <UmamiCoinIcon className={isCompactLandscape ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
          <span>{gold}</span>
        </div>
        {leftoverBountyPool > 0 && (
          <span
            data-testid="roguelite-hud-bounty-pool"
            title={t(locale, 'rl_hud_bounty_pool_title')}
            className="inline-flex items-center gap-1 truncate rounded-lg border border-orange-400/60 bg-orange-950/85 px-1.5 py-0.5 font-mono text-[10px] font-black text-orange-200 tabular-nums"
          >
            <HearthFlameIcon className="h-3 w-3 shrink-0" />
            <span>{t(locale, 'rl_hud_bounty_pool', { pool: leftoverBountyPool })}</span>
          </span>
        )}
      </div>
    </div>
  );
});

const RogueliteTopCenterWave = memo(function RogueliteTopCenterWave({
  engine,
  isCompactLandscape,
}: {
  readonly engine: GameEngine;
  readonly isCompactLandscape: boolean;
}) {
  const {
    locale,
    stageIndex,
    floorIndex,
    isBossWave,
    biomeId,
    gamepadConnected,
    lastInputKind,
    gamepadLayout,
  } = useEngineColdShallowSlice(engine, selectTopCenterCold);
  const {
    timeText,
    lowTime,
    waveKills,
    activeBoss,
    waveClearActive,
    bossVictoryActive,
    bossVictoryRewardItemId,
    bossVictoryRewardWeaponModId,
    bossVictoryRewardCollected,
    bossVictoryFallbackGold,
    bossVictoryHoldProgress,
    bossVictorySpeedBonusGold,
    bossVictorySpeedBonusXp,
    bossVictorySpeedBonusSec,
    paused,
  } = useEngineHotShallowSlice(engine, selectTopCenterHot);

  const biome = BIOMES_BY_ID.get(biomeId);
  const biomeName = biome ? pickLocaleText(locale, biome.nameZh, biome.name) : '';
  const waveTitle = isBossWave
    ? t(locale, 'rl_hud_stage_wave_boss', { stage: stageIndex, floor: floorIndex })
    : t(locale, 'rl_hud_stage_wave', { stage: stageIndex, floor: floorIndex });

  const bossPct = activeBoss
    ? Math.max(0, Math.min(100, Math.round((activeBoss.hp / Math.max(1, activeBoss.maxHp)) * 100)))
    : 0;

  const rewardItemDef =
    bossVictoryActive && bossVictoryRewardCollected && bossVictoryRewardItemId
      ? getRogueliteShopItemDef(bossVictoryRewardItemId)
      : undefined;
  const rewardWeaponModDef =
    bossVictoryActive && bossVictoryRewardCollected && bossVictoryRewardWeaponModId
      ? getWeaponModDef(bossVictoryRewardWeaponModId)
      : undefined;
  const showFallbackGoldToast =
    bossVictoryActive &&
    bossVictoryRewardCollected &&
    !rewardItemDef &&
    !rewardWeaponModDef &&
    bossVictoryFallbackGold > 0;
  const showRewardToast =
    Boolean(rewardItemDef) || Boolean(rewardWeaponModDef) || showFallbackGoldToast;
  const rewardRarity = rewardWeaponModDef?.rarity ?? rewardItemDef?.rarity ?? 'rare';
  const rewardRarityStyle = ROGUELITE_RARITY_STYLES[rewardRarity];
  const rewardRarityMeta = ROGUELITE_RARITY_META[rewardRarity];
  const rewardStatEntries = rewardWeaponModDef
    ? formatStatDeltaEntries(rewardWeaponModDef.statDelta, locale)
    : rewardItemDef
      ? formatStatDeltaEntries(rewardItemDef.statDelta, locale)
      : [];
  const holdElapsedSec =
    (1 - bossVictoryHoldProgress) * ROGUELITE_BOSS_VICTORY_POST_COLLECT_HOLD_SEC;
  const canDismissToast =
    showRewardToast && holdElapsedSec >= ROGUELITE_BOSS_VICTORY_DISMISS_MIN_HOLD_SEC - 0.02;
  const progressPct = Math.max(0, Math.min(100, Math.round(bossVictoryHoldProgress * 100)));
  const useGamepadToastHint = lastInputKind === 'gamepad' || gamepadConnected;
  const confirmGlyph = getGamepadGlyphs(gamepadLayout).confirm;

  useGamepadNavigation({
    enabled: canDismissToast && !paused,
    onConfirm: () => {
      engine.dismissRogueliteBossRewardToast();
    },
  });

  useEffect(() => {
    if (!showRewardToast) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.code !== 'Space' && event.code !== 'Enter') return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (engine.dismissRogueliteBossRewardToast()) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [engine, showRewardToast]);

  return (
    <div className="pointer-events-none flex flex-col items-center gap-1">
      <div
        data-testid="roguelite-hud-wave-banner"
        className={`flex flex-col items-center rounded-2xl border-2 bg-[#1c100a]/88 shadow-lg backdrop-blur-[2px] ${
          bossVictoryActive
            ? 'border-amber-300 ring-1 ring-amber-400/60'
            : waveClearActive
              ? 'border-emerald-300 ring-1 ring-amber-300/70'
              : isBossWave
                ? 'border-rose-500/90'
                : 'border-amber-400/70'
        } ${isCompactLandscape ? 'px-3 py-1' : 'px-5 py-1.5'}`}
      >
        <div className="flex items-center gap-1.5">
          {bossVictoryActive || waveClearActive ? (
            <TrophyCupIcon className={isCompactLandscape ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
          ) : isBossWave ? (
            <BossHornIcon className={isCompactLandscape ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
          ) : (
            <HearthFlameIcon className={isCompactLandscape ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
          )}
          <span
            className={`font-black tracking-wide ${
              bossVictoryActive
                ? 'text-amber-200'
                : waveClearActive
                  ? 'text-emerald-200'
                  : isBossWave
                    ? 'text-rose-200'
                    : 'text-amber-100'
            } ${isCompactLandscape ? 'text-[11px]' : 'text-sm'}`}
          >
            {waveTitle}
          </span>
          {!isCompactLandscape && biomeName && (
            <span className="rounded-md bg-amber-950/80 px-1.5 py-px text-[10px] font-bold text-amber-200/85">
              {biomeName}
            </span>
          )}
        </div>

        <div className="mt-0.5 flex items-center gap-2">
          {bossVictoryActive ? (
            <span
              data-testid="roguelite-hud-timer"
              data-low-time="false"
              data-boss-victory="true"
              data-wave-clear="false"
              className={`inline-flex items-center gap-1 font-black tracking-wide text-emerald-300 drop-shadow ${
                isCompactLandscape ? 'text-xs leading-none' : 'text-base leading-none'
              }`}
            >
              <TrophyCupIcon className={isCompactLandscape ? 'h-3.5 w-3.5' : 'h-4.5 w-4.5'} />
              <span>{t(locale, 'rl_hud_boss_slain')}</span>
            </span>
          ) : waveClearActive ? (
            <span
              data-testid="roguelite-hud-timer"
              data-low-time="false"
              data-boss-victory="false"
              data-wave-clear="true"
              className={`inline-flex items-center gap-1 rounded-full border border-amber-300/85 bg-emerald-900/90 font-black tracking-wide text-emerald-200 shadow-sm ${
                isCompactLandscape
                  ? 'px-2 py-0.5 text-xs leading-none'
                  : 'px-2.5 py-0.5 text-sm leading-none'
              }`}
            >
              <TrophyCupIcon className={isCompactLandscape ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
              <span>{t(locale, 'rl_hud_wave_clear')}</span>
            </span>
          ) : (
            <span
              data-testid="roguelite-hud-timer"
              data-low-time={lowTime ? 'true' : 'false'}
              data-boss-victory="false"
              data-wave-clear="false"
              className={`inline-flex items-center gap-1 font-mono font-black tabular-nums drop-shadow ${
                isCompactLandscape ? 'text-lg leading-none' : 'text-2xl leading-none'
              } ${lowTime ? 'animate-pulse text-rose-400' : 'text-amber-200'}`}
            >
              <TempoHourglassIcon className={isCompactLandscape ? 'h-4 w-4' : 'h-5 w-5'} />
              <span>{timeText}s</span>
            </span>
          )}
          <span className="inline-flex items-center gap-0.5 rounded-md border border-amber-400/30 bg-[#2a180e]/85 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-100/90">
            <CrossedBladesIcon className="h-3 w-3 shrink-0" />
            <span>{t(locale, 'rl_hud_kills_short', { count: waveKills })}</span>
          </span>
        </div>
      </div>

      {/* Boss Loot Reward Reveal Card (top-center below wave banner, never occluding center Chef Knight) */}
      {showRewardToast && (
        <button
          type="button"
          data-testid="roguelite-boss-reward-toast"
          data-item-id={rewardItemDef?.id ?? rewardWeaponModDef?.id ?? 'fallback_gold'}
          data-weapon-mod-id={rewardWeaponModDef?.id ?? ''}
          data-reward-kind={
            rewardWeaponModDef ? 'weapon_mod' : rewardItemDef ? 'item' : 'fallback_gold'
          }
          data-rarity={rewardRarity}
          data-can-dismiss={canDismissToast ? 'true' : 'false'}
          onClick={() => engine.dismissRogueliteBossRewardToast()}
          className={`pointer-events-auto flex flex-col rounded-2xl border-2 text-left shadow-xl transition-transform ${
            canDismissToast
              ? 'cursor-pointer hover:scale-[1.01] active:scale-[0.99]'
              : 'cursor-default'
          } ${rewardRarityStyle.cardBorder} ${rewardRarityStyle.cardBg} ${rewardRarityStyle.glowClass} ${
            isCompactLandscape
              ? 'w-[348px] max-w-[92vw] gap-1 px-2.5 py-1.5'
              : 'w-[420px] max-w-[92vw] gap-1.5 px-3.5 py-2.5'
          }`}
        >
          <div className={`flex items-start ${isCompactLandscape ? 'gap-2' : 'gap-2.5'}`}>
            <div
              className={`flex shrink-0 items-center justify-center rounded-xl border-2 bg-[#fff9ec]/90 shadow-inner ${rewardRarityStyle.slotBorder} ${
                isCompactLandscape ? 'h-9 w-9 p-1' : 'h-11 w-11 p-1.5'
              }`}
            >
              {rewardWeaponModDef ? (
                <RogueliteWeaponModIcon
                  specialEffectId={rewardWeaponModDef.specialEffectId}
                  className={isCompactLandscape ? 'h-6.5 w-6.5' : 'h-8 w-8'}
                />
              ) : rewardItemDef ? (
                <RogueliteShopItemIcon
                  category={rewardItemDef.category}
                  itemId={rewardItemDef.id}
                  className={isCompactLandscape ? 'h-6.5 w-6.5' : 'h-8 w-8'}
                />
              ) : (
                <UmamiCoinIcon className={isCompactLandscape ? 'h-6 w-6' : 'h-7 w-7'} />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 truncate font-black text-[#6b3e12] ${
                    isCompactLandscape ? 'text-[10px]' : 'text-[11px]'
                  }`}
                >
                  {rewardWeaponModDef ? (
                    <SynergyStarIcon className="h-3 w-3 shrink-0 text-fuchsia-700" />
                  ) : (
                    <RoomTreasureIcon className="h-3 w-3 shrink-0" />
                  )}
                  <span className="truncate">
                    {t(
                      locale,
                      rewardWeaponModDef ? 'rl_hud_boss_loot_wmod_badge' : 'rl_hud_boss_loot_badge',
                    )}
                  </span>
                </span>
                {(rewardWeaponModDef || rewardItemDef) && (
                  <span
                    className={`inline-flex shrink-0 items-center gap-0.5 rounded-full border px-1.5 py-px font-black ${rewardRarityStyle.badgeClass} ${
                      isCompactLandscape ? 'text-[9px]' : 'text-[10px]'
                    }`}
                  >
                    {(rewardRarity === 'epic' || rewardRarity === 'mythic') && (
                      <SynergyStarIcon className="h-2.5 w-2.5 shrink-0" />
                    )}
                    <span>{t(locale, rewardRarityMeta.labelKey)}</span>
                  </span>
                )}
              </div>

              <div
                className={`mt-0.5 font-black text-[#2b1507] ${
                  isCompactLandscape ? 'text-xs leading-tight' : 'text-sm leading-tight'
                }`}
              >
                {rewardWeaponModDef
                  ? t(locale, rewardWeaponModDef.nameKey)
                  : rewardItemDef
                    ? t(locale, rewardItemDef.nameKey)
                    : t(locale, 'rl_hud_boss_loot_fallback_gold', {
                        gold: bossVictoryFallbackGold,
                      })}
              </div>

              {rewardStatEntries.length > 0 && (
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  {rewardStatEntries.map((entry) => (
                    <span
                      key={entry.key}
                      className={`rounded-md bg-[#2b1507]/8 px-1.5 py-px font-mono font-bold ${
                        entry.isBeneficial ? 'text-emerald-800' : 'text-rose-800'
                      } ${isCompactLandscape ? 'text-[9.5px]' : 'text-[10.5px]'}`}
                    >
                      {entry.label} {entry.valueText}
                    </span>
                  ))}
                </div>
              )}

              <p
                className={`mt-0.5 font-semibold text-[#5c3a1e] ${
                  isCompactLandscape
                    ? 'line-clamp-2 text-[10px] leading-snug'
                    : 'text-[11px] leading-snug'
                }`}
              >
                {rewardWeaponModDef
                  ? t(locale, rewardWeaponModDef.descKey)
                  : rewardItemDef
                    ? t(locale, rewardItemDef.descKey)
                    : t(locale, 'rl_hud_boss_loot_fallback_desc')}
              </p>

              {(bossVictorySpeedBonusGold > 0 || bossVictorySpeedBonusXp > 0) && (
                <div
                  data-testid="roguelite-boss-speed-bonus"
                  className={`mt-1 inline-flex max-w-full items-center gap-1 rounded-lg border border-amber-500/80 bg-gradient-to-r from-amber-200/95 via-yellow-100 to-amber-100/95 font-mono font-black text-[#78350f] shadow-xs ${
                    isCompactLandscape ? 'px-1.5 py-0.5 text-[9.5px]' : 'px-2 py-0.5 text-[10.5px]'
                  }`}
                >
                  <LightningBoltIcon
                    className={isCompactLandscape ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
                  />
                  <span className="truncate">
                    {t(locale, 'rl_hud_boss_speed_bonus', {
                      sec: Math.max(1, Math.round(bossVictorySpeedBonusSec)),
                      gold: bossVictorySpeedBonusGold,
                      xp: bossVictorySpeedBonusXp,
                    })}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 pt-0.5">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#2b1507]/15">
              <div
                data-testid="roguelite-boss-reward-progress"
                className="h-full rounded-full bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-300 transition-[width] duration-75"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span
              className={`shrink-0 font-bold text-[#7c4a14] transition-opacity duration-150 ${
                canDismissToast ? 'opacity-95' : 'opacity-0'
              } ${isCompactLandscape ? 'text-[9.5px]' : 'text-[10.5px]'}`}
            >
              {useGamepadToastHint
                ? t(locale, 'rl_hud_boss_loot_gamepad_continue_hint', { button: confirmGlyph })
                : t(locale, 'rl_hud_boss_loot_continue_hint')}
            </span>
          </div>
        </button>
      )}

      {/* Inline Boss HP Bar on Boss Waves */}
      {activeBoss && (
        <div
          data-testid="roguelite-hud-boss-bar"
          className={`flex w-full flex-col rounded-xl border bg-[#1a0d08]/85 shadow-md backdrop-blur-[2px] ${
            activeBoss.telegraphing
              ? 'border-rose-400 ring-1 ring-rose-500/70'
              : activeBoss.enraged
                ? 'animate-pulse border-orange-400 ring-1 ring-red-500/75'
                : 'border-amber-400/60'
          } ${isCompactLandscape ? 'min-w-[210px] gap-0.5 px-2.5 py-0.5' : 'min-w-[300px] gap-1 px-3.5 py-1.5'}`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1 truncate font-black text-amber-100 ${
                isCompactLandscape ? 'text-[10px]' : 'text-xs'
              }`}
            >
              <CrownEliteIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {pickLocaleText(locale, activeBoss.nameZh, activeBoss.name)}
              </span>
            </span>
            <span className="shrink-0 font-mono text-[10px] font-black text-rose-200 tabular-nums">
              {activeBoss.hp} / {activeBoss.maxHp}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full border border-[#2b1507] bg-[#140a06]">
            <div
              className="h-full bg-gradient-to-r from-[#991b1b] via-[#dc2626] to-[#f59e0b] transition-[width] duration-100"
              style={{ width: `${bossPct}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
});

const RogueliteTopRightActions = memo(function RogueliteTopRightActions({
  engine,
  isCompactLandscape,
  utilityControls,
  onPause,
  onSetAutoAttack,
  onExitRoguelite,
}: {
  readonly engine: GameEngine;
  readonly isCompactLandscape: boolean;
  readonly utilityControls: ReactNode;
  readonly onPause: () => void;
  readonly onSetAutoAttack: (enabled: boolean) => void;
  readonly onExitRoguelite: () => void;
}) {
  const { locale, autoAttack, lastInputKind, gamepadLayout } = useEngineColdShallowSlice(
    engine,
    selectTopRightCold,
  );

  return (
    <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
      <button
        type="button"
        data-testid="roguelite-hud-auto-attack-btn"
        onClick={() => onSetAutoAttack(!autoAttack)}
        aria-pressed={autoAttack}
        title={t(locale, 'dungeon_auto_attack_title')}
        className={`flex shrink-0 items-center whitespace-nowrap rounded-xl font-black ${
          isCompactLandscape ? 'h-8 gap-1 px-2 text-xs' : 'h-9.5 gap-1.5 px-3 text-xs'
        } ${autoAttack ? 'ck-gold-btn' : 'ck-wood-btn opacity-80'}`}
      >
        <HudAutoBladeIcon
          className={isCompactLandscape ? 'h-4 w-4 shrink-0' : 'h-4.5 w-4.5 shrink-0'}
        />
        <span>
          {isCompactLandscape
            ? t(locale, 'dungeon_auto_short')
            : t(locale, 'dungeon_auto_state', {
                state: t(locale, autoAttack ? 'dungeon_on' : 'dungeon_off'),
              })}
        </span>
        {lastInputKind === 'gamepad' && (
          <kbd
            data-testid="roguelite-hud-auto-attack-gp-glyph"
            className="rounded bg-[#3b1f0d]/85 px-1 text-[9px] font-black text-amber-200"
          >
            {getGamepadGlyphs(gamepadLayout).tertiary}
          </kbd>
        )}
      </button>

      <button
        type="button"
        data-testid="roguelite-hud-pause-btn"
        onClick={onPause}
        className={`ck-wood-btn flex shrink-0 items-center justify-center rounded-xl font-bold ${
          isCompactLandscape ? 'h-8 w-8 p-0' : 'h-9.5 w-9.5 p-0'
        }`}
        title={t(locale, 'hud_pause')}
        aria-label={t(locale, 'hud_pause')}
      >
        <HudPauseIcon className={isCompactLandscape ? 'h-4 w-4' : 'h-5 w-5'} />
      </button>

      {utilityControls}

      <button
        type="button"
        data-testid="roguelite-hud-exit-btn"
        onClick={onExitRoguelite}
        className={`ck-crimson-btn flex shrink-0 items-center justify-center gap-1 rounded-xl font-black ${
          isCompactLandscape ? 'h-8 px-2 text-[11px]' : 'h-9.5 px-2.5 text-xs'
        }`}
        title={t(locale, 'rl_hud_exit_btn')}
        aria-label={t(locale, 'rl_hud_exit_btn')}
      >
        <HudReturnKitchenIcon className={isCompactLandscape ? 'h-4 w-4' : 'h-4.5 w-4.5'} />
        {!isCompactLandscape && <span>{t(locale, 'rl_hud_exit_btn')}</span>}
      </button>
    </div>
  );
});

const RogueliteBottomLoadoutBar = memo(function RogueliteBottomLoadoutBar({
  engine,
  isTouchDevice,
  isCompactLandscape,
}: {
  readonly engine: GameEngine;
  readonly isTouchDevice: boolean;
  readonly isCompactLandscape: boolean;
}) {
  const { locale, weaponId, equippedModules, weaponModIds } = useEngineColdShallowSlice(
    engine,
    selectBottomLoadoutCold,
  );
  const moduleCooldowns = useRogueliteHotSlice(engine, selectModuleCooldowns);

  const weaponDef = getRogueliteWeaponDef(weaponId);
  const weaponName = weaponDef.nameKey
    ? t(locale, weaponDef.nameKey)
    : pickLocaleText(locale, weaponDef.nameZh, weaponDef.name);
  const isRangedWeapon = weaponDef.combatStyle === 'ranged';
  const weaponModNames = weaponModIds
    .map((modId) => getWeaponModDef(modId))
    .filter((mod): mod is NonNullable<typeof mod> => Boolean(mod))
    .map((mod) => t(locale, mod.nameKey));
  const mainWeaponTitle =
    weaponModNames.length > 0 ? `${weaponName} · ${weaponModNames.join(' / ')}` : weaponName;
  const cdMap = new Map(moduleCooldowns.map((c) => [c.instanceId, c.cooldownRatio]));
  const moduleSlots = resolveEquippedModuleSlots(equippedModules);
  const compactSlots = isCompactLandscape || isTouchDevice;

  return (
    <div
      data-testid="roguelite-hud-loadout"
      className="pointer-events-none fixed right-0 bottom-[max(0.45rem,env(safe-area-inset-bottom))] left-0 z-20 flex flex-col items-center gap-1 px-2"
    >
      {/* Main Locked Weapon + Off-Hand Auto Module Slots */}
      <div
        data-testid="roguelite-hud-loadout-bar"
        className={`flex items-center rounded-2xl border-2 border-[#4a2b13] bg-[#1a0f0a]/88 shadow-xl backdrop-blur-[2px] ${
          compactSlots ? 'gap-1.5 px-2.5 py-2' : 'gap-2 px-3 py-2'
        }`}
      >
        {/* Locked Main Weapon Slot */}
        <div
          data-testid="roguelite-hud-main-weapon"
          data-combat-style={weaponDef.combatStyle}
          title={mainWeaponTitle}
          className={`relative flex shrink-0 items-center justify-center rounded-xl border-2 shadow-inner ${
            isRangedWeapon
              ? 'border-sky-400 bg-gradient-to-b from-[#0c2d48] to-[#081c2e]'
              : 'border-amber-400 bg-gradient-to-b from-[#3d2312] to-[#241309]'
          } ${compactSlots ? 'h-9 w-9 px-1 pt-0.5 pb-1.5' : 'h-12 w-12 px-1.5 pt-1 pb-2'}`}
        >
          <img
            src={getRogueliteWeaponSpriteUrl(weaponId)}
            alt={weaponName}
            draggable={false}
            className="h-full w-full object-contain"
          />
          <span
            className={`absolute flex items-center justify-center rounded-full border border-[#2b1507] bg-amber-300 text-[#2b1507] ${
              compactSlots ? '-top-1 -left-1 h-3.5 w-3.5' : '-top-1.5 -left-1.5 h-4 w-4'
            }`}
          >
            <PadlockIcon className={compactSlots ? 'h-2 w-2' : 'h-2.5 w-2.5'} />
          </span>
          <span
            data-testid="roguelite-hud-weapon-style-badge"
            data-combat-style={weaponDef.combatStyle}
            className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-full border font-black whitespace-nowrap shadow-xs ${
              compactSlots
                ? 'max-w-[36px] truncate px-1 py-0 text-[7px] leading-[1.15] tracking-tight'
                : 'px-1.5 py-px text-[8px] leading-tight'
            } ${
              isRangedWeapon
                ? 'border-sky-300 bg-sky-700 text-sky-50'
                : 'border-amber-300 bg-amber-700 text-amber-50'
            }`}
          >
            {t(
              locale,
              isRangedWeapon ? 'rl_weapon_style_badge_ranged' : 'rl_weapon_style_badge_melee',
            )}
          </span>
          {weaponModIds.length > 0 && (
            <span
              data-testid="roguelite-hud-weapon-mod-badge"
              className={`absolute inline-flex items-center justify-center rounded-full border border-[#2b1507] bg-amber-300 leading-none font-black text-[#2b1507] shadow-sm ${
                compactSlots
                  ? '-top-1 -right-1 h-3.5 min-w-3.5 px-0.5 text-[8px]'
                  : '-top-1.5 -right-1.5 h-4 min-w-4 px-1 text-[9px]'
              }`}
            >
              ★{weaponModIds.length}
            </span>
          )}
        </div>

        <div className="h-7 w-px bg-amber-300/25" aria-hidden="true" />

        {/* Fixed 6 Off-hand Auto Module Slots */}
        <div className={`flex items-center ${compactSlots ? 'gap-1' : 'gap-1.5'}`}>
          {moduleSlots.map((mod, slotIdx) => {
            if (!mod) {
              return (
                <div
                  key={`hud-module-slot-${slotIdx}`}
                  data-testid={`roguelite-hud-module-${slotIdx}`}
                  data-occupied="false"
                  className={`flex shrink-0 items-center justify-center rounded-xl border border-dashed border-amber-200/25 bg-[#120a06]/65 ${
                    compactSlots ? 'h-9 w-9' : 'h-11 w-11'
                  }`}
                >
                  <span className="text-[8.5px] font-bold text-amber-200/35">
                    {t(locale, 'rl_hud_module_empty')}
                  </span>
                </div>
              );
            }

            const def = getRogueliteAutoModuleDef(mod.moduleId);
            const tierSpec = def?.tiers[mod.tier];
            const rarity = tierSpec?.rarity ?? 'common';
            const style = ROGUELITE_RARITY_STYLES[rarity];
            const cdRatio = Math.max(0, Math.min(1, cdMap.get(mod.instanceId) ?? 0));
            const modTitle = def
              ? `${t(locale, def.nameKey)} (${t(locale, 'rl_shop_module_tier', { tier: mod.tier })})`
              : mod.moduleId;

            return (
              <div
                key={`hud-module-slot-${slotIdx}`}
                data-testid={`roguelite-hud-module-${slotIdx}`}
                data-occupied="true"
                data-module-id={mod.moduleId}
                data-tier={mod.tier}
                title={modTitle}
                className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 ${
                  rarity === 'mythic'
                    ? 'bg-gradient-to-b from-[#701a75] via-[#581c87] to-[#451a03]'
                    : rarity === 'epic'
                      ? 'bg-gradient-to-b from-[#78440a] via-[#512c08] to-[#2e1705]'
                      : 'bg-[#24150d]'
                } ${style.slotBorder} ${compactSlots ? 'h-9 w-9 p-1' : 'h-11 w-11 p-1.5'}`}
              >
                <RogueliteModuleIcon
                  moduleId={mod.moduleId}
                  className={compactSlots ? 'h-6 w-6' : 'h-7 w-7'}
                />
                {(rarity === 'epic' || rarity === 'mythic') && (
                  <span
                    className={`pointer-events-none absolute top-0.5 left-0.5 flex h-3 w-3 items-center justify-center rounded-full border shadow-xs ${
                      rarity === 'mythic'
                        ? 'border-fuchsia-200/90 bg-gradient-to-br from-fuchsia-400 via-rose-400 to-amber-300'
                        : 'border-amber-700/80 bg-gradient-to-br from-yellow-200 to-amber-400'
                    }`}
                  >
                    <SynergyStarIcon
                      className={`h-2 w-2 ${rarity === 'mythic' ? 'text-white' : 'text-amber-950'}`}
                    />
                  </span>
                )}
                {/* Cooldown Sweep Mask */}
                {cdRatio > 0.02 && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 bg-[#0d0705]/72 transition-[height] duration-75"
                    style={{ height: `${Math.round(cdRatio * 100)}%` }}
                  />
                )}
                <span
                  className="absolute right-0.5 bottom-0.5 rounded px-1 font-mono text-[8.5px] leading-tight font-black text-white shadow"
                  style={{
                    backgroundColor: 'rgba(20, 11, 6, 0.85)',
                    color: ROGUELITE_RARITY_META[rarity].color,
                  }}
                >
                  T{mod.tier}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});

/**
 * Standalone Roguelite ("Hearth Trial") HUD.
 * Strictly isolated from mainline DungeonHUD and subscribes only to narrow hot/cold slices.
 */
export const RogueliteHUD = memo(function RogueliteHUD({
  engine,
  isTouchDevice,
  isCompactLandscape,
  utilityControls,
  onPause,
  onSetAutoAttack,
  onExitRoguelite,
}: RogueliteHUDProps) {
  return (
    <div
      data-testid="roguelite-hud"
      className="ck-safe-top ck-safe-sides pointer-events-none fixed inset-0 z-20"
    >
      {/* Top 3-column HUD Bar */}
      <div
        className={`flex w-full items-start justify-between gap-2 ${
          isCompactLandscape ? 'px-2 pt-1.5' : 'px-3.5 pt-2.5'
        }`}
      >
        <RogueliteTopLeftVitals engine={engine} isCompactLandscape={isCompactLandscape} />
        <RogueliteTopCenterWave engine={engine} isCompactLandscape={isCompactLandscape} />
        <RogueliteTopRightActions
          engine={engine}
          isCompactLandscape={isCompactLandscape}
          utilityControls={utilityControls}
          onPause={onPause}
          onSetAutoAttack={onSetAutoAttack}
          onExitRoguelite={onExitRoguelite}
        />
      </div>

      {/* Bottom Loadout Strip */}
      <RogueliteBottomLoadoutBar
        engine={engine}
        isTouchDevice={isTouchDevice}
        isCompactLandscape={isCompactLandscape}
      />
    </div>
  );
});
