import {
  areAllRecipesMaxMastered,
  BIOMES,
  BIOMES_BY_ID,
  type BiomeId,
  CRITIC_COOLDOWN_DAYS,
  CRITIC_LEGEND_REQUIRED_REVIEWS,
  CRITIC_REPUTATION_TIP_BONUS,
  CRITIC_STAY_DAYS,
  canGourmetCriticArrive,
  computeGourmetCriticReward,
  getCriticPermanentPriceBonus,
  getCurrencySpriteUrl,
  getHighestUnlockedBiomeOrder,
  getRecipeMastery,
  hasIngredientsForRecipe,
  RECIPE_MASTERY_MAX_STARS,
  RECIPES_BY_ID,
  type RecipeDef,
  rollGourmetCriticOrder,
} from '@/data';
import { distancePointToRect, getSeasoningMultiplier } from '@/game/systems';
import type { EngineControllerContext } from './EngineTypes';
import { triggerHaptic } from './Haptics';

/**
 * Kitchen-scene session controller: cooking, seasoning, goblin serving, VIP rewards,
 * Gourmet Critic orders, featured dish rotation, and the Family Reunion Feast.
 */
const KITCHEN_ROUTINE_HAPTIC_COOLDOWN_MS = 3500;

export class KitchenController {
  private lastKitchenHapticMs = Number.NEGATIVE_INFINITY;

  constructor(private readonly ctx: EngineControllerContext) {}

  private triggerThrottledKitchenHaptic(pattern: number | readonly number[]): void {
    const nowMs = Date.now();
    if (nowMs - this.lastKitchenHapticMs < KITCHEN_ROUTINE_HAPTIC_COOLDOWN_MS) {
      return;
    }
    this.lastKitchenHapticMs = nowMs;
    triggerHaptic(pattern, this.ctx.saveData.settings.hapticsEnabled);
  }

  /**
   * Hosts the Kitchen "Grand Family Reunion Feast" to trigger the Family Reunion Ending.
   * First hosting consumes 1 rare T3 ingredient from each biome; subsequent calls replay for free.
   */
  hostReunionFeast(): boolean {
    const feast = this.ctx.getReunionFeastSnapshot();
    if (!feast.unlocked) {
      this.ctx.showNotice(`🔒 需先通关全部 ${BIOMES.length} 大生态区域，方可开启团圆宴！`);
      return false;
    }
    if (this.ctx.saveData.endingSeen) {
      this.ctx.activeModal = 'ending';
      this.ctx.sound.play('ui_open');
      this.ctx.markSnapshotDirty();
      this.ctx.flushSnapshotNow();
      return true;
    }
    if (!feast.canHost) {
      const missing = feast.requirements
        .filter((r) => r.owned < r.required)
        .map((r) => r.ingredientNameZh);
      this.ctx.showNotice(`🍽️ 筹备团圆宴还缺奇珍食材（各需 1 份）：${missing.join('、')}`);
      return false;
    }
    for (const req of feast.requirements) {
      const current = this.ctx.saveData.inventory[req.ingredientId] ?? 0;
      const next = Math.max(0, current - req.required);
      if (next === 0) {
        delete this.ctx.saveData.inventory[req.ingredientId];
      } else {
        this.ctx.saveData.inventory[req.ingredientId] = next;
      }
    }
    this.ctx.kitchenCacheDirty = true;
    this.ctx.saveData.endingSeen = true;
    this.ctx.unlockAchievement('grand_reunion_feast');
    this.ctx.invalidateDerivedCaches({ feast: true });
    this.ctx.activeModal = 'ending';
    this.ctx.sound.play('result_victory');
    this.ctx.saveManager.flushNow(this.ctx.saveData);
    this.ctx.markSnapshotDirty();
    this.ctx.flushSnapshotNow();
    return true;
  }

  /** Returns active Gourmet Critic recipe IDs that still need more bowls cooked (excluding already delivered + cooked in pot/hand). */
  getPriorityCriticCookRecipeIds(): string[] {
    const critic = this.ctx.saveData.gourmetCritic;
    if (!critic || !critic.active || critic.items.length === 0) {
      return [];
    }
    return critic.items
      .filter((item) => {
        const cookedInPot = this.ctx.saveData.cookedDishes[item.recipeId] ?? 0;
        const carriedInHand = this.ctx.saveData.carriedDishes[item.recipeId] ?? 0;
        return item.deliveredCount + cookedInPot + carriedInHand < item.requiredCount;
      })
      .map((item) => item.recipeId);
  }

