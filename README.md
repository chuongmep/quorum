<div align="center">

<img src="docs/media/poster.png" alt="Quorum — ask the room, see the answer live" width="820">

# Quorum

### Ask the room. See the answer live.

**Realtime audience voting with AI-triaged Q&A — built entirely on Supabase.**

[![Supabase](https://img.shields.io/badge/Supabase-Realtime%20·%20RLS%20·%20Edge-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com)
[![React](https://img.shields.io/badge/React%2018-TypeScript-61DAFB?style=for-the-badge&logo=react&logoColor=white)](https://react.dev)
[![Cloudflare](https://img.shields.io/badge/Cloudflare-Pages-F38020?style=for-the-badge&logo=cloudflare&logoColor=white)](https://pages.cloudflare.com)
[![Remotion](https://img.shields.io/badge/Remotion-Promo%20film-000?style=for-the-badge)](https://remotion.dev)

### [▶ Vote in the live room](https://quorum-546.pages.dev/j/DEMO01) · [Open the app](https://quorum-546.pages.dev) · [Marketing site](https://quorum-site-5ph.pages.dev)

No sign up, no install — the demo room is open right now, and the film is
embedded on both pages.

[**Watch the 60-second film**](#-the-film) · [**Database design**](docs/DATABASE.md) · [**Architecture**](docs/ARCHITECTURE.md) · [**Deploy**](docs/DEPLOY.md)

</div>

---

## 🎬 The film

A one-minute promo, animated in [Remotion](https://remotion.dev) with an English
voiceover and burnt-in English subtitles. Everything in it is a real feature.

<div align="center">

[<img src="docs/media/poster.png" alt="Play the Quorum promo film" width="760">](video/out/quorum-promo.mp4)

**[▶ Play it in the browser](https://quorum-546.pages.dev/#film)** — or [video/out/quorum-promo.mp4](video/out/quorum-promo.mp4) · 1920×1080 · 60s · H.264 + AAC

*(GitHub plays it inline once the file is uploaded to a release or an issue;
from a clone, the link opens it directly.)*

</div>

Build it yourself:

```bash
cd video && npm install && npm run voiceover && npm run build
```

The narration is generated from `video/src/script.ts` by `scripts/voiceover.mjs`,
which writes each clip's measured duration back into `voiceover.json` — so the
cut follows the voice instead of drifting away from it. No key? The film still
renders, silently, with subtitles.

---

## What it does

<table>
<tr>
<td width="50%" valign="top">

### For the room
Scan the QR on screen. Tap once. Watch the chart move.

No app, no account, no signup wall — every phone gets an anonymous Supabase
session automatically.

<img src="docs/media/join.png" alt="The audience view on a phone" width="300">

</td>
<td width="50%" valign="top">

### For the presenter
Your question on the projector, the room's answer underneath it, live.

Behind your screen: every audience question with its AI triage scores, and a
one-tap **AI Idea** button for the ones that catch you out.

<img src="docs/media/stage.png" alt="The presenter stage view" width="440">

</td>
</tr>
</table>

---

## ✨ The features that matter

|  | Feature | What is actually going on |
|---|---|---|
| 📱 | **Scan and vote** | Six-character code from an alphabet with no `0 O 1 I`, so it reads off a washed-out projector. QR generated in the browser — no third-party image service. |
| ⚡ | **Realtime bars** | Vote rows stream off the Postgres WAL through Realtime Postgres Changes. Nothing polls. |
| 🔥 | **The Pulse Wall** | Audience taps fly up the stage screen over Realtime **Broadcast** — no insert, no replication lag, no write cost. |
| 👀 | **Live headcount** | Realtime **Presence**, with a peak counter. Ephemeral data that was never worth a table. |
| 🧠 | **AI question triage** | Every question scored for positivity, quality and toxicity the moment it lands. |
| 🔒 | **AI Idea — presenter only** | Drafts an opener and talking points into a table only the host can read. |
| 🛡️ | **One vote each, for real** | Device + IP identity resolved server-side, pinned by a `UNIQUE` index. Not a hopeful client-side check. |
| 🔁 | **Instant replay** | Every vote is timestamped, so the race replays and scrubs. No analytics pipeline. |

---

## 🧠 The hackathon centrepiece: AI that protects the presenter

Audience Q&A is where live events go wrong. One hostile question on a projector
can derail a talk. Quorum scores every question as it arrives and gives the
host three postures:

| Mode | Behaviour |
|---|---|
| **Show everything** | No filtering at all. |
| **Flag for me** | Rough questions still reach the room, but are marked **on your screen only**. |
| **Auto-hide** | Anything below your positivity line never reaches the room. |

<div align="center">
<img src="docs/media/presenter-ai.png" alt="The presenter's AI question desk" width="760">
</div>

Two details that make this more than a wrapper around a prompt:

**1. The decision lives in SQL, not in the client.** The model returns three
numbers; `apply_question_score()` turns them into a visibility using the host's
own threshold. One code path, consistent across every screen, auditable after
the event.

**2. The presenter's cheat sheet is a different table.** RLS protects rows, not
columns — so putting the AI's draft answer in the question row would leak it to
the audience. It lives in `question_insights`, whose only `SELECT` policy is
*"you are the host of this event"*. Nobody in the room can see that the speaker
was handed talking points.

```sql
create policy question_insights_host_read on public.question_insights
  for select to authenticated
  using (exists (select 1 from public.events e
                  where e.id = question_insights.event_id
                    and e.host_id = auth.uid()));
```

**And it never fails closed into nonsense.** With no `OPENAI_API_KEY` the
triage falls back to a keyword heuristic and the UI labels it `heuristic`;
AI Idea returns a 503 with a one-line fix rather than a made-up answer.

---

## 🔐 Identity: IP + cookie, without storing anyone's IP

You asked for per-IP tracking synced to the database. Here is how it works, and
the one honest caveat.

```
browser                 identify (edge)                 postgres
   │                          │                             │
   ├─ POST {cookie_token} ───►│                             │
   │                          ├─ read x-forwarded-for       │
   │                          ├─ sha256(salt + ip)          │
   │                          ├─ resolve_voter() ──────────►│ ip_identities  (1 row per unique IP)
   │                          │                             │ voters         (1 row per device)
   │◄─ {cookie_token, ip_label, visit_count} ───────────────┤
   └─ document.cookie, 1 year                               │
```

- **The browser never reports its own IP.** Only the edge function can see it,
  which is why identity is resolved there and nowhere else.
- **The raw address is never stored.** It is salted and SHA-256'd. The host only
  ever sees `203.0.113.x`.
- **`ip_identities` is one row per unique IP**, with `visit_count` and
  `device_count` bumped on every access — exactly the unique IP record you
  wanted.
- **Votes carry no identity at all.** `votes` is world-readable so the chart can
  stream; `vote_identities` sits beside it with **no RLS policy**, so no client
  role can read it.

### ⚠️ The caveat worth knowing before you demo

A unique index *per IP* is the strictest rule available and it is implemented —
flip an event to `dedupe_mode = 'ip'`. But **a conference shares one NAT
address**. Turn it on at a meetup and the first judge to vote locks out the
room.

So the unique IP record is always written, and enforcement defaults to
**device**, which is what survives venue wifi. `ip` mode is one toggle away in
the stage settings for a ballot where strictness beats reach.

---

## 🚀 Run it in four commands

```bash
npm install
npx supabase start
```

```bash
cp .env.example .env    # paste the API URL + anon key that supabase start printed
npm run dev             # http://localhost:5173 — join code DEMO01
```

The seed ships a live demo room, so there is something to present immediately:

| | |
|---|---|
| **Host login** | `demo@quorum.app` / `quorum-demo` |
| **Join code** | `DEMO01` |
| **Presenter screen** | <http://localhost:5173/e/DEMO01> |
| **Audience view** | <http://localhost:5173/j/DEMO01> |

### Turning the AI on

```bash
cp supabase/functions/.env.example supabase/functions/.env
# add OPENAI_API_KEY, then:
npx supabase functions serve --env-file supabase/functions/.env
```

Without a key everything still runs — triage falls back to a heuristic and says
so. With one, you get real scoring and the AI Idea button.

### A 90-second demo script

1. Put `/e/DEMO01` on the projector.
2. Ask the room to scan the QR.
3. Open question 1 — the bars move as they tap.
4. Ask someone to tap 🔥 a few times — the Pulse Wall flies.
5. Ask someone to send a *deliberately rude* question — watch it get flagged on
   your screen and never reach the room.
6. Press **AI Idea** on it and read the opener out loud.
7. **Close voting** — Instant Replay shows how the room decided.

---

## 🗄️ Database design

Full ERD, every table, every policy, every function:
**[docs/DATABASE.md](docs/DATABASE.md)**

```mermaid
erDiagram
    events       ||--o{ questions            : contains
    events       ||--o{ audience_questions   : receives
    questions    ||--o{ options              : offers
    questions    ||--o{ votes                : collects
    votes        ||--|| vote_identities      : "identified by (private)"
    ip_identities||--o{ voters               : "seen from"
    voters       ||--o{ vote_identities      : cast
    audience_questions ||--o| question_insights : "AI notes (host only)"
```

Three principles hold the whole schema together:

1. **Identity is split from content** — a vote row has no trace of who cast it.
2. **Uniqueness is a constraint, not a check** — `UNIQUE (question_id, dedupe_key)`.
3. **Honest writes go through functions** — no client has `INSERT` on `votes`;
   the only way in is `cast_vote()`.

Tables with **no RLS policy at all**, and therefore reachable only by
`SECURITY DEFINER` functions: `voters`, `ip_identities`, `vote_identities`,
`audience_question_authors`, `question_upvotes`.

---

## ☁️ Deploy to Cloudflare

Two Pages projects, one Supabase project. Full walkthrough in
**[docs/DEPLOY.md](docs/DEPLOY.md)**.

```bash
# the app
npm run build
npx wrangler pages deploy dist --project-name quorum

# the marketing page (docs/index.html is standalone, nothing to build)
npx wrangler pages deploy docs --project-name quorum-site
```

`public/_redirects` holds `/* /index.html 200`, which is what makes
`/j/ABC123` survive a hard refresh instead of 404ing.

Pushing to `main` does both via
[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) — set
`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `VITE_SUPABASE_URL` and
`VITE_SUPABASE_ANON_KEY` as repository secrets.

---

## 🧱 How it is built

```
src/
  lib/          supabase client · identity · typed API surface · types
  hooks/        useLiveRoom (changes + presence + broadcast) · useAudienceQuestions
  components/   ResultBars · PulseWall · InstantReplay · PresenterQA · JoinPanel …
  icons/        one hand-drawn cute icon set — no icon dependency
  pages/        Landing · Host · Stage · Join

supabase/
  migrations/   the whole schema, RLS and functions
  functions/    identify · moderate-question · suggest-answer
  seed.sql      a demo room, ready to present

video/          the Remotion promo film
docs/           marketing page · database design · architecture · deploy
scripts/        voiceover.mjs · capture-demo.mjs
```

There is **no backend service**. Row level security and database functions are
the API; the frontend is a static bundle.

| | |
|---|---|
| **Frontend** | React 18 · TypeScript (strict) · Vite 6 · Tailwind v4 · Framer Motion |
| **Backend** | Supabase Postgres · RLS · `SECURITY DEFINER` functions · 3 edge functions |
| **Realtime** | Postgres Changes · Broadcast · Presence — one channel per event |
| **Auth** | Anonymous for the audience, email + password for hosts |
| **AI** | OpenAI `gpt-4o-mini` for triage and answers, `gpt-4o-mini-tts` for the film |
| **Hosting** | Cloudflare Pages |

---

## 📸 Capturing your own demo media

`scripts/capture-demo.mjs` drives the real app with Playwright — one browser
context presenting, three voting — and records both roles. The screenshots in
this README were produced by it, so nothing here is a mockup.

```bash
npx playwright install chromium
npm run dev            # in another terminal
node scripts/capture-demo.mjs
```

---

## 🧪 Tests

The schema is the product here, so that is what is tested. `tests/run.sh`
applies every migration to a throwaway Postgres behind a small Supabase-shaped
harness (the `auth` schema, the three client roles, `auth.uid()`, the realtime
publication) and asserts the promises the design makes:

```bash
npm test
```

| What it proves |
|---|
| A repeat vote from one device returns the original choice and leaves **no** second tally row |
| A second phone behind one IP votes in `device` mode and is blocked in `ip` mode |
| A returning cookie reuses its device row; `visit_count` and `device_count` track the IP |
| Voting on a closed question is refused |
| `flag` flags under the threshold, `auto_hide` hides, and `reapply_moderation` re-runs the rule |
| The 15-second question rate limit holds |
| Identity tables have RLS on and **zero** policies, so no client role can read them |
| `votes` has no `INSERT` policy — `cast_vote()` really is the only way in |
| `question_insights` has exactly one policy, read-only, host-scoped |
| `anon` and `authenticated` **cannot** execute `resolve_voter` or `apply_question_score` |
| All five tables the UI subscribes to are in the realtime publication |

---

## 🙋 Honest limitations

- **Anonymous auth plus a cookie is not identity.** A determined person with a
  fresh incognito window and a different network can vote twice. This is the
  right trade for an audience that must not have to sign up; a ballot that needs
  real identity needs real accounts.
- **AI triage is advisory.** It is a prompt, with a keyword fallback. The host
  sees everything and makes every call — it is an assistant, not a censor.
- **Realtime Broadcast is fire-and-forget.** A reaction sent while a phone is
  reconnecting is simply lost. Tallies go through the database; the flying emoji
  do not.
- **`IP_HASH_SALT` must stay stable.** Rotate it and every device is a stranger
  again, which silently resets every "already voted" guard.

---

<div align="center">

**Quorum** · built for a Supabase hackathon

[Database design](docs/DATABASE.md) · [Architecture](docs/ARCHITECTURE.md) · [Deploy](docs/DEPLOY.md) · [Marketing page](docs/index.html)

</div>
