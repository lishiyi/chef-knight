interface HudIconProps {
  readonly className?: string;
}

const INK = '#2b1507';

/**
 * Hand-inked cozy-fantasy SVG icon set for HUD controls, replacing inconsistent
 * OS emojis (such as blue iOS pause squares or grey gears) with cohesive artwork.
 */
export function HudLanternIcon({ className = 'h-3.5 w-3.5' }: HudIconProps) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" aria-hidden="true">
      <path
        d="M10 2.2v1.8M7.4 4.2h5.2M7.6 15.6h4.8"
        stroke={INK}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <rect
        x="5.4"
        y="4.4"
        width="9.2"
        height="11"
        rx="4.2"
        fill="#ef4444"
        stroke={INK}
        strokeWidth="1.6"
      />
      <ellipse cx="10" cy="9.9" rx="2.4" ry="4.4" fill="#fbbf24" fillOpacity="0.55" />
      <path d="M10 15.8v2.2" stroke="#d97706" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

export function HudSwordsIcon({ className = 'h-4 w-4' }: HudIconProps) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" aria-hidden="true">
      <path
        d="M4.2 3.8 14.4 14l-1.6 1.6L3.4 6.2l.8-2.4Z"
        fill="#f8fafc"
        stroke={INK}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M15.8 3.8 5.6 14l1.6 1.6 9.4-9.4-.8-2.4Z"
        fill="#f8fafc"
        stroke={INK}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M4.4 13.4 6.6 15.6M15.6 13.4 13.4 15.6M3.4 16.6l1.7-1.7M16.6 16.6l-1.7-1.7"
        stroke="#fbbf24"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function HudTrophyIcon({ className = 'h-4 w-4' }: HudIconProps) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" aria-hidden="true">
      <path
        d="M6.2 5.2H4.1a2 2 0 0 0 0 4h2.1M13.8 5.2h2.1a2 2 0 0 1 0 4h-2.1"
        stroke="#fde047"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M6 3.8h8v4.2a4 4 0 0 1-8 0V3.8Z"
        fill="#fbbf24"
        stroke={INK}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M10 12v3.1" stroke="#fde047" strokeWidth="2.1" strokeLinecap="round" />
      <path
        d="M6.6 16.8h6.8l-.9-2h-5l-.9 2Z"
        fill="#f59e0b"
        stroke={INK}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path d="M8.1 5.7v2.4" stroke="#fffbeb" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export function HudSettingsIcon({ className = 'h-4 w-4' }: HudIconProps) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" aria-hidden="true">
      <path
        d="M8.6 2.6h2.8l.5 1.8a5.4 5.4 0 0 1 1.4.6l1.6-.9 2 2-.9 1.6c.25.44.45.91.6 1.4l1.8.5v2.8l-1.8.5a5.4 5.4 0 0 1-.6 1.4l.9 1.6-2 2-1.6-.9a5.4 5.4 0 0 1-1.4.6l-.5 1.8H8.6l-.5-1.8a5.4 5.4 0 0 1-1.4-.6l-1.6.9-2-2 .9-1.6a5.4 5.4 0 0 1-.6-1.4l-1.8-.5V8.6l1.8-.5a5.4 5.4 0 0 1 .6-1.4l-.9-1.6 2-2 1.6.9a5.4 5.4 0 0 1 1.4-.6l.5-1.8Z"
        fill="#f5d08a"
        stroke={INK}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <circle cx="10" cy="10" r="2.6" fill="#6b3e1f" stroke={INK} strokeWidth="1.4" />
    </svg>
  );
}

