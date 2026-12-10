import type { SfxPlayParams, SfxSynthHost } from './SoundManager';

export type KitchenUiSfxKind =
  | 'ingredient_plop'
  | 'cook_sizzle'
  | 'cook_complete'
  | 'season'
  | 'serve_dish'
  | 'ember_stoke'
  | 'vip_arrive'
  | 'critic_arrive'
  | 'critic_praise'
  | 'skill_upgrade'
  | 'recipe_star_up'
  | 'weapon_star_up'
  | 'curio_unlock'
  | 'coin'
  | 'upgrade'
  | 'achievement'
  | 'ui_click'
  | 'ui_open'
  | 'ui_close'
  | 'result_victory'
  | 'result_return';

/**
 * Centralized readonly configuration for kitchen ASMR foley, special guest cues,
 * skill-tree ascending pentatonic streak, and milestone celebration fanfares (zero magic numbers).
 */
export const KITCHEN_SFX_CONFIG = {
  throttling: {
    cookSizzleCooldownMs: 110,
    cookSizzleActiveWindowMs: 260,
    cookSizzleMaxVoices: 2,
    dishReadyCooldownMs: 180,
    dishReadyActiveWindowMs: 320,
    dishReadyMaxVoices: 2,
    spiceSprinkleCooldownMs: 140,
    spiceSprinkleActiveWindowMs: 260,
    spiceSprinkleMaxVoices: 2,
    serveDishCooldownMs: 130,
    serveDishActiveWindowMs: 280,
    serveDishMaxVoices: 2,
    vipArriveCooldownMs: 300,
    vipArriveActiveWindowMs: 500,
    vipArriveMaxVoices: 1,
    criticArriveCooldownMs: 400,
    criticArriveActiveWindowMs: 600,
    criticArriveMaxVoices: 1,
  },
  sizzle: {
    bandpassMinHz: 2200,
    bandpassMaxHz: 4500,
    bandpassStartHz: 3900,
    bandpassEndHz: 2450,
    bandpassQ: 1.35,
    durationMinSec: 0.16,
    durationMaxSec: 0.24,
    noisePeakGain: 0.052,
    pitchJitterRange: 0.06,
    filterJitterRange: 0.08,
    bubbleOffsetsSec: [0.032, 0.082, 0.135] as const,
    bubbleBaseFreqsHz: [620, 740, 680] as const,
    bubbleEndMult: 1.38,
    bubbleDurationSec: 0.034,
    bubblePeakGain: 0.014,
    bubbleLowpassHz: 1850,
  },
  dishReadyBell: {
    fundamentalHz: 1046.5,
    detunedOvertoneRatio: 2.012,
    thirdPartialRatio: 2.756,
    warmBodyHz: 523.25,
    mainDurationSec: 0.24,
    overtoneDurationSec: 0.19,
    thirdPartialDurationSec: 0.13,
    bodyDurationSec: 0.11,
    mainGain: 0.068,
    overtoneGain: 0.026,
    thirdPartialGain: 0.012,
    bodyGain: 0.042,
    lowpassHz: 3200,
    bodyLowpassHz: 1600,
    reverbSend: 0.18,
    pitchJitterRange: 0.02,
  },
  spiceSprinkle: {
    pulseOffsetsSec: [0, 0.052] as const,
    pulseDurationSec: 0.042,
    highpassStartHz: 3400,
    highpassEndHz: 2600,
    highpassQ: 1.05,
    pulseGain: 0.034,
    chordStartOffsetSec: 0.028,
    chordNotesHz: [587.33, 739.99] as const,
    chordStepSec: 0.048,
    chordDurationSec: 0.13,
    chordGain: 0.05,
    chordLowpassHz: 2400,
    reverbSend: 0.14,
    pitchJitterRange: 0.03,
  },
  serveDish: {
    plateNoiseStartHz: 1800,
    plateNoiseEndHz: 950,
    plateNoiseQ: 2.0,
    plateNoiseDurationSec: 0.028,
    plateNoiseGain: 0.032,
    plateTapStartHz: 920,
    plateTapEndHz: 580,
    plateTapDurationSec: 0.032,
    plateTapGain: 0.028,
    plateTapLowpassHz: 1550,
    coinOffsetsSec: [0.038, 0.082] as const,
    coinStartFreqsHz: [523.25, 659.25] as const,
    coinEndFreqsHz: [659.25, 783.99] as const,
    coinDurationsSec: [0.06, 0.088] as const,
    coinGains: [0.056, 0.048] as const,
    coinLowpassHz: 2100,
    reverbSend: 0.1,
    pitchJitterRange: 0.035,
  },
  vipArrive: {
    notesHz: [783.99, 987.77, 1174.66] as const,
    stepSec: 0.068,
    durationsSec: [0.11, 0.11, 0.18] as const,
    shimmerRatio: 1.503,
    mainGain: 0.062,
    shimmerGain: 0.018,
    lowpassHz: 2800,
    reverbSend: 0.2,
  },
  criticArrive: {
    bellFundamentalHz: 1318.51,
    bellOvertoneRatio: 2.008,
    bellDurationSec: 0.24,
    bellOvertoneDurationSec: 0.18,
    bellGain: 0.062,
    bellOvertoneGain: 0.022,
    bellLowpassHz: 3400,
    glideOffsetSec: 0.095,
    timpaniStartHz: 164.81,
    timpaniEndHz: 220.0,
    timpaniDurationSec: 0.24,
    timpaniGain: 0.075,
    timpaniLowpassHz: 900,
    marimbaStartHz: 329.63,
    marimbaEndHz: 440.0,
    marimbaDurationSec: 0.18,
    marimbaGain: 0.048,
    marimbaLowpassHz: 1500,
    reverbSend: 0.22,
  },
  criticPraise: {
    duckRatio: 0.42,
    duckHoldSec: 0.6,
    notesHz: [349.23, 440.0, 523.25, 659.25, 783.99] as const,
    stepSec: 0.055,
    baseDurationSec: 0.34,
    topDurationSec: 0.44,
    mainGain: 0.072,
    sparkleGain: 0.022,
    lowpassHz: 2400,
    reverbSend: 0.24,
  },
  skillTreeCombo: {
    resetWindowSec: 1.8,
    pentatonicMultipliers: [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4] as const,
    baseFreqHz: 440,
    glideRatio: 1.12246,
    overtoneRatio: 1.5,
    durationSec: 0.11,
    overtoneOffsetSec: 0.035,
    overtoneDurationSec: 0.095,
    peakGain: 0.078,
    overtoneGain: 0.032,
    lowpassHz: 2400,
    reverbSend: 0.16,
  },
  recipeStarUp: {
    duckRatio: 0.48,
    duckHoldSec: 0.42,
    notesHz: [523.25, 659.25, 783.99] as const,
    stepSec: 0.08,
    durationsSec: [0.12, 0.12, 0.24] as const,
    mainGain: 0.082,
    chimeGain: 0.022,
    lowpassHz: 2300,
    reverbSend: 0.22,
  },
  weaponStarUp: {
    duckRatio: 0.45,
    duckHoldSec: 0.48,
    anvilFreqHz: 1174.66,
    anvilPartialRatio: 1.527,
    anvilDurationSec: 0.14,
    anvilGain: 0.046,
    anvilPartialGain: 0.024,
    sparkNoiseStartHz: 2800,
    sparkNoiseEndHz: 1900,
    sparkNoiseQ: 1.3,
    sparkNoiseDurationSec: 0.045,
    sparkNoiseGain: 0.032,
    motifOffsetSec: 0.05,
    motifNotesHz: [392.0, 523.25, 783.99] as const,
    motifStepSec: 0.085,
    motifDurationsSec: [0.11, 0.12, 0.26] as const,
    motifGain: 0.086,
    lowpassHz: 2600,
    reverbSend: 0.24,
  },
  curioUnlock: {
    duckRatio: 0.42,
    duckHoldSec: 0.55,
    arpeggioNotesHz: [587.33, 739.99, 880.0, 1174.66] as const,
    stepSec: 0.062,
    durationsSec: [0.16, 0.18, 0.22, 0.34] as const,
    sparkleOffsetSec: 0.22,
    sparkleFreqHz: 1760.0,
    sparkleDurationSec: 0.32,
    mainGain: 0.068,
    shimmerGain: 0.024,
    sparkleGain: 0.03,
    lowpassHz: 3600,
    reverbSend: 0.26,
  },
} as const;

