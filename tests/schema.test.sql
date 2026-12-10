-- ===========================================================================
-- Schema tests. Each block asserts one promise the design makes; any failure
-- raises and the run exits non-zero.
--
-- Run with: ./tests/run.sh
-- ===========================================================================
\set ON_ERROR_STOP on

create or replace function test_eq(got anyelement, want anyelement, what text)
returns void language plpgsql as $$
begin
  if got is distinct from want then
    raise exception 'FAIL % - got %, want %', what, got, want;
  end if;
  raise notice '  ok  %', what;
end;
$$;

create or replace function test_raises(stmt text, what text)
returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    raise notice '  ok  % (%).', what, sqlerrm;
    return;
  end;
  raise exception 'FAIL % - statement succeeded but should not have', what;
end;
$$;

-- ---------------------------------------------------------------- fixtures --
insert into auth.users (id, email)
values ('00000000-0000-4000-8000-00000000f001', 'host@test.local');

set request.jwt.claim.sub = '00000000-0000-4000-8000-00000000f001';

do $$
declare
  v_event    public.events;
  v_question public.questions;
  v_a uuid; v_b uuid;
  v_device1 record; v_device2 record; v_same_ip record;
  v_result jsonb;
  v_count integer;
begin
  -- ---------------------------------------------------------- event setup --
  v_event := public.create_event('Test event');
  perform test_eq(char_length(v_event.code), 6, 'create_event allocates a 6-char code');
  perform test_eq(v_event.code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$', true,
                  'code avoids ambiguous characters');
  perform test_eq(v_event.dedupe_mode::text, 'device', 'events default to device dedupe');
  perform test_eq(v_event.moderation_mode::text, 'flag', 'events default to flag moderation');

  insert into public.questions (event_id, prompt, position)
  values (v_event.id, 'Ship what first?', 0)
  returning * into v_question;

  insert into public.options (question_id, label, position)
  values (v_question.id, 'Option A', 0) returning id into v_a;
  insert into public.options (question_id, label, position)
  values (v_question.id, 'Option B', 1) returning id into v_b;

  -- ------------------------------------------------- one live question max --
  perform public.set_live_question(v_question.id);
  perform test_eq(
    (select count(*) from public.questions where event_id = v_event.id and state = 'live'),
    1::bigint, 'exactly one question is live');

  -- ------------------------------------------------------ identity resolve --
  select * into v_device1 from public.resolve_voter('hash-aaa', '203.0.113.x', null);
  perform test_eq(
    (select visit_count from public.ip_identities where ip_hash = 'hash-aaa'),
    1, 'first access records the unique IP once');

  -- the same device coming back reuses its row and bumps the counters
  select * into v_device2 from public.resolve_voter('hash-aaa', '203.0.113.x', v_device1.cookie_token);
  perform test_eq(v_device2.voter_id, v_device1.voter_id, 'a returning cookie reuses the device');
  perform test_eq(
    (select visit_count from public.ip_identities where ip_hash = 'hash-aaa'),
    2, 'a return visit bumps the IP visit count');

  -- a second device behind the same IP is its own voter
  select * into v_same_ip from public.resolve_voter('hash-aaa', '203.0.113.x', null);
  perform test_eq(v_same_ip.voter_id <> v_device1.voter_id, true,
                  'a second device on one IP is a separate voter');
  perform test_eq(
    (select device_count from public.ip_identities where ip_hash = 'hash-aaa'),
    2, 'device_count tracks browsers behind one address');

  -- ------------------------------------------------------------- the vote --
  v_result := public.cast_vote(v_a, v_device1.cookie_token);
  perform test_eq(v_result->>'accepted', 'true', 'a first vote is accepted');
  perform test_eq((select count(*) from public.votes where question_id = v_question.id),
                  1::bigint, 'the vote is tallied');

  -- the same device voting again gets its original choice back, not a second row
  v_result := public.cast_vote(v_b, v_device1.cookie_token);
  perform test_eq(v_result->>'accepted', 'false', 'a repeat vote is rejected');
  perform test_eq(v_result->>'reason', 'already_voted_device', 'rejection names the device rule');
  perform test_eq(v_result->>'option_id', v_a::text, 'it returns the choice on record');
  perform test_eq((select count(*) from public.votes where question_id = v_question.id),
                  1::bigint, 'the rejected vote left no tally row behind');

  -- a different device on the same IP still votes, under device mode
  v_result := public.cast_vote(v_b, v_same_ip.cookie_token);
  perform test_eq(v_result->>'accepted', 'true',
                  'device mode lets a second phone on one network vote');

  -- ------------------------------------------------------------- strict IP --
  update public.events set dedupe_mode = 'ip' where id = v_event.id;

  insert into public.questions (event_id, prompt, position)
  values (v_event.id, 'Strict question', 1) returning * into v_question;
  insert into public.options (question_id, label, position)
  values (v_question.id, 'Yes', 0) returning id into v_a;
  insert into public.options (question_id, label, position)
  values (v_question.id, 'No', 1) returning id into v_b;
  perform public.set_live_question(v_question.id);

  perform public.cast_vote(v_a, v_device1.cookie_token);
  v_result := public.cast_vote(v_b, v_same_ip.cookie_token);
  perform test_eq(v_result->>'accepted', 'false',
                  'ip mode blocks a second device behind the same address');
  perform test_eq(v_result->>'reason', 'already_voted_ip', 'rejection names the IP rule');

  -- ------------------------------------------------------ closed questions --
  update public.questions set state = 'closed' where id = v_question.id;
  perform test_raises(
    format('select public.cast_vote(%L, %L)', v_a, v_device2.cookie_token),
    'voting on a closed question is refused');

  -- ---------------------------------------------------------- audience Q&A --
  insert into public.questions (event_id, prompt, position)
  values (v_event.id, 'Q&A anchor', 2) returning * into v_question;

  v_a := public.submit_question(v_event.id, 'How do you keep this fast at scale?',
                                v_device1.cookie_token);
  perform test_eq((select ai_state::text from public.audience_questions where id = v_a),
                  'pending', 'a new question starts unscored');

  -- rate limit: a second question from the same device, immediately
  perform test_raises(
    format('select public.submit_question(%L, %L, %L)', v_event.id, 'Another one already?',
           v_device1.cookie_token),
    'the 15-second rate limit holds');

  -- scoring applies the host's rule: flag mode + below threshold -> flagged
  perform public.apply_question_score(v_a, 30, 60, 10, array['negative'], 'test', 'too negative');
  perform test_eq((select visibility::text from public.audience_questions where id = v_a),
                  'flagged', 'flag mode flags a question under the positivity line');

  perform public.apply_question_score(v_a, 85, 80, 0, array['constructive'], 'test', 'fine');
  perform test_eq((select visibility::text from public.audience_questions where id = v_a),
                  'visible', 'rescoring above the line makes it visible');

  -- auto_hide mode hides instead of flagging
  update public.events set moderation_mode = 'auto_hide' where id = v_event.id;
  perform public.apply_question_score(v_a, 20, 50, 70, array['hostile'], 'test', 'hostile');
  perform test_eq((select visibility::text from public.audience_questions where id = v_a),
                  'hidden', 'auto_hide keeps a hostile question off the screen');

  -- and the host can re-run the rule after changing their mind
  update public.events set moderation_mode = 'off' where id = v_event.id;
  perform public.reapply_moderation(v_event.id);
  perform test_eq((select visibility::text from public.audience_questions where id = v_a),
                  'visible', 'switching to off reveals everything again');

  -- ------------------------------------------------------------- upvoting --
  v_result := public.toggle_question_upvote(v_a, v_device1.cookie_token);
  perform test_eq(v_result->>'upvoted', 'true', 'an upvote registers');
  perform test_eq(v_result->>'upvotes', '1', 'the counter is 1');

  v_result := public.toggle_question_upvote(v_a, v_device1.cookie_token);
  perform test_eq(v_result->>'upvoted', 'false', 'upvoting again takes it back');
  perform test_eq(v_result->>'upvotes', '0', 'the counter returns to 0');

  -- -------------------------------------------------------------- reactions --
  perform public.bump_reaction(v_event.id, '🔥', 3);
  perform public.bump_reaction(v_event.id, '🔥', 2);
  perform test_eq((select total from public.reactions
                    where event_id = v_event.id and emoji = '🔥'),
                  5, 'reaction tallies accumulate');

  perform test_raises(
    format('select public.bump_reaction(%L, %L, %L)', v_event.id, '🔥', 9999),
    'an absurd reaction delta is refused');

  -- ------------------------------------------------------------ join_event --
  v_result := public.join_event(v_event.code, v_device1.cookie_token);
  perform test_eq(v_result->'event'->>'code', v_event.code, 'join_event finds the room by code');
  perform test_eq(jsonb_typeof(v_result->'options'), 'array', 'join_event returns the options');

  perform test_raises(
    'select public.join_event(''ZZZZZZ'', null)',
    'joining an unknown code is refused');

  -- ------------------------------------------------------------- results ---
  select count(*) into v_count from public.question_results;
  perform test_eq(v_count > 0, true, 'the results view returns rows');

  raise notice '';
  raise notice '  all schema tests passed';
