import type { AudienceQuestion } from '../lib/types'
import { BrainCute } from '../icons'

/** Colour follows the score, so the host reads the room at a glance. */
function tone(value: number) {
  if (value >= 70) return { color: '#b6ff6b', label: 'positive' }
  if (value >= 50) return { color: '#ffc84d', label: 'mixed' }
  return { color: '#ff6b9d', label: 'negative' }
}

export function ScorePill({ question }: { question: AudienceQuestion }) {
  if (question.ai_state === 'pending') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/8 px-2.5 py-1 text-xs text-white/55">
        <BrainCute size={13} className="animate-pulse" />
        scoring…
      </span>
    )
  }

  if (question.ai_state === 'failed' || question.positivity === null) {
    return (
      <span className="rounded-full bg-white/8 px-2.5 py-1 text-xs text-white/45">
        not scored
      </span>
    )
  }

  const t = tone(question.positivity)

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
      style={{ background: `${t.color}1f`, color: t.color }}
      title={`positivity ${question.positivity} · quality ${question.quality} · toxicity ${question.toxicity}${
        question.ai_engine ? ` · ${question.ai_engine}` : ''
      }`}
    >
      <BrainCute size={13} />
      {question.positivity}
      <span className="font-normal opacity-70">{t.label}</span>
    </span>
  )
}

/** Thin quality meter used in the presenter list. */
export function QualityMeter({ value }: { value: number | null }) {
  if (value === null) return null
  return (
    <span className="inline-flex items-center gap-1.5" title={`question quality ${value}/100`}>
      <span className="h-1.5 w-12 overflow-hidden rounded-full bg-white/12">
        <span
          className="block h-full rounded-full bg-cyan"
          style={{ width: `${value}%` }}
        />
      </span>
      <span className="text-[11px] tabular-nums text-white/45">{value}</span>
    </span>
  )
}
