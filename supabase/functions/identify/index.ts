// ============================================================================
// identify - resolves the caller into a (unique IP, device) pair.
//
// This is the only layer that can see the real client IP, which is why
// identity resolution lives here instead of in the browser:
//   1. read the client IP from the edge headers
//   2. hash it with a server-only salt (the raw IP is never stored)
//   3. upsert the unique IP record + the device record via resolve_voter()
//   4. hand the browser back a cookie token it keeps for next time
// ============================================================================
import { createClient } from 'jsr:@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, ...extra, 'Content-Type': 'application/json' },
  })

/** First hop in x-forwarded-for is the client; fall back to platform headers. */
function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return (
    req.headers.get('cf-connecting-ip') ??
    req.headers.get('x-real-ip') ??
    '0.0.0.0'
  )
}

/** Coarse, human-readable form for the host dashboard. Never the full address. */
function maskIp(ip: string): string {
  if (ip.includes(':')) {
    const head = ip.split(':').slice(0, 3).join(':')
    return `${head}::/48`
  }
  const parts = ip.split('.')
  return parts.length === 4 ? `${parts[0]}.${parts[1]}.${parts[2]}.x` : 'unknown'
}

async function hashIp(ip: string, salt: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${salt}:${ip}`)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405)

  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceKey) return json({ error: 'function is not configured' }, 500)

  // IP_HASH_SALT keeps the hashes unguessable. Set it with:
  //   supabase secrets set IP_HASH_SALT="$(openssl rand -hex 32)"
  const salt = Deno.env.get('IP_HASH_SALT') ?? 'quorum-dev-salt'

  let cookieToken: string | null = null
  try {
    const body = await req.json()
    if (typeof body?.cookie_token === 'string' && UUID_RE.test(body.cookie_token)) {
      cookieToken = body.cookie_token
    }
  } catch {
    // no body is fine - a first-time visitor has no token yet
  }

  const ip = clientIp(req)
  const ipHash = await hashIp(ip, salt)

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } })
  const { data, error } = await admin
    .rpc('resolve_voter', {
      p_ip_hash: ipHash,
      p_ip_label: maskIp(ip),
      p_cookie_token: cookieToken,
    })
    .single()

  if (error) return json({ error: error.message }, 500)

  const identity = data as {
    cookie_token: string
    voter_id: string
    visit_count: number
    ip_label: string
  }

  // The browser writes the cookie itself. A Set-Cookie here would need a
  // credentialed request, which cannot be combined with a wildcard CORS origin
  // - and the function always sits on a different origin to the app.
  return json(identity)
})