  /** Returns active Gourmet Critic recipe IDs that still need to be served/delivered. */
  getPriorityCriticServeRecipeIds(): string[] {
    const critic = this.ctx.saveData.gourmetCritic;
    if (!critic || !critic.active || critic.items.length === 0) {
      return [];
    }
    return critic.items
      .filter((item) => item.deliveredCount < item.requiredCount)
      .map((item) => item.recipeId);
  }

  /** Picks up all unclaimed cooked dishes sitting at the cauldron onto the chef's head (unlimited stack). */
  pickupPotDishes(): number {
    if (this.ctx.sceneMachine.state !== 'kitchen') {
      return 0;
    }
    const picked = this.ctx.cookingSystem.pickupAllPotDishes(
      this.ctx.saveData.cookedDishes,
      this.ctx.saveData.carriedDishes,
    );
    if (picked.pickedCount > 0 && picked.topRecipeId) {
      this.handleDishesPickedUp(picked.pickedCount, picked.topRecipeId);
      this.ctx.saveManager.flushNow(this.ctx.saveData);
      this.ctx.flushSnapshotNow();
    }
    return picked.pickedCount;
  }

  handleDishesPickedUp(pickedCount: number, topRecipeId: string): void {
    this.ctx.kitchenCacheDirty = true;
    this.ctx.saveManager.markDirty();
    this.ctx.sound.play('ui_click', { pitchScale: 1.15 });
    if (pickedCount >= 2) {
      this.triggerThrottledKitchenHaptic(10);
    }
    const player = this.ctx.movementSystem.getPlayerState();
    const topRecipe = RECIPES_BY_ID.get(topRecipeId);
    const icon = topRecipe?.visual.icon ?? '🍲';
    this.ctx.renderer.effects.spawnBurst({
      x: player.x,
      y: player.y - player.radius - 42,
      color: '#fef08a',
      count: Math.min(14, 5 + pickedCount * 2),
      speed: 105,
      size: 3.6,
      lifeSec: 0.36,
      shape: 'spark',
    });
    this.ctx.renderer.effects.spawnFloatingText({
      x: player.x,
      y: player.y - player.radius - 58,
      text: `${icon} 端起 +${pickedCount} 碗`,
      color: '#fef08a',
      durationSec: 0.85,
    });
    this.ctx.markSnapshotDirty();
  }

  triggerCookNow(): boolean {
    if (this.ctx.sceneMachine.state !== 'kitchen') {
      return false;
    }
    // If an active Gourmet Critic dish still needs more bowls and ingredients are available, prioritize cooking it first!
    const criticPriorityIds = this.getPriorityCriticCookRecipeIds();
    let targetRecipeId = this.ctx.saveData.selectedRecipeId;
    for (const cid of criticPriorityIds) {
      if (!this.ctx.saveData.unlockedRecipes.includes(cid)) continue;
      const def = RECIPES_BY_ID.get(cid);
      if (def && hasIngredientsForRecipe(def, this.ctx.saveData.inventory)) {
        targetRecipeId = cid;
        break;
      }
    }

    const player = this.ctx.movementSystem.getPlayerState();
    const targetDef = RECIPES_BY_ID.get(targetRecipeId);
    const canStartTarget =
      this.ctx.cookingSystem.getActiveCook() === null &&
      !!targetDef &&
      this.ctx.saveData.unlockedRecipes.includes(targetRecipeId) &&
      hasIngredientsForRecipe(targetDef, this.ctx.saveData.inventory);
    if (canStartTarget && this.ctx.isHarvestRushReady()) {
      this.ctx.activateHarvestRush();
    }
    const kitchenSpeeds = this.ctx.getEffectiveKitchenSpeeds(targetRecipeId);
    const result = this.ctx.cookingSystem.tryStartCooking({
      recipeId: targetRecipeId,
      unlockedRecipes: this.ctx.saveData.unlockedRecipes,
      inventory: this.ctx.saveData.inventory,
      cookSpeedMult: kitchenSpeeds.cookSpeedMult,
      sourceX: player.x,
      sourceY: player.y,
      onCookStarted: (recipe) => this.handleCookStarted(recipe),
    });
    if (result.started) {
      if (this.ctx.saveData.selectedRecipeId !== targetRecipeId) {
        this.ctx.saveData.selectedRecipeId = targetRecipeId;
        this.ctx.kitchenCacheDirty = true;
        const switched = RECIPES_BY_ID.get(targetRecipeId);
        if (switched) {
          this.ctx.showNotice(`🎩 优先烹煮评论家特单「${switched.nameZh}」`);
        }
      }
      this.ctx.saveManager.flushNow(this.ctx.saveData);
      this.ctx.flushSnapshotNow();
      return true;
    }
    if (result.reason === 'missing_ingredients') {
      const recipe = RECIPES_BY_ID.get(this.ctx.saveData.selectedRecipeId);
      this.ctx.showNotice(
        `🧺 缺少烹煮「${recipe?.nameZh ?? this.ctx.saveData.selectedRecipeId}」的食材，可点菜谱书切换或下地牢狩猎`,
      );
    } else if (result.reason === 'busy') {
      const pct = Math.round(this.ctx.cookingSystem.getProgressRatio() * 100);
      this.ctx.showNotice(`🔥 大锅正在滚煮中（${pct}%）…`);
    }
    return false;
  }

