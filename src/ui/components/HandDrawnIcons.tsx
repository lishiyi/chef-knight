import type { BlessingCategory, BlessingSynergyId } from '@/data';

export interface HandDrawnIconProps {
  readonly className?: string;
}

const INK = '#2b1b12';
const SW = '2.1';

/**
 * Unified hand-drawn cel-shaded inline SVG icon library.
 * All icons share a 24x24 viewBox, thick dark-brown ink outline (#2b1b12, strokeWidth 2.1),
 * saturated two-tone fills, and crisp bright highlights for 100% OS-consistent rendering.
 */

/* ─────────────────────────── Minimap Room Icons ─────────────────────────── */

/** Main Hub room: crossed spatula & cleaver over a warm hearth glow. */
export function RoomHubIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="7.5" fill="#fef3c7" fillOpacity="0.22" />
      {/* Left-to-right spatula */}
      <path d="M5.5 18.5 13 11" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />
      <path d="M5.5 18.5 13 11" stroke="#d97706" strokeWidth="1.5" strokeLinecap="round" />
      <path
        d="M12.2 7.2 15.8 3.6a1.4 1.4 0 0 1 2 0l2.6 2.6a1.4 1.4 0 0 1 0 2l-3.6 3.6-4.6-4.6Z"
        fill="#f8fafc"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Right-to-left cleaver */}
      <path d="M18.5 18.5 11 11" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />
      <path d="M18.5 18.5 11 11" stroke="#b45309" strokeWidth="1.5" strokeLinecap="round" />
      <path
        d="M3.6 6.2a1.4 1.4 0 0 1 0-2l2.6-2.6a1.4 1.4 0 0 1 2 0l3.6 3.6-4.6 4.6-3.6-3.6Z"
        fill="#fde68a"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M14.8 6.4 17 8.6" stroke="#ffffff" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

/** Treasure room: chunky golden-trimmed wooden chest. */
export function RoomTreasureIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <rect
        x="3.5"
        y="9.5"
        width="17"
        height="10"
        rx="2.4"
        fill="#c26d2d"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M3.5 10.2C3.5 6.8 6.2 4.8 12 4.8s8.5 2 8.5 5.4v1.3h-17v-1.3Z"
        fill="#f59e0b"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M6.8 7.3h4.2" stroke="#fffbeb" strokeWidth="1.4" strokeLinecap="round" />
      <rect
        x="9.8"
        y="9.8"
        width="4.4"
        height="4.6"
        rx="1.1"
        fill="#fde047"
        stroke={INK}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Curio room: enchanted potion bottle with a golden sparkle star. */
export function RoomCurioIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M9.5 4h5v2.6l4 4.8a5.6 5.6 0 0 1-4.3 9.1H9.8a5.6 5.6 0 0 1-4.3-9.1l4-4.8V4Z"
        fill="#a855f7"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M7.6 14.2c1.8-.9 3.6.7 5.5 0 1.4-.5 2.5-.3 3.4.3a4 4 0 0 1-3.1 4.2h-3.6a4 4 0 0 1-2.2-4.5Z"
        fill="#38bdf8"
      />
      <path d="M8.5 3.6h7" stroke={INK} strokeWidth={SW} strokeLinecap="round" />
      <path
        d="M8.4 12.6c.4-1.2 1.2-2.2 2.2-2.8"
        stroke="#f5f3ff"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M18.6 3.2l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8Z"
        fill="#fde047"
        stroke={INK}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Monster Lair room: golden-crowned beast horns emblem. */
export function RoomLairIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      {/* Curved beast horns */}
      <path
        d="M6.4 11.2C3.6 9.8 2.8 6.4 4.5 3.8c1.1 2.2 2.8 3.2 4.8 3.4"
        fill="#fef3c7"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M17.6 11.2c2.8-1.4 3.6-4.8 1.9-7.4-1.1 2.2-2.8 3.2-4.8 3.4"
        fill="#fef3c7"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Beast head */}
      <path
        d="M6.5 11.4c0-3 2.4-4.8 5.5-4.8s5.5 1.8 5.5 4.8c0 3.6-2.3 7.6-5.5 7.6s-5.5-4-5.5-7.6Z"
        fill="#ef4444"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Mini gold crown */}
      <path
        d="M8.8 7.1 9.6 4.4 12 6l2.4-1.6.8 2.7H8.8Z"
        fill="#fbbf24"
        stroke={INK}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Glowing eyes */}
      <circle cx="9.8" cy="12.2" r="1.1" fill="#fef08a" />
      <circle cx="14.2" cy="12.2" r="1.1" fill="#fef08a" />
    </svg>
  );
}

