import { memo, useEffect, useRef, useState } from 'react';
import { type ControlMode, type DungeonDifficulty, type Locale, t } from '@/data';
import {
  getGamepadGlyphs,
  type KeyBindings,
  type ReadonlyGameSnapshot,
  type SaveSettings,
  triggerGamepadRumble,
} from '@/game/core';
import {
  CasualLeafIcon,
  ComfortEyeIcon,
  CrossedBladesIcon,
  GamepadIcon,
  GlobeLangIcon,
  KeyboardIcon,
  PadlockIcon,
  RefreshSyncIcon,
  RumbleWaveIcon,
  SaveDiskIcon,
  SettingsGearIcon,
  SpeakerAudioIcon,
  SynergyStarIcon,
  stripLeadingEmojiPrefix,
  TargetAimIcon,
  TempoHourglassIcon,
  TouchPhoneIcon,
} from '@/ui/components/HandDrawnIcons';
import type { UpdateCheckStatus } from '@/ui/useAppUpdateCheck';
import { useDialogA11y } from '@/ui/useDialogA11y';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';

interface SettingsModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly isTouchDevice?: boolean;
  readonly currentBuildId?: string;
  readonly updateAvailable?: boolean;
  readonly updateStatus?: UpdateCheckStatus;
  readonly onCheckUpdate?: () => void;
  readonly onApplyUpdate?: () => void;
  readonly onUpdateSettings: (patch: Partial<SaveSettings>) => void;
  readonly onSelectDifficulty: (difficulty: DungeonDifficulty) => void;
  readonly onSetKeyBinding: (action: keyof KeyBindings, code: string) => void;
  readonly onResetKeyBindings: () => void;
  readonly onExportSave: () => string;
  readonly onImportSave: (encoded: string) => boolean;
  readonly onClearSave: () => void;
  readonly onClose: () => void;
}

const KEY_ACTIONS: readonly {
  readonly action: keyof KeyBindings;
  readonly labelZh: string;
  readonly labelEn: string;
}[] = [
  { action: 'moveUp', labelZh: '向上移动', labelEn: 'Move Up' },
  { action: 'moveDown', labelZh: '向下移动', labelEn: 'Move Down' },
  { action: 'moveLeft', labelZh: '向左移动', labelEn: 'Move Left' },
  { action: 'moveRight', labelZh: '向右移动', labelEn: 'Move Right' },
  { action: 'attack', labelZh: '挥砍攻击', labelEn: 'Slash Attack' },
  { action: 'interact', labelZh: '互动 / 确认', labelEn: 'Interact' },
];

const CONTROL_MODES: readonly {
  readonly mode: ControlMode;
  readonly labelZh: string;
  readonly labelEn: string;
}[] = [
  { mode: 'wasd_mouse', labelZh: '键鼠混合', labelEn: 'KB + Mouse' },
  { mode: 'mouse_only', labelZh: '纯鼠标跟随', labelEn: 'Mouse Only' },
  { mode: 'keyboard_only', labelZh: '纯键盘模式', labelEn: 'Keyboard Only' },
];

