/* ===========================================================================
   The ten scenes, in order. Each one is a plain component that reads
   useCurrentFrame() relative to its own Sequence, so scenes can be reordered
   or re-timed without touching their internals.
   =========================================================================== */
import {
  interpolate, spring, useCurrentFrame, useVideoConfig,
} from 'remotion'
import { C, DISPLAY, SANS } from '../theme'
import { Quo } from '../components/Quo'
import { Bars, type BarSpec } from '../components/Bars'
import { Phone, PhoneVote } from '../components/Phone'
import { QrBlock } from '../components/QrBlock'

const OPTIONS = [
  { emoji: '📱', label: 'Mobile app', color: C.violet },
  { emoji: '🖥️', label: 'Web dashboard', color: C.cyan },
  { emoji: '🔌', label: 'Public API', color: C.pink },
  { emoji: '🌙', label: 'Dark mode', color: C.lime },
]

const BARS: BarSpec[] = [
  { emoji: '📱', label: 'Mobile app', target: 112, color: C.violet },
  { emoji: '🖥️', label: 'Web dashboard', target: 76, color: C.cyan },
  { emoji: '🔌', label: 'Public API', target: 43, color: C.pink },
  { emoji: '🌙', label: 'Dark mode', target: 23, color: C.lime },
]

const center: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexDirection: 'column',
}

function Title({ children, size = 76 }: { children: React.ReactNode; size?: number }) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const enter = spring({ frame, fps, config: { damping: 18, stiffness: 90 } })
  return (
    <h1
      style={{
        fontFamily: DISPLAY,
        fontWeight: 800,
        fontSize: size,
        lineHeight: 1.08,
        color: C.text,
        textAlign: 'center',
        margin: 0,
        maxWidth: 1240,
        opacity: enter,
        transform: `translateY(${interpolate(enter, [0, 1], [26, 0])}px)`,
      }}
    >
      {children}
    </h1>
  )
}

