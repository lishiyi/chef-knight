import path from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { HP_PER_CHEF_HAT, PLAYER_BASE_STATS } from '../src/config/constants';
import { DEBUG_URL, SCREENSHOT_DIR } from './helpers';

const BASE_CHEF_HATS = Math.round(PLAYER_BASE_STATS.maxHp / HP_PER_CHEF_HAT);

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

function boxesOverlap(a: Box, b: Box): boolean {
  const horiz = a.x < b.x + b.width && a.x + a.width > b.x;
  const vert = a.y < b.y + b.height && a.y + a.height > b.y;
  return horiz && vert;
}

async function bootIntoFungalFoyer1F(page: Page): Promise<void> {
  await page.goto(DEBUG_URL);
  await page.getByTestId('title-enter-btn').click();
  await page.getByTestId('intro-comic-start-btn').click();
  await expect(page.getByTestId('kitchen-top-actions')).toBeVisible();

  // Open Debug Panel, freeze timer so 30s run never expires mid-test, ensure godMode is off, enter Fungal Foyer 1F
  await page.keyboard.press('Backquote');
  const debugPanel = page.getByTestId('debug-panel');
  await expect(debugPanel).toBeVisible();

  const godModeOnBtn = debugPanel.getByRole('button', { name: /无敌锁血: 开/ });
  if (await godModeOnBtn.isVisible().catch(() => false)) {
    await godModeOnBtn.click();
  }
  await expect(debugPanel.getByRole('button', { name: /无敌锁血: 关/ })).toBeVisible();

  const freezeOffBtn = debugPanel.getByRole('button', { name: /冻结倒计时: 关/ });
  if (await freezeOffBtn.isVisible().catch(() => false)) {
    await freezeOffBtn.click();
  }
  await expect(debugPanel.getByRole('button', { name: /冻结倒计时: 开/ })).toBeVisible();

  await debugPanel.getByTestId('debug-biome-fungal_foyer').click();
  await page.keyboard.press('Backquote');
  await expect(debugPanel).toBeHidden();
  await expect(page.getByTestId('hud-hp')).toBeVisible();

  // Disable auto-attack so idle weapon slashes do not clutter hit-feedback visual checks
  const autoAttackBtn = page
    .getByTestId('dungeon-top-actions')
    .locator('button[aria-pressed]')
    .first();
  if ((await autoAttackBtn.getAttribute('aria-pressed')) === 'true') {
    await autoAttackBtn.click();
    await expect(autoAttackBtn).toHaveAttribute('aria-pressed', 'false');
  }
}

