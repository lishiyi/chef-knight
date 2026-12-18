import { useRef, useState } from 'react';
import {
  BIOMES,
  type BiomeId,
  CORE_SPRITES,
  DAILY_FEATURED_WEAPON_MASTERY_MULT,
  type DungeonDifficulty,
  ENEMIES,
  getBiomeBannerUrl,
  getEnemySpriteUrl,
  getIngredientSpriteUrl,
  getWeaponDef,
  getWeaponMastery,
  getWeaponSpriteUrl,
  INGREDIENTS_BY_ID,
  pickLocaleText,
  RECIPES,
  t,
  WEAPONS,
  type WeaponId,
} from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';
import {
  CasualLeafIcon,
  CrossedBladesIcon,
  CrownEliteIcon,
  HearthFlameIcon,
  MapScrollIcon,
  PadlockIcon,
  stripLeadingEmojiPrefix,
  TempoHourglassIcon,
} from '@/ui/components/HandDrawnIcons';
import { TouchInspectPopover } from '@/ui/components/TouchInspectPopover';
import { useDialogA11y } from '@/ui/useDialogA11y';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';

interface BiomeSelectModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly onEnterBiome: (biomeId: BiomeId) => void;
  readonly onSelectDifficulty: (difficulty: DungeonDifficulty) => void;
  readonly onEquipWeapon: (weaponId: WeaponId) => void;
  readonly onMarkFeaturedWeaponPrompted: () => void;
  readonly onDisableFeaturedWeaponPrompt: () => void;
  readonly onOpenRogueliteStart?: () => void;
  readonly onResumeRoguelite?: () => void;
  readonly onClose: () => void;
}

/**
 * Returns true when opening the expedition map should prompt the player to switch
 * to today's featured weapon (unless already dismissed today or permanently disabled).
 */
export function shouldPromptDailyFeaturedWeapon(
  snapshot: Pick<
    ReadonlyGameSnapshot,
    | 'dailyFeaturedWeaponId'
    | 'equippedWeaponId'
    | 'unlockedWeapons'
    | 'dailyFeaturedWeaponPrompted'
    | 'dailyFeaturedWeaponPromptDisabled'
  >,
): boolean {
  const featuredId = snapshot.dailyFeaturedWeaponId;
  return (
    featuredId !== null &&
    featuredId !== snapshot.equippedWeaponId &&
    snapshot.unlockedWeapons.includes(featuredId) &&
    !snapshot.dailyFeaturedWeaponPrompted &&
    !snapshot.dailyFeaturedWeaponPromptDisabled
  );
}

/**
 * Illustrated 8-Biome expedition map featuring hand-drawn biome banners,
 * top quick-equip weapon bar, native monsters/ingredients, and scroll collection progress.
 */
