// In-app landing: the one job is to get a phone into a room, or a host into
// the editor. The full marketing page lives in /docs.
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Logo } from '../components/Logo'
import {
  Quo, BarsCute, BoltCute, BrainCute, QrCute, ShieldCute, SparkleCute, ReplayCute,
} from '../icons'

const FEATURES = [
  {
    icon: QrCute,
    title: 'Scan and vote',
    body: 'A QR code on the screen, one tap on the phone. No app, no account, no signup wall.',
  },
  {
    icon: BoltCute,
    title: 'Realtime bars',
    body: 'Votes stream straight off the database write-ahead log. The chart moves while the room watches.',
  },
  {
    icon: BrainCute,
    title: 'AI question triage',
    body: 'Every audience question is scored for positivity, quality and toxicity before it can reach the screen.',
  },
  {
    icon: SparkleCute,
    title: 'AI Idea, for your eyes',
    body: 'Caught out by a hard question? One tap drafts talking points only you can see.',
  },
  {
    icon: ShieldCute,
    title: 'One vote each',
    body: 'IP plus device identity, enforced by a database constraint rather than a hopeful check.',
  },
  {
    icon: ReplayCute,
    title: 'Instant replay',
    body: 'Close the vote and replay how the room made up its mind, second by second.',
  },
]

export default function Landing() {
  const [code, setCode] = useState('')
  const navigate = useNavigate()

  return (
    <main className="mx-auto w-full max-w-5xl px-5 py-7">
      <header className="flex items-center justify-between">
        <Logo />
        <Link to="/host" className="btn btn-ghost px-4 py-2 text-sm">Host sign in</Link>
      </header>

      <section className="mt-16 text-center sm:mt-24">
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: 'spring', stiffness: 140, damping: 14 }}
        >
          <Quo size={128} className="mx-auto" />
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="display mx-auto mt-6 max-w-2xl text-balance text-4xl font-extrabold leading-[1.08] sm:text-6xl"
        >
          Ask the room.
          <br />
          <span className="bg-gradient-to-r from-cyan via-violet-soft to-pink bg-clip-text text-transparent">
            See the answer live.
          </span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.18 }}
          className="mx-auto mt-5 max-w-xl text-balance text-lg text-white/55"
        >
          Quorum turns an audience into a chart in about four seconds. Questions get
          triaged by AI before they hit your screen, and when one catches you out,
          the answer is a tap away.
        </motion.p>

        <motion.form
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.26 }}
          onSubmit={(e) => {
            e.preventDefault()
            if (code.trim()) navigate(`/j/${code.trim().toUpperCase()}`)
          }}
          className="glass mx-auto mt-9 flex max-w-md gap-2 rounded-2xl p-2"
        >
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 6))}
            placeholder="ENTER CODE"
            className="input display border-0 bg-transparent text-center text-2xl font-extrabold tracking-[0.3em] focus:shadow-none"
            aria-label="Event code"
          />
          <button className="btn shrink-0" disabled={code.length < 4}>Join</button>
        </motion.form>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.34 }}
          className="mt-4 flex flex-col items-center gap-2"
        >
          <button
            onClick={() => navigate('/j/DEMO01')}
            className="btn btn-ghost px-5 py-2.5 text-sm"
          >
            No code? Vote in the live demo room &rarr;
          </button>
          <p className="text-xs text-white/30">
            No sign up, no app &mdash; one tap and you are in.
          </p>
        </motion.div>
      </section>

      <motion.section
        id="film"
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-80px' }}
        className="mt-20 scroll-mt-20"
      >
        <div className="text-center">
          <h2 className="display text-2xl font-bold">See it in sixty seconds</h2>
          <p className="mx-auto mt-1.5 max-w-lg text-sm text-white/55">
            A room joins, votes land, the AI triages the questions. No slides, just the
            product running.
          </p>
        </div>

        <div className="glass mt-6 overflow-hidden rounded-xl2 p-2">
          {/* A plain video element: the file ships with the app, so there is no
              third-party player, no tracking iframe and nothing to consent to. */}
          <video
            controls
            playsInline
            preload="metadata"
            poster="/promo-poster.png"
            className="aspect-video w-full rounded-xl bg-black/40"
          >
            <source src="/quorum-promo.mp4" type="video/mp4" />
            Your browser cannot play embedded video.{' '}
            <a href="/quorum-promo.mp4">Download the film instead.</a>
          </video>
        </div>
      </motion.section>

      <section className="mt-24 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((feature, index) => (
          <motion.article
            key={feature.title}
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ delay: index * 0.05 }}
            className="glass rounded-xl2 p-5"
          >
            <feature.icon size={26} className="text-violet-soft" />
            <h3 className="display mt-3 text-lg font-bold">{feature.title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-white/55">{feature.body}</p>
          </motion.article>
        ))}
      </section>

      <section className="glass mt-8 flex flex-col items-center gap-5 rounded-blob p-9 text-center sm:flex-row sm:text-left">
        <BarsCute size={44} className="shrink-0 text-cyan" />
        <div className="flex-1">
          <h2 className="display text-2xl font-bold">Built entirely on Supabase</h2>
          <p className="mt-1.5 text-sm text-white/55">
            Postgres Changes for the tally, Broadcast for the Pulse Wall, Presence for the
            headcount, anonymous auth for the audience, row level security for the rest,
            and three edge functions for identity and AI.
          </p>
        </div>
        <Link to="/host" className="btn shrink-0">Start a room</Link>
      </section>

      <footer className="mt-12 pb-8 text-center text-xs text-white/25">
        Quorum · an open source hackathon build ·{' '}
        <a
          href="https://github.com/chuongmep/supa-hack"
          target="_blank"
          rel="noreferrer"
          className="underline underline-offset-2 transition hover:text-white/50"
        >
          Source on GitHub
        </a>
      </footer>
    </main>
  )
}
