import { type CSSProperties, memo, type ReactNode, useEffect, useRef, useState } from 'react';
import { HP_PER_CHEF_HAT, HP_PER_HALF_CHEF_HAT } from '@/config/constants';
import {
  BIOMES_BY_ID,
  BLESSING_SYNERGIES_BY_ID,
  BLESSINGS_BY_ID,
  type BlessingRarity,
  CORE_SPRITES,
  DAILY_FEATURED_WEAPON_MASTERY_MULT,
  formatBlessingDesc,
  formatBlessingTitle,
  formatNumber,
  formatSynergyDesc,
  getBlessingSpriteUrl,
  getCurrencySpriteUrl,
  getIngredientSpriteUrl,
  getSignatureSpriteUrl,
  getWeaponDef,
  INGREDIENTS_BY_ID,
  type Locale,
  pickLocaleText,
  type SignatureSkillId,
  type TranslationKey,
  t,
} from '@/data';
import {
  type GameEngine,
  type GameSceneState,
  type HotGameSnapshot,
  type ReadonlyGameSnapshot,
  ROOM_KIND_META,
} from '@/game/core';
import { useEngineHotShallowSlice, useEngineShallowSlice } from '@/ui/useEngineStore';
import {
  BossHornIcon,
  CasualLeafIcon,
  CrossedBladesIcon,
  CrownEliteIcon,
  HandShieldIcon,
  HearthFlameIcon,
  LightningBoltIcon,
  RoomClearedCheckIcon,
  RoomCurioIcon,
  RoomHubIcon,
  RoomLairIcon,
  RoomPortalIcon,
  RoomSanctuaryIcon,
  RoomTreasureIcon,
  SynergyEmblemIcon,
  SynergyStarIcon,
  stripLeadingEmojiPrefix,
  TempoHourglassIcon,
  TrophyCupIcon,
} from '../components/HandDrawnIcons';
import { TouchInspectPopover } from '../components/TouchInspectPopover';
import { InventoryBar } from '../InventoryBar';
import { BossHealthBar } from './BossHealthBar';
import { BossIntroBanner } from './BossIntroBanner';
import { HudAutoBladeIcon, HudPauseIcon, HudReturnKitchenIcon, HudScrollIcon } from './HudIcons';

const SIGNATURE_LABEL_KEYS: Record<SignatureSkillId, TranslationKey> = {
  chain_lightning: 'dungeon_sig_chain_lightning',
  rolling_pin: 'dungeon_sig_rolling_pin',
  schnitzel_hammer: 'dungeon_sig_schnitzel_hammer',
  spinning_spatulas: 'dungeon_sig_spinning_spatulas',
};

const CHEF_HAT_PATH = 'M5 17 C1 15 2 7 9 7 C11 2 17 2 19 7 C26 7 27 15 23 17 L21 21 L7 21 Z';

export type ChefHatSlotCap = 'full' | 'half';
export type ChefHatSlotState = 'lit' | 'half' | 'losing' | 'empty';
export type ChefHatLostRegion = 'full' | 'left' | 'right';

export interface ChefHatSlotView {
  readonly index: number;
  readonly cap: ChefHatSlotCap;
  readonly slotCap: number;
  readonly slotHp: number;
  readonly state: ChefHatSlotState;
  readonly lostRegion: ChefHatLostRegion | null;
  readonly isDangerPulse: boolean;
}

export interface ChefHatHudModel {
  readonly totalSlots: number;
  readonly maxHalfHats: number;
  readonly litHalfHats: number;
  readonly litHatsAttr: string;
  readonly isLowHp: boolean;
  readonly slots: readonly ChefHatSlotView[];
}

/** Computes which hat slots lost HP on a hit and which half (left/right/full) broke off. */
export function computeLostHatRegions(
  prevHp: number,
  currHp: number,
  maxHp: number,
): Record<number, ChefHatLostRegion> {
  const regions: Record<number, ChefHatLostRegion> = {};
  if (currHp >= prevHp) return regions;

  const safeMaxHp = Math.max(HP_PER_HALF_CHEF_HAT, maxHp);
  const totalSlots = Math.max(1, Math.min(8, Math.ceil(safeMaxHp / HP_PER_CHEF_HAT)));

  for (let i = 0; i < totalSlots; i += 1) {
    const slotCap = Math.min(HP_PER_CHEF_HAT, safeMaxHp - i * HP_PER_CHEF_HAT);
    const prevSlotHp = Math.max(0, Math.min(slotCap, prevHp - i * HP_PER_CHEF_HAT));
    const currSlotHp = Math.max(0, Math.min(slotCap, currHp - i * HP_PER_CHEF_HAT));
    if (currSlotHp < prevSlotHp) {
      if (prevSlotHp >= HP_PER_CHEF_HAT && currSlotHp === 0) {
        regions[i] = 'full';
      } else if (prevSlotHp >= HP_PER_CHEF_HAT && currSlotHp > 0) {
        regions[i] = 'right';
      } else {
        regions[i] = 'left';
      }
    }
  }
  return regions;
}

/** Builds the discrete 20/10 HP Chef-Hat slot view model and DOM attributes. */
export function computeChefHatHudModel(
  hp: number,
  maxHp: number,
  lostRegions: Readonly<Record<number, ChefHatLostRegion>> = {},
): ChefHatHudModel {
  const safeMaxHp = Math.max(HP_PER_HALF_CHEF_HAT, maxHp);
  const safeHp = Math.max(0, Math.min(safeMaxHp, hp));
  const totalSlots = Math.max(1, Math.min(8, Math.ceil(safeMaxHp / HP_PER_CHEF_HAT)));
  const maxHalfHats = Math.max(1, Math.ceil(safeMaxHp / HP_PER_HALF_CHEF_HAT));
  const litHalfHats = Math.max(0, Math.min(maxHalfHats, Math.ceil(safeHp / HP_PER_HALF_CHEF_HAT)));
  const isLowHp = safeHp > 0 && safeHp <= HP_PER_CHEF_HAT;

  const slots: ChefHatSlotView[] = [];
  for (let i = 0; i < totalSlots; i += 1) {
    const slotCap = Math.min(HP_PER_CHEF_HAT, safeMaxHp - i * HP_PER_CHEF_HAT);
    const cap: ChefHatSlotCap = slotCap === HP_PER_CHEF_HAT ? 'full' : 'half';
    const slotHp = Math.max(0, Math.min(slotCap, safeHp - i * HP_PER_CHEF_HAT));
    const rawLostRegion = lostRegions[i] ?? null;
    const lostRegion = slotHp >= HP_PER_CHEF_HAT ? null : rawLostRegion;

    let state: ChefHatSlotState;
    if (slotHp >= HP_PER_CHEF_HAT) {
      state = 'lit';
    } else if (slotHp > 0) {
      state = 'half';
    } else if (lostRegion !== null) {
      state = 'losing';
    } else {
      state = 'empty';
    }

    slots.push({
      index: i,
      cap,
      slotCap,
      slotHp,
      state,
      lostRegion,
      isDangerPulse: isLowHp && i === 0 && slotHp > 0,
    });
  }

  return {
    totalSlots,
    maxHalfHats,
    litHalfHats,
    litHatsAttr: String(litHalfHats / 2),
    isLowHp,
    slots,
  };
}

export interface DungeonHUDProps {
  readonly engine: GameEngine;
  readonly debugOpen: boolean;
  readonly isTouchDevice: boolean;
  readonly isCompactLandscape: boolean;
  readonly utilityControls: ReactNode;
  readonly onGoToScene: (scene: GameSceneState) => void;
  readonly onOpenQuests: () => void;
  readonly onPauseDungeon: () => void;
  readonly onSetAutoAttack: (enabled: boolean) => void;
}

const selectDungeonLocale = (s: ReadonlyGameSnapshot) => ({
  locale: s.locale,
});

const selectDamageVignette = (s: ReadonlyGameSnapshot) => ({
  hp: s.player.hp,
  maxHp: s.player.maxHp,
  damageVignetteRatio: s.settings.hitFlashEnabled ? s.player.damageVignetteRatio : 0,
});

const selectHpAndHurt = (hot: HotGameSnapshot) => ({
  hp: hot.player.hp,
  maxHp: hot.player.maxHp,
  hurtSeq: hot.player.hurtSeq,
});

