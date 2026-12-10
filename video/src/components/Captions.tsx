import { interpolate, useCurrentFrame, useVideoConfig } from 'remotion'
import { C, SANS } from '../theme'

/**
 * Burnt-in English subtitles. The scene's caption lines are spread evenly over
 * its length, which tracks the narration closely enough to read naturally and
 * needs no word-level timing data.
 */
export function Captions({ lines }: { lines: string[] }) {
  const frame = useCurrentFrame()
  const { durationInFrames } = useVideoConfig()

  const slot = durationInFrames / lines.length
  const index = Math.min(lines.length - 1, Math.floor(frame / slot))
  const local = frame - index * slot

  const opacity = interpolate(local, [0, 5, slot - 5, slot], [0, 1, 1, 0.85], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })
  const rise = interpolate(local, [0, 7], [12, 0], { extrapolateRight: 'clamp' })

  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 68,
        display: 'flex',
        justifyContent: 'center',
        padding: '0 120px',
      }}
    >
      <span
        style={{
          fontFamily: SANS,
          fontSize: 38,
          fontWeight: 500,
          color: C.text,
          textAlign: 'center',
          lineHeight: 1.3,
          padding: '14px 30px',
          borderRadius: 20,
          background: 'rgba(7,6,20,0.62)',
          border: '1px solid rgba(255,255,255,0.09)',
          backdropFilter: 'blur(10px)',
          opacity,
          transform: `translateY(${rise}px)`,
          textWrap: 'balance',
        }}
      >
        {lines[index]}
      </span>
    </div>
  )
}
