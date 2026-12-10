import { expect, test } from '@playwright/test';
import { EXPECTED_BGM_TRACKS, EXPECTED_NEW_SPRITES } from './helpers';

test.describe('Incremental PWA Manifest, Audio Assets & Service Worker', () => {
  test('ships incremental PWA delta manifest (version.json with chunks), 11 acoustic BGM MP3s, and 2-phase 3-tier Service Worker (sw.js)', async ({
    page,
  }) => {
    const versionRes = await page.request.get('./version.json');
    expect(versionRes.ok()).toBe(true);
    const manifest = (await versionRes.json()) as {
      buildId?: string;
      builtAt?: string;
      chunks?: string[];
      assetHashes?: Record<string, string>;
    };
    expect(typeof manifest.buildId).toBe('string');
    expect(manifest.buildId!.length).toBeGreaterThan(3);
    expect(Array.isArray(manifest.chunks)).toBe(true);
    expect(manifest.chunks!.length).toBeGreaterThan(0);
    expect(manifest.chunks!.some((c) => /(?:^|\/)debug-tools-/i.test(c))).toBe(false);
    expect(manifest.assetHashes).toBeTruthy();

    for (const relPath of [...EXPECTED_NEW_SPRITES, ...EXPECTED_BGM_TRACKS]) {
      expect(manifest.assetHashes![relPath], `Missing hash in version.json: ${relPath}`).toMatch(
        /^[0-9a-f]{8}$/,
      );
    }

    // Verify acoustic MP3s (including volcano, freezer, honey, starlight, boss, urgent) are served cleanly with real payload
    for (const trackPath of [
      './assets/audio/bgm_kitchen.mp3',
      './assets/audio/bgm_volcano.mp3',
      './assets/audio/bgm_freezer.mp3',
      './assets/audio/bgm_honey.mp3',
      './assets/audio/bgm_starlight.mp3',
      './assets/audio/bgm_boss.mp3',
      './assets/audio/bgm_urgent.mp3',
    ]) {
      const bgmRes = await page.request.get(trackPath);
      expect(bgmRes.ok(), `Failed to fetch ${trackPath}`).toBe(true);
      const bgmBytes = await bgmRes.body();
      expect(bgmBytes.byteLength).toBeGreaterThan(50_000);
    }

    // Verify 2-phase 3-tier incremental Service Worker is served cleanly
    const swRes = await page.request.get('./sw.js');
    expect(swRes.ok()).toBe(true);
    const swText = await swRes.text();
    expect(swText).toContain('chef-knight-shell-v1');
    expect(swText).toContain('chef-knight-chunks-v1');
    expect(swText).toContain('chef-knight-media-v1');
    expect(swText).toContain('SYNC_DELTA');
    expect(swText).toContain('PRUNE_STALE_CHUNKS');
    expect(swText).toContain('runWithConcurrency');
    expect(swText).toContain('NAVIGATE_TIMEOUT_MS');
    expect(swText).toContain('OPTIONAL_CHUNK_RE');
  });
});
