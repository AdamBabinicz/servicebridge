import { AppError, message } from '@/src/i18n/message'

async function fetchOk(url: string): Promise<Response> {
  const response = await fetch(url)
  if (!response.ok) {
    throw new AppError(message('errors.fileLoad', { path: url, status: response.status }))
  }
  return response
}

export async function fetchText(url: string): Promise<string> {
  const response = await fetchOk(url)
  return response.text()
}

export async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetchOk(url)
  return (await response.json()) as T
}