  triggerSeasonNow(): boolean {
    if (this.ctx.sceneMachine.state !== 'kitchen') {
      return false;
    }
    const result = this.ctx.cookingSystem.trySeasonOne({
      seasoningUnlocked: this.ctx.effectiveStats.seasoningUnlocked,
      cookedDishes: this.ctx.saveData.carriedDishes,
      seasoningState: this.ctx.saveData,
      onDishSeasoned: (seasonedCount, remainingBags) =>
        this.handleDishSeasoned(seasonedCount, remainingBags),
    });
    if (result.seasoned) {
      this.ctx.saveManager.flushNow(this.ctx.saveData);
      this.ctx.flushSnapshotNow();
      return true;
    }
    if (result.reason === 'locked') {
      this.ctx.showNotice('🔒 秘制调味台需先在【四向炉灶技能树 · 左侧】解锁！');
      this.ctx.openModal('skill_tree');
    } else if (result.reason === 'no_bags') {
      this.ctx.showNotice('🌶️ 香料袋不足！在地牢开启宝箱或击败怪物可掉落香料袋');
    } else if (result.reason === 'no_unseasoned_dishes') {
      const hasPotDishes = Object.values(this.ctx.saveData.cookedDishes).some((q) => q > 0);
      this.ctx.showNotice(
        hasPotDishes
          ? '🍲 菜还在大锅旁！先去锅边端起菜再过来调味'
          : '✨ 当前没有未调味的料理，请先靠近大锅烹煮并端菜！',
      );
    }
    return false;
  }

