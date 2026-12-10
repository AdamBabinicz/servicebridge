import { normalizeAiSettings, type AiSettings } from '@/lib/ai-settings'

export type ChatMessage = { role: 'system' | 'user'; content: string }

export type ToolSpec = {
  type: 'function'
  function: {
    name: string
    description: string
    parameters: Record<string, unknown>
  }
}

export class LlmError extends Error {
  override name = 'LlmError'
}

const LLM_TIMEOUT_MS = 60_000

type ChatCompletionResponse = {
  choices?: Array<{
    message?: {
      tool_calls?: Array<{ function?: { name?: string; arguments?: string } }>
    }
  }>
}

/**
 * Calls an OpenAI-compatible chat endpoint from the browser and returns the arguments of the
 * single forced tool call. Errors never echo the API key.
 */
export async function callForcedTool({
  settings,
  messages,
  tool,
  signal,
}: {
  settings: AiSettings
  messages: ChatMessage[]
  tool: ToolSpec
  signal?: AbortSignal
}): Promise<unknown> {
  const normalized = normalizeAiSettings(settings)
  const endpoint = `${normalized.baseUrl}/chat/completions`
  const combined = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(LLM_TIMEOUT_MS)])
    : AbortSignal.timeout(LLM_TIMEOUT_MS)

  let response: Response
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${normalized.apiKey}`,
      },
      body: JSON.stringify({
        model: normalized.model,
        temperature: 0,
        messages,
        tools: [tool],
        tool_choice: { type: 'function', function: { name: tool.function.name } },
      }),
      signal: combined,
    })
  } catch {
    throw new LlmError('The model router could not be reached from this browser (network or CORS).')
  }

  if (!response.ok) {
    const raw = (await response.text().catch(() => '')).trim()
    let detail = raw.slice(0, 180)
    try {
      const parsed = JSON.parse(raw) as unknown
      const item = Array.isArray(parsed) ? parsed[0] : parsed
      if (item && typeof item === 'object' && item !== null && 'error' in item) {
        const errObj = (item as { error?: { message?: string } }).error
        if (typeof errObj?.message === 'string') detail = errObj.message.trim().slice(0, 180)
      }
    } catch {}
    throw new LlmError('The model router returned HTTP ' + response.status + (detail ? ': ' + detail : '.'))
  }

  const data = (await response.json()) as ChatCompletionResponse
  const call = data.choices?.[0]?.message?.tool_calls?.find((item) => item.function?.name === tool.function.name)
  if (!call?.function?.arguments) {
    throw new LlmError(`The model did not call ${tool.function.name}.`)
  }

  try {
    return JSON.parse(call.function.arguments) as unknown
  } catch {
    throw new LlmError(`The arguments for ${tool.function.name} were not valid JSON.`)
  }
}
