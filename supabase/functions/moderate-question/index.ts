// ============================================================================
// moderate-question - scores an audience question the moment it arrives.
//
// Returns three numbers the host actually cares about:
//   positivity  0-100  constructive and in good faith at 100, hostile at 0
//   quality     0-100  is this a good question worth stage time
//   toxicity    0-100  slurs, harassment, personal attacks
//
// The host's `moderation_mode` and `positivity_threshold` then decide whether
// the question goes on screen, gets flagged for review, or is hidden. That
// decision is made in SQL (apply_question_score) so it is consistent and
// auditable rather than scattered across clients.
// ============================================================================
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { json, preflight } from '../_shared/cors.ts'
import { chatJson, hasOpenAI, MODEL } from '../_shared/openai.ts'

type Score = {
  positivity: number
  quality: number
  toxicity: number
  labels: string[]
  reason: string
}

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['positivity', 'quality', 'toxicity', 'labels', 'reason'],
  properties: {
    positivity: { type: 'integer', minimum: 0, maximum: 100 },
    quality: { type: 'integer', minimum: 0, maximum: 100 },
    toxicity: { type: 'integer', minimum: 0, maximum: 100 },
    labels: {
      type: 'array',
      maxItems: 3,
      items: {
        type: 'string',
        enum: [
          'constructive', 'curious', 'technical', 'off_topic', 'vague',
          'negative', 'hostile', 'spam', 'duplicate_risk', 'great_question',
        ],
      },
    },
    reason: { type: 'string', maxLength: 240 },
  },
}

const SYSTEM = `You triage audience questions for a live event, in real time.

Score each question on three independent 0-100 scales:
- positivity: how constructive and good-faith it is. A hard, critical but fair
  question is still high (70+). Sarcastic sniping or an attack on a person is low.
- quality: how much stage time it deserves. Specific, answerable, interesting to
  the room scores high. Vague, unanswerable or already-obvious scores low.
- toxicity: slurs, harassment, threats or attacks on a person. Most questions are 0.

Be generous about tough questions and strict about personal attacks. Criticism of
an idea is not toxic. Criticism of a human being is.

Reply with the reason in one short sentence addressed to the presenter.`

/** Keyword fallback so the product works with no API key configured. */
function heuristicScore(body: string): Score {
  const text = body.toLowerCase()
  const harsh = ['stupid', 'idiot', 'trash', 'garbage', 'useless', 'hate', 'suck',
    'dumb', 'scam', 'liar', 'worst', 'shut up', 'ridiculous']
  const warm = ['thank', 'love', 'great', 'curious', 'how do', 'what is', 'could you',
    'why does', 'interested', 'help', 'advice', 'wondering']

  const harshHits = harsh.filter((w) => text.includes(w)).length
  const warmHits = warm.filter((w) => text.includes(w)).length
  const shouty = body.length > 12 && body === body.toUpperCase()

  const toxicity = Math.min(100, harshHits * 35 + (shouty ? 15 : 0))
  const positivity = Math.max(0, Math.min(100, 72 + warmHits * 8 - harshHits * 40 - (shouty ? 12 : 0)))
  const hasQuestion = text.includes('?') || /^(how|what|why|when|who|where|can|could|would|should|is|are|do|does)\b/.test(text)
  const quality = Math.max(10, Math.min(95,
    (hasQuestion ? 62 : 38) + Math.min(20, Math.floor(body.length / 25) * 5) - harshHits * 25))

  const labels: string[] = []
  if (toxicity >= 60) labels.push('hostile')
  else if (positivity < 50) labels.push('negative')
  else if (quality >= 70) labels.push('great_question')
  else labels.push('curious')

  return {
    positivity,
    quality,
    toxicity,
    labels,
    reason: 'Scored without a language model - set OPENAI_API_KEY for full triage.',
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight()
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405)

  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceKey) return json({ error: 'function is not configured' }, 500)

  let questionId: string | undefined
  try {
    questionId = (await req.json())?.question_id
  } catch {
    return json({ error: 'expected { question_id }' }, 400)
  }
  if (!questionId) return json({ error: 'question_id is required' }, 400)

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } })

  const { data: question, error: readError } = await admin
    .from('audience_questions')
    .select('id, body, ai_state')
    .eq('id', questionId)
    .single()

  if (readError || !question) return json({ error: 'question not found' }, 404)
  if (question.ai_state === 'scored') return json({ ok: true, skipped: 'already scored' })

  const ai = await chatJson<Score>(
    SYSTEM,
    `Question from the audience:\n\n"""${question.body}"""`,
    SCHEMA,
    'question_triage',
  )

  const score = ai ?? heuristicScore(question.body)
  const engine = ai ? `openai:${MODEL}` : 'heuristic'

  const { data: updated, error: writeError } = await admin
    .rpc('apply_question_score', {
      p_question_id: questionId,
      p_positivity: score.positivity,
      p_quality: score.quality,
      p_toxicity: score.toxicity,
      p_labels: score.labels,
      p_engine: engine,
      p_reason: score.reason,
    })
    .single()

  if (writeError) {
    await admin.from('audience_questions').update({ ai_state: 'failed' }).eq('id', questionId)
    return json({ error: writeError.message }, 500)
  }

  return json({ ok: true, engine, ai_available: hasOpenAI(), question: updated })
})
