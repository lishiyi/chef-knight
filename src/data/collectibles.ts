import type { BossId } from './bosses';
import type { BiomeId } from './types';

export type TrophySourceKind = 'elite' | 'boss';

export interface TrophyDef {
  readonly id: string;
  readonly biomeId: BiomeId;
  readonly sourceKind: TrophySourceKind;
  /** EnemyDef.id for elite trophies, or BossId for boss trophies. */
  readonly sourceId: string;
  readonly name: string;
  readonly nameZh: string;
  readonly sourceName: string;
  readonly sourceNameZh: string;
  readonly flavor: string;
  readonly flavorZh: string;
  readonly spriteFile: string;
}

export interface TrophyBonusTotals {
  readonly collectedCount: number;
  readonly totalCount: number;
  readonly eliteCollectedCount: number;
  readonly bossCollectedCount: number;
  /** Number of biomes where all 4 trophies (3 elites + 1 boss) are collected. */
  readonly completedBiomeCount: number;
  readonly totalBiomeCount: number;
  /** Pure additive basic-attack damage bonus activated by completed 4/4 biome sets (+5% per biome). */
  readonly damageBonusPct: number;
  /** Pure additive global dish price bonus activated by completed 4/4 biome sets (+2% per biome). */
  readonly dishPriceBonusPct: number;
  /** Extra dungeon exploration seconds activated by completed 4/4 biome sets (+1s per biome). */
  readonly runDurationBonusSec: number;
  /** Restrained cooking speed bonus from trophies (+1% per trophy + +5% per completed 4/4 biome set). */
  readonly cookSpeedBonusPct: number;
  /** Restrained serving speed bonus from trophies (+1% per trophy). */
  readonly serveSpeedBonusPct: number;
  /** Biome IDs where all 4 trophies (3 elites + 1 boss) are collected. */
  readonly completedBiomeIds: readonly BiomeId[];
}

export const ELITE_TROPHY_BASE_CHANCE = 0.015;
export const ELITE_TROPHY_PITY_STEP = 0.0035;
export const ELITE_TROPHY_PITY_GUARANTEE = 50;

export const BOSS_TROPHY_BASE_CHANCE = 0.06;
export const BOSS_TROPHY_PITY_STEP = 0.02;
export const BOSS_TROPHY_PITY_GUARANTEE = 18;

/** Global bonuses activate ONLY when all 4 trophies of a biome are collected (pure collection focus). */
export const BIOME_SET_DAMAGE_BONUS = 0.05; // +5% basic attack damage per completed 4/4 biome
export const BIOME_SET_PRICE_BONUS = 0.02; // +2% global dish price per completed 4/4 biome
export const BIOME_SET_TIME_BONUS_SEC = 1; // +1s run duration per completed 4/4 biome
/** Restrained kitchen culinary resonance from display cabinet collection. */
export const TROPHY_COOK_SPEED_PER_ITEM = 0.01; // +1% cook speed per collected trophy
export const TROPHY_SERVE_SPEED_PER_ITEM = 0.01; // +1% serve speed per collected trophy
export const BIOME_SET_COOK_SPEED_BONUS = 0.05; // +5% extra cook speed per completed 4/4 biome set

/**
 * 32 hand-painted WebP rare monster/boss trophies (8 biomes × 4 per biome).
 */
