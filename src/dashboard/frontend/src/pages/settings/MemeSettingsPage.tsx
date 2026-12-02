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

type Props = ServerSettingsPageProps & {
  subredditText: string
  onSubredditTextChange: (value: string) => void
}

export function MemeSettingsPage({ server, config, subredditText, loading, saving, error, saveError, notice, onBack, onDismissError, onConfigChange, onSubredditTextChange, onSave }: Props) {
  return <ServerSettingsLayout server={server} title="Meme settings" description="Set the odds and sources for community memes." error={error} loading={loading} onBack={onBack} onDismissError={onDismissError}>
    <section className="settings-card"><div className="card-heading"><span className="card-icon violet"><Icon name="spark"/></span><div><h2>Meme settings</h2><p>Choose how often the bot shares memes and which subreddits it uses.</p></div></div>
      <div className="card-fields"><label className="field"><span>Meme odds</span><div className="input-suffix compact"><input type="number" min="0" max="10" value={config.reddit_odd_memes} onChange={event => onConfigChange('reddit_odd_memes', Number(event.target.value))}/><em>out of 10</em></div><small>Higher odds mean memes appear more often.</small></label>
        <label className="field"><span>Subreddits</span><textarea rows={3} maxLength={4000} placeholder="memes, wholesomememes, dankmemes" value={subredditText} onChange={event => onSubredditTextChange(event.target.value)}/><small>Separate subreddit names with commas or new lines. Up to 100 sources.</small></label></div>
    </section><SaveBar saving={saving} saveError={saveError} notice={notice} onSave={onSave}/>
  </ServerSettingsLayout>
}
