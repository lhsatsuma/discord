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
import { Icon } from '../../components/Icon'
import { SaveBar } from '../../components/SaveBar'
import { ServerSettingsLayout } from '../../components/ServerSettingsLayout'

type MusicSource = 'youtube' | 'soundcloud'

export function MusicSettingsPage({ server, config, loading, saving, error, saveError, notice, onBack, onDismissError, onConfigChange, onSave }: ServerSettingsPageProps) {
  const toggleSource = (source: MusicSource, enabled: boolean) => {
    const sources = enabled
      ? [...config.music_sources, source]
      : config.music_sources.filter(value => value !== source)
    if (sources.length) onConfigChange('music_sources', [...new Set(sources)])
  }

  return <ServerSettingsLayout server={server} title="Music" description="Enable voice playback and select the supported music sources." error={error} loading={loading} onBack={onBack} onDismissError={onDismissError}>
    <section className="settings-card">
      <div className="card-heading"><span className="card-icon blue"><Icon name="spark"/></span><div><h2>Music playback</h2><p>Members can use the music commands when playback is enabled.</p></div></div>
      <div className="toggle-row"><span><b id="music-enabled-label">Enable music commands</b><small>Disabling blocks new commands but does not stop current playback.</small></span><button type="button" role="switch" aria-labelledby="music-enabled-label" aria-checked={config.music_enabled} className={`toggle ${config.music_enabled ? 'on' : ''}`} onClick={() => onConfigChange('music_enabled', !config.music_enabled)}><i/></button></div>
      <div className="card-fields">
        <div className="trivia-categories-heading"><div><b>Music sources</b><small>At least one source must be enabled.</small></div></div>
        <div className="trivia-category-grid">
          {([
            {id: 'youtube', label: 'YouTube'},
            {id: 'soundcloud', label: 'SoundCloud'},
          ] as const).map(source => <label className="trivia-category-option" key={source.id}>
            <input
              type="checkbox"
              checked={config.music_sources.includes(source.id)}
              disabled={config.music_sources.length === 1 && config.music_sources.includes(source.id)}
              onChange={event => toggleSource(source.id, event.target.checked)}
            />
            <span><b>{source.label}</b></span>
          </label>)}
        </div>
      </div>
    </section>
    <SaveBar saving={saving} saveError={saveError} notice={notice} onSave={onSave}/>
  </ServerSettingsLayout>
}
