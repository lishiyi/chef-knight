import { describe, expect, it, vi } from 'vitest';
import type { PlayerSpatialState } from '@/game/systems/MovementSystem';
import type { CanvasRenderHelpers } from '../RenderContext';
import { PlayerRenderer } from './PlayerRenderer';

function createMockCtx() {
  const scales: Array<{ readonly x: number; readonly y: number }> = [];
  const ctx = {
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn((x: number, y: number) => {
      scales.push({ x, y });
    }),
    rotate: vi.fn(),
    drawImage: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
  } as unknown as CanvasRenderingContext2D;

  return { ctx, scales };
}

function createMockHelpers(): CanvasRenderHelpers {
  const mockSprite = {} as HTMLImageElement;
  return {
    assets: {
      getReady: () => mockSprite,
      getWhiteSilhouette: () => null,
      getTintedSilhouette: () => null,
    },
    drawSoftContactShadow: vi.fn(),
    drawGlowAt: vi.fn(),
    fillRoundedRect: vi.fn(),
    strokeRoundedRect: vi.fn(),
  } as unknown as CanvasRenderHelpers;
}

function makePlayer(overrides: Partial<PlayerSpatialState> = {}): PlayerSpatialState {
  return {
    x: 400,
    y: 300,
    vx: 0,
    vy: 0,
    radius: 18,
    aimAngleRad: 0,
    isMoving: false,
    mouseWorldX: 500,
    mouseWorldY: 300,
    ...overrides,
  };
}

describe('PlayerRenderer kitchen facing persistence', () => {
  it('keeps facing left after moving left and stopping in the kitchen', () => {
    const renderer = new PlayerRenderer(createMockHelpers());
    const { ctx, scales } = createMockCtx();

    // Moving left in kitchen (showWeapon = false)
    renderer.drawPlayer(
      ctx,
      makePlayer({ vx: -160, isMoving: true }),
      false,
      0,
      0,
      0,
      null,
      1.0,
      false,
    );
    expect(scales.at(-1)?.x).toBeLessThan(0);

    // Stopping after moving left should preserve left facing
    renderer.drawPlayer(
      ctx,
      makePlayer({ vx: 0, vy: 0, isMoving: false }),
      false,
      0,
      0,
      0,
      null,
      1.2,
      false,
    );
    expect(scales.at(-1)?.x).toBeLessThan(0);

    // Pure vertical movement should also preserve left facing
    renderer.drawPlayer(
      ctx,
      makePlayer({ vx: 0, vy: -140, isMoving: true }),
      false,
      0,
      0,
      0,
      null,
      1.4,
      false,
    );
    expect(scales.at(-1)?.x).toBeLessThan(0);

    // Moving right flips back to right, and stopping preserves right facing
    renderer.drawPlayer(
      ctx,
      makePlayer({ vx: 160, isMoving: true }),
      false,
      0,
      0,
      0,
      null,
      1.6,
      false,
    );
    expect(scales.at(-1)?.x).toBeGreaterThan(0);

    renderer.drawPlayer(
      ctx,
      makePlayer({ vx: 0, vy: 0, isMoving: false }),
      false,
      0,
      0,
      0,
      null,
      1.8,
      false,
    );
    expect(scales.at(-1)?.x).toBeGreaterThan(0);
  });
});
