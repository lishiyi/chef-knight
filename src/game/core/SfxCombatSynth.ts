import type { BiomeId, TrapMechanic, WeaponId } from '@/data';
import type { SfxKind, SfxPlayParams, SfxSynthHost } from './SoundManager';

export type CombatSfxKind =
  | 'swing'
  | 'swing_heavy'
  | 'swing_light'
  | 'swing_thrust'
  | 'swing_wok'
  | 'swing_starlight'
  | 'hit'
  | 'crit'
  | 'kill'
  | 'kill_squish'
  | 'kill_crunch'
  | 'kill_splash'
  | 'kill_pop'
  | 'kill_elite'
  | 'threat_melee'
  | 'threat_ranged'
  | 'trap_trigger'
  | 'trap_fire'
  | 'trap_ice'
  | 'trap_slime'
  | 'trap_water'
  | 'trap_spike'
  | 'trap_arcane'
  | 'boss_defeat'
  | 'pickup'
  | 'chest'
  | 'hurt'
  | 'shield_block'
  | 'lightning'
  | 'rolling_pin'
  | 'hammer'
  | 'portal'
  | 'timer_tick'
  | 'footstep'
  | 'heartbeat';

export type HitKillSfxTier = 'normal_hit' | 'crit_hit' | 'normal_kill' | 'elite_kill';

export type TrapSfxMaterial = 'fire' | 'ice' | 'slime' | 'water' | 'spike' | 'arcane';

export interface WeaponSfxProfile {
  readonly weaponId: WeaponId;
  readonly swingSfxKind: CombatSfxKind;
  /** Base gain multiplier applied to every swing layer (Twin Whisks auto-attenuated for rapid combos). */
  readonly swingGainScale: number;
  readonly swingTone: {
    readonly type: OscillatorType;
    readonly startHz: number;
    readonly endHz: number;
    readonly durationSec: number;
    readonly gain: number;
    readonly lowpassHz: number;
    readonly reverbSend: number;
  };
  readonly swingNoise: {
    readonly filterType: BiquadFilterType;
    readonly startHz: number;
    readonly endHz: number;
    readonly durationSec: number;
    readonly gain: number;
    readonly q: number;
  };
  readonly swingTail?:
    | {
        readonly kind: 'tone';
        readonly type: OscillatorType;
        readonly startHz: number;
        readonly endHz: number;
        readonly delaySec: number;
        readonly durationSec: number;
        readonly gain: number;
        readonly lowpassHz: number;
        readonly reverbSend: number;
      }
    | {
        readonly kind: 'noise';
        readonly filterType: BiquadFilterType;
        readonly startHz: number;
        readonly endHz: number;
        readonly delaySec: number;
        readonly durationSec: number;
        readonly gain: number;
        readonly q: number;
      };
  readonly swingSecondHarmonic?: {
    readonly type: OscillatorType;
    readonly startHz: number;
    readonly endHz: number;
    readonly delaySec: number;
    readonly durationSec: number;
    readonly gain: number;
    readonly lowpassHz: number;
    readonly reverbSend: number;
  };
  /** Material tint layered onto Tier 1/2 impacts so each weapon's hits stay identifiable. */
  readonly hitColor: {
    readonly gainScale: number;
    readonly toneType: OscillatorType;
    readonly toneStartHz: number;
    readonly toneEndHz: number;
    readonly toneDurationSec: number;
    readonly toneGain: number;
    readonly toneLowpassHz: number;
    readonly noiseFilterType: BiquadFilterType;
    readonly noiseStartHz: number;
    readonly noiseEndHz: number;
    readonly noiseDurationSec: number;
    readonly noiseGain: number;
    readonly noiseQ: number;
    readonly reverbSend: number;
  };
}

/**
 * Distinct acoustic profiles for all 6 kitchen weapons (routed via `combatPlayer` sub-bus).
 * Exported as readonly configuration for zero magic numbers and direct unit-test verification.
 */
