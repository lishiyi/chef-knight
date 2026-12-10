import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDefaultSettings, prefersReducedMotion } from '@/game/core/SaveManager';

describe('SaveManager reduced-motion defaults', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('defaults screenShakeEnabled and hitFlashEnabled to true when reduced motion is not requested', () => {
    vi.stubGlobal('window', {
      matchMedia: vi.fn((query: string) => ({
        matches: false,
        media: query,
      })),
    });

    expect(prefersReducedMotion()).toBe(false);
    const settings = createDefaultSettings();
    expect(settings.screenShakeEnabled).toBe(true);
    expect(settings.hitFlashEnabled).toBe(true);
  });

  it('defaults screenShakeEnabled and hitFlashEnabled to false when prefers-reduced-motion: reduce matches', () => {
    vi.stubGlobal('window', {
      matchMedia: vi.fn((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
      })),
    });

    expect(prefersReducedMotion()).toBe(true);
    const settings = createDefaultSettings();
    expect(settings.screenShakeEnabled).toBe(false);
    expect(settings.hitFlashEnabled).toBe(false);
  });
});
