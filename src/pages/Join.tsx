// ===========================================================================
// The audience view. Opened by scanning a QR code, so it has to work on a
// phone, on venue wifi, with one thumb, in one tap.
//
// Sequence on load: anonymous session -> identify (IP + cookie) -> join_event.
// After that the phone holds a realtime channel for the live question and
// sends its reactions over broadcast.
// ===========================================================================
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ensureSession } from '../lib/supabase'
import { cachedToken, identify } from '../lib/identity'
import {
  bumpReaction, castVote, getResults, joinEvent, myUpvotes, submitQuestion, toggleUpvote,
  type ResultRow,
} from '../lib/api'
import { useLiveRoom } from '../hooks/useLiveRoom'
import { useAudienceQuestions } from '../hooks/useAudienceQuestions'
import type { Identity, JoinPayload } from '../lib/types'
import { colorFor } from '../lib/types'
import { Logo } from '../components/Logo'
import { ResultBars } from '../components/ResultBars'
import { ReactionBar } from '../components/ReactionBar'
import { PulseWall } from '../components/PulseWall'
import { LiveBadge } from '../components/LiveBadge'
import { Quo, ArrowUpCute, ChatCute, CheckCute, ShieldCute } from '../icons'

export default function Join() {
  const { code = '' } = useParams()
  const navigate = useNavigate()

  const [identity, setIdentity] = useState<Identity | null>(null)
  const [payload, setPayload] = useState<JoinPayload | null>(null)
  const [results, setResults] = useState<ResultRow[]>([])
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [tab, setTab] = useState<'vote' | 'ask'>('vote')

  const eventId = payload?.event.id ?? null
  const question = payload?.question ?? null
  const myChoice = question ? payload?.my_votes?.[question.id] ?? null : null

  /* --------------------------------------------------------------- boot --- */
  const load = useCallback(async () => {
    const data = await joinEvent(code, cachedToken())
    setPayload(data)
    if (data.question) setResults(await getResults(data.question.id))
    return data
  }, [code])

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        await ensureSession()
        const who = await identify()
        if (!alive) return
        setIdentity(who)
        const data = await joinEvent(code, who.cookie_token)
        if (!alive) return
        setPayload(data)
        if (data.question) setResults(await getResults(data.question.id))
      } catch (err) {
        if (alive) {
          setError(
            err instanceof Error && err.message.includes('not found')
              ? `No event with code ${code.toUpperCase()}.`
              : err instanceof Error ? err.message : 'Could not join this event',
          )
        }
      }
    })()
    return () => { alive = false }
  }, [code])

  /* ----------------------------------------------------------- realtime --- */
  const refreshResults = useCallback(async () => {
    if (question) setResults(await getResults(question.id))
  }, [question])

  const { viewers, connected, pulses, sendPulse, dropPulse } = useLiveRoom({
    eventId,
    onVote: () => void refreshResults(),
    onQuestionChange: () => void load(),
  })

  /* -------------------------------------------------------------- votes --- */
  async function vote(optionId: string) {
    if (!identity || !question || pending) return
    setPending(optionId)
    setNotice(null)
    try {
      const outcome = await castVote(optionId, identity.cookie_token)
      setPayload((current) =>
        current
          ? {
              ...current,
              my_votes: { ...current.my_votes, [question.id]: outcome.option_id },
            }
          : current,
      )
      if (!outcome.accepted) {
        setNotice(
          outcome.reason === 'already_voted_ip'
            ? 'This event allows one vote per network, and yours is already counted.'
            : 'You already voted on this one - here is what you picked.',
        )
      }
      await refreshResults()
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Vote did not go through')
    } finally {
      setPending(null)
    }
  }

  function pulse(emoji: string) {
    sendPulse(emoji)
    if (eventId) void bumpReaction(eventId, emoji).catch(() => {})
    if (navigator.vibrate) navigator.vibrate(12)
  }

  /* ------------------------------------------------------------- render --- */
  if (error) {
    return (
      <Shell>
        <div className="glass mx-auto mt-24 max-w-sm rounded-blob p-8 text-center">
          <Quo size={84} className="mx-auto" />
          <h2 className="display mt-4 text-2xl font-bold">Hmm, nothing here</h2>
          <p className="mt-2 text-sm text-white/55">{error}</p>
          <button onClick={() => navigate('/')} className="btn mt-6">Back to start</button>
        </div>
      </Shell>
    )
  }

  if (!payload) {
    return (
      <Shell>
        <div className="mt-32 text-center">
          <Quo size={96} className="mx-auto animate-[float_2.4s_ease-in-out_infinite]" />
          <p className="mt-5 text-white/55">Finding your seat…</p>
        </div>
      </Shell>
    )
  }

  const voted = Boolean(myChoice)

  return (
    <Shell>
      <PulseWall pulses={pulses} onDone={dropPulse} />

      <header className="flex items-center justify-between gap-3 px-1">
        <Logo size={28} />
        <LiveBadge viewers={viewers} connected={connected} />
      </header>

      <h1 className="display mt-6 text-balance text-center text-2xl font-extrabold">
        {payload.event.title}
      </h1>

      <div className="mt-5 flex gap-1.5 rounded-2xl bg-white/6 p-1">
        {([['vote', 'Vote'], ['ask', 'Ask']] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`flex-1 rounded-xl py-2 text-sm font-semibold transition ${
              tab === key ? 'bg-white text-ink-800' : 'text-white/60'
            }`}
          >
            {label === 'Ask' ? <ChatCute size={14} className="mr-1.5 inline" /> : null}
            {label}
          </button>
        ))}
      </div>

      {tab === 'vote' ? (
        <section className="mt-5">
          {!question ? (
            <div className="glass rounded-blob p-10 text-center">
              <Quo size={72} className="mx-auto" />
              <p className="display mt-4 text-lg font-bold">Waiting for the first question</p>
              <p className="mt-1.5 text-sm text-white/50">
                It will appear here by itself. No need to refresh.
              </p>
            </div>
          ) : (
            <>
              <p className="display mb-4 text-balance text-xl font-bold">{question.prompt}</p>

              {question.state !== 'live' && (
                <p className="mb-3 rounded-xl bg-amber/15 px-3.5 py-2.5 text-sm text-amber">
                  Voting is closed on this question.
                </p>
              )}

              <AnimatePresence mode="wait">
                {!voted && question.state === 'live' ? (
                  <motion.div key="choices" exit={{ opacity: 0, y: -10 }} className="space-y-2.5">
                    {payload.options.map((option, index) => (
                      <motion.button
                        key={option.id}
                        onClick={() => vote(option.id)}
                        disabled={Boolean(pending)}
                        whileTap={{ scale: 0.97 }}
                        className="no-select glass flex w-full items-center gap-3.5 rounded-2xl px-4 py-4 text-left disabled:opacity-60"
                        style={{ borderColor: `${colorFor(index)}44` }}
                      >
                        <span
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-2xl"
                          style={{ background: `${colorFor(index)}26` }}
                        >
                          {option.emoji ?? String.fromCharCode(65 + index)}
                        </span>
                        <span className="display flex-1 text-lg font-bold">{option.label}</span>
                        {pending === option.id && (
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                        )}
                      </motion.button>
                    ))}
                  </motion.div>
                ) : (
                  <motion.div key="results" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                    {voted && (
                      <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-lime/15 px-3.5 py-1.5 text-sm font-semibold text-lime">
                        <CheckCute size={15} /> Counted
                      </p>
                    )}
                    <ResultBars
                      bars={results.map((r) => ({
                        option_id: r.option_id,
                        label: r.label,
                        emoji: r.emoji,
                        votes: r.votes,
                      }))}
                      myChoice={myChoice}
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              {notice && (
                <p className="mt-3 rounded-xl bg-white/7 px-3.5 py-2.5 text-sm text-white/65">
                  {notice}
                </p>
              )}
            </>
          )}

          {payload.event.allow_reactions && (
            <div className="mt-8">
              <p className="mb-2.5 text-center text-xs uppercase tracking-wider text-white/35">
                Tap to react on the big screen
              </p>
              <ReactionBar onPulse={pulse} />
            </div>
          )}

          {identity && (
            <p className="mt-8 flex items-center justify-center gap-1.5 text-center text-[11px] text-white/30">
              <ShieldCute size={12} />
              one vote per {payload.event.dedupe_mode === 'ip' ? 'network' : 'device'} ·
              network {identity.ip_label} · visit #{identity.visit_count}
            </p>
          )}
        </section>
      ) : (
        <AskTab eventId={payload.event.id} identity={identity} />
      )}
    </Shell>
  )
}

