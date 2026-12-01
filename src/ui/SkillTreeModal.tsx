import {
  SKILL_TREE_NODES,
  type SkillBranch,
  type SkillNodeDef,
} from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';
import {
  arePrerequisitesMet,
  canAffordCost,
  computeSkillNodeCost,
} from '@/game/systems';

interface SkillTreeModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly onPurchaseSkill: (nodeId: string) => void;
  readonly onClose: () => void;
}

const BRANCH_META: Record<
  SkillBranch,
  {
    readonly title: string;
    readonly subtitle: string;
    readonly border: string;
    readonly badge: string;
  }
> = {
  top: {
    title: '⬆️ 上方 · 战斗与 4 大招牌技能',
    subtitle: '挥砍伤害、345° 广角、攻速、血量与 4 大招牌技',
    border: 'border-rose-500/40',
    badge: 'bg-rose-500/20 text-rose-200',
  },
  right: {
    title: '➡️ 右方 · 地牢时长与怪潮密度',
    subtitle: '延长探险至 120s、提高刷怪密度与每层宝箱数',
    border: 'border-sky-500/40',
    badge: 'bg-sky-500/20 text-sky-200',
  },
  left: {
    title: '⬅️ 左方 · 经济溢价与宝石掉落',
    subtitle: '料理售卖溢价、绿宝石倍率与磁力拾取范围',
    border: 'border-emerald-500/40',
    badge: 'bg-emerald-500/20 text-emerald-200',
  },
  bottom: {
    title: '⬇️ 下方 · 烹饪效率与哥布林帮手',
    subtitle: '猛火加速、雇佣哥布林帮厨/端菜员自动经营',
    border: 'border-amber-500/40',
    badge: 'bg-amber-500/20 text-amber-200',
  },
};

const BRANCH_ORDER: readonly SkillBranch[] = ['top', 'left', 'right', 'bottom'];

/**
 * Interactive Four-Way Stove Burner Skill Tree modal (src/data/upgrades.ts).
 */
export function SkillTreeModal({
  open,
  snapshot,
  onPurchaseSkill,
  onClose,
}: SkillTreeModalProps) {
  if (!open) {
    return null;
  }

  const { skillLevels, currencies, effectiveStats } = snapshot;

  let totalLevels = 0;
  let maxTotalLevels = 0;
  for (const node of SKILL_TREE_NODES) {
    totalLevels += skillLevels[node.id] ?? 0;
    maxTotalLevels += node.maxLevel;
  }

  const renderNodeCard = (node: SkillNodeDef) => {
    const level = skillLevels[node.id] ?? 0;
    const isMaxed = level >= node.maxLevel;
    const prereqOk = arePrerequisitesMet(node, skillLevels);
    const cost = computeSkillNodeCost(node, level);
    const affordable = canAffordCost(cost, currencies);
    const canBuy = !isMaxed && prereqOk && affordable;

    return (
      <div
        key={node.id}
        data-testid={`skill-node-${node.id}`}
        className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-xs transition ${
          isMaxed
            ? 'border-amber-400/70 bg-amber-500/12'
            : prereqOk
              ? 'border-stone-700/80 bg-stone-900/80'
              : 'border-stone-800/70 bg-stone-950/60 opacity-55'
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-stone-100">{node.nameZh}</span>
            <span className="rounded bg-stone-800 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
              {level}/{node.maxLevel}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-stone-400">
            {node.descriptionZh}
          </p>
          {!isMaxed && (
            <div className="mt-1.5 flex flex-wrap gap-1.5 font-mono text-[11px]">
              {cost.gold !== undefined && (
                <span
                  className={
                    currencies.gold >= cost.gold
                      ? 'text-amber-200'
                      : 'text-rose-400'
                  }
                >
                  🪙 {cost.gold}
                </span>
              )}
              {cost.greenGems !== undefined && (
                <span
                  className={
                    currencies.greenGems >= cost.greenGems
                      ? 'text-emerald-300'
                      : 'text-rose-400'
                  }
                >
                  💚 {cost.greenGems}
                </span>
              )}
              {cost.redGems !== undefined && (
                <span
                  className={
                    currencies.redGems >= cost.redGems
                      ? 'text-rose-300'
                      : 'text-rose-500'
                  }
                >
                  ♦️ {cost.redGems}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="shrink-0">
          {isMaxed ? (
            <span className="inline-block rounded-lg border border-amber-400/60 bg-amber-500/20 px-2.5 py-1 font-semibold text-amber-200">
              MAX
            </span>
          ) : !prereqOk ? (
            <span className="inline-block rounded-lg border border-stone-800 bg-stone-900 px-2 py-1 text-[10px] text-stone-500">
              🔒 需前置
            </span>
          ) : (
            <button
              type="button"
              disabled={!canBuy}
              onClick={() => onPurchaseSkill(node.id)}
              className={`rounded-lg border px-2.5 py-1.5 font-semibold transition ${
                canBuy
                  ? 'border-amber-400 bg-amber-500 text-stone-950 hover:bg-amber-400'
                  : 'cursor-not-allowed border-stone-700 bg-stone-900 text-stone-500'
              }`}
            >
              升级
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      data-testid="skill-tree-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-amber-500/40 bg-stone-950 text-stone-200 shadow-2xl">
        {/* Header with Stove Burner emblem & live 3-currency balances */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-800 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-amber-400 bg-gradient-to-br from-orange-600/40 to-rose-700/40 text-xl shadow-inner">
              🔥
            </div>
            <div>
              <h2 className="text-base font-bold text-amber-200">
                四向炉灶技能树 · Stove Burner Skill Tree
              </h2>
              <p className="text-xs text-stone-400">
                总进度 {totalLevels}/{maxTotalLevels}（全部点满解锁 Master Chef）· 当前：伤{' '}
                {effectiveStats.damage} / 扇形 {effectiveStats.attackArcDeg}° / 时长{' '}
                {effectiveStats.runDurationSec}s / 售价{' '}
                {Math.round(effectiveStats.dishPriceMult * 100)}%
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 font-mono text-xs">
            <span className="rounded-lg border border-stone-800 bg-stone-900 px-2.5 py-1 text-amber-200">
              🪙 {currencies.gold}
            </span>
            <span className="rounded-lg border border-stone-800 bg-stone-900 px-2.5 py-1 text-emerald-300">
              💚 {currencies.greenGems}
            </span>
            <span className="rounded-lg border border-stone-800 bg-stone-900 px-2.5 py-1 text-rose-300">
              ♦️ {currencies.redGems}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-2 py-1 text-sm text-stone-400 transition hover:bg-stone-800 hover:text-stone-100"
            >
              ✕
            </button>
          </div>
        </div>

        {/* 4 Directional Stove Branches Grid */}
        <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto p-4 md:grid-cols-2">
          {BRANCH_ORDER.map((branch) => {
            const meta = BRANCH_META[branch];
            const nodes = SKILL_TREE_NODES.filter((n) => n.branch === branch);
            return (
              <section
                key={branch}
                className={`flex flex-col gap-2 rounded-xl border bg-stone-900/40 p-3 ${meta.border}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-stone-100">
                      {meta.title}
                    </h3>
                    <p className="text-[11px] text-stone-400">{meta.subtitle}</p>
                  </div>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${meta.badge}`}
                  >
                    {nodes.length} 节点
                  </span>
                </div>
                <div className="space-y-2">{nodes.map(renderNodeCard)}</div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
