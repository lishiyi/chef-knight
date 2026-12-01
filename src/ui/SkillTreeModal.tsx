import { useState } from 'react';
import {
  SKILL_NODES_BY_ID,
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
    readonly shortLabel: string;
    readonly subtitle: string;
    readonly border: string;
    readonly badge: string;
    readonly strokeHex: string;
  }
> = {
  top: {
    title: '⬆️ 上方 · 战斗与 4 大招牌技能',
    shortLabel: '⬆️ 战斗 · 招牌技',
    subtitle: '挥砍伤害、345° 广角、攻速、血量与 4 大招牌技',
    border: 'border-rose-500/40',
    badge: 'bg-rose-500/20 text-rose-200',
    strokeHex: '#fb7185',
  },
  right: {
    title: '➡️ 右方 · 地牢时长与怪潮密度',
    shortLabel: '➡️ 时长 · 怪潮',
    subtitle: '延长探险至 120s、提高刷怪密度与每层宝箱数',
    border: 'border-sky-500/40',
    badge: 'bg-sky-500/20 text-sky-200',
    strokeHex: '#38bdf8',
  },
  left: {
    title: '⬅️ 左方 · 经济溢价与宝石掉落',
    shortLabel: '⬅️ 溢价 · 宝石',
    subtitle: '料理售卖溢价、绿宝石倍率与磁力拾取范围',
    border: 'border-emerald-500/40',
    badge: 'bg-emerald-500/20 text-emerald-200',
    strokeHex: '#34d399',
  },
  bottom: {
    title: '⬇️ 下方 · 烹饪效率与哥布林帮手',
    shortLabel: '⬇️ 烹饪 · 帮手',
    subtitle: '猛火加速、雇佣哥布林帮厨/端菜员自动经营',
    border: 'border-amber-500/40',
    badge: 'bg-amber-500/20 text-amber-200',
    strokeHex: '#fbbf24',
  },
};

const NODE_ICONS: Readonly<Record<string, string>> = {
  top_sharp_spatula: '🍳',
  top_wide_sweep: '🌀',
  top_quick_chop: '🔪',
  top_hearty_apron: '🛡️',
  top_sig_chain_lightning: '⚡',
  top_sig_rolling_pin: '🥖',
  top_sig_schnitzel_hammer: '🔨',
  top_sig_spinning_spatulas: '💫',
  right_extra_time: '⏱️',
  right_mob_density: '👾',
  right_extra_chests: '💚',
  left_gourmet_pricing: '🪙',
  left_gem_hunter: '💎',
  left_magnet_apron: '🧲',
  bottom_high_heat: '🔥',
  bottom_goblin_cook: '👨‍🍳',
  bottom_goblin_server: '🍽️',
  bottom_swift_boots: '🥾',
};

const BRANCH_ORDER: readonly SkillBranch[] = ['top', 'left', 'right', 'bottom'];

// Radial Stove Burner map logical space (matches stovePos x:-2..2, y:-3..2)
const GRAPH_W = 640;
const GRAPH_H = 500;
const CENTER_X = 320;
const CENTER_Y = 294;
const STEP_X = 116;
const STEP_Y = 76;

function nodeCoords(node: SkillNodeDef): { x: number; y: number } {
  return {
    x: CENTER_X + node.stovePos.x * STEP_X,
    y: CENTER_Y + node.stovePos.y * STEP_Y,
  };
}

/**
 * Interactive Four-Way Stove Burner Radial Skill Tree modal (src/data/upgrades.ts).
 * Uses every node's `stovePos` around the central Stove Burner hub, with SVG prerequisite
 * edges, side node inspector, missing-prerequisite callouts, and an optional List View toggle.
 */
