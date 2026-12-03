import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  CORE_SPRITES,
  formatNumber,
  getCurrencySpriteUrl,
  getSkillNodeSpriteUrl,
  pickLocaleText,
  SKILL_NODES_BY_ID,
  SKILL_TREE_NODES,
  t,
  type SkillBranch,
  type SkillNodeDef,
} from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';
import {
  arePrerequisitesMet,
  canAffordCost,
  computeSkillNodeCost,
  getEffectiveMaxLevel,
  isSkillNodeVisible,
} from '@/game/systems';

interface SkillTreeModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly compactDefaultList?: boolean;
  readonly isTouchDevice?: boolean;
  readonly onPurchaseSkill: (nodeId: string) => void;
  readonly onClose: () => void;
}

const BRANCH_META: Record<
  SkillBranch,
  {
    readonly title: string;
    readonly shortLabel: string;
    readonly subtitle: string;
    readonly badge: string;
    readonly strokeHex: string;
  }
> = {
  top: {
    title: '⬆️ 上方 · 战斗、4 大招牌技与倍率',
    shortLabel: '⬆️ 战斗 · 招牌技',
    subtitle: '挥砍伤害、加长射程、爆发倍率、广角、攻速与 4 大招牌技',
    badge: 'bg-[#fee2e2] text-[#991b1b] border-[#b91c1c]',
    strokeHex: '#f87171',
  },
  right: {
    title: '➡️ 右方 · 时长、怪潮与疾速开门',
    shortLabel: '➡️ 时长 · 怪潮',
    subtitle: '延长单次出征总时长、提高刷怪密度、缩减开门配额与增刷宝箱',
    badge: 'bg-[#e0f2fe] text-[#075985] border-[#0369a1]',
    strokeHex: '#38bdf8',
  },
  left: {
    title: '⬅️ 左方 · 调味台 (×3) 与美食帝国',
    shortLabel: '⬅️ 调味 · 帝国',
    subtitle: '解锁秘制调味台 (3×)、丰收掉率、星级与美食帝国指数叠乘',
    badge: 'bg-[#dcfce7] text-[#14532d] border-[#15803d]',
    strokeHex: '#34d399',
  },
  bottom: {
    title: '⬇️ 下方 · 猛火连煮、极速餐车与帮手',
    shortLabel: '⬇️ 烹饪 · 帮手',
    subtitle: '猛火加速、极速餐车、巨型连煮锅与哥布林帮手全自动经营',
    badge: 'bg-[#fef3c7] text-[#92400e] border-[#b45309]',
    strokeHex: '#fbbf24',
  },
};

const BRANCH_ORDER: readonly SkillBranch[] = ['top', 'left', 'right', 'bottom'];
const SKILL_VIEW_MODE_KEY = 'chef_knight_skill_view_mode';

function loadSavedSkillViewMode(fallback: 'stove' | 'list'): 'stove' | 'list' {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(SKILL_VIEW_MODE_KEY);
      if (saved === 'stove' || saved === 'list') {
        return saved;
      }
    }
  } catch {
    // Ignore storage access errors in private browsing / sandboxed contexts
  }
  return fallback;
}

function saveSkillViewMode(mode: 'stove' | 'list'): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SKILL_VIEW_MODE_KEY, mode);
    }
  } catch {
    // Ignore storage write errors
  }
}

const GRAPH_W = 756;
const GRAPH_H = 768;
const CENTER_X = 378;
const CENTER_Y = 384;
const STEP_X = 94;
const STEP_Y = 72;

function nodeCoords(node: SkillNodeDef): { x: number; y: number } {
  return {
    x: CENTER_X + node.stovePos.x * STEP_X,
    y: CENTER_Y + node.stovePos.y * STEP_Y,
  };
}

/** Finds the closest visible Stove Skill Tree node in the requested directional cone (dx, dy). */
function findNearestNodeInDirection(
  currentId: string,
  dx: number,
  dy: number,
  visibleNodes: readonly SkillNodeDef[],
): string {
  const cur = SKILL_NODES_BY_ID.get(currentId);
  if (!cur) return visibleNodes[0]?.id ?? currentId;

  let bestId = currentId;
  let bestScore = Infinity;

  for (const cand of visibleNodes) {
    if (cand.id === currentId) continue;
    const vx = cand.stovePos.x - cur.stovePos.x;
    const vy = cand.stovePos.y - cur.stovePos.y;
    const dot = vx * dx + vy * dy;
    if (dot <= 0.15) continue;
    const dist = Math.hypot(vx, vy);
    const cosAngle = dot / Math.max(0.001, dist);
    if (cosAngle < 0.38) continue;
    // Favor nodes directly along the navigation axis over off-axis neighbors
    const score = dist + (1 - cosAngle) * 2.5;
    if (score < bestScore) {
      bestScore = score;
      bestId = cand.id;
    }
  }
  return bestId;
}

