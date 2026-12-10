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

/** Maps each equipped weapon to its tailored swing foley sound. */
export function getWeaponSwingSfx(weaponId?: string): SfxKind {
  switch (weaponId) {
    case 'butcher_cleaver':
      return 'swing_heavy';
    case 'twin_whisks':
      return 'swing_light';
    case 'skewer_lance':
      return 'swing_thrust';
    case 'cast_iron_wok':
      return 'swing_wok';
    case 'starlight_ladle':
      return 'swing_starlight';
    default:
      return 'swing';
  }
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

  play(kind: CombatSfxKind, params: SfxPlayParams): void {
    const { ctx, now, pan, basePitch, volScale, humanize, gainHuman, filterHuman } = params;
    switch (kind) {
      case 'swing': {
        const p = humanize();
        const f = filterHuman();
        const g = gainHuman();
        this.host.playTone(
          ctx,
          'triangle',
          320 * p,
          140 * p,
          now,
          0.07,
          0.055 * g,
          'sfx',
          980 * f,
          pan,
          0,
          'combatPlayer',
        );
        this.host.playNoiseBurst(
          ctx,
          now,
          0.085,
          0.075 * g,
          'bandpass',
          1350 * p * f,
          420 * p * f,
          1.4,
          pan,
          'sfx',
          'combatPlayer',
        );
        break;
      }
      case 'swing_heavy': {
        const p = humanize();
        const f = filterHuman();
        const g = gainHuman();
        // Weighty low cleaver air-cleave + subtle metallic blade ring
        this.host.playTone(
          ctx,
          'triangle',
          195 * p,
          78 * p,
          now,
          0.11,
          0.085 * g,
          'sfx',
          640 * f,
          pan,
          0,
          'combatPlayer',
        );
        this.host.playNoiseBurst(
          ctx,
          now,
          0.125,
          0.095 * g,
          'bandpass',
          780 * p * f,
          240 * p * f,
          1.2,
          pan,
          'sfx',
          'combatPlayer',
        );
        this.host.playTone(
          ctx,
          'sine',
          640 * p,
          420 * p,
          now + 0.012,
          0.06,
          0.028 * g,
          'sfx',
          1800 * f,
          pan,
          0,
          'combatPlayer',
        );
        break;
      }
      case 'swing_light': {
        const p = humanize();
        const f = filterHuman();
        const g = gainHuman();
        // Crisp high-velocity double-whip for Gale Twin Whisks
        this.host.playNoiseBurst(
          ctx,
          now,
          0.055,
          0.065 * g,
          'bandpass',
          2250 * p * f,
          920 * p * f,
          1.8,
          pan,
          'sfx',
          'combatPlayer',
        );
        this.host.playTone(
          ctx,
          'sine',
          520 * p,
          280 * p,
          now,
          0.045,
          0.038 * g,
          'sfx',
          1800 * f,
          pan,
          0,
          'combatPlayer',
        );
        break;
      }
      case 'swing_thrust': {
        const p = humanize();
        const f = filterHuman();
        const g = gainHuman();
        // Piercing lance air-stab hiss + sharp metallic tip ping
        this.host.playNoiseBurst(
          ctx,
          now,
          0.075,
          0.085 * g,
          'bandpass',
          2600 * p * f,
          1150 * p * f,
          2.2,
          pan,
          'sfx',
          'combatPlayer',
        );
        this.host.playTone(
          ctx,
          'triangle',
          460 * p,
          840 * p,
          now,
          0.055,
          0.045 * g,
          'sfx',
          2400 * f,
          pan,
          0,
          'combatPlayer',
        );
        break;
      }
      case 'swing_wok': {
        const p = humanize();
        const f = filterHuman();
        const g = gainHuman();
        // Resonant cast-iron 360° whoosh + wok flame sizzle
        this.host.playTone(
          ctx,
          'triangle',
          240 * p,
          115 * p,
          now,
          0.12,
          0.075 * g,
          'sfx',
          720 * f,
          pan,
          0,
          'combatPlayer',
        );
        this.host.playNoiseBurst(
          ctx,
          now,
          0.13,
          0.085 * g,
          'bandpass',
          1100 * p * f,
          460 * p * f,
          1.1,
          pan,
          'sfx',
          'combatPlayer',
        );
        this.host.playTone(
          ctx,
          'sine',
          510 * p,
          470 * p,
          now + 0.01,
          0.09,
          0.032 * g,
          'sfx',
          1500 * f,
          pan,
          0.18,
          'combatPlayer',
        );
        break;
      }
      case 'swing_starlight': {
        const p = humanize();
        const f = filterHuman();
        const g = gainHuman();
        // Airy ladle sweep + crystalline starlight chime overtone
        this.host.playNoiseBurst(
          ctx,
          now,
          0.085,
          0.065 * g,
          'bandpass',
          1550 * p * f,
          620 * p * f,
          1.5,
          pan,
          'sfx',
          'combatPlayer',
        );
        this.host.playTone(
          ctx,
          'sine',
          880 * p,
          1180 * p,
          now + 0.01,
          0.09,
          0.042 * g,
          'sfx',
          3200 * f,
          pan,
          0.25,
          'combatPlayer',
        );
        break;
      }
      case 'hit': {
        const p = humanize();
        const f = filterHuman();
        const g = gainHuman();
        this.host.playTone(
          ctx,
          'triangle',
          225 * p,
          88 * p,
          now,
          0.065,
          0.085 * g,
          'sfx',
          720 * f,
          pan,
          0,
          'combatPlayer',
        );
        this.host.playTone(
          ctx,
          'sine',
          140 * p,
          62 * p,
          now,
          0.06,
          0.075 * g,
          'sfx',
          480 * f,
          pan,
          0,
          'combatPlayer',
        );
        this.host.playNoiseBurst(
          ctx,
          now,
          0.045,
          0.08 * g,
          'bandpass',
          1500 * p * f,
          750 * f,
          0.9,
          pan,
          'sfx',
          'combatPlayer',
        );
        break;
      }
      case 'crit': {
        const p = humanize(0.05);
        const g = gainHuman();
        this.host.playTone(
          ctx,
          'triangle',
          260 * p,
          95 * p,
          now,
          0.085,
          0.11 * g,
          'sfx',
          1100,
          pan,
        );
        this.host.playTone(
          ctx,
          'sine',
          920 * p,
          1380 * p,
          now + 0.01,
          0.12,
          0.08 * g,
          'sfx',
          3200,
          pan,
          0.25,
        );
        this.host.playNoiseBurst(ctx, now, 0.055, 0.12 * g, 'bandpass', 2400 * p, 1100, 1.1, pan);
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
        );
        this.host.playNoiseBurst(ctx, now, 0.05, 0.065 * g, 'bandpass', 1800 * p, 900, 1.2, pan);
        break;
      }
      case 'kill_squish': {
        const p = humanize(0.03) * this.host.getComboPitchMultiplier('kill', now);
        const g = gainHuman();
        this.host.playTone(ctx, 'sine', 260 * p, 540 * p, now, 0.085, 0.095 * g, 'sfx', 1600, pan);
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
        );
        this.host.playNoiseBurst(ctx, now, 0.07, 0.08 * g, 'bandpass', 950 * p, 2200 * p, 2.0, pan);
        break;
      }
      case 'kill_crunch': {
        const p = humanize(0.03) * this.host.getComboPitchMultiplier('kill', now);
        const g = gainHuman();
        this.host.playTone(ctx, 'triangle', 340 * p, 120 * p, now, 0.09, 0.1 * g, 'sfx', 1500, pan);
        this.host.playNoiseBurst(ctx, now, 0.075, 0.115 * g, 'bandpass', 2500 * p, 950, 1.4, pan);
        this.host.playNoiseBurst(
          ctx,
          now + 0.032,
          0.05,
          0.075 * g,
          'bandpass',
          2900 * p,
          1600,
          1.1,
          pan,
        );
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
        );
        this.host.playNoiseBurst(ctx, now, 0.11, 0.09 * g, 'bandpass', 1500 * p, 520, 1.7, pan);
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
        );
        this.host.playNoiseBurst(
          ctx,
          now + 0.012,
          0.03,
          0.06 * g,
          'bandpass',
          2000,
          1400,
          1.0,
          pan,
        );
        break;
      }
      case 'pickup': {
        const p = humanize(0.02) * this.host.getComboPitchMultiplier('pickup', now);
        const g = gainHuman();
        this.host.playTone(
          ctx,
          'sine',
          620 * p,
          920 * p,
          now,
          0.075,
          0.085 * g,
          'sfx',
          2600,
          pan,
          0.2,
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
          1400,
          620,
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
        // Crisp crystalline / iron-apron parry ring + ascending chime shimmer
        this.host.playTone(
          ctx,
          'triangle',
          1180 * p,
          1640 * p,
          now,
          0.14,
          0.135 * volScale,
          'sfx',
          4200,
          pan,
          0.28,
          'threatAlert',
        );
        this.host.playTone(
          ctx,
          'sine',
          1760 * p,
          2120 * p,
          now + 0.02,
          0.16,
          0.095 * volScale,
          'sfx',
          4800,
          pan,
          0.32,
          'threatAlert',
        );
        this.host.playNoiseBurst(
          ctx,
          now,
          0.055,
          0.095 * volScale,
          'highpass',
          2400,
          1400,
          1.4,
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
        // Secondary crisp electric snap crackle
        this.host.playNoiseBurst(
          ctx,
          now,
          0.09,
          0.09 * volScale,
          'bandpass',
          2800 * p,
          1200,
          1.5,
          pan,
        );
        this.host.playNoiseBurst(
          ctx,
          now + 0.032,
          0.045,
          0.055 * volScale,
          'bandpass',
          3600 * p,
          1800,
          1.8,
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
          550,
          1600,
          1.3,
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
