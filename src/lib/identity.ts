// ---------------------------------------------------------------------------
// Device identity.
//
// The browser never decides who it is. It asks the `identify` edge function,
// which is the only layer that can see the real client IP; the function hashes
// that IP, records it as a unique row, mints a device token, and hands the
// token back. We then keep the token in a cookie so a returning phone is
// recognised as the same device - which is what stops a second vote.
// ---------------------------------------------------------------------------
import { functionsUrl, supabase } from './supabase'
import type { Identity } from './types'

const COOKIE = 'quorum_voter'
const ONE_YEAR = 60 * 60 * 24 * 365

export function readCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))
  return match ? decodeURIComponent(match[1]) : null
}

function writeCookie(name: string, value: string) {
  const secure = location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${ONE_YEAR}; SameSite=Lax${secure}`
}

let inflight: Promise<Identity> | null = null

/** Resolves this device, reusing the cookie when we already have one. */
export function identify(): Promise<Identity> {
  if (inflight) return inflight

  inflight = (async () => {
    const existing = readCookie(COOKIE)
    const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
    const { data } = await supabase.auth.getSession()

    // No `credentials: 'include'` here on purpose: a credentialed request
    // cannot accept `Access-Control-Allow-Origin: *`, and the function is on a
    // different origin to the app. We write the cookie ourselves below.
    const res = await fetch(functionsUrl('identify'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: anonKey,
        Authorization: `Bearer ${data.session?.access_token ?? anonKey}`,
      },
      body: JSON.stringify({ cookie_token: existing }),
    })

    if (!res.ok) throw new Error(`identify failed (${res.status})`)

    const identity = (await res.json()) as Identity
    writeCookie(COOKIE, identity.cookie_token)
    // Mirrored in localStorage so a cookie wiped by a privacy setting still
    // leaves us a chance of recognising the same device.
    try {
      localStorage.setItem(COOKIE, identity.cookie_token)
    } catch { /* private mode */ }

    return identity
  })()

  inflight.catch(() => { inflight = null })
  return inflight
}

export function cachedToken(): string | null {
  const cookie = readCookie(COOKIE)
  if (cookie) return cookie
  try {
    return localStorage.getItem(COOKIE)
  } catch {
    return null
  }
}