export const WEAPON_SFX_PROFILES: Readonly<Record<WeaponId, WeaponSfxProfile>> = {
  // 铁铸锅铲: 中低频拍击瞬态（180 → 95 Hz）+ <=1100 Hz 温暖铁片短共鸣，零白噪声
  iron_spatula: {
    weaponId: 'iron_spatula',
    swingSfxKind: 'swing',
    swingGainScale: 1.0,
    swingTone: {
      type: 'triangle',
      startHz: 180,
      endHz: 95,
      durationSec: 0.068,
      gain: 0.072,
      lowpassHz: 960,
      reverbSend: 0,
    },
    swingNoise: {
      filterType: 'lowpass',
      startHz: 600,
      endHz: 320,
      durationSec: 0.05,
      gain: 0,
      q: 1.0,
    },
    swingTail: {
      kind: 'tone',
      type: 'sine',
      startHz: 760,
      endHz: 610,
      delaySec: 0.012,
      durationSec: 0.055,
      gain: 0.03,
      lowpassHz: 1100,
      reverbSend: 0.08,
    },
    hitColor: {
      gainScale: 1.0,
      toneType: 'triangle',
      toneStartHz: 220,
      toneEndHz: 95,
      toneDurationSec: 0.06,
      toneGain: 0.085,
      toneLowpassHz: 940,
      noiseFilterType: 'lowpass',
      noiseStartHz: 920,
      noiseEndHz: 460,
      noiseDurationSec: 0.042,
      noiseGain: 0,
      noiseQ: 1.0,
      reverbSend: 0.05,
    },
  },
  // 秘银斩骨重刀: 厚重砧板低频闷响（140 → 58 Hz）+ 干净短促刀锋下滑（950 → 420 Hz 正弦，<45ms），无高频噪声边沿
  butcher_cleaver: {
    weaponId: 'butcher_cleaver',
    swingSfxKind: 'swing_heavy',
    swingGainScale: 1.0,
    swingTone: {
      type: 'triangle',
      startHz: 140,
      endHz: 58,
      durationSec: 0.115,
      gain: 0.095,
      lowpassHz: 540,
      reverbSend: 0,
    },
    swingNoise: {
      filterType: 'bandpass',
      startHz: 620,
      endHz: 210,
      durationSec: 0.11,
      gain: 0.075,
      q: 1.1,
    },
    swingTail: {
      kind: 'tone',
      type: 'sine',
      startHz: 950,
      endHz: 420,
      delaySec: 0.012,
      durationSec: 0.042,
      gain: 0.032,
      lowpassHz: 1150,
      reverbSend: 0.08,
    },
    hitColor: {
      gainScale: 1.05,
      toneType: 'triangle',
      toneStartHz: 145,
      toneEndHz: 52,
      toneDurationSec: 0.082,
      toneGain: 0.095,
      toneLowpassHz: 520,
      noiseFilterType: 'bandpass',
      noiseStartHz: 880,
      noiseEndHz: 320,
      noiseDurationSec: 0.052,
      noiseGain: 0.078,
      noiseQ: 0.9,
      reverbSend: 0.06,
    },
  },
  // 双持疾风打蛋器: 零白噪声，轻快弹性上扬拨弦音（420 → 780 Hz 正弦/三角），基础增益轻降 18% 防连击刺耳
  twin_whisks: {
    weaponId: 'twin_whisks',
    swingSfxKind: 'swing_light',
    swingGainScale: 0.82,
    swingTone: {
      type: 'sine',
      startHz: 420,
      endHz: 780,
      durationSec: 0.048,
      gain: 0.052,
      lowpassHz: 1450,
      reverbSend: 0.04,
    },
    swingNoise: {
      filterType: 'lowpass',
      startHz: 700,
      endHz: 420,
      durationSec: 0.04,
      gain: 0,
      q: 1.0,
    },
    swingTail: {
      kind: 'tone',
      type: 'triangle',
      startHz: 560,
      endHz: 840,
      delaySec: 0.008,
      durationSec: 0.036,
      gain: 0.024,
      lowpassHz: 1500,
      reverbSend: 0.05,
    },
    hitColor: {
      gainScale: 0.82,
      toneType: 'sine',
      toneStartHz: 360,
      toneEndHz: 210,
      toneDurationSec: 0.045,
      toneGain: 0.07,
      toneLowpassHz: 1350,
      noiseFilterType: 'lowpass',
      noiseStartHz: 850,
      noiseEndHz: 480,
      noiseDurationSec: 0.034,
      noiseGain: 0,
      noiseQ: 1.0,
      reverbSend: 0.04,
    },
  },
  // 炙焰铁串枪: 纯净穿刺下滑扫风 + 极柔和低通火焰呼响（<=850 Hz），彻底无滋啦噪点
  skewer_lance: {
    weaponId: 'skewer_lance',
    swingSfxKind: 'swing_thrust',
    swingGainScale: 1.0,
    swingTone: {
      type: 'triangle',
      startHz: 760,
      endHz: 320,
      durationSec: 0.058,
      gain: 0.058,
      lowpassHz: 1400,
      reverbSend: 0,
    },
    swingNoise: {
      filterType: 'lowpass',
      startHz: 850,
      endHz: 340,
      durationSec: 0.068,
      gain: 0.055,
      q: 1.0,
    },
    swingTail: {
      kind: 'noise',
      filterType: 'lowpass',
      startHz: 720,
      endHz: 280,
      delaySec: 0.02,
      durationSec: 0.045,
      gain: 0.042,
      q: 0.9,
    },
    hitColor: {
      gainScale: 1.0,
      toneType: 'triangle',
      toneStartHz: 310,
      toneEndHz: 145,
      toneDurationSec: 0.054,
      toneGain: 0.08,
      toneLowpassHz: 1350,
      noiseFilterType: 'lowpass',
      noiseStartHz: 820,
      noiseEndHz: 340,
      noiseDurationSec: 0.044,
      noiseGain: 0.058,
      noiseQ: 1.0,
      reverbSend: 0.06,
    },
  },
  // 铸铁旋风大炒锅: 低中频带通扫频旋风（240 → 720 Hz，Q <= 1.8）+ 190 / 285 Hz 纯正弦铸铁共鸣
  cast_iron_wok: {
    weaponId: 'cast_iron_wok',
    swingSfxKind: 'swing_wok',
    swingGainScale: 1.0,
    swingTone: {
      type: 'sine',
      startHz: 190,
      endHz: 145,
      durationSec: 0.125,
      gain: 0.08,
      lowpassHz: 680,
      reverbSend: 0.06,
    },
    swingNoise: {
      filterType: 'bandpass',
      startHz: 240,
      endHz: 720,
      durationSec: 0.135,
      gain: 0.082,
      q: 1.4,
    },
    swingTail: {
      kind: 'tone',
      type: 'sine',
      startHz: 285,
      endHz: 265,
      delaySec: 0.012,
      durationSec: 0.095,
      gain: 0.04,
      lowpassHz: 900,
      reverbSend: 0.16,
    },
    hitColor: {
      gainScale: 1.02,
      toneType: 'triangle',
      toneStartHz: 210,
      toneEndHz: 86,
      toneDurationSec: 0.075,
      toneGain: 0.088,
      toneLowpassHz: 780,
      noiseFilterType: 'bandpass',
      noiseStartHz: 760,
      noiseEndHz: 340,
      noiseDurationSec: 0.052,
      noiseGain: 0.072,
      noiseQ: 1.1,
      reverbSend: 0.12,
    },
  },
  // 星辉御膳天勺: 纯正弦三谐波风铃（660 / 990 / 1320 Hz，封顶 <=1500 Hz），零白噪声
  starlight_ladle: {
    weaponId: 'starlight_ladle',
    swingSfxKind: 'swing_starlight',
    swingGainScale: 1.0,
    swingTone: {
      type: 'sine',
      startHz: 660,
      endHz: 660,
      durationSec: 0.095,
      gain: 0.048,
      lowpassHz: 1500,
      reverbSend: 0.22,
    },
    swingNoise: {
      filterType: 'lowpass',
      startHz: 680,
      endHz: 420,
      durationSec: 0.06,
      gain: 0,
      q: 1.0,
    },
    swingTail: {
      kind: 'tone',
      type: 'sine',
      startHz: 990,
      endHz: 990,
      delaySec: 0.014,
      durationSec: 0.095,
      gain: 0.032,
      lowpassHz: 1500,
      reverbSend: 0.24,
    },
    swingSecondHarmonic: {
      type: 'sine',
      startHz: 1320,
      endHz: 1320,
      delaySec: 0.024,
      durationSec: 0.088,
      gain: 0.02,
      lowpassHz: 1500,
      reverbSend: 0.24,
    },
    hitColor: {
      gainScale: 0.96,
      toneType: 'sine',
      toneStartHz: 420,
      toneEndHz: 240,
      toneDurationSec: 0.064,
      toneGain: 0.074,
      toneLowpassHz: 1500,
      noiseFilterType: 'lowpass',
      noiseStartHz: 780,
      noiseEndHz: 420,
      noiseDurationSec: 0.042,
      noiseGain: 0,
      noiseQ: 1.0,
      reverbSend: 0.16,
    },
  },
};

