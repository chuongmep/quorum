/* ===========================================================================
   Quorum icon set - hand drawn, no icon library.
   House rules: 24x24 box, 2px round strokes, soft shoulders, and a face
   wherever a face can plausibly go. Everything inherits currentColor so icons
   tint with their surroundings.
   =========================================================================== */
import type { SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number }

function Icon({ size = 24, children, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  )
}

/* -- the mascot --------------------------------------------------------------
   Quo: a rounded ballot box with a little antenna and a permanent grin.
   Used as the product mark and as the empty-state character.              */
export function Quo({ size = 64, ...rest }: SVGProps<SVGSVGElement> & { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" {...rest}>
      <defs>
        <linearGradient id="polly-body" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#8f74ff" />
          <stop offset="100%" stopColor="#ff6b9d" />
        </linearGradient>
        <linearGradient id="polly-shine" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* antenna */}
      <path d="M32 11V5.5" stroke="#4de5ff" strokeWidth="3" strokeLinecap="round" />
      <circle cx="32" cy="4" r="3.2" fill="#4de5ff" />
      {/* body */}
      <rect x="7" y="11" width="50" height="44" rx="16" fill="url(#polly-body)" />
      <rect x="7" y="11" width="50" height="22" rx="14" fill="url(#polly-shine)" />
      {/* ballot slot */}
      <rect x="21" y="19" width="22" height="4.5" rx="2.25" fill="#0b0a1a" opacity="0.35" />
      {/* eyes */}
      <g className="origin-center" style={{ animation: 'blink 5s ease-in-out infinite' }}>
        <ellipse cx="24" cy="36" rx="3.4" ry="4.2" fill="#0b0a1a" />
        <ellipse cx="40" cy="36" rx="3.4" ry="4.2" fill="#0b0a1a" />
        <circle cx="25.3" cy="34.4" r="1.2" fill="#fff" />
        <circle cx="41.3" cy="34.4" r="1.2" fill="#fff" />
      </g>
      {/* blush + smile */}
      <ellipse cx="16.5" cy="40" rx="3.6" ry="2.4" fill="#fff" opacity="0.26" />
      <ellipse cx="47.5" cy="40" rx="3.6" ry="2.4" fill="#fff" opacity="0.26" />
      <path d="M27 45.5c1.6 1.9 6.4 1.9 8 0" stroke="#0b0a1a" strokeWidth="2.4" strokeLinecap="round" fill="none" />
    </svg>
  )
}

export const BarsCute = (p: IconProps) => (
  <Icon {...p}>
    <rect x="3" y="12" width="5" height="9" rx="2.5" />
    <rect x="9.5" y="7" width="5" height="14" rx="2.5" />
    <rect x="16" y="3.5" width="5" height="17.5" rx="2.5" />
    <circle cx="18.5" cy="8" r="0.6" fill="currentColor" />
  </Icon>
)

export const QrCute = (p: IconProps) => (
  <Icon {...p}>
    <rect x="3" y="3" width="7" height="7" rx="2.5" />
    <rect x="14" y="3" width="7" height="7" rx="2.5" />
    <rect x="3" y="14" width="7" height="7" rx="2.5" />
    <path d="M14 14h2.5M19 14h2M14 17.5h7M14 21h4" />
  </Icon>
)

export const SparkleCute = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 3.5c.6 3.6 1.4 4.4 5 5-3.6.6-4.4 1.4-5 5-.6-3.6-1.4-4.4-5-5 3.6-.6 4.4-1.4 5-5Z" />
    <path d="M18.5 15c.3 1.7.7 2.1 2.4 2.4-1.7.3-2.1.7-2.4 2.4-.3-1.7-.7-2.1-2.4-2.4 1.7-.3 2.1-.7 2.4-2.4Z" />
  </Icon>
)

export const BoltCute = (p: IconProps) => (
  <Icon {...p}>
    <path d="M13.5 2.5 6 13h4.5l-1 8.5L18 11h-4.5l0-8.5Z" />
  </Icon>
)

export const HeartCute = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 20.5s-7.5-4.4-7.5-9.4A4.1 4.1 0 0 1 12 8.6a4.1 4.1 0 0 1 7.5 2.5c0 5-7.5 9.4-7.5 9.4Z" />
  </Icon>
)

export const ShieldCute = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 3 5 5.5v6c0 4.6 3 7.9 7 9.5 4-1.6 7-4.9 7-9.5v-6L12 3Z" />
    <path d="M9.3 11.8l2 2 3.4-3.6" />
  </Icon>
)

