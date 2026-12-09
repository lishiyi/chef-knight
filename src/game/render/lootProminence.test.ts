import { describe, expect, it, vi } from 'vitest';
import type {
  EmberCharcoalPickupEntity,
  LootDropEntity,
  RecipeScrollEntity,
  SeasoningBagPickupEntity,
} from '@/game/core/DungeonEntities';
import { LootScrollRenderer, TIER1_INGREDIENT_PICKUP } from './entities/LootScrollRenderer';
import type { CanvasRenderHelpers } from './RenderContext';

interface RecordedArc {
  readonly r: number;
}

interface RecordedDrawImage {
  readonly w: number;
  readonly h: number;
  readonly alpha: number;
  readonly composite: string;
}

function createMockCtx() {
  const arcs: RecordedArc[] = [];
  const drawImages: RecordedDrawImage[] = [];
  const texts: string[] = [];
  const alphaHistory: number[] = [];
  const composites: string[] = [];

  let currentAlpha = 1;
  let currentComposite = 'source-over';
  const stack: Array<{ alpha: number; composite: string }> = [];

  const ctx = {
    get globalAlpha() {
      return currentAlpha;
    },
    set globalAlpha(v: number) {
      currentAlpha = v;
      alphaHistory.push(v);
    },
    get globalCompositeOperation() {
      return currentComposite;
    },
    set globalCompositeOperation(v: string) {
      currentComposite = v;
      composites.push(v);
    },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save: vi.fn(() => {
      stack.push({ alpha: currentAlpha, composite: currentComposite });
    }),
    restore: vi.fn(() => {
      const prev = stack.pop();
      if (prev) {
        currentAlpha = prev.alpha;
        currentComposite = prev.composite;
      }
    }),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn((_x: number, _y: number, r: number) => {
      arcs.push({ r });
    }),
    ellipse: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    clip: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    rotate: vi.fn(),
    setLineDash: vi.fn(),
    drawImage: vi.fn((_img: unknown, _x: number, _y: number, w: number, h: number) => {
      drawImages.push({ w, h, alpha: currentAlpha, composite: currentComposite });
    }),
    fillText: vi.fn((text: string) => {
      texts.push(text);
    }),
    strokeText: vi.fn(),
    measureText: vi.fn((text: string) => ({ width: text.length * 6 })),
  };

  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    arcs,
    drawImages,
    texts,
    alphaHistory,
    composites,
  };
}

function createHelpers(readyImage: unknown = { width: 64, height: 64 }): CanvasRenderHelpers {
  const glowCanvas = { width: 64, height: 64 } as unknown as HTMLCanvasElement;
  return {
    assets: {
      getReady: vi.fn(() => readyImage),
      getWhiteSilhouette: vi.fn(() => null),
    } as unknown as CanvasRenderHelpers['assets'],
    getGraphicsQuality: () => 'high',
    isInView: () => true,
    getGlowSprite: vi.fn(() => glowCanvas),
    drawGlowAt: vi.fn(),
    drawSoftContactShadow: vi.fn(),
    fillRoundedRect: vi.fn(),
    strokeRoundedRect: vi.fn(),
  };
}

describe('Dungeon Loot Visual Prominence Hierarchy', () => {
  it('renders Tier 1 ingredients with muted opacity, compact medallion, and no additive lighter glow', () => {
    const renderer = new LootScrollRenderer(createHelpers());
    const stationaryDrop: LootDropEntity = {
      id: 'loot_1',
      ingredientId: 'mushroom',
      quantity: 2,
      x: 200,
      y: 200,
      vx: 0,
      vy: 0,
      ageSec: 0.5,
      magnetized: false,
    };
    const magnetizedDrop: LootDropEntity = {
      ...stationaryDrop,
      id: 'loot_2',
      magnetized: true,
    };

    const stationaryRec = createMockCtx();
    renderer.drawLootDrops(stationaryRec.ctx, [stationaryDrop], 1.2);
    expect(stationaryRec.alphaHistory[0]).toBeLessThan(0.8);
    expect(stationaryRec.composites).not.toContain('lighter');
    expect(stationaryRec.arcs.some((a) => a.r === TIER1_INGREDIENT_PICKUP.medallionRadius)).toBe(
      true,
    );
    expect(
      stationaryRec.drawImages.some(
        (d) => d.w === TIER1_INGREDIENT_PICKUP.iconSize && d.h === TIER1_INGREDIENT_PICKUP.iconSize,
      ),
    ).toBe(true);

    const magnetizedRec = createMockCtx();
    renderer.drawLootDrops(magnetizedRec.ctx, [magnetizedDrop], 1.2);
    expect(magnetizedRec.alphaHistory[0]).toBeGreaterThan(stationaryRec.alphaHistory[0]!);
  });

  it('renders Tier 2 Seasoning Bags and Ember Charcoal with unified rare dimensions, full opacity, and additive glow', () => {
    const renderer = new LootScrollRenderer(createHelpers());
    const bag: SeasoningBagPickupEntity = {
      id: 'spice_1',
      x: 300,
      y: 260,
      radius: 16,
      quantity: 1,
      ageSec: 0.6,
      magnetized: false,
      collected: false,
    };
    const charcoal: EmberCharcoalPickupEntity = {
      id: 'charcoal_1',
      kind: 'ember_charcoal',
      x: 300,
      y: 260,
      radius: 16,
      quantity: 1,
      ageSec: 0.6,
      magnetized: false,
      collected: false,
    };

    const spiceRec = createMockCtx();
    renderer.drawSeasoningBags(spiceRec.ctx, [bag], 1.5);

    const charcoalRec = createMockCtx();
    renderer.drawEmberCharcoalDrops(charcoalRec.ctx, [charcoal], 1.5);

    // Both Tier 2 drops share full opacity, additive glow, 20px medallion, and 44px sprite
    expect(spiceRec.alphaHistory[0]).toBe(1);
    expect(charcoalRec.alphaHistory[0]).toBe(1);
    expect(spiceRec.composites).toContain('lighter');
    expect(charcoalRec.composites).toContain('lighter');
    expect(spiceRec.arcs.some((a) => a.r === 20)).toBe(true);
    expect(charcoalRec.arcs.some((a) => a.r === 20)).toBe(true);
    expect(spiceRec.drawImages.some((d) => d.w === 44 && d.h === 44)).toBe(true);
    expect(charcoalRec.drawImages.some((d) => d.w === 44 && d.h === 44)).toBe(true);
    expect(spiceRec.texts).toContain('🌶️ 香料');
    expect(charcoalRec.texts).toContain('🔥 炽焰炭晶');
  });

  it('renders Tier 3 Recipe Scrolls with the largest medallion, additive glow, and epic callout badge', () => {
    const renderer = new LootScrollRenderer(createHelpers());
    const scroll: RecipeScrollEntity = {
      id: 'scroll_1',
      recipeId: 'mushroom_soup',
      x: 400,
      y: 300,
      radius: 20,
      collected: false,
    };

    const scrollRec = createMockCtx();
    renderer.drawScrolls(scrollRec.ctx, [scroll], 2.0);

    expect(scrollRec.alphaHistory[0]).toBe(1);
    expect(scrollRec.composites).toContain('lighter');
    const maxMedallionRadius = Math.max(...scrollRec.arcs.map((a) => a.r));
    expect(maxMedallionRadius).toBeGreaterThanOrEqual(36);
    expect(scrollRec.texts).toContain('📜 新菜谱');
  });
});
