import { HP_PER_CHEF_HAT } from '@/config/constants';
import {
  aggregateRunBlessings,
  areAllRecipesMaxMastered,
  areAllTrophiesCollected,
  BIOME_BOSSES_BY_ID,
  BIOMES,
  BIOMES_BY_ID,
  CRITIC_STAY_DAYS,
  type CurrencyType,
  computeTrophyBonuses,
  getWeaponDef,
  INGREDIENTS_BY_ID,
  type OfferedBlessing,
  RECIPES,
  RECIPES_BY_ID,
  rollBlessingChoices,
  rollGourmetCriticOrder,
  SKILL_TREE_NODES,
  TROPHIES_BY_ID,
  WEAPONS,
  WEAPONS_BY_ID,
  type WeaponId,
} from '@/data';
import { isDebugModeEnabled } from '@/debug/debugGate';
import type { RogueliteSessionController } from '@/game/roguelite/RogueliteSessionController';
import type { DungeonCurioKind } from './DungeonEntities';
import type { EngineControllerContext } from './EngineTypes';

/**
 * Isolates all Debug Panel / E2E cheat & test-trigger capabilities out of GameEngine.
 */
export class GameEngineDebugAdapter {
  constructor(
    private readonly ctx: EngineControllerContext,
    private readonly rogueliteController?: RogueliteSessionController,
  ) {}

  /** Debug helper: immediately opens a 3-choice between-layer blessing modal in the dungeon. */
  openDebugBlessingChoice(): boolean {
    if (!isDebugModeEnabled()) return false;
    if (this.ctx.sceneMachine.state !== 'dungeon' || this.ctx.runState.settled) {
      return false;
    }
    const nextLayer = Math.min(4, Math.max(2, this.ctx.runState.layerIndex + 1)) as 2 | 3 | 4;
    const hp = this.ctx.combatSystem.playerHealth;
    const hpRatio = hp.max > 0 ? hp.current / hp.max : 1;
    const equippedWeapon = getWeaponDef(this.ctx.saveData.equippedWeaponId);
    const choices = rollBlessingChoices({
      nextLayer,
      offeredIdsThisRun: this.ctx.runState.offeredBlessingIds,
      activeBlessingIds: new Set(this.ctx.runState.activeBlessings.map((b) => b.id)),
      preferredBlessingIds: new Set(equippedWeapon.preferredBlessings),
      hpRatio,
    });
    for (const c of choices) {
      this.ctx.runState.offeredBlessingIds.add(c.id);
    }
    this.ctx.runState.pendingBlessingChoices = choices;
    this.ctx.activeModal = 'blessing';
    this.ctx.input.clearAll();
    this.ctx.sound.play('ui_open');
    this.ctx.markSnapshotDirty();
    this.ctx.flushSnapshotNow();
    return true;
  }

  /** Debug helper: ensures player holds 1st half of Blazing Whirlwind and offers its synergy partner in BlessingModal. */
  openDebugSynergyOffer(): boolean {
    if (!isDebugModeEnabled()) return false;
    if (this.ctx.sceneMachine.state !== 'dungeon' || this.ctx.runState.settled) {
      return false;
    }
    if (!this.ctx.runState.activeBlessings.some((b) => b.id === 'blessing_fierce_flame')) {
      this.ctx.runState.activeBlessings.push({
        id: 'blessing_fierce_flame',
        rarity: 'rare',
      });
      this.ctx.runState.offeredBlessingIds.add('blessing_fierce_flame');
      this.ctx.cachedBlessingMods = aggregateRunBlessings(this.ctx.runState.activeBlessings);
      this.ctx.combatSystem.syncPlayerStats(
        this.ctx.effectiveStats,
        this.ctx.damageDebugMult,
        this.ctx.saveData.settings.compactCone,
        this.ctx.getLayerDamageMult(),
        this.ctx.cachedBlessingMods,
      );
    }
    const choices: OfferedBlessing[] = [
      { id: 'blessing_swift_chop', rarity: 'epic' },
      { id: 'blessing_bountiful_pot', rarity: 'rare' },
      { id: 'blessing_momentum_dash', rarity: 'uncommon' },
    ];
    for (const c of choices) {
      this.ctx.runState.offeredBlessingIds.add(c.id);
    }
    this.ctx.runState.pendingBlessingChoices = choices;
    this.ctx.activeModal = 'blessing';
    this.ctx.input.clearAll();
    this.ctx.sound.play('ui_open');
    this.ctx.markSnapshotDirty();
    this.ctx.flushSnapshotNow();
    return true;
  }

