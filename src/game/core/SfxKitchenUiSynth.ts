import type { SfxPlayParams, SfxSynthHost } from './SoundManager';

export type KitchenUiSfxKind =
  | 'ingredient_plop'
  | 'cook_complete'
  | 'season'
  | 'ember_stoke'
  | 'coin'
  | 'upgrade'
  | 'achievement'
  | 'ui_click'
  | 'ui_open'
  | 'ui_close'
  | 'result_victory'
  | 'result_return';

/**
 * Procedural synthesizer for kitchen cooking/seasoning/stoking, coins/upgrades,
 * achievements/curios, UI interactions, and run settlement fanfares.
 */
export class SfxKitchenUiSynth {
  private readonly host: SfxSynthHost;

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

  play(kind: KitchenUiSfxKind, params: SfxPlayParams): void {
    const { ctx, now, pan, basePitch, volScale, rawPitchScale, humanize, gainHuman } = params;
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
      case 'cook_complete': {
        // Warm cozy kitchen chime kept strictly in mellow mid-register (no shrill upper harmonics)
        this.host.playTone(
          ctx,
          'sine',
          440 * basePitch,
          587 * basePitch,
          now,
          0.11,
          0.078 * volScale,
          'sfx',
          1550,
          pan,
          0.12,
        );
        this.host.playTone(
          ctx,
          'sine',
          587 * basePitch,
          784 * basePitch,
          now + 0.085,
          0.14,
          0.068 * volScale,
          'sfx',
          1650,
          pan,
          0.14,
        );
        break;
      }
      case 'season': {
        // Gentle spice-shaker sprinkle + soft warm wooden tap (never ducks BGM or escalates pitch)
        const p = humanize(0.03);
        this.host.playNoiseBurst(
          ctx,
          now,
          0.048,
          0.042 * volScale,
          'bandpass',
          1150 * p,
          720,
          1.3,
          pan,
        );
        this.host.playTone(
          ctx,
          'triangle',
          440 * p,
          523 * p,
          now + 0.015,
          0.065,
          0.046 * volScale,
          'sfx',
          1300,
          pan,
          0.06,
        );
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
