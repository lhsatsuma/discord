import type { Channel, ServerSettingsPageProps } from '../../types/dashboard'
import { Icon } from '../../components/Icon'
import { SaveBar } from '../../components/SaveBar'
import { ServerSettingsLayout } from '../../components/ServerSettingsLayout'

type Props = ServerSettingsPageProps & { channels: Channel[] }

export function ChannelRulesPage({ server, config, channels, loading, saving, error, saveError, notice, onBack, onDismissError, onConfigChange, onSave }: Props) {
  const updateChannel = (key: 'admin_channels' | 'forbidden_channels' | 'birthday_channels', id: string, enabled: boolean) => {
    if (key === 'forbidden_channels' && enabled && !window.confirm('This is a trap channel. The bot will ban or time out a member as soon as they post here, and may delete their recent messages. Continue?')) return
    onConfigChange(key, enabled ? [...new Set([...config[key], id])] : config[key].filter(channelId => channelId !== id))
  }
  return <ServerSettingsLayout server={server} title="Channel Rules" description="Choose where admin reports, autoban rules, and birthday announcements apply." error={error} loading={loading} onBack={onBack} onDismissError={onDismissError}>
    <section className="settings-card"><div className="card-heading"><span className="card-icon violet"><Icon name="lock"/></span><div><h2>Channel Rules</h2><p>Select admin report channels, autoban trap channels, and birthday announcement channels.</p></div></div>
      <div className="card-fields">{channels.length ? <div className="channel-rules-grid"><div className="channel-rules-header"><span>Text channel</span><span>Admin channel</span><span>Autoban</span><span>Birthdays</span></div>
        {channels.map(channel => <div className="channel-rule-row" key={channel.id}><span className="channel-rule-name"># {channel.name}</span>
          <label className="channel-rule-check"><input type="checkbox" checked={config.admin_channels.includes(channel.id)} onChange={event => updateChannel('admin_channels', channel.id, event.target.checked)}/><span className="sr-only">Use {channel.name} for admin reports and voice updates</span></label>
          <label className="channel-rule-check"><input type="checkbox" checked={config.forbidden_channels.includes(channel.id)} onChange={event => updateChannel('forbidden_channels', channel.id, event.target.checked)}/><span className="sr-only">Mark {channel.name} as an autoban trap channel</span></label>
          <label className="channel-rule-check"><input type="checkbox" checked={config.birthday_channels.includes(channel.id)} onChange={event => updateChannel('birthday_channels', channel.id, event.target.checked)}/><span className="sr-only">Send birthday announcements to {channel.name}</span></label></div>)}</div> : <p className="channel-rules-empty">No text channels are available for this server.</p>}
        <small className="channel-rules-hint">Admin channels receive autoban reports and enabled voice updates. Trap channels punish members who post in them. Birthday announcements are sent daily at 08:00 in the bot's configured time zone.</small>
      </div></section><SaveBar saving={saving} saveError={saveError} notice={notice} onSave={onSave}/>
  </ServerSettingsLayout>
}
