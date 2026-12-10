// ===========================================================================
// The presenter's Q&A desk. Everything in this component is behind the host's
// own screen - the audience sees none of it.
//
//   * every question with its AI triage scores
//   * one click to show, flag or hide
//   * "AI Idea", which drafts an answer the presenter can read out loud
//
// The suggestion itself is stored in question_insights, a table whose RLS
// policy admits the event's host and nobody else.
// ===========================================================================
import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { AudienceQuestion, PollEvent, Visibility } from '../lib/types'
import { markAnswered, setVisibility, suggestAnswer, type Suggestion } from '../lib/api'
import { ScorePill, QualityMeter } from './ScorePill'
import {
  ArrowUpCute, CheckCute, EyeCute, EyeOffCute, FlagCute, LockCute, SparkleCute,
} from '../icons'

const VIS_STYLE: Record<Visibility, string> = {
  visible: 'border-white/10',
  flagged: 'border-amber/45',
  hidden: 'border-pink/40 opacity-70',
}

export function PresenterQA({
  event,
  questions,
  onChange,
}: {
  event: PollEvent
  questions: AudienceQuestion[]
  onChange: () => void
}) {
  const [filter, setFilter] = useState<'all' | 'visible' | 'needs_review'>('all')

  const shown = questions.filter((q) => {
    if (filter === 'visible') return q.visibility === 'visible'
    if (filter === 'needs_review') return q.visibility !== 'visible'
    return true
  })

  const needsReview = questions.filter((q) => q.visibility !== 'visible').length

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <header className="mb-3 flex items-center gap-2">
        <h3 className="display text-lg font-bold">Audience questions</h3>
        <span className="rounded-full bg-white/8 px-2 py-0.5 text-xs text-white/55">
          {questions.length}
        </span>
        <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-violet/18 px-2.5 py-1 text-[11px] font-semibold text-violet-soft">
          <LockCute size={12} /> only you see this
        </span>
      </header>

      <div className="mb-3 flex gap-1.5 text-xs">
        {([
          ['all', `All ${questions.length}`],
          ['visible', 'On screen'],
          ['needs_review', `Needs review${needsReview ? ` ${needsReview}` : ''}`],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`rounded-full px-3 py-1.5 font-medium transition ${
              filter === key ? 'bg-white text-ink-800' : 'bg-white/7 text-white/60 hover:bg-white/12'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
        <AnimatePresence initial={false}>
          {shown.map((question) => (
            <QuestionCard
              key={question.id}
              event={event}
              question={question}
              onChange={onChange}
            />
          ))}
        </AnimatePresence>

        {!shown.length && (
          <p className="py-10 text-center text-sm text-white/40">
            Nothing here yet. Questions appear the moment someone sends one.
          </p>
        )}
      </div>
    </section>
  )
}

function QuestionCard({
  event,
  question,
  onChange,
}: {
  event: PollEvent
  question: AudienceQuestion
  onChange: () => void
}) {
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null)
  const [thinking, setThinking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function askAi() {
    setThinking(true)
    setError(null)
    try {
      setSuggestion(await suggestAnswer(question.id, event.title))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI Idea is unavailable')
    } finally {
      setThinking(false)
    }
  }

  async function move(visibility: Visibility) {
    await setVisibility(question.id, visibility)
    onChange()
  }

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0 }}
      className={`glass rounded-2xl border p-3.5 ${VIS_STYLE[question.visibility]}`}
    >
      <p className={`text-[15px] leading-snug ${question.answered ? 'text-white/45 line-through' : ''}`}>
        {question.body}
      </p>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <ScorePill question={question} />
        <QualityMeter value={question.quality} />

        {question.ai_labels.map((label) => (
          <span key={label} className="rounded-full bg-white/7 px-2 py-0.5 text-[11px] text-white/50">
            {label.replace(/_/g, ' ')}
          </span>
        ))}

        {question.upvotes > 0 && (
          <span className="inline-flex items-center gap-1 text-xs text-white/55">
            <ArrowUpCute size={13} /> {question.upvotes}
          </span>
        )}

        {question.visibility !== 'visible' && (
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              question.visibility === 'flagged' ? 'bg-amber/20 text-amber' : 'bg-pink/20 text-pink'
            }`}
          >
            {question.visibility === 'flagged' ? 'flagged for you' : 'hidden from room'}
          </span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <button onClick={askAi} disabled={thinking} className="btn px-3 py-1.5 text-xs">
          <SparkleCute size={14} className={thinking ? 'animate-spin' : ''} />
          {thinking ? 'Thinking…' : 'AI Idea'}
        </button>

        {question.visibility !== 'visible' && (
          <button onClick={() => move('visible')} className="btn btn-ghost px-3 py-1.5 text-xs">
            <EyeCute size={14} /> Show
          </button>
        )}
        {question.visibility !== 'flagged' && (
          <button onClick={() => move('flagged')} className="btn btn-ghost px-3 py-1.5 text-xs">
            <FlagCute size={14} /> Flag
          </button>
        )}
        {question.visibility !== 'hidden' && (
          <button onClick={() => move('hidden')} className="btn btn-ghost px-3 py-1.5 text-xs">
            <EyeOffCute size={14} /> Hide
          </button>
        )}
        <button
          onClick={async () => {
            await markAnswered(question.id, !question.answered)
            onChange()
          }}
          className="btn btn-ghost px-3 py-1.5 text-xs"
        >
          <CheckCute size={14} /> {question.answered ? 'Reopen' : 'Answered'}
        </button>
      </div>

      {error && <p className="mt-2.5 text-xs text-pink">{error}</p>}

      <AnimatePresence>
        {suggestion && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-3 overflow-hidden"
          >
            <div className="rounded-2xl border border-violet/30 bg-violet/10 p-3.5">
              <p className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-violet-soft">
                <SparkleCute size={12} /> Say this
              </p>
              <p className="text-[15px] leading-snug">{suggestion.opener}</p>

              {suggestion.talking_points.length > 0 && (
                <ul className="mt-2.5 space-y-1.5">
                  {suggestion.talking_points.map((point) => (
                    <li key={point} className="flex gap-2 text-sm text-white/70">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan" />
                      {point}
                    </li>
                  ))}
                </ul>
              )}

              {suggestion.tone_advice && (
                <p className="mt-2.5 text-xs italic text-white/50">{suggestion.tone_advice}</p>
              )}

              <button
                onClick={() => setSuggestion(null)}
                className="mt-3 text-xs text-white/45 underline-offset-2 hover:underline"
              >
                dismiss
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  )
}
