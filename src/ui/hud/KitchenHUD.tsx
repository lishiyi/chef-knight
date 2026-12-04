import { memo, type ReactNode, useState } from 'react';
import {
  BIOMES_BY_ID,
  type BiomeId,
  CORE_SPRITES,
  formatNumber,
  getCurrencySpriteUrl,
  getDishSpriteUrl,
  getWeaponDef,
  getWeaponSpriteUrl,
  QUEST_TEMPLATES_BY_ID,
  RECIPES_BY_ID,
  WEAPONS,
} from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';
import { InventoryBar } from '../InventoryBar';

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

export interface KitchenHUDProps {
  readonly snapshot: ReadonlyGameSnapshot;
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
  readonly onOpenWeaponRack: () => void;
  readonly onHostReunionFeast: () => void;
  readonly onToggleDebug: () => void;
  readonly onDismissCritic?: () => void;
  readonly onSelectRecipeFromCritic?: (recipeId: string) => void;
  readonly onSelectBiomeFromCritic?: (biomeId: BiomeId) => void;
}

/** Kitchen & Result scene HUD (currency & weapon plaques, top action bar, quest board, Gourmet Critic). */
export const KitchenHUD = memo(function KitchenHUD({
  snapshot,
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
  onOpenWeaponRack,
  onHostReunionFeast,
  onToggleDebug,
  onDismissCritic,
  onSelectRecipeFromCritic,
  onSelectBiomeFromCritic,
}: KitchenHUDProps) {
  const [criticDrawerOpen, setCriticDrawerOpen] = useState(false);
  const activeBiome = BIOMES_BY_ID.get(snapshot.selectedBiomeId);
  const showSpicePill = snapshot.cooking.seasoningUnlocked || snapshot.cooking.seasoningBags > 0;
  const featuredQuest =
    snapshot.activeQuests.find((q) => q.progress >= q.target) ?? snapshot.activeQuests[0] ?? null;
  const featuredTpl = featuredQuest ? QUEST_TEMPLATES_BY_ID.get(featuredQuest.templateId) : null;
  const featuredPct = featuredQuest
    ? Math.min(100, Math.round((featuredQuest.progress / Math.max(1, featuredQuest.target)) * 100))
    : 0;

  return (
    <>
      <header
        className={`ck-safe-top ck-safe-sides pointer-events-none fixed top-0 left-0 z-30 flex items-start justify-between gap-1.5 transition-[right] ${
          isCompactLandscape ? 'py-1.5' : 'gap-2 p-3'
        } ${debugOpen ? 'right-[21.5rem]' : 'right-0'}`}
      >
        {/* Top-Left: Business Day Plaque + Stacked Wooden-Framed Parchment Currency Plaques */}
        <div
          className={`pointer-events-auto flex shrink-0 flex-col items-start ${isCompactLandscape ? 'gap-1' : 'gap-1.5'}`}
        >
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
            <div
              className={`flex shrink-0 items-center justify-center rounded border border-[#3c2313] bg-[#e9d5aa] ${isCompactLandscape ? 'h-5 w-5' : 'h-6 w-6'}`}
            >
              <img
                src={getCurrencySpriteUrl('gold')}
                alt="Gold"
                className={
                  isCompactLandscape ? 'h-3.5 w-3.5 object-contain' : 'h-4 w-4 object-contain'
                }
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
            <div
              className={`flex shrink-0 items-center justify-center rounded border border-[#3c2313] bg-[#e9d5aa] ${isCompactLandscape ? 'h-5 w-5' : 'h-6 w-6'}`}
            >
              <img
                src={getCurrencySpriteUrl('greenGems')}
                alt="Green Gems"
                className={
                  isCompactLandscape ? 'h-3.5 w-3.5 object-contain' : 'h-4 w-4 object-contain'
                }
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
            <div
              className={`flex shrink-0 items-center justify-center rounded border border-[#3c2313] bg-[#e9d5aa] ${isCompactLandscape ? 'h-5 w-5' : 'h-6 w-6'}`}
            >
              <img
                src={getCurrencySpriteUrl('redGems')}
                alt="Red Gems"
                className={
                  isCompactLandscape ? 'h-3.5 w-3.5 object-contain' : 'h-4 w-4 object-contain'
                }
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
              <div
                className={`flex shrink-0 items-center justify-center rounded border border-[#3c2313] bg-[#e9d5aa] ${isCompactLandscape ? 'h-5 w-5' : 'h-6 w-6'}`}
              >
                <img
                  src={CORE_SPRITES.spiceBag}
                  alt="Spice Bags"
                  className={
                    isCompactLandscape ? 'h-3.5 w-3.5 object-contain' : 'h-4 w-4 object-contain'
                  }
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

          {snapshot.scene === 'kitchen' &&
            (() => {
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
                        isCompactLandscape ? 'h-4 w-4 object-contain' : 'h-5 w-5 object-contain'
                      }
                    />
                  </div>
                  <span
                    className={`ck-currency-value rounded font-black text-[#7c2d12] ${
                      isCompactLandscape ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
                    }`}
                  >
                    {isCompactLandscape
                      ? `兵器 ${snapshot.unlockedWeapons.length}/${WEAPONS.length}`
                      : equippedWeapon.nameZh}
                  </span>
                </button>
              );
            })()}

          {snapshot.scene === 'kitchen' && snapshot.cooking.harvestRushRemainingSec > 0 && (
            <span
              data-testid="hud-harvest-rush-badge"
              title="凯旋旺火时刻：大锅烹煮 +50%，出餐与来客 +35%"
              className={`self-start rounded-lg border border-orange-400/90 bg-gradient-to-r from-orange-700/90 to-amber-600/85 font-mono font-black text-amber-50 shadow-sm ${
                isCompactLandscape ? 'px-1.5 py-0.5 text-[9.5px]' : 'px-2 py-0.5 text-[10.5px]'
              }`}
            >
              🔥 旺火 {Math.ceil(snapshot.cooking.harvestRushRemainingSec)}s
            </span>
          )}

          {snapshot.scene === 'kitchen' && snapshot.cooking.pressureLidActive && (
            <span
              data-testid="hud-pressure-lid-badge"
              title="高压焖煮盖蓄热生效中：库存充裕（≥5份）时额外加速大锅烹煮"
              className={`self-start rounded-lg border border-sky-400/75 bg-sky-900/85 font-bold text-sky-100 shadow-sm ${
                isCompactLandscape ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-[10px]'
              }`}
            >
              💨 高压蓄热
            </span>
          )}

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
                isCompactLandscape ? 'px-1.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
              }`}
            >
              <img
                src={CORE_SPRITES.stationStoveTree}
                alt=""
                className={
                  isCompactLandscape ? 'h-3.5 w-3.5 object-contain' : 'h-4 w-4 object-contain'
                }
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
                isCompactLandscape ? 'px-1.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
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
                isCompactLandscape ? 'px-1.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
              } ${
                snapshot.cooking.hasAlternativeCookableRecipe
                  ? 'ck-gold-btn animate-pulse'
                  : 'ck-wood-btn'
              }`}
            >
              <img
                src={CORE_SPRITES.stationRecipeBook}
                alt=""
                className={
                  isCompactLandscape ? 'h-3.5 w-3.5 object-contain' : 'h-4 w-4 object-contain'
                }
              />
              <span>
                {!isCompactLandscape && snapshot.cooking.hasAlternativeCookableRecipe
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
                isCompactLandscape ? 'px-1.5 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
              }`}
            >
              <img
                src={CORE_SPRITES.stationTrophyCabinet}
                alt=""
                className={
                  isCompactLandscape ? 'h-3.5 w-3.5 object-contain' : 'h-4 w-4 object-contain'
                }
              />
              <span>展示柜</span>
            </button>
            {snapshot.reunionFeast.unlocked &&
              !snapshot.reunionFeast.alreadyHosted &&
              (() => {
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
                      isCompactLandscape ? 'px-1.5 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
                    } ${feast.canHost ? 'ck-gold-btn animate-pulse' : 'ck-wood-btn'}`}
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
            {utilityControls}
          </div>
        )}

        {snapshot.scene === 'result' && debugEnabled && (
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
                <span className="truncate font-black">⭐ 三星口碑 +30%</span>
                <span className="shrink-0 rounded-full bg-amber-300/20 px-1.5 py-px font-mono text-[10px] font-black text-amber-200">
                  余 {snapshot.gourmetCritic.reputationDishesRemaining} 碗
                </span>
              </div>
            )}

            {/* Visiting Gourmet Critic 3-Day Specialty Order Card */}
            {snapshot.gourmetCritic.active &&
              (() => {
                const critic = snapshot.gourmetCritic;
                const renderCriticCardBody = (isMobilePopover: boolean) => (
                  <div
                    data-testid="gourmet-critic-card"
                    className={`relative z-20 flex flex-col gap-1.5 rounded-xl border-2 border-[#b45309] bg-gradient-to-b from-[#fffbeb] via-[#fef3c7] to-[#fde68a]/90 text-left shadow-[0_10px_24px_rgba(24,10,4,0.52)] ${
                      isMobilePopover ? 'w-64 p-2.5' : 'w-56 p-2.5'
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
            {isCompactLandscape &&
              snapshot.gourmetCritic.active &&
              (() => {
                const critic = snapshot.gourmetCritic;
                const totalRequired = critic.items.reduce((sum, it) => sum + it.requiredCount, 0);
                const totalDelivered = critic.items.reduce((sum, it) => sum + it.deliveredCount, 0);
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

      {/* Mobile Compact Landscape Expanded Gourmet Critic Order Overlay (root z-50 above all prompts) */}
      {snapshot.scene === 'kitchen' &&
        isCompactLandscape &&
        criticDrawerOpen &&
        snapshot.gourmetCritic.active &&
        (() => {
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
