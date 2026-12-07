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
import type { Config, ServerSettingsPageProps } from '../../types/dashboard'
import { Icon } from '../../components/Icon'
import { SaveBar } from '../../components/SaveBar'
import { ServerSettingsLayout } from '../../components/ServerSettingsLayout'

type Props = ServerSettingsPageProps

export function AutoModerationPage({ server, config, loading, saving, error, saveError, notice, onBack, onDismissError, onConfigChange, onSave }: Props) {
  return <ServerSettingsLayout server={server} title="Auto moderation" description="Choose how the bot handles repeated message violations." error={error} loading={loading} onBack={onBack} onDismissError={onDismissError}>
    <section className="settings-card"><div className="card-heading"><span className="card-icon coral"><Icon name="shield"/></span><div><h2>Auto moderation</h2><p>Choose the punishment and cleanup applied when a member posts in a trap channel.</p></div></div>
      <div className="card-fields"><label className="field"><span>Punishment</span><select value={config.autoban_punishment} onChange={event => onConfigChange('autoban_punishment', event.target.value as Config['autoban_punishment'])}><option value="ban">Permanent ban</option><option value="mute">Timeout</option></select><small>This action is applied after the first post in a trap channel.</small></label>
        <div className="field-row"><label className="field"><span>Delete message history</span><div className="input-suffix"><input type="number" min="0" max="10080" value={config.autoban_del_period} onChange={event => onConfigChange('autoban_del_period', Number(event.target.value))}/><em>minutes</em></div><small>How much recent history to remove (0–10,080).</small></label>
          <label className="field"><span>Timeout duration</span><div className="input-suffix"><input type="number" min="1" max="28" value={config.autoban_mute_days} onChange={event => onConfigChange('autoban_mute_days', Number(event.target.value))}/><em>days</em></div><small>Used when punishment is set to timeout.</small></label></div>
      </div></section><SaveBar saving={saving} saveError={saveError} notice={notice} onSave={onSave}/>
  </ServerSettingsLayout>
}
