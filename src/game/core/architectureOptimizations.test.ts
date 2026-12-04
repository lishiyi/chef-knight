import { describe, expect, it } from 'vitest';
import {
  BIOME_BOSSES,
  BIOMES,
  getBiomeCanvasAssetUrls,
  getBiomeFloorUrl,
  getBossSpriteUrl,
  getCoreCanvasAssetUrls,
} from '@/data';
import { BOSS_PATTERN_HANDLERS, TRAP_MECHANIC_HANDLERS } from '@/game/systems';

describe('Architecture & Performance Optimization Guards', () => {
  it('registers exhaustive TrapSystem and BossPatternSystem handlers for all 8 biomes', () => {
    for (const biome of BIOMES) {
      expect(
        TRAP_MECHANIC_HANDLERS[biome.trap.mechanic],
        `Missing trap handler for ${biome.id} (${biome.trap.mechanic})`,
      ).toBeDefined();
    }
    for (const boss of BIOME_BOSSES) {
      expect(
        BOSS_PATTERN_HANDLERS[boss.pattern],
        `Missing boss pattern handler for ${boss.id} (${boss.pattern})`,
      ).toBeDefined();
    }
  });

  it('splits Canvas asset preloading into Core + per-Biome tiers without eagerly loading unrelated biomes', () => {
    const core = new Set(getCoreCanvasAssetUrls());
    expect(core.size).toBeGreaterThan(20);
    // Core boot tier must NOT eagerly pull Biome 8 floor or boss textures
    expect(core.has(getBiomeFloorUrl('starlight_royal_kitchen'))).toBe(false);
    expect(core.has(getBossSpriteUrl('boss_starlight_maitre'))).toBe(false);

    for (const biome of BIOMES) {
      const biomeUrls = new Set(getBiomeCanvasAssetUrls(biome.id));
      expect(biomeUrls.has(getBiomeFloorUrl(biome.id))).toBe(true);
      const otherBiome = BIOMES.find((b) => b.id !== biome.id)!;
      expect(biomeUrls.has(getBiomeFloorUrl(otherBiome.id))).toBe(false);
    }
  });
});
