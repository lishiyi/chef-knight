import { type FocusEvent, useMemo, useState } from 'react';
import {
  BIOMES_BY_ID,
  type BiomeId,
  type Locale,
  pickLocaleText,
  type TranslationKey,
  t,
} from '@/data';
import {
  getRogueliteAutoModuleDef,
  getRogueliteShopItemDef,
  getRogueliteWeaponDef,
  getRogueliteWeaponSpriteUrl,
  getWeaponModDef,
  ROGUELITE_RARITY_META,
  type RogueliteComputedStats,
  type RogueliteDefeatCause,
  type RogueliteEquippedModule,
  type RogueliteRarity,
  type RogueliteRunStats,
  type RogueliteStatDelta,
  type RogueliteWeaponId,
} from '@/data/roguelite';
import { ROGUELITE_BASE_STATS } from '@/game/roguelite/rogueliteStats';
import {
  BossHornIcon,
  CrossedBladesIcon,
  HandShieldIcon,
  HearthFlameIcon,
  LightningBoltIcon,
  RoomSanctuaryIcon,
  SynergyStarIcon,
  TempoHourglassIcon,
  TrophyCupIcon,
} from '@/ui/components/HandDrawnIcons';
import {
  formatComputedStatForKey,
  formatStatDeltaEntries,
  getDisplayStatValue,
  ROGUELITE_RARITY_STYLES,
  RogueliteModuleIcon,
  RogueliteShopItemIcon,
  RogueliteStatKeyIcon,
  RogueliteWeaponModIcon,
  scaleStatDelta,
  UmamiCoinIcon,
} from './rogueliteUiHelpers';

export interface RogueliteRunSummaryData {
  readonly cleared: boolean;
  readonly score: number;
  readonly isNewBestScore?: boolean;
  readonly reachedWave: number;
  readonly totalWaves: number;
  readonly stageIndex: number;
  readonly floorIndex: 1 | 2 | 3;
  readonly biomeId: BiomeId;
  readonly weaponId: RogueliteWeaponId;
  readonly level: number;
  readonly totalKills: number;
  readonly bossesSlain: number;
  readonly equippedModules: readonly RogueliteEquippedModule[];
  readonly weaponModIds: readonly string[];
  readonly ownedItems: Readonly<Record<string, number>>;
  readonly runStats: RogueliteRunStats;
  readonly finalStats: RogueliteComputedStats;
  readonly finishedAtIso?: string;
}

export interface RogueliteRunSummaryBodyProps {
  readonly locale: Locale;
  readonly data: RogueliteRunSummaryData;
  readonly compact?: boolean;
  readonly testIdPrefix?: string;
}

const RARITY_SORT_RANK: Readonly<Record<RogueliteRarity, number>> = {
  mythic: 5,
  epic: 4,
  rare: 3,
  uncommon: 2,
  common: 1,
};

type StatTone = 'positive' | 'negative' | 'neutral';

function toneFromDiff(diff: number, lowerIsBetter = false): StatTone {
  if (Math.abs(diff) < 1e-4) return 'neutral';
  const good = lowerIsBetter ? diff < 0 : diff > 0;
  return good ? 'positive' : 'negative';
}

export function formatCombatDuration(totalSec: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(totalSec) ? totalSec : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatHistoryTimestamp(iso: string, locale: Locale): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const mins = String(date.getMinutes()).padStart(2, '0');
  return locale === 'zh' ? `${month}-${day} ${hours}:${mins}` : `${month}/${day} ${hours}:${mins}`;
}

function getDefeatCauseKey(cause: RogueliteDefeatCause | undefined): TranslationKey {
  switch (cause) {
    case 'boss':
      return 'rl_defeat_cause_boss';
    case 'projectile':
      return 'rl_defeat_cause_projectile';
    case 'trap':
      return 'rl_defeat_cause_trap';
    default:
      return 'rl_defeat_cause_enemy';
  }
}

interface SummaryStatTile {
  readonly statKey: keyof RogueliteStatDelta;
  readonly labelKey: TranslationKey;
  readonly valueText: string;
  readonly tone: StatTone;
}

type SummaryInspectedEntry =
  | { readonly kind: 'item'; readonly itemId: string }
  | { readonly kind: 'weapon_mod'; readonly modId: string }
  | { readonly kind: 'module'; readonly instanceId: string };

function isSameSummaryEntry(
  a: SummaryInspectedEntry | null,
  b: SummaryInspectedEntry | null,
): boolean {
  if (!a || !b || a.kind !== b.kind) return false;
  if (a.kind === 'item' && b.kind === 'item') return a.itemId === b.itemId;
  if (a.kind === 'weapon_mod' && b.kind === 'weapon_mod') return a.modId === b.modId;
  if (a.kind === 'module' && b.kind === 'module') return a.instanceId === b.instanceId;
  return false;
}

function supportsFineHover(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(hover: hover)').matches
  );
}

function isKeyboardFocusVisible(target: HTMLElement): boolean {
  try {
    return target.matches(':focus-visible');
  } catch {
    return false;
  }
}

const COMPACT_CORE_STAT_COUNT = 12;

