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
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import './App.css'
import { DashboardTemplate } from './components/DashboardTemplate'
import { ErrorAlert } from './components/ErrorAlert'
import { ApiError, api, SESSION_EXPIRED_EVENT } from './lib/api'
import { CallbackPage } from './pages/CallbackPage'
import { HomePage } from './pages/HomePage'
import { HangmanWordsPage } from './pages/HangmanWordsPage'
import { LoginPage } from './pages/LoginPage'
import { LandingPage } from './pages/LandingPage'
import { MarkdownPage } from './pages/MarkdownPage'
import { UserGuidePage } from './pages/UserGuidePage'
import { ServerOverviewPage } from './pages/ServerOverviewPage'
import { SuperadminLogsPage } from './pages/SuperadminLogsPage'
import { SuperadminStatusPage } from './pages/SuperadminStatusPage'
import { SuperadminTriviaPage } from './pages/SuperadminTriviaPage'
import { GameCategoriesPage } from './pages/GameCategoriesPage'
import { TriviaQuestionsPage } from './pages/TriviaQuestionsPage'
import { LocaleSettingsPage } from './pages/settings/LocaleSettingsPage'
import { AutoModerationPage } from './pages/settings/AutoModerationPage'
import { ChannelRulesPage } from './pages/settings/ChannelRulesPage'
import { MemeSettingsPage } from './pages/settings/MemeSettingsPage'
import { VoiceUpdatesPage } from './pages/settings/VoiceUpdatesPage'
import { WelcomeMessagePage } from './pages/settings/WelcomeMessagePage'
import { TriviaSettingsPage } from './pages/settings/TriviaSettingsPage'
import { TwitchSettingsPage } from './pages/settings/TwitchSettingsPage'
import { CommunityCourtSettingsPage } from './pages/settings/CommunityCourtSettingsPage'
import { blankConfig, type Channel, type Config, type Server, type ServerRole, type SettingGroup, type TriviaCategory, type User } from './types/dashboard'
import { resolveRoute, routePaths, useDashboardRouter } from './router'

const TOKEN_KEY = 'guilddesk.jwt'
const PROFILE_KEY = 'guilddesk.user'

const settingsFieldsByPage: Partial<Record<SettingGroup, (keyof Config)[]>> = {
  autoban: ['autoban_del_period', 'autoban_punishment', 'autoban_mute_days'],
  memes: ['reddit_odd_memes', 'subreddits_memes'],
  channels: ['admin_channels', 'forbidden_channels', 'birthday_channels'],
  voice: ['send_voice_update'],
  welcome: ['welcome_message_active', 'welcome_channel_id', 'welcome_message'],
  locale: ['locale', 'trivia_categories'],
  trivia: ['trivia_categories', 'trivia_questions_per_day'],
  twitch: ['twitch_broadcasters', 'twitch_channel_id', 'twitch_notification_message', 'twitch_mention_role_id'],
  court: ['court_channel_id', 'court_vote_hours'],
}

function readAuthValue(key: string): string | null {
  return localStorage.getItem(key)
}

function storeAuthValue(key: string, value: string): void {
  localStorage.setItem(key, value)
}

function removeAuthValue(key: string): void {
  localStorage.removeItem(key)
}

function readStoredUser(): User | null {
  const serialized = readAuthValue(PROFILE_KEY)
  if (!serialized) return null
  try {
    const user = JSON.parse(serialized) as Partial<User>
    return typeof user.id === 'string' && typeof user.username === 'string'
      ? typeof user.is_superadmin === 'boolean'
        ? { id: user.id, username: user.username, avatar: typeof user.avatar === 'string' ? user.avatar : null, is_superadmin: user.is_superadmin }
        : null
      : null
  } catch {
    removeAuthValue(PROFILE_KEY)
    return null
  }
}

