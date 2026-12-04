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
import { useCallback, useEffect, useState } from 'react'
import type { Page, SettingGroup } from './types/dashboard'

export const routePaths = {
  login: '/login',
  landing: '/',
  home: '/dashboard/home',
  authCallback: '/auth/callback',
  privacyPolicy: '/privacy-policy',
  termsOfService: '/terms-of-service',
  userGuide: '/user-guide',
  commandGuide: '/user-guide/commands',
  administratorGuide: '/administrator-guide',
  gameCategories: '/dashboard/games/categories',
  triviaQuestions: '/dashboard/trivia/library/questions',
  hangmanContent: '/dashboard/games/hangman',
  superadminStatus: '/dashboard/superadmin/status',
  superadminLogs: '/dashboard/superadmin/logs',
  superadminTriviaReview: '/dashboard/superadmin/trivia/review',
  server: (serverId: string) => `/dashboard/servers/${encodeURIComponent(serverId)}`,
  serverSettings: (serverId: string, group: SettingGroup) => `/dashboard/servers/${encodeURIComponent(serverId)}/${group}`,
}

const staticRoutes: Record<string, Page> = {
  [routePaths.login]: 'login',
  [routePaths.landing]: 'landing',
  [routePaths.home]: 'home',
  [routePaths.authCallback]: 'callback',
  [routePaths.privacyPolicy]: 'privacy-policy',
  [routePaths.termsOfService]: 'terms-of-service',
  [routePaths.userGuide]: 'user-guide',
  [routePaths.commandGuide]: 'command-guide',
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
  return pathname.replace(/\/+$/, '') || '/'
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
  const serverRoute = normalizedPath.match(/^\/dashboard\/servers\/(\d+)(?:\/(autoban|memes|channels|voice|welcome|locale|trivia|twitch|court))?$/)
  const page = serverRoute
    ? (serverRoute[2] as SettingGroup | undefined) || 'server'
    : staticRoutes[normalizedPath] || (normalizedPath.startsWith('/dashboard/') ? 'home' : 'login')

  return {
    pathname: normalizedPath,
    page,
    serverId: serverRoute?.[1] || '',
    isServerRoute: serverRoute !== null,
    isPublicDocument: page === 'landing' || page === 'privacy-policy' || page === 'terms-of-service' || page === 'user-guide' || page === 'command-guide' || page === 'administrator-guide',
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