end;
$$;

-- ===========================================================================
-- RLS: the promises that protect the room.
-- ===========================================================================
do $$
begin
  -- Identity tables must have RLS on and no policy at all, so that every
  -- client role is denied and only definer functions reach them.
  perform test_eq(
    (select bool_and(c.relrowsecurity)
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relname in ('voters', 'ip_identities', 'vote_identities',
                          'audience_question_authors', 'question_upvotes')),
    true, 'identity tables have row level security enabled');

  perform test_eq(
    (select count(*) from pg_policies
      where schemaname = 'public'
        and tablename in ('voters', 'ip_identities', 'vote_identities',
                          'audience_question_authors', 'question_upvotes')),
    0::bigint, 'identity tables have no policy, so no client role can read them');

  -- votes is readable but has no insert policy: cast_vote is the only way in.
  perform test_eq(
    (select count(*) from pg_policies
      where schemaname = 'public' and tablename = 'votes' and cmd = 'INSERT'),
    0::bigint, 'votes has no insert policy');

  -- The presenter's AI notes are host-only.
  perform test_eq(
    (select count(*) from pg_policies
      where schemaname = 'public' and tablename = 'question_insights'),
    1::bigint, 'question_insights has exactly one policy');

  perform test_eq(
    (select cmd from pg_policies
      where schemaname = 'public' and tablename = 'question_insights'),
    'SELECT', 'that policy is read-only');

  -- The privileged writers must not be callable by clients.
  perform test_eq(
    has_function_privilege('anon', 'public.resolve_voter(text, text, uuid)', 'execute'),
    false, 'anon cannot call resolve_voter');
  perform test_eq(
    has_function_privilege('authenticated', 'public.resolve_voter(text, text, uuid)', 'execute'),
    false, 'authenticated cannot call resolve_voter');
  perform test_eq(
    has_function_privilege(
      'authenticated',
      'public.apply_question_score(uuid, integer, integer, integer, text[], text, text)',
      'execute'),
    false, 'authenticated cannot write AI scores directly');

  -- And the ones the audience needs must be callable.
  perform test_eq(
    has_function_privilege('anon', 'public.cast_vote(uuid, uuid)', 'execute'),
    true, 'anon can cast a vote');
  perform test_eq(
    has_function_privilege('anon', 'public.join_event(text, uuid)', 'execute'),
    true, 'anon can join an event');

  -- Realtime must actually be publishing the tables the UI subscribes to.
  perform test_eq(
    (select count(*) from pg_publication_tables
      where pubname = 'supabase_realtime'
        and tablename in ('votes', 'questions', 'events', 'reactions', 'audience_questions')),
    5::bigint, 'all five realtime tables are published');

  raise notice '';
  raise notice '  all RLS and grant tests passed';
end;
$$;
