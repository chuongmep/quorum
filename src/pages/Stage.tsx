// ===========================================================================
// The presenter's screen. Two columns: the stage itself on the left (what the
// projector shows), and the presenter's private desk on the right - audience
// questions with AI triage, the AI Idea button, and the moderation settings.
//
// The right column is host-only by construction: question_insights is readable
// only by the event's host, so even an audience member who guessed this URL
// would see nothing from it.
// ===========================================================================
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  closeQuestion, getEventByCode, getResults, listQuestions,
  reapplyModeration, setLiveQuestion, updateEvent, type ResultRow,
} from '../lib/api'
import { supabase } from '../lib/supabase'
import { useLiveRoom } from '../hooks/useLiveRoom'
import { useAudienceQuestions } from '../hooks/useAudienceQuestions'
import type { ModerationMode, PollEvent, Question } from '../lib/types'
import { Logo } from '../components/Logo'
import { JoinPanel } from '../components/JoinPanel'
import { ResultBars } from '../components/ResultBars'
import { PulseWall } from '../components/PulseWall'
import { LiveBadge } from '../components/LiveBadge'
import { PresenterQA } from '../components/PresenterQA'
import { InstantReplay } from '../components/InstantReplay'
import {
  Quo, BarsCute, PlayCute, ReplayCute, SettingsCute, ShieldCute, UsersCute,
} from '../icons'

