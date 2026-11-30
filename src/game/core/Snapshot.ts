import type { TimeScaleOption } from '@/config/constants';
import type { FeatureFlags } from '@/config/featureFlags';
import type {
  AchievementId,
  BiomeId,
  ControlMode,
  CurrencyType,
  DataValidationResult,
  SignatureSkillId,
} from '@/data';
import type { GameSceneState, RunEndReason } from './EventBus';
import type { ActiveQuestState } from './SaveManager';

export interface RunSummarySnapshot {
  readonly biomeId: BiomeId;
  readonly reachedLayer: 1 | 2 | 3 | 4;
  readonly reason: RunEndReason;
  readonly enemiesDefeated: number;
  readonly greenGemsCollected: number;
  readonly collectedIngredients: Readonly<Record<string, number>>;
  readonly unlockedRecipeIds: readonly string[];
}

export interface RunLiveSnapshot {
  readonly active: boolean;
  readonly biomeId: BiomeId;
  readonly layerIndex: 1 | 2 | 3 | 4;
  readonly timeRemainingSec: number;
  readonly durationSec: number;
  readonly playerHp: number;
  readonly playerMaxHp: number;
  readonly enemiesDefeated: number;
  readonly layerKillTarget: number;
  readonly greenGemsCollected: number;
  readonly collectedIngredients: Readonly<Record<string, number>>;
}

export interface CookingStationSnapshot {
  readonly activeRecipeId: string;
  readonly isCooking: boolean;
  readonly progressRatio: number;
  readonly goblinCookCount: number;
  readonly goblinServerCount: number;
  readonly queuedCustomers: number;
}

export interface EngineDiagnosticsSnapshot {
  readonly fps: number;
  readonly timeScale: TimeScaleOption;
  readonly paused: boolean;
  readonly entityCount: number;
  readonly runListenerCount: number;
  readonly runResetCount: number;
  readonly dataValidation: DataValidationResult;
}

/**
 * Immutable UI-facing state snapshot pushed from GameEngine to React UI/Debug layers.
 * Guarantees one-way read-only state flow (Engineering Iron Law #4).
 */
export interface ReadonlyGameSnapshot {
  readonly scene: GameSceneState;
  readonly currencies: Readonly<Record<CurrencyType, number>>;
  readonly inventory: Readonly<Record<string, number>>;
  readonly cookedDishes: Readonly<Record<string, number>>;
  readonly unlockedBiomes: readonly BiomeId[];
  readonly clearedBiomes: readonly BiomeId[];
  readonly unlockedRecipes: readonly string[];
  readonly unlockedSignatureSkills: readonly SignatureSkillId[];
  readonly skillLevels: Readonly<Record<string, number>>;
  readonly activeQuests: readonly ActiveQuestState[];
  readonly unlockedAchievements: readonly AchievementId[];
  readonly controlMode: ControlMode;
  readonly muted: boolean;
  readonly run: RunLiveSnapshot;
  readonly lastRunSummary: RunSummarySnapshot | null;
  readonly cooking: CookingStationSnapshot;
  readonly featureFlags: Readonly<FeatureFlags>;
  readonly diagnostics: EngineDiagnosticsSnapshot;
}