function buildFinalStatTiles(stats: RogueliteComputedStats): SummaryStatTile[] {
  const displayHpRegen = getDisplayStatValue(stats, 'hpRegenPerSec');
  const displayDodge = getDisplayStatValue(stats, 'dodgePct');
  const displayFlatDamage = getDisplayStatValue(stats, 'flatDamage');
  const displayCritChance = getDisplayStatValue(stats, 'critChancePct');
  const displayLifesteal = getDisplayStatValue(stats, 'lifestealPct');

  return [
    {
      statKey: 'maxHp',
      labelKey: 'rl_stat_max_hp',
      valueText: formatComputedStatForKey(stats, 'maxHp'),
      tone: toneFromDiff(stats.maxHp - ROGUELITE_BASE_STATS.maxHp),
    },
    {
      statKey: 'flatDamage',
      labelKey: 'rl_stat_flat_damage',
      valueText: formatComputedStatForKey(stats, 'flatDamage'),
      tone: toneFromDiff(displayFlatDamage - ROGUELITE_BASE_STATS.baseDamage),
    },
    {
      statKey: 'damagePct',
      labelKey: 'rl_stat_damage',
      valueText: formatComputedStatForKey(stats, 'damagePct'),
      tone: toneFromDiff(stats.damageMult - 1),
    },
    {
      statKey: 'attackSpeedPct',
      labelKey: 'rl_stat_attack_speed',
      valueText: formatComputedStatForKey(stats, 'attackSpeedPct'),
      tone: toneFromDiff(stats.attackSpeedMult - 1),
    },
    {
      statKey: 'critChancePct',
      labelKey: 'rl_stat_crit_chance',
      valueText: formatComputedStatForKey(stats, 'critChancePct'),
      tone: toneFromDiff(displayCritChance - ROGUELITE_BASE_STATS.critChancePct),
    },
    {
      statKey: 'critDamagePct',
      labelKey: 'rl_stat_crit_damage',
      valueText: formatComputedStatForKey(stats, 'critDamagePct'),
      tone: toneFromDiff(stats.critDamageMult - ROGUELITE_BASE_STATS.critDamageMult),
    },
    {
      statKey: 'armor',
      labelKey: 'rl_stat_armor',
      valueText: formatComputedStatForKey(stats, 'armor'),
      tone: toneFromDiff(stats.armor - ROGUELITE_BASE_STATS.armor),
    },
    {
      statKey: 'dodgePct',
      labelKey: 'rl_stat_dodge',
      valueText: formatComputedStatForKey(stats, 'dodgePct'),
      tone: toneFromDiff(displayDodge - ROGUELITE_BASE_STATS.dodgePct),
    },
    {
      statKey: 'lifestealPct',
      labelKey: 'rl_stat_lifesteal',
      valueText: formatComputedStatForKey(stats, 'lifestealPct'),
      tone: toneFromDiff(displayLifesteal - ROGUELITE_BASE_STATS.lifestealPct),
    },
    {
      statKey: 'moveSpeedPct',
      labelKey: 'rl_stat_move_speed',
      valueText: formatComputedStatForKey(stats, 'moveSpeedPct'),
      tone: toneFromDiff(stats.moveSpeedMult - 1),
    },
    {
      statKey: 'summonPowerPct',
      labelKey: 'rl_stat_summon_power',
      valueText: formatComputedStatForKey(stats, 'summonPowerPct'),
      tone: toneFromDiff(stats.summonPowerMult - ROGUELITE_BASE_STATS.summonPowerMult),
    },
    {
      statKey: 'luck',
      labelKey: 'rl_stat_luck',
      valueText: formatComputedStatForKey(stats, 'luck'),
      tone: toneFromDiff(stats.luck - ROGUELITE_BASE_STATS.luck),
    },
    // Extended 6 stats (18 total — always shown in regular mode, expandable in compact mode)
    {
      statKey: 'hpRegenPerSec',
      labelKey: 'rl_stat_hp_regen',
      valueText: formatComputedStatForKey(stats, 'hpRegenPerSec'),
      tone: toneFromDiff(displayHpRegen - ROGUELITE_BASE_STATS.hpRegenPerSec),
    },
    {
      statKey: 'attackRangePct',
      labelKey: 'rl_stat_attack_range',
      valueText: formatComputedStatForKey(stats, 'attackRangePct'),
      tone: toneFromDiff(stats.attackRangeMult - 1),
    },
    {
      statKey: 'pickupRadiusPct',
      labelKey: 'rl_stat_pickup_radius',
      valueText: formatComputedStatForKey(stats, 'pickupRadiusPct'),
      tone: toneFromDiff(stats.pickupRadiusMult - 1),
    },
    {
      statKey: 'skillCooldownPct',
      labelKey: 'rl_stat_skill_cd',
      valueText: formatComputedStatForKey(stats, 'skillCooldownPct'),
      tone: toneFromDiff(stats.skillCooldownPct - ROGUELITE_BASE_STATS.skillCooldownPct),
    },
    {
      statKey: 'shopDiscountPct',
      labelKey: 'rl_stat_shop_discount',
      valueText: formatComputedStatForKey(stats, 'shopDiscountPct'),
      tone: toneFromDiff(stats.shopDiscountPct - ROGUELITE_BASE_STATS.shopDiscountPct),
    },
    {
      statKey: 'enemyBulletSpeedPct',
      labelKey: 'rl_stat_enemy_bullet_speed',
      valueText: formatComputedStatForKey(stats, 'enemyBulletSpeedPct'),
      tone: toneFromDiff(
        stats.enemyBulletSpeedMult - ROGUELITE_BASE_STATS.enemyBulletSpeedMult,
        true,
      ),
    },
  ];
}

