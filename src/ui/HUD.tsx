import { memo, useState } from 'react';
import { HP_PER_CHEF_HAT } from '@/config/constants';
import {
  ACHIEVEMENTS,
  BIOMES_BY_ID,
  BLESSING_SYNERGIES_BY_ID,
  BLESSINGS_BY_ID,
  CORE_SPRITES,
  formatBlessingTitle,
  formatNumber,
  getAchievementSpriteUrl,
  getBlessingSpriteUrl,
  getCurrencySpriteUrl,
  getDishSpriteUrl,
  getIngredientSpriteUrl,
  getSignatureSpriteUrl,
  getTrophySpriteUrl,
  getWeaponDef,
  getWeaponSpriteUrl,
  INGREDIENTS_BY_ID,
  QUEST_TEMPLATES_BY_ID,
  RECIPES_BY_ID,
  t,
  WEAPONS,
  type BiomeId,
  type BlessingRarity,
  type ControlMode,
  type SignatureSkillId,
} from '@/data';
import type { GameSceneState, ReadonlyGameSnapshot } from '@/game/core';
import { InventoryBar } from './InventoryBar';

interface HUDProps {
  readonly snapshot: ReadonlyGameSnapshot;
  readonly debugOpen: boolean;
  readonly isTouchDevice?: boolean;
  readonly isCompactLandscape?: boolean;
  readonly canFullscreen?: boolean;
  readonly isFullscreen?: boolean;
  readonly onGoToScene: (scene: GameSceneState) => void;
  readonly onOpenQuests: () => void;
  readonly onOpenSkillTree: () => void;
  readonly onOpenBiomes: () => void;
  readonly onOpenCooking: () => void;
  readonly onOpenTrophyCabinet: () => void;
  readonly onOpenWeaponRack: () => void;
  readonly onOpenAchievements: () => void;
  readonly onOpenSettings: () => void;
  readonly onHostReunionFeast: () => void;
  readonly onDismissCritic?: () => void;
  readonly onSelectRecipeFromCritic?: (recipeId: string) => void;
  readonly onSelectBiomeFromCritic?: (biomeId: BiomeId) => void;
  readonly onPauseDungeon: () => void;
  readonly onResumePause: () => void;
  readonly onToggleFullscreen?: () => void;
  readonly onInteract?: () => void;
  readonly onSetControlMode: (mode: ControlMode) => void;
  readonly onSetAutoAttack: (enabled: boolean) => void;
  readonly onToggleMuted: () => void;
  readonly onToggleBgm: () => void;
  readonly onToggleDebug: () => void;
}

const SIGNATURE_LABELS: Record<SignatureSkillId, string> = {
  chain_lightning: '连锁闪电',
  rolling_pin: '擀面杖',
  schnitzel_hammer: '重锤',
  spinning_spatulas: '旋铲',
};

const CONTROL_MODE_CYCLE: Record<
  ControlMode,
  { readonly label: string; readonly next: ControlMode; readonly title: string }
> = {
  wasd_mouse: {
    label: '键鼠',
    next: 'mouse_only',
    title: '当前：WASD 移动 + 鼠标瞄准（点击切换纯鼠标）',
  },
  mouse_only: {
    label: '纯鼠',
    next: 'keyboard_only',
    title: '当前：纯鼠标跟随移动（点击切换纯键盘）',
  },
  keyboard_only: {
    label: '纯键',
    next: 'wasd_mouse',
    title: '当前：纯键盘移动与自动转向 + Space/J 攻击（点击切换键鼠）',
  },
};

const COMPACT_BIOME_NAMES: Record<BiomeId, string> = {
  fungal_foyer: '菌菇',
  seafood_sewers: '下水道',
  juicy_jungle: '丛林',
  candy_caverns: '糖果',
  sizzling_volcano: '熔炉',
  frostbite_freezer: '冰窖',
  amber_honey_cellar: '酒窖',
  starlight_royal_kitchen: '星殿',
};

/**
 * Official Steam-inspired HUD wrapped in React.memo.
 */
