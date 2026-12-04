import { ENEMIES, type EnemyDef } from './enemies';
import { INGREDIENTS, type IngredientDef } from './ingredients';
import { QUEST_TEMPLATES, type QuestTemplateDef } from './quests';
import { RECIPES, type RecipeDef } from './recipes';
import { BIOMES, type BiomeDef } from './stages';
import {
  ACHIEVEMENTS,
  type AchievementDef,
  type AchievementId,
  type BiomeId,
  type SignatureSkillId,
} from './types';
import {
  SIGNATURE_SKILLS,
  SKILL_TREE_NODES,
  type SignatureSkillDef,
  type SkillNodeDef,
} from './upgrades';

export * from './types';
export * from './ingredients';
export * from './recipes';
export * from './enemies';
export * from './bosses';
export * from './blessings';
export * from './collectibles';
export * from './critic';
export * from './stages';
export * from './upgrades';
export * from './weapons';
export * from './quests';
export * from './assets';
export * from './format';
export * from './i18n';

function indexById<T extends { readonly id: string }>(
  items: readonly T[],
): ReadonlyMap<string, T> {
  return new Map(items.map((item) => [item.id, item]));
}

export const INGREDIENTS_BY_ID: ReadonlyMap<string, IngredientDef> =
  indexById(INGREDIENTS);

export const RECIPES_BY_ID: ReadonlyMap<string, RecipeDef> = indexById(RECIPES);

export const ENEMIES_BY_ID: ReadonlyMap<string, EnemyDef> = indexById(ENEMIES);

export const BIOMES_BY_ID: ReadonlyMap<BiomeId, BiomeDef> = new Map(
  BIOMES.map((biome) => [biome.id, biome]),
);

export const SKILL_NODES_BY_ID: ReadonlyMap<string, SkillNodeDef> =
  indexById(SKILL_TREE_NODES);

export const SIGNATURE_SKILLS_BY_ID: ReadonlyMap<
  SignatureSkillId,
  SignatureSkillDef
> = new Map(SIGNATURE_SKILLS.map((skill) => [skill.id, skill]));

export const QUEST_TEMPLATES_BY_ID: ReadonlyMap<string, QuestTemplateDef> =
  indexById(QUEST_TEMPLATES);

export const ACHIEVEMENTS_BY_ID: ReadonlyMap<AchievementId, AchievementDef> =
  new Map(ACHIEVEMENTS.map((ach) => [ach.id, ach]));

export interface DataValidationResult {
  readonly ok: boolean;
  readonly errors: readonly string[];
  readonly counts: {
    readonly ingredients: number;
    readonly recipes: number;
    readonly enemies: number;
    readonly biomes: number;
    readonly skillNodes: number;
    readonly signatureSkills: number;
    readonly questTemplates: number;
    readonly achievements: number;
  };
}

/**
 * Validates referential integrity across all src/data/ tables.
 * Catches typos or missing cross-references early during boot & CI tests.
 */