export const TROPHIES: readonly TrophyDef[] = [
  // === Biome 1: Fungal Foyer ===
  {
    id: 'trophy_mushroom',
    biomeId: 'fungal_foyer',
    sourceKind: 'elite',
    sourceId: 'mushroom',
    name: 'Glowing Spore Lantern',
    nameZh: '发光孢子灯',
    sourceName: 'Mushroom Monster (Elite)',
    sourceNameZh: '蘑菇怪（精英）',
    flavor: 'Emits a warm golden glow from within its cap—perfect for late-night kitchen prep.',
    flavorZh: '菌伞内蕴暖黄微光，夜间摆在厨房案头最能提神醒脑。',
    spriteFile: 'trophy_mushroom.webp',
  },
  {
    id: 'trophy_tomato',
    biomeId: 'fungal_foyer',
    sourceKind: 'elite',
    sourceId: 'tomato',
    name: 'Ruby Tomato Jar',
    nameZh: '红玉番茄罐',
    sourceName: 'Tomato Monster (Elite)',
    sourceNameZh: '番茄怪（精英）',
    flavor: 'A gleaming ruby tomato preserved in honey amber whose sweet-tangy aroma never fades.',
    flavorZh: '以蜂蜜琥珀封存的晶莹红玉番茄，酸甜香气经年不散。',
    spriteFile: 'trophy_tomato.webp',
  },
  {
    id: 'trophy_spider_eggs',
    biomeId: 'fungal_foyer',
    sourceKind: 'elite',
    sourceId: 'spider_eggs',
    name: 'Gilded Silk Egg Casket',
    nameZh: '金丝蛛卵匣',
    sourceName: 'Spider Egg Sac (Elite)',
    sourceNameZh: '蜘蛛卵囊（精英）',
    flavor: 'Pearlescent spider eggs cradled in filigree gold—the rarest curio in Fungal Foyer.',
    flavorZh: '雕花金托捧起的珍珠光泽蛛卵，菌菇前厅最罕见的奇珍。',
    spriteFile: 'trophy_spider_eggs.webp',
  },
  {
    id: 'trophy_boss_mushroom_king',
    biomeId: 'fungal_foyer',
    sourceKind: 'boss',
    sourceId: 'boss_mushroom_king' satisfies BossId,
    name: 'Canopy Mushroom Crown',
    nameZh: '巨伞菌菇王冠',
    sourceName: 'Canopy Mushroom King',
    sourceNameZh: '巨伞菌菇王',
    flavor: 'An emerald-studded mini crown symbolizing conquest of the Fungal Foyer.',
    flavorZh: '镶嵌翠绿宝石的菌菇王小金冠，象征征服菌菇前厅的荣耀。',
    spriteFile: 'trophy_boss_mushroom_king.webp',
  },

  // === Biome 2: Seafood Sewers ===
  {
    id: 'trophy_sewer_prawn',
    biomeId: 'seafood_sewers',
    sourceKind: 'elite',
    sourceId: 'sewer_prawn',
    name: 'Crimson Prawn Brass Bell',
    nameZh: '赤虾黄铜摇铃',
    sourceName: 'Sewer Prawn (Elite)',
    sourceNameZh: '水道巨虾（精英）',
    flavor: 'A tavern bell cast with a crimson prawn handle; one ring summons a full house.',
    flavorZh: '以赤红虾甲铸柄的酒馆铜铃，一摇便能唤来满堂食客。',
    spriteFile: 'trophy_sewer_prawn.webp',
  },
  {
    id: 'trophy_clam_snapper',
    biomeId: 'seafood_sewers',
    sourceKind: 'elite',
    sourceId: 'clam_snapper',
    name: 'Iridescent Pearl Clam Box',
    nameZh: '彩珠河蚌宝匣',
    sourceName: 'Clam Snapper (Elite)',
    sourceNameZh: '铁壳蛤蜊（精英）',
    flavor: 'A mother-of-pearl clam box shimmering with rainbow luster around a rosy pearl.',
    flavorZh: '开合间流转七彩贝光的河蚌礼盒，正中卧着一颗圆润粉珠。',
    spriteFile: 'trophy_clam_snapper.webp',
  },
  {
    id: 'trophy_ink_squid',
    biomeId: 'seafood_sewers',
    sourceKind: 'elite',
    sourceId: 'ink_squid',
    name: 'Abyssal Squid Inkwell',
    nameZh: '深海乌贼墨玉瓶',
    sourceName: 'Ink Squid (Elite)',
    sourceNameZh: '墨汁乌贼（精英）',
    flavor: 'Swirling starry midnight ink rumored to pen the most appetizing menus in the realm.',
    flavorZh: '星砂般旋转的蓝黑秘制墨汁，据说能写出最香的菜单。',
    spriteFile: 'trophy_ink_squid.webp',
  },
  {
    id: 'trophy_boss_kraken_chef',
    biomeId: 'seafood_sewers',
    sourceKind: 'boss',
    sourceId: 'boss_kraken_chef' satisfies BossId,
    name: 'Abyssal Kraken Anchor Crest',
    nameZh: '深渊章鱼金锚徽',
    sourceName: 'Abyssal Kraken Chef',
    sourceNameZh: '深海墨影乌贼王',
    flavor: 'A golden anchor emblem topped with a chef-hatted octopus—the supreme sewer trophy.',
    flavorZh: '戴着厨师帽的黄金章鱼船锚纹章，海鲜水道至高战利品。',
    spriteFile: 'trophy_boss_kraken_chef.webp',
  },

  // === Biome 3: Juicy Jungle ===
  {
    id: 'trophy_carnivorous_plant',
    biomeId: 'juicy_jungle',
    sourceKind: 'elite',
    sourceId: 'carnivorous_plant',
    name: 'Jade Chomper Terrarium',
    nameZh: '翡翠食人花牙瓶',
    sourceName: 'Carnivorous Plant (Elite)',
    sourceNameZh: '食人花（精英）',
    flavor: 'A playful mini vine still snapping inside a glass jar with a fresh herbal scent.',
    flavorZh: '玻璃标本瓶里依旧俏皮张合的迷你翠藤，自带清新草木香。',
    spriteFile: 'trophy_carnivorous_plant.webp',
  },
  {
    id: 'trophy_melon_boar',
    biomeId: 'juicy_jungle',
    sourceKind: 'elite',
    sourceId: 'melon_boar',
    name: 'Jungle Nectar Chalice',
    nameZh: '丛林果酿圣杯',
    sourceName: 'Melon Boar (Elite)',
    sourceNameZh: '西瓜野猪（精英）',
    flavor: 'A carved wooden goblet prized by boars, brimming with luminous jungle fruit.',
    flavorZh: '野猪珍藏的雕木果酿高脚杯，盛满晶莹发光的丛林甜果。',
    spriteFile: 'trophy_melon_boar.webp',
  },
  {
    id: 'trophy_pineapple_golem',
    biomeId: 'juicy_jungle',
    sourceKind: 'elite',
    sourceId: 'pineapple_golem',
    name: 'Golden Pineapple Tiara',
    nameZh: '黄金菠萝小皇冠',
    sourceName: 'Pineapple Golem (Elite)',
    sourceNameZh: '菠萝巨像（精英）',
    flavor: 'A mini golden pineapple coronet radiating the sweet warmth of tropical sunshine.',
    flavorZh: '金叶簇拥的迷你金菠萝桂冠，散发热带阳光般的甜香。',
    spriteFile: 'trophy_pineapple_golem.webp',
  },
  {
    id: 'trophy_boss_pineapple_titan',
    biomeId: 'juicy_jungle',
    sourceKind: 'boss',
    sourceId: 'boss_pineapple_titan' satisfies BossId,
    name: 'Pineapple Titan Totem',
    nameZh: '菠萝泰坦图腾像',
    sourceName: 'Golden Pineapple Titan',
    sourceNameZh: '黄金菠萝霸主',
    flavor: 'An ancient wooden idol with glowing amber eyes, said to bless the kitchen’s harvest.',
    flavorZh: '目含暖金微光的古木雕像，相传能保佑整间厨房五谷丰登。',
    spriteFile: 'trophy_boss_pineapple_titan.webp',
  },

  // === Biome 4: Candy Caverns ===
  {
    id: 'trophy_gummy_knight',
    biomeId: 'candy_caverns',
    sourceKind: 'elite',
    sourceId: 'gummy_knight',
    name: 'Crystal Gummy Mini-Helm',
    nameZh: '晶糖骑士迷你盔',
    sourceName: 'Gummy Knight (Elite)',
    sourceNameZh: '软糖骑士（精英）',
    flavor: 'A translucent berry-gummy helmet complete with spun-caramel plumes.',
    flavorZh: '半透明莓果软糖铸成的精致头盔，连羽饰都是焦糖拉丝。',
    spriteFile: 'trophy_gummy_knight.webp',
  },
  {
    id: 'trophy_marshmallow_puff',
    biomeId: 'candy_caverns',
    sourceKind: 'elite',
    sourceId: 'marshmallow_puff',
    name: 'Cloud Marshmallow Music Box',
    nameZh: '云朵棉花糖八音盒',
    sourceName: 'Marshmallow Puff (Elite)',
    sourceNameZh: '棉花糖软怪（精英）',
    flavor: 'A starry cloud music box that chimes a cheerful patisserie melody as it turns.',
    flavorZh: '旋转时会飘出轻快甜品店旋律的星辰云朵八音盒。',
    spriteFile: 'trophy_marshmallow_puff.webp',
  },
  {
    id: 'trophy_pepperoni_slime',
    biomeId: 'candy_caverns',
    sourceKind: 'elite',
    sourceId: 'pepperoni_slime',
    name: 'Sizzling Pepperoni Medal',
    nameZh: '炙烤香肠勋章',
    sourceName: 'Pepperoni Slime (Elite)',
    sourceNameZh: '炙烤香肠史莱姆（精英）',
    flavor:
      'A bronze-and-ruby pizza medallion so savory you can almost smell it through the glass.',
    flavorZh: '青铜与红宝石镶边的香肠披萨徽章，油香仿佛透过橱窗扑面而来。',
    spriteFile: 'trophy_pepperoni_slime.webp',
  },
  {
    id: 'trophy_boss_pepperoni_duke',
    biomeId: 'candy_caverns',
    sourceKind: 'boss',
    sourceId: 'boss_pepperoni_duke' satisfies BossId,
    name: 'Pepperoni Duke’s Golden Scepter',
    nameZh: '香肠公爵黄金权杖',
    sourceName: 'Sizzling Pepperoni Duke',
    sourceNameZh: '炙油香肠史莱姆王',
    flavor: 'A miniature royal scepter crowned with molten cheese—token of the Candy Caverns.',
    flavorZh: '顶冠流淌浓香芝士的迷你王杖，糖果洞窟霸主的专属信物。',
    spriteFile: 'trophy_boss_pepperoni_duke.webp',
  },

  // === Biome 5: Sizzling Volcano ===
  {
    id: 'trophy_chili_imp',
    biomeId: 'sizzling_volcano',
    sourceKind: 'elite',
    sourceId: 'chili_imp',
    name: 'Blazing Chili Iron Lantern',
    nameZh: '烈焰辣椒铁灯笼',
    sourceName: 'Chili Imp (Elite)',
    sourceNameZh: '赤焰辣椒妖（精英）',
    flavor: 'An ever-burning chili lantern radiating the exact cozy heat of a perfect sear.',
    flavorZh: '永不熄灭的赤椒小灯笼，靠近便能感到恰到好处的旺火余温。',
    spriteFile: 'trophy_chili_imp.webp',
  },
  {
    id: 'trophy_lava_steak',
    biomeId: 'sizzling_volcano',
    sourceKind: 'elite',
    sourceId: 'lava_steak',
    name: 'Obsidian Sear Skillet',
    nameZh: '黑曜石炙烤铁锅',
    sourceName: 'Lava Steak (Elite)',
    sourceNameZh: '熔岩炙烤牛排怪（精英）',
    flavor:
      'A miniature cast-iron skillet over glowing lava rock—its steak stays forever medium-rare.',
    flavorZh: '架在微光火山岩上的迷你铸铁煎锅，锅中牛排永远恰至五分熟。',
    spriteFile: 'trophy_lava_steak.webp',
  },
  {
    id: 'trophy_ember_dragonet',
    biomeId: 'sizzling_volcano',
    sourceKind: 'elite',
    sourceId: 'ember_dragonet',
    name: 'Ember Dragon Reverse Scale',
    nameZh: '余烬炎龙逆鳞',
    sourceName: 'Ember Dragonet (Elite)',
    sourceNameZh: '余烬火龙仔（精英）',
    flavor: 'An iridescent crimson-gold dragon scale that crackles with tiny sparks at its base.',
    flavorZh: '赤金虹彩的火龙鳞片摆件，底座不时跃出细碎星火。',
    spriteFile: 'trophy_ember_dragonet.webp',
  },
  {
    id: 'trophy_boss_ember_wyrm',
    biomeId: 'sizzling_volcano',
    sourceKind: 'boss',
    sourceId: 'boss_ember_wyrm' satisfies BossId,
    name: 'Ember Wyrm Heartstone',
    nameZh: '赤焰龙王心晶',
    sourceName: 'Ember Wyrm Sovereign',
    sourceNameZh: '赤焰龙王',
    flavor: 'A magma ruby gripped in golden dragon claws—the fiercest glory of Sizzling Volcano.',
    flavorZh: '金龙双爪紧捧的熔岩红宝石心晶，炙热火山最炽烈的荣耀。',
    spriteFile: 'trophy_boss_ember_wyrm.webp',
  },

  // === Biome 6: Frostbite Freezer ===
  {
    id: 'trophy_ice_cube_slime',
    biomeId: 'frostbite_freezer',
    sourceKind: 'elite',
    sourceId: 'ice_cube_slime',
    name: 'Permafrost Crystal Prism',
    nameZh: '永冻冰晶棱镜',
    sourceName: 'Ice Cube Slime (Elite)',
    sourceNameZh: '方冰块史莱姆（精英）',
    flavor:
      'An unmelting crystal ice cube hovering over silver, keeping the kitchen crisp and fresh.',
    flavorZh: '悬浮于寒银底座之上的永不融化水晶冰块，为厨房带来清凉保鲜。',
    spriteFile: 'trophy_ice_cube_slime.webp',
  },
  {
    id: 'trophy_snow_cone_yeti',
    biomeId: 'frostbite_freezer',
    sourceKind: 'elite',
    sourceId: 'snow_cone_yeti',
    name: 'Rainbow Snow-Cone Goblet',
    nameZh: '彩虹刨冰银圣杯',
    sourceName: 'Snow Cone Yeti (Elite)',
    sourceNameZh: '刨冰雪怪（精英）',
    flavor: 'An ice-carved goblet drizzled with rainbow syrup that cools the room on sight.',
    flavorZh: '浇满七彩果浆的晶莹冰雕圣杯，光是看着就令人暑气全消。',
    spriteFile: 'trophy_snow_cone_yeti.webp',
  },
  {
    id: 'trophy_frost_salmon',
    biomeId: 'frostbite_freezer',
    sourceKind: 'elite',
    sourceId: 'frost_salmon',
    name: 'Arctic Salmon Crest Shield',
    nameZh: '极地银鲑纹章盾',
    sourceName: 'Frost Salmon (Elite)',
    sourceNameZh: '极地冰鲑鱼（精英）',
    flavor: 'A silver wall shield of a leaping frost-blue salmon, coveted by sashimi masters.',
    flavorZh: '寒冰蓝鳞银鲑跃浪而起的雕银壁盾，刺身大师梦寐以求的藏品。',
    spriteFile: 'trophy_frost_salmon.webp',
  },
  {
    id: 'trophy_boss_frost_yeti_king',
    biomeId: 'frostbite_freezer',
    sourceKind: 'boss',
    sourceId: 'boss_frost_yeti_king' satisfies BossId,
    name: 'Frost Yeti King’s Ice Crown',
    nameZh: '极寒雪怪王冰冠',
    sourceName: 'Frost Yeti King',
    sourceNameZh: '极地雪怪之王',
    flavor: 'A frost-silver crown inlaid with glacial sapphires, proving mastery of the Freezer.',
    flavorZh: '镶嵌冰蓝宝石的霜银王冠，见证大厨踏平极寒冰窖的巅峰伟业。',
    spriteFile: 'trophy_boss_frost_yeti_king.webp',
  },

  // === Biome 7: Amber Honey Cellar ===
  {
    id: 'trophy_honey_bee_pup',
    biomeId: 'amber_honey_cellar',
    sourceKind: 'elite',
    sourceId: 'honey_bee_pup',
    name: 'Golden Wax Hex-Lantern',
    nameZh: '金蜡六角灯',
    sourceName: 'Honey Bee Pup (Elite)',
    sourceNameZh: '蜜蜡蜂宝（精英）',
    flavor: 'A warm hexagonal brass lamp carved from beeswax with a gentle wildflower scent.',
    flavorZh: '蜂蜡雕琢的暖金六角黄铜桌灯，散发淡淡百花蜜香。',
    spriteFile: 'trophy_honey_bee_pup.webp',
  },
  {
    id: 'trophy_aged_cheese_wheel',
    biomeId: 'amber_honey_cellar',
    sourceKind: 'elite',
    sourceId: 'aged_cheese_wheel',
    name: 'Black Truffle Cheese Knife Stand',
    nameZh: '黑松露芝士刀座',
    sourceName: 'Aged Cheese Wheel (Elite)',
    sourceNameZh: '陈酿芝士怪（精英）',
    flavor:
      'A walnut knife stand inlaid with a black truffle crest, beloved by cellar connoisseurs.',
    flavorZh: '镶嵌黑松露纹章的胡桃木刀架，酒窖品鉴师的挚爱藏品。',
    spriteFile: 'trophy_aged_cheese_wheel.webp',
  },
  {
    id: 'trophy_oak_barrel_mimic',
    biomeId: 'amber_honey_cellar',
    sourceKind: 'elite',
    sourceId: 'oak_barrel_mimic',
    name: 'Mini Century Oak Cask',
    nameZh: '微缩百年橡木桶',
    sourceName: 'Oak Barrel Mimic (Elite)',
    sourceNameZh: '橡木酒桶精（精英）',
    flavor: 'A brass-hooped miniature oak cask—shake it gently to hear vintage amber slosh inside.',
    flavorZh: '黄铜箍边的迷你陈酿橡木桶，轻晃便能听见琥珀佳酿流淌。',
    spriteFile: 'trophy_oak_barrel_mimic.webp',
  },
  {
    id: 'trophy_boss_honey_queen',
    biomeId: 'amber_honey_cellar',
    sourceKind: 'boss',
    sourceId: 'boss_honey_queen' satisfies BossId,
    name: 'Honey Queen’s Amber Scepter',
    nameZh: '女皇蜂琥珀权杖',
    sourceName: 'Hive Honey Queen',
    sourceNameZh: '蜂巢女皇蜂',
    flavor: 'A golden bee scepter resting on crimson velvet—supreme honor of the Honey Cellar.',
    flavorZh: '卧于酒红绒垫上的金蜜蜂王权杖，象征征服琥珀酒窖的至高荣耀。',
    spriteFile: 'trophy_boss_honey_queen.webp',
  },

  // === Biome 8: Starlight Royal Kitchen ===
  {
    id: 'trophy_star_puff_sprite',
    biomeId: 'starlight_royal_kitchen',
    sourceKind: 'elite',
    sourceId: 'star_puff_sprite',
    name: 'Celestial Glass Spice Vial',
    nameZh: '星象琉璃调味瓶',
    sourceName: 'Star Puff Sprite (Elite)',
    sourceNameZh: '星尘泡芙灵（精英）',
    flavor: 'A crystal vial swirling with miniature constellations beneath a glowing star stopper.',
    flavorZh: '瓶中流转微缩银河星座的琉璃宝瓶，星辰塞帽自带微光。',
    spriteFile: 'trophy_star_puff_sprite.webp',
  },
  {
    id: 'trophy_astral_caviar_shell',
    biomeId: 'starlight_royal_kitchen',
    sourceKind: 'elite',
    sourceId: 'astral_caviar_shell',
    name: 'Galactic Caviar Spoon Case',
    nameZh: '银河鱼子金匙匣',
    sourceName: 'Astral Caviar Shell (Elite)',
    sourceNameZh: '银河鱼子蚌（精英）',
    flavor: 'A pure gold tasting spoon in royal-blue velvet, oozing imperial kitchen prestige.',
    flavorZh: '绒面皇家蓝礼盒珍藏的纯金鱼子品鉴匙，尽显御膳房格调。',
    spriteFile: 'trophy_astral_caviar_shell.webp',
  },
  {
    id: 'trophy_celestial_phoenix_chick',
    biomeId: 'starlight_royal_kitchen',
    sourceKind: 'elite',
    sourceId: 'celestial_phoenix_chick',
    name: 'Moonlit Phoenix Plume Stand',
    nameZh: '月光凤羽摆件',
    sourceName: 'Celestial Phoenix Chick (Elite)',
    sourceNameZh: '煌金琉璃凤雏（精英）',
    flavor:
      'A radiant phoenix feather on a golden crescent, rumored to keep hearth fire ever true.',
    flavorZh: '新月金座托起的璀璨凤羽，传说可令灶火永葆恰到好处的火候。',
    spriteFile: 'trophy_celestial_phoenix_chick.webp',
  },
  {
    id: 'trophy_boss_starlight_maitre',
    biomeId: 'starlight_royal_kitchen',
    sourceKind: 'boss',
    sourceId: 'boss_starlight_maitre' satisfies BossId,
    name: 'Starlight Royal Chef Crown',
    nameZh: '星辉御厨王冠',
    sourceName: 'Starlight Maitre Golem',
    sourceNameZh: '星辉大厨魔像',
    flavor:
      'The ultimate chef crown set with astral sapphires, crowning the conqueror of all 8 realms!',
    flavorZh: '镶嵌星辰蓝钻的御厨终极王冠，见证大厨加冕全境八大秘境之巅！',
    spriteFile: 'trophy_boss_starlight_maitre.webp',
  },
];

