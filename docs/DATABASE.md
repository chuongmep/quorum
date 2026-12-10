# Quorum — database design

Postgres, via Supabase. Three ideas carry the whole schema:

1. **Identity is split from content.** A vote row holds no trace of who cast it;
   the identity lives in a sibling table that no client role can read. That is
   what lets the live results feed be world-readable without leaking the room.
2. **Uniqueness is a constraint, not a check.** "One vote each" is a unique
   index. A client cannot race it, retry around it, or skip it.
3. **Writes that must stay honest go through functions.** No client has `INSERT`
   on `votes`. The only way in is `cast_vote()`, which is `SECURITY DEFINER`.

---

## Entity relationships

```mermaid
erDiagram
    auth_users   ||--o{ events               : hosts
    events       ||--o{ questions            : contains
    events       ||--o{ votes                : tallies
    events       ||--o{ reactions            : accumulates
    events       ||--o{ audience_questions   : receives
    questions    ||--o{ options              : offers
    questions    ||--o{ votes                : collects
    options      ||--o{ votes               : "chosen by"
    votes        ||--|| vote_identities      : "identified by (private)"
    ip_identities||--o{ voters               : "seen from"
    voters       ||--o{ vote_identities      : cast
    voters       ||--o{ question_upvotes     : upvoted
    voters       ||--o{ audience_question_authors : wrote
    audience_questions ||--o| question_insights   : "AI notes (host only)"
    audience_questions ||--o{ question_upvotes    : ranked_by
```

## Tables

### `events`
One poll room. `code` is the six characters on the projector.

| column | type | note |
|---|---|---|
| `id` | uuid | pk |
| `code` | text | unique; alphabet excludes `0 O 1 I` so it is readable across a hall |
| `title` | text | 1–160 chars |
| `host_id` | uuid | → `auth.users` |
| `status` | `event_status` | `draft` / `live` / `ended` |
| `dedupe_mode` | `dedupe_mode` | `device` (default) or `ip` |
| `allow_reactions` | bool | Pulse Wall on/off |
| `allow_questions` | bool | audience Q&A on/off |
| `moderation_mode` | `moderation_mode` | `off` / `flag` / `auto_hide` |
| `positivity_threshold` | int | 0–100, default 50 |

### `questions`
A partial unique index — `(event_id) WHERE state = 'live'` — makes "one question
on stage at a time" impossible to violate, even from two browser tabs.

### `options`
The answer buttons: `label`, optional `emoji`, `position`.

### `ip_identities` — one row per unique IP address
Written only by the `identify` edge function, which is the only layer that can
see a client IP.

| column | type | note |
|---|---|---|
| `ip_hash` | text | pk — `sha256(salt + ip)`. **The raw IP is never stored.** |
| `ip_label` | text | coarse mask, e.g. `203.0.113.x`, for the host UI |
| `visit_count` | int | bumped on every access |
| `device_count` | int | how many distinct browsers came from this address |
| `first_seen_at` / `last_seen_at` | timestamptz | |

### `voters` — one row per device
| column | type | note |
|---|---|---|
| `id` | uuid | pk |
| `cookie_token` | uuid | unique — the value the browser keeps in a cookie |
| `ip_hash` | text | → `ip_identities` |
| `visit_count` | int | |

### `votes` — the public tally feed
`id`, `event_id`, `question_id`, `option_id`, `created_at`. **No identity
columns at all.** This is the table Realtime publishes, and `created_at` is what
the Instant Replay reconstructs the race from.

### `vote_identities` — private
| constraint | effect |
|---|---|
| `unique (question_id, voter_id)` | a device votes once, always |
| `unique (question_id, dedupe_key)` | the event's chosen rule, enforced in the engine |

`dedupe_key` is `device:<voter_id>` or `ip:<ip_hash>` depending on
`events.dedupe_mode`. RLS is enabled with **no policy**, so every client role is
denied; only `SECURITY DEFINER` functions and the service role reach it.

### `audience_questions`
The Q&A feed, plus the AI triage output that is safe to show the room:
`positivity`, `quality`, `toxicity` (each 0–100), `ai_labels`, `ai_engine`,
`ai_state`, `visibility`, `upvotes`, `answered`.

### `question_insights` — presenter only
`reason`, `suggested_answer`, `talking_points`, `tone_advice`, `engine`.

RLS protects rows, not columns — so the AI's draft answer lives in its **own
table** whose only `SELECT` policy is "you are the host of this event". The
audience has no read path to it whatsoever.

---

## Views

`question_results` — one row per option with `votes` and `pct`, declared
`WITH (security_invoker = on)` so the caller's RLS still applies when reading
through it.

## Functions

| function | definer | purpose |
|---|---|---|
| `generate_event_code()` | — | collision-checked six-character code |
| `resolve_voter(ip_hash, ip_label, cookie_token)` | ✅ | upserts the unique IP row + the device row; **revoked from `anon`/`authenticated`** |
| `create_event(title)` | ✅ | allocates a code, sets `host_id = auth.uid()` |
| `join_event(code, cookie_token)` | ✅ | everything a phone needs in one round trip |
| `cast_vote(option_id, cookie_token)` | ✅ | the only way a vote enters |
| `set_live_question(question_id)` | ✅ | puts one question on stage, closes the last |
| `submit_question(event_id, body, cookie_token)` | ✅ | rate limited to 1 per 15 s per device |
| `apply_question_score(...)` | ✅ | writes AI triage; **revoked from clients** |
| `apply_answer_suggestion(...)` | ✅ | writes the AI Idea draft; **revoked from clients** |
| `toggle_question_upvote(...)` | ✅ | one upvote per device, reversible |
| `set_question_visibility(...)` | ✅ | host moderation action |
| `reapply_moderation(event_id)` | ✅ | re-runs the rule after a setting change |

## Row level security

| table | `anon` / `authenticated` | host |
|---|---|---|
| `events` | read all | write own |
| `questions`, `options` | read all | write own event's |
| `votes` | **read only** — no insert policy exists | — |
| `reactions` | read only | — |
| `audience_questions` | read where `visibility = 'visible'` | read **all**, update own event's |
| `question_insights` | **no access** | read own event's |
| `voters`, `ip_identities`, `vote_identities`, `audience_question_authors`, `question_upvotes` | **no policy → denied** | denied |

## Realtime

Published: `votes`, `questions`, `events`, `reactions`, `audience_questions`.

Three primitives, one channel per event:

| primitive | carries | why |
|---|---|---|
| Postgres Changes | vote rows, question state, AI scores | straight off the WAL, nothing to poll |
| Presence | live headcount, peak | ephemeral — never worth a table |
| Broadcast | Pulse Wall emoji | no insert, no replication lag, no write cost |

## The IP question, honestly

A unique index per IP is the strictest rule available, and it is implemented —
flip an event to `dedupe_mode = 'ip'`. But **a conference shares one NAT
address**: turn it on at a meetup and the first person to vote locks out the
room. So:

- the unique IP record is always written, every access, as designed;
- enforcement defaults to `device`, which is what survives venue wifi;
- `ip` mode is one toggle away for a ballot where it matters more than reach.

Either way the raw address is salted and hashed before it is stored, and the
host only ever sees `203.0.113.x`.