/** Warm Soup Sanctuary room: bubbling emerald healing soup pot. */
export function RoomSanctuaryIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      {/* Steam curls */}
      <path
        d="M9.2 6.8c-.7-1 .7-2 0-3M14.8 6.8c-.7-1 .7-2 0-3"
        stroke="#bbf7d0"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      {/* Pot body */}
      <path
        d="M4.5 10.5h15v3.2a6.8 6.8 0 0 1-6.8 6.8h-1.4a6.8 6.8 0 0 1-6.8-6.8v-3.2Z"
        fill="#475569"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Glowing green soup rim */}
      <ellipse cx="12" cy="10.4" rx="7.6" ry="2.5" fill="#34d399" stroke={INK} strokeWidth={SW} />
      <circle cx="9.6" cy="10.2" r="1" fill="#ecfdf5" />
      <circle cx="14.2" cy="10.5" r="0.8" fill="#ecfdf5" />
      <path
        d="M7.4 14.5c.3 1.4 1.1 2.4 2.2 3"
        stroke="#94a3b8"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Cleared/sealed room checkmark. */
export function RoomClearedCheckIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M5 12.8 9.8 17.6 19.2 7.2"
        stroke={INK}
        strokeWidth="4.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M5 12.8 9.8 17.6 19.2 7.2"
        stroke="#4ade80"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Swirling sky-blue descent portal vortex. */
export function RoomPortalIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" fill="#0ea5e9" stroke={INK} strokeWidth={SW} />
      <path
        d="M12 6.4a5.6 5.6 0 0 1 5.4 6.8 4.2 4.2 0 0 1-5.6 3 3 3 0 0 1-1.8-4.1 1.8 1.8 0 0 1 2.5-.8"
        stroke="#e0f2fe"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="1.5" fill="#ffffff" />
    </svg>
  );
}

/* ─────────────────── Combat, Status & Blessing Icons ─────────────────── */

/** Offense category: crossed blades backed by roaring hearth flame. */
export function FlameBladesIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M12 2.8c2.6 2.8 5.2 5.4 5.2 9.2a5.2 5.2 0 0 1-10.4 0c0-2 .9-3.9 2.2-5.4.3 1.4 1.1 2.1 1.7 2.2-.3-2.2.3-4.2 1.3-6Z"
        fill="#f97316"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12 9.4c1.3 1.5 2.4 2.8 2.4 4.6a2.4 2.4 0 0 1-4.8 0c0-1.6 1-3 2.4-4.6Z"
        fill="#fde047"
      />
      <path
        d="M5 19.2 18.6 5.6M19 19.2 5.4 5.6"
        stroke={INK}
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <path
        d="M5 19.2 18.6 5.6M19 19.2 5.4 5.6"
        stroke="#f8fafc"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Harvest & Treasure category: overflowing golden basket with emerald gem. */
export function HarvestBasketIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M7.5 10.5C7.5 6.4 9.5 4.2 12 4.2s4.5 2.2 4.5 6.3"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
      />
      {/* Sparkling gem & produce peeking out */}
      <polygon
        points="12,5.6 15.2,9 12,12.2 8.8,9"
        fill="#34d399"
        stroke={INK}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="7.4" cy="9.8" r="2.2" fill="#fbbf24" stroke={INK} strokeWidth="1.7" />
      <circle cx="16.6" cy="9.8" r="2.2" fill="#f97316" stroke={INK} strokeWidth="1.7" />
      {/* Woven basket */}
      <path
        d="M3.8 11.2h16.4l-1.8 7.5a2 2 0 0 1-2 1.5H7.6a2 2 0 0 1-2-1.5l-1.8-7.5Z"
        fill="#d97706"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M7.5 14.8h9" stroke="#fde68a" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/** Tempo / Survival / Countdown: brass hourglass timer. */
export function TempoHourglassIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M6.5 4.5h11v2.1c0 2.5-2.1 4.2-4.2 5.4 2.1 1.2 4.2 2.9 4.2 5.4v2.1h-11v-2.1c0-2.5 2.1-4.2 4.2-5.4-2.1-1.2-4.2-2.9-4.2-5.4V4.5Z"
        fill="#fef3c7"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Golden sand */}
      <path d="M8.8 18.2h6.4c-.3-1.7-1.6-2.8-3.2-3.5-1.6.7-2.9 1.8-3.2 3.5Z" fill="#f59e0b" />
      <path d="M9.4 6.8h5.2c-.4 1.3-1.4 2.2-2.6 2.8-1.2-.6-2.2-1.5-2.6-2.8Z" fill="#fbbf24" />
      {/* Brass top & bottom caps */}
      <path d="M5 4h14M5 20h14" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M6.4 4h11.2M6.4 20h11.2" stroke="#d97706" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  );
}

