/**
 * Pure data definitions for all 6 Layer 4 Biome Mini-Bosses guarding the Golden Big Chest.
 * Zero React dependencies.
 */
import { HP_PER_CHEF_HAT } from '@/config/constants';
import type { BiomeId } from './types';

export type BossId =
  | 'boss_mushroom_king'
  | 'boss_kraken_chef'
  | 'boss_pineapple_titan'
  | 'boss_pepperoni_duke'
  | 'boss_ember_wyrm'
  | 'boss_frost_yeti_king'
  | 'boss_honey_queen'
  | 'boss_starlight_maitre';

export type BossSkillPattern =
  | 'spore_ring'
  | 'ink_fan'
  | 'charge_slam'
  | 'hybrid_volley'
  | 'flame_breath'
  | 'frost_charge'
  | 'honey_barrage'
  | 'star_cross_beam';

export type BossAnimStyle =
  | 'royal_bounce'
  | 'tentacle_glide'
  | 'heavy_stomp'
  | 'ooze_surge'
  | 'dragon_hover'
  | 'yeti_lumber'
  | 'queen_hover'
  | 'astral_float';

export interface BiomeBossDef {
  readonly id: BossId;
  readonly biomeId: BiomeId;
  /** Reference tier-3 (or iconic) enemy id for guaranteed high-value ingredient burst. */
  readonly lootEnemyId: string;
  readonly name: string;
  readonly nameZh: string;
  readonly maxHp: number;
  readonly radius: number;
  readonly moveSpeed: number;
  readonly pattern: BossSkillPattern;
  readonly telegraphSec: number;
  readonly cooldownSec: number;
  readonly skillDamage: number;
  readonly projectileColor: string;
  readonly auraColor: string;
  readonly auraRgb: string;
  readonly animStyle: BossAnimStyle;
  readonly burstIngredientCount: number;
  readonly bonusSpiceBags: number;
  readonly bonusGreenGems: number;
}

/**
 * DPS-calibrated Layer 4 Biome Mini-Bosses (target TTK ~4.5–7.5s at expected biome progression):
 * - Single-hit skill damage strictly locked at 20 HP (1 Chef Hat) with clear telegraphing
 * - Contact damage = 0 (cozy fair dodge play)
 * - Defeating the boss spawns a 1-HP Golden Big Chest (1-hit celebratory smash, auto-cracks on timeout).
 */