function App() {
  const { pathname: path, route, navigate: routerNavigate } = useDashboardRouter()
  const [token, setToken] = useState(() => readAuthValue(TOKEN_KEY) || '')
  const [user, setUser] = useState<User | null>(() => readStoredUser())
  const [validatedToken, setValidatedToken] = useState('')
  const [sessionCheckError, setSessionCheckError] = useState('')
  const [sessionCheckAttempt, setSessionCheckAttempt] = useState(0)
  const [servers, setServers] = useState<Server[]>([])
  const [server, setServer] = useState<Server | null>(null)
  const [config, setConfig] = useState<Config>(blankConfig)
  const [subredditText, setSubredditText] = useState('')
  const [channels, setChannels] = useState<Channel[]>([])
  const [roles, setRoles] = useState<ServerRole[]>([])
  const [roleOptionsError, setRoleOptionsError] = useState('')
  const [triviaCategories, setTriviaCategories] = useState<TriviaCategory[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [notice, setNotice] = useState('')
  const sessionVerified = Boolean(token && validatedToken === token)
  const callbackProcessed = useRef(false)
  const loadedServersToken = useRef('')
  const loadedConfigServerId = useRef('')
  const { page, serverId, isServerRoute, isPublicDocument, isSuperadminRoute } = route

  const navigate = useCallback((to: string, replace = false) => {
    const destination = routerNavigate(to, { replace })
    if (!resolveRoute(destination).isServerRoute) setLoading(false)
    setError('')
    setNotice('')
  }, [routerNavigate])

  const expireSession = useCallback(() => {
    removeAuthValue(TOKEN_KEY)
    removeAuthValue(PROFILE_KEY)
    loadedServersToken.current = ''
    loadedConfigServerId.current = ''
    setToken('')
    setValidatedToken('')
    setSessionCheckError('')
    setUser(null)
    setServers([])
    if (isPublicDocument) {
      setError('')
    } else {
      navigate(routePaths.login, true)
      setError('Your session expired. Please sign in with Discord again.')
    }
  }, [navigate, isPublicDocument])

  useEffect(() => {
    window.addEventListener(SESSION_EXPIRED_EVENT, expireSession)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, expireSession)
  }, [expireSession])

  useEffect(() => {
    const syncSessionAcrossTabs = (event: StorageEvent) => {
      if (event.storageArea !== localStorage) return

      if (event.key === TOKEN_KEY) {
        loadedServersToken.current = ''
        loadedConfigServerId.current = ''
        setValidatedToken('')
        setSessionCheckError('')
        setServers([])
        setServer(null)

        if (!event.newValue) {
          setToken('')
          setUser(null)
          navigate(routePaths.login, true)
          setError('Your dashboard session ended in another tab. Sign in again to continue.')
          return
        }

        setToken(event.newValue)
        setUser(readStoredUser())
        setError('')
        return
      }

      if (event.key === PROFILE_KEY) setUser(readStoredUser())
    }

    window.addEventListener('storage', syncSessionAcrossTabs)
    return () => window.removeEventListener('storage', syncSessionAcrossTabs)
  }, [navigate])

  useLayoutEffect(() => {
    // Discord must be able to return to this public route to finish OAuth login.
    if (page === 'callback' || isPublicDocument) return

    if (isSuperadminRoute && sessionVerified && user && !user.is_superadmin) {
      queueMicrotask(() => {
        navigate(routePaths.home, true)
        setError('This area is only available to the system superadmin.')
      })
      return
    }

    if (page === 'login') {
      if (token) {
        queueMicrotask(() => navigate(routePaths.home, true))
      }
      return
    }

    if (!token) {
      removeAuthValue(TOKEN_KEY)
      removeAuthValue(PROFILE_KEY)
      queueMicrotask(() => {
        navigate(routePaths.login, true)
        setError('Sign in with Discord to access the dashboard.')
        setUser(null)
        setServers([])
        setServer(null)
      })
    }
  }, [path, page, token, user, sessionVerified, isPublicDocument, isSuperadminRoute, navigate])

  useEffect(() => {
    if (page !== 'callback' || callbackProcessed.current) return
    callbackProcessed.current = true

    const hash = new URLSearchParams(window.location.hash.slice(1))
    const query = new URLSearchParams(window.location.search)
    const authorizationCode = query.get('code') || hash.get('code')
    const authorizationState = query.get('state') || hash.get('state')
    const returnedError = query.get('error') || hash.get('error')
    const errorDescription = query.get('error_description') || hash.get('error_description')

    if (authorizationCode && authorizationState) {
      queueMicrotask(() => navigate(routePaths.authCallback, true))
      fetch('/api/auth/exchange', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: authorizationCode, state: authorizationState }),
      }).then(async response => {
        if (!response.ok) {
          const payload = await response.json().catch(() => ({})) as { message?: string }
          throw new Error(payload.message || 'Discord login could not be completed.')
        }
        return response.json() as Promise<{ token: string; user: User }>
      }).then(result => {
        storeAuthValue(TOKEN_KEY, result.token)
        storeAuthValue(PROFILE_KEY, JSON.stringify(result.user))
        setUser(result.user)
        setSessionCheckError('')
        setValidatedToken(result.token)
        navigate(routePaths.home, true)
        setToken(result.token)
      }).catch(reason => {
        console.warn('Discord login callback failed.', reason)
        navigate(routePaths.login, true)
        setError(reason instanceof Error ? reason.message : 'Discord login could not be completed. Please try again.')
      })
      return
    }

    const diagnostic = {
      error: (returnedError || 'missing_oauth_parameters').slice(0, 100),
      error_description: errorDescription?.slice(0, 500) || null,
      has_code: Boolean(authorizationCode),
      has_state: Boolean(authorizationState),
      path: window.location.pathname,
      query_keys: [...query.keys()],
      fragment_keys: [...hash.keys()],
    }
    console.error('Discord OAuth callback did not include a usable authorization code.', diagnostic)
    fetch('/api/auth/callback-failure', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(diagnostic),
    }).catch(reason => console.error('Could not send the OAuth callback diagnostic to Laravel.', reason))
    const callbackMessage = returnedError === 'access_denied'
      ? 'You cancelled Discord authorization.'
      : returnedError
        ? 'Discord could not complete the login. Please check the OAuth configuration and try again.'
        : 'The Discord callback arrived without an authorization code or state.'
    queueMicrotask(() => {
      navigate(routePaths.login, true)
      setError(callbackMessage)
    })
  }, [page, navigate])

  useEffect(() => {
    const oauthError = new URLSearchParams(window.location.search).get('error')
    if (!oauthError) return
    const messages: Record<string, string> = {
      oauth_state: 'Your login session expired. Please try again.',
      oauth_denied: 'Discord authorization was cancelled.',
      oauth_failed: 'Discord could not complete the login. Please try again.',
      oauth_unavailable: 'Discord login is not configured yet.',
    }
    queueMicrotask(() => {
      navigate(routePaths.login, true)
      setError(messages[oauthError] || 'Login failed. Please try again.')
    })
  }, [page, navigate])

  useEffect(() => {
    if (page === 'callback' || !token) return
    if (validatedToken === token) {
      return
    }
    let active = true
    api<{ user: User }>('/me', token)
      .then(profile => {
        if (active) {
          storeAuthValue(PROFILE_KEY, JSON.stringify(profile.user))
          setUser(profile.user)
          setValidatedToken(token)
        }
      })
      .catch(reason => {
        if (!active) return
        console.error('Could not load the dashboard profile.', reason)
        if (reason instanceof ApiError && reason.status === 401) {
          expireSession()
        } else {
          setSessionCheckError(reason instanceof Error ? reason.message : 'Could not connect to the dashboard.')
        }
      })
    return () => { active = false }
  }, [page, token, validatedToken, sessionCheckAttempt, expireSession])

  useEffect(() => {
    if (page !== 'home' || !sessionVerified || !token || loadedServersToken.current === token) return
    let active = true
    queueMicrotask(() => { if (active) setLoading(true) })
    api<{ servers: Server[] }>('/servers', token)
      .then(result => {
        if (active) {
          setServers(result.servers)
          loadedServersToken.current = token
        }
      })
      .catch(reason => {
        if (!active) return
        console.error('Could not load configured servers.', reason)
        if (reason instanceof ApiError && reason.status === 401) expireSession()
        else setError(reason instanceof Error ? reason.message : 'Could not load your servers.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [page, token, sessionVerified, expireSession])

  useEffect(() => {
    if (!isServerRoute || !sessionVerified || !token || !serverId) return
    if (loadedConfigServerId.current === serverId) return
    let active = true
    queueMicrotask(() => { if (active) setLoading(true) })
    api<{ server: Server; config: Config; channels: Channel[]; roles: ServerRole[]; role_options_error: string | null; trivia_categories: TriviaCategory[] }>(`/servers/${serverId}/config`, token)
      .then(result => {
        if (active) {
          setServer(result.server)
          setConfig(result.config)
          setSubredditText(result.config.subreddits_memes.join(', '))
          setChannels(result.channels)
          setRoles(result.roles)
          setRoleOptionsError(result.role_options_error || '')
          setTriviaCategories(result.trivia_categories)
          loadedConfigServerId.current = serverId
        }
      })
      .catch(reason => {
        if (active) {
          console.error('Could not load server settings.', reason)
          if (reason instanceof ApiError && reason.status === 401) expireSession()
          else setError(reason instanceof Error ? reason.message : 'Could not load server settings.')
        }
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [page, token, sessionVerified, isServerRoute, serverId, path, expireSession])

  const logout = async () => {
    try { if (token) await api('/logout', token, { method: 'POST' }) }
    catch (reason) { console.warn('Could not end dashboard session cleanly.', reason) }
    removeAuthValue(TOKEN_KEY)
    removeAuthValue(PROFILE_KEY)
    loadedServersToken.current = ''
    loadedConfigServerId.current = ''
    setToken('')
    setValidatedToken('')
    setSessionCheckError('')
    setUser(null)
    setServers([])
    navigate(routePaths.login)
  }

  const save = async () => {
    if (!token || !serverId) return
    const fields = settingsFieldsByPage[page as SettingGroup]
    if (!fields) return
    setSaving(true)
    setError('')
    setSaveError('')
    setNotice('')
    try {
      const payload = Object.fromEntries(fields.map(field => [field, config[field]])) as Partial<Config>
      if (page === 'memes') {
        payload.subreddits_memes = subredditText.split(/[\r\n,]/).map(value => value.trim().replace(/^\/?r\//i, '')).filter(Boolean)
      }
      if (page === 'channels') {
        const availableChannelIds = new Set(channels.map(channel => channel.id))
        payload.admin_channels = config.admin_channels.filter(id => availableChannelIds.has(id))
        payload.forbidden_channels = config.forbidden_channels.filter(id => availableChannelIds.has(id))
        payload.birthday_channels = config.birthday_channels.filter(id => availableChannelIds.has(id))
      }
      const saveResult = await api<{ ok: boolean; twitch_sync_error?: string | null }>(`/servers/${serverId}/config`, token, {
        method: 'PUT',
        body: JSON.stringify(payload),
      })
      setConfig(current => ({ ...current, ...payload }))
      setNotice(page === 'twitch' && saveResult.twitch_sync_error
        ? `Settings saved, but Twitch subscriptions could not be activated: ${saveResult.twitch_sync_error}`
        : page === 'twitch'
          ? 'Twitch channels saved and EventSub subscriptions synchronized.'
          : 'Your server settings have been saved.')
    } catch (reason) {
      console.warn('Could not save server settings.', reason)
      const message = reason instanceof Error ? reason.message : 'Could not save settings.'
      setSaveError(message)
    } finally {
      setSaving(false)
    }
  }

  const resetTriviaAnswers = async (): Promise<number> => {
    if (!token || !serverId) throw new Error('Your dashboard session is unavailable. Sign in again.')
    const result = await api<{ deleted_answers: number }>(`/servers/${serverId}/trivia/answers`, token, { method: 'DELETE' })
    return result.deleted_answers
  }

  const setValue = <K extends keyof Config>(key: K, value: Config[K]) => {
    setNotice('')
    setSaveError('')
    if (key === 'locale') {
      const locale = value as Config['locale']
      const categoryIds = triviaCategories.filter(category => category.locale === locale).map(category => category.id)
      setConfig(current => ({ ...current, locale, trivia_categories: categoryIds }))
      return
    }
    setConfig(current => ({ ...current, [key]: value }))
  }

  const openServer = (selectedServer: Server) => {
    setServer(selectedServer)
    navigate(routePaths.server(selectedServer.id))
  }

  const openGroup = (group: SettingGroup) => navigate(routePaths.serverSettings(serverId, group))
  const settingsProps = {
    server, config, loading, saving, error, saveError, notice,
    onBack: () => navigate(routePaths.server(serverId)), onDismissError: () => setError(''),
    onConfigChange: setValue, onSave: save,
  }

  if (page === 'callback') return <CallbackPage/>

  const isVerifyingSession = Boolean(token && page !== 'login' && !isPublicDocument && !sessionVerified)
  const visibleUser = sessionVerified ? user : null

  return <DashboardTemplate
    user={visibleUser}
    active={page}
    showHeader
    onHome={() => navigate(token ? routePaths.home : routePaths.login)}
    onUserGuide={() => navigate(routePaths.userGuide)}
    onLogout={logout}
    onTriviaLibrary={() => navigate(routePaths.triviaQuestions)}
    onGameCategories={() => navigate(routePaths.gameCategories)}
    onHangman={() => navigate(routePaths.hangmanContent)}
    onSuperadminStatus={() => navigate(routePaths.superadminStatus)}
    onSuperadminLogs={() => navigate(routePaths.superadminLogs)}
    onSuperadminTrivia={() => navigate(routePaths.superadminTriviaReview)}
  >
    {!isVerifyingSession && <>
    {page === 'login' && <LoginPage error={!token ? error : ''}/>}
    {page === 'landing' && <LandingPage/>}
    {page === 'privacy-policy' && <MarkdownPage document="privacy-policy"/>}
    {page === 'terms-of-service' && <MarkdownPage document="terms-of-service"/>}
    {page === 'user-guide' && <UserGuidePage section="overview"/>}
    {page === 'command-guide' && <UserGuidePage section="user-commands"/>}
    {page === 'administrator-guide' && <UserGuidePage section="administrator-guide"/>}
    {page === 'game-categories' && <GameCategoriesPage token={token} isSuperadmin={Boolean(user?.is_superadmin)}/>}
    {page === 'trivia-questions' && <TriviaQuestionsPage token={token} isSuperadmin={Boolean(user?.is_superadmin)}/>}
    {page === 'hangman-content' && <HangmanWordsPage token={token} isSuperadmin={Boolean(user?.is_superadmin)}/>}
    {page === 'home' && <HomePage
      user={user}
      servers={servers}
      loading={loading}
      error={error}
      onDismissError={() => setError('')}
      onOpenServer={openServer}
    />}
    {page === 'server' && (loading
      ? <div className="loading-state"><span className="spinner"/> Loading server settings…</div>
      : <ServerOverviewPage server={server} error={error} onDismissError={() => setError('')} onBack={() => navigate(routePaths.home)} onOpenGroup={openGroup}/>)}
    {page === 'autoban' && <AutoModerationPage {...settingsProps}/>}
    {page === 'memes' && <MemeSettingsPage {...settingsProps} subredditText={subredditText} onSubredditTextChange={value => { setSubredditText(value); setNotice(''); setSaveError('') }}/>}
    {page === 'channels' && <ChannelRulesPage {...settingsProps} channels={channels}/>}
    {page === 'voice' && <VoiceUpdatesPage {...settingsProps}/>}
    {page === 'welcome' && <WelcomeMessagePage {...settingsProps} channels={channels}/>}
    {page === 'locale' && <LocaleSettingsPage {...settingsProps}/>}
    {page === 'trivia' && <TriviaSettingsPage {...settingsProps} categories={triviaCategories} onResetAnswers={resetTriviaAnswers}/>}
    {page === 'twitch' && <TwitchSettingsPage {...settingsProps} channels={channels} roles={roles} roleOptionsError={roleOptionsError}/>}
    {page === 'court' && <CommunityCourtSettingsPage {...settingsProps} channels={channels}/>}
    {page === 'superadmin-status' && (user?.is_superadmin ? <SuperadminStatusPage token={token}/> : <div className="loading-state"><span className="spinner"/> Verifying superadmin access…</div>)}
    {page === 'superadmin-logs' && (user?.is_superadmin ? <SuperadminLogsPage token={token}/> : <div className="loading-state"><span className="spinner"/> Verifying superadmin access…</div>)}
    {page === 'superadmin-trivia' && (user?.is_superadmin ? <SuperadminTriviaPage token={token}/> : <div className="loading-state"><span className="spinner"/> Verifying superadmin access…</div>)}
    </>}
    {isVerifyingSession && (sessionCheckError
      ? <div className="session-check-state"><ErrorAlert message={sessionCheckError} className="page-alert"/><button type="button" className="back-button" onClick={() => { setSessionCheckError(''); setSessionCheckAttempt(attempt => attempt + 1) }}>Retry session check</button></div>
      : <div className="loading-state"><span className="spinner"/> Verifying your session…</div>)}
  </DashboardTemplate>
}

export default App
