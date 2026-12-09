import type { Locale } from '@/data';
import type { InteractableKind } from '@/game/core';

interface IconProps {
  readonly className?: string;
}

const INK = '#2b1507';

/**
 * Hand-inked multi-tone SVG icons for mobile touch action buttons,
 * replacing OS emojis with cohesive cozy-fantasy artwork.
 */
export function TouchInteractIcon({
  kind,
  className = 'h-6 w-6',
}: {
  readonly kind: InteractableKind | null;
  readonly className?: string;
}) {
  switch (kind) {
    case 'dungeon_portal':
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none" aria-hidden="true">
          {/* Carved stone archway */}
          <path
            d="M5 24V13a9 9 0 0 1 18 0v11h-4.2V13.5a4.8 4.8 0 0 0-9.6 0V24H5Z"
            fill="#e7d7bf"
            stroke={INK}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          {/* Arcane portal inner glow */}
          <path
            d="M9.4 24V13.6a4.6 4.6 0 0 1 9.2 0V24H9.4Z"
            fill="#a78bfa"
            fillOpacity="0.88"
            stroke={INK}
            strokeWidth="1.4"
          />
          {/* Inner portal shimmer */}
          <path
            d="M14 11.4l1.1 2.7 2.7 1.1-2.7 1.1-1.1 2.7-1.1-2.7-2.7-1.1 2.7-1.1 1.1-2.7Z"
            fill="#fef9c3"
          />
          {/* Keystone highlight */}
          <path d="M12.5 4.4h3l-.5 3h-2l-.5-3Z" fill="#fde68a" stroke={INK} strokeWidth="1.3" />
        </svg>
      );

    case 'cauldron':
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none" aria-hidden="true">
          {/* Rising steam wisps */}
          <path
            d="M10.5 7.5c0-1.5 1.4-2 1.4-3.5M14.5 6.8c0-1.4 1.3-2 1.3-3.4M18 8c0-1.2 1-1.7 1-3"
            stroke="#fef3c7"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          {/* Side handles */}
          <path
            d="M6.4 13.5c-1.8 0-2.6 1.2-2.2 2.6.3 1.1 1.3 1.7 2.5 1.7M21.6 13.5c1.8 0 2.6 1.2 2.2 2.6-.3 1.1-1.3 1.7-2.5 1.7"
            stroke={INK}
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Cast-iron pot body */}
          <path
            d="M6.5 12h15c.7 6.5-1.9 11.8-7.5 11.8S5.8 18.5 6.5 12Z"
            fill="#57534e"
            stroke={INK}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          {/* Golden simmering broth rim */}
          <ellipse
            cx="14"
            cy="11.6"
            rx="8.2"
            ry="2.5"
            fill="#fbbf24"
            stroke={INK}
            strokeWidth="1.8"
          />
          <circle cx="11.5" cy="11.3" r="1.1" fill="#fef9c3" />
          <circle cx="16.2" cy="11.8" r="0.85" fill="#fef9c3" />
          {/* Pot highlight */}
          <path
            d="M9.3 16c.3 2.5 1.3 4.3 2.7 5.2"
            stroke="#d6d3d1"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'serving_counter':
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none" aria-hidden="true">
          {/* Cloche top knob */}
          <circle cx="14" cy="7.2" r="2.2" fill="#fde047" stroke={INK} strokeWidth="1.7" />
          {/* Gleaming dome cover */}
          <path
            d="M5.2 19.2a8.8 8.8 0 0 1 17.6 0H5.2Z"
            fill="#fef3c7"
            stroke={INK}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          {/* Specular gleam arc */}
          <path
            d="M9 15.2a5.8 5.8 0 0 1 4.2-3.4"
            stroke="#ffffff"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Serving platter base */}
          <rect
            x="3.4"
            y="19"
            width="21.2"
            height="3.4"
            rx="1.7"
            fill="#f59e0b"
            stroke={INK}
            strokeWidth="1.8"
          />
          {/* Sparkle */}
          <path
            d="M22.2 6.8l.7 1.7 1.7.7-1.7.7-.7 1.7-.7-1.7-1.7-.7 1.7-.7.7-1.7Z"
            fill="#fef08a"
          />
        </svg>
      );

    case 'recipe_book':
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none" aria-hidden="true">
          {/* Leather cover */}
          <path
            d="M3.8 8.4c3.4-.9 7-.5 10.2 1.2 3.2-1.7 6.8-2.1 10.2-1.2v13.2c-3.4-.9-7-.4-10.2 1.3-3.2-1.7-6.8-2.2-10.2-1.3V8.4Z"
            fill="#92400e"
            stroke={INK}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          {/* Open parchment pages */}
          <path
            d="M5.4 7.4c3-.7 6.1-.2 8.6 1.4 2.5-1.6 5.6-2.1 8.6-1.4v12.1c-3-.7-6.1-.2-8.6 1.4-2.5-1.6-5.6-2.1-8.6-1.4V7.4Z"
            fill="#fef7e0"
            stroke={INK}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M14 8.8v12.1" stroke={INK} strokeWidth="1.6" />
          {/* Text lines */}
          <path
            d="M7.6 11.5h4M7.6 14.4h3.5M16.4 11.5h4M16.4 14.4h3.5"
            stroke="#9a6735"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          {/* Crimson bookmark ribbon */}
          <path
            d="M17.5 18.6v5.2l1.6-1.3 1.6 1.3v-5.2"
            fill="#e11d48"
            stroke={INK}
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'skill_tree':
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none" aria-hidden="true">
          {/* Unrolled parchment scroll */}
          <rect
            x="6.2"
            y="5.2"
            width="15.6"
            height="17.6"
            rx="2.6"
            fill="#fef3c7"
            stroke={INK}
            strokeWidth="1.9"
          />
          {/* Top & bottom wooden scroll rollers */}
          <rect
            x="4.2"
            y="4"
            width="19.6"
            height="3.4"
            rx="1.7"
            fill="#d97706"
            stroke={INK}
            strokeWidth="1.7"
          />
          <rect
            x="4.2"
            y="20.6"
            width="19.6"
            height="3.4"
            rx="1.7"
            fill="#d97706"
            stroke={INK}
            strokeWidth="1.7"
          />
          {/* Four-point flame/skill crest */}
          <path
            d="M14 9.2l1.4 3.4 3.4 1.4-3.4 1.4-1.4 3.4-1.4-3.4-3.4-1.4 3.4-1.4 1.4-3.4Z"
            fill="#f59e0b"
            stroke={INK}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <circle cx="14" cy="14" r="1.2" fill="#fffbeb" />
        </svg>
      );

    case 'weapon_rack':
      return <TouchSlashIcon className={className} />;

    case 'trophy_cabinet':
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none" aria-hidden="true">
          {/* Handles */}
          <path
            d="M8.5 7.5H5.8a2.5 2.5 0 0 0 0 5h2.9M19.5 7.5h2.7a2.5 2.5 0 0 1 0 5h-2.9"
            stroke="#fde047"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          {/* Goblet cup */}
          <path
            d="M8.2 5.4h11.6v5.2a5.8 5.8 0 0 1-11.6 0V5.4Z"
            fill="#fbbf24"
            stroke={INK}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          {/* Stem & pedestal */}
          <path d="M14 16.4v4.2" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
          <path
            d="M9.2 22.8h9.6l-1.2-2.6h-7.2l-1.2 2.6Z"
            fill="#f59e0b"
            stroke={INK}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Gleam */}
          <path d="M11 8v3.4" stroke="#fffbeb" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'seasoning_station':
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none" aria-hidden="true">
          {/* Cork stopper */}
          <rect
            x="11.2"
            y="4.2"
            width="5.6"
            height="3.4"
            rx="1.2"
            fill="#d97706"
            stroke={INK}
            strokeWidth="1.6"
          />
          {/* Spice vial */}
          <path
            d="M11 7.6h6l2.8 4.4v8.2a3.2 3.2 0 0 1-3.2 3.2h-5.2a3.2 3.2 0 0 1-3.2-3.2V12L11 7.6Z"
            fill="#e9d5ff"
            stroke={INK}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          {/* Magic violet spice fill */}
          <path
            d="M9.1 14.5h9.8v5.5a2.3 2.3 0 0 1-2.3 2.3h-5.2a2.3 2.3 0 0 1-2.3-2.3v-5.5Z"
            fill="#a855f7"
          />
          {/* Highlight & sparkles */}
          <path d="M11 12.6v6.4" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="22" cy="8.5" r="1.2" fill="#fef08a" />
          <circle cx="6.2" cy="9.4" r="1" fill="#e9d5ff" />
        </svg>
      );

    case 'kitchen_exit':
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none" aria-hidden="true">
          {/* Warm tavern door frame */}
          <path
            d="M7 23.2V11.2a7 7 0 0 1 14 0v12H7Z"
            fill="#fde68a"
            stroke={INK}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          {/* Return arrow */}
          <path
            d="M16.8 14.6h-6.2m0 0 2.6-2.6m-2.6 2.6 2.6 2.6"
            stroke={INK}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'quest_board':
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none" aria-hidden="true">
          <rect
            x="5.4"
            y="6"
            width="17.2"
            height="17.4"
            rx="2.6"
            fill="#fef3c7"
            stroke={INK}
            strokeWidth="1.9"
          />
          <circle cx="14" cy="6.2" r="2.2" fill="#e11d48" stroke={INK} strokeWidth="1.5" />
          <path d="M14 11v5.2" stroke={INK} strokeWidth="2.3" strokeLinecap="round" />
          <circle cx="14" cy="19.6" r="1.4" fill={INK} />
        </svg>
      );

    default:
      // Universal hand-inked action spark emblem (no OS emoji)
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none" aria-hidden="true">
          <circle
            cx="14"
            cy="14"
            r="9.5"
            stroke="#fef3c7"
            strokeOpacity="0.65"
            strokeWidth="1.4"
            strokeDasharray="3.2 2.8"
          />
          <path
            d="M14 5.6l2.1 5.9 5.9 2.5-5.9 2.5-2.1 5.9-2.1-5.9-5.9-2.5 5.9-2.5L14 5.6Z"
            fill="#fef08a"
            stroke={INK}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="14" cy="14" r="1.8" fill="#ffffff" />
        </svg>
      );
  }
}