export const HUD = memo(function HUD({
  snapshot,
  debugOpen,
  isTouchDevice = false,
  isCompactLandscape = false,
  canFullscreen = false,
  isFullscreen = false,
  onGoToScene,
  onOpenQuests,
  onOpenSkillTree,
  onOpenBiomes,
  onOpenCooking,
  onOpenTrophyCabinet,
  onOpenWeaponRack,
  onOpenAchievements,
  onOpenSettings,
  onHostReunionFeast,
  onDismissCritic,
  onSelectRecipeFromCritic,
  onSelectBiomeFromCritic,
  onPauseDungeon,
  onResumePause,
  onToggleFullscreen,
  onInteract,
  onSetControlMode,
  onSetAutoAttack,
  onToggleMuted,
  onToggleBgm,
  onToggleDebug,
}: HUDProps) {
  const [criticDrawerOpen, setCriticDrawerOpen] = useState(false);
  if (snapshot.scene === 'title') {
    return null;
  }

  const locale = snapshot.locale;
  const activeBiome = BIOMES_BY_ID.get(
    snapshot.scene === 'dungeon'
      ? snapshot.run.biomeId
      : snapshot.selectedBiomeId,
  );
  const isPlayable = snapshot.scene === 'kitchen' || snapshot.scene === 'dungeon';
  const totalHats = Math.max(
    1,
    Math.min(8, Math.round(snapshot.player.maxHp / HP_PER_CHEF_HAT)),
  );
  const litHats = Math.max(
    0,
    Math.min(totalHats, Math.ceil(snapshot.player.hp / HP_PER_CHEF_HAT)),
  );

  const timerRatio =
    snapshot.run.durationSec > 0
      ? Math.max(
          0,
          Math.min(1, snapshot.run.timeRemainingSec / snapshot.run.durationSec),
        )
      : 0;
  const lowTime = snapshot.run.timeRemainingSec <= 5;
  const midTime = snapshot.run.timeRemainingSec <= 10;
  const modeInfo = CONTROL_MODE_CYCLE[snapshot.controlMode];
  const showSpicePill =
    snapshot.cooking.seasoningUnlocked || snapshot.cooking.seasoningBags > 0;

  const featuredQuest =
    snapshot.activeQuests.find((q) => q.progress >= q.target) ??
    snapshot.activeQuests[0] ??
    null;
  const featuredTpl = featuredQuest
    ? QUEST_TEMPLATES_BY_ID.get(featuredQuest.templateId)
    : null;
  const featuredPct = featuredQuest
    ? Math.min(
        100,
        Math.round((featuredQuest.progress / Math.max(1, featuredQuest.target)) * 100),
      )
    : 0;

  const runIngredients = Object.entries(snapshot.run.collectedIngredients).filter(
    ([, qty]) => qty > 0,
  );

  const renderUtilityButtons = (size: 'kitchen' | 'dungeon' = 'dungeon') => {
    const isKitchenSize = size === 'kitchen';
    const btnPad = isKitchenSize
      ? isCompactLandscape
        ? 'px-1.5 py-1 text-[11px]'
        : 'px-2.5 py-1.5 text-xs'
      : 'px-2 py-1 text-xs';
    return (
      <>
        {(!isCompactLandscape || isKitchenSize) && (
          <button
            type="button"
            data-testid="hud-achievements-btn"
            onClick={onOpenAchievements}
            className={`ck-wood-btn shrink-0 whitespace-nowrap rounded-xl font-mono font-bold text-amber-200 ${btnPad}`}
            title={t(locale, 'hud_achievements')}
          >
            {isCompactLandscape
              ? '🏆'
              : `🏆 ${snapshot.unlockedAchievements.length}/${ACHIEVEMENTS.length}`}
          </button>
        )}

        <button
          type="button"
          data-testid="hud-settings-btn"
          onClick={onOpenSettings}
          className={`ck-wood-btn shrink-0 rounded-xl font-bold ${btnPad}`}
          title={t(locale, 'hud_settings')}
        >
          ⚙️
        </button>

        {canFullscreen && onToggleFullscreen && (
          <button
            type="button"
            data-testid="hud-fullscreen-btn"
            onClick={onToggleFullscreen}
            className={`ck-wood-btn shrink-0 rounded-xl font-bold ${btnPad}`}
            title={
              isFullscreen
                ? t(locale, 'hud_exit_fullscreen')
                : t(locale, 'hud_fullscreen')
            }
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? '🗗' : '⛶'}
          </button>
        )}

        {!isTouchDevice && !isCompactLandscape && (
          <button
            type="button"
            data-testid="hud-control-mode-btn"
            onClick={() => onSetControlMode(modeInfo.next)}
            className={`ck-wood-btn shrink-0 whitespace-nowrap rounded-xl font-bold ${btnPad}`}
            title={modeInfo.title}
          >
            {modeInfo.label}
          </button>
        )}

        {!isCompactLandscape && (
          <button
            type="button"
            data-testid="hud-bgm-btn"
            onClick={onToggleBgm}
            className={`shrink-0 whitespace-nowrap rounded-xl font-black ${btnPad} ${
              snapshot.bgmEnabled && !snapshot.muted
                ? 'ck-gold-btn'
                : 'ck-wood-btn opacity-65 line-through'
            }`}
            title="背景音乐"
          >
            音乐
          </button>
        )}

        <button
          type="button"
          data-testid="hud-mute-btn"
          data-muted={snapshot.muted ? 'true' : 'false'}
          onClick={onToggleMuted}
          className={`flex shrink-0 items-center justify-center rounded-xl ${btnPad} ${
            snapshot.muted ? 'ck-crimson-btn' : 'ck-wood-btn'
          }`}
          title={t(locale, 'settings_mute')}
          aria-label={snapshot.muted ? 'Unmute' : 'Mute'}
        >
          {snapshot.muted ? (
            <svg
              viewBox="0 0 20 20"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 8h3l4-3.5v11L6 12H3V8Z" fill="currentColor" />
              <path d="M13 7.5l4 5m0-5l-4 5" />
            </svg>
          ) : (
            <svg
              viewBox="0 0 20 20"
              className="h-4 w-4 text-amber-200"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 8h3l4-3.5v11L6 12H3V8Z" fill="currentColor" />
              <path d="M13.5 7.2a4 4 0 0 1 0 5.6" />
              <path d="M15.8 5a7 7 0 0 1 0 10" />
            </svg>
          )}
        </button>

        {!isTouchDevice && !isCompactLandscape && (
          <button
            type="button"
            onClick={onToggleDebug}
            className={`ck-wood-btn shrink-0 rounded-xl font-mono font-bold ${btnPad}`}
            title="调试面板 (` / F2)"
          >
            F2
          </button>
        )}
      </>
    );
  };

  return (
    <>
      {snapshot.scene === 'kitchen' || snapshot.scene === 'result' ? (
        /* === OFFICIAL 2.5D KITCHEN / RESULT HUD (steam_kitchen.jpg) === */
        <header
          className={`ck-safe-top ck-safe-sides pointer-events-none fixed top-0 left-0 z-30 flex items-start justify-between gap-1.5 transition-[right] ${
            isCompactLandscape ? 'py-1.5' : 'gap-2 p-3'
          } ${debugOpen ? 'right-[21.5rem]' : 'right-0'}`}
        >
          {/* Top-Left: Business Day Plaque + Stacked Wooden-Framed Parchment Currency Plaques */}
          <div className={`pointer-events-auto flex shrink-0 flex-col items-start ${isCompactLandscape ? 'gap-1' : 'gap-1.5'}`}>
            {snapshot.scene === 'kitchen' && (
              <div
                data-testid="hud-business-day"
                className={`ck-hud-quest-board relative flex w-fit shrink-0 items-center justify-center overflow-hidden rounded-lg whitespace-nowrap ${
                  isCompactLandscape ? 'px-4 py-0.5' : 'px-5 py-1'
                }`}
                title="每进入一次地牢探险，营业天数 +1"
              >
                <span
                  aria-hidden="true"
                  className="absolute left-1.5 h-1.5 w-1.5 rounded-full border border-[#1b1416] bg-gradient-to-br from-[#fef08a] via-[#d97706] to-[#78350f] shadow-[0_1px_1px_rgba(0,0,0,0.45)]"
                />
                <span
                  aria-hidden="true"
                  className="absolute right-1.5 h-1.5 w-1.5 rounded-full border border-[#1b1416] bg-gradient-to-br from-[#fef08a] via-[#d97706] to-[#78350f] shadow-[0_1px_1px_rgba(0,0,0,0.45)]"
                />
                <span
                  className={`font-serif font-black tracking-wide text-[#4a260e] ${
                    isCompactLandscape ? 'text-[10px]' : 'text-xs'
                  }`}
                >
                  🏮 营业第{' '}
                  <span className="font-mono text-[#b45309] tabular-nums">
                    {snapshot.businessDay}
                  </span>{' '}
                  天
                </span>
              </div>
            )}

            <div
              data-testid="hud-gold"
              className={`ck-currency-plaque flex w-fit items-center rounded-lg ${
                isCompactLandscape ? 'gap-1 p-0.5' : 'gap-1.5 p-1'
              }`}
              title={`金币：${snapshot.currencies.gold}`}
            >
              <div className={`flex shrink-0 items-center justify-center rounded border border-[#3c2313] bg-[#e9d5aa] ${isCompactLandscape ? 'h-5 w-5' : 'h-6 w-6'}`}>
                <img
                  src={getCurrencySpriteUrl('gold')}
                  alt="Gold"
                  className={isCompactLandscape ? 'h-3.5 w-3.5 object-contain' : 'h-4 w-4 object-contain'}
                />
              </div>
              <span
                className={`ck-currency-value rounded text-right font-mono font-black tabular-nums ${
                  isCompactLandscape
                    ? 'min-w-[36px] px-1.5 py-0.5 text-[11px]'
                    : 'min-w-[46px] px-2 py-0.5 text-xs'
                }`}
              >
                {formatNumber(snapshot.currencies.gold)}
              </span>
            </div>

            <div
              data-testid="hud-green-gems"
              className={`ck-currency-plaque flex w-fit items-center rounded-lg ${
                isCompactLandscape ? 'gap-1 p-0.5' : 'gap-1.5 p-1'
              }`}
            >
              <div className={`flex shrink-0 items-center justify-center rounded border border-[#3c2313] bg-[#e9d5aa] ${isCompactLandscape ? 'h-5 w-5' : 'h-6 w-6'}`}>
                <img
                  src={getCurrencySpriteUrl('greenGems')}
                  alt="Green Gems"
                  className={isCompactLandscape ? 'h-3.5 w-3.5 object-contain' : 'h-4 w-4 object-contain'}
                />
              </div>
              <span
                className={`ck-currency-value rounded text-right font-mono font-black tabular-nums ${
                  isCompactLandscape
                    ? 'min-w-[36px] px-1.5 py-0.5 text-[11px]'
                    : 'min-w-[46px] px-2 py-0.5 text-xs'
                }`}
              >
                {formatNumber(snapshot.currencies.greenGems)}
              </span>
            </div>

            <div
              data-testid="hud-red-gems"
              className={`ck-currency-plaque flex w-fit items-center rounded-lg ${
                isCompactLandscape ? 'gap-1 p-0.5' : 'gap-1.5 p-1'
              }`}
            >
              <div className={`flex shrink-0 items-center justify-center rounded border border-[#3c2313] bg-[#e9d5aa] ${isCompactLandscape ? 'h-5 w-5' : 'h-6 w-6'}`}>
                <img
                  src={getCurrencySpriteUrl('redGems')}
                  alt="Red Gems"
                  className={isCompactLandscape ? 'h-3.5 w-3.5 object-contain' : 'h-4 w-4 object-contain'}
                />
              </div>
              <span
                className={`ck-currency-value rounded text-right font-mono font-black tabular-nums ${
                  isCompactLandscape
                    ? 'min-w-[36px] px-1.5 py-0.5 text-[11px]'
                    : 'min-w-[46px] px-2 py-0.5 text-xs'
                }`}
              >
                {formatNumber(snapshot.currencies.redGems)}
              </span>
            </div>

            {showSpicePill && (
              <div
                data-testid="hud-spice-bags"
                className={`ck-currency-plaque flex w-fit items-center rounded-lg ${
                  isCompactLandscape ? 'gap-1 p-0.5' : 'gap-1.5 p-1'
                }`}
                title="紫色香料袋：在秘制调味台撒料使料理售价 ×2"
              >
                <div className={`flex shrink-0 items-center justify-center rounded border border-[#3c2313] bg-[#e9d5aa] ${isCompactLandscape ? 'h-5 w-5' : 'h-6 w-6'}`}>
                  <img
                    src={CORE_SPRITES.spiceBag}
                    alt="Spice Bags"
                    className={isCompactLandscape ? 'h-3.5 w-3.5 object-contain' : 'h-4 w-4 object-contain'}
                  />
                </div>
                <span
                  className={`ck-currency-value rounded text-right font-mono font-black text-[#6d28d9] tabular-nums ${
                    isCompactLandscape
                      ? 'min-w-[36px] px-1.5 py-0.5 text-[11px]'
                      : 'min-w-[46px] px-2 py-0.5 text-xs'
                  }`}
                >
                  {snapshot.cooking.seasoningBags}
                </span>
              </div>
            )}

            {snapshot.scene === 'kitchen' && (() => {
              const equippedWeapon = getWeaponDef(snapshot.equippedWeaponId);
              return (
                <button
                  type="button"
                  data-testid="hud-weapon-plaque"
                  onClick={onOpenWeaponRack}
                  title={`大厨兵器架：当前装备「${equippedWeapon.nameZh}」（已解锁 ${snapshot.unlockedWeapons.length}/${WEAPONS.length}）— 点击切换兵器`}
                  className={`ck-currency-plaque group flex w-fit items-center rounded-lg border-amber-400/70 transition hover:brightness-110 ${
                    isCompactLandscape ? 'gap-1 p-0.5' : 'gap-1.5 p-1'
                  }`}
                >
                  <div
                    className={`flex shrink-0 items-center justify-center rounded border border-[#78350f] bg-amber-200/95 ${
                      isCompactLandscape ? 'h-5 w-5' : 'h-6 w-6'
                    }`}
                  >
                    <img
                      src={getWeaponSpriteUrl(equippedWeapon.id)}
                      alt={equippedWeapon.nameZh}
                      className={
                        isCompactLandscape
                          ? 'h-4 w-4 object-contain'
                          : 'h-5 w-5 object-contain'
                      }
                    />
                  </div>
                  <span
                    className={`ck-currency-value rounded font-black text-[#7c2d12] ${
                      isCompactLandscape
                        ? 'px-1.5 py-0.5 text-[10px]'
                        : 'px-2 py-0.5 text-[11px]'
                    }`}
                  >
                    {isCompactLandscape
                      ? `兵器 ${snapshot.unlockedWeapons.length}/${WEAPONS.length}`
                      : equippedWeapon.nameZh}
                  </span>
                </button>
              );
            })()}

            {snapshot.gamepadConnected && (
              <span
                data-testid="hud-gamepad-badge"
                className="ck-wood-pill self-start rounded-lg px-2 py-0.5 text-[10px] font-bold text-amber-200"
              >
                🎮 手柄已连接
              </span>
            )}
          </div>

          {/* Top-Center: Generous Tavern Quick-Action Strip (fixed short labels on mobile so all buttons fit without scrolling) */}
          {snapshot.scene === 'kitchen' && (
            <div
              data-testid="kitchen-top-actions"
              className={`pointer-events-auto flex min-w-0 flex-nowrap items-center justify-center overflow-x-auto pt-0.5 ${
                isCompactLandscape ? 'gap-1' : 'gap-1.5'
              }`}
            >
              <button
                type="button"
                data-testid="hud-skill-tree-btn"
                onClick={onOpenSkillTree}
                className={`ck-gold-btn relative flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl font-black shadow-md ${
                  isCompactLandscape
                    ? 'px-1.5 py-1 text-[11px]'
                    : 'px-3 py-1.5 text-xs'
                }`}
              >
                <img
                  src={CORE_SPRITES.stationStoveTree}
                  alt=""
                  className={isCompactLandscape ? 'h-3.5 w-3.5 object-contain' : 'h-4 w-4 object-contain'}
                />
                <span>技能树</span>
                {snapshot.affordableSkillCount > 0 && (
                  <span
                    data-testid="hud-skill-badge"
                    className="inline-flex h-4 min-w-4 animate-pulse items-center justify-center rounded-full border border-[#4c0519] bg-rose-600 px-1 font-mono text-[10px] font-black text-white"
                    title={`当前有 ${snapshot.affordableSkillCount} 项技能可升级`}
                  >
                    {snapshot.affordableSkillCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                data-testid="hud-biomes-btn"
                onClick={onOpenBiomes}
                title={activeBiome?.nameZh ?? '下地牢'}
                className={`ck-emerald-btn shrink-0 whitespace-nowrap rounded-xl font-black shadow-md ${
                  isCompactLandscape
                    ? 'px-1.5 py-1 text-[11px]'
                    : 'px-3 py-1.5 text-xs'
                }`}
              >
                ⚔️{' '}
                {isCompactLandscape
                  ? (COMPACT_BIOME_NAMES[snapshot.selectedBiomeId] ?? '地牢')
                  : (activeBiome?.nameZh ?? '下地牢')}
              </button>
              <button
                type="button"
                data-testid="hud-cooking-btn"
                onClick={onOpenCooking}
                className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl font-black shadow-md ${
                  isCompactLandscape
                    ? 'px-1.5 py-1 text-[11px]'
                    : 'px-3 py-1.5 text-xs'
                } ${
                  snapshot.cooking.hasAlternativeCookableRecipe
                    ? 'ck-gold-btn animate-pulse'
                    : 'ck-wood-btn'
                }`}
              >
                <img
                  src={CORE_SPRITES.stationRecipeBook}
                  alt=""
                  className={isCompactLandscape ? 'h-3.5 w-3.5 object-contain' : 'h-4 w-4 object-contain'}
                />
                <span>
                  {!isCompactLandscape &&
                  snapshot.cooking.hasAlternativeCookableRecipe
                    ? '可切菜谱'
                    : '菜谱'}
                </span>
              </button>
              <button
                type="button"
                data-testid="hud-trophy-cabinet-btn"
                onClick={onOpenTrophyCabinet}
                title={`奇珍展示柜（已收集 ${snapshot.trophyBonuses.collectedCount}/${snapshot.trophyBonuses.totalCount}）`}
                className={`ck-wood-btn flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl font-black shadow-md ${
                  isCompactLandscape
                    ? 'px-1.5 py-1 text-[11px]'
                    : 'px-2.5 py-1.5 text-xs'
                }`}
              >
                <img
                  src={CORE_SPRITES.stationTrophyCabinet}
                  alt=""
                  className={isCompactLandscape ? 'h-3.5 w-3.5 object-contain' : 'h-4 w-4 object-contain'}
                />
                <span>展示柜</span>
              </button>
              {snapshot.reunionFeast.unlocked && !snapshot.reunionFeast.alreadyHosted && (() => {
                const feast = snapshot.reunionFeast;
                const missingList = feast.requirements
                  .filter((r) => r.owned < r.required)
                  .map((r) => r.ingredientNameZh)
                  .join('、');
                const titleText = feast.canHost
                  ? '全区奇珍食材齐备！点击消耗各区奇珍食材各 1 份，烹制终极团圆宴'
                  : `集齐各区奇珍食材各 1 份即可烹制终极团圆宴（还缺：${missingList}）`;
                return (
                  <button
                    type="button"
                    data-testid="hud-reunion-feast-btn"
                    onClick={onHostReunionFeast}
                    title={titleText}
                    className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl font-black shadow-md ${
                      isCompactLandscape
                        ? 'px-1.5 py-1 text-[11px]'
                        : 'px-2.5 py-1.5 text-xs'
                    } ${
                      feast.canHost
                        ? 'ck-gold-btn animate-pulse'
                        : 'ck-wood-btn'
                    }`}
                  >
                    <span>🍕</span>
                    <span>
                      {isCompactLandscape
                        ? feast.canHost
                          ? '团圆'
                          : `${feast.readyCount}/${feast.totalCount}`
                        : feast.canHost
                          ? '烹制终极团圆宴'
                          : `团圆宴 ${feast.readyCount}/${feast.totalCount}`}
                    </span>
                  </button>
                );
              })()}
              {renderUtilityButtons('kitchen')}
            </div>
          )}

          {snapshot.scene === 'result' && (
            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleDebug}
                className="ck-wood-btn rounded-xl px-2.5 py-1 font-mono text-xs font-bold"
              >
                F1
              </button>
            </div>
          )}

          {/* Top-Right: Official Carved Wood Quest Board + Featured Dish Plaque */}
          {snapshot.scene === 'kitchen' && (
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
                  isCompactLandscape ? 'w-38' : 'w-56'
                }`}
                title="点击查看并领取全部委托任务"
              >
                {/* Carved Wooden Header Strip with 3D Brass Rivets */}
                <div
                  className={`relative flex items-center justify-center gap-1.5 border-b-2 border-[#2b180c] bg-gradient-to-b from-[#7f4a26] via-[#66381a] to-[#4e2912] shadow-[inset_0_1.5px_0_rgba(254,240,180,0.3)] ${
                    isCompactLandscape ? 'px-2 py-1' : 'px-3 py-1.5'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="absolute left-2 h-2 w-2 rounded-full border border-[#1b1416] bg-gradient-to-br from-[#fef08a] via-[#d97706] to-[#78350f] shadow-[0_1px_1px_rgba(0,0,0,0.5)]"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute right-2 h-2 w-2 rounded-full border border-[#1b1416] bg-gradient-to-br from-[#fef08a] via-[#d97706] to-[#78350f] shadow-[0_1px_1px_rgba(0,0,0,0.5)]"
                  />
                  <span
                    className={`font-serif font-black tracking-widest text-amber-100 drop-shadow-[0_1px_0_#1b1416] ${
                      isCompactLandscape ? 'text-[11px]' : 'text-xs'
                    }`}
                  >
                    委托任务
                  </span>
                  {snapshot.claimableQuestCount > 0 && (
                    <span
                      data-testid="hud-quests-badge"
                      className="inline-flex h-4 min-w-4 animate-bounce items-center justify-center rounded-full border border-[#4c0519] bg-rose-600 px-1 font-mono text-[10px] font-black text-white shadow-sm"
                    >
                      {snapshot.claimableQuestCount}
                    </span>
                  )}
                </div>

                {/* Recessed Parchment Body */}
                <div className={isCompactLandscape ? 'px-2 py-1.5' : 'px-3.5 py-2'}>
                  {featuredQuest && featuredTpl ? (
                    <div className="space-y-1">
                      <div className="line-clamp-1 text-[11px] font-bold text-[#3b200c]">
                        {featuredTpl.titleTemplateZh.replace(
                          '{target}',
                          String(featuredQuest.target),
                        )}
                      </div>
                      <div className="flex items-center justify-between font-mono text-[10px] font-black text-[#6b4226]">
                        <span>
                          {featuredQuest.progress}/{featuredQuest.target}
                        </span>
                        <span className="flex items-center gap-0.5 text-rose-700">
                          +{featuredQuest.rewardRedGems}
                          <img
                            src={getCurrencySpriteUrl('redGems')}
                            alt=""
                            className="h-3 w-3 object-contain"
                          />
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full border border-[#3b2314] bg-[#cbb286] shadow-inner">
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
                  ) : (
                    <div className="text-center text-[11px] font-bold text-[#6b4226]">
                      点击打开委托板
                    </div>
                  )}
                </div>
              </button>

              {(() => {
                const featDef = snapshot.cooking.featuredRecipeId
                  ? RECIPES_BY_ID.get(snapshot.cooking.featuredRecipeId)
                  : null;
                if (!featDef) return null;
                return (
                  <button
                    type="button"
                    data-testid="hud-featured-dish"
                    onClick={onOpenCooking}
                    className={`ck-hud-featured-plaque relative z-10 flex items-center gap-2 rounded-xl text-left transition hover:brightness-105 active:translate-y-0.5 ${
                      isCompactLandscape ? 'w-38 px-2 py-1' : 'w-56 px-2.5 py-1.5'
                    }`}
                    title={`今日热门料理：售卖「${featDef.nameZh}」立享 ×1.5 金币`}
                  >
                    <div
                      className={`flex shrink-0 items-center justify-center rounded-lg border border-[#c2410c]/70 bg-[#fffaf0] p-0.5 shadow-inner ${
                        isCompactLandscape ? 'h-7 w-7' : 'h-8 w-8'
                      }`}
                    >
                      <img
                        src={getDishSpriteUrl(featDef.id)}
                        alt={featDef.nameZh}
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[10px] font-black text-[#c2410c]">
                        👑 今日热门 ×1.5
                      </div>
                      <div className="truncate text-[11px] font-black text-[#2b1507]">
                        {featDef.nameZh}
                      </div>
                    </div>
                  </button>
                );
              })()}

              {/* 3-Star Gourmet Critic Reputation Tip Pill (next 3 dishes +30% gold) */}
              {snapshot.gourmetCritic.reputationDishesRemaining > 0 && (
                <div
                  data-testid="hud-critic-reputation-pill"
                  className={`relative z-10 flex items-center justify-between gap-1.5 rounded-xl border border-amber-400/85 bg-gradient-to-r from-[#78350f]/95 via-[#92400e]/95 to-[#78350f]/95 text-amber-100 shadow-md ${
                    isCompactLandscape
                      ? 'w-38 px-2 py-1 text-[10px]'
                      : 'w-56 px-2.5 py-1.5 text-[11px]'
                  }`}
                >
                  <span className="truncate font-black">
                    ⭐ 三星口碑 +30%
                  </span>
                  <span className="shrink-0 rounded-full bg-amber-300/20 px-1.5 py-px font-mono text-[10px] font-black text-amber-200">
                    余 {snapshot.gourmetCritic.reputationDishesRemaining} 碗
                  </span>
                </div>
              )}

              {/* Visiting Gourmet Critic 3-Day Specialty Order Card */}
              {snapshot.gourmetCritic.active && (() => {
                const critic = snapshot.gourmetCritic;
                const renderCriticCardBody = (isMobilePopover: boolean) => (
                  <div
                    data-testid="gourmet-critic-card"
                    className={`relative z-20 flex flex-col gap-1.5 rounded-xl border-2 border-[#b45309] bg-gradient-to-b from-[#fffbeb] via-[#fef3c7] to-[#fde68a]/90 text-left shadow-[0_10px_24px_rgba(24,10,4,0.52)] ${
                      isMobilePopover
                        ? 'w-64 p-2.5'
                        : 'w-56 p-2.5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5 border-b border-[#b45309]/25 pb-1.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#92400e]/70 bg-[#451a03]/90 p-0.5 shadow-inner">
                          <img
                            src={CORE_SPRITES.npcGourmetCritic}
                            alt="美食评论家"
                            className="h-full w-full object-contain"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-[11px] font-black text-[#7c2d12]">
                            🎩 美食评论家
                          </div>
                          <div
                            data-testid="gourmet-critic-days"
                            className="text-[9.5px] font-bold text-[#9a3412]"
                          >
                            {critic.daysRemaining <= 1
                              ? '今日最后 1 天'
                              : `候场剩余 ${critic.daysRemaining} 天`}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {onDismissCritic && (
                          <button
                            type="button"
                            data-testid="gourmet-critic-dismiss-btn"
                            onClick={() => {
                              setCriticDrawerOpen(false);
                              onDismissCritic();
                            }}
                            title="礼貌暂辞（无惩罚，2 个营业日后再来）"
                            className="rounded-md border border-[#92400e]/35 bg-[#78350f]/10 px-1.5 py-0.5 text-[9.5px] font-bold text-[#78350f] hover:bg-[#78350f]/20"
                          >
                            暂辞
                          </button>
                        )}
                        {isMobilePopover && (
                          <button
                            type="button"
                            onClick={() => setCriticDrawerOpen(false)}
                            className="flex h-5 w-5 items-center justify-center rounded-md border border-[#92400e]/40 bg-[#451a03]/85 text-[11px] font-black text-amber-100"
                            aria-label="收起特单"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col gap-1">
                      {critic.items.map((item) => (
                        <div
                          key={item.recipeId}
                          data-testid={`critic-item-${item.recipeId}`}
                          className={`flex items-center justify-between gap-1.5 rounded-lg border px-1.5 py-1 ${
                            item.completed
                              ? 'border-emerald-600/40 bg-emerald-100/75'
                              : 'border-[#b45309]/25 bg-[#fffaf0]/85'
                          }`}
                        >
                          <img
                            src={getDishSpriteUrl(item.recipeId)}
                            alt={item.nameZh}
                            className="h-6 w-6 shrink-0 object-contain"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[10.5px] font-black text-[#2b1507]">
                              {item.nameZh}
                            </div>
                            <div className="flex items-center gap-1 text-[9.5px] font-bold text-[#78350f]">
                              <span className="font-mono font-black text-[#9a3412]">
                                {item.deliveredCount}/{item.requiredCount}
                              </span>
                              {!item.completed && (
                                <span className="truncate text-[#92400e]/85">
                                  · {item.sourceBiomeNameZh}
                                </span>
                              )}
                            </div>
                          </div>
                          {item.completed ? (
                            <span className="shrink-0 rounded-md bg-emerald-700 px-1.5 py-0.5 text-[9.5px] font-black text-white">
                              ✓ 完成
                            </span>
                          ) : item.canCookNow ? (
                            <button
                              type="button"
                              data-testid={`critic-cook-btn-${item.recipeId}`}
                              onClick={() => {
                                setCriticDrawerOpen(false);
                                onSelectRecipeFromCritic?.(item.recipeId);
                              }}
                              className="shrink-0 rounded-md border border-emerald-800 bg-emerald-600 px-1.5 py-0.5 text-[9.5px] font-black text-white shadow-xs hover:brightness-110"
                            >
                              去烹饪
                            </button>
                          ) : (
                            <button
                              type="button"
                              data-testid={`critic-biome-btn-${item.recipeId}`}
                              onClick={() => {
                                setCriticDrawerOpen(false);
                                onSelectBiomeFromCritic?.(item.sourceBiomeId);
                              }}
                              className="shrink-0 rounded-md border border-[#9a3412] bg-[#d97706] px-1.5 py-0.5 text-[9.5px] font-black text-white shadow-xs hover:brightness-110"
                            >
                              去寻材
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    {critic.rewardPreview && (
                      <div className="flex flex-wrap items-center justify-between gap-1 rounded-lg bg-[#451a03]/10 px-2 py-1 text-[9.5px] font-black text-[#78350f]">
                        <span>满星赏</span>
                        <span className="font-mono text-[#9a3412]">
                          🪙+{formatNumber(critic.rewardPreview.gold)} · 🌶️+
                          {critic.rewardPreview.spiceBags} · 💚+
                          {critic.rewardPreview.greenGems} · ⭐口碑
                        </span>
                      </div>
                    )}
                  </div>
                );

                if (isCompactLandscape) {
                  return null;
                }

                return renderCriticCardBody(false);
              })()}
            </div>
          )}

          {/* Shared Mobile Kitchen Top-Center Flex Row: Backpack Pill + Gourmet Critic Pill (hidden on Result screen!) */}
          {snapshot.scene === 'kitchen' && (isTouchDevice || isCompactLandscape) && (
            <div
              data-testid="mobile-kitchen-pill-row"
              className="pointer-events-none fixed top-[max(3.15rem,calc(env(safe-area-inset-top)+2.85rem))] left-1/2 z-30 flex -translate-x-1/2 items-start justify-center gap-2"
            >
              <InventoryBar
                snapshot={snapshot}
                isTouchDevice={isTouchDevice}
                isCompactLandscape={isCompactLandscape}
                inlineKitchenPill
              />
              {isCompactLandscape && snapshot.gourmetCritic.active && (() => {
                const critic = snapshot.gourmetCritic;
                const totalRequired = critic.items.reduce(
                  (sum, it) => sum + it.requiredCount,
                  0,
                );
                const totalDelivered = critic.items.reduce(
                  (sum, it) => sum + it.deliveredCount,
                  0,
                );
                return (
                  <button
                    type="button"
                    data-testid="gourmet-critic-mobile-toggle"
                    onClick={() => setCriticDrawerOpen((v) => !v)}
                    className="pointer-events-auto flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-[#d97706] bg-gradient-to-r from-[#7c2d12]/95 via-[#9a3412]/95 to-[#7c2d12]/95 px-2.5 py-1 text-left text-[10.5px] font-black text-amber-100 shadow-md backdrop-blur-xs"
                  >
                    <img
                      src={CORE_SPRITES.npcGourmetCritic}
                      alt=""
                      className="h-3.5 w-3.5 shrink-0 object-contain"
                    />
                    <span>特单</span>
                    <span className="rounded-full bg-amber-300/20 px-1.5 py-px font-mono text-[9.5px] text-amber-200">
                      {totalDelivered}/{totalRequired}·{critic.daysRemaining}天
                    </span>
                  </button>
                );
              })()}
            </div>
          )}
        </header>
      ) : (
        /* === OFFICIAL DUNGEON HUD (steam_ss_0/2/4.jpg) === */
        <>
          <header
            className={`ck-safe-top ck-safe-sides pointer-events-none fixed top-0 left-0 z-30 flex items-start justify-between gap-1.5 transition-[right] ${
              isCompactLandscape ? 'py-1' : 'gap-2 px-3 py-2'
            } ${debugOpen ? 'right-[21.5rem]' : 'right-0'}`}
          >
            {/* Top-Left: Square Wooden Chef Portrait + Chef-Hat HP Pips + Brass Stopwatch Timer */}
            <div className={`pointer-events-auto flex shrink-0 items-center ${isCompactLandscape ? 'gap-1.5' : 'gap-2.5'}`}>
              <div
                className={`ck-currency-plaque flex shrink-0 items-center justify-center rounded-xl p-1 ${
                  isCompactLandscape ? 'h-9 w-9' : 'h-12 w-12'
                }`}
              >
                <img
                  src={CORE_SPRITES.chefKnight}
                  alt="Chef Knight"
                  className="h-full w-full object-contain"
                />
              </div>

              <div className="flex flex-col gap-0.5 sm:gap-1">
                {/* White Chef-Hat Health Pips */}
                <div
                  data-testid="hud-hp"
                  aria-label={`生命值 ${snapshot.player.hp}/${snapshot.player.maxHp}`}
                  title={`生命值 ${snapshot.player.hp}/${snapshot.player.maxHp}`}
                  className="flex items-center gap-0.5 sm:gap-1"
                >
                  {Array.from({ length: totalHats }, (_, i) => (
                    <svg
                      key={i}
                      viewBox="0 0 28 24"
                      className={`transition ${
                        isCompactLandscape ? 'h-3.5 w-4' : 'h-4 w-5'
                      } ${i < litHats ? 'opacity-100' : 'opacity-25'}`}
                      aria-hidden="true"
                    >
                      <path
                        d="M5 17 C1 15 2 7 9 7 C11 2 17 2 19 7 C26 7 27 15 23 17 L21 21 L7 21 Z"
                        fill={i < litHats ? '#f7f4ec' : '#3a3438'}
                        stroke="#1b1416"
                        strokeWidth="2.4"
                      />
                    </svg>
                  ))}
                </div>

                {/* Official Brass Kitchen Stopwatch Countdown Bar */}
                <div
                  data-testid="hud-timer"
                  className="flex items-center gap-1 sm:gap-1.5"
                >
                  <span
                    className={`flex items-center justify-center rounded-full border-2 border-[#1b1416] bg-[#f3e4c3] font-black ${
                      isCompactLandscape ? 'h-5 w-5 text-[10px]' : 'h-6 w-6 text-xs'
                    } ${lowTime ? 'animate-pulse text-rose-600' : 'text-[#5c361a]'}`}
                  >
                    ⏱
                  </span>
                  <div
                    className={`overflow-hidden rounded-full border-2 border-[#3b2314] bg-[#2a1a14] shadow-inner ${
                      isCompactLandscape ? 'h-3 w-24' : 'h-3.5 w-44'
                    }`}
                  >
                    <div
                      className={`h-full transition-[width] ${
                        lowTime
                          ? 'bg-gradient-to-r from-rose-600 to-rose-400'
                          : midTime
                            ? 'bg-gradient-to-r from-amber-500 to-yellow-300'
                            : 'bg-gradient-to-r from-[#d4a520] to-[#facc15]'
                      }`}
                      style={{ width: `${Math.round(timerRatio * 100)}%` }}
                    />
                  </div>
                  <span
                    className={`w-10 font-mono font-black drop-shadow sm:w-11 ${
                      isCompactLandscape ? 'text-[11px]' : 'text-xs'
                    } ${lowTime ? 'text-rose-400' : 'text-amber-100'}`}
                  >
                    {snapshot.run.timeRemainingSec.toFixed(1)}s
                  </span>
                </div>
              </div>
            </div>

            {/* Top-Right: Strictly Single-Row Floor Quota + Compact Controls (never wraps onto top-right Bag badge!) */}
            <div className="pointer-events-auto flex min-w-0 flex-col items-end">
              <div
                data-testid="dungeon-top-actions"
                className={`flex max-w-full flex-nowrap items-center justify-end overflow-x-auto ${
                  isCompactLandscape ? 'gap-1' : 'gap-2'
                }`}
              >
                <div
                  data-testid="hud-kills"
                  className={`flex shrink-0 items-center whitespace-nowrap rounded-xl border-2 border-[#2b180c] bg-[#1e1513]/90 ${
                    isCompactLandscape ? 'gap-1 px-1.5 py-0.5' : 'gap-2 px-2.5 py-1'
                  }`}
                >
                  {snapshot.run.bigChestOpened ? (
                    <span className="font-mono text-[11px] font-black text-emerald-300 sm:text-xs">
                      {snapshot.run.remainingEnemies > 0
                        ? isCompactLandscape
                          ? `👑 余 ${snapshot.run.remainingEnemies} 怪`
                          : `👑 宝箱已破 · 余 ${snapshot.run.remainingEnemies} 怪`
                        : '🏆 凯旋结算中…'}
                    </span>
                  ) : snapshot.run.bigChestSpawned ? (
                    <span className="font-mono text-[11px] font-black text-amber-300 sm:text-xs">
                      👑 {isCompactLandscape ? '大宝箱' : '一刀开箱'}
                    </span>
                  ) : snapshot.run.activeBoss ? (
                    <span className="font-mono text-[11px] font-black text-rose-300 sm:text-xs">
                      👹 {isCompactLandscape ? '头领战' : '生态头领'}
                    </span>
                  ) : snapshot.run.layerPortalOpen ? (
                    <span className="font-mono text-[11px] font-black text-sky-300 sm:text-xs">
                      🌀 {isCompactLandscape ? '传送门' : '传送门已开'}
                    </span>
                  ) : (
                    <>
                      <div
                        className={`h-2.5 overflow-hidden rounded-full border-2 border-[#3b2314] bg-[#2a1a14] sm:h-3 ${
                          isCompactLandscape ? 'w-12' : 'w-32'
                        }`}
                      >
                        <div
                          className="h-full bg-gradient-to-r from-[#588a32] to-[#84cc16] transition-[width]"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.round(
                                (snapshot.run.layerKills /
                                  Math.max(1, snapshot.run.layerKillTarget)) *
                                  100,
                              ),
                            )}%`,
                          }}
                        />
                      </div>
                      <span className="font-mono text-[10px] font-black text-lime-200 sm:text-[11px]">
                        {snapshot.run.layerKills}/{snapshot.run.layerKillTarget}
                      </span>
                    </>
                  )}
                  <span className="font-serif text-xs font-black text-amber-200 sm:text-sm">
                    {snapshot.run.layerIndex}F
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onSetAutoAttack(!snapshot.autoAttack)}
                  className={`shrink-0 whitespace-nowrap rounded-xl px-2 py-1 text-xs font-bold ${
                    snapshot.autoAttack ? 'ck-gold-btn' : 'ck-wood-btn'
                  }`}
                  title="开启后将按攻速自动挥砍"
                >
                  🔪 {isCompactLandscape ? (snapshot.autoAttack ? '开' : '关') : `自动: ${snapshot.autoAttack ? '开' : '关'}`}
                </button>

                <button
                  type="button"
                  data-testid="hud-quests-btn"
                  onClick={onOpenQuests}
                  className={`relative shrink-0 whitespace-nowrap rounded-xl px-2 py-1 text-xs font-bold ${
                    snapshot.claimableQuestCount > 0
                      ? 'ck-crimson-btn'
                      : 'ck-wood-btn'
                  }`}
                >
                  📜
                  {snapshot.claimableQuestCount > 0 && (
                    <span
                      data-testid="hud-quests-badge"
                      className="ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full border border-[#4c0519] bg-amber-300 px-1 font-mono text-[10px] font-black text-[#4c0519]"
                    >
                      {snapshot.claimableQuestCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  data-testid="hud-pause-btn"
                  onClick={onPauseDungeon}
                  className="ck-wood-btn shrink-0 rounded-xl px-2 py-1 text-xs font-bold"
                  title={t(locale, 'hud_pause')}
                  aria-label="Pause"
                >
                  ⏸️
                </button>

                {renderUtilityButtons()}

                <button
                  type="button"
                  data-testid="hud-return-kitchen-btn"
                  onClick={() => onGoToScene('kitchen')}
                  className="ck-wood-btn shrink-0 whitespace-nowrap rounded-xl px-2 py-1 text-xs font-bold"
                >
                  🍲 {isCompactLandscape ? '' : '厨房'}
                </button>
              </div>
            </div>
          </header>

          {/* Slim Horizontal Dungeon Status & Currency Strip tucked in the non-walkable top-wall band */}
          <aside
            data-testid="dungeon-status-strip"
            className={`pointer-events-none fixed left-[max(0.5rem,env(safe-area-inset-left))] z-20 flex max-w-[calc(100vw-6.5rem)] flex-wrap items-center rounded-xl border border-[#3b2314]/85 bg-[#161113]/62 font-mono font-bold text-amber-100 backdrop-blur-[2px] ${
              isCompactLandscape
                ? 'top-[max(2.9rem,calc(env(safe-area-inset-top)+2.65rem))] gap-x-2 gap-y-0.5 px-2 py-0.5 text-[10px]'
                : 'top-[max(4.15rem,calc(env(safe-area-inset-top)+3.85rem))] gap-x-2.5 gap-y-1 px-2.5 py-1 text-[11px]'
            }`}
          >
            <span className="shrink-0 font-black text-amber-300/95">
              {activeBiome?.nameZh} {snapshot.run.layerIndex}/4
            </span>

            <span className="h-3 w-px bg-amber-200/20" aria-hidden="true" />

            <span
              data-testid="hud-gold"
              className="flex shrink-0 items-center gap-1 text-amber-200"
            >
              <img
                src={getCurrencySpriteUrl('gold')}
                alt="Gold"
                className="h-3.5 w-3.5 object-contain"
              />
              {formatNumber(snapshot.currencies.gold)}
            </span>
            <span
              data-testid="hud-green-gems"
              className="flex shrink-0 items-center gap-1 text-emerald-300"
            >
              <img
                src={getCurrencySpriteUrl('greenGems')}
                alt="Green Gems"
                className="h-3.5 w-3.5 object-contain"
              />
              {formatNumber(snapshot.currencies.greenGems)}
            </span>
            <span
              data-testid="hud-red-gems"
              className="flex shrink-0 items-center gap-1 text-rose-300"
            >
              <img
                src={getCurrencySpriteUrl('redGems')}
                alt="Red Gems"
                className="h-3.5 w-3.5 object-contain"
              />
              {formatNumber(snapshot.currencies.redGems)}
            </span>
            {showSpicePill && (
              <span
                data-testid="hud-spice-bags"
                className="flex shrink-0 items-center gap-1 text-purple-300"
              >
                <img
                  src={CORE_SPRITES.spiceBag}
                  alt="Spice Bags"
                  className="h-3.5 w-3.5 object-contain"
                />
                {snapshot.cooking.seasoningBags}
              </span>
            )}

            {snapshot.run.layerDamageMult > 1.01 && (
              <span
                data-testid="hud-layer-dmg-badge"
                className="shrink-0 rounded border border-amber-500/60 bg-amber-500/22 px-1.5 py-px text-[10px] font-black text-amber-200"
              >
                ⚔️ +{Math.round((snapshot.run.layerDamageMult - 1) * 100)}%
              </span>
            )}
            {snapshot.run.shieldCharges > 0 && (
              <span
                data-testid="hud-shield-badge"
                className="shrink-0 rounded border border-sky-400/70 bg-sky-500/25 px-1.5 py-px text-[10px] font-black text-sky-200"
              >
                🛡️×{snapshot.run.shieldCharges}
              </span>
            )}
            {snapshot.run.adrenalineRemainingSec > 0 && (
              <span
                data-testid="hud-adrenaline-badge"
                className="shrink-0 animate-pulse rounded border border-yellow-400/80 bg-yellow-500/28 px-1.5 py-px text-[10px] font-black text-yellow-200"
              >
                ⚡ {snapshot.run.adrenalineRemainingSec.toFixed(1)}s
              </span>
            )}
            {snapshot.run.feverRemainingSec > 0 ? (
              <span
                data-testid="hud-fever-badge"
                title="猛火狂热生效中：挥砍攻速 +10%，移动速度 +6%"
                className="shrink-0 animate-pulse rounded border border-orange-400/90 bg-gradient-to-r from-orange-600/65 to-amber-500/50 px-1.5 py-px text-[10px] font-black text-amber-100 shadow-sm"
              >
                {isCompactLandscape
                  ? `🔥 狂热 ${snapshot.run.feverRemainingSec.toFixed(1)}s 攻速+10% 移速+6%`
                  : `🔥 猛火狂热 ${snapshot.run.feverRemainingSec.toFixed(1)}s · 攻速+10% 移速+6%`}
              </span>
            ) : snapshot.run.comboCount >= 3 ? (
              <span
                data-testid="hud-combo-badge"
                title="连续击杀积攒猛火狂热，点燃后 5 秒内挥砍攻速 +10%、移动速度 +6%"
                className="shrink-0 rounded border border-orange-500/70 bg-orange-600/30 px-1.5 py-px text-[10px] font-black tabular-nums text-orange-200"
              >
                {isCompactLandscape
                  ? `🔥 连击×${snapshot.run.comboCount}（蓄力狂热）`
                  : `🔥 连击 ×${snapshot.run.comboCount}（蓄力狂热：攻速+10% 移速+6%）`}
              </span>
            ) : null}
            {snapshot.run.activeBlessings.length > 0 && (
              <span
                data-testid="hud-active-blessings"
                className="flex shrink-0 items-center gap-1"
              >
                {snapshot.run.activeBlessings.map((entry) => {
                  const bDef = BLESSINGS_BY_ID.get(entry.id);
                  if (!bDef) return null;
                  const rarityPillClass: Record<BlessingRarity, string> = {
                    common: 'border-stone-400/70 bg-stone-600/35 text-stone-100',
                    uncommon: 'border-blue-400/80 bg-blue-600/35 text-blue-100',
                    rare: 'border-purple-400/80 bg-purple-600/35 text-purple-100',
                    epic: 'border-orange-400/90 bg-orange-600/40 text-orange-100',
                  };
                  return (
                    <span
                      key={entry.id}
                      title={`${formatBlessingTitle(bDef, entry.rarity)}：${bDef.tiers[entry.rarity].descZh}`}
                      className={`inline-flex items-center gap-0.5 rounded border px-1 py-px text-[10px] font-black ${rarityPillClass[entry.rarity]}`}
                    >
                      <img
                        src={getBlessingSpriteUrl(entry.id)}
                        alt={bDef.nameZh}
                        className="h-3.5 w-3.5 shrink-0 object-contain"
                      />
                      {!isCompactLandscape && (
                        <span>
                          {formatBlessingTitle(bDef, entry.rarity)}
                        </span>
                      )}
                    </span>
                  );
                })}
                {snapshot.run.activeSynergyIds.map((synId) => {
                  const syn = BLESSING_SYNERGIES_BY_ID.get(synId);
                  if (!syn) return null;
                  return (
                    <span
                      key={syn.id}
                      data-testid="hud-active-synergy"
                      title={`✨ 羁绊共鸣·${syn.nameZh}：${syn.descZh}`}
                      className="inline-flex items-center gap-0.5 rounded border border-amber-300 bg-gradient-to-r from-amber-700/90 to-orange-600/90 px-1.5 py-px text-[10px] font-black text-amber-50 shadow-sm"
                    >
                      <span>✨{syn.icon}</span>
                      {!isCompactLandscape && <span>{syn.nameZh}</span>}
                    </span>
                  );
                })}
              </span>
            )}

            {!isCompactLandscape && !isTouchDevice && runIngredients.length > 0 && (
              <>
                <span className="h-3 w-px bg-amber-200/20" aria-hidden="true" />
                <span className="flex shrink-0 items-center gap-2">
                  {runIngredients.map(([ingId, qty]) => {
                    const def = INGREDIENTS_BY_ID.get(ingId);
                    return (
                      <span
                        key={ingId}
                        className="flex items-center gap-0.5 text-amber-50"
                      >
                        <img
                          src={getIngredientSpriteUrl(ingId)}
                          alt={def?.nameZh ?? ingId}
                          className="h-3.5 w-3.5 object-contain"
                        />
                        <span>{qty}</span>
                      </span>
                    );
                  })}
                </span>
              </>
            )}
          </aside>

          {/* Compact 3×3 Parchment Room Minimap (top-right, zero overlap with mobile thumb controls) */}
          {snapshot.run.roomMap.rooms.length > 1 && (
            <aside
              data-testid="hud-dungeon-minimap"
              className={`pointer-events-none fixed z-20 flex flex-col items-center rounded-xl border-2 border-[#5c361a] bg-[#211510]/85 shadow-lg backdrop-blur-[2px] ${
                isCompactLandscape
                  ? 'top-[max(2.9rem,calc(env(safe-area-inset-top)+2.65rem))] gap-0.5 p-1'
                  : 'top-[max(4.15rem,calc(env(safe-area-inset-top)+3.85rem))] gap-1 p-1.5'
              } ${
                debugOpen
                  ? 'right-[22rem]'
                  : 'right-[max(0.5rem,env(safe-area-inset-right))]'
              }`}
            >
              <div
                className={`grid grid-cols-3 ${
                  isCompactLandscape ? 'gap-0.5' : 'gap-1'
                }`}
              >
                {([-1, 0, 1] as const).flatMap((gy) =>
                  ([-1, 0, 1] as const).map((gx) => {
                    const room = snapshot.run.roomMap.rooms.find(
                      (r) => r.gx === gx && r.gy === gy,
                    );
                    const cellSize = isCompactLandscape
                      ? 'h-4 w-4 text-[9px]'
                      : 'h-5 w-5 text-[11px]';
                    if (!room) {
                      return (
                        <div
                          key={`${gx}_${gy}`}
                          className={cellSize}
                          aria-hidden="true"
                        />
                      );
                    }
                    const icon = room.hasPortalOrBoss
                      ? snapshot.run.layerIndex === 4
                        ? '👑'
                        : '🌀'
                      : room.sealed
                        ? '✓'
                        : room.kind === 'hub'
                          ? '⚔️'
                          : room.kind === 'treasure'
                            ? '🎁'
                            : room.kind === 'curio'
                              ? '✨'
                              : '🥩';
                    return (
                      <div
                        key={room.id}
                        data-testid={`minimap-room-${room.id}`}
                        data-current={room.current ? 'true' : 'false'}
                        data-visited={room.visited ? 'true' : 'false'}
                        data-sealed={room.sealed ? 'true' : 'false'}
                        className={`flex items-center justify-center rounded border font-black leading-none ${cellSize} ${
                          room.current
                            ? 'border-amber-300 bg-amber-400/95 text-[#2b1507] shadow-[0_0_6px_rgba(251,191,36,0.9)]'
                            : room.hasPortalOrBoss
                              ? 'animate-pulse border-sky-300 bg-sky-500/45 text-sky-100'
                              : room.sealed
                                ? 'border-emerald-600/70 bg-emerald-950/80 text-emerald-300'
                                : room.visited
                                  ? 'border-amber-600/80 bg-[#5c3d24]/90 text-amber-100'
                                  : 'border-amber-700/70 bg-[#2d1d14]/90 text-amber-200/85'
                        }`}
                      >
                        {icon}
                      </div>
                    );
                  }),
                )}
              </div>
              <div
                data-testid="hud-current-room-label"
                className={`max-w-[76px] truncate font-black tracking-tight text-amber-200 ${
                  isCompactLandscape ? 'text-[9px]' : 'text-[10px]'
                }`}
              >
                {snapshot.run.roomMap.currentRoomNameZh}
              </div>
            </aside>
          )}

          {/* Dedicated Top-Center Layer 4 Biome Mini-Boss HP Bar (slim translucent glass to preserve combat visibility) */}
          {snapshot.run.activeBoss && (
            <div
              data-testid="hud-boss-bar"
              className={`pointer-events-none fixed right-0 left-0 z-30 flex justify-center px-3 ${
                isCompactLandscape
                  ? 'top-[max(2.75rem,calc(env(safe-area-inset-top)+2.5rem))]'
                  : 'top-[3.75rem]'
              }`}
            >
              <div
                className={`flex w-full flex-col rounded-xl border bg-[#1a0d08]/55 shadow-md backdrop-blur-[2px] transition-colors ${
                  snapshot.run.activeBoss.telegraphing
                    ? 'border-rose-400/90 ring-1 ring-rose-500/60'
                    : 'border-amber-400/45'
                } ${
                  isCompactLandscape
                    ? 'max-w-[240px] gap-0.5 px-2.5 py-0.5'
                    : 'max-w-[340px] gap-0.5 px-3 py-1'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`truncate font-black text-amber-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] ${
                      isCompactLandscape ? 'text-[10px]' : 'text-[11px]'
                    }`}
                  >
                    👑 {snapshot.run.activeBoss.nameZh}
                  </span>
                  <span
                    className={`shrink-0 font-mono font-black text-rose-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] ${
                      isCompactLandscape ? 'text-[9.5px]' : 'text-[10.5px]'
                    }`}
                  >
                    {snapshot.run.activeBoss.hp} / {snapshot.run.activeBoss.maxHp}
                  </span>
                </div>
                <div
                  className={`w-full overflow-hidden rounded-full border border-[#2b1507]/80 bg-[#140a06]/70 ${
                    isCompactLandscape ? 'h-1.5' : 'h-2'
                  }`}
                >
                  <div
                    className={`h-full transition-[width] duration-100 ${
                      snapshot.run.activeBoss.telegraphing
                        ? 'bg-gradient-to-r from-[#f97316] via-[#ef4444] to-[#fde047]'
                        : 'bg-gradient-to-r from-[#991b1b] via-[#dc2626] to-[#f59e0b]'
                    }`}
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(
                          100,
                          Math.round(
                            (snapshot.run.activeBoss.hp /
                              Math.max(1, snapshot.run.activeBoss.maxHp)) *
                              100,
                          ),
                        ),
                      )}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Center-Top Layer Transition Banner (positioned cleanly below the status strip) */}
          {snapshot.layerBanner &&
            !snapshot.run.activeBoss &&
            !snapshot.synergyToast &&
            !snapshot.trophyToast && (
            <div
              className={`pointer-events-none fixed right-0 left-0 z-30 flex justify-center ${
                isCompactLandscape
                  ? 'top-[max(5.5rem,calc(env(safe-area-inset-top)+5.2rem))]'
                  : 'top-[7.25rem]'
              }`}
            >
              <div
                data-testid="layer-banner"
                className="ck-parchment rounded-full px-4 py-1 text-xs font-black tracking-wide text-[#5c2d0e] sm:px-5"
              >
                ⚔️ {snapshot.layerBanner.text}
              </div>
            </div>
          )}

          {/* Bottom-Center Signature Skill Slots (compact icon-only squares on phones, readable pills on tablets/desktop) */}
          {snapshot.unlockedSignatureSkills.length > 0 && (
            <div
              data-testid="hud-signatures"
              className={`pointer-events-none fixed right-0 left-0 z-30 flex justify-center ${
                isCompactLandscape
                  ? 'bottom-[max(0.25rem,env(safe-area-inset-bottom))]'
                  : isTouchDevice
                    ? 'bottom-[max(0.5rem,env(safe-area-inset-bottom))]'
                    : 'bottom-11'
              }`}
            >
              <div
                className={`flex items-center rounded-xl ${
                  isCompactLandscape
                    ? 'gap-1 border-2 border-[#2b180c] bg-[#1e1513]/72 px-1.5 py-1 backdrop-blur-xs'
                    : 'ck-wood-pill gap-1.5 px-2.5 py-1 text-[11px]'
                }`}
              >
                {snapshot.unlockedSignatureSkills.map((sid) => {
                  const cdRatio = snapshot.run.signatureCooldowns[sid] ?? 0;
                  const readyPct = Math.round((1 - cdRatio) * 100);
                  const compactSlot = isCompactLandscape;
                  return (
                    <span
                      key={sid}
                      title={SIGNATURE_LABELS[sid]}
                      className={`relative flex items-center justify-center overflow-hidden rounded-lg border-2 border-[#2b180c] bg-[#2a170c] font-bold text-amber-100 ${
                        compactSlot ? 'h-7 w-7 p-0.5' : 'gap-1 px-2 py-0.5'
                      }`}
                    >
                      <span
                        className="pointer-events-none absolute inset-y-0 left-0 bg-amber-500/38 transition-[width]"
                        style={{ width: `${readyPct}%` }}
                      />
                      <img
                        src={getSignatureSpriteUrl(sid)}
                        alt={SIGNATURE_LABELS[sid]}
                        className={`relative z-10 object-contain ${
                          compactSlot ? 'h-5 w-5' : 'h-4 w-4'
                        }`}
                      />
                      {!compactSlot && (
                        <span className="relative z-10">{SIGNATURE_LABELS[sid]}</span>
                      )}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* Bespoke Golden Trophy Card Achievement Unlocked Banner */}
      {snapshot.achievementToast && (
        <div
          data-testid="achievement-toast"
          className={`ck-trophy-banner pointer-events-none fixed bottom-16 z-40 flex items-center gap-3 overflow-hidden rounded-2xl px-4 py-2.5 transition-[right] ${
            debugOpen ? 'right-[21.75rem]' : 'right-4'
          }`}
        >
          <span className="ck-trophy-shimmer" aria-hidden="true" />
          <div className="relative z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#78350f] bg-gradient-to-b from-[#fef9c3] to-[#f59e0b] shadow-inner">
            <img
              src={getAchievementSpriteUrl(snapshot.achievementToast.achievementId)}
              alt=""
              className="h-8 w-8 object-contain drop-shadow"
            />
            <span className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-[#78350f] bg-[#fffbeb] text-[10px] shadow">
              🏆
            </span>
          </div>
          <div className="relative z-10">
            <div className="text-[10px] font-black tracking-wider text-[#9a3412]">
              ✨ 成就解锁
            </div>
            <div className="text-xs font-black text-[#2b1507]">
              {snapshot.achievementToast.nameZh}
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Warm Golden Radiance Flash when a Rare Trophy Drops */}
      {snapshot.trophyFlashRatio > 0.01 && (
        <div
          data-testid="trophy-flash-overlay"
          aria-hidden="true"
          style={{
            opacity: Math.min(1, snapshot.trophyFlashRatio * 0.9),
            background:
              'radial-gradient(circle at 50% 42%, rgba(254, 240, 138, 0.34) 0%, rgba(251, 191, 36, 0.22) 48%, rgba(245, 158, 11, 0.38) 100%)',
          }}
          className="pointer-events-none fixed inset-0 z-35 transition-opacity duration-75"
        />
      )}

      {/* Prominent Top-Center Golden Celebration Banner for Rare Monster/Boss Trophy Drops */}
      {snapshot.trophyToast && (
        <div
          data-testid="trophy-toast"
          className={`pointer-events-none fixed right-0 left-0 z-40 flex justify-center px-3 ${
            isCompactLandscape
              ? 'top-[max(3.2rem,calc(env(safe-area-inset-top)+2.95rem))]'
              : 'top-[4.4rem]'
          }`}
        >
          <div className="ck-trophy-banner relative flex items-center gap-3 overflow-hidden rounded-2xl border-2 border-amber-300 px-4 py-2.5 shadow-[0_0_32px_rgba(251,191,36,0.72),0_12px_30px_rgba(0,0,0,0.55)]">
            <span className="ck-trophy-shimmer" aria-hidden="true" />
            <div className="relative z-10 flex h-13 w-13 shrink-0 items-center justify-center rounded-xl border-2 border-[#78350f] bg-gradient-to-b from-[#fef9c3] via-[#fde047] to-[#f59e0b] p-1 shadow-[0_0_18px_rgba(250,204,21,0.85)]">
              <img
                src={getTrophySpriteUrl(snapshot.trophyToast.trophyId)}
                alt=""
                className="h-full w-full object-contain drop-shadow"
              />
              <span className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-[#78350f] bg-[#fffbeb] text-[10px] shadow">
                {snapshot.trophyToast.isBoss ? '👑' : '🏆'}
              </span>
            </div>
            <div className="relative z-10 min-w-0">
              <div className="text-[10.5px] font-black tracking-wider text-[#9a3412]">
                {snapshot.trophyToast.biomeSetCompletedNameZh
                  ? `👑 「${snapshot.trophyToast.biomeSetCompletedNameZh}」4/4 全藏金框点亮！`
                  : snapshot.trophyToast.isNew
                    ? '✨ 稀世奇珍入柜！'
                    : '✨ 再获稀世奇珍！'}
              </div>
              <div className="truncate text-sm font-black text-[#2b1507]">
                {snapshot.trophyToast.nameZh}
              </div>
              <div className="text-[10.5px] font-bold text-[#78350f]">
                {snapshot.trophyToast.biomeSetCompletedNameZh
                  ? '套装祝福激活：全局伤害 +1.5% · 菜价 +1% · 时长 +1s'
                  : `源自 ${snapshot.trophyToast.sourceNameZh} · 已陈列至厨房奇珍展示柜`}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Prominent Top-Center Celebration Banner for Blessing Synergy Awakening */}
      {snapshot.synergyToast && (
        <div
          data-testid="synergy-toast"
          className={`pointer-events-none fixed right-0 left-0 z-40 flex justify-center px-3 ${
            isCompactLandscape
              ? 'top-[max(4.0rem,calc(env(safe-area-inset-top)+3.6rem))]'
              : 'top-[6.2rem]'
          }`}
        >
          <div className="ck-trophy-banner relative flex items-center gap-3 overflow-hidden rounded-2xl border-2 border-amber-400 px-4 py-2.5 shadow-[0_0_30px_rgba(251,146,60,0.7),0_12px_28px_rgba(0,0,0,0.55)]">
            <span className="ck-trophy-shimmer" aria-hidden="true" />
            <div className="relative z-10 flex shrink-0 items-center -space-x-2">
              {snapshot.synergyToast.pair.map((bid) => (
                <div
                  key={bid}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#78350f] bg-gradient-to-b from-[#fef9c3] via-[#fde047] to-[#f59e0b] p-1 shadow"
                >
                  <img
                    src={getBlessingSpriteUrl(bid)}
                    alt=""
                    className="h-full w-full object-contain drop-shadow"
                  />
                </div>
              ))}
            </div>
            <div className="relative z-10 min-w-0">
              <div className="text-[10.5px] font-black tracking-wider text-[#9a3412]">
                ✨ 灶火羁绊觉醒！
              </div>
              <div className="truncate text-sm font-black text-[#2b1507]">
                {snapshot.synergyToast.icon} {snapshot.synergyToast.nameZh}
              </div>
              <div className="truncate text-[10.5px] font-bold text-[#78350f]">
                {snapshot.synergyToast.shortDescZh}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Dungeon Auto-Pause / Manual Pause Resume Overlay */}
      {snapshot.scene === 'dungeon' && snapshot.diagnostics.paused && (
        <div
          data-testid="pause-overlay"
          className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#140b06]/65 p-4 backdrop-blur-xs"
        >
          <div className="ck-parchment flex max-w-sm flex-col items-center rounded-3xl px-7 py-6 text-center">
            <div className="text-2xl font-black text-[#2b1507]">
              ⏸️ {t(locale, 'hud_paused_title')}
            </div>
            <p className="mt-2 text-xs font-bold text-[#6b4226]">
              {t(locale, 'hud_paused_desc')}
            </p>
            <button
              type="button"
              onClick={onResumePause}
              className="ck-gold-btn mt-4 rounded-xl px-7 py-2 text-sm font-black"
            >
              ▶ {t(locale, 'hud_resume')}
            </button>
          </div>
        </div>
      )}

      {/* Contextual onboarding guide, transient notice, and interaction prompt.
          In dungeon runs, anchor notices low with translucent glass so blessings & alerts never obscure combat. */}
      {isPlayable && (
        <div
          className={`pointer-events-none fixed right-0 left-0 z-30 flex flex-col items-center gap-1 px-4 ${
            snapshot.scene === 'dungeon'
              ? isCompactLandscape
                ? 'bottom-[max(1.75rem,calc(env(safe-area-inset-bottom)+1.5rem))]'
                : isTouchDevice
                  ? 'bottom-[max(2.35rem,calc(env(safe-area-inset-bottom)+2.1rem))]'
                  : snapshot.unlockedSignatureSkills.length > 0
                    ? 'bottom-[4.75rem]'
                    : 'bottom-4'
              : isTouchDevice || isCompactLandscape
                ? 'top-[max(5.2rem,calc(env(safe-area-inset-top)+4.9rem))]'
                : 'bottom-11'
          }`}
        >
          {snapshot.onboardingHint && snapshot.activeModal === 'none' && (
            <div
              data-testid="onboarding-banner"
              className={`max-w-[min(90vw,34rem)] rounded-full px-3.5 py-0.5 text-center text-[11px] font-black shadow-md sm:px-4 sm:py-1 sm:text-xs ${
                snapshot.scene === 'dungeon'
                  ? 'border border-amber-400/50 bg-[#1c1009]/58 text-amber-100 backdrop-blur-[2px]'
                  : 'ck-parchment border-2 border-[#d97706] text-[#78350f]'
              }`}
            >
              {snapshot.onboardingHint}
            </div>
          )}

          {snapshot.uiNotice && (
            <div
              data-testid="ui-notice"
              className={`max-w-[min(90vw,34rem)] rounded-xl px-3.5 py-1 text-center text-[11px] font-bold shadow-md sm:px-4 sm:py-1.5 sm:text-xs ${
                snapshot.scene === 'dungeon'
                  ? 'border border-amber-400/45 bg-[#1c1009]/58 text-amber-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] backdrop-blur-[2px]'
                  : 'ck-parchment text-[#3b200c]'
              }`}
            >
              {snapshot.uiNotice.text}
            </div>
          )}

          {snapshot.nearbyInteractable &&
            !isTouchDevice && (
              <div
                data-testid="interact-prompt"
                className="ck-wood-pill rounded-xl px-4 py-1 text-xs font-bold text-amber-100"
              >
                {snapshot.nearbyInteractable.icon}{' '}
                {snapshot.nearbyInteractable.promptZh}
              </div>
            )}
          {snapshot.nearbyInteractable && isTouchDevice && onInteract && (
            <button
              type="button"
              data-testid="interact-prompt"
              onClick={onInteract}
              className="ck-gold-btn pointer-events-auto rounded-full px-3 py-0.5 text-[11px] font-black shadow-md"
            >
              {snapshot.nearbyInteractable.icon}{' '}
              {snapshot.nearbyInteractable.labelZh}
            </button>
          )}
        </div>
      )}

      {/* Mobile Compact Landscape Expanded Gourmet Critic Order Overlay (root z-50 above all prompts) */}
      {snapshot.scene === 'kitchen' &&
        isCompactLandscape &&
        criticDrawerOpen &&
        snapshot.gourmetCritic.active && (() => {
          const critic = snapshot.gourmetCritic;
          return (
            <div
              className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#0f0704]/55 p-3 backdrop-blur-[2px]"
              onClick={() => setCriticDrawerOpen(false)}
            >
              <div
                data-testid="gourmet-critic-card"
                onClick={(e) => e.stopPropagation()}
                className="relative flex w-68 flex-col gap-1.5 rounded-xl border-2 border-[#b45309] bg-gradient-to-b from-[#fffbeb] via-[#fef3c7] to-[#fde68a] p-2.5 text-left shadow-[0_14px_34px_rgba(15,6,2,0.72)]"
              >
                <div className="flex items-center justify-between gap-1.5 border-b border-[#b45309]/25 pb-1.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#92400e]/70 bg-[#451a03]/90 p-0.5 shadow-inner">
                      <img
                        src={CORE_SPRITES.npcGourmetCritic}
                        alt="美食评论家"
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[11px] font-black text-[#7c2d12]">
                        🎩 美食评论家
                      </div>
                      <div
                        data-testid="gourmet-critic-days"
                        className="text-[9.5px] font-bold text-[#9a3412]"
                      >
                        {critic.daysRemaining <= 1
                          ? '今日最后 1 天'
                          : `候场剩余 ${critic.daysRemaining} 天`}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {onDismissCritic && (
                      <button
                        type="button"
                        data-testid="gourmet-critic-dismiss-btn"
                        onClick={() => {
                          setCriticDrawerOpen(false);
                          onDismissCritic();
                        }}
                        className="rounded-md border border-[#92400e]/35 bg-[#78350f]/10 px-1.5 py-0.5 text-[9.5px] font-bold text-[#78350f]"
                      >
                        暂辞
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setCriticDrawerOpen(false)}
                      className="flex h-5 w-5 items-center justify-center rounded-md border border-[#92400e]/40 bg-[#451a03]/85 text-[11px] font-black text-amber-100"
                      aria-label="收起特单"
                    >
                      ×
                    </button>
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  {critic.items.map((item) => (
                    <div
                      key={item.recipeId}
                      data-testid={`critic-item-${item.recipeId}`}
                      className={`flex items-center justify-between gap-1.5 rounded-lg border px-1.5 py-1 ${
                        item.completed
                          ? 'border-emerald-600/40 bg-emerald-100/75'
                          : 'border-[#b45309]/25 bg-[#fffaf0]/85'
                      }`}
                    >
                      <img
                        src={getDishSpriteUrl(item.recipeId)}
                        alt={item.nameZh}
                        className="h-6 w-6 shrink-0 object-contain"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[10.5px] font-black text-[#2b1507]">
                          {item.nameZh}
                        </div>
                        <div className="flex items-center gap-1 text-[9.5px] font-bold text-[#78350f]">
                          <span className="font-mono font-black text-[#9a3412]">
                            {item.deliveredCount}/{item.requiredCount}
                          </span>
                          {!item.completed && (
                            <span className="truncate text-[#92400e]/85">
                              · {item.sourceBiomeNameZh}
                            </span>
                          )}
                        </div>
                      </div>
                      {item.completed ? (
                        <span className="shrink-0 rounded-md bg-emerald-700 px-1.5 py-0.5 text-[9.5px] font-black text-white">
                          ✓ 完成
                        </span>
                      ) : item.canCookNow ? (
                        <button
                          type="button"
                          data-testid={`critic-cook-btn-${item.recipeId}`}
                          onClick={() => {
                            setCriticDrawerOpen(false);
                            onSelectRecipeFromCritic?.(item.recipeId);
                          }}
                          className="shrink-0 rounded-md border border-emerald-800 bg-emerald-600 px-1.5 py-0.5 text-[9.5px] font-black text-white shadow-xs"
                        >
                          去烹饪
                        </button>
                      ) : (
                        <button
                          type="button"
                          data-testid={`critic-biome-btn-${item.recipeId}`}
                          onClick={() => {
                            setCriticDrawerOpen(false);
                            onSelectBiomeFromCritic?.(item.sourceBiomeId);
                          }}
                          className="shrink-0 rounded-md border border-[#9a3412] bg-[#d97706] px-1.5 py-0.5 text-[9.5px] font-black text-white shadow-xs"
                        >
                          去寻材
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {critic.rewardPreview && (
                  <div className="flex flex-wrap items-center justify-between gap-1 rounded-lg bg-[#451a03]/10 px-2 py-1 text-[9.5px] font-black text-[#78350f]">
                    <span>满星赏</span>
                    <span className="font-mono text-[#9a3412]">
                      🪙+{formatNumber(critic.rewardPreview.gold)} · 🌶️+
                      {critic.rewardPreview.spiceBags} · 💚+
                      {critic.rewardPreview.greenGems} · ⭐口碑
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })()}
    </>
  );
});
