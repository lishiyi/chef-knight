import { memo } from 'react';
import {
  CORE_SPRITES,
  CRITIC_PERMANENT_BONUS_MAX,
  formatNumber,
  getCriticPermanentPriceBonus,
  getCurrencySpriteUrl,
  getSkillNodeSpriteUrl,
  type Locale,
  pickLocaleText,
  type SkillNodeDef,
  type TranslationKey,
  t,
} from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';
import { canAffordCost, computeSkillNodeCost, getSeasoningMultiplier } from '@/game/systems';
import {
  CompassArrowIcon,
  CritBurstIcon,
  CriticMedalIcon,
  CrossedBladesIcon,
  DaggerShredIcon,
  GoblinHelperIcon,
  HearthFlameIcon,
  LightningBoltIcon,
  PadlockIcon,
  RoomPortalIcon,
  SoupPotIcon,
  SteamPuffIcon,
  SynergyStarIcon,
  stripLeadingEmojiPrefix,
  TempoHourglassIcon,
} from '@/ui/components/HandDrawnIcons';
import { BRANCH_META } from './skillTreeLayout';

function getSkillTierBadge(maxLevel: SkillNodeDef['maxLevel']): {
  readonly labelKey: TranslationKey;
  readonly className: string;
} {
  switch (maxLevel) {
    case 1:
      return {
        labelKey: 'skill_tree_tier_unlock',
        className: 'border-[#7c3aed] bg-[#f3e8ff] text-[#6b21a8]',
      };
    case 4:
      return {
        labelKey: 'skill_tree_tier_mastery',
        className: 'border-[#0284c7] bg-[#e0f2fe] text-[#075985]',
      };
    case 8:
      return {
        labelKey: 'skill_tree_tier_advanced',
        className: 'border-[#15803d] bg-[#dcfce7] text-[#14532d]',
      };
    case 16:
      return {
        labelKey: 'skill_tree_tier_core',
        className: 'border-[#c2410c] bg-[#ffedd5] text-[#9a3412]',
      };
  }
}

export interface SkillCostPillsProps {
  readonly node: SkillNodeDef;
  readonly level: number;
  readonly currencies: ReadonlyGameSnapshot['currencies'];
}

export const SkillCostPills = memo(function SkillCostPills({
  node,
  level,
  currencies,
}: SkillCostPillsProps) {
  const cost = computeSkillNodeCost(node, level);
  return (
    <div className="flex flex-wrap gap-2 font-mono text-xs font-bold">
      {cost.gold !== undefined && (
        <span
          className={`flex items-center gap-1 rounded-lg border px-2 py-0.5 ${
            currencies.gold >= cost.gold
              ? 'border-[#b45309] bg-[#fef3c7] text-[#78350f]'
              : 'border-[#b91c1c] bg-[#fee2e2] text-[#991b1b]'
          }`}
        >
          <img
            src={getCurrencySpriteUrl('gold')}
            alt="Gold"
            className="h-3.5 w-3.5 object-contain"
          />
          {formatNumber(cost.gold)}
        </span>
      )}
      {cost.greenGems !== undefined && (
        <span
          className={`flex items-center gap-1 rounded-lg border px-2 py-0.5 ${
            currencies.greenGems >= cost.greenGems
              ? 'border-[#15803d] bg-[#dcfce7] text-[#14532d]'
              : 'border-[#b91c1c] bg-[#fee2e2] text-[#991b1b]'
          }`}
        >
          <img
            src={getCurrencySpriteUrl('greenGems')}
            alt="Green Gems"
            className="h-3.5 w-3.5 object-contain"
          />
          {formatNumber(cost.greenGems)}
        </span>
      )}
      {cost.redGems !== undefined && (
        <span
          className={`flex items-center gap-1 rounded-lg border px-2 py-0.5 ${
            currencies.redGems >= cost.redGems
              ? 'border-[#be123c] bg-[#ffe4e6] text-[#881337]'
              : 'border-[#b91c1c] bg-[#fee2e2] text-[#991b1b]'
          }`}
        >
          <img
            src={getCurrencySpriteUrl('redGems')}
            alt="Red Gems"
            className="h-3.5 w-3.5 object-contain"
          />
          {formatNumber(cost.redGems)}
        </span>
      )}
    </div>
  );
});

