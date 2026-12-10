import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'

export class UnsafeTargetError extends Error {
  override readonly name = 'UnsafeTargetError'
}

const ALLOWED_PORTS = new Set([80, 443])
const BLOCKED_HOST_SUFFIXES = ['.localhost', '.local', '.internal', '.localdomain', '.home.arpa', '.lan']

function unsafe(message: string): never {
  throw new UnsafeTargetError(message)
}

export function normalizeHostname(url: URL): string {
  return url.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '')
}

export function parsePublicUrl(raw: string): URL {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return unsafe('Enter a valid absolute URL, for example https://example.com/.')
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    unsafe('Only http and https URLs can be analysed.')
  }
  if (url.username || url.password) {
    unsafe('URLs with embedded credentials are not allowed.')
  }

  const port = Number(url.port || (url.protocol === 'https:' ? '443' : '80'))
  if (!ALLOWED_PORTS.has(port)) {
    unsafe('Only the standard web ports 80 and 443 are allowed.')
  }

  const host = normalizeHostname(url)
  const isSingleLabel = !host.includes('.') && !isIP(host)
  if (host === 'localhost' || isSingleLabel || BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
    unsafe('Local and internal host names are blocked.')
  }
  if (isIP(host) && isPrivateIp(host)) {
    unsafe('Private, loopback and link-local addresses are blocked.')
  }

  return url
}

export async function resolvePublicAddress(hostname: string): Promise<{ address: string; family: 4 | 6 }> {
  const family = isIP(hostname)
  if (family) {
    if (isPrivateIp(hostname)) {
      unsafe('Private, loopback and link-local addresses are blocked.')
    }
    return { address: hostname, family: family as 4 | 6 }
  }

  const records = await lookup(hostname, { all: true, verbatim: true })
  if (records.length === 0) {
    throw new Error('DNS lookup returned no addresses.')
  }
  if (records.some((record) => isPrivateIp(record.address))) {
    unsafe('The host resolves to a private, loopback or link-local address.')
  }

  const [first] = records
  return { address: first.address, family: first.family as 4 | 6 }
}

export function isPrivateIp(ip: string): boolean {
  const value = ip.toLowerCase()

  const mappedDotted = value.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
  if (mappedDotted) {
    return isPrivateIpv4(mappedDotted[1])
  }

  const mappedHex = value.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/)
  if (mappedHex) {
    const high = parseInt(mappedHex[1], 16)
    const low = parseInt(mappedHex[2], 16)
    return isPrivateIpv4(`${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`)
  }

  if (isIP(value) === 4) {
    return isPrivateIpv4(value)
  }

  return isPrivateIpv6(value)
}

function isPrivateIpv4(ip: string): boolean {
  const [a, b] = ip.split('.').map(Number)
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 0 || b === 168)) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  )
}

function isPrivateIpv6(ip: string): boolean {
  return (
    ip === '::' ||
    ip === '::1' ||
    /^f[cd]/.test(ip) ||
    /^fe[89ab]/.test(ip) ||
    ip.startsWith('ff') ||
    ip.startsWith('2001:db8') ||
    ip.startsWith('64:ff9b:')
  )
}