  /** Debug helper: ensures >= 3 unlocked recipes and summons a fresh 3-day Gourmet Critic visit immediately. */
  triggerDebugCriticVisit(): boolean {
    if (!isDebugModeEnabled()) return false;
    if (this.ctx.saveData.unlockedRecipes.length < 3) {
      for (const r of RECIPES) {
        if (!this.ctx.saveData.unlockedRecipes.includes(r.id)) {
          this.ctx.saveData.unlockedRecipes.push(r.id);
        }
        if (this.ctx.saveData.unlockedRecipes.length >= 3) break;
      }
    }
    if (this.ctx.saveData.businessDay < 3) {
      this.ctx.saveData.businessDay = 3;
    }
    const prevSeq = this.ctx.saveData.gourmetCritic?.visitSeq ?? 0;
    const rolled = rollGourmetCriticOrder({
      visitSeq: prevSeq + 1,
      businessDay: Math.max(3, this.ctx.saveData.businessDay),
      unlockedRecipes: this.ctx.saveData.unlockedRecipes,
      unlockedBiomes: this.ctx.saveData.unlockedBiomes,
      inventory: this.ctx.saveData.inventory,
    });
    if (!rolled) return false;
    this.ctx.saveData.gourmetCritic = rolled;
    this.ctx.criticCelebrateTimerSec = 0;
    this.ctx.invalidateDerivedCaches({ critic: true });
    this.ctx.saveManager.markDirty();
    this.ctx.showNotice(`🎩 美食评论家驾到！带来 ${CRITIC_STAY_DAYS} 个营业日有效的双菜品鉴特单`);
    this.ctx.markSnapshotDirty();
    this.ctx.flushSnapshotNow();
    return true;
  }

  /** Debug helper: immediately summons the current biome's Layer 4 Mini-Boss near the center. */
  spawnDebugBoss(overridePos?: { readonly x: number; readonly y: number }): boolean {
    if (!isDebugModeEnabled()) return false;
    if (this.ctx.sceneMachine.state !== 'dungeon' || this.ctx.runState.settled) {
      return false;
    }
    return this.ctx.spawnLayer4Boss(overridePos);
  }

  skipToNextLayer(): boolean {
    if (!isDebugModeEnabled()) return false;
    if (this.ctx.sceneMachine.state !== 'dungeon' || this.ctx.runState.settled) {
      return false;
    }
    if (this.ctx.runState.layerIndex < 4) {
      this.ctx.advanceToNextLayer(false);
      return true;
    }
    if (!this.ctx.runState.bigChestSpawned) {
      this.ctx.spawnLayer4BigChest();
      return true;
    }
    return false;
  }

  clearScreenEnemies(): number {
    if (!isDebugModeEnabled()) return 0;
    if (this.ctx.sceneMachine.state !== 'dungeon' || this.ctx.runState.settled) {
      return 0;
    }
    const count = this.ctx.combatSystem.clearAllEnemies({
      biomeId: this.ctx.runState.biomeId,
      dropRateMult:
        this.ctx.dropRateDebugMult +
        this.ctx.effectiveStats.ingredientDropBonus +
        this.ctx.cachedBlessingMods.dropBonus,
      callbacks: {
        onEnemyDefeated: (enemyDefId, meta) => {
          this.ctx.handleEnemyDefeatedMeta(enemyDefId, meta);
        },
        onFloatingText: (x, y, text, color) => {
          this.ctx.renderer.effects.spawnFloatingText({ x, y, text, color });
        },
      },
    });
    if (count > 0) {
      this.ctx.checkLayerObjectiveProgress();
      this.ctx.markSnapshotDirty();
      this.ctx.flushSnapshotNow();
    }
    return count;
  }