const selectTimerBar = (hot: HotGameSnapshot) => {
  const sec = hot.run.timeRemainingSec;
  const dur = hot.run.durationSec;
  const ratio = dur > 0 ? Math.max(0, Math.min(1, sec / dur)) : 0;
  return {
    timeText: sec.toFixed(1),
    widthPct: Math.round(ratio * 100),
    lowTime: sec <= 5,
    midTime: sec <= 10,
  };
};

const selectTopActions = (s: ReadonlyGameSnapshot) => ({
  locale: s.locale,
  difficulty: s.run.difficulty,
  bossDefeated: s.run.bossDefeated,
  bigChestOpened: s.run.bigChestOpened,
  bigChestSpawned: s.run.bigChestSpawned,
  hasActiveBoss: s.run.activeBoss !== null,
  remainingEnemies: s.run.remainingEnemies,
  layerPortalOpen: s.run.layerPortalOpen,
  layerKills: s.run.layerKills,
  layerKillTarget: s.run.layerKillTarget,
  layerIndex: s.run.layerIndex,
  autoAttack: s.autoAttack,
  claimableQuestCount: s.claimableQuestCount,
});

const selectStatusStrip = (s: ReadonlyGameSnapshot) => ({
  biomeId: s.run.biomeId,
  layerIndex: s.run.layerIndex,
  gold: s.currencies.gold,
  greenGems: s.currencies.greenGems,
  redGems: s.currencies.redGems,
  showSpicePill: s.cooking.seasoningUnlocked || s.cooking.seasoningBags > 0,
  seasoningBags: s.cooking.seasoningBags,
  featuredWeaponBonusActive: s.run.featuredWeaponBonusActive,
  equippedWeaponId: s.equippedWeaponId,
  layerDamageMult: s.run.layerDamageMult,
  shieldCharges: s.run.shieldCharges,
  adrenalineText: s.run.adrenalineRemainingSec > 0 ? s.run.adrenalineRemainingSec.toFixed(1) : null,
  feverText: s.run.feverRemainingSec > 0 ? s.run.feverRemainingSec.toFixed(1) : null,
  comboCount: s.run.comboCount,
  activeBlessings: s.run.activeBlessings,
  activeSynergyIds: s.run.activeSynergyIds,
  collectedIngredients: s.run.collectedIngredients,
});

const selectMinimapRail = (hot: HotGameSnapshot) => ({
  roomMap: hot.run.roomMap,
  layerIndex: hot.run.layerIndex,
});

const selectLayerBanner = (s: ReadonlyGameSnapshot) => ({
  layerBanner: s.layerBanner,
  hasActiveBoss: s.run.activeBoss !== null,
  hasSynergyToast: s.synergyToast !== null,
  hasTrophyToast: s.trophyToast !== null,
});

const selectSignatureBar = (s: ReadonlyGameSnapshot) => ({
  scene: s.scene,
  runActive: s.run.active,
  biomeId: s.run.biomeId,
  layerIndex: s.run.layerIndex,
  runResetCount: s.diagnostics.runResetCount,
  unlockedSignatureSkills: s.unlockedSignatureSkills,
  signatureCooldowns: s.run.signatureCooldowns,
});

const DungeonDamageVignette = memo(function DungeonDamageVignette({
  engine,
}: {
  readonly engine: GameEngine;
}) {
  const { hp, maxHp, damageVignetteRatio } = useEngineShallowSlice(
    engine,
    selectDamageVignette,
    'any',
  );
  const safeMaxHp = Math.max(HP_PER_HALF_CHEF_HAT, maxHp);
  const safeHp = Math.max(0, Math.min(safeMaxHp, hp));
  const isLowHp = safeHp > 0 && safeHp <= HP_PER_CHEF_HAT;
  const damageVignetteAlpha =
    damageVignetteRatio > 0.005 ? Math.min(0.42, damageVignetteRatio ** 1.25 * 0.42) : 0;

  return (
    <div
      data-testid="dungeon-damage-vignette"
      data-hit-flash={damageVignetteAlpha > 0 ? 'true' : 'false'}
      data-low-hp={isLowHp ? 'true' : 'false'}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-10"
    >
      {/* Screen-edge Low-HP Danger Vignette (smoothly fades out on heal or leaving dungeon) */}
      <div
        data-testid="hud-low-hp-vignette"
        className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ease-out ${
          isLowHp ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div
          className={`ck-low-hp-vignette h-full w-full ${
            isLowHp ? 'ck-low-hp-vignette-pulse' : ''
          }`}
        />
      </div>

      {/* Screen-edge Transient Damage Vignette (~0.35s red inner glow, transparent center) */}
      {damageVignetteAlpha > 0 && (
        <div
          data-testid="hud-damage-vignette"
          className="ck-damage-vignette pointer-events-none absolute inset-0"
          style={{ '--ck-dmg-alpha': damageVignetteAlpha.toFixed(3) } as CSSProperties}
        />
      )}
    </div>
  );
});

const DungeonTimerBar = memo(function DungeonTimerBar({
  engine,
  isCompactLandscape,
}: {
  readonly engine: GameEngine;
  readonly isCompactLandscape: boolean;
}) {
  const { timeText, widthPct, lowTime, midTime } = useEngineHotShallowSlice(engine, selectTimerBar);

  return (
    <div
      data-testid="hud-timer"
      className={`flex items-center ${isCompactLandscape ? 'gap-1' : 'gap-1.5'}`}
    >
      <span
        className={`flex items-center justify-center rounded-full border-2 border-[#2b1b12] bg-[#f3e4c3] ${
          isCompactLandscape ? 'h-5 w-5' : 'h-7 w-7'
        } ${lowTime ? 'animate-pulse ring-2 ring-rose-500/80' : ''}`}
      >
        <TempoHourglassIcon className={isCompactLandscape ? 'h-3.5 w-3.5' : 'h-4.5 w-4.5'} />
      </span>
      <div
        className={`overflow-hidden rounded-full border-2 border-[#3b2314] bg-[#2a1a14] shadow-inner ${
          isCompactLandscape ? 'h-3 w-24' : 'h-4 w-44'
        }`}
      >
        <div
          className={`h-full transition-[width] ${
            lowTime
              ? 'bg-gradient-to-r from-rose-600 to-rose-400'
              : midTime
                ? 'bg-gradient-to-r from-amber-500 to-yellow-300'
                : 'bg-gradient-to-r from-[#d4a520] to-[#facc15]'
          }`}
          style={{ width: `${widthPct}%` }}
        />
      </div>
      <span
        className={`font-mono font-black tabular-nums drop-shadow ${
          isCompactLandscape ? 'w-10 text-[11px]' : 'w-13 text-sm'
        } ${lowTime ? 'text-rose-400' : 'text-amber-100'}`}
      >
        {timeText}s
      </span>
    </div>
  );
});

const DungeonPortraitAndHats = memo(function DungeonPortraitAndHats({
  engine,
  locale,
  isCompactLandscape,
  timerSlot,
}: {
  readonly engine: GameEngine;
  readonly locale: Locale;
  readonly isCompactLandscape: boolean;
  readonly timerSlot: ReactNode;
}) {
  const { hp, maxHp, hurtSeq } = useEngineHotShallowSlice(engine, selectHpAndHurt);

  const [hurtActive, setHurtActive] = useState(false);
  const [hurtAnimSeq, setHurtAnimSeq] = useState(0);
  const [lostHatRegions, setLostHatRegions] = useState<Readonly<Record<number, ChefHatLostRegion>>>(
    {},
  );
  const prevHurtRef = useRef({ hurtSeq, hp });
  const hurtTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const prev = prevHurtRef.current;
    prevHurtRef.current = { hurtSeq, hp };

    if (hurtSeq === 0) {
      if (hurtTimerRef.current !== null) {
        clearTimeout(hurtTimerRef.current);
        hurtTimerRef.current = null;
      }
      setHurtActive(false);
      setLostHatRegions({});
      return;
    }

    if (hurtSeq > prev.hurtSeq) {
      const newlyLost = computeLostHatRegions(prev.hp, hp, maxHp);
      setHurtActive(true);
      setHurtAnimSeq(hurtSeq);
      setLostHatRegions(newlyLost);
      if (hurtTimerRef.current !== null) {
        clearTimeout(hurtTimerRef.current);
      }
      hurtTimerRef.current = setTimeout(() => {
        hurtTimerRef.current = null;
        setHurtActive(false);
        setLostHatRegions({});
      }, 290);
    }
  }, [hurtSeq, hp, maxHp]);

  useEffect(
    () => () => {
      if (hurtTimerRef.current !== null) {
        clearTimeout(hurtTimerRef.current);
      }
    },
    [],
  );

  const hatHud = computeChefHatHudModel(hp, maxHp, lostHatRegions);
  const hpLabel = t(locale, 'dungeon_hp_aria', { hp, maxHp });

  return (
    <div
      className={`pointer-events-auto flex shrink-0 items-center ${isCompactLandscape ? 'gap-1.5' : 'gap-3'}`}
    >
      <div
        data-testid="hud-player-portrait"
        data-hurt={hurtActive ? 'true' : 'false'}
        className={`ck-currency-plaque flex shrink-0 items-center justify-center rounded-xl transition-[border-color,box-shadow] duration-150 ${
          isCompactLandscape ? 'h-9 w-9 p-1' : 'h-14 w-14 p-1.5'
        } ${hurtActive ? 'ck-hud-hurt-shake ck-portrait-hurt-glow' : ''}`}
      >
        <img
          src={CORE_SPRITES.chefKnight}
          alt="Chef Knight"
          draggable={false}
          className="h-full w-full object-contain"
        />
      </div>

      <div className={isCompactLandscape ? 'flex flex-col gap-0.5' : 'flex flex-col gap-1.5'}>
        {/* White Chef-Hat Health Pips (20 HP per full hat, 10 HP per half hat) */}
        <div
          data-testid="hud-hp"
          data-lit-hats={hatHud.litHatsAttr}
          data-lit-half-hats={String(hatHud.litHalfHats)}
          data-max-half-hats={String(hatHud.maxHalfHats)}
          data-low-hp={hatHud.isLowHp ? 'true' : 'false'}
          role="img"
          aria-label={hpLabel}
          title={hpLabel}
          className={`flex items-center ${isCompactLandscape ? 'gap-0.5' : 'gap-1.5'} ${
            hurtActive ? 'ck-hud-hurt-shake' : ''
          }`}
        >
          {hatHud.slots.map((slot) => {
            const isHalfCap = slot.cap === 'half';
            const isFullLit = !isHalfCap && slot.state === 'lit';
            const hasLitOverlay = slot.state === 'half';
            const loseClipClass =
              slot.lostRegion === 'right'
                ? 'ck-hat-clip-right'
                : slot.lostRegion === 'left'
                  ? 'ck-hat-clip-left'
                  : '';
            return (
              <span
                key={slot.index}
                data-testid={`hud-hp-hat-${slot.index}`}
                data-state={slot.state}
                data-cap={slot.cap}
                className={`relative inline-flex shrink-0 ${
                  isCompactLandscape ? 'h-3.5 w-4' : 'h-5.5 w-6.5'
                }`}
              >
                <svg
                  viewBox="0 0 28 24"
                  className={`h-full w-full transition-opacity ${
                    isFullLit ? 'opacity-100' : 'opacity-25'
                  } ${isHalfCap ? 'ck-hat-clip-left' : ''} ${
                    isFullLit && slot.isDangerPulse ? 'ck-hat-danger-pulse' : ''
                  }`}
                  aria-hidden="true"
                >
                  <path
                    d={CHEF_HAT_PATH}
                    fill={isFullLit ? (slot.isDangerPulse ? '#ffe4e6' : '#f7f4ec') : '#3a3438'}
                    stroke={isFullLit && slot.isDangerPulse ? '#be123c' : '#1b1416'}
                    strokeWidth="2.4"
                  />
                </svg>
                {hasLitOverlay && (
                  <svg
                    viewBox="0 0 28 24"
                    className={`ck-hat-clip-left pointer-events-none absolute inset-0 h-full w-full opacity-100 transition-opacity ${
                      slot.isDangerPulse ? 'ck-hat-danger-pulse' : ''
                    }`}
                    aria-hidden="true"
                  >
                    <path
                      d={CHEF_HAT_PATH}
                      fill={slot.isDangerPulse ? '#ffe4e6' : '#f7f4ec'}
                      stroke={slot.isDangerPulse ? '#be123c' : '#1b1416'}
                      strokeWidth="2.4"
                    />
                  </svg>
                )}
                {slot.lostRegion !== null && (
                  <svg
                    key={`lost-${hurtAnimSeq}-${slot.index}`}
                    viewBox="0 0 28 24"
                    className={`ck-hat-lose-flash pointer-events-none absolute inset-0 h-full w-full ${loseClipClass}`}
                    aria-hidden="true"
                  >
                    <path d={CHEF_HAT_PATH} fill="#ff3b5c" stroke="#fff1f2" strokeWidth="2.4" />
                  </svg>
                )}
              </span>
            );
          })}
        </div>

        {/* Official Brass Kitchen Stopwatch Countdown Bar */}
        {timerSlot}
      </div>
    </div>
  );
});

