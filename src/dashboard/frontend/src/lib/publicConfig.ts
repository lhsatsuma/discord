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
import type { LocaleCode } from '../types/dashboard'

export type GameContentLocaleTotals = {
  game_categories: number
  trivia_questions: number
  hangman_words: number
}
export type GameContentStats = Record<LocaleCode, GameContentLocaleTotals>

export type DashboardPublicLinks = {
  bot_invite: string | null
  support_invite: string | null
  bot_status: 'online' | 'offline' | 'unknown'
  bot_version: string | null
  total_servers: number | null
  game_content: GameContentStats | null
}

let pendingRequest: Promise<DashboardPublicLinks> | null = null

export function getDashboardPublicLinks(): Promise<DashboardPublicLinks> {
  if (pendingRequest) return pendingRequest

  const request: Promise<DashboardPublicLinks> = fetch('/api/public-config', { headers: { Accept: 'application/json' } })
    .then(async response => {
      if (!response.ok) throw new Error(`Public dashboard configuration request failed (${response.status}).`)
      return response.json() as Promise<{ links?: Partial<DashboardPublicLinks>; stats?: { bot_status?: string; bot_version?: string | null; total_servers?: number | null; game_content?: Partial<Record<LocaleCode, Partial<GameContentLocaleTotals>>> | null } }>
    })
    .then(payload => {
      const bot_status: DashboardPublicLinks['bot_status'] = payload.stats?.bot_status === 'online' || payload.stats?.bot_status === 'offline'
        ? payload.stats.bot_status
        : 'unknown'
      const totals = payload.stats?.game_content
      const game_content: GameContentStats | null = totals ? {
        'en-US': {
          game_categories: countOrZero(totals['en-US']?.game_categories),
          trivia_questions: countOrZero(totals['en-US']?.trivia_questions),
          hangman_words: countOrZero(totals['en-US']?.hangman_words),
        },
        'pt-BR': {
          game_categories: countOrZero(totals['pt-BR']?.game_categories),
          trivia_questions: countOrZero(totals['pt-BR']?.trivia_questions),
          hangman_words: countOrZero(totals['pt-BR']?.hangman_words),
        },
      } : null
      return {
        bot_invite: safeHttpsUrl(payload.links?.bot_invite),
        support_invite: safeHttpsUrl(payload.links?.support_invite),
        bot_status,
        bot_version: typeof payload.stats?.bot_version === 'string' ? payload.stats.bot_version : null,
        total_servers: typeof payload.stats?.total_servers === 'number' ? payload.stats.total_servers : null,
        game_content,
      }
    })
    .catch(reason => {
      pendingRequest = null
      throw reason
    })

  pendingRequest = request
  return request
}

function countOrZero(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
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