  /**
   * Debug helper: clears invulnerability frames and deals damage through the real
   * CombatSystem.damagePlayer pipeline so hit flash, vignette, floating text,
   * hitstop, and HUD linkage all execute identically to live combat.
   */
  damageDebugPlayer(amount = HP_PER_CHEF_HAT): boolean {
    if (!isDebugModeEnabled()) return false;
    if (this.ctx.sceneMachine.state !== 'dungeon' || this.ctx.runState.settled || amount <= 0) {
      return false;
    }
    this.ctx.combatSystem.playerHealth.invulnerableTimerSec = 0;
    const player = this.ctx.movementSystem.getPlayerState();
    let hitApplied = false;
    const defeated = this.ctx.combatSystem.damagePlayer(amount, player, this.ctx.godMode, {
      onTryConsumeShield: () => {
        if (this.ctx.runState.shieldCharges > 0) {
          this.ctx.runState.shieldCharges -= 1;
          this.ctx.markSnapshotDirty();
          return true;
        }
        return false;
      },
      onPlayerDamaged: () => {
        hitApplied = true;
        this.ctx.triggerPlayerDamagedFeedback();
      },
      onPlaySfx: (kind, worldX) => {
        this.ctx.sound.play(kind, { pan: this.ctx.computeStereoPan(worldX) });
      },
      onHitStop: (sec) => {
        this.ctx.triggerHitStop(sec);
      },
      onCameraShake: (intensity, sec) => {
        this.ctx.renderer.camera.triggerShake(intensity, sec);
      },
      onShockwave: (opts) => {
        this.ctx.renderer.effects.spawnShockwave(opts);
      },
      onParticles: (opts) => {
        this.ctx.renderer.effects.spawnBurst(opts);
      },
      onFloatingText: (x, y, text, color, meta) => {
        this.ctx.renderer.effects.spawnFloatingText({ x, y, text, color, ...meta });
      },
    });
    if (defeated) {
      this.ctx.settlePlayerKo();
    }
    this.ctx.markSnapshotDirty();
    this.ctx.flushSnapshotNow();
    return hitApplied;
  }

  /** Debug helper: grants Iron Apron shield charges in dungeon and refreshes HUD snapshot. */
  grantDebugShield(charges = 1): boolean {
    if (!isDebugModeEnabled()) return false;
    if (this.ctx.sceneMachine.state !== 'dungeon' || this.ctx.runState.settled || charges <= 0) {
      return false;
    }
    this.ctx.runState.shieldCharges += Math.floor(charges);
    this.ctx.markSnapshotDirty();
    this.ctx.flushSnapshotNow();
    return true;
  }

  grantDebugCurrency(currency: CurrencyType, amount: number): boolean {
    if (!isDebugModeEnabled() || amount <= 0 || !Number.isFinite(amount)) return false;
    this.ctx.saveData.currencies[currency] += Math.floor(amount);
    this.ctx.saveManager.save(this.ctx.saveData);
    this.ctx.eventBus.emit('currency:changed', {
      currency,
      delta: Math.floor(amount),
      total: this.ctx.saveData.currencies[currency],
    });
    this.ctx.markSnapshotDirty();
    this.ctx.flushSnapshotNow();
    return true;
  }

  grantDebugSpiceBags(amount: number): boolean {
    if (!isDebugModeEnabled() || amount <= 0 || !Number.isFinite(amount)) return false;
    this.ctx.saveData.seasoningBags += Math.floor(amount);
    this.ctx.saveManager.save(this.ctx.saveData);
    this.ctx.markSnapshotDirty();
    this.ctx.flushSnapshotNow();
    return true;
  }

  grantDebugEmberCharcoal(amount: number): boolean {
    if (!isDebugModeEnabled() || amount <= 0 || !Number.isFinite(amount)) return false;
    this.ctx.saveData.emberCharcoal += Math.floor(amount);
    this.ctx.saveManager.save(this.ctx.saveData);
    this.ctx.markSnapshotDirty();
    this.ctx.flushSnapshotNow();
    return true;
  }