function clampFrequency(hz: number, minHz: number, maxHz: number): number {
  return Math.max(minHz, Math.min(maxHz, hz));
}

/**
 * Procedural synthesizer for kitchen cooking/seasoning/stoking, VIP/Critic guest cues,
 * skill-tree ascending combos, milestone star-ups, UI interactions, and run settlement fanfares.
 */
export class SfxKitchenUiSynth {
  private readonly host: SfxSynthHost;
  private skillUpgradeStreakCount = 0;
  private skillUpgradeLastAtSec = -10;

  constructor(host: SfxSynthHost) {
    this.host = {
      ...host,
      playTone: (
        ctx,
        type,
        startFreq,
        endFreq,
        startTime,
        durationSec,
        peakGain,
        channel = 'sfx',
        lowpassHz,
        pan,
        reverbSend,
        sfxBus = 'lootUi',
      ) =>
        host.playTone(
          ctx,
          type,
          startFreq,
          endFreq,
          startTime,
          durationSec,
          peakGain,
          channel,
          lowpassHz,
          pan,
          reverbSend,
          sfxBus,
        ),
      playNoiseBurst: (
        ctx,
        startTime,
        durationSec,
        peakGain,
        filterType,
        startHz,
        endHz,
        q,
        pan,
        channel = 'sfx',
        sfxBus = 'lootUi',
      ) =>
        host.playNoiseBurst(
          ctx,
          startTime,
          durationSec,
          peakGain,
          filterType,
          startHz,
          endHz,
          q,
          pan,
          channel,
          sfxBus,
        ),
    };
  }