export const SettingsModal = memo(function SettingsModal({
  open,
  snapshot,
  isTouchDevice = false,
  currentBuildId,
  updateAvailable = false,
  updateStatus = 'idle',
  onCheckUpdate,
  onApplyUpdate,
  onUpdateSettings,
  onSelectDifficulty,
  onSetKeyBinding,
  onResetKeyBindings,
  onExportSave,
  onImportSave,
  onClearSave,
  onClose,
}: SettingsModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [rebindingAction, setRebindingAction] = useState<keyof KeyBindings | null>(null);
  const [saveCode, setSaveCode] = useState('');
  const [saveFeedback, setSaveFeedback] = useState<{
    readonly text: string;
    readonly ok: boolean;
  } | null>(null);
  const [confirmImport, setConfirmImport] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [showKeyboardSection, setShowKeyboardSection] = useState<boolean>(() => !isTouchDevice);

  const locale: Locale = snapshot.locale;
  const s = snapshot.settings;

  useDialogA11y({
    open,
    containerRef,
    onClose,
    escapeDisabled: rebindingAction !== null,
  });

  useGamepadNavigation({
    enabled: open && !rebindingAction,
    containerRef,
    onCancel: () => {
      if (rebindingAction) {
        setRebindingAction(null);
      } else {
        onClose();
      }
    },
    onStart: onClose,
  });

  useEffect(() => {
    setShowKeyboardSection(!isTouchDevice);
  }, [isTouchDevice]);

  useEffect(() => {
    if (!open) {
      setConfirmImport(false);
      setConfirmClear(false);
      setSaveFeedback(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open || !rebindingAction) return;
    const handleCapture = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.code === 'Escape') {
        setRebindingAction(null);
        return;
      }
      onSetKeyBinding(rebindingAction, event.code);
      setRebindingAction(null);
    };
    window.addEventListener('keydown', handleCapture, true);
    return () => window.removeEventListener('keydown', handleCapture, true);
  }, [open, rebindingAction, onSetKeyBinding]);

  if (!open) {
    return null;
  }

  const handleExport = () => {
    const code = onExportSave();
    setSaveCode(code);
    setConfirmImport(false);
    setConfirmClear(false);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(code).catch(() => {});
    }
    setSaveFeedback({ text: t(locale, 'settings_copy_ok'), ok: true });
  };

  const handleImport = () => {
    if (!saveCode.trim()) {
      setConfirmImport(false);
      setSaveFeedback({ text: t(locale, 'settings_import_fail'), ok: false });
      return;
    }
    if (!confirmImport) {
      setConfirmImport(true);
      setConfirmClear(false);
      return;
    }
    setConfirmImport(false);
    const ok = onImportSave(saveCode);
    setSaveFeedback({
      text: ok ? t(locale, 'settings_import_ok') : t(locale, 'settings_import_fail'),
      ok,
    });
  };

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      tabIndex={-1}
      data-testid="settings-modal"
      className="ck-modal-backdrop-enter pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#140b06]/70 p-4 backdrop-blur-xs"
    >
      <div className="ck-parchment ck-modal-panel-enter flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-3xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3 border-b-2 border-[#c8a878] pb-3">
          <h2
            id="settings-modal-title"
            className="inline-flex items-center gap-1.5 text-lg font-black text-[#2b1507]"
          >
            <SettingsGearIcon className="h-5 w-5 shrink-0" />
            <span>{t(locale, 'settings_title')}</span>
          </h2>
          <button
            type="button"
            data-testid="settings-close-btn"
            onClick={onClose}
            className="ck-wood-btn rounded-xl px-3.5 py-1.5 text-xs font-bold"
          >
            {t(locale, 'close')}
          </button>
        </div>

        <div className="mt-3 flex-1 space-y-4 overflow-y-auto pr-1 text-xs text-[#3b200c]">
          {/* Language */}
          <section className="ck-parchment-card rounded-2xl p-3.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-black text-[#2b1507]">
                <GlobeLangIcon className="h-4 w-4 shrink-0" />
                <span>{t(locale, 'settings_language')}</span>
              </span>
              <div className="flex gap-2">
                {(['zh', 'en'] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    aria-pressed={locale === lang}
                    data-testid={`settings-lang-${lang}`}
                    onClick={() => onUpdateSettings({ locale: lang })}
                    className={`rounded-xl px-3 py-1 font-bold ${
                      locale === lang ? 'ck-gold-btn' : 'ck-wood-btn'
                    }`}
                  >
                    {lang === 'zh' ? '简体中文' : 'English'}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Dungeon Difficulty */}
          <section
            data-testid="settings-difficulty-section"
            className="ck-parchment-card space-y-2 rounded-2xl p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-black text-[#2b1507]">
                <CrossedBladesIcon className="h-4 w-4 shrink-0" />
                <span>{t(locale, 'settings_difficulty')}</span>
              </span>
              <fieldset
                aria-label={t(locale, 'settings_difficulty')}
                className="flex shrink-0 items-center rounded-xl border border-[#b0895c] bg-[#2a170c]/85 p-0.5 text-xs font-black"
              >
                <button
                  type="button"
                  data-testid="settings-difficulty-spicy"
                  aria-pressed={snapshot.preferredDifficulty === 'spicy'}
                  onClick={() => onSelectDifficulty('spicy')}
                  className={`rounded-lg px-3 py-1 transition ${
                    snapshot.preferredDifficulty === 'spicy'
                      ? 'bg-amber-300 text-[#2b1507] shadow-sm'
                      : 'text-amber-100/80 hover:text-amber-100'
                  }`}
                >
                  {t(locale, 'difficulty_spicy_label')}
                </button>
                <button
                  type="button"
                  data-testid="settings-difficulty-relaxed"
                  aria-pressed={snapshot.preferredDifficulty === 'relaxed'}
                  onClick={() => onSelectDifficulty('relaxed')}
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 transition ${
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
            <p className="text-[11px] font-medium text-[#6b4226]">
              {snapshot.preferredDifficulty === 'relaxed'
                ? t(locale, 'difficulty_relaxed_tooltip')
                : t(locale, 'difficulty_spicy_tooltip')}
            </p>
            {snapshot.scene === 'dungeon' && (
              <p
                data-testid="settings-difficulty-next-run-hint"
                className="inline-flex items-center gap-1 rounded-lg border border-amber-400/70 bg-amber-100/80 px-2.5 py-1 text-[11px] font-bold text-amber-900"
              >
                <TempoHourglassIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{t(locale, 'settings_difficulty_next_run_hint')}</span>
              </p>
            )}
          </section>

          {/* Audio & Volume Sliders */}
          <section
            data-testid="settings-audio-section"
            className="ck-parchment-card space-y-2.5 rounded-2xl p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-black text-[#2b1507]">
                <SpeakerAudioIcon className="h-4 w-4 shrink-0" />
                <span>{t(locale, 'settings_audio')}</span>
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ bgmEnabled: !s.bgmEnabled })}
                  className={`rounded-lg px-2.5 py-1 font-bold ${
                    s.bgmEnabled ? 'ck-gold-btn' : 'ck-wood-btn opacity-70'
                  }`}
                >
                  {t(locale, 'settings_bgm')}: {s.bgmEnabled ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ muted: !s.muted })}
                  className={`rounded-lg px-2.5 py-1 font-bold ${
                    s.muted ? 'ck-crimson-btn' : 'ck-wood-btn'
                  }`}
                >
                  {t(locale, 'settings_mute')}: {s.muted ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

            {(
              [
                ['masterVolume', t(locale, 'settings_master_vol'), 'settings-master-volume-slider'],
                ['bgmVolume', t(locale, 'settings_bgm_vol'), 'settings-bgm-volume-slider'],
                ['sfxVolume', t(locale, 'settings_sfx_vol'), 'settings-sfx-volume-slider'],
              ] as const
            ).map(([field, label, testId]) => (
              <label key={field} className="flex items-center gap-2 sm:gap-3">
                <span className="w-24 shrink-0 font-bold text-[#5c361a] sm:w-32">{label}</span>
                <input
                  type="range"
                  data-testid={testId}
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(s[field] * 100)}
                  onChange={(e) =>
                    onUpdateSettings({
                      [field]: Number(e.target.value) / 100,
                    })
                  }
                  className="min-w-0 flex-1 accent-amber-600"
                />
                <span className="w-10 shrink-0 text-right font-mono font-black">
                  {Math.round(s[field] * 100)}%
                </span>
              </label>
            ))}

            <label className="flex cursor-pointer items-start justify-between gap-2.5 rounded-xl border border-[#c8a878] bg-[#fff8e7] px-3 py-2">
              <span className="min-w-0">
                <span className="block font-bold">{t(locale, 'settings_soft_combat_sfx')}</span>
                <span className="mt-0.5 block text-[10.5px] leading-snug font-medium text-[#6b4226]">
                  {t(locale, 'settings_soft_combat_sfx_desc')}
                </span>
              </span>
              <input
                type="checkbox"
                data-testid="settings-soft-combat-sfx-toggle"
                checked={s.softCombatSfx}
                onChange={(e) => onUpdateSettings({ softCombatSfx: e.target.checked })}
                className="mt-0.5 h-4 w-4 shrink-0 accent-amber-600"
              />
            </label>
          </section>

          {/* Camera Comfort & Accessibility */}
          <section className="ck-parchment-card space-y-2.5 rounded-2xl p-3.5">
            <div className="inline-flex items-center gap-1.5 font-black text-[#2b1507]">
              <ComfortEyeIcon className="h-4 w-4 shrink-0" />
              <span>{t(locale, 'settings_comfort')}</span>
            </div>

            <div className="rounded-xl border border-[#c8a878] bg-[#fff8e7] px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 font-bold text-[#2b1507]">
                  <SynergyStarIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>{t(locale, 'settings_graphics_quality')}</span>
                </span>
                <div className="flex gap-1.5">
                  {(
                    [
                      ['high', t(locale, 'settings_quality_high')],
                      ['medium', t(locale, 'settings_quality_medium')],
                      ['low', t(locale, 'settings_quality_low')],
                    ] as const
                  ).map(([preset, label]) => (
                    <button
                      key={preset}
                      type="button"
                      aria-pressed={s.graphicsQuality === preset}
                      data-testid={`settings-quality-${preset}`}
                      onClick={() => onUpdateSettings({ graphicsQuality: preset })}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                        s.graphicsQuality === preset ? 'ck-gold-btn' : 'ck-wood-btn opacity-80'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <p className="mt-1 text-[10.5px] font-medium text-[#6b4226]">
                {t(locale, 'settings_graphics_quality_desc')}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#c8a878] bg-[#fff8e7] px-3 py-2">
                <span className="font-bold">{t(locale, 'settings_screen_shake')}</span>
                <input
                  type="checkbox"
                  checked={s.screenShakeEnabled}
                  onChange={(e) => onUpdateSettings({ screenShakeEnabled: e.target.checked })}
                  className="h-4 w-4 accent-amber-600"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#c8a878] bg-[#fff8e7] px-3 py-2">
                <span className="font-bold">{t(locale, 'settings_hit_flash')}</span>
                <input
                  type="checkbox"
                  checked={s.hitFlashEnabled}
                  onChange={(e) => onUpdateSettings({ hitFlashEnabled: e.target.checked })}
                  className="h-4 w-4 accent-amber-600"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#c8a878] bg-[#fff8e7] px-3 py-2">
                <span className="font-bold">{t(locale, 'settings_high_contrast')}</span>
                <input
                  type="checkbox"
                  checked={s.highContrastOverlay}
                  onChange={(e) => onUpdateSettings({ highContrastOverlay: e.target.checked })}
                  className="h-4 w-4 accent-amber-600"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#c8a878] bg-[#fff8e7] px-3 py-2">
                <span className="font-bold">{t(locale, 'settings_compact_cone')}</span>
                <input
                  type="checkbox"
                  checked={s.compactCone}
                  onChange={(e) => onUpdateSettings({ compactCone: e.target.checked })}
                  className="h-4 w-4 accent-amber-600"
                />
              </label>

              <label className="flex cursor-pointer items-start justify-between gap-2.5 rounded-xl border border-[#c8a878] bg-[#fff8e7] px-3 py-2">
                <span className="min-w-0">
                  <span className="block font-bold">
                    {t(locale, 'settings_reduced_player_vfx')}
                  </span>
                  <span className="mt-0.5 block text-[10.5px] leading-snug font-medium text-[#6b4226]">
                    {t(locale, 'settings_reduced_player_vfx_desc')}
                  </span>
                </span>
                <input
                  type="checkbox"
                  data-testid="settings-reduced-player-vfx-toggle"
                  checked={s.reducedPlayerVfx}
                  onChange={(e) => onUpdateSettings({ reducedPlayerVfx: e.target.checked })}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-amber-600"
                />
              </label>

              <label className="flex cursor-pointer items-start justify-between gap-2.5 rounded-xl border border-[#c8a878] bg-[#fff8e7] px-3 py-2">
                <span className="min-w-0">
                  <span className="block font-bold">
                    {t(locale, 'settings_compact_damage_numbers')}
                  </span>
                  <span className="mt-0.5 block text-[10.5px] leading-snug font-medium text-[#6b4226]">
                    {t(locale, 'settings_compact_damage_numbers_desc')}
                  </span>
                </span>
                <input
                  type="checkbox"
                  data-testid="settings-compact-damage-numbers-toggle"
                  checked={s.compactDamageNumbers}
                  onChange={(e) => onUpdateSettings({ compactDamageNumbers: e.target.checked })}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-amber-600"
                />
              </label>
            </div>
          </section>

          {/* Mobile / Touch Controls & Haptics (prominent on touch devices) */}
          {isTouchDevice && (
            <section
              data-testid="settings-touch-section"
              className="ck-parchment-card space-y-2.5 rounded-2xl p-3.5"
            >
              <div className="inline-flex items-center gap-1.5 font-black text-[#2b1507]">
                <TouchPhoneIcon className="h-4 w-4 shrink-0" />
                <span>{t(locale, 'settings_touch_title')}</span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#c8a878] bg-[#fff8e7] px-3 py-2">
                  <span className="font-bold">{t(locale, 'settings_haptics')}</span>
                  <input
                    type="checkbox"
                    data-testid="settings-haptics-toggle"
                    checked={s.hapticsEnabled}
                    onChange={(e) => onUpdateSettings({ hapticsEnabled: e.target.checked })}
                    className="h-4 w-4 accent-amber-600"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#c8a878] bg-[#fff8e7] px-3 py-2">
                  <span className="font-bold">{t(locale, 'settings_left_handed')}</span>
                  <input
                    type="checkbox"
                    data-testid="settings-lefthanded-toggle"
                    checked={s.touchLeftHanded}
                    onChange={(e) => onUpdateSettings({ touchLeftHanded: e.target.checked })}
                    className="h-4 w-4 accent-amber-600"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#c8a878] bg-[#fff8e7] px-3 py-2 sm:col-span-2">
                  <span className="font-bold">{t(locale, 'settings_idle_guide')}</span>
                  <input
                    type="checkbox"
                    checked={s.touchShowIdleGuide}
                    onChange={(e) => onUpdateSettings({ touchShowIdleGuide: e.target.checked })}
                    className="h-4 w-4 accent-amber-600"
                  />
                </label>
              </div>

              <label className="flex items-center gap-3">
                <span className="w-32 font-bold text-[#5c361a]">
                  {t(locale, 'settings_joystick_scale')}
                </span>
                <input
                  type="range"
                  min={85}
                  max={125}
                  step={5}
                  value={Math.round((s.touchJoystickScale ?? 1) * 100)}
                  onChange={(e) =>
                    onUpdateSettings({
                      touchJoystickScale: Number(e.target.value) / 100,
                    })
                  }
                  className="flex-1 accent-amber-600"
                />
                <span className="w-10 text-right font-mono font-black">
                  {Math.round((s.touchJoystickScale ?? 1) * 100)}%
                </span>
              </label>
            </section>
          )}

          {/* Controls & Key Bindings */}
          <section className="ck-parchment-card space-y-2.5 rounded-2xl p-3.5">
            <div className="inline-flex items-center gap-1.5 font-black text-[#2b1507]">
              <GamepadIcon className="h-4 w-4 shrink-0" />
              <span>{t(locale, 'settings_controls')}</span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#c8a878] bg-[#fff8e7] px-3 py-2">
                <span className="font-bold">{t(locale, 'settings_auto_attack')}</span>
                <input
                  type="checkbox"
                  checked={s.autoAttack}
                  onChange={(e) => onUpdateSettings({ autoAttack: e.target.checked })}
                  className="h-4 w-4 accent-amber-600"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#c8a878] bg-[#fff8e7] px-3 py-2">
                <span className="font-bold">{t(locale, 'settings_auto_aim')}</span>
                <input
                  type="checkbox"
                  checked={s.autoAim}
                  onChange={(e) => onUpdateSettings({ autoAim: e.target.checked })}
                  className="h-4 w-4 accent-amber-600"
                />
              </label>
            </div>
            <p className="inline-flex items-center gap-1 text-[11px] text-[#6b4226]">
              <TargetAimIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{t(locale, 'settings_auto_aim_desc')}</span>
            </p>

            {isTouchDevice && (
              <button
                type="button"
                aria-expanded={showKeyboardSection}
                data-testid="settings-toggle-kb-btn"
                onClick={() => setShowKeyboardSection((prev) => !prev)}
                className="ck-wood-btn w-full rounded-xl px-3 py-1.5 text-[11px] font-bold"
              >
                {showKeyboardSection
                  ? t(locale, 'settings_hide_kb')
                  : t(locale, 'settings_show_kb')}
              </button>
            )}

            {showKeyboardSection && (
              <div className="space-y-2.5 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#5c361a]">
                    {t(locale, 'settings_control_mode')}
                  </span>
                  <div className="flex gap-1.5">
                    {CONTROL_MODES.map((item) => (
                      <button
                        key={item.mode}
                        type="button"
                        aria-pressed={s.controlMode === item.mode}
                        onClick={() => onUpdateSettings({ controlMode: item.mode })}
                        className={`rounded-lg px-2.5 py-1 font-bold ${
                          s.controlMode === item.mode ? 'ck-gold-btn' : 'ck-wood-btn'
                        }`}
                      >
                        {locale === 'en' ? item.labelEn : item.labelZh}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 font-bold text-[#5c361a]">
                    <KeyboardIcon className="h-4 w-4 shrink-0" />
                    <span>{t(locale, 'settings_keybindings')}</span>
                  </span>
                  <button
                    type="button"
                    onClick={onResetKeyBindings}
                    className="ck-wood-btn rounded-lg px-2.5 py-1 text-[11px] font-bold"
                  >
                    {t(locale, 'settings_reset_keys')}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {KEY_ACTIONS.map(({ action, labelZh, labelEn }) => {
                    const listening = rebindingAction === action;
                    return (
                      <button
                        key={action}
                        type="button"
                        onClick={() => setRebindingAction(listening ? null : action)}
                        className={`flex items-center justify-between rounded-xl border-2 px-2.5 py-1.5 text-[11px] font-bold ${
                          listening
                            ? 'border-amber-500 bg-amber-100 text-amber-900'
                            : 'border-[#c8a878] bg-[#fff8e7] text-[#3b200c]'
                        }`}
                      >
                        <span>{locale === 'en' ? labelEn : labelZh}</span>
                        <kbd className="rounded bg-[#5c361a] px-1.5 py-0.5 font-mono text-[10px] text-amber-100">
                          {listening ? t(locale, 'settings_press_key') : s.keyBindings[action]}
                        </kbd>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* Gamepad Settings & Button Legend */}
          <section
            data-testid="settings-gamepad-section"
            className="ck-parchment-card space-y-2.5 rounded-2xl p-3.5"
          >
            {(() => {
              const glyphs = getGamepadGlyphs(snapshot.gamepadLayout);
              return (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-black text-[#2b1507]">
                      <GamepadIcon className="h-4 w-4 shrink-0" />
                      <span>{locale === 'en' ? 'Gamepad & Controller' : '手柄与控制器'}</span>
                    </span>
                    <span
                      className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                        snapshot.gamepadConnected
                          ? 'bg-emerald-700/15 text-emerald-900'
                          : 'bg-[#5c361a]/10 text-[#6b4226]'
                      }`}
                    >
                      {snapshot.gamepadConnected
                        ? `● ${snapshot.gamepadName || glyphs.badgeLabel}`
                        : locale === 'en'
                          ? '○ Not connected'
                          : '○ 未检测到手柄'}
                    </span>
                  </div>

                  <label className="flex items-center justify-between gap-3">
                    <span className="font-bold text-[#5c361a]">
                      {locale === 'en' ? 'Stick Deadzone' : '摇杆死区'} (
                      {Math.round((s.gamepadDeadzone ?? 0.18) * 100)}%)
                    </span>
                    <input
                      type="range"
                      data-testid="settings-gamepad-deadzone"
                      min={0.08}
                      max={0.35}
                      step={0.01}
                      value={s.gamepadDeadzone ?? 0.18}
                      onChange={(e) =>
                        onUpdateSettings({ gamepadDeadzone: Number(e.target.value) })
                      }
                      className="w-36 accent-amber-600"
                    />
                  </label>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#6b4226]">
                      {locale === 'en'
                        ? 'Dual-rumble uses the Haptics setting above.'
                        : '手柄双马达震动跟随上方「震动反馈」开关。'}
                    </span>
                    <button
                      type="button"
                      data-testid="settings-test-rumble-btn"
                      onClick={() => triggerGamepadRumble(180, 0.75, 0.9, true)}
                      className="ck-wood-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                    >
                      <RumbleWaveIcon className="h-3.5 w-3.5 shrink-0" />
                      <span>{locale === 'en' ? 'Test Rumble' : '测试震动'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#c8a878] bg-[#fff8e7]/80 p-2 text-[10.5px] font-bold text-[#4a2811] sm:grid-cols-3">
                    <div>
                      <kbd className="rounded bg-[#5c361a] px-1 text-amber-100">LS / D-Pad</kbd>{' '}
                      {locale === 'en' ? 'Move / Nav' : '移动 / 选单'}
                    </div>
                    <div>
                      <kbd className="rounded bg-[#5c361a] px-1 text-amber-100">RS</kbd>{' '}
                      {locale === 'en' ? 'Aim / Scroll' : '瞄准 / 滚动'}
                    </div>
                    <div>
                      <kbd className="rounded bg-[#5c361a] px-1 text-amber-100">
                        {glyphs.confirm}
                      </kbd>{' '}
                      {locale === 'en' ? 'Interact / OK' : '交互 / 确认'}
                    </div>
                    <div>
                      <kbd className="rounded bg-[#5c361a] px-1 text-amber-100">
                        {glyphs.cancel}
                      </kbd>{' '}
                      {locale === 'en' ? 'Back / Close' : '返回 / 关闭'}
                    </div>
                    <div>
                      <kbd className="rounded bg-[#5c361a] px-1 text-amber-100">
                        {glyphs.secondary} / {glyphs.rt}
                      </kbd>{' '}
                      {locale === 'en' ? 'Attack / Recipes' : '攻击 / 菜谱'}
                    </div>
                    <div>
                      <kbd className="rounded bg-[#5c361a] px-1 text-amber-100">
                        {glyphs.tertiary}
                      </kbd>{' '}
                      {locale === 'en' ? 'Skills / Auto-Atk' : '技能树 / 自动攻击'}
                    </div>
                    <div>
                      <kbd className="rounded bg-[#5c361a] px-1 text-amber-100">
                        {glyphs.lb}/{glyphs.rb}
                      </kbd>{' '}
                      {locale === 'en' ? 'Weapon / Tabs' : '切兵器 / 切页签'}
                    </div>
                    <div>
                      <kbd className="rounded bg-[#5c361a] px-1 text-amber-100">{glyphs.start}</kbd>{' '}
                      {locale === 'en' ? 'Pause / Settings' : '暂停 / 设置'}
                    </div>
                    <div>
                      <kbd className="rounded bg-[#5c361a] px-1 text-amber-100">
                        {glyphs.select}
                      </kbd>{' '}
                      {locale === 'en' ? 'Quests' : '任务板'}
                    </div>
                  </div>
                </>
              );
            })()}
          </section>

          {/* Save Export / Import */}
          <section className="ck-parchment-card space-y-2.5 rounded-2xl p-3.5">
            <div>
              <div className="inline-flex items-center gap-1.5 font-black text-[#2b1507]">
                <SaveDiskIcon className="h-4 w-4 shrink-0" />
                <span>{t(locale, 'settings_save')}</span>
              </div>
              <div className="mt-0.5 text-[11px] font-medium text-[#6b4226]">
                {t(locale, 'settings_backup_hint')}
              </div>
              {snapshot.saveStatus.readOnlyFutureVersion && (
                <div
                  data-testid="settings-future-readonly-hint"
                  className="mt-1.5 inline-flex items-center gap-1 rounded-lg border border-[#b91c1c]/40 bg-[#fee2e2] px-2.5 py-1 text-[11px] font-bold text-[#991b1b]"
                >
                  <PadlockIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>{t(locale, 'settings_future_readonly_hint')}</span>
                </div>
              )}
            </div>
            <textarea
              data-testid="settings-save-textarea"
              value={saveCode}
              onChange={(e) => {
                setSaveCode(e.target.value);
                if (confirmImport) setConfirmImport(false);
              }}
              placeholder={t(locale, 'settings_import_placeholder')}
              rows={2}
              className="w-full rounded-xl border-2 border-[#a87c4f] bg-[#fffdf5] p-2 font-mono text-[11px] text-[#2b1507]"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="settings-export-btn"
                onClick={handleExport}
                className="ck-gold-btn rounded-xl px-3 py-1.5 font-bold"
              >
                {t(locale, 'settings_export')}
              </button>
              <button
                type="button"
                data-testid="settings-import-btn"
                disabled={snapshot.saveStatus.readOnlyFutureVersion}
                onClick={handleImport}
                className={`rounded-xl px-3 py-1.5 font-bold disabled:cursor-not-allowed disabled:opacity-50 ${
                  confirmImport ? 'ck-gold-btn' : 'ck-wood-btn'
                }`}
              >
                {confirmImport
                  ? t(locale, 'settings_import_confirm')
                  : t(locale, 'settings_import')}
              </button>
              <button
                type="button"
                disabled={snapshot.saveStatus.readOnlyFutureVersion}
                onClick={() => {
                  if (!confirmClear) {
                    setConfirmClear(true);
                    setConfirmImport(false);
                    return;
                  }
                  setConfirmClear(false);
                  onClearSave();
                  onClose();
                }}
                className="ck-crimson-btn ml-auto rounded-xl px-3 py-1.5 font-bold disabled:cursor-not-allowed disabled:opacity-50"
              >
                {confirmClear
                  ? t(locale, 'settings_clear_confirm')
                  : t(locale, 'settings_clear_save')}
              </button>
            </div>
            {saveFeedback && (
              <div
                data-testid="settings-save-feedback"
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                  saveFeedback.ok ? 'bg-[#dcfce7] text-[#14532d]' : 'bg-[#fee2e2] text-[#991b1b]'
                }`}
              >
                {saveFeedback.text}
              </div>
            )}
          </section>

          {/* Version & Auto-Update */}
          {currentBuildId && (
            <section className="ck-parchment-card flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3.5">
              <div>
                <div className="inline-flex items-center gap-1.5 font-black text-[#2b1507]">
                  <RefreshSyncIcon className="h-4 w-4 shrink-0" />
                  <span>{t(locale, 'settings_version_title')}</span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center font-mono text-[11px] font-bold text-[#6b4226]">
                  <span>Build: {currentBuildId}</span>
                  {updateStatus === 'up_to_date' && (
                    <span className="ml-2 text-emerald-700">
                      · ✓ {t(locale, 'settings_up_to_date')}
                    </span>
                  )}
                  {updateAvailable && (
                    <span className="ml-2 inline-flex items-center gap-0.5 text-amber-700">
                      <span>·</span>
                      <SynergyStarIcon className="h-3 w-3 shrink-0" />
                      <span>{t(locale, 'settings_update_ready')}</span>
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {updateAvailable && onApplyUpdate ? (
                  <button
                    type="button"
                    data-testid="settings-apply-update-btn"
                    onClick={onApplyUpdate}
                    className="ck-gold-btn inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-black"
                  >
                    <SynergyStarIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>{t(locale, 'update_banner_btn')}</span>
                  </button>
                ) : (
                  onCheckUpdate && (
                    <button
                      type="button"
                      data-testid="settings-check-update-btn"
                      disabled={updateStatus === 'checking'}
                      onClick={onCheckUpdate}
                      className="ck-wood-btn rounded-xl px-3 py-1.5 text-xs font-bold disabled:opacity-60"
                    >
                      {updateStatus === 'checking'
                        ? t(locale, 'settings_checking')
                        : t(locale, 'settings_check_update')}
                    </button>
                  )
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
});
