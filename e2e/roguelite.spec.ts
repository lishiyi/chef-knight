import { expect, type Locator, type Page, test } from '@playwright/test';
import { SAVE_STORAGE_KEY } from '../src/config/constants';
import {
  ROGUELITE_SAVE_SCHEMA_VERSION,
  ROGUELITE_STORAGE_KEY,
} from '../src/game/roguelite/RogueliteSaveStore';
import { ROGUELITE_STAT_CAPS } from '../src/game/roguelite/rogueliteStats';
import { DEBUG_URL } from './helpers';

interface RectBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

function boxesOverlap(a: RectBox, b: RectBox, tolerancePx = 2): boolean {
  const horiz = a.x + tolerancePx < b.x + b.width && a.x + a.width > b.x + tolerancePx;
  const vert = a.y + tolerancePx < b.y + b.height && a.y + a.height > b.y + tolerancePx;
  return horiz && vert;
}

function assertBoxWithinViewport(
  box: RectBox | null,
  viewportWidth: number,
  viewportHeight: number,
  label: string,
): asserts box is RectBox {
  expect(box, `${label} boundingBox must exist`).not.toBeNull();
  expect(box!.x, `${label} left edge`).toBeGreaterThanOrEqual(-2);
  expect(box!.y, `${label} top edge`).toBeGreaterThanOrEqual(-2);
  expect(box!.x + box!.width, `${label} right edge`).toBeLessThanOrEqual(viewportWidth + 2);
  expect(box!.y + box!.height, `${label} bottom edge`).toBeLessThanOrEqual(viewportHeight + 2);
}

async function openDebugPanel(page: Page): Promise<Locator> {
  const panel = page.getByTestId('debug-panel');
  if (!(await panel.isVisible())) {
    await page.keyboard.press('Backquote');
    await expect(panel).toBeVisible();
  }
  return panel;
}

async function closeDebugPanel(page: Page): Promise<void> {
  const panel = page.getByTestId('debug-panel');
  if (await panel.isVisible()) {
    await page.keyboard.press('Backquote');
    await expect(panel).toBeHidden();
  }
}

async function readShopOffers(page: Page): Promise<
  Array<{
    readonly slotIndex: number;
    readonly offerType: string;
    readonly refId: string;
    readonly tier: string;
    readonly locked: boolean;
    readonly purchased: boolean;
  }>
> {
  const shelf = page.getByTestId('roguelite-shop-shelf');
  await expect(shelf).toBeVisible();
  return shelf.locator('[data-testid^="roguelite-shop-offer-"]').evaluateAll((els) =>
    els.map((el, idx) => ({
      slotIndex: idx,
      offerType: el.getAttribute('data-offer-type') ?? '',
      refId: el.getAttribute('data-ref-id') ?? '',
      tier: el.getAttribute('data-tier') ?? '',
      locked: el.getAttribute('data-locked') === 'true',
      purchased: el.getAttribute('data-purchased') === 'true',
    })),
  );
}

