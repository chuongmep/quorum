export type EventStatus = 'draft' | 'live' | 'ended'
export type DedupeMode = 'device' | 'ip'
export type QuestionState = 'draft' | 'live' | 'closed'
export type ModerationMode = 'off' | 'flag' | 'auto_hide'
export type Visibility = 'visible' | 'flagged' | 'hidden'
export type AiState = 'pending' | 'scored' | 'failed'

export type PollEvent = {
  id: string
  code: string
  title: string
  host_id: string
  status: EventStatus
  dedupe_mode: DedupeMode
  allow_reactions: boolean
  allow_questions: boolean
  moderation_mode: ModerationMode
  positivity_threshold: number
  created_at: string
}

export type Question = {
  id: string
  event_id: string
  prompt: string
  position: number
  state: QuestionState
  opened_at: string | null
  closed_at: string | null
}

export type Option = {
  id: string
  question_id: string
  label: string
  emoji: string | null
  position: number
}

export type Vote = {
  id: string
  event_id: string
  question_id: string
  option_id: string
  created_at: string
}

export type AudienceQuestion = {
  id: string
  event_id: string
  body: string
  visibility: Visibility
  ai_state: AiState
  positivity: number | null
  quality: number | null
  toxicity: number | null
  ai_labels: string[]
  ai_engine: string | null
  upvotes: number
  answered: boolean
  created_at: string
}

export type QuestionInsight = {
  question_id: string
  reason: string | null
  suggested_answer: string | null
  talking_points: string[]
  tone_advice: string | null
  engine: string | null
}

export type Identity = {
  cookie_token: string
  voter_id: string
  visit_count: number
  ip_label: string
}

export type JoinPayload = {
  event: Pick<PollEvent, 'id' | 'code' | 'title' | 'status' | 'allow_reactions' | 'dedupe_mode'>
  question: { id: string; prompt: string; state: QuestionState } | null
  options: { id: string; label: string; emoji: string | null }[]
  my_votes: Record<string, string>
}

/** Option colours, cycled by position so a chart always reads cleanly. */
export const OPTION_COLORS = [
  '#7c5cff', '#4de5ff', '#ff6b9d', '#b6ff6b', '#ffc84d', '#ff8a5c',
] as const

export const colorFor = (index: number) => OPTION_COLORS[index % OPTION_COLORS.length]

export const PULSE_EMOJI = ['🔥', '👏', '😂', '🤯', '❤️', '🎉'] as const