/** Shield charge emblem: azure & gold kite shield. */
export function HandShieldIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M12 3.2 19 6v5.4c0 4.8-3 8.1-7 9.6-4-1.5-7-4.8-7-9.6V6l7-2.8Z"
        fill="#38bdf8"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M12 5.8 16.5 7.6v3.7c0 3.2-1.9 5.5-4.5 6.8V5.8Z" fill="#0284c7" />
      <path d="M8.2 8.2v3.6" stroke="#e0f2fe" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** Golden crown for Elite / Boss / Big Chest / Spicy Clear. */
export function CrownEliteIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M3.5 17.5 5 7.8l4.5 3.6L12 5.4l2.5 6 4.5-3.6 1.5 9.7H3.5Z"
        fill="#fbbf24"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        x="4.2"
        y="17.2"
        width="15.6"
        height="2.8"
        rx="1.2"
        fill="#d97706"
        stroke={INK}
        strokeWidth="1.8"
      />
      <circle cx="12" cy="13.2" r="1.3" fill="#ef4444" />
      <path d="M6.8 14.5h2.2" stroke="#fffbeb" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

/** Synergy resonance star crest. */
export function SynergyStarIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M12 2.8 14.6 9.4 21.2 12l-6.6 2.6L12 21.2l-2.6-6.6L2.8 12l6.6-2.6L12 2.8Z"
        fill="#fde047"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="2.2" fill="#fffbeb" />
    </svg>
  );
}

/** Roaring hearth flame for Featured Weapon / Fever / Combo. */
export function HearthFlameIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M12.5 3c3.5 3.4 6.5 6.4 6.5 10.6a7 7 0 0 1-14 0c0-2.6 1.2-5 2.9-6.8.3 1.7 1.2 2.7 2.1 2.9-.3-2.6.6-4.9 2.5-6.7Z"
        fill="#f97316"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12.2 10.6c1.8 1.8 3.1 3.3 3.1 5.2a3.3 3.3 0 0 1-6.6 0c0-1.9 1.4-3.5 3.5-5.2Z"
        fill="#fde047"
      />
      <path
        d="M11.6 15.8c.2-.9.8-1.6 1.5-2.1"
        stroke="#fffbeb"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Jagged golden lightning bolt for Adrenaline / Thunder synergy. */
export function LightningBoltIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M13.8 2.8 5.4 13.2h5.8L9.8 21.2 18.6 10.8h-5.8l1-8Z"
        fill="#fde047"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M12.2 6.8 9.2 11.2" stroke="#fffbeb" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/** Crossed steel blades with brass hilts for Damage / Combat / Expedition. */
export function CrossedBladesIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M4.5 4.2 8.2 4.8 17.5 14.1l-2.8 2.8L5.4 7.6l-.9-3.4Z"
        fill="#f8fafc"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M19.5 4.2 15.8 4.8 6.5 14.1l2.8 2.8 9.3-9.3.9-3.4Z"
        fill="#e2e8f0"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M5.2 15.4 8.6 18.8M18.8 15.4 15.4 18.8M4.2 19.8l2.5-2.5M19.8 19.8l-2.5-2.5"
        stroke="#fbbf24"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Victory chalice trophy. */
export function TrophyCupIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M7 5.8H4.5a2.4 2.4 0 0 0 0 4.8H7M17 5.8h2.5a2.4 2.4 0 0 1 0 4.8H17"
        stroke="#fde047"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M6.8 4.2h10.4v5.2a5.2 5.2 0 0 1-10.4 0V4.2Z"
        fill="#fbbf24"
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
      <path d="M12 14.6v3.4" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
      <path
        d="M7.6 20h8.8l-1.1-2.4H8.7L7.6 20Z"
        fill="#d97706"
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
      <path d="M9.4 6.6v3" stroke="#fffbeb" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/** Crimson-horned boss battle emblem. */
export function BossHornIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M6 10.6C3.2 8.8 2.8 5.2 4.8 3.2c1.2 2.4 3 3.4 4.8 3.4M18 10.6c2.8-1.8 3.2-5.4 1.2-7.4-1.2 2.4-3 3.4-4.8 3.4"
        fill="#fde68a"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6.2 10.8c0-3.2 2.5-5 5.8-5s5.8 1.8 5.8 5c0 4.2-2.4 8.8-5.8 8.8s-5.8-4.6-5.8-8.8Z"
        fill="#e11d48"
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
      <path
        d="M8.5 11.4 10.8 12.6M15.5 11.4 13.2 12.6"
        stroke="#fef08a"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path d="M9.4 16h5.2" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/** Expedition map scroll for BiomeSelectModal header. */
export function MapScrollIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M3.8 6.4 9.2 4.2l5.6 2.2 5.4-2.2v13.4l-5.4 2.2-5.6-2.2-5.4 2.2V6.4Z"
        fill="#fef3c7"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M9.2 4.4v13M14.8 6.6v13" stroke="#b45309" strokeWidth="1.5" strokeLinecap="round" />
      <path
        d="M11.8 9.2l1 2.2 2.2.8-2.2.8-1 2.2-1-2.2-2.2-.8 2.2-.8 1-2.2Z"
        fill="#f59e0b"
        stroke={INK}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Fresh emerald leaf for Casual / Relaxed difficulty. */
