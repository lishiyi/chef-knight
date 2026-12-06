/**
 * Global Feature Flags (Engineering Iron Law #5).
 *
 * All non-original Phase 4 experimental features MUST remain `false` by default
 * until after `v1.0-clone-baseline` is tagged, ensuring instant A/B toggle back
 * to the 1:1 original gameplay baseline.
 */

export interface FeatureFlags {
  /** Phase 4 L2: High-contrast player & aim-cone overlay for dense late-game waves. */
  highContrastOverlay: boolean;
  /** Phase 4 L2: Ingredient freshness decay & fermentation mechanics. */
  ingredientFreshness: boolean;
  /** Phase 4 L2: Interactive dungeon campfire cooking stations. */
  dungeonCampfireCooking: boolean;
  /** Phase 4 L2: Roguelite kitchen utensil relics. */
  rogueliteUtensilRelics: boolean;
  /** Phase 4 L3: Post-clear Prestige reset loop. */
  prestigeMode: boolean;
  /** Phase 4 L3: Endless Master Chef challenge mode. */
  endlessChefMode: boolean;
}

export type FeatureFlagKey = keyof FeatureFlags;

export interface FeatureFlagMeta {
  readonly key: FeatureFlagKey;
  readonly labelZh: string;
  readonly phase: 'Phase 4 · L2' | 'Phase 4 · L3';
  readonly descriptionZh: string;
}

export const DEFAULT_FEATURE_FLAGS: Readonly<FeatureFlags> = Object.freeze({
  highContrastOverlay: false,
  ingredientFreshness: false,
  dungeonCampfireCooking: false,
  rogueliteUtensilRelics: false,
  prestigeMode: false,
  endlessChefMode: false,
});

export const FEATURE_FLAG_META: readonly FeatureFlagMeta[] = [
  {
    key: 'highContrastOverlay',
    labelZh: '高对比度主角/指针增强',
    phase: 'Phase 4 · L2',
    descriptionZh: '后期高波次怪群铺屏时强化主角轮廓与扇形瞄准边线。',
  },
  {
    key: 'ingredientFreshness',
    labelZh: '食材新鲜度与发酵',
    phase: 'Phase 4 · L2',
    descriptionZh: '为食材增加保鲜度与发酵词条，影响料理售价与风味。',
  },
  {
    key: 'dungeonCampfireCooking',
    labelZh: '地牢火堆互动烹煮',
    phase: 'Phase 4 · L2',
    descriptionZh: '允许在地牢探险途中利用场景火堆临时烹饪补给料理。',
  },
  {
    key: 'rogueliteUtensilRelics',
    labelZh: '肉鸽厨具遗物',
    phase: 'Phase 4 · L2',
    descriptionZh: '单局内拾取随机厨具遗物获得构筑协同。',
  },
  {
    key: 'prestigeMode',
    labelZh: '转生（Prestige）循环',
    phase: 'Phase 4 · L3',
    descriptionZh: '通关全部 8 大生态区后开放转生周目与永久加成。',
  },
  {
    key: 'endlessChefMode',
    labelZh: '无尽厨神模式',
    phase: 'Phase 4 · L3',
    descriptionZh: '复用引擎开启无限层数递增挑战入口。',
  },
];

type FlagListener = (flags: Readonly<FeatureFlags>) => void;

let currentFlags: FeatureFlags = { ...DEFAULT_FEATURE_FLAGS };
const listeners = new Set<FlagListener>();

export function getFeatureFlags(): Readonly<FeatureFlags> {
  return { ...currentFlags };
}

export function isFeatureEnabled(key: FeatureFlagKey): boolean {
  return currentFlags[key];
}

export function setFeatureFlag(key: FeatureFlagKey, enabled: boolean): void {
  if (currentFlags[key] === enabled) {
    return;
  }
  currentFlags = { ...currentFlags, [key]: enabled };
  const snapshot = getFeatureFlags();
  listeners.forEach((listener) => listener(snapshot));
}

export function resetFeatureFlags(): void {
  currentFlags = { ...DEFAULT_FEATURE_FLAGS };
  const snapshot = getFeatureFlags();
  listeners.forEach((listener) => listener(snapshot));
}

export function subscribeFeatureFlags(listener: FlagListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
