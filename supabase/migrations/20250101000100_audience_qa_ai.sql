-- ============================================================================
-- Audience Q&A with AI triage
-- ----------------------------------------------------------------------------
-- The audience can send questions to the stage. Every incoming question is
-- scored (positivity / quality / toxicity) and the host decides, per event,
-- whether to show everything, flag the rough ones, or auto-hide anything that
-- scores below a positivity threshold.
--
-- Presenter-only output (the suggested answer, the AI's reasoning) lives in a
-- separate table whose policy is host-only, because RLS protects rows and not
-- columns - putting it in the same row would leak it to the audience.
-- ============================================================================

create type moderation_mode as enum ('off', 'flag', 'auto_hide');
create type question_visibility as enum ('visible', 'flagged', 'hidden');
create type ai_state as enum ('pending', 'scored', 'failed');

alter table public.events
  add column moderation_mode      moderation_mode not null default 'flag',
  add column positivity_threshold integer not null default 50
      check (positivity_threshold between 0 and 100),
  add column allow_questions      boolean not null default true;

-- ---------------------------------------------------------------------------
-- The question itself. Readable by the room; carries no author identity.
-- ---------------------------------------------------------------------------
create table public.audience_questions (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null references public.events (id) on delete cascade,
  body         text not null check (char_length(btrim(body)) between 3 and 500),
  visibility   question_visibility not null default 'visible',
  ai_state     ai_state not null default 'pending',
  positivity   integer check (positivity between 0 and 100),
  quality      integer check (quality between 0 and 100),
  toxicity     integer check (toxicity between 0 and 100),
  ai_labels    text[] not null default '{}',
  ai_engine    text,                       -- 'openai:<model>' or 'heuristic'
  upvotes      integer not null default 0,
  answered     boolean not null default false,
  created_at   timestamptz not null default now(),
  scored_at    timestamptz
);

create index audience_questions_event_idx
  on public.audience_questions (event_id, created_at desc);
create index audience_questions_rank_idx
  on public.audience_questions (event_id, upvotes desc, created_at desc);

-- ---------------------------------------------------------------------------
-- Who asked / who upvoted. No client policy: definer functions only.
-- ---------------------------------------------------------------------------
create table public.audience_question_authors (
  question_id uuid primary key references public.audience_questions (id) on delete cascade,
  voter_id    uuid not null references public.voters (id) on delete cascade,
  ip_hash     text not null
);

create index audience_question_authors_voter_idx
  on public.audience_question_authors (voter_id);

create table public.question_upvotes (
  question_id uuid not null references public.audience_questions (id) on delete cascade,
  voter_id    uuid not null references public.voters (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (question_id, voter_id)
);

-- ---------------------------------------------------------------------------
-- Presenter-only AI output. Host of the event is the only reader.
-- ---------------------------------------------------------------------------
create table public.question_insights (
  question_id        uuid primary key references public.audience_questions (id) on delete cascade,
  event_id           uuid not null references public.events (id) on delete cascade,
  reason             text,        -- why the AI scored it the way it did
  suggested_answer   text,        -- the "AI Idea" talking points
  talking_points     text[] not null default '{}',
  tone_advice        text,
  engine             text,
  generated_at       timestamptz not null default now()
);

create index question_insights_event_idx on public.question_insights (event_id);

-- ============================================================================
-- Functions
-- ============================================================================

-- Audience submits a question. Rate limited to 1 per 15s per device.
create or replace function public.submit_question(
  p_event_id     uuid,
  p_body         text,
  p_cookie_token uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event    public.events;
  v_voter    public.voters;
  v_question_id uuid;
  v_recent   timestamptz;
begin
  select * into v_event from public.events where id = p_event_id;
  if v_event.id is null then
    raise exception 'event not found' using errcode = 'P0002';
  end if;
  if not v_event.allow_questions then
    raise exception 'questions are turned off for this event' using errcode = 'P0001';
  end if;

  select * into v_voter from public.voters where cookie_token = p_cookie_token;
  if v_voter.id is null then
    raise exception 'unknown device - call identify first' using errcode = '42501';
  end if;

  select max(q.created_at) into v_recent
    from public.audience_questions q
    join public.audience_question_authors a on a.question_id = q.id
   where a.voter_id = v_voter.id and q.event_id = p_event_id;

  if v_recent is not null and v_recent > now() - interval '15 seconds' then
    raise exception 'slow down a little - one question every 15 seconds'
      using errcode = 'P0001';
  end if;

  -- Starts hidden when the host auto-hides, so nothing unscored ever reaches
  -- the screen; the scorer flips it to visible if it passes.
  insert into public.audience_questions (event_id, body, visibility)
  values (
    p_event_id,
    btrim(p_body),
    case when v_event.moderation_mode = 'auto_hide'
         then 'hidden'::question_visibility
         else 'visible'::question_visibility end
  )
  returning id into v_question_id;

  insert into public.audience_question_authors (question_id, voter_id, ip_hash)
  values (v_question_id, v_voter.id, v_voter.ip_hash);

  return v_question_id;
end;
$$;

-- Written by the moderation edge function with the service role.
create or replace function public.apply_question_score(
  p_question_id uuid,
  p_positivity  integer,
  p_quality     integer,
  p_toxicity    integer,
  p_labels      text[],
  p_engine      text,
  p_reason      text default null
)
returns public.audience_questions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_question public.audience_questions;
  v_event    public.events;
  v_visibility question_visibility;
begin
  select * into v_question from public.audience_questions where id = p_question_id;
  if v_question.id is null then
    raise exception 'question not found' using errcode = 'P0002';
  end if;

  select * into v_event from public.events where id = v_question.event_id;

  v_visibility := case v_event.moderation_mode
    when 'off' then 'visible'::question_visibility
    when 'flag' then
      case when p_positivity < v_event.positivity_threshold or p_toxicity >= 60
           then 'flagged'::question_visibility
           else 'visible'::question_visibility end
    when 'auto_hide' then
      case when p_positivity < v_event.positivity_threshold or p_toxicity >= 60
           then 'hidden'::question_visibility
           else 'visible'::question_visibility end
  end;

  update public.audience_questions
     set positivity = p_positivity,
         quality     = p_quality,
         toxicity    = p_toxicity,
         ai_labels   = coalesce(p_labels, '{}'),
         ai_engine   = p_engine,
         ai_state    = 'scored',
         visibility  = v_visibility,
         scored_at   = now()
   where id = p_question_id
  returning * into v_question;

  if p_reason is not null then
    insert into public.question_insights (question_id, event_id, reason, engine)
    values (p_question_id, v_question.event_id, p_reason, p_engine)
    on conflict (question_id) do update
      set reason = excluded.reason, engine = excluded.engine;
  end if;

  return v_question;
end;
$$;

-- Written by the suggest-answer edge function with the service role.
create or replace function public.apply_answer_suggestion(
  p_question_id     uuid,
  p_suggested       text,
  p_talking_points  text[],
  p_tone_advice     text,
  p_engine          text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event_id uuid;
begin
  select event_id into v_event_id from public.audience_questions where id = p_question_id;
  if v_event_id is null then
    raise exception 'question not found' using errcode = 'P0002';
  end if;

  insert into public.question_insights
    (question_id, event_id, suggested_answer, talking_points, tone_advice, engine, generated_at)
  values
    (p_question_id, v_event_id, p_suggested, coalesce(p_talking_points, '{}'), p_tone_advice, p_engine, now())
  on conflict (question_id) do update
    set suggested_answer = excluded.suggested_answer,
        talking_points   = excluded.talking_points,
        tone_advice      = excluded.tone_advice,
        engine           = excluded.engine,
        generated_at     = now();
end;
$$;

-- One upvote per device, and it can be taken back.
create or replace function public.toggle_question_upvote(
  p_question_id  uuid,
  p_cookie_token uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_voter   public.voters;
  v_removed boolean := false;
  v_total   integer;
begin
  select * into v_voter from public.voters where cookie_token = p_cookie_token;
  if v_voter.id is null then
    raise exception 'unknown device - call identify first' using errcode = '42501';
  end if;

  delete from public.question_upvotes
   where question_id = p_question_id and voter_id = v_voter.id;

  if found then
    v_removed := true;
  else
    insert into public.question_upvotes (question_id, voter_id)
    values (p_question_id, v_voter.id);
  end if;

  update public.audience_questions
     set upvotes = (select count(*) from public.question_upvotes u where u.question_id = p_question_id)
   where id = p_question_id
  returning upvotes into v_total;

  return jsonb_build_object('upvoted', not v_removed, 'upvotes', v_total);
end;
$$;

-- Host moderation actions.
create or replace function public.set_question_visibility(
  p_question_id uuid,
  p_visibility  question_visibility
)
returns public.audience_questions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_question public.audience_questions;
begin
  select q.* into v_question
    from public.audience_questions q
    join public.events e on e.id = q.event_id
   where q.id = p_question_id and e.host_id = auth.uid();

  if v_question.id is null then
    raise exception 'question not found for this host' using errcode = '42501';
  end if;

  update public.audience_questions
     set visibility = p_visibility
   where id = p_question_id
  returning * into v_question;

  return v_question;
end;
$$;

-- Re-run the visibility rule over an event when the host changes the setting.
create or replace function public.reapply_moderation(p_event_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events;
  v_count integer;
begin
  select * into v_event from public.events
   where id = p_event_id and host_id = auth.uid();
  if v_event.id is null then
    raise exception 'event not found for this host' using errcode = '42501';
  end if;

  update public.audience_questions q
     set visibility = case v_event.moderation_mode
       when 'off' then 'visible'::question_visibility
       else case
         when q.ai_state <> 'scored' then q.visibility
         when coalesce(q.positivity, 100) < v_event.positivity_threshold
           or coalesce(q.toxicity, 0) >= 60
         then case v_event.moderation_mode
                when 'flag' then 'flagged'::question_visibility
                else 'hidden'::question_visibility end
         else 'visible'::question_visibility
       end
     end
   where q.event_id = p_event_id;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- What a device has already upvoted, so the phone can show its own state.
create or replace function public.my_upvotes(p_event_id uuid, p_cookie_token uuid)
returns setof uuid
language sql
security definer
set search_path = public
as $$
  select u.question_id
    from public.question_upvotes u
    join public.voters v on v.id = u.voter_id
    join public.audience_questions q on q.id = u.question_id
   where v.cookie_token = p_cookie_token and q.event_id = p_event_id;
$$;

-- ============================================================================
-- RLS
-- ============================================================================
alter table public.audience_questions        enable row level security;
alter table public.question_insights         enable row level security;
alter table public.audience_question_authors enable row level security;
alter table public.question_upvotes          enable row level security;
-- authors + upvotes get no policies: definer functions only.

-- The audience sees what is visible. The host sees everything, including what
-- was hidden or flagged, because moderating it is their job.
create policy audience_questions_read on public.audience_questions
  for select to anon, authenticated
  using (
    visibility = 'visible'
    or exists (select 1 from public.events e
                where e.id = audience_questions.event_id and e.host_id = auth.uid())
  );

create policy audience_questions_host_write on public.audience_questions
  for update to authenticated
  using (exists (select 1 from public.events e
                  where e.id = audience_questions.event_id and e.host_id = auth.uid()))
  with check (exists (select 1 from public.events e
                       where e.id = audience_questions.event_id and e.host_id = auth.uid()));

-- Presenter-only. The audience has no read path to this table at all.
create policy question_insights_host_read on public.question_insights
  for select to authenticated
  using (exists (select 1 from public.events e
                  where e.id = question_insights.event_id and e.host_id = auth.uid()));

-- ============================================================================
-- Realtime + grants
-- ============================================================================
alter publication supabase_realtime add table public.audience_questions;

grant select on public.audience_questions, public.question_insights to anon, authenticated;
grant update on public.audience_questions to authenticated;

grant execute on function public.submit_question(uuid, text, uuid)                  to anon, authenticated;
grant execute on function public.toggle_question_upvote(uuid, uuid)                 to anon, authenticated;
grant execute on function public.my_upvotes(uuid, uuid)                             to anon, authenticated;
grant execute on function public.set_question_visibility(uuid, question_visibility) to authenticated;
grant execute on function public.reapply_moderation(uuid)                           to authenticated;

-- Off PUBLIC first - see the note on resolve_voter. These two write AI verdicts
-- and the presenter's private talking points; only the service role may call them.
revoke execute on function public.apply_question_score(uuid, integer, integer, integer, text[], text, text) from public;
revoke execute on function public.apply_question_score(uuid, integer, integer, integer, text[], text, text) from anon, authenticated;
revoke execute on function public.apply_answer_suggestion(uuid, text, text[], text, text) from public;
revoke execute on function public.apply_answer_suggestion(uuid, text, text[], text, text) from anon, authenticated;
