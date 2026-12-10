import type { TimeScaleOption } from '@/config/constants';
import { getFeatureFlags } from '@/config/featureFlags';
import {
  type AggregatedBlessingModifiers,
  BIOME_BOSS_BY_BIOME,
  BIOMES,
  BIOMES_BY_ID,
  computeGourmetCriticReward,
  computeTrophyBonuses,
  computeWeaponMasteryBonuses,
  type DataValidationResult,
  ENEMIES_BY_ID,
  getCharcoalRushDurationSec,
  getDailyFeaturedWeaponId,
  getHighestUnlockedBiomeOrder,
  getWeaponActiveMasteryBonus,
  hasIngredientsForRecipe,
  INGREDIENTS_BY_ID,
  isKitchenRushUnlocked,
  RECIPES_BY_ID,
  resolveDungeonDifficulty,
  type TrophyBonusTotals,
  type WeaponId,
  type WeaponMasteryBonusTotals,
} from '@/data';
import type { CanvasRenderer } from '@/game/render';
import {
  type CombatSystem,
  type ComputedStats,
  type CookingSystem,
  countAffordableSkills,
  type MovementSystem,
  PLAYER_DAMAGE_VIGNETTE_SEC,
  type ProgressionSystem,
} from '@/game/systems';
import type { EnemyEntity } from './DungeonEntities';
import type { DungeonRoomRuntime, RunRuntimeState } from './EngineTypes';
import type { EventBus, GameSceneState } from './EventBus';
import type { InputManager } from './InputManager';
import type { SaveData, SavePersistenceStatus } from './SaveManager';
import { type DungeonRoomKind, ROOM_KIND_META, type SceneLayout } from './SceneLayout';
import type {
  AchievementToastSnapshot,
  ActiveBossSnapshot,
  ActiveModalKind,
  DungeonRoomMapSnapshot,
  GourmetCriticOrderItemSnapshot,
  GourmetCriticSnapshot,
  MinimapRoomSnapshot,
  ReadonlyGameSnapshot,
  ReunionFeastIngredientStatus,
  ReunionFeastSnapshot,
  RunSummarySnapshot,
  SynergyToastSnapshot,
  TrophyToastSnapshot,
  UiNoticeSnapshot,
} from './Snapshot';

export interface SnapshotBuildContext {
  readonly scene: GameSceneState;
  readonly activeModal: ActiveModalKind;
  readonly saveData: SaveData;
  readonly saveStatus: SavePersistenceStatus;
  readonly effectiveStats: ComputedStats;
  readonly cachedBlessingMods: AggregatedBlessingModifiers;
  readonly runState: RunRuntimeState;
  readonly activeLayout: SceneLayout;
  readonly layerRooms: ReadonlyMap<string, DungeonRoomRuntime>;
  readonly currentRoomId: string;
  readonly areRoomDoorsLocked: boolean;
  readonly layerKillTarget: number;
  readonly layerDamageMult: number;
  readonly lastRunSummary: RunSummarySnapshot | null;
  readonly movementSystem: MovementSystem;
  readonly combatSystem: CombatSystem;
  readonly cookingSystem: CookingSystem;
  readonly progressionSystem: ProgressionSystem;
  readonly renderer: CanvasRenderer;
  readonly input: InputManager;
  readonly eventBus: EventBus;
  readonly uiNotice: UiNoticeSnapshot | null;
  readonly achievementToast: AchievementToastSnapshot | null;
  readonly trophyToast: TrophyToastSnapshot | null;
  readonly synergyToast: SynergyToastSnapshot | null;
  readonly trophyFlashTimerSec: number;
  readonly playerHurtSeq: number;
  readonly playerDamageVignetteTimerSec: number;
  readonly activeWeaponUnlockId: WeaponId | null;
  readonly criticCelebrateTimerSec: number;
  readonly harvestRushRemainingSec: number;
  readonly rushDisplayMaxSec: number;
  readonly rushStokeNonce: number;
  readonly pressureLidActive: boolean;
  readonly layerBanner: UiNoticeSnapshot | null;
  readonly featuredRecipeId: string | null;
  readonly cachedCanAffordActive: boolean;
  readonly cachedHasAlternativeCookable: boolean;
  readonly cachedTotalCookedDishes: number;
  readonly cachedAffordableSkillCount?: number;
  readonly cachedTrophyBonuses?: TrophyBonusTotals;
  readonly cachedWeaponMasteryBonuses?: WeaponMasteryBonusTotals;
  readonly cachedReunionFeast?: ReunionFeastSnapshot;
  readonly cachedGourmetCritic?: GourmetCriticSnapshot;
  readonly lateTierUnlocked: boolean;
  readonly endgameTierUnlocked: boolean;
  readonly moveSpeedMult: number;
  readonly fps: number;
  readonly timeScale: TimeScaleOption;
  readonly paused: boolean;
  readonly autoPausedByTab: boolean;
  readonly godMode: boolean;
  readonly oneHitKill: boolean;
  readonly timerFrozen: boolean;
  readonly damageDebugMult: number;
  readonly dropRateDebugMult: number;
  readonly runResetCount: number;
  readonly dataValidation: DataValidationResult;
}

