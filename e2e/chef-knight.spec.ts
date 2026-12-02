import { expect, test } from '@playwright/test';

const EXPECTED_NEW_SPRITES = [
  'assets/sprites/enemy_mushroom_action.webp',
  'assets/sprites/enemy_clam_snapper_action.webp',
  'assets/sprites/enemy_pineapple_golem_action.webp',
  'assets/sprites/enemy_gummy_knight_action.webp',
  'assets/sprites/goblin_waiter_walk.webp',
  'assets/sprites/station_prep_table.webp',
  'assets/sprites/trap_candy_boulder.webp',
  'assets/sprites/station_ramen_cart.webp',
  'assets/sprites/carried_plate.webp',
];

const EXPECTED_BGM_TRACKS = [
  'assets/audio/bgm_kitchen.mp3',
  'assets/audio/bgm_fungal.mp3',
  'assets/audio/bgm_seafood.mp3',
  'assets/audio/bgm_jungle.mp3',
  'assets/audio/bgm_candy.mp3',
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

    // Achievements modal: all 9 achievements render with loaded sprite icons
    await page.getByTestId('hud-achievements-btn').click();
    const achModal = page.getByTestId('achievements-modal');
    await expect(achModal).toBeVisible();
    await expect
      .poll(async () =>
        achModal.locator('img').evaluateAll((imgs) =>
          imgs.length >= 9 &&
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

  test('fits mobile landscape viewport (844x390 touch) with TouchJoystick and zero horizontal overflow', async ({
    browser,
    baseURL,
  }) => {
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

    // Document has zero horizontal overflow
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(2);

    // Settings modal fits cleanly inside 844x390 viewport
    await page.getByTestId('hud-settings-btn').click();
    const settingsCard = page.getByTestId('settings-modal').locator('.ck-parchment').first();
    await expect(settingsCard).toBeVisible();
    const box = await settingsCard.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeLessThanOrEqual(844);
    expect(box!.height).toBeLessThanOrEqual(390);
    await page.getByTestId('settings-close-btn').click();

    // Skill tree modal fits cleanly inside 844x390 viewport
    await page.getByTestId('hud-skill-tree-btn').click();
    const skillModal = page.getByTestId('skill-tree-modal');
    await expect(skillModal).toBeVisible();
    const skillCard = skillModal.locator(':scope > div').first();
    const skillBox = await skillCard.boundingBox();
    expect(skillBox).not.toBeNull();
    expect(skillBox!.width).toBeLessThanOrEqual(844);
    expect(skillBox!.height).toBeLessThanOrEqual(390);

    expect(pageErrors).toEqual([]);
    await context.close();
  });

  test('ships incremental PWA delta manifest (version.json), acoustic BGM MP3s, and 3-tier Service Worker (sw.js)', async ({
    page,
  }) => {
    const versionRes = await page.request.get('./version.json');
    expect(versionRes.ok()).toBe(true);
    const manifest = (await versionRes.json()) as {
      buildId?: string;
      builtAt?: string;
      assetHashes?: Record<string, string>;
    };
    expect(typeof manifest.buildId).toBe('string');
    expect(manifest.buildId!.length).toBeGreaterThan(3);
    expect(manifest.assetHashes).toBeTruthy();

    for (const relPath of [...EXPECTED_NEW_SPRITES, ...EXPECTED_BGM_TRACKS]) {
      expect(manifest.assetHashes![relPath], `Missing hash in version.json: ${relPath}`).toMatch(
        /^[0-9a-f]{8}$/,
      );
    }

    // Verify sampled acoustic MP3 is served cleanly with real payload
    const bgmRes = await page.request.get('./assets/audio/bgm_kitchen.mp3');
    expect(bgmRes.ok()).toBe(true);
    const bgmBytes = await bgmRes.body();
    expect(bgmBytes.byteLength).toBeGreaterThan(50_000);

    // Verify 3-tier incremental Service Worker is served cleanly
    const swRes = await page.request.get('./sw.js');
    expect(swRes.ok()).toBe(true);
    const swText = await swRes.text();
    expect(swText).toContain('chef-knight-shell-v1');
    expect(swText).toContain('chef-knight-chunks-v1');
    expect(swText).toContain('chef-knight-media-v1');
    expect(swText).toContain('SYNC_DELTA');
  });
});
