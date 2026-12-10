import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion'
import { C, DISPLAY } from '../theme'

export type BarSpec = { emoji: string; label: string; target: number; color: string }

/** The product's results chart, rebuilt for film: bars spring, counts roll. */
export function Bars({
  bars,
  startFrame = 0,
  width = 820,
}: {
  bars: BarSpec[]
  startFrame?: number
  width?: number
}) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const max = Math.max(...bars.map((b) => b.target))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, width }}>
      {bars.map((bar, i) => {
        const delay = startFrame + i * 5
        const grow = spring({
          frame: frame - delay,
          fps,
          config: { damping: 18, stiffness: 95 },
        })
        const count = Math.round(
          interpolate(grow, [0, 1], [0, bar.target], { extrapolateRight: 'clamp' }),
        )
        const pct = (bar.target / max) * 100
        const leading = bar.target === max

        return (
          <div
            key={bar.label}
            style={{
              position: 'relative',
              height: 86,
              borderRadius: 24,
              overflow: 'hidden',
              background: 'rgba(255,255,255,0.055)',
              border: `1px solid ${leading ? `${bar.color}66` : 'rgba(255,255,255,0.09)'}`,
              boxShadow: leading ? `0 0 56px ${bar.color}33` : undefined,
            }}
          >
            <div
              style={{
                position: 'absolute',
                inset: 0,
                right: 'auto',
                width: `${pct * grow}%`,
                background: `linear-gradient(90deg, ${bar.color}dd, ${bar.color}55)`,
              }}
            />
            <div
              style={{
                position: 'relative',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: 20,
                padding: '0 28px',
              }}
            >
              <span style={{ fontSize: 42 }}>{bar.emoji}</span>
              <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 36, flex: 1, color: C.text }}>
                {bar.label}
              </span>
              <span
                style={{
                  fontFamily: DISPLAY,
                  fontWeight: 800,
                  fontSize: 40,
                  color: C.text,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {count}
              </span>
            </div>
          </div>
        )
      })}
    </div>
  )
}
