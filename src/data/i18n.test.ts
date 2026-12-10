import { describe, expect, it } from 'vitest';
import { I18N_MESSAGES, type TranslationKey, t } from '@/data/i18n';

function extractPlaceholders(template: string): string[] {
  const matches = new Set<string>();
  const regex = /\{([a-zA-Z0-9_]+)\}/g;
  for (const match of template.matchAll(regex)) {
    const token = match[1];
    if (token) matches.add(token);
  }
  return Array.from(matches).sort();
}

describe('i18n dictionary integrity', () => {
  const zhKeys = Object.keys(I18N_MESSAGES.zh).sort();
  const enKeys = Object.keys(I18N_MESSAGES.en).sort();

  it('keeps zh and en key sets 100% aligned', () => {
    const missingInEn = zhKeys.filter((k) => !(k in I18N_MESSAGES.en));
    const missingInZh = enKeys.filter((k) => !(k in I18N_MESSAGES.zh));
    expect(missingInEn).toEqual([]);
    expect(missingInZh).toEqual([]);
    expect(zhKeys).toEqual(enKeys);
  });

  it('has no empty or whitespace-only values in zh or en', () => {
    const emptyEntries: string[] = [];
    for (const locale of ['zh', 'en'] as const) {
      for (const [key, value] of Object.entries(I18N_MESSAGES[locale])) {
        if (typeof value !== 'string' || value.trim().length === 0) {
          emptyEntries.push(`${locale}.${key}`);
        }
      }
    }
    expect(emptyEntries).toEqual([]);
  });

  it('keeps interpolation placeholders consistent between zh and en', () => {
    const mismatches: Array<{ key: string; zh: string[]; en: string[] }> = [];
    for (const key of zhKeys as TranslationKey[]) {
      const zhPlaceholders = extractPlaceholders(I18N_MESSAGES.zh[key]);
      const enPlaceholders = extractPlaceholders(I18N_MESSAGES.en[key]);
      if (JSON.stringify(zhPlaceholders) !== JSON.stringify(enPlaceholders)) {
        mismatches.push({ key, zh: zhPlaceholders, en: enPlaceholders });
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('interpolates parameters via t() and preserves unknown tokens', () => {
    expect(t('zh', 'title_tagline', { biomes: 8, recipes: 32 })).toContain('8');
    expect(t('en', 'title_tagline', { biomes: 8, recipes: 32 })).toContain('32');
    expect(t('en', 'cookbook_title', { unlocked: 4, total: 32 })).toBe('📖 Chef Cookbook (4/32)');
    expect(t('zh', 'cookbook_title', { unlocked: 4 })).toBe('📖 大厨菜谱书（4/{total}）');
  });
});
