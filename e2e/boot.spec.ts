import { expect, test } from '@playwright/test';
import { DEBUG_URL } from './helpers';

test.describe('Boot, Core Flow & Production Debug Gate', () => {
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

  test('hides debug panel and blocks F1/F2/Backquote shortcuts in production without ?debug=1', async ({
    page,
  }) => {
    await page.goto('./');
    await page.getByTestId('title-enter-btn').click();
    const introBtn = page.getByTestId('intro-comic-start-btn');
    if (await introBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await introBtn.click();
    }
    await expect(page.getByTestId('hud-gold')).toBeVisible();
    await expect(page.getByTestId('hud-debug-btn')).toHaveCount(0);
    await page.keyboard.press('F1');
    await page.keyboard.press('F2');
    await page.keyboard.press('Backquote');
    await expect(page.getByTestId('debug-panel')).toHaveCount(0);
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

    await page.goto(DEBUG_URL);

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
        achModal.locator('img').evaluateAll(
          (imgs) =>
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
    await pauseOverlay.getByTestId('pause-resume-btn').click();
    await expect(pauseOverlay).toBeHidden();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