/**
 * Hand-inked Chef's Cleaver + slash arc icon for the manual attack button.
 */
export function TouchSlashIcon({ className = 'h-7 w-7' }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" className={className} fill="none" aria-hidden="true">
      {/* Motion slash arc */}
      <path
        d="M5.2 19.6c-1.3-5.2 1.2-11 6.3-13.5"
        stroke="#fef08a"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      {/* Cleaver wooden handle */}
      <path
        d="M7.2 21.8 11.8 17.2l2.3 2.3-4.6 4.6a1.6 1.6 0 0 1-2.3 0 1.6 1.6 0 0 1 0-2.3Z"
        fill="#b45309"
        stroke={INK}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* Wide steel cleaver blade */}
      <path
        d="M11.6 14.5 18.8 7.3a1.4 1.4 0 0 1 2 0l3.7 3.7a1.6 1.6 0 0 1 0 2.3l-7.8 7.8-5.1-6.6Z"
        fill="#f8fafc"
        stroke={INK}
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      {/* Blade bevel sheen */}
      <path d="M15.4 13.8 20.1 9.1" stroke="#cbd5e1" strokeWidth="1.6" strokeLinecap="round" />
      {/* Classic cleaver hanging hole */}
      <circle cx="20.4" cy="11.8" r="1.15" fill={INK} />
    </svg>
  );
}

