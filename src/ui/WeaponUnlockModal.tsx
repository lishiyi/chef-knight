import { useRef } from 'react';
import {
  getWeaponDef,
  getWeaponSpriteUrl,
  type Locale,
  pickLocaleText,
  type TranslationKey,
  t,
  type WeaponId,
} from '@/data';
import { useDialogA11y } from '@/ui/useDialogA11y';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';

interface WeaponUnlockModalProps {
  readonly open: boolean;
  readonly locale?: Locale;
  readonly weaponId: WeaponId;
  readonly onEquipNow: () => void;
  readonly onKeepCurrent: () => void;
}

const RATING_LABEL_KEYS: ReadonlyArray<{
  readonly key: 'power' | 'speed' | 'range' | 'area';
  readonly labelKey: TranslationKey;
}> = [
  { key: 'power', labelKey: 'weapon_unlock_stat_power' },
  { key: 'speed', labelKey: 'weapon_unlock_stat_speed' },
  { key: 'range', labelKey: 'weapon_unlock_stat_range' },
  { key: 'area', labelKey: 'weapon_unlock_stat_area' },
];

/**
 * Celebratory Kitchen forge-unlock modal presented when returning to the Kitchen
 * after clearing a biome that unlocks a brand-new Chef Arsenal weapon.
 */
export function WeaponUnlockModal({
  open,
  locale = 'zh',
  weaponId,
  onEquipNow,
  onKeepCurrent,
}: WeaponUnlockModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useDialogA11y({ open, containerRef, onClose: onKeepCurrent });

  useGamepadNavigation({
    enabled: open,
    containerRef,
    autoFocusSelector: '[data-testid="weapon-unlock-equip-btn"]',
    onCancel: onKeepCurrent,
  });

  if (!open) {
    return null;
  }

  const weapon = getWeaponDef(weaponId);
  const weaponName = pickLocaleText(locale, weapon.nameZh, weapon.name);

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="weapon-unlock-modal-title"
      tabIndex={-1}
      data-testid="weapon-unlock-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#120905]/82 p-2.5 backdrop-blur-sm sm:p-4"
    >
      <div className="flex max-h-[94dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border-[3.5px] border-[#f59e0b] bg-gradient-to-b from-[#3b210e] via-[#271509] to-[#1c0e06] text-amber-50 shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
        {/* Golden Forged Banner */}
        <div className="flex shrink-0 items-center justify-center gap-2 border-b-2 border-amber-400/45 bg-gradient-to-r from-[#78350f] via-[#b45309] to-[#78350f] px-4 py-2 [@media(max-height:480px)]:py-1.5">
          <span className="text-base sm:text-lg">✨</span>
          <h2
            id="weapon-unlock-modal-title"
            className="text-sm font-black tracking-wide text-amber-100 drop-shadow sm:text-base"
          >
            {t(locale, 'weapon_unlock_title')}
          </h2>
          <span className="text-base sm:text-lg">⚔️</span>
        </div>

        {/* Weapon Showcase Body */}
        <div className="flex flex-1 flex-col items-center gap-2.5 overflow-y-auto px-4 py-3 text-center sm:gap-3 sm:px-6 sm:py-4 [@media(max-height:480px)]:gap-2 [@media(max-height:480px)]:py-2">
          <div className="relative flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl border-2 border-amber-300/80 bg-[radial-gradient(circle,rgba(251,191,36,0.34)_0%,rgba(42,22,10,0.92)_74%)] shadow-[0_0_32px_rgba(251,191,36,0.32)] sm:h-28 sm:w-28 [@media(max-height:480px)]:h-20 [@media(max-height:480px)]:w-20">
            <img
              src={getWeaponSpriteUrl(weapon.id)}
              alt={weaponName}
              className="h-20 w-20 object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.7)] sm:h-24 sm:w-24 [@media(max-height:480px)]:h-16 [@media(max-height:480px)]:w-16"
            />
          </div>

          <div className="space-y-0.5">
            <div className="text-base font-black text-amber-200 sm:text-lg">
              {weapon.icon} {weaponName}
            </div>
            <div className="text-[11px] font-bold text-amber-100/80 sm:text-xs">
              {pickLocaleText(locale, weapon.taglineZh, weapon.tagline)}
            </div>
          </div>

          {/* Passive Skill Box */}
          <div className="w-full rounded-xl border border-amber-400/45 bg-[#1a0d06]/75 px-3 py-2 text-left">
            <div className="text-[11px] font-black text-amber-300">
              {t(locale, 'weapon_unlock_passive_prefix', {
                name: pickLocaleText(locale, weapon.passiveNameZh, weapon.passiveName),
              })}
            </div>
            <p className="mt-0.5 text-[11px] leading-snug font-medium text-amber-100/90">
              {pickLocaleText(locale, weapon.passiveDescZh, weapon.passiveDesc)}
            </p>
          </div>

          {/* 4-Stat Rating Bars */}
          <div className="grid w-full grid-cols-2 gap-x-4 gap-y-1.5 rounded-xl border border-[#7c4d21]/60 bg-[#231208]/75 px-3 py-2">
            {RATING_LABEL_KEYS.map(({ key, labelKey }) => {
              const score = weapon.ratings[key];
              return (
                <div key={key} className="flex items-center justify-between gap-2 text-[10.5px]">
                  <span className="font-bold text-amber-200/85">{t(locale, labelKey)}</span>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <span
                        key={n}
                        className={`h-2 w-3 rounded-xs ${
                          n <= score ? 'bg-amber-400' : 'bg-amber-950/80'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex shrink-0 items-center gap-2.5 border-t border-[#7c4d21]/60 bg-[#241208] px-4 py-2.5 sm:px-5 sm:py-3 [@media(max-height:480px)]:py-2">
          <button
            type="button"
            data-testid="weapon-unlock-later-btn"
            onClick={onKeepCurrent}
            className="ck-wood-btn flex-1 rounded-xl py-2 text-xs font-black text-amber-100 sm:text-sm [@media(max-height:480px)]:py-1.5"
          >
            {t(locale, 'weapon_unlock_keep_btn')}
          </button>
          <button
            type="button"
            data-testid="weapon-unlock-equip-btn"
            onClick={onEquipNow}
            className="ck-gold-btn flex-1 rounded-xl py-2 text-xs font-black sm:text-sm [@media(max-height:480px)]:py-1.5"
          >
            {t(locale, 'weapon_unlock_equip_btn')}
          </button>
        </div>
      </div>
    </div>
  );
}
