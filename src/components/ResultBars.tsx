// ---------------------------------------------------------------------------
// The results chart. Bars grow with a spring, the leader lifts slightly, and
// counts roll rather than jump so a vote landing is visible from the back row.
// ---------------------------------------------------------------------------
import { AnimatePresence, motion } from 'framer-motion'
import { colorFor } from '../lib/types'
import { CheckCute } from '../icons'

export type Bar = {
  option_id: string
  label: string
  emoji: string | null
  votes: number
}

type Props = {
  bars: Bar[]
  /** The option this viewer picked, highlighted with a tick. */
  myChoice?: string | null
  /** Stage view uses bigger type and taller rows. */
  size?: 'stage' | 'panel'
  /** Hide numbers until the host reveals them. */
  hideCounts?: boolean
}

export function ResultBars({ bars, myChoice, size = 'panel', hideCounts = false }: Props) {
  const total = bars.reduce((sum, b) => sum + b.votes, 0)
  const max = Math.max(1, ...bars.map((b) => b.votes))
  const stage = size === 'stage'

  return (
    <div className={stage ? 'space-y-4' : 'space-y-2.5'}>
      {bars.map((bar, index) => {
        const pct = total ? Math.round((bar.votes / total) * 1000) / 10 : 0
        const width = (bar.votes / max) * 100
        const leading = bar.votes === max && bar.votes > 0
        const color = colorFor(index)

        return (
          <motion.div
            key={bar.option_id}
            layout
            transition={{ type: 'spring', stiffness: 260, damping: 26 }}
            className="relative overflow-hidden rounded-2xl glass"
            style={{ borderColor: leading ? `${color}66` : undefined }}
          >
            {/* the growing fill */}
            <motion.div
              className="absolute inset-y-0 left-0"
              style={{
                background: `linear-gradient(90deg, ${color}dd, ${color}55)`,
                boxShadow: leading ? `0 0 40px ${color}55` : undefined,
              }}
              initial={{ width: 0 }}
              animate={{ width: `${hideCounts ? 0 : width}%` }}
              transition={{ type: 'spring', stiffness: 120, damping: 20 }}
            />

            <div
              className={`relative flex items-center gap-3 ${
                stage ? 'px-6 py-5' : 'px-4 py-3'
              }`}
            >
              {bar.emoji && (
                <span className={stage ? 'text-4xl' : 'text-xl'} aria-hidden="true">
                  {bar.emoji}
                </span>
              )}

              <span
                className={`display flex-1 truncate font-bold ${
                  stage ? 'text-3xl' : 'text-base'
                }`}
              >
                {bar.label}
              </span>

              <AnimatePresence>
                {myChoice === bar.option_id && (
                  <motion.span
                    initial={{ scale: 0, rotate: -30 }}
                    animate={{ scale: 1, rotate: 0 }}
                    exit={{ scale: 0 }}
                    className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-ink-800"
                    title="Your pick"
                  >
                    <CheckCute size={15} />
                  </motion.span>
                )}
              </AnimatePresence>

              {!hideCounts && (
                <span className={`display tabular-nums font-extrabold ${stage ? 'text-3xl' : 'text-base'}`}>
                  <RollingNumber value={bar.votes} />
                  <span className="ml-2 text-white/50" style={{ fontSize: '0.62em' }}>
                    {pct}%
                  </span>
                </span>
              )}
            </div>
          </motion.div>
        )
      })}

      {!bars.length && (
        <p className="py-8 text-center text-white/45">No options on this question yet.</p>
      )}
    </div>
  )
}

/** Counts that roll up instead of snapping - reads as momentum on stage. */
function RollingNumber({ value }: { value: number }) {
  return (
    <span className="relative inline-block overflow-hidden align-bottom">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          initial={{ y: '-70%', opacity: 0 }}
          animate={{ y: '0%', opacity: 1 }}
          exit={{ y: '70%', opacity: 0, position: 'absolute' }}
          transition={{ type: 'spring', stiffness: 400, damping: 30 }}
          className="inline-block"
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}
