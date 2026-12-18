import { memo, type ReactNode, useState } from 'react';
import {
  BIOMES_BY_ID,
  type BiomeId,
  CORE_SPRITES,
  CRITIC_PERMANENT_BONUS_MAX,
  formatNumber,
  getCriticPermanentPriceBonus,
  getCurrencySpriteUrl,
  getDishSpriteUrl,
  pickLocaleText,
  QUEST_TEMPLATES_BY_ID,
  RECIPES_BY_ID,
  type TranslationKey,
  t,
} from '@/data';
import {
  type GameEngine,
  getGamepadGlyphs,
  type HotGameSnapshot,
  type ReadonlyGameSnapshot,
} from '@/game/core';
import { useEngineHotShallowSlice, useEngineShallowSlice } from '@/ui/useEngineStore';
import {
  CriticMedalIcon,
  CrownEliteIcon,
  FeastPlatterIcon,
  GamepadIcon,
  HearthFlameIcon,
  StarReputationIcon,
  SteamPuffIcon,
  stripLeadingEmojiPrefix,
} from '../components/HandDrawnIcons';
import { TouchInspectPopover } from '../components/TouchInspectPopover';
import { InventoryBar } from '../InventoryBar';
import { GourmetCriticCard } from './GourmetCriticCard';
import { HudLanternIcon, HudSwordsIcon } from './HudIcons';

const COMPACT_BIOME_NAME_KEYS: Record<BiomeId, TranslationKey> = {
  fungal_foyer: 'biome_short_fungal_foyer',
  seafood_sewers: 'biome_short_seafood_sewers',
  juicy_jungle: 'biome_short_juicy_jungle',
  candy_caverns: 'biome_short_candy_caverns',
  sizzling_volcano: 'biome_short_sizzling_volcano',
  frostbite_freezer: 'biome_short_frostbite_freezer',
  amber_honey_cellar: 'biome_short_amber_honey_cellar',
  starlight_royal_kitchen: 'biome_short_starlight_royal_kitchen',
};

export interface KitchenHUDProps {
  readonly engine: GameEngine;
  readonly debugOpen: boolean;
  readonly debugEnabled: boolean;
  readonly isTouchDevice: boolean;
  readonly isCompactLandscape: boolean;
  readonly utilityControls: ReactNode;
  readonly onOpenQuests: () => void;
  readonly onOpenSkillTree: () => void;
  readonly onOpenBiomes: () => void;
  readonly onOpenCooking: () => void;
  readonly onOpenTrophyCabinet: () => void;
  readonly onHostReunionFeast: () => void;
  readonly onToggleDebug: () => void;
  readonly onDismissCritic?: () => void;
  readonly onSelectRecipeFromCritic?: (recipeId: string) => void;
  readonly onSelectBiomeFromCritic?: (biomeId: BiomeId) => void;
}

const selectKitchenRushBadge = (hot: HotGameSnapshot) => {
  const rem = hot.cooking.harvestRushRemainingSec;
  const maxSec = Math.max(hot.cooking.rushDisplayMaxSec, 0.001);
  const pct = rem > 0 ? Math.min(100, Math.max(0, (rem / maxSec) * 100)) : 0;
  return {
    active: rem > 0,
    remainingCeilSec: Math.ceil(rem),
    pctText: pct.toFixed(1),
  };
};

const selectKitchenHudState = (s: ReadonlyGameSnapshot) => ({
  scene: s.scene,
  locale: s.settings.locale,
  selectedBiomeId: s.selectedBiomeId,
  businessDay: s.businessDay,
  gold: s.currencies.gold,
  greenGems: s.currencies.greenGems,
  redGems: s.currencies.redGems,
  seasoningUnlocked: s.cooking.seasoningUnlocked,
  seasoningBags: s.cooking.seasoningBags,
  rushUnlocked: s.cooking.rushUnlocked,
  emberCharcoal: s.cooking.emberCharcoal,
  charcoalRushDurationSec: s.cooking.charcoalRushDurationSec,
  pressureLidActive: s.cooking.pressureLidActive,
  hasAlternativeCookableRecipe: s.cooking.hasAlternativeCookableRecipe,
  featuredRecipeId: s.cooking.featuredRecipeId,
  reunionFeast: s.reunionFeast,
  activeQuests: s.activeQuests,
  claimableQuestCount: s.claimableQuestCount,
  affordableSkillCount: s.affordableSkillCount,
  trophyBonuses: s.trophyBonuses,
  gourmetCritic: s.gourmetCritic,
  lastInputKind: s.lastInputKind,
  gamepadConnected: s.gamepadConnected,
  gamepadLayout: s.gamepadLayout,
  gamepadName: s.gamepadName,
});

