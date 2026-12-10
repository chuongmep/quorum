// ---------------------------------------------------------------------------
// Instant Replay: once a question closes, replay how the room actually made up
// its mind. Every vote row carries created_at, so the whole race can be
// reconstructed and scrubbed - no extra analytics table, no event pipeline.
// ---------------------------------------------------------------------------
import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { getVoteTimeline, type ResultRow } from '../lib/api'
import { colorFor } from '../lib/types'
import { PlayCute, ReplayCute } from '../icons'

const DURATION_MS = 6000

export function InstantReplay({
  questionId,
  results,
  onClose,
}: {
  questionId: string
  results: ResultRow[]
  onClose: () => void
}) {
  const [timeline, setTimeline] = useState<{ option_id: string; created_at: string }[]>([])
  const [progress, setProgress] = useState(0)
  const [playing, setPlaying] = useState(false)
  const frame = useRef<number>(0)

  useEffect(() => {
    void getVoteTimeline(questionId).then((rows) => {
      setTimeline(rows)
      setPlaying(rows.length > 0)
    })
  }, [questionId])

  useEffect(() => {
    if (!playing) return
    const start = performance.now() - progress * DURATION_MS

    const tick = (now: number) => {
      const next = Math.min(1, (now - start) / DURATION_MS)
      setProgress(next)
      if (next < 1) frame.current = requestAnimationFrame(tick)
      else setPlaying(false)
    }

    frame.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame.current)
  }, [playing]) // eslint-disable-line react-hooks/exhaustive-deps

  // Map wall-clock vote times onto the 0..1 scrub position.
  const counts = useMemo(() => {
    const tally = new Map<string, number>()
    if (!timeline.length) return tally

    const first = new Date(timeline[0].created_at).getTime()
    const last = new Date(timeline[timeline.length - 1].created_at).getTime()
    const span = Math.max(1, last - first)
    const cutoff = first + span * progress

    for (const vote of timeline) {
      if (new Date(vote.created_at).getTime() <= cutoff) {
        tally.set(vote.option_id, (tally.get(vote.option_id) ?? 0) + 1)
      }
    }
    return tally
  }, [timeline, progress])

  const max = Math.max(1, ...results.map((r) => r.votes))
  const shown = [...results].sort((a, b) => (counts.get(b.option_id) ?? 0) - (counts.get(a.option_id) ?? 0))
  const elapsedSeconds = timeline.length
    ? Math.round(
        ((new Date(timeline[timeline.length - 1].created_at).getTime() -
          new Date(timeline[0].created_at).getTime()) /
          1000) *
          progress,
      )
    : 0

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-40 flex items-center justify-center bg-ink-900/85 p-6 backdrop-blur-xl"
    >
      <div className="w-full max-w-3xl">
        <header className="mb-6 flex items-center gap-3">
          <ReplayCute size={22} className="text-cyan" />
          <h2 className="display text-2xl font-extrabold">Instant replay</h2>
          <span className="rounded-full bg-white/8 px-2.5 py-1 text-xs text-white/55">
            {timeline.length} votes · {elapsedSeconds}s
          </span>
          <button onClick={onClose} className="btn btn-ghost ml-auto px-3 py-1.5 text-sm">
            Close
          </button>
        </header>

        <div className="space-y-3">
          {shown.map((row) => {
            const value = counts.get(row.option_id) ?? 0
            const index = results.findIndex((r) => r.option_id === row.option_id)
            const color = colorFor(index)
            return (
              <motion.div
                key={row.option_id}
                layout
                transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                className="flex items-center gap-4"
              >
                <span className="display w-44 shrink-0 truncate text-right text-lg font-bold">
                  {row.emoji} {row.label}
                </span>
                <div className="h-9 flex-1 overflow-hidden rounded-xl bg-white/7">
                  <div
                    className="h-full rounded-xl transition-[width] duration-100"
                    style={{
                      width: `${(value / max) * 100}%`,
                      background: `linear-gradient(90deg, ${color}, ${color}77)`,
                    }}
                  />
                </div>
                <span className="display w-12 tabular-nums text-xl font-extrabold">{value}</span>
              </motion.div>
            )
          })}
        </div>

        <div className="mt-7 flex items-center gap-4">
          <button
            onClick={() => {
              if (progress >= 1) setProgress(0)
              setPlaying((p) => !p)
            }}
            className="btn h-11 w-11 rounded-full p-0"
            aria-label={playing ? 'Pause replay' : 'Play replay'}
          >
            {playing ? <span className="text-sm font-black">II</span> : <PlayCute size={18} />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.001}
            value={progress}
            onChange={(e) => {
              setPlaying(false)
              setProgress(Number(e.target.value))
            }}
            className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-white/15 accent-violet"
            aria-label="Scrub replay"
          />
        </div>

        {!timeline.length && (
          <p className="mt-6 text-center text-sm text-white/45">
            No votes were cast on this question.
          </p>
        )}
      </div>
    </motion.div>
  )
}