  grantDebugTrophy(trophyId: string): boolean {
    if (!isDebugModeEnabled()) return false;
    const trophy = TROPHIES_BY_ID.get(trophyId);
    if (!trophy) return false;
    const prevCompleted = new Set(
      computeTrophyBonuses(Object.keys(this.ctx.saveData.collectedTrophies)).completedBiomeIds,
    );
    const isNew = (this.ctx.saveData.collectedTrophies[trophy.id] ?? 0) === 0;
    this.ctx.saveData.collectedTrophies[trophy.id] = 1;
    this.ctx.saveData.trophyPityCounts[trophy.id] = 0;
    const nextCompleted = computeTrophyBonuses(
      Object.keys(this.ctx.saveData.collectedTrophies),
    ).completedBiomeIds;
    const newlyCompletedBiomeId = nextCompleted.find((b) => !prevCompleted.has(b));
    const biomeSetCompletedNameZh = newlyCompletedBiomeId
      ? BIOMES_BY_ID.get(newlyCompletedBiomeId)?.nameZh
      : undefined;
    this.ctx.recomputeStats();
    if (areAllTrophiesCollected(Object.keys(this.ctx.saveData.collectedTrophies))) {
      this.ctx.unlockAchievement('curio_grand_curator');
    }
    this.ctx.trophyToastSeq += 1;
    this.ctx.trophyToast = {
      id: this.ctx.trophyToastSeq,
      trophyId: trophy.id,
      nameZh: trophy.nameZh,
      sourceNameZh: trophy.sourceNameZh,
      isBoss: trophy.sourceKind === 'boss',
      isNew,
      ...(biomeSetCompletedNameZh ? { biomeSetCompletedNameZh } : {}),
    };
    this.ctx.trophyToastTimerSec = 4.6;
    this.ctx.trophyFlashTimerSec = 0.9;
    this.ctx.saveManager.save(this.ctx.saveData);
    this.ctx.markSnapshotDirty();
    this.ctx.flushSnapshotNow();
    return true;
  }

  grantDebugRefinementMaterial(weaponId: WeaponId): boolean {
    if (!isDebugModeEnabled()) return false;
    const weapon = WEAPONS_BY_ID.get(weaponId);
    if (!weapon) return false;
    this.ctx.saveData.weaponRefinementMaterials[weapon.id] = 1;
    this.ctx.saveData.weaponRefinementPityCounts[weapon.id] = 0;
    const sourceBoss = BIOME_BOSSES_BY_ID.get(weapon.refinement.dropBossId);
    this.ctx.trophyToastSeq += 1;
    this.ctx.trophyToast = {
      id: this.ctx.trophyToastSeq,
      trophyId: weapon.refinement.materialId,
      nameZh: weapon.refinement.materialNameZh,
      sourceNameZh: sourceBoss?.nameZh ?? '生态头领',
      isBoss: true,
      isNew: true,
      kind: 'refinement',
      weaponId: weapon.id,
    };
    this.ctx.trophyToastTimerSec = 4.6;
    this.ctx.trophyFlashTimerSec = 0.9;
    this.ctx.saveManager.save(this.ctx.saveData);
    this.ctx.markSnapshotDirty();
    this.ctx.flushSnapshotNow();
    return true;
  }

  setDebugRecipeCookCount(recipeId: string, count: number): boolean {
    if (!isDebugModeEnabled()) return false;
    if (!RECIPES_BY_ID.has(recipeId) || !Number.isFinite(count) || count < 0) {
      return false;
    }
    const safe = Math.floor(count);
    if (safe === 0) {
      delete this.ctx.saveData.recipeCookCounts[recipeId];
    } else {
      this.ctx.saveData.recipeCookCounts[recipeId] = safe;
    }
    if (areAllRecipesMaxMastered(this.ctx.saveData.recipeCookCounts)) {
      this.ctx.unlockAchievement('culinary_mastery_legend');
    }
    this.ctx.invalidateDerivedCaches({ critic: true });
    this.ctx.saveManager.save(this.ctx.saveData);
    this.ctx.markSnapshotDirty();
    this.ctx.flushSnapshotNow();
    return true;
  }

  spawnDebugVipCustomer(): boolean {
    if (!isDebugModeEnabled()) return false;
    if (this.ctx.sceneMachine.state !== 'kitchen') {
      return false;
    }
    const spawned = this.ctx.cookingSystem.spawnVipCustomerNow();
    if (spawned) {
      this.ctx.showNotice('👑 VIP 贵宾哥布林光临餐车！');
      this.ctx.markSnapshotDirty();
      this.ctx.flushSnapshotNow();
    }
    return spawned;
  }

