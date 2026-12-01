import {
  MAX_ACTIVE_QUESTS,
  SAVE_SCHEMA_VERSION,
  SAVE_STORAGE_KEY,
} from '@/config/constants';
import {
  QUEST_TEMPLATES,
  RECIPES,
  type AchievementId,
  type BiomeId,
  type ControlMode,
  type CurrencyType,
} from '@/data';

export interface ActiveQuestState {
  readonly questId: string;
  readonly templateId: string;
  readonly target: number;
  readonly progress: number;
  readonly refreshTier: number;
  readonly rewardRedGems: number;
}

export interface SaveSettings {
  controlMode: ControlMode;
  autoAttack: boolean;
  muted: boolean;
  bgmEnabled: boolean;
}

export interface SaveData {
  version: number;
  updatedAtIso: string;
  currencies: Record<CurrencyType, number>;
  inventory: Record<string, number>;
  cookedDishes: Record<string, number>;
  /** Spice bags found in dungeon chests/drops for 3x dish seasoning. */
  seasoningBags: number;
  /** Number of currently carried dishes already enhanced with 3x seasoning. */
  seasonedDishCount: number;
  unlockedBiomes: BiomeId[];
  clearedBiomes: BiomeId[];
  selectedBiomeId: BiomeId;
  unlockedRecipes: string[];
  selectedRecipeId: string;
  skillLevels: Record<string, number>;
  activeQuests: ActiveQuestState[];
  unlockedAchievements: AchievementId[];
  totalRunsCompleted: number;
  introSeen: boolean;
  endingSeen: boolean;
  settings: SaveSettings;
}

export interface StorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function createStarterQuests(): ActiveQuestState[] {
  return QUEST_TEMPLATES.slice(0, MAX_ACTIVE_QUESTS).map((tpl, idx) => ({
    questId: `${tpl.id}_0_${idx}`,
    templateId: tpl.id,
    target: tpl.baseTarget,
    progress: 0,
    refreshTier: 0,
    rewardRedGems: tpl.rewardRedGems,
  }));
}

export function createDefaultSaveData(): SaveData {
  const starterRecipes = RECIPES.filter((r) => r.unlockRule.type === 'starter').map(
    (r) => r.id,
  );
  const defaultRecipeId = starterRecipes[0] ?? 'mushroom_soup';

  return {
    version: SAVE_SCHEMA_VERSION,
    updatedAtIso: new Date().toISOString(),
    currencies: {
      gold: 0,
      greenGems: 0,
      redGems: 0,
    },
    inventory: {},
    cookedDishes: {},
    seasoningBags: 0,
    seasonedDishCount: 0,
    unlockedBiomes: ['fungal_foyer'],
    clearedBiomes: [],
    selectedBiomeId: 'fungal_foyer',
    unlockedRecipes: starterRecipes.length > 0 ? starterRecipes : [defaultRecipeId],
    selectedRecipeId: defaultRecipeId,
    skillLevels: {},
    activeQuests: createStarterQuests(),
    unlockedAchievements: [],
    totalRunsCompleted: 0,
    introSeen: false,
    endingSeen: false,
    settings: {
      controlMode: 'wasd_mouse',
      autoAttack: true,
      muted: false,
      bgmEnabled: true,
    },
  };
}

function resolveDefaultStorage(): StorageBackend | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Encapsulates localStorage persistence with schema version guards and one-click wipe.
 */
export class SaveManager {
  private readonly storageKey: string;
  private readonly storage: StorageBackend | null;

  constructor(
    storageKey: string = SAVE_STORAGE_KEY,
    storage: StorageBackend | null = resolveDefaultStorage(),
  ) {
    this.storageKey = storageKey;
    this.storage = storage;
  }

  load(): SaveData {
    if (!this.storage) {
      return createDefaultSaveData();
    }
    try {
      const raw = this.storage.getItem(this.storageKey);
      if (!raw) {
        return createDefaultSaveData();
      }
      const parsed: unknown = JSON.parse(raw);
      if (!this.isValidSaveData(parsed)) {
        return createDefaultSaveData();
      }
      const defaults = createDefaultSaveData();
      return {
        ...defaults,
        ...parsed,
        currencies: {
          ...defaults.currencies,
          ...parsed.currencies,
        },
        settings: {
          ...defaults.settings,
          ...parsed.settings,
        },
      };
    } catch {
      return createDefaultSaveData();
    }
  }

  save(data: SaveData): boolean {
    if (!this.storage) {
      return false;
    }
    try {
      const payload: SaveData = {
        ...data,
        version: SAVE_SCHEMA_VERSION,
        updatedAtIso: new Date().toISOString(),
      };
      this.storage.setItem(this.storageKey, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  clear(): SaveData {
    try {
      this.storage?.removeItem(this.storageKey);
    } catch {
      // Ignore storage access errors in restricted browser modes.
    }
    return createDefaultSaveData();
  }

  private isValidSaveData(value: unknown): value is SaveData {
    if (typeof value !== 'object' || value === null) {
      return false;
    }
    const candidate = value as Partial<SaveData>;
    return (
      candidate.version === SAVE_SCHEMA_VERSION &&
      typeof candidate.currencies === 'object' &&
      candidate.currencies !== null &&
      Array.isArray(candidate.unlockedBiomes) &&
      Array.isArray(candidate.unlockedRecipes)
    );
  }
}