/* ------------------------------------------------------------------ Q&A --- */

function AskTab({ eventId, identity }: { eventId: string; identity: Identity | null }) {
  const { questions } = useAudienceQuestions(eventId)
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [mine, setMine] = useState<string[]>([])
  const [feedback, setFeedback] = useState<string | null>(null)

  useEffect(() => {
    if (identity) void myUpvotes(eventId, identity.cookie_token).then(setMine).catch(() => {})
  }, [eventId, identity])

  // The audience only ever receives questions RLS marked visible, so there is
  // nothing to filter here - a hidden question never reaches this device.
  const ranked = useMemo(
    () => [...questions].sort((a, b) => b.upvotes - a.upvotes || b.created_at.localeCompare(a.created_at)),
    [questions],
  )

  async function send() {
    if (!identity || body.trim().length < 3) return
    setBusy(true)
    setFeedback(null)
    try {
      await submitQuestion(eventId, body.trim(), identity.cookie_token)
      setBody('')
      setFeedback('Sent to the stage.')
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not send that')
    } finally {
      setBusy(false)
    }
  }

  async function upvote(id: string) {
    if (!identity) return
    const result = await toggleUpvote(id, identity.cookie_token)
    setMine((current) =>
      result.upvoted ? [...current, id] : current.filter((q) => q !== id),
    )
  }

  return (
    <section className="mt-5">
      <div className="glass rounded-2xl p-3.5">
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value.slice(0, 500))}
          placeholder="Ask the speaker something…"
          rows={3}
          className="input resize-none"
        />
        <div className="mt-2.5 flex items-center gap-3">
          <span className="text-xs text-white/35">{body.length}/500</span>
          <button
            onClick={send}
            disabled={busy || body.trim().length < 3}
            className="btn ml-auto px-4 py-2 text-sm"
          >
            {busy ? 'Sending…' : 'Send'}
          </button>
        </div>
        {feedback && <p className="mt-2 text-xs text-white/55">{feedback}</p>}
      </div>

      <div className="mt-5 space-y-2.5">
        <AnimatePresence initial={false}>
          {ranked.map((question) => (
            <motion.article
              key={question.id}
              layout
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="glass flex items-start gap-3 rounded-2xl p-3.5"
            >
              <p className={`flex-1 text-[15px] leading-snug ${question.answered ? 'text-white/40 line-through' : ''}`}>
                {question.body}
              </p>
              <button
                onClick={() => upvote(question.id)}
                className={`no-select flex shrink-0 flex-col items-center rounded-xl px-2.5 py-1.5 text-xs transition ${
                  mine.includes(question.id)
                    ? 'bg-violet text-white'
                    : 'bg-white/8 text-white/60 hover:bg-white/14'
                }`}
                aria-label="Upvote this question"
              >
                <ArrowUpCute size={15} />
                <span className="tabular-nums font-semibold">{question.upvotes}</span>
              </button>
            </motion.article>
          ))}
        </AnimatePresence>

        {!ranked.length && (
          <p className="py-10 text-center text-sm text-white/40">
            No questions yet. Be the first.
          </p>
        )}
      </div>
    </section>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto min-h-full w-full max-w-md px-4 py-5 pb-16">{children}</main>
}
