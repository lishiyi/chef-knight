import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  BIOME_SET_DAMAGE_BONUS,
  BIOME_SET_PRICE_BONUS,
  BIOME_SET_TIME_BONUS_SEC,
  ELITE_TROPHY_PITY_GUARANTEE,
  TROPHIES,
} from '../src/data/collectibles';
import { CRITIC_STAY_DAYS } from '../src/data/critic';
import { RECIPE_MASTERY_TIERS, RECIPES } from '../src/data/recipes';
import { BIOMES } from '../src/data/stages';
import { MAX_SIDE_ROOMS_PER_LAYER, MIN_SIDE_ROOMS_PER_LAYER } from '../src/game/core/EngineTypes';
import { DEBUG_URL, SCREENSHOT_DIR, setViewportAndWait, walkUntilInteractPrompt } from './helpers';

test.describe('Kitchen Systems: VIP, Curios, Trophies, Weapons, Critic & Synergies', () => {
  test('renders VIP Royal Gourmet Goblin, Random Dungeon Curios, and Bestiary ledger cleanly', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(DEBUG_URL);
    await page.getByTestId('title-enter-btn').click();
    await page.getByTestId('intro-comic-start-btn').click();

    // 1) Verify Business Day plaque starts at Day 1 in Top-Left above Gold, spawn VIP Royal Gourmet Goblin & screenshot
    const businessDayPlaque = page.getByTestId('hud-business-day');
    await expect(businessDayPlaque).toContainText('营业第 1 天');
    const dayBox = await businessDayPlaque.boundingBox();
    const goldBox = await page.getByTestId('hud-gold').boundingBox();
    expect(dayBox).not.toBeNull();
    expect(goldBox).not.toBeNull();
    expect(dayBox!.x).toBeLessThan(120);
    expect(dayBox!.y).toBeLessThan(goldBox!.y);

    await page.keyboard.press('Backquote');
    await page.getByTestId('debug-spawn-vip').click();
    await page.keyboard.press('Backquote');
    if (SCREENSHOT_DIR) {
      await page.waitForTimeout(450);
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_vip_customer.png') });
    }

    // 2) Enter dungeon, freeze timer for CI screenshot stability, spawn Random Curio & screenshot, then trigger Blessing and assert ui-notice never overlaps top status strip
    await page.keyboard.press('Backquote');
    await page.getByTestId('debug-biome-fungal_foyer').click();
    await page.getByRole('button', { name: /冻结倒计时: 关/ }).click();
    await page.getByTestId('debug-spawn-curio').click();
    await page.keyboard.press('Backquote');
    await expect(page.getByTestId('dungeon-status-strip')).toBeVisible();
    // Verify multi-room minimap always shows hub + 1–4 side rooms and never overlaps status strip
    const minimap = page.getByTestId('hud-dungeon-minimap');
    await expect(minimap).toBeVisible();
    await expect(page.getByTestId('hud-current-room-label')).toContainText('主战厅');
    const roomCount = await minimap.locator('[data-testid^="minimap-room-"]').count();
    expect(roomCount).toBeGreaterThanOrEqual(1 + MIN_SIDE_ROOMS_PER_LAYER);
    expect(roomCount).toBeLessThanOrEqual(1 + MAX_SIDE_ROOMS_PER_LAYER);
    const minimapBox = await minimap.boundingBox();
    const stripBoxBefore = await page.getByTestId('dungeon-status-strip').boundingBox();
    expect(minimapBox).not.toBeNull();
    expect(stripBoxBefore).not.toBeNull();
    expect(minimapBox!.x).toBeGreaterThanOrEqual(stripBoxBefore!.x + stripBoxBefore!.width - 2);
    if (SCREENSHOT_DIR) {
      await page.waitForTimeout(350);
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_dungeon_curio.png') });
    }

    // Trigger a blessing choice, pick the first card, and verify the "获得灶火祝福" notice clears dungeon-status-strip
    await page.keyboard.press('Backquote');
    await page.getByTestId('debug-open-blessing').click();
    await page.keyboard.press('Backquote');
    await expect(page.getByTestId('blessing-modal')).toBeVisible();
    await page.getByTestId('blessing-modal').locator('button').first().click();
    await expect(page.getByTestId('blessing-modal')).toBeHidden();
    const dungeonNotice = page.getByTestId('ui-notice');
    await expect(dungeonNotice).toBeVisible();
    await expect(dungeonNotice).toContainText('获得灶火祝福');
    const noticeBox = await dungeonNotice.boundingBox();
    const statusStripBox = await page.getByTestId('dungeon-status-strip').boundingBox();
    expect(noticeBox).not.toBeNull();
    expect(statusStripBox).not.toBeNull();
    expect(noticeBox!.y).toBeGreaterThan(statusStripBox!.y + statusStripBox!.height + 40);
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_dungeon_notice_clear.png') });
    }

    // Summon a Carnivorous Plant right next to Chef Knight & capture its fang-vine telegraph decal + ! crest
    await page.keyboard.press('Backquote');
    await page.getByRole('button', { name: /无敌锁血: 关/ }).click();
    await page.getByRole('button', { name: /\+ 召唤食人花/ }).click();
    await page.keyboard.press('Backquote');
    if (SCREENSHOT_DIR) {
      await page.waitForTimeout(380);
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_carnivorous_telegraph.png') });
    }

    // Advance to Layer 4 first, then spawn & defeat mobs + Boss so the 1.45s victorySettleTimerSec settles cleanly without racing debug clicks
    await page.keyboard.press('Backquote');
    await page.getByRole('button', { name: /\+200 🪙/ }).click();
    await page.getByRole('button', { name: /跳下一层/ }).click();
    await page.getByRole('button', { name: /跳下一层/ }).click();
    await page.getByRole('button', { name: /跳下一层/ }).click();
    await page.getByRole('button', { name: /\+ 召唤蘑菇/ }).click();
    await page.getByTestId('debug-spawn-boss').click();
    await page.getByRole('button', { name: /一键清屏/ }).click();
    await page.keyboard.press('Backquote');

    // Verify ResultScreen settles automatically after Boss defeat and only offers Return to Kitchen (no Retry/Continue Expedition)
    const resultScreen = page.getByTestId('result-screen');
    await expect(resultScreen).toBeVisible();
    await expect(resultScreen.getByRole('button', { name: /出征|再来一局/ })).toHaveCount(0);
    // Regression guard for IMG_9202.PNG: zero floating InventoryBar or mobile-kitchen-pill-row on Result screen!
    await expect(page.getByTestId('inventory-toggle-btn')).toHaveCount(0);
    await expect(page.getByTestId('mobile-kitchen-pill-row')).toHaveCount(0);
    // Phase 3B.7: Skill upgrades and quest claims happen strictly in the Kitchen (no quick buttons on Result screen)
    await expect(page.getByTestId('result-quick-skills')).toHaveCount(0);
    await expect(page.getByTestId('result-quick-quests')).toHaveCount(0);
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_result_kitchen_only.png') });
    }

    await resultScreen.getByRole('button', { name: /返回厨房煮菜/ }).click();
    await expect(resultScreen).toBeHidden();
    await expect(page.getByTestId('hud-business-day')).toContainText('营业第 2 天');
    // Harvest Rush is now skill-gated (bottom_harvest_rush) and never auto-starts before unlocking
    await expect(page.getByTestId('hud-harvest-rush-badge')).toHaveCount(0);
    await expect(page.getByTestId('cauldron-harvest-rush-btn')).toHaveCount(0);

    // Phase 3B.6: Clearing Biome 1 queues butcher_cleaver and celebrates with WeaponUnlockModal on Kitchen return!
    const weaponUnlockModal = page.getByTestId('weapon-unlock-modal');
    await expect(weaponUnlockModal).toBeVisible();
    await expect(weaponUnlockModal).toContainText('秘银斩骨重刀');
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_weapon_unlock_modal.png') });
    }
    await page.getByTestId('weapon-unlock-equip-btn').click();
    await expect(weaponUnlockModal).toBeHidden();
    await expect(page.getByTestId('hud-weapon-plaque')).toHaveCount(0);
    await page.getByTestId('hud-trophy-cabinet-btn').click();
    await page.getByTestId('cabinet-tab-weapons').click();
    await expect(page.getByTestId('equip-weapon-btn-butcher_cleaver')).toContainText(
      '当前正在使用',
    );
    await page.getByTestId('trophy-cabinet-close-btn').click();

    // 3) Open Honor Ledger -> Bestiary tab and verify Boss + Monster entries render with loaded sprites
    await page.getByTestId('hud-achievements-btn').click();
    await expect(page.getByTestId('achievements-modal')).toBeVisible();
    await page.getByTestId('honor-tab-bestiary').click();
    const bestiaryPanel = page.getByTestId('bestiary-panel');
    await expect(bestiaryPanel).toBeVisible();
    await expect(page.getByTestId('bestiary-boss-boss_mushroom_king')).toContainText('巨伞菌菇王');
    await expect
      .poll(async () =>
        bestiaryPanel.locator('img').evaluateAll(
          (imgs) =>
            imgs.length >= 24 &&
            imgs.every((el) => {
              const img = el as HTMLImageElement;
              return img.complete && img.naturalWidth > 0;
            }),
        ),
      )
      .toBe(true);
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_bestiary.png') });
    }
    await page.getByTestId('honor-tab-intro').click();
    await expect(page.getByTestId('intro-comic-panel')).toBeVisible();
    await page.getByTestId('honor-replay-intro-btn').click();
    await expect(page.getByTestId('intro-comic-modal')).toBeVisible();
    await page.getByTestId('intro-comic-start-btn').click();
    await expect(page.getByTestId('intro-comic-modal')).toBeHidden();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('unlocks Kitchen Reunion Feast plaque after clearing all 8 biomes, consumes rare T3 ingredients, and opens replayable EndingModal', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.addInitScript(() => {
      const seeded = {
        version: 4,
        updatedAtIso: new Date().toISOString(),
        currencies: { gold: 50000, greenGems: 20, redGems: 5 },
        inventory: {
          spider_egg: 1,
          squid_ink: 1,
          golden_pineapple: 1,
          spicy_pepperoni: 1,
          dragon_spice: 1,
          arctic_salmon: 1,
          amber_vintage: 1,
          moonlight_egg: 1,
        },
        cookedDishes: {},
        seasoningBags: 0,
        seasonedDishCount: 0,
        unlockedBiomes: [
          'fungal_foyer',
          'seafood_sewers',
          'juicy_jungle',
          'candy_caverns',
          'sizzling_volcano',
          'frostbite_freezer',
          'amber_honey_cellar',
          'starlight_royal_kitchen',
        ],
        clearedBiomes: [
          'fungal_foyer',
          'seafood_sewers',
          'juicy_jungle',
          'candy_caverns',
          'sizzling_volcano',
          'frostbite_freezer',
          'amber_honey_cellar',
          'starlight_royal_kitchen',
        ],
        selectedBiomeId: 'starlight_royal_kitchen',
        unlockedRecipes: ['mushroom_soup', 'tomato_broth'],
        selectedRecipeId: 'mushroom_soup',
        skillLevels: { top_sharp_spatula: 1 },
        activeQuests: [],
        unlockedAchievements: [],
        enemyKillCounts: {},
        bossKillCounts: {},
        biomeBestRecords: {},
        totalRunsCompleted: 42,
        businessDay: 43,
        introSeen: true,
        endingSeen: false,
        lateTierNoticeSeen: true,
        settings: { locale: 'zh', autoAttack: true, muted: true },
      };
      window.localStorage.setItem('chef_knight_save_v1', JSON.stringify(seeded));
    });

    await page.goto(DEBUG_URL);
    await page.getByTestId('title-enter-btn').click();
    await expect(page.getByTestId('hud-skill-tree-btn')).toBeVisible();

    // Verify Kitchen Reunion Feast button appears ready to host
    const feastBtn = page.getByTestId('hud-reunion-feast-btn');
    await expect(feastBtn).toBeVisible();
    await expect(feastBtn).toContainText('烹制终极团圆宴');

    // Click to host -> opens EndingModal with biome-count-agnostic caption
    await feastBtn.click();
    const endingModal = page.getByTestId('ending-modal');
    await expect(endingModal).toBeVisible();
    await expect(endingModal).toContainText('1. 满载地牢奇珍食材');

    // Continue endless -> closes modal, top-bar Reunion Feast button retires cleanly into Honor Ledger -> Reunion Ending tab
    await endingModal.getByRole('button', { name: /继续无限游玩/ }).click();
    await expect(endingModal).toBeHidden();
    await expect(feastBtn).toBeHidden();

    // Open Honor Ledger -> Reunion Ending tab -> Replay EndingModal for free!
    await page.getByTestId('hud-achievements-btn').click();
    await expect(page.getByTestId('achievements-modal')).toBeVisible();
    await page.getByTestId('honor-tab-reunion').click();
    await expect(page.getByTestId('reunion-ending-panel')).toBeVisible();
    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, 'e2e_honor_reunion_tab.png'),
      });
    }
    await page.getByTestId('honor-replay-ending-btn').click();
    await expect(endingModal).toBeVisible();
    await endingModal.getByRole('button', { name: /继续无限游玩/ }).click();
    await expect(endingModal).toBeHidden();

    expect(pageErrors).toEqual([]);
  });

  test('displays Kitchen Trophy Cabinet with miniature WebPs, TrophyCabinetModal 24-slot museum, and 1-3 star Recipe Mastery frames', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.addInitScript(() => {
      const seeded = {
        version: 3,
        updatedAtIso: new Date().toISOString(),
        currencies: { gold: 8000, greenGems: 15, redGems: 4 },
        inventory: { mushroom: 12, tomato: 10, spider_egg: 6 },
        cookedDishes: {},
        seasoningBags: 2,
        seasonedDishCount: 0,
        unlockedBiomes: ['fungal_foyer', 'seafood_sewers', 'juicy_jungle'],
        clearedBiomes: ['fungal_foyer'],
        selectedBiomeId: 'fungal_foyer',
        unlockedRecipes: ['mushroom_soup', 'tomato_broth', 'fungal_skillet', 'arachnid_omelette'],
        selectedRecipeId: 'arachnid_omelette',
        skillLevels: { top_sharp_spatula: 2, left_seasoning_station: 1 },
        activeQuests: [],
        unlockedAchievements: [],
        enemyKillCounts: {},
        bossKillCounts: { boss_mushroom_king: 2 },
        biomeBestRecords: {},
        collectedTrophies: {
          trophy_mushroom: 2,
          trophy_tomato: 1,
          trophy_spider_eggs: 1,
          trophy_boss_mushroom_king: 1,
          trophy_boss_kraken_chef: 1,
          trophy_boss_ember_wyrm: 1,
        },
        trophyPityCounts: {
          trophy_sewer_prawn: 8,
        },
        recipeCookCounts: {
          mushroom_soup: 612,
          tomato_broth: 215,
          fungal_skillet: 58,
          arachnid_omelette: 12,
          tropical_feast_platter: 650,
          chilled_melon_sorbet: 220,
        },
        totalRunsCompleted: 14,
        businessDay: 15,
        introSeen: true,
        endingSeen: false,
        lateTierNoticeSeen: false,
        settings: { locale: 'zh', autoAttack: true, muted: true },
      };
      window.localStorage.setItem('chef_knight_save_v1', JSON.stringify(seeded));
    });

    await page.goto(DEBUG_URL);
    await page.getByTestId('title-enter-btn').click();
    await expect(page.getByTestId('hud-trophy-cabinet-btn')).toBeVisible();
    // Trophy Cabinet button stays compact without trailing 6/24 numeric badge
    await expect(page.getByTestId('hud-trophy-cabinet-btn')).toHaveText('展示柜');
    // Verify spice bag count displays pure number without '×' prefix
    await expect(page.getByTestId('hud-spice-bags')).toHaveText('2');
    await page.waitForLoadState('networkidle');

    // 1) Capture Kitchen with Trophy Cabinet centerpiece + compact currency bar + 6 miniature trophies
    if (SCREENSHOT_DIR) {
      await page.waitForTimeout(450);
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, 'e2e_kitchen_trophy_cabinet.png'),
      });
    }

    // 2) Open TrophyCabinetModal and verify all 24 WebP trophy sprites load & ONLY the 1 completed 4/4 biome activates set bonuses (+5% basic DMG / +2% / +1s)
    await page.getByTestId('hud-trophy-cabinet-btn').click();
    const cabinetModal = page.getByTestId('trophy-cabinet-modal');
    await expect(cabinetModal).toBeVisible();
    await expect(page.getByTestId('trophy-shelf-fungal_foyer')).toHaveAttribute(
      'data-complete',
      'true',
    );
    const expectedDamagePctText = (BIOME_SET_DAMAGE_BONUS * 100).toFixed(1).replace(/\.0$/, '');
    const expectedPricePctText = Math.round(BIOME_SET_PRICE_BONUS * 100);
    await expect(page.getByTestId('trophy-cabinet-bonuses')).toContainText(
      `普攻伤害 +${expectedDamagePctText}%`,
    );
    await expect(page.getByTestId('trophy-cabinet-bonuses')).toContainText(
      `全菜售价 +${expectedPricePctText}%`,
    );
    await expect(page.getByTestId('trophy-cabinet-bonuses')).toContainText(
      `+${BIOME_SET_TIME_BONUS_SEC}s`,
    );
    await expect(page.getByTestId('trophy-cabinet-bonuses')).toContainText(`1/${BIOMES.length}`);
    const seafoodTrophyCount = TROPHIES.filter((t) => t.biomeId === 'seafood_sewers').length;
    await expect(page.getByTestId('trophy-shelf-seafood_sewers')).not.toContainText(
      `集齐 ${seafoodTrophyCount}/${seafoodTrophyCount}`,
    );

    // Verify all WebP trophy images decode cleanly
    const expectedTrophyCount = TROPHIES.length;
    await expect
      .poll(async () =>
        cabinetModal.locator('[data-testid^="trophy-slot-"] img').evaluateAll(
          (imgs, total) =>
            imgs.length === total &&
            imgs.every((el) => {
              const img = el as HTMLImageElement;
              return img.complete && img.naturalWidth > 0;
            }),
          expectedTrophyCount,
        ),
      )
      .toBe(true);

    // Click an uncollected trophy to inspect raised pity progress, then click a collected boss trophy
    await page.getByTestId('trophy-slot-trophy_sewer_prawn').click();
    await expect(page.getByTestId('trophy-cabinet-detail')).toContainText(
      `8/${ELITE_TROPHY_PITY_GUARANTEE}`,
    );
    await page.getByTestId('trophy-slot-trophy_boss_ember_wyrm').click();
    await expect(page.getByTestId('trophy-cabinet-detail')).toContainText('赤焰龙王心晶');

    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, 'e2e_trophy_cabinet_modal.png'),
      });
    }

    // Switch to the integrated 6-Weapon Arsenal tab (⚔️ 兵器架), verify all 6 weapon sprites load & equip Butcher Cleaver
    await page.getByTestId('cabinet-tab-weapons').click();
    await expect(page.getByTestId('weapon-arsenal-panel')).toBeVisible();
    await expect
      .poll(async () =>
        page
          .getByTestId('weapon-arsenal-panel')
          .locator('img')
          .evaluateAll(
            (imgs) =>
              imgs.length === 6 &&
              imgs.every((el) => {
                const img = el as HTMLImageElement;
                return img.complete && img.naturalWidth > 0;
              }),
          ),
      )
      .toBe(true);
    await page.getByTestId('equip-weapon-btn-butcher_cleaver').click();
    await expect(page.getByTestId('weapon-card-butcher_cleaver')).toContainText('已装备');
    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, 'e2e_weapon_arsenal.png'),
      });
    }

    await page.getByTestId('trophy-cabinet-close-btn').click();
    await expect(cabinetModal).toBeHidden();

    // 3) Open Cookbook and verify 3★ Gold (612), 2★ Silver (215), 1★ Bronze (58), and 0★ (12) mastery frames & badges
    const [mastery1, mastery2, mastery3] = RECIPE_MASTERY_TIERS;
    await page.getByTestId('hud-cooking-btn').click();
    await expect(page.getByTestId('cooking-modal')).toBeVisible();
    await expect(page.getByTestId('recipe-card-mushroom_soup')).toHaveAttribute(
      'data-mastery-stars',
      '3',
    );
    await expect(page.getByTestId('recipe-mastery-badge-mushroom_soup')).toContainText(
      `★★★ +${Math.round(mastery3!.bonusPct * 100)}%`,
    );
    await expect(page.getByTestId('recipe-card-tomato_broth')).toHaveAttribute(
      'data-mastery-stars',
      '2',
    );
    await expect(page.getByTestId('recipe-mastery-badge-tomato_broth')).toContainText(
      `★★ +${Math.round(mastery2!.bonusPct * 100)}%`,
    );
    await expect(page.getByTestId('recipe-card-fungal_skillet')).toHaveAttribute(
      'data-mastery-stars',
      '1',
    );
    await expect(page.getByTestId('recipe-mastery-badge-fungal_skillet')).toContainText(
      `★ +${Math.round(mastery1!.bonusPct * 100)}%`,
    );
    await expect(page.getByTestId('recipe-card-arachnid_omelette')).toHaveAttribute(
      'data-mastery-stars',
      '0',
    );

    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, 'e2e_cooking_mastery.png'),
      });
    }

    // 3b) Switch viewport to mobile landscape 844x390 and assert title/price rows NEVER wrap even with 3★ + featured ×1.5!
    await setViewportAndWait(page, 844, 390);
    const fungalRecipeCount = RECIPES.filter((r) => r.biomeId === 'fungal_foyer').length;
    const mobileCookbookMetrics = await page
      .locator('[data-testid^="recipe-card-"]')
      .evaluateAll((cards) =>
        cards.map((card) => {
          const r = card.getBoundingClientRect();
          const titleRow = card.querySelector('[data-testid^="recipe-title-row-"]');
          const priceRow = card.querySelector('[data-testid^="recipe-price-row-"]');
          return {
            height: r.height,
            bottom: r.bottom,
            titleH: titleRow ? titleRow.getBoundingClientRect().height : 0,
            priceH: priceRow ? priceRow.getBoundingClientRect().height : 0,
          };
        }),
      );
    expect(mobileCookbookMetrics.length).toBe(fungalRecipeCount);
    const mHeights = mobileCookbookMetrics.map((m) => m.height);
    expect(Math.max(...mHeights) - Math.min(...mHeights)).toBeLessThanOrEqual(2);
    for (const m of mobileCookbookMetrics) {
      expect(m.titleH).toBeLessThanOrEqual(24);
      expect(m.priceH).toBeLessThanOrEqual(24);
      expect(m.bottom).toBeLessThanOrEqual(390);
    }
    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, 'e2e_mobile_cooking_mastery.png'),
      });
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.getByTestId('cooking-modal-close-btn').click();

    // 4) Enter Biome 2 Seafood Sewers to verify pure chef-hat HP (no numbers), WebP sewer trap, mirrored doors, and translucent Boss bar
    await page.keyboard.press('Backquote');
    await page.getByTestId('debug-biome-seafood_sewers').click();
    await page.getByTestId('debug-spawn-boss').click();
    await page.keyboard.press('Backquote');
    await expect(page.getByTestId('hud-boss-bar')).toBeVisible();
    // Dungeon HP bar displays pure chef hats with ZERO numeric text
    await expect(page.getByTestId('hud-hp')).toHaveText('');
    if (SCREENSHOT_DIR) {
      await page.waitForTimeout(1150);
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, 'e2e_sewer_trap.png'),
      });
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('renders Phase 2D Blessing Synergy resonance & 3-day Kitchen Gourmet Critic across desktop and mobile', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.addInitScript(() => {
      const save = {
        version: 1,
        updatedAtIso: new Date().toISOString(),
        currencies: { gold: 1200, greenGems: 10, redGems: 2 },
        inventory: { mushroom: 42, tomato: 35 },
        cookedDishes: { mushroom_soup: 18, tomato_broth: 14 },
        seasoningBags: 1,
        seasonedDishCount: 0,
        unlockedBiomes: ['fungal_foyer', 'seafood_sewers'],
        clearedBiomes: ['fungal_foyer'],
        selectedBiomeId: 'fungal_foyer',
        unlockedRecipes: ['mushroom_soup', 'tomato_broth', 'fungal_skillet', 'garlic_shrimp_bowl'],
        selectedRecipeId: 'mushroom_soup',
        skillLevels: { left_seasoning_station: 1 },
        activeQuests: [],
        unlockedAchievements: [],
        totalRunsCompleted: 3,
        businessDay: 4,
        introSeen: true,
        endingSeen: false,
        lateTierNoticeSeen: false,
        enemyKillCounts: {},
        bossKillCounts: {},
        biomeBestRecords: {},
        collectedTrophies: {},
        trophyPityCounts: {},
        recipeCookCounts: {},
        gourmetCritic: null,
        criticReputationDishesRemaining: 0,
        criticReviewsCompleted: 0,
      };
      window.localStorage.setItem('chef_knight_save_v1', JSON.stringify(save));
    });

    await page.goto(DEBUG_URL);
    await page.getByTestId('title-enter-btn').click();

    // 1) Day 4 Kitchen: Gourmet Critic arrives automatically with 4-day stay & 0 Red Gems reward
    const criticCard = page.getByTestId('gourmet-critic-card');
    await expect(criticCard).toBeVisible();
    await expect(page.getByTestId('gourmet-critic-days')).toContainText(
      `候场剩余 ${CRITIC_STAY_DAYS} 天`,
    );
    await expect(criticCard).toContainText('满星赏');
    await expect(criticCard).not.toContainText('♦️');

    // Top-left weapon plaque removed (weapons accessible via Kitchen Weapon Rack station & Trophy Cabinet tab)
    await expect(page.getByTestId('hud-weapon-plaque')).toHaveCount(0);
    await page.getByTestId('hud-trophy-cabinet-btn').click();
    await expect(page.getByTestId('trophy-cabinet-modal')).toBeVisible();
    await page.getByTestId('cabinet-tab-weapons').click();
    await expect(page.getByTestId('weapon-card-iron_spatula')).toBeVisible();
    await page.getByTestId('trophy-cabinet-close-btn').click();
    await expect(page.getByTestId('trophy-cabinet-modal')).toBeHidden();

    // Desktop bottom-left Ingredient Basket starts collapsed so it never blocks vision, expands on click
    const desktopInvToggle = page.getByTestId('inventory-toggle-btn');
    await expect(desktopInvToggle).toBeVisible();
    await expect(desktopInvToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('inventory-popover')).toHaveCount(0);
    await desktopInvToggle.click();
    await expect(desktopInvToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('inventory-popover')).toBeVisible();
    await expect(page.getByTestId('inv-mushroom')).toBeVisible();
    await expect(page.getByTestId('inv-tomato')).toBeVisible();
    await page.getByTestId('inventory-close-btn').click();
    await expect(page.getByTestId('inventory-popover')).toHaveCount(0);

    if (SCREENSHOT_DIR) {
      await page.waitForTimeout(350);
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, 'e2e_kitchen_critic.png'),
      });
    }

    // 2) Mobile landscape 844x390: Kitchen top bar fits 100% without horizontal scrolling, and wide InventoryBar + Critic toggle NEVER overlap!
    await setViewportAndWait(page, 844, 390);
    const topBarOverflow = await page.getByTestId('kitchen-top-actions').evaluate((el) => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    }));
    expect(topBarOverflow.scrollWidth).toBeLessThanOrEqual(topBarOverflow.clientWidth + 1);
    await expect(page.getByTestId('hud-weapon-plaque')).toHaveCount(0);
    const invToggle = page.getByTestId('inventory-toggle-btn');
    const mobileToggle = page.getByTestId('gourmet-critic-mobile-toggle');
    await expect(invToggle).toBeVisible();
    await expect(mobileToggle).toBeVisible();
    const invBox = await invToggle.boundingBox();
    const toggleBox = await mobileToggle.boundingBox();
    expect(invBox).not.toBeNull();
    expect(toggleBox).not.toBeNull();
    // P0 regression: wide cooked-dish InventoryBar pill NEVER overlaps Gourmet Critic pill (strict gap >= 4px)
    expect(invBox!.x + invBox!.width).toBeLessThanOrEqual(toggleBox!.x - 4);
    // Sits in top-center open wall zone, completely clear of right-side Dungeon Archway (x >= 680)
    expect(toggleBox!.x + toggleBox!.width).toBeLessThan(665);
    await mobileToggle.click();
    await expect(criticCard).toBeVisible();
    const mBox = await criticCard.boundingBox();
    expect(mBox).not.toBeNull();
    expect(mBox!.x + mBox!.width).toBeLessThanOrEqual(844);
    expect(mBox!.y + mBox!.height).toBeLessThanOrEqual(390);
    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, 'e2e_mobile_critic.png'),
      });
    }
    await setViewportAndWait(page, 1280, 720);

    // 3) Enter Dungeon (Day 4 -> Day 5), open Synergy Blessing Offer, verify gleaming match badge
    await page.keyboard.press('Backquote');
    await page.getByTestId('debug-biome-fungal_foyer').click();
    await page.getByTestId('debug-open-synergy').click();
    await page.keyboard.press('Backquote');

    await expect(page.getByTestId('blessing-modal')).toBeVisible();
    const synBadge = page.getByTestId('blessing-synergy-match-badge');
    await expect(synBadge).toBeVisible();
    await expect(synBadge).toContainText('烈火连斩');
    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, 'e2e_synergy_modal.png'),
      });
    }

    // 4) Pick synergy partner -> triggers Synergy Awakening Toast + Active Synergy HUD pill
    await page.getByTestId('blessing-card-0').click();
    await expect(page.getByTestId('blessing-modal')).toBeHidden();
    await expect(page.getByTestId('synergy-toast')).toBeVisible();
    await expect(page.getByTestId('synergy-toast')).toContainText('烈火连斩');
    await expect(page.getByTestId('hud-active-synergy')).toBeVisible();
    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, 'e2e_synergy_active.png'),
      });
    }

    // 5) Settle dungeon and return to Kitchen -> verify Gourmet Critic is STILL waiting (2 days left!)
    await page.keyboard.press('Backquote');
    await page.getByTestId('debug-force-timeout').click();
    await page.keyboard.press('Backquote');
    await expect(page.getByTestId('result-screen')).toBeVisible();
    await page.getByRole('button', { name: /返回厨房/ }).click();

    await expect(page.getByTestId('gourmet-critic-card')).toBeVisible();
    await expect(page.getByTestId('gourmet-critic-days')).toContainText(
      `候场剩余 ${CRITIC_STAY_DAYS - 1} 天`,
    );

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('unlocks Blazing Rush Hearth + Ember Charcoal Mastery, gates cauldron button on charcoal fuel, and activates Rush on click', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(DEBUG_URL);
    await page.getByTestId('title-enter-btn').click();
    await page.getByTestId('intro-comic-start-btn').click();

    // Seed currencies via localStorage save (0 emberCharcoal) and reload into Kitchen
    await page.evaluate(() => {
      const raw = window.localStorage.getItem('chef_knight_save_v1');
      if (!raw) return;
      const save = JSON.parse(raw) as Record<string, unknown>;
      save.currencies = { gold: 50_000, greenGems: 50, redGems: 10 };
      save.emberCharcoal = 0;
      window.localStorage.setItem('chef_knight_save_v1', JSON.stringify(save));
    });
    await page.reload();
    await page.getByTestId('title-enter-btn').click();

    await page.getByTestId('hud-skill-tree-btn').click();
    await expect(page.getByTestId('skill-tree-modal')).toBeVisible();
    await page.getByTestId('skill-view-stove').click();
    await page.getByTestId('skill-fit-all').click();

    await page.getByTestId('skill-node-bottom_high_heat').click();
    await page.getByTestId('skill-inspector-upgrade-btn').click();
    await page.getByTestId('skill-node-rush_hearth_unlock').click();
    await page.getByTestId('skill-inspector-upgrade-btn').click();
    await page.getByTestId('skill-node-bottom_harvest_rush').click();
    await page.getByTestId('skill-inspector-upgrade-btn').click();
    await page.getByTestId('skill-tree-close-btn').click();

    // No floating DOM cauldron button should occlude the kitchen walkway
    await expect(page.getByTestId('cauldron-harvest-rush-btn')).toHaveCount(0);
    await expect(page.getByTestId('hud-ember-charcoal')).toBeVisible();
    await expect(page.getByTestId('hud-harvest-rush-badge')).toHaveCount(0);

    // Walk right from spawn (x=540) until standing in front of the cauldron (x=706)
    const interactPrompt = page.getByTestId('interact-prompt');
    await walkUntilInteractPrompt(page, 'KeyD', '炽焰炭晶不足');

    await page.keyboard.press('Backquote');
    await page.getByTestId('debug-biome-fungal_foyer').click();
    await page.getByTestId('debug-force-timeout').click();
    await page.keyboard.press('Backquote');
    await expect(page.getByTestId('result-screen')).toBeVisible();
    await page.getByRole('button', { name: /返回厨房/ }).click();
    await expect(page.getByTestId('cauldron-harvest-rush-btn')).toHaveCount(0);

    // Grant 2 Ember Charcoal in save and reload -> walk to cauldron, press E to ignite then stoke Rush
    await page.evaluate(() => {
      const raw = window.localStorage.getItem('chef_knight_save_v1');
      if (!raw) return;
      const save = JSON.parse(raw) as Record<string, unknown>;
      save.emberCharcoal = 2;
      window.localStorage.setItem('chef_knight_save_v1', JSON.stringify(save));
    });
    await page.reload();
    await page.getByTestId('title-enter-btn').click();

    await expect(page.getByTestId('cauldron-harvest-rush-btn')).toHaveCount(0);
    await expect(page.getByTestId('hud-harvest-rush-badge')).toHaveCount(0);

    // Walk right until cauldron interact prompt shows Ignite Rush
    await walkUntilInteractPrompt(page, 'KeyD', '开启旺火');

    // 1st E press -> ignites Rush, switches prompt to Stoke with 1 charcoal left
    await page.keyboard.press('KeyE');
    await expect(page.getByTestId('hud-harvest-rush-badge')).toBeVisible();
    await expect(page.getByTestId('hud-harvest-rush-badge')).toContainText('🔥 旺火');
    await expect(page.getByTestId('hud-harvest-rush-bar')).toBeVisible();
    await expect(interactPrompt).toContainText('添炭');

    // 2nd E press -> stokes active Rush, consumes last charcoal, prompt switches to need charcoal
    await page.keyboard.press('KeyE');
    await expect(interactPrompt).toContainText('炽焰炭晶不足');
    await expect(page.getByTestId('hud-harvest-rush-badge')).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
