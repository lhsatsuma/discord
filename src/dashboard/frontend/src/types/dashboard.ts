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
export type User = { id: string; username: string; avatar: string | null; is_superadmin: boolean }
export type Server = { id: string; name: string; icon: string | null }
export type Channel = { id: string; name: string }
export type ServerRole = { id: string; name: string }
export const localeOptions = [
  { value: 'en-US', label: 'English (United States)' },
  { value: 'pt-BR', label: 'Português (Brasil)' },
] as const
export type LocaleCode = typeof localeOptions[number]['value']
export const isLocaleCode = (value: string): value is LocaleCode =>
  localeOptions.some(locale => locale.value === value)

export type SettingGroup = 'autoban' | 'memes' | 'channels' | 'voice' | 'welcome' | 'locale' | 'trivia' | 'twitch' | 'court' | 'music'
export type Page = 'landing' | 'login' | 'home' | 'server' | SettingGroup | 'trivia-content' | 'game-categories' | 'trivia-questions' | 'hangman-content' | 'superadmin' | 'superadmin-trivia' | 'privacy-policy' | 'terms-of-service' | 'user-guide' | 'command-guide' | 'administrator-guide' | 'callback'
export type TriviaCategory = { id: string; short_description: string; description: string; locale: LocaleCode; approved: boolean }

export type Config = {
  locale: LocaleCode
  reddit_odd_memes: number
  subreddits_memes: string[]
  autoban_del_period: number
  autoban_punishment: 'ban' | 'mute'
  autoban_mute_days: number
  send_voice_update: boolean
  welcome_message_active: boolean
  welcome_channel_id: string | null
  welcome_message: string
  admin_channels: string[]
  forbidden_channels: string[]
  birthday_channels: string[]
  trivia_categories: string[]
  twitch_broadcasters: string[]
  twitch_channel_id: string | null
  twitch_notification_message: string
  twitch_mention_role_id: string | null
  court_channel_id: string | null
  court_vote_hours: number
  music_enabled: boolean
  music_sources: ('youtube' | 'soundcloud')[]
}

export type ServerSettingsPageProps = {
  server: Server | null
  config: Config
  loading: boolean
  saving: boolean
  error: string
  saveError: string
  notice: string
  onBack: () => void
  onDismissError: () => void
  onConfigChange: <K extends keyof Config>(key: K, value: Config[K]) => void
  onSave: () => void
}

export const blankConfig: Config = {
  locale: 'en-US',
  reddit_odd_memes: 5,
  subreddits_memes: [],
  autoban_del_period: 60,
  autoban_punishment: 'ban',
  autoban_mute_days: 7,
  send_voice_update: false,
  welcome_message_active: false,
  welcome_channel_id: null,
  welcome_message: '',
  admin_channels: [],
  forbidden_channels: [],
  birthday_channels: [],
  trivia_categories: [],
  twitch_broadcasters: [],
  twitch_channel_id: null,
  twitch_notification_message: '',
  twitch_mention_role_id: null,
  court_channel_id: null,
  court_vote_hours: 24,
  music_enabled: true,
  music_sources: ['youtube', 'soundcloud'],
}
