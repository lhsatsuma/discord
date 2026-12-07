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
import type { ServerSettingsPageProps } from '../../types/dashboard'
import { isLocaleCode, localeOptions } from '../../types/dashboard'
import { SaveBar } from '../../components/SaveBar'
import { ServerSettingsLayout } from '../../components/ServerSettingsLayout'

type Props = ServerSettingsPageProps

export function LocaleSettingsPage({
  server,
  config,
  loading,
  saving,
  error,
  saveError,
  notice,
  onBack,
  onDismissError,
  onConfigChange,
  onSave,
}: Props) {
  return <ServerSettingsLayout
    server={server}
    title="Bot language"
    description="Choose the language used for bot messages in this server."
    error={error}
    loading={loading}
    onBack={onBack}
    onDismissError={onDismissError}
  >
    <section className="settings-card">
      <div className="card-heading">
        <div>
          <h2>Server language</h2>
          <p>This setting only affects the bot's messages in this server.</p>
        </div>
      </div>
      <label className="field">
        <span>Language</span>
        <select
          value={config.locale}
          onChange={event => {
            if (isLocaleCode(event.target.value)) {
              onConfigChange('locale', event.target.value)
            }
          }}
        >
          {localeOptions.map(locale => <option key={locale.value} value={locale.value}>{locale.label}</option>)}
        </select>
      </label>
    </section>
    <SaveBar saving={saving} saveError={saveError} notice={notice} onSave={onSave}/>
  </ServerSettingsLayout>
}
