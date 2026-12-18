import { memo } from 'react';
import {
  type BiomeId,
  CORE_SPRITES,
  CRITIC_COOLDOWN_DAYS,
  CRITIC_PERMANENT_BONUS_MAX,
  formatNumber,
  getCriticPermanentPriceBonus,
  getCurrencySpriteUrl,
  getDishSpriteUrl,
  type Locale,
  t,
} from '@/data';
import type { GourmetCriticSnapshot } from '@/game/core';
import {
  CriticMedalIcon,
  StarReputationIcon,
  stripLeadingEmojiPrefix,
} from '@/ui/components/HandDrawnIcons';

export interface GourmetCriticCardProps {
  readonly critic: GourmetCriticSnapshot;
  readonly locale: Locale;
  readonly variant: 'desktop' | 'mobile';
  readonly onDismiss?: () => void;
  readonly onClose?: () => void;
  readonly onSelectRecipe?: (recipeId: string) => void;
  readonly onSelectBiome?: (biomeId: BiomeId) => void;
}

/**
 * Unified visiting Gourmet Critic specialty order card shared between the
 * desktop right-rail HUD and the mobile compact landscape popover.
 */
export const GourmetCriticCard = memo(function GourmetCriticCard({
  critic,
  locale,
  variant,
  onDismiss,
  onClose,
  onSelectRecipe,
  onSelectBiome,
}: GourmetCriticCardProps) {
  const isMobile = variant === 'mobile';
  const permBonusPct = Math.round(getCriticPermanentPriceBonus(critic.reviewsCompleted) * 100);
  const permCapPct = Math.round(CRITIC_PERMANENT_BONUS_MAX * 100);
  const criticTitle = stripLeadingEmojiPrefix(t(locale, 'critic_title'));

  return (
    <div
      data-testid="gourmet-critic-card"
      onClick={isMobile ? (e) => e.stopPropagation() : undefined}
      className={`relative flex flex-col rounded-xl border-2 border-[#b45309] bg-gradient-to-b from-[#fffbeb] via-[#fef3c7] text-left ${
        isMobile
          ? 'w-68 gap-1.5 p-2.5 to-[#fde68a] shadow-[0_14px_34px_rgba(15,6,2,0.72)]'
          : 'z-20 w-68 gap-2 p-3 to-[#fde68a]/90 shadow-[0_10px_24px_rgba(24,10,4,0.52)]'
      }`}
    >
      <div className="flex items-center justify-between gap-1.5 border-b border-[#b45309]/25 pb-1.5">
        <div className={`flex min-w-0 items-center ${isMobile ? 'gap-1.5' : 'gap-2'}`}>
          <div
            className={`flex shrink-0 items-center justify-center rounded-lg border border-[#92400e]/70 bg-[#451a03]/90 p-0.5 shadow-inner ${
              isMobile ? 'h-7 w-7' : 'h-9 w-9'
            }`}
          >
            <img
              src={CORE_SPRITES.npcGourmetCritic}
              alt={criticTitle}
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div
              className={`truncate font-black text-[#7c2d12] ${
                isMobile ? 'text-[11px]' : 'text-[13px]'
              }`}
            >
              {criticTitle}
            </div>
            <div
              data-testid="gourmet-critic-days"
              className={`font-bold text-[#9a3412] ${isMobile ? 'text-[9.5px]' : 'text-[11px]'}`}
            >
              {critic.daysRemaining <= 1
                ? t(locale, 'critic_last_day')
                : t(locale, 'critic_days_left', { days: critic.daysRemaining })}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {onDismiss && (
            <button
              type="button"
              data-testid="gourmet-critic-dismiss-btn"
              onClick={() => {
                onClose?.();
                onDismiss();
              }}
              title={t(locale, 'critic_dismiss_title', { days: CRITIC_COOLDOWN_DAYS })}
              className={`rounded-md border border-[#92400e]/35 bg-[#78350f]/10 font-bold text-[#78350f] hover:bg-[#78350f]/20 ${
                isMobile ? 'px-1.5 py-0.5 text-[9.5px]' : 'px-2 py-0.5 text-[11px]'
              }`}
            >
              {t(locale, 'critic_dismiss_btn')}
            </button>
          )}
          {isMobile && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="flex h-5 w-5 items-center justify-center rounded-md border border-[#92400e]/40 bg-[#451a03]/85 text-[11px] font-black text-amber-100"
              aria-label={t(locale, 'critic_collapse_aria')}
            >
              ×
            </button>
          )}
        </div>
      </div>

      <div className={isMobile ? 'flex flex-col gap-1' : 'flex flex-col gap-1.5'}>
        {critic.items.map((item) => (
          <div
            key={item.recipeId}
            data-testid={`critic-item-${item.recipeId}`}
            className={`flex items-center justify-between rounded-lg border ${
              isMobile ? 'gap-1.5 px-1.5 py-1' : 'gap-2 px-2 py-1.5'
            } ${
              item.completed
                ? 'border-emerald-600/40 bg-emerald-100/75'
                : 'border-[#b45309]/25 bg-[#fffaf0]/85'
            }`}
          >
            <img
              src={getDishSpriteUrl(item.recipeId)}
              alt={item.nameZh}
              className={
                isMobile ? 'h-6 w-6 shrink-0 object-contain' : 'h-8 w-8 shrink-0 object-contain'
              }
            />
            <div className="min-w-0 flex-1">
              <div
                className={`truncate font-black text-[#2b1507] ${
                  isMobile ? 'text-[10.5px]' : 'text-xs'
                }`}
              >
                {item.nameZh}
              </div>
              <div
                className={`flex items-center gap-1 font-bold text-[#78350f] ${
                  isMobile ? 'text-[9.5px]' : 'text-[11px]'
                }`}
              >
                <span className="font-mono font-black text-[#9a3412]">
                  {item.deliveredCount}/{item.requiredCount}
                </span>
                {!item.completed && (
                  <span className="truncate text-[#92400e]/85">· {item.sourceBiomeNameZh}</span>
                )}
              </div>
            </div>
            {item.completed ? (
              <span
                className={`shrink-0 rounded-md bg-emerald-700 font-black text-white ${
                  isMobile ? 'px-1.5 py-0.5 text-[9.5px]' : 'px-2 py-1 text-[11px]'
                }`}
              >
                {t(locale, 'critic_done')}
              </span>
            ) : item.canCookNow ? (
              <button
                type="button"
                data-testid={`critic-cook-btn-${item.recipeId}`}
                onClick={() => {
                  onClose?.();
                  onSelectRecipe?.(item.recipeId);
                }}
                className={`shrink-0 rounded-md border border-emerald-800 bg-emerald-600 font-black text-white shadow-xs hover:brightness-110 ${
                  isMobile ? 'px-1.5 py-0.5 text-[9.5px]' : 'px-2 py-1 text-[11px]'
                }`}
              >
                {t(locale, 'critic_go_cook')}
              </button>
            ) : (
              <button
                type="button"
                data-testid={`critic-biome-btn-${item.recipeId}`}
                onClick={() => {
                  onClose?.();
                  onSelectBiome?.(item.sourceBiomeId);
                }}
                className={`shrink-0 rounded-md border border-[#9a3412] bg-[#d97706] font-black text-white shadow-xs hover:brightness-110 ${
                  isMobile ? 'px-1.5 py-0.5 text-[9.5px]' : 'px-2 py-1 text-[11px]'
                }`}
              >
                {t(locale, 'critic_go_forage')}
              </button>
            )}
          </div>
        ))}
      </div>

      {critic.rewardPreview && (
        <div
          className={`flex flex-col gap-0.5 rounded-lg bg-[#451a03]/10 font-black text-[#78350f] ${
            isMobile ? 'px-2 py-1 text-[9.5px]' : 'px-2.5 py-1.5 text-[11px]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span>{t(locale, 'critic_reward_label')}</span>
            <span className="inline-flex items-center gap-1 font-mono text-[#9a3412]">
              <span className="inline-flex items-center gap-0.5">
                <img
                  src={getCurrencySpriteUrl('gold')}
                  alt=""
                  className={isMobile ? 'h-3 w-3 object-contain' : 'h-3.5 w-3.5 object-contain'}
                />
                <span>+{formatNumber(critic.rewardPreview.gold)}</span>
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-0.5">
                <img
                  src={CORE_SPRITES.spiceBag}
                  alt=""
                  className={isMobile ? 'h-3 w-3 object-contain' : 'h-3.5 w-3.5 object-contain'}
                />
                <span>+{critic.rewardPreview.spiceBags}</span>
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-0.5">
                <img
                  src={getCurrencySpriteUrl('greenGems')}
                  alt={t(locale, 'critic_green_gem_alt')}
                  className={isMobile ? 'h-3 w-3 object-contain' : 'h-3.5 w-3.5 object-contain'}
                />
                <span>+{critic.rewardPreview.greenGems}</span>
              </span>
            </span>
          </div>
          <div
            className={`flex items-center justify-between gap-1 font-bold text-[#9a3412] ${
              isMobile ? 'text-[9px]' : 'text-[10.5px]'
            }`}
          >
            <span className="inline-flex items-center gap-0.5">
              <StarReputationIcon
                className={isMobile ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
              />
              <span>
                {stripLeadingEmojiPrefix(
                  t(locale, 'critic_reputation_reward', {
                    count: critic.rewardPreview.reputationDishes,
                  }),
                )}
                {Math.round(critic.rewardPreview.reputationTipBonus * 100)}%
              </span>
            </span>
            <span className="inline-flex items-center gap-0.5">
              <CriticMedalIcon className={isMobile ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'} />
              <span>
                {stripLeadingEmojiPrefix(
                  t(locale, 'critic_perm_reward', { pct: permBonusPct, cap: permCapPct }),
                )}
              </span>
            </span>
          </div>
        </div>
      )}
    </div>
  );
});
