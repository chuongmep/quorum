# Quorum — architecture

## Shape

```
┌──────────────────┐        ┌──────────────────┐
│  phone  /j/CODE  │        │  stage  /e/CODE  │
│  anon auth       │        │  host auth       │
└────────┬─────────┘        └────────┬─────────┘
         │  one websocket per client │
         └───────────┬───────────────┘
                     ▼
        ┌────────────────────────────┐
        │   Supabase Realtime         │
        │  Changes · Presence · Bcast │
        └────────────┬───────────────┘
                     ▼
        ┌────────────────────────────┐        ┌──────────────────┐
        │   Postgres + RLS            │◄──────┤  edge functions  │
        │   definer functions         │       │  identify        │
        └────────────────────────────┘       │  moderate-question│
                                              │  suggest-answer  │
                                              └────────┬─────────┘
                                                       ▼
                                                 OpenAI (optional)
```

No server of our own. The React bundle is static — it ships to Cloudflare Pages
— and everything stateful is Postgres plus three Deno functions.

## Why the edge functions exist

**`identify`** — a browser cannot be trusted to report its own IP, so it does
not. The function reads `x-forwarded-for`, hashes it with a server-only salt,
upserts the unique IP row and the device row, and returns a cookie token. The
raw address never reaches the database.

**`moderate-question`** — holds the OpenAI key, which cannot sit in a frontend
bundle. Scores a question, then calls `apply_question_score()`, which decides
visibility **in SQL** using the host's settings. The decision lives in one place
rather than in every client.

**`suggest-answer`** — the AI Idea button. Verifies the caller's JWT really is
the host of that event before generating anything, and writes the result to the
host-only insights table.

## Request paths

**Joining**
```
anon sign-in → identify (cookie + IP) → join_event(code, token)
→ subscribe event:<id> → presence track
```
One RPC returns the event, the live question, its options, and this device's
existing votes — so a phone is interactive after two round trips.

**Voting**
```
cast_vote(option_id, token)
   ├─ question still live?            else P0001
   ├─ device known?                   else 42501
   ├─ insert votes                    → Realtime fans out to every screen
   └─ insert vote_identities
        └─ unique_violation → delete the tally row, return the existing choice
```
The tally insert happens first and is rolled back by hand on conflict, so the
public feed never carries a row whose identity was rejected.

**A question arriving**
```
submit_question()  → row with ai_state='pending'
      │               (visibility starts 'hidden' when the host auto-hides,
      │                so nothing unscored ever reaches the screen)
      └─ fire-and-forget → moderate-question → apply_question_score()
                                                     │
                            Realtime UPDATE ─────────┘
                            → score appears on the host's desk
```

## Failure behaviour

| if | then |
|---|---|
| `OPENAI_API_KEY` is absent | keyword heuristic scores the question, labelled `heuristic` in the UI |
| the OpenAI call fails or exceeds 12 s | same fallback; the question is never stuck `pending` |
| AI Idea has no key | returns 503 with a one-line fix, no fake answer |
| the moderation call never lands | the row stays `pending`; `auto_hide` keeps it off screen, `flag`/`off` show it |
| a client retries a vote | the unique index returns the choice already on record |
| realtime drops | every view still has its REST fetch; reconnect resyncs |

Nothing here degrades into a wrong answer. It degrades into a visibly honest one.

## Frontend

Vite + React 18 + TypeScript strict + Tailwind v4 + Framer Motion.

```
src/
  lib/      supabase client · identity · typed API surface · types
  hooks/    useLiveRoom (changes + presence + broadcast) · useAudienceQuestions
  components/  ResultBars · PulseWall · InstantReplay · PresenterQA · JoinPanel …
  icons/    one hand-drawn set, no icon dependency
  pages/    Landing · Host · Stage · Join
```

`useLiveRoom` keeps its callbacks in refs, so a parent re-render never tears
down the websocket — the mistake that makes realtime UIs flicker.

## What is deliberately absent

- **No backend service.** RLS and definer functions are the API.
- **No state library.** Four pages, server-owned state.
- **No icon or chart dependency.** Both are small enough to own.
- **No analytics pipeline.** `votes.created_at` already is the timeline.
