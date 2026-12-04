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
import { useEffect, useState } from 'react'
import { getDashboardPublicLinks, type DashboardPublicLinks } from '../lib/publicConfig'
import { routePaths } from '../router'

export function LandingPage() {
  const [publicInfo, setPublicInfo] = useState<DashboardPublicLinks>({ bot_invite: null, support_invite: null, bot_status: 'unknown', bot_version: null, total_servers: null, game_content: null })
  useEffect(() => {
    let active = true
    getDashboardPublicLinks().then(info => { if (active) setPublicInfo(info) })
      .catch(error => console.warn('Could not load bot invite link.', error))
    return () => { active = false }
  }, [])

  return <div className="landing-page">
    <section className="landing-hero">
      <span className="eyebrow"><i className="eyebrow-line"/> DBIKE BOT · COMMUNITY TOOLS</span>
      <h1>More time for your community.<br/><span>Less work keeping it running.</span></h1>
      <p>DBIKE BOT brings moderation, welcome messages, voice updates, games, and live stream alerts together in one Discord bot. Set it up for your server, then manage its features from the GuildDesk panel.</p>
      <div className="landing-actions"><a className={`discord-button ${publicInfo.bot_invite ? '' : 'disabled'}`} href={publicInfo.bot_invite || '#'} onClick={event => { if (!publicInfo.bot_invite) event.preventDefault() }} target={publicInfo.bot_invite ? '_blank' : undefined} rel="noreferrer">Add BOT to Discord <span aria-hidden="true">↗</span></a><a className="landing-secondary" href={routePaths.login}>Access Panel <span aria-hidden="true">→</span></a></div>
      <a className="landing-guide-link" href={routePaths.userGuide}>Read the User Guide <span aria-hidden="true">→</span></a>
    </section>
    <section className="landing-info" aria-label="About DBIKE BOT">
      <article><span className="landing-number">01</span><h2>Connect your server</h2><p>Invite the bot and choose the Discord permissions and channels that fit your community.</p></article>
      <article><span className="landing-number">02</span><h2>Make it yours</h2><p>Configure moderation, greetings, games, and notifications in the panel. Changes are saved per server.</p></article>
      <article><span className="landing-number">03</span><h2>Keep your community moving</h2><p>Members can use bot commands while routine tasks and updates happen automatically.</p></article>
    </section>
    <section className="landing-stats" aria-label="Service information"><div><i className={publicInfo.bot_status === 'offline' ? 'offline' : publicInfo.bot_status === 'unknown' ? 'unknown' : ''}/> Bot Status <b>{publicInfo.bot_status[0].toUpperCase() + publicInfo.bot_status.slice(1)}</b></div><div>Total Servers <b>{publicInfo.total_servers?.toLocaleString() ?? '—'}</b></div><div>Dashboard <b>Available</b></div></section>
    <section className="landing-live-stats" aria-label="Bot version">
      <div>Bot Version <b>{publicInfo.bot_version ?? 'Unavailable'}</b></div>
    </section>
    <section className="landing-game-stats" aria-labelledby="landing-game-stats-title">
      <h2 id="landing-game-stats-title">Game content library</h2>
      <div className="landing-game-stats-grid">
        {([
          ['en-US', 'English (United States)'],
          ['pt-BR', 'Português (Brasil)'],
        ] as const).map(([locale, label]) => <article key={locale}>
          <h3>{label}</h3>
          <dl>
            <div><dt>Game Categories</dt><dd>{publicInfo.game_content?.[locale].game_categories.toLocaleString() ?? '—'}</dd></div>
            <div><dt>Trivia Questions</dt><dd>{publicInfo.game_content?.[locale].trivia_questions.toLocaleString() ?? '—'}</dd></div>
            <div><dt>Hangman Words</dt><dd>{publicInfo.game_content?.[locale].hangman_words.toLocaleString() ?? '—'}</dd></div>
          </dl>
        </article>)}
      </div>
    </section>
  </div>
}