/**
 * Concise 2-char Chinese / 1-word English label matching the nearby station.
 */
export function getTouchInteractLabel(
  kind: InteractableKind | null,
  locale: Locale = 'zh',
  rushActive: boolean = false,
): string {
  if (locale === 'en') {
    switch (kind) {
      case 'dungeon_portal':
        return 'Enter';
      case 'cauldron':
        return rushActive ? 'Stoke' : 'Ignite';
      case 'serving_counter':
        return 'Serve';
      case 'recipe_book':
        return 'Book';
      case 'skill_tree':
        return 'Skill';
      case 'weapon_rack':
        return 'Gear';
      case 'trophy_cabinet':
        return 'Relic';
      case 'seasoning_station':
        return 'Spice';
      case 'kitchen_exit':
        return 'Exit';
      case 'quest_board':
        return 'Quest';
      default:
        return 'Use';
    }
  }

  switch (kind) {
    case 'dungeon_portal':
      return '出征';
    case 'cauldron':
      return rushActive ? '添炭' : '旺火';
    case 'serving_counter':
      return '上菜';
    case 'recipe_book':
      return '菜谱';
    case 'skill_tree':
      return '技能';
    case 'weapon_rack':
      return '兵器';
    case 'trophy_cabinet':
      return '奇珍';
    case 'seasoning_station':
      return '调味';
    case 'kitchen_exit':
      return '回厨';
    case 'quest_board':
      return '委托';
    default:
      return '交互';
  }
}
