import { SKILL_NODES_BY_ID, type SkillBranch, type SkillNodeDef } from '@/data';
import { arePrerequisitesMet, isSkillNodeVisible } from '@/game/systems';

export interface BranchMeta {
  readonly title: string;
  readonly shortLabel: string;
  readonly subtitle: string;
  readonly badge: string;
  readonly strokeHex: string;
}

export const BRANCH_META: Record<SkillBranch, BranchMeta> = {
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
    title: '⬅️ 左方 · 调味台 (×2) 与美食帝国',
    shortLabel: '⬅️ 调味 · 帝国',
    subtitle: '解锁秘制调味台 (2×)、丰收掉率、星级与美食帝国高额溢价',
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

export const BRANCH_ORDER: readonly SkillBranch[] = ['top', 'left', 'right', 'bottom'];

export const BRANCH_HUB_IDS: Record<SkillBranch, string> = {
  top: 'top_sharp_spatula',
  right: 'right_extra_time',
  left: 'left_gourmet_pricing',
  bottom: 'bottom_high_heat',
};

export const GRAPH_W = 756;
export const GRAPH_H = 768;
export const CENTER_X = 378;
export const CENTER_Y = 384;
export const STEP_X = 94;
export const STEP_Y = 72;

export interface SkillTreeEdge {
  readonly key: string;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly lit: boolean;
  readonly available: boolean;
  readonly strokeHex: string;
}

export function nodeCoords(node: SkillNodeDef): { x: number; y: number } {
  return {
    x: CENTER_X + node.stovePos.x * STEP_X,
    y: CENTER_Y + node.stovePos.y * STEP_Y,
  };
}

/** Finds the closest visible Stove Skill Tree node in the requested directional cone (dx, dy). */
export function findNearestNodeInDirection(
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

export function getMissingPrereqNames(
  node: SkillNodeDef,
  skillLevels: Readonly<Record<string, number>>,
): string[] {
  return node.prerequisites
    .filter((pid) => (skillLevels[pid] ?? 0) <= 0)
    .map((pid) => SKILL_NODES_BY_ID.get(pid)?.nameZh ?? pid);
}

export function buildSkillTreeEdges(
  visibleNodes: readonly SkillNodeDef[],
  skillLevels: Readonly<Record<string, number>>,
  lateTierUnlocked: boolean,
  endgameTierUnlocked: boolean,
): SkillTreeEdge[] {
  const edges: SkillTreeEdge[] = [];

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
        if (!parent || !isSkillNodeVisible(parent, lateTierUnlocked, endgameTierUnlocked)) continue;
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

  return edges;
}