  /**
   * Advances the skill-tree rapid-upgrade pentatonic ladder within `resetWindowSec` (~1.8s),
   * clamping cleanly at the 7th step so rapid clicks feel musical without turning shrill.
   */
  advanceSkillUpgradePitch(nowSec: number): number {
    const cfg = KITCHEN_SFX_CONFIG.skillTreeCombo;
    const multipliers = cfg.pentatonicMultipliers;
    if (
      this.skillUpgradeLastAtSec >= 0 &&
      nowSec >= this.skillUpgradeLastAtSec &&
      nowSec - this.skillUpgradeLastAtSec <= cfg.resetWindowSec
    ) {
      this.skillUpgradeStreakCount = Math.min(
        multipliers.length - 1,
        this.skillUpgradeStreakCount + 1,
      );
    } else {
      this.skillUpgradeStreakCount = 0;
    }
    this.skillUpgradeLastAtSec = nowSec;
    return multipliers[this.skillUpgradeStreakCount]!;
  }

  /** Resets the skill-tree upgrade streak (called on scene transition or dispose). */
  resetSkillUpgradeStreak(): void {
    this.skillUpgradeStreakCount = 0;
    this.skillUpgradeLastAtSec = -10;
  }

  play(kind: KitchenUiSfxKind, params: SfxPlayParams): void {
    const { ctx, now, pan, basePitch, volScale, rawPitchScale, humanize, gainHuman, filterHuman } =
      params;
    switch (kind) {
      case 'ingredient_plop': {
        const p = humanize(0.08);
        const g = gainHuman();
        this.host.playTone(
          ctx,
          'sine',
          330 * p,
          640 * p,
          now,
          0.075,
          0.085 * g,
          'sfx',
          1500,
          pan,
          0.12,
        );
        this.host.playTone(
          ctx,
          'sine',
          520 * p,
          780 * p,
          now + 0.025,
          0.05,
          0.032 * g,
          'sfx',
          1600,
          pan,
        );
        break;
      }
      case 'cook_sizzle': {
        // Warm oil sizzle: crisp bandpass noise (2.2-4.5 kHz, 160-240ms decay) + 2-3 subtle bubbles
        const cfg = KITCHEN_SFX_CONFIG.sizzle;
        const p = humanize(cfg.pitchJitterRange);
        const f = filterHuman(cfg.filterJitterRange);
        const g = gainHuman();
        const dur = cfg.durationMinSec + Math.random() * (cfg.durationMaxSec - cfg.durationMinSec);
        const startHz = clampFrequency(
          cfg.bandpassStartHz * f,
          cfg.bandpassMinHz,
          cfg.bandpassMaxHz,
        );
        const endHz = clampFrequency(cfg.bandpassEndHz * f, cfg.bandpassMinHz, cfg.bandpassMaxHz);
        this.host.playNoiseBurst(
          ctx,
          now,
          dur,
          cfg.noisePeakGain * g,
          'bandpass',
          startHz,
          endHz,
          cfg.bandpassQ,
          pan,
        );
        const bubbleCount = Math.random() < 0.45 ? 2 : cfg.bubbleOffsetsSec.length;
        for (let i = 0; i < bubbleCount; i += 1) {
          const offset = cfg.bubbleOffsetsSec[i]!;
          const freq = cfg.bubbleBaseFreqsHz[i]! * p;
          this.host.playTone(
            ctx,
            'sine',
            freq,
            freq * cfg.bubbleEndMult,
            now + offset,
            cfg.bubbleDurationSec,
            cfg.bubblePeakGain * g,
            'sfx',
            cfg.bubbleLowpassHz,
            pan,
            0.06,
          );
        }
        break;
      }
      case 'cook_complete': {
        // Crisp kitchen service bell / lid lift: fundamental + subtly detuned metallic overtone + warm body
        const cfg = KITCHEN_SFX_CONFIG.dishReadyBell;
        const p = humanize(cfg.pitchJitterRange);
        const g = volScale;
        const fund = cfg.fundamentalHz * p;
        this.host.playTone(
          ctx,
          'triangle',
          cfg.warmBodyHz * p,
          cfg.warmBodyHz * p,
          now,
          cfg.bodyDurationSec,
          cfg.bodyGain * g,
          'sfx',
          cfg.bodyLowpassHz,
          pan,
          0.1,
        );
        this.host.playTone(
          ctx,
          'sine',
          fund,
          fund,
          now,
          cfg.mainDurationSec,
          cfg.mainGain * g,
          'sfx',
          cfg.lowpassHz,
          pan,
          cfg.reverbSend,
        );
        this.host.playTone(
          ctx,
          'sine',
          fund * cfg.detunedOvertoneRatio,
          fund * cfg.detunedOvertoneRatio,
          now + 0.004,
          cfg.overtoneDurationSec,
          cfg.overtoneGain * g,
          'sfx',
          cfg.lowpassHz,
          pan,
          cfg.reverbSend,
        );
        this.host.playTone(
          ctx,
          'sine',
          fund * cfg.thirdPartialRatio,
          fund * cfg.thirdPartialRatio,
          now + 0.006,
          cfg.thirdPartialDurationSec,
          cfg.thirdPartialGain * g,
          'sfx',
          cfg.lowpassHz,
          pan,
          cfg.reverbSend,
        );
        break;
      }
      case 'season': {
        // Delicate highpass spice-shaker double pulse + warm bright ascending 2-note chord
        const cfg = KITCHEN_SFX_CONFIG.spiceSprinkle;
        const p = humanize(cfg.pitchJitterRange);
        const f = filterHuman(0.05);
        for (const offset of cfg.pulseOffsetsSec) {
          this.host.playNoiseBurst(
            ctx,
            now + offset,
            cfg.pulseDurationSec,
            cfg.pulseGain * volScale,
            'highpass',
            cfg.highpassStartHz * f,
            cfg.highpassEndHz * f,
            cfg.highpassQ,
            pan,
          );
        }
        for (let i = 0; i < cfg.chordNotesHz.length; i += 1) {
          const noteHz = cfg.chordNotesHz[i]! * p;
          this.host.playTone(
            ctx,
            'triangle',
            noteHz,
            noteHz,
            now + cfg.chordStartOffsetSec + i * cfg.chordStepSec,
            cfg.chordDurationSec,
            cfg.chordGain * volScale,
            'sfx',
            cfg.chordLowpassHz,
            pan,
            cfg.reverbSend,
          );
        }
        break;
      }
      case 'serve_dish': {
        // Gentle ceramic plate placement transient + light coin pocket clink with subtle randomization
        const cfg = KITCHEN_SFX_CONFIG.serveDish;
        const p = humanize(cfg.pitchJitterRange);
        const f = filterHuman(0.05);
        const g = gainHuman();
        this.host.playNoiseBurst(
          ctx,
          now,
          cfg.plateNoiseDurationSec,
          cfg.plateNoiseGain * g,
          'bandpass',
          cfg.plateNoiseStartHz * f,
          cfg.plateNoiseEndHz * f,
          cfg.plateNoiseQ,
          pan,
        );
        this.host.playTone(
          ctx,
          'sine',
          cfg.plateTapStartHz * p,
          cfg.plateTapEndHz * p,
          now,
          cfg.plateTapDurationSec,
          cfg.plateTapGain * g,
          'sfx',
          cfg.plateTapLowpassHz,
          pan,
          0.04,
        );
        const comboMult = Math.min(1.35, this.host.getComboPitchMultiplier('coin', now));
        for (let i = 0; i < cfg.coinOffsetsSec.length; i += 1) {
          this.host.playTone(
            ctx,
            i === 0 ? 'triangle' : 'sine',
            cfg.coinStartFreqsHz[i]! * p * comboMult,
            cfg.coinEndFreqsHz[i]! * p * comboMult,
            now + cfg.coinOffsetsSec[i]!,
            cfg.coinDurationsSec[i]!,
            cfg.coinGains[i]! * g,
            'sfx',
            cfg.coinLowpassHz,
            pan,
            cfg.reverbSend,
          );
        }
        break;
      }
      case 'ember_stoke': {
        // Crisp charcoal bellows flare-up: rising bandpass fire whoosh + ember crackle pop + warm hearth swell
        const p = humanize(0.035) * (rawPitchScale ?? 1);
        this.host.playNoiseBurst(
          ctx,
          now,
          0.16,
          0.085 * volScale,
          'bandpass',
          520 * p,
          1650 * p,
          1.4,
          pan,
        );
        this.host.playNoiseBurst(
          ctx,
          now + 0.024,
          0.045,
          0.055 * volScale,
          'highpass',
          2200 * p,
          1350 * p,
          1.1,
          pan,
        );
        this.host.playTone(
          ctx,
          'triangle',
          260 * p,
          440 * p,
          now,
          0.13,
          0.072 * volScale,
          'sfx',
          1500,
          pan,
          0.12,
        );
        this.host.playTone(
          ctx,
          'sine',
          660 * p,
          880 * p,
          now + 0.055,
          0.09,
          0.058 * volScale,
          'sfx',
          2000,
          pan,
          0.14,
        );
        break;
      }
      case 'vip_arrive': {
        // Playful royal handbell 3-note bouncy arpeggio (clear yet mellow)
        const cfg = KITCHEN_SFX_CONFIG.vipArrive;
        for (let i = 0; i < cfg.notesHz.length; i += 1) {
          const noteHz = cfg.notesHz[i]! * basePitch;
          const offset = i * cfg.stepSec;
          const dur = cfg.durationsSec[i]!;
          this.host.playTone(
            ctx,
            'triangle',
            noteHz,
            noteHz,
            now + offset,
            dur,
            cfg.mainGain * volScale,
            'sfx',
            cfg.lowpassHz,
            pan,
            cfg.reverbSend,
          );
          this.host.playTone(
            ctx,
            'sine',
            noteHz * cfg.shimmerRatio,
            noteHz * cfg.shimmerRatio,
            now + offset + 0.008,
            dur * 0.78,
            cfg.shimmerGain * volScale,
            'sfx',
            cfg.lowpassHz,
            pan,
            cfg.reverbSend,
          );
        }
        break;
      }
      case 'critic_arrive': {
        // Crisp silver table bell + dignified low-mid timpani/marimba glide
        const cfg = KITCHEN_SFX_CONFIG.criticArrive;
        const bellHz = cfg.bellFundamentalHz * basePitch;
        this.host.playTone(
          ctx,
          'sine',
          bellHz,
          bellHz,
          now,
          cfg.bellDurationSec,
          cfg.bellGain * volScale,
          'sfx',
          cfg.bellLowpassHz,
          pan,
          cfg.reverbSend,
        );
        this.host.playTone(
          ctx,
          'sine',
          bellHz * cfg.bellOvertoneRatio,
          bellHz * cfg.bellOvertoneRatio,
          now + 0.004,
          cfg.bellOvertoneDurationSec,
          cfg.bellOvertoneGain * volScale,
          'sfx',
          cfg.bellLowpassHz,
          pan,
          cfg.reverbSend,
        );
        this.host.playTone(
          ctx,
          'triangle',
          cfg.timpaniStartHz * basePitch,
          cfg.timpaniEndHz * basePitch,
          now + cfg.glideOffsetSec,
          cfg.timpaniDurationSec,
          cfg.timpaniGain * volScale,
          'sfx',
          cfg.timpaniLowpassHz,
          pan,
          cfg.reverbSend,
        );
        this.host.playTone(
          ctx,
          'triangle',
          cfg.marimbaStartHz * basePitch,
          cfg.marimbaEndHz * basePitch,
          now + cfg.glideOffsetSec + 0.018,
          cfg.marimbaDurationSec,
          cfg.marimbaGain * volScale,
          'sfx',
          cfg.marimbaLowpassHz,
          pan,
          cfg.reverbSend,
        );
        break;
      }
      case 'critic_praise': {
        // Warm resolving major-9th praise chord when Gourmet Critic completes review
        const cfg = KITCHEN_SFX_CONFIG.criticPraise;
        this.host.duckBgm(cfg.duckRatio, cfg.duckHoldSec);
        for (let i = 0; i < cfg.notesHz.length; i += 1) {
          const noteHz = cfg.notesHz[i]! * basePitch;
          const isTop = i >= cfg.notesHz.length - 2;
          const offset = i * cfg.stepSec;
          const dur = isTop ? cfg.topDurationSec : cfg.baseDurationSec;
          this.host.playTone(
            ctx,
            isTop ? 'sine' : 'triangle',
            noteHz,
            noteHz,
            now + offset,
            dur,
            cfg.mainGain * volScale,
            'sfx',
            cfg.lowpassHz,
            (i - 2) * 0.06,
            cfg.reverbSend,
          );
          if (isTop) {
            this.host.playTone(
              ctx,
              'sine',
              noteHz * 2,
              noteHz * 2,
              now + offset + 0.014,
              dur * 0.72,
              cfg.sparkleGain * volScale,
              'sfx',
              cfg.lowpassHz + 800,
              (2 - i) * 0.06,
              cfg.reverbSend,
            );
          }
        }
        break;
      }
      case 'skill_upgrade': {
        // Ascending major-pentatonic confirmation chime (up to 7 steps, resets after 1.8s idle)
        const cfg = KITCHEN_SFX_CONFIG.skillTreeCombo;
        const ladderMult = this.advanceSkillUpgradePitch(now);
        const startHz = cfg.baseFreqHz * basePitch * ladderMult;
        const endHz = startHz * cfg.glideRatio;
        this.host.playTone(
          ctx,
          'triangle',
          startHz,
          endHz,
          now,
          cfg.durationSec,
          cfg.peakGain * volScale,
          'sfx',
          cfg.lowpassHz,
          0,
          cfg.reverbSend,
        );
        this.host.playTone(
          ctx,
          'sine',
          startHz * cfg.overtoneRatio,
          endHz * cfg.overtoneRatio,
          now + cfg.overtoneOffsetSec,
          cfg.overtoneDurationSec,
          cfg.overtoneGain * volScale,
          'sfx',
          cfg.lowpassHz + 400,
          0,
          cfg.reverbSend,
        );
        break;
      }
      case 'recipe_star_up': {
        // Warm lively marimba + wind-chime ascending 3-note celebration
        const cfg = KITCHEN_SFX_CONFIG.recipeStarUp;
        this.host.duckBgm(cfg.duckRatio, cfg.duckHoldSec);
        for (let i = 0; i < cfg.notesHz.length; i += 1) {
          const noteHz = cfg.notesHz[i]! * basePitch;
          const offset = i * cfg.stepSec;
          const dur = cfg.durationsSec[i]!;
          this.host.playTone(
            ctx,
            'triangle',
            noteHz,
            noteHz,
            now + offset,
            dur,
            cfg.mainGain * volScale,
            'sfx',
            cfg.lowpassHz,
            (i - 1) * 0.08,
            cfg.reverbSend,
          );
          this.host.playTone(
            ctx,
            'sine',
            noteHz * 2,
            noteHz * 2,
            now + offset + 0.012,
            dur * 0.8,
            cfg.chimeGain * volScale,
            'sfx',
            cfg.lowpassHz + 900,
            (1 - i) * 0.08,
            cfg.reverbSend,
          );
        }
        break;
      }
      case 'weapon_star_up': {
        // Forged metallic harmonic ping + heroic ascending 3-note motif
        const cfg = KITCHEN_SFX_CONFIG.weaponStarUp;
        this.host.duckBgm(cfg.duckRatio, cfg.duckHoldSec);
        this.host.playNoiseBurst(
          ctx,
          now,
          cfg.sparkNoiseDurationSec,
          cfg.sparkNoiseGain * volScale,
          'highpass',
          cfg.sparkNoiseStartHz,
          cfg.sparkNoiseEndHz,
          cfg.sparkNoiseQ,
          pan,
        );
        this.host.playTone(
          ctx,
          'sine',
          cfg.anvilFreqHz * basePitch,
          cfg.anvilFreqHz * basePitch,
          now,
          cfg.anvilDurationSec,
          cfg.anvilGain * volScale,
          'sfx',
          cfg.lowpassHz + 800,
          pan,
          cfg.reverbSend,
        );
        this.host.playTone(
          ctx,
          'sine',
          cfg.anvilFreqHz * cfg.anvilPartialRatio * basePitch,
          cfg.anvilFreqHz * cfg.anvilPartialRatio * basePitch,
          now + 0.005,
          cfg.anvilDurationSec * 0.8,
          cfg.anvilPartialGain * volScale,
          'sfx',
          cfg.lowpassHz + 1000,
          pan,
          cfg.reverbSend,
        );
        for (let i = 0; i < cfg.motifNotesHz.length; i += 1) {
          const noteHz = cfg.motifNotesHz[i]! * basePitch;
          const offset = cfg.motifOffsetSec + i * cfg.motifStepSec;
          const dur = cfg.motifDurationsSec[i]!;
          this.host.playTone(
            ctx,
            'triangle',
            noteHz,
            noteHz,
            now + offset,
            dur,
            cfg.motifGain * volScale,
            'sfx',
            cfg.lowpassHz,
            (i - 1) * 0.08,
            cfg.reverbSend,
          );
        }
        break;
      }
      case 'curio_unlock': {
        // Translucent sparkling crystal arpeggio chord for Trophy unlock / set bonus activation
        const cfg = KITCHEN_SFX_CONFIG.curioUnlock;
        this.host.duckBgm(cfg.duckRatio, cfg.duckHoldSec);
        for (let i = 0; i < cfg.arpeggioNotesHz.length; i += 1) {
          const noteHz = cfg.arpeggioNotesHz[i]! * basePitch;
          const offset = i * cfg.stepSec;
          const dur = cfg.durationsSec[i]!;
          this.host.playTone(
            ctx,
            'sine',
            noteHz,
            noteHz,
            now + offset,
            dur,
            cfg.mainGain * volScale,
            'sfx',
            cfg.lowpassHz,
            (i - 1.5) * 0.08,
            cfg.reverbSend,
          );
          this.host.playTone(
            ctx,
            'triangle',
            noteHz * 1.5,
            noteHz * 1.5,
            now + offset + 0.01,
            dur * 0.72,
            cfg.shimmerGain * volScale,
            'sfx',
            cfg.lowpassHz,
            (1.5 - i) * 0.08,
            cfg.reverbSend,
          );
        }
        this.host.playTone(
          ctx,
          'sine',
          cfg.sparkleFreqHz * basePitch,
          cfg.sparkleFreqHz * basePitch,
          now + cfg.sparkleOffsetSec,
          cfg.sparkleDurationSec,
          cfg.sparkleGain * volScale,
          'sfx',
          cfg.lowpassHz + 400,
          0,
          cfg.reverbSend,
        );
        break;
      }
      case 'coin': {
        // Warm brass-marimba register chime with gentle capped +5-semitone lift (max ~880 Hz, never shrill)
        const p = humanize(0.025) * this.host.getComboPitchMultiplier('coin', now);
        this.host.playTone(
          ctx,
          'triangle',
          440 * p,
          554 * p,
          now,
          0.06,
          0.068 * volScale,
          'sfx',
          1450,
          pan,
          0.08,
        );
        this.host.playTone(
          ctx,
          'sine',
          554 * p,
          659 * p,
          now + 0.05,
          0.085,
          0.056 * volScale,
          'sfx',
          1550,
          pan,
          0.08,
        );
        break;
      }
      case 'upgrade': {
        this.host.duckBgm(0.42, 0.44);
        this.host.playTone(
          ctx,
          'triangle',
          440,
          554,
          now,
          0.085,
          0.1 * volScale,
          'sfx',
          1900,
          0,
          0.2,
        );
        this.host.playTone(
          ctx,
          'triangle',
          554,
          659,
          now + 0.075,
          0.085,
          0.1 * volScale,
          'sfx',
          2100,
          0,
          0.22,
        );
        this.host.playTone(
          ctx,
          'triangle',
          659,
          880,
          now + 0.15,
          0.19,
          0.11 * volScale,
          'sfx',
          2400,
          0,
          0.26,
        );
        break;
      }
      case 'achievement': {
        this.host.duckBgm(0.4, 0.55);
        this.host.playTone(
          ctx,
          'triangle',
          523,
          659,
          now,
          0.11,
          0.105 * volScale,
          'sfx',
          2000,
          0,
          0.24,
        );
        this.host.playTone(
          ctx,
          'triangle',
          659,
          784,
          now + 0.09,
          0.11,
          0.105 * volScale,
          'sfx',
          2200,
          0,
          0.24,
        );
        this.host.playTone(
          ctx,
          'triangle',
          784,
          1046,
          now + 0.18,
          0.24,
          0.12 * volScale,
          'sfx',
          2500,
          0,
          0.3,
        );
        break;
      }
      case 'ui_click': {
        const p = humanize(0.04);
        this.host.playTone(
          ctx,
          'triangle',
          580 * p,
          390 * p,
          now,
          0.038,
          0.048 * volScale,
          'sfx',
          1500,
          0,
        );
        break;
      }
      case 'ui_open': {
        this.host.playTone(
          ctx,
          'sine',
          420,
          680,
          now,
          0.085,
          0.05 * volScale,
          'sfx',
          1800,
          0,
          0.14,
        );
        break;
      }
      case 'ui_close': {
        this.host.playTone(
          ctx,
          'sine',
          560,
          360,
          now,
          0.07,
          0.044 * volScale,
          'sfx',
          1500,
          0,
          0.12,
        );
        break;
      }
      case 'result_victory': {
        // Triumphant heroic C-major brass & celesta settlement fanfare (~3.4s)
        // Covers Boss defeat slow-mo -> full-field loot vacuum -> settlement screen reveal.
        this.host.duckBgm(0.18, 2.8);
        const v = volScale;
        // Part 1 (0.00s - 0.80s): Boss kill slow-mo heroic rising fanfare (G4 -> C5 -> E5 -> G5) + warm C3 bass
        this.host.playTone(
          ctx,
          'triangle',
          130.81,
          130.81,
          now,
          0.72,
          0.065 * v,
          'sfx',
          720,
          -0.18,
          0.2,
        );
        this.host.playTone(
          ctx,
          'triangle',
          392.0,
          392.0,
          now,
          0.16,
          0.095 * v,
          'sfx',
          1800,
          -0.1,
          0.22,
        );
        this.host.playTone(
          ctx,
          'triangle',
          523.25,
          523.25,
          now + 0.15,
          0.16,
          0.1 * v,
          'sfx',
          2000,
          -0.05,
          0.22,
        );
        this.host.playTone(
          ctx,
          'triangle',
          659.25,
          659.25,
          now + 0.3,
          0.18,
          0.105 * v,
          'sfx',
          2200,
          0.05,
          0.24,
        );
        this.host.playTone(
          ctx,
          'triangle',
          783.99,
          783.99,
          now + 0.46,
          0.3,
          0.112 * v,
          'sfx',
          2450,
          0.1,
          0.26,
        );
        // Part 2 (0.80s - 1.88s): Soaring celebratory melody & sparkling celesta during loot vacuum
        // Warm F-major -> G-major progression underneath (F3 -> G3)
        this.host.playTone(
          ctx,
          'triangle',
          174.61,
          174.61,
          now + 0.78,
          0.54,
          0.065 * v,
          'sfx',
          820,
          -0.16,
          0.2,
        );
        this.host.playTone(
          ctx,
          'triangle',
          196.0,
          196.0,
          now + 1.32,
          0.56,
          0.07 * v,
          'sfx',
          900,
          0.16,
          0.22,
        );
        const part2Notes: ReadonlyArray<readonly [number, number, number, number]> = [
          [880.0, 0.78, 0.22, -0.08], // A5
          [783.99, 1.0, 0.18, 0.06], // G5
          [659.25, 1.18, 0.16, -0.06], // E5
          [698.46, 1.34, 0.16, 0.04], // F5
          [783.99, 1.5, 0.18, -0.04], // G5
          [880.0, 1.66, 0.14, 0.08], // A5
          [987.77, 1.78, 0.14, 0.12], // B5
        ];
        for (const [freq, offset, dur, notePan] of part2Notes) {
          this.host.playTone(
            ctx,
            'triangle',
            freq,
            freq,
            now + offset,
            dur,
            0.095 * v,
            'sfx',
            2500,
            notePan,
            0.24,
          );
          this.host.playTone(
            ctx,
            'sine',
            freq * 2,
            freq * 2,
            now + offset + 0.015,
            dur * 0.8,
            0.026 * v,
            'sfx',
            3600,
            -notePan,
            0.26,
          );
        }
        // Part 3 (1.92s - 3.40s): Grand resolving C-major settlement chord + celesta sparkle tail
        this.host.playTone(
          ctx,
          'triangle',
          130.81,
          130.81,
          now + 1.92,
          1.42,
          0.075 * v,
          'sfx',
          780,
          -0.2,
          0.24,
        );
        this.host.playTone(
          ctx,
          'triangle',
          261.63,
          261.63,
          now + 1.92,
          1.38,
          0.078 * v,
          'sfx',
          1200,
          -0.16,
          0.24,
        );
        this.host.playTone(
          ctx,
          'triangle',
          392.0,
          392.0,
          now + 1.92,
          1.36,
          0.072 * v,
          'sfx',
          1600,
          0.18,
          0.24,
        );
        this.host.playTone(
          ctx,
          'sine',
          659.25,
          659.25,
          now + 1.94,
          1.32,
          0.078 * v,
          'sfx',
          2400,
          -0.1,
          0.26,
        );
        this.host.playTone(
          ctx,
          'triangle',
          1046.5,
          1046.5,
          now + 1.94,
          1.4,
          0.108 * v,
          'sfx',
          3000,
          0.08,
          0.28,
        );
        // Sparkling celesta arpeggio tail (E6 -> G6 -> C7) while settlement screen is shown
        this.host.playTone(
          ctx,
          'sine',
          1318.51,
          1318.51,
          now + 2.28,
          0.52,
          0.036 * v,
          'sfx',
          3800,
          -0.16,
          0.28,
        );
        this.host.playTone(
          ctx,
          'sine',
          1567.98,
          1567.98,
          now + 2.48,
          0.58,
          0.038 * v,
          'sfx',
          4000,
          0.16,
          0.28,
        );
        this.host.playTone(
          ctx,
          'sine',
          2093.0,
          2093.0,
          now + 2.68,
          0.72,
          0.042 * v,
          'sfx',
          4200,
          0,
          0.3,
        );
        break;
      }
      case 'result_return': {
        // Warm cozy F-major tavern-return marimba & chime settlement cadence (~1.05s)
        this.host.duckBgm(0.25, 0.9);
        const v = volScale;
        this.host.playTone(
          ctx,
          'sine',
          523.25,
          523.25,
          now,
          0.13,
          0.085 * v,
          'sfx',
          2000,
          -0.1,
          0.2,
        );
        this.host.playTone(
          ctx,
          'sine',
          698.46,
          698.46,
          now + 0.11,
          0.13,
          0.09 * v,
          'sfx',
          2200,
          0.06,
          0.22,
        );
        this.host.playTone(
          ctx,
          'sine',
          880.0,
          880.0,
          now + 0.22,
          0.15,
          0.095 * v,
          'sfx',
          2400,
          -0.06,
          0.24,
        );
        this.host.playTone(
          ctx,
          'triangle',
          783.99,
          783.99,
          now + 0.36,
          0.11,
          0.075 * v,
          'sfx',
          2100,
          0.08,
          0.2,
        );
        // Resolving warm F-major triad + gentle bell sparkle
        this.host.playTone(
          ctx,
          'triangle',
          349.23,
          349.23,
          now + 0.47,
          0.56,
          0.07 * v,
          'sfx',
          1200,
          -0.18,
          0.22,
        );
        this.host.playTone(
          ctx,
          'sine',
          523.25,
          523.25,
          now + 0.48,
          0.54,
          0.068 * v,
          'sfx',
          1800,
          0.18,
          0.22,
        );
        this.host.playTone(
          ctx,
          'sine',
          698.46,
          698.46,
          now + 0.48,
          0.58,
          0.09 * v,
          'sfx',
          2400,
          0,
          0.26,
        );
        this.host.playTone(
          ctx,
          'sine',
          1396.91,
          1396.91,
          now + 0.5,
          0.3,
          0.026 * v,
          'sfx',
          3200,
          0.12,
          0.26,
        );
        break;
      }
    }
  }
}
