import { memo } from 'react';
import {
  CRITIC_PERMANENT_BONUS_MAX,
  formatNumber,
  getCriticPermanentPriceBonus,
  getCurrencySpriteUrl,
  getSkillNodeSpriteUrl,
  type SkillNodeDef,
} from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';
import { canAffordCost, computeSkillNodeCost, getSeasoningMultiplier } from '@/game/systems';
import { BRANCH_META } from './skillTreeLayout';

function getSkillTierBadge(maxLevel: SkillNodeDef['maxLevel']): {
  readonly label: string;
  readonly className: string;
} {
  switch (maxLevel) {
    case 1:
      return {
        label: '解锁 · 1级',
        className: 'border-[#7c3aed] bg-[#f3e8ff] text-[#6b21a8]',
      };
    case 4:
      return {
        label: '专精 · 4级',
        className: 'border-[#0284c7] bg-[#e0f2fe] text-[#075985]',
      };
    case 8:
      return {
        label: '进阶 · 8级',
        className: 'border-[#15803d] bg-[#dcfce7] text-[#14532d]',
      };
    case 16:
      return {
        label: '核心 · 16级',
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
              alt={node.nameZh}
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1">
              <span
                className={`inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${meta.badge}`}
              >
                {meta.shortLabel}
              </span>
              <span
                className={`inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-black ${tierBadge.className}`}
              >
                {tierBadge.label}
              </span>
            </div>
            <h3 className="mt-1 text-sm font-black text-[#2b1507]">{node.nameZh}</h3>
            <div className="font-mono text-[11px] font-bold text-[#9a3412]">
              等级 {level} / {effectiveCap}
              {isMaxed ? ' · 已满级' : ''}
            </div>
          </div>
        </div>

        <p className="ck-parchment-card rounded-xl p-2.5 text-xs leading-relaxed font-medium text-[#4a2b14]">
          {node.descriptionZh}
        </p>

        {!isMaxed && (
          <div className="ck-parchment-card space-y-1.5 rounded-xl p-2.5">
            <div className="text-[11px] font-bold text-[#6b4226]">下一级消耗</div>
            <SkillCostPills node={node} level={level} currencies={currencies} />
          </div>
        )}

        {!prereqOk && missingPrereqText.length > 0 && (
          <div className="rounded-xl border-2 border-[#be123c] bg-[#ffe4e6] p-2.5 text-xs font-bold text-[#881337]">
            🔒 需先点亮前置节点：{missingPrereqText}
          </div>
        )}

        <div className="pt-1">
          {isMaxed ? (
            <div className="rounded-xl border-2 border-[#b45309] bg-[#fef3c7] py-2 text-center text-xs font-black text-[#92400e]">
              ✨ 该炉灶节点已满级
            </div>
          ) : (
            <button
              type="button"
              data-testid="skill-inspector-upgrade-btn"
              disabled={!canBuy}
              onClick={() => onPurchaseSkill(node.id)}
              className={`w-full rounded-xl py-2.5 text-xs font-black ${
                canBuy
                  ? 'ck-gold-btn'
                  : 'cursor-not-allowed border-2 border-[#a87c4f] bg-[#e7d6b4] text-[#8c6b4a]'
              }`}
            >
              {!prereqOk ? '🔒 前置未解锁' : affordable ? `🔥 升级「${node.nameZh}」` : '货币不足'}
            </button>
          )}
        </div>
      </div>

      {/* Live aggregated stats ledger */}
      <div className="ck-parchment-card rounded-xl p-3 text-[11px]">
        <div className="mb-1.5 border-b border-[#d4b68c] pb-1 font-black text-[#78350f]">
          大厨当前综合属性
        </div>
        <div className="grid grid-cols-2 gap-x-2 gap-y-1 font-mono font-bold text-[#4a2b14]">
          <span>⚔️ 普攻伤害</span>
          <span className="text-right text-[#9a3412]">{effectiveStats.damage}</span>
          <span>💥 普攻暴击</span>
          <span className="text-right text-[#c2410c]">
            {critChancePct > 0 ? `${critChancePct}% (${critMultDisplay}×)` : '0%'}
          </span>
          <span>🗡️ 头领破甲</span>
          <span className="text-right text-[#9a3412]">+{eliteBossBonusPct}%</span>
          <span>⚡ 招牌技基伤</span>
          <span className="text-right text-[#7c3aed]">{effectiveStats.signatureBaseDamage}</span>
          <span>🌀 攻击扇形</span>
          <span className="text-right text-[#9a3412]">{effectiveStats.attackArcDeg}°</span>
          <span>⏱️ 探险时长</span>
          <span className="text-right text-[#0369a1]">
            {effectiveStats.runDurationSec}s
            {effectiveStats.portalTimeRefundSec > 0
              ? ` (+${effectiveStats.portalTimeRefundSec}s/层)`
              : ''}
          </span>
          <span>🌀 开门配额</span>
          <span className="text-right text-[#0369a1]">
            {Math.round(effectiveStats.portalQuotaMult * 100)}%
          </span>
          <span>🪙 料理溢价</span>
          <span className="text-right text-[#15803d]">
            {Math.round(effectiveStats.dishPriceMult * 100)}%
          </span>
          <span>🏅 评鉴永久售价</span>
          <span
            data-testid="skill-ledger-critic-bonus"
            className="text-right text-[#b45309]"
            title={`已完成 ${criticReviewsCompleted} 次美食评论家满星评鉴`}
          >
            +{criticPermBonusPct}%/{criticPermCapPct}%
          </span>
          <span>🌶️ 秘制调味台</span>
          <span className="text-right text-[#b45309]">
            {effectiveStats.seasoningUnlocked ? `已解锁 (×${seasoningMultDisplay})` : '未解锁'}
          </span>
          <span>🍲 烹煮速率</span>
          <span className="text-right text-[#9a3412]">
            {Math.round(effectiveStats.cookSpeedMult * 100)}%
          </span>
          <span>🔥 旺火时长</span>
          <span className="text-right text-[#c2410c]">
            {effectiveStats.harvestRushDurationSec > 0
              ? `${effectiveStats.harvestRushDurationSec}s`
              : '未解锁'}
          </span>
          <span>🔥 炭晶爆率</span>
          <span className="text-right text-[#c2410c]">
            +{Math.round(effectiveStats.emberCharcoalDropBonusChance * 100)}%
          </span>
          <span>👺 哥布林帮手</span>
          <span className="text-right text-[#15803d]">
            厨{effectiveStats.goblinCookCount} / 端{effectiveStats.goblinServerCount}
          </span>
        </div>
      </div>
    </aside>
  );
});
