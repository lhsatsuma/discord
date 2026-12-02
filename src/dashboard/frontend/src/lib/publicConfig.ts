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