  triggerServeNow(): boolean {
    if (this.ctx.sceneMachine.state !== 'kitchen') {
      return false;
    }
    const player = this.ctx.movementSystem.getPlayerState();
    const counterZone = this.ctx.activeLayout.interactables.find(
      (z) => z.kind === 'serving_counter',
    );
    const nearCounter = counterZone
      ? distancePointToRect(player.x, player.y, counterZone) <= counterZone.interactRadius
      : false;
    const carriedCount = Object.values(this.ctx.saveData.carriedDishes).reduce(
      (sum, q) => sum + (q > 0 ? q : 0),
      0,
    );
    const visibleStack = Math.min(13, Math.max(1, carriedCount));
    const sourceX = nearCounter
      ? player.x
      : counterZone
        ? counterZone.x + counterZone.width * 0.54
        : 216;
    const sourceY = nearCounter
      ? player.y - player.radius - 52 - (visibleStack - 1) * 10
      : counterZone
        ? counterZone.y + counterZone.height * 0.68
        : 440;
    const kitchenSpeeds = this.ctx.getEffectiveKitchenSpeeds();
    const result = this.ctx.cookingSystem.tryServeOne({
      cookedDishes: this.ctx.saveData.carriedDishes,
      recipeCookCounts: this.ctx.saveData.recipeCookCounts,
      dishPriceMult:
        this.ctx.effectiveStats.dishPriceMult *
        (1 + getCriticPermanentPriceBonus(this.ctx.saveData.criticReviewsCompleted)),
      serveSpeedMult: kitchenSpeeds.serveSpeedMult,
      masterSpiceLevel: this.ctx.effectiveStats.masterSpiceLevel,
      vipGoldMultBonus: this.ctx.effectiveStats.vipGoldMultBonus,
      featuredRecipeId: this.ctx.featuredRecipeId,
      priorityRecipeIds: this.getPriorityCriticServeRecipeIds(),
      seasoningState: this.ctx.saveData,
      sourceX,
      sourceY,
      onDishServed: (recipe, gold, seasoned, featured, isVip, vipSpiceGift) =>
        this.handleDishServed(recipe, gold, seasoned, featured, isVip, vipSpiceGift),
    });
    if (result.served) {
      this.ctx.saveManager.flushNow(this.ctx.saveData);
      this.ctx.flushSnapshotNow();
      return true;
    }
    if (result.reason === 'no_dishes') {
      const hasPotDishes = Object.values(this.ctx.saveData.cookedDishes).some((q) => q > 0);
      this.ctx.showNotice(
        hasPotDishes
          ? '🍲 菜还在大锅旁！先去大锅边端起菜再送往餐车'
          : '🍽️ 暂无已出锅料理，请先靠近大锅烹煮！',
      );
    } else if (result.reason === 'no_customers') {
      this.ctx.showNotice('⏳ 哥布林顾客正在赶来排队…');
    }
    return false;
  }

  /** Voluntarily dismisses the visiting Gourmet Critic with zero penalty (enters cooldown). */
  dismissGourmetCritic(): boolean {
    const critic = this.ctx.saveData.gourmetCritic;
    if (!critic || !critic.active) {
      return false;
    }
    const day = Math.max(1, this.ctx.saveData.businessDay);
    this.ctx.saveData.gourmetCritic = {
      ...critic,
      active: false,
      nextEligibleDay: day + CRITIC_COOLDOWN_DAYS,
    };
    this.ctx.invalidateDerivedCaches({ critic: true });
    this.ctx.saveManager.markDirty();
    this.ctx.sound.play('ui_click');
    this.ctx.showNotice(
      `🎩 美食评论家礼貌致意离场，${CRITIC_COOLDOWN_DAYS} 个营业日后再携新特单来访`,
    );
    this.ctx.markSnapshotDirty();
    this.ctx.flushSnapshotNow();
    return true;
  }

  /** Switches active cauldron recipe directly from the Gourmet Critic order card. */
  selectRecipeFromCritic(recipeId: string): boolean {
    if (this.ctx.sceneMachine.state !== 'kitchen') return false;
    const recipe = RECIPES_BY_ID.get(recipeId);
    if (!recipe || !this.ctx.saveData.unlockedRecipes.includes(recipeId)) {
      return false;
    }
    this.ctx.saveData.selectedRecipeId = recipeId;
    this.ctx.kitchenCacheDirty = true;
    this.ctx.saveManager.markDirty();
    this.ctx.sound.play('ui_click');
    if (hasIngredientsForRecipe(recipe, this.ctx.saveData.inventory)) {
      this.ctx.showNotice(`🍲 已切至「${recipe.nameZh}」，前往大锅烹煮并上菜即可交付评论家！`);
    } else {
      const biome = BIOMES_BY_ID.get(recipe.biomeId);
      this.ctx.showNotice(
        `📦 「${recipe.nameZh}」食材不足，可前往「${biome?.nameZh ?? recipe.biomeId}」采集！`,
      );
    }
    this.ctx.markSnapshotDirty();
    this.ctx.flushSnapshotNow();
    return true;
  }

  /** Switches the selected dungeon biome directly from the Gourmet Critic order card for ingredient farming. */
  selectBiomeFromCritic(biomeId: BiomeId): boolean {
    if (this.ctx.sceneMachine.state !== 'kitchen') return false;
    if (!this.ctx.saveData.unlockedBiomes.includes(biomeId)) {
      return false;
    }
    this.ctx.saveData.selectedBiomeId = biomeId;
    this.ctx.saveManager.markDirty();
    this.ctx.sound.play('ui_click');
    const biome = BIOMES_BY_ID.get(biomeId);
    this.ctx.showNotice(
      `📍 已切换出征地牢至「${biome?.nameZh ?? biomeId}」，前往右侧石门出征寻材！`,
    );
    this.ctx.markSnapshotDirty();
    this.ctx.flushSnapshotNow();
    return true;
  }