export const BIOME_BOSSES: readonly BiomeBossDef[] = [
  {
    id: 'boss_mushroom_king',
    biomeId: 'fungal_foyer',
    lootEnemyId: 'spider_eggs',
    name: 'Giant Cap Mushroom King',
    nameZh: '巨伞菌菇王',
    maxHp: 380,
    radius: 36,
    moveSpeed: 42,
    pattern: 'spore_ring',
    telegraphSec: 0.9,
    cooldownSec: 2.9,
    skillDamage: HP_PER_CHEF_HAT,
    projectileColor: '#ef4444',
    auraColor: '#f59e0b',
    auraRgb: '245,158,11',
    animStyle: 'royal_bounce',
    burstIngredientCount: 5,
    bonusSpiceBags: 2,
    bonusGreenGems: 2,
  },
  {
    id: 'boss_kraken_chef',
    biomeId: 'seafood_sewers',
    lootEnemyId: 'ink_squid',
    name: 'Abyssal Ink Kraken King',
    nameZh: '深海墨影乌贼王',
    maxHp: 1350,
    radius: 38,
    moveSpeed: 56,
    pattern: 'ink_fan',
    telegraphSec: 0.8,
    cooldownSec: 2.6,
    skillDamage: HP_PER_CHEF_HAT,
    projectileColor: '#e11d48',
    auraColor: '#8b5cf6',
    auraRgb: '139,92,246',
    animStyle: 'tentacle_glide',
    burstIngredientCount: 5,
    bonusSpiceBags: 2,
    bonusGreenGems: 2,
  },
  {
    id: 'boss_pineapple_titan',
    biomeId: 'juicy_jungle',
    lootEnemyId: 'pineapple_golem',
    name: 'Golden Pineapple Titan',
    nameZh: '黄金菠萝霸主',
    maxHp: 3400,
    radius: 40,
    moveSpeed: 50,
    pattern: 'charge_slam',
    telegraphSec: 0.78,
    cooldownSec: 2.7,
    skillDamage: HP_PER_CHEF_HAT,
    projectileColor: '#ef4444',
    auraColor: '#eab308',
    auraRgb: '234,179,8',
    animStyle: 'heavy_stomp',
    burstIngredientCount: 5,
    bonusSpiceBags: 2,
    bonusGreenGems: 2,
  },
  {
    id: 'boss_pepperoni_duke',
    biomeId: 'candy_caverns',
    lootEnemyId: 'pepperoni_slime',
    name: 'Sizzling Pepperoni Slime King',
    nameZh: '炙油香肠史莱姆王',
    maxHp: 7400,
    radius: 40,
    moveSpeed: 58,
    pattern: 'hybrid_volley',
    telegraphSec: 0.75,
    cooldownSec: 2.5,
    skillDamage: HP_PER_CHEF_HAT,
    projectileColor: '#ef4444',
    auraColor: '#f97316',
    auraRgb: '249,115,22',
    animStyle: 'ooze_surge',
    burstIngredientCount: 5,
    bonusSpiceBags: 2,
    bonusGreenGems: 2,
  },
  {
    id: 'boss_ember_wyrm',
    biomeId: 'sizzling_volcano',
    lootEnemyId: 'ember_dragonet',
    name: 'Crimson Ember Wyrm',
    nameZh: '赤焰龙王',
    maxHp: 18800,
    radius: 42,
    moveSpeed: 64,
    pattern: 'flame_breath',
    telegraphSec: 0.72,
    cooldownSec: 2.4,
    skillDamage: HP_PER_CHEF_HAT,
    projectileColor: '#ef4444',
    auraColor: '#ef4444',
    auraRgb: '239,68,68',
    animStyle: 'dragon_hover',
    burstIngredientCount: 5,
    bonusSpiceBags: 2,
    bonusGreenGems: 3,
  },
  {
    id: 'boss_frost_yeti_king',
    biomeId: 'frostbite_freezer',
    lootEnemyId: 'frost_salmon',
    name: 'Frostbite Yeti King',
    nameZh: '极地雪怪之王',
    maxHp: 43000,
    radius: 42,
    moveSpeed: 54,
    pattern: 'frost_charge',
    telegraphSec: 0.72,
    cooldownSec: 2.4,
    skillDamage: HP_PER_CHEF_HAT,
    projectileColor: '#f43f5e',
    auraColor: '#38bdf8',
    auraRgb: '56,189,248',
    animStyle: 'yeti_lumber',
    burstIngredientCount: 5,
    bonusSpiceBags: 2,
    bonusGreenGems: 3,
  },
  {
    id: 'boss_honey_queen',
    biomeId: 'amber_honey_cellar',
    lootEnemyId: 'oak_barrel_mimic',
    name: 'Amber Hive Queen',
    nameZh: '蜂巢女皇蜂',
    maxHp: 82000,
    radius: 44,
    moveSpeed: 58,
    pattern: 'honey_barrage',
    telegraphSec: 0.8,
    cooldownSec: 2.5,
    skillDamage: HP_PER_CHEF_HAT,
    projectileColor: '#e11d48',
    auraColor: '#f59e0b',
    auraRgb: '245,158,11',
    animStyle: 'queen_hover',
    burstIngredientCount: 5,
    bonusSpiceBags: 3,
    bonusGreenGems: 3,
  },
  {
    id: 'boss_starlight_maitre',
    biomeId: 'starlight_royal_kitchen',
    lootEnemyId: 'celestial_phoenix_chick',
    name: 'Starlight Maitre Golem',
    nameZh: '星辉大厨魔像',
    maxHp: 140000,
    radius: 46,
    moveSpeed: 52,
    pattern: 'star_cross_beam',
    telegraphSec: 0.9,
    cooldownSec: 2.55,
    skillDamage: HP_PER_CHEF_HAT,
    projectileColor: '#f43f5e',
    auraColor: '#a855f7',
    auraRgb: '168,85,247',
    animStyle: 'astral_float',
    burstIngredientCount: 6,
    bonusSpiceBags: 3,
    bonusGreenGems: 4,
  },
];

export const BIOME_BOSSES_BY_ID: ReadonlyMap<BossId, BiomeBossDef> = new Map(
  BIOME_BOSSES.map((b) => [b.id, b]),
);

export const BIOME_BOSS_BY_BIOME: ReadonlyMap<BiomeId, BiomeBossDef> = new Map(
  BIOME_BOSSES.map((b) => [b.biomeId, b]),
);
