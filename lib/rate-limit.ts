const WINDOW_MS = 60_000
const MAX_REQUESTS_PER_WINDOW = 20
const MAX_TRACKED_KEYS = 5000

const hitsByKey = new Map<string, number[]>()

/**
 * In-memory fixed-window limiter. It protects a single server instance from runaway
 * fetch loops; serverless deployments with many instances need a shared store instead.
 */
export function consumeRateLimit(
  key: string,
  now = Date.now(),
  maxRequests = MAX_REQUESTS_PER_WINDOW,
): { allowed: boolean; retryAfterSeconds: number } {
  const recent = (hitsByKey.get(key) ?? []).filter((timestamp) => now - timestamp < WINDOW_MS)

  if (recent.length >= maxRequests) {
    hitsByKey.set(key, recent)
    const retryAfterMs = recent[0] + WINDOW_MS - now
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)) }
  }

  recent.push(now)
  hitsByKey.set(key, recent)

  if (hitsByKey.size > MAX_TRACKED_KEYS) {
    for (const [storedKey, timestamps] of hitsByKey) {
      if (now - (timestamps[timestamps.length - 1] ?? 0) >= WINDOW_MS) hitsByKey.delete(storedKey)
    }
  }

  return { allowed: true, retryAfterSeconds: 0 }
}
