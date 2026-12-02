/*
 * Copyright (c) 2025 Luis Satsuma
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
const API = ''
const inFlightGets = new Map<string, Promise<unknown>>()
export const SESSION_EXPIRED_EVENT = 'guilddesk:session-expired'

export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export async function api<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const method = (init?.method || 'GET').toUpperCase()
  const requestKey = `${method}:${path}:${token}`
  if (method === 'GET') {
    const pending = inFlightGets.get(requestKey)
    if (pending) return pending as Promise<T>
  }

  const request = fetch(`${API}/api${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...init?.headers,
    },
  }).then(async response => {
    if (!response.ok) {
      if (response.status === 401) {
        window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
      }
      const payload = await response.json().catch(() => ({})) as { message?: string; errors?: Record<string, string[]> }
      const detail = payload.errors ? Object.values(payload.errors).flat()[0] : payload.message
      throw new ApiError(detail || `Request failed (${response.status})`, response.status)
    }
    return response.json() as Promise<T>
  })

  if (method !== 'GET') return request

  const trackedRequest = request.finally(() => {
    if (inFlightGets.get(requestKey) === trackedRequest) inFlightGets.delete(requestKey)
  })
  inFlightGets.set(requestKey, trackedRequest)
  return trackedRequest
}