export const BrainCute = (p: IconProps) => (
  <Icon {...p}>
    <path d="M9.5 4.5A3.5 3.5 0 0 0 6 8v.6A3.4 3.4 0 0 0 4 11.7c0 1.3.7 2.4 1.8 3A3.4 3.4 0 0 0 9.3 20H12V4.5H9.5Z" />
    <path d="M14.5 4.5A3.5 3.5 0 0 1 18 8v.6a3.4 3.4 0 0 1 2 3.1c0 1.3-.7 2.4-1.8 3A3.4 3.4 0 0 1 14.7 20H12" />
    <path d="M9 9.5h1.5M9 13.5h1.5M15 9.5h-1.5M15 13.5h-1.5" />
  </Icon>
)

export const EyeCute = (p: IconProps) => (
  <Icon {...p}>
    <path d="M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12 18 17.5 12 17.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="2.8" />
  </Icon>
)

export const EyeOffCute = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 5l16 14" />
    <path d="M9.6 7.1A9.6 9.6 0 0 1 12 6.8c6 0 9.5 5.5 9.5 5.5a17 17 0 0 1-2.7 3.2" />
    <path d="M6.2 8.6A16.6 16.6 0 0 0 2.5 12.3S6 17.8 12 17.8c1 0 1.9-.2 2.8-.4" />
    <path d="M10.3 10.5a2.8 2.8 0 0 0 3.6 3.9" />
  </Icon>
)

export const FlagCute = (p: IconProps) => (
  <Icon {...p}>
    <path d="M6 21V4" />
    <path d="M6 5.2c3.5-1.9 6.5.9 10-.7v8c-3.5 1.6-6.5-1.2-10 .7v-8Z" />
  </Icon>
)

export const MicCute = (p: IconProps) => (
  <Icon {...p}>
    <rect x="9" y="2.5" width="6" height="11" rx="3" />
    <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0" />
    <path d="M12 18v3.5M9 21.5h6" />
  </Icon>
)

export const RocketCute = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 2.5c3 2.2 4.6 5.4 4.6 9.1 0 2.4-.7 4.3-1.6 5.6H9c-.9-1.3-1.6-3.2-1.6-5.6 0-3.7 1.6-6.9 4.6-9.1Z" />
    <circle cx="12" cy="10" r="2" />
    <path d="M9 17.2 6.6 20l3-.8M15 17.2 17.4 20l-3-.8" />
  </Icon>
)

export const GlobeCute = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3c2.4 2.5 2.4 15.5 0 18-2.4-2.5-2.4-15.5 0-18Z" />
  </Icon>
)

export const PlusCute = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 5.5v13M5.5 12h13" />
  </Icon>
)

export const CheckCute = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4.5 12.5l5 5 10-11" />
  </Icon>
)

export const ArrowUpCute = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 19.5V5M12 5l-6 6M12 5l6 6" />
  </Icon>
)

export const PlayCute = (p: IconProps) => (
  <Icon {...p}>
    <path d="M7 4.8c0-.9 1-1.5 1.8-1l9 5.4c.8.5.8 1.6 0 2.1l-9 5.4c-.8.5-1.8-.1-1.8-1V4.8Z" />
  </Icon>
)

export const ReplayCute = (p: IconProps) => (
  <Icon {...p}>
    <path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1" />
    <path d="M3.2 4.5v4.2h4.2" />
  </Icon>
)

export const LockCute = (p: IconProps) => (
  <Icon {...p}>
    <rect x="4.5" y="10.5" width="15" height="10.5" rx="3.5" />
    <path d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7" />
    <circle cx="12" cy="15.8" r="1.3" fill="currentColor" />
  </Icon>
)

export const SettingsCute = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="3.2" />
    <path d="M12 2.8v2.4M12 18.8v2.4M4.5 12H2.1M21.9 12h-2.4M6.7 6.7 5 5M19 19l-1.7-1.7M17.3 6.7 19 5M5 19l1.7-1.7" />
  </Icon>
)

export const ChatCute = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7A2.5 2.5 0 0 1 17.5 16H9l-5 4v-13.5Z" />
    <circle cx="9.5" cy="10" r="0.9" fill="currentColor" stroke="none" />
    <circle cx="13" cy="10" r="0.9" fill="currentColor" stroke="none" />
    <circle cx="16.5" cy="10" r="0.9" fill="currentColor" stroke="none" />
  </Icon>
)

export const UsersCute = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="9" cy="8.5" r="3.5" />
    <path d="M2.8 20c0-3.4 2.8-5.6 6.2-5.6s6.2 2.2 6.2 5.6" />
    <path d="M16.2 5.6a3.5 3.5 0 0 1 0 6.8M17.6 14.8c2.2.6 3.6 2.4 3.6 5.2" />
  </Icon>
)

export const CopyCute = (p: IconProps) => (
  <Icon {...p}>
    <rect x="8.5" y="8.5" width="12" height="12" rx="3.5" />
    <path d="M15.5 8.5v-1A3.5 3.5 0 0 0 12 4H7A3.5 3.5 0 0 0 3.5 7.5v5A3.5 3.5 0 0 0 7 16h1" />
  </Icon>
)
