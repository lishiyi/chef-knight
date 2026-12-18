import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CORE_SPRITES,
  formatNumber,
  getCurrencySpriteUrl,
  getSkillNodeSpriteUrl,
  pickLocaleText,
  SKILL_NODES_BY_ID,
  SKILL_TREE_NODES,
  SKILL_TREE_TOTAL_MAX_LEVELS,
  type SkillBranch,
  type SkillNodeDef,
  t,
} from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';
import {
  arePrerequisitesMet,
  canAffordCost,
  computeSkillNodeCost,
  countTotalSkillLevels,
  getEffectiveMaxLevel,
  isSkillNodeVisible,
} from '@/game/systems';
import {
  ChecklistBoardIcon,
  CompassArrowIcon,
  GamepadIcon,
  HearthFlameIcon,
  PadlockIcon,
  stripLeadingEmojiPrefix,
} from '@/ui/components/HandDrawnIcons';
import { SkillCostPills, SkillDetailPanel } from './skillTree/SkillDetailPanel';
import { SkillNodeButton } from './skillTree/SkillNodeButton';
import {
  BRANCH_HUB_IDS,
  BRANCH_META,
  BRANCH_ORDER,
  buildSkillTreeEdges,
  CENTER_X,
  CENTER_Y,
  findNearestNodeInDirection,
  GRAPH_H,
  GRAPH_W,
  getMissingPrereqNames,
  nodeCoords,
} from './skillTree/skillTreeLayout';
import { useDialogA11y } from './useDialogA11y';
import { useGamepadNavigation } from './useGamepadNavigation';

interface SkillTreeModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly compactDefaultList?: boolean;
  readonly isTouchDevice?: boolean;
  readonly onPurchaseSkill: (nodeId: string) => void;
  readonly onClose: () => void;
}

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

