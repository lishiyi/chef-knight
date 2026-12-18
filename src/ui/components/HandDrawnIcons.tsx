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

/* ─────────────────────────── UI, Kitchen & Modal Icons ─────────────────────────── */

/** Chunky brass gear icon for Settings modal & controls. */
export function SettingsGearIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M10.2 3.2h3.6l.6 2.2c.6.2 1.2.4 1.7.7l2-1.1 2.5 2.5-1.1 2c.3.5.5 1.1.7 1.7l2.2.6v3.6l-2.2.6c-.2.6-.4 1.2-.7 1.7l1.1 2-2.5 2.5-2-1.1c-.5.3-1.1.5-1.7.7l-.6 2.2h-3.6l-.6-2.2a6.4 6.4 0 0 1-1.7-.7l-2 1.1-2.5-2.5 1.1-2a6.4 6.4 0 0 1-.7-1.7l-2.2-.6v-3.6l2.2-.6c.2-.6.4-1.2.7-1.7l-1.1-2 2.5-2.5 2 1.1c.5-.3 1.1-.5 1.7-.7l.6-2.2Z"
        fill="#f59e0b"
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="3.4" fill="#fef3c7" stroke={INK} strokeWidth={SW} />
      <path
        d="M9.6 7.4a5.2 5.2 0 0 1 4.6-.2"
        stroke="#fffbeb"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Twin vertical pause bars for PauseOverlay title. */
export function PauseBarsIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <rect
        x="5.2"
        y="4.2"
        width="5"
        height="15.6"
        rx="1.8"
        fill="#fbbf24"
        stroke={INK}
        strokeWidth={SW}
      />
      <rect
        x="13.8"
        y="4.2"
        width="5"
        height="15.6"
        rx="1.8"
        fill="#f59e0b"
        stroke={INK}
        strokeWidth={SW}
      />
      <path
        d="M7.2 6.8v4.2M15.8 6.8v4.2"
        stroke="#fffbeb"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Play / resume triangle icon. */
export function PlayTriangleIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M6.8 4.6 19.2 12 6.8 19.4V4.6Z"
        fill="#fef3c7"
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
      <path d="M9 8.2 14.5 11.4" stroke="#ffffff" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

/** Crimson-headed quest pushpin for QuestPanel header. */
export function QuestPinIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path d="M9.4 14.6 4.4 19.6" stroke={INK} strokeWidth="2.8" strokeLinecap="round" />
      <path d="M9.4 14.6 5.2 18.8" stroke="#cbd5e1" strokeWidth="1.2" strokeLinecap="round" />
      <path
        d="M14.2 3.8 20.2 9.8l-2 2-1.8-.6-3.2 3.2.8 2.2-1.6 1.6-6.6-6.6 1.6-1.6 2.2.8 3.2-3.2-.6-1.8 2-2Z"
        fill="#ef4444"
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
      <path d="M14.2 6.6 17.4 9.8" stroke="#fecaca" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/** Cozy leather-bound recipe cookbook icon. */
export function CookbookIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M3.6 6.2c2.6-1.4 5.8-1.2 8.4.8 2.6-2 5.8-2.2 8.4-.8v11.8c-2.6-1.3-5.8-1.1-8.4.8-2.6-1.9-5.8-2.1-8.4-.8V6.2Z"
        fill="#fef3c7"
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
      <path d="M12 7v11.8" stroke={INK} strokeWidth="1.9" strokeLinecap="round" />
      <path
        d="M6.4 9.6h3.2M6.4 12.6h3.2M14.4 9.6h3.2M14.4 12.6h3.2"
        stroke="#b45309"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M16.2 5.2v4l1.2-1 1.2 1v-4"
        fill="#ef4444"
        stroke={INK}
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Golden rosette critic award medal with crimson ribbons. */
export function CriticMedalIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M8.5 13.8 6.4 20.6l3.4-1.6 1.6 2.2.8-6.4M15.5 13.8l2.1 6.8-3.4-1.6-1.6 2.2-.8-6.4"
        fill="#e11d48"
        stroke={INK}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="9.6" r="6" fill="#fbbf24" stroke={INK} strokeWidth={SW} />
      <circle cx="12" cy="9.6" r="3.2" fill="#fef08a" stroke={INK} strokeWidth="1.4" />
      <path
        d="M9.6 6.8a3.8 3.8 0 0 1 3.6-.6"
        stroke="#fffbeb"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Pressurized culinary steam puff / speed gust icon. */
