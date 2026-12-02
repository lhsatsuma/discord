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
export type DashboardPublicLinks = {
  bot_invite: string | null
  support_invite: string | null
  bot_status: 'online' | 'offline' | 'unknown'
  total_servers: number | null
}

let pendingRequest: Promise<DashboardPublicLinks> | null = null

export function getDashboardPublicLinks(): Promise<DashboardPublicLinks> {
  if (pendingRequest) return pendingRequest

  const request: Promise<DashboardPublicLinks> = fetch('/api/public-config', { headers: { Accept: 'application/json' } })
    .then(async response => {
      if (!response.ok) throw new Error(`Public dashboard configuration request failed (${response.status}).`)
      return response.json() as Promise<{ links?: Partial<DashboardPublicLinks>; stats?: { bot_status?: string; total_servers?: number | null } }>
    })
    .then(payload => {
      const bot_status: DashboardPublicLinks['bot_status'] = payload.stats?.bot_status === 'online' || payload.stats?.bot_status === 'offline'
        ? payload.stats.bot_status
        : 'unknown'
      return {
        bot_invite: safeHttpsUrl(payload.links?.bot_invite),
        support_invite: safeHttpsUrl(payload.links?.support_invite),
        bot_status,
        total_servers: typeof payload.stats?.total_servers === 'number' ? payload.stats.total_servers : null,
      }
    })
    .catch(reason => {
      pendingRequest = null
      throw reason
    })

  pendingRequest = request
  return request
}

function safeHttpsUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' ? url.toString() : null
  } catch {
    return null
  }
}