  spawnDebugCurio(
    kind?: DungeonCurioKind,
    overridePos?: { readonly x: number; readonly y: number },
  ): boolean {
    if (!isDebugModeEnabled()) return false;
    if (this.ctx.sceneMachine.state !== 'dungeon' || this.ctx.runState.settled) {
      return false;
    }
    const player = this.ctx.movementSystem.getPlayerState();
    const defaultPos = overridePos ?? {
      x: Math.min(
        this.ctx.activeLayout.width - this.ctx.activeLayout.wallThickness - 60,
        player.x + 128,
      ),
      y: Math.min(
        this.ctx.activeLayout.height - this.ctx.activeLayout.wallThickness - 60,
        player.y + 42,
      ),
    };
    const curio = this.ctx.spawnSystem.spawnRandomCurio({
      layout: this.ctx.activeLayout,
      playerX: player.x,
      playerY: player.y,
      curios: this.ctx.combatSystem.curios,
      kind,
      overridePos: defaultPos,
    });
    this.ctx.renderer.effects.spawnShockwave({
      x: curio.x,
      y: curio.y,
      radius: 56,
      color: '#fde047',
      durationSec: 0.32,
    });
    this.ctx.markSnapshotDirty();
    this.ctx.flushSnapshotNow();
    return true;
  }

  spawnDebugEnemy(
    enemyId: string,
    overridePos?: { readonly x: number; readonly y: number },
    options?: { readonly isElite?: boolean },
  ): boolean {
    if (!isDebugModeEnabled()) return false;
    if (this.ctx.sceneMachine.state !== 'dungeon') {
      return false;
    }
    const player = this.ctx.movementSystem.getPlayerState();
    const spawned = this.ctx.spawnSystem.spawnSpecificEnemy({
      enemyId,
      layout: this.ctx.activeLayout,
      playerX: player.x,
      playerY: player.y,
      enemies: this.ctx.combatSystem.enemies,
      overridePos,
      isElite: options?.isElite,
    });
    if (spawned) {
      if (spawned.isElite) {
        this.ctx.handleEliteSpawnedEffect(spawned);
      }
      this.ctx.markSnapshotDirty();
      this.ctx.flushSnapshotNow();
      return true;
    }
    return false;
  }

  spawnDebugEliteEnemy(overridePos?: { readonly x: number; readonly y: number }): boolean {
    if (!isDebugModeEnabled()) return false;
    if (this.ctx.sceneMachine.state !== 'dungeon') {
      return false;
    }
    const biome = BIOMES_BY_ID.get(this.ctx.runState.biomeId);
    const layer = biome?.layers[this.ctx.runState.layerIndex - 1];
    const enemyId =
      (layer
        ? this.ctx.spawnSystem.pickEliteCandidateEnemyId(layer.spawnPool, Math.random)
        : null) ?? 'mushroom';
    const player = this.ctx.movementSystem.getPlayerState();
    const minX = (this.ctx.activeLayout.walkableMinX ?? this.ctx.activeLayout.wallThickness) + 48;
    const maxX =
      (this.ctx.activeLayout.walkableMaxX ??
        this.ctx.activeLayout.width - this.ctx.activeLayout.wallThickness) - 48;
    const minY = (this.ctx.activeLayout.walkableMinY ?? this.ctx.activeLayout.wallThickness) + 48;
    const maxY =
      (this.ctx.activeLayout.walkableMaxY ??
        this.ctx.activeLayout.height - this.ctx.activeLayout.wallThickness) - 48;
    const targetPos = overridePos ?? {
      x: Math.max(minX, Math.min(maxX, player.x + 145)),
      y: Math.max(minY, Math.min(maxY, player.y + 48)),
    };
    return this.spawnDebugEnemy(enemyId, targetPos, { isElite: true });
  }

  grantDebugIngredient(ingredientId: string, quantity: number): boolean {
    if (!isDebugModeEnabled()) return false;
    if (!INGREDIENTS_BY_ID.has(ingredientId) || quantity <= 0) {
      return false;
    }
    this.ctx.creditIngredient(ingredientId, quantity);
    this.ctx.saveManager.flushNow(this.ctx.saveData);
    this.ctx.flushSnapshotNow();
    return true;
  }