/**
 * Cast-Iron Four-Way Stove Burner Radial Skill Tree (34 base + 4 inner-ring late-tier nodes
 * across 4 branches) paired with a warm parchment Recipe-Card Inspector, remembered Stove/List
 * view mode, and full Keyboard + Gamepad spatial node navigation.
 */
export const SkillTreeModal = memo(function SkillTreeModal({
  open,
  snapshot,
  compactDefaultList = false,
  isTouchDevice = false,
  onPurchaseSkill,
  onClose,
}: SkillTreeModalProps) {
  const [viewMode, setViewModeState] = useState<'stove' | 'list'>(() =>
    loadSavedSkillViewMode(compactDefaultList ? 'list' : 'stove'),
  );
  const setViewMode = useCallback((mode: 'stove' | 'list') => {
    setViewModeState(mode);
    saveSkillViewMode(mode);
  }, []);
  const [zoom, setZoom] = useState<number>(() => (compactDefaultList ? 0.72 : 1));
  const [selectedId, setSelectedId] = useState<string>('top_sharp_spatula');
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const stoveScrollRef = useRef<HTMLDivElement | null>(null);
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);
  const lateTierUnlocked = snapshot.lateTierUnlocked;
  const lateTierUnlockedRef = useRef(lateTierUnlocked);
  lateTierUnlockedRef.current = lateTierUnlocked;

  // Auto-center scroll on the central stove burner when entering Stove Map view
  useEffect(() => {
    if (!open || viewMode !== 'stove') return;
    const raf = requestAnimationFrame(() => {
      const container = stoveScrollRef.current;
      if (!container) return;
      const curZoom = zoomRef.current;
      const targetX = Math.max(0, CENTER_X * curZoom - container.clientWidth / 2);
      const targetY = Math.max(0, CENTER_Y * curZoom - container.clientHeight / 2);
      container.scrollTo({ left: targetX, top: targetY, behavior: 'auto' });
    });
    return () => cancelAnimationFrame(raf);
  }, [open, viewMode]);

  const moveSelection = useCallback((dx: number, dy: number) => {
    const visible = SKILL_TREE_NODES.filter((n) =>
      isSkillNodeVisible(n, lateTierUnlockedRef.current),
    );
    setSelectedId((prev) => findNearestNodeInDirection(prev, dx, dy, visible));
  }, []);

  const jumpToBranch = useCallback(
    (branch: SkillBranch) => {
      const hubByBranch: Record<SkillBranch, string> = {
        top: 'top_sharp_spatula',
        right: 'right_extra_time',
        left: 'left_gourmet_pricing',
        bottom: 'bottom_high_heat',
      };
      const targetId = hubByBranch[branch];
      setSelectedId(targetId);
      const node = SKILL_NODES_BY_ID.get(targetId);
      const container = stoveScrollRef.current;
      if (node && container) {
        const pt = nodeCoords(node);
        const scrollX = Math.max(0, pt.x * zoom - container.clientWidth / 2);
        const scrollY = Math.max(0, pt.y * zoom - container.clientHeight / 2);
        container.scrollTo({ left: scrollX, top: scrollY, behavior: 'smooth' });
      }
    },
    [zoom],
  );

  const fitAllZoom = useCallback(() => {
    const container = stoveScrollRef.current;
    if (!container) {
      setZoom(0.7);
      return;
    }
    const padW = Math.max(200, container.clientWidth - 28);
    const padH = Math.max(180, container.clientHeight - 28);
    const fit = Math.min(1, Math.max(0.48, Math.min(padW / GRAPH_W, padH / GRAPH_H)));
    setZoom(Math.round(fit * 100) / 100);
    container.scrollTo({ left: 0, top: 0, behavior: 'smooth' });
  }, []);

  // Keyboard spatial navigation (Arrow keys / WASD / Enter / Space)
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'ArrowUp' || event.code === 'KeyW') {
        event.preventDefault();
        moveSelection(0, -1);
      } else if (event.code === 'ArrowDown' || event.code === 'KeyS') {
        event.preventDefault();
        moveSelection(0, 1);
      } else if (event.code === 'ArrowLeft' || event.code === 'KeyA') {
        event.preventDefault();
        moveSelection(-1, 0);
      } else if (event.code === 'ArrowRight' || event.code === 'KeyD') {
        event.preventDefault();
        moveSelection(1, 0);
      } else if (event.code === 'Enter' || event.code === 'Space') {
        event.preventDefault();
        onPurchaseSkill(selectedIdRef.current);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, moveSelection, onPurchaseSkill]);

  // Gamepad spatial navigation (D-pad / Left Stick to move focus, A to buy, B to close)
  useEffect(() => {
    if (!open || typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return;
    }
    let rafId = 0;
    let lastNavMs = 0;
    let prevA = false;
    let prevB = false;

    const poll = (nowMs: number) => {
      const pads = navigator.getGamepads();
      let pad: Gamepad | null = null;
      if (pads) {
        for (const p of pads) {
          if (p && p.connected) {
            pad = p;
            break;
          }
        }
      }
      if (pad) {
        const rawX = pad.axes[0] ?? 0;
        const rawY = pad.axes[1] ?? 0;
        let nx = Math.abs(rawX) > 0.55 ? Math.sign(rawX) : 0;
        let ny = Math.abs(rawY) > 0.55 ? Math.sign(rawY) : 0;
        if (pad.buttons[14]?.pressed) nx = -1;
        if (pad.buttons[15]?.pressed) nx = 1;
        if (pad.buttons[12]?.pressed) ny = -1;
        if (pad.buttons[13]?.pressed) ny = 1;

        if ((nx !== 0 || ny !== 0) && nowMs - lastNavMs > 180) {
          lastNavMs = nowMs;
          const len = Math.hypot(nx, ny);
          moveSelection(nx / len, ny / len);
        }

        const btnA = Boolean(pad.buttons[0]?.pressed);
        const btnB = Boolean(pad.buttons[1]?.pressed);
        if (btnA && !prevA) {
          onPurchaseSkill(selectedIdRef.current);
        }
        if (btnB && !prevB) {
          onClose();
        }
        prevA = btnA;
        prevB = btnB;
      }
      rafId = requestAnimationFrame(poll);
    };
    rafId = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(rafId);
  }, [open, moveSelection, onPurchaseSkill, onClose]);

  if (!open) {
    return null;
  }

  const locale = snapshot.locale;
  const { skillLevels, currencies, effectiveStats } = snapshot;
  const visibleNodes = SKILL_TREE_NODES.filter((node) =>
    isSkillNodeVisible(node, lateTierUnlocked),
  );

  let totalLevels = 0;
  let maxTotalLevels = 0;
  for (const node of visibleNodes) {
    const cap = getEffectiveMaxLevel(node, lateTierUnlocked);
    totalLevels += Math.min(cap, skillLevels[node.id] ?? 0);
    maxTotalLevels += cap;
  }

  const rawSelected = SKILL_NODES_BY_ID.get(selectedId);
  const selectedNode =
    rawSelected && isSkillNodeVisible(rawSelected, lateTierUnlocked)
      ? rawSelected
      : visibleNodes[0] ?? SKILL_TREE_NODES[0]!;

  const getMissingPrereqNames = (node: SkillNodeDef): string[] =>
    node.prerequisites
      .filter((pid) => (skillLevels[pid] ?? 0) <= 0)
      .map((pid) => SKILL_NODES_BY_ID.get(pid)?.nameZh ?? pid);

  const renderCostPills = (node: SkillNodeDef, level: number) => {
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
  };

  const renderListCard = (node: SkillNodeDef) => {
    const level = skillLevels[node.id] ?? 0;
    const effectiveCap = getEffectiveMaxLevel(node, lateTierUnlocked);
    const isMaxed = level >= effectiveCap;
    const isRefinementTier =
      lateTierUnlocked &&
      Boolean(node.lateTier) &&
      level >= node.lateTier!.fromLevel;
    const prereqOk = arePrerequisitesMet(node, skillLevels);
    const missingNames = getMissingPrereqNames(node);
    const cost = computeSkillNodeCost(node, level);
    const affordable = canAffordCost(cost, currencies);
    const canBuy = !isMaxed && prereqOk && affordable;

    return (
      <div
        key={node.id}
        data-testid={`skill-list-node-${node.id}`}
        className={`ck-parchment-card flex items-center justify-between gap-2.5 rounded-xl p-2.5 text-xs ${
          !prereqOk ? 'opacity-65' : ''
        }`}
      >
        <img
          src={getSkillNodeSpriteUrl(node.id)}
          alt={node.nameZh}
          className="h-9 w-9 shrink-0 rounded-lg border-2 border-[#4a2d19] bg-[#f3e1bc] p-1 object-contain"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-black text-[#2b1507]">{node.nameZh}</span>
            <span className="rounded bg-[#5c361a] px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200">
              {level}/{effectiveCap}
            </span>
            {isRefinementTier && !isMaxed && (
              <span className="rounded border border-[#c2410c] bg-[#ffedd5] px-1.5 py-0.5 text-[9.5px] font-black text-[#9a3412]">
                精炼
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-[#6b4226]">{node.descriptionZh}</p>
          {!isMaxed && <div className="mt-1.5">{renderCostPills(node, level)}</div>}
          {!prereqOk && missingNames.length > 0 && (
            <div className="mt-1 text-[10px] font-bold text-[#9f1239]">
              🔒 需先点亮：{missingNames.join('、')}
            </div>
          )}
        </div>

        <div className="shrink-0">
          {isMaxed ? (
            <span className="inline-block rounded-lg border-2 border-[#b45309] bg-[#fef3c7] px-2.5 py-1 font-black text-[#92400e]">
              MAX
            </span>
          ) : !prereqOk ? (
            <span className="inline-block rounded-lg border border-[#a87c4f] bg-[#e7d6b4] px-2 py-1 text-[10px] font-bold text-[#6b4226]">
              🔒 未解锁
            </span>
          ) : (
            <button
              type="button"
              disabled={!canBuy}
              onClick={() => onPurchaseSkill(node.id)}
              className={`rounded-xl px-3 py-1.5 font-black ${
                canBuy
                  ? 'ck-gold-btn'
                  : 'cursor-not-allowed border-2 border-[#a87c4f] bg-[#e7d6b4] text-[#8c6b4a]'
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
    const effectiveCap = getEffectiveMaxLevel(node, lateTierUnlocked);
    const isMaxed = level >= effectiveCap;
    const isRefinementTier =
      lateTierUnlocked &&
      Boolean(node.lateTier) &&
      level >= node.lateTier!.fromLevel;
    const prereqOk = arePrerequisitesMet(node, skillLevels);
    const missingNames = getMissingPrereqNames(node);
    const cost = computeSkillNodeCost(node, level);
    const affordable = canAffordCost(cost, currencies);
    const canBuy = !isMaxed && prereqOk && affordable;
    const meta = BRANCH_META[node.branch];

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
                {isRefinementTier && (
                  <span className="inline-block rounded-md border border-[#c2410c] bg-[#ffedd5] px-1.5 py-0.5 text-[10px] font-black text-[#9a3412]">
                    🔥 高阶精炼
                  </span>
                )}
              </div>
              <h3 className="mt-1 text-sm font-black text-[#2b1507]">
                {node.nameZh}
              </h3>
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
              <div className="text-[11px] font-bold text-[#6b4226]">
                {isRefinementTier
                  ? '高阶精炼消耗（单击查看 · 双击直升）'
                  : '下一级消耗（单击查看 · 双击直升）'}
              </div>
              {renderCostPills(node, level)}
            </div>
          )}

          {!prereqOk && missingNames.length > 0 && (
            <div className="rounded-xl border-2 border-[#be123c] bg-[#ffe4e6] p-2.5 text-xs font-bold text-[#881337]">
              🔒 需先点亮前置节点：{missingNames.join('、')}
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
                {!prereqOk
                  ? '🔒 前置未解锁'
                  : affordable
                    ? `🔥 升级「${node.nameZh}」`
                    : '货币不足'}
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
            <span>⚔️ 挥砍伤害</span>
            <span className="text-right text-[#9a3412]">{effectiveStats.damage}</span>
            <span>🌀 攻击扇形</span>
            <span className="text-right text-[#9a3412]">
              {effectiveStats.attackArcDeg}°
            </span>
            <span>⏱️ 探险时长</span>
            <span className="text-right text-[#0369a1]">
              {effectiveStats.runDurationSec}s
            </span>
            <span>🌀 开门配额</span>
            <span className="text-right text-[#0369a1]">
              {Math.round(effectiveStats.portalQuotaMult * 100)}%
            </span>
            <span>🪙 料理溢价</span>
            <span className="text-right text-[#15803d]">
              {Math.round(effectiveStats.dishPriceMult * 100)}%
            </span>
            <span>🌶️ 秘制调味台</span>
            <span className="text-right text-[#b45309]">
              {effectiveStats.seasoningUnlocked
                ? `已解锁 (×${3 + effectiveStats.masterSpiceLevel * 0.5})`
                : '未解锁'}
            </span>
            <span>🍲 每锅产量</span>
            <span className="text-right text-[#9a3412]">
              ×{effectiveStats.cauldronBatchSize} 碗
            </span>
            <span>👺 哥布林帮手</span>
            <span className="text-right text-[#15803d]">
              厨{effectiveStats.goblinCookCount} / 端{effectiveStats.goblinServerCount}
            </span>
          </div>
        </div>
      </aside>
    );
  };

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

  for (const node of visibleNodes) {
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
        if (!parent || !isSkillNodeVisible(parent, lateTierUnlocked)) continue;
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
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#140b06]/80 p-2 backdrop-blur-sm sm:p-4"
    >
      <div className="flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border-[3.5px] border-[#3b2314] bg-[#241914] shadow-2xl">
        {/* Carved Wood Header — strictly single-row (identical width in list & stove modes so right-side menu never jumps!) */}
        <div
          data-testid="skill-tree-header"
          className="ck-wood-header flex shrink-0 flex-nowrap items-center justify-between gap-2 px-3 py-2 sm:gap-3 sm:px-5 sm:py-2.5"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <img
              src={CORE_SPRITES.stationStoveTree}
              alt="Stove Burner"
              className="h-7 w-7 shrink-0 rounded-xl border-2 border-[#2b180c] bg-[#2a1c15] p-0.5 object-contain sm:h-9 sm:w-9 sm:p-1"
            />
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-xs font-black text-amber-200 sm:text-base">
                <span className="lg:hidden">炉灶技能树</span>
                <span className="hidden lg:inline">
                  四向铸铁炉灶技能树 · Stove Burner Skill Tree
                </span>
              </h2>
              <p className="truncate text-[10px] text-amber-100/80 sm:text-xs">
                进度 {totalLevels}/{maxTotalLevels}
                <span className="hidden sm:inline">
                  {lateTierUnlocked
                    ? `（34 基础满级 Master Chef · ${visibleNodes.length} 全满解锁冰火食神）`
                    : `（${visibleNodes.length} 基础节点点满解锁 Master Chef）`}
                </span>
              </p>
            </div>
          </div>

          <div
            data-testid="skill-tree-header-actions"
            className="flex shrink-0 flex-nowrap items-center gap-1 font-mono text-[11px] sm:gap-2 sm:text-xs"
          >
            <div className="flex shrink-0 overflow-hidden rounded-xl border-2 border-[#2b180c] bg-[#3b2212]">
              <button
                type="button"
                data-testid="skill-view-stove"
                onClick={() => setViewMode('stove')}
                className={`whitespace-nowrap px-2 py-1 font-sans text-[11px] font-black transition sm:px-2.5 ${
                  viewMode === 'stove'
                    ? 'bg-amber-400 text-[#2b1507]'
                    : 'text-amber-100 hover:bg-[#523018]'
                }`}
              >
                🔥 <span className="hidden sm:inline">炉灶</span>图谱
              </button>
              <button
                type="button"
                data-testid="skill-view-list"
                onClick={() => setViewMode('list')}
                className={`whitespace-nowrap px-2 py-1 font-sans text-[11px] font-black transition sm:px-2.5 ${
                  viewMode === 'list'
                    ? 'bg-amber-400 text-[#2b1507]'
                    : 'text-amber-100 hover:bg-[#523018]'
                }`}
              >
                📋 <span className="hidden sm:inline">列表</span>视图
              </button>
            </div>

            <span className="flex shrink-0 items-center gap-1 rounded-lg border border-[#2b180c] bg-[#3b2212] px-1.5 py-1 font-bold text-amber-200 sm:px-2">
              <img
                src={getCurrencySpriteUrl('gold')}
                alt=""
                className="h-3.5 w-3.5 object-contain"
              />
              {formatNumber(currencies.gold)}
            </span>
            <span className="flex shrink-0 items-center gap-1 rounded-lg border border-[#2b180c] bg-[#3b2212] px-1.5 py-1 font-bold text-emerald-300 sm:px-2">
              <img
                src={getCurrencySpriteUrl('greenGems')}
                alt=""
                className="h-3.5 w-3.5 object-contain"
              />
              {formatNumber(currencies.greenGems)}
            </span>
            <span className="flex shrink-0 items-center gap-1 rounded-lg border border-[#2b180c] bg-[#3b2212] px-1.5 py-1 font-bold text-rose-300 sm:px-2">
              <img
                src={getCurrencySpriteUrl('redGems')}
                alt=""
                className="h-3.5 w-3.5 object-contain"
              />
              {formatNumber(currencies.redGems)}
            </span>
            <button
              type="button"
              data-testid="skill-tree-close-btn"
              onClick={onClose}
              aria-label="关闭技能树"
              title="关闭 (Esc)"
              className="ck-wood-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg leading-none font-black text-amber-100 sm:h-10 sm:w-10 sm:text-xl"
            >
              ✕
            </button>
          </div>
        </div>

        {viewMode === 'stove' ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden sm:flex-row">
            {/* Official Aged Parchment Scroll Skill Map (steam_ss_3.jpg) */}
            <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
              {/* Single-row sub-toolbar: 4-branch quick-jump pills + zoom/fit-all controls */}
              <div
                data-testid="skill-branch-nav"
                className="flex shrink-0 flex-nowrap items-center justify-between gap-2 overflow-x-auto border-b-2 border-[#3b2314] bg-[#2e1e15] px-2.5 py-1.5"
              >
                <div className="flex shrink-0 flex-nowrap items-center gap-1">
                  {BRANCH_ORDER.map((branch) => {
                    const meta = BRANCH_META[branch];
                    const isActiveBranch = selectedNode.branch === branch;
                    return (
                      <button
                        key={branch}
                        type="button"
                        data-testid={`skill-jump-${branch}`}
                        onClick={() => jumpToBranch(branch)}
                        className={`shrink-0 whitespace-nowrap rounded-lg border px-2 py-0.5 text-[11px] font-black transition ${
                          isActiveBranch
                            ? 'border-amber-300 bg-amber-400 text-[#2b1507]'
                            : 'border-[#5c361a] bg-[#3d2618] text-amber-100 hover:bg-[#52321e]'
                        }`}
                      >
                        {meta.shortLabel}
                      </button>
                    );
                  })}
                </div>

                <div className="flex shrink-0 overflow-hidden rounded-lg border border-[#5c361a] bg-[#3b2212] font-mono text-[11px] font-black text-amber-100">
                  <button
                    type="button"
                    onClick={() =>
                      setZoom((z) =>
                        Math.max(0.45, Math.round((z - 0.12) * 100) / 100),
                      )
                    }
                    className="px-1.5 py-0.5 hover:bg-[#523018]"
                    aria-label="Zoom out"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom(1)}
                    className="border-x border-[#2b180c] px-1.5 py-0.5 hover:bg-[#523018]"
                  >
                    {Math.round(zoom * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setZoom((z) =>
                        Math.min(1.25, Math.round((z + 0.12) * 100) / 100),
                      )
                    }
                    className="border-r border-[#2b180c] px-1.5 py-0.5 hover:bg-[#523018]"
                    aria-label="Zoom in"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    data-testid="skill-fit-all"
                    onClick={fitAllZoom}
                    className="whitespace-nowrap px-2 py-0.5 font-sans text-amber-300 hover:bg-[#523018]"
                    title={`缩放以完整查看全部 ${visibleNodes.length} 个技能节点`}
                  >
                    全览
                  </button>
                </div>
              </div>

              {/* Safe-centering scroll container: uses m-auto on child (NEVER items-center justify-center on overflow-auto!)
                  so top & left branches are 100% scrollable and never clipped on short mobile screens. */}
              <div
                ref={stoveScrollRef}
                data-testid="stove-scroll-container"
                onTouchStart={(e) => {
                  if (e.touches.length === 2) {
                    const t0 = e.touches[0]!;
                    const t1 = e.touches[1]!;
                    const dist = Math.hypot(
                      t0.clientX - t1.clientX,
                      t0.clientY - t1.clientY,
                    );
                    if (dist > 10) {
                      pinchStartRef.current = { dist, zoom: zoomRef.current };
                    }
                  }
                }}
                onTouchMove={(e) => {
                  if (e.touches.length === 2 && pinchStartRef.current) {
                    const t0 = e.touches[0]!;
                    const t1 = e.touches[1]!;
                    const dist = Math.hypot(
                      t0.clientX - t1.clientX,
                      t0.clientY - t1.clientY,
                    );
                    const ratio = dist / pinchStartRef.current.dist;
                    const nextZoom = Math.max(
                      0.45,
                      Math.min(
                        1.25,
                        Math.round(pinchStartRef.current.zoom * ratio * 100) /
                          100,
                      ),
                    );
                    setZoom(nextZoom);
                  }
                }}
                onTouchEnd={(e) => {
                  if (e.touches.length < 2) {
                    pinchStartRef.current = null;
                  }
                }}
                onTouchCancel={() => {
                  pinchStartRef.current = null;
                }}
                className="ck-parchment-scroll relative flex min-h-0 flex-1 touch-pan-x touch-pan-y overflow-auto p-3"
              >
              <div
                style={{
                  width: Math.round(GRAPH_W * zoom),
                  height: Math.round(GRAPH_H * zoom),
                }}
                className="relative m-auto shrink-0"
              >
              <div
                data-testid="stove-radial-graph"
                className="relative shrink-0 origin-top-left"
                style={{
                  width: GRAPH_W,
                  height: GRAPH_H,
                  transform: zoom === 1 ? undefined : `scale(${zoom})`,
                }}
              >
                {/* Four branch parchment ink labels placed in mathematically guaranteed zero-overlap pockets */}
                <span
                  data-testid="skill-branch-label-top"
                  className="pointer-events-none absolute top-1 left-1/2 z-20 -translate-x-1/2 rounded-full border-2 border-[#7c5130] bg-[#f8eed6]/95 px-3 py-0.5 text-[10px] font-black text-[#881337] shadow-sm"
                >
                  ⬆️ 战斗 · 招牌技与精通
                </span>
                <span
                  data-testid="skill-branch-label-bottom"
                  className="pointer-events-none absolute bottom-1 left-1/2 z-20 -translate-x-1/2 rounded-full border-2 border-[#7c5130] bg-[#f8eed6]/95 px-3 py-0.5 text-[10px] font-black text-[#78350f] shadow-sm"
                >
                  ⬇️ 猛火连煮与哥布林帮手
                </span>
                <span
                  data-testid="skill-branch-label-left"
                  className="pointer-events-none absolute z-20 -translate-y-1/2 rounded-full border-2 border-[#7c5130] bg-[#f8eed6]/95 px-2.5 py-0.5 text-[10px] font-black whitespace-nowrap text-[#14532d] shadow-sm"
                  style={{ left: 22, top: CENTER_Y - 118 }}
                >
                  ⬅️ 调味 · 溢价
                </span>
                <span
                  data-testid="skill-branch-label-right"
                  className="pointer-events-none absolute z-20 -translate-y-1/2 rounded-full border-2 border-[#7c5130] bg-[#f8eed6]/95 px-2.5 py-0.5 text-[10px] font-black whitespace-nowrap text-[#075985] shadow-sm"
                  style={{ right: 22, top: CENTER_Y - 118 }}
                >
                  ➡️ 时长 · 怪潮
                </span>

                {/* Hand-sketched cast-iron four-way stove burner blueprint + prerequisite lines */}
                <svg
                  className="pointer-events-none absolute inset-0"
                  width={GRAPH_W}
                  height={GRAPH_H}
                >
                  <defs>
                    <radialGradient id="stoveEmberGlow" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="rgba(245, 158, 11, 0.26)" />
                      <stop offset="65%" stopColor="rgba(217, 119, 6, 0.08)" />
                      <stop offset="100%" stopColor="rgba(217, 119, 6, 0)" />
                    </radialGradient>
                  </defs>
                  {/* Warm ember glow behind central cast-iron stove hub */}
                  <circle cx={CENTER_X} cy={CENTER_Y} r={88} fill="url(#stoveEmberGlow)" />
                  {/* Cast-iron 4-way grate crossbars */}
                  <line
                    x1={CENTER_X - 66}
                    y1={CENTER_Y}
                    x2={CENTER_X + 66}
                    y2={CENTER_Y}
                    stroke="rgba(74, 43, 20, 0.28)"
                    strokeWidth={7}
                    strokeLinecap="round"
                  />
                  <line
                    x1={CENTER_X}
                    y1={CENTER_Y - 66}
                    x2={CENTER_X}
                    y2={CENTER_Y + 66}
                    stroke="rgba(74, 43, 20, 0.28)"
                    strokeWidth={7}
                    strokeLinecap="round"
                  />
                  {/* Vintage sepia culinary stove burner rings */}
                  <circle
                    cx={CENTER_X}
                    cy={CENTER_Y}
                    r={60}
                    fill="rgba(217, 155, 67, 0.1)"
                    stroke="rgba(92, 54, 26, 0.32)"
                    strokeWidth={3}
                  />
                  <circle
                    cx={CENTER_X}
                    cy={CENTER_Y}
                    r={126}
                    fill="none"
                    stroke="rgba(120, 74, 34, 0.22)"
                    strokeWidth={2}
                    strokeDasharray="10 6"
                  />
                  <circle
                    cx={CENTER_X}
                    cy={CENTER_Y}
                    r={148}
                    fill="none"
                    stroke="rgba(120, 74, 34, 0.14)"
                    strokeWidth={1.6}
                  />
                  <circle
                    cx={CENTER_X}
                    cy={CENTER_Y}
                    r={216}
                    fill="none"
                    stroke="rgba(120, 74, 34, 0.14)"
                    strokeWidth={1.8}
                    strokeDasharray="6 8"
                  />

                  {edges.map((e) => (
                    <g key={e.key}>
                      <line
                        x1={e.x1}
                        y1={e.y1}
                        x2={e.x2}
                        y2={e.y2}
                        stroke={
                          e.lit
                            ? '#78350f'
                            : e.available
                              ? '#5c4028'
                              : '#8c765a'
                        }
                        strokeWidth={e.lit ? 6 : 4}
                        strokeOpacity={e.lit ? 0.5 : 0.35}
                        strokeLinecap="round"
                      />
                      <line
                        x1={e.x1}
                        y1={e.y1}
                        x2={e.x2}
                        y2={e.y2}
                        stroke={
                          e.lit
                            ? '#f59e0b'
                            : e.available
                              ? '#65a30d'
                              : '#a3937a'
                        }
                        strokeWidth={e.lit ? 3.5 : 2.2}
                        strokeOpacity={e.lit ? 1 : e.available ? 0.85 : 0.55}
                        strokeDasharray={e.lit ? undefined : '5 4'}
                        strokeLinecap="round"
                      />
                    </g>
                  ))}
                </svg>

                {/* Central Culinary Medallion Core */}
                <div
                  className="pointer-events-none absolute flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border-[3px] border-[#3b2314] bg-gradient-to-br from-[#fbbf24] to-[#d97706] shadow-[0_4px_14px_rgba(92,48,14,0.4)]"
                  style={{ left: CENTER_X, top: CENTER_Y }}
                >
                  <img
                    src={CORE_SPRITES.chefKnight}
                    alt=""
                    className="h-10 w-10 object-contain"
                  />
                </div>

                {/* Official Circular Cel-Shaded Golden / Emerald / Stone Medallion Nodes */}
                {visibleNodes.map((node) => {
                  const pos = nodeCoords(node);
                  const level = skillLevels[node.id] ?? 0;
                  const effectiveCap = getEffectiveMaxLevel(node, lateTierUnlocked);
                  const isMaxed = level >= effectiveCap;
                  const isRefinementTier =
                    lateTierUnlocked &&
                    Boolean(node.lateTier) &&
                    level >= node.lateTier!.fromLevel;
                  const prereqOk = arePrerequisitesMet(node, skillLevels);
                  const cost = computeSkillNodeCost(node, level);
                  const canBuy =
                    !isMaxed && prereqOk && canAffordCost(cost, currencies);
                  const isSelected = selectedNode.id === node.id;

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
                      className={`group absolute flex w-[100px] -translate-x-1/2 -translate-y-1/2 flex-col items-center transition ${
                        isSelected ? 'z-20 scale-108' : 'z-10 hover:scale-105'
                      }`}
                    >
                      <div
                        className={`relative flex h-11 w-11 items-center justify-center rounded-full border-[3px] shadow-md transition ${
                          isSelected
                            ? 'border-[#1b1416] bg-gradient-to-b from-[#fef08a] to-[#f59e0b] ring-3 ring-[#d97706]'
                            : isMaxed
                              ? 'border-[#78350f] bg-gradient-to-b from-[#fde047] to-[#eab308]'
                              : canBuy
                                ? 'border-[#14532d] bg-gradient-to-b from-[#bbf7d0] to-[#4ade80]'
                                : prereqOk
                                  ? 'border-[#5c361a] bg-gradient-to-b from-[#f8eed6] to-[#dec494]'
                                  : 'border-[#57534e] bg-gradient-to-b from-[#b8b0a4] to-[#8c847a] opacity-85'
                        }`}
                      >
                        <img
                          src={getSkillNodeSpriteUrl(node.id)}
                          alt=""
                          className={`h-6 w-6 object-contain ${
                            !prereqOk ? 'grayscale opacity-75' : ''
                          }`}
                        />
                        <span
                          className={`absolute -top-1 -right-2 rounded-full border border-[#1b1416] px-1 font-mono text-[9px] font-black ${
                            isMaxed
                              ? 'bg-[#d97706] text-white'
                              : canBuy
                                ? 'bg-[#15803d] text-white'
                                : 'bg-[#3b2314] text-amber-100'
                          }`}
                        >
                          {level}/{effectiveCap}
                        </span>
                        {isRefinementTier && !isMaxed && (
                          <span className="absolute -bottom-1 -left-2 rounded-full border border-[#7c2d12] bg-[#fb923c] px-1 text-[8px] font-black text-white">
                            精炼
                          </span>
                        )}
                      </div>
                      <span className="mt-0.5 line-clamp-1 rounded border border-[#7c5130]/50 bg-[#fcf4e1]/92 px-1.5 py-0.2 text-[9.5px] font-black text-[#2b1507] shadow-sm">
                        {pickLocaleText(
                          locale,
                          node.nameZh.replace('招牌技：', ''),
                          node.name,
                        )}
                      </span>
                    </button>
                  );
                })}

                {/* Gamepad / Keyboard / Touch Navigation Hint */}
                <div className="pointer-events-none absolute right-2 bottom-2 rounded-lg border border-[#8c5a32] bg-[#fcf4e1]/90 px-2.5 py-1 text-[10px] font-bold text-[#5c361a] shadow-sm">
                  {isTouchDevice
                    ? locale === 'en'
                      ? '👆 Tap node to inspect · Tap Upgrade'
                      : '👆 点击节点查看详情 · 点击升级'
                    : `🎮 ${t(locale, 'skill_tree_gamepad_hint')}`}
                </div>
              </div>
              </div>
            </div>
            </div>

            {renderInspector(selectedNode)}
          </div>
        ) : (
          <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto bg-[#efe0bc] p-4 md:grid-cols-2">
            {BRANCH_ORDER.map((branch) => {
              const meta = BRANCH_META[branch];
              const nodes = visibleNodes.filter((n) => n.branch === branch);
              return (
                <section
                  key={branch}
                  className="flex flex-col gap-2 rounded-2xl border-[2.5px] border-[#4a2d19] bg-[#fcf4e1]/90 p-3"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[#d4b68c] pb-1.5">
                    <div>
                      <h3 className="text-xs font-black text-[#2b1507]">
                        {meta.title}
                      </h3>
                      <p className="text-[11px] text-[#6b4226]">{meta.subtitle}</p>
                    </div>
                    <span
                      className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${meta.badge}`}
                    >
                      {nodes.length} {locale === 'en' ? 'nodes' : '节点'}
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
});