export interface TrapSfxProfile {
  readonly material: TrapSfxMaterial;
  readonly sfxKind: CombatSfxKind;
  readonly noiseFilterType: BiquadFilterType;
  readonly noiseStartHz: number;
  readonly noiseEndHz: number;
  readonly noiseDurationSec: number;
  readonly noiseGain: number;
  readonly noiseQ: number;
  readonly toneType: OscillatorType;
  readonly toneStartHz: number;
  readonly toneEndHz: number;
  readonly toneDurationSec: number;
  readonly toneGain: number;
  readonly toneLowpassHz: number;
  readonly reverbSend: number;
  readonly overtone?: {
    readonly type: OscillatorType;
    readonly startHz: number;
    readonly endHz: number;
    readonly delaySec: number;
    readonly durationSec: number;
    readonly gain: number;
    readonly lowpassHz: number;
    readonly reverbSend: number;
  };
}

/**
 * Distinct acoustic material profiles for all 6 dungeon trap material groups across 8 biomes.
 */
export const TRAP_SFX_PROFILES: Readonly<Record<TrapSfxMaterial, TrapSfxProfile>> = {
  // 喷火 / 熔岩: 低通 <=750 Hz 低沉火浪 + 95 → 42 Hz 亚低频闷响
  fire: {
    material: 'fire',
    sfxKind: 'trap_fire',
    noiseFilterType: 'lowpass',
    noiseStartHz: 720,
    noiseEndHz: 220,
    noiseDurationSec: 0.16,
    noiseGain: 0.095,
    noiseQ: 1.0,
    toneType: 'sine',
    toneStartHz: 95,
    toneEndHz: 42,
    toneDurationSec: 0.16,
    toneGain: 0.095,
    toneLowpassHz: 320,
    reverbSend: 0.08,
    overtone: {
      type: 'triangle',
      startHz: 140,
      endHz: 320,
      delaySec: 0.015,
      durationSec: 0.09,
      gain: 0.042,
      lowpassHz: 680,
      reverbSend: 0.05,
    },
  },
  // 冰面 / 寒霜: 纯净冰晶双音风铃（1046→880 / 1318→988 Hz）+ 500-1100 Hz 短冰裂
  ice: {
    material: 'ice',
    sfxKind: 'trap_ice',
    noiseFilterType: 'bandpass',
    noiseStartHz: 1080,
    noiseEndHz: 520,
    noiseDurationSec: 0.065,
    noiseGain: 0.052,
    noiseQ: 1.6,
    toneType: 'sine',
    toneStartHz: 1046,
    toneEndHz: 880,
    toneDurationSec: 0.11,
    toneGain: 0.068,
    toneLowpassHz: 1500,
    reverbSend: 0.22,
    overtone: {
      type: 'sine',
      startHz: 1318,
      endHz: 988,
      delaySec: 0.014,
      durationSec: 0.095,
      gain: 0.046,
      lowpassHz: 1500,
      reverbSend: 0.2,
    },
  },
  // 黏液 / 毒爆 / 沸蜡: 420 → 950 Hz 窄带咕嘟声 + 520 → 210 Hz 液滴下滑正弦
  slime: {
    material: 'slime',
    sfxKind: 'trap_slime',
    noiseFilterType: 'bandpass',
    noiseStartHz: 420,
    noiseEndHz: 950,
    noiseDurationSec: 0.11,
    noiseGain: 0.068,
    noiseQ: 2.6,
    toneType: 'sine',
    toneStartHz: 520,
    toneEndHz: 210,
    toneDurationSec: 0.105,
    toneGain: 0.082,
    toneLowpassHz: 1200,
    reverbSend: 0.1,
    overtone: {
      type: 'sine',
      startHz: 340,
      endHz: 620,
      delaySec: 0.035,
      durationSec: 0.065,
      gain: 0.042,
      lowpassHz: 1300,
      reverbSend: 0.12,
    },
  },
  // 水浪 / 气泡: 水流低通 <=1100 Hz（680 → 360 Hz）+ 干净正弦气泡音
  water: {
    material: 'water',
    sfxKind: 'trap_water',
    noiseFilterType: 'lowpass',
    noiseStartHz: 680,
    noiseEndHz: 360,
    noiseDurationSec: 0.18,
    noiseGain: 0.082,
    noiseQ: 1.0,
    toneType: 'sine',
    toneStartHz: 280,
    toneEndHz: 560,
    toneDurationSec: 0.12,
    toneGain: 0.062,
    toneLowpassHz: 1100,
    reverbSend: 0.16,
    overtone: {
      type: 'sine',
      startHz: 420,
      endHz: 720,
      delaySec: 0.04,
      durationSec: 0.07,
      gain: 0.036,
      lowpassHz: 1200,
      reverbSend: 0.14,
    },
  },
  // 地刺 / 落岩 / 物理撞击: 沉重物理钝击 + 低中频石块碎裂（<=1200 Hz）
  spike: {
    material: 'spike',
    sfxKind: 'trap_spike',
    noiseFilterType: 'bandpass',
    noiseStartHz: 860,
    noiseEndHz: 340,
    noiseDurationSec: 0.1,
    noiseGain: 0.082,
    noiseQ: 1.2,
    toneType: 'triangle',
    toneStartHz: 188,
    toneEndHz: 56,
    toneDurationSec: 0.15,
    toneGain: 0.105,
    toneLowpassHz: 540,
    reverbSend: 0.08,
  },
  // 星辉 / 糖果能量: 低中频柔雾噗响 + <=1400 Hz 纯净音调谐波
  arcane: {
    material: 'arcane',
    sfxKind: 'trap_arcane',
    noiseFilterType: 'lowpass',
    noiseStartHz: 580,
    noiseEndHz: 320,
    noiseDurationSec: 0.11,
    noiseGain: 0.036,
    noiseQ: 1.0,
    toneType: 'sine',
    toneStartHz: 740,
    toneEndHz: 1120,
    toneDurationSec: 0.15,
    toneGain: 0.072,
    toneLowpassHz: 1400,
    reverbSend: 0.24,
    overtone: {
      type: 'sine',
      startHz: 1040,
      endHz: 1380,
      delaySec: 0.018,
      durationSec: 0.14,
      gain: 0.044,
      lowpassHz: 1400,
      reverbSend: 0.24,
    },
  },
};