/**
 * Reusable 4-section Hearth Trial post-run / match-history summary body.
 * Shared between `RogueliteResultModal` and `RogueliteStartModal` history detail view.
 */
export function RogueliteRunSummaryBody({
  locale,
  data,
  compact = false,
  testIdPrefix = 'roguelite-result',
}: RogueliteRunSummaryBodyProps) {
  const [pinnedEntry, setPinnedEntry] = useState<SummaryInspectedEntry | null>(null);
  const [hoveredEntry, setHoveredEntry] = useState<SummaryInspectedEntry | null>(null);
  const [statsExpanded, setStatsExpanded] = useState(false);

  const activeInspectedEntry = pinnedEntry ?? hoveredEntry;

  const makeInspectHandlers = (entry: SummaryInspectedEntry) => ({
    onMouseEnter: () => {
      if (supportsFineHover()) setHoveredEntry(entry);
    },
    onMouseLeave: () => {
      if (supportsFineHover()) {
        setHoveredEntry((prev) => (isSameSummaryEntry(prev, entry) ? null : prev));
      }
    },
    onFocus: (event: FocusEvent<HTMLButtonElement>) => {
      if (isKeyboardFocusVisible(event.currentTarget)) {
        setHoveredEntry(entry);
      }
    },
    onBlur: () => {
      setHoveredEntry((prev) => (isSameSummaryEntry(prev, entry) ? null : prev));
    },
    onClick: () => {
      setPinnedEntry((prev) => {
        if (isSameSummaryEntry(prev, entry)) {
          setHoveredEntry((h) => (isSameSummaryEntry(h, entry) ? null : h));
          return null;
        }
        return entry;
      });
    },
  });

  const weaponDef = getRogueliteWeaponDef(data.weaponId);
  const weaponName = weaponDef.nameKey
    ? t(locale, weaponDef.nameKey)
    : pickLocaleText(locale, weaponDef.nameZh, weaponDef.name);
  const isRangedWeapon = weaponDef.combatStyle === 'ranged';
  const biomeDef = BIOMES_BY_ID.get(data.biomeId);
  const biomeName = biomeDef ? pickLocaleText(locale, biomeDef.nameZh, biomeDef.name) : '';

  const ownedItemEntries = useMemo(() => {
    const entries: Array<{
      readonly def: NonNullable<ReturnType<typeof getRogueliteShopItemDef>>;
      readonly stacks: number;
    }> = [];
    for (const [itemId, stacks] of Object.entries(data.ownedItems)) {
      if (stacks <= 0) continue;
      const def = getRogueliteShopItemDef(itemId);
      if (!def) continue;
      entries.push({ def, stacks });
    }
    entries.sort((a, b) => {
      const rankDiff = RARITY_SORT_RANK[b.def.rarity] - RARITY_SORT_RANK[a.def.rarity];
      if (rankDiff !== 0) return rankDiff;
      if (b.stacks !== a.stacks) return b.stacks - a.stacks;
      return a.def.id.localeCompare(b.def.id);
    });
    return entries;
  }, [data.ownedItems]);

  const totalItemsCount = useMemo(
    () => ownedItemEntries.reduce((sum, entry) => sum + entry.stacks, 0),
    [ownedItemEntries],
  );

  const inspectedItem = useMemo(
    () =>
      activeInspectedEntry?.kind === 'item'
        ? (ownedItemEntries.find((entry) => entry.def.id === activeInspectedEntry.itemId) ?? null)
        : null,
    [activeInspectedEntry, ownedItemEntries],
  );

  const inspectedWeaponMod = useMemo(
    () =>
      activeInspectedEntry?.kind === 'weapon_mod'
        ? (getWeaponModDef(activeInspectedEntry.modId) ?? null)
        : null,
    [activeInspectedEntry],
  );

  const inspectedModule = useMemo(() => {
    if (activeInspectedEntry?.kind !== 'module') return null;
    const mod = data.equippedModules.find(
      (entry) => entry.instanceId === activeInspectedEntry.instanceId,
    );
    if (!mod) return null;
    const def = getRogueliteAutoModuleDef(mod.moduleId);
    if (!def) return null;
    return { mod, def, spec: def.tiers[mod.tier] };
  }, [activeInspectedEntry, data.equippedModules]);

  const statTiles = useMemo(() => buildFinalStatTiles(data.finalStats), [data.finalStats]);
  const visibleStatTiles =
    compact && !statsExpanded ? statTiles.slice(0, COMPACT_CORE_STAT_COUNT) : statTiles;

  const weaponDmg = Math.max(0, Math.round(data.runStats.weaponDamage));
  const moduleDmg = Math.max(0, Math.round(data.runStats.moduleDamage));
  const totalDmg = weaponDmg + moduleDmg;
  const weaponPct = totalDmg > 0 ? Math.round((weaponDmg / totalDmg) * 100) : 0;
  const modulePct = totalDmg > 0 ? 100 - weaponPct : 0;

  return (
    <div
      data-testid={`${testIdPrefix}-summary-body`}
      className={`flex flex-col text-left ${compact ? 'gap-2' : 'gap-2.5 sm:gap-3'}`}
    >
      {/* 1. Core Performance Overview */}
      <section className="ck-parchment-card flex flex-col gap-2 rounded-2xl p-2.5 sm:p-3 [@media(max-height:480px)]:p-2">
        <div className="grid grid-cols-2 gap-2 text-center font-mono sm:grid-cols-4 [@media(max-height:480px)]:grid-cols-4">
          <div className="rounded-xl border border-[#d6b98c] bg-[#fffaf0]/90 px-2 py-1.5">
            <div className="text-[10px] font-bold text-[#7c5130]">
              {t(locale, 'rl_result_score_label')}
            </div>
            <div
              data-testid={`${testIdPrefix}-score`}
              className="mt-0.5 inline-flex items-center justify-center gap-1 text-base font-black text-[#b45309] tabular-nums sm:text-lg"
            >
              <TrophyCupIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{data.score.toLocaleString()}</span>
            </div>
            {data.isNewBestScore && (
              <div className="mt-0.5 text-[9.5px] font-black text-amber-700">
                ★ {t(locale, 'rl_result_new_best_score')}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#d6b98c] bg-[#fffaf0]/90 px-2 py-1.5">
            <div className="text-[10px] font-bold text-[#7c5130]">
              {t(locale, 'rl_result_wave_label')}
            </div>
            <div
              data-testid={`${testIdPrefix}-wave`}
              className="mt-0.5 text-sm font-black text-[#3b200c] tabular-nums sm:text-base"
            >
              {data.stageIndex}-{data.floorIndex} ({data.reachedWave}/{data.totalWaves})
            </div>
            {biomeName && (
              <div className="truncate font-sans text-[10px] font-bold text-[#7c5130]">
                {biomeName}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#d6b98c] bg-[#fffaf0]/90 px-2 py-1.5">
            <div className="text-[10px] font-bold text-[#7c5130]">
              {t(locale, 'rl_result_level_duration_label')}
            </div>
            <div className="mt-0.5 inline-flex items-center justify-center gap-1.5 text-sm font-black text-[#3b200c] tabular-nums sm:text-base">
              <span className="text-[#b45309]">Lv.{data.level}</span>
              <span className="text-[#b0895c]">·</span>
              <span className="inline-flex items-center gap-0.5">
                <TempoHourglassIcon className="h-3 w-3 shrink-0" />
                {formatCombatDuration(data.runStats.totalCombatSec)}
              </span>
            </div>
            {data.finishedAtIso && (
              <div className="mt-0.5 text-[9.5px] font-bold text-[#8c6340]">
                {formatHistoryTimestamp(data.finishedAtIso, locale)}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#d6b98c] bg-[#fffaf0]/90 px-2 py-1.5">
            <div className="text-[10px] font-bold text-[#7c5130]">
              {t(locale, 'rl_result_kills_label')}
            </div>
            <div className="mt-0.5 inline-flex items-center justify-center gap-1 text-base font-black text-[#3b200c] tabular-nums sm:text-lg">
              <CrossedBladesIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{data.totalKills}</span>
            </div>
            <div className="truncate font-sans text-[10px] font-bold text-[#9a3412]">
              {t(locale, 'rl_result_kills_breakdown', {
                elites: data.runStats.eliteKills,
                bosses: data.bossesSlain,
              })}
            </div>
          </div>
        </div>

        {/* Defeat Banner */}
        {!data.cleared && (
          <div
            data-testid={`${testIdPrefix}-defeat-cause`}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-400/70 bg-rose-50/90 px-2.5 py-1 text-xs font-black text-rose-900"
          >
            <BossHornIcon className="h-3.5 w-3.5 shrink-0" />
            <span>
              {t(locale, 'rl_result_defeat_banner', {
                stage: data.stageIndex,
                floor: data.floorIndex,
                cause: t(locale, getDefeatCauseKey(data.runStats.defeatCause)),
              })}
            </span>
          </div>
        )}
      </section>

      {/* 2. Combat Telemetry & Weapon vs Module Damage Split */}
      <section className="ck-parchment-card flex flex-col gap-2 rounded-2xl p-2.5 sm:p-3 [@media(max-height:480px)]:p-2">
        <div className="flex items-center justify-between gap-2 text-xs font-black text-[#5c361a]">
          <span className="inline-flex items-center gap-1">
            <HearthFlameIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{t(locale, 'rl_result_combat_stats_title')}</span>
          </span>
          <span className="font-mono text-[11px] font-black text-[#7c5130] tabular-nums">
            {t(locale, 'rl_result_damage_total', { total: totalDmg.toLocaleString() })}
          </span>
        </div>

        {/* Dual-color Damage Share Bar */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2 font-mono text-[10.5px] font-black">
            <span className="inline-flex items-center gap-1 text-[#b45309]">
              <span className="inline-block h-2.5 w-2.5 rounded-xs bg-amber-500" />
              <span>
                {t(locale, 'rl_result_damage_weapon')} {weaponDmg.toLocaleString()} ({weaponPct}%)
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-sky-800">
              <span>
                {t(locale, 'rl_result_damage_module')} {moduleDmg.toLocaleString()} ({modulePct}%)
              </span>
              <span className="inline-block h-2.5 w-2.5 rounded-xs bg-sky-500" />
            </span>
          </div>
          <div
            data-testid={`${testIdPrefix}-damage-bar`}
            className="flex h-2.5 w-full overflow-hidden rounded-full border border-[#b0895c] bg-[#e7d6b5]"
          >
            {totalDmg > 0 ? (
              <>
                <div
                  className="h-full bg-gradient-to-r from-amber-600 to-amber-400 transition-[width]"
                  style={{ width: `${weaponPct}%` }}
                />
                <div
                  className="h-full bg-gradient-to-r from-sky-400 to-sky-600 transition-[width]"
                  style={{ width: `${modulePct}%` }}
                />
              </>
            ) : (
              <div className="h-full w-full bg-[#d6c29d]" />
            )}
          </div>
        </div>

        {/* Combat Telemetry Chips */}
        <div className="grid grid-cols-2 gap-1.5 font-mono text-[10.5px] sm:grid-cols-3 [@media(max-height:480px)]:grid-cols-3">
          <div className="flex items-center justify-between gap-1 rounded-xl border border-[#d6b98c] bg-[#fffaf0] px-2 py-1">
            <span className="inline-flex items-center gap-1 font-sans font-bold text-[#6b4226]">
              <HandShieldIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t(locale, 'rl_result_hits_dodges_label')}</span>
            </span>
            <span className="shrink-0 font-black text-[#3b200c] tabular-nums">
              {data.runStats.totalHitsTaken} / {data.runStats.totalDodges}
            </span>
          </div>

          <div className="flex items-center justify-between gap-1 rounded-xl border border-[#d6b98c] bg-[#fffaf0] px-2 py-1">
            <span className="inline-flex items-center gap-1 font-sans font-bold text-[#6b4226]">
              <RoomSanctuaryIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t(locale, 'rl_result_healing_label')}</span>
            </span>
            <span className="shrink-0 font-black text-emerald-700 tabular-nums">
              +{data.runStats.totalHealing}
            </span>
          </div>

          <div className="flex items-center justify-between gap-1 rounded-xl border border-[#d6b98c] bg-[#fffaf0] px-2 py-1">
            <span className="inline-flex items-center gap-1 font-sans font-bold text-[#6b4226]">
              <UmamiCoinIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t(locale, 'rl_result_gold_flow_label')}</span>
            </span>
            <span className="shrink-0 font-black text-[#9a3412] tabular-nums">
              +{data.runStats.totalGoldEarned} / -{data.runStats.totalGoldSpent}
            </span>
          </div>

          {data.runStats.fastestBossKillSec !== null && (
            <div className="flex items-center justify-between gap-1 rounded-xl border border-amber-400/70 bg-amber-50/90 px-2 py-1">
              <span className="inline-flex items-center gap-1 font-sans font-bold text-[#78350f]">
                <BossHornIcon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t(locale, 'rl_result_fastest_boss_label')}</span>
              </span>
              <span className="shrink-0 font-black text-[#b45309] tabular-nums">
                {data.runStats.fastestBossKillSec.toFixed(1)}s
              </span>
            </div>
          )}

          {data.runStats.bossSpeedBonusGold > 0 && (
            <div className="flex items-center justify-between gap-1 rounded-xl border border-amber-400/70 bg-amber-50/90 px-2 py-1">
              <span className="inline-flex items-center gap-1 font-sans font-bold text-[#78350f]">
                <LightningBoltIcon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t(locale, 'rl_result_speed_bonus_gold_label')}</span>
              </span>
              <span className="shrink-0 font-black text-[#b45309] tabular-nums">
                +{data.runStats.bossSpeedBonusGold}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* 3. Final Core Stats Grid (all 18 stats in regular mode; collapsible in compact mode) */}
      <section className="ck-parchment-card flex flex-col gap-1.5 rounded-2xl p-2.5 sm:p-3 [@media(max-height:480px)]:p-2">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-black text-[#5c361a]">
            {t(locale, 'rl_result_final_stats_title')}
          </div>
          {compact && statTiles.length > COMPACT_CORE_STAT_COUNT && (
            <button
              type="button"
              data-testid={`${testIdPrefix}-stats-toggle`}
              aria-expanded={statsExpanded}
              onClick={() => setStatsExpanded((prev) => !prev)}
              className="rounded-lg border border-[#b0895c] bg-[#f7ebd1] px-2 py-0.5 text-[10px] font-black text-[#5c361a] transition hover:bg-[#fef3c7]"
            >
              {statsExpanded
                ? t(locale, 'rl_result_stats_collapse')
                : t(locale, 'rl_result_stats_expand', { count: statTiles.length })}
            </button>
          )}
        </div>
        <div
          data-testid={`${testIdPrefix}-stats-grid`}
          className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-4 [@media(max-height:480px)]:grid-cols-4"
        >
          {visibleStatTiles.map((tile) => (
            <div
              key={tile.statKey}
              data-stat-key={tile.statKey}
              className="flex items-center justify-between gap-1 rounded-xl border border-[#d6b98c]/85 bg-[#fffaf0] px-2 py-1 text-[10.5px]"
            >
              <span className="flex min-w-0 items-center gap-1 font-bold text-[#6b4226]">
                <RogueliteStatKeyIcon statKey={tile.statKey} className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t(locale, tile.labelKey)}</span>
              </span>
              <span
                className={`shrink-0 font-mono tabular-nums ${
                  tile.tone === 'positive'
                    ? 'font-black text-emerald-700'
                    : tile.tone === 'negative'
                      ? 'font-black text-rose-700'
                      : 'font-bold text-[#3b200c]'
                }`}
              >
                {tile.valueText}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Full Build Showcase */}
      <section className="ck-parchment-card flex flex-col gap-2 rounded-2xl p-2.5 sm:p-3 [@media(max-height:480px)]:p-2">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs font-black text-[#5c361a]">
          <span>{t(locale, 'rl_result_build_summary')}</span>
          <div className="flex items-center gap-2">
            {(data.weaponModIds.length > 0 ||
              data.equippedModules.length > 0 ||
              ownedItemEntries.length > 0) && (
              <span className="text-[9.5px] font-semibold text-[#7c5130]/85">
                {t(locale, 'rl_result_build_inspect_hint')}
              </span>
            )}
            <span className="font-mono text-[11px] text-[#7c5130]">
              {t(locale, 'rl_result_items_count', { count: totalItemsCount })}
            </span>
          </div>
        </div>

        {/* Locked Weapon + Clickable Weapon Mods */}
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#c5a47e] bg-[#fffaf0] px-2.5 py-1.5">
          <div className="flex items-center gap-2">
            <img
              src={getRogueliteWeaponSpriteUrl(data.weaponId)}
              alt={weaponName}
              draggable={false}
              className="h-7 w-7 shrink-0 object-contain"
            />
            <div>
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#7c5130]">
                <span>{t(locale, 'rl_result_weapon_label')}</span>
                <span
                  className={`rounded-full border px-1.5 py-px text-[9px] font-black ${
                    isRangedWeapon
                      ? 'border-sky-500/70 bg-sky-100 text-sky-900'
                      : 'border-amber-500/70 bg-amber-100 text-amber-900'
                  }`}
                >
                  {t(
                    locale,
                    isRangedWeapon ? 'rl_weapon_style_badge_ranged' : 'rl_weapon_style_badge_melee',
                  )}
                </span>
              </div>
              <div className="text-xs font-black text-[#3b200c]">{weaponName}</div>
            </div>
          </div>

          {data.weaponModIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 sm:ml-auto">
              {data.weaponModIds.map((modId) => {
                const mod = getWeaponModDef(modId);
                if (!mod) return null;
                const modStyle = ROGUELITE_RARITY_STYLES[mod.rarity];
                const entry: SummaryInspectedEntry = { kind: 'weapon_mod', modId: mod.id };
                const isSelected = isSameSummaryEntry(activeInspectedEntry, entry);
                const isPinned = isSameSummaryEntry(pinnedEntry, entry);
                return (
                  <button
                    key={mod.id}
                    type="button"
                    data-testid={`${testIdPrefix}-wmod-${mod.id}`}
                    aria-pressed={isPinned}
                    {...makeInspectHandlers(entry)}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-0.5 text-[10.5px] font-black text-[#4a044e] transition active:scale-95 ${modStyle.cardBorder} ${modStyle.cardBg} ${
                      isSelected
                        ? 'ring-2 ring-amber-500 ring-offset-1 ring-offset-[#fffaf0]'
                        : 'hover:brightness-95'
                    }`}
                  >
                    <RogueliteWeaponModIcon
                      specialEffectId={mod.specialEffectId}
                      className="h-3.5 w-3.5 shrink-0"
                    />
                    <span>{t(locale, mod.nameKey)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Equipped Off-Hand Modules (clickable to inspect) */}
        {data.equippedModules.length > 0 && (
          <div>
            <div className="mb-1 text-[10px] font-bold text-[#7c5130]">
              {t(locale, 'rl_result_modules_label')}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {data.equippedModules.map((mod) => {
                const def = getRogueliteAutoModuleDef(mod.moduleId);
                const rarity = def?.tiers[mod.tier]?.rarity ?? 'common';
                const style = ROGUELITE_RARITY_STYLES[rarity];
                const entry: SummaryInspectedEntry = { kind: 'module', instanceId: mod.instanceId };
                const isSelected = isSameSummaryEntry(activeInspectedEntry, entry);
                const isPinned = isSameSummaryEntry(pinnedEntry, entry);
                return (
                  <button
                    key={mod.instanceId}
                    type="button"
                    data-testid={`${testIdPrefix}-module-${mod.instanceId}`}
                    data-module-id={mod.moduleId}
                    data-tier={mod.tier}
                    aria-pressed={isPinned}
                    {...makeInspectHandlers(entry)}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border-2 px-2 py-0.5 text-[11px] font-bold text-[#3b200c] transition active:scale-95 ${style.cardBorder} ${style.cardBg} ${style.glowClass} ${
                      isSelected
                        ? 'ring-2 ring-amber-500 ring-offset-1 ring-offset-[#fffaf0]'
                        : 'hover:brightness-95'
                    }`}
                  >
                    <RogueliteModuleIcon moduleId={mod.moduleId} className="h-4 w-4 shrink-0" />
                    <span>{def ? t(locale, def.nameKey) : mod.moduleId}</span>
                    <span
                      className={`rounded px-1 font-mono text-[9.5px] font-black ${
                        rarity === 'mythic'
                          ? 'bg-gradient-to-r from-fuchsia-700 to-amber-500 text-white'
                          : rarity === 'epic'
                            ? 'bg-amber-700 text-amber-100'
                            : 'bg-[#3b200c]/10 text-[#9a3412]'
                      }`}
                    >
                      T{mod.tier}
                    </span>
                    {(rarity === 'epic' || rarity === 'mythic') && (
                      <SynergyStarIcon
                        className={`h-3 w-3 shrink-0 ${
                          rarity === 'mythic' ? 'text-fuchsia-700' : 'text-amber-700'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Owned Shop Items Icon Wall */}
        <div>
          <div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-bold text-[#7c5130]">
            <span>{t(locale, 'rl_result_items_wall_label')}</span>
            {ownedItemEntries.length > 0 && (
              <span className="text-[9.5px] font-semibold opacity-80">
                {t(locale, 'rl_result_items_inspect_hint')}
              </span>
            )}
          </div>

          {ownedItemEntries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#c5a47e] bg-[#fffaf0]/60 px-3 py-2 text-center text-[11px] font-bold text-[#8c6b4a]">
              {t(locale, 'rl_result_items_empty')}
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {ownedItemEntries.map(({ def, stacks }) => {
                const style = ROGUELITE_RARITY_STYLES[def.rarity];
                const itemName = t(locale, def.nameKey);
                const entry: SummaryInspectedEntry = { kind: 'item', itemId: def.id };
                const isSelected = isSameSummaryEntry(activeInspectedEntry, entry);
                const isPinned = isSameSummaryEntry(pinnedEntry, entry);
                return (
                  <button
                    key={def.id}
                    type="button"
                    data-testid={`${testIdPrefix}-item-${def.id}`}
                    aria-label={`${itemName} ×${stacks}`}
                    aria-pressed={isPinned}
                    title={itemName}
                    {...makeInspectHandlers(entry)}
                    className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 transition active:scale-95 [@media(max-height:480px)]:h-9 [@media(max-height:480px)]:w-9 ${style.cardBorder} ${style.cardBg} ${style.glowClass} ${
                      isSelected
                        ? 'ring-2 ring-amber-500 ring-offset-1 ring-offset-[#fffaf0]'
                        : 'hover:brightness-95'
                    }`}
                  >
                    <RogueliteShopItemIcon
                      category={def.category}
                      itemId={def.id}
                      className="h-6 w-6 [@media(max-height:480px)]:h-5.5 [@media(max-height:480px)]:w-5.5"
                    />
                    {(def.rarity === 'epic' || def.rarity === 'mythic') && (
                      <span
                        className={`pointer-events-none absolute -top-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border shadow-xs ${
                          def.rarity === 'mythic'
                            ? 'border-fuchsia-800 bg-gradient-to-br from-fuchsia-400 via-rose-400 to-amber-300'
                            : 'border-amber-700 bg-gradient-to-br from-yellow-200 to-amber-400'
                        }`}
                      >
                        <SynergyStarIcon
                          className={`h-2.5 w-2.5 ${
                            def.rarity === 'mythic' ? 'text-white' : 'text-amber-950'
                          }`}
                        />
                      </span>
                    )}
                    <span
                      className={`pointer-events-none absolute -right-0.5 -bottom-0.5 rounded px-1 font-mono text-[9px] leading-tight font-black shadow-sm ${
                        stacks >= def.maxStacks
                          ? 'bg-[#7c2d12] text-amber-200'
                          : 'bg-[#3b200c]/92 text-amber-100'
                      }`}
                    >
                      ×{stacks}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Unified Inline Build Inspector Strip (Shop Items, Weapon Mods & Off-Hand Modules) */}
        {inspectedItem && (
          <div
            data-testid={`${testIdPrefix}-item-inspector`}
            data-inspect-kind="item"
            className={`flex flex-col gap-1 rounded-xl border-2 p-2 ${ROGUELITE_RARITY_STYLES[inspectedItem.def.rarity].cardBorder} ${ROGUELITE_RARITY_STYLES[inspectedItem.def.rarity].cardBg}`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <RogueliteShopItemIcon
                  category={inspectedItem.def.category}
                  itemId={inspectedItem.def.id}
                  className="h-5 w-5 shrink-0"
                />
                <span className="truncate text-xs font-black text-[#3b200c]">
                  {t(locale, inspectedItem.def.nameKey)}
                </span>
                <span className="font-mono text-[10.5px] font-black text-[#9a3412]">
                  ×{inspectedItem.stacks}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <span
                  className={`rounded-full border px-1.5 py-px text-[9.5px] font-black ${ROGUELITE_RARITY_STYLES[inspectedItem.def.rarity].badgeClass}`}
                >
                  {t(locale, ROGUELITE_RARITY_META[inspectedItem.def.rarity].labelKey)}
                </span>
                <button
                  type="button"
                  data-testid={`${testIdPrefix}-inspector-close`}
                  aria-label={t(locale, 'close')}
                  onClick={() => {
                    setPinnedEntry(null);
                    setHoveredEntry(null);
                  }}
                  className="flex h-5 w-5 items-center justify-center rounded-md border border-[#b0895c] bg-[#f3e4c3] text-[11px] leading-none font-black text-[#4a2b13] hover:bg-amber-100"
                >
                  ×
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1">
              {formatStatDeltaEntries(
                scaleStatDelta(inspectedItem.def.statDelta, inspectedItem.stacks),
                locale,
              ).map((entry) => (
                <span
                  key={entry.key}
                  className={`rounded-md bg-[#2b1507]/8 px-1.5 py-px font-mono text-[10px] font-bold ${
                    entry.isBeneficial ? 'text-emerald-800' : 'text-rose-800'
                  }`}
                >
                  {entry.label} {entry.valueText}
                </span>
              ))}
            </div>
            <p className="text-[10.5px] leading-snug font-semibold text-[#5c361a]">
              {t(locale, inspectedItem.def.descKey)}
            </p>
          </div>
        )}

        {inspectedWeaponMod && (
          <div
            data-testid={`${testIdPrefix}-item-inspector`}
            data-inspect-kind="weapon_mod"
            className={`flex flex-col gap-1 rounded-xl border-2 p-2 ${ROGUELITE_RARITY_STYLES[inspectedWeaponMod.rarity].cardBorder} ${ROGUELITE_RARITY_STYLES[inspectedWeaponMod.rarity].cardBg}`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <RogueliteWeaponModIcon
                  specialEffectId={inspectedWeaponMod.specialEffectId}
                  className="h-5 w-5 shrink-0"
                />
                <span className="truncate text-xs font-black text-[#4a044e]">
                  {t(locale, inspectedWeaponMod.nameKey)}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <span
                  className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-px text-[9.5px] font-black ${ROGUELITE_RARITY_STYLES[inspectedWeaponMod.rarity].badgeClass}`}
                >
                  <SynergyStarIcon className="h-2.5 w-2.5 shrink-0" />
                  <span>
                    {t(locale, ROGUELITE_RARITY_META[inspectedWeaponMod.rarity].labelKey)} ·{' '}
                    {t(locale, 'rl_result_mods_label')}
                  </span>
                </span>
                <button
                  type="button"
                  data-testid={`${testIdPrefix}-inspector-close`}
                  aria-label={t(locale, 'close')}
                  onClick={() => {
                    setPinnedEntry(null);
                    setHoveredEntry(null);
                  }}
                  className="flex h-5 w-5 items-center justify-center rounded-md border border-[#b0895c] bg-[#f3e4c3] text-[11px] leading-none font-black text-[#4a2b13] hover:bg-amber-100"
                >
                  ×
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1">
              {formatStatDeltaEntries(inspectedWeaponMod.statDelta, locale).map((entry) => (
                <span
                  key={entry.key}
                  className={`rounded-md bg-[#2b1507]/8 px-1.5 py-px font-mono text-[10px] font-bold ${
                    entry.isBeneficial ? 'text-emerald-800' : 'text-rose-800'
                  }`}
                >
                  {entry.label} {entry.valueText}
                </span>
              ))}
            </div>
            <p className="text-[10.5px] leading-snug font-semibold text-[#5c361a]">
              {t(locale, inspectedWeaponMod.descKey)}
            </p>
          </div>
        )}

        {inspectedModule && (
          <div
            data-testid={`${testIdPrefix}-item-inspector`}
            data-inspect-kind="module"
            className={`flex flex-col gap-1 rounded-xl border-2 p-2 ${ROGUELITE_RARITY_STYLES[inspectedModule.spec.rarity].cardBorder} ${ROGUELITE_RARITY_STYLES[inspectedModule.spec.rarity].cardBg}`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <RogueliteModuleIcon
                  moduleId={inspectedModule.mod.moduleId}
                  className="h-5 w-5 shrink-0"
                />
                <span className="truncate text-xs font-black text-[#3b200c]">
                  {t(locale, inspectedModule.def.nameKey)}
                </span>
                <span
                  className={`shrink-0 rounded px-1 py-px font-mono text-[9.5px] font-black ${ROGUELITE_RARITY_STYLES[inspectedModule.spec.rarity].badgeClass}`}
                >
                  {t(locale, 'rl_shop_module_tier', { tier: inspectedModule.mod.tier })}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <span
                  className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-px text-[9.5px] font-black ${ROGUELITE_RARITY_STYLES[inspectedModule.spec.rarity].badgeClass}`}
                >
                  {(inspectedModule.spec.rarity === 'epic' ||
                    inspectedModule.spec.rarity === 'mythic') && (
                    <SynergyStarIcon className="h-2.5 w-2.5 shrink-0" />
                  )}
                  <span>
                    {t(locale, ROGUELITE_RARITY_META[inspectedModule.spec.rarity].labelKey)}
                  </span>
                </span>
                <button
                  type="button"
                  data-testid={`${testIdPrefix}-inspector-close`}
                  aria-label={t(locale, 'close')}
                  onClick={() => {
                    setPinnedEntry(null);
                    setHoveredEntry(null);
                  }}
                  className="flex h-5 w-5 items-center justify-center rounded-md border border-[#b0895c] bg-[#f3e4c3] text-[11px] leading-none font-black text-[#4a2b13] hover:bg-amber-100"
                >
                  ×
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1 font-mono text-[10px] font-bold text-[#4a2b13]">
              <span className="rounded-md bg-[#2b1507]/8 px-1.5 py-px">
                {t(locale, 'rl_shop_module_detail_power')} ×
                {inspectedModule.spec.damageMult.toFixed(2)}
              </span>
              <span className="rounded-md bg-[#2b1507]/8 px-1.5 py-px">
                {t(locale, 'rl_shop_module_detail_cooldown')}{' '}
                {inspectedModule.spec.cooldownSec.toFixed(1)}s
              </span>
              <span className="rounded-md bg-[#2b1507]/8 px-1.5 py-px">
                {t(locale, 'rl_shop_module_detail_count')}{' '}
                {inspectedModule.spec.projectileOrUnitCount}
              </span>
              <span className="rounded-md bg-[#2b1507]/8 px-1.5 py-px">
                {t(locale, 'rl_shop_module_detail_range')} {inspectedModule.spec.rangePx}px
              </span>
              {formatStatDeltaEntries(inspectedModule.spec.statDelta, locale).map((entry) => (
                <span
                  key={entry.key}
                  className={`rounded-md bg-[#2b1507]/8 px-1.5 py-px ${
                    entry.isBeneficial ? 'text-emerald-800' : 'text-rose-800'
                  }`}
                >
                  {entry.label} {entry.valueText}
                </span>
              ))}
            </div>
            <p className="text-[10.5px] leading-snug font-semibold text-[#5c361a]">
              {t(locale, inspectedModule.def.descKey)}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
