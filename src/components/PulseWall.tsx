// ---------------------------------------------------------------------------
// The Pulse Wall: emoji the audience taps on their phones, flying up the stage
// screen. These arrive over Realtime Broadcast, so there is no insert, no
// replication lag and no write cost - a tap shows up in well under a second.
// ---------------------------------------------------------------------------
import { AnimatePresence, motion } from 'framer-motion'
import type { Pulse } from '../hooks/useLiveRoom'

export function PulseWall({
  pulses,
  onDone,
}: {
  pulses: Pulse[]
  onDone: (id: number) => void
}) {
  return (
    <div className="pointer-events-none fixed inset-0 z-30 overflow-hidden">
      <AnimatePresence>
        {pulses.map((pulse) => (
          <motion.span
            key={pulse.id}
            className="absolute select-none"
            style={{
              left: `${6 + pulse.lane * 88}%`,
              bottom: '-4rem',
              fontSize: `${2.2 + pulse.lane * 1.6}rem`,
              filter: 'drop-shadow(0 6px 18px rgba(0,0,0,.55))',
            }}
            initial={{ y: 0, opacity: 0, scale: 0.4 }}
            animate={{
              y: '-105vh',
              opacity: [0, 1, 1, 0],
              scale: [0.4, 1.15, 1, 0.9],
              x: [0, (pulse.lane - 0.5) * 120, (pulse.lane - 0.5) * -60],
              rotate: [0, (pulse.lane - 0.5) * 50],
            }}
            exit={{ opacity: 0 }}
            transition={{ duration: 3.6 + pulse.lane, ease: 'easeOut' }}
            onAnimationComplete={() => onDone(pulse.id)}
            aria-hidden="true"
          >
            {pulse.emoji}
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  )
}
