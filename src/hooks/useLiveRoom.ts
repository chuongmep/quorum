// ---------------------------------------------------------------------------
// One hook, three Supabase Realtime primitives.
//
//   Postgres Changes - vote rows and question state, straight from the WAL
//   Presence         - how many phones are in the room right now
//   Broadcast        - the Pulse Wall emoji, which never touch the database
//
// Keeping them on a single channel per event means one websocket per client.
// ---------------------------------------------------------------------------
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Vote } from '../lib/types'

export type Pulse = { id: number; emoji: string; lane: number }

type Options = {
  eventId: string | null
  /** Called for every vote row that lands, so callers can keep their own tally. */
  onVote?: (vote: Vote) => void
  /** Called when any question row for this event changes. */
  onQuestionChange?: () => void
}

let pulseSeq = 0

export function useLiveRoom({ eventId, onVote, onQuestionChange }: Options) {
  const [viewers, setViewers] = useState(0)
  const [peakViewers, setPeakViewers] = useState(0)
  const [connected, setConnected] = useState(false)
  const [pulses, setPulses] = useState<Pulse[]>([])
  const channelRef = useRef<RealtimeChannel | null>(null)

  // Keep the callbacks in refs so the channel is not torn down on every render.
  const voteRef = useRef(onVote)
  const questionRef = useRef(onQuestionChange)
  voteRef.current = onVote
  questionRef.current = onQuestionChange

  useEffect(() => {
    if (!eventId) return

    const channel = supabase.channel(`event:${eventId}`, {
      config: { presence: { key: crypto.randomUUID() }, broadcast: { self: true } },
    })

    channel
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'votes', filter: `event_id=eq.${eventId}` },
        (payload) => voteRef.current?.(payload.new as Vote),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'questions', filter: `event_id=eq.${eventId}` },
        () => questionRef.current?.(),
      )
      .on('presence', { event: 'sync' }, () => {
        const count = Object.keys(channel.presenceState()).length
        setViewers(count)
        setPeakViewers((peak) => Math.max(peak, count))
      })
      .on('broadcast', { event: 'pulse' }, ({ payload }) => {
        const emoji = String(payload?.emoji ?? '✨')
        setPulses((current) => [
          ...current.slice(-40),
          { id: ++pulseSeq, emoji, lane: Math.random() },
        ])
      })
      .subscribe(async (status) => {
        setConnected(status === 'SUBSCRIBED')
        if (status === 'SUBSCRIBED') {
          await channel.track({ joined_at: new Date().toISOString() })
        }
      })

    channelRef.current = channel

    return () => {
      channelRef.current = null
      void supabase.removeChannel(channel)
    }
  }, [eventId])

  /** Send an emoji to every screen in the room. No database round trip. */
  const sendPulse = useCallback((emoji: string) => {
    channelRef.current?.send({ type: 'broadcast', event: 'pulse', payload: { emoji } })
  }, [])

  const dropPulse = useCallback((id: number) => {
    setPulses((current) => current.filter((p) => p.id !== id))
  }, [])

  return useMemo(
    () => ({ viewers, peakViewers, connected, pulses, sendPulse, dropPulse }),
    [viewers, peakViewers, connected, pulses, sendPulse, dropPulse],
  )
}
