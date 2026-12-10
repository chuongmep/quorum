import { motion } from 'framer-motion'
import { PULSE_EMOJI } from '../lib/types'

/** The audience's tap pad. Taps broadcast instantly and tally in the background. */
export function ReactionBar({ onPulse }: { onPulse: (emoji: string) => void }) {
  return (
    <div className="no-select flex items-center justify-center gap-2">
      {PULSE_EMOJI.map((emoji) => (
        <motion.button
          key={emoji}
          onClick={() => onPulse(emoji)}
          whileTap={{ scale: 0.82 }}
          whileHover={{ scale: 1.12, y: -3 }}
          className="glass flex h-12 w-12 items-center justify-center rounded-2xl text-2xl"
          aria-label={`React with ${emoji}`}
        >
          {emoji}
        </motion.button>
      ))}
    </div>
  )
}