  handleCookStarted(recipe: RecipeDef): void {
    this.ctx.kitchenCacheDirty = true;
    this.ctx.saveManager.markDirty();
    const cauldron = this.ctx.activeLayout.obstacles.find((o) => o.id === 'station_cauldron');
    if (cauldron) {
      this.ctx.renderer.effects.spawnFloatingText({
        x: cauldron.x + cauldron.width / 2,
        y: cauldron.y - 12,
        text: `🔥 ${recipe.nameZh}`,
        color: '#fdba74',
        durationSec: 0.7,
      });
    }
    this.ctx.markSnapshotDirty();
  }

  handleDishCooked(recipe: RecipeDef, batchQty: number = 1, bonusProc: boolean = false): void {
    this.ctx.kitchenCacheDirty = true;
    this.ctx.saveManager.markDirty();

    // Track permanent Recipe Mastery bowls cooked & announce star rank-ups (+5% / +10% / +15%)
    const prevCount = this.ctx.saveData.recipeCookCounts[recipe.id] ?? 0;
    const prevMastery = getRecipeMastery(prevCount);
    const nextCount = prevCount + Math.max(1, Math.floor(batchQty));
    this.ctx.saveData.recipeCookCounts[recipe.id] = nextCount;
    const nextMastery = getRecipeMastery(nextCount);
    if (nextMastery.stars > prevMastery.stars) {
      this.ctx.sound.play('upgrade');
      triggerHaptic([16, 18, 28], this.ctx.saveData.settings.hapticsEnabled);
      this.ctx.showNotice(
        `⭐ 「${recipe.nameZh}」晋升 ${nextMastery.tierLabelZh}！基础售价永久 +${Math.round(nextMastery.bonusPct * 100)}%`,
      );
      if (
        nextMastery.stars >= RECIPE_MASTERY_MAX_STARS &&
        areAllRecipesMaxMastered(this.ctx.saveData.recipeCookCounts)
      ) {
        this.ctx.unlockAchievement('culinary_mastery_legend');
      }
    }

    this.ctx.sound.play('cook_complete');
    if (bonusProc) {
      this.triggerThrottledKitchenHaptic(14);
    }
    const cauldron = this.ctx.activeLayout.obstacles.find((o) => o.id === 'station_cauldron');
    if (cauldron) {
      this.ctx.renderer.effects.spawnBurst({
        x: cauldron.x + cauldron.width / 2,
        y: cauldron.y + 18,
        color: bonusProc ? '#fb923c' : '#fef08a',
        count: bonusProc ? 16 : 10,
        speed: bonusProc ? 150 : 120,
        size: bonusProc ? 4.8 : 4,
        lifeSec: 0.5,
        shape: 'spark',
      });
      this.ctx.renderer.effects.spawnFloatingText({
        x: cauldron.x + cauldron.width / 2,
        y: cauldron.y - 18,
        text: bonusProc
          ? `🔥 冰火加锅 +1（共 ${batchQty} 碗）${recipe.visual.icon}！`
          : `+${batchQty} ${recipe.visual.icon} ${recipe.nameZh}`,
        color: bonusProc ? '#fb923c' : '#fef08a',
        isCrit: bonusProc,
        durationSec: bonusProc ? 1.15 : 0.9,
      });
    }
    this.ctx.markSnapshotDirty();
  }

