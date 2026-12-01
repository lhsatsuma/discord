import { useEffect, useRef, useState } from 'react'
import type { Channel, ServerSettingsPageProps } from '../../types/dashboard'
import { Icon } from '../../components/Icon'
import { SaveBar } from '../../components/SaveBar'
import { ServerSettingsLayout } from '../../components/ServerSettingsLayout'

type Props = ServerSettingsPageProps & { channels: Channel[] }

export function TwitchSettingsPage({ server, config, channels, loading, saving, error, saveError, notice, onBack, onDismissError, onConfigChange, onSave }: Props) {
  const [broadcasters, setBroadcasters] = useState(config.twitch_broadcasters.join('\n'))
  const initializedServer = useRef('')
  useEffect(() => {
    if (loading) {
      initializedServer.current = ''
      return
    }
    if (!server || initializedServer.current === server.id) return
    initializedServer.current = server.id
    setBroadcasters(config.twitch_broadcasters.join('\n'))
  }, [loading, server, config.twitch_broadcasters])
  const updateBroadcasters = (value: string) => {
    setBroadcasters(value)
    const channels = [...new Set(value.split(/[\r\n,]+/).map(item => item.trim()).filter(Boolean))]
    onConfigChange('twitch_broadcasters', channels)
  }

  return <ServerSettingsLayout server={server} title="Twitch live alerts" description="Post an announcement when a configured Twitch broadcaster starts streaming." error={error} loading={loading} onBack={onBack} onDismissError={onDismissError}>
    <section className="settings-card"><div className="card-heading"><span className="card-icon blue"><Icon name="spark"/></span><div><h2>Broadcasters and destination</h2><p>Add Twitch channel links and select the Discord text channel for live alerts.</p></div></div>
      <div className="card-fields">
        <label className="field"><span>Twitch channels</span><textarea rows={5} value={broadcasters} onChange={event => updateBroadcasters(event.target.value)} placeholder="https://www.twitch.tv/bigbangdbike"/><small>Enter one Twitch channel link per line. The Twitch user ID is looked up and stored automatically.</small></label>
        <label className="field"><span>Discord destination channel</span><select value={config.twitch_channel_id || ''} onChange={event => onConfigChange('twitch_channel_id', event.target.value || null)}><option value="">Choose a text channel</option>{channels.map(channel => <option key={channel.id} value={channel.id}># {channel.name}</option>)}</select><small>The webhook is publicly reachable, but these settings can only be changed by a verified server admin.</small></label>
        <label className="field"><span>Message above the Twitch embed</span><textarea rows={3} maxLength={1800} value={config.twitch_notification_message} onChange={event => onConfigChange('twitch_notification_message', event.target.value)} placeholder="{broadcaster} is live on Twitch! {url}"/><small>Supports <code>{'{broadcaster}'}</code> and <code>{'{url}'}</code>. Leave empty to use the default message.</small></label>
        <label className="field"><span>Role to mention (optional)</span><input inputMode="numeric" pattern="[0-9]{17,20}" value={config.twitch_mention_role_id || ''} onChange={event => onConfigChange('twitch_mention_role_id', event.target.value || null)} placeholder="Discord role ID"/><small>Copy the role ID from Discord with Developer Mode enabled. BotApp will mention only this role.</small></label>
      </div>
    </section><SaveBar saving={saving} saveError={saveError} notice={notice} onSave={onSave}/>
  </ServerSettingsLayout>
}
