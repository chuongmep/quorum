import { functionsUrl, supabase } from './supabase'
import type {
  AudienceQuestion, JoinPayload, Option, PollEvent, Question, QuestionInsight, Visibility,
} from './types'

/* ----------------------------------------------------------------- host --- */

export async function listEvents(): Promise<PollEvent[]> {
  // Scoped to the caller on purpose. `events_read` is `using (true)` so the
  // audience can resolve a join code without an account, which also means an
  // unfiltered select returns every room anyone has ever made.
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return []

  const { data, error } = await supabase
    .from('events')
    .select('*')
    .eq('host_id', auth.user.id)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data as PollEvent[]
}

export async function createEvent(title: string): Promise<PollEvent> {
  const { data, error } = await supabase.rpc('create_event', { p_title: title }).single()
  if (error) throw error
  return data as PollEvent
}

export async function getEventByCode(code: string): Promise<PollEvent | null> {
  const { data, error } = await supabase
    .from('events')
    .select('*')
    .eq('code', code.toUpperCase())
    .maybeSingle()
  if (error) throw error
  return (data as PollEvent) ?? null
}

export async function updateEvent(id: string, patch: Partial<PollEvent>) {
  const { error } = await supabase.from('events').update(patch).eq('id', id)
  if (error) throw error
}

export async function listQuestions(eventId: string): Promise<Question[]> {
  const { data, error } = await supabase
    .from('questions')
    .select('*')
    .eq('event_id', eventId)
    .order('position')
  if (error) throw error
  return data as Question[]
}

export async function listOptions(questionIds: string[]): Promise<Option[]> {
  if (!questionIds.length) return []
  const { data, error } = await supabase
    .from('options')
    .select('*')
    .in('question_id', questionIds)
    .order('position')
  if (error) throw error
  return data as Option[]
}

export async function addQuestion(
  eventId: string,
  prompt: string,
  position: number,
  options: { label: string; emoji?: string }[],
): Promise<Question> {
  const { data, error } = await supabase
    .from('questions')
    .insert({ event_id: eventId, prompt, position })
    .select()
    .single()
  if (error) throw error

  const question = data as Question
  const rows = options
    .filter((o) => o.label.trim())
    .map((o, i) => ({
      question_id: question.id,
      label: o.label.trim(),
      emoji: o.emoji ?? null,
      position: i,
    }))

  if (rows.length) {
    const { error: optionError } = await supabase.from('options').insert(rows)
    if (optionError) throw optionError
  }
  return question
}

export async function deleteQuestion(id: string) {
  const { error } = await supabase.from('questions').delete().eq('id', id)
  if (error) throw error
}

export async function setLiveQuestion(questionId: string): Promise<Question> {
  const { data, error } = await supabase
    .rpc('set_live_question', { p_question_id: questionId })
    .single()
  if (error) throw error
  return data as Question
}

export async function closeQuestion(questionId: string) {
  const { error } = await supabase
    .from('questions')
    .update({ state: 'closed', closed_at: new Date().toISOString() })
    .eq('id', questionId)
  if (error) throw error
}

/* --------------------------------------------------------------- results --- */

export type ResultRow = {
  question_id: string
  option_id: string
  label: string
  emoji: string | null
  position: number
  votes: number
  pct: number
}

export async function getResults(questionId: string): Promise<ResultRow[]> {
  const { data, error } = await supabase
    .from('question_results')
    .select('*')
    .eq('question_id', questionId)
    .order('position')
  if (error) throw error
  return data as ResultRow[]
}

/** Vote arrival times, used by the instant replay. */
export async function getVoteTimeline(questionId: string) {
  const { data, error } = await supabase
    .from('votes')
    .select('option_id, created_at')
    .eq('question_id', questionId)
    .order('created_at')
  if (error) throw error
  return data as { option_id: string; created_at: string }[]
}

/* -------------------------------------------------------------- audience --- */

export async function joinEvent(code: string, cookieToken: string | null): Promise<JoinPayload> {
  const { data, error } = await supabase.rpc('join_event', {
    p_code: code,
    p_cookie_token: cookieToken,
  })
  if (error) throw error
  return data as JoinPayload
}

