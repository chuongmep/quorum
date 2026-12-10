// ---------------------------------------------------------------------------
// The Q&A feed, kept live. Insert and update both arrive over realtime, which
// is how an AI score appears on screen a second after the question does
// without anybody refreshing anything.
// ---------------------------------------------------------------------------
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { listAudienceQuestions } from '../lib/api'
import type { AudienceQuestion } from '../lib/types'

export function useAudienceQuestions(eventId: string | null) {
  const [questions, setQuestions] = useState<AudienceQuestion[]>([])
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    if (!eventId) return
    try {
      setQuestions(await listAudienceQuestions(eventId))
    } catch (err) {
      console.error('could not load questions', err)
    } finally {
      setLoading(false)
    }
  }, [eventId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (!eventId) return

    const channel = supabase
      .channel(`qa:${eventId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'audience_questions',
          filter: `event_id=eq.${eventId}`,
        },
        () => void refresh(),
      )
      .subscribe()

    return () => { void supabase.removeChannel(channel) }
  }, [eventId, refresh])

  return { questions, loading, refresh, setQuestions }
}
