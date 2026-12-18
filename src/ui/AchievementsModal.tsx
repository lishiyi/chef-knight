import { useRef, useState } from 'react';
import {
  ACHIEVEMENTS,
  ART_ASSETS,
  BIOME_BOSSES,
  BIOMES,
  BIOMES_BY_ID,
  CORE_SPRITES,
  ENEMIES,
  getAchievementSpriteUrl,
  getBossSpriteUrl,
  getEnemySpriteUrl,
  getIngredientSpriteUrl,
  INGREDIENTS_BY_ID,
  pickLocaleText,
  t,
} from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';
import {
  CookbookIcon,
  CrownEliteIcon,
  FeastPlatterIcon,
  HarvestBasketIcon,
  PadlockIcon,
  ParchmentScrollIcon,
  stripLeadingEmojiPrefix,
  TrophyCupIcon,
} from '@/ui/components/HandDrawnIcons';
import { useDialogA11y } from '@/ui/useDialogA11y';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';

interface AchievementsModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly onReplayIntro?: () => void;
  readonly onHostReunionFeast?: () => void;
  readonly onClose: () => void;
}

type HonorTab = 'achievements' | 'bestiary' | 'intro' | 'reunion';

/** Cozy parchment ledger displaying Achievements, Bestiary, Opening Comic, and Reunion Feast / Ending Replay. */
export function AchievementsModal({
  open,
  snapshot,
  onReplayIntro,
  onHostReunionFeast,
  onClose,
}: AchievementsModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<HonorTab>('achievements');
  const feast = snapshot.reunionFeast;
  const visibleTabs: readonly HonorTab[] = feast.unlocked
    ? ['achievements', 'bestiary', 'intro', 'reunion']
    : ['achievements', 'bestiary', 'intro'];

  useDialogA11y({ open, containerRef, onClose });

  useGamepadNavigation({
    enabled: open,
    containerRef,
    onPrevTab: () =>
      setTab((prev) => {
        const idx = visibleTabs.indexOf(prev);
        return visibleTabs[(idx - 1 + visibleTabs.length) % visibleTabs.length] ?? 'achievements';
      }),
    onNextTab: () =>
      setTab((prev) => {
        const idx = visibleTabs.indexOf(prev);
        return visibleTabs[(idx + 1) % visibleTabs.length] ?? 'achievements';
      }),
    onCancel: onClose,
  });

  if (!open) {
    return null;
  }

  const locale = snapshot.locale;
  const unlockedCount = snapshot.unlockedAchievements.length;
  const achPct = Math.round((unlockedCount / Math.max(1, ACHIEVEMENTS.length)) * 100);

  const discoveredBosses = BIOME_BOSSES.filter(
    (b) => (snapshot.bossKillCounts[b.id] ?? 0) > 0,
  ).length;
  const discoveredEnemies = ENEMIES.filter((e) => (snapshot.enemyKillCounts[e.id] ?? 0) > 0).length;
  const totalBestiary = BIOME_BOSSES.length + ENEMIES.length;
  const discoveredTotal = discoveredBosses + discoveredEnemies;
  const bestiaryPct = Math.round((discoveredTotal / Math.max(1, totalBestiary)) * 100);

  const reunionPct = feast.alreadyHosted
    ? 100
    : Math.round((feast.readyCount / Math.max(1, feast.totalCount)) * 100);

  const activePct =
    tab === 'achievements'
      ? achPct
      : tab === 'bestiary'
        ? bestiaryPct
        : tab === 'intro'
          ? 100
          : reunionPct;

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="achievements-modal-title"
      tabIndex={-1}
      data-testid="achievements-modal"
      className="ck-modal-backdrop-enter fixed inset-0 z-40 flex items-center justify-center bg-[#140b06]/78 p-2.5 backdrop-blur-sm sm:p-4"
    >
      <div className="ck-parchment ck-modal-panel-enter flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl sm:rounded-3xl">
        <div className="ck-wood-header flex shrink-0 flex-nowrap items-center justify-between gap-2 px-3.5 py-2.5 sm:px-5 sm:py-3.5">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <img
              src={CORE_SPRITES.chefKnight}
              alt=""
              className="h-7 w-7 shrink-0 object-contain sm:h-9 sm:w-9"
            />
            <div className="min-w-0 flex-1">
              <h2
                id="achievements-modal-title"
                className="flex items-center gap-1.5 truncate text-sm font-black text-amber-200 sm:text-base"
              >
                {tab === 'achievements' ? (
                  <>
                    <TrophyCupIcon className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      {t(locale, 'awards_title')} · {unlockedCount}/{ACHIEVEMENTS.length}
                    </span>
                  </>
                ) : tab === 'bestiary' ? (
                  <>
                    <CookbookIcon className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      {stripLeadingEmojiPrefix(t(locale, 'awards_tab_bestiary'))} ·{' '}
                      {discoveredTotal}/{totalBestiary}
                    </span>
                  </>
                ) : tab === 'intro' ? (
                  <>
                    <ParchmentScrollIcon className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      {stripLeadingEmojiPrefix(t(locale, 'awards_intro_title'))}
                    </span>
                  </>
                ) : (
                  <>
                    <FeastPlatterIcon className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      {stripLeadingEmojiPrefix(
                        feast.alreadyHosted
                          ? t(locale, 'awards_feast_done')
                          : t(locale, 'awards_feast_progress', {
                              ready: feast.readyCount,
                              total: feast.totalCount,
                            }),
                      )}
                    </span>
                  </>
                )}
              </h2>
            </div>
          </div>

          <div
            role="tablist"
            aria-label={t(locale, 'awards_title')}
            className="flex shrink-0 items-center gap-1 rounded-xl border border-[#7c4d25] bg-[#2a170c]/85 p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'achievements'}
              data-testid="honor-tab-achievements"
              onClick={() => setTab('achievements')}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-black transition sm:px-2.5 ${
                tab === 'achievements'
                  ? 'bg-amber-400 text-[#2b1507] shadow-sm'
                  : 'text-amber-100/80 hover:text-amber-100'
              }`}
            >
              <TrophyCupIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{stripLeadingEmojiPrefix(t(locale, 'awards_tab_achievements'))}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'bestiary'}
              data-testid="honor-tab-bestiary"
              onClick={() => setTab('bestiary')}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-black transition sm:px-2.5 ${
                tab === 'bestiary'
                  ? 'bg-amber-400 text-[#2b1507] shadow-sm'
                  : 'text-amber-100/80 hover:text-amber-100'
              }`}
            >
              <CookbookIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{stripLeadingEmojiPrefix(t(locale, 'awards_tab_bestiary'))}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'intro'}
              data-testid="honor-tab-intro"
              onClick={() => setTab('intro')}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-black transition sm:px-2.5 ${
                tab === 'intro'
                  ? 'bg-amber-400 text-[#2b1507] shadow-sm'
                  : 'text-amber-100/80 hover:text-amber-100'
              }`}
            >
              <ParchmentScrollIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{stripLeadingEmojiPrefix(t(locale, 'awards_tab_intro'))}</span>
            </button>
            {feast.unlocked && (
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'reunion'}
                data-testid="honor-tab-reunion"
                onClick={() => setTab('reunion')}
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-black transition sm:px-2.5 ${
                  tab === 'reunion'
                    ? 'bg-amber-400 text-[#2b1507] shadow-sm'
                    : 'text-amber-100/80 hover:text-amber-100'
                }`}
              >
                <FeastPlatterIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{stripLeadingEmojiPrefix(t(locale, 'awards_tab_feast'))}</span>
              </button>
            )}
          </div>

          <button
            type="button"
            data-testid="achievements-close-btn"
            onClick={onClose}
            aria-label={t(locale, 'awards_close_aria')}
            title={t(locale, 'close_esc_title')}
            className="ck-wood-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-base leading-none font-black text-amber-100 sm:h-10 sm:w-10 sm:text-xl"
          >
            ✕
          </button>
        </div>

        <div className="shrink-0 border-b-2 border-[#d4b88c] bg-[#f4e4c4] px-4 py-2 sm:px-5">
          <div className="h-2 w-full overflow-hidden rounded-full border border-[#5c361a] bg-[#e2cba1]">
            <div
              className="h-full bg-gradient-to-r from-amber-600 via-amber-400 to-yellow-300 transition-[width]"
              style={{ width: `${activePct}%` }}
            />
          </div>
        </div>

        {tab === 'achievements' ? (
          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain p-3 sm:p-4">
            {ACHIEVEMENTS.map((ach) => {
              const done = snapshot.unlockedAchievements.includes(ach.id);
              return (
                <div
                  key={ach.id}
                  data-testid={`ach-${ach.id}`}
                  className={`ck-parchment-card flex items-center justify-between gap-3 rounded-2xl p-2.5 text-xs transition sm:p-3 ${
                    done
                      ? 'border-[#b45309] bg-[#fffbeb] ring-1 ring-amber-400/60'
                      : 'opacity-75 saturate-75'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 shadow-inner ${
                        done
                          ? 'border-[#b45309] bg-gradient-to-b from-amber-100 to-amber-300'
                          : 'border-[#9c7852] bg-[#e8d5b0]'
                      }`}
                    >
                      <img
                        src={getAchievementSpriteUrl(ach.id)}
                        alt=""
                        className={`h-7 w-7 object-contain ${done ? '' : 'opacity-45 grayscale'}`}
                      />
                      <span className="absolute -right-1 -bottom-1 flex h-4 w-4 items-center justify-center rounded-full border border-[#3b2314] bg-[#fffbeb]">
                        {done ? (
                          <TrophyCupIcon className="h-2.5 w-2.5" />
                        ) : (
                          <PadlockIcon className="h-2.5 w-2.5" />
                        )}
                      </span>
                    </div>
                    <div>
                      <div className="font-black text-[#3b200c]">
                        {pickLocaleText(locale, ach.nameZh, ach.name)}
                      </div>
                      <div className="mt-0.5 text-[11px] font-medium text-[#6b4226]">
                        {pickLocaleText(locale, ach.conditionZh, ach.condition)}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-lg border px-2 py-0.5 font-mono text-[10px] font-bold ${
                      done
                        ? 'border-[#15803d] bg-[#dcfce7] text-[#14532d]'
                        : 'border-[#a6835c] bg-[#efe0bf] text-[#7c5130]'
                    }`}
                  >
                    {done ? t(locale, 'awards_unlocked') : t(locale, 'awards_locked')}
                  </span>
                </div>
              );
            })}
          </div>
        ) : tab === 'bestiary' ? (
          <div
            data-testid="bestiary-panel"
            className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-3 sm:p-4"
          >
            {/* Section 1: Layer 4 Bespoke Biome Bosses */}
            <section>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="inline-flex items-center gap-1.5 text-xs font-black text-[#7c2d12]">
                  <CrownEliteIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {stripLeadingEmojiPrefix(
                      t(locale, 'awards_bosses_heading', {
                        discovered: discoveredBosses,
                        total: BIOME_BOSSES.length,
                      }),
                    )}
                  </span>
                </h3>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {BIOME_BOSSES.map((boss) => {
                  const kills = snapshot.bossKillCounts[boss.id] ?? 0;
                  const seen = kills > 0;
                  const biome = BIOMES_BY_ID.get(boss.biomeId);
                  const bossName = pickLocaleText(locale, boss.nameZh, boss.name);
                  return (
                    <div
                      key={boss.id}
                      data-testid={`bestiary-boss-${boss.id}`}
                      className={`ck-parchment-card flex flex-col items-center rounded-2xl p-2.5 text-center ${
                        seen ? 'border-[#b45309] bg-[#fffbeb]' : 'bg-[#efe2c4]/80 opacity-80'
                      }`}
                    >
                      <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-[#c69f6b] bg-[#f7ebd1] p-1">
                        <img
                          src={getBossSpriteUrl(boss.id)}
                          alt={seen ? bossName : '???'}
                          className={`h-full w-full object-contain ${
                            seen ? '' : 'brightness-0 opacity-45'
                          }`}
                        />
                      </div>
                      <div className="mt-1.5 w-full truncate text-xs font-black text-[#3b200c]">
                        {seen ? bossName : '???'}
                      </div>
                      <div className="w-full truncate text-[10px] font-bold text-[#7c5130]">
                        {biome ? pickLocaleText(locale, biome.nameZh, biome.name) : boss.biomeId}
                      </div>
                      <div className="mt-1 rounded-full border border-[#c8a36c] bg-[#f8eed6] px-2 py-0.5 font-mono text-[10px] font-bold text-[#92400e]">
                        {seen
                          ? t(locale, 'awards_defeated_count', { kills })
                          : t(locale, 'awards_boss_unbeaten')}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Section 2: Monsters grouped by Biomes */}
            <section className="space-y-3">
              <h3 className="inline-flex items-center gap-1.5 text-xs font-black text-[#5c361a]">
                <HarvestBasketIcon className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {stripLeadingEmojiPrefix(
                    t(locale, 'awards_enemies_heading', {
                      discovered: discoveredEnemies,
                      total: ENEMIES.length,
                    }),
                  )}
                </span>
              </h3>
              {BIOMES.map((biome) => {
                const list = ENEMIES.filter((e) => e.biomeId === biome.id);
                return (
                  <div key={biome.id} className="space-y-1.5">
                    <div className="text-[11px] font-black text-[#7c5130]">
                      {biome.order}. {pickLocaleText(locale, biome.nameZh, biome.name)}
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {list.map((enemy) => {
                        const kills = snapshot.enemyKillCounts[enemy.id] ?? 0;
                        const seen = kills > 0;
                        const drop = INGREDIENTS_BY_ID.get(enemy.guaranteedDrop.ingredientId);
                        const enemyName = pickLocaleText(locale, enemy.nameZh, enemy.name);
                        return (
                          <div
                            key={enemy.id}
                            data-testid={`bestiary-enemy-${enemy.id}`}
                            className={`ck-parchment-card flex flex-col items-center rounded-xl p-2 text-center ${
                              seen ? 'bg-[#fffdf6]' : 'bg-[#efe2c4]/75 opacity-75'
                            }`}
                          >
                            <img
                              src={getEnemySpriteUrl(enemy.id)}
                              alt={seen ? enemyName : '???'}
                              className={`h-11 w-11 object-contain ${
                                seen ? '' : 'brightness-0 opacity-40'
                              }`}
                            />
                            <div className="mt-1 w-full truncate text-[11px] font-black text-[#3b200c]">
                              {seen ? enemyName : '???'}
                            </div>
                            <div className="mt-0.5 flex items-center justify-center gap-1 text-[10px] font-bold text-[#6b4226]">
                              <img
                                src={getIngredientSpriteUrl(enemy.guaranteedDrop.ingredientId)}
                                alt=""
                                className={`h-3.5 w-3.5 object-contain ${
                                  seen ? '' : 'grayscale opacity-45'
                                }`}
                              />
                              <span className="truncate">
                                {seen
                                  ? drop
                                    ? pickLocaleText(locale, drop.nameZh, drop.name)
                                    : ''
                                  : '???'}
                              </span>
                            </div>
                            <div className="mt-1 font-mono text-[10px] font-bold text-[#7c5130]">
                              {seen
                                ? t(locale, 'awards_defeated_count', { kills })
                                : t(locale, 'awards_enemy_unseen')}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </section>
          </div>
        ) : tab === 'intro' ? (
          <div
            data-testid="intro-comic-panel"
            className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5"
          >
            <div className="ck-parchment-card rounded-2xl border-2 border-[#b45309] bg-gradient-to-b from-[#fffbeb] to-[#f8e7c4] p-4 text-center">
              <div className="flex justify-center">
                <ParchmentScrollIcon className="h-8 w-8" />
              </div>
              <h3 className="mt-1.5 text-base font-black text-[#3b200c]">
                {t(locale, 'awards_intro_heading')}
              </h3>
              <p className="mt-1 text-xs font-medium text-[#6b4226]">
                {t(locale, 'awards_intro_desc')}
              </p>

              {onReplayIntro && (
                <button
                  type="button"
                  data-testid="honor-replay-intro-btn"
                  onClick={onReplayIntro}
                  className="ck-gold-btn mt-3.5 inline-flex items-center justify-center gap-1.5 rounded-xl px-5 py-2 text-sm font-black shadow-md transition"
                >
                  <CookbookIcon className="h-4 w-4 shrink-0" />
                  <span>{stripLeadingEmojiPrefix(t(locale, 'awards_intro_replay_btn'))}</span>
                </button>
              )}
            </div>

            <div className="overflow-hidden rounded-2xl border-[3px] border-[#3b2314] bg-[#f8edd5] shadow-md">
              <img
                src={ART_ASSETS.introComic}
                alt={t(locale, 'awards_intro_heading')}
                className="block h-auto w-full object-cover"
              />
            </div>
          </div>
        ) : (
          <div
            data-testid="reunion-ending-panel"
            className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5"
          >
            <div className="ck-parchment-card rounded-2xl border-2 border-[#b45309] bg-gradient-to-b from-[#fffbeb] to-[#f8e7c4] p-4 text-center">
              <div className="flex justify-center">
                {feast.alreadyHosted ? (
                  <CookbookIcon className="h-8 w-8" />
                ) : (
                  <FeastPlatterIcon className="h-8 w-8" />
                )}
              </div>
              <h3 className="mt-1.5 text-base font-black text-[#3b200c]">
                {feast.alreadyHosted
                  ? t(locale, 'awards_feast_heading_done')
                  : t(locale, 'awards_feast_heading_prep')}
              </h3>
              <p className="mt-1 text-xs font-medium text-[#6b4226]">
                {feast.alreadyHosted
                  ? t(locale, 'awards_feast_desc_done')
                  : t(locale, 'awards_feast_desc_prep')}
              </p>

              {onHostReunionFeast && (
                <button
                  type="button"
                  data-testid="honor-replay-ending-btn"
                  disabled={!feast.alreadyHosted && !feast.canHost}
                  onClick={onHostReunionFeast}
                  className={`mt-3.5 inline-flex items-center justify-center gap-1.5 rounded-xl px-5 py-2 text-sm font-black shadow-md transition ${
                    feast.alreadyHosted || feast.canHost
                      ? 'ck-gold-btn'
                      : 'cursor-not-allowed border border-[#b89b72] bg-[#e5d5b3] text-[#8c6b4a]'
                  }`}
                >
                  {feast.alreadyHosted ? (
                    <>
                      <CookbookIcon className="h-4 w-4 shrink-0" />
                      <span>{stripLeadingEmojiPrefix(t(locale, 'awards_feast_replay_btn'))}</span>
                    </>
                  ) : feast.canHost ? (
                    <>
                      <FeastPlatterIcon className="h-4 w-4 shrink-0" />
                      <span>{stripLeadingEmojiPrefix(t(locale, 'awards_feast_host_btn'))}</span>
                    </>
                  ) : (
                    <span>
                      {t(locale, 'awards_feast_missing_btn', {
                        count: feast.totalCount - feast.readyCount,
                      })}
                    </span>
                  )}
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {feast.requirements.map((req) => {
                const enough = feast.alreadyHosted || req.owned >= req.required;
                const ingDef = INGREDIENTS_BY_ID.get(req.ingredientId);
                const biomeDef = BIOMES_BY_ID.get(req.biomeId);
                const ingName = ingDef
                  ? pickLocaleText(locale, ingDef.nameZh, ingDef.name)
                  : req.ingredientNameZh;
                const biomeName = biomeDef
                  ? pickLocaleText(locale, biomeDef.nameZh, biomeDef.name)
                  : req.biomeNameZh;
                return (
                  <div
                    key={req.biomeId}
                    className={`ck-parchment-card flex items-center gap-2 rounded-xl p-2 text-xs ${
                      enough ? 'border-[#15803d] bg-[#f0fdf4]' : 'bg-[#f6ebd2]/80 opacity-85'
                    }`}
                  >
                    <img
                      src={getIngredientSpriteUrl(req.ingredientId)}
                      alt={ingName}
                      className="h-8 w-8 shrink-0 object-contain"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-black text-[#3b200c]">{ingName}</div>
                      <div className="truncate text-[10px] font-bold text-[#6b4226]">
                        {biomeName}
                      </div>
                      <div
                        className={`font-mono text-[10px] font-black ${
                          enough ? 'text-[#15803d]' : 'text-[#be123c]'
                        }`}
                      >
                        {feast.alreadyHosted
                          ? t(locale, 'awards_feast_served')
                          : `${req.owned}/${req.required}`}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
