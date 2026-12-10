// ---------------------------------------------------------------------------
// Thin OpenAI JSON helper.
//
// Every AI path in Quorum degrades instead of breaking: if OPENAI_API_KEY is
// absent or the call fails, the caller falls back to a local heuristic and the
// result is labelled `heuristic` so the UI can be honest about where the score
// came from. A demo that dies without a key is not a demo.
// ---------------------------------------------------------------------------

export const MODEL = Deno.env.get('OPENAI_MODEL') ?? 'gpt-4o-mini'

export function hasOpenAI(): boolean {
  return Boolean(Deno.env.get('OPENAI_API_KEY'))
}

export async function chatJson<T>(
  system: string,
  user: string,
  schema: Record<string, unknown>,
  schemaName: string,
): Promise<T | null> {
  const key = Deno.env.get('OPENAI_API_KEY')
  if (!key) return null

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 12_000)

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.2,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: { name: schemaName, strict: true, schema },
        },
      }),
    })

    if (!res.ok) {
      console.error('openai error', res.status, await res.text())
      return null
    }

    const payload = await res.json()
    const content = payload?.choices?.[0]?.message?.content
    return content ? (JSON.parse(content) as T) : null
  } catch (err) {
    console.error('openai call failed', err)
    return null
  } finally {
    clearTimeout(timeout)
  }
}
