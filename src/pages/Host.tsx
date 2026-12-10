// ===========================================================================
// Host area: list your rooms, build the question deck.
// Nobody signs up. The browser is handed an identity on arrival and owns the
// rooms it creates; the email form is kept only as a way back into an account
// that already exists, such as the seeded demo host.
// ===========================================================================
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { shortId, useIdentity } from '../hooks/useIdentity'
import {
  addQuestion, createEvent, deleteQuestion, getEventByCode, listEvents, listOptions,
  listQuestions, setLiveQuestion,
} from '../lib/api'
import type { Option, PollEvent, Question } from '../lib/types'
import { Logo } from '../components/Logo'
import { JoinPanel } from '../components/JoinPanel'
import {
  Quo, BarsCute, PlusCute, PlayCute, RocketCute, SparkleCute, LockCute,
} from '../icons'

export default function Host() {
  const { code } = useParams()
  const { session, ready, error } = useIdentity()

  if (!ready) {
    return (
      <main className="grid min-h-full place-items-center">
        <Quo size={88} className="animate-[float_2.4s_ease-in-out_infinite]" />
      </main>
    )
  }

  // Only a genuine failure to reach Supabase gets a wall; there is no login.
  if (!session) {
    return (
      <main className="mx-auto grid min-h-full max-w-md place-items-center px-5">
        <div className="glass w-full rounded-blob p-7 text-center">
          <Quo size={72} className="mx-auto" />
          <h1 className="display mt-4 text-xl font-extrabold">Could not start a session</h1>
          <p className="mt-2 text-sm text-white/50">{error ?? 'Please try again.'}</p>
          <button onClick={() => location.reload()} className="btn mt-5 w-full">
            Try again
          </button>
        </div>
      </main>
    )
  }

  return code ? <EventEditor code={code} /> : <EventList session={session} />
}

/* ------------------------------------------------------------- sign in --- */