/**
 * Cast-Iron Four-Way Stove Burner Radial Skill Tree (39 unified nodes across 4 branches,
 * strict 1/4/8/16 caps, zero chapter hard-locks) paired with a warm parchment Recipe-Card Inspector,
 * remembered Stove/List view mode, and full Keyboard + Gamepad spatial node navigation.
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
  const modalRef = useRef<HTMLDivElement>(null);
  const stoveScrollRef = useRef<HTMLDivElement | null>(null);
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);
  const lateTierUnlocked = snapshot.lateTierUnlocked;

  useDialogA11y({ open, containerRef: modalRef, onClose });
  const lateTierUnlockedRef = useRef(lateTierUnlocked);
  lateTierUnlockedRef.current = lateTierUnlocked;
  const endgameTierUnlocked = snapshot.endgameTierUnlocked;
  const endgameTierUnlockedRef = useRef(endgameTierUnlocked);
  endgameTierUnlockedRef.current = endgameTierUnlocked;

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
      isSkillNodeVisible(n, lateTierUnlockedRef.current, endgameTierUnlockedRef.current),
    );
    setSelectedId((prev) => findNearestNodeInDirection(prev, dx, dy, visible));
  }, []);

  const jumpToBranch = useCallback(
    (branch: SkillBranch) => {
      const targetId = BRANCH_HUB_IDS[branch];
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

  // Unified Gamepad spatial navigation with mount-latch safety (prevents A bleed on open)
  useGamepadNavigation({
    enabled: open,
    onDirection: (dx, dy) => {
      const len = Math.hypot(dx, dy) || 1;
      moveSelection(dx / len, dy / len);
    },
    onConfirm: () => onPurchaseSkill(selectedIdRef.current),
    onCancel: onClose,
  });

  const visibleNodes = useMemo(
    () =>
      SKILL_TREE_NODES.filter((node) =>
        isSkillNodeVisible(node, lateTierUnlocked, endgameTierUnlocked),
      ),
    [lateTierUnlocked, endgameTierUnlocked],
  );

  const edges = useMemo(
    () =>
      buildSkillTreeEdges(
        visibleNodes,
        snapshot.skillLevels,
        lateTierUnlocked,
        endgameTierUnlocked,
      ),
    [visibleNodes, snapshot.skillLevels, lateTierUnlocked, endgameTierUnlocked],
  );

  if (!open) {
    return null;
  }

  const locale = snapshot.locale;
  const { skillLevels, currencies, effectiveStats } = snapshot;
  const totalInvestedLevels = countTotalSkillLevels(skillLevels);

  const rawSelected = SKILL_NODES_BY_ID.get(selectedId);
  const selectedNode =
    rawSelected && isSkillNodeVisible(rawSelected, lateTierUnlocked, endgameTierUnlocked)
      ? rawSelected
      : (visibleNodes[0] ?? SKILL_TREE_NODES[0]!);

  const selectedLevel = skillLevels[selectedNode.id] ?? 0;
  const selectedEffectiveCap = getEffectiveMaxLevel(
    selectedNode,
    lateTierUnlocked,
    endgameTierUnlocked,
  );
  const selectedIsMaxed = selectedLevel >= selectedEffectiveCap;
  const selectedPrereqOk = arePrerequisitesMet(selectedNode, skillLevels);
  const selectedMissingPrereqText = getMissingPrereqNames(selectedNode, skillLevels).join('、');

  const renderListCard = (node: SkillNodeDef) => {
    const level = skillLevels[node.id] ?? 0;
    const effectiveCap = getEffectiveMaxLevel(node, lateTierUnlocked, endgameTierUnlocked);
    const isMaxed = level >= effectiveCap;
    const prereqOk = arePrerequisitesMet(node, skillLevels);
    const missingNames = getMissingPrereqNames(node, skillLevels);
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
          alt={pickLocaleText(locale, node.nameZh, node.name)}
          className="h-9 w-9 shrink-0 rounded-lg border-2 border-[#4a2d19] bg-[#f3e1bc] p-1 object-contain"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-black text-[#2b1507]">
              {pickLocaleText(locale, node.nameZh, node.name)}
            </span>
            <span className="rounded bg-[#5c361a] px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200">
              {level}/{effectiveCap}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-[#6b4226]">{node.descriptionZh}</p>
          {!isMaxed && (
            <div className="mt-1.5">
              <SkillCostPills node={node} level={level} currencies={currencies} />
            </div>
          )}
          {!prereqOk && missingNames.length > 0 && (
            <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-[#9f1239]">
              <PadlockIcon className="h-3 w-3 shrink-0" />
              <span>
                {stripLeadingEmojiPrefix(
                  t(locale, 'skill_tree_prereq_missing', {
                    names: missingNames.join(locale === 'en' ? ', ' : '、'),
                  }),
                )}
              </span>
            </div>
          )}
        </div>

        <div className="shrink-0">
          {isMaxed ? (
            <span className="inline-block rounded-lg border-2 border-[#b45309] bg-[#fef3c7] px-2.5 py-1 font-black text-[#92400e]">
              {t(locale, 'skill_tree_max')}
            </span>
          ) : !prereqOk ? (
            <span className="inline-flex items-center gap-1 rounded-lg border border-[#a87c4f] bg-[#e7d6b4] px-2 py-1 text-[10px] font-bold text-[#6b4226]">
              <PadlockIcon className="h-3 w-3 shrink-0" />
              <span>{t(locale, 'skill_tree_locked')}</span>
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
              {t(locale, 'skill_tree_upgrade')}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      ref={modalRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="skill-tree-modal-title"
      tabIndex={-1}
      data-testid="skill-tree-modal"
      className="ck-modal-backdrop-enter fixed inset-0 z-40 flex items-center justify-center bg-[#140b06]/80 p-2 backdrop-blur-sm sm:p-4"
    >
      <div className="ck-modal-panel-enter flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border-[3.5px] border-[#3b2314] bg-[#241914] shadow-2xl">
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
              <div className="flex items-center gap-2">
                <h2
                  id="skill-tree-modal-title"
                  className="truncate text-xs font-black text-amber-200 sm:text-base"
                >
                  <span className="lg:hidden">{t(locale, 'skill_tree_title_short')}</span>
                  <span className="hidden lg:inline">{t(locale, 'skill_tree_title_full')}</span>
                </h2>
                <span
                  data-testid="skill-tree-total-progress"
                  className="hidden shrink-0 rounded-md border border-[#5c361a] bg-[#3b2212] px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200/90 sm:inline-block"
                >
                  {totalInvestedLevels}/{SKILL_TREE_TOTAL_MAX_LEVELS}
                </span>
              </div>
            </div>
          </div>

          <div
            data-testid="skill-tree-header-actions"
            className="flex shrink-0 flex-nowrap items-center gap-1 font-mono text-[11px] sm:gap-2 sm:text-xs"
          >
            <div
              role="tablist"
              aria-label={t(locale, 'skill_tree_title_short')}
              className="flex shrink-0 overflow-hidden rounded-xl border-2 border-[#2b180c] bg-[#3b2212]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'stove'}
                data-testid="skill-view-stove"
                onClick={() => setViewMode('stove')}
                className={`inline-flex items-center gap-1 whitespace-nowrap px-2 py-1 font-sans text-[11px] font-black transition sm:px-2.5 ${
                  viewMode === 'stove'
                    ? 'bg-amber-400 text-[#2b1507]'
                    : 'text-amber-100 hover:bg-[#523018]'
                }`}
              >
                <HearthFlameIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{t(locale, 'skill_tree_stove_view')}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'list'}
                data-testid="skill-view-list"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1 whitespace-nowrap px-2 py-1 font-sans text-[11px] font-black transition sm:px-2.5 ${
                  viewMode === 'list'
                    ? 'bg-amber-400 text-[#2b1507]'
                    : 'text-amber-100 hover:bg-[#523018]'
                }`}
              >
                <ChecklistBoardIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{t(locale, 'skill_tree_list_view')}</span>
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
              aria-label={t(locale, 'skill_tree_close_aria')}
              title={t(locale, 'close_esc_title')}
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
                        aria-pressed={isActiveBranch}
                        data-testid={`skill-jump-${branch}`}
                        onClick={() => jumpToBranch(branch)}
                        className={`shrink-0 whitespace-nowrap rounded-lg border px-2 py-0.5 text-[11px] font-black transition ${
                          isActiveBranch
                            ? 'border-amber-300 bg-amber-400 text-[#2b1507]'
                            : 'border-[#5c361a] bg-[#3d2618] text-amber-100 hover:bg-[#52321e]'
                        }`}
                      >
                        {t(locale, meta.shortLabelKey)}
                      </button>
                    );
                  })}
                </div>

                <div className="flex shrink-0 overflow-hidden rounded-lg border border-[#5c361a] bg-[#3b2212] font-mono text-[11px] font-black text-amber-100">
                  <button
                    type="button"
                    onClick={() =>
                      setZoom((z) => Math.max(0.45, Math.round((z - 0.12) * 100) / 100))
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
                      setZoom((z) => Math.min(1.25, Math.round((z + 0.12) * 100) / 100))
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
                    title={t(locale, 'skill_tree_fit_all_title', { count: visibleNodes.length })}
                  >
                    {t(locale, 'skill_tree_fit_all_btn')}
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
                    const dist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
                    if (dist > 10) {
                      pinchStartRef.current = { dist, zoom: zoomRef.current };
                    }
                  }
                }}
                onTouchMove={(e) => {
                  if (e.touches.length === 2 && pinchStartRef.current) {
                    const t0 = e.touches[0]!;
                    const t1 = e.touches[1]!;
                    const dist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
                    const ratio = dist / pinchStartRef.current.dist;
                    const nextZoom = Math.max(
                      0.45,
                      Math.min(1.25, Math.round(pinchStartRef.current.zoom * ratio * 100) / 100),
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
                      className="pointer-events-none absolute top-1 left-1/2 z-20 inline-flex -translate-x-1/2 items-center gap-1 rounded-full border-2 border-[#7c5130] bg-[#f8eed6]/95 px-3 py-0.5 text-[10px] font-black text-[#881337] shadow-sm"
                    >
                      <CompassArrowIcon direction="north" className="h-3 w-3 shrink-0" />
                      <span>{stripLeadingEmojiPrefix(t(locale, 'skill_tree_branch_north'))}</span>
                    </span>
                    <span
                      data-testid="skill-branch-label-bottom"
                      className="pointer-events-none absolute bottom-1 left-1/2 z-20 inline-flex -translate-x-1/2 items-center gap-1 rounded-full border-2 border-[#7c5130] bg-[#f8eed6]/95 px-3 py-0.5 text-[10px] font-black text-[#78350f] shadow-sm"
                    >
                      <CompassArrowIcon direction="south" className="h-3 w-3 shrink-0" />
                      <span>{stripLeadingEmojiPrefix(t(locale, 'skill_tree_branch_south'))}</span>
                    </span>
                    <span
                      data-testid="skill-branch-label-left"
                      className="pointer-events-none absolute z-20 inline-flex -translate-y-1/2 items-center gap-1 rounded-full border-2 border-[#7c5130] bg-[#f8eed6]/95 px-2.5 py-0.5 text-[10px] font-black whitespace-nowrap text-[#14532d] shadow-sm"
                      style={{ left: 22, top: CENTER_Y - 118 }}
                    >
                      <CompassArrowIcon direction="west" className="h-3 w-3 shrink-0" />
                      <span>{stripLeadingEmojiPrefix(t(locale, 'skill_tree_branch_west'))}</span>
                    </span>
                    <span
                      data-testid="skill-branch-label-right"
                      className="pointer-events-none absolute z-20 inline-flex -translate-y-1/2 items-center gap-1 rounded-full border-2 border-[#7c5130] bg-[#f8eed6]/95 px-2.5 py-0.5 text-[10px] font-black whitespace-nowrap text-[#075985] shadow-sm"
                      style={{ right: 22, top: CENTER_Y - 118 }}
                    >
                      <CompassArrowIcon direction="east" className="h-3 w-3 shrink-0" />
                      <span>{stripLeadingEmojiPrefix(t(locale, 'skill_tree_branch_east'))}</span>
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
                            stroke={e.lit ? '#78350f' : e.available ? '#5c4028' : '#8c765a'}
                            strokeWidth={e.lit ? 6 : 4}
                            strokeOpacity={e.lit ? 0.5 : 0.35}
                            strokeLinecap="round"
                          />
                          <line
                            x1={e.x1}
                            y1={e.y1}
                            x2={e.x2}
                            y2={e.y2}
                            stroke={e.lit ? '#f59e0b' : e.available ? '#65a30d' : '#a3937a'}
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
                      const effectiveCap = getEffectiveMaxLevel(
                        node,
                        lateTierUnlocked,
                        endgameTierUnlocked,
                      );
                      const isMaxed = level >= effectiveCap;
                      const prereqOk = arePrerequisitesMet(node, skillLevels);
                      const cost = computeSkillNodeCost(node, level);
                      const canBuy = !isMaxed && prereqOk && canAffordCost(cost, currencies);
                      const isSelected = selectedNode.id === node.id;

                      return (
                        <SkillNodeButton
                          key={node.id}
                          node={node}
                          x={pos.x}
                          y={pos.y}
                          level={level}
                          effectiveCap={effectiveCap}
                          isMaxed={isMaxed}
                          prereqOk={prereqOk}
                          canBuy={canBuy}
                          isSelected={isSelected}
                          locale={locale}
                          onSelect={setSelectedId}
                          onPurchase={onPurchaseSkill}
                        />
                      );
                    })}

                    {/* Gamepad / Keyboard / Touch Navigation Hint */}
                    <div className="pointer-events-none absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-lg border border-[#8c5a32] bg-[#fcf4e1]/90 px-2.5 py-1 text-[10px] font-bold text-[#5c361a] shadow-sm">
                      {isTouchDevice ? (
                        <span>{stripLeadingEmojiPrefix(t(locale, 'skill_tree_tap_hint'))}</span>
                      ) : (
                        <>
                          <GamepadIcon className="h-3.5 w-3.5 shrink-0" />
                          <span>{t(locale, 'skill_tree_gamepad_hint')}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <SkillDetailPanel
              locale={locale}
              node={selectedNode}
              level={selectedLevel}
              effectiveCap={selectedEffectiveCap}
              isMaxed={selectedIsMaxed}
              prereqOk={selectedPrereqOk}
              missingPrereqText={selectedMissingPrereqText}
              currencies={currencies}
              effectiveStats={effectiveStats}
              criticReviewsCompleted={snapshot.gourmetCritic.reviewsCompleted}
              onPurchaseSkill={onPurchaseSkill}
            />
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
                      <h3 className="inline-flex items-center gap-1 text-xs font-black text-[#2b1507]">
                        <CompassArrowIcon direction={branch} className="h-3.5 w-3.5 shrink-0" />
                        <span>{stripLeadingEmojiPrefix(t(locale, meta.titleKey))}</span>
                      </h3>
                      <p className="text-[11px] text-[#6b4226]">{t(locale, meta.subtitleKey)}</p>
                    </div>
                    <span
                      className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${meta.badge}`}
                    >
                      {nodes.length} {t(locale, 'skill_tree_nodes_unit')}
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