export function buildReunionFeastSnapshot(saveData: SaveData): ReunionFeastSnapshot {
  const unlocked = BIOMES.every((b) => saveData.clearedBiomes.includes(b.id));
  const requirements: ReunionFeastIngredientStatus[] = [];
  for (const biome of BIOMES) {
    const boss = BIOME_BOSS_BY_BIOME.get(biome.id);
    const lootEnemy = boss ? ENEMIES_BY_ID.get(boss.lootEnemyId) : undefined;
    const ingredientId = lootEnemy?.guaranteedDrop.ingredientId;
    const ingredient = ingredientId ? INGREDIENTS_BY_ID.get(ingredientId) : undefined;
    if (!ingredientId || !ingredient) continue;
    requirements.push({
      biomeId: biome.id,
      biomeNameZh: biome.nameZh,
      ingredientId,
      ingredientNameZh: ingredient.nameZh,
      owned: Math.max(0, Math.floor(saveData.inventory[ingredientId] ?? 0)),
      required: 1,
    });
  }
  const readyCount = requirements.filter((r) => r.owned >= r.required).length;
  const totalCount = requirements.length;
  const canHost = unlocked && totalCount > 0 && readyCount === totalCount;
  return {
    unlocked,
    canHost,
    alreadyHosted: saveData.endingSeen,
    readyCount,
    totalCount,
    requirements,
  };
}

export function buildGourmetCriticSnapshot(
  saveData: SaveData,
  dishPriceMult: number,
  criticCelebrateTimerSec: number,
): GourmetCriticSnapshot {
  const critic = saveData.gourmetCritic;
  const day = Math.max(1, saveData.businessDay);
  const active = Boolean(critic?.active && critic.items.length > 0);
  const celebrating = !active && criticCelebrateTimerSec > 0;
  const items: GourmetCriticOrderItemSnapshot[] = (critic?.items ?? []).map((item) => {
    const recipe = RECIPES_BY_ID.get(item.recipeId);
    const biome = BIOMES_BY_ID.get(item.sourceBiomeId);
    const canCookNow = recipe ? hasIngredientsForRecipe(recipe, saveData.inventory) : false;
    return {
      recipeId: item.recipeId,
      nameZh: recipe?.nameZh ?? item.recipeId,
      sourceBiomeId: item.sourceBiomeId,
      sourceBiomeNameZh: biome?.nameZh ?? item.sourceBiomeId,
      requiredCount: item.requiredCount,
      deliveredCount: item.deliveredCount,
      canCookNow,
      completed: item.deliveredCount >= item.requiredCount,
    };
  });

  const highestOrder = getHighestUnlockedBiomeOrder(saveData.unlockedBiomes);
  const rewardPreview =
    active && critic
      ? computeGourmetCriticReward({
          items: critic.items,
          dishPriceMult,
          recipeCookCounts: saveData.recipeCookCounts,
          highestBiomeOrder: highestOrder,
        })
      : null;

  return {
    active,
    celebrating,
    visitSeq: critic?.visitSeq ?? 0,
    daysRemaining: active && critic ? Math.max(1, critic.expiresAfterDay - day + 1) : 0,
    items,
    rewardPreview,
    reputationDishesRemaining: saveData.criticReputationDishesRemaining,
    reviewsCompleted: saveData.criticReviewsCompleted,
  };
}

