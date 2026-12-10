-- ============================================================================
-- Demo data, loaded by `npm run db:reset`.
-- Gives you a room you can present within seconds of starting the stack.
--   host login : demo@quorum.app / quorum-demo
--   join code  : DEMO01
-- ============================================================================
set local role postgres;

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  -- GoTrue reads these into non-nullable strings. Leave them NULL and every
  -- sign-in fails with "Database error querying schema".
  confirmation_token, recovery_token, email_change,
  email_change_token_new, email_change_token_current
) values (
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated',
  'demo@quorum.app',
  crypt('quorum-demo', gen_salt('bf')),
  now(), now(), now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{"display_name":"Demo Host"}'::jsonb,
  '', '', '', '', ''
) on conflict (id) do nothing;

insert into auth.identities (
  id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at
) values (
  '00000000-0000-4000-8000-000000000002',
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000001',
  'email',
  '{"sub":"00000000-0000-4000-8000-000000000001","email":"demo@quorum.app","email_verified":true}'::jsonb,
  now(), now(), now()
) on conflict (id) do nothing;

insert into public.events (id, code, title, host_id, status)
values (
  '00000000-0000-4000-8000-0000000000aa',
  'DEMO01',
  'Quorum demo room',
  '00000000-0000-4000-8000-000000000001',
  'live'
) on conflict (id) do nothing;

insert into public.questions (id, event_id, prompt, position, state, opened_at) values
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000aa',
   'Which one should we ship first?', 0, 'live', now()),
  ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000aa',
   'How is the energy in this room right now?', 1, 'draft', null)
on conflict (id) do nothing;

insert into public.options (question_id, label, emoji, position) values
  ('00000000-0000-4000-8000-0000000000b1', 'Mobile app',      '📱', 0),
  ('00000000-0000-4000-8000-0000000000b1', 'Web dashboard',   '🖥️', 1),
  ('00000000-0000-4000-8000-0000000000b1', 'Public API',      '🔌', 2),
  ('00000000-0000-4000-8000-0000000000b1', 'Darker dark mode','🌙', 3),
  ('00000000-0000-4000-8000-0000000000b2', 'Buzzing',         '⚡', 0),
  ('00000000-0000-4000-8000-0000000000b2', 'Good',            '🙂', 1),
  ('00000000-0000-4000-8000-0000000000b2', 'Need more coffee','☕', 2)
on conflict do nothing;