export function SteamPuffIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M4.2 10.2h10.2a2.6 2.6 0 1 0-2.1-4.1M3.6 14.2h13.6a2.8 2.8 0 1 1-2.2 4.5M5.8 18h5.2"
        stroke={INK}
        strokeWidth="3.8"
        strokeLinecap="round"
      />
      <path
        d="M4.2 10.2h10.2a2.6 2.6 0 1 0-2.1-4.1M3.6 14.2h13.6a2.8 2.8 0 1 1-2.2 4.5M5.8 18h5.2"
        stroke="#bae6fd"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Cozy hand-drawn gamepad controller icon. */
export function GamepadIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M6.8 7.5h10.4c2.4 0 3.8 2.1 4.1 5.1.3 2.7-.8 5.2-2.8 5.4-1.5.1-2.5-1.1-3.4-2.2H8.9c-.9 1.1-1.9 2.3-3.4 2.2-2-.2-3.1-2.7-2.8-5.4.3-3 1.7-5.1 4.1-5.1Z"
        fill="#a78bfa"
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
      <path d="M7.8 10.4v3.6M6 12.2h3.6" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      <circle cx="15.4" cy="11.2" r="1.2" fill="#fde047" stroke={INK} strokeWidth="1.1" />
      <circle cx="17.6" cy="13.2" r="1.2" fill="#fb7185" stroke={INK} strokeWidth="1.1" />
      <path d="M8.6 9.2h6.8" stroke="#ede9fe" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

/** Four-way compass arrow icon for Skill Tree branch headers. */
export function CompassArrowIcon({
  direction,
  className = 'h-4 w-4',
}: HandDrawnIconProps & {
  readonly direction: 'north' | 'south' | 'west' | 'east' | 'top' | 'bottom' | 'left' | 'right';
}) {
  const rotation =
    direction === 'north' || direction === 'top'
      ? 0
      : direction === 'east' || direction === 'right'
        ? 90
        : direction === 'south' || direction === 'bottom'
          ? 180
          : 270;
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <g transform={`rotate(${rotation} 12 12)`}>
        <path
          d="M12 3.4 19.2 12h-4.4v8.2H9.2V12H4.8L12 3.4Z"
          fill="#fbbf24"
          stroke={INK}
          strokeWidth={SW}
          strokeLinejoin="round"
        />
        <path d="M12 6.8 14.8 10.4" stroke="#fffbeb" strokeWidth="1.4" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** Blacksmith forging hammer for weapon refinement. */
export function ForgeHammerIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path d="M6.2 18.8 13.6 11.4" stroke={INK} strokeWidth="4.2" strokeLinecap="round" />
      <path d="M6.2 18.8 13.6 11.4" stroke="#b45309" strokeWidth="2.1" strokeLinecap="round" />
      <path
        d="M9.6 6.8 13.8 3.6l6.4 6.4-3.6 3.6-7-6.8Z"
        fill="#cbd5e1"
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
      <path d="M13.6 6.2 17.2 9.8" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/** Bubbling golden soup pot for cooked dishes & cook speed. */
export function SoupPotIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M9.2 6.5c-.6-1 .6-1.9 0-2.8M14.8 6.5c-.6-1 .6-1.9 0-2.8"
        stroke="#fde68a"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path d="M3.2 11.5h2M18.8 11.5h2" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
      <path
        d="M4.8 10.6h14.4v3.4a6.4 6.4 0 0 1-6.4 6.4h-1.6a6.4 6.4 0 0 1-6.4-6.4v-3.4Z"
        fill="#d97706"
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
      <ellipse cx="12" cy="10.4" rx="7.2" ry="2.2" fill="#fbbf24" stroke={INK} strokeWidth={SW} />
      <path
        d="M8.2 14.8c.4 1.3 1.2 2.2 2.2 2.7"
        stroke="#fef3c7"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Covered silver & gold banquet platter for Reunion Feast. */
export function FeastPlatterIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle cx="12" cy="6.2" r="1.6" fill="#fbbf24" stroke={INK} strokeWidth="1.6" />
      <path
        d="M4.4 15.8a7.6 7.6 0 0 1 15.2 0H4.4Z"
        fill="#f8fafc"
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
      <path
        d="M8 11.6a5.2 5.2 0 0 1 3.8-2.2"
        stroke="#ffffff"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <rect
        x="2.8"
        y="15.8"
        width="18.4"
        height="3.2"
        rx="1.6"
        fill="#f59e0b"
        stroke={INK}
        strokeWidth={SW}
      />
    </svg>
  );
}