/* ------------------------------------------------------------------- 1 --- */
export function Hook() {
  const frame = useCurrentFrame()
  // Three question marks drift out and fade - the silence after a question.
  return (
    <div style={center}>
      <Quo size={210} />
      <div style={{ marginTop: 34 }}>
        <Title size={82}>
          A room full of people.
          <br />
          <span style={{ color: C.faint }}>And total silence.</span>
        </Title>
      </div>
      {[0, 1, 2].map((i) => {
        const local = frame - 20 - i * 14
        const o = interpolate(local, [0, 14, 44], [0, 0.5, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
        return (
          <span
            key={i}
            style={{
              position: 'absolute',
              left: `${34 + i * 16}%`,
              top: `${28 - i * 3}%`,
              fontSize: 72,
              opacity: o,
              transform: `translateY(${-local * 0.8}px) rotate(${(i - 1) * 14}deg)`,
              color: C.faint,
              fontFamily: DISPLAY,
            }}
          >
            ?
          </span>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------- 2 --- */
export function Scan() {
  return (
    <div style={{ ...center, flexDirection: 'row', gap: 110 }}>
      <QrBlock size={300} delay={4} />
      <div style={{ display: 'flex', gap: 28 }}>
        <Phone delay={18} rotate={-5} scale={0.82}>
          <PhoneVote options={OPTIONS} tapIndex={0} tapFrame={62} />
        </Phone>
        <Phone delay={30} rotate={5} scale={0.82}>
          <PhoneVote options={OPTIONS} tapIndex={1} tapFrame={74} />
        </Phone>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------- 3 --- */
export function Results() {
  return (
    <div style={{ ...center, gap: 40 }}>
      <Title size={58}>Which one should we ship first?</Title>
      <Bars bars={BARS} startFrame={10} width={940} />
    </div>
  )
}

/* ------------------------------------------------------------------- 4 --- */
export function Realtime() {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()

  const nodes = [
    { label: 'Postgres Changes', note: 'the tally, off the WAL' },
    { label: 'Broadcast', note: 'reactions, zero writes' },
    { label: 'Presence', note: 'who is in the room' },
  ]

  return (
    <div style={{ ...center, gap: 46 }}>
      <Title size={62}>One write. Every screen.</Title>
      <div style={{ display: 'flex', gap: 24 }}>
        {nodes.map((node, i) => {
          const enter = spring({ frame: frame - 12 - i * 8, fps, config: { damping: 16 } })
          const pulseT = (frame - 30 - i * 10) / 24
          const glow = pulseT > 0 ? Math.max(0, Math.sin(pulseT * Math.PI)) : 0
          return (
            <div
              key={node.label}
              style={{
                width: 320,
                padding: '34px 28px',
                borderRadius: 28,
                background: 'linear-gradient(180deg, rgba(255,255,255,0.09), rgba(255,255,255,0.04))',
                border: `1px solid rgba(255,255,255,${0.1 + glow * 0.35})`,
                boxShadow: `0 0 ${glow * 70}px ${C.cyan}44`,
                opacity: enter,
                transform: `translateY(${interpolate(enter, [0, 1], [30, 0])}px)`,
              }}
            >
              <p style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 30, color: C.text, margin: 0 }}>
                {node.label}
              </p>
              <p style={{ fontFamily: SANS, fontSize: 21, color: C.muted, margin: '10px 0 0' }}>
                {node.note}
              </p>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------- 5 --- */
export function Pulse() {
  const frame = useCurrentFrame()
  const emoji = ['🔥', '👏', '😂', '🤯', '❤️', '🎉']

  return (
    <div style={center}>
      <Title size={66}>The Pulse Wall</Title>
      {Array.from({ length: 26 }, (_, i) => {
        const born = i * 5
        const local = frame - born
        if (local < 0) return null
        const life = 58
        const progress = (local % life) / life
        const lane = ((i * 37) % 100) / 100
        return (
          <span
            key={i}
            style={{
              position: 'absolute',
              left: `${4 + lane * 90}%`,
              bottom: -90,
              fontSize: 48 + lane * 44,
              opacity: interpolate(progress, [0, 0.14, 0.78, 1], [0, 1, 1, 0]),
              transform: `translateY(${-progress * 1250}px) translateX(${Math.sin(progress * 5 + i) * 70}px) rotate(${(lane - 0.5) * 50}deg)`,
              filter: 'drop-shadow(0 8px 22px rgba(0,0,0,0.55))',
            }}
          >
            {emoji[i % emoji.length]}
          </span>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------- 6 --- */
export function Triage() {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()

  const scores = [
    { label: 'positivity', value: 54, color: C.amber },
    { label: 'quality', value: 81, color: C.lime },
    { label: 'toxicity', value: 12, color: C.cyan },
  ]

  return (
    <div style={{ ...center, gap: 40 }}>
      <div
        style={{
          width: 1020,
          padding: 44,
          borderRadius: 34,
          background: 'linear-gradient(180deg, rgba(255,255,255,0.09), rgba(255,255,255,0.04))',
          border: '1px solid rgba(255,255,255,0.11)',
        }}
      >
        <p style={{ fontFamily: SANS, fontSize: 38, color: C.text, margin: 0, lineHeight: 1.35 }}>
          “Your pricing honestly feels like a bait and switch. Why should we trust
          the next change?”
        </p>

        <div style={{ display: 'flex', gap: 22, marginTop: 36 }}>
          {scores.map((score, i) => {
            const grow = spring({ frame: frame - 24 - i * 9, fps, config: { damping: 17 } })
            const shown = Math.round(score.value * grow)
            return (
              <div key={score.label} style={{ flex: 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                  <span style={{ fontFamily: SANS, fontSize: 22, color: C.muted }}>{score.label}</span>
                  <span
                    style={{
                      fontFamily: DISPLAY,
                      fontWeight: 800,
                      fontSize: 26,
                      color: score.color,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {shown}
                  </span>
                </div>
                <div style={{ height: 12, borderRadius: 99, background: 'rgba(255,255,255,0.1)' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${score.value * grow}%`,
                      borderRadius: 99,
                      background: score.color,
                    }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </div>
      <Title size={50}>Scored the moment it arrives</Title>
    </div>
  )
}

/* ------------------------------------------------------------------- 7 --- */
export function Control() {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()

  const modes = [
    { title: 'Show everything', note: 'no filtering at all' },
    { title: 'Flag for me', note: 'marked on your screen only' },
    { title: 'Auto-hide', note: 'never reaches the room' },
  ]
  // The third option is the one that lands.
  const picked = Math.min(2, Math.floor((frame - 18) / 22))

  return (
    <div style={{ ...center, gap: 44 }}>
      <Title size={58}>Your room, your line</Title>
      <div style={{ display: 'flex', gap: 22 }}>
        {modes.map((mode, i) => {
          const enter = spring({ frame: frame - 8 - i * 7, fps, config: { damping: 16 } })
          const on = picked === i
          return (
            <div
              key={mode.title}
              style={{
                width: 330,
                padding: '32px 26px',
                borderRadius: 28,
                background: on ? 'rgba(124,92,255,0.2)' : 'rgba(255,255,255,0.055)',
                border: `2px solid ${on ? C.violetSoft : 'rgba(255,255,255,0.1)'}`,
                opacity: enter,
                transform: `translateY(${interpolate(enter, [0, 1], [26, 0])}px) scale(${on ? 1.04 : 1})`,
              }}
            >
              <p style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 30, color: C.text, margin: 0 }}>
                {mode.title}
              </p>
              <p style={{ fontFamily: SANS, fontSize: 21, color: C.muted, margin: '10px 0 0' }}>
                {mode.note}
              </p>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------- 8 --- */
export function Idea() {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const reveal = spring({ frame: frame - 20, fps, config: { damping: 18, stiffness: 80 } })

  const points = [
    'Name the specific thing that went wrong',
    'What is locked for existing customers',
    'How changes get announced from now on',
  ]

  return (
    <div style={{ ...center, gap: 32 }}>
      <span
        style={{
          fontFamily: SANS,
          fontWeight: 600,
          fontSize: 24,
          color: C.violetSoft,
          background: 'rgba(124,92,255,0.22)',
          padding: '10px 22px',
          borderRadius: 99,
        }}
      >
        🔒 Only the presenter sees this
      </span>

      <div
        style={{
          width: 1000,
          padding: 44,
          borderRadius: 32,
          background: 'rgba(124,92,255,0.13)',
          border: `1px solid ${C.violetSoft}55`,
          opacity: reveal,
          transform: `translateY(${interpolate(reveal, [0, 1], [34, 0])}px)`,
        }}
      >
        <p
          style={{
            fontFamily: SANS,
            fontWeight: 700,
            fontSize: 20,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: C.violetSoft,
            margin: '0 0 18px',
          }}
        >
          ✨ Say this
        </p>
        <p style={{ fontFamily: SANS, fontSize: 36, color: C.text, margin: 0, lineHeight: 1.35 }}>
          “That is fair — the last change landed badly and we did not explain it
          well. Here is what we are committing to.”
        </p>
        <div style={{ marginTop: 28, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {points.map((point, i) => {
            const show = spring({ frame: frame - 44 - i * 10, fps, config: { damping: 18 } })
            return (
              <div
                key={point}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 16,
                  opacity: show,
                  transform: `translateX(${interpolate(show, [0, 1], [-20, 0])}px)`,
                }}
              >
                <span style={{ width: 10, height: 10, borderRadius: 99, background: C.cyan }} />
                <span style={{ fontFamily: SANS, fontSize: 26, color: C.muted }}>{point}</span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------- 9 --- */
export function Replay() {
  const frame = useCurrentFrame()
  // The scrub head sweeps and the bars race to catch up with it.
  const t = interpolate(frame, [12, 100], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  const racing: BarSpec[] = BARS.map((bar, i) => ({
    ...bar,
    // Each option gains at a slightly different rate, so the order changes.
    target: Math.round(bar.target * Math.min(1, t * (1.35 - i * 0.12))),
  }))
  const ordered = [...racing].sort((a, b) => b.target - a.target)

  return (
    <div style={{ ...center, gap: 36 }}>
      <Title size={56}>Replay how the room decided</Title>
      <Bars bars={ordered} startFrame={-30} width={900} />
      <div
        style={{
          width: 900,
          height: 8,
          borderRadius: 99,
          background: 'rgba(255,255,255,0.12)',
          position: 'relative',
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            right: 'auto',
            width: `${t * 100}%`,
            borderRadius: 99,
            background: `linear-gradient(90deg, ${C.cyan}, ${C.violetSoft})`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: `${t * 100}%`,
            top: -9,
            width: 26,
            height: 26,
            marginLeft: -13,
            borderRadius: 99,
            background: '#fff',
            boxShadow: `0 0 26px ${C.cyan}`,
          }}
        />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ 10 --- */
export function Outro() {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const enter = spring({ frame: frame - 6, fps, config: { damping: 17 } })

  return (
    <div style={{ ...center, gap: 10 }}>
      <Quo size={200} />
      <h1
        style={{
          fontFamily: DISPLAY,
          fontWeight: 800,
          fontSize: 108,
          color: C.text,
          margin: '22px 0 0',
          opacity: enter,
          transform: `scale(${interpolate(enter, [0, 1], [0.86, 1])})`,
        }}
      >
        Quo
        <span
          style={{
            background: `linear-gradient(100deg, ${C.cyan}, ${C.violetSoft}, ${C.pink})`,
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            color: 'transparent',
          }}
        >
          rum
        </span>
      </h1>
      <p
        style={{
          fontFamily: SANS,
          fontSize: 34,
          color: C.muted,
          margin: '14px 0 0',
          opacity: interpolate(frame, [20, 36], [0, 1], { extrapolateRight: 'clamp' }),
        }}
      >
        Realtime audience voting · built entirely on Supabase
      </p>
    </div>
  )
}

export const SCENE_COMPONENTS: Record<string, React.FC> = {
  hook: Hook,
  scan: Scan,
  results: Results,
  realtime: Realtime,
  pulse: Pulse,
  triage: Triage,
  control: Control,
  idea: Idea,
  replay: Replay,
  outro: Outro,
}
