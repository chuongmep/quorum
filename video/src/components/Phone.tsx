import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion'
import { C, DISPLAY, SANS } from '../theme'

/** A phone mock used for the scan and vote beats. */
export function Phone({
  children,
  delay = 0,
  rotate = 0,
  scale = 1,
}: {
  children?: React.ReactNode
  delay?: number
  rotate?: number
  scale?: number
}) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const enter = spring({ frame: frame - delay, fps, config: { damping: 15, stiffness: 110 } })

  return (
    <div
      style={{
        width: 300,
        height: 610,
        borderRadius: 48,
        background: 'linear-gradient(170deg, #1d1740, #0b0a1a)',
        border: '8px solid #2a2350',
        boxShadow: '0 50px 90px -30px rgba(0,0,0,0.85)',
        padding: 22,
        opacity: enter,
        transform: `scale(${scale * interpolate(enter, [0, 1], [0.82, 1])}) rotate(${rotate}deg) translateY(${interpolate(enter, [0, 1], [50, 0])}px)`,
      }}
    >
      <div
        style={{
          width: 86,
          height: 6,
          borderRadius: 99,
          background: 'rgba(255,255,255,0.14)',
          margin: '0 auto 24px',
        }}
      />
      {children}
    </div>
  )
}

/** The voting card as it appears on an audience phone. */
export function PhoneVote({
  options,
  tapIndex = -1,
  tapFrame = 0,
}: {
  options: { emoji: string; label: string; color: string }[]
  tapIndex?: number
  tapFrame?: number
}) {
  const frame = useCurrentFrame()

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <p style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 25, color: C.text, margin: '0 0 6px' }}>
        Which one should we ship first?
      </p>
      {options.map((option, i) => {
        const tapped = i === tapIndex && frame >= tapFrame
        const press = tapped
          ? interpolate(frame - tapFrame, [0, 4, 10], [1, 0.93, 1], { extrapolateRight: 'clamp' })
          : 1
        return (
          <div
            key={option.label}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              padding: '16px 18px',
              borderRadius: 20,
              background: tapped ? `${option.color}2e` : 'rgba(255,255,255,0.06)',
              border: `1px solid ${tapped ? option.color : 'rgba(255,255,255,0.1)'}`,
              transform: `scale(${press})`,
            }}
          >
            <span style={{ fontSize: 28 }}>{option.emoji}</span>
            <span style={{ fontFamily: SANS, fontWeight: 600, fontSize: 20, color: C.text }}>
              {option.label}
            </span>
          </div>
        )
      })}
    </div>
  )
}