/** Rolled parchment scroll with crimson wax seal. */
export function ParchmentScrollIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <rect
        x="5.5"
        y="4.2"
        width="13"
        height="15.6"
        rx="2"
        fill="#fef3c7"
        stroke={INK}
        strokeWidth={SW}
      />
      <rect
        x="4"
        y="3.4"
        width="16"
        height="3"
        rx="1.4"
        fill="#f59e0b"
        stroke={INK}
        strokeWidth="1.8"
      />
      <rect
        x="4"
        y="17.6"
        width="16"
        height="3"
        rx="1.4"
        fill="#f59e0b"
        stroke={INK}
        strokeWidth="1.8"
      />
      <path d="M8.5 9.8h7M8.5 13h5" stroke="#92400e" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="15.2" cy="14.2" r="1.8" fill="#ef4444" stroke={INK} strokeWidth="1.3" />
    </svg>
  );
}

/** Wooden clipboard checklist for Skill Tree list view. */
export function ChecklistBoardIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <rect
        x="4.8"
        y="4.8"
        width="14.4"
        height="16"
        rx="2.2"
        fill="#fef3c7"
        stroke={INK}
        strokeWidth={SW}
      />
      <rect
        x="8.5"
        y="2.8"
        width="7"
        height="3.6"
        rx="1.3"
        fill="#d97706"
        stroke={INK}
        strokeWidth="1.8"
      />
      <path
        d="M8.2 10.6h7.6M8.2 14h7.6M8.2 17.4h5"
        stroke="#78350f"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Winged swift leather boot for movement speed mastery. */
export function SpeedBootIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M7.5 5.2h5.2v6.4l4.8 2.2c1.4.6 2 1.8 2 3.2v1.8H5.4v-3.2l2.1-3V5.2Z"
        fill="#d97706"
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
      <path d="M4.2 8.2h3.4M3.4 11h3.2" stroke="#fde047" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M9.6 7.8v3.4" stroke="#fef3c7" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/** Golden five-point star for 3-Star Reputation badges. */
export function StarReputationIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M12 3.2 14.8 8.8l6.2.9-4.5 4.4 1.1 6.2L12 17.4l-5.6 2.9 1.1-6.2L3 9.7l6.2-.9L12 3.2Z"
        fill="#fbbf24"
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
      <path d="M12 6.8 13.2 9.4" stroke="#fffbeb" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/** Spiky critical hit burst icon. */
export function CritBurstIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M12 2.8 14.6 8l5.8-1.4-3.2 5 4 4.2-5.8.2L13.8 21l-3.4-4.4-5.6 1.2 2.8-5-3.8-4 5.6-.4L12 2.8Z"
        fill="#f97316"
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="2.6" fill="#fef08a" />
    </svg>
  );
}

/** Sharp armor-shredding kitchen dagger icon. */
export function DaggerShredIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M19.4 4.6 17.8 9.8 11.4 16.2l-3.6-3.6 6.4-6.4 5.2-1.6Z"
        fill="#f8fafc"
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
      <path
        d="M6.8 11.8 12.2 17.2M4.8 19.2l3.4-3.4"
        stroke="#f59e0b"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path d="M14.2 8.2 16.6 7.4" stroke="#ffffff" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

/** Cute green-eared goblin kitchen helper icon. */
export function GoblinHelperIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M6.8 10.6 3 9l2.4 4.2M17.2 10.6 21 9l-2.4 4.2"
        fill="#4ade80"
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12.4" r="6" fill="#22c55e" stroke={INK} strokeWidth={SW} />
      <circle cx="9.8" cy="11.8" r="1.1" fill="#fef08a" />
      <circle cx="14.2" cy="11.8" r="1.1" fill="#fef08a" />
      <path d="M9.6 15.2c1.4.9 3.4.9 4.8 0" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** Language globe icon for SettingsModal. */
