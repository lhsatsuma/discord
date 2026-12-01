import { useCallback, useEffect, useState } from 'react'
import type { Page, SettingGroup } from './types/dashboard'

export const routePaths = {
  login: '/login',
  home: '/home',
  authCallback: '/auth/callback',
  privacyPolicy: '/privacy-policy',
  termsOfService: '/terms-of-service',
  userGuide: '/user-guide',
  administratorGuide: '/administrator-guide',
  gameCategories: '/games/categories',
  triviaQuestions: '/trivia/library/questions',
  hangmanContent: '/games/hangman',
  superadminStatus: '/superadmin/status',
  superadminLogs: '/superadmin/logs',
  superadminTriviaReview: '/superadmin/trivia/review',
  server: (serverId: string) => `/servers/${encodeURIComponent(serverId)}`,
  serverSettings: (serverId: string, group: SettingGroup) => `/servers/${encodeURIComponent(serverId)}/${group}`,
}

const staticRoutes: Record<string, Page> = {
  [routePaths.login]: 'login',
  [routePaths.home]: 'home',
  [routePaths.authCallback]: 'callback',
  [routePaths.privacyPolicy]: 'privacy-policy',
  [routePaths.termsOfService]: 'terms-of-service',
  [routePaths.userGuide]: 'user-guide',
  [routePaths.administratorGuide]: 'administrator-guide',
  [routePaths.gameCategories]: 'game-categories',
  [routePaths.triviaQuestions]: 'trivia-questions',
  [routePaths.hangmanContent]: 'hangman-content',
  [routePaths.superadminStatus]: 'superadmin-status',
  [routePaths.superadminLogs]: 'superadmin-logs',
  [routePaths.superadminTriviaReview]: 'superadmin-trivia',
}

export type DashboardRoute = {
  pathname: string
  page: Page
  serverId: string
  isServerRoute: boolean
  isPublicDocument: boolean
  isSuperadminRoute: boolean
}

export type NavigateOptions = { replace?: boolean }

export function normalizePathname(pathname: string): string {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (path === '/user-commands') return routePaths.userGuide
  if (path === '/trivia/library/categories') return routePaths.gameCategories
  const legacyTriviaContent = path.match(/^\/servers\/(\d+)\/trivia\/content$/)
  if (legacyTriviaContent) return routePaths.triviaQuestions
  if (path === '/trivia/library') return routePaths.triviaQuestions

  const legacyServerSettings = path.match(/^\/servers\/config\/(\d+)$/)
  if (legacyServerSettings) return routePaths.server(legacyServerSettings[1])

  return path === '/' ? routePaths.login : path
}

export function normalizeCurrentPathname(): string {
  const currentPath = window.location.pathname
  const normalizedPath = normalizePathname(currentPath)
  if (currentPath !== normalizedPath) {
    window.history.replaceState({}, '', `${normalizedPath}${window.location.search}${window.location.hash}`)
  }
  return normalizedPath
}

export function resolveRoute(pathname: string): DashboardRoute {
  const normalizedPath = normalizePathname(pathname)
  const serverRoute = normalizedPath.match(/^\/servers\/(\d+)(?:\/(autoban|memes|channels|voice|welcome|locale|trivia|twitch))?$/)
  const page = serverRoute
    ? (serverRoute[2] as SettingGroup | undefined) || 'server'
    : staticRoutes[normalizedPath] || 'login'

  return {
    pathname: normalizedPath,
    page,
    serverId: serverRoute?.[1] || '',
    isServerRoute: serverRoute !== null,
    isPublicDocument: page === 'privacy-policy' || page === 'terms-of-service' || page === 'user-guide' || page === 'administrator-guide',
    isSuperadminRoute: page === 'superadmin-status' || page === 'superadmin-logs' || page === 'superadmin-trivia',
  }
}

export function useDashboardRouter() {
  const [pathname, setPathname] = useState(() => normalizeCurrentPathname())

  useEffect(() => {
    const syncFromHistory = () => setPathname(normalizeCurrentPathname())
    window.addEventListener('popstate', syncFromHistory)
    return () => window.removeEventListener('popstate', syncFromHistory)
  }, [])

  const navigate = useCallback((to: string, options: NavigateOptions = {}) => {
    const destination = normalizePathname(to)
    if (options.replace) window.history.replaceState({}, '', destination)
    else window.history.pushState({}, '', destination)
    setPathname(destination)
    return destination
  }, [])

  return { pathname, route: resolveRoute(pathname), navigate }
}
