// ============================================================================
// suggest-answer - the "AI Idea" button behind the presenter's screen.
//
// Only the host of the event can call this, and the result is written to
// question_insights, whose RLS policy admits the host alone. The audience has
// no read path to it: nobody in the room can see that the speaker was handed
// talking points.
// ============================================================================
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { json, preflight } from '../_shared/cors.ts'
import { chatJson, MODEL } from '../_shared/openai.ts'

type Suggestion = {
  opener: string
  talking_points: string[]
  tone_advice: string
}

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['opener', 'talking_points', 'tone_advice'],
  properties: {
    opener: { type: 'string', maxLength: 320 },
    talking_points: {
      type: 'array', minItems: 2, maxItems: 4,
      items: { type: 'string', maxLength: 180 },
    },
    tone_advice: { type: 'string', maxLength: 160 },
  },
}

const SYSTEM = `You are a teleprompter for someone answering a question on stage,
live, with an audience watching. They have a few seconds to read you.

Give them:
- opener: one or two sentences they can say out loud immediately, in plain
  spoken English. No preamble, no "great question".
- talking_points: 2 to 4 short beats to build the rest of the answer on.
- tone_advice: one short note on how to land it.

Never invent specifics - no numbers, dates, customer names or commitments the
presenter has not already made. If the honest answer is "we do not know yet",
give them a confident way to say exactly that.`

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight()
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405)

  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!url || !serviceKey || !anonKey) return json({ error: 'function is not configured' }, 500)

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return json({ error: 'sign in required' }, 401)

  let body: { question_id?: string; context?: string }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'expected { question_id }' }, 400)
  }
  if (!body.question_id) return json({ error: 'question_id is required' }, 400)

  // Act as the caller so RLS proves they really are the host of this event.
  const asCaller = createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  })

  const { data: user } = await asCaller.auth.getUser()
  if (!user?.user) return json({ error: 'sign in required' }, 401)

  const { data: question } = await asCaller
    .from('audience_questions')
    .select('id, body, event_id, events!inner(title, host_id)')
    .eq('id', body.question_id)
    .single()

  if (!question) return json({ error: 'question not found' }, 404)

  const event = question.events as unknown as { title: string; host_id: string }
  if (event.host_id !== user.user.id) {
    return json({ error: 'only the host of this event can ask for talking points' }, 403)
  }

  const suggestion = await chatJson<Suggestion>(
    SYSTEM,
    [
      `Event: ${event.title}`,
      body.context ? `What the speaker is presenting: ${body.context}` : null,
      `Question from the audience: "${question.body}"`,
    ].filter(Boolean).join('\n'),
    SCHEMA,
    'answer_suggestion',
  )

  if (!suggestion) {
    return json({
      error: 'ai_unavailable',
      message: 'Set OPENAI_API_KEY in supabase/functions/.env to turn on AI Idea.',
    }, 503)
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } })
  const { error } = await admin.rpc('apply_answer_suggestion', {
    p_question_id: question.id,
    p_suggested: suggestion.opener,
    p_talking_points: suggestion.talking_points,
    p_tone_advice: suggestion.tone_advice,
    p_engine: `openai:${MODEL}`,
  })

  if (error) return json({ error: error.message }, 500)

  return json({ ok: true, engine: `openai:${MODEL}`, ...suggestion })
})