export function GlobeLangIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8.2" fill="#38bdf8" stroke={INK} strokeWidth={SW} />
      <ellipse cx="12" cy="12" rx="3.8" ry="8.2" stroke={INK} strokeWidth="1.7" />
      <path d="M4.2 12h15.6M6 8.2h12M6 15.8h12" stroke={INK} strokeWidth="1.5" />
    </svg>
  );
}

/** Audio speaker icon for SettingsModal. */
export function SpeakerAudioIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M4.2 9.4h3.8l5-4.2v13.6l-5-4.2H4.2V9.4Z"
        fill="#fbbf24"
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
      <path
        d="M16.2 8.8a4.8 4.8 0 0 1 0 6.4M18.8 6.4a8 8 0 0 1 0 11.2"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Comfort / visual eye icon for SettingsModal. */
export function ComfortEyeIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M2.8 12C5 7.8 8.3 5.8 12 5.8S19 7.8 21.2 12C19 16.2 15.7 18.2 12 18.2S5 16.2 2.8 12Z"
        fill="#fef3c7"
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="3.4" fill="#0ea5e9" stroke={INK} strokeWidth="1.8" />
      <circle cx="11" cy="11" r="1.1" fill="#ffffff" />
    </svg>
  );
}

/** Touch handheld device icon for SettingsModal. */
export function TouchPhoneIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <rect
        x="6.4"
        y="3.2"
        width="11.2"
        height="17.6"
        rx="2.4"
        fill="#475569"
        stroke={INK}
        strokeWidth={SW}
      />
      <rect
        x="8.2"
        y="5.6"
        width="7.6"
        height="10.8"
        rx="1"
        fill="#bae6fd"
        stroke={INK}
        strokeWidth="1.4"
      />
      <circle cx="12" cy="18.4" r="1" fill="#fde047" />
    </svg>
  );
}

/** Bullseye target icon for Auto-Aim setting. */
export function TargetAimIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8.2" fill="#fef3c7" stroke={INK} strokeWidth={SW} />
      <circle cx="12" cy="12" r="4.8" fill="#ef4444" stroke={INK} strokeWidth="1.8" />
      <circle cx="12" cy="12" r="1.8" fill="#fde047" />
    </svg>
  );
}

/** Keyboard icon for Keybindings section. */
export function KeyboardIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <rect
        x="3.2"
        y="6.2"
        width="17.6"
        height="11.6"
        rx="2.2"
        fill="#d97706"
        stroke={INK}
        strokeWidth={SW}
      />
      <path
        d="M6.4 9.8h2M10.4 9.8h2M14.4 9.8h3.2M6.4 13.6h11.2"
        stroke="#fef3c7"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Rumble vibration wave icon for Test Rumble button. */
export function RumbleWaveIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <rect
        x="8.2"
        y="5.2"
        width="7.6"
        height="13.6"
        rx="2"
        fill="#fbbf24"
        stroke={INK}
        strokeWidth={SW}
      />
      <path
        d="M5.2 8.2c-1.1 1.6-1.1 6 0 7.6M18.8 8.2c1.1 1.6 1.1 6 0 7.6"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Save floppy disk icon for Save Management section. */
export function SaveDiskIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M4.6 4.2h12.2l2.6 2.6v13a1.4 1.4 0 0 1-1.4 1.4H6a1.4 1.4 0 0 1-1.4-1.4V4.2Z"
        fill="#64748b"
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
      <rect x="8" y="4.2" width="7.2" height="5.2" fill="#e2e8f0" stroke={INK} strokeWidth="1.6" />
      <rect
        x="7.4"
        y="13"
        width="9.2"
        height="6.8"
        rx="1"
        fill="#fef3c7"
        stroke={INK}
        strokeWidth="1.6"
      />
    </svg>
  );
}

/** Circular twin-arrow sync icon for version check / update. */
export function RefreshSyncIcon({ className = 'h-4 w-4' }: HandDrawnIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M19 8.2A7.5 7.5 0 0 0 6.2 7.4M5 15.8a7.5 7.5 0 0 0 12.8.8"
        stroke={INK}
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M19 8.2A7.5 7.5 0 0 0 6.2 7.4M5 15.8a7.5 7.5 0 0 0 12.8.8"
        stroke="#38bdf8"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M16.2 8.8H20V5M7.8 15.2H4V19"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
        strokeLinejoin="round"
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