test.describe('Player Damage Feedback (Red Vignette, Hat Loss & Low-HP Pulse)', () => {
  test('desktop full damage lifecycle: peak hit flash, hat loss, low-HP breathing, heal, shield block & kitchen cleanup', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await bootIntoFungalFoyer1F(page);

    const vignette = page.getByTestId('dungeon-damage-vignette');
    const portrait = page.getByTestId('hud-player-portrait');
    const hpBar = page.getByTestId('hud-hp');

    // During initial layer-transition iframes, no hit flash / hurt / low-HP state is active
    await expect(vignette).toHaveAttribute('data-hit-flash', 'false');
    await expect(vignette).toHaveAttribute('data-low-hp', 'false');
    await expect(portrait).toHaveAttribute('data-hurt', 'false');
    await expect(hpBar).toHaveAttribute('data-lit-hats', String(BASE_CHEF_HATS));
    await expect(hpBar).toHaveAttribute('data-low-hp', 'false');
    const pointerEvents = await vignette.evaluate((el) => getComputedStyle(el).pointerEvents);
    expect(pointerEvents).toBe('none');

    // Trigger 1 chef-hat hit and immediately collapse DebugPanel to inspect peak transient state atomically
    await page.keyboard.press('Backquote');
    const debugPanel = page.getByTestId('debug-panel');
    await expect(debugPanel).toBeVisible();
    await debugPanel.getByTestId('debug-damage-player').click();
    await page.keyboard.press('Backquote');

    const lostHatIndex = BASE_CHEF_HATS - 1;
    const peakState = await page.evaluate((hatIdx) => {
      const vig = document.querySelector('[data-testid="dungeon-damage-vignette"]');
      const port = document.querySelector('[data-testid="hud-player-portrait"]');
      const hp = document.querySelector('[data-testid="hud-hp"]');
      const lostHat = document.querySelector(`[data-testid="hud-hp-hat-${hatIdx}"]`);
      const panel = document.querySelector('[data-testid="debug-panel"]');
      return {
        panelClosed: panel === null,
        hitFlash: vig?.getAttribute('data-hit-flash'),
        lowHp: vig?.getAttribute('data-low-hp'),
        hurt: port?.getAttribute('data-hurt'),
        litHats: hp?.getAttribute('data-lit-hats'),
        lostHatState: lostHat?.getAttribute('data-state'),
      };
    }, lostHatIndex);

    expect(peakState).toEqual({
      panelClosed: true,
      hitFlash: 'true',
      lowHp: 'false',
      hurt: 'true',
      litHats: String(BASE_CHEF_HATS - 1),
      lostHatState: 'losing',
    });

    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_damage_hit_peak.png') });
    }

    // Wait naturally (via Playwright auto-retry polling) for transient flash & hurt shake to settle
    await expect(vignette).toHaveAttribute('data-hit-flash', 'false');
    await expect(portrait).toHaveAttribute('data-hurt', 'false');
    await expect(page.getByTestId(`hud-hp-hat-${lostHatIndex}`)).toHaveAttribute(
      'data-state',
      'empty',
    );

    // Take remaining hits down to 1 Chef Hat (hp === HP_PER_CHEF_HAT)
    await page.keyboard.press('Backquote');
    await expect(debugPanel).toBeVisible();
    const hitsToLowHp = BASE_CHEF_HATS - 2;
    for (let i = 0; i < hitsToLowHp; i += 1) {
      await debugPanel.getByTestId('debug-damage-player').click();
    }
    await page.keyboard.press('Backquote');
    await expect(debugPanel).toBeHidden();

    // Wait for transient flash to finish, then confirm persistent low-HP breathing state
    await expect(vignette).toHaveAttribute('data-hit-flash', 'false');
    await expect(portrait).toHaveAttribute('data-hurt', 'false');
    await expect(vignette).toHaveAttribute('data-low-hp', 'true');
    await expect(hpBar).toHaveAttribute('data-low-hp', 'true');
    await expect(hpBar).toHaveAttribute('data-lit-hats', '1');
    const lastHat = page.getByTestId('hud-hp-hat-0');
    await expect(lastHat).toHaveAttribute('data-state', 'lit');
    await expect(lastHat.locator('svg').first()).toHaveClass(/ck-hat-danger-pulse/);

    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e_damage_low_hp.png') });
    }

    // Assert zero bounding-box overlap between Chef-Hat HP bar and Dungeon Status Strip
    const hpBox = await hpBar.boundingBox();
    const stripBox = await page.getByTestId('dungeon-status-strip').boundingBox();
    expect(hpBox).not.toBeNull();
    expect(stripBox).not.toBeNull();
    expect(boxesOverlap(hpBox!, stripBox!)).toBe(false);

    // Heal back to full HP -> low-HP breathing clears
    await page.keyboard.press('Backquote');
    await expect(debugPanel).toBeVisible();
    await debugPanel.getByTestId('debug-heal-player').click();
    await expect(vignette).toHaveAttribute('data-low-hp', 'false');
    await expect(hpBar).toHaveAttribute('data-low-hp', 'false');
    await expect(hpBar).toHaveAttribute('data-lit-hats', String(BASE_CHEF_HATS));

    // Grant 1 Iron Apron shield + take 1 hit -> shield absorbs hit with zero HP loss or red flash/hurt
    await debugPanel.getByTestId('debug-grant-shield').click();
    await expect(page.getByTestId('hud-shield-badge')).toBeVisible();
    await debugPanel.getByTestId('debug-damage-player').click();
    await page.keyboard.press('Backquote');
    await expect(debugPanel).toBeHidden();

    await expect(hpBar).toHaveAttribute('data-lit-hats', String(BASE_CHEF_HATS));
    await expect(vignette).toHaveAttribute('data-hit-flash', 'false');
    await expect(portrait).toHaveAttribute('data-hurt', 'false');
    await expect(page.getByTestId('hud-shield-badge')).toBeHidden();

    // Return to kitchen -> dungeon damage vignette unmounts cleanly
    await page.getByTestId('hud-return-kitchen-btn').click();
    await expect(page.getByTestId('kitchen-top-actions')).toBeVisible();
    await expect(vignette).toHaveCount(0);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('accessibility: reduced-motion dampens animations/vignette and disabling hitFlashEnabled suppresses red flash while still applying damage', async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(60_000);
    const context = await browser.newContext({
      baseURL,
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await bootIntoFungalFoyer1F(page);

    const vignette = page.getByTestId('dungeon-damage-vignette');

    // Under prefers-reduced-motion: reduce, damage still deducts 1 hat and CSS dampens vignette opacity + disables shake animation
    await page.keyboard.press('Backquote');
    const debugPanel = page.getByTestId('debug-panel');
    await expect(debugPanel).toBeVisible();
    await debugPanel.getByTestId('debug-damage-player').click();
    await page.keyboard.press('Backquote');

    const reducedMotionSnapshot = await page.evaluate(() => {
      const flashEl = document.querySelector('[data-testid="hud-damage-vignette"]');
      const portraitEl = document.querySelector('[data-testid="hud-player-portrait"]');
      const hpEl = document.querySelector('[data-testid="hud-hp"]');
      return {
        litHats: hpEl?.getAttribute('data-lit-hats'),
        flashOpacity: flashEl ? Number.parseFloat(getComputedStyle(flashEl).opacity) : null,
        portraitAnimation: portraitEl ? getComputedStyle(portraitEl).animationName : null,
      };
    });

    expect(reducedMotionSnapshot.litHats).toBe(String(BASE_CHEF_HATS - 1));
    expect(reducedMotionSnapshot.portraitAnimation).toBe('none');
    if (reducedMotionSnapshot.flashOpacity !== null) {
      // Base peak alpha is <= 0.42; reduced-motion scales it by 0.35 (<= 0.147)
      expect(reducedMotionSnapshot.flashOpacity).toBeLessThanOrEqual(0.2);
    }

    await expect(vignette).toHaveAttribute('data-hit-flash', 'false');

    // Under prefers-reduced-motion: reduce, fresh saves default hitFlashEnabled & screenShakeEnabled to false,
    // while still allowing the player to toggle them in Settings.
    await page.getByTestId('hud-settings-btn').click();
    const settingsModal = page.getByTestId('settings-modal');
    await expect(settingsModal).toBeVisible();
    const screenShakeCheckbox = settingsModal.getByLabel('屏幕震动');
    const hitFlashCheckbox = settingsModal.getByLabel('受击闪白与顿帧');
    await expect(screenShakeCheckbox).not.toBeChecked();
    await expect(hitFlashCheckbox).not.toBeChecked();
    await hitFlashCheckbox.check();
    await expect(hitFlashCheckbox).toBeChecked();
    await hitFlashCheckbox.uncheck();
    await expect(hitFlashCheckbox).not.toBeChecked();
    await page.getByTestId('settings-close-btn').click();
    await expect(settingsModal).toBeHidden();

    await page.keyboard.press('Backquote');
    await expect(debugPanel).toBeVisible();
    await debugPanel.getByTestId('debug-damage-player').click();
    await page.keyboard.press('Backquote');

    const noFlashState = await page.evaluate(() => {
      const vig = document.querySelector('[data-testid="dungeon-damage-vignette"]');
      const flashEl = document.querySelector('[data-testid="hud-damage-vignette"]');
      const hpEl = document.querySelector('[data-testid="hud-hp"]');
      return {
        litHats: hpEl?.getAttribute('data-lit-hats'),
        hitFlash: vig?.getAttribute('data-hit-flash'),
        flashElCount: flashEl ? 1 : 0,
      };
    });

    expect(noFlashState).toEqual({
      litHats: String(BASE_CHEF_HATS - 2),
      hitFlash: 'false',
      flashElCount: 0,
    });

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    await context.close();
  });

  test('mobile landscape (844x390 touch): low-HP vignette is pointer-events:none and HUD clusters never overlap', async ({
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
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await bootIntoFungalFoyer1F(page);

    const vignette = page.getByTestId('dungeon-damage-vignette');
    const hpBar = page.getByTestId('hud-hp');
    const statusStrip = page.getByTestId('dungeon-status-strip');
    const bagBtn = page.getByTestId('inventory-toggle-btn');

    // Grant starter mushrooms so the dungeon backpack pill renders, then damage down to 1 remaining Chef Hat
    await page.keyboard.press('Backquote');
    const debugPanel = page.getByTestId('debug-panel');
    await expect(debugPanel).toBeVisible();
    await debugPanel.getByRole('button', { name: /\+5 .*蘑菇/ }).click();
    for (let i = 0; i < BASE_CHEF_HATS - 1; i += 1) {
      await debugPanel.getByTestId('debug-damage-player').click();
    }
    await page.keyboard.press('Backquote');
    await expect(debugPanel).toBeHidden();

    await expect(vignette).toHaveAttribute('data-hit-flash', 'false');
    await expect(vignette).toHaveAttribute('data-low-hp', 'true');
    await expect(hpBar).toHaveAttribute('data-lit-hats', '1');
    await expect(hpBar).toHaveAttribute('data-low-hp', 'true');

    const pointerEvents = await vignette.evaluate((el) => getComputedStyle(el).pointerEvents);
    expect(pointerEvents).toBe('none');

    const hpBox = await hpBar.boundingBox();
    const stripBox = await statusStrip.boundingBox();
    const bagBox = await bagBtn.boundingBox();
    expect(hpBox).not.toBeNull();
    expect(stripBox).not.toBeNull();
    expect(bagBox).not.toBeNull();
    expect(boxesOverlap(hpBox!, stripBox!)).toBe(false);
    expect(boxesOverlap(hpBox!, bagBox!)).toBe(false);
    expect(boxesOverlap(stripBox!, bagBox!)).toBe(false);

    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, 'e2e_mobile_damage_low_hp.png'),
      });
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    await context.close();
  });
});
