-- ============================================================================
-- Quorum - core schema
-- ----------------------------------------------------------------------------
-- Design notes
--  * Identity is split in two: `voters` is one row per DEVICE (cookie token),
--    `ip_identities` is one row per UNIQUE IP ADDRESS. Every access syncs both.
--  * Vote payload and vote identity are split in two tables so the live results
--    feed can be world-readable while voter_id / ip_hash never leave the server.
--  * Every write that must stay honest (vote casting, identity resolution) goes
--    through a SECURITY DEFINER function. Clients get no direct INSERT grant.
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- events: one poll room. `code` is what the audience types / the QR encodes.
-- ---------------------------------------------------------------------------
create type event_status as enum ('draft', 'live', 'ended');

-- How strictly a single human is pinned down for one vote.
--   device : one vote per browser (cookie token). Survives shared office wifi.
--   ip     : one vote per IP address. Hard, but NAT means a whole room shares one.
create type dedupe_mode as enum ('device', 'ip');

create table public.events (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique,
  title           text not null check (char_length(title) between 1 and 160),
  host_id         uuid not null references auth.users (id) on delete cascade,
  status          event_status not null default 'live',
  dedupe_mode     dedupe_mode not null default 'device',
  allow_reactions boolean not null default true,
  created_at      timestamptz not null default now(),
  ended_at        timestamptz
);

create index events_host_idx on public.events (host_id, created_at desc);

-- ---------------------------------------------------------------------------
-- questions: the host puts exactly one question on stage at a time.
-- ---------------------------------------------------------------------------
create type question_state as enum ('draft', 'live', 'closed');

create table public.questions (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.events (id) on delete cascade,
  prompt     text not null check (char_length(prompt) between 1 and 280),
  position   integer not null default 0,
  state      question_state not null default 'draft',
  opened_at  timestamptz,
  closed_at  timestamptz,
  created_at timestamptz not null default now()
);

create index questions_event_idx on public.questions (event_id, position);

-- Only one question can be on stage per event.
create unique index questions_one_live_per_event
  on public.questions (event_id)
  where state = 'live';

-- ---------------------------------------------------------------------------
-- options: the answer buttons.
-- ---------------------------------------------------------------------------
create table public.options (
  id          uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  label       text not null check (char_length(label) between 1 and 120),
  emoji       text,
  position    integer not null default 0
);

create index options_question_idx on public.options (question_id, position);

