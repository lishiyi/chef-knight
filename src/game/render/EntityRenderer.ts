import { type BiomeId, DEFAULT_WEAPON_ID, type WeaponId } from '@/data';
import type {
  DungeonChestEntity,
  DungeonCurioEntity,
  EmberCharcoalPickupEntity,
  EnemyEntity,
  LayerPortalEntity,
  LootDropEntity,
  RecipeScrollEntity,
  SeasoningBagPickupEntity,
  SlashArcEffect,
} from '@/game/core/DungeonEntities';
import type { InteractableZone, RectObstacle, RoomExitDoor } from '@/game/core/SceneLayout';
import type { PlayerSpatialState } from '@/game/systems/MovementSystem';
import { EnemyBossRenderer } from './entities/EnemyBossRenderer';
import { LootScrollRenderer } from './entities/LootScrollRenderer';
import { PlayerRenderer } from './entities/PlayerRenderer';
import type { CanvasRenderHelpers, SceneRenderPayload } from './RenderContext';

type DepthItem =
  | { readonly kind: 'obstacle'; readonly y: number; readonly obs: RectObstacle }
  | { readonly kind: 'chest'; readonly y: number; readonly chest: DungeonChestEntity }
  | { readonly kind: 'curio'; readonly y: number; readonly curio: DungeonCurioEntity }
  | { readonly kind: 'enemy'; readonly y: number; readonly enemy: EnemyEntity }
  | { readonly kind: 'player'; readonly y: number };

/**
 * World-entity render pass facade: delegates to focused sub-renderers for Chef Knight,
 * enemies & bosses, and world props/pickups while owning the shared Y-depth sort buffer.
 */
export class EntityRenderer {
  private readonly depthItems: DepthItem[] = [];
  private readonly playerRenderer: PlayerRenderer;
  private readonly enemyBossRenderer: EnemyBossRenderer;
  private readonly lootScrollRenderer: LootScrollRenderer;

  constructor(h: CanvasRenderHelpers) {
    this.playerRenderer = new PlayerRenderer(h);
    this.enemyBossRenderer = new EnemyBossRenderer(h);
    this.lootScrollRenderer = new LootScrollRenderer(h);
  }

  clearTransientState(): void {
    this.enemyBossRenderer.clearTransientState();
    this.depthItems.length = 0;
  }

  drawObstacles(
    ctx: CanvasRenderingContext2D,
    obstacles: readonly RectObstacle[],
    biomeId?: BiomeId,
    seasoningUnlocked: boolean = true,
  ): void {
    this.lootScrollRenderer.drawObstacles(ctx, obstacles, biomeId, seasoningUnlocked);
  }

  drawSingleObstacle(
    ctx: CanvasRenderingContext2D,
    obs: RectObstacle,
    biomeId?: BiomeId,
    seasoningUnlocked: boolean = true,
  ): void {
    this.lootScrollRenderer.drawSingleObstacle(ctx, obs, biomeId, seasoningUnlocked);
  }

  drawRoomExitDoors(
    ctx: CanvasRenderingContext2D,
    exits: readonly RoomExitDoor[],
    doorsLocked: boolean,
    sealedRoomIds: readonly string[],
    roomLockRemainingEnemies: number,
    elapsedSec: number,
  ): void {
    this.lootScrollRenderer.drawRoomExitDoors(
      ctx,
      exits,
      doorsLocked,
      sealedRoomIds,
      roomLockRemainingEnemies,
      elapsedSec,
    );
  }

  drawDescentPortal(
    ctx: CanvasRenderingContext2D,
    portal: LayerPortalEntity,
    elapsedSec: number,
  ): void {
    this.lootScrollRenderer.drawDescentPortal(ctx, portal, elapsedSec);
  }

  drawChests(
    ctx: CanvasRenderingContext2D,
    chests: readonly DungeonChestEntity[],
    elapsedSec: number,
  ): void {
    this.lootScrollRenderer.drawChests(ctx, chests, elapsedSec);
  }

  drawSingleChest(
    ctx: CanvasRenderingContext2D,
    chest: DungeonChestEntity,
    elapsedSec: number,
    pulse: number = 0.5 + 0.5 * Math.sin(elapsedSec * 6),
  ): void {
    this.lootScrollRenderer.drawSingleChest(ctx, chest, elapsedSec, pulse);
  }

  drawScrolls(
    ctx: CanvasRenderingContext2D,
    scrolls: readonly RecipeScrollEntity[],
    elapsedSec: number,
  ): void {
    this.lootScrollRenderer.drawScrolls(ctx, scrolls, elapsedSec);
  }

  /** Renders independent collectible purple Seasoning Bags scattered on the dungeon floor. */
  drawSeasoningBags(
    ctx: CanvasRenderingContext2D,
    bags: readonly SeasoningBagPickupEntity[],
    elapsedSec: number,
  ): void {
    this.lootScrollRenderer.drawSeasoningBags(ctx, bags, elapsedSec);
  }

  /** Renders collectible Ember Charcoal crystals scattered on the dungeon floor. */
  drawEmberCharcoalDrops(
    ctx: CanvasRenderingContext2D,
    drops: readonly EmberCharcoalPickupEntity[],
    elapsedSec: number,
  ): void {
    this.lootScrollRenderer.drawEmberCharcoalDrops(ctx, drops, elapsedSec);
  }

  drawInteractables(
    ctx: CanvasRenderingContext2D,
    zones: readonly InteractableZone[],
    nearby: InteractableZone | null,
    elapsedSec: number,
    isTouchDevice: boolean = false,
    interactPromptLabel?: string,
  ): void {
    this.lootScrollRenderer.drawInteractables(
      ctx,
      zones,
      nearby,
      elapsedSec,
      isTouchDevice,
      interactPromptLabel,
    );
  }

