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

import type {Channel, ServerSettingsPageProps} from '../../types/dashboard'
import {Icon} from '../../components/Icon'
import {SaveBar} from '../../components/SaveBar'
import {ServerSettingsLayout} from '../../components/ServerSettingsLayout'

type Props = ServerSettingsPageProps & {channels: Channel[]}

export function CommunityCourtSettingsPage({server, config, channels, loading, saving, error, saveError, notice, onBack, onDismissError, onConfigChange, onSave}: Props) {
  return <ServerSettingsLayout server={server} title="Community Court" description="Choose where trials and reports are posted and set the voting period." error={error} loading={loading} onBack={onBack} onDismissError={onDismissError}>
    <section className="settings-card">
      <div className="card-heading"><span className="card-icon blue"><Icon name="lock"/></span><div><h2>Court settings</h2><p>Verdicts are a community game and never apply moderation actions. Users can decline a case before it becomes public.</p></div></div>
      <div className="card-fields">
        <label className="field"><span>Community Court channel</span><select value={config.court_channel_id || ''} onChange={event => onConfigChange('court_channel_id', event.target.value || null)}><option value="">Choose a text channel</option>{channels.map(channel => <option key={channel.id} value={channel.id}># {channel.name}</option>)}</select><small>Public trials and reports are posted in this channel. The bot needs permission to send messages and embeds.</small></label>
        <label className="field"><span>Voting period (hours)</span><input type="number" min={1} max={168} value={config.court_vote_hours} onChange={event => onConfigChange('court_vote_hours', Math.max(1, Math.min(168, Number(event.target.value) || 1)))}/><small>Choose between 1 and 168 hours. Each member can open up to 2 cases per day.</small></label>
      </div>
    </section>
    <SaveBar saving={saving} saveError={saveError} notice={notice} onSave={onSave}/>
  </ServerSettingsLayout>
}