function SignIn({ guest, onClose }: { guest: boolean; onClose: () => void }) {
  // Three things a person can mean by "use an account", and they have very
  // different consequences for the rooms this browser already owns.
  //   keep   - attach an email to THIS identity; rooms come along
  //   switch - sign in to a different account; rooms stay with the guest id
  const [mode, setMode] = useState<'keep' | 'switch'>(guest ? 'keep' : 'switch')
  const [email, setEmail] = useState(guest ? '' : 'demo@quorum.app')
  const [password, setPassword] = useState(guest ? '' : 'quorum-demo')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (mode === 'keep') {
        // Upgrading in place: the user id does not change, so every room whose
        // host_id is this id stays ours. Email confirmations are off, so the
        // address applies immediately rather than waiting on a click.
        const { error: err } = await supabase.auth.updateUser({ email, password })
        if (err) throw err
      } else {
        const { data } = await supabase.auth.getSession()
        if (data.session?.user.is_anonymous) await supabase.auth.signOut()
        const { error: err } = await supabase.auth.signInWithPassword({ email, password })
        if (err) throw err
      }
      location.reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not continue')
      setBusy(false)
    }
  }

  const keeping = mode === 'keep'

  return (
    <div className="mt-6">
      <form onSubmit={submit} className="glass w-full rounded-blob p-7">
        <div className="text-center">
          <Quo size={76} className="mx-auto" />
          <h1 className="display mt-4 text-2xl font-extrabold">
            {keeping ? 'Keep these rooms for good' : 'Sign in'}
          </h1>
          <p className="mt-1.5 text-sm text-white/50">
            {keeping
              ? 'Adds an email and password to the identity this browser already has, so your rooms open on your phone and survive a cleared cache.'
              : 'Signs in to an account that already exists. Rooms you made as a guest stay with the guest identity.'}
          </p>
        </div>

        <div className="mt-6 space-y-3">
          <input
            className="input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            required
          />
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={keeping ? 'Choose a password' : 'Password'}
            autoComplete={keeping ? 'new-password' : 'current-password'}
            minLength={6}
            required
          />
        </div>

        {error && <p className="mt-3 text-sm text-pink">{error}</p>}

        <button disabled={busy} className="btn mt-5 w-full">
          {busy ? 'One moment…' : keeping ? 'Save my rooms' : 'Sign in'}
        </button>

        {guest && (
          <button
            type="button"
            onClick={() => { setMode(keeping ? 'switch' : 'keep'); setError(null) }}
            className="mt-3 w-full text-sm text-white/50 underline-offset-2 hover:underline"
          >
            {keeping
              ? 'I already have an account'
              : 'Actually, keep the rooms this browser made'}
          </button>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-3 w-full text-sm text-white/40 underline-offset-2 hover:underline"
        >
          Cancel{guest ? ', stay a guest' : ''}
        </button>

        {!keeping && (
          <p className="mt-6 flex items-start gap-2 rounded-xl bg-white/5 p-3 text-xs text-white/45">
            <LockCute size={14} className="mt-0.5 shrink-0" />
            Demo host: <b className="text-white/65">demo@quorum.app</b> /{' '}
            <b className="text-white/65">quorum-demo</b>
          </p>
        )}
      </form>
    </div>
  )
}

/* ---------------------------------------------------------- event list --- */

function EventList({ session }: { session: Session }) {
  const [events, setEvents] = useState<PollEvent[]>([])
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [showSignIn, setShowSignIn] = useState(false)
  const navigate = useNavigate()

  const guest = session.user.is_anonymous === true
  const label = guest ? `Host #${shortId(session.user.id)}` : session.user.email

  useEffect(() => { void listEvents().then(setEvents).catch(console.error) }, [session.user.id])

  async function create(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    setBusy(true)
    try {
      const event = await createEvent(title.trim())
      navigate(`/host/${event.code}`)
    } catch (err) {
      console.error(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-5 py-8">
      <header className="flex items-center justify-between gap-3">
        <Logo />
        <div className="flex items-center gap-2">
          <span
            className="glass rounded-full px-3.5 py-2 text-sm text-white/60"
            title={guest ? 'Created for this browser when you arrived' : undefined}
          >
            {label}
          </span>
          {guest ? (
            <button
              onClick={() => setShowSignIn(true)}
              className="btn btn-ghost px-3.5 py-2 text-sm"
            >
              Save my rooms
            </button>
          ) : (
            <button
              onClick={() => void supabase.auth.signOut().then(() => location.reload())}
              className="btn btn-ghost px-3.5 py-2 text-sm"
            >
              Sign out
            </button>
          )}
        </div>
      </header>

      {guest && (
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-white/5 p-3 text-xs text-white/45">
          <LockCute size={14} className="mt-0.5 shrink-0" />
          No signup needed &mdash; this browser is already <b className="text-white/65">{label}</b>,
          and it owns the rooms you make. Clearing site data would lose them:
          <b className="text-white/65"> Save my rooms</b> adds an email to this same
          identity and keeps every room you have already created.
        </p>
      )}

      {showSignIn && <SignIn guest={guest} onClose={() => setShowSignIn(false)} />}

      <form onSubmit={create} className="glass mt-8 flex flex-col gap-3 rounded-xl2 p-5 sm:flex-row">
        <input
          className="input flex-1"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Name your event — e.g. Demo Day, Sprint retro, All hands"
          maxLength={160}
        />
        <button disabled={busy || !title.trim()} className="btn shrink-0">
          <PlusCute size={17} /> New event
        </button>
      </form>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {events.map((event) => (
          <Link
            key={event.id}
            to={`/host/${event.code}`}
            className="glass group rounded-xl2 p-5 no-underline transition hover:-translate-y-0.5"
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="display text-lg font-bold text-white">{event.title}</h2>
              <span className="code-chip text-lg">{event.code}</span>
            </div>
            <p className="mt-2 text-xs text-white/40">
              {new Date(event.created_at).toLocaleDateString()} ·{' '}
              {event.moderation_mode === 'off'
                ? 'no filtering'
                : event.moderation_mode === 'flag'
                  ? `flag under ${event.positivity_threshold}`
                  : `auto-hide under ${event.positivity_threshold}`}
            </p>
          </Link>
        ))}
      </div>

      {!events.length && (
        <div className="glass mt-6 rounded-blob p-12 text-center">
          <Quo size={96} className="mx-auto" />
          <p className="display mt-4 text-xl font-bold">No events yet</p>
          <p className="mt-1.5 text-sm text-white/50">Name one above and you are ninety seconds from a live room.</p>
        </div>
      )}
    </main>
  )
}

/* --------------------------------------------------------- event editor --- */

const STARTER_OPTIONS = [{ label: '', emoji: '' }, { label: '', emoji: '' }]

function EventEditor({ code }: { code: string }) {
  const [event, setEvent] = useState<PollEvent | null>(null)
  const [questions, setQuestions] = useState<Question[]>([])
  const [options, setOptions] = useState<Option[]>([])
  const [prompt, setPrompt] = useState('')
  const [draft, setDraft] = useState(STARTER_OPTIONS)
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()

  async function reload() {
    const found = await getEventByCode(code)
    if (!found) return
    setEvent(found)
    const qs = await listQuestions(found.id)
    setQuestions(qs)
    setOptions(await listOptions(qs.map((q) => q.id)))
  }

  useEffect(() => { void reload().catch(console.error) }, [code]) // eslint-disable-line react-hooks/exhaustive-deps

  async function add(e: React.FormEvent) {
    e.preventDefault()
    if (!event || !prompt.trim()) return
    const filled = draft.filter((o) => o.label.trim())
    if (filled.length < 2) return

    setBusy(true)
    try {
      await addQuestion(event.id, prompt.trim(), questions.length, filled)
      setPrompt('')
      setDraft(STARTER_OPTIONS)
      await reload()
    } finally {
      setBusy(false)
    }
  }

  if (!event) {
    return (
      <main className="grid min-h-full place-items-center">
        <Quo size={88} className="animate-[float_2.4s_ease-in-out_infinite]" />
      </main>
    )
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-5 py-8">
      <header className="flex flex-wrap items-center gap-3">
        <Logo />
        <Link to="/host" className="ml-2 text-sm text-white/45 no-underline hover:text-white/70">
          all events
        </Link>
        <Link to={`/e/${event.code}`} className="btn ml-auto">
          <RocketCute size={17} /> Present
        </Link>
      </header>

      <h1 className="display mt-7 text-3xl font-extrabold">{event.title}</h1>

      <div className="mt-7 grid gap-6 lg:grid-cols-[1fr_18rem]">
        <div>
          {/* question deck */}
          <div className="space-y-3">
            <AnimatePresence initial={false}>
              {questions.map((question, index) => {
                const own = options.filter((o) => o.question_id === question.id)
                return (
                  <motion.article
                    key={question.id}
                    layout
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, height: 0 }}
                    className="glass rounded-xl2 p-5"
                  >
                    <div className="flex items-start gap-3">
                      <span className="display mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-sm font-bold">
                        {index + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="display text-lg font-bold">{question.prompt}</p>
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {own.map((option) => (
                            <span
                              key={option.id}
                              className="rounded-full bg-white/8 px-2.5 py-1 text-xs text-white/65"
                            >
                              {option.emoji} {option.label}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col gap-1.5">
                        <button
                          onClick={async () => {
                            await setLiveQuestion(question.id)
                            navigate(`/e/${event.code}`)
                          }}
                          className="btn px-3 py-1.5 text-xs"
                        >
                          <PlayCute size={13} /> Go live
                        </button>
                        <button
                          onClick={async () => {
                            await deleteQuestion(question.id)
                            await reload()
                          }}
                          className="btn btn-ghost px-3 py-1.5 text-xs"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </motion.article>
                )
              })}
            </AnimatePresence>
          </div>

          {/* new question */}
          <form onSubmit={add} className="glass mt-4 rounded-xl2 p-5">
            <h2 className="display mb-3 flex items-center gap-2 text-base font-bold">
              <SparkleCute size={16} className="text-violet-soft" /> Add a question
            </h2>

            <input
              className="input"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="What should we build next?"
              maxLength={280}
            />

            <div className="mt-3 space-y-2">
              {draft.map((option, index) => (
                <div key={index} className="flex gap-2">
                  <input
                    className="input w-16 text-center"
                    value={option.emoji}
                    onChange={(e) => {
                      const next = [...draft]
                      next[index] = { ...option, emoji: e.target.value.slice(0, 2) }
                      setDraft(next)
                    }}
                    placeholder="🙂"
                    aria-label={`Emoji for option ${index + 1}`}
                  />
                  <input
                    className="input flex-1"
                    value={option.label}
                    onChange={(e) => {
                      const next = [...draft]
                      next[index] = { ...option, label: e.target.value }
                      setDraft(next)
                    }}
                    placeholder={`Option ${index + 1}`}
                    maxLength={120}
                  />
                </div>
              ))}
            </div>

            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDraft((d) => [...d, { label: '', emoji: '' }])}
                disabled={draft.length >= 6}
                className="btn btn-ghost px-3 py-1.5 text-xs"
              >
                <PlusCute size={13} /> Option
              </button>
              <button
                disabled={busy || !prompt.trim() || draft.filter((o) => o.label.trim()).length < 2}
                className="btn ml-auto"
              >
                Add question
              </button>
            </div>
          </form>
        </div>

        <aside className="space-y-4">
          <JoinPanel code={event.code} size="panel" />
          <div className="glass rounded-xl2 p-4 text-sm">
            <p className="display mb-2 flex items-center gap-2 font-bold">
              <BarsCute size={15} /> Running a demo?
            </p>
            <ol className="list-inside list-decimal space-y-1.5 text-white/55">
              <li>Hit Present and put it on the projector.</li>
              <li>Ask the room to scan the QR.</li>
              <li>Open question 1 and watch the bars move.</li>
              <li>Close voting to trigger the replay.</li>
            </ol>
          </div>
        </aside>
      </div>
    </main>
  )
}
