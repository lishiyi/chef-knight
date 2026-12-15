export const PRELOAD_RELOAD_STORAGE_KEY = 'ck_preload_reload_build_id';

/**
 * Tracks the last buildId that triggered an automatic reload on `vite:preloadError`.
 * Prevents infinite reload loops within the same deployed build while allowing fresh
 * automatic recovery whenever a newer build is deployed in the same browser session.
 */
export function shouldReloadOnPreloadError(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null | undefined,
  buildId: string,
): boolean {
  const normalizedBuildId = buildId.trim() || 'dev';
  if (!storage) return true;
  try {
    if (storage.getItem(PRELOAD_RELOAD_STORAGE_KEY) === normalizedBuildId) {
      return false;
    }
    storage.setItem(PRELOAD_RELOAD_STORAGE_KEY, normalizedBuildId);
    return true;
  } catch {
    return true;
  }
}