export function BiomeSelectModal({
  open,
  snapshot,
  onEnterBiome,
  onSelectDifficulty,
  onEquipWeapon,
  onMarkFeaturedWeaponPrompted,
  onDisableFeaturedWeaponPrompt,
  onOpenRogueliteStart,
  onResumeRoguelite,
  onClose,
}: BiomeSelectModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const confirmRef = useRef<HTMLDivElement>(null);
  const [promptOpen, setPromptOpen] = useState(
    () => open && shouldPromptDailyFeaturedWeapon(snapshot),
  );

  const featuredWeapon = snapshot.dailyFeaturedWeaponId
    ? getWeaponDef(snapshot.dailyFeaturedWeaponId)
    : null;
  const confirmOpen = open && promptOpen && featuredWeapon !== null;

  const handleDismissPrompt = () => {
    setPromptOpen(false);
    onMarkFeaturedWeaponPrompted();
  };

  useDialogA11y({ open: open && !confirmOpen, containerRef, onClose });
  useDialogA11y({ open: confirmOpen, containerRef: confirmRef, onClose: handleDismissPrompt });

  useGamepadNavigation({
    enabled: open && !confirmOpen,
    containerRef,
    onCancel: onClose,
  });

  useGamepadNavigation({
    enabled: confirmOpen,
    containerRef: confirmRef,
    autoFocusSelector: '[data-testid="featured-weapon-confirm-switch-btn"]',
    onCancel: handleDismissPrompt,
  });

  if (!open) {
    return null;
  }

  const locale = snapshot.locale;
  const equippedWeapon = getWeaponDef(snapshot.equippedWeaponId);
  const equippedWeaponName = pickLocaleText(locale, equippedWeapon.nameZh, equippedWeapon.name);
  const featuredWeaponName = featuredWeapon
    ? pickLocaleText(locale, featuredWeapon.nameZh, featuredWeapon.name)
    : '';
  const featuredMastery = featuredWeapon
    ? getWeaponMastery(snapshot.weaponKillCounts[featuredWeapon.id] ?? 0)
    : null;
  const featuredBonusPct = Math.round((DAILY_FEATURED_WEAPON_MASTERY_MULT - 1) * 100);

  const handleConfirmSwitchWeapon = () => {
    if (!featuredWeapon) {
      return;
    }
    setPromptOpen(false);
    onMarkFeaturedWeaponPrompted();
    onEquipWeapon(featuredWeapon.id);
  };

  const handleDisablePrompt = () => {
    setPromptOpen(false);
    onDisableFeaturedWeaponPrompt();
  };

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="biome-select-modal-title"
      tabIndex={-1}
      data-testid="biome-select-modal"
      className="ck-modal-backdrop-enter fixed inset-0 z-40 flex items-center justify-center bg-[#140b06]/78 p-2 backdrop-blur-sm sm:p-4"
    >
      <div className="ck-parchment ck-modal-panel-enter flex max-h-[96dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl sm:max-h-[92dvh] sm:rounded-3xl">
        <div className="ck-wood-header flex shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-1.5 px-3 py-1.5 sm:flex-nowrap sm:px-4 sm:py-2 [@media(max-height:480px)]:py-1.5">
          <div className="flex min-w-0 shrink-0 items-center gap-2">
            <h2
              id="biome-select-modal-title"
              className="inline-flex min-w-0 items-center gap-1.5 truncate text-sm font-black text-amber-200 sm:text-base"
            >
              <MapScrollIcon className="h-4.5 w-4.5 shrink-0 sm:h-5 sm:w-5" />
              <span className="truncate">{t(locale, 'biome_select_title')}</span>
            </h2>
            <fieldset
              aria-label={t(locale, 'settings_difficulty')}
              className="flex shrink-0 items-center rounded-lg border border-amber-300/40 bg-[#2a170c]/80 p-0.5 text-[11px] font-black"
            >
              <button
                type="button"
                data-testid="difficulty-toggle-spicy"
                aria-pressed={snapshot.preferredDifficulty === 'spicy'}
                title={t(locale, 'difficulty_spicy_tooltip')}
                onClick={() => onSelectDifficulty('spicy')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 transition ${
                  snapshot.preferredDifficulty === 'spicy'
                    ? 'bg-amber-300 text-[#2b1507] shadow-sm'
                    : 'text-amber-100/80 hover:text-amber-100'
                }`}
              >
                <HearthFlameIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{t(locale, 'difficulty_spicy_label')}</span>
              </button>
              <button
                type="button"
                data-testid="difficulty-toggle-relaxed"
                aria-pressed={snapshot.preferredDifficulty === 'relaxed'}
                title={t(locale, 'difficulty_relaxed_tooltip')}
                onClick={() => onSelectDifficulty('relaxed')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 transition ${
                  snapshot.preferredDifficulty === 'relaxed'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-amber-100/80 hover:text-amber-100'
                }`}
              >
                <CasualLeafIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{stripLeadingEmojiPrefix(t(locale, 'difficulty_relaxed_label'))}</span>
              </button>
            </fieldset>
          </div>

          {/* Header-merged Quick-Equip Weapon Strip (reclaims vertical height on mobile landscape) */}
          <div
            data-testid="biome-weapon-quickbar"
            className="flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:gap-2"
          >
            <div className="hidden min-w-0 items-center gap-1 rounded-lg border border-amber-300/35 bg-[#2a170c]/65 px-2 py-0.5 text-[11px] font-black text-amber-100 sm:flex">
              <CrossedBladesIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate text-amber-200">{equippedWeaponName}</span>
            </div>
            <div className="flex flex-nowrap items-center gap-1">
              {WEAPONS.map((w) => {
                const unlocked = snapshot.unlockedWeapons.includes(w.id);
                const equipped = snapshot.equippedWeaponId === w.id;
                const refined = (snapshot.refinedWeapons[w.id] ?? 0) > 0;
                const isFeatured = snapshot.dailyFeaturedWeaponId === w.id;
                const kills = snapshot.weaponKillCounts[w.id] ?? 0;
                const mastery = getWeaponMastery(kills);
                const wName = pickLocaleText(locale, w.nameZh, w.name);
                const refinedTitle = pickLocaleText(
                  locale,
                  w.refinement.refinedTitleZh,
                  w.refinement.refinedTitle,
                );
                const masteryTierLabel = pickLocaleText(
                  locale,
                  mastery.tierLabelZh,
                  mastery.tierLabel,
                );
                const passiveDesc = pickLocaleText(locale, w.passiveDescZh, w.passiveDesc);
                const starPillStyle =
                  mastery.frameTone === 'gold'
                    ? 'border-amber-200 bg-amber-300 text-[#4a2104]'
                    : mastery.frameTone === 'silver'
                      ? 'border-slate-200 bg-slate-200 text-[#1e293b]'
                      : 'border-orange-300 bg-amber-200 text-[#7c2d12]';
                const popoverContent = unlocked ? (
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1 font-black text-amber-200">
                      <span>{wName}</span>
                      {refined && (
                        <span className="rounded border border-amber-400/70 bg-amber-500/25 px-1 py-px text-[9.5px] text-amber-200">
                          ✦ {refinedTitle}
                        </span>
                      )}
                      {mastery.stars > 0 && (
                        <span className="rounded border border-amber-300/60 bg-amber-900/80 px-1 py-px font-mono text-[9.5px] text-amber-200">
                          {mastery.stars}★
                        </span>
                      )}
                    </div>
                    {isFeatured && (
                      <div className="inline-flex items-center gap-1 rounded border border-orange-400/70 bg-orange-600/30 px-1.5 py-0.5 text-[10px] font-black text-orange-200">
                        <HearthFlameIcon className="h-3 w-3 shrink-0" />
                        <span>
                          {t(locale, 'weapon_inspect_featured_bonus', { pct: featuredBonusPct })}
                        </span>
                      </div>
                    )}
                    {mastery.stars > 0 && (
                      <div className="font-mono text-[10px] font-bold text-amber-300/90">
                        {t(locale, 'weapon_inspect_mastery_label', {
                          tier: masteryTierLabel,
                          kills,
                        })}
                      </div>
                    )}
                    <p className="text-[10.5px] leading-snug font-semibold text-amber-100/95">
                      {passiveDesc}
                    </p>
                  </div>
                ) : (
                  <div className="font-bold text-amber-200/90">
                    {t(locale, 'biome_select_weapon_locked', { weapon: wName })}
                  </div>
                );
                return (
                  <TouchInspectPopover
                    key={w.id}
                    triggerTestId={`quick-weapon-${w.id}`}
                    popoverTestId={`quick-weapon-popover-${w.id}`}
                    ariaLabel={wName}
                    ariaPressed={equipped}
                    ariaDisabled={!unlocked}
                    pinOnlyOnTouch
                    onTriggerClick={() => unlocked && onEquipWeapon(w.id)}
                    content={popoverContent}
                    className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 p-0.5 sm:h-8 sm:w-8 ${
                      equipped
                        ? 'border-amber-300 bg-amber-200 ring-2 ring-amber-400/90'
                        : unlocked
                          ? refined
                            ? 'cursor-pointer border-amber-400/85 bg-[#fff8dc] hover:bg-amber-100'
                            : 'cursor-pointer border-[#b0895c] bg-[#fff9ec] hover:bg-amber-100'
                          : 'cursor-help border-[#7c6244] bg-[#4a3220]/70 opacity-45 grayscale'
                    }`}
                  >
                    <img
                      src={getWeaponSpriteUrl(w.id)}
                      alt={wName}
                      draggable={false}
                      className="h-full w-full object-contain"
                    />
                    {(refined || isFeatured) && (
                      <span
                        className={`pointer-events-none absolute -top-1 -left-1 inline-flex items-center justify-center rounded-full border px-0.5 text-[7.5px] leading-tight font-black shadow-sm ${
                          isFeatured
                            ? 'border-orange-300 bg-orange-500 p-px text-white'
                            : 'border-amber-200 bg-amber-400 text-[#4a2104]'
                        }`}
                      >
                        {isFeatured ? <HearthFlameIcon className="h-2.5 w-2.5" /> : '✦'}
                      </span>
                    )}
                    {mastery.stars > 0 && (
                      <span
                        className={`pointer-events-none absolute -right-1 -bottom-1 rounded-full border px-1 text-[8px] leading-tight font-black shadow-sm ${starPillStyle}`}
                      >
                        {mastery.stars}★
                      </span>
                    )}
                  </TouchInspectPopover>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            data-testid="biome-select-close-btn"
            onClick={onClose}
            aria-label={t(locale, 'biome_select_close_aria')}
            title={t(locale, 'close_esc_title')}
            className="ck-wood-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-base leading-none font-black text-amber-100 sm:h-9 sm:w-9 sm:text-lg"
          >
            ✕
          </button>
        </div>

        <div
          data-testid="biome-select-scroll"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 sm:p-3.5 [@media(max-height:480px)]:p-2"
        >
          {onOpenRogueliteStart && (
            <div
              data-testid="biome-roguelite-card"
              className="mb-2.5 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border-2 border-[#c2410c] bg-gradient-to-r from-[#3a180a] via-[#4c1d0d] to-[#2d1309] px-3.5 py-2.5 text-amber-50 shadow-[0_4px_14px_rgba(124,45,18,0.35)] sm:mb-3 [@media(max-height:480px)]:mb-2 [@media(max-height:480px)]:py-2"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-amber-400/75 bg-[#230e06] shadow-inner [@media(max-height:480px)]:h-8 [@media(max-height:480px)]:w-8">
                  <HearthFlameIcon className="h-6 w-6 [@media(max-height:480px)]:h-4.5 [@media(max-height:480px)]:w-4.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-black text-amber-200 sm:text-base">
                      {t(locale, 'rl_biome_card_title')}
                    </span>
                    {snapshot.rogueliteCold.meta.highestWave > 0 && (
                      <span className="rounded-full border border-amber-300/50 bg-amber-950/80 px-2 py-0.5 font-mono text-[10px] font-black text-amber-200">
                        {t(locale, 'rl_biome_card_best_record', {
                          wave: snapshot.rogueliteCold.meta.highestWave,
                          score: snapshot.rogueliteCold.meta.bestScore,
                        })}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] font-bold text-orange-200/95">
                    {t(locale, 'rl_biome_card_isolation_note')}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {snapshot.rogueliteCold.hasResumableRun && onResumeRoguelite && (
                  <button
                    type="button"
                    data-testid="biome-roguelite-resume-btn"
                    onClick={onResumeRoguelite}
                    className="ck-gold-btn inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-black"
                  >
                    <HearthFlameIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>{t(locale, 'rl_entry_resume_btn')}</span>
                  </button>
                )}
                <button
                  type="button"
                  data-testid="biome-roguelite-enter-btn"
                  onClick={onOpenRogueliteStart}
                  className="inline-flex items-center gap-1 rounded-xl border-2 border-[#3b1506] bg-gradient-to-b from-[#f97316] via-[#ea580c] to-[#c2410c] px-3.5 py-1.5 text-xs font-black text-amber-50 shadow-[0_2px_0_#3b1506] transition hover:brightness-110 active:translate-y-0.5"
                >
                  <CrossedBladesIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {snapshot.rogueliteCold.hasResumableRun
                      ? t(locale, 'rl_entry_new_btn')
                      : t(locale, 'rl_biome_card_enter_btn')}
                  </span>
                </button>
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 [@media(max-height:480px)]:gap-2">
            {BIOMES.map((biome) => {
              const isUnlocked = snapshot.unlockedBiomes.includes(biome.id);
              const isCleared = snapshot.clearedBiomes.includes(biome.id);
              const isSpicyCleared = snapshot.spicyClearedBiomes.includes(biome.id);
              const isSelected = snapshot.selectedBiomeId === biome.id;
              const biomeEnemies = ENEMIES.filter((e) => e.biomeId === biome.id);
              const biomeRecipes = RECIPES.filter((r) => r.biomeId === biome.id);
              const biomeRecipesUnlocked = biomeRecipes.filter((r) =>
                snapshot.unlockedRecipes.includes(r.id),
              ).length;
              const biomeName = pickLocaleText(locale, biome.nameZh, biome.name);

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
                  <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden border-b-2 border-[#3b2314] bg-[#2a1c15] [@media(max-height:480px)]:aspect-[2.75/1]">
                    <img
                      src={getBiomeBannerUrl(biome.id)}
                      alt={biomeName}
                      draggable={false}
                      className={`h-full w-full object-cover object-center ${
                        !isUnlocked ? 'grayscale brightness-50' : ''
                      }`}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#1f120a]/88 via-[#1f120a]/15 to-transparent" />
                    <div className="absolute top-1.5 right-2 flex items-center gap-1.5">
                      {isSpicyCleared ? (
                        <span
                          data-testid={`biome-spicy-badge-${biome.id}`}
                          title={t(locale, 'difficulty_spicy_cleared_title')}
                          className="inline-flex items-center gap-1 rounded-full border border-[#2b1b12] bg-amber-400 px-2 py-0.5 text-[10px] font-black text-[#2b1507]"
                        >
                          <CrownEliteIcon className="h-3 w-3 shrink-0" />
                          <span>{t(locale, 'biome_select_cleared')}</span>
                        </span>
                      ) : isCleared ? (
                        <span
                          data-testid={`biome-relaxed-badge-${biome.id}`}
                          title={t(locale, 'difficulty_relaxed_cleared_title')}
                          className="inline-flex items-center gap-1 rounded-full border border-[#2b1b12] bg-emerald-600/90 px-2 py-0.5 text-[10px] font-black text-white shadow-sm"
                        >
                          <CasualLeafIcon className="h-3 w-3 shrink-0" />
                          <span>
                            {stripLeadingEmojiPrefix(t(locale, 'difficulty_relaxed_cleared_label'))}
                          </span>
                        </span>
                      ) : null}
                      <span className="flex items-center gap-1 rounded-full border border-[#2b1b12] bg-[#f8eed6] px-2 py-0.5 font-mono text-[10px] font-black text-[#4c1d95]">
                        <img
                          src={CORE_SPRITES.recipeScroll}
                          alt=""
                          draggable={false}
                          className="h-3.5 w-3.5 object-contain"
                        />
                        {biomeRecipesUnlocked}/{biomeRecipes.length}
                      </span>
                    </div>
                    <div className="absolute right-3 bottom-1.5 left-3 flex items-end justify-between">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-black text-amber-100 drop-shadow">
                          {biomeName}
                        </div>
                        <div className="truncate text-[10px] font-bold text-amber-200/90 drop-shadow">
                          {t(locale, 'biome_select_trap_label', {
                            trap: pickLocaleText(locale, biome.trap.nameZh, biome.trap.name),
                          })}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Monster & drop miniatures + action button */}
                  <div className="flex flex-1 flex-col justify-between gap-2 p-2.5 sm:p-3 [@media(max-height:480px)]:gap-1.5 [@media(max-height:480px)]:p-2">
                    <div className="flex flex-wrap gap-1 [@media(max-height:480px)]:gap-1">
                      {biomeEnemies.map((enemy) => {
                        const drop = INGREDIENTS_BY_ID.get(enemy.guaranteedDrop.ingredientId);
                        const enemyName = pickLocaleText(locale, enemy.nameZh, enemy.name);
                        return (
                          <span
                            key={enemy.id}
                            className="flex items-center gap-1 rounded-lg border border-[#b0895c] bg-[#fff9ec] px-1.5 py-0.5 text-[10px] font-bold text-[#3b200c]"
                          >
                            <img
                              src={getEnemySpriteUrl(enemy.id)}
                              alt={enemyName}
                              draggable={false}
                              className="h-4 w-4 object-contain"
                            />
                            <span>{enemyName}</span>
                            <span className="text-[#8c6b4a]">→</span>
                            <img
                              src={getIngredientSpriteUrl(enemy.guaranteedDrop.ingredientId)}
                              alt={drop ? pickLocaleText(locale, drop.nameZh, drop.name) : ''}
                              draggable={false}
                              className="h-3.5 w-3.5 object-contain"
                            />
                          </span>
                        );
                      })}
                    </div>

                    {(() => {
                      const rec = snapshot.biomeBestRecords[biome.id];
                      if (
                        !rec ||
                        (rec.bestRunKills <= 0 && rec.bestClearRemainingSec === undefined)
                      ) {
                        return null;
                      }
                      return (
                        <div
                          data-testid={`biome-record-${biome.id}`}
                          className="flex flex-wrap items-center gap-2 rounded-lg border border-[#c8a36c] bg-[#f7ebd1] px-2 py-1 font-mono text-[10px] font-bold text-[#6b4226] [@media(max-height:480px)]:py-0.5"
                        >
                          {rec.bestClearRemainingSec !== undefined && (
                            <span className="inline-flex items-center gap-1">
                              <TempoHourglassIcon className="h-3 w-3 shrink-0" />
                              <span>
                                {t(locale, 'biome_select_best_time', {
                                  sec: rec.bestClearRemainingSec.toFixed(1),
                                })}
                              </span>
                            </span>
                          )}
                          {rec.bestRunKills > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <CrossedBladesIcon className="h-3 w-3 shrink-0" />
                              <span>
                                {t(locale, 'biome_select_best_kills', { kills: rec.bestRunKills })}
                              </span>
                            </span>
                          )}
                        </div>
                      );
                    })()}

                    {isUnlocked ? (
                      <button
                        type="button"
                        onClick={() => onEnterBiome(biome.id)}
                        className="ck-gold-btn inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black [@media(max-height:480px)]:py-1.5"
                      >
                        <CrossedBladesIcon className="h-3.5 w-3.5 shrink-0" />
                        <span>{t(locale, 'biome_select_enter_btn', { biome: biomeName })}</span>
                      </button>
                    ) : (
                      <div className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#a87c4f] bg-[#e7d6b4] py-2 text-center text-xs font-bold text-[#6b4226] [@media(max-height:480px)]:py-1.5">
                        <PadlockIcon className="h-3.5 w-3.5 shrink-0" />
                        <span>{t(locale, 'biome_select_unlock_hint')}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {confirmOpen && featuredWeapon && (
        <div
          ref={confirmRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="featured-weapon-confirm-title"
          tabIndex={-1}
          data-testid="featured-weapon-confirm-dialog"
          className="ck-modal-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-[#120905]/76 p-3 backdrop-blur-xs"
        >
          <div className="ck-parchment ck-modal-panel-enter flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border-[3px] border-[#d97706] shadow-[0_24px_70px_rgba(0,0,0,0.8)]">
            <div className="ck-wood-header flex shrink-0 items-center justify-between gap-2 px-3.5 py-2 [@media(max-height:480px)]:py-1.5">
              <h3
                id="featured-weapon-confirm-title"
                className="inline-flex items-center gap-1.5 text-sm font-black text-amber-200 sm:text-base"
              >
                <HearthFlameIcon className="h-4.5 w-4.5 shrink-0" />
                <span>{t(locale, 'biome_select_featured_title')}</span>
              </h3>
              <button
                type="button"
                data-testid="featured-weapon-confirm-close-btn"
                onClick={handleDismissPrompt}
                aria-label={t(locale, 'biome_select_featured_close_aria')}
                title={t(locale, 'close_esc_title')}
                className="ck-wood-btn flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm leading-none font-black text-amber-100"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto p-3.5 text-[#3b200c] sm:gap-3 sm:p-4 [@media(max-height:480px)]:gap-2 [@media(max-height:480px)]:p-2.5">
              <div className="flex items-center justify-center gap-3 rounded-xl border border-[#c8a36c] bg-[#fff9ec] px-3 py-2.5 [@media(max-height:480px)]:py-1.5">
                <div className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
                  <span className="text-[10px] font-bold text-[#8c6b4a]">
                    {t(locale, 'biome_select_current_weapon')}
                  </span>
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#b0895c] bg-[#f7ebd1] p-1 [@media(max-height:480px)]:h-9 [@media(max-height:480px)]:w-9">
                    <img
                      src={getWeaponSpriteUrl(equippedWeapon.id)}
                      alt={equippedWeaponName}
                      draggable={false}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <span className="max-w-full truncate text-xs font-black text-[#4a2b13]">
                    {equippedWeaponName}
                  </span>
                </div>

                <span className="shrink-0 text-lg font-black text-amber-600">→</span>

                <div className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-orange-500 px-1.5 py-0.5 text-[10px] leading-none font-black text-white">
                    <HearthFlameIcon className="h-3 w-3 shrink-0" />
                    <span>{t(locale, 'weapon_featured_today')}</span>
                  </span>
                  <div className="relative flex h-11 w-11 items-center justify-center rounded-xl border-2 border-orange-400 bg-amber-100 p-1 shadow-[0_0_16px_rgba(249,115,22,0.28)] [@media(max-height:480px)]:h-9 [@media(max-height:480px)]:w-9">
                    <img
                      src={getWeaponSpriteUrl(featuredWeapon.id)}
                      alt={featuredWeaponName}
                      draggable={false}
                      className="h-full w-full object-contain"
                    />
                    {featuredMastery && featuredMastery.stars > 0 && (
                      <span className="pointer-events-none absolute -right-1 -bottom-1 rounded-full border border-orange-300 bg-amber-200 px-1 text-[8px] leading-tight font-black text-[#7c2d12]">
                        {featuredMastery.stars}★
                      </span>
                    )}
                  </div>
                  <span className="max-w-full truncate text-xs font-black text-[#9a3412]">
                    {featuredWeaponName}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-orange-300/80 bg-orange-50/90 px-3 py-2 text-xs leading-relaxed font-bold text-[#7c2d12] [@media(max-height:480px)]:py-1.5">
                {t(locale, 'biome_select_featured_desc_pre', { weapon: featuredWeaponName })}
                <span className="font-black text-orange-700">+35%</span>
                {snapshot.dailyFeaturedWeaponClaimed ? (
                  '!'
                ) : (
                  <>
                    {t(locale, 'biome_select_featured_desc_mid')}
                    <img
                      src={CORE_SPRITES.spiceBag}
                      alt=""
                      draggable={false}
                      className="inline-block h-4 w-4 align-text-bottom object-contain"
                    />{' '}
                    {t(locale, 'biome_select_featured_desc_post')}
                  </>
                )}
              </div>

              <p className="text-center text-[11px] font-bold text-[#6b4226]">
                {t(locale, 'biome_select_featured_confirm')}
              </p>

              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  data-testid="featured-weapon-confirm-disable-btn"
                  onClick={handleDisablePrompt}
                  className="ck-wood-btn flex-1 rounded-xl px-3 py-2 text-xs font-black text-amber-100 [@media(max-height:480px)]:py-1.5"
                >
                  {t(locale, 'biome_select_featured_dont_ask')}
                </button>
                <button
                  type="button"
                  data-testid="featured-weapon-confirm-switch-btn"
                  onClick={handleConfirmSwitchWeapon}
                  className="ck-gold-btn inline-flex flex-1 items-center justify-center gap-1 rounded-xl px-3 py-2 text-xs font-black [@media(max-height:480px)]:py-1.5"
                >
                  <HearthFlameIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>{t(locale, 'biome_select_featured_equip_btn')}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