export function buildActiveBossSnapshot(
  enemies: readonly EnemyEntity[],
): ActiveBossSnapshot | null {
  const boss = enemies.find((e) => e.isBoss);
  if (!boss) return null;
  return {
    nameZh: boss.bossNameZh ?? '生态头领',
    hp: Math.max(0, Math.ceil(boss.hp)),
    maxHp: boss.maxHp,
    telegraphing: boss.bossSkillPhase === 'telegraph',
    enraged: Boolean(boss.bossEnraged),
  };
}

export function buildDungeonRoomMapSnapshot(options: {
  readonly layerRooms: ReadonlyMap<string, DungeonRoomRuntime>;
  readonly currentRoomId: string;
  readonly combatSystem: CombatSystem;
  readonly runState: RunRuntimeState;
  readonly layerKillTarget: number;
  readonly doorsLocked: boolean;
}): DungeonRoomMapSnapshot {
  const { layerRooms, currentRoomId, combatSystem, runState, layerKillTarget, doorsLocked } =
    options;
  const activeRoom = layerRooms.get(currentRoomId);
  const activeKind: DungeonRoomKind = activeRoom?.kind ?? 'hub';
  const rooms: MinimapRoomSnapshot[] = [];
  for (const room of layerRooms.values()) {
    const isCurrent = room.id === currentRoomId;
    const enemiesLeft = isCurrent ? combatSystem.enemies.length : room.enemies.length;
    const chestsLeft = isCurrent
      ? combatSystem.chests.filter((c) => !c.opened).length
      : room.chests.filter((c) => !c.opened).length;
    const curiosLeft = isCurrent
      ? combatSystem.curios.filter((c) => !c.opened).length
      : room.curios.filter((c) => !c.opened).length;
    const hasPortalOrBoss =
      room.kind === 'hub' &&
      (isCurrent
        ? combatSystem.descentPortal !== null || runState.bossSpawned || runState.bigChestSpawned
        : room.descentPortal !== null ||
          (runState.layerIndex === 4 && runState.layerKills >= layerKillTarget));
    rooms.push({
      id: room.id,
      gx: room.gx,
      gy: room.gy,
      kind: room.kind,
      visited: room.visited,
      current: isCurrent,
      cleared:
        room.sealed ||
        (room.visited &&
          room.kind !== 'hub' &&
          enemiesLeft === 0 &&
          chestsLeft === 0 &&
          curiosLeft === 0),
      sealed: room.sealed,
      hasPortalOrBoss,
    });
  }
  return {
    currentRoomId,
    currentRoomKind: activeKind,
    currentRoomNameZh: ROOM_KIND_META[activeKind].nameZh,
    roomsExplored: runState.roomsExplored,
    doorsLocked,
    rooms,
  };
}

export function computeOnboardingHint(options: {
  readonly saveData: SaveData;
  readonly scene: GameSceneState;
  readonly isTouchDevice: boolean;
  readonly cachedTotalCookedDishes: number;
}): string | null {
  const { saveData, scene, isTouchDevice, cachedTotalCookedDishes } = options;
  const anySkillPurchased = Object.values(saveData.skillLevels).some((lvl) => lvl > 0);
  if (anySkillPurchased || saveData.clearedBiomes.length > 0) {
    return null;
  }

  if (scene === 'dungeon') {
    return isTouchDevice
      ? '🧭 新手引导 2/4：前期小怪很温和！拖动左侧摇杆聚怪自动挥砍，击杀达标即可开启传送门（1~4 层共享倒计时）'
      : '🧭 新手引导 2/4：前期小怪很温和！用 WASD 走位聚怪横扫，击杀达标即可开启传送门（1~4 层共享倒计时）';
  }
  if (scene !== 'kitchen') {
    return null;
  }

  if (saveData.currencies.gold >= 15) {
    return '🧭 新手引导 4/4：赚够启动资金啦！点击右侧【技能树工作台】或顶部按钮展开羊皮卷购买首个升级';
  }
  const hasIngredients = Object.values(saveData.inventory).some((q) => q > 0);
  const hasDishes = cachedTotalCookedDishes > 0;
  if (hasIngredients || hasDishes) {
    return '🧭 新手引导 3/4：靠近中央【烹饪大锅】煮出料理，再端到左侧【哥布林售卖餐车】赚取金币';
  }
  return isTouchDevice
    ? '🧭 新手引导 1/4：直接点击右侧【地牢石门】进入「菌菇前厅」狩猎首批食材'
    : '🧭 新手引导 1/4：走向右侧【地牢石门】按 E 或点击进入「菌菇前厅」狩猎首批食材';
}