  handleDishSeasoned(_seasonedCount: number, _remainingBags: number): void {
    this.ctx.kitchenCacheDirty = true;
    this.ctx.saveManager.markDirty();
    this.ctx.sound.play('season');
    const station = this.ctx.activeLayout.obstacles.find((o) => o.id === 'station_seasoning');
    if (station) {
      this.ctx.renderer.effects.spawnBurst({
        x: station.x + station.width / 2,
        y: station.y + 16,
        color: '#fbbf24',
        count: 12,
        speed: 135,
        size: 4.5,
        lifeSec: 0.48,
        shape: 'spark',
      });
      const spiceMult = getSeasoningMultiplier(this.ctx.effectiveStats.masterSpiceLevel);
      this.ctx.renderer.effects.spawnFloatingText({
        x: station.x + station.width / 2,
        y: station.y - 16,
        text: `✨ 撒秘制香料 · ${spiceMult}×售价！`,
        color: '#fde047',
        durationSec: 0.95,
      });
    }
    this.ctx.markSnapshotDirty();
  }

  handleDishServed(
    recipe: RecipeDef,
    goldEarned: number,
    seasoned: boolean = false,
    featured: boolean = false,
    isVip: boolean = false,
    vipSpiceGift: number = 0,
  ): void {
    this.ctx.saveData.currencies.gold += goldEarned;
    if (vipSpiceGift > 0) {
      this.ctx.saveData.seasoningBags += vipSpiceGift;
    }
    this.ctx.kitchenCacheDirty = true;
    this.ctx.saveManager.markDirty();
    this.ctx.sound.play('coin', isVip ? { pitchScale: 1.24 } : undefined);
    if (isVip) {
      this.ctx.sound.play('chest', { pitchScale: 1.18, volumeScale: 0.7 });
    }
    this.ctx.eventBus.emit('currency:changed', {
      currency: 'gold',
      delta: goldEarned,
      total: this.ctx.saveData.currencies.gold,
    });
    const counter = this.ctx.activeLayout.obstacles.find((o) => o.id === 'station_serving_counter');
    if (counter) {
      const special = seasoned || featured || isVip;
      this.ctx.renderer.effects.spawnBurst({
        x: counter.x + counter.width / 2,
        y: counter.y + 8,
        color: isVip ? '#facc15' : seasoned ? '#fbbf24' : featured ? '#fb923c' : '#fde047',
        count: isVip ? 26 : seasoned && featured ? 22 : special ? 16 : 10,
        speed: isVip ? 195 : special ? 165 : 135,
        size: isVip ? 5.5 : special ? 5 : 4,
        lifeSec: isVip ? 0.62 : 0.48,
        shape: isVip ? 'confetti' : 'spark',
      });
      const spiceMult = getSeasoningMultiplier(this.ctx.effectiveStats.masterSpiceLevel);
      const comboMult = Math.round(spiceMult * 1.5 * 10) / 10;
      const basePrefix =
        seasoned && featured
          ? `✨${comboMult}× `
          : seasoned
            ? `✨${spiceMult}× `
            : featured
              ? '🔥热门×1.5 '
              : '';
      const prefix = isVip ? `👑VIP×2 ${basePrefix}` : basePrefix;
      this.ctx.renderer.effects.spawnFloatingText({
        x: counter.x + counter.width / 2,
        y: counter.y - 16,
        text: `${prefix}+${goldEarned} 🪙 (${recipe.visual.icon})`,
        color: isVip ? '#fde047' : seasoned ? '#fbbf24' : featured ? '#fdba74' : '#fde047',
        durationSec: isVip ? 1.35 : special ? 1.15 : 1.0,
        isCrit: isVip,
      });
      if (vipSpiceGift > 0) {
        this.ctx.renderer.effects.spawnFloatingText({
          x: counter.x + counter.width / 2,
          y: counter.y - 42,
          text: `👑 贵宾回赠 +${vipSpiceGift} 🌶️ 香料袋！`,
          color: '#d8b4fe',
          durationSec: 1.4,
        });
      }
    }

    // Apply existing 3-star Gourmet Critic reputation tip (+30% gold on next 3 served dishes)
    if (this.ctx.saveData.criticReputationDishesRemaining > 0) {
      const repTip = Math.max(1, Math.round(goldEarned * CRITIC_REPUTATION_TIP_BONUS));
      this.ctx.saveData.currencies.gold += repTip;
      this.ctx.saveData.criticReputationDishesRemaining = Math.max(
        0,
        this.ctx.saveData.criticReputationDishesRemaining - 1,
      );
      this.ctx.saveManager.markDirty();
      this.ctx.eventBus.emit('currency:changed', {
        currency: 'gold',
        delta: repTip,
        total: this.ctx.saveData.currencies.gold,
      });
      if (counter) {
        this.ctx.renderer.effects.spawnFloatingText({
          x: counter.x + counter.width / 2 + 24,
          y: counter.y - 54,
          text: `⭐ 三星口碑 +${repTip} 🪙`,
          color: '#fde047',
          durationSec: 1.25,
        });
      }
    }

    // Progress visiting Gourmet Critic specialty order if this dish matches
    this.progressGourmetCriticOrder(recipe, counter);

    this.ctx.markSnapshotDirty();
  }