export const TROPHIES_BY_ID: ReadonlyMap<string, TrophyDef> = new Map(
  TROPHIES.map((t) => [t.id, t]),
);

export const TROPHY_BY_SOURCE_ID: ReadonlyMap<string, TrophyDef> = new Map(
  TROPHIES.map((t) => [t.sourceId, t]),
);

/**
 * Computes effective drop probability including hidden bad-luck protection.
 * Elite: 1.5% base + 0.35% per miss, guaranteed on 50th defeat.
 * Boss: 6% base + 2% per miss, guaranteed on 18th defeat.
 */
export function getTrophyDropChance(sourceKind: TrophySourceKind, missCount: number): number {
  const safeMiss = Math.max(0, Math.floor(missCount));
  if (sourceKind === 'boss') {
    if (safeMiss + 1 >= BOSS_TROPHY_PITY_GUARANTEE) return 1;
    return Math.min(1, BOSS_TROPHY_BASE_CHANCE + safeMiss * BOSS_TROPHY_PITY_STEP);
  }
  if (safeMiss + 1 >= ELITE_TROPHY_PITY_GUARANTEE) return 1;
  return Math.min(1, ELITE_TROPHY_BASE_CHANCE + safeMiss * ELITE_TROPHY_PITY_STEP);
}

/**
 * Aggregates restrained pure-additive global bonuses from all collected trophies.
 */