/** Maps all 8 biomes to their canonical trap acoustic material group. */
export const BIOME_TRAP_MATERIAL_MAP: Readonly<Record<BiomeId, TrapSfxMaterial>> = {
  fungal_foyer: 'slime',
  seafood_sewers: 'water',
  juicy_jungle: 'slime',
  candy_caverns: 'spike',
  sizzling_volcano: 'fire',
  frostbite_freezer: 'ice',
  amber_honey_cellar: 'slime',
  starlight_royal_kitchen: 'arcane',
};

/** Maps every TrapMechanic to its acoustic material group. */
export const TRAP_MECHANIC_MATERIAL_MAP: Readonly<Record<TrapMechanic, TrapSfxMaterial>> = {
  none: 'spike',
  carnivorous_ambush: 'slime',
  sewer_stream: 'water',
  venom_bulb: 'slime',
  falling_rock: 'spike',
  lava_geyser: 'fire',
  ice_spike_zone: 'ice',
  boiling_wax_drop: 'slime',
  starfall_beam: 'arcane',
};

/**
 * Dedicated strict throttling & short-duration config for enemy melee/ranged threat alerts
 * so simultaneous enemy attacks give crisp readable warnings without becoming noisy.
 */
export const THREAT_ALERT_SFX_CONFIG = {
  cooldownMs: 260,
  activeWindowMs: 600,
  maxVoices: 2,
  meleeDurationSec: 0.056,
  rangedDurationSec: 0.048,
} as const;

/**
 * Boss slow-motion defeat audio sweep parameters:
 * smoothly drops `combatPlayer` lowpass to 650Hz during the freeze window, then restores
 * cleanly to the active `softCombatSfx` target cutoff.
 */
export const BOSS_DEFEAT_SWEEP_CONFIG = {
  sweepLowpassHz: 650,
  holdMs: 400,
  attackTimeConstSec: 0.025,
  releaseTimeConstSec: 0.12,
} as const;

const COMBAT_SFX_KINDS: ReadonlySet<string> = new Set<CombatSfxKind>([
  'swing',
  'swing_heavy',
  'swing_light',
  'swing_thrust',
  'swing_wok',
  'swing_starlight',
  'hit',
  'crit',
  'kill',
  'kill_squish',
  'kill_crunch',
  'kill_splash',
  'kill_pop',
  'kill_elite',
  'threat_melee',
  'threat_ranged',
  'trap_trigger',
  'trap_fire',
  'trap_ice',
  'trap_slime',
  'trap_water',
  'trap_spike',
  'trap_arcane',
  'boss_defeat',
  'pickup',
  'chest',
  'hurt',
  'shield_block',
  'lightning',
  'rolling_pin',
  'hammer',
  'portal',
  'timer_tick',
  'footstep',
  'heartbeat',
]);

/** Safely resolves a WeaponSfxProfile for any weapon ID, falling back to `iron_spatula`. */
export function resolveWeaponSfxProfile(weaponId?: string): WeaponSfxProfile {
  if (weaponId && weaponId in WEAPON_SFX_PROFILES) {
    return WEAPON_SFX_PROFILES[weaponId as WeaponId];
  }
  return WEAPON_SFX_PROFILES.iron_spatula;
}

/** Maps each equipped weapon to its tailored swing foley sound. */
export function getWeaponSwingSfx(weaponId?: string): SfxKind {
  return resolveWeaponSfxProfile(weaponId).swingSfxKind;
}

/** Resolves a trap material group from a TrapSfxMaterial, TrapMechanic, or BiomeId (defaults to `spike`). */
export function resolveTrapSfxMaterial(
  hint?: TrapSfxMaterial | TrapMechanic | BiomeId | string,
): TrapSfxMaterial {
  if (!hint) return 'spike';
  if (hint in TRAP_SFX_PROFILES) {
    return hint as TrapSfxMaterial;
  }
  if (hint in TRAP_MECHANIC_MATERIAL_MAP) {
    return TRAP_MECHANIC_MATERIAL_MAP[hint as TrapMechanic];
  }
  if (hint in BIOME_TRAP_MATERIAL_MAP) {
    return BIOME_TRAP_MATERIAL_MAP[hint as BiomeId];
  }
  return 'spike';
}

/** Resolves the concrete trap CombatSfxKind for a given TrapMechanic, BiomeId, or TrapSfxMaterial. */
export function getTrapSfxKind(
  hint?: TrapSfxMaterial | TrapMechanic | BiomeId | string,
): CombatSfxKind {
  return TRAP_SFX_PROFILES[resolveTrapSfxMaterial(hint)].sfxKind;
}

/** Maps each enemy archetype to its tailored satisfying death foley sound. */
export function getEnemyDeathSfx(enemyDefId: string): SfxKind {
  switch (enemyDefId) {
    case 'tomato':
    case 'mushroom':
    case 'pepperoni_slime':
      return 'kill_squish';
    case 'clam_snapper':
    case 'pineapple_golem':
    case 'melon_boar':
    case 'gummy_knight':
    case 'lava_steak':
    case 'ice_cube_slime':
    case 'snow_cone_yeti':
      return 'kill_crunch';
    case 'sewer_prawn':
    case 'ink_squid':
    case 'carnivorous_plant':
    case 'frost_salmon':
      return 'kill_splash';
    case 'marshmallow_puff':
    case 'spider_eggs':
    case 'chili_imp':
    case 'ember_dragonet':
      return 'kill_pop';
    default:
      return 'kill';
  }
}

/**
 * Procedural synthesizer for dungeon combat, weapon swings, hits/crits, signature skills,
 * enemy defeats, player damage/parry, traps, pickups, chests, portals, and dungeon cues.
 */
