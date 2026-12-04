import path from 'node:path';
import { expect, test } from '@playwright/test';

const SCREENSHOT_DIR = process.env.CK_SCREENSHOT_DIR || '';

const EXPECTED_NEW_SPRITES = [
  'assets/sprites/enemy_mushroom_action.webp',
  'assets/sprites/enemy_clam_snapper_action.webp',
  'assets/sprites/enemy_pineapple_golem_action.webp',
  'assets/sprites/enemy_gummy_knight_action.webp',
  'assets/sprites/enemy_chili_imp_action.webp',
  'assets/sprites/enemy_snow_cone_yeti_action.webp',
  'assets/sprites/goblin_waiter_walk.webp',
  'assets/sprites/station_prep_table.webp',
  'assets/sprites/trap_candy_boulder.webp',
  'assets/sprites/trap_lava_geyser.webp',
  'assets/sprites/trap_ice_spike.webp',
  'assets/sprites/ach_grand_gastronomist.webp',
  'assets/sprites/station_ramen_cart.webp',
  'assets/sprites/carried_plate.webp',
  'assets/art/biome_volcano.webp',
  'assets/art/biome_freezer.webp',
  'assets/art/floor_volcano.webp',
  'assets/art/floor_freezer.webp',
  'assets/sprites/boss_mushroom_king.webp',
  'assets/sprites/boss_mushroom_king_action.webp',
  'assets/sprites/boss_kraken_chef.webp',
  'assets/sprites/boss_kraken_chef_action.webp',
  'assets/sprites/boss_pineapple_titan.webp',
  'assets/sprites/boss_pineapple_titan_action.webp',
  'assets/sprites/boss_pepperoni_duke.webp',
  'assets/sprites/boss_pepperoni_duke_action.webp',
  'assets/sprites/boss_ember_wyrm.webp',
  'assets/sprites/boss_ember_wyrm_action.webp',
  'assets/sprites/boss_frost_yeti_king.webp',
  'assets/sprites/boss_frost_yeti_king_action.webp',
  'assets/sprites/goblin_vip.webp',
  'assets/sprites/goblin_vip_walk.webp',
  'assets/sprites/curio_ingredient_pot.webp',
  'assets/sprites/curio_time_hourglass.webp',
  'assets/sprites/curio_spice_barrel.webp',
  'assets/sprites/curio_healing_soup_pot.webp',
  'assets/sprites/curio_magnet_brazier.webp',
  'assets/sprites/curio_chili_jar.webp',
  'assets/sprites/door_open_treasure.webp',
  'assets/sprites/door_open_curio.webp',
  'assets/sprites/door_open_lair.webp',
  'assets/sprites/door_return_hub.webp',
  'assets/sprites/door_locked_bars.webp',
  'assets/sprites/door_sealed_stone.webp',
  'assets/sprites/station_trophy_cabinet.webp',
  'assets/sprites/trophy_mushroom.webp',
  'assets/sprites/trophy_boss_mushroom_king.webp',
  'assets/sprites/trophy_boss_kraken_chef.webp',
  'assets/sprites/trophy_boss_pineapple_titan.webp',
  'assets/sprites/trophy_boss_pepperoni_duke.webp',
  'assets/sprites/trophy_boss_ember_wyrm.webp',
  'assets/sprites/trophy_boss_frost_yeti_king.webp',
  'assets/sprites/trap_sewer_pipe.webp',
  'assets/sprites/trap_sewer_wave.webp',
  'assets/art/biome_honey.webp',
  'assets/art/biome_starlight.webp',
  'assets/art/floor_honey.webp',
  'assets/art/floor_starlight.webp',
  'assets/sprites/weapon_iron_spatula.webp',
  'assets/sprites/weapon_butcher_cleaver.webp',
  'assets/sprites/weapon_twin_whisks.webp',
  'assets/sprites/weapon_skewer_lance.webp',
  'assets/sprites/weapon_cast_iron_wok.webp',
  'assets/sprites/weapon_starlight_ladle.webp',
  'assets/sprites/boss_honey_queen.webp',
  'assets/sprites/boss_honey_queen_action.webp',
  'assets/sprites/boss_starlight_maitre.webp',
  'assets/sprites/boss_starlight_maitre_action.webp',
  'assets/sprites/trophy_boss_honey_queen.webp',
  'assets/sprites/trophy_boss_starlight_maitre.webp',
];

const EXPECTED_BGM_TRACKS = [
  'assets/audio/bgm_kitchen.mp3',
  'assets/audio/bgm_fungal.mp3',
  'assets/audio/bgm_seafood.mp3',
  'assets/audio/bgm_jungle.mp3',
  'assets/audio/bgm_candy.mp3',
  'assets/audio/bgm_volcano.mp3',
  'assets/audio/bgm_freezer.mp3',
  'assets/audio/bgm_honey.mp3',
  'assets/audio/bgm_starlight.mp3',
];