export function CasualLeafIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M19.5 4.5C11.5 4.5 6 8.2 5.2 15.6c-.2 1.8.8 3.2 2.6 3.2 7.4-.2 11.7-5.6 11.7-14.3Z"
        fill="#34d399"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M5 19.5c2.8-3.8 6.5-7.4 11.2-10.2"
        stroke={INK}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M9.5 11.2c1.2-.8 2.6-1.4 4-1.7"
        stroke="#ecfdf5"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Chunky brass padlock for locked biomes. */
export function PadlockIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7"
        stroke={INK}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <rect
        x="5.5"
        y="10.2"
        width="13"
        height="9.8"
        rx="2.4"
        fill="#f59e0b"
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
      <circle cx="12" cy="14.6" r="1.4" fill={INK} />
      <path d="M8.2 12.6h2.6" stroke="#fef3c7" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/** Interlocking golden chain links for synergy partner callout. */
export function LinkChainIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M10.2 13.8a3.8 3.8 0 0 1 0-5.4l2.4-2.4a3.8 3.8 0 0 1 5.4 5.4l-1.2 1.2"
        stroke={INK}
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M10.2 13.8a3.8 3.8 0 0 1 0-5.4l2.4-2.4a3.8 3.8 0 0 1 5.4 5.4l-1.2 1.2"
        stroke="#fbbf24"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M13.8 10.2a3.8 3.8 0 0 1 0 5.4l-2.4 2.4a3.8 3.8 0 0 1-5.4-5.4l1.2-1.2"
        stroke={INK}
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M13.8 10.2a3.8 3.8 0 0 1 0 5.4l-2.4 2.4a3.8 3.8 0 0 1-5.4-5.4l1.2-1.2"
        stroke="#fde047"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Faceted emerald crystal icon. */
export function GreenGemIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <polygon
        points="12,2.8 18.8,8.5 16.2,20.2 7.8,20.2 5.2,8.5"
        fill="#10b981"
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
      <polygon points="12,5.6 15.8,9.2 12,17.4 8.2,9.2" fill="#6ee7b7" />
      <path d="M9.8 8.4 12 6.6" stroke="#ecfdf5" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/** Glossy chili spice icon. */
export function SpiceChiliIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M15.8 5.2c1-1.3 2.3-1.8 3.6-1.4"
        stroke="#22c55e"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <path
        d="M15.6 6.2c2.2 1.2 3.1 4.4 1.4 8-1.9 4-6.4 6.4-11.2 5.8-.9-.1-1.1-1.2-.3-1.7 3.1-1.9 5.2-4.4 6-8.4.4-2 2.2-4.6 4.1-3.7Z"
        fill="#ef4444"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14.2 9.4c-.3 1.7-1.1 3.3-2.3 4.6"
        stroke="#fecaca"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

/* ─────────────────────────── Category & Synergy Helpers ─────────────────────────── */

/** Renders the matching cel-shaded icon for a blessing category. */
export function BlessingCategoryIcon({
  category,
  className = 'h-3.5 w-3.5',
}: HandDrawnIconProps & { readonly category: BlessingCategory }) {
  if (category === 'offense') return <FlameBladesIcon className={className} />;
  if (category === 'harvest') return <HarvestBasketIcon className={className} />;
  return <TempoHourglassIcon className={className} />;
}

/** Renders a dedicated cel-shaded emblem for each two-blessing synergy. */
export function SynergyEmblemIcon({
  synergyId,
  className = 'h-3.5 w-3.5',
}: HandDrawnIconProps & { readonly synergyId: BlessingSynergyId }) {
  switch (synergyId) {
    case 'synergy_blazing_whirlwind':
      return <HearthFlameIcon className={className} />;
    case 'synergy_thunder_oil':
      return <LightningBoltIcon className={className} />;
    case 'synergy_grand_blade':
      return <FlameBladesIcon className={className} />;
    case 'synergy_golden_hunt':
      return <CrownEliteIcon className={className} />;
    case 'synergy_treasure_vault':
      return <RoomTreasureIcon className={className} />;
    case 'synergy_tempest_breach':
      return <TempoHourglassIcon className={className} />;
  }
}

/** Strips a leading OS emoji prefix (such as '🌿 ') from i18n strings when rendering an SVG icon beside it. */
export function stripLeadingEmojiPrefix(label: string): string {
  return label.replace(/^(?:(?:\p{Extended_Pictographic}|\uFE0F|\u200D)+\s*)+/u, '').trim();
}