export function SkillTreeModal({
  open,
  snapshot,
  onPurchaseSkill,
  onClose,
}: SkillTreeModalProps) {
  const [viewMode, setViewMode] = useState<'stove' | 'list'>('stove');
  const [selectedId, setSelectedId] = useState<string>('top_sharp_spatula');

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

  const selectedNode =
    SKILL_NODES_BY_ID.get(selectedId) ?? SKILL_TREE_NODES[0]!;

  const getMissingPrereqNames = (node: SkillNodeDef): string[] =>
    node.prerequisites
      .filter((pid) => (skillLevels[pid] ?? 0) <= 0)
      .map((pid) => SKILL_NODES_BY_ID.get(pid)?.nameZh ?? pid);

  const renderCostPills = (node: SkillNodeDef, level: number) => {
    const cost = computeSkillNodeCost(node, level);
    return (
      <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
        {cost.gold !== undefined && (
          <span
            className={
              currencies.gold >= cost.gold ? 'text-amber-200' : 'text-rose-400'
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
    );
  };

  const renderListCard = (node: SkillNodeDef) => {
    const level = skillLevels[node.id] ?? 0;
    const isMaxed = level >= node.maxLevel;
    const prereqOk = arePrerequisitesMet(node, skillLevels);
    const missingNames = getMissingPrereqNames(node);
    const cost = computeSkillNodeCost(node, level);
    const affordable = canAffordCost(cost, currencies);
    const canBuy = !isMaxed && prereqOk && affordable;

    return (
      <div
        key={node.id}
        data-testid={`skill-list-node-${node.id}`}
        className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-xs transition ${
          isMaxed
            ? 'border-amber-400/70 bg-amber-500/12'
            : prereqOk
              ? 'border-stone-700/80 bg-stone-900/80'
              : 'border-stone-800/70 bg-stone-950/60 opacity-60'
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span>{NODE_ICONS[node.id] ?? '✨'}</span>
            <span className="font-semibold text-stone-100">{node.nameZh}</span>
            <span className="rounded bg-stone-800 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
              {level}/{node.maxLevel}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-stone-400">
            {node.descriptionZh}
          </p>
          {!isMaxed && (
            <div className="mt-1.5">{renderCostPills(node, level)}</div>
          )}
          {!prereqOk && missingNames.length > 0 && (
            <div className="mt-1 text-[10px] text-rose-300/80">
              🔒 需先点亮：{missingNames.join('、')}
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
              🔒 未解锁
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

  const renderInspector = (node: SkillNodeDef) => {
    const level = skillLevels[node.id] ?? 0;
    const isMaxed = level >= node.maxLevel;
    const prereqOk = arePrerequisitesMet(node, skillLevels);
    const missingNames = getMissingPrereqNames(node);
    const cost = computeSkillNodeCost(node, level);
    const affordable = canAffordCost(cost, currencies);
    const canBuy = !isMaxed && prereqOk && affordable;
    const meta = BRANCH_META[node.branch];

    return (
      <aside
        data-testid="skill-inspector"
        className="flex w-full flex-col justify-between gap-3 border-t border-stone-800 bg-stone-900/55 p-4 lg:w-72 lg:border-t-0 lg:border-l"
      >
        <div className="space-y-3">
          <div className="flex items-start gap-2.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-400/50 bg-stone-950 text-2xl">
              {NODE_ICONS[node.id] ?? '✨'}
            </div>
            <div className="min-w-0 flex-1">
              <span
                className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${meta.badge}`}
              >
                {meta.shortLabel}
              </span>
              <h3 className="mt-1 text-sm font-bold text-stone-100">
                {node.nameZh}
              </h3>
              <div className="font-mono text-[11px] text-amber-300">
                等级 {level} / {node.maxLevel}
                {isMaxed ? ' · 已满级' : ''}
              </div>
            </div>
          </div>

          <p className="rounded-lg border border-stone-800 bg-stone-950/80 p-2.5 text-xs leading-relaxed text-stone-300">
            {node.descriptionZh}
          </p>

          {!isMaxed && (
            <div className="space-y-1.5 rounded-lg border border-stone-800 bg-stone-950/70 p-2.5">
              <div className="text-[11px] font-semibold text-stone-400">
                下一级消耗
              </div>
              {renderCostPills(node, level)}
            </div>
          )}

          {!prereqOk && missingNames.length > 0 && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-950/30 p-2.5 text-xs text-rose-200">
              🔒 需先点亮前置节点：
              <span className="font-semibold">{missingNames.join('、')}</span>
            </div>
          )}

          <div className="pt-1">
            {isMaxed ? (
              <div className="rounded-xl border border-amber-400/60 bg-amber-500/15 py-2 text-center text-xs font-bold text-amber-200">
                ✨ 该炉灶节点已满级
              </div>
            ) : (
              <button
                type="button"
                data-testid="skill-inspector-upgrade-btn"
                disabled={!canBuy}
                onClick={() => onPurchaseSkill(node.id)}
                className={`w-full rounded-xl border py-2.5 text-xs font-bold transition ${
                  canBuy
                    ? 'border-amber-400 bg-amber-500 text-stone-950 shadow hover:bg-amber-400'
                    : 'cursor-not-allowed border-stone-700 bg-stone-900 text-stone-500'
                }`}
              >
                {!prereqOk
                  ? '🔒 前置未解锁'
                  : affordable
                    ? `🔥 升级「${node.nameZh}」`
                    : '货币不足'}
              </button>
            )}
          </div>
        </div>

        {/* Live aggregated stats summary */}
        <div className="rounded-xl border border-stone-800 bg-stone-950/80 p-3 text-[11px]">
          <div className="mb-1.5 font-semibold text-amber-300">
            大厨当前综合属性
          </div>
          <div className="grid grid-cols-2 gap-x-2 gap-y-1 font-mono text-stone-300">
            <span>⚔️ 挥砍伤害</span>
            <span className="text-right text-amber-200">{effectiveStats.damage}</span>
            <span>🌀 攻击扇形</span>
            <span className="text-right text-amber-200">
              {effectiveStats.attackArcDeg}°
            </span>
            <span>⏱️ 探险时长</span>
            <span className="text-right text-sky-300">
              {effectiveStats.runDurationSec}s
            </span>
            <span>❤️ 最大生命</span>
            <span className="text-right text-rose-300">{effectiveStats.maxHp}</span>
            <span>🪙 料理溢价</span>
            <span className="text-right text-emerald-300">
              {Math.round(effectiveStats.dishPriceMult * 100)}%
            </span>
            <span>👺 哥布林帮手</span>
            <span className="text-right text-emerald-300">
              厨{effectiveStats.goblinCookCount} / 端{effectiveStats.goblinServerCount}
            </span>
          </div>
        </div>
      </aside>
    );
  };

  // Build SVG edge segments between prerequisites (or center burner for roots)
  const edges: {
    key: string;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    lit: boolean;
    available: boolean;
    strokeHex: string;
  }[] = [];

  for (const node of SKILL_TREE_NODES) {
    const to = nodeCoords(node);
    const nodeLevel = skillLevels[node.id] ?? 0;
    const prereqOk = arePrerequisitesMet(node, skillLevels);
    const strokeHex = BRANCH_META[node.branch].strokeHex;

    if (node.prerequisites.length === 0) {
      edges.push({
        key: `center->${node.id}`,
        x1: CENTER_X,
        y1: CENTER_Y,
        x2: to.x,
        y2: to.y,
        lit: nodeLevel > 0,
        available: prereqOk,
        strokeHex,
      });
    } else {
      for (const pid of node.prerequisites) {
        const parent = SKILL_NODES_BY_ID.get(pid);
        if (!parent) continue;
        const from = nodeCoords(parent);
        edges.push({
          key: `${pid}->${node.id}`,
          x1: from.x,
          y1: from.y,
          x2: to.x,
          y2: to.y,
          lit: nodeLevel > 0 && (skillLevels[pid] ?? 0) > 0,
          available: prereqOk,
          strokeHex,
        });
      }
    }
  }

  return (
    <div
      data-testid="skill-tree-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-amber-500/45 bg-stone-950 text-stone-200 shadow-2xl">
        {/* Header with Stove Burner emblem, view toggle & live 3-currency balances */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-800 px-5 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-amber-400 bg-gradient-to-br from-orange-600/40 to-rose-700/40 text-xl shadow-inner">
              🔥
            </div>
            <div>
              <h2 className="text-base font-bold text-amber-200">
                四向炉灶技能树 · Stove Burner Skill Tree
              </h2>
              <p className="text-xs text-stone-400">
                总进度 {totalLevels}/{maxTotalLevels}（全部点满解锁 Master Chef）·
                点击炉灶节点查看或直接升级
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 font-mono text-xs">
            <div className="flex overflow-hidden rounded-lg border border-stone-700 bg-stone-900">
              <button
                type="button"
                data-testid="skill-view-stove"
                onClick={() => setViewMode('stove')}
                className={`px-2.5 py-1 text-[11px] font-sans font-semibold transition ${
                  viewMode === 'stove'
                    ? 'bg-amber-500 text-stone-950'
                    : 'text-stone-300 hover:bg-stone-800'
                }`}
              >
                🔥 炉灶图谱
              </button>
              <button
                type="button"
                data-testid="skill-view-list"
                onClick={() => setViewMode('list')}
                className={`px-2.5 py-1 text-[11px] font-sans font-semibold transition ${
                  viewMode === 'list'
                    ? 'bg-amber-500 text-stone-950'
                    : 'text-stone-300 hover:bg-stone-800'
                }`}
              >
                📋 列表视图
              </button>
            </div>
            <span className="rounded-lg border border-stone-800 bg-stone-900 px-2 py-1 text-amber-200">
              🪙 {currencies.gold}
            </span>
            <span className="rounded-lg border border-stone-800 bg-stone-900 px-2 py-1 text-emerald-300">
              💚 {currencies.greenGems}
            </span>
            <span className="rounded-lg border border-stone-800 bg-stone-900 px-2 py-1 text-rose-300">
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

        {viewMode === 'stove' ? (
          <div className="flex flex-1 flex-col overflow-hidden lg:flex-row">
            {/* Radial Four-Way Stove Burner Interactive Map */}
            <div className="relative flex flex-1 items-center justify-center overflow-auto bg-[radial-gradient(circle_at_center,_rgba(245,158,11,0.14)_0%,_rgba(12,10,9,0.96)_72%)] p-3">
              <div
                data-testid="stove-radial-graph"
                className="relative shrink-0"
                style={{ width: GRAPH_W, height: GRAPH_H }}
              >
                {/* Directional branch watermark badges */}
                <span className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 rounded-full border border-rose-500/35 bg-rose-950/60 px-2.5 py-0.5 text-[10px] font-semibold text-rose-200">
                  ⬆️ 战斗与 4 大招牌技
                </span>
                <span className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 rounded-full border border-amber-500/35 bg-amber-950/60 px-2.5 py-0.5 text-[10px] font-semibold text-amber-200">
                  ⬇️ 烹饪效率与哥布林帮手
                </span>
                <span className="pointer-events-none absolute top-[294px] left-2 -translate-y-1/2 rounded-full border border-emerald-500/35 bg-emerald-950/75 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-200">
                  ⬅️ 溢价/宝石
                </span>
                <span className="pointer-events-none absolute top-[294px] right-2 -translate-y-1/2 rounded-full border border-sky-500/35 bg-sky-950/75 px-2.5 py-0.5 text-[10px] font-semibold text-sky-200">
                  ➡️ 时长/怪潮
                </span>

                {/* SVG Stove Burner Rings & Prerequisite Lines */}
                <svg
                  className="pointer-events-none absolute inset-0"
                  width={GRAPH_W}
                  height={GRAPH_H}
                >
                  {/* Concentric stove burner rings */}
                  <circle
                    cx={CENTER_X}
                    cy={CENTER_Y}
                    r={44}
                    fill="rgba(234,88,12,0.15)"
                    stroke="rgba(251,146,60,0.55)"
                    strokeWidth={2}
                  />
                  <circle
                    cx={CENTER_X}
                    cy={CENTER_Y}
                    r={118}
                    fill="none"
                    stroke="rgba(168,162,158,0.14)"
                    strokeWidth={1.5}
                    strokeDasharray="6 6"
                  />
                  <circle
                    cx={CENTER_X}
                    cy={CENTER_Y}
                    r={210}
                    fill="none"
                    stroke="rgba(168,162,158,0.1)"
                    strokeWidth={1.5}
                    strokeDasharray="4 8"
                  />

                  {edges.map((e) => (
                    <line
                      key={e.key}
                      x1={e.x1}
                      y1={e.y1}
                      x2={e.x2}
                      y2={e.y2}
                      stroke={
                        e.lit
                          ? '#fbbf24'
                          : e.available
                            ? e.strokeHex
                            : '#44403c'
                      }
                      strokeWidth={e.lit ? 3.5 : e.available ? 2.2 : 1.5}
                      strokeOpacity={e.lit ? 0.95 : e.available ? 0.65 : 0.45}
                      strokeDasharray={e.lit ? undefined : '5 4'}
                    />
                  ))}
                </svg>

                {/* Central Stove Burner Emblem */}
                <div
                  className="pointer-events-none absolute flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border-2 border-amber-400 bg-gradient-to-br from-orange-600/80 to-rose-700/80 shadow-[0_0_24px_rgba(245,158,11,0.45)]"
                  style={{ left: CENTER_X, top: CENTER_Y }}
                >
                  <span className="text-2xl leading-none">🔥</span>
                  <span className="mt-0.5 text-[9px] font-bold text-amber-100">
                    炉灶核心
                  </span>
                </div>

                {/* Positioned Skill Nodes */}
                {SKILL_TREE_NODES.map((node) => {
                  const pos = nodeCoords(node);
                  const level = skillLevels[node.id] ?? 0;
                  const isMaxed = level >= node.maxLevel;
                  const prereqOk = arePrerequisitesMet(node, skillLevels);
                  const cost = computeSkillNodeCost(node, level);
                  const canBuy =
                    !isMaxed && prereqOk && canAffordCost(cost, currencies);
                  const isSelected = selectedNode.id === node.id;
                  const isSignature =
                    node.effect.stat === 'unlock_signature_skill';

                  return (
                    <button
                      key={node.id}
                      type="button"
                      data-testid={`skill-node-${node.id}`}
                      onClick={() => setSelectedId(node.id)}
                      onDoubleClick={() => {
                        if (canBuy) {
                          onPurchaseSkill(node.id);
                        }
                      }}
                      style={{ left: pos.x, top: pos.y }}
                      className={`group absolute flex w-[96px] -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-xl border px-1.5 py-1.5 text-center transition ${
                        isSelected
                          ? 'z-20 scale-105 border-amber-300 bg-stone-900 shadow-[0_0_16px_rgba(251,191,36,0.45)]'
                          : isMaxed
                            ? 'z-10 border-amber-400/80 bg-amber-950/70'
                            : canBuy
                              ? 'z-10 border-emerald-400/80 bg-stone-900/95 hover:scale-105'
                              : prereqOk
                                ? 'z-10 border-stone-600 bg-stone-900/90 hover:border-stone-400'
                                : 'z-0 border-stone-800 bg-stone-950/85 opacity-55 hover:opacity-80'
                      }`}
                    >
                      <div className="flex items-center gap-1">
                        <span className="text-sm leading-none">
                          {NODE_ICONS[node.id] ?? '✨'}
                        </span>
                        <span
                          className={`rounded px-1 py-0.2 font-mono text-[9px] font-bold ${
                            isMaxed
                              ? 'bg-amber-400 text-stone-950'
                              : canBuy
                                ? 'bg-emerald-500/25 text-emerald-200'
                                : 'bg-stone-800 text-stone-300'
                          }`}
                        >
                          {level}/{node.maxLevel}
                        </span>
                      </div>
                      <span
                        className={`mt-0.5 line-clamp-1 w-full text-[10px] font-semibold ${
                          isSignature ? 'text-amber-200' : 'text-stone-100'
                        }`}
                      >
                        {node.nameZh.replace('招牌技：', '')}
                      </span>
                      {canBuy && (
                        <span className="mt-0.5 rounded bg-amber-500/20 px-1 text-[9px] font-bold text-amber-300">
                          可升级
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {renderInspector(selectedNode)}
          </div>
        ) : (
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
                  <div className="space-y-2">{nodes.map(renderListCard)}</div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