  progressGourmetCriticOrder(
    recipe: RecipeDef,
    counter?: { readonly x: number; readonly y: number; readonly width: number },
  ): void {
    const critic = this.ctx.saveData.gourmetCritic;
    if (!critic || !critic.active || critic.items.length === 0) return;

    const matchIdx = critic.items.findIndex(
      (item) => item.recipeId === recipe.id && item.deliveredCount < item.requiredCount,
    );
    if (matchIdx === -1) return;

    const updatedItems = critic.items.map((item, idx) =>
      idx === matchIdx
        ? {
            ...item,
            deliveredCount: Math.min(item.requiredCount, item.deliveredCount + 1),
          }
        : item,
    );
    const updatedItem = updatedItems[matchIdx]!;
    const allComplete = updatedItems.every((item) => item.deliveredCount >= item.requiredCount);

    const fxX = counter ? counter.x + counter.width + 44 : 420;
    const fxY = counter ? counter.y + 4 : 430;

    if (!allComplete) {
      this.ctx.saveData.gourmetCritic = {
        ...critic,
        items: updatedItems,
      };
      this.ctx.invalidateDerivedCaches({ critic: true });
      this.ctx.saveManager.markDirty();
      this.ctx.renderer.effects.spawnFloatingText({
        x: fxX,
        y: fxY - 26,
        text: `🎩 评鉴 ${recipe.nameZh} ${updatedItem.deliveredCount}/${updatedItem.requiredCount}`,
        color: '#fde68a',
        durationSec: 1.35,
      });
      return;
    }

    // 3-Star Gourmet Critic Review Completed! (Strictly 0 Red Gems to protect Skill Tree economy)
    const highestOrder = getHighestUnlockedBiomeOrder(this.ctx.saveData.unlockedBiomes);
    const reward = computeGourmetCriticReward({
      items: updatedItems,
      dishPriceMult: this.ctx.effectiveStats.dishPriceMult,
      recipeCookCounts: this.ctx.saveData.recipeCookCounts,
      highestBiomeOrder: highestOrder,
    });

    this.ctx.saveData.currencies.gold += reward.gold;
    this.ctx.saveData.currencies.greenGems += reward.greenGems;
    this.ctx.saveData.seasoningBags += reward.spiceBags;
    this.ctx.saveData.criticReputationDishesRemaining = reward.reputationDishes;
    this.ctx.saveData.criticReviewsCompleted += 1;
    if (this.ctx.saveData.criticReviewsCompleted >= CRITIC_LEGEND_REQUIRED_REVIEWS) {
      this.ctx.unlockAchievement('critic_legend');
    }

    const day = Math.max(1, this.ctx.saveData.businessDay);
    this.ctx.saveData.gourmetCritic = {
      ...critic,
      active: false,
      items: updatedItems,
      nextEligibleDay: day + CRITIC_COOLDOWN_DAYS,
    };
    this.ctx.criticCelebrateTimerSec = 6.0;
    this.ctx.kitchenCacheDirty = true;
    this.ctx.invalidateDerivedCaches({ critic: true, skills: true });
    this.ctx.saveManager.markDirty();

    this.ctx.eventBus.emit('currency:changed', {
      currency: 'gold',
      delta: reward.gold,
      total: this.ctx.saveData.currencies.gold,
    });
    this.ctx.eventBus.emit('currency:changed', {
      currency: 'greenGems',
      delta: reward.greenGems,
      total: this.ctx.saveData.currencies.greenGems,
    });

    this.ctx.sound.play('result_victory');
    triggerHaptic([24, 24, 52], this.ctx.saveData.settings.hapticsEnabled);
    this.ctx.renderer.effects.spawnShockwave({
      x: fxX,
      y: fxY,
      radius: 120,
      color: '#fbbf24',
      durationSec: 0.55,
    });
    this.ctx.renderer.effects.spawnBurst({
      x: fxX,
      y: fxY,
      color: '#fde047',
      count: 34,
      speed: 210,
      size: 5.5,
      lifeSec: 0.78,
      shape: 'confetti',
    });
    this.ctx.renderer.effects.spawnFloatingText({
      x: fxX,
      y: fxY - 40,
      text: `⭐⭐⭐ 满星评鉴！+${reward.gold}🪙 +${reward.spiceBags}🌶️ +${reward.greenGems}绿宝石`,
      color: '#fde047',
      isCrit: true,
      durationSec: 2.1,
      iconUrl: getCurrencySpriteUrl('greenGems'),
    });
    const permPct = Math.round(
      getCriticPermanentPriceBonus(this.ctx.saveData.criticReviewsCompleted) * 100,
    );
    const tipPct = Math.round(reward.reputationTipBonus * 100);
    this.ctx.showNotice(
      `🎩 美食评论家满星评鉴！获 +${reward.gold} 金币 · +${reward.spiceBags} 秘制香料 · +${reward.greenGems} 绿宝石 · 接下来 ${reward.reputationDishes} 碗享 +${tipPct}% 口碑小费（永久售价 +${permPct}%）！`,
    );
  }