-- ---------------------------------------------------------------------------
-- ip_identities: one row per unique IP address that ever reached the app.
-- Written only by the `identify` edge function (which is the only party that
-- can actually see the client IP) via resolve_voter().
-- ---------------------------------------------------------------------------
create table public.ip_identities (
  ip_hash       text primary key,          -- sha256(ip + server salt); raw IP is never stored
  ip_label      text,                      -- coarse masked form, e.g. "203.0.113.x", for the host UI
  visit_count   integer not null default 1,
  device_count  integer not null default 1,
  first_seen_at timestamptz not null default now(),
  last_seen_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- voters: one row per device. The cookie token is what the browser keeps.
-- ---------------------------------------------------------------------------
create table public.voters (
  id            uuid primary key default gen_random_uuid(),
  cookie_token  uuid not null unique default gen_random_uuid(),
  ip_hash       text not null references public.ip_identities (ip_hash) on delete cascade,
  visit_count   integer not null default 1,
  first_seen_at timestamptz not null default now(),
  last_seen_at  timestamptz not null default now()
);

create index voters_ip_idx on public.voters (ip_hash);

-- ---------------------------------------------------------------------------
-- votes: the public, anonymous tally feed. Realtime streams this table.
-- Carries no identity whatsoever.
-- ---------------------------------------------------------------------------
create table public.votes (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references public.events (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  option_id   uuid not null references public.options (id) on delete cascade,
  created_at  timestamptz not null default now()
);

create index votes_question_idx on public.votes (question_id);
create index votes_event_idx on public.votes (event_id, created_at);

-- ---------------------------------------------------------------------------
-- vote_identities: who voted. No RLS policy exists for this table, so no
-- client role can read or write it - only SECURITY DEFINER functions can.
-- `dedupe_key` is the device id or the ip hash depending on the event mode,
-- which makes "one vote each" a database constraint rather than a hopeful
-- application check.
-- ---------------------------------------------------------------------------
create table public.vote_identities (
  vote_id     uuid primary key references public.votes (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  voter_id    uuid not null references public.voters (id) on delete cascade,
  ip_hash     text not null,
  dedupe_key  text not null,
  constraint vote_identities_one_per_device unique (question_id, voter_id),
  constraint vote_identities_one_per_key    unique (question_id, dedupe_key)
);

-- ---------------------------------------------------------------------------
-- reactions: the Pulse Wall tally. The flying emoji themselves travel over
-- Realtime Broadcast (zero database round trip); this table keeps the totals
-- so the wall can be replayed and scored after the event.
-- ---------------------------------------------------------------------------
create table public.reactions (
  event_id   uuid not null references public.events (id) on delete cascade,
  emoji      text not null,
  total      integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (event_id, emoji)
);

-- ============================================================================
-- Results view - one row per option with its live count and share.
-- security_invoker keeps the caller's RLS in force when reading through it.
-- ============================================================================
create view public.question_results
with (security_invoker = on) as
select
  o.question_id,
  o.id            as option_id,
  o.label,
  o.emoji,
  o.position,
  count(v.id)     as votes,
  round(
    100.0 * count(v.id) / greatest(sum(count(v.id)) over (partition by o.question_id), 1),
    1
  )::numeric(5,1) as pct
from public.options o
left join public.votes v on v.option_id = o.id
group by o.question_id, o.id, o.label, o.emoji, o.position;

-- ============================================================================
-- Functions
-- ============================================================================

-- Unambiguous alphabet: no 0/O/1/I, so a code read off a projector is typable.
create or replace function public.generate_event_code()
returns text
language plpgsql
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  candidate text;
  attempt   integer := 0;
begin
  loop
    candidate := '';
    for i in 1..6 loop
      candidate := candidate || substr(alphabet, 1 + floor(random() * char_length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.events where code = candidate);
    attempt := attempt + 1;
    if attempt > 50 then
      raise exception 'could not allocate a free event code';
    end if;
  end loop;
  return candidate;
end;
$$;

-- Called by the identify edge function with the service role key. The edge
-- function supplies the hashed IP because it is the only layer that can see
-- the real one - a browser cannot forge its own identity here.
create or replace function public.resolve_voter(
  p_ip_hash      text,
  p_ip_label     text,
  p_cookie_token uuid default null
)
returns table (cookie_token uuid, voter_id uuid, visit_count integer, ip_label text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_voter public.voters;
  v_ip    public.ip_identities;
begin
  -- 1. the unique IP record
  insert into public.ip_identities (ip_hash, ip_label)
  values (p_ip_hash, p_ip_label)
  on conflict (ip_hash) do update
    set visit_count   = public.ip_identities.visit_count + 1,
        last_seen_at  = now(),
        ip_label      = coalesce(excluded.ip_label, public.ip_identities.ip_label)
  returning * into v_ip;

  -- 2. the device record, reused when the browser still holds its cookie
  if p_cookie_token is not null then
    update public.voters
       set visit_count  = voters.visit_count + 1,
           last_seen_at = now(),
           ip_hash      = p_ip_hash
     where voters.cookie_token = p_cookie_token
    returning * into v_voter;
  end if;

  if v_voter.id is null then
    insert into public.voters (ip_hash) values (p_ip_hash) returning * into v_voter;

    update public.ip_identities
       set device_count = (select count(*) from public.voters where voters.ip_hash = p_ip_hash)
     where public.ip_identities.ip_hash = p_ip_hash;
  end if;

  return query select v_voter.cookie_token, v_voter.id, v_voter.visit_count, v_ip.ip_label;
end;
$$;

-- Postgres grants EXECUTE on a new function to PUBLIC, and anon/authenticated
-- inherit it from there - so revoking from those two roles alone leaves the
-- function wide open. It has to come off PUBLIC. Without this, anyone holding
-- the anon key could mint voter identities against a fabricated IP hash and
-- vote as many times as they liked.
revoke execute on function public.resolve_voter(text, text, uuid) from public;
revoke execute on function public.resolve_voter(text, text, uuid) from anon, authenticated;

-- Host creates a room; the code is allocated server side.
create or replace function public.create_event(p_title text)
returns public.events
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events;
begin
  if auth.uid() is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;

  insert into public.events (code, title, host_id)
  values (public.generate_event_code(), p_title, auth.uid())
  returning * into v_event;

  return v_event;
end;
$$;

-- Everything a voter's phone needs in a single round trip.
create or replace function public.join_event(p_code text, p_cookie_token uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event    public.events;
  v_question public.questions;
  v_voter_id uuid;
begin
  select * into v_event from public.events where code = upper(trim(p_code));
  if v_event.id is null then
    raise exception 'event % not found', p_code using errcode = 'P0002';
  end if;

  select * into v_question
    from public.questions
   where event_id = v_event.id and state = 'live'
   limit 1;

  select id into v_voter_id from public.voters where cookie_token = p_cookie_token;

  return jsonb_build_object(
    'event', jsonb_build_object(
      'id', v_event.id, 'code', v_event.code, 'title', v_event.title,
      'status', v_event.status, 'allow_reactions', v_event.allow_reactions,
      'dedupe_mode', v_event.dedupe_mode
    ),
    'question', case when v_question.id is null then null else jsonb_build_object(
      'id', v_question.id, 'prompt', v_question.prompt, 'state', v_question.state
    ) end,
    'options', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'label', o.label, 'emoji', o.emoji) order by o.position)
      from public.options o where o.question_id = v_question.id
    ), '[]'::jsonb),
    'my_votes', coalesce((
      select jsonb_object_agg(vi.question_id, v.option_id)
      from public.vote_identities vi
      join public.votes v on v.id = vi.vote_id
      where vi.voter_id = v_voter_id and v.event_id = v_event.id
    ), '{}'::jsonb)
  );
end;
$$;

-- The one way a vote enters the database.
create or replace function public.cast_vote(
  p_option_id    uuid,
  p_cookie_token uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_option     public.options;
  v_question   public.questions;
  v_event      public.events;
  v_voter      public.voters;
  v_dedupe_key text;
  v_vote_id    uuid;
  v_existing   uuid;
begin
  select * into v_option from public.options where id = p_option_id;
  if v_option.id is null then
    raise exception 'option not found' using errcode = 'P0002';
  end if;

  select * into v_question from public.questions where id = v_option.question_id;
  select * into v_event    from public.events    where id = v_question.event_id;

  if v_question.state <> 'live' then
    raise exception 'voting is closed for this question' using errcode = 'P0001';
  end if;

  select * into v_voter from public.voters where cookie_token = p_cookie_token;
  if v_voter.id is null then
    raise exception 'unknown device - call identify first' using errcode = '42501';
  end if;

  v_dedupe_key := case v_event.dedupe_mode
                    when 'ip' then 'ip:'     || v_voter.ip_hash
                    else           'device:' || v_voter.id::text
                  end;

  -- Check before writing. Inserting the tally row first and rolling it back on
  -- conflict would publish a phantom INSERT over Realtime, so every screen in
  -- the room would flash a vote that does not exist.
  select v.option_id into v_existing
    from public.vote_identities vi
    join public.votes v on v.id = vi.vote_id
   where vi.question_id = v_question.id
     and (vi.dedupe_key = v_dedupe_key or vi.voter_id = v_voter.id);

  if v_existing is not null then
    return jsonb_build_object(
      'accepted', false,
      'reason', case v_event.dedupe_mode
                  when 'ip' then 'already_voted_ip'
                  else 'already_voted_device' end,
      'option_id', v_existing
    );
  end if;

  insert into public.votes (event_id, question_id, option_id)
  values (v_event.id, v_question.id, v_option.id)
  returning id into v_vote_id;

  begin
    insert into public.vote_identities (vote_id, question_id, voter_id, ip_hash, dedupe_key)
    values (v_vote_id, v_question.id, v_voter.id, v_voter.ip_hash, v_dedupe_key);
  exception when unique_violation then
    -- Only reachable when two taps race past the check above. The constraint
    -- is the real guarantee; this just cleans up after it.
    delete from public.votes where id = v_vote_id;
    return jsonb_build_object(
      'accepted', false,
      'reason', case v_event.dedupe_mode
                  when 'ip' then 'already_voted_ip'
                  else 'already_voted_device' end,
      'option_id', (
        select v.option_id from public.vote_identities vi
        join public.votes v on v.id = vi.vote_id
        where vi.question_id = v_question.id and vi.dedupe_key = v_dedupe_key
      )
    );
  end;

  return jsonb_build_object('accepted', true, 'option_id', v_option.id);
end;
$$;

-- Pulse Wall tally. The flying emoji is a broadcast; this is just the counter.
create or replace function public.bump_reaction(p_event_id uuid, p_emoji text, p_delta integer default 1)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total integer;
begin
  if p_delta < 1 or p_delta > 50 then
    raise exception 'delta out of range' using errcode = '22003';
  end if;

  insert into public.reactions (event_id, emoji, total)
  values (p_event_id, p_emoji, p_delta)
  on conflict (event_id, emoji) do update
    set total = public.reactions.total + p_delta,
        updated_at = now()
  returning total into v_total;

  return v_total;
end;
$$;

-- Host puts a question on stage, closing whichever one was there.
create or replace function public.set_live_question(p_question_id uuid)
returns public.questions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_question public.questions;
begin
  select q.* into v_question
    from public.questions q
    join public.events e on e.id = q.event_id
   where q.id = p_question_id and e.host_id = auth.uid();

  if v_question.id is null then
    raise exception 'question not found for this host' using errcode = '42501';
  end if;

  update public.questions
     set state = 'closed', closed_at = now()
   where event_id = v_question.event_id and state = 'live' and id <> p_question_id;

  update public.questions
     set state = 'live', opened_at = coalesce(opened_at, now()), closed_at = null
   where id = p_question_id
  returning * into v_question;

  update public.events set status = 'live' where id = v_question.event_id;

  return v_question;
end;
$$;

-- ============================================================================
-- Row level security
-- ============================================================================
alter table public.events          enable row level security;
alter table public.questions       enable row level security;
alter table public.options         enable row level security;
alter table public.votes           enable row level security;
alter table public.reactions       enable row level security;
alter table public.voters          enable row level security;
alter table public.ip_identities   enable row level security;
alter table public.vote_identities enable row level security;
-- voters, ip_identities and vote_identities deliberately get NO policies.
-- RLS with no policy denies every client role; only the definer functions and
-- the service role reach them.

-- A poll room is public by nature: anyone holding the code can read it.
create policy events_read   on public.events    for select to anon, authenticated using (true);
create policy events_insert on public.events    for insert to authenticated with check (host_id = auth.uid());
create policy events_update on public.events    for update to authenticated using (host_id = auth.uid()) with check (host_id = auth.uid());
create policy events_delete on public.events    for delete to authenticated using (host_id = auth.uid());

create policy questions_read on public.questions for select to anon, authenticated using (true);
create policy questions_write on public.questions for all to authenticated
  using (exists (select 1 from public.events e where e.id = questions.event_id and e.host_id = auth.uid()))
  with check (exists (select 1 from public.events e where e.id = questions.event_id and e.host_id = auth.uid()));

create policy options_read on public.options for select to anon, authenticated using (true);
create policy options_write on public.options for all to authenticated
  using (exists (
    select 1 from public.questions q join public.events e on e.id = q.event_id
    where q.id = options.question_id and e.host_id = auth.uid()))
  with check (exists (
    select 1 from public.questions q join public.events e on e.id = q.event_id
    where q.id = options.question_id and e.host_id = auth.uid()));

-- Tallies are readable by everyone and writable by nobody: cast_vote() is the
-- only path in, so "one person one vote" cannot be bypassed from the client.
create policy votes_read on public.votes for select to anon, authenticated using (true);

create policy reactions_read on public.reactions for select to anon, authenticated using (true);

-- ============================================================================
-- Realtime
-- ============================================================================
alter publication supabase_realtime add table public.votes;
alter publication supabase_realtime add table public.questions;
alter publication supabase_realtime add table public.events;
alter publication supabase_realtime add table public.reactions;

-- Grants (RLS still decides row visibility)
grant select on public.events, public.questions, public.options, public.votes,
               public.reactions, public.question_results to anon, authenticated;
grant insert, update, delete on public.events, public.questions, public.options to authenticated;

grant execute on function public.create_event(text)                      to authenticated;
grant execute on function public.set_live_question(uuid)                 to authenticated;
grant execute on function public.join_event(text, uuid)                  to anon, authenticated;
grant execute on function public.cast_vote(uuid, uuid)                   to anon, authenticated;
grant execute on function public.bump_reaction(uuid, text, integer)      to anon, authenticated;
