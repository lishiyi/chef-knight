import {
  BIOMES,
  CORE_SPRITES,
  ENEMIES,
  getBiomeBannerUrl,
  getEnemySpriteUrl,
  getIngredientSpriteUrl,
  getWeaponDef,
  getWeaponSpriteUrl,
  INGREDIENTS_BY_ID,
  RECIPES,
  WEAPONS,
  type BiomeId,
  type WeaponId,
} from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';

interface BiomeSelectModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly onEnterBiome: (biomeId: BiomeId) => void;
  readonly onEquipWeapon: (weaponId: WeaponId) => void;
  readonly onClose: () => void;
}

/**
 * Illustrated 8-Biome expedition map featuring hand-drawn biome banners,
 * top quick-equip weapon bar, native monsters/ingredients, and scroll collection progress.
 */
export function BiomeSelectModal({
  open,
  snapshot,
  onEnterBiome,
  onEquipWeapon,
  onClose,
}: BiomeSelectModalProps) {
  if (!open) {
    return null;
  }

  const equippedWeapon = getWeaponDef(snapshot.equippedWeaponId);

  return (
    <div
      data-testid="biome-select-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#140b06]/78 p-2 backdrop-blur-sm sm:p-4"
    >
      <div className="ck-parchment flex max-h-[95dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl sm:max-h-[92dvh] sm:rounded-3xl">
        <div className="ck-wood-header flex shrink-0 flex-nowrap items-center justify-between gap-2 px-3.5 py-2 sm:px-5 sm:py-3.5">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-sm font-black text-amber-200 sm:text-base">
              🗺️ 生态洞窟出征图
            </h2>
          </div>
          <button
            type="button"
            data-testid="biome-select-close-btn"
            onClick={onClose}
            aria-label="关闭出征选择"
            title="关闭 (Esc)"
            className="ck-wood-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg leading-none font-black text-amber-100 sm:h-10 sm:w-10 sm:text-xl"
          >
            ✕
          </button>
        </div>

        {/* Compact Quick-Equip Weapon Strip (zero extra mobile top-bar buttons!) */}
        <div
          data-testid="biome-weapon-quickbar"
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-[#b0895c]/60 bg-[#f6e8c8] px-3 py-1.5 sm:px-4 sm:py-2"
        >
          <div className="flex min-w-0 items-center gap-1.5 text-[11px] font-black text-[#4a2b14]">
            <span>⚔️ 出征兵器：</span>
            <span className="truncate text-[#9a3412]">{equippedWeapon.nameZh}</span>
            <span className="hidden text-[10px] font-bold text-[#7c5530] sm:inline">
              · {equippedWeapon.passiveNameZh}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {WEAPONS.map((w) => {
              const unlocked = snapshot.unlockedWeapons.includes(w.id);
              const equipped = snapshot.equippedWeaponId === w.id;
              return (
                <button
                  key={w.id}
                  type="button"
                  data-testid={`quick-weapon-${w.id}`}
                  disabled={!unlocked}
                  onClick={() => unlocked && onEquipWeapon(w.id)}
                  title={
                    unlocked
                      ? `${w.nameZh}：${w.passiveDescZh}`
                      : `🔒 ${w.nameZh}（通关对应生态解锁）`
                  }
                  className={`flex h-8 w-8 items-center justify-center rounded-lg border-2 p-0.5 transition ${
                    equipped
                      ? 'border-[#d97706] bg-amber-200 ring-2 ring-amber-400/80'
                      : unlocked
                        ? 'border-[#8c6239] bg-[#fff9ec] hover:bg-amber-100'
                        : 'cursor-not-allowed border-[#a89172] bg-[#e5d8bc] opacity-45 grayscale'
                  }`}
                >
                  <img
                    src={getWeaponSpriteUrl(w.id)}
                    alt={w.nameZh}
                    className="h-full w-full object-contain"
                  />
                </button>
              );
            })}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2.5 sm:p-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
            {BIOMES.map((biome) => {
              const isUnlocked = snapshot.unlockedBiomes.includes(biome.id);
              const isCleared = snapshot.clearedBiomes.includes(biome.id);
              const isSelected = snapshot.selectedBiomeId === biome.id;
              const biomeEnemies = ENEMIES.filter((e) => e.biomeId === biome.id);
              const biomeRecipes = RECIPES.filter((r) => r.biomeId === biome.id);
              const biomeRecipesUnlocked = biomeRecipes.filter((r) =>
                snapshot.unlockedRecipes.includes(r.id),
              ).length;

              return (
                <div
                  key={biome.id}
                  data-testid={`biome-card-${biome.id}`}
                  className={`ck-parchment-card flex flex-col overflow-hidden rounded-2xl transition ${
                    isSelected
                      ? '!border-[#d97706] ring-2 ring-amber-400/70'
                      : isUnlocked
                        ? ''
                        : 'opacity-65'
                  }`}
                >
                  {/* Hand-drawn scenic biome art banner (locked aspect + shrink-0 so it never collapses on short viewports) */}
                  <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden border-b-2 border-[#3b2314] bg-[#2a1c15] [@media(max-height:480px)]:aspect-[2.15/1]">
                    <img
                      src={getBiomeBannerUrl(biome.id)}
                      alt={biome.nameZh}
                      className={`h-full w-full object-cover object-center ${
                        !isUnlocked ? 'grayscale brightness-50' : ''
                      }`}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#1f120a]/88 via-[#1f120a]/15 to-transparent" />
                    <div className="absolute top-2 right-2 flex items-center gap-1.5">
                      {isCleared && (
                        <span className="rounded-full border border-[#2b180c] bg-amber-400 px-2 py-0.5 text-[10px] font-black text-[#2b1507]">
                          👑 已通关
                        </span>
                      )}
                      <span className="flex items-center gap-1 rounded-full border border-[#2b180c] bg-[#f8eed6] px-2 py-0.5 font-mono text-[10px] font-black text-[#4c1d95]">
                        <img
                          src={CORE_SPRITES.recipeScroll}
                          alt=""
                          className="h-3.5 w-3.5 object-contain"
                        />
                        {biomeRecipesUnlocked}/{biomeRecipes.length}
                      </span>
                    </div>
                    <div className="absolute right-3 bottom-2 left-3 flex items-end justify-between">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-black text-amber-100 drop-shadow">
                          {biome.nameZh}
                        </div>
                        <div className="truncate text-[10px] font-bold text-amber-200/90 drop-shadow">
                          机关：{biome.trap.nameZh}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Monster & drop miniatures + action button */}
                  <div className="flex flex-1 flex-col justify-between gap-2.5 p-2.5 sm:p-3">
                    <div className="flex flex-wrap gap-1.5">
                      {biomeEnemies.map((enemy) => {
                        const drop = INGREDIENTS_BY_ID.get(
                          enemy.guaranteedDrop.ingredientId,
                        );
                        return (
                          <span
                            key={enemy.id}
                            className="flex items-center gap-1 rounded-lg border border-[#b0895c] bg-[#fff9ec] px-1.5 py-0.5 text-[10px] font-bold text-[#3b200c]"
                          >
                            <img
                              src={getEnemySpriteUrl(enemy.id)}
                              alt={enemy.nameZh}
                              className="h-4 w-4 object-contain"
                            />
                            <span>{enemy.nameZh}</span>
                            <span className="text-[#8c6b4a]">→</span>
                            <img
                              src={getIngredientSpriteUrl(
                                enemy.guaranteedDrop.ingredientId,
                              )}
                              alt={drop?.nameZh ?? ''}
                              className="h-3.5 w-3.5 object-contain"
                            />
                          </span>
                        );
                      })}
                    </div>

                    {(() => {
                      const rec = snapshot.biomeBestRecords[biome.id];
                      if (!rec || (rec.bestRunKills <= 0 && rec.bestClearRemainingSec === undefined)) {
                        return null;
                      }
                      return (
                        <div
                          data-testid={`biome-record-${biome.id}`}
                          className="flex flex-wrap items-center gap-2 rounded-lg border border-[#c8a36c] bg-[#f7ebd1] px-2 py-1 font-mono text-[10px] font-bold text-[#6b4226]"
                        >
                          {rec.bestClearRemainingSec !== undefined && (
                            <span>⏱ 最佳余时 {rec.bestClearRemainingSec.toFixed(1)}s</span>
                          )}
                          {rec.bestRunKills > 0 && (
                            <span>⚔️ 最高 {rec.bestRunKills} 杀</span>
                          )}
                        </div>
                      );
                    })()}

                    {isUnlocked ? (
                      <button
                        type="button"
                        onClick={() => onEnterBiome(biome.id)}
                        className="ck-gold-btn w-full rounded-xl py-2 text-xs font-black"
                      >
                        ⚔️ 进入 {biome.nameZh} 探险
                      </button>
                    ) : (
                      <div className="rounded-xl border border-[#a87c4f] bg-[#e7d6b4] py-2 text-center text-xs font-bold text-[#6b4226]">
                        🔒 通关上一区域第 4 层大宝箱解锁
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