export interface SkillDetailPanelProps {
  readonly locale: Locale;
  readonly node: SkillNodeDef;
  readonly level: number;
  readonly effectiveCap: number;
  readonly isMaxed: boolean;
  readonly prereqOk: boolean;
  readonly missingPrereqText: string;
  readonly currencies: ReadonlyGameSnapshot['currencies'];
  readonly effectiveStats: ReadonlyGameSnapshot['effectiveStats'];
  readonly criticReviewsCompleted: number;
  readonly onPurchaseSkill: (nodeId: string) => void;
}

export const SkillDetailPanel = memo(function SkillDetailPanel({
  locale,
  node,
  level,
  effectiveCap,
  isMaxed,
  prereqOk,
  missingPrereqText,
  currencies,
  effectiveStats,
  criticReviewsCompleted,
  onPurchaseSkill,
}: SkillDetailPanelProps) {
  const cost = computeSkillNodeCost(node, level);
  const affordable = canAffordCost(cost, currencies);
  const canBuy = !isMaxed && prereqOk && affordable;
  const meta = BRANCH_META[node.branch];
  const tierBadge = getSkillTierBadge(node.maxLevel);
  const criticPermBonusPct = Math.round(getCriticPermanentPriceBonus(criticReviewsCompleted) * 100);
  const criticPermCapPct = Math.round(CRITIC_PERMANENT_BONUS_MAX * 100);
  const seasoningMultDisplay = Number(
    getSeasoningMultiplier(effectiveStats.masterSpiceLevel).toFixed(2),
  );
  const critChancePct = Math.round(effectiveStats.basicCritChance * 100);
  const critMultDisplay = Number(effectiveStats.basicCritMult.toFixed(2));
  const eliteBossBonusPct = Math.round((effectiveStats.eliteBossDamageMult - 1) * 100);
  const nodeName = pickLocaleText(locale, node.nameZh, node.name);

  return (
    <aside
      data-testid="skill-inspector"
      className="flex max-h-[42%] w-full shrink-0 flex-col justify-between gap-2 overflow-y-auto border-t-[3px] border-[#3b2314] bg-gradient-to-b from-[#fcf4e1] to-[#eed9b0] p-2.5 text-[#362114] sm:max-h-none sm:w-56 sm:border-t-0 sm:border-l-[3px] md:w-64 md:p-3 lg:w-76 lg:gap-3 lg:p-4"
    >
      <div className="space-y-3">
        <div className="flex items-start gap-2.5">
          <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl border-[2.5px] border-[#3b2314] bg-[#fff9ec] p-1.5 shadow">
            <img
              src={getSkillNodeSpriteUrl(node.id)}
              alt={nodeName}
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1">
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${meta.badge}`}
              >
                <CompassArrowIcon direction={node.branch} className="h-3 w-3 shrink-0" />
                <span>{stripLeadingEmojiPrefix(t(locale, meta.shortLabelKey))}</span>
              </span>
              <span
                className={`inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-black ${tierBadge.className}`}
              >
                {t(locale, tierBadge.labelKey)}
              </span>
            </div>
            <h3 className="mt-1 text-sm font-black text-[#2b1507]">{nodeName}</h3>
            <div className="font-mono text-[11px] font-bold text-[#9a3412]">
              {t(locale, 'skill_tree_level_display', { level, cap: effectiveCap })}
              {isMaxed ? t(locale, 'skill_tree_maxed_suffix') : ''}
            </div>
          </div>
        </div>

        <p className="ck-parchment-card rounded-xl p-2.5 text-xs leading-relaxed font-medium text-[#4a2b14]">
          {node.descriptionZh}
        </p>

        {!isMaxed && (
          <div className="ck-parchment-card space-y-1.5 rounded-xl p-2.5">
            <div className="text-[11px] font-bold text-[#6b4226]">
              {t(locale, 'skill_tree_next_cost')}
            </div>
            <SkillCostPills node={node} level={level} currencies={currencies} />
          </div>
        )}

        {!prereqOk && missingPrereqText.length > 0 && (
          <div className="flex items-center gap-1.5 rounded-xl border-2 border-[#be123c] bg-[#ffe4e6] p-2.5 text-xs font-bold text-[#881337]">
            <PadlockIcon className="h-3.5 w-3.5 shrink-0" />
            <span>
              {stripLeadingEmojiPrefix(
                t(locale, 'skill_tree_prereq_need', { names: missingPrereqText }),
              )}
            </span>
          </div>
        )}

        <div className="pt-1">
          {isMaxed ? (
            <div className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-[#b45309] bg-[#fef3c7] py-2 text-center text-xs font-black text-[#92400e]">
              <SynergyStarIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{stripLeadingEmojiPrefix(t(locale, 'skill_tree_node_maxed'))}</span>
            </div>
          ) : (
            <button
              type="button"
              data-testid="skill-inspector-upgrade-btn"
              disabled={!canBuy}
              onClick={() => onPurchaseSkill(node.id)}
              className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-black ${
                canBuy
                  ? 'ck-gold-btn'
                  : 'cursor-not-allowed border-2 border-[#a87c4f] bg-[#e7d6b4] text-[#8c6b4a]'
              }`}
            >
              {!prereqOk ? (
                <>
                  <PadlockIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>{stripLeadingEmojiPrefix(t(locale, 'skill_tree_prereq_locked'))}</span>
                </>
              ) : affordable ? (
                <>
                  <HearthFlameIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {stripLeadingEmojiPrefix(
                      t(locale, 'skill_tree_upgrade_node', { name: nodeName }),
                    )}
                  </span>
                </>
              ) : (
                <span>{t(locale, 'skill_tree_insufficient_currency')}</span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Live aggregated stats ledger */}
      <div className="ck-parchment-card rounded-xl p-3 text-[11px]">
        <div className="mb-1.5 border-b border-[#d4b68c] pb-1 font-black text-[#78350f]">
          {t(locale, 'skill_tree_stats_heading')}
        </div>
        <div className="grid grid-cols-2 gap-x-2 gap-y-1 font-mono font-bold text-[#4a2b14]">
          <span className="inline-flex items-center gap-1">
            <CrossedBladesIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{stripLeadingEmojiPrefix(t(locale, 'skill_tree_stat_damage'))}</span>
          </span>
          <span className="text-right text-[#9a3412]">{effectiveStats.damage}</span>
          <span className="inline-flex items-center gap-1">
            <CritBurstIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{stripLeadingEmojiPrefix(t(locale, 'skill_tree_stat_crit'))}</span>
          </span>
          <span className="text-right text-[#c2410c]">
            {critChancePct > 0 ? `${critChancePct}% (${critMultDisplay}×)` : '0%'}
          </span>
          <span className="inline-flex items-center gap-1">
            <DaggerShredIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{stripLeadingEmojiPrefix(t(locale, 'skill_tree_stat_boss_armor'))}</span>
          </span>
          <span className="text-right text-[#9a3412]">+{eliteBossBonusPct}%</span>
          <span className="inline-flex items-center gap-1">
            <LightningBoltIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{stripLeadingEmojiPrefix(t(locale, 'skill_tree_stat_sig_damage'))}</span>
          </span>
          <span className="text-right text-[#7c3aed]">{effectiveStats.signatureBaseDamage}</span>
          <span className="inline-flex items-center gap-1">
            <RoomPortalIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{stripLeadingEmojiPrefix(t(locale, 'skill_tree_stat_arc'))}</span>
          </span>
          <span className="text-right text-[#9a3412]">{effectiveStats.attackArcDeg}°</span>
          <span className="inline-flex items-center gap-1">
            <TempoHourglassIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{stripLeadingEmojiPrefix(t(locale, 'skill_tree_stat_duration'))}</span>
          </span>
          <span className="text-right text-[#0369a1]">
            {effectiveStats.runDurationSec}s
            {effectiveStats.portalTimeRefundSec > 0
              ? t(locale, 'skill_tree_stat_portal_refund', {
                  sec: effectiveStats.portalTimeRefundSec,
                })
              : ''}
          </span>
          <span className="inline-flex items-center gap-1">
            <RoomPortalIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{stripLeadingEmojiPrefix(t(locale, 'skill_tree_stat_portal_quota'))}</span>
          </span>
          <span className="text-right text-[#0369a1]">
            {Math.round(effectiveStats.portalQuotaMult * 100)}%
          </span>
          <span className="inline-flex items-center gap-1">
            <img
              src={getCurrencySpriteUrl('gold')}
              alt=""
              className="h-3.5 w-3.5 shrink-0 object-contain"
            />
            <span>{stripLeadingEmojiPrefix(t(locale, 'skill_tree_stat_dish_price'))}</span>
          </span>
          <span className="text-right text-[#15803d]">
            {Math.round(effectiveStats.dishPriceMult * 100)}%
          </span>
          <span className="inline-flex items-center gap-1">
            <CriticMedalIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{stripLeadingEmojiPrefix(t(locale, 'skill_tree_stat_critic_perm'))}</span>
          </span>
          <span
            data-testid="skill-ledger-critic-bonus"
            className="text-right text-[#b45309]"
            title={t(locale, 'skill_tree_stat_critic_perm_title', {
              count: criticReviewsCompleted,
            })}
          >
            +{criticPermBonusPct}%/{criticPermCapPct}%
          </span>
          <span className="inline-flex items-center gap-1">
            <img
              src={CORE_SPRITES.spiceBag}
              alt=""
              className="h-3.5 w-3.5 shrink-0 object-contain"
            />
            <span>{stripLeadingEmojiPrefix(t(locale, 'skill_tree_stat_seasoning'))}</span>
          </span>
          <span className="text-right text-[#b45309]">
            {effectiveStats.seasoningUnlocked
              ? t(locale, 'skill_tree_stat_unlocked_mult', { mult: seasoningMultDisplay })
              : t(locale, 'skill_tree_locked')}
          </span>
          <span className="inline-flex items-center gap-1">
            <SoupPotIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{stripLeadingEmojiPrefix(t(locale, 'skill_tree_stat_cook_speed'))}</span>
          </span>
          <span className="text-right text-[#9a3412]">
            {Math.round(effectiveStats.cookSpeedMult * 100)}%
          </span>
          <span className="inline-flex items-center gap-1">
            <HearthFlameIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{stripLeadingEmojiPrefix(t(locale, 'skill_tree_stat_rush_duration'))}</span>
          </span>
          <span className="text-right text-[#c2410c]">
            {effectiveStats.harvestRushDurationSec > 0
              ? `${effectiveStats.harvestRushDurationSec}s`
              : t(locale, 'skill_tree_locked')}
          </span>
          <span className="inline-flex items-center gap-1">
            <HearthFlameIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{stripLeadingEmojiPrefix(t(locale, 'skill_tree_stat_charcoal_drop'))}</span>
          </span>
          <span className="text-right text-[#c2410c]">
            +{Math.round(effectiveStats.emberCharcoalDropBonusChance * 100)}%
          </span>
          <span className="inline-flex items-center gap-1">
            <GoblinHelperIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{stripLeadingEmojiPrefix(t(locale, 'skill_tree_stat_goblins'))}</span>
          </span>
          <span className="text-right text-[#15803d]">
            {t(locale, 'skill_tree_stat_goblins_val', {
              cook: effectiveStats.goblinCookCount,
              serve: effectiveStats.goblinServerCount,
            })}
          </span>
          <span className="inline-flex items-center gap-1">
            <SteamPuffIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{stripLeadingEmojiPrefix(t(locale, 'skill_tree_stat_waiter_speed'))}</span>
          </span>
          <span className="text-right text-[#15803d]">
            {Math.round(effectiveStats.goblinServerSpeedMult * 100)}%
          </span>
        </div>
      </div>
    </aside>
  );
});