export async function castVote(optionId: string, cookieToken: string) {
  const { data, error } = await supabase.rpc('cast_vote', {
    p_option_id: optionId,
    p_cookie_token: cookieToken,
  })
  if (error) throw error
  return data as { accepted: boolean; reason?: string; option_id: string }
}

export async function bumpReaction(eventId: string, emoji: string, delta = 1) {
  const { error } = await supabase.rpc('bump_reaction', {
    p_event_id: eventId,
    p_emoji: emoji,
    p_delta: delta,
  })
  if (error) throw error
}

/* ------------------------------------------------------------ audience Q&A - */

export async function listAudienceQuestions(eventId: string): Promise<AudienceQuestion[]> {
  const { data, error } = await supabase
    .from('audience_questions')
    .select('*')
    .eq('event_id', eventId)
    .order('upvotes', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw error
  return data as AudienceQuestion[]
}

export async function submitQuestion(eventId: string, body: string, cookieToken: string) {
  const { data, error } = await supabase.rpc('submit_question', {
    p_event_id: eventId,
    p_body: body,
    p_cookie_token: cookieToken,
  })
  if (error) throw error

  const questionId = data as string
  // Fire and forget: the score arrives over realtime a moment later.
  void scoreQuestion(questionId)
  return questionId
}

async function scoreQuestion(questionId: string) {
  try {
    const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
    const { data } = await supabase.auth.getSession()
    await fetch(functionsUrl('moderate-question'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: anonKey,
        Authorization: `Bearer ${data.session?.access_token ?? anonKey}`,
      },
      body: JSON.stringify({ question_id: questionId }),
    })
  } catch (err) {
    console.warn('moderation call failed; question stays pending', err)
  }
}

export async function toggleUpvote(questionId: string, cookieToken: string) {
  const { data, error } = await supabase.rpc('toggle_question_upvote', {
    p_question_id: questionId,
    p_cookie_token: cookieToken,
  })
  if (error) throw error
  return data as { upvoted: boolean; upvotes: number }
}

export async function myUpvotes(eventId: string, cookieToken: string): Promise<string[]> {
  const { data, error } = await supabase.rpc('my_upvotes', {
    p_event_id: eventId,
    p_cookie_token: cookieToken,
  })
  if (error) throw error
  return (data as { question_id: string }[] | string[] | null)?.map((row) =>
    typeof row === 'string' ? row : row.question_id,
  ) ?? []
}

/* ----------------------------------------------------- presenter-only AI --- */

export async function setVisibility(questionId: string, visibility: Visibility) {
  const { error } = await supabase.rpc('set_question_visibility', {
    p_question_id: questionId,
    p_visibility: visibility,
  })
  if (error) throw error
}

export async function markAnswered(questionId: string, answered: boolean) {
  const { error } = await supabase
    .from('audience_questions')
    .update({ answered })
    .eq('id', questionId)
  if (error) throw error
}

export async function reapplyModeration(eventId: string) {
  const { error } = await supabase.rpc('reapply_moderation', { p_event_id: eventId })
  if (error) throw error
}

export async function getInsight(questionId: string): Promise<QuestionInsight | null> {
  const { data, error } = await supabase
    .from('question_insights')
    .select('*')
    .eq('question_id', questionId)
    .maybeSingle()
  if (error) throw error
  return (data as QuestionInsight) ?? null
}

export type Suggestion = {
  opener: string
  talking_points: string[]
  tone_advice: string
  engine: string
}

/** The AI Idea button. Host only - the function checks the caller's JWT. */
export async function suggestAnswer(questionId: string, context?: string): Promise<Suggestion> {
  const { data } = await supabase.auth.getSession()
  if (!data.session) throw new Error('sign in required')

  const res = await fetch(functionsUrl('suggest-answer'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      Authorization: `Bearer ${data.session.access_token}`,
    },
    body: JSON.stringify({ question_id: questionId, context }),
  })

  const payload = await res.json()
  if (!res.ok) throw new Error(payload.message ?? payload.error ?? 'AI Idea is unavailable')
  return payload as Suggestion
}
