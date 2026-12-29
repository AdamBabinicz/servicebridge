import { fetchPublic, USER_AGENT } from '@/lib/public-fetch'
import { UnsafeTargetError } from '@/lib/ssrf'
import type { RobotsDecision } from '@/lib/types'
import { message } from '@/src/i18n/message'

const PRODUCT_TOKEN = USER_AGENT.split('/')[0].toLowerCase()

type RobotsRule = { allow: boolean; pattern: string }
type RobotsGroup = { agents: string[]; rules: RobotsRule[] }

export async function checkRobots(pageUrl: URL): Promise<RobotsDecision> {
  const robotsUrl = new URL('/robots.txt', pageUrl.origin)

  try {
    const response = await fetchPublic(robotsUrl, {
      timeoutMs: 6000,
      maxBytes: 512 * 1024,
      accept: 'text/plain,*/*;q=0.5',
    })

    if (response.status >= 400 && response.status < 500) {
      return { checked: true, allowed: true, note: message('robots.absent', { status: response.status }) }
    }
    if (response.status >= 500) {
      return { checked: true, allowed: false, note: message('robots.serverError', { status: response.status }) }
    }

    const path = `${pageUrl.pathname}${pageUrl.search}`
    const allowed = isPathAllowed(response.body.toString('utf8'), path)
    return {
      checked: true,
      allowed,
      note: message(allowed ? 'robots.allowed' : 'robots.disallowed'),
    }
  } catch (error) {
    if (error instanceof UnsafeTargetError) {
      throw error
    }
    return { checked: true, allowed: false, note: message('robots.unreachable') }
  }
}

export function isPathAllowed(robotsText: string, path: string): boolean {
  const groups = parseRobots(robotsText)
  const specific = groups.filter((group) =>
    group.agents.some((agent) => agent.length > 0 && agent !== '*' && PRODUCT_TOKEN.includes(agent)),
  )
  const applicable = specific.length > 0 ? specific : groups.filter((group) => group.agents.includes('*'))

  let best: RobotsRule | null = null
  for (const group of applicable) {
    for (const rule of group.rules) {
      if (!matchesRule(rule.pattern, path)) continue
      if (!best || rule.pattern.length > best.pattern.length || (rule.pattern.length === best.pattern.length && rule.allow)) {
        best = rule
      }
    }
  }

  return best ? best.allow : true
}

function parseRobots(text: string): RobotsGroup[] {
  const groups: RobotsGroup[] = []
  let current: RobotsGroup | null = null
  let lastWasRule = false

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*/, '').trim()
    const separator = line.indexOf(':')
    if (separator === -1) continue

    const key = line.slice(0, separator).trim().toLowerCase()
    const value = line.slice(separator + 1).trim()

    if (key === 'user-agent') {
      if (!current || lastWasRule) {
        current = { agents: [], rules: [] }
        groups.push(current)
      }
      current.agents.push(value.toLowerCase())
      lastWasRule = false
    } else if ((key === 'allow' || key === 'disallow') && current) {
      if (value !== '') {
        current.rules.push({ allow: key === 'allow', pattern: value })
      }
      lastWasRule = true
    }
  }

  return groups
}

function matchesRule(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith('$')
  const body = anchored ? pattern.slice(0, -1) : pattern
  const source = body
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*')
  return new RegExp(`^${source}${anchored ? '$' : ''}`).test(path)
}