  craftCurrentDishInstant(): boolean {
    if (!isDebugModeEnabled()) return false;
    const recipe = RECIPES_BY_ID.get(this.ctx.saveData.selectedRecipeId);
    if (!recipe) return false;
    const batchQty = Math.max(1, Math.round(this.ctx.effectiveStats.cauldronBatchSize));
    this.ctx.saveData.carriedDishes[recipe.id] =
      (this.ctx.saveData.carriedDishes[recipe.id] ?? 0) + batchQty;
    this.ctx.kitchenCacheDirty = true;
    this.ctx.saveManager.save(this.ctx.saveData);
    this.ctx.eventBus.emit('cooking:completed', {
      recipeId: recipe.id,
      quantity: batchQty,
    });
    this.ctx.handleDishCooked(recipe, batchQty);
    this.ctx.flushSnapshotNow();
    return true;
  }

  unlockAllBiomes(): boolean {
    if (!isDebugModeEnabled()) return false;
    for (const biome of BIOMES) {
      if (!this.ctx.saveData.unlockedBiomes.includes(biome.id)) {
        this.ctx.saveData.unlockedBiomes.push(biome.id);
      }
    }
    this.ctx.invalidateDerivedCaches({ skills: true, critic: true });
    this.ctx.saveManager.save(this.ctx.saveData);
    this.ctx.showNotice(`🗺️ 已解锁全部 ${BIOMES.length} 大生态区域！`);
    return true;
  }

  unlockAllWeapons(): boolean {
    if (!isDebugModeEnabled()) return false;
    this.ctx.saveData.unlockedWeapons = WEAPONS.map((w) => w.id);
    this.ctx.unlockAchievement('arsenal_master');
    this.ctx.saveManager.save(this.ctx.saveData);
    this.ctx.showNotice(`⚔️ 已解锁全部 ${WEAPONS.length} 把大厨兵器！`);
    this.ctx.markSnapshotDirty();
    this.ctx.flushSnapshotNow();
    return true;
  }

  unlockAllRecipes(): boolean {
    if (!isDebugModeEnabled()) return false;
    for (const recipe of RECIPES) {
      this.ctx.unlockRecipe(recipe.id);
    }
    this.ctx.showNotice(`📖 已解锁全部 ${RECIPES.length} 道料理！`);
    return true;
  }

  unlockAllBiome1Recipes(): boolean {
    if (!isDebugModeEnabled()) return false;
    for (const recipe of RECIPES) {
      if (recipe.biomeId === 'fungal_foyer') {
        this.ctx.unlockRecipe(recipe.id);
      }
    }
    this.ctx.showNotice('📖 已解锁菌菇前厅全部菜谱，大锅已自动切换至最高阶配方！');
    return true;
  }

  maxAllSkills(): boolean {
    if (!isDebugModeEnabled()) return false;
    for (const node of SKILL_TREE_NODES) {
      this.ctx.saveData.skillLevels[node.id] = node.maxLevel;
    }
    this.ctx.recomputeStats();
    if (this.ctx.sceneMachine.state === 'kitchen') {
      this.ctx.activeLayout = this.ctx.buildKitchenLayout();
    }
    this.ctx.saveManager.save(this.ctx.saveData);
    this.ctx.unlockAchievement('master_chef');
    this.ctx.unlockAchievement('grand_gastronomist');
    this.ctx.unlockAchievement('celestial_culinary_god');
    this.ctx.showNotice(
      `🔥 四向炉灶全部 ${SKILL_TREE_NODES.length} 枚技能已点满！（Master Chef / 冰火食神 / 传奇星辉食神 解锁）`,
    );
    return true;
  }

  // ===================== ROGUELITE ("HEARTH TRIAL") DEBUG =====================

  grantDebugRogueliteGold(amount: number): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.rogueliteController?.debugGrantGold(amount) ?? false;
  }

  grantDebugRogueliteLevelUp(): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.rogueliteController?.debugGrantLevelUp() ?? false;
  }

  finishDebugRogueliteWave(killBoss = true): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.rogueliteController?.debugFinishCurrentWave(killBoss) ?? false;
  }

  jumpDebugRogueliteWave(waveNumber: number): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.rogueliteController?.debugJumpToWave(waveNumber) ?? false;
  }

  openDebugRogueliteWeaponMod(): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.rogueliteController?.debugOpenWeaponModChoice() ?? false;
  }
}
