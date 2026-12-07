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
import { useState } from 'react'
import type { Channel, ServerSettingsPageProps } from '../../types/dashboard'
import { Icon } from '../../components/Icon'
import { SaveBar } from '../../components/SaveBar'
import { ServerSettingsLayout } from '../../components/ServerSettingsLayout'

type ChannelKey = 'admin_channels' | 'forbidden_channels' | 'birthday_channels'
type Props = ServerSettingsPageProps & { channels: Channel[] }
type ChannelPickerProps = {
  label: string
  channels: Channel[]
  selectedIds: string[]
  onChange: (ids: string[]) => void
  description: string
}

function ChannelPicker({ label, channels, selectedIds, onChange, description }: ChannelPickerProps) {
  const [query, setQuery] = useState('')
  const [focused, setFocused] = useState(false)
  const selected = channels.filter(channel => selectedIds.includes(channel.id))
  const normalizedQuery = query.trim().replace(/^#/, '').toLocaleLowerCase()
  const options = channels.filter(channel =>
    !selectedIds.includes(channel.id) && channel.name.toLocaleLowerCase().includes(normalizedQuery),
  )

  const addChannel = (channel: Channel) => {
    onChange([...selectedIds, channel.id])
    setQuery('')
    setFocused(false)
  }

  return <div className="channel-picker">
    <label className="channel-picker-label" htmlFor={`channel-picker-${label}`}>{label}</label>
    <div className="channel-picker-control">
      <div className="channel-picker-values">
        {selected.map(channel => <span className="channel-picker-chip" key={channel.id}># {channel.name}
          <button type="button" aria-label={`Remove ${channel.name} from ${label}`} onClick={() => onChange(selectedIds.filter(id => id !== channel.id))}>×</button>
        </span>)}
        <input
          id={`channel-picker-${label}`}
          type="text"
          role="combobox"
          aria-label={label}
          aria-autocomplete="list"
          aria-expanded={focused && options.length > 0}
          aria-controls={`channel-options-${label}`}
          placeholder={selected.length ? 'Add a channel…' : 'Search channels…'}
          value={query}
          onChange={event => { setQuery(event.target.value); setFocused(true) }}
          onFocus={() => setFocused(true)}
          onClick={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={event => {
            if (event.key === 'Enter' && options[0]) {
              event.preventDefault()
              addChannel(options[0])
            }
            if (event.key === 'Escape') setFocused(false)
          }}
        />
      </div>
      {focused && options.length > 0 && <ul className="channel-picker-options" id={`channel-options-${label}`} role="listbox" aria-label={`${label} channel options`}>
        {options.map(channel => <li key={channel.id} role="option" aria-selected={false}>
          <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => addChannel(channel)}># {channel.name}</button>
        </li>)}
      </ul>}
    </div>
    <small>{description}</small>
  </div>
}

export function ChannelRulesPage({ server, config, channels, loading, saving, error, saveError, notice, onBack, onDismissError, onConfigChange, onSave }: Props) {
  const updateChannels = (key: ChannelKey, ids: string[]) => onConfigChange(key, ids)
  const pickers: { key: ChannelKey; label: string; description: string }[] = [
    { key: 'admin_channels', label: 'Admin channels', description: 'Receive autoban reports and enabled voice updates.' },
    { key: 'forbidden_channels', label: 'Autoban channels', description: 'Posting here triggers autoban punishment and possible message cleanup.' },
    { key: 'birthday_channels', label: 'Birthday channels', description: 'Birthday announcements are sent daily at 08:00 in the bot’s configured time zone.' },
  ]

  return <ServerSettingsLayout server={server} title="Channel Rules" description="Choose which text channels receive admin reports, trigger autoban rules, and post birthday announcements." error={error} loading={loading} onBack={onBack} onDismissError={onDismissError}>
    <section className="settings-card"><div className="card-heading"><span className="card-icon violet"><Icon name="lock"/></span><div><h2>Channel Rules</h2><p>Search for a channel, then select it. You can add multiple channels to each rule.</p></div></div>
      <div className="card-fields channel-pickers">
        {channels.length ? pickers.map(picker => <ChannelPicker
          key={picker.key}
          label={picker.label}
          channels={channels}
          selectedIds={config[picker.key]}
          onChange={ids => updateChannels(picker.key, ids)}
          description={picker.description}
        />) : <p className="channel-rules-empty">No text channels are available for this server.</p>}
      </div>
    </section><SaveBar saving={saving} saveError={saveError} notice={notice} onSave={onSave}/>
  </ServerSettingsLayout>
}