const DungeonTopActions = memo(function DungeonTopActions({
  engine,
  isCompactLandscape,
  utilityControls,
  onGoToScene,
  onOpenQuests,
  onPauseDungeon,
  onSetAutoAttack,
}: {
  readonly engine: GameEngine;
  readonly isCompactLandscape: boolean;
  readonly utilityControls: ReactNode;
  readonly onGoToScene: (scene: GameSceneState) => void;
  readonly onOpenQuests: () => void;
  readonly onPauseDungeon: () => void;
  readonly onSetAutoAttack: (enabled: boolean) => void;
}) {
  const {
    locale,
    difficulty,
    bossDefeated,
    bigChestOpened,
    bigChestSpawned,
    hasActiveBoss,
    remainingEnemies,
    layerPortalOpen,
    layerKills,
    layerKillTarget,
    layerIndex,
    autoAttack,
    claimableQuestCount,
  } = useEngineShallowSlice(engine, selectTopActions, 'any');

  return (
    <div className="pointer-events-auto flex min-w-0 flex-col items-end">
      <div
        data-testid="dungeon-top-actions"
        className={`flex max-w-full flex-nowrap items-center justify-end ${
          isCompactLandscape ? 'gap-1' : 'gap-1.5 overflow-x-auto'
        }`}
      >
        {difficulty === 'relaxed' && (
          <span
            data-testid="hud-difficulty-badge"
            title={t(locale, 'difficulty_relaxed_tooltip')}
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border-2 border-[#2b1b12] bg-emerald-700/90 font-black text-emerald-50 shadow-sm ${
              isCompactLandscape ? 'h-8 px-2 text-[11px]' : 'h-9.5 px-3 text-[13px]'
            }`}
          >
            <CasualLeafIcon
              className={isCompactLandscape ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0'}
            />
            <span>{stripLeadingEmojiPrefix(t(locale, 'difficulty_relaxed_badge'))}</span>
          </span>
        )}
        <div
          data-testid="hud-kills"
          className={`flex shrink-0 items-center whitespace-nowrap rounded-xl border-2 border-[#2b1b12] bg-[#1e1513]/90 ${
            isCompactLandscape ? 'h-8 gap-1.5 px-2' : 'h-9.5 gap-2.5 px-3'
          }`}
        >
          {bossDefeated ? (
            <span
              className={`inline-flex items-center gap-1 font-mono font-black text-emerald-300 ${
                isCompactLandscape ? 'text-[11px]' : 'text-[13px]'
              }`}
            >
              <TrophyCupIcon
                className={isCompactLandscape ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0'}
              />
              <span>{t(locale, 'dungeon_victory_settling')}</span>
            </span>
          ) : bigChestOpened ? (
            <span
              className={`inline-flex items-center gap-1 font-mono font-black text-emerald-300 ${
                isCompactLandscape ? 'text-[11px]' : 'text-[13px]'
              }`}
            >
              {remainingEnemies > 0 ? (
                <>
                  <CrownEliteIcon
                    className={isCompactLandscape ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0'}
                  />
                  <span>
                    {isCompactLandscape
                      ? t(locale, 'dungeon_enemies_left', { count: remainingEnemies })
                      : t(locale, 'dungeon_chest_broken_enemies_left', { count: remainingEnemies })}
                  </span>
                </>
              ) : (
                <>
                  <TrophyCupIcon
                    className={isCompactLandscape ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0'}
                  />
                  <span>{t(locale, 'dungeon_victory_settling')}</span>
                </>
              )}
            </span>
          ) : bigChestSpawned ? (
            <span
              className={`inline-flex items-center gap-1 font-mono font-black text-amber-300 ${
                isCompactLandscape ? 'text-[11px]' : 'text-[13px]'
              }`}
            >
              <img
                src={CORE_SPRITES.chestBig}
                alt=""
                draggable={false}
                className={
                  isCompactLandscape
                    ? 'h-3.5 w-3.5 shrink-0 object-contain'
                    : 'h-4.5 w-4.5 shrink-0 object-contain'
                }
              />
              <span>
                {isCompactLandscape
                  ? t(locale, 'dungeon_big_chest_short')
                  : t(locale, 'dungeon_big_chest_full')}
              </span>
            </span>
          ) : hasActiveBoss ? (
            <span
              className={`inline-flex items-center gap-1 font-mono font-black text-rose-300 ${
                isCompactLandscape ? 'text-[11px]' : 'text-[13px]'
              }`}
            >
              <BossHornIcon
                className={isCompactLandscape ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0'}
              />
              <span>
                {isCompactLandscape
                  ? t(locale, 'dungeon_boss_short')
                  : t(locale, 'dungeon_boss_full')}
              </span>
            </span>
          ) : layerPortalOpen ? (
            <span
              className={`inline-flex items-center gap-1 font-mono font-black text-sky-300 ${
                isCompactLandscape ? 'text-[11px]' : 'text-[13px]'
              }`}
            >
              <img
                src={CORE_SPRITES.portalDescent}
                alt=""
                draggable={false}
                className={
                  isCompactLandscape
                    ? 'h-3.5 w-3.5 shrink-0 object-contain'
                    : 'h-4.5 w-4.5 shrink-0 object-contain'
                }
              />
              <span>
                {isCompactLandscape
                  ? t(locale, 'dungeon_portal_short')
                  : t(locale, 'hud_portal_open')}
              </span>
            </span>
          ) : (
            <>
              <div
                className={`overflow-hidden rounded-full border-2 border-[#3b2314] bg-[#2a1a14] ${
                  isCompactLandscape ? 'h-2.5 w-12' : 'h-3.5 w-32'
                }`}
              >
                <div
                  className="h-full bg-gradient-to-r from-[#588a32] to-[#84cc16] transition-[width]"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((layerKills / Math.max(1, layerKillTarget)) * 100),
                    )}%`,
                  }}
                />
              </div>
              <span
                className={`font-mono font-black text-lime-200 tabular-nums ${
                  isCompactLandscape ? 'text-[11px]' : 'text-[13px]'
                }`}
              >
                {layerKills}/{layerKillTarget}
              </span>
            </>
          )}
          <span
            className={`font-serif font-black text-amber-200 ${
              isCompactLandscape ? 'text-xs' : 'text-sm'
            }`}
          >
            {layerIndex}F
          </span>
        </div>

        <button
          type="button"
          onClick={() => onSetAutoAttack(!autoAttack)}
          className={`flex shrink-0 items-center whitespace-nowrap rounded-xl font-black ${
            isCompactLandscape ? 'h-8 gap-1 px-2 text-xs' : 'h-9.5 gap-1.5 px-3 text-[13px]'
          } ${autoAttack ? 'ck-gold-btn' : 'ck-wood-btn opacity-80'}`}
          title={t(locale, 'dungeon_auto_attack_title')}
          aria-pressed={autoAttack}
        >
          <HudAutoBladeIcon
            className={isCompactLandscape ? 'h-4 w-4 shrink-0' : 'h-5 w-5 shrink-0'}
          />
          <span>
            {isCompactLandscape
              ? t(locale, 'dungeon_auto_short')
              : t(locale, 'dungeon_auto_state', {
                  state: t(locale, autoAttack ? 'dungeon_on' : 'dungeon_off'),
                })}
          </span>
        </button>

        <button
          type="button"
          data-testid="hud-quests-btn"
          onClick={onOpenQuests}
          className={`relative flex shrink-0 items-center justify-center whitespace-nowrap rounded-xl font-bold ${
            isCompactLandscape
              ? claimableQuestCount > 0
                ? 'h-8 gap-1 px-2 text-xs'
                : 'h-8 w-8 p-0 text-xs'
              : claimableQuestCount > 0
                ? 'h-9.5 gap-1.5 px-2.5 text-[13px]'
                : 'h-9.5 w-9.5 p-0 text-[13px]'
          } ${claimableQuestCount > 0 ? 'ck-crimson-btn' : 'ck-wood-btn'}`}
          title={t(locale, 'hud_quests')}
          aria-label={t(locale, 'hud_quests')}
        >
          <HudScrollIcon
            className={isCompactLandscape ? 'h-[17px] w-[17px] shrink-0' : 'h-5 w-5 shrink-0'}
          />
          {claimableQuestCount > 0 && (
            <span
              data-testid="hud-quests-badge"
              className={`inline-flex items-center justify-center rounded-full border border-[#4c0519] bg-amber-300 px-1 font-mono font-black text-[#4c0519] tabular-nums ${
                isCompactLandscape ? 'h-4 min-w-4 text-[10px]' : 'h-5 min-w-5 text-xs'
              }`}
            >
              {claimableQuestCount}
            </span>
          )}
        </button>

        <button
          type="button"
          data-testid="hud-pause-btn"
          onClick={onPauseDungeon}
          className={`ck-wood-btn flex shrink-0 items-center justify-center rounded-xl font-bold ${
            isCompactLandscape ? 'h-8 w-8 p-0' : 'h-9.5 w-9.5 p-0'
          }`}
          title={t(locale, 'hud_pause')}
          aria-label={t(locale, 'hud_pause')}
        >
          <HudPauseIcon
            className={isCompactLandscape ? 'h-[17px] w-[17px] shrink-0' : 'h-5 w-5 shrink-0'}
          />
        </button>

        {utilityControls}

        <button
          type="button"
          data-testid="hud-return-kitchen-btn"
          onClick={() => onGoToScene('kitchen')}
          aria-label={t(locale, 'result_return_kitchen')}
          title={t(locale, 'result_return_kitchen')}
          className={`ck-wood-btn flex shrink-0 items-center whitespace-nowrap rounded-xl font-black ${
            isCompactLandscape ? 'h-8 gap-1 px-2 text-xs' : 'h-9.5 gap-1.5 px-3 text-[13px]'
          }`}
        >
          <HudReturnKitchenIcon
            className={isCompactLandscape ? 'h-4 w-4 shrink-0' : 'h-5 w-5 shrink-0'}
          />
          <span>
            {isCompactLandscape
              ? t(locale, 'dungeon_kitchen_short')
              : t(locale, 'dungeon_kitchen_medium')}
          </span>
        </button>
      </div>
    </div>
  );
});

