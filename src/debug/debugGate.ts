/**
 * Gates Debug Panel access so normal production players cannot accidentally trigger
 * cheats via F1/F2/` while developers and E2E suites retain full access via
 * `import.meta.env.DEV` or `?debug=1`.
 */
export function isDebugModeEnabled(): boolean {
  if (typeof import.meta !== 'undefined' && import.meta.env?.DEV) {
    return true;
  }
  if (typeof window !== 'undefined' && typeof window.location?.search === 'string') {
    const params = new URLSearchParams(window.location.search);
    return params.has('debug') && params.get('debug') !== '0' && params.get('debug') !== 'false';
  }
  return false;
}