export class SfxCombatSynth {
  private readonly host: SfxSynthHost;

  constructor(host: SfxSynthHost) {
    this.host = host;
  }

  static handles(kind: SfxKind): kind is CombatSfxKind {
    return COMBAT_SFX_KINDS.has(kind);
  }

  private playWeaponSwing(profile: WeaponSfxProfile, params: SfxPlayParams): void {
    const { ctx, now, pan, humanize, gainHuman, filterHuman } = params;
    const p = humanize();
    const f = filterHuman();
    const g = gainHuman() * profile.swingGainScale;

    this.host.playNoiseBurst(
      ctx,
      now,
      profile.swingNoise.durationSec,
      profile.swingNoise.gain * g,
      profile.swingNoise.filterType,
      profile.swingNoise.startHz * p * f,
      profile.swingNoise.endHz * p * f,
      profile.swingNoise.q,
      pan,
      'sfx',
      'combatPlayer',
    );
    this.host.playTone(
      ctx,
      profile.swingTone.type,
      profile.swingTone.startHz * p,
      profile.swingTone.endHz * p,
      now,
      profile.swingTone.durationSec,
      profile.swingTone.gain * g,
      'sfx',
      profile.swingTone.lowpassHz * f,
      pan,
      profile.swingTone.reverbSend,
      'combatPlayer',
    );

    if (profile.swingTail) {
      if (profile.swingTail.kind === 'tone') {
        this.host.playTone(
          ctx,
          profile.swingTail.type,
          profile.swingTail.startHz * p,
          profile.swingTail.endHz * p,
          now + profile.swingTail.delaySec,
          profile.swingTail.durationSec,
          profile.swingTail.gain * g,
          'sfx',
          profile.swingTail.lowpassHz * f,
          pan,
          profile.swingTail.reverbSend,
          'combatPlayer',
        );
      } else {
        this.host.playNoiseBurst(
          ctx,
          now + profile.swingTail.delaySec,
          profile.swingTail.durationSec,
          profile.swingTail.gain * g,
          profile.swingTail.filterType,
          profile.swingTail.startHz * p * f,
          profile.swingTail.endHz * p * f,
          profile.swingTail.q,
          pan,
          'sfx',
          'combatPlayer',
        );
      }
    }

    if (profile.swingSecondHarmonic) {
      const h = profile.swingSecondHarmonic;
      this.host.playTone(
        ctx,
        h.type,
        h.startHz * p,
        h.endHz * p,
        now + h.delaySec,
        h.durationSec,
        h.gain * g,
        'sfx',
        h.lowpassHz * f,
        pan,
        h.reverbSend,
        'combatPlayer',
      );
    }
  }

  private playWeaponHit(profile: WeaponSfxProfile, params: SfxPlayParams, isCrit: boolean): void {
    const { ctx, now, pan, humanize, gainHuman, filterHuman } = params;
    const p = humanize();
    const f = filterHuman();
    const c = profile.hitColor;
    const g = gainHuman() * c.gainScale;

    // Tier 1: crisp weapon-colored impact transient
    this.host.playTone(
      ctx,
      c.toneType,
      c.toneStartHz * p,
      c.toneEndHz * p,
      now,
      c.toneDurationSec,
      c.toneGain * g,
      'sfx',
      c.toneLowpassHz * f,
      pan,
      c.reverbSend,
      'combatPlayer',
    );
    this.host.playTone(
      ctx,
      'sine',
      138 * p,
      60 * p,
      now,
      0.052,
      0.068 * g,
      'sfx',
      460 * f,
      pan,
      0,
      'combatPlayer',
    );
    this.host.playNoiseBurst(
      ctx,
      now,
      c.noiseDurationSec,
      c.noiseGain * g,
      c.noiseFilterType,
      c.noiseStartHz * p * f,
      c.noiseEndHz * f,
      c.noiseQ,
      pan,
      'sfx',
      'combatPlayer',
    );

    // Tier 2: crit adds bright metallic shimmer overtone + tight ~50ms sub-bass punch
    if (isCrit) {
      this.host.playTone(
        ctx,
        'sine',
        118 * p,
        44 * p,
        now,
        0.05,
        0.115 * g,
        'sfx',
        340,
        pan,
        0,
        'combatPlayer',
      );
      this.host.playTone(
        ctx,
        'sine',
        1040 * p,
        1560 * p,
        now + 0.008,
        0.11,
        0.082 * g,
        'sfx',
        3600,
        pan,
        0.22,
        'combatPlayer',
      );
      this.host.playNoiseBurst(
        ctx,
        now,
        0.048,
        0.095 * g,
        'bandpass',
        1050 * p,
        520,
        1.1,
        pan,
        'sfx',
        'combatPlayer',
      );
    }
  }

  /** Tier 3: soft rising ingredient-pop bubble layered onto normal enemy kills. */
  private playIngredientBurstPop(params: SfxPlayParams, comboPitch: number, gain: number): void {
    const { ctx, now, pan } = params;
    this.host.playTone(
      ctx,
      'sine',
      330 * comboPitch,
      690 * comboPitch,
      now + 0.018,
      0.062,
      0.064 * gain,
      'sfx',
      2100,
      pan,
      0.16,
      'combatPlayer',
    );
  }

  private playTrapMaterial(material: TrapSfxMaterial, params: SfxPlayParams): void {
    const { ctx, now, pan, humanize, gainHuman, filterHuman } = params;
    const prof = TRAP_SFX_PROFILES[material];
    const p = humanize(0.04);
    const f = filterHuman();
    const g = gainHuman();

    this.host.playNoiseBurst(
      ctx,
      now,
      prof.noiseDurationSec,
      prof.noiseGain * g,
      prof.noiseFilterType,
      prof.noiseStartHz * p * f,
      prof.noiseEndHz * p * f,
      prof.noiseQ,
      pan,
      'sfx',
      'combatPlayer',
    );
    this.host.playTone(
      ctx,
      prof.toneType,
      prof.toneStartHz * p,
      prof.toneEndHz * p,
      now,
      prof.toneDurationSec,
      prof.toneGain * g,
      'sfx',
      prof.toneLowpassHz * f,
      pan,
      prof.reverbSend,
      'combatPlayer',
    );
    if (prof.overtone) {
      const ov = prof.overtone;
      this.host.playTone(
        ctx,
        ov.type,
        ov.startHz * p,
        ov.endHz * p,
        now + ov.delaySec,
        ov.durationSec,
        ov.gain * g,
        'sfx',
        ov.lowpassHz * f,
        pan,
        ov.reverbSend,
        'combatPlayer',
      );
    }
  }

