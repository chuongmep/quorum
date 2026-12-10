// ---------------------------------------------------------------------------
// One identity per browser, created on arrival.
//
// Nobody signs up for Quorum. The first time a browser loads any page we mint
// an anonymous Supabase session - that is the subject every RLS policy checks
// - and resolve the device against the `identify` edge function, which is the
// only layer that sees the real IP. From then on the same browser is the same
// person: it can vote once, and it owns the rooms it creates.
// ---------------------------------------------------------------------------
import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { ensureSession, supabase } from '../lib/supabase'
import { identify } from '../lib/identity'
import type { Identity } from '../lib/types'

export type IdentityState = {
  session: Session | null
  identity: Identity | null
  ready: boolean
  error: string | null
}

/** A stable, human-sized label for a user id: "7F3A2C". */
export function shortId(userId: string | undefined): string {
  if (!userId) return '------'
  return userId.replace(/-/g, '').slice(0, 6).toUpperCase()
}

let bootstrap: Promise<Session | null> | null = null

/** Runs once per page load, however many components ask for it. */
function bootstrapOnce(): Promise<Session | null> {
  if (!bootstrap) {
    bootstrap = (async () => {
      const session = await ensureSession()
      // Device resolution is best effort: a blocked edge function should not
      // stop someone reading the page, it only costs us the IP record.
      void identify().catch(() => undefined)
      return session
    })()
    bootstrap.catch(() => { bootstrap = null })
  }
  return bootstrap
}

export function useIdentity(): IdentityState {
  const [session, setSession] = useState<Session | null>(null)
  const [identity, setIdentity] = useState<Identity | null>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true

    void bootstrapOnce()
      .then((next) => {
        if (!live) return
        setSession(next)
        setReady(true)
        return identify().then((id) => { if (live) setIdentity(id) })
      })
      .catch((err: unknown) => {
        if (!live) return
        setError(err instanceof Error ? err.message : 'Could not start a session')
        setReady(true)
      })

    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      if (live) setSession(next)
    })

    return () => { live = false; sub.subscription.unsubscribe() }
  }, [])

  return { session, identity, ready, error }
}
