import { useRef, useState } from 'react';
import {
  ACHIEVEMENTS,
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
} from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';

interface AchievementsModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly onHostReunionFeast?: () => void;
  readonly onClose: () => void;
}

type HonorTab = 'achievements' | 'bestiary' | 'reunion';
const HONOR_TABS: readonly HonorTab[] = ['achievements', 'bestiary', 'reunion'];

/** Cozy parchment ledger displaying Achievements, Bestiary, and Reunion Feast / Ending Replay. */
export function AchievementsModal({
  open,
  snapshot,
  onHostReunionFeast,
  onClose,
}: AchievementsModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<HonorTab>('achievements');

  useGamepadNavigation({
    enabled: open,
    containerRef,
    onPrevTab: () =>
      setTab((prev) => {
        const idx = HONOR_TABS.indexOf(prev);
        return HONOR_TABS[(idx - 1 + HONOR_TABS.length) % HONOR_TABS.length] ?? 'achievements';
      }),
    onNextTab: () =>
      setTab((prev) => {
        const idx = HONOR_TABS.indexOf(prev);
        return HONOR_TABS[(idx + 1) % HONOR_TABS.length] ?? 'achievements';
      }),
    onCancel: onClose,
  });

  if (!open) {
    return null;
  }

  const unlockedCount = snapshot.unlockedAchievements.length;
  const achPct = Math.round((unlockedCount / Math.max(1, ACHIEVEMENTS.length)) * 100);

  const discoveredBosses = BIOME_BOSSES.filter(
    (b) => (snapshot.bossKillCounts[b.id] ?? 0) > 0,
  ).length;
  const discoveredEnemies = ENEMIES.filter((e) => (snapshot.enemyKillCounts[e.id] ?? 0) > 0).length;
  const totalBestiary = BIOME_BOSSES.length + ENEMIES.length;
  const discoveredTotal = discoveredBosses + discoveredEnemies;
  const bestiaryPct = Math.round((discoveredTotal / Math.max(1, totalBestiary)) * 100);

  const feast = snapshot.reunionFeast;
  const reunionPct = feast.alreadyHosted
    ? 100
    : Math.round((feast.readyCount / Math.max(1, feast.totalCount)) * 100);

  const activePct = tab === 'achievements' ? achPct : tab === 'bestiary' ? bestiaryPct : reunionPct;

  return (
    <div
      ref={containerRef}
      data-testid="achievements-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#140b06]/78 p-2.5 backdrop-blur-sm sm:p-4"
    >
      <div className="ck-parchment flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl sm:rounded-3xl">
        <div className="ck-wood-header flex shrink-0 flex-nowrap items-center justify-between gap-2 px-3.5 py-2.5 sm:px-5 sm:py-3.5">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <img
              src={CORE_SPRITES.chefKnight}
              alt=""
              className="h-7 w-7 shrink-0 object-contain sm:h-9 sm:w-9"
            />
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-sm font-black text-amber-200 sm:text-base">
                {tab === 'achievements'
                  ? `🏆 大厨荣誉册 · ${unlockedCount}/${ACHIEVEMENTS.length}`
                  : tab === 'bestiary'
                    ? `📖 怪物与头领图鉴 · ${discoveredTotal}/${totalBestiary}`
                    : feast.alreadyHosted
                      ? '🍽️ 终极团圆结局 · 已达成'
                      : `🍽️ 终极团圆宴 · ${feast.readyCount}/${feast.totalCount}`}
              </h2>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1 rounded-xl border border-[#7c4d25] bg-[#2a170c]/85 p-0.5">
            <button
              type="button"
              data-testid="honor-tab-achievements"
              onClick={() => setTab('achievements')}
              className={`rounded-lg px-2 py-1 text-xs font-black transition sm:px-2.5 ${
                tab === 'achievements'
                  ? 'bg-amber-400 text-[#2b1507] shadow-sm'
                  : 'text-amber-100/80 hover:text-amber-100'
              }`}
            >
              🏆 成就
            </button>
            <button
              type="button"
              data-testid="honor-tab-bestiary"
              onClick={() => setTab('bestiary')}
              className={`rounded-lg px-2 py-1 text-xs font-black transition sm:px-2.5 ${
                tab === 'bestiary'
                  ? 'bg-amber-400 text-[#2b1507] shadow-sm'
                  : 'text-amber-100/80 hover:text-amber-100'
              }`}
            >
              📖 图鉴
            </button>
            {feast.unlocked && (
              <button
                type="button"
                data-testid="honor-tab-reunion"
                onClick={() => setTab('reunion')}
                className={`rounded-lg px-2 py-1 text-xs font-black transition sm:px-2.5 ${
                  tab === 'reunion'
                    ? 'bg-amber-400 text-[#2b1507] shadow-sm'
                    : 'text-amber-100/80 hover:text-amber-100'
                }`}
              >
                🍽️ 团圆结局
              </button>
            )}
          </div>

          <button
            type="button"
            data-testid="achievements-close-btn"
            onClick={onClose}
            aria-label="关闭荣誉册"
            title="关闭 (Esc)"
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
                      <span className="absolute -right-1 -bottom-1 flex h-4 w-4 items-center justify-center rounded-full border border-[#3b2314] bg-[#fffbeb] text-[9px]">
                        {done ? '🏆' : '🔒'}
                      </span>
                    </div>
                    <div>
                      <div className="font-black text-[#3b200c]">{ach.nameZh}</div>
                      <div className="mt-0.5 text-[11px] font-medium text-[#6b4226]">
                        {ach.conditionZh}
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
                    {done ? '已解锁' : '未达成'}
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
            {/* Section 1: 6 Layer 4 Bespoke Biome Bosses */}
            <section>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-black text-[#7c2d12]">
                  👑 生态头领（{discoveredBosses}/{BIOME_BOSSES.length}）
                </h3>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {BIOME_BOSSES.map((boss) => {
                  const kills = snapshot.bossKillCounts[boss.id] ?? 0;
                  const seen = kills > 0;
                  const biome = BIOMES_BY_ID.get(boss.biomeId);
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
                          alt={seen ? boss.nameZh : '???'}
                          className={`h-full w-full object-contain ${
                            seen ? '' : 'brightness-0 opacity-45'
                          }`}
                        />
                      </div>
                      <div className="mt-1.5 w-full truncate text-xs font-black text-[#3b200c]">
                        {seen ? boss.nameZh : '???'}
                      </div>
                      <div className="w-full truncate text-[10px] font-bold text-[#7c5130]">
                        {biome?.nameZh ?? boss.biomeId}
                      </div>
                      <div className="mt-1 rounded-full border border-[#c8a36c] bg-[#f8eed6] px-2 py-0.5 font-mono text-[10px] font-bold text-[#92400e]">
                        {seen ? `击败 ×${kills}` : '未击败'}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Section 2: 18 Monsters grouped by 6 Biomes */}
            <section className="space-y-3">
              <h3 className="text-xs font-black text-[#5c361a]">
                🍖 生态食材怪（{discoveredEnemies}/{ENEMIES.length}）
              </h3>
              {BIOMES.map((biome) => {
                const list = ENEMIES.filter((e) => e.biomeId === biome.id);
                return (
                  <div key={biome.id} className="space-y-1.5">
                    <div className="text-[11px] font-black text-[#7c5130]">
                      {biome.order}. {biome.nameZh}
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {list.map((enemy) => {
                        const kills = snapshot.enemyKillCounts[enemy.id] ?? 0;
                        const seen = kills > 0;
                        const drop = INGREDIENTS_BY_ID.get(enemy.guaranteedDrop.ingredientId);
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
                              alt={seen ? enemy.nameZh : '???'}
                              className={`h-11 w-11 object-contain ${
                                seen ? '' : 'brightness-0 opacity-40'
                              }`}
                            />
                            <div className="mt-1 w-full truncate text-[11px] font-black text-[#3b200c]">
                              {seen ? enemy.nameZh : '???'}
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
                                {seen ? (drop?.nameZh ?? '') : '???'}
                              </span>
                            </div>
                            <div className="mt-1 font-mono text-[10px] font-bold text-[#7c5130]">
                              {seen ? `击败 ×${kills}` : '未遭遇'}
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
        ) : (
          <div
            data-testid="reunion-ending-panel"
            className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5"
          >
            <div className="ck-parchment-card rounded-2xl border-2 border-[#b45309] bg-gradient-to-b from-[#fffbeb] to-[#f8e7c4] p-4 text-center">
              <div className="text-3xl">{feast.alreadyHosted ? '📖' : '🍽️'}</div>
              <h3 className="mt-1.5 text-base font-black text-[#3b200c]">
                {feast.alreadyHosted ? '全家团圆宴 · 已圆满开席' : '终极团圆宴 · 奇珍食材筹备'}
              </h3>
              <p className="mt-1 text-xs font-medium text-[#6b4226]">
                {feast.alreadyHosted
                  ? '你已集齐各地牢稀世奇珍，亲手烹制出温暖全家的终极团圆宴！随时可在此免费重温团圆结局漫画。'
                  : '集齐各个生态区的珍稀食材各 1 份，即可在厨房烹制终极团圆宴并解锁团圆结局漫画。'}
              </p>

              {onHostReunionFeast && (
                <button
                  type="button"
                  data-testid="honor-replay-ending-btn"
                  disabled={!feast.alreadyHosted && !feast.canHost}
                  onClick={onHostReunionFeast}
                  className={`mt-3.5 rounded-xl px-5 py-2 text-sm font-black shadow-md transition ${
                    feast.alreadyHosted || feast.canHost
                      ? 'ck-gold-btn'
                      : 'cursor-not-allowed border border-[#b89b72] bg-[#e5d5b3] text-[#8c6b4a]'
                  }`}
                >
                  {feast.alreadyHosted
                    ? '📖 重温团圆结局漫画'
                    : feast.canHost
                      ? '🍽️ 立即烹制终极团圆宴'
                      : `尚缺 ${feast.totalCount - feast.readyCount} 种奇珍食材`}
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {feast.requirements.map((req) => {
                const enough = feast.alreadyHosted || req.owned >= req.required;
                return (
                  <div
                    key={req.biomeId}
                    className={`ck-parchment-card flex items-center gap-2 rounded-xl p-2 text-xs ${
                      enough ? 'border-[#15803d] bg-[#f0fdf4]' : 'bg-[#f6ebd2]/80 opacity-85'
                    }`}
                  >
                    <img
                      src={getIngredientSpriteUrl(req.ingredientId)}
                      alt={req.ingredientNameZh}
                      className="h-8 w-8 shrink-0 object-contain"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-black text-[#3b200c]">
                        {req.ingredientNameZh}
                      </div>
                      <div className="truncate text-[10px] font-bold text-[#6b4226]">
                        {req.biomeNameZh}
                      </div>
                      <div
                        className={`font-mono text-[10px] font-black ${
                          enough ? 'text-[#15803d]' : 'text-[#be123c]'
                        }`}
                      >
                        {feast.alreadyHosted ? '✓ 已献宴' : `${req.owned}/${req.required}`}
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