export default function Stage() {
  const { code = '' } = useParams()

  const [event, setEvent] = useState<PollEvent | null>(null)
  const [questions, setQuestions] = useState<Question[]>([])
  const [results, setResults] = useState<ResultRow[]>([])
  const [replay, setReplay] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [isHost, setIsHost] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const live = questions.find((q) => q.state === 'live') ?? null

  /* --------------------------------------------------------------- load --- */
  const loadEvent = useCallback(async () => {
    const found = await getEventByCode(code)
    if (!found) {
      setError(`No event with code ${code.toUpperCase()}.`)
      return null
    }
    setEvent(found)

    const { data } = await supabase.auth.getUser()
    setIsHost(data.user?.id === found.host_id)

    const qs = await listQuestions(found.id)
    setQuestions(qs)
    return found
  }, [code])

  useEffect(() => { void loadEvent().catch((e) => setError(String(e))) }, [loadEvent])

  const refreshResults = useCallback(async () => {
    if (live) setResults(await getResults(live.id))
    else setResults([])
  }, [live])

  useEffect(() => { void refreshResults() }, [refreshResults])

  const { viewers, peakViewers, connected, pulses, dropPulse } = useLiveRoom({
    eventId: event?.id ?? null,
    onVote: () => void refreshResults(),
    onQuestionChange: () => void loadEvent(),
  })

  const { questions: audienceQuestions, refresh: refreshQA } = useAudienceQuestions(event?.id ?? null)

  /* ------------------------------------------------------------ actions --- */
  async function activate(questionId: string) {
    await setLiveQuestion(questionId)
    await loadEvent()
  }

  async function stop() {
    if (!live) return
    await closeQuestion(live.id)
    await loadEvent()
    setReplay(true)
  }

  async function patchEvent(patch: Partial<PollEvent>) {
    if (!event) return
    await updateEvent(event.id, patch)
    setEvent({ ...event, ...patch })
    if ('moderation_mode' in patch || 'positivity_threshold' in patch) {
      await reapplyModeration(event.id)
      await refreshQA()
    }
  }

  /* ------------------------------------------------------------- render --- */
  if (error) {
    return (
      <main className="grid min-h-full place-items-center p-8 text-center">
        <div>
          <Quo size={96} className="mx-auto" />
          <p className="display mt-4 text-2xl font-bold">{error}</p>
          <Link to="/host" className="btn mt-6">Back to my events</Link>
        </div>
      </main>
    )
  }

  if (!event) {
    return (
      <main className="grid min-h-full place-items-center">
        <Quo size={96} className="animate-[float_2.4s_ease-in-out_infinite]" />
      </main>
    )
  }

  const totalVotes = results.reduce((sum, r) => sum + r.votes, 0)
  const flagged = audienceQuestions.filter((q) => q.visibility !== 'visible').length

  return (
    <>
      <PulseWall pulses={pulses} onDone={dropPulse} />

      <AnimatePresence>
        {replay && live && (
          <InstantReplay questionId={live.id} results={results} onClose={() => setReplay(false)} />
        )}
      </AnimatePresence>

      <div className="flex min-h-full flex-col xl:h-screen xl:flex-row">
        {/* ------------------------------------------------------- stage -- */}
        <main className="flex min-w-0 flex-1 flex-col p-6 xl:p-10">
          <header className="flex flex-wrap items-center gap-3">
            <Logo size={32} to="/host" />
            <span className="code-chip ml-2 text-2xl">{event.code}</span>
            <div className="ml-auto flex items-center gap-2">
              <LiveBadge viewers={viewers} connected={connected} />
              {isHost && (
                <button
                  onClick={() => setShowSettings((s) => !s)}
                  className="btn btn-ghost h-9 w-9 p-0"
                  aria-label="Event settings"
                >
                  <SettingsCute size={17} />
                </button>
              )}
            </div>
          </header>

          <AnimatePresence>
            {showSettings && isHost && (
              <SettingsPanel event={event} onPatch={patchEvent} />
            )}
          </AnimatePresence>

          <div className="mt-8 flex min-h-0 flex-1 flex-col">
            {live ? (
              <>
                <motion.h1
                  key={live.id}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="display text-balance text-4xl font-extrabold leading-tight xl:text-5xl"
                >
                  {live.prompt}
                </motion.h1>

                <p className="mt-3 flex items-center gap-4 text-sm text-white/45">
                  <span className="inline-flex items-center gap-1.5">
                    <BarsCute size={15} /> {totalVotes} votes
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <UsersCute size={15} /> peak {peakViewers}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCute size={15} /> one vote per{' '}
                    {event.dedupe_mode === 'ip' ? 'network' : 'device'}
                  </span>
                </p>

                <div className="mt-7 flex-1">
                  <ResultBars
                    bars={results.map((r) => ({
                      option_id: r.option_id,
                      label: r.label,
                      emoji: r.emoji,
                      votes: r.votes,
                    }))}
                    size="stage"
                  />
                </div>
              </>
            ) : (
              <div className="grid flex-1 place-items-center text-center">
                <div>
                  <Quo size={120} className="mx-auto animate-[float_6s_ease-in-out_infinite]" />
                  <h1 className="display mt-5 text-3xl font-extrabold">
                    {questions.length ? 'Pick a question to put on stage' : 'No questions yet'}
                  </h1>
                  <p className="mt-2 text-white/50">
                    {questions.length
                      ? 'The room is already watching this screen.'
                      : 'Add some in the event editor first.'}
                  </p>
                  {!questions.length && (
                    <Link to={`/host/${event.code}`} className="btn mt-6">Open editor</Link>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* host controls - plain row of buttons, nothing clever */}
          {isHost && questions.length > 0 && (
            <footer className="mt-8 flex flex-wrap items-center gap-2 border-t border-white/8 pt-5">
              {questions.map((question, index) => (
                <button
                  key={question.id}
                  onClick={() => activate(question.id)}
                  className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                    question.state === 'live'
                      ? 'bg-white text-ink-800'
                      : question.state === 'closed'
                        ? 'bg-white/6 text-white/40'
                        : 'bg-white/10 text-white/70 hover:bg-white/16'
                  }`}
                  title={question.prompt}
                >
                  {index + 1}
                </button>
              ))}

              {live && (
                <>
                  <button onClick={stop} className="btn btn-ghost ml-2 px-3.5 py-2 text-sm">
                    Close voting
                  </button>
                  <button onClick={() => setReplay(true)} className="btn px-3.5 py-2 text-sm">
                    <ReplayCute size={15} /> Replay
                  </button>
                </>
              )}
              {!live && questions.some((q) => q.state !== 'closed') && (
                <button
                  onClick={() => activate(questions.find((q) => q.state !== 'closed')!.id)}
                  className="btn ml-2 px-3.5 py-2 text-sm"
                >
                  <PlayCute size={15} /> Start
                </button>
              )}
              <Link to={`/host/${event.code}`} className="btn btn-ghost ml-auto px-3.5 py-2 text-sm">
                Edit questions
              </Link>
            </footer>
          )}
        </main>

        {/* -------------------------------------- presenter-only sidebar -- */}
        <aside className="flex w-full shrink-0 flex-col border-t border-white/8 bg-ink-900/55 p-6 xl:w-[26rem] xl:border-l xl:border-t-0">
          <div className="mb-5">
            <JoinPanel code={event.code} size={isHost ? 'panel' : 'stage'} />
          </div>

          {isHost ? (
            <>
              {flagged > 0 && (
                <p className="mb-3 rounded-xl bg-amber/14 px-3 py-2 text-xs text-amber">
                  {flagged} question{flagged > 1 ? 's' : ''} held back by your moderation setting.
                </p>
              )}
              <PresenterQA event={event} questions={audienceQuestions} onChange={refreshQA} />
            </>
          ) : (
            <p className="text-sm text-white/40">
              Sign in as the host of this event to see the question desk.
            </p>
          )}
        </aside>
      </div>
    </>
  )
}

/* ------------------------------------------------------------- settings --- */

const MODES: { value: ModerationMode; title: string; blurb: string }[] = [
  { value: 'off', title: 'Show everything', blurb: 'No filtering. Every question reaches the room.' },
  { value: 'flag', title: 'Flag for me', blurb: 'Rough questions stay visible but get marked on your screen.' },
  { value: 'auto_hide', title: 'Auto-hide', blurb: 'Anything under your positivity line never reaches the room.' },
]

function SettingsPanel({
  event,
  onPatch,
}: {
  event: PollEvent
  onPatch: (patch: Partial<PollEvent>) => Promise<void>
}) {
  return (
    <motion.section
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      className="mt-5 overflow-hidden"
    >
      <div className="glass rounded-xl2 p-5">
        <h3 className="display mb-3 text-base font-bold">Question moderation</h3>

        <div className="grid gap-2 sm:grid-cols-3">
          {MODES.map((mode) => (
            <button
              key={mode.value}
              onClick={() => onPatch({ moderation_mode: mode.value })}
              className={`rounded-2xl border p-3 text-left transition ${
                event.moderation_mode === mode.value
                  ? 'border-violet-soft bg-violet/18'
                  : 'border-white/10 bg-white/5 hover:bg-white/9'
              }`}
            >
              <p className="text-sm font-bold">{mode.title}</p>
              <p className="mt-1 text-xs leading-snug text-white/50">{mode.blurb}</p>
            </button>
          ))}
        </div>

        {event.moderation_mode !== 'off' && (
          <label className="mt-4 block">
            <span className="flex items-center justify-between text-sm">
              <span className="text-white/65">Positivity line</span>
              <span className="display font-bold">{event.positivity_threshold}</span>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={event.positivity_threshold}
              onChange={(e) => void onPatch({ positivity_threshold: Number(e.target.value) })}
              className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-violet"
            />
            <span className="mt-1.5 block text-xs text-white/40">
              Questions scoring below this are{' '}
              {event.moderation_mode === 'auto_hide' ? 'hidden from the room' : 'flagged on your screen'}.
            </span>
          </label>
        )}

        <div className="mt-5 grid gap-2 sm:grid-cols-3">
          <Toggle
            label="Audience questions"
            on={event.allow_questions}
            onChange={(on) => onPatch({ allow_questions: on })}
          />
          <Toggle
            label="Pulse Wall"
            on={event.allow_reactions}
            onChange={(on) => onPatch({ allow_reactions: on })}
          />
          <Toggle
            label="One vote per network"
            on={event.dedupe_mode === 'ip'}
            onChange={(on) => onPatch({ dedupe_mode: on ? 'ip' : 'device' })}
            hint="Strict, but a whole venue often shares one IP."
          />
        </div>
      </div>
    </motion.section>
  )
}

function Toggle({
  label, on, onChange, hint,
}: {
  label: string
  on: boolean
  onChange: (on: boolean) => void
  hint?: string
}) {
  return (
    <button
      onClick={() => onChange(!on)}
      className="flex items-start gap-2.5 rounded-2xl border border-white/10 bg-white/5 p-3 text-left hover:bg-white/9"
    >
      <span
        className={`mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition ${
          on ? 'bg-lime' : 'bg-white/20'
        }`}
      >
        <span
          className={`h-4 w-4 rounded-full bg-white transition ${on ? 'translate-x-4' : ''}`}
        />
      </span>
      <span>
        <span className="block text-sm font-semibold">{label}</span>
        {hint && <span className="mt-0.5 block text-[11px] leading-snug text-white/40">{hint}</span>}
      </span>
    </button>
  )
}
