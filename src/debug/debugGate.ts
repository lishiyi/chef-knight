let debugModeOverrideForTest: boolean | null = null;

/** Test-only override to simulate production non-debug vs debug mode in unit tests. */
export function setDebugModeOverrideForTest(enabled: boolean | null): void {
  debugModeOverrideForTest = enabled;
}

/**
 * Gates Debug Panel access so normal production players cannot accidentally trigger
 * cheats via F1/F2/` while developers and E2E suites retain full access via
 * `import.meta.env.DEV` or `?debug=1`.
 */
export function isDebugModeEnabled(): boolean {
  if (debugModeOverrideForTest !== null) {
    return debugModeOverrideForTest;
  }
  if (typeof import.meta !== 'undefined' && import.meta.env?.DEV) {
    return true;
  }
  if (typeof window !== 'undefined' && typeof window.location?.search === 'string') {
    const params = new URLSearchParams(window.location.search);
    return params.has('debug') && params.get('debug') !== '0' && params.get('debug') !== 'false';
  }
  return false;
}
