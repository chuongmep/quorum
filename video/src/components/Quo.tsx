import { interpolate, useCurrentFrame } from 'remotion'

/** The mascot, blinking on a cycle and breathing on a sine. */
export function Quo({ size = 180, blink = true }: { size?: number; blink?: boolean }) {
  const frame = useCurrentFrame()
  const bob = Math.sin(frame / 22) * (size * 0.025)

  const cycle = frame % 110
  const lidScale = blink && cycle > 104 ? interpolate(cycle, [104, 107, 110], [1, 0.08, 1]) : 1

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" style={{ transform: `translateY(${bob}px)` }}>
      <defs>
        <linearGradient id="vb" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#8f74ff" />
          <stop offset="100%" stopColor="#ff6b9d" />
        </linearGradient>
        <linearGradient id="vs" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M32 11V5.5" stroke="#4de5ff" strokeWidth="3" strokeLinecap="round" />
      <circle cx="32" cy="4" r="3.2" fill="#4de5ff" />
      <rect x="7" y="11" width="50" height="44" rx="16" fill="url(#vb)" />
      <rect x="7" y="11" width="50" height="22" rx="14" fill="url(#vs)" />
      <rect x="21" y="19" width="22" height="4.5" rx="2.25" fill="#0b0a1a" opacity="0.35" />
      <g transform={`translate(0 36) scale(1 ${lidScale}) translate(0 -36)`}>
        <ellipse cx="24" cy="36" rx="3.4" ry="4.2" fill="#0b0a1a" />
        <ellipse cx="40" cy="36" rx="3.4" ry="4.2" fill="#0b0a1a" />
        <circle cx="25.3" cy="34.4" r="1.2" fill="#fff" />
        <circle cx="41.3" cy="34.4" r="1.2" fill="#fff" />
      </g>
      <ellipse cx="16.5" cy="40" rx="3.6" ry="2.4" fill="#fff" opacity="0.26" />
      <ellipse cx="47.5" cy="40" rx="3.6" ry="2.4" fill="#fff" opacity="0.26" />
      <path d="M27 45.5c1.6 1.9 6.4 1.9 8 0" stroke="#0b0a1a" strokeWidth="2.4" strokeLinecap="round" fill="none" />
    </svg>
  )
}