test.describe('Roguelite Mode ("Hearth Trial" / 灶火试炼) End-to-End Flow', () => {
  test('completes full Hearth Trial loop (start, shop lock/reroll/buy/merge, 2-3 Boss blessing + weapon mod, mainline save isolation)', async ({
    page,
  }) => {
    test.setTimeout(90_000);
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

    // Seed a distinctive mainline kitchen save first (gold + mushrooms) so we can prove 100% isolation
    await page.goto(DEBUG_URL);
    await page.getByTestId('title-enter-btn').click();
    await page.getByTestId('intro-comic-start-btn').click();
    await expect(page.getByTestId('kitchen-top-actions')).toBeVisible();

    const debugPanel = await openDebugPanel(page);
    await expect(page.getByTestId('debug-roguelite-section')).toBeHidden();
    await debugPanel.getByRole('button', { name: /\+200/ }).click();
    await debugPanel.getByRole('button', { name: /\+5 .*蘑菇/ }).click();
    await closeDebugPanel(page);

    const mainlineSaveBefore = await page.evaluate((key) => {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    }, SAVE_STORAGE_KEY);
    expect(mainlineSaveBefore).not.toBeNull();
    expect(mainlineSaveBefore.currencies.gold).toBeGreaterThanOrEqual(200);
    expect(mainlineSaveBefore.inventory.mushroom).toBeGreaterThanOrEqual(5);

    // Reload to Title Screen with the seeded mainline save intact
    await page.goto(DEBUG_URL);
    await expect(page.getByTestId('title-roguelite-btn')).toBeVisible();

    // 1) Launch Hearth Trial from Title Screen -> verify no manual style toggle, 8 weapon cards (5 melee + 3 ranged), zero 404s
    await page.getByTestId('title-roguelite-btn').click();
    const startModal = page.getByTestId('roguelite-start-modal');
    await expect(startModal).toBeVisible();
    await expect(page.getByTestId('roguelite-style-melee')).toHaveCount(0);
    await expect(page.getByTestId('roguelite-style-ranged')).toHaveCount(0);
    await expect(startModal.locator('[data-testid^="roguelite-weapon-card-"]')).toHaveCount(8);
    await expect(page.getByTestId('roguelite-weapon-card-starlight_ladle')).toHaveAttribute(
      'data-combat-style',
      'ranged',
    );
    await expect(page.getByTestId('roguelite-weapon-card-pepper_mill_blaster')).toHaveAttribute(
      'data-combat-style',
      'ranged',
    );
    await expect(page.getByTestId('roguelite-weapon-card-frost_spit_carbine')).toHaveAttribute(
      'data-combat-style',
      'ranged',
    );
    for (const exclusiveId of ['pepper_mill_blaster', 'frost_spit_carbine'] as const) {
      const weaponImg = page.getByTestId(`roguelite-weapon-card-${exclusiveId}`).locator('img');
      await expect(weaponImg).toBeVisible();
      await expect
        .poll(() =>
          weaponImg.evaluate((el) => {
            const img = el as HTMLImageElement;
            return img.complete && img.naturalWidth > 0;
          }),
        )
        .toBe(true);
    }
    expect(failedResponses).toEqual([]);

    const spatulaCard = page.getByTestId('roguelite-weapon-card-iron_spatula');
    await spatulaCard.click();
    await expect(spatulaCard).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('roguelite-start-confirm-btn').click();

    await expect(page.getByTestId('roguelite-hud')).toBeVisible();
    await expect(page.getByTestId('roguelite-hud-wave-banner')).toContainText('1-1');
    await expect(page.getByTestId('roguelite-hud-timer')).toHaveText(/\d+s/);

    // 2) Open Debug Panel (roguelite section visible), enable God Mode + Freeze Timer, add 500 Umami Gold, grant +1 level-up, finish 1-1
    await openDebugPanel(page);
    await expect(page.getByTestId('debug-roguelite-section')).toBeVisible();
    await page.getByTestId('debug-rl-god-mode').click();
    await page.getByTestId('debug-rl-freeze-timer').click();
    await page.getByTestId('debug-rl-add-gold').click();
    await page.getByTestId('debug-rl-add-levelup').click();
    await page.getByTestId('debug-rl-finish-wave').click();
    await closeDebugPanel(page);

    // 2-pre) Verify 3-choice tarot level-up modal, rarity classes, Umami Gold reroll, and transition into shop
    const levelUpModal = page.getByTestId('roguelite-levelup-modal');
    await expect(levelUpModal).toBeVisible();
    const lvCards = levelUpModal.locator('[data-testid^="roguelite-levelup-card-"]');
    await expect(lvCards).toHaveCount(3);
    const initialLvIds = await lvCards.evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-choice-id') ?? ''),
    );
    for (let i = 0; i < 3; i += 1) {
      const card = page.getByTestId(`roguelite-levelup-card-${i}`);
      await expect(card).toBeVisible();
      const rarity = await card.getAttribute('data-choice-rarity');
      expect(['common', 'uncommon', 'rare', 'epic']).toContain(rarity);
      await expect(card).toHaveClass(new RegExp(`ck-bless-card-${rarity}`));
    }

    const goldBeforeLvReroll = Number.parseInt(
      (await page.getByTestId('roguelite-levelup-gold').textContent()) ?? '0',
      10,
    );
    const lvRerollBtn = page.getByTestId('roguelite-levelup-reroll-btn');
    await expect(lvRerollBtn).toBeEnabled();
    await lvRerollBtn.click();

    const goldAfterLvReroll = Number.parseInt(
      (await page.getByTestId('roguelite-levelup-gold').textContent()) ?? '0',
      10,
    );
    expect(goldAfterLvReroll).toBeLessThan(goldBeforeLvReroll);
    const rerolledLvIds = await lvCards.evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-choice-id') ?? ''),
    );
    expect(rerolledLvIds).toHaveLength(3);
    expect(rerolledLvIds).not.toEqual(initialLvIds);

    await page.getByTestId('roguelite-levelup-card-0').click();
    await expect(levelUpModal).toBeHidden();

    const shopModal = page.getByTestId('roguelite-shop-modal');
    await expect(shopModal).toBeVisible();

    // 2-layout) Desktop shop stacks full-width 3x2 landscape module slots above owned-items tray
    const desktopViewport = page.viewportSize() ?? { width: 1280, height: 720 };
    const desktopModulesBox = await page.getByTestId('roguelite-shop-modules').boundingBox();
    const desktopOwnedBox = await page.getByTestId('roguelite-shop-owned-items').boundingBox();
    const desktopStatsBox = await page.getByTestId('roguelite-shop-stats-panel').boundingBox();
    assertBoxWithinViewport(
      desktopModulesBox,
      desktopViewport.width,
      desktopViewport.height,
      'desktop roguelite-shop-modules',
    );
    assertBoxWithinViewport(
      desktopOwnedBox,
      desktopViewport.width,
      desktopViewport.height,
      'desktop roguelite-shop-owned-items',
    );
    assertBoxWithinViewport(
      desktopStatsBox,
      desktopViewport.width,
      desktopViewport.height,
      'desktop roguelite-shop-stats-panel',
    );
    expect(boxesOverlap(desktopModulesBox, desktopOwnedBox)).toBe(false);
    expect(boxesOverlap(desktopModulesBox, desktopStatsBox)).toBe(false);
    expect(boxesOverlap(desktopOwnedBox, desktopStatsBox)).toBe(false);
    expect(
      desktopOwnedBox.y,
      'owned items tray should sit below full-width modules panel on desktop',
    ).toBeGreaterThanOrEqual(desktopModulesBox.y + desktopModulesBox.height - 2);
    expect(
      Math.abs(desktopModulesBox.width - desktopOwnedBox.width),
      'modules and owned items panels should share full left-pane width on desktop',
    ).toBeLessThanOrEqual(2);
    for (let slotIdx = 0; slotIdx < 6; slotIdx += 1) {
      const slotBox = await page.getByTestId(`roguelite-shop-module-slot-${slotIdx}`).boundingBox();
      assertBoxWithinViewport(
        slotBox,
        desktopViewport.width,
        desktopViewport.height,
        `desktop roguelite-shop-module-slot-${slotIdx}`,
      );
      expect(
        slotBox.width,
        `desktop module slot ${slotIdx} should have landscape width > height`,
      ).toBeGreaterThan(slotBox.height * 1.5);
    }

    // 2a) Verify Lock + Reroll preserves locked slot 0
    const initialOffers = await readShopOffers(page);
    expect(initialOffers).toHaveLength(4);
    const lockedRefId = initialOffers[0]!.refId;
    await page.getByTestId('roguelite-shop-lock-0').click();
    await expect(page.getByTestId('roguelite-shop-offer-0')).toHaveAttribute('data-locked', 'true');
    await page.getByTestId('roguelite-shop-reroll-btn').click();
    await expect(page.getByTestId('roguelite-shop-offer-0')).toHaveAttribute(
      'data-ref-id',
      lockedRefId,
    );
    await expect(page.getByTestId('roguelite-shop-offer-0')).toHaveAttribute('data-locked', 'true');
    // Unlock slot 0 so subsequent rerolls refresh all slots cleanly
    await page.getByTestId('roguelite-shop-lock-0').click();
    await expect(page.getByTestId('roguelite-shop-offer-0')).toHaveAttribute(
      'data-locked',
      'false',
    );

    // 2b) Buy at least 1 shop item and verify it appears as a clickable icon in owned-items tray
    let boughtItemId = '';
    for (let attempt = 0; attempt < 6 && !boughtItemId; attempt += 1) {
      const offers = await readShopOffers(page);
      const itemOffer = offers.find((o) => o.offerType === 'item' && !o.purchased);
      if (itemOffer) {
        boughtItemId = itemOffer.refId;
        await page.getByTestId(`roguelite-shop-buy-${itemOffer.slotIndex}`).click();
        await expect(
          page.getByTestId(`roguelite-shop-offer-${itemOffer.slotIndex}`),
        ).toHaveAttribute('data-purchased', 'true');
      } else {
        await page.getByTestId('roguelite-shop-reroll-btn').click();
      }
    }
    expect(boughtItemId).not.toBe('');
    const ownedItemBtn = page.getByTestId(`roguelite-owned-item-${boughtItemId}`);
    await expect(ownedItemBtn).toBeVisible();
    await ownedItemBtn.click();
    await expect(page.getByTestId('roguelite-owned-item-detail')).toBeVisible();
    await page.getByTestId('roguelite-owned-item-detail-close').click();
    await expect(page.getByTestId('roguelite-owned-item-detail')).toBeHidden();

    // 2b-gp) v1.2-G: Gamepad B closes owned-item detail without triggering background reroll (X) or next wave (Start)
    await page.evaluate(() => {
      const win = window as unknown as {
        __gpTestButtons?: Record<number, boolean>;
        __origGetGamepads?: typeof navigator.getGamepads;
      };
      win.__gpTestButtons = {};
      if (!win.__origGetGamepads) {
        win.__origGetGamepads = navigator.getGamepads.bind(navigator);
      }
      Object.defineProperty(navigator, 'getGamepads', {
        configurable: true,
        value: () => {
          const pressedMap = win.__gpTestButtons ?? {};
          const buttons = Array.from({ length: 16 }, (_, idx) => {
            const pressed = Boolean(pressedMap[idx]);
            return { pressed, touched: pressed, value: pressed ? 1 : 0 };
          });
          return [
            {
              index: 0,
              id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)',
              connected: true,
              mapping: 'standard',
              timestamp: performance.now(),
              axes: [0, 0, 0, 0],
              buttons,
              hapticActuators: [],
            },
          ];
        },
      });
    });
    // Wait a couple frames so useGamepadNavigation latches idle buttons and HUD sees gamepadConnected
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );

    const offersBeforeInspect = await readShopOffers(page);
    await ownedItemBtn.click();
    await expect(page.getByTestId('roguelite-owned-item-detail')).toBeVisible();
    await expect(page.getByTestId('roguelite-owned-item-detail-gamepad-hint')).toBeVisible();

    // Pressing X (2) or Start (9) while detail overlay is open must NOT reroll or start next wave
    await page.evaluate(async () => {
      const win = window as unknown as { __gpTestButtons?: Record<number, boolean> };
      win.__gpTestButtons = { 2: true, 9: true };
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
      );
      win.__gpTestButtons = {};
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
    });
    await expect(page.getByTestId('roguelite-owned-item-detail')).toBeVisible();
    await expect(page.getByTestId('roguelite-shop-modal')).toBeVisible();
    expect(await readShopOffers(page)).toEqual(offersBeforeInspect);

    // Pressing B (1) closes detail overlay cleanly while staying in the shop with unchanged offers
    await page.evaluate(async () => {
      const win = window as unknown as { __gpTestButtons?: Record<number, boolean> };
      win.__gpTestButtons = { 1: true };
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
      );
      win.__gpTestButtons = {};
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
    });
    await expect(page.getByTestId('roguelite-owned-item-detail')).toBeHidden();
    await expect(page.getByTestId('roguelite-shop-modal')).toBeVisible();
    expect(await readShopOffers(page)).toEqual(offersBeforeInspect);

    // Restore original navigator.getGamepads
    await page.evaluate(() => {
      const win = window as unknown as {
        __gpTestButtons?: Record<number, boolean>;
        __origGetGamepads?: typeof navigator.getGamepads;
      };
      win.__gpTestButtons = {};
      if (win.__origGetGamepads) {
        Object.defineProperty(navigator, 'getGamepads', {
          configurable: true,
          value: win.__origGetGamepads,
        });
      }
    });

    // 2c) Buy 2 identical Tier 1 off-hand modules and verify auto-merge to Tier 2 (T2)
    let targetModuleId = '';
    for (let attempt = 0; attempt < 10 && !targetModuleId; attempt += 1) {
      const offers = await readShopOffers(page);
      const t1Mod = offers.find((o) => o.offerType === 'module' && o.tier === '1' && !o.purchased);
      if (t1Mod) {
        targetModuleId = t1Mod.refId;
        await page.getByTestId(`roguelite-shop-buy-${t1Mod.slotIndex}`).click();
        await expect(page.getByTestId('roguelite-shop-module-slot-0')).toContainText('T1');
      } else {
        await page.getByTestId('roguelite-shop-reroll-btn').click();
      }
    }
    expect(targetModuleId).not.toBe('');

    let mergedToTier2 = false;
    for (let attempt = 0; attempt < 25 && !mergedToTier2; attempt += 1) {
      const offers = await readShopOffers(page);
      const matchingMod = offers.find(
        (o) =>
          o.offerType === 'module' && o.refId === targetModuleId && o.tier === '1' && !o.purchased,
      );
      if (matchingMod) {
        await page.getByTestId(`roguelite-shop-buy-${matchingMod.slotIndex}`).click();
        await expect(page.getByTestId('roguelite-shop-module-slot-0')).toContainText('T2');
        mergedToTier2 = true;
        break;
      }
      const rerollBtn = page.getByTestId('roguelite-shop-reroll-btn');
      if (await rerollBtn.isDisabled()) {
        await openDebugPanel(page);
        await page.getByTestId('debug-rl-add-gold').click();
        await closeDebugPanel(page);
      }
      await rerollBtn.click();
    }
    expect(mergedToTier2).toBe(true);

    // 2c-ii) Fixed 6-slot sell & re-buy regression:
    // Buy a second non-merging module into slot 1, sell slot 0 -> slot 0 vacates while slot 1 stays fixed,
    // then buy another module -> refills empty slot 0 and total DOM cards stay strictly 6.
    const modulesGrid = page.getByTestId('roguelite-shop-modules-grid');
    expect(await modulesGrid.locator('> *').count()).toBe(6);

    let slot1RefId = '';
    let slot1Tier = '';
    for (let attempt = 0; attempt < 15 && !slot1RefId; attempt += 1) {
      const offers = await readShopOffers(page);
      const distinctMod = offers.find(
        (o) =>
          o.offerType === 'module' &&
          !o.purchased &&
          !(o.refId === targetModuleId && o.tier === '2'),
      );
      if (distinctMod) {
        slot1RefId = distinctMod.refId;
        slot1Tier = distinctMod.tier;
        await page.getByTestId(`roguelite-shop-buy-${distinctMod.slotIndex}`).click();
        await expect(page.getByTestId('roguelite-shop-module-slot-1')).toHaveAttribute(
          'data-occupied',
          'true',
        );
        break;
      }
      const rerollBtn = page.getByTestId('roguelite-shop-reroll-btn');
      if (await rerollBtn.isDisabled()) {
        await openDebugPanel(page);
        await page.getByTestId('debug-rl-add-gold').click();
        await closeDebugPanel(page);
      }
      await rerollBtn.click();
    }
    expect(slot1RefId).not.toBe('');

    // Sell slot 0 via detail modal: sell button must NOT be exposed on slot card before clicking
    await expect(page.getByTestId('roguelite-module-sell-0')).toHaveCount(0);
    await page.getByTestId('roguelite-shop-module-slot-0').click();
    const moduleDetailCard = page.getByTestId('roguelite-owned-item-detail');
    await expect(moduleDetailCard).toBeVisible();
    assertBoxWithinViewport(
      await moduleDetailCard.boundingBox(),
      desktopViewport.width,
      desktopViewport.height,
      'desktop module detail modal',
    );
    await page.getByTestId('roguelite-module-sell-0').click();
    await expect(moduleDetailCard).toBeHidden();
    await expect(page.getByTestId('roguelite-shop-module-slot-0')).toHaveAttribute(
      'data-occupied',
      'false',
    );
    await expect(page.getByTestId('roguelite-shop-module-slot-1')).toHaveAttribute(
      'data-occupied',
      'true',
    );
    await expect(page.getByTestId('roguelite-shop-module-slot-1')).toHaveAttribute(
      'data-module-id',
      slot1RefId,
    );
    expect(await modulesGrid.locator('> *').count()).toBe(6);

    // Buy a new non-merging module: must fill empty slot 0 without shifting slot 1 or exceeding 6 slots
    let refilledSlot0 = false;
    for (let attempt = 0; attempt < 15 && !refilledSlot0; attempt += 1) {
      const offers = await readShopOffers(page);
      const replacement = offers.find(
        (o) =>
          o.offerType === 'module' &&
          !o.purchased &&
          !(o.refId === slot1RefId && o.tier === slot1Tier),
      );
      if (replacement) {
        await page.getByTestId(`roguelite-shop-buy-${replacement.slotIndex}`).click();
        await expect(page.getByTestId('roguelite-shop-module-slot-0')).toHaveAttribute(
          'data-occupied',
          'true',
        );
        await expect(page.getByTestId('roguelite-shop-module-slot-0')).toHaveAttribute(
          'data-module-id',
          replacement.refId,
        );
        await expect(page.getByTestId('roguelite-shop-module-slot-1')).toHaveAttribute(
          'data-module-id',
          slot1RefId,
        );
        expect(await modulesGrid.locator('> *').count()).toBe(6);
        refilledSlot0 = true;
        break;
      }
      const rerollBtn = page.getByTestId('roguelite-shop-reroll-btn');
      if (await rerollBtn.isDisabled()) {
        await openDebugPanel(page);
        await page.getByTestId('debug-rl-add-gold').click();
        await closeDebugPanel(page);
      }
      await rerollBtn.click();
    }
    expect(refilledSlot0).toBe(true);

    // 2d) Advance to next wave (1-2)
    await page.getByTestId('roguelite-shop-next-wave-btn').click();
    await expect(shopModal).toBeHidden();
    await expect(page.getByTestId('roguelite-hud-wave-banner')).toContainText('1-2');

    // 3) Jump to Wave 2-3 Boss via Debug -> slay Boss -> v1.5-B goes directly to Shop (no forced weapon-mod popup)
    await openDebugPanel(page);
    await page.getByTestId('debug-rl-jump-2-3').click();
    await expect(page.getByTestId('roguelite-hud-wave-banner')).toContainText('2-3');
    await expect(page.getByTestId('roguelite-hud-boss-bar')).toBeVisible();
    await page.getByTestId('debug-rl-finish-wave').click();
    await closeDebugPanel(page);

    // No forced blessing-modal or forced weapon-mod-modal on Wave 2-3 clear
    await expect(page.getByTestId('blessing-modal')).toBeHidden();
    const weaponModModal = page.getByTestId('roguelite-weapon-mod-modal');
    await expect(weaponModModal).toBeHidden();

    // Resolve any pending level-ups before verifying Special Shop opens
    for (let i = 0; i < 5; i += 1) {
      const lvModal = page.getByTestId('roguelite-levelup-modal');
      if (!(await lvModal.isVisible().catch(() => false))) break;
      await page.getByTestId('roguelite-levelup-card-0').click();
    }
    await expect(shopModal).toBeVisible();

    // Debug helper `debug-rl-open-weapon-mod` still opens the Mythic Weapon Mod 3-choice modal
    await openDebugPanel(page);
    await page.getByTestId('debug-rl-open-weapon-mod').click();
    await closeDebugPanel(page);

    await expect(weaponModModal).toBeVisible();
    await expect(page.getByTestId('roguelite-weapon-mod-card-0')).toBeVisible();
    await page.getByTestId('roguelite-weapon-mod-card-0').click();
    await expect(weaponModModal).toBeHidden();

    // Post-mod transitions cleanly into Special Shop -> next wave 3-1
    await expect(shopModal).toBeVisible();
    await page.getByTestId('roguelite-shop-next-wave-btn').click();
    await expect(shopModal).toBeHidden();
    await expect(page.getByTestId('roguelite-hud-wave-banner')).toContainText('3-1');
    // Weapon mod is indicated via minimalist ★N corner badge on locked main weapon slot
    await expect(page.getByTestId('roguelite-hud-weapon-mod-badge')).toBeVisible();
    await expect(page.getByTestId('roguelite-hud-weapon-mod-badge')).toContainText(/★[1-3]/);

    // 4) Exit back to Title Screen -> enter mainline Kitchen -> verify mainline save, gold & ingredients untouched
    await page.getByTestId('roguelite-hud-exit-btn').click();
    await expect(page.getByTestId('title-enter-btn')).toBeVisible();
    await page.getByTestId('title-enter-btn').click();
    await expect(page.getByTestId('kitchen-top-actions')).toBeVisible();

    const mainlineSaveAfter = await page.evaluate((key) => {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    }, SAVE_STORAGE_KEY);
    expect(mainlineSaveAfter).not.toBeNull();
    expect(mainlineSaveAfter.currencies.gold).toBe(mainlineSaveBefore.currencies.gold);
    expect(mainlineSaveAfter.inventory.mushroom).toBe(mainlineSaveBefore.inventory.mushroom);
    expect(mainlineSaveAfter.unlockedBiomes).toEqual(mainlineSaveBefore.unlockedBiomes);

    // Roguelite debug section stays hidden outside roguelite mode
    await openDebugPanel(page);
    await expect(page.getByTestId('debug-roguelite-section')).toBeHidden();
    await closeDebugPanel(page);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('renders Roguelite HUD, 3-choice Level-Up modal, and Special Shop cleanly on mobile landscape viewport (844x390) with zero overflow or overlap', async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(90_000);
    const viewportWidth = 844;
    const viewportHeight = 390;
    const context = await browser.newContext({
      baseURL,
      viewport: { width: viewportWidth, height: viewportHeight },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(DEBUG_URL);
    await page.getByTestId('title-roguelite-btn').click();
    await expect(page.getByTestId('roguelite-start-modal')).toBeVisible();
    await page.getByTestId('roguelite-start-confirm-btn').click();
    await expect(page.getByTestId('roguelite-hud')).toBeVisible();

    // Freeze timer & enable god mode via Debug Panel so HUD geometry checks are deterministic
    await openDebugPanel(page);
    await page.getByTestId('debug-rl-freeze-timer').click();
    await page.getByTestId('debug-rl-god-mode').click();
    await closeDebugPanel(page);

    // Check zero horizontal document overflow
    const hudOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(hudOverflow).toBeLessThanOrEqual(2);

    // Verify all HUD regions fit within 844x390 and do not overlap one another
    const vitalsBox = await page.getByTestId('roguelite-hud-vitals').boundingBox();
    const waveBox = await page.getByTestId('roguelite-hud-wave-banner').boundingBox();
    const exitBtnBox = await page.getByTestId('roguelite-hud-exit-btn').boundingBox();
    const loadoutBox = await page.getByTestId('roguelite-hud-loadout').boundingBox();

    assertBoxWithinViewport(vitalsBox, viewportWidth, viewportHeight, 'roguelite-hud-vitals');
    assertBoxWithinViewport(waveBox, viewportWidth, viewportHeight, 'roguelite-hud-wave-banner');
    assertBoxWithinViewport(exitBtnBox, viewportWidth, viewportHeight, 'roguelite-hud-exit-btn');
    assertBoxWithinViewport(loadoutBox, viewportWidth, viewportHeight, 'roguelite-hud-loadout');

    expect(boxesOverlap(vitalsBox, waveBox)).toBe(false);
    expect(boxesOverlap(waveBox, exitBtnBox)).toBe(false);
    expect(boxesOverlap(vitalsBox, loadoutBox)).toBe(false);
    expect(boxesOverlap(waveBox, loadoutBox)).toBe(false);

    // Verify main weapon slot and combat-style badge fit cleanly within both viewport and dark loadout bar
    const loadoutBarBox = await page.getByTestId('roguelite-hud-loadout-bar').boundingBox();
    const mainWeaponBox = await page.getByTestId('roguelite-hud-main-weapon').boundingBox();
    const styleBadgeBox = await page.getByTestId('roguelite-hud-weapon-style-badge').boundingBox();
    const firstModSlotBox = await page.getByTestId('roguelite-hud-module-0').boundingBox();
    assertBoxWithinViewport(
      loadoutBarBox,
      viewportWidth,
      viewportHeight,
      'roguelite-hud-loadout-bar',
    );
    assertBoxWithinViewport(
      mainWeaponBox,
      viewportWidth,
      viewportHeight,
      'roguelite-hud-main-weapon',
    );
    assertBoxWithinViewport(
      styleBadgeBox,
      viewportWidth,
      viewportHeight,
      'roguelite-hud-weapon-style-badge',
    );
    assertBoxWithinViewport(
      firstModSlotBox,
      viewportWidth,
      viewportHeight,
      'roguelite-hud-module-0',
    );
    expect(
      styleBadgeBox.y + styleBadgeBox.height,
      'weapon style badge bottom must stay inside dark loadout bar',
    ).toBeLessThanOrEqual(loadoutBarBox.y + loadoutBarBox.height + 1);
    expect(
      styleBadgeBox.x,
      'weapon style badge left edge must stay inside dark loadout bar',
    ).toBeGreaterThanOrEqual(loadoutBarBox.x - 1);
    expect(
      styleBadgeBox.x + styleBadgeBox.width,
      'weapon style badge right edge must not encroach on adjacent module slot',
    ).toBeLessThanOrEqual(firstModSlotBox.x + 1);
    expect(boxesOverlap(styleBadgeBox, firstModSlotBox)).toBe(false);

    // Finish wave 1-1 via Debug (with extra gold + 1 level-up) -> verify 3-choice Level-Up tarot modal fits cleanly inside 844x390
    await openDebugPanel(page);
    await page.getByTestId('debug-rl-add-gold').click();
    await page.getByTestId('debug-rl-add-levelup').click();
    await page.getByTestId('debug-rl-finish-wave').click();
    await closeDebugPanel(page);

    const mobileLevelUpModal = page.getByTestId('roguelite-levelup-modal');
    await expect(mobileLevelUpModal).toBeVisible();
    const mobileLvPanelBox = await page.getByTestId('roguelite-levelup-panel').boundingBox();
    assertBoxWithinViewport(
      mobileLvPanelBox,
      viewportWidth,
      viewportHeight,
      'roguelite-levelup-panel',
    );
    const mobileLvRerollBox = await page.getByTestId('roguelite-levelup-reroll-btn').boundingBox();
    assertBoxWithinViewport(
      mobileLvRerollBox,
      viewportWidth,
      viewportHeight,
      'roguelite-levelup-reroll-btn',
    );

    const mobileCardBoxes: RectBox[] = [];
    for (let i = 0; i < 3; i += 1) {
      const cardBox = await page.getByTestId(`roguelite-levelup-card-${i}`).boundingBox();
      assertBoxWithinViewport(
        cardBox,
        viewportWidth,
        viewportHeight,
        `roguelite-levelup-card-${i}`,
      );
      expect(boxesOverlap(cardBox, mobileLvRerollBox)).toBe(false);
      for (let prev = 0; prev < mobileCardBoxes.length; prev += 1) {
        expect(boxesOverlap(mobileCardBoxes[prev]!, cardBox)).toBe(false);
      }
      mobileCardBoxes.push(cardBox);
    }

    const levelUpOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(levelUpOverflow).toBeLessThanOrEqual(2);

    await page.getByTestId('roguelite-levelup-reroll-btn').click();
    await expect(page.getByTestId('roguelite-levelup-card-0')).toBeVisible();
    await page.getByTestId('roguelite-levelup-card-0').click();
    await expect(mobileLevelUpModal).toBeHidden();

    // Verify Special Shop fits cleanly inside 844x390
    const shopModal = page.getByTestId('roguelite-shop-modal');
    await expect(shopModal).toBeVisible();
    const shopCard = shopModal.locator('.ck-parchment').first();
    const shopCardBox = await shopCard.boundingBox();
    assertBoxWithinViewport(shopCardBox, viewportWidth, viewportHeight, 'roguelite-shop-card');

    const nextWaveBtnBox = await page.getByTestId('roguelite-shop-next-wave-btn').boundingBox();
    assertBoxWithinViewport(
      nextWaveBtnBox,
      viewportWidth,
      viewportHeight,
      'roguelite-shop-next-wave-btn',
    );

    // Stats panel must dock to the right of the shop shelf (never stacked underneath obscuring buy buttons)
    const mainPaneBox = await page.getByTestId('roguelite-shop-main-pane').boundingBox();
    const shelfBox = await page.getByTestId('roguelite-shop-shelf').boundingBox();
    const statsPanelBox = await page.getByTestId('roguelite-shop-stats-panel').boundingBox();
    assertBoxWithinViewport(mainPaneBox, viewportWidth, viewportHeight, 'roguelite-shop-main-pane');
    assertBoxWithinViewport(
      statsPanelBox,
      viewportWidth,
      viewportHeight,
      'roguelite-shop-stats-panel',
    );
    expect(shelfBox, 'roguelite-shop-shelf boundingBox must exist').not.toBeNull();
    expect(boxesOverlap(mainPaneBox, statsPanelBox)).toBe(false);
    expect(boxesOverlap(shelfBox!, statsPanelBox)).toBe(false);
    expect(
      statsPanelBox.x,
      'stats panel should sit to the right of shop shelf',
    ).toBeGreaterThanOrEqual(mainPaneBox.x + mainPaneBox.width - 2);

    // Next Wave CTA docks in bottom-right under stats panel so left main pane extends to bottom
    expect(
      nextWaveBtnBox.x,
      'next-wave CTA should sit in bottom-right stats column',
    ).toBeGreaterThanOrEqual(mainPaneBox.x + mainPaneBox.width - 2);
    expect(
      mainPaneBox.y + mainPaneBox.height,
      'main pane should extend down beside the bottom-right next-wave CTA',
    ).toBeGreaterThanOrEqual(nextWaveBtnBox.y);

    // All 4 shop offer buy buttons must be fully visible above the fold inside the main pane
    for (let slot = 0; slot < 4; slot += 1) {
      const buyBtnBox = await page.getByTestId(`roguelite-shop-buy-${slot}`).boundingBox();
      assertBoxWithinViewport(
        buyBtnBox,
        viewportWidth,
        viewportHeight,
        `roguelite-shop-buy-${slot}`,
      );
      expect(boxesOverlap(buyBtnBox, statsPanelBox)).toBe(false);
      expect(
        buyBtnBox.y + buyBtnBox.height,
        `roguelite-shop-buy-${slot} must not be clipped below main pane`,
      ).toBeLessThanOrEqual(mainPaneBox.y + mainPaneBox.height + 2);
    }

    // Left main pane must be fixed (no vertical scroll) while only Owned Items scrolls vertically
    const mainPaneScrollState = await page
      .getByTestId('roguelite-shop-main-pane')
      .evaluate((el) => {
        const style = window.getComputedStyle(el);
        return {
          overflowY: style.overflowY,
          scrollHeight: el.scrollHeight,
          clientHeight: el.clientHeight,
        };
      });
    expect(mainPaneScrollState.overflowY).toBe('hidden');
    expect(mainPaneScrollState.scrollHeight).toBeLessThanOrEqual(
      mainPaneScrollState.clientHeight + 2,
    );

    const ownedItemsScrollOverflowY = await page
      .getByTestId('roguelite-shop-owned-items-scroll')
      .evaluate((el) => window.getComputedStyle(el).overflowY);
    expect(ownedItemsScrollOverflowY).toBe('auto');

    // Modules and Owned Items share the lower main area side-by-side at equal fixed height
    const modulesBox = await page.getByTestId('roguelite-shop-modules').boundingBox();
    const ownedItemsBox = await page.getByTestId('roguelite-shop-owned-items').boundingBox();
    assertBoxWithinViewport(modulesBox, viewportWidth, viewportHeight, 'roguelite-shop-modules');
    assertBoxWithinViewport(
      ownedItemsBox,
      viewportWidth,
      viewportHeight,
      'roguelite-shop-owned-items',
    );
    expect(boxesOverlap(modulesBox, ownedItemsBox)).toBe(false);
    expect(boxesOverlap(ownedItemsBox, statsPanelBox)).toBe(false);
    expect(
      ownedItemsBox.x,
      'owned items panel should sit to the right of modules panel in compact landscape',
    ).toBeGreaterThanOrEqual(modulesBox.x + modulesBox.width - 2);
    expect(
      Math.abs(modulesBox.height - ownedItemsBox.height),
      'modules and owned items panels should match height',
    ).toBeLessThanOrEqual(2);

    // All 6 off-hand module slots (both rows) must fit fully inside modules panel with zero clipping
    for (let slotIdx = 0; slotIdx < 6; slotIdx += 1) {
      const slotBox = await page.getByTestId(`roguelite-shop-module-slot-${slotIdx}`).boundingBox();
      assertBoxWithinViewport(
        slotBox,
        viewportWidth,
        viewportHeight,
        `roguelite-shop-module-slot-${slotIdx}`,
      );
      expect(
        slotBox.y + slotBox.height,
        `module slot ${slotIdx} must not clip past modules panel bottom`,
      ).toBeLessThanOrEqual(modulesBox.y + modulesBox.height + 2);
    }

    // Buy a module + an item on mobile landscape -> verify occupied module card fits cleanly and owned item icon opens detail overlay
    let boughtMobileModule = false;
    let boughtMobileItemId = '';
    for (
      let attempt = 0;
      attempt < 8 && (!boughtMobileItemId || !boughtMobileModule);
      attempt += 1
    ) {
      const offers = await readShopOffers(page);
      const modOffer = !boughtMobileModule
        ? offers.find((o) => o.offerType === 'module' && !o.purchased)
        : undefined;
      if (modOffer) {
        await page.getByTestId(`roguelite-shop-buy-${modOffer.slotIndex}`).click();
        boughtMobileModule = true;
      }
      const itemOffer = !boughtMobileItemId
        ? offers.find((o) => o.offerType === 'item' && !o.purchased)
        : undefined;
      if (itemOffer) {
        boughtMobileItemId = itemOffer.refId;
        await page.getByTestId(`roguelite-shop-buy-${itemOffer.slotIndex}`).click();
      }
      if (!boughtMobileItemId || !boughtMobileModule) {
        await page.getByTestId('roguelite-shop-reroll-btn').click();
      }
    }
    expect(boughtMobileModule).toBe(true);
    expect(boughtMobileItemId).not.toBe('');

    // Sell button must NOT be exposed on occupied module slot card on mobile landscape
    await expect(page.getByTestId('roguelite-module-sell-0')).toHaveCount(0);
    const slot0Box = await page.getByTestId('roguelite-shop-module-slot-0').boundingBox();
    assertBoxWithinViewport(
      slot0Box,
      viewportWidth,
      viewportHeight,
      'occupied roguelite-shop-module-slot-0',
    );
    await page.getByTestId('roguelite-shop-module-slot-0').click();
    const detailCard = page.getByTestId('roguelite-owned-item-detail');
    await expect(detailCard).toBeVisible();
    assertBoxWithinViewport(
      await detailCard.boundingBox(),
      viewportWidth,
      viewportHeight,
      'mobile module detail modal',
    );
    assertBoxWithinViewport(
      await page.getByTestId('roguelite-module-sell-0').boundingBox(),
      viewportWidth,
      viewportHeight,
      'mobile detail roguelite-module-sell-0',
    );
    await page.getByTestId('roguelite-owned-item-detail-close').click();
    await expect(detailCard).toBeHidden();

    const mobileOwnedBtn = page.getByTestId(`roguelite-owned-item-${boughtMobileItemId}`);
    await expect(mobileOwnedBtn).toBeVisible();
    await mobileOwnedBtn.click();
    await expect(detailCard).toBeVisible();
    const detailBox = await detailCard.boundingBox();
    assertBoxWithinViewport(
      detailBox,
      viewportWidth,
      viewportHeight,
      'roguelite-owned-item-detail',
    );
    await page.getByTestId('roguelite-owned-item-detail-close').click();
    await expect(detailCard).toBeHidden();

    const shopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(shopOverflow).toBeLessThanOrEqual(2);

    expect(pageErrors).toEqual([]);
    await context.close();
  });

  test('v1.6-B UI polish: maxed shop item button, single-layer desktop shop scroll, and desktop/touch summary inspector for items, weapon mods, and modules', async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(90_000);
    const nowIso = '2026-12-15T12:00:00.000Z';
    const seededSave = {
      version: ROGUELITE_SAVE_SCHEMA_VERSION,
      meta: {
        version: ROGUELITE_SAVE_SCHEMA_VERSION,
        updatedAtIso: nowIso,
        bestScore: 18500,
        highestWave: 12,
        totalClears: 1,
        totalRuns: 3,
      },
      activeRun: {
        runId: 'e2e_v16b_shop_run',
        version: ROGUELITE_SAVE_SCHEMA_VERSION,
        startedAtIso: nowIso,
        updatedAtIso: nowIso,
        archetypeId: 'default_chef',
        weaponId: 'iron_spatula',
        combatStyle: 'melee',
        currentWave: 3,
        phase: 'shop',
        level: 4,
        xp: 10,
        gold: 500,
        leftoverBountyPool: 0,
        currentHp: 120,
        rerollCountThisShop: 0,
        levelUpStatDeltas: [],
        ownedItems: {
          rl_item_parry_wok_lid: 1,
          rl_item_cast_iron_skillet: 2,
        },
        equippedModules: [
          {
            instanceId: 'mod_inst_1',
            moduleId: 'mod_schnitzel_hammer',
            tier: 1,
            slotIndex: 0,
          },
          {
            instanceId: 'mod_inst_2',
            moduleId: 'mod_schnitzel_hammer',
            tier: 1,
            slotIndex: 1,
          },
        ],
        weaponModIds: ['wmod_spatula_flame_stirfry'],
        shopOffers: [
          {
            slotIndex: 0,
            offerType: 'item',
            refId: 'rl_item_parry_wok_lid',
            rarity: 'rare',
            price: 65,
            locked: false,
            purchased: false,
          },
          {
            slotIndex: 1,
            offerType: 'item',
            refId: 'rl_item_cast_iron_skillet',
            rarity: 'common',
            price: 35,
            locked: false,
            purchased: false,
          },
          {
            slotIndex: 2,
            offerType: 'module',
            refId: 'mod_chain_lightning_stove',
            rarity: 'common',
            tier: 1,
            price: 45,
            locked: false,
            purchased: false,
          },
          {
            slotIndex: 3,
            offerType: 'item',
            refId: 'rl_item_pepper_grinder',
            rarity: 'common',
            price: 35,
            locked: false,
            purchased: false,
          },
        ],
        totalKills: 85,
        bossesSlain: 1,
        score: 4200,
      },
      history: [
        {
          runId: 'e2e_v16b_hist_1',
          finishedAtIso: nowIso,
          cleared: false,
          reachedWave: 6,
          stageIndex: 2,
          floorIndex: 3,
          biomeId: 'seafood_sewers',
          weaponId: 'starlight_ladle',
          combatStyle: 'ranged',
          level: 8,
          score: 9600,
          totalKills: 210,
          bossesSlain: 1,
          equippedModules: [
            {
              instanceId: 'hist_mod_1',
              moduleId: 'mod_schnitzel_hammer',
              tier: 2,
              slotIndex: 0,
            },
          ],
          weaponModIds: ['wmod_ranged_multishot'],
          ownedItems: {
            rl_item_cast_iron_skillet: 2,
            rl_item_parry_wok_lid: 1,
          },
          runStats: {
            totalCombatSec: 265,
            eliteKills: 7,
            weaponDamage: 14200,
            moduleDamage: 5800,
            totalGoldEarned: 920,
            totalGoldSpent: 810,
            totalHitsTaken: 5,
            totalDodges: 3,
            totalHealing: 140,
            fastestBossKillSec: 18.4,
            bossSpeedBonusGold: 45,
            defeatCause: 'boss',
          },
        },
      ],
    };

    // --- Part A: Desktop (1280x720) ---
    const desktopCtx = await browser.newContext({
      baseURL,
      viewport: { width: 1280, height: 720 },
    });
    const page = await desktopCtx.newPage();
    const desktopErrors: string[] = [];
    page.on('pageerror', (err) => desktopErrors.push(err.message));

    await page.addInitScript(
      ({ key, payload }) => {
        window.localStorage.setItem(key, JSON.stringify(payload));
      },
      { key: ROGUELITE_STORAGE_KEY, payload: seededSave },
    );

    await page.goto(DEBUG_URL);
    await page.getByTestId('title-roguelite-btn').click();
    await expect(page.getByTestId('roguelite-start-modal')).toBeVisible();

    // Unified weapon grid (no split melee/ranged group headers, no weapon-mod badge pills)
    await expect(page.getByTestId('roguelite-weapon-grid')).toBeVisible();
    await expect(page.getByTestId('roguelite-weapon-group-melee')).toHaveCount(0);
    await expect(page.getByTestId('roguelite-weapon-group-ranged')).toHaveCount(0);
    await expect(page.locator('[data-testid^="roguelite-weapon-mods-badge-"]')).toHaveCount(0);

    // Quick style filter pills default to All (8 cards), filter Melee (5) & Ranged (3)
    await expect(page.locator('[data-testid^="roguelite-weapon-card-"]')).toHaveCount(8);
    await page.getByTestId('roguelite-weapon-filter-ranged').click();
    await expect(page.locator('[data-testid^="roguelite-weapon-card-"]')).toHaveCount(3);
    await page.getByTestId('roguelite-weapon-filter-melee').click();
    await expect(page.locator('[data-testid^="roguelite-weapon-card-"]')).toHaveCount(5);
    await page.getByTestId('roguelite-weapon-filter-all').click();
    await expect(page.locator('[data-testid^="roguelite-weapon-card-"]')).toHaveCount(8);

    // Inspect History Detail on desktop: 18 stats + click inspector for item, weapon mod, and module
    await page.getByTestId('roguelite-start-tab-history').click();
    await page.getByTestId('roguelite-history-entry-e2e_v16b_hist_1').click();
    await expect(page.getByTestId('roguelite-history-detail-summary-body')).toBeVisible();
    await expect(
      page.getByTestId('roguelite-history-detail-stats-grid').locator('[data-stat-key]'),
    ).toHaveCount(18);

    const desktopInspector = page.getByTestId('roguelite-history-detail-item-inspector');
    await page.getByTestId('roguelite-history-detail-item-rl_item_cast_iron_skillet').click();
    await expect(desktopInspector).toBeVisible();
    await expect(desktopInspector).toHaveAttribute('data-inspect-kind', 'item');

    await page.getByTestId('roguelite-history-detail-wmod-wmod_ranged_multishot').click();
    await expect(desktopInspector).toBeVisible();
    await expect(desktopInspector).toHaveAttribute('data-inspect-kind', 'weapon_mod');

    await page.getByTestId('roguelite-history-detail-module-hist_mod_1').click();
    await expect(desktopInspector).toBeVisible();
    await expect(desktopInspector).toHaveAttribute('data-inspect-kind', 'module');

    await page.getByTestId('roguelite-history-detail-inspector-close').click();
    await expect(desktopInspector).toBeHidden();

    // Resume seeded shop run -> verify maxed item button shows "已满层" disabled state & single-layer scroll
    await page.getByTestId('roguelite-start-tab-weapons').click();
    await page.getByTestId('roguelite-start-resume-btn').click();
    await expect(page.getByTestId('roguelite-shop-modal')).toBeVisible();

    const maxedBuyBtn = page.getByTestId('roguelite-shop-buy-0');
    await expect(maxedBuyBtn).toBeDisabled();
    await expect(maxedBuyBtn).toHaveAttribute('data-max-stacks', 'true');
    await expect(maxedBuyBtn).toContainText('已满层');

    const desktopScrollState = await page.getByTestId('roguelite-shop-main-pane').evaluate((el) => {
      const style = window.getComputedStyle(el);
      return {
        overflowY: style.overflowY,
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
      };
    });
    expect(desktopScrollState.overflowY).toBe('hidden');
    expect(desktopScrollState.scrollHeight).toBeLessThanOrEqual(
      desktopScrollState.clientHeight + 2,
    );

    expect(desktopErrors).toEqual([]);
    await desktopCtx.close();

    // --- Part B: Mobile Touch Landscape (844x390) ---
    const mobileCtx = await browser.newContext({
      baseURL,
      viewport: { width: 844, height: 390 },
      hasTouch: true,
      isMobile: true,
    });
    const mPage = await mobileCtx.newPage();
    const mobileErrors: string[] = [];
    mPage.on('pageerror', (err) => mobileErrors.push(err.message));

    await mPage.addInitScript(
      ({ key, payload }) => {
        window.localStorage.setItem(key, JSON.stringify(payload));
      },
      { key: ROGUELITE_STORAGE_KEY, payload: seededSave },
    );

    await mPage.goto(DEBUG_URL);
    await mPage.getByTestId('title-roguelite-btn').click();
    await expect(mPage.getByTestId('roguelite-start-modal')).toBeVisible();

    // Open History Detail on touch viewport: verify compact 12 -> 18 stats toggle & touch tap inspector does NOT flash-close
    await mPage.getByTestId('roguelite-start-tab-history').click();
    await mPage.getByTestId('roguelite-history-entry-e2e_v16b_hist_1').tap();
    await expect(mPage.getByTestId('roguelite-history-detail-summary-body')).toBeVisible();

    const mStatsGrid = mPage.getByTestId('roguelite-history-detail-stats-grid');
    await expect(mStatsGrid.locator('[data-stat-key]')).toHaveCount(12);
    await mPage.getByTestId('roguelite-history-detail-stats-toggle').tap();
    await expect(mStatsGrid.locator('[data-stat-key]')).toHaveCount(18);

    const mInspector = mPage.getByTestId('roguelite-history-detail-item-inspector');
    const mItemBtn = mPage.getByTestId('roguelite-history-detail-item-rl_item_cast_iron_skillet');
    await mItemBtn.tap();
    await expect(mInspector).toBeVisible();
    await expect(mInspector).toHaveAttribute('data-inspect-kind', 'item');
    // Second tap toggles inspector cleanly closed
    await mItemBtn.tap();
    await expect(mInspector).toBeHidden();

    // Tap weapon mod and off-hand module on touch device
    await mPage.getByTestId('roguelite-history-detail-wmod-wmod_ranged_multishot').tap();
    await expect(mInspector).toBeVisible();
    await expect(mInspector).toHaveAttribute('data-inspect-kind', 'weapon_mod');

    await mPage.getByTestId('roguelite-history-detail-module-hist_mod_1').tap();
    await expect(mInspector).toBeVisible();
    await expect(mInspector).toHaveAttribute('data-inspect-kind', 'module');

    expect(mobileErrors).toEqual([]);
    await mobileCtx.close();
  });

  test('verifies shop hover/focus stat delta preview, cap indicator, 2-into-1 merge slot highlight, and touch info-area preview without accidental buy', async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(60_000);
    const seededPreviewSave = {
      schemaVersion: ROGUELITE_SAVE_SCHEMA_VERSION,
      meta: {
        totalRuns: 1,
        bestScore: 5000,
        highestWave: 5,
        totalKills: 120,
        totalBossesSlain: 1,
        unlockedWeaponIds: ['iron_spatula'],
      },
      activeRun: {
        runId: 'e2e_shop_preview_run',
        phase: 'shop',
        currentWave: 5,
        totalWaves: 24,
        stageIndex: 2,
        floorIndex: 2,
        biomeId: 'seafood_sewers',
        weaponId: 'iron_spatula',
        combatStyle: 'melee',
        archetypeId: 'classic_chef',
        level: 6,
        xp: 0,
        gold: 500,
        leftoverBountyPool: 0,
        currentHp: 100,
        rerollCountThisShop: 0,
        levelUpStatDeltas: [{ dodgePct: ROGUELITE_STAT_CAPS.maxDodgePct }],
        ownedItems: {},
        equippedModules: [
          {
            instanceId: 'preview_mod_0',
            moduleId: 'mod_schnitzel_hammer',
            tier: 2,
            slotIndex: 0,
          },
        ],
        weaponModIds: [],
        shopOffers: [
          {
            slotIndex: 0,
            offerType: 'item',
            refId: 'rl_item_greased_kitchen_clogs',
            rarity: 'uncommon',
            price: 48,
            locked: false,
            purchased: false,
          },
          {
            slotIndex: 1,
            offerType: 'module',
            refId: 'mod_schnitzel_hammer',
            rarity: 'uncommon',
            tier: 2,
            price: 80,
            locked: false,
            purchased: false,
          },
          {
            slotIndex: 2,
            offerType: 'item',
            refId: 'rl_item_cast_iron_skillet',
            rarity: 'common',
            price: 30,
            locked: false,
            purchased: false,
          },
          {
            slotIndex: 3,
            offerType: 'item',
            refId: 'rl_item_pepper_grinder',
            rarity: 'common',
            price: 30,
            locked: false,
            purchased: false,
          },
        ],
        totalKills: 60,
        bossesSlain: 1,
        score: 3000,
      },
      history: [],
    };

    // Part A: Desktop hover + keyboard focus preview & 2-into-1 merge highlight
    const desktopCtx = await browser.newContext({
      baseURL,
      viewport: { width: 1280, height: 720 },
    });
    const page = await desktopCtx.newPage();
    const desktopErrors: string[] = [];
    page.on('pageerror', (err) => desktopErrors.push(err.message));

    await page.addInitScript(
      ({ key, payload }) => {
        window.localStorage.setItem(key, JSON.stringify(payload));
      },
      { key: ROGUELITE_STORAGE_KEY, payload: seededPreviewSave },
    );

    await page.goto(DEBUG_URL);
    await page.getByTestId('title-roguelite-btn').click();
    await page.getByTestId('roguelite-start-resume-btn').click();
    await expect(page.getByTestId('roguelite-shop-modal')).toBeVisible();

    // Hover item offer 0 (greased kitchen clogs: +moveSpeedPct, -armor, +dodgePct at hard cap)
    await page.getByTestId('roguelite-shop-offer-0').hover();
    await expect(page.getByTestId('roguelite-shop-stats-panel')).toHaveAttribute(
      'data-previewing',
      'true',
    );
    await expect(page.getByTestId('roguelite-shop-preview-banner')).toBeVisible();
    await expect(page.getByTestId('roguelite-stat-delta-moveSpeedPct')).toHaveAttribute(
      'data-delta-tone',
      'positive',
    );
    await expect(page.getByTestId('roguelite-stat-delta-armor')).toHaveAttribute(
      'data-delta-tone',
      'negative',
    );
    await expect(page.getByTestId('roguelite-stat-delta-dodgePct')).toHaveAttribute(
      'data-delta-tone',
      'capped',
    );

    // Move mouse away, then focus module offer 1 (T2 mod_schnitzel_hammer -> merges with slot 0 T2 -> T3)
    await page.mouse.move(10, 10);
    await page.getByTestId('roguelite-shop-buy-1').focus();
    const slot0 = page.getByTestId('roguelite-shop-module-slot-0');
    await expect(slot0).toHaveAttribute('data-merge-preview', 'true');
    await expect(slot0).toHaveAttribute('data-merge-upgrade', 'T2→T3');
    const mergeBadge = page.getByTestId('roguelite-module-merge-preview-badge-0');
    await expect(mergeBadge).toBeVisible();
    await expect(mergeBadge).toContainText('T2→T3');

    // Focus away from offer 1 -> merge highlight clears
    await page.getByTestId('roguelite-shop-next-wave-btn').focus();
    await expect(slot0).toHaveAttribute('data-merge-preview', 'false');

    expect(desktopErrors).toEqual([]);
    await desktopCtx.close();

    // Part B: Mobile Touch Landscape (844x390) — tapping card info area previews without buying
    const mobileCtx = await browser.newContext({
      baseURL,
      viewport: { width: 844, height: 390 },
      hasTouch: true,
      isMobile: true,
    });
    const mPage = await mobileCtx.newPage();
    const mobileErrors: string[] = [];
    mPage.on('pageerror', (err) => mobileErrors.push(err.message));

    await mPage.addInitScript(
      ({ key, payload }) => {
        window.localStorage.setItem(key, JSON.stringify(payload));
      },
      { key: ROGUELITE_STORAGE_KEY, payload: seededPreviewSave },
    );

    await mPage.goto(DEBUG_URL);
    await mPage.getByTestId('title-roguelite-btn').click();
    await mPage.getByTestId('roguelite-start-resume-btn').click();
    await expect(mPage.getByTestId('roguelite-shop-modal')).toBeVisible();

    const goldBefore = await mPage.getByTestId('roguelite-shop-gold').textContent();
    await mPage.getByTestId('roguelite-shop-preview-trigger-1').tap();
    await expect(mPage.getByTestId('roguelite-shop-module-slot-0')).toHaveAttribute(
      'data-merge-preview',
      'true',
    );
    await expect(mPage.getByTestId('roguelite-shop-offer-1')).toHaveAttribute(
      'data-purchased',
      'false',
    );
    expect(await mPage.getByTestId('roguelite-shop-gold').textContent()).toBe(goldBefore);

    // Tap item offer info area -> shows delta preview without purchasing
    await mPage.getByTestId('roguelite-shop-preview-trigger-0').tap();
    await expect(mPage.getByTestId('roguelite-stat-delta-moveSpeedPct')).toHaveAttribute(
      'data-delta-tone',
      'positive',
    );
    await expect(mPage.getByTestId('roguelite-shop-offer-0')).toHaveAttribute(
      'data-purchased',
      'false',
    );
    expect(await mPage.getByTestId('roguelite-shop-gold').textContent()).toBe(goldBefore);

    expect(mobileErrors).toEqual([]);
    await mobileCtx.close();
  });
});