const KitchenRushBadge = memo(function KitchenRushBadge({
  engine,
  locale,
  isCompactLandscape,
}: {
  readonly engine: GameEngine;
  readonly locale: 'zh' | 'en';
  readonly isCompactLandscape: boolean;
}) {
  const { active, remainingCeilSec, pctText } = useEngineHotShallowSlice(
    engine,
    selectKitchenRushBadge,
  );
  if (!active) return null;

  return (
    <div
      data-testid="hud-harvest-rush-badge"
      title={t(locale, 'rush_active_tooltip')}
      className={`self-start rounded-xl border border-amber-300 bg-gradient-to-r from-red-600/95 via-orange-600/95 to-amber-500/95 font-mono font-black text-amber-50 shadow-sm ${
        isCompactLandscape
          ? 'w-full rounded-lg px-1.5 py-0.5 text-[10px]'
          : 'min-w-[132px] px-3 py-1 text-sm'
      }`}
    >
      <div className="flex items-center justify-between gap-1.5">
        <span className="inline-flex items-center gap-1">
          <HearthFlameIcon
            className={isCompactLandscape ? 'h-3 w-3 shrink-0' : 'h-4 w-4 shrink-0'}
          />
          <span>
            {stripLeadingEmojiPrefix(t(locale, 'kitchen_rush_badge', { sec: remainingCeilSec }))}
          </span>
        </span>
        <span className="text-[10px] text-amber-100/90">×2</span>
      </div>
      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-black/35">
        <div
          data-testid="hud-harvest-rush-bar"
          className="h-full rounded-full bg-gradient-to-r from-amber-200 via-yellow-300 to-orange-200 transition-[width] duration-100"
          style={{ width: `${pctText}%` }}
        />
      </div>
    </div>
  );
});

