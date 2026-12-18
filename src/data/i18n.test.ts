import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENTS,
  BIOME_BOSSES,
  BIOMES,
  BLESSING_CATEGORY_META,
  BLESSING_RARITY_META,
  BLESSING_RARITY_ORDER,
  BLESSING_SYNERGIES,
  BLESSINGS,
  ENEMIES,
  formatBlessingDesc,
  formatBlessingTitle,
  formatSynergyDesc,
  getWeaponMastery,
  I18N_MESSAGES,
  TROPHIES,
  type TranslationKey,
  t,
  WEAPON_MASTERY_TIERS,
  WEAPONS,
} from '@/data';
import { ROOM_KIND_META } from '@/game/core/SceneLayout';

const CJK_REGEX = /[\u4e00-\u9fff]/;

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

  it('has zero CJK characters leaked into any English i18n dictionary entry', () => {
    const leaks: string[] = [];
    for (const [key, value] of Object.entries(I18N_MESSAGES.en)) {
      if (CJK_REGEX.test(value)) {
        leaks.push(`${key}: ${value}`);
      }
    }
    expect(leaks).toEqual([]);
  });

  it('interpolates parameters via t() and preserves unknown tokens', () => {
    expect(t('zh', 'title_tagline', { biomes: 8, recipes: 32 })).toContain('8');
    expect(t('en', 'title_tagline', { biomes: 8, recipes: 32 })).toContain('32');
    expect(t('en', 'cookbook_title', { unlocked: 4, total: 32 })).toBe('📖 Chef Cookbook (4/32)');
    expect(t('zh', 'cookbook_title', { unlocked: 4 })).toBe('📖 大厨菜谱书（4/{total}）');
  });
});

describe('mainline English localization integrity (zero CJK leaks)', () => {
  const assertCleanEnglish = (label: string, value: string) => {
    expect(value.trim().length, `${label} must be non-empty`).toBeGreaterThan(0);
    expect(CJK_REGEX.test(value), `${label} must not contain CJK: "${value}"`).toBe(false);
  };

  it('covers all mainline Bosses, Enemies, Biome Traps, Achievements, and Dungeon Room Kinds', () => {
    for (const boss of BIOME_BOSSES) {
      assertCleanEnglish(`boss.${boss.id}.name`, boss.name);
      expect(boss.nameZh.trim().length).toBeGreaterThan(0);
    }

    for (const enemy of ENEMIES) {
      assertCleanEnglish(`enemy.${enemy.id}.name`, enemy.name);
      expect(enemy.nameZh.trim().length).toBeGreaterThan(0);
    }

    for (const biome of BIOMES) {
      assertCleanEnglish(`biome.${biome.id}.name`, biome.name);
      assertCleanEnglish(`biome.${biome.id}.trap.name`, biome.trap.name);
      expect(biome.trap.nameZh.trim().length).toBeGreaterThan(0);
    }

    for (const ach of ACHIEVEMENTS) {
      assertCleanEnglish(`achievement.${ach.id}.name`, ach.name);
      assertCleanEnglish(`achievement.${ach.id}.condition`, ach.condition);
    }

    for (const [kind, meta] of Object.entries(ROOM_KIND_META)) {
      assertCleanEnglish(`roomKind.${kind}.name`, meta.name);
    }
  });

  it('covers all 6 Weapons, Mastery Tiers, and Refinement copy in English', () => {
    for (const weapon of WEAPONS) {
      assertCleanEnglish(`weapon.${weapon.id}.name`, weapon.name);
      assertCleanEnglish(`weapon.${weapon.id}.tagline`, weapon.tagline);
      assertCleanEnglish(`weapon.${weapon.id}.passiveName`, weapon.passiveName);
      assertCleanEnglish(`weapon.${weapon.id}.passiveDesc`, weapon.passiveDesc);
      assertCleanEnglish(
        `weapon.${weapon.id}.masteryPerStar.perStarDesc`,
        weapon.masteryPerStar.perStarDesc,
      );
      assertCleanEnglish(
        `weapon.${weapon.id}.refinement.materialName`,
        weapon.refinement.materialName,
      );
      assertCleanEnglish(
        `weapon.${weapon.id}.refinement.materialDesc`,
        weapon.refinement.materialDesc,
      );
      assertCleanEnglish(
        `weapon.${weapon.id}.refinement.refinedTitle`,
        weapon.refinement.refinedTitle,
      );
      assertCleanEnglish(
        `weapon.${weapon.id}.refinement.refinedDesc`,
        weapon.refinement.refinedDesc,
      );
    }

    for (const tier of WEAPON_MASTERY_TIERS) {
      assertCleanEnglish(`weaponMasteryTier.${tier.stars}.label`, tier.label);
    }
    assertCleanEnglish('weaponMastery.novice.tierLabel', getWeaponMastery(0).tierLabel);
  });

  it('covers all 18 Blessings, 4 Rarities, 3 Categories, and 6 Synergies in English', () => {
    for (const rarity of BLESSING_RARITY_ORDER) {
      assertCleanEnglish(`blessingRarity.${rarity}.label`, BLESSING_RARITY_META[rarity].label);
    }
    for (const [cat, meta] of Object.entries(BLESSING_CATEGORY_META)) {
      assertCleanEnglish(`blessingCategory.${cat}.label`, meta.label);
    }

    for (const blessing of BLESSINGS) {
      assertCleanEnglish(`blessing.${blessing.id}.name`, blessing.name);
      for (const rarity of BLESSING_RARITY_ORDER) {
        assertCleanEnglish(
          `blessing.${blessing.id}.${rarity}.title`,
          formatBlessingTitle(blessing, rarity, 'en'),
        );
        assertCleanEnglish(
          `blessing.${blessing.id}.${rarity}.desc`,
          formatBlessingDesc(blessing, rarity, 'en', 'fungal_foyer'),
        );
      }
    }

    for (const syn of BLESSING_SYNERGIES) {
      assertCleanEnglish(`synergy.${syn.id}.name`, syn.name);
      const formatted = formatSynergyDesc(syn, 'en', 'starlight_royal_kitchen');
      assertCleanEnglish(`synergy.${syn.id}.shortDesc`, formatted.shortDesc);
      assertCleanEnglish(`synergy.${syn.id}.desc`, formatted.desc);
    }
  });

  it('covers all 32 Trophies (name, sourceName, flavor) in English', () => {
    for (const trophy of TROPHIES) {
      assertCleanEnglish(`trophy.${trophy.id}.name`, trophy.name);
      assertCleanEnglish(`trophy.${trophy.id}.sourceName`, trophy.sourceName);
      assertCleanEnglish(`trophy.${trophy.id}.flavor`, trophy.flavor);
    }
  });
});
