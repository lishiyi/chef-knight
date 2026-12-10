import path from 'node:path';
import { expect, test } from '@playwright/test';
import { RECIPES } from '../src/data/recipes';
import { MAX_SIDE_ROOMS_PER_LAYER, MIN_SIDE_ROOMS_PER_LAYER } from '../src/game/core/EngineTypes';
import { DEBUG_URL, SCREENSHOT_DIR } from './helpers';

test.describe('Mobile Landscape Viewport & Touch Controls', () => {
  test('fits mobile landscape viewport (844x390 touch) with TouchJoystick, Skill Tree, and zero horizontal overflow', async ({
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

    await page.goto(DEBUG_URL);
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

    // Unlock all biomes & recipes so Cookbook & Skill Tree can be verified on mobile 844x390
    await page.keyboard.press('Backquote');
    await page.getByTestId('debug-unlock-all-biomes').click();
    await page.getByTestId('debug-unlock-all-recipes').click();
    await page.keyboard.press('Backquote');

    // Mobile Cookbook: well-proportioned, locked dimensions across chapter switches, all chapter dishes aligned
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

    const fungalRecipeCount = RECIPES.filter((r) => r.biomeId === 'fungal_foyer').length;
    const mobileRecipeCards = cookModal.locator('[data-testid^="recipe-card-"]');
    await expect(mobileRecipeCards).toHaveCount(fungalRecipeCount);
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

    // Assert mobile dungeon minimap (1–4 side rooms) is always visible and never overlaps the backpack button!
    const mBagBox = await page.getByTestId('inventory-toggle-btn').boundingBox();
    expect(mBagBox).not.toBeNull();
    const mMinimap = page.getByTestId('hud-dungeon-minimap');
    await expect(mMinimap).toBeVisible();
    const mRoomCount = await mMinimap.locator('[data-testid^="minimap-room-"]').count();
    expect(mRoomCount).toBeGreaterThanOrEqual(1 + MIN_SIDE_ROOMS_PER_LAYER);
    expect(mRoomCount).toBeLessThanOrEqual(1 + MAX_SIDE_ROOMS_PER_LAYER);
    const mMiniBox = await mMinimap.boundingBox();
    expect(mMiniBox).not.toBeNull();
    const overlapsHoriz =
      mBagBox!.x < mMiniBox!.x + mMiniBox!.width && mBagBox!.x + mBagBox!.width > mMiniBox!.x;
    const overlapsVert =
      mBagBox!.y < mMiniBox!.y + mMiniBox!.height && mBagBox!.y + mBagBox!.height > mMiniBox!.y;
    expect(overlapsHoriz && overlapsVert).toBe(false);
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
});