  syncGourmetCriticVisit(): void {
    const day = Math.max(1, this.ctx.saveData.businessDay);
    const existing = this.ctx.saveData.gourmetCritic;

    if (existing?.active) {
      // Stays patiently across CRITIC_STAY_DAYS full business days (arrivedDay .. expiresAfterDay)
      if (day <= existing.expiresAfterDay) {
        return;
      }
      // Expired naturally -> zero penalty, enters cooldown
      this.ctx.saveData.gourmetCritic = {
        ...existing,
        active: false,
        nextEligibleDay: day + CRITIC_COOLDOWN_DAYS,
      };
      this.ctx.invalidateDerivedCaches({ critic: true });
      this.ctx.saveManager.markDirty();
      return;
    }

    const nextEligibleDay = existing?.nextEligibleDay ?? 0;
    if (
      canGourmetCriticArrive({
        businessDay: day,
        unlockedRecipeCount: this.ctx.saveData.unlockedRecipes.length,
        nextEligibleDay,
      })
    ) {
      const rolled = rollGourmetCriticOrder({
        visitSeq: (existing?.visitSeq ?? 0) + 1,
        businessDay: day,
        unlockedRecipes: this.ctx.saveData.unlockedRecipes,
        unlockedBiomes: this.ctx.saveData.unlockedBiomes,
        inventory: this.ctx.saveData.inventory,
      });
      if (rolled) {
        this.ctx.saveData.gourmetCritic = rolled;
        this.ctx.invalidateDerivedCaches({ critic: true });
        this.ctx.saveManager.markDirty();
        this.ctx.showNotice(
          `🎩 美食评论家到访厨房！本次停留 ${CRITIC_STAY_DAYS} 个营业日，完成双菜品鉴可获丰厚赏金与三星口碑`,
        );
      }
    }
  }

  rollFeaturedRecipe(): void {
    const unlocked = this.ctx.saveData.unlockedRecipes.filter((id) => RECIPES_BY_ID.has(id));
    // Activate "Today's Featured Dish" once the menu has at least 2 recipes so players make an actual choice
    if (unlocked.length < 2) {
      this.ctx.featuredRecipeId = null;
      return;
    }
    const preferredBiome = this.ctx.lastRunSummary?.biomeId ?? this.ctx.saveData.selectedBiomeId;
    const sameBiome = unlocked.filter((id) => RECIPES_BY_ID.get(id)?.biomeId === preferredBiome);
    const pool = sameBiome.length > 0 ? sameBiome : unlocked;
    const nonRepeat = pool.filter((id) => id !== this.ctx.featuredRecipeId);
    const candidates = nonRepeat.length > 0 ? nonRepeat : pool;
    const pickIndex = Math.floor(Math.random() * candidates.length);
    this.ctx.featuredRecipeId = candidates[pickIndex] ?? candidates[0] ?? null;
  }
}
