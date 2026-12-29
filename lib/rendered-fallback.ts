const RENDERER_PREFIX = 'https://r.jina.ai/'
const RENDERED_TIMEOUT_MS = 10_000
const MAX_RENDERED_CHARS = 500_000

/**
 * Reads a JavaScript-rendered page through a text renderer. The target must already have passed the SSRF and
 * robots.txt checks. Returns null on any failure so the static extract remains the result.
 */
export async function fetchRenderedText(target: URL): Promise<string | null> {
  try {
    const response = await fetch(`${RENDERER_PREFIX}${target.toString()}`, {
      headers: {
        Accept: 'text/plain',
        ...(process.env.JINA_API_KEY ? { Authorization: `Bearer ${process.env.JINA_API_KEY}` } : {}),
      },
      signal: AbortSignal.timeout(RENDERED_TIMEOUT_MS),
      cache: 'no-store',
    })
    if (!response.ok) return null
    return (await response.text()).slice(0, MAX_RENDERED_CHARS)
  } catch {
    return null
  }
}
