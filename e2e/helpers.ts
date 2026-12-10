import { expect, type Page } from '@playwright/test';

export const SCREENSHOT_DIR = process.env.CK_SCREENSHOT_DIR || '';
export const DEBUG_URL = './?debug=1';

/**
 * Holds a directional movement key until the interact-prompt reflects the
 * target station state, eliminating brittle fixed-duration `waitForTimeout`
 * movement races across fast/slow CI runners.
 */
export async function walkUntilInteractPrompt(
  page: Page,
  key: string,
  expectedText: string | RegExp,
): Promise<void> {
  const interactPrompt = page.getByTestId('interact-prompt');
  await page.keyboard.down(key);
  try {
    await expect(interactPrompt).toBeVisible();
    await expect(interactPrompt).toContainText(expectedText);
  } finally {
    await page.keyboard.up(key);
  }
}

/**
 * Resizes the viewport and waits deterministically for layout & React effects
 * to reflect the new dimensions rather than sleeping for an arbitrary timeout.
 */
export async function setViewportAndWait(page: Page, width: number, height: number): Promise<void> {
  await page.setViewportSize({ width, height });
  await expect
    .poll(() => page.evaluate(() => ({ w: window.innerWidth, h: window.innerHeight })))
    .toEqual({ w: width, h: height });
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

export const EXPECTED_NEW_SPRITES = [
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

export const EXPECTED_BGM_TRACKS = [
  'assets/audio/bgm_kitchen.mp3',
  'assets/audio/bgm_fungal.mp3',
  'assets/audio/bgm_seafood.mp3',
  'assets/audio/bgm_jungle.mp3',
  'assets/audio/bgm_candy.mp3',
  'assets/audio/bgm_volcano.mp3',
  'assets/audio/bgm_freezer.mp3',
  'assets/audio/bgm_honey.mp3',
  'assets/audio/bgm_starlight.mp3',
  'assets/audio/bgm_boss.mp3',
  'assets/audio/bgm_urgent.mp3',
];