  drawLootDrops(
    ctx: CanvasRenderingContext2D,
    drops: readonly LootDropEntity[],
    elapsedSec: number,
  ): void {
    this.lootScrollRenderer.drawLootDrops(ctx, drops, elapsedSec);
  }

  drawEnemies(
    ctx: CanvasRenderingContext2D,
    enemies: readonly EnemyEntity[],
    elapsedSec: number,
  ): void {
    this.enemyBossRenderer.drawEnemies(ctx, enemies, elapsedSec);
  }

  drawSingleEnemy(ctx: CanvasRenderingContext2D, enemy: EnemyEntity, elapsedSec: number): void {
    this.enemyBossRenderer.drawSingleEnemy(ctx, enemy, elapsedSec);
  }

  drawPlayer(
    ctx: CanvasRenderingContext2D,
    player: Readonly<PlayerSpatialState>,
    highContrast: boolean,
    invulnerableSec: number,
    hitFlashSec: number,
    attackCooldownRatio: number,
    latestSlash: SlashArcEffect | null,
    elapsedSec: number,
    showWeapon: boolean = true,
    adrenalineRemainingSec: number = 0,
    cleaverTier: 0 | 1 | 2 | 3 = 0,
    shieldCharges: number = 0,
    feverRemainingSec: number = 0,
    equippedWeaponId: WeaponId = DEFAULT_WEAPON_ID,
    equippedWeaponRefined: boolean = false,
    damageInvulnerableSec: number = 0,
    rogueliteWeaponId?: import('@/data/roguelite').RogueliteWeaponId,
  ): void {
    this.playerRenderer.drawPlayer(
      ctx,
      player,
      highContrast,
      invulnerableSec,
      hitFlashSec,
      attackCooldownRatio,
      latestSlash,
      elapsedSec,
      showWeapon,
      adrenalineRemainingSec,
      cleaverTier,
      shieldCharges,
      feverRemainingSec,
      equippedWeaponId,
      equippedWeaponRefined,
      damageInvulnerableSec,
      rogueliteWeaponId,
    );
  }

  /**
   * 2.5D Painter's Algorithm Y-depth pass across dungeon pillars, chests, enemies, and Chef Knight
   * so entities naturally overlap back-to-front by their grounded foot Y coordinate.
   * Reuses class-level `depthItems` buffer and calls single-entity drawers with zero per-entity array allocations.
   */
  drawDungeonDepthSorted(ctx: CanvasRenderingContext2D, payload: SceneRenderPayload): void {
    const items = this.depthItems;
    items.length = 0;

    const obstacles = payload.layout.obstacles;
    for (let i = 0; i < obstacles.length; i += 1) {
      const obs = obstacles[i]!;
      items.push({ kind: 'obstacle', y: obs.y + obs.height, obs });
    }
    const chests = payload.chests;
    for (let i = 0; i < chests.length; i += 1) {
      const chest = chests[i]!;
      items.push({ kind: 'chest', y: chest.y + chest.radius * 0.75, chest });
    }
    if (payload.curios) {
      const curios = payload.curios;
      for (let i = 0; i < curios.length; i += 1) {
        const curio = curios[i]!;
        if (!curio.opened) {
          items.push({ kind: 'curio', y: curio.y + curio.radius * 0.75, curio });
        }
      }
    }
    const enemies = payload.enemies;
    for (let i = 0; i < enemies.length; i += 1) {
      const enemy = enemies[i]!;
      items.push({ kind: 'enemy', y: enemy.y + enemy.radius * 0.9, enemy });
    }
    items.push({
      kind: 'player',
      y: payload.player.y + payload.player.radius * 0.92,
    });

    items.sort((a, b) => a.y - b.y);

    const latestSlash = payload.slashEffects[payload.slashEffects.length - 1] ?? null;
    const chestPulse = 0.5 + 0.5 * Math.sin(payload.elapsedSec * 6);

    for (let i = 0; i < items.length; i += 1) {
      const item = items[i]!;
      if (item.kind === 'obstacle') {
        this.lootScrollRenderer.drawSingleObstacle(ctx, item.obs, payload.layout.biomeId, true);
      } else if (item.kind === 'chest') {
        this.lootScrollRenderer.drawSingleChest(ctx, item.chest, payload.elapsedSec, chestPulse);
      } else if (item.kind === 'curio') {
        this.lootScrollRenderer.drawCurio(ctx, item.curio, payload.elapsedSec);
      } else if (item.kind === 'enemy') {
        this.enemyBossRenderer.drawSingleEnemy(ctx, item.enemy, payload.elapsedSec);
      } else {
        this.playerRenderer.drawPlayer(
          ctx,
          payload.player,
          payload.highContrastOverlay,
          payload.playerInvulnerableSec,
          payload.playerHitFlashSec,
          payload.attackCooldownRatio,
          latestSlash,
          payload.elapsedSec,
          true,
          payload.adrenalineRemainingSec ?? 0,
          payload.cleaverTier ?? 0,
          payload.playerShieldCharges ?? 0,
          payload.feverRemainingSec ?? 0,
          payload.equippedWeaponId ?? DEFAULT_WEAPON_ID,
          Boolean(payload.equippedWeaponRefined),
          payload.playerDamageInvulnerableSec ?? 0,
          payload.rogueliteWeaponId,
        );
      }
    }
  }

  /** Renders one-slash smashable Random Dungeon Curios using bespoke hand-drawn 256×256 transparent WebP art. */
  drawCurio(ctx: CanvasRenderingContext2D, curio: DungeonCurioEntity, elapsedSec: number): void {
    this.lootScrollRenderer.drawCurio(ctx, curio, elapsedSec);
  }
}
