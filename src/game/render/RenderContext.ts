import type { GraphicsQuality, WeaponId } from '@/data';
import type {
  ActiveTrapEntity,
  DungeonChestEntity,
  DungeonCurioEntity,
  EmberCharcoalPickupEntity,
  EnemyEntity,
  EnemyProjectileEntity,
  HammerSlamVisual,
  LayerPortalEntity,
  LightningBoltVisual,
  LootDropEntity,
  OrbitingSpatulaPos,
  RecipeScrollEntity,
  RollingPinProjectile,
  SeasoningBagPickupEntity,
  SlashArcEffect,
  ThrownHammerProjectile,
} from '@/game/core/DungeonEntities';
import type { GameSceneState } from '@/game/core/EventBus';
import type { InteractableZone, SceneLayout } from '@/game/core/SceneLayout';
import type { GourmetCriticSnapshot } from '@/game/core/Snapshot';
import type {
  DepartingGoblin,
  FlyingDishArc,
  FlyingIngredientArc,
  GoblinCustomer,
  GoblinWaiterActor,
} from '@/game/systems/CookingSystem';
import type { PlayerSpatialState } from '@/game/systems/MovementSystem';
import type { AssetManager, ReadyCanvasImage } from './AssetManager';

export function getImageNaturalSize(
  img: ReadyCanvasImage,
  fallbackW: number,
  fallbackH: number,
): { w: number; h: number } {
  if ('naturalWidth' in img) {
    return {
      w: img.naturalWidth || fallbackW,
      h: img.naturalHeight || fallbackH,
    };
  }
  return {
    w: img.width || fallbackW,
    h: img.height || fallbackH,
  };
}

export interface KitchenRenderState {
  readonly activeRecipeId: string;
  readonly featuredRecipeId?: string | null;
  readonly cookingRecipeId: string | null;
  readonly isCooking: boolean;
  readonly progressRatio: number;
  readonly canAffordActiveRecipe: boolean;
  readonly hasAlternativeCookableRecipe: boolean;
  readonly inventory: Readonly<Record<string, number>>;
  readonly totalCookedDishes: number;
  readonly potDishCount?: number;
  readonly potDishStack?: readonly string[];
  readonly carriedDishCount?: number;
  readonly seasoningUnlocked: boolean;
  readonly seasoningBags: number;
  readonly seasonedDishCount: number;
  readonly seasoningMult?: number;
  readonly carriedDishId: string | null;
  readonly carriedDishIcon: string | null;
  readonly carriedDishStack: readonly string[];
  readonly goblinCookCount: number;
  readonly goblinServerCount: number;
  readonly claimableQuestCount: number;
  readonly collectedTrophyIds?: readonly string[];
  readonly gourmetCritic?: GourmetCriticSnapshot;
  readonly customers: readonly GoblinCustomer[];
  readonly departingCustomers: readonly DepartingGoblin[];
  readonly flyingDishes?: readonly FlyingDishArc[];
  readonly flyingIngredients?: readonly FlyingIngredientArc[];
  readonly waiters?: readonly GoblinWaiterActor[];
  readonly harvestRushActive?: boolean;
  /** Decaying 0..1 flare-up surge right after Harvest Rush ignites. */
  readonly harvestRushSurge?: number;
  readonly rushUnlocked?: boolean;
  readonly emberCharcoal?: number;
}

export interface SceneRenderPayload {
  readonly scene: GameSceneState;
  readonly layout: SceneLayout;
  readonly player: Readonly<PlayerSpatialState>;
  readonly attackArcDeg: number;
  readonly attackRange: number;
  readonly weaponHitGeometry?: import('@/game/systems/combatFormulas').WeaponHitGeometry;
  readonly playerHpRatio: number;
  readonly timeRemainingSec: number;
  readonly playerInvulnerableSec: number;
  /** Remaining post-damage i-frames (distinct from soft layer/room transition protection). */
  readonly playerDamageInvulnerableSec?: number;
  readonly playerHitFlashSec: number;
  readonly playerShieldCharges?: number;
  readonly adrenalineRemainingSec?: number;
  readonly feverRemainingSec?: number;
  readonly attackCooldownRatio: number;
  readonly cleaverTier?: 0 | 1 | 2 | 3;
  readonly equippedWeaponId?: WeaponId;
  readonly equippedWeaponRefined?: boolean;
  /** Active locked weapon ID in Roguelite mode (supports roguelite-exclusive ranged weapons). */
  readonly rogueliteWeaponId?: import('@/data/roguelite').RogueliteWeaponId;
  readonly enemies: readonly EnemyEntity[];
  readonly enemyProjectiles: readonly EnemyProjectileEntity[];
  readonly traps: readonly ActiveTrapEntity[];
  readonly lootDrops: readonly LootDropEntity[];
  readonly chests: readonly DungeonChestEntity[];
  readonly curios?: readonly DungeonCurioEntity[];
  readonly scrolls: readonly RecipeScrollEntity[];
  readonly seasoningBags?: readonly SeasoningBagPickupEntity[];
  readonly emberCharcoalDrops?: readonly EmberCharcoalPickupEntity[];
  readonly descentPortal: LayerPortalEntity | null;
  readonly doorsLocked?: boolean;
  readonly sealedRoomIds?: readonly string[];
  readonly roomLockRemainingEnemies?: number;
  readonly slashEffects: readonly SlashArcEffect[];
  readonly rollingPins: readonly RollingPinProjectile[];
  readonly lightningBolts: readonly LightningBoltVisual[];
  readonly thrownHammers?: readonly ThrownHammerProjectile[];
  readonly hammerSlams: readonly HammerSlamVisual[];
  readonly orbitingSpatulas: readonly OrbitingSpatulaPos[];
  readonly kitchenState: KitchenRenderState;
  readonly nearbyInteractable: InteractableZone | null;
  readonly walkTarget?: { readonly x: number; readonly y: number } | null;
  readonly showCursorReticle?: boolean;
  readonly isTouchDevice?: boolean;
  readonly interactPromptLabel?: string;
  readonly highContrastOverlay: boolean;
  readonly hitFlashEnabled?: boolean;
  readonly reducedPlayerVfx?: boolean;
  readonly compactDamageNumbers?: boolean;
  readonly rogueliteHighContrastBullets?: boolean;
  readonly rogueliteSummons?: readonly import('@/game/roguelite/RogueliteAutoModuleSystem').RogueliteGoblinSummonEntity[];
  readonly rogueliteProjectiles?: readonly import('@/game/roguelite/RogueliteAutoModuleSystem').RogueliteFriendlyProjectile[];
  readonly rogueliteBossRewardChest?:
    | import('@/game/roguelite/RogueliteSessionController').RogueliteBossRewardChest
    | null;
  readonly elapsedSec: number;
}

/** Shared canvas primitives & viewport helpers passed into extracted render passes. */
export interface CanvasRenderHelpers {
  readonly assets: AssetManager;
  readonly getGraphicsQuality: () => GraphicsQuality;
  readonly isInView: (x: number, y: number, pad: number) => boolean;
  readonly getGlowSprite: (rgb: string) => HTMLCanvasElement | null;
  readonly drawGlowAt: (
    ctx: CanvasRenderingContext2D,
    rgb: string,
    x: number,
    y: number,
    radius: number,
    alpha: number,
  ) => void;
  readonly drawSoftContactShadow: (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    rx: number,
    ry: number,
    alpha?: number,
  ) => void;
  readonly fillRoundedRect: (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
  ) => void;
  readonly strokeRoundedRect: (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
  ) => void;
}
