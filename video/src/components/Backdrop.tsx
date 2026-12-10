import { useCurrentFrame, useVideoConfig } from 'remotion'
import { C } from '../theme'

/** The same aurora as the product, animated per frame instead of by CSS. */
export function Backdrop() {
  const frame = useCurrentFrame()
  const { width, height } = useVideoConfig()
  const t = frame / 90

  const blob = (x: number, y: number, size: number, color: string, opacity: number) => ({
    position: 'absolute' as const,
    left: x - size / 2,
    top: y - size / 2,
    width: size,
    height: size,
    borderRadius: '50%',
    background: `radial-gradient(circle, ${color} 0%, transparent 65%)`,
    filter: 'blur(90px)',
    opacity,
  })

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        background: `radial-gradient(120% 90% at 50% -10%, #241a52 0%, transparent 60%), ${C.ink}`,
      }}
    >
      <div style={blob(width * (0.1 + 0.04 * Math.sin(t)), height * (0.06 + 0.03 * Math.cos(t)), width * 0.78, C.violet, 0.42)} />
      <div style={blob(width * (0.92 + 0.03 * Math.cos(t * 0.8)), height * (0.95 + 0.03 * Math.sin(t * 0.8)), width * 0.74, C.pink, 0.36)} />
      <div style={blob(width * 0.6, height * 0.5, width * 0.4, C.cyan, 0.16)} />
    </div>
  )
}
