/**
 * Incremental-game friendly large number formatter (K / M / B / T).
 * Preserves exact integers below 10,000 so early-game prices stay crisp.
 */
export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (abs < 10_000) {
    return `${sign}${Math.floor(abs)}`;
  }
  const tiers: readonly { readonly threshold: number; readonly suffix: string }[] = [
    { threshold: 1e15, suffix: 'Qa' },
    { threshold: 1e12, suffix: 'T' },
    { threshold: 1e9, suffix: 'B' },
    { threshold: 1e6, suffix: 'M' },
    { threshold: 1e3, suffix: 'K' },
  ];
  for (const tier of tiers) {
    if (abs >= tier.threshold) {
      const scaled = abs / tier.threshold;
      const digits = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
      return `${sign}${scaled
        .toFixed(digits)
        .replace(/\.0+$/, '')
        .replace(/(\.\d*[1-9])0+$/, '$1')}${tier.suffix}`;
    }
  }
  return `${sign}${Math.floor(abs)}`;
}
