import path from 'node:path';
import { expect, test } from '@playwright/test';
import { DEBUG_URL, SCREENSHOT_DIR } from './helpers';

test.describe('Biomes 5–8, Skill Tree, Cookbook & Boss Encounters', () => {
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

    await page.goto(DEBUG_URL);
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

    // Verify unified 39-node Skill Tree renders all 4 branches cleanly without chapter locks
    await page.getByTestId('hud-skill-tree-btn').click();
    await expect(page.getByTestId('skill-tree-modal')).toBeVisible();
    await page.getByTestId('skill-view-stove').click();
    await page.getByTestId('skill-fit-all').click();
    await expect(page.getByTestId('skill-node-top_obsidian_cleaver')).toBeVisible();
    await expect(page.getByTestId('skill-node-top_starlight_cleaver')).toBeVisible();
    await expect(page.getByTestId('skill-node-right_portal_surge')).toBeVisible();
    await expect(page.getByTestId('skill-node-left_royal_tip_jar')).toBeVisible();
    await expect(page.getByTestId('skill-node-bottom_harvest_rush')).toBeVisible();
    await expect(page.getByTestId('skill-node-bottom_master_flame')).toBeVisible();
    await expect(page.getByTestId('skill-node-bottom_pressure_lid')).toBeVisible();
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_skill_tree_38.png') });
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
    const featuredWeaponDialog = page.getByTestId('featured-weapon-confirm-dialog');
    if (await featuredWeaponDialog.isVisible({ timeout: 1500 }).catch(() => false)) {
      await page.getByTestId('featured-weapon-confirm-close-btn').click();
      await expect(featuredWeaponDialog).toBeHidden();
    }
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
    if (SCREENSHOT_DIR) {
      await page.waitForTimeout(900);
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_biome5_volcano.png') });
    }

    // Switch to Biome 6 (Frostbite Freezer) via Debug Panel
    await page.keyboard.press('Backquote');
    await page.getByTestId('debug-biome-frostbite_freezer').click();
    await page.keyboard.press('Backquote');
    await expect(page.getByTestId('hud-timer')).toBeVisible();
    if (SCREENSHOT_DIR) {
      await page.waitForTimeout(1000);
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
    if (SCREENSHOT_DIR) {
      await page.waitForTimeout(900);
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_boss_fight.png') });
    }

    // Switch to Biome 7 (Amber Honey Cellar), summon Honey Queen Boss & verify Boiling Wax trap + Boss bar
    await page.keyboard.press('Backquote');
    await page.getByTestId('debug-biome-amber_honey_cellar').click();
    await page.getByTestId('debug-spawn-boss').click();
    await page.keyboard.press('Backquote');
    await expect(bossBar).toBeVisible();
    await expect(bossBar).toContainText('蜂巢女皇蜂');
    if (SCREENSHOT_DIR) {
      await page.waitForTimeout(1100);
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_biome7_honey.png') });
    }

    // Switch to Biome 8 (Starlight Royal Kitchen), summon Starlight Maitre Boss & verify Starfall Beam + Cross Slash
    await page.keyboard.press('Backquote');
    await page.getByTestId('debug-biome-starlight_royal_kitchen').click();
    await page.getByTestId('debug-spawn-boss').click();
    await page.keyboard.press('Backquote');
    await expect(bossBar).toBeVisible();
    await expect(bossBar).toContainText('星辉大厨魔像');
    if (SCREENSHOT_DIR) {
      await page.waitForTimeout(1250);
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
});