export function computeTrophyBonuses(collectedIds: readonly string[]): TrophyBonusTotals {
  const uniqueSet = new Set(collectedIds.filter((id) => TROPHIES_BY_ID.has(id)));
  let eliteCollectedCount = 0;
  let bossCollectedCount = 0;
  const biomeCounts = new Map<BiomeId, number>();
  const biomeTotals = new Map<BiomeId, number>();

  for (const def of TROPHIES) {
    biomeTotals.set(def.biomeId, (biomeTotals.get(def.biomeId) ?? 0) + 1);
    if (uniqueSet.has(def.id)) {
      biomeCounts.set(def.biomeId, (biomeCounts.get(def.biomeId) ?? 0) + 1);
      if (def.sourceKind === 'boss') {
        bossCollectedCount += 1;
      } else {
        eliteCollectedCount += 1;
      }
    }
  }

  const completedBiomeIds: BiomeId[] = [];
  for (const [biomeId, total] of biomeTotals) {
    if (total > 0 && (biomeCounts.get(biomeId) ?? 0) >= total) {
      completedBiomeIds.push(biomeId);
    }
  }
  const completedBiomeCount = completedBiomeIds.length;

  return {
    collectedCount: uniqueSet.size,
    totalCount: TROPHIES.length,
    eliteCollectedCount,
    bossCollectedCount,
    completedBiomeCount,
    totalBiomeCount: biomeTotals.size,
    damageBonusPct: completedBiomeCount * BIOME_SET_DAMAGE_BONUS,
    dishPriceBonusPct: completedBiomeCount * BIOME_SET_PRICE_BONUS,
    runDurationBonusSec: completedBiomeCount * BIOME_SET_TIME_BONUS_SEC,
    cookSpeedBonusPct:
      uniqueSet.size * TROPHY_COOK_SPEED_PER_ITEM +
      completedBiomeCount * BIOME_SET_COOK_SPEED_BONUS,
    serveSpeedBonusPct: uniqueSet.size * TROPHY_SERVE_SPEED_PER_ITEM,
    completedBiomeIds,
  };
}

export function areAllTrophiesCollected(collectedIds: readonly string[]): boolean {
  return (
    TROPHIES.length > 0 && computeTrophyBonuses(collectedIds).collectedCount >= TROPHIES.length
  );
}
