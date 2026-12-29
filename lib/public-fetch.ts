import http from 'node:http'
import https from 'node:https'
import { normalizeHostname, parsePublicUrl, resolvePublicAddress } from '@/lib/ssrf'

export const USER_AGENT = 'ServiceBridgeBot/0.3 (Open Agentic Web MVP Profile; read-only public fetch)'

const MAX_REDIRECTS = 3

export class FetchFailedError extends Error {
  readonly code: 'timeout' | 'network' | 'too_large' | 'redirect_loop'
  constructor(
    message: string,
    code: 'timeout' | 'network' | 'too_large' | 'redirect_loop',
  ) {
    super(message)
    this.code = code
    this.name = 'FetchFailedError'
  }
}

export type PublicResponse = {
  status: number
  headers: http.IncomingHttpHeaders
  body: Buffer
  finalUrl: URL
}

type FetchOptions = {
  timeoutMs: number
  maxBytes: number
  accept: string
  onRedirect?: (nextUrl: URL, fromUrl: URL) => Promise<void>
}

/**
 * Fetches a public URL while pinning the connection to the address that passed the
 * SSRF check, so a DNS rebinding answer cannot redirect the socket to an internal host.
 * Redirects are followed manually so every hop is re-validated.
 */
export async function fetchPublic(start: URL, options: FetchOptions): Promise<PublicResponse> {
  let current = start

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const target = parsePublicUrl(current.toString())
    const resolved = await resolvePublicAddress(normalizeHostname(target))
    const response = await requestPinned(target, resolved, options)

    const location = response.headers.location
    if (response.status >= 300 && response.status < 400 && typeof location === 'string') {
      const nextUrl = new URL(location, target)
      const validatedNext = parsePublicUrl(nextUrl.toString())
      if (options.onRedirect) {
        await options.onRedirect(validatedNext, target)
      }
      current = validatedNext
      continue
    }

    return { ...response, finalUrl: target }
  }

  throw new FetchFailedError('Too many redirects.', 'redirect_loop')
}

function requestPinned(
  url: URL,
  resolved: { address: string; family: 4 | 6 },
  options: FetchOptions,
): Promise<Omit<PublicResponse, 'finalUrl'>> {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === 'https:' ? https : http

    const request = transport.request(
      {
        hostname: normalizeHostname(url),
        port: url.port || undefined,
        path: `${url.pathname}${url.search}`,
        method: 'GET',
        headers: {
          'user-agent': USER_AGENT,
          accept: options.accept,
          'accept-encoding': 'identity',
        },
        timeout: options.timeoutMs,
        lookup: (_hostname, lookupOptions, callback) => {
          if (lookupOptions.all) {
            callback(null, [{ address: resolved.address, family: resolved.family }])
            return
          }
          callback(null, resolved.address, resolved.family)
        },
      },
      (response) => {
        const chunks: Buffer[] = []
        let received = 0

        response.on('data', (chunk: Buffer) => {
          received += chunk.length
          if (received > options.maxBytes) {
            request.destroy(new FetchFailedError('Response exceeds the size limit.', 'too_large'))
            return
          }
          chunks.push(chunk)
        })
        response.on('end', () => {
          resolve({
            status: response.statusCode ?? 0,
            headers: response.headers,
            body: Buffer.concat(chunks),
          })
        })
        response.on('error', (error) => reject(new FetchFailedError(error.message, 'network')))
      },
    )

    request.on('timeout', () => {
      request.destroy(new FetchFailedError('The site did not respond in time.', 'timeout'))
    })
    request.on('error', (error) => {
      if (error instanceof FetchFailedError) {
        reject(error)
        return
      }
      reject(new FetchFailedError(error.message, 'network'))
    })
    request.end()
  })
}

/** Decodes a body using the declared charset, falling back to the HTML meta charset, then UTF-8. */
export function decodeBody(body: Buffer, contentType: string | undefined): string {
  const headerCharset = contentType?.match(/charset=([^;\s]+)/i)?.[1]
  const metaCharset = body.subarray(0, 4096).toString('latin1').match(/charset=["']?([\w-]+)/i)?.[1]
  const label = (headerCharset ?? metaCharset ?? 'utf-8').replace(/["']/g, '')

  try {
    return new TextDecoder(label).decode(body)
  } catch {
    return new TextDecoder('utf-8').decode(body)
  }
}
