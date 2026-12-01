import { BIOMES, type BiomeId } from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';

interface BiomeSelectModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly onEnterBiome: (biomeId: BiomeId) => void;
  readonly onClose: () => void;
}

/**
 * 4-Biome expedition picker allowing entry into any unlocked ecological zone.
 */
export function BiomeSelectModal({
  open,
  snapshot,
  onEnterBiome,
  onClose,
}: BiomeSelectModalProps) {
  if (!open) {
    return null;
  }

  return (
    <div
      data-testid="biome-select-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-sky-500/40 bg-stone-950 text-stone-200 shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-800 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-sky-200">
              🗺️ 选择地牢生态区域 · Select Biome
            </h2>
            <p className="mt-0.5 text-xs text-stone-400">
              打通每区第 4 层并开启大宝箱即可解锁下一生态区域。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-sm text-stone-400 transition hover:bg-stone-800 hover:text-stone-100"
          >
            ✕
          </button>
        </div>

        <div className="space-y-2.5 overflow-y-auto p-4">
          {BIOMES.map((biome) => {
            const isUnlocked = snapshot.unlockedBiomes.includes(biome.id);
            const isCleared = snapshot.clearedBiomes.includes(biome.id);
            const isSelected = snapshot.selectedBiomeId === biome.id;

            return (
              <div
                key={biome.id}
                data-testid={`biome-card-${biome.id}`}
                className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 transition ${
                  isSelected
                    ? 'border-sky-400 bg-sky-500/12'
                    : isUnlocked
                      ? 'border-stone-800 bg-stone-900/75 hover:border-stone-700'
                      : 'border-stone-800/60 bg-stone-950/60 opacity-50'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-block h-3 w-3 rounded-full"
                      style={{ backgroundColor: biome.palette.accent }}
                    />
                    <span className="font-bold text-stone-100">
                      {biome.order}. {biome.nameZh}
                    </span>
                    <span className="font-mono text-xs text-stone-500">
                      {biome.name}
                    </span>
                    {isCleared && (
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                        👑 已通关
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-stone-400">
                    4 层结构 · 专属机关：{biome.trap.nameZh}（伤害 {biome.trap.damage}）
                  </div>
                </div>

                {isUnlocked ? (
                  <button
                    type="button"
                    onClick={() => onEnterBiome(biome.id)}
                    className="shrink-0 rounded-lg bg-sky-500 px-3.5 py-1.5 text-xs font-bold text-stone-950 shadow transition hover:bg-sky-400"
                  >
                    ⚔️ 立即探险
                  </button>
                ) : (
                  <span className="shrink-0 rounded-lg border border-stone-800 bg-stone-900 px-3 py-1.5 text-xs text-stone-500">
                    🔒 未解锁
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