export function HudFullscreenIcon({
  isFullscreen,
  className = 'h-4 w-4',
}: HudIconProps & { readonly isFullscreen: boolean }) {
  return isFullscreen ? (
    <svg viewBox="0 0 20 20" className={className} fill="none" aria-hidden="true">
      <path
        d="M7.5 3.5v4h-4M12.5 3.5v4h4M7.5 16.5v-4h-4M12.5 16.5v-4h4"
        stroke="#fef3c7"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ) : (
    <svg viewBox="0 0 20 20" className={className} fill="none" aria-hidden="true">
      <path
        d="M3.5 7.5v-4h4M16.5 7.5v-4h-4M3.5 12.5v4h4M16.5 12.5v4h-4"
        stroke="#fef3c7"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function HudPauseIcon({ className = 'h-4 w-4' }: HudIconProps) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" aria-hidden="true">
      <rect
        x="4.8"
        y="3.8"
        width="3.9"
        height="12.4"
        rx="1.4"
        fill="#fef3c7"
        stroke={INK}
        strokeWidth="1.4"
      />
      <rect
        x="11.3"
        y="3.8"
        width="3.9"
        height="12.4"
        rx="1.4"
        fill="#fef3c7"
        stroke={INK}
        strokeWidth="1.4"
      />
    </svg>
  );
}

export function HudScrollIcon({ className = 'h-4 w-4' }: HudIconProps) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" aria-hidden="true">
      <rect
        x="4.6"
        y="3.8"
        width="10.8"
        height="12.4"
        rx="1.8"
        fill="#fef3c7"
        stroke={INK}
        strokeWidth="1.4"
      />
      <rect
        x="3.2"
        y="2.8"
        width="13.6"
        height="2.5"
        rx="1.2"
        fill="#f59e0b"
        stroke={INK}
        strokeWidth="1.3"
      />
      <rect
        x="3.2"
        y="14.7"
        width="13.6"
        height="2.5"
        rx="1.2"
        fill="#f59e0b"
        stroke={INK}
        strokeWidth="1.3"
      />
      <path d="M7.2 8.2h5.6M7.2 11.2h4" stroke="#92400e" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function HudAutoBladeIcon({ className = 'h-4 w-4' }: HudIconProps) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" aria-hidden="true">
      <path
        d="M3.8 14c-.9-3.6.9-7.5 4.4-9.3"
        stroke="#fef08a"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M5.2 15.8 8.4 12.6l1.7 1.7-3.2 3.2a1.2 1.2 0 0 1-1.7 0 1.2 1.2 0 0 1 0-1.7Z"
        fill="#b45309"
        stroke={INK}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M8.2 10.6 13.4 5.4a1 1 0 0 1 1.4 0l2.6 2.6a1.1 1.1 0 0 1 0 1.6l-5.5 5.5-3.7-4.5Z"
        fill="#f8fafc"
        stroke={INK}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <circle cx="14.5" cy="8.6" r="0.85" fill={INK} />
    </svg>
  );
}

export function HudReturnKitchenIcon({ className = 'h-4 w-4' }: HudIconProps) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" aria-hidden="true">
      <path
        d="M4.5 16.5V8.4a5.5 5.5 0 0 1 11 0v8.1h-11Z"
        fill="#fde68a"
        stroke={INK}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M12.4 10.8H7.2m0 0 2.1-2.1m-2.1 2.1 2.1 2.1"
        stroke={INK}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function HudBackpackIcon({ className = 'h-4 w-4' }: HudIconProps) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" aria-hidden="true">
      <path
        d="M7.4 5.2V4.3a2.6 2.6 0 0 1 5.2 0v.9"
        stroke="#fcd34d"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <rect
        x="4.2"
        y="5.2"
        width="11.6"
        height="11.6"
        rx="3.2"
        fill="#c26d2d"
        stroke={INK}
        strokeWidth="1.5"
      />
      <path
        d="M4.5 8.8c3.2 1.2 7.8 1.2 11 0"
        stroke={INK}
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <rect
        x="7.4"
        y="11"
        width="5.2"
        height="3.4"
        rx="1.1"
        fill="#fef3c7"
        stroke={INK}
        strokeWidth="1.2"
      />
    </svg>
  );
}