test.describe('Chef Knight Headless Browser E2E', () => {
  test('boots cleanly with zero runtime errors, valid DPR canvas, and loaded WebP title art', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    const failedResponses: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('favicon')) {
        failedResponses.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto('./');

    // Title screen hero WebP loads with real bitmap dimensions
    const heroImg = page.locator('img[src*="title_hero.webp"]');
    await expect(heroImg).toBeVisible();
    await expect
      .poll(async () =>
        heroImg.evaluate((el) => {
          const img = el as HTMLImageElement;
          return img.complete && img.naturalWidth > 0;
        }),
      )
      .toBe(true);

    // Canvas is mounted with non-zero physical pixel buffer
    const canvas = page.locator('canvas').first();
    await expect(canvas).toBeVisible();
    const metrics = await canvas.evaluate((el) => {
      const c = el as HTMLCanvasElement;
      const rect = c.getBoundingClientRect();
      return {
        width: c.width,
        height: c.height,
        rectW: rect.width,
        rectH: rect.height,
      };
    });
    expect(metrics.width).toBeGreaterThan(300);
    expect(metrics.height).toBeGreaterThan(200);
    expect(metrics.rectW).toBeGreaterThan(300);
    expect(metrics.rectH).toBeGreaterThan(200);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('completes core flow: Title -> Intro -> Kitchen -> Settings -> Modals Close Buttons -> Dungeon -> Pause/Resume', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('./');

    // Enter game from Title Screen -> dismiss Intro Comic
    await page.getByTestId('title-enter-btn').click();
    const introModal = page.getByTestId('intro-comic-modal');
    await expect(introModal).toBeVisible();
    await page.getByTestId('intro-comic-start-btn').click();
    await expect(introModal).toBeHidden();

    // Kitchen HUD is visible & interactive
    await expect(page.getByTestId('kitchen-top-actions')).toBeVisible();
    await expect(page.getByTestId('hud-gold')).toBeVisible();

    // Settings modal: switch Graphics Quality presets & verify persistence
    await page.getByTestId('hud-settings-btn').click();
    const settingsModal = page.getByTestId('settings-modal');
    await expect(settingsModal).toBeVisible();
    await page.getByTestId('settings-quality-medium').click();
    await page.getByTestId('settings-quality-low').click();
    await page.getByTestId('settings-quality-high').click();
    await page.getByTestId('settings-close-btn').click();
    await expect(settingsModal).toBeHidden();

    // Verify enlarged top-right close buttons (>= 34px x 34px) on Skill Tree, Cooking, and Biome Select
    await page.getByTestId('hud-skill-tree-btn').click();
    const skillClose = page.getByTestId('skill-tree-close-btn');
    await expect(skillClose).toBeVisible();
    const skillCloseBox = await skillClose.boundingBox();
    expect(skillCloseBox!.width).toBeGreaterThanOrEqual(34);
    expect(skillCloseBox!.height).toBeGreaterThanOrEqual(34);
    await skillClose.click();

    await page.getByTestId('hud-cooking-btn').click();
    const cookClose = page.getByTestId('cooking-modal-close-btn');
    await expect(cookClose).toBeVisible();
    const cookCloseBox = await cookClose.boundingBox();
    expect(cookCloseBox!.width).toBeGreaterThanOrEqual(34);
    expect(cookCloseBox!.height).toBeGreaterThanOrEqual(34);
    await cookClose.click();

    // Achievements modal: all 12 achievements render with loaded sprite icons
    await page.getByTestId('hud-achievements-btn').click();
    const achModal = page.getByTestId('achievements-modal');
    await expect(achModal).toBeVisible();
    await expect
      .poll(async () =>
        achModal.locator('img').evaluateAll((imgs) =>
          imgs.length >= 12 &&
          imgs.every((el) => {
            const img = el as HTMLImageElement;
            return img.complete && img.naturalWidth > 0;
          }),
        ),
      )
      .toBe(true);
    await page.getByTestId('achievements-close-btn').click();
    await expect(achModal).toBeHidden();

    // Biome Select -> check enlarged close button, then Enter Fungal Foyer Dungeon
    await page.getByTestId('hud-biomes-btn').click();
    const biomeModal = page.getByTestId('biome-select-modal');
    await expect(biomeModal).toBeVisible();
    const biomeCloseBox = await page.getByTestId('biome-select-close-btn').boundingBox();
    expect(biomeCloseBox!.width).toBeGreaterThanOrEqual(34);
    expect(biomeCloseBox!.height).toBeGreaterThanOrEqual(34);
    await page.getByTestId('biome-card-fungal_foyer').getByRole('button').click();
    await expect(biomeModal).toBeHidden();

    // Dungeon HUD active: HP, Timer, Kills
    await expect(page.getByTestId('hud-hp')).toBeVisible();
    await expect(page.getByTestId('hud-timer')).toBeVisible();
    await expect(page.getByTestId('hud-kills')).toBeVisible();

    // Pause & Resume cleanly
    await page.getByTestId('hud-pause-btn').click();
    const pauseOverlay = page.getByTestId('pause-overlay');
    await expect(pauseOverlay).toBeVisible();
    await pauseOverlay.getByRole('button').click();
    await expect(pauseOverlay).toBeHidden();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('renders Biomes 5–8 (Volcano, Freezer, Honey Cellar, Starlight Kitchen), 42-node Skill Tree, 8-biome Select Modal & 32-recipe Cookbook cleanly', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    const failedResponses: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('favicon')) {
        failedResponses.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto('./');
    await page.getByTestId('title-enter-btn').click();
    await page.getByTestId('intro-comic-start-btn').click();

    // Open Debug Panel via Backquote to unlock all 8 biomes, 32 recipes, & 6 weapons
    await page.keyboard.press('Backquote');
    const debugPanel = page.getByTestId('debug-panel');
    await expect(debugPanel).toBeVisible();
    await debugPanel.getByRole('button', { name: /解锁全 8 区/ }).click();
    await debugPanel.getByRole('button', { name: /解锁全 32 菜/ }).click();
    await debugPanel.getByTestId('debug-unlock-weapons').click();
    await debugPanel.getByTestId('debug-grant-10b-gold').click();
    await page.keyboard.press('Backquote');
    await expect(debugPanel).toBeHidden();

    // Verify 42-node Skill Tree renders Ch2 inner-ring & Ch3 celestial nodes
    await page.getByTestId('hud-skill-tree-btn').click();
    await expect(page.getByTestId('skill-tree-modal')).toBeVisible();
    await page.getByTestId('skill-view-stove').click();
    await page.getByTestId('skill-fit-all').click();
    await expect(page.getByTestId('skill-node-top_obsidian_cleaver')).toBeVisible();
    await expect(page.getByTestId('skill-node-right_portal_surge')).toBeVisible();
    await expect(page.getByTestId('skill-node-left_royal_tip_jar')).toBeVisible();
    await expect(page.getByTestId('skill-node-bottom_master_flame')).toBeVisible();
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_skill_tree_42.png') });
    }
    await page.getByTestId('skill-tree-close-btn').click();

    // Verify 8-page Cookbook displays all biomes
    await page.getByTestId('hud-cooking-btn').click();
    await expect(page.getByTestId('cooking-modal')).toBeVisible();
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_cookbook_8biomes.png') });
    }
    await page.getByTestId('cooking-modal-close-btn').click();

    // Verify 8-biome Select Modal + top Weapon Quickbar, switch weapon, & enter Biome 5
    await page.getByTestId('hud-biomes-btn').click();
    const biomeModal = page.getByTestId('biome-select-modal');
    await expect(biomeModal).toBeVisible();
    await expect(page.getByTestId('biome-weapon-quickbar')).toBeVisible();
    await page.getByTestId('quick-weapon-cast_iron_wok').click();
    await expect(page.getByTestId('biome-card-sizzling_volcano')).toBeVisible();
    await expect(page.getByTestId('biome-card-frostbite_freezer')).toBeVisible();
    await expect(page.getByTestId('biome-card-amber_honey_cellar')).toBeVisible();
    await expect(page.getByTestId('biome-card-starlight_royal_kitchen')).toBeVisible();
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_biomes_8.png') });
    }
    await page.getByTestId('biome-card-sizzling_volcano').getByRole('button').click();
    await expect(page.getByTestId('hud-timer')).toBeVisible();
    // Spawn a Golden Elite Ingredient Monster via Debug Panel for visual verification
    await page.keyboard.press('Backquote');
    await page.getByTestId('debug-spawn-elite').click();
    await page.keyboard.press('Backquote');
    await page.waitForTimeout(900);
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_biome5_volcano.png') });
    }

    // Switch to Biome 6 (Frostbite Freezer) via Debug Panel
    await page.keyboard.press('Backquote');
    await page.getByTestId('debug-biome-frostbite_freezer').click();
    await page.keyboard.press('Backquote');
    await page.waitForTimeout(1000);
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_biome6_freezer.png') });
    }

    // Trigger Between-Layer Stove Blessing 3-choice modal, verify Esc cannot bypass, select a card
    await page.keyboard.press('Backquote');
    await page.getByTestId('debug-open-blessing').click();
    await page.keyboard.press('Backquote');
    const blessingModal = page.getByTestId('blessing-modal');
    await expect(blessingModal).toBeVisible();
    await expect(page.getByTestId('blessing-card-0')).toBeVisible();
    await expect(page.getByTestId('blessing-card-1')).toBeVisible();
    await expect(page.getByTestId('blessing-card-2')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(blessingModal).toBeVisible();
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_blessing_modal.png') });
    }
    await page.getByTestId('blessing-card-0').click();
    await expect(blessingModal).toBeHidden();
    await expect(page.getByTestId('hud-active-blessings')).toBeVisible();

    // Summon Layer 4 Biome Mini-Boss (Frost Yeti King) with God Mode enabled and verify Boss HP Bar + bespoke telegraph render
    await page.keyboard.press('Backquote');
    await page.getByRole('button', { name: /无敌锁血: 关/ }).click();
    await page.getByTestId('debug-spawn-boss').click();
    await page.keyboard.press('Backquote');
    const bossBar = page.getByTestId('hud-boss-bar');
    await expect(bossBar).toBeVisible();
    await expect(bossBar).toContainText('极地雪怪之王');
    await page.waitForTimeout(900);
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_boss_fight.png') });
    }

    // Switch to Biome 7 (Amber Honey Cellar), summon Honey Queen Boss & verify Boiling Wax trap + Boss bar
    await page.keyboard.press('Backquote');
    await page.getByTestId('debug-biome-amber_honey_cellar').click();
    await page.getByTestId('debug-spawn-boss').click();
    await page.keyboard.press('Backquote');
    await expect(bossBar).toBeVisible();
    await expect(bossBar).toContainText('蜂巢女皇蜂');
    await page.waitForTimeout(1100);
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_biome7_honey.png') });
    }

    // Switch to Biome 8 (Starlight Royal Kitchen), summon Starlight Maitre Boss & verify Starfall Beam + Cross Slash
    await page.keyboard.press('Backquote');
    await page.getByTestId('debug-biome-starlight_royal_kitchen').click();
    await page.getByTestId('debug-spawn-boss').click();
    await page.keyboard.press('Backquote');
    await expect(bossBar).toBeVisible();
    await expect(bossBar).toContainText('星辉大厨魔像');
    await page.waitForTimeout(1250);
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_biome8_starlight.png') });
    }

    // Return to Kitchen so Featured Dish rolls, then verify Quest Board & Featured Dish separation
    await page.getByTestId('dungeon-top-actions').getByRole('button', { name: /厨房/ }).click();
    await expect(page.getByTestId('kitchen-top-actions')).toBeVisible();
    const questsBox = await page.getByTestId('hud-quests-btn').boundingBox();
    const featuredBox = await page.getByTestId('hud-featured-dish').boundingBox();
    expect(questsBox).not.toBeNull();
    expect(featuredBox).not.toBeNull();
    expect(featuredBox!.y - (questsBox!.y + questsBox!.height)).toBeGreaterThanOrEqual(6);
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_kitchen_featured.png') });
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('fits mobile landscape viewport (844x390 touch) with TouchJoystick, 38-node Skill Tree, and zero horizontal overflow', async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(60_000);
    const context = await browser.newContext({
      baseURL,
      viewport: { width: 844, height: 390 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('./');
    await page.getByTestId('title-enter-btn').click();
    await page.getByTestId('intro-comic-start-btn').click();

    await expect(page.getByTestId('kitchen-top-actions')).toBeVisible();
    await expect(page.getByTestId('touch-joystick-zone')).toBeVisible();
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_mobile_kitchen.png') });
    }

    // Document has zero horizontal overflow
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(2);

    // Settings modal fits cleanly inside 844x390 viewport with concise title
    await page.getByTestId('hud-settings-btn').click();
    const settingsModal = page.getByTestId('settings-modal');
    const settingsCard = settingsModal.locator('.ck-parchment').first();
    await expect(settingsCard).toBeVisible();
    await expect(settingsModal.locator('h2')).toHaveText('⚙️ 设置');
    const box = await settingsCard.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeLessThanOrEqual(844);
    expect(box!.height).toBeLessThanOrEqual(390);
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_mobile_settings.png') });
    }
    await page.getByTestId('settings-close-btn').click();

    // Unlock all 8 biomes & 32 recipes so Cookbook & 42-node Skill Tree can be verified on mobile 844x390
    await page.keyboard.press('Backquote');
    await page.getByRole('button', { name: /解锁全 8 区/ }).click();
    await page.getByRole('button', { name: /解锁全 32 菜/ }).click();
    await page.keyboard.press('Backquote');

    // Mobile Cookbook: well-proportioned, locked dimensions across chapter switches, all 4 dishes aligned
    await page.getByTestId('hud-cooking-btn').click();
    const cookModal = page.getByTestId('cooking-modal');
    await expect(cookModal).toBeVisible();
    const cookCard = page.getByTestId('cooking-modal-book');
    await page.getByTestId('cookbook-tab-frostbite_freezer').click();
    const boxCh6 = await cookCard.boundingBox();
    expect(boxCh6).not.toBeNull();
    expect(boxCh6!.width).toBeLessThanOrEqual(650);
    expect(boxCh6!.height).toBeLessThanOrEqual(390);
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_mobile_cookbook.png') });
    }

    // Switch to Chapter 1 (1-ingredient recipes) and verify outer book size never changes!
    await page.getByTestId('cookbook-tab-fungal_foyer').click();
    const boxCh1 = await cookCard.boundingBox();
    expect(boxCh1).not.toBeNull();
    expect(Math.abs(boxCh1!.width - boxCh6!.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(boxCh1!.height - boxCh6!.height)).toBeLessThanOrEqual(1);

    const mobileRecipeCards = cookModal.locator('[data-testid^="recipe-card-"]');
    await expect(mobileRecipeCards).toHaveCount(4);
    const cardBoxes = await mobileRecipeCards.evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, height: r.height };
      }),
    );
    // All 4 cards have uniform height (<=2px diff) and fit inside the 390px viewport!
    const heights = cardBoxes.map((b) => b.height);
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(2);
    for (const b of cardBoxes) {
      expect(b.bottom).toBeLessThanOrEqual(390);
    }
    await page.getByTestId('cooking-modal-close-btn').click();

    await page.getByTestId('hud-skill-tree-btn').click();
    const skillModal = page.getByTestId('skill-tree-modal');
    await expect(skillModal).toBeVisible();
    const skillCard = skillModal.locator(':scope > div').first();
    const skillBox = await skillCard.boundingBox();
    expect(skillBox).not.toBeNull();
    expect(skillBox!.width).toBeLessThanOrEqual(844);
    expect(skillBox!.height).toBeLessThanOrEqual(390);
    await page.getByTestId('skill-view-stove').click();
    await page.getByTestId('skill-fit-all').click();
    await expect(page.getByTestId('skill-node-top_obsidian_cleaver')).toBeVisible();
    await page.keyboard.press('Escape');

    // Mobile 844x390 Blessing 3-choice modal single-screen fit check + Dungeon Minimap vs Bag zero-overlap check
    await page.keyboard.press('Backquote');
    await page.getByRole('button', { name: /\+5 .*蘑菇/ }).click();
    await page.getByTestId('debug-biome-fungal_foyer').click();
    await page.getByTestId('debug-open-blessing').click();
    await page.keyboard.press('Backquote');
    const mobileBlessing = page.getByTestId('blessing-modal');
    await expect(mobileBlessing).toBeVisible();
    const mobileBlessingCard = mobileBlessing.getByTestId('blessing-modal-panel');
    const mbBox = await mobileBlessingCard.boundingBox();
    expect(mbBox).not.toBeNull();
    expect(mbBox!.width).toBeLessThanOrEqual(844);
    expect(mbBox!.height).toBeLessThanOrEqual(390);
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_mobile_blessing.png') });
    }
    await page.getByTestId('blessing-card-1').click();
    await expect(mobileBlessing).toBeHidden();
    const mNoticeBox = await page.getByTestId('ui-notice').boundingBox();
    const mStripBox = await page.getByTestId('dungeon-status-strip').boundingBox();
    expect(mNoticeBox).not.toBeNull();
    expect(mStripBox).not.toBeNull();
    expect(mNoticeBox!.y).toBeGreaterThan(mStripBox!.y + mStripBox!.height + 20);

    // Assert mobile dungeon backpack button sits cleanly to the LEFT of the minimap (when 1–2 side rooms rolled) with zero overlap!
    const mBagBox = await page.getByTestId('inventory-toggle-btn').boundingBox();
    expect(mBagBox).not.toBeNull();
    const mMiniVisible = await page
      .getByTestId('hud-dungeon-minimap')
      .isVisible()
      .catch(() => false);
    if (mMiniVisible) {
      const mMiniBox = await page.getByTestId('hud-dungeon-minimap').boundingBox();
      expect(mMiniBox).not.toBeNull();
      const overlapsHoriz =
        mBagBox!.x < mMiniBox!.x + mMiniBox!.width &&
        mBagBox!.x + mBagBox!.width > mMiniBox!.x;
      const overlapsVert =
        mBagBox!.y < mMiniBox!.y + mMiniBox!.height &&
        mBagBox!.y + mBagBox!.height > mMiniBox!.y;
      expect(overlapsHoriz && overlapsVert).toBe(false);
    }
    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, 'e2e_mobile_dungeon_minimap.png'),
      });
    }

    // Mobile 844x390 Bestiary tab layout check
    await page.getByTestId('hud-return-kitchen-btn').click();
    await page.getByTestId('hud-achievements-btn').click();
    await expect(page.getByTestId('achievements-modal')).toBeVisible();
    await page.getByTestId('honor-tab-bestiary').click();
    await expect(page.getByTestId('bestiary-panel')).toBeVisible();
    const mobileBestiaryCard = page
      .getByTestId('achievements-modal')
      .locator('.ck-parchment')
      .first();
    const mBestBox = await mobileBestiaryCard.boundingBox();
    expect(mBestBox).not.toBeNull();
    expect(mBestBox!.width).toBeLessThanOrEqual(844);
    expect(mBestBox!.height).toBeLessThanOrEqual(390);
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_mobile_bestiary.png') });
    }
    await page.getByTestId('achievements-close-btn').click();

    // Mobile 844x390 BiomeSelectModal: weapon quickbar merged into top header + top-row biome cards 100% unclipped!
    await page.getByTestId('hud-biomes-btn').click();
    const mobileBiomeModal = page.getByTestId('biome-select-modal');
    await expect(mobileBiomeModal).toBeVisible();
    const headerBox = await mobileBiomeModal.locator('.ck-wood-header').first().boundingBox();
    const quickbarBox = await page.getByTestId('biome-weapon-quickbar').boundingBox();
    const scrollBox = await page.getByTestId('biome-select-scroll').boundingBox();
    const b1CardBox = await page.getByTestId('biome-card-fungal_foyer').boundingBox();
    const b2CardBox = await page.getByTestId('biome-card-seafood_sewers').boundingBox();
    expect(headerBox).not.toBeNull();
    expect(quickbarBox).not.toBeNull();
    expect(scrollBox).not.toBeNull();
    expect(b1CardBox).not.toBeNull();
    expect(b2CardBox).not.toBeNull();
    // Weapon quickbar lives inside the single-row top wood header (<= 56px tall)
    expect(headerBox!.height).toBeLessThanOrEqual(56);
    expect(quickbarBox!.y).toBeGreaterThanOrEqual(headerBox!.y - 2);
    expect(quickbarBox!.y + quickbarBox!.height).toBeLessThanOrEqual(
      headerBox!.y + headerBox!.height + 2,
    );
    // Both top-row biome cards fit completely inside the scroll viewport with zero vertical clipping
    expect(b1CardBox!.y).toBeGreaterThanOrEqual(scrollBox!.y - 2);
    expect(b1CardBox!.y + b1CardBox!.height).toBeLessThanOrEqual(
      scrollBox!.y + scrollBox!.height + 2,
    );
    expect(b2CardBox!.y + b2CardBox!.height).toBeLessThanOrEqual(
      scrollBox!.y + scrollBox!.height + 2,
    );
    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, 'e2e_mobile_biome_select.png'),
      });
    }
    await page.getByTestId('biome-select-close-btn').click();
    await expect(mobileBiomeModal).toBeHidden();

    expect(pageErrors).toEqual([]);
    await context.close();
  });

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

    await page.goto('./');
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
    await page.waitForTimeout(450);
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_vip_customer.png') });
    }

    // 2) Enter dungeon, spawn Random Curio & screenshot, then trigger Blessing and assert ui-notice never overlaps top status strip
    await page.keyboard.press('Backquote');
    await page.getByTestId('debug-biome-fungal_foyer').click();
    await page.getByTestId('debug-spawn-curio').click();
    await page.keyboard.press('Backquote');
    await page.waitForTimeout(350);
    // Verify multi-room minimap (when 1–2 random side rooms spawn) shows 2–3 rooms and never overlaps status strip
    const minimap = page.getByTestId('hud-dungeon-minimap');
    const minimapVisible = await minimap.isVisible().catch(() => false);
    if (minimapVisible) {
      await expect(page.getByTestId('hud-current-room-label')).toContainText('主战厅');
      const roomCount = await minimap.locator('[data-testid^="minimap-room-"]').count();
      expect(roomCount).toBeGreaterThanOrEqual(2);
      expect(roomCount).toBeLessThanOrEqual(3);
      const minimapBox = await minimap.boundingBox();
      const stripBoxBefore = await page.getByTestId('dungeon-status-strip').boundingBox();
      expect(minimapBox).not.toBeNull();
      expect(stripBoxBefore).not.toBeNull();
      expect(minimapBox!.x).toBeGreaterThanOrEqual(stripBoxBefore!.x + stripBoxBefore!.width - 2);
    }
    if (SCREENSHOT_DIR) {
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
    await page.waitForTimeout(380);
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_carnivorous_telegraph.png') });
    }

    // Spawn & defeat boss + mobs, advance layers to complete a quest, then settle into ResultScreen
    await page.keyboard.press('Backquote');
    await page.getByRole('button', { name: /\+ 召唤蘑菇/ }).click();
    await page.getByTestId('debug-spawn-boss').click();
    await page.getByRole('button', { name: /一键清屏/ }).click();
    await page.getByRole('button', { name: /\+200 🪙/ }).click();
    await page.getByRole('button', { name: /跳下一层/ }).click();
    await page.getByRole('button', { name: /跳下一层/ }).click();
    await page.getByRole('button', { name: /跳下一层/ }).click();
    await page.getByRole('button', { name: /立即超时结算/ }).click();
    await page.keyboard.press('Backquote');

    // Verify ResultScreen stays active when opening QuestPanel or SkillTreeModal, and only offers Return to Kitchen (no Retry/Continue Expedition)
    const resultScreen = page.getByTestId('result-screen');
    await expect(resultScreen).toBeVisible();
    await expect(resultScreen.getByRole('button', { name: /出征|再来一局/ })).toHaveCount(0);
    // Regression guard for IMG_9202.PNG: zero floating InventoryBar or mobile-kitchen-pill-row on Result screen!
    await expect(page.getByTestId('inventory-toggle-btn')).toHaveCount(0);
    await expect(page.getByTestId('mobile-kitchen-pill-row')).toHaveCount(0);
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_result_kitchen_only.png') });
    }
    const quickSkillsBtn = page.getByTestId('result-quick-skills');
    await expect(quickSkillsBtn).toBeVisible();
    await quickSkillsBtn.click();
    await expect(page.getByTestId('skill-tree-modal')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('skill-tree-modal')).toBeHidden();
    await expect(resultScreen).toBeVisible();

    const quickQuestsBtn = page.getByTestId('result-quick-quests');
    if (await quickQuestsBtn.isVisible()) {
      await quickQuestsBtn.click();
      await expect(page.getByTestId('quest-modal')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('quest-modal')).toBeHidden();
      await expect(resultScreen).toBeVisible();
    }

    await resultScreen.getByRole('button', { name: /返回厨房煮菜/ }).click();
    await expect(resultScreen).toBeHidden();
    await expect(page.getByTestId('hud-business-day')).toContainText('营业第 2 天');

    // Phase 3B.6: Clearing Biome 1 queues butcher_cleaver and celebrates with WeaponUnlockModal on Kitchen return!
    const weaponUnlockModal = page.getByTestId('weapon-unlock-modal');
    await expect(weaponUnlockModal).toBeVisible();
    await expect(weaponUnlockModal).toContainText('秘银斩骨重刀');
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_weapon_unlock_modal.png') });
    }
    await page.getByTestId('weapon-unlock-equip-btn').click();
    await expect(weaponUnlockModal).toBeHidden();
    await expect(page.getByTestId('hud-weapon-plaque')).toContainText('秘银斩骨重刀');

    // 3) Open Honor Ledger -> Bestiary tab and verify Boss + Monster entries render with loaded sprites
    await page.getByTestId('hud-achievements-btn').click();
    await expect(page.getByTestId('achievements-modal')).toBeVisible();
    await page.getByTestId('honor-tab-bestiary').click();
    const bestiaryPanel = page.getByTestId('bestiary-panel');
    await expect(bestiaryPanel).toBeVisible();
    await expect(page.getByTestId('bestiary-boss-boss_mushroom_king')).toContainText('巨伞菌菇王');
    await expect
      .poll(async () =>
        bestiaryPanel.locator('img').evaluateAll((imgs) =>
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
    await page.getByTestId('achievements-close-btn').click();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('ships incremental PWA delta manifest (version.json with chunks), 7 acoustic BGM MP3s, and 2-phase 3-tier Service Worker (sw.js)', async ({
    page,
  }) => {
    const versionRes = await page.request.get('./version.json');
    expect(versionRes.ok()).toBe(true);
    const manifest = (await versionRes.json()) as {
      buildId?: string;
      builtAt?: string;
      chunks?: string[];
      assetHashes?: Record<string, string>;
    };
    expect(typeof manifest.buildId).toBe('string');
    expect(manifest.buildId!.length).toBeGreaterThan(3);
    expect(Array.isArray(manifest.chunks)).toBe(true);
    expect(manifest.chunks!.length).toBeGreaterThan(0);
    expect(manifest.assetHashes).toBeTruthy();

    for (const relPath of [...EXPECTED_NEW_SPRITES, ...EXPECTED_BGM_TRACKS]) {
      expect(manifest.assetHashes![relPath], `Missing hash in version.json: ${relPath}`).toMatch(
        /^[0-9a-f]{8}$/,
      );
    }

    // Verify acoustic MP3s (including volcano, freezer, honey, starlight) are served cleanly with real payload
    for (const trackPath of [
      './assets/audio/bgm_kitchen.mp3',
      './assets/audio/bgm_volcano.mp3',
      './assets/audio/bgm_freezer.mp3',
      './assets/audio/bgm_honey.mp3',
      './assets/audio/bgm_starlight.mp3',
      './assets/audio/bgm_urgent.mp3',
    ]) {
      const bgmRes = await page.request.get(trackPath);
      expect(bgmRes.ok(), `Failed to fetch ${trackPath}`).toBe(true);
      const bgmBytes = await bgmRes.body();
      expect(bgmBytes.byteLength).toBeGreaterThan(50_000);
    }

    // Verify 2-phase 3-tier incremental Service Worker is served cleanly
    const swRes = await page.request.get('./sw.js');
    expect(swRes.ok()).toBe(true);
    const swText = await swRes.text();
    expect(swText).toContain('chef-knight-shell-v1');
    expect(swText).toContain('chef-knight-chunks-v1');
    expect(swText).toContain('chef-knight-media-v1');
    expect(swText).toContain('SYNC_DELTA');
    expect(swText).toContain('PRUNE_STALE_CHUNKS');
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

    await page.goto('./');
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
        unlockedRecipes: [
          'mushroom_soup',
          'tomato_broth',
          'fungal_skillet',
          'arachnid_omelette',
        ],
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

    await page.goto('./');
    await page.getByTestId('title-enter-btn').click();
    await expect(page.getByTestId('hud-trophy-cabinet-btn')).toBeVisible();
    // Trophy Cabinet button stays compact without trailing 6/24 numeric badge
    await expect(page.getByTestId('hud-trophy-cabinet-btn')).toHaveText('展示柜');
    // Verify spice bag count displays pure number without '×' prefix
    await expect(page.getByTestId('hud-spice-bags')).toHaveText('2');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(450);

    // 1) Capture Kitchen with Trophy Cabinet centerpiece + compact currency bar + 6 miniature trophies
    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, 'e2e_kitchen_trophy_cabinet.png'),
      });
    }

    // 2) Open TrophyCabinetModal and verify all 24 WebP trophy sprites load & ONLY the 1 completed 4/4 biome activates set bonuses (+1.5% / +1% / +1s)
    await page.getByTestId('hud-trophy-cabinet-btn').click();
    const cabinetModal = page.getByTestId('trophy-cabinet-modal');
    await expect(cabinetModal).toBeVisible();
    await expect(page.getByTestId('trophy-shelf-fungal_foyer')).toHaveAttribute(
      'data-complete',
      'true',
    );
    await expect(page.getByTestId('trophy-cabinet-bonuses')).toContainText('+1.5%');
    await expect(page.getByTestId('trophy-cabinet-bonuses')).toContainText('+1%');
    await expect(page.getByTestId('trophy-cabinet-bonuses')).toContainText('+1s');
    await expect(page.getByTestId('trophy-cabinet-bonuses')).toContainText('1/8');
    await expect(page.getByTestId('trophy-shelf-seafood_sewers')).not.toContainText(
      '集齐 4/4',
    );

    // Verify all 24 WebP trophy images decode cleanly
    await expect
      .poll(async () =>
        cabinetModal.locator('[data-testid^="trophy-slot-"] img').evaluateAll((imgs) =>
          imgs.length === 32 &&
          imgs.every((el) => {
            const img = el as HTMLImageElement;
            return img.complete && img.naturalWidth > 0;
          }),
        ),
      )
      .toBe(true);

    // Click an uncollected trophy to inspect raised pity progress (8/35), then click a collected boss trophy
    await page.getByTestId('trophy-slot-trophy_sewer_prawn').click();
    await expect(page.getByTestId('trophy-cabinet-detail')).toContainText('8/35');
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
          .evaluateAll((imgs) =>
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
    await page.getByTestId('hud-cooking-btn').click();
    await expect(page.getByTestId('cooking-modal')).toBeVisible();
    await expect(page.getByTestId('recipe-card-mushroom_soup')).toHaveAttribute(
      'data-mastery-stars',
      '3',
    );
    await expect(page.getByTestId('recipe-mastery-badge-mushroom_soup')).toContainText(
      '★★★ +15%',
    );
    await expect(page.getByTestId('recipe-card-tomato_broth')).toHaveAttribute(
      'data-mastery-stars',
      '2',
    );
    await expect(page.getByTestId('recipe-mastery-badge-tomato_broth')).toContainText(
      '★★ +10%',
    );
    await expect(page.getByTestId('recipe-card-fungal_skillet')).toHaveAttribute(
      'data-mastery-stars',
      '1',
    );
    await expect(page.getByTestId('recipe-mastery-badge-fungal_skillet')).toContainText(
      '★ +5%',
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
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(200);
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
    expect(mobileCookbookMetrics.length).toBe(4);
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
    await page.waitForTimeout(1150);
    if (SCREENSHOT_DIR) {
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
        unlockedRecipes: [
          'mushroom_soup',
          'tomato_broth',
          'fungal_skillet',
          'garlic_shrimp_bowl',
        ],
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

    await page.goto('./');
    await page.getByTestId('title-enter-btn').click();

    // 1) Day 4 Kitchen: Gourmet Critic arrives automatically with 4-day stay & 0 Red Gems reward
    const criticCard = page.getByTestId('gourmet-critic-card');
    await expect(criticCard).toBeVisible();
    await expect(page.getByTestId('gourmet-critic-days')).toContainText('候场剩余 4 天');
    await expect(criticCard).toContainText('满星赏');
    await expect(criticCard).not.toContainText('♦️');

    // Left-column unobstructed Weapon Rack plaque opens the Weapons tab directly in 1 click!
    const weaponPlaque = page.getByTestId('hud-weapon-plaque');
    await expect(weaponPlaque).toBeVisible();
    await weaponPlaque.click();
    await expect(page.getByTestId('trophy-cabinet-modal')).toBeVisible();
    await expect(page.getByTestId('weapon-card-iron_spatula')).toBeVisible();
    await page.getByTestId('trophy-cabinet-close-btn').click();
    await expect(page.getByTestId('trophy-cabinet-modal')).toBeHidden();

    await page.waitForTimeout(350);
    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, 'e2e_kitchen_critic.png'),
      });
    }

    // 2) Mobile landscape 844x390: Kitchen top bar fits 100% without horizontal scrolling, and wide InventoryBar + Critic toggle NEVER overlap!
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(180);
    const topBarOverflow = await page
      .getByTestId('kitchen-top-actions')
      .evaluate((el) => ({
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      }));
    expect(topBarOverflow.scrollWidth).toBeLessThanOrEqual(
      topBarOverflow.clientWidth + 1,
    );
    await expect(page.getByTestId('hud-weapon-plaque')).toBeVisible();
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
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForTimeout(150);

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
    await page.getByRole('button', { name: '⏹ 立即超时结算' }).click();
    await page.keyboard.press('Backquote');
    await expect(page.getByTestId('result-screen')).toBeVisible();
    await page.getByRole('button', { name: /返回厨房/ }).click();

    await expect(page.getByTestId('gourmet-critic-card')).toBeVisible();
    await expect(page.getByTestId('gourmet-critic-days')).toContainText('候场剩余 3 天');

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