/** Pure builder assembling the immutable ReadonlyGameSnapshot consumed by React UI. */
export function buildGameSnapshot(ctx: SnapshotBuildContext): ReadonlyGameSnapshot {
  const {
    scene,
    activeModal,
    saveData,
    effectiveStats,
    cachedBlessingMods,
    runState,
    activeLayout,
    layerRooms,
    currentRoomId,
    areRoomDoorsLocked,
    layerKillTarget,
    layerDamageMult,
    lastRunSummary,
    movementSystem,
    combatSystem,
    cookingSystem,
    progressionSystem,
    renderer,
    input,
    eventBus,
    uiNotice,
    achievementToast,
    trophyToast,
    synergyToast,
    trophyFlashTimerSec,
    playerHurtSeq,
    playerDamageVignetteTimerSec,
    activeWeaponUnlockId,
    criticCelebrateTimerSec,
    layerBanner,
    featuredRecipeId,
    cachedCanAffordActive,
    cachedHasAlternativeCookable,
    cachedTotalCookedDishes,
    lateTierUnlocked,
    endgameTierUnlocked,
    moveSpeedMult,
    fps,
    timeScale,
    paused,
    autoPausedByTab,
    godMode,
    oneHitKill,
    timerFrozen,
    damageDebugMult,
    dropRateDebugMult,
    runResetCount,
    dataValidation,
  } = ctx;

  const player = movementSystem.getPlayerState();
  const nearby = movementSystem.getNearbyInteractable();
  const hp = combatSystem.playerHealth;
  const combat = combatSystem.playerCombat;
  const activeCook = cookingSystem.getActiveCook();

  const aimDeg = Math.round(((player.aimAngleRad * 180) / Math.PI + 360) % 360);
  const cooldownRatio =
    combat.attackCooldownSec > 0
      ? Math.max(0, Math.min(1, combat.cooldownRemainingSec / combat.attackCooldownSec))
      : 0;

  const totalPotDishes = Object.values(saveData.cookedDishes).reduce(
    (sum, q) => sum + (q > 0 ? q : 0),
    0,
  );
  const totalCarriedDishes = Object.values(saveData.carriedDishes ?? {}).reduce(
    (sum, q) => sum + (q > 0 ? q : 0),
    0,
  );
  const mergedCookedDishes: Record<string, number> = { ...saveData.cookedDishes };
  for (const [rid, qty] of Object.entries(saveData.carriedDishes ?? {})) {
    if (qty > 0) {
      mergedCookedDishes[rid] = (mergedCookedDishes[rid] ?? 0) + qty;
    }
  }
  const clampedSeasoned = Math.min(totalCarriedDishes, Math.max(0, saveData.seasonedDishCount));

  const hasExistingSaveProgress =
    saveData.totalRunsCompleted > 0 ||
    saveData.currencies.gold > 0 ||
    saveData.currencies.greenGems > 0 ||
    saveData.currencies.redGems > 0 ||
    Object.values(saveData.inventory).some((q) => q > 0) ||
    cachedTotalCookedDishes > 0 ||
    Object.values(saveData.skillLevels).some((lvl) => lvl > 0);

  const damageVignetteRatio =
    scene === 'dungeon' && saveData.settings.hitFlashEnabled && PLAYER_DAMAGE_VIGNETTE_SEC > 0
      ? Math.max(0, Math.min(1, playerDamageVignetteTimerSec / PLAYER_DAMAGE_VIGNETTE_SEC))
      : 0;

  return {
    scene,
    activeModal,
    selectedBiomeId: saveData.selectedBiomeId,
    introSeen: saveData.introSeen,
    endingSeen: saveData.endingSeen,
    reunionFeast: ctx.cachedReunionFeast ?? buildReunionFeastSnapshot(saveData),
    gourmetCritic:
      ctx.cachedGourmetCritic ??
      buildGourmetCriticSnapshot(saveData, effectiveStats.dishPriceMult, criticCelebrateTimerSec),
    effectiveStats,
    player: {
      x: Math.round(player.x * 10) / 10,
      y: Math.round(player.y * 10) / 10,
      vx: Math.round(player.vx),
      vy: Math.round(player.vy),
      radius: player.radius,
      hp: Math.ceil(hp.current),
      maxHp: hp.max,
      attackCooldownRatio: cooldownRatio,
      aimAngleRad: player.aimAngleRad,
      aimAngleDeg: aimDeg,
      isMoving: player.isMoving,
      moveSpeedMult,
      hurtSeq: playerHurtSeq,
      damageVignetteRatio,
    },
    camera: {
      x: Math.round(renderer.camera.x),
      y: Math.round(renderer.camera.y),
    },
    arena: {
      width: activeLayout.width,
      height: activeLayout.height,
      wallThickness: activeLayout.wallThickness,
      titleZh: activeLayout.titleZh,
    },
    nearbyInteractable: nearby
      ? (() => {
          if (nearby.kind === 'cauldron') {
            const rushUnlocked = isKitchenRushUnlocked(saveData.skillLevels);
            if (rushUnlocked) {
              const fmtCharcoalSec = Number(
                getCharcoalRushDurationSec(effectiveStats.harvestRushLevel).toFixed(2),
              );
              const isRushActive = ctx.harvestRushRemainingSec > 0;
              const hasCharcoal = saveData.emberCharcoal > 0;
              const labelZh = isRushActive ? '添炭' : '开启旺火';
              const promptZh = !hasCharcoal
                ? '炽焰炭晶不足：前往地牢击败精英或开启炭晶宝箱获取炭晶，即可开启旺火'
                : isRushActive
                  ? `旺火燃烧中！按 E 或点击大锅添炭续时（+${fmtCharcoalSec}s，无冷却）`
                  : `按 E 或点击大锅消耗 1 块炽焰炭晶开启旺火（+${fmtCharcoalSec}s，烹煮速度 ×2）`;
              return {
                id: nearby.id,
                kind: nearby.kind,
                labelZh,
                promptZh,
                icon: '🔥',
              };
            }
          }
          return {
            id: nearby.id,
            kind: nearby.kind,
            labelZh: nearby.labelZh,
            promptZh: nearby.promptZh,
            icon: nearby.icon,
          };
        })()
      : null,
    uiNotice: uiNotice ? { ...uiNotice } : null,
    achievementToast: achievementToast ? { ...achievementToast } : null,
    trophyToast: trophyToast ? { ...trophyToast } : null,
    synergyToast: synergyToast ? { ...synergyToast } : null,
    trophyFlashRatio: Math.max(0, Math.min(1, trophyFlashTimerSec / 0.9)),
    layerBanner: layerBanner ? { ...layerBanner } : null,
    onboardingHint: computeOnboardingHint({
      saveData,
      scene,
      isTouchDevice: input.isTouchDevice(),
      cachedTotalCookedDishes,
    }),
    currencies: { ...saveData.currencies },
    inventory: { ...saveData.inventory },
    cookedDishes: mergedCookedDishes,
    unlockedBiomes: [...saveData.unlockedBiomes],
    clearedBiomes: [...saveData.clearedBiomes],
    preferredDifficulty: resolveDungeonDifficulty(saveData.preferredDifficulty),
    spicyClearedBiomes: [...saveData.spicyClearedBiomes],
    unlockedRecipes: [...saveData.unlockedRecipes],
    unlockedSignatureSkills: [...effectiveStats.unlockedSignatureSkills],
    skillLevels: { ...saveData.skillLevels },
    lateTierUnlocked,
    endgameTierUnlocked,
    equippedWeaponId: saveData.equippedWeaponId,
    unlockedWeapons: [...saveData.unlockedWeapons],
    pendingWeaponUnlocks: [...saveData.pendingWeaponUnlocks],
    activeWeaponUnlockId,
    activeQuests: saveData.activeQuests.map((q) => ({ ...q })),
    claimableQuestCount: progressionSystem.countClaimable(saveData.activeQuests),
    affordableSkillCount:
      ctx.cachedAffordableSkillCount ??
      countAffordableSkills(
        saveData.skillLevels,
        saveData.currencies,
        lateTierUnlocked,
        endgameTierUnlocked,
      ),
    hasExistingSaveProgress,
    totalRunsCompleted: saveData.totalRunsCompleted,
    businessDay: Math.max(1, saveData.businessDay),
    unlockedAchievements: [...saveData.unlockedAchievements],
    enemyKillCounts: { ...saveData.enemyKillCounts },
    bossKillCounts: { ...saveData.bossKillCounts },
    biomeBestRecords: { ...saveData.biomeBestRecords },
    collectedTrophies: { ...saveData.collectedTrophies },
    trophyPityCounts: { ...saveData.trophyPityCounts },
    trophyBonuses:
      ctx.cachedTrophyBonuses ?? computeTrophyBonuses(Object.keys(saveData.collectedTrophies)),
    recipeCookCounts: { ...saveData.recipeCookCounts },
    weaponKillCounts: { ...saveData.weaponKillCounts },
    weaponMasteryBonuses:
      ctx.cachedWeaponMasteryBonuses ?? computeWeaponMasteryBonuses(saveData.weaponKillCounts),
    activeWeaponMasteryBonus: getWeaponActiveMasteryBonus(
      saveData.equippedWeaponId,
      saveData.weaponKillCounts[saveData.equippedWeaponId] ?? 0,
    ),
    weaponRefinementMaterials: { ...saveData.weaponRefinementMaterials },
    weaponRefinementPityCounts: { ...saveData.weaponRefinementPityCounts },
    refinedWeapons: { ...saveData.refinedWeapons },
    dailyFeaturedWeaponId: getDailyFeaturedWeaponId(
      Math.max(1, saveData.businessDay),
      saveData.unlockedWeapons,
    ),
    dailyFeaturedWeaponClaimed:
      saveData.dailyFeaturedWeaponClaimedDay === Math.max(1, saveData.businessDay),
    dailyFeaturedWeaponPrompted:
      saveData.dailyFeaturedWeaponPromptedDay === Math.max(1, saveData.businessDay),
    dailyFeaturedWeaponPromptDisabled: saveData.dailyFeaturedWeaponPromptDisabled,
    controlMode: saveData.settings.controlMode,
    autoAttack: saveData.settings.autoAttack,
    lastInputKind: input.getLastInputKind(),
    gamepadConnected: input.isGamepadConnected(),
    gamepadLayout: input.getGamepadLayout(),
    gamepadName: input.getGamepadName(),
    muted: saveData.settings.muted,
    bgmEnabled: saveData.settings.bgmEnabled,
    bgmVolume: saveData.settings.bgmVolume,
    sfxVolume: saveData.settings.sfxVolume,
    softCombatSfx: saveData.settings.softCombatSfx,
    locale: saveData.settings.locale,
    settings: {
      ...saveData.settings,
      keyBindings: { ...saveData.settings.keyBindings },
    },
    saveStatus: { ...ctx.saveStatus },
    run: {
      active: runState.active,
      biomeId: runState.biomeId,
      difficulty: runState.difficulty,
      layerIndex: runState.layerIndex,
      timeRemainingSec: Math.max(0, runState.timeRemainingSec),
      durationSec: runState.durationSec,
      playerHp: Math.ceil(hp.current),
      playerMaxHp: hp.max,
      enemiesDefeated: runState.enemiesDefeated,
      elitesDefeated: runState.elitesDefeated,
      layerKills: runState.layerKills,
      layerKillTarget,
      layerPortalOpen:
        combatSystem.descentPortal !== null ||
        (layerRooms.get('hub')?.descentPortal ?? null) !== null,
      bossDefeated: runState.bossDefeated,
      bigChestSpawned: runState.bigChestSpawned,
      bigChestOpened: runState.bigChestOpened,
      remainingEnemies: combatSystem.enemies.length,
      greenGemsCollected: runState.greenGemsCollected,
      spiceBagsCollected: runState.spiceBagsCollected,
      emberCharcoalGained: runState.emberCharcoalGained,
      collectedIngredients: { ...runState.collectedIngredients },
      unlockedRecipeIds: [...runState.unlockedRecipeIds],
      damageBreakdown: combatSystem.getDamageBreakdown(),
      signatureCooldowns: combatSystem.getSignatureCooldownRatios(
        effectiveStats.unlockedSignatureSkills,
        effectiveStats.signatureCooldownMult * cachedBlessingMods.sigCdMult,
        effectiveStats.rollingTurboLevel,
      ),
      adrenalineRemainingSec: combatSystem.getAdrenalineRemainingSec(),
      comboCount: combatSystem.getComboCount(),
      feverRemainingSec: combatSystem.getFeverRemainingSec(),
      layerDamageMult,
      pendingBlessingChoices: [...runState.pendingBlessingChoices],
      activeBlessings: [...runState.activeBlessings],
      activeSynergyIds: [...cachedBlessingMods.activeSynergyIds],
      shieldCharges: runState.shieldCharges,
      activeBoss: buildActiveBossSnapshot(combatSystem.enemies),
      roomMap: buildDungeonRoomMapSnapshot({
        layerRooms,
        currentRoomId,
        combatSystem,
        runState,
        layerKillTarget,
        doorsLocked: areRoomDoorsLocked,
      }),
      featuredWeaponBonusActive: runState.featuredWeaponBonusActive,
    },
    lastRunSummary,
    cooking: {
      activeRecipeId: saveData.selectedRecipeId,
      featuredRecipeId,
      cookingRecipeId: activeCook?.recipeId ?? null,
      isCooking: activeCook !== null,
      progressRatio: cookingSystem.getProgressRatio(),
      canAffordActiveRecipe: cachedCanAffordActive,
      hasAlternativeCookableRecipe: cachedHasAlternativeCookable,
      totalCookedDishes: cachedTotalCookedDishes,
      potDishCount: totalPotDishes,
      carriedDishCount: totalCarriedDishes,
      seasoningBags: saveData.seasoningBags,
      seasonedDishCount: clampedSeasoned,
      seasoningUnlocked: effectiveStats.seasoningUnlocked,
      goblinCookCount: effectiveStats.goblinCookCount,
      goblinServerCount: effectiveStats.goblinServerCount,
      queuedCustomers: cookingSystem.getCustomers().length,
      hasVipCustomer: cookingSystem.hasVipCustomer(),
      rushUnlocked: isKitchenRushUnlocked(saveData.skillLevels),
      emberCharcoal: saveData.emberCharcoal,
      charcoalRushDurationSec: getCharcoalRushDurationSec(effectiveStats.harvestRushLevel),
      rushDisplayMaxSec: Math.max(0, Number(ctx.rushDisplayMaxSec.toFixed(2))),
      rushStokeNonce: ctx.rushStokeNonce,
      harvestRushReady: isKitchenRushUnlocked(saveData.skillLevels) && saveData.emberCharcoal >= 1,
      harvestRushRemainingSec: Math.max(0, Number(ctx.harvestRushRemainingSec.toFixed(2))),
      pressureLidActive: ctx.pressureLidActive,
    },
    featureFlags: getFeatureFlags(),
    diagnostics: {
      fps,
      timeScale,
      paused,
      autoPausedByTab,
      godMode,
      oneHitKill,
      timerFrozen,
      damageMult: damageDebugMult,
      dropRateMult: dropRateDebugMult,
      entityCount:
        1 +
        combatSystem.enemies.length +
        combatSystem.lootDrops.length +
        combatSystem.chests.length +
        combatSystem.scrolls.length +
        combatSystem.traps.length +
        combatSystem.enemyProjectiles.length +
        (scene === 'kitchen' ? cookingSystem.getCustomers().length : 0),
      enemyCount: combatSystem.enemies.length,
      lootDropCount: combatSystem.lootDrops.length,
      chestCount: combatSystem.chests.filter((c) => !c.opened).length,
      scrollCount: combatSystem.scrolls.length,
      trapCount: combatSystem.traps.length,
      projectileCount: combatSystem.enemyProjectiles.length,
      particleCount: renderer.effects.activeParticleCount,
      runListenerCount: eventBus.listenerCount(undefined, 'run'),
      runResetCount,
      dataValidation,
    },
  };
}