  play(kind: CombatSfxKind, params: SfxPlayParams): void {
    const { ctx, now, pan, basePitch, volScale, humanize, gainHuman } = params;
    switch (kind) {
      case 'swing': {
        this.playWeaponSwing(resolveWeaponSfxProfile(params.weaponId), params);
        break;
      }
      case 'swing_heavy': {
        this.playWeaponSwing(WEAPON_SFX_PROFILES.butcher_cleaver, params);
        break;
      }
      case 'swing_light': {
        this.playWeaponSwing(WEAPON_SFX_PROFILES.twin_whisks, params);
        break;
      }
      case 'swing_thrust': {
        this.playWeaponSwing(WEAPON_SFX_PROFILES.skewer_lance, params);
        break;
      }
      case 'swing_wok': {
        this.playWeaponSwing(WEAPON_SFX_PROFILES.cast_iron_wok, params);
        break;
      }
      case 'swing_starlight': {
        this.playWeaponSwing(WEAPON_SFX_PROFILES.starlight_ladle, params);
        break;
      }
      case 'hit': {
        this.playWeaponHit(resolveWeaponSfxProfile(params.weaponId), params, false);
        break;
      }
      case 'crit': {
        this.playWeaponHit(resolveWeaponSfxProfile(params.weaponId), params, true);
        break;
      }
      case 'kill': {
        const p = humanize(0.03) * this.host.getComboPitchMultiplier('kill', now);
        const g = gainHuman();
        this.host.playTone(
          ctx,
          'triangle',
          410 * p,
          650 * p,
          now,
          0.09,
          0.095 * g,
          'sfx',
          1800,
          pan,
          0.18,
          'combatPlayer',
        );
        this.host.playNoiseBurst(
          ctx,
          now,
          0.05,
          0.065 * g,
          'bandpass',
          980 * p,
          480,
          1.1,
          pan,
          'sfx',
          'combatPlayer',
        );
        this.playIngredientBurstPop(params, p, g);
        break;
      }
      case 'kill_squish': {
        const p = humanize(0.03) * this.host.getComboPitchMultiplier('kill', now);
        const g = gainHuman();
        this.host.playTone(
          ctx,
          'sine',
          260 * p,
          540 * p,
          now,
          0.085,
          0.095 * g,
          'sfx',
          1600,
          pan,
          0,
          'combatPlayer',
        );
        this.host.playTone(
          ctx,
          'triangle',
          175 * p,
          75 * p,
          now + 0.02,
          0.075,
          0.065 * g,
          'sfx',
          640,
          pan,
          0,
          'combatPlayer',
        );
        this.host.playNoiseBurst(
          ctx,
          now,
          0.07,
          0.08 * g,
          'bandpass',
          520 * p,
          1050 * p,
          1.8,
          pan,
          'sfx',
          'combatPlayer',
        );
        this.playIngredientBurstPop(params, p, g);
        break;
      }
      case 'kill_crunch': {
        const p = humanize(0.03) * this.host.getComboPitchMultiplier('kill', now);
        const g = gainHuman();
        this.host.playTone(
          ctx,
          'triangle',
          340 * p,
          120 * p,
          now,
          0.09,
          0.1 * g,
          'sfx',
          1500,
          pan,
          0,
          'combatPlayer',
        );
        this.host.playNoiseBurst(
          ctx,
          now,
          0.075,
          0.115 * g,
          'bandpass',
          1080 * p,
          460,
          1.3,
          pan,
          'sfx',
          'combatPlayer',
        );
        this.host.playNoiseBurst(
          ctx,
          now + 0.032,
          0.05,
          0.075 * g,
          'bandpass',
          960 * p,
          520,
          1.1,
          pan,
          'sfx',
          'combatPlayer',
        );
        this.playIngredientBurstPop(params, p, g);
        break;
      }
      case 'kill_splash': {
        const p = humanize(0.03) * this.host.getComboPitchMultiplier('kill', now);
        const g = gainHuman();
        this.host.playTone(
          ctx,
          'sine',
          380 * p,
          740 * p,
          now,
          0.095,
          0.08 * g,
          'sfx',
          1900,
          pan,
          0.18,
          'combatPlayer',
        );
        this.host.playNoiseBurst(
          ctx,
          now,
          0.11,
          0.09 * g,
          'bandpass',
          1020 * p,
          420,
          1.4,
          pan,
          'sfx',
          'combatPlayer',
        );
        this.playIngredientBurstPop(params, p, g);
        break;
      }
      case 'kill_pop': {
        const p = humanize(0.03) * this.host.getComboPitchMultiplier('kill', now);
        const g = gainHuman();
        this.host.playTone(
          ctx,
          'sine',
          290 * p,
          790 * p,
          now,
          0.07,
          0.105 * g,
          'sfx',
          2400,
          pan,
          0.18,
          'combatPlayer',
        );
        this.host.playNoiseBurst(
          ctx,
          now + 0.012,
          0.03,
          0.06 * g,
          'bandpass',
          980,
          580,
          1.0,
          pan,
          'sfx',
          'combatPlayer',
        );
        this.playIngredientBurstPop(params, p, g);
        break;
      }
      case 'kill_elite': {
        // Tier 4: Golden Elite kill -> bright 3-note major triad + scattered coin jingle on lootUi
        const p = basePitch;
        const g = volScale;
        const chordHz = [523.25, 659.25, 783.99] as const;
        for (let i = 0; i < chordHz.length; i += 1) {
          const hz = chordHz[i]! * p;
          this.host.playTone(
            ctx,
            'triangle',
            hz,
            hz * 1.015,
            now + i * 0.038,
            0.16,
            0.095 * g,
            'sfx',
            3200,
            pan,
            0.22,
            'lootUi',
          );
        }
        // Scattered coin chimes
        this.host.playTone(
          ctx,
          'sine',
          1567.98 * p,
          2093.0 * p,
          now + 0.09,
          0.08,
          0.065 * g,
          'sfx',
          4800,
          pan,
          0.22,
          'lootUi',
        );
        this.host.playTone(
          ctx,
          'sine',
          2093.0 * p,
          2637.02 * p,
          now + 0.145,
          0.085,
          0.055 * g,
          'sfx',
          5200,
          pan,
          0.24,
          'lootUi',
        );
        break;
      }
      case 'threat_melee': {
        // Restrained, tight 56ms low-mid bowstring tension alert on threatAlert bus
        const p = humanize(0.03);
        const dur = THREAT_ALERT_SFX_CONFIG.meleeDurationSec;
        this.host.playTone(
          ctx,
          'triangle',
          310 * p,
          490 * p,
          now,
          dur,
          0.072 * volScale,
          'sfx',
          1450,
          pan,
          0.05,
          'threatAlert',
        );
        this.host.playNoiseBurst(
          ctx,
          now,
          dur * 0.75,
          0.038 * volScale,
          'bandpass',
          680 * p,
          1080 * p,
          1.8,
          pan,
          'sfx',
          'threatAlert',
        );
        break;
      }
      case 'threat_ranged': {
        // Restrained, crisp 48ms high charge pip/whistle alert on threatAlert bus
        const p = humanize(0.03);
        const dur = THREAT_ALERT_SFX_CONFIG.rangedDurationSec;
        this.host.playTone(
          ctx,
          'sine',
          920 * p,
          1340 * p,
          now,
          dur,
          0.062 * volScale,
          'sfx',
          2900,
          pan,
          0.08,
          'threatAlert',
        );
        break;
      }
      case 'trap_trigger': {
        this.playTrapMaterial(resolveTrapSfxMaterial(params.trapMaterial), params);
        break;
      }
      case 'trap_fire': {
        this.playTrapMaterial('fire', params);
        break;
      }
      case 'trap_ice': {
        this.playTrapMaterial('ice', params);
        break;
      }
      case 'trap_slime': {
        this.playTrapMaterial('slime', params);
        break;
      }
      case 'trap_water': {
        this.playTrapMaterial('water', params);
        break;
      }
      case 'trap_spike': {
        this.playTrapMaterial('spike', params);
        break;
      }
      case 'trap_arcane': {
        this.playTrapMaterial('arcane', params);
        break;
      }
      case 'boss_defeat': {
        // Deep sub-bass freeze impact drop + bright victory dinner-bell/gong shimmer on threatAlert
        const p = basePitch;
        const g = volScale;
        this.host.playTone(
          ctx,
          'sine',
          115 * p,
          34 * p,
          now,
          0.36,
          0.24 * g,
          'sfx',
          260,
          pan,
          0.1,
          'threatAlert',
        );
        this.host.playTone(
          ctx,
          'triangle',
          162 * p,
          52 * p,
          now,
          0.28,
          0.125 * g,
          'sfx',
          420,
          pan,
          0.08,
          'threatAlert',
        );
        // Bright victory dinner-bell / gong shimmer handing off to pentatonic loot vacuum
        this.host.playTone(
          ctx,
          'sine',
          880 * p,
          886 * p,
          now + 0.18,
          0.34,
          0.115 * g,
          'sfx',
          4200,
          pan,
          0.25,
          'threatAlert',
        );
        this.host.playTone(
          ctx,
          'triangle',
          1320 * p,
          1326 * p,
          now + 0.195,
          0.3,
          0.072 * g,
          'sfx',
          4800,
          pan,
          0.25,
          'threatAlert',
        );
        this.host.playTone(
          ctx,
          'sine',
          1760 * p,
          1752 * p,
          now + 0.21,
          0.26,
          0.052 * g,
          'sfx',
          5400,
          pan,
          0.25,
          'threatAlert',
        );
        break;
      }
      case 'pickup': {
        const comboMult = this.host.getComboPitchMultiplier('pickup', now);
        const maxMult = 5 / 3;
        const progress = Math.max(0, Math.min(1, (comboMult - 1) / (maxMult - 1)));
        const gainFalloff = 1 - progress * 0.28;
        const p = humanize(0.02) * comboMult;
        const g = gainHuman() * gainFalloff;
        const startHz = Math.min(1350, 620 * p);
        const endHz = Math.min(1350, 920 * p);
        this.host.playTone(
          ctx,
          'sine',
          startHz,
          endHz,
          now,
          0.075,
          0.085 * g,
          'sfx',
          2200,
          pan,
          0.18,
          'lootUi',
        );
        break;
      }
      case 'chest': {
        this.host.duckBgm(0.45, 0.38);
        this.host.playNoiseBurst(
          ctx,
          now,
          0.06,
          0.075 * volScale,
          'bandpass',
          1050,
          520,
          1.1,
          pan,
          'sfx',
          'lootUi',
        );
        this.host.playTone(
          ctx,
          'triangle',
          523 * basePitch,
          659 * basePitch,
          now,
          0.11,
          0.105 * volScale,
          'sfx',
          2000,
          pan,
          0.2,
          'lootUi',
        );
        this.host.playTone(
          ctx,
          'triangle',
          659 * basePitch,
          1046 * basePitch,
          now + 0.09,
          0.18,
          0.11 * volScale,
          'sfx',
          2400,
          pan,
          0.24,
          'lootUi',
        );
        break;
      }
      case 'hurt': {
        this.host.duckCombatSfx();
        const p = humanize(0.04);
        // 1) Heavy sub-bass body thump that cuts through dense weapon/lightning audio
        this.host.playTone(
          ctx,
          'sine',
          135 * p,
          42 * p,
          now,
          0.21,
          0.24 * volScale,
          'sfx',
          480,
          pan,
          0,
          'threatAlert',
        );
        // 2) Gritty mid-low impact crunch
        this.host.playTone(
          ctx,
          'sawtooth',
          240 * p,
          82 * p,
          now,
          0.15,
          0.14 * volScale,
          'sfx',
          980,
          pan,
          0,
          'threatAlert',
        );
        // 3) Distinct metallic pot-clang / two-step urgent warning resonance
        this.host.playTone(
          ctx,
          'triangle',
          720 * p,
          410 * p,
          now,
          0.11,
          0.135 * volScale,
          'sfx',
          2600,
          pan,
          0.16,
          'threatAlert',
        );
        this.host.playTone(
          ctx,
          'sine',
          560 * p,
          310 * p,
          now + 0.045,
          0.13,
          0.115 * volScale,
          'sfx',
          2200,
          pan,
          0.18,
          'threatAlert',
        );
        // 4) Crisp percussive impact slap
        this.host.playNoiseBurst(
          ctx,
          now,
          0.11,
          0.145 * volScale,
          'bandpass',
          950,
          320,
          1.1,
          pan,
          'sfx',
          'threatAlert',
        );
        break;
      }
      case 'shield_block': {
        this.host.duckCombatSfx();
        const p = humanize(0.04);
        // Warm iron wok-lid parry resonance strictly capped <= 1350 Hz to prevent ear fatigue
        this.host.playTone(
          ctx,
          'triangle',
          Math.min(480, 320 * p),
          Math.min(340, 195 * p),
          now,
          0.075,
          0.085 * volScale,
          'sfx',
          900,
          pan,
          0.08,
          'threatAlert',
        );
        this.host.playTone(
          ctx,
          'sine',
          Math.min(1150, 560 * p),
          Math.min(1320, 740 * p),
          now,
          0.115,
          0.078 * volScale,
          'sfx',
          1400,
          pan,
          0.16,
          'threatAlert',
        );
        this.host.playTone(
          ctx,
          'sine',
          Math.min(1250, 840 * p),
          Math.min(1350, 990 * p),
          now + 0.015,
          0.1,
          0.036 * volScale,
          'sfx',
          1500,
          pan,
          0.18,
          'threatAlert',
        );
        this.host.playNoiseBurst(
          ctx,
          now,
          0.042,
          0.042 * volScale,
          'bandpass',
          780,
          420,
          1.2,
          pan,
          'sfx',
          'threatAlert',
        );
        break;
      }
      case 'lightning': {
        const p = humanize(0.07);
        this.host.playTone(
          ctx,
          'triangle',
          760 * p,
          360 * p,
          now,
          0.095,
          0.06 * volScale,
          'sfx',
          1600,
          pan,
          0.16,
        );
        this.host.playTone(
          ctx,
          'sine',
          1080 * p,
          640 * p,
          now + 0.018,
          0.085,
          0.048 * volScale,
          'sfx',
          2400,
          pan,
          0.16,
        );
        // Secondary crisp electric snap crackle (low-mid capped <=1200 Hz)
        this.host.playNoiseBurst(
          ctx,
          now,
          0.09,
          0.09 * volScale,
          'bandpass',
          1120 * p,
          540,
          1.4,
          pan,
        );
        this.host.playNoiseBurst(
          ctx,
          now + 0.032,
          0.045,
          0.055 * volScale,
          'bandpass',
          1050 * p,
          620,
          1.6,
          pan,
        );
        break;
      }
      case 'rolling_pin': {
        const p = humanize(0.05);
        // Wooden barrel thump + rolling rumble whoosh
        this.host.playTone(
          ctx,
          'triangle',
          175 * p,
          96 * p,
          now,
          0.17,
          0.105 * volScale,
          'sfx',
          640,
          pan,
        );
        this.host.playTone(
          ctx,
          'sine',
          110 * p,
          72 * p,
          now + 0.02,
          0.14,
          0.065 * volScale,
          'sfx',
          420,
          pan,
        );
        this.host.playNoiseBurst(ctx, now, 0.16, 0.085 * volScale, 'lowpass', 520, 240, 1.0, pan);
        break;
      }
      case 'hammer': {
        const p = humanize(0.05);
        // Deep seismic thud + metallic mallet ring + ground crackle
        this.host.playTone(
          ctx,
          'sine',
          132 * p,
          36 * p,
          now,
          0.24,
          0.14 * volScale,
          'sfx',
          380,
          pan,
          0.18,
        );
        this.host.playTone(
          ctx,
          'triangle',
          215 * p,
          62 * p,
          now,
          0.135,
          0.085 * volScale,
          'sfx',
          580,
          pan,
        );
        this.host.playTone(
          ctx,
          'sine',
          690 * p,
          440 * p,
          now + 0.008,
          0.075,
          0.042 * volScale,
          'sfx',
          1900,
          pan,
          0.2,
        );
        this.host.playNoiseBurst(ctx, now, 0.15, 0.12 * volScale, 'lowpass', 740, 180, 0.9, pan);
        break;
      }
      case 'portal': {
        this.host.duckBgm(0.45, 0.42);
        this.host.playTone(
          ctx,
          'sine',
          330,
          660,
          now,
          0.18,
          0.1 * volScale,
          'sfx',
          1900,
          pan,
          0.26,
          'lootUi',
        );
        this.host.playTone(
          ctx,
          'triangle',
          660,
          990,
          now + 0.12,
          0.22,
          0.09 * volScale,
          'sfx',
          2200,
          pan,
          0.28,
          'lootUi',
        );
        this.host.playNoiseBurst(
          ctx,
          now,
          0.2,
          0.045 * volScale,
          'bandpass',
          480,
          1080,
          1.2,
          pan,
          'sfx',
          'lootUi',
        );
        break;
      }
      case 'timer_tick': {
        const p = basePitch;
        this.host.playTone(
          ctx,
          'sine',
          840 * p,
          640 * p,
          now,
          0.055,
          0.07 * volScale,
          'sfx',
          2000,
          0,
          0,
          'threatAlert',
        );
        break;
      }
      case 'footstep': {
        const p = humanize(0.08);
        const g = volScale * (0.85 + Math.random() * 0.25);
        this.host.playTone(ctx, 'sine', 132 * p, 66 * p, now, 0.04, 0.026 * g, 'sfx', 340, pan);
        this.host.playNoiseBurst(ctx, now, 0.032, 0.016 * g, 'lowpass', 520 * p, 280 * p, 0.8, pan);
        break;
      }
      case 'heartbeat': {
        // Soft rhythmic low-HP double pulse ("lub-dub")
        this.host.playTone(
          ctx,
          'sine',
          68,
          42,
          now,
          0.11,
          0.13 * volScale,
          'sfx',
          180,
          0,
          0,
          'threatAlert',
        );
        this.host.playTone(
          ctx,
          'sine',
          62,
          38,
          now + 0.16,
          0.12,
          0.105 * volScale,
          'sfx',
          160,
          0,
          0,
          'threatAlert',
        );
        break;
      }
    }
  }
}
