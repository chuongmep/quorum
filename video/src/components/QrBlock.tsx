import { spring, useCurrentFrame, useVideoConfig } from 'remotion'
import { C, DISPLAY } from '../theme'

/**
 * A stylised QR block. Drawn rather than encoded on purpose: a real scannable
 * code in a promo film invites people to scan a URL that is not theirs.
 */
export function QrBlock({ size = 260, delay = 0 }: { size?: number; delay?: number }) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const enter = spring({ frame: frame - delay, fps, config: { damping: 16, stiffness: 100 } })

  const cells = 11
  const cell = size / cells
  // Deterministic pattern, so the "code" is stable between renders.
  const filled = (x: number, y: number) => ((x * 7 + y * 13 + x * y * 3) % 5) < 2

  return (
    <div style={{ textAlign: 'center', opacity: enter, transform: `scale(${0.85 + enter * 0.15})` }}>
      <div
        style={{
          width: size,
          height: size,
          background: '#fff',
          borderRadius: 26,
          padding: cell * 0.6,
          display: 'grid',
          gridTemplateColumns: `repeat(${cells}, 1fr)`,
          boxShadow: `0 0 70px ${C.violet}55`,
        }}
      >
        {Array.from({ length: cells * cells }, (_, index) => {
          const x = index % cells
          const y = Math.floor(index / cells)
          const corner =
            (x < 3 && y < 3) || (x > cells - 4 && y < 3) || (x < 3 && y > cells - 4)
          return (
            <span
              key={index}
              style={{
                background: corner || filled(x, y) ? C.ink : 'transparent',
                borderRadius: corner ? 2 : 3,
                margin: 1,
              }}
            />
          )
        })}
      </div>
      <p
        style={{
          fontFamily: DISPLAY,
          fontWeight: 800,
          fontSize: 44,
          letterSpacing: '0.2em',
          margin: '20px 0 0',
          background: `linear-gradient(135deg, ${C.cyan}, ${C.violetSoft}, ${C.pink})`,
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          color: 'transparent',
        }}
      >
        K7M2QX
      </p>
    </div>
  )
}