/** Kitchen & Result scene HUD (currency plaques, top action bar, quest board, Gourmet Critic). */
export const KitchenHUD = memo(function KitchenHUD({
  engine,
  debugOpen,
  debugEnabled,
  isTouchDevice,
  isCompactLandscape,
  utilityControls,
  onOpenQuests,
  onOpenSkillTree,
  onOpenBiomes,
  onOpenCooking,
  onOpenTrophyCabinet,
  onHostReunionFeast,
  onToggleDebug,
  onDismissCritic,
  onSelectRecipeFromCritic,
  onSelectBiomeFromCritic,
}: KitchenHUDProps) {
  const [criticDrawerOpen, setCriticDrawerOpen] = useState(false);
  const {
    scene,
    locale,
    selectedBiomeId,
    businessDay,
    gold,
    greenGems,
    redGems,
    seasoningUnlocked,
    seasoningBags,
    rushUnlocked,
    emberCharcoal,
    charcoalRushDurationSec,
    pressureLidActive,
    hasAlternativeCookableRecipe,
    featuredRecipeId,
    reunionFeast,
    activeQuests,
    claimableQuestCount,
    affordableSkillCount,
    trophyBonuses,
    gourmetCritic,
    lastInputKind,
    gamepadConnected,
    gamepadLayout,
    gamepadName,
  } = useEngineShallowSlice(engine, selectKitchenHudState, 'any');

  const activeBiome = BIOMES_BY_ID.get(selectedBiomeId);
  const showSpicePill = seasoningUnlocked || seasoningBags > 0;
  const showEmberCharcoalPill = rushUnlocked || emberCharcoal > 0;
  const fmtCharcoalSec = Number(charcoalRushDurationSec.toFixed(2));
  const showReunionFeastBtn = reunionFeast.unlocked && !reunionFeast.alreadyHosted;
  const featuredQuest = activeQuests.find((q) => q.progress >= q.target) ?? activeQuests[0] ?? null;
  const featuredTpl = featuredQuest ? QUEST_TEMPLATES_BY_ID.get(featuredQuest.templateId) : null;
  const featuredPct = featuredQuest
    ? Math.min(100, Math.round((featuredQuest.progress / Math.max(1, featuredQuest.target)) * 100))
    : 0;
  const compactTopBtnPad = showReunionFeastBtn
    ? 'h-8 px-1.5 text-[11px]'
    : 'h-8 px-2 text-[11.5px]';

  return (
    <>
      <header
        className={`ck-safe-top ck-safe-sides pointer-events-none fixed top-0 left-0 z-30 flex items-start justify-between transition-[right] ${
          isCompactLandscape ? 'gap-1 py-1.5' : 'gap-3 p-3.5'
        } ${debugOpen ? 'right-[21.5rem]' : 'right-0'}`}
      >
        {/* Top-Left: Business Day Plaque + Currency Plaques (fixed-width 2x2 compact grid on mobile landscape) */}
        <div
          className={`pointer-events-auto flex shrink-0 flex-col items-start ${
            isCompactLandscape ? 'w-[148px] gap-1' : 'gap-2'
          }`}
        >
          {scene === 'kitchen' && (
            <div
              data-testid="hud-business-day"
              className={`ck-hud-quest-board relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg whitespace-nowrap ${
                isCompactLandscape ? 'w-full px-3 py-0.5' : 'w-fit rounded-xl px-6 py-1.5'
              }`}
              title={t(locale, 'kitchen_business_day_title')}
            >
              <span
                aria-hidden="true"
                className={`absolute rounded-full border border-[#1b1416] bg-gradient-to-br from-[#fef08a] via-[#d97706] to-[#78350f] shadow-[0_1px_1px_rgba(0,0,0,0.45)] ${
                  isCompactLandscape ? 'left-1.5 h-1.5 w-1.5' : 'left-2 h-2 w-2'
                }`}
              />
              <span
                aria-hidden="true"
                className={`absolute rounded-full border border-[#1b1416] bg-gradient-to-br from-[#fef08a] via-[#d97706] to-[#78350f] shadow-[0_1px_1px_rgba(0,0,0,0.45)] ${
                  isCompactLandscape ? 'right-1.5 h-1.5 w-1.5' : 'right-2 h-2 w-2'
                }`}
              />
              <span
                className={`inline-flex items-center font-serif font-black tracking-wide text-[#4a260e] ${
                  isCompactLandscape ? 'gap-1 text-[11px]' : 'gap-1.5 text-sm'
                }`}
              >
                <HudLanternIcon
                  className={isCompactLandscape ? 'h-3.5 w-3.5 shrink-0' : 'h-4.5 w-4.5 shrink-0'}
                />
                <span>{t(locale, 'kitchen_business_day_label', { day: businessDay })}</span>
              </span>
            </div>
          )}

          {/* Currencies: fixed-width 2x2 matrix on compact landscape phones to clear food-cart roof & top bar; stacked on desktop */}
          <div
            className={
              isCompactLandscape
                ? 'grid w-full grid-cols-2 gap-1'
                : 'flex flex-col items-start gap-2'
            }
          >
            <TouchInspectPopover
              triggerTestId="hud-gold"
              popoverTestId="hud-gold-popover"
              ariaLabel={t(locale, 'kitchen_gold_title', { amount: gold })}
              content={<span>{t(locale, 'kitchen_gold_title', { amount: gold })}</span>}
              className={`ck-currency-plaque flex min-w-0 cursor-pointer items-center text-left focus-visible:ring-2 focus-visible:ring-amber-400 ${
                isCompactLandscape ? 'gap-0.5 rounded-lg p-0.5' : 'w-fit gap-2 rounded-xl p-1.5'
              }`}
            >
              <div
                className={`flex shrink-0 items-center justify-center rounded border border-[#3c2313] bg-[#e9d5aa] ${isCompactLandscape ? 'h-[18px] w-[18px]' : 'h-8 w-8 rounded-md'}`}
              >
                <img
                  src={getCurrencySpriteUrl('gold')}
                  alt="Gold"
                  className={
                    isCompactLandscape ? 'h-3.5 w-3.5 object-contain' : 'h-6 w-6 object-contain'
                  }
                />
              </div>
              <span
                className={`ck-currency-value rounded text-right font-mono font-black tabular-nums ${
                  isCompactLandscape
                    ? 'min-w-0 flex-1 truncate px-0.5 py-px text-[10.5px] tracking-tight'
                    : 'min-w-[68px] px-2.5 py-1 text-sm'
                }`}
              >
                {formatNumber(gold)}
              </span>
            </TouchInspectPopover>

            <TouchInspectPopover
              triggerTestId="hud-green-gems"
              popoverTestId="hud-green-gems-popover"
              ariaLabel={t(locale, 'kitchen_green_gems_title', { amount: greenGems })}
              content={<span>{t(locale, 'kitchen_green_gems_title', { amount: greenGems })}</span>}
              className={`ck-currency-plaque flex min-w-0 cursor-pointer items-center text-left focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                isCompactLandscape ? 'gap-0.5 rounded-lg p-0.5' : 'w-fit gap-2 rounded-xl p-1.5'
              }`}
            >
              <div
                className={`flex shrink-0 items-center justify-center rounded border border-[#3c2313] bg-[#e9d5aa] ${isCompactLandscape ? 'h-[18px] w-[18px]' : 'h-8 w-8 rounded-md'}`}
              >
                <img
                  src={getCurrencySpriteUrl('greenGems')}
                  alt="Green Gems"
                  className={
                    isCompactLandscape ? 'h-3.5 w-3.5 object-contain' : 'h-6 w-6 object-contain'
                  }
                />
              </div>
              <span
                className={`ck-currency-value rounded text-right font-mono font-black tabular-nums ${
                  isCompactLandscape
                    ? 'min-w-0 flex-1 truncate px-0.5 py-px text-[10.5px] tracking-tight'
                    : 'min-w-[68px] px-2.5 py-1 text-sm'
                }`}
              >
                {formatNumber(greenGems)}
              </span>
            </TouchInspectPopover>

            <TouchInspectPopover
              triggerTestId="hud-red-gems"
              popoverTestId="hud-red-gems-popover"
              ariaLabel={t(locale, 'kitchen_red_gems_title', { amount: redGems })}
              content={<span>{t(locale, 'kitchen_red_gems_title', { amount: redGems })}</span>}
              className={`ck-currency-plaque flex min-w-0 cursor-pointer items-center text-left focus-visible:ring-2 focus-visible:ring-rose-400 ${
                isCompactLandscape ? 'gap-0.5 rounded-lg p-0.5' : 'w-fit gap-2 rounded-xl p-1.5'
              }`}
            >
              <div
                className={`flex shrink-0 items-center justify-center rounded border border-[#3c2313] bg-[#e9d5aa] ${isCompactLandscape ? 'h-[18px] w-[18px]' : 'h-8 w-8 rounded-md'}`}
              >
                <img
                  src={getCurrencySpriteUrl('redGems')}
                  alt="Red Gems"
                  className={
                    isCompactLandscape ? 'h-3.5 w-3.5 object-contain' : 'h-6 w-6 object-contain'
                  }
                />
              </div>
              <span
                className={`ck-currency-value rounded text-right font-mono font-black tabular-nums ${
                  isCompactLandscape
                    ? 'min-w-0 flex-1 truncate px-0.5 py-px text-[10.5px] tracking-tight'
                    : 'min-w-[68px] px-2.5 py-1 text-sm'
                }`}
              >
                {formatNumber(redGems)}
              </span>
            </TouchInspectPopover>

            {showSpicePill && (
              <TouchInspectPopover
                triggerTestId="hud-spice-bags"
                popoverTestId="hud-spice-bags-popover"
                ariaLabel={t(locale, 'kitchen_seasoning_title', { amount: seasoningBags })}
                content={
                  <span>{t(locale, 'kitchen_seasoning_title', { amount: seasoningBags })}</span>
                }
                className={`ck-currency-plaque flex min-w-0 cursor-pointer items-center text-left focus-visible:ring-2 focus-visible:ring-purple-400 ${
                  isCompactLandscape ? 'gap-0.5 rounded-lg p-0.5' : 'w-fit gap-2 rounded-xl p-1.5'
                }`}
              >
                <div
                  className={`flex shrink-0 items-center justify-center rounded border border-[#3c2313] bg-[#e9d5aa] ${isCompactLandscape ? 'h-[18px] w-[18px]' : 'h-8 w-8 rounded-md'}`}
                >
                  <img
                    src={CORE_SPRITES.spiceBag}
                    alt="Spice Bags"
                    className={
                      isCompactLandscape ? 'h-3.5 w-3.5 object-contain' : 'h-6 w-6 object-contain'
                    }
                  />
                </div>
                <span
                  className={`ck-currency-value rounded text-right font-mono font-black text-[#6d28d9] tabular-nums ${
                    isCompactLandscape
                      ? 'min-w-0 flex-1 truncate px-0.5 py-px text-[10.5px] tracking-tight'
                      : 'min-w-[68px] px-2.5 py-1 text-sm'
                  }`}
                >
                  {formatNumber(seasoningBags)}
                </span>
              </TouchInspectPopover>
            )}

            {showEmberCharcoalPill && (
              <TouchInspectPopover
                triggerTestId="hud-ember-charcoal"
                popoverTestId="hud-ember-charcoal-popover"
                ariaLabel={t(locale, 'ember_charcoal_name')}
                content={
                  <span>
                    {rushUnlocked
                      ? `${t(locale, 'ember_charcoal_name')}: ${emberCharcoal} (${t(locale, 'rush_ignite_btn')}/${t(locale, 'rush_stoke_btn')} +${fmtCharcoalSec}s)`
                      : `${t(locale, 'ember_charcoal_name')}: ${emberCharcoal} (${t(locale, 'rush_locked_hint')})`}
                  </span>
                }
                className={`ck-currency-plaque flex min-w-0 cursor-pointer items-center text-left focus-visible:ring-2 focus-visible:ring-orange-400 ${
                  isCompactLandscape ? 'gap-0.5 rounded-lg p-0.5' : 'w-fit gap-2 rounded-xl p-1.5'
                }`}
              >
                <div
                  className={`flex shrink-0 items-center justify-center rounded border border-[#7c2d12] bg-[#ffedd5] ${isCompactLandscape ? 'h-[18px] w-[18px]' : 'h-8 w-8 rounded-md'}`}
                >
                  <img
                    src={CORE_SPRITES.emberCharcoal}
                    alt={t(locale, 'ember_charcoal_name')}
                    className={
                      isCompactLandscape ? 'h-3.5 w-3.5 object-contain' : 'h-6 w-6 object-contain'
                    }
                  />
                </div>
                <span
                  className={`ck-currency-value rounded text-right font-mono font-black text-[#c2410c] tabular-nums ${
                    isCompactLandscape
                      ? 'min-w-0 flex-1 truncate px-0.5 py-px text-[10.5px] tracking-tight'
                      : 'min-w-[68px] px-2.5 py-1 text-sm'
                  }`}
                >
                  {formatNumber(emberCharcoal)}
                </span>
              </TouchInspectPopover>
            )}
          </div>

          {scene === 'kitchen' && (
            <KitchenRushBadge
              engine={engine}
              locale={locale}
              isCompactLandscape={isCompactLandscape}
            />
          )}

          {scene === 'kitchen' && pressureLidActive && (
            <TouchInspectPopover
              triggerTestId="hud-pressure-lid-badge"
              popoverTestId="hud-pressure-lid-popover"
              ariaLabel={stripLeadingEmojiPrefix(t(locale, 'kitchen_pressure_lid_badge'))}
              content={<span>{t(locale, 'kitchen_pressure_lid_title')}</span>}
              className={`inline-flex cursor-pointer items-center gap-1 self-start rounded-xl border border-sky-400/75 bg-sky-900/85 font-bold text-sky-100 shadow-sm focus-visible:ring-2 focus-visible:ring-sky-300 ${
                isCompactLandscape ? 'rounded-lg px-1.5 py-0.5 text-[9.5px]' : 'px-3 py-1 text-sm'
              }`}
            >
              <SteamPuffIcon
                className={isCompactLandscape ? 'h-3 w-3 shrink-0' : 'h-4 w-4 shrink-0'}
              />
              <span>{stripLeadingEmojiPrefix(t(locale, 'kitchen_pressure_lid_badge'))}</span>
            </TouchInspectPopover>
          )}

          {gamepadConnected && (
            <span
              data-testid="hud-gamepad-badge"
              title={gamepadName || 'Gamepad'}
              className={`ck-wood-pill inline-flex items-center gap-1 self-start font-bold text-amber-200 ${
                isCompactLandscape
                  ? 'rounded-lg px-2 py-0.5 text-[10px]'
                  : 'rounded-xl px-3 py-1 text-xs'
              }`}
            >
              <GamepadIcon
                className={isCompactLandscape ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
              />
              <span>
                {stripLeadingEmojiPrefix(
                  t(locale, 'kitchen_gamepad_connected', {
                    badge: getGamepadGlyphs(gamepadLayout).badgeLabel,
                  }),
                )}
              </span>
            </span>
          )}
        </div>

        {/* Top-Center: Unified Tavern Quick-Action Strip (zero horizontal scroll on 844x390) */}
        {scene === 'kitchen' && (
          <div
            data-testid="kitchen-top-actions"
            className="pointer-events-auto flex min-w-0 overflow-x-auto pt-0.5"
          >
            <div
              className={`mx-auto flex w-max flex-nowrap items-center ${
                isCompactLandscape ? 'gap-1' : 'gap-2'
              }`}
            >
              <button
                type="button"
                data-testid="hud-skill-tree-btn"
                onClick={onOpenSkillTree}
                className={`ck-gold-btn relative flex shrink-0 items-center whitespace-nowrap rounded-xl font-black shadow-md ${
                  isCompactLandscape ? `gap-1 ${compactTopBtnPad}` : 'h-10 gap-1.5 px-3.5 text-sm'
                }`}
              >
                <img
                  src={CORE_SPRITES.stationStoveTree}
                  alt=""
                  className={`shrink-0 object-contain drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)] ${
                    isCompactLandscape ? 'h-4 w-4' : 'h-5 w-5'
                  }`}
                />
                <span>{t(locale, 'hud_skill_tree')}</span>
                {lastInputKind === 'gamepad' && (
                  <kbd className="rounded bg-[#3b1f0d]/85 px-1 text-[9px] font-black text-amber-200">
                    {getGamepadGlyphs(gamepadLayout).tertiary}
                  </kbd>
                )}
                {affordableSkillCount > 0 && (
                  <span
                    data-testid="hud-skill-badge"
                    className={`inline-flex animate-pulse items-center justify-center rounded-full border border-[#4c0519] bg-rose-600 px-1 font-mono font-black text-white ${
                      isCompactLandscape ? 'h-4 min-w-4 text-[10px]' : 'h-5 min-w-5 text-xs'
                    }`}
                    title={t(locale, 'kitchen_affordable_skills_title', {
                      count: affordableSkillCount,
                    })}
                  >
                    {affordableSkillCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                data-testid="hud-biomes-btn"
                onClick={onOpenBiomes}
                title={
                  activeBiome
                    ? pickLocaleText(locale, activeBiome.nameZh, activeBiome.name)
                    : t(locale, 'kitchen_dungeon_default')
                }
                className={`ck-emerald-btn flex shrink-0 items-center whitespace-nowrap rounded-xl font-black shadow-md ${
                  isCompactLandscape ? `gap-1 ${compactTopBtnPad}` : 'h-10 gap-1.5 px-3.5 text-sm'
                }`}
              >
                <HudSwordsIcon
                  className={isCompactLandscape ? 'h-4 w-4 shrink-0' : 'h-5 w-5 shrink-0'}
                />
                <span>
                  {isCompactLandscape
                    ? COMPACT_BIOME_NAME_KEYS[selectedBiomeId]
                      ? t(locale, COMPACT_BIOME_NAME_KEYS[selectedBiomeId])
                      : t(locale, 'kitchen_dungeon_short')
                    : activeBiome
                      ? pickLocaleText(locale, activeBiome.nameZh, activeBiome.name)
                      : t(locale, 'kitchen_dungeon_default')}
                </span>
              </button>
              <button
                type="button"
                data-testid="hud-cooking-btn"
                onClick={onOpenCooking}
                className={`flex shrink-0 items-center whitespace-nowrap rounded-xl font-black shadow-md ${
                  isCompactLandscape ? `gap-1 ${compactTopBtnPad}` : 'h-10 gap-1.5 px-3.5 text-sm'
                } ${hasAlternativeCookableRecipe ? 'ck-gold-btn animate-pulse' : 'ck-wood-btn'}`}
              >
                <span
                  className={`flex shrink-0 items-center justify-center ${
                    isCompactLandscape ? 'h-4 w-4' : 'h-6 w-6'
                  } ${hasAlternativeCookableRecipe ? '' : 'ck-hud-icon-well'}`}
                >
                  <img
                    src={CORE_SPRITES.stationRecipeBook}
                    alt=""
                    className={
                      isCompactLandscape
                        ? 'h-3.5 w-3.5 object-contain brightness-110 drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.65)]'
                        : 'h-5 w-5 object-contain brightness-110 drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.65)]'
                    }
                  />
                </span>
                <span>
                  {!isCompactLandscape && hasAlternativeCookableRecipe
                    ? t(locale, 'kitchen_recipes_alt_ready')
                    : t(locale, 'kitchen_recipes_short')}
                </span>
                {lastInputKind === 'gamepad' && (
                  <kbd className="rounded bg-[#3b1f0d]/85 px-1 text-[9px] font-black text-amber-200">
                    {getGamepadGlyphs(gamepadLayout).secondary}
                  </kbd>
                )}
              </button>
              <button
                type="button"
                data-testid="hud-trophy-cabinet-btn"
                onClick={onOpenTrophyCabinet}
                title={t(locale, 'kitchen_cabinet_title', {
                  collected: trophyBonuses.collectedCount,
                  total: trophyBonuses.totalCount,
                })}
                className={`ck-wood-btn flex shrink-0 items-center whitespace-nowrap rounded-xl font-black shadow-md ${
                  isCompactLandscape ? `gap-1 ${compactTopBtnPad}` : 'h-10 gap-1.5 px-3 text-sm'
                }`}
              >
                <span
                  className={`ck-hud-icon-well flex shrink-0 items-center justify-center ${
                    isCompactLandscape ? 'h-4 w-4' : 'h-6 w-6'
                  }`}
                >
                  <img
                    src={CORE_SPRITES.stationTrophyCabinet}
                    alt=""
                    className={
                      isCompactLandscape
                        ? 'h-3.5 w-3.5 object-contain brightness-115 drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.65)]'
                        : 'h-5 w-5 object-contain brightness-115 drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.65)]'
                    }
                  />
                </span>
                <span>{t(locale, 'kitchen_cabinet_short')}</span>
              </button>
              {showReunionFeastBtn &&
                (() => {
                  const feast = reunionFeast;
                  const missingList = feast.requirements
                    .filter((r) => r.owned < r.required)
                    .map((r) => r.ingredientNameZh)
                    .join(locale === 'en' ? ', ' : '、');
                  const titleText = feast.canHost
                    ? t(locale, 'kitchen_feast_ready_title')
                    : t(locale, 'kitchen_feast_missing_title', { missing: missingList });
                  return (
                    <button
                      type="button"
                      data-testid="hud-reunion-feast-btn"
                      onClick={onHostReunionFeast}
                      title={titleText}
                      className={`flex shrink-0 items-center whitespace-nowrap rounded-xl font-black shadow-md ${
                        isCompactLandscape
                          ? `gap-1 ${compactTopBtnPad}`
                          : 'h-10 gap-1.5 px-3 text-sm'
                      } ${feast.canHost ? 'ck-gold-btn animate-pulse' : 'ck-wood-btn'}`}
                    >
                      <FeastPlatterIcon
                        className={isCompactLandscape ? 'h-4 w-4 shrink-0' : 'h-5 w-5 shrink-0'}
                      />
                      <span>
                        {isCompactLandscape
                          ? feast.canHost
                            ? t(locale, 'kitchen_feast_short')
                            : `${feast.readyCount}/${feast.totalCount}`
                          : feast.canHost
                            ? t(locale, 'kitchen_feast_host_btn')
                            : t(locale, 'kitchen_feast_progress_btn', {
                                ready: feast.readyCount,
                                total: feast.totalCount,
                              })}
                      </span>
                    </button>
                  );
                })()}
              {utilityControls}
            </div>
          </div>
        )}

        {scene === 'result' && debugEnabled && (
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleDebug}
              className="ck-wood-btn rounded-xl px-3 py-1.5 font-mono text-sm font-bold"
            >
              F1
            </button>
          </div>
        )}

        {/* Top-Right: Slim Carved Wood Quest Board + Featured Dish Plaque */}
        {scene === 'kitchen' && (
          <div
            className={`pointer-events-auto flex shrink-0 flex-col items-end ${
              isCompactLandscape ? 'gap-1.5' : 'gap-2.5'
            }`}
          >
            <button
              type="button"
              data-testid="hud-quests-btn"
              onClick={onOpenQuests}
              className={`ck-hud-quest-board relative shrink-0 overflow-hidden rounded-2xl text-left transition hover:brightness-105 active:translate-y-0.5 ${
                isCompactLandscape ? 'w-40' : 'w-68'
              }`}
              title={t(locale, 'kitchen_quests_board_title')}
            >
              {/* Carved Wooden Header Strip with 3D Brass Rivets */}
              <div
                className={`relative flex items-center border-b-2 border-[#2b180c] bg-gradient-to-b from-[#7f4a26] via-[#66381a] to-[#4e2912] shadow-[inset_0_1.5px_0_rgba(254,240,180,0.3)] ${
                  isCompactLandscape
                    ? 'justify-between gap-1 px-4 py-0.5'
                    : 'justify-center gap-2 px-4 py-2'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute rounded-full border border-[#1b1416] bg-gradient-to-br from-[#fef08a] via-[#d97706] to-[#78350f] shadow-[0_1px_1px_rgba(0,0,0,0.5)] ${
                    isCompactLandscape ? 'left-1.5 h-1.5 w-1.5' : 'left-2.5 h-2.5 w-2.5'
                  }`}
                />
                <span
                  aria-hidden="true"
                  className={`absolute rounded-full border border-[#1b1416] bg-gradient-to-br from-[#fef08a] via-[#d97706] to-[#78350f] shadow-[0_1px_1px_rgba(0,0,0,0.5)] ${
                    isCompactLandscape ? 'right-1.5 h-1.5 w-1.5' : 'right-2.5 h-2.5 w-2.5'
                  }`}
                />
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    className={`font-serif font-black tracking-wider text-amber-100 drop-shadow-[0_1px_0_#1b1416] ${
                      isCompactLandscape ? 'text-[10.5px]' : 'text-sm tracking-widest'
                    }`}
                  >
                    {isCompactLandscape
                      ? t(locale, 'kitchen_quests_short')
                      : t(locale, 'hud_quests')}
                  </span>
                  {claimableQuestCount > 0 && (
                    <span
                      data-testid="hud-quests-badge"
                      className={`inline-flex animate-bounce items-center justify-center rounded-full border border-[#4c0519] bg-rose-600 font-mono font-black text-white shadow-sm ${
                        isCompactLandscape
                          ? 'h-4 min-w-4 px-1 text-[10px]'
                          : 'h-5 min-w-5 px-1.5 text-xs'
                      }`}
                    >
                      {claimableQuestCount}
                    </span>
                  )}
                </span>
                {isCompactLandscape && featuredQuest && (
                  <span className="flex shrink-0 items-center gap-0.5 font-mono text-[10px] font-black text-amber-200 tabular-nums drop-shadow-[0_1px_0_#1b1416]">
                    +{featuredQuest.rewardRedGems}
                    <img
                      src={getCurrencySpriteUrl('redGems')}
                      alt=""
                      className="h-3 w-3 object-contain"
                    />
                  </span>
                )}
              </div>

              {/* Recessed Parchment Body (compact 2-row layout on mobile landscape) */}
              <div className={isCompactLandscape ? 'px-2 py-1' : 'px-4 py-2.5'}>
                {featuredQuest && featuredTpl ? (
                  isCompactLandscape ? (
                    <div className="space-y-1">
                      <div className="line-clamp-1 text-[11px] leading-tight font-bold text-[#3b200c]">
                        {pickLocaleText(
                          locale,
                          featuredTpl.titleTemplateZh,
                          featuredTpl.titleTemplateEn,
                        ).replace('{target}', String(featuredQuest.target))}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className="h-2 flex-1 overflow-hidden rounded-full border border-[#3b2314] bg-[#cbb286] shadow-inner">
                          <div
                            className={`h-full transition-[width] ${
                              featuredQuest.progress >= featuredQuest.target
                                ? 'bg-emerald-500'
                                : 'bg-amber-500'
                            }`}
                            style={{ width: `${featuredPct}%` }}
                          />
                        </div>
                        <span className="shrink-0 font-mono text-[10px] leading-none font-black text-[#6b4226] tabular-nums">
                          {featuredQuest.progress}/{featuredQuest.target}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="line-clamp-1 text-[13px] font-bold text-[#3b200c]">
                        {pickLocaleText(
                          locale,
                          featuredTpl.titleTemplateZh,
                          featuredTpl.titleTemplateEn,
                        ).replace('{target}', String(featuredQuest.target))}
                      </div>
                      <div className="flex items-center justify-between font-mono text-xs font-black text-[#6b4226]">
                        <span>
                          {featuredQuest.progress}/{featuredQuest.target}
                        </span>
                        <span className="flex items-center gap-1 text-rose-700">
                          +{featuredQuest.rewardRedGems}
                          <img
                            src={getCurrencySpriteUrl('redGems')}
                            alt=""
                            className="h-4 w-4 object-contain"
                          />
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full border border-[#3b2314] bg-[#cbb286] shadow-inner">
                        <div
                          className={`h-full transition-[width] ${
                            featuredQuest.progress >= featuredQuest.target
                              ? 'bg-emerald-500'
                              : 'bg-amber-500'
                          }`}
                          style={{ width: `${featuredPct}%` }}
                        />
                      </div>
                    </div>
                  )
                ) : (
                  <div
                    className={`text-center font-bold text-[#6b4226] ${
                      isCompactLandscape ? 'text-[11px]' : 'text-xs'
                    }`}
                  >
                    {t(locale, 'kitchen_quests_click_hint')}
                  </div>
                )}
              </div>
            </button>

            {(() => {
              const featDef = featuredRecipeId ? RECIPES_BY_ID.get(featuredRecipeId) : null;
              if (!featDef) return null;
              const featName = pickLocaleText(locale, featDef.nameZh, featDef.name);
              return (
                <button
                  type="button"
                  data-testid="hud-featured-dish"
                  onClick={onOpenCooking}
                  className={`ck-hud-featured-plaque relative z-10 flex items-center rounded-xl text-left transition hover:brightness-105 active:translate-y-0.5 ${
                    isCompactLandscape ? 'w-40 gap-1.5 px-1.5 py-1' : 'w-68 gap-2.5 px-3 py-2'
                  }`}
                  title={t(locale, 'kitchen_featured_dish_title', { dish: featName })}
                >
                  <div
                    className={`flex shrink-0 items-center justify-center rounded-lg border border-[#c2410c]/70 bg-[#fffaf0] shadow-inner ${
                      isCompactLandscape ? 'h-6 w-6 p-0.5' : 'h-10 w-10 p-1'
                    }`}
                  >
                    <img
                      src={getDishSpriteUrl(featDef.id)}
                      alt={featName}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`flex items-center gap-1 truncate leading-tight font-black text-[#c2410c] ${
                        isCompactLandscape ? 'text-[9.5px]' : 'text-xs'
                      }`}
                    >
                      <CrownEliteIcon
                        className={isCompactLandscape ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
                      />
                      <span className="truncate">
                        {stripLeadingEmojiPrefix(t(locale, 'kitchen_featured_dish_badge'))}
                      </span>
                    </div>
                    <div
                      className={`truncate leading-tight font-black text-[#2b1507] ${
                        isCompactLandscape ? 'text-[11px]' : 'text-sm'
                      }`}
                    >
                      {featName}
                    </div>
                  </div>
                </button>
              );
            })()}

            {/* 3-Star Gourmet Critic Reputation Tip Pill (next 3 dishes +30% gold) */}
            {gourmetCritic.reputationDishesRemaining > 0 && (
              <div
                data-testid="hud-critic-reputation-pill"
                className={`relative z-10 flex items-center justify-between gap-1.5 rounded-xl border border-amber-400/85 bg-gradient-to-r from-[#78350f]/95 via-[#92400e]/95 to-[#78350f]/95 text-amber-100 shadow-md ${
                  isCompactLandscape ? 'w-40 px-2 py-0.5 text-[10px]' : 'w-68 px-3 py-2 text-[13px]'
                }`}
              >
                <span className="inline-flex min-w-0 items-center gap-1 font-black">
                  <StarReputationIcon
                    className={isCompactLandscape ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
                  />
                  <span className="truncate">
                    {stripLeadingEmojiPrefix(t(locale, 'kitchen_reputation_badge'))}
                  </span>
                </span>
                <span
                  className={`shrink-0 rounded-full bg-amber-300/20 font-mono font-black text-amber-200 ${
                    isCompactLandscape ? 'px-1.5 py-px text-[10px]' : 'px-2 py-0.5 text-xs'
                  }`}
                >
                  {t(locale, 'kitchen_reputation_remaining', {
                    count: gourmetCritic.reputationDishesRemaining,
                  })}
                </span>
              </div>
            )}

            {/* Gourmet Critic Permanent Price Bonus Pill (always visible once earned, even when critic is away) */}
            {gourmetCritic.reviewsCompleted > 0 &&
              (() => {
                const permBonusPct = Math.round(
                  getCriticPermanentPriceBonus(gourmetCritic.reviewsCompleted) * 100,
                );
                const permCapPct = Math.round(CRITIC_PERMANENT_BONUS_MAX * 100);
                const permTitle = t(locale, 'kitchen_critic_perm_title', {
                  count: gourmetCritic.reviewsCompleted,
                  pct: permBonusPct,
                  cap: permCapPct,
                });
                return (
                  <TouchInspectPopover
                    triggerTestId="hud-critic-permanent-pill"
                    popoverTestId="hud-critic-permanent-popover"
                    ariaLabel={permTitle}
                    content={<span>{permTitle}</span>}
                    className={`relative z-10 flex cursor-pointer items-center justify-between gap-1.5 rounded-xl border border-amber-500/75 bg-gradient-to-r from-[#451a03]/92 via-[#78350f]/92 to-[#451a03]/92 text-left text-amber-100 shadow-md focus-visible:ring-2 focus-visible:ring-amber-300 ${
                      isCompactLandscape
                        ? 'w-40 px-2 py-0.5 text-[10px]'
                        : 'w-68 px-3 py-2 text-[13px]'
                    }`}
                  >
                    <span className="inline-flex min-w-0 items-center gap-1 font-black">
                      <CriticMedalIcon
                        className={isCompactLandscape ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
                      />
                      <span className="truncate">
                        {stripLeadingEmojiPrefix(t(locale, 'kitchen_critic_perm_badge'))}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 rounded-full bg-amber-300/20 font-mono font-black text-amber-200 tabular-nums ${
                        isCompactLandscape ? 'px-1.5 py-px text-[10px]' : 'px-2 py-0.5 text-xs'
                      }`}
                    >
                      +{permBonusPct}%/{permCapPct}%
                    </span>
                  </TouchInspectPopover>
                );
              })()}

            {/* Visiting Gourmet Critic Specialty Order Card */}
            {gourmetCritic.active && !isCompactLandscape && (
              <GourmetCriticCard
                critic={gourmetCritic}
                locale={locale}
                variant="desktop"
                onDismiss={onDismissCritic}
                onSelectRecipe={onSelectRecipeFromCritic}
                onSelectBiome={onSelectBiomeFromCritic}
              />
            )}
          </div>
        )}

        {/* Shared Mobile Kitchen Top-Center Flex Row: Backpack Pill + Gourmet Critic Pill (hidden on Result screen!) */}
        {scene === 'kitchen' && (isTouchDevice || isCompactLandscape) && (
          <div
            data-testid="mobile-kitchen-pill-row"
            className="pointer-events-none fixed top-[max(3.35rem,calc(env(safe-area-inset-top)+3.05rem))] left-1/2 z-30 flex -translate-x-1/2 items-start justify-center gap-2"
          >
            <InventoryBar
              engine={engine}
              isTouchDevice={isTouchDevice}
              isCompactLandscape={isCompactLandscape}
              inlineKitchenPill
            />
            {isCompactLandscape &&
              gourmetCritic.active &&
              (() => {
                const critic = gourmetCritic;
                const totalRequired = critic.items.reduce((sum, it) => sum + it.requiredCount, 0);
                const totalDelivered = critic.items.reduce((sum, it) => sum + it.deliveredCount, 0);
                return (
                  <button
                    type="button"
                    aria-pressed={criticDrawerOpen}
                    data-testid="gourmet-critic-mobile-toggle"
                    onClick={() => setCriticDrawerOpen((v) => !v)}
                    className="pointer-events-auto flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-[#d97706] bg-gradient-to-r from-[#7c2d12]/95 via-[#9a3412]/95 to-[#7c2d12]/95 px-2.5 text-left text-[11px] font-black text-amber-100 shadow-md backdrop-blur-xs"
                  >
                    <img
                      src={CORE_SPRITES.npcGourmetCritic}
                      alt=""
                      className="h-3.5 w-3.5 shrink-0 object-contain"
                    />
                    <span>{t(locale, 'kitchen_critic_compact_label')}</span>
                    <span className="rounded-full bg-amber-300/20 px-1.5 py-px font-mono text-[10px] text-amber-200 tabular-nums">
                      {t(locale, 'kitchen_critic_compact_days', {
                        delivered: totalDelivered,
                        required: totalRequired,
                        days: critic.daysRemaining,
                      })}
                    </span>
                  </button>
                );
              })()}
          </div>
        )}
      </header>

      {/* Mobile Compact Landscape Expanded Gourmet Critic Order Overlay (root z-50 above all prompts) */}
      {scene === 'kitchen' && isCompactLandscape && criticDrawerOpen && gourmetCritic.active && (
        <div
          className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#0f0704]/55 p-3 backdrop-blur-[2px]"
          onClick={() => setCriticDrawerOpen(false)}
        >
          <GourmetCriticCard
            critic={gourmetCritic}
            locale={locale}
            variant="mobile"
            onClose={() => setCriticDrawerOpen(false)}
            onDismiss={onDismissCritic}
            onSelectRecipe={onSelectRecipeFromCritic}
            onSelectBiome={onSelectBiomeFromCritic}
          />
        </div>
      )}
    </>
  );
});