const DungeonStatusStrip = memo(function DungeonStatusStrip({
  engine,
  locale,
  isTouchDevice,
  isCompactLandscape,
}: {
  readonly engine: GameEngine;
  readonly locale: Locale;
  readonly isTouchDevice: boolean;
  readonly isCompactLandscape: boolean;
}) {
  const {
    biomeId,
    layerIndex,
    gold,
    greenGems,
    redGems,
    showSpicePill,
    seasoningBags,
    featuredWeaponBonusActive,
    equippedWeaponId,
    layerDamageMult,
    shieldCharges,
    adrenalineText,
    feverText,
    comboCount,
    activeBlessings,
    activeSynergyIds,
    collectedIngredients,
  } = useEngineShallowSlice(engine, selectStatusStrip, 'any');

  const activeBiome = BIOMES_BY_ID.get(biomeId);
  const runIngredients = Object.entries(collectedIngredients).filter(([, qty]) => qty > 0);
  const featuredPct = Math.round((DAILY_FEATURED_WEAPON_MASTERY_MULT - 1) * 100);
  const equippedWeapon = getWeaponDef(equippedWeaponId);

  const totalBlessingAndSynergyCount = activeBlessings.length + activeSynergyIds.length;
  const collapseCompactBlessings = isCompactLandscape && totalBlessingAndSynergyCount > 1;
  const rarityPillClass: Record<BlessingRarity, string> = {
    common: 'border-stone-400/70 bg-stone-600/35 text-stone-100',
    uncommon: 'border-blue-400/80 bg-blue-600/35 text-blue-100',
    rare: 'border-purple-400/80 bg-purple-600/35 text-purple-100',
    epic: 'border-orange-400/90 bg-orange-600/40 text-orange-100',
  };

  return (
    <aside
      data-testid="dungeon-status-strip"
      data-single-row={isCompactLandscape ? 'true' : 'false'}
      className={`pointer-events-none fixed left-[max(0.5rem,env(safe-area-inset-left))] z-20 flex items-center rounded-xl border border-[#3b2314]/85 bg-[#161113]/65 font-mono font-bold text-amber-100 backdrop-blur-[2px] ${
        isCompactLandscape
          ? 'top-[max(3.15rem,calc(env(safe-area-inset-top)+2.9rem))] max-w-[calc(100vw-7.25rem)] flex-nowrap gap-x-1.5 overflow-hidden px-2 py-0.5 text-[10.5px] whitespace-nowrap'
          : 'top-[max(4.75rem,calc(env(safe-area-inset-top)+4.45rem))] max-w-[calc(100vw-8.5rem)] flex-wrap gap-x-3 gap-y-1.5 px-3.5 py-1.5 text-[13px]'
      }`}
    >
      <span className="shrink-0 font-black text-amber-300/95">
        {activeBiome ? pickLocaleText(locale, activeBiome.nameZh, activeBiome.name) : ''}{' '}
        {layerIndex}/4
      </span>

      <span
        className={`w-px shrink-0 bg-amber-200/20 ${isCompactLandscape ? 'h-3' : 'h-4'}`}
        aria-hidden="true"
      />

      <span data-testid="hud-gold" className="flex shrink-0 items-center gap-1 text-amber-200">
        <img
          src={getCurrencySpriteUrl('gold')}
          alt="Gold"
          draggable={false}
          className={
            isCompactLandscape ? 'h-3.5 w-3.5 object-contain' : 'h-4.5 w-4.5 object-contain'
          }
        />
        {formatNumber(gold)}
      </span>
      <span
        data-testid="hud-green-gems"
        className="flex shrink-0 items-center gap-1 text-emerald-300"
      >
        <img
          src={getCurrencySpriteUrl('greenGems')}
          alt="Green Gems"
          draggable={false}
          className={
            isCompactLandscape ? 'h-3.5 w-3.5 object-contain' : 'h-4.5 w-4.5 object-contain'
          }
        />
        {formatNumber(greenGems)}
      </span>
      <span data-testid="hud-red-gems" className="flex shrink-0 items-center gap-1 text-rose-300">
        <img
          src={getCurrencySpriteUrl('redGems')}
          alt="Red Gems"
          draggable={false}
          className={
            isCompactLandscape ? 'h-3.5 w-3.5 object-contain' : 'h-4.5 w-4.5 object-contain'
          }
        />
        {formatNumber(redGems)}
      </span>
      {showSpicePill && (
        <span
          data-testid="hud-spice-bags"
          className="flex shrink-0 items-center gap-1 text-purple-300"
        >
          <img
            src={CORE_SPRITES.spiceBag}
            alt="Spice Bags"
            draggable={false}
            className={
              isCompactLandscape ? 'h-3.5 w-3.5 object-contain' : 'h-4.5 w-4.5 object-contain'
            }
          />
          {seasoningBags}
        </span>
      )}

      {featuredWeaponBonusActive && (
        <span
          data-testid="hud-featured-weapon-badge"
          title={t(locale, 'dungeon_featured_weapon_title', {
            weapon: pickLocaleText(locale, equippedWeapon.nameZh, equippedWeapon.name),
            pct: featuredPct,
          })}
          className={`inline-flex shrink-0 items-center gap-1 rounded border border-orange-400/80 bg-orange-500/25 font-black text-orange-200 ${
            isCompactLandscape ? 'px-1.5 py-px text-[10px]' : 'px-2 py-0.5 text-xs'
          }`}
        >
          <HearthFlameIcon
            className={isCompactLandscape ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
          />
          <span>
            {isCompactLandscape
              ? t(locale, 'dungeon_featured_weapon_short', { pct: featuredPct })
              : t(locale, 'dungeon_featured_weapon_full', { pct: featuredPct })}
          </span>
        </span>
      )}
      {layerDamageMult > 1.01 && (
        <span
          data-testid="hud-layer-dmg-badge"
          className={`inline-flex shrink-0 items-center gap-1 rounded border border-amber-500/60 bg-amber-500/22 font-black text-amber-200 ${
            isCompactLandscape ? 'px-1.5 py-px text-[10px]' : 'px-2 py-0.5 text-xs'
          }`}
        >
          <CrossedBladesIcon
            className={isCompactLandscape ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
          />
          <span>+{Math.round((layerDamageMult - 1) * 100)}%</span>
        </span>
      )}
      {shieldCharges > 0 && (
        <span
          data-testid="hud-shield-badge"
          className={`inline-flex shrink-0 items-center gap-0.5 rounded border border-sky-400/70 bg-sky-500/25 font-black text-sky-200 ${
            isCompactLandscape ? 'px-1.5 py-px text-[10px]' : 'px-2 py-0.5 text-xs'
          }`}
        >
          <HandShieldIcon
            className={isCompactLandscape ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
          />
          <span>×{shieldCharges}</span>
        </span>
      )}
      {adrenalineText !== null && (
        <span
          data-testid="hud-adrenaline-badge"
          className={`inline-flex shrink-0 animate-pulse items-center gap-0.5 rounded border border-yellow-400/80 bg-yellow-500/28 font-black text-yellow-200 ${
            isCompactLandscape ? 'px-1.5 py-px text-[10px]' : 'px-2 py-0.5 text-xs'
          }`}
        >
          <LightningBoltIcon
            className={isCompactLandscape ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
          />
          <span>{adrenalineText}s</span>
        </span>
      )}
      {feverText !== null ? (
        <span
          data-testid="hud-fever-badge"
          title={t(locale, 'dungeon_fever_active_title')}
          className={`inline-flex shrink-0 animate-pulse items-center gap-1 rounded border border-orange-400/90 bg-gradient-to-r from-orange-600/65 to-amber-500/50 font-black text-amber-100 shadow-sm ${
            isCompactLandscape ? 'px-1.5 py-px text-[10px]' : 'px-2 py-0.5 text-xs'
          }`}
        >
          <HearthFlameIcon
            className={isCompactLandscape ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
          />
          <span>
            {isCompactLandscape
              ? t(locale, 'dungeon_fever_short', { sec: feverText })
              : t(locale, 'dungeon_fever_full', { sec: feverText })}
          </span>
        </span>
      ) : comboCount >= 3 ? (
        <span
          data-testid="hud-combo-badge"
          title={t(locale, 'dungeon_combo_title')}
          className={`inline-flex shrink-0 items-center gap-1 rounded border border-orange-500/70 bg-orange-600/30 font-black tabular-nums text-orange-200 ${
            isCompactLandscape ? 'px-1.5 py-px text-[10px]' : 'px-2 py-0.5 text-xs'
          }`}
        >
          <HearthFlameIcon
            className={isCompactLandscape ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
          />
          <span>
            {isCompactLandscape
              ? t(locale, 'dungeon_combo_short', { count: comboCount })
              : t(locale, 'dungeon_combo_full', { count: comboCount })}
          </span>
        </span>
      ) : null}
      {totalBlessingAndSynergyCount > 0 && (
        <span
          data-testid="hud-active-blessings"
          data-collapsed={collapseCompactBlessings ? 'true' : 'false'}
          data-blessing-count={String(activeBlessings.length)}
          data-synergy-count={String(activeSynergyIds.length)}
          className={`flex shrink-0 items-center ${isCompactLandscape ? 'gap-1' : 'gap-1.5'}`}
        >
          {collapseCompactBlessings ? (
            <TouchInspectPopover
              triggerTestId="hud-blessings-compact-capsule"
              popoverTestId="hud-blessings-compact-popover"
              ariaLabel={t(locale, 'dungeon_blessings_inspect_aria')}
              popoverClassName="max-h-[240px] overflow-y-auto"
              content={
                <div className="space-y-1.5">
                  <div className="border-b border-amber-400/30 pb-1 text-[11px] font-black text-amber-200">
                    {t(locale, 'dungeon_blessings_popover_title')}
                  </div>
                  {activeSynergyIds.map((synId) => {
                    const syn = BLESSING_SYNERGIES_BY_ID.get(synId);
                    if (!syn) return null;
                    const synCopy = formatSynergyDesc(syn, locale, biomeId);
                    const synName = pickLocaleText(locale, syn.nameZh, syn.name);
                    return (
                      <div
                        key={syn.id}
                        data-testid="hud-active-synergy"
                        className="rounded-lg border border-amber-300/70 bg-gradient-to-r from-amber-800/75 to-orange-700/75 px-2 py-1"
                      >
                        <div className="flex items-center gap-1 font-black text-amber-100">
                          <SynergyStarIcon className="h-3 w-3 shrink-0" />
                          <SynergyEmblemIcon synergyId={syn.id} className="h-3 w-3 shrink-0" />
                          <span>{synName}</span>
                        </div>
                        <p className="mt-0.5 text-[10px] leading-snug text-amber-50/95">
                          {synCopy.desc}
                        </p>
                      </div>
                    );
                  })}
                  {activeBlessings.map((entry) => {
                    const bDef = BLESSINGS_BY_ID.get(entry.id);
                    if (!bDef) return null;
                    const bTitle = formatBlessingTitle(bDef, entry.rarity, locale);
                    const bDesc = formatBlessingDesc(bDef, entry.rarity, locale, biomeId);
                    return (
                      <div
                        key={entry.id}
                        className={`rounded-lg border px-2 py-1 ${rarityPillClass[entry.rarity]}`}
                      >
                        <div className="flex items-center gap-1.5 font-black">
                          <img
                            src={getBlessingSpriteUrl(entry.id)}
                            alt=""
                            draggable={false}
                            className="h-3.5 w-3.5 shrink-0 object-contain"
                          />
                          <span>{bTitle}</span>
                        </div>
                        <p className="mt-0.5 text-[10px] leading-snug opacity-95">{bDesc}</p>
                      </div>
                    );
                  })}
                </div>
              }
              className={`pointer-events-auto inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border font-mono text-[10px] font-black shadow-xs focus-visible:ring-2 focus-visible:ring-amber-300 ${
                activeSynergyIds.length > 0
                  ? 'border-amber-300 bg-gradient-to-r from-amber-700/90 to-orange-600/90 px-1.5 py-px text-amber-50'
                  : 'border-purple-400/80 bg-purple-700/45 px-1.5 py-px text-amber-100'
              }`}
            >
              {activeBlessings[0] ? (
                <img
                  src={getBlessingSpriteUrl(activeBlessings[0].id)}
                  alt=""
                  draggable={false}
                  className="h-3 w-3 shrink-0 object-contain"
                />
              ) : (
                <SynergyStarIcon className="h-3 w-3 shrink-0" />
              )}
              <span>
                {activeSynergyIds.length > 0
                  ? t(locale, 'dungeon_blessings_synergies_summary_label', {
                      blessings: activeBlessings.length,
                      synergies: activeSynergyIds.length,
                    })
                  : t(locale, 'dungeon_blessings_summary_label', {
                      count: activeBlessings.length,
                    })}
              </span>
            </TouchInspectPopover>
          ) : (
            <>
              {activeBlessings.map((entry) => {
                const bDef = BLESSINGS_BY_ID.get(entry.id);
                if (!bDef) return null;
                const bTitle = formatBlessingTitle(bDef, entry.rarity, locale);
                const bDesc = formatBlessingDesc(bDef, entry.rarity, locale, biomeId);
                return (
                  <TouchInspectPopover
                    key={entry.id}
                    triggerTestId={`hud-blessing-${entry.id}`}
                    popoverTestId={`hud-blessing-popover-${entry.id}`}
                    ariaLabel={`${bTitle}${locale === 'en' ? ': ' : '：'}${bDesc}`}
                    content={
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5 font-black text-amber-200">
                          <img
                            src={getBlessingSpriteUrl(entry.id)}
                            alt=""
                            draggable={false}
                            className="h-4 w-4 shrink-0 object-contain"
                          />
                          <span>{bTitle}</span>
                        </div>
                        <p className="text-[10.5px] leading-snug text-amber-100/95">{bDesc}</p>
                      </div>
                    }
                    className={`pointer-events-auto inline-flex cursor-pointer items-center rounded border font-black focus-visible:ring-2 focus-visible:ring-amber-300 ${
                      isCompactLandscape
                        ? 'gap-0.5 px-1 py-px text-[10px]'
                        : 'gap-1 px-2 py-0.5 text-xs'
                    } ${rarityPillClass[entry.rarity]}`}
                  >
                    <img
                      src={getBlessingSpriteUrl(entry.id)}
                      alt={pickLocaleText(locale, bDef.nameZh, bDef.name)}
                      draggable={false}
                      className={
                        isCompactLandscape
                          ? 'h-3.5 w-3.5 shrink-0 object-contain'
                          : 'h-4.5 w-4.5 shrink-0 object-contain'
                      }
                    />
                    {!isCompactLandscape && <span>{bTitle}</span>}
                  </TouchInspectPopover>
                );
              })}
              {activeSynergyIds.map((synId) => {
                const syn = BLESSING_SYNERGIES_BY_ID.get(synId);
                if (!syn) return null;
                const synCopy = formatSynergyDesc(syn, locale, biomeId);
                const synName = pickLocaleText(locale, syn.nameZh, syn.name);
                return (
                  <TouchInspectPopover
                    key={syn.id}
                    triggerTestId="hud-active-synergy"
                    popoverTestId={`hud-synergy-popover-${syn.id}`}
                    ariaLabel={t(locale, 'dungeon_synergy_title', {
                      name: synName,
                      desc: synCopy.desc,
                    })}
                    content={
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1 font-black text-amber-200">
                          <SynergyStarIcon className="h-3.5 w-3.5 shrink-0" />
                          <SynergyEmblemIcon synergyId={syn.id} className="h-3.5 w-3.5 shrink-0" />
                          <span>{synName}</span>
                        </div>
                        <p className="text-[10.5px] leading-snug text-amber-100/95">
                          {synCopy.desc}
                        </p>
                      </div>
                    }
                    className={`pointer-events-auto inline-flex cursor-pointer items-center rounded border border-amber-300 bg-gradient-to-r from-amber-700/90 to-orange-600/90 font-black text-amber-50 shadow-sm focus-visible:ring-2 focus-visible:ring-amber-200 ${
                      isCompactLandscape
                        ? 'gap-0.5 px-1.5 py-px text-[10px]'
                        : 'gap-1 px-2 py-0.5 text-xs'
                    }`}
                  >
                    <SynergyStarIcon
                      className={isCompactLandscape ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
                    />
                    <SynergyEmblemIcon
                      synergyId={syn.id}
                      className={isCompactLandscape ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
                    />
                    {!isCompactLandscape && <span>{synName}</span>}
                  </TouchInspectPopover>
                );
              })}
            </>
          )}
        </span>
      )}

      {!isCompactLandscape && !isTouchDevice && runIngredients.length > 0 && (
        <>
          <span className="h-4 w-px bg-amber-200/20" aria-hidden="true" />
          <span className="flex shrink-0 items-center gap-2.5">
            {runIngredients.map(([ingId, qty]) => {
              const def = INGREDIENTS_BY_ID.get(ingId);
              return (
                <span key={ingId} className="flex items-center gap-1 text-amber-50">
                  <img
                    src={getIngredientSpriteUrl(ingId)}
                    alt={def ? pickLocaleText(locale, def.nameZh, def.name) : ingId}
                    draggable={false}
                    className="h-4.5 w-4.5 object-contain"
                  />
                  <span>{qty}</span>
                </span>
              );
            })}
          </span>
        </>
      )}
    </aside>
  );
});

const DungeonMinimapRail = memo(function DungeonMinimapRail({
  engine,
  locale,
  debugOpen,
  isTouchDevice,
  isCompactLandscape,
}: {
  readonly engine: GameEngine;
  readonly locale: Locale;
  readonly debugOpen: boolean;
  readonly isTouchDevice: boolean;
  readonly isCompactLandscape: boolean;
}) {
  const { roomMap, layerIndex } = useEngineHotShallowSlice(engine, selectMinimapRail);
  const showMinimap = roomMap.rooms.length > 1;
  const showInlineDungeonBag = isTouchDevice || isCompactLandscape;

  if (!showMinimap && !showInlineDungeonBag) {
    return null;
  }

  return (
    <div
      className={`pointer-events-none fixed z-25 flex flex-col items-end gap-1.5 ${
        isCompactLandscape
          ? 'top-[max(3.15rem,calc(env(safe-area-inset-top)+2.9rem))]'
          : 'top-[max(4.75rem,calc(env(safe-area-inset-top)+4.45rem))]'
      } ${debugOpen ? 'right-[22rem]' : 'right-[max(0.5rem,env(safe-area-inset-right))]'}`}
    >
      {showMinimap &&
        (() => {
          const rooms = roomMap.rooms;
          const isSingleRow = rooms.every((r) => r.gy === 0);
          const cellSize = isCompactLandscape ? 'h-4 w-4' : 'h-6 w-6';
          const iconSize = isCompactLandscape ? 'h-3 w-3' : 'h-4 w-4';
          const renderRoomCell = (gx: -1 | 0 | 1, gy: -1 | 0 | 1, extraClass: string = '') => {
            const room = rooms.find((r) => r.gx === gx && r.gy === gy);
            if (!room) {
              return (
                <div
                  key={`${gx}_${gy}`}
                  className={`${cellSize} rounded border border-amber-900/25 bg-[#1a100b]/35 ${extraClass}`}
                  aria-hidden="true"
                />
              );
            }
            const icon = room.hasPortalOrBoss ? (
              layerIndex === 4 ? (
                <CrownEliteIcon className={iconSize} />
              ) : (
                <RoomPortalIcon className={iconSize} />
              )
            ) : room.sealed ? (
              <RoomClearedCheckIcon className={iconSize} />
            ) : room.kind === 'hub' ? (
              <RoomHubIcon className={iconSize} />
            ) : room.kind === 'treasure' ? (
              <RoomTreasureIcon className={iconSize} />
            ) : room.kind === 'curio' ? (
              <RoomCurioIcon className={iconSize} />
            ) : room.kind === 'sanctuary' ? (
              <RoomSanctuaryIcon className={iconSize} />
            ) : (
              <RoomLairIcon className={iconSize} />
            );
            const roomKindLabel =
              room.kind === 'hub'
                ? t(locale, 'dungeon_room_hub')
                : room.kind === 'treasure'
                  ? t(locale, 'dungeon_room_treasure')
                  : room.kind === 'curio'
                    ? t(locale, 'dungeon_room_event')
                    : room.kind === 'sanctuary'
                      ? t(locale, 'dungeon_room_rest')
                      : t(locale, 'dungeon_room_combat');
            return (
              <div
                key={room.id}
                data-testid={`minimap-room-${room.id}`}
                data-room-kind={room.kind}
                data-current={room.current ? 'true' : 'false'}
                data-visited={room.visited ? 'true' : 'false'}
                data-sealed={room.sealed ? 'true' : 'false'}
                role="img"
                aria-label={roomKindLabel}
                title={roomKindLabel}
                className={`flex items-center justify-center rounded border font-black leading-none ${cellSize} ${extraClass} ${
                  room.current
                    ? 'border-amber-300 bg-amber-400/95 text-[#2b1507] shadow-[0_0_6px_rgba(251,191,36,0.9)]'
                    : room.hasPortalOrBoss
                      ? 'animate-pulse border-sky-300 bg-sky-500/45 text-sky-100'
                      : room.sealed
                        ? 'border-emerald-600/70 bg-emerald-950/80 text-emerald-300'
                        : room.visited
                          ? 'border-amber-600/80 bg-[#5c3d24]/90 text-amber-100'
                          : 'border-amber-700/70 bg-[#2d1d14]/90 text-amber-200/85'
                }`}
              >
                {icon}
              </div>
            );
          };

          const hasWestCenter = rooms.some((r) => r.gx === -1 && r.gy === 0);
          const hasEastCenter = rooms.some((r) => r.gx === 1 && r.gy === 0);

          return (
            <aside
              data-testid="hud-dungeon-minimap"
              className={`pointer-events-none flex flex-col items-center rounded-xl border-2 border-[#5c361a] bg-[#211510]/85 shadow-lg backdrop-blur-[2px] ${
                isCompactLandscape ? 'gap-0.5 px-1.5 py-0.5' : 'gap-1 px-2.5 py-1.5'
              }`}
            >
              {isSingleRow ? (
                <div className={`flex items-center ${isCompactLandscape ? 'gap-px' : 'gap-0.5'}`}>
                  {renderRoomCell(-1, 0)}
                  <span
                    className={`h-0.5 rounded-full ${isCompactLandscape ? 'w-1' : 'w-1.5'} ${hasWestCenter ? 'bg-amber-400/75' : 'bg-transparent'}`}
                    aria-hidden="true"
                  />
                  {renderRoomCell(0, 0)}
                  <span
                    className={`h-0.5 rounded-full ${isCompactLandscape ? 'w-1' : 'w-1.5'} ${hasEastCenter ? 'bg-amber-400/75' : 'bg-transparent'}`}
                    aria-hidden="true"
                  />
                  {renderRoomCell(1, 0)}
                </div>
              ) : (
                <div
                  className={`grid grid-cols-3 grid-rows-2 items-center justify-items-center ${
                    isCompactLandscape ? 'gap-0.5' : 'gap-1'
                  }`}
                >
                  {hasWestCenter ? (
                    renderRoomCell(-1, 0, 'col-start-1 row-start-1 row-span-2 self-center')
                  ) : (
                    <>
                      {renderRoomCell(-1, -1, 'col-start-1 row-start-1')}
                      {renderRoomCell(-1, 1, 'col-start-1 row-start-2')}
                    </>
                  )}
                  {renderRoomCell(0, 0, 'col-start-2 row-start-1 row-span-2 self-center')}
                  {hasEastCenter ? (
                    renderRoomCell(1, 0, 'col-start-3 row-start-1 row-span-2 self-center')
                  ) : (
                    <>
                      {renderRoomCell(1, -1, 'col-start-3 row-start-1')}
                      {renderRoomCell(1, 1, 'col-start-3 row-start-2')}
                    </>
                  )}
                </div>
              )}
              <div
                data-testid="hud-current-room-label"
                className={`truncate font-black leading-tight tracking-tight text-amber-200 ${
                  isCompactLandscape ? 'max-w-[82px] text-[10px]' : 'max-w-[104px] text-xs'
                }`}
              >
                {pickLocaleText(
                  locale,
                  ROOM_KIND_META[roomMap.currentRoomKind].nameZh,
                  ROOM_KIND_META[roomMap.currentRoomKind].name,
                )}
              </div>
            </aside>
          );
        })()}

      {showInlineDungeonBag && (
        <InventoryBar
          engine={engine}
          isTouchDevice={isTouchDevice}
          isCompactLandscape={isCompactLandscape}
          inlineDungeonPill
        />
      )}
    </div>
  );
});

const DungeonLayerBanner = memo(function DungeonLayerBanner({
  engine,
  isCompactLandscape,
}: {
  readonly engine: GameEngine;
  readonly isCompactLandscape: boolean;
}) {
  const { layerBanner, hasActiveBoss, hasSynergyToast, hasTrophyToast } = useEngineShallowSlice(
    engine,
    selectLayerBanner,
    'any',
  );
  if (!layerBanner || hasActiveBoss || hasSynergyToast || hasTrophyToast) {
    return null;
  }
  return (
    <div
      className={`pointer-events-none fixed right-0 left-0 z-30 flex justify-center ${
        isCompactLandscape
          ? 'top-[max(5.7rem,calc(env(safe-area-inset-top)+5.4rem))]'
          : 'top-[8.25rem]'
      }`}
    >
      <div
        data-testid="layer-banner"
        className={`ck-parchment inline-flex items-center gap-1.5 rounded-full font-black tracking-wide text-[#5c2d0e] ${
          isCompactLandscape ? 'px-4 py-1 text-xs' : 'px-5 py-1.5 text-sm'
        }`}
      >
        <CrossedBladesIcon
          className={isCompactLandscape ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0'}
        />
        <span>{layerBanner.text}</span>
      </div>
    </div>
  );
});

const DungeonSignatureBar = memo(function DungeonSignatureBar({
  engine,
  locale,
  isTouchDevice,
  isCompactLandscape,
}: {
  readonly engine: GameEngine;
  readonly locale: Locale;
  readonly isTouchDevice: boolean;
  readonly isCompactLandscape: boolean;
}) {
  const {
    scene,
    runActive,
    biomeId,
    layerIndex,
    runResetCount,
    unlockedSignatureSkills,
    signatureCooldowns,
  } = useEngineShallowSlice(engine, selectSignatureBar, 'any');

  // Signature skill ready pulse: fires only within the same dungeon run when an unlocked skill
  // finishes cooling down (cooldown > 0 -> <= 0), never on scene transition or initial mount.
  const [sigReadyPulseSeq, setSigReadyPulseSeq] = useState<
    Readonly<Partial<Record<SignatureSkillId, number>>>
  >({});
  const sigPulseCounterRef = useRef(0);
  const sigPulseTimersRef = useRef<
    Partial<Record<SignatureSkillId, ReturnType<typeof setTimeout>>>
  >({});
  const prevSigStateRef = useRef({
    scene,
    active: runActive,
    biomeId,
    layerIndex,
    runResetCount,
    cooldowns: { ...signatureCooldowns },
  });

  useEffect(() => {
    const prev = prevSigStateRef.current;
    const isRunReset =
      !prev.active ||
      !runActive ||
      prev.scene !== scene ||
      prev.biomeId !== biomeId ||
      layerIndex < prev.layerIndex ||
      runResetCount !== prev.runResetCount;

    prevSigStateRef.current = {
      scene,
      active: runActive,
      biomeId,
      layerIndex,
      runResetCount,
      cooldowns: { ...signatureCooldowns },
    };

    if (isRunReset) {
      for (const timer of Object.values(sigPulseTimersRef.current)) {
        if (timer !== undefined) clearTimeout(timer);
      }
      sigPulseTimersRef.current = {};
      setSigReadyPulseSeq({});
      return;
    }

    const newlyReady: SignatureSkillId[] = [];
    for (const sid of unlockedSignatureSkills) {
      const prevCd = prev.cooldowns[sid] ?? 0;
      const currCd = signatureCooldowns[sid] ?? 0;
      if (prevCd > 0.01 && currCd <= 0.01) {
        newlyReady.push(sid);
      }
    }

    if (newlyReady.length === 0) return;

    setSigReadyPulseSeq((curr) => {
      const next: Partial<Record<SignatureSkillId, number>> = { ...curr };
      for (const sid of newlyReady) {
        sigPulseCounterRef.current += 1;
        next[sid] = sigPulseCounterRef.current;
      }
      return next;
    });

    for (const sid of newlyReady) {
      const existing = sigPulseTimersRef.current[sid];
      if (existing !== undefined) {
        clearTimeout(existing);
      }
      sigPulseTimersRef.current[sid] = setTimeout(() => {
        delete sigPulseTimersRef.current[sid];
        setSigReadyPulseSeq((curr) => {
          if (curr[sid] === undefined) return curr;
          const next = { ...curr };
          delete next[sid];
          return next;
        });
      }, 480);
    }
  }, [
    scene,
    runActive,
    biomeId,
    layerIndex,
    runResetCount,
    signatureCooldowns,
    unlockedSignatureSkills,
  ]);

  useEffect(
    () => () => {
      for (const timer of Object.values(sigPulseTimersRef.current)) {
        if (timer !== undefined) clearTimeout(timer);
      }
      sigPulseTimersRef.current = {};
    },
    [],
  );

  if (unlockedSignatureSkills.length === 0) {
    return null;
  }

  return (
    <div
      data-testid="hud-signatures"
      className={`pointer-events-none fixed right-0 left-0 z-30 flex justify-center ${
        isCompactLandscape
          ? 'bottom-[max(0.45rem,env(safe-area-inset-bottom))]'
          : isTouchDevice
            ? 'bottom-[max(0.6rem,env(safe-area-inset-bottom))]'
            : 'bottom-11'
      }`}
    >
      <div
        className={`flex items-center rounded-xl ${
          isCompactLandscape
            ? 'gap-1.5 border-2 border-[#2b1b12] bg-[#1e1513]/78 px-2 py-1 backdrop-blur-xs'
            : 'ck-wood-pill gap-2 px-3 py-1.5 text-[13px]'
        }`}
      >
        {unlockedSignatureSkills.map((sid) => {
          const cdRatio = signatureCooldowns[sid] ?? 0;
          const readyPct = Math.round((1 - cdRatio) * 100);
          const isReady = cdRatio <= 0.01;
          const pulseSeq = sigReadyPulseSeq[sid];
          const isPulsing = pulseSeq !== undefined;
          const compactSlot = isCompactLandscape;
          const sigLabel = t(locale, SIGNATURE_LABEL_KEYS[sid]);
          return (
            <span
              key={sid}
              data-testid={`hud-signature-${sid}`}
              data-ready={isReady ? 'true' : 'false'}
              data-ready-pulse={isPulsing ? 'true' : 'false'}
              title={sigLabel}
              className={`relative flex items-center justify-center rounded-lg border-2 bg-[#23140b] font-bold text-amber-100 transition-colors ${
                compactSlot ? 'h-7 w-7 p-0.5' : 'gap-1.5 px-2.5 py-1'
              } ${
                isReady
                  ? 'border-amber-300/85 shadow-[0_0_8px_rgba(251,191,36,0.3)]'
                  : 'border-[#3b2314]'
              } ${isPulsing ? 'ck-sig-ready-pulse' : ''}`}
            >
              {isPulsing && (
                <span
                  key={`halo-${pulseSeq}`}
                  className="ck-sig-ready-halo pointer-events-none absolute -inset-0.5 rounded-lg"
                  aria-hidden="true"
                />
              )}
              <span
                className="pointer-events-none absolute inset-0 overflow-hidden rounded-[6px]"
                aria-hidden="true"
              >
                {compactSlot ? (
                  <span
                    className={`absolute inset-x-0 bottom-0 transition-[height] ${
                      isReady
                        ? 'bg-gradient-to-t from-amber-500/45 to-amber-300/20'
                        : 'bg-amber-500/35'
                    }`}
                    style={{ height: `${readyPct}%` }}
                  />
                ) : (
                  <span
                    className="absolute inset-y-0 left-0 bg-amber-500/38 transition-[width]"
                    style={{ width: `${readyPct}%` }}
                  />
                )}
              </span>
              <img
                src={getSignatureSpriteUrl(sid)}
                alt={sigLabel}
                draggable={false}
                className="relative z-10 h-5 w-5 object-contain transition-opacity"
                style={{ opacity: isReady ? 1 : 0.65 }}
              />
              {!compactSlot && <span className="relative z-10">{sigLabel}</span>}
            </span>
          );
        })}
      </div>
    </div>
  );
});

/** Dungeon run HUD shell: composes independently subscribed slices so 20Hz timer ticks never re-render unrelated widgets. */
export const DungeonHUD = memo(function DungeonHUD({
  engine,
  debugOpen,
  isTouchDevice,
  isCompactLandscape,
  utilityControls,
  onGoToScene,
  onOpenQuests,
  onPauseDungeon,
  onSetAutoAttack,
}: DungeonHUDProps) {
  const { locale } = useEngineShallowSlice(engine, selectDungeonLocale, 'any');

  return (
    <>
      <DungeonDamageVignette engine={engine} />

      <header
        className={`ck-safe-top ck-safe-sides pointer-events-none fixed top-0 left-0 z-30 flex items-start justify-between gap-1.5 transition-[right] ${
          isCompactLandscape ? 'py-1.5' : 'gap-3 px-3.5 py-2.5'
        } ${debugOpen ? 'right-[21.5rem]' : 'right-0'}`}
      >
        <DungeonPortraitAndHats
          engine={engine}
          locale={locale}
          isCompactLandscape={isCompactLandscape}
          timerSlot={<DungeonTimerBar engine={engine} isCompactLandscape={isCompactLandscape} />}
        />

        <DungeonTopActions
          engine={engine}
          isCompactLandscape={isCompactLandscape}
          utilityControls={utilityControls}
          onGoToScene={onGoToScene}
          onOpenQuests={onOpenQuests}
          onPauseDungeon={onPauseDungeon}
          onSetAutoAttack={onSetAutoAttack}
        />
      </header>

      <DungeonStatusStrip
        engine={engine}
        locale={locale}
        isTouchDevice={isTouchDevice}
        isCompactLandscape={isCompactLandscape}
      />

      <DungeonMinimapRail
        engine={engine}
        locale={locale}
        debugOpen={debugOpen}
        isTouchDevice={isTouchDevice}
        isCompactLandscape={isCompactLandscape}
      />

      <BossHealthBar engine={engine} isCompactLandscape={isCompactLandscape} />
      <BossIntroBanner engine={engine} isCompactLandscape={isCompactLandscape} />
      <DungeonLayerBanner engine={engine} isCompactLandscape={isCompactLandscape} />
      <DungeonSignatureBar
        engine={engine}
        locale={locale}
        isTouchDevice={isTouchDevice}
        isCompactLandscape={isCompactLandscape}
      />
    </>
  );
});
