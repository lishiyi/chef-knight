import { describe, expect, it } from 'vitest';
import type { RogueliteEquippedModule, RogueliteShopOffer } from '@/data/roguelite';
import { computeRogueliteStats, ROGUELITE_STAT_CAPS } from '@/game/roguelite/rogueliteStats';
import {
  formatStatDeltaChange,
  isRogueliteStatAtCap,
  simulateRogueliteOfferPreview,
} from './rogueliteUiHelpers';

describe('rogueliteShopPreview helpers', () => {
  it('simulates item offer stat deltas cleanly and marks ROGUELITE_STAT_CAPS saturation', () => {
    const currentStats = computeRogueliteStats({
      levelUpStatDeltas: [{ dodgePct: ROGUELITE_STAT_CAPS.maxDodgePct }],
    });
    expect(isRogueliteStatAtCap(currentStats, 'dodgePct')).toBe(true);
    expect(isRogueliteStatAtCap(currentStats, 'moveSpeedPct')).toBe(false);

    const offer: RogueliteShopOffer = {
      slotIndex: 0,
      offerType: 'item',
      refId: 'rl_item_greased_kitchen_clogs',
      rarity: 'uncommon',
      price: 48,
      locked: false,
      purchased: false,
    };

    const preview = simulateRogueliteOfferPreview({
      offer,
      currentStats,
      ownedItems: {},
      equippedModules: [],
    });

    expect(preview).not.toBeNull();
    expect(preview!.mergeHighlights.size).toBe(0);
    // moveSpeedPct increases, armor decreases, dodgePct stays clamped at hard cap
    expect(preview!.previewStats.moveSpeedMult).toBeGreaterThan(currentStats.moveSpeedMult);
    expect(preview!.previewStats.armor).toBeLessThan(currentStats.armor);
    expect(preview!.previewStats.dodgePct).toBe(ROGUELITE_STAT_CAPS.maxDodgePct);
    expect(preview!.previewStats.rawDeltas.dodgePct).toBeGreaterThan(
      currentStats.rawDeltas.dodgePct,
    );
  });

  it('highlights direct and cascading 2-into-1 merge slots without mutating inputs', () => {
    const currentStats = computeRogueliteStats({});
    const equippedModules: readonly RogueliteEquippedModule[] = [
      { instanceId: 'm1', moduleId: 'mod_schnitzel_hammer', tier: 2, slotIndex: 0 },
      { instanceId: 'm2', moduleId: 'mod_schnitzel_hammer', tier: 3, slotIndex: 2 },
    ];
    const offer: RogueliteShopOffer = {
      slotIndex: 1,
      offerType: 'module',
      refId: 'mod_schnitzel_hammer',
      rarity: 'uncommon',
      tier: 2,
      price: 75,
      locked: false,
      purchased: false,
    };

    const preview = simulateRogueliteOfferPreview({
      offer,
      currentStats,
      ownedItems: {},
      equippedModules,
    });

    expect(preview).not.toBeNull();
    // Primary slot 0 (T2 -> T3 -> cascades with slot 2 T3 -> T4)
    expect(preview!.mergeHighlights.get(0)).toEqual({
      slotIndex: 0,
      fromTier: 2,
      toTier: 4,
      role: 'primary',
    });
    expect(preview!.mergeHighlights.get(2)).toEqual({
      slotIndex: 2,
      fromTier: 3,
      toTier: 4,
      role: 'cascade',
    });
    // Input array untouched
    expect(equippedModules[0]?.tier).toBe(2);
    expect(equippedModules[1]?.tier).toBe(3);
  });

  it('formats signed stat change deltas accurately across unit types', () => {
    expect(formatStatDeltaChange(15, 'maxHp')).toBe('+15');
    expect(formatStatDeltaChange(-2, 'armor')).toBe('-2');
    expect(formatStatDeltaChange(0.5, 'hpRegenPerSec')).toBe('+0.5/s');
    expect(formatStatDeltaChange(0.1, 'moveSpeedPct')).toBe('+10%');
    expect(formatStatDeltaChange(-0.08, 'enemyBulletSpeedPct')).toBe('-8%');
  });
});