export function validateGameData(): DataValidationResult {
  const errors: string[] = [];

  // Duplicate ID checks
  const checkUnique = (label: string, items: readonly { readonly id: string }[]) => {
    const seen = new Set<string>();
    for (const item of items) {
      if (seen.has(item.id)) {
        errors.push(`Duplicate ${label} id: "${item.id}"`);
      }
      seen.add(item.id);
    }
  };

  checkUnique('ingredient', INGREDIENTS);
  checkUnique('recipe', RECIPES);
  checkUnique('enemy', ENEMIES);
  checkUnique('biome', BIOMES);
  checkUnique('skillNode', SKILL_TREE_NODES);
  checkUnique('signatureSkill', SIGNATURE_SKILLS);
  checkUnique('questTemplate', QUEST_TEMPLATES);

  // Recipe -> Ingredient & Biome checks
  let starterCount = 0;
  for (const recipe of RECIPES) {
    if (recipe.unlockRule.type === 'starter') {
      starterCount += 1;
    }
    if (!BIOMES_BY_ID.has(recipe.biomeId)) {
      errors.push(`Recipe "${recipe.id}" references unknown biome "${recipe.biomeId}"`);
    }
    if (recipe.ingredients.length === 0) {
      errors.push(`Recipe "${recipe.id}" has no ingredients`);
    }
    for (const req of recipe.ingredients) {
      if (!INGREDIENTS_BY_ID.has(req.ingredientId)) {
        errors.push(
          `Recipe "${recipe.id}" references unknown ingredient "${req.ingredientId}"`,
        );
      }
      if (req.quantity <= 0) {
        errors.push(`Recipe "${recipe.id}" has non-positive quantity for "${req.ingredientId}"`);
      }
    }
  }
  if (starterCount === 0) {
    errors.push('RECIPES must contain at least one starter recipe (e.g. mushroom_soup)');
  }

  // Enemy -> Ingredient & Biome & Spawner Child checks
  for (const enemy of ENEMIES) {
    if (!BIOMES_BY_ID.has(enemy.biomeId)) {
      errors.push(`Enemy "${enemy.id}" references unknown biome "${enemy.biomeId}"`);
    }
    if (!INGREDIENTS_BY_ID.has(enemy.guaranteedDrop.ingredientId)) {
      errors.push(
        `Enemy "${enemy.id}" drops unknown ingredient "${enemy.guaranteedDrop.ingredientId}"`,
      );
    }
    if (enemy.spawnChildEnemyId && !ENEMIES_BY_ID.has(enemy.spawnChildEnemyId)) {
      errors.push(
        `Enemy "${enemy.id}" spawns unknown child enemy "${enemy.spawnChildEnemyId}"`,
      );
    }
  }

  // Biome -> Layer -> Enemy & Unlock & Achievement checks
  for (const biome of BIOMES) {
    if (biome.unlockByClearingBiome && !BIOMES_BY_ID.has(biome.unlockByClearingBiome)) {
      errors.push(
        `Biome "${biome.id}" references unknown unlock biome "${biome.unlockByClearingBiome}"`,
      );
    }
    if (!ACHIEVEMENTS_BY_ID.has(biome.clearAchievementId)) {
      errors.push(
        `Biome "${biome.id}" references unknown achievement "${biome.clearAchievementId}"`,
      );
    }
    for (const layer of biome.layers) {
      if (layer.spawnPool.length === 0) {
        errors.push(`Biome "${biome.id}" layer ${layer.layerIndex} has empty spawnPool`);
      }
      for (const entry of layer.spawnPool) {
        if (!ENEMIES_BY_ID.has(entry.enemyId)) {
          errors.push(
            `Biome "${biome.id}" layer ${layer.layerIndex} references unknown enemy "${entry.enemyId}"`,
          );
        }
      }
    }
  }

  // Skill nodes -> prerequisites & signature skills
  for (const node of SKILL_TREE_NODES) {
    for (const prereq of node.prerequisites) {
      if (!SKILL_NODES_BY_ID.has(prereq)) {
        errors.push(`SkillNode "${node.id}" references unknown prerequisite "${prereq}"`);
      }
    }
    if (
      node.effect.signatureSkillId &&
      !SIGNATURE_SKILLS_BY_ID.has(node.effect.signatureSkillId)
    ) {
      errors.push(
        `SkillNode "${node.id}" references unknown signature skill "${node.effect.signatureSkillId}"`,
      );
    }
  }

  // Signature skills -> achievement checks
  for (const sig of SIGNATURE_SKILLS) {
    if (!ACHIEVEMENTS_BY_ID.has(sig.achievementId)) {
      errors.push(
        `SignatureSkill "${sig.id}" references unknown achievement "${sig.achievementId}"`,
      );
    }
  }

  // Quests -> optional filter checks
  for (const quest of QUEST_TEMPLATES) {
    if (quest.filter?.biomeId && !BIOMES_BY_ID.has(quest.filter.biomeId)) {
      errors.push(`Quest "${quest.id}" references unknown biome "${quest.filter.biomeId}"`);
    }
    if (quest.filter?.enemyId && !ENEMIES_BY_ID.has(quest.filter.enemyId)) {
      errors.push(`Quest "${quest.id}" references unknown enemy "${quest.filter.enemyId}"`);
    }
    if (quest.filter?.recipeId && !RECIPES_BY_ID.has(quest.filter.recipeId)) {
      errors.push(`Quest "${quest.id}" references unknown recipe "${quest.filter.recipeId}"`);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    counts: {
      ingredients: INGREDIENTS.length,
      recipes: RECIPES.length,
      enemies: ENEMIES.length,
      biomes: BIOMES.length,
      skillNodes: SKILL_TREE_NODES.length,
      signatureSkills: SIGNATURE_SKILLS.length,
      questTemplates: QUEST_TEMPLATES.length,
      achievements: ACHIEVEMENTS.length,
    },
  };
}
