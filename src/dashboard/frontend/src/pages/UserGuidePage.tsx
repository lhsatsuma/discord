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
import administratorGuide from '../content/Administrator-Guide.md?raw'
import courtGuide from '../content/userCommands/Court.md?raw'
import blackjackGuide from '../content/userCommands/Blackjack.md?raw'
import hangmanGuide from '../content/userCommands/Hangman.md?raw'
import jankenponGuide from '../content/userCommands/Jankenpon.md?raw'
import ticTacToeGuide from '../content/userCommands/Tic-tac-toe.md?raw'
import triviaGuide from '../content/userCommands/Trivia.md?raw'
import musicGuide from '../content/userCommands/Music.md?raw'
import jokesGuide from '../content/userCommands/Jokes.md?raw'
import memesGuide from '../content/userCommands/Memes.md?raw'
import pickupLinesGuide from '../content/userCommands/Pickup-Lines.md?raw'
import birthdayGuide from '../content/userCommands/Birthday.md?raw'
import pingUserGuide from '../content/userCommands/Ping-User.md?raw'
import { PageHeading } from '../components/PageHeading'
import { getDashboardPublicLinks, type DashboardPublicLinks } from '../lib/publicConfig'
import { renderMarkdown } from '../lib/renderMarkdown'
import { routePaths } from '../router'

const emptyLinks: DashboardPublicLinks = {
  bot_invite: null,
  support_invite: null,
  app: {status: 'unknown', version: null},
  scheduler: {status: 'unknown', version: null},
  total_servers: null,
  game_content: null,
}

const userGuideGroups = [
  { title: 'Games', sections: [
    { label: 'Blackjack', id: 'blackjack', content: blackjackGuide },
    { label: 'Court', id: 'court', content: courtGuide },
    { label: 'Hangman', id: 'hangman', content: hangmanGuide },
    { label: 'Jankenpon', id: 'jankenpon', content: jankenponGuide },
    { label: 'Tic-tac-toe', id: 'tic-tac-toe', content: ticTacToeGuide },
    { label: 'Trivia', id: 'trivia', content: triviaGuide },
    { label: 'Music', id: 'music', content: musicGuide },
  ] },
  { title: 'Entertainment', sections: [
    { label: 'Jokes', id: 'jokes', content: jokesGuide },
    { label: 'Memes', id: 'memes', content: memesGuide },
    { label: 'Pickup Lines', id: 'pickup-lines', content: pickupLinesGuide },
  ] },
  { title: 'Moderation', sections: [
    { label: 'Birthday', id: 'birthday', content: birthdayGuide },
  ] },
  { title: 'Admin-only', sections: [
    { label: 'Ping User', id: 'ping-user', content: pingUserGuide },
  ] },
]
const userGuideSections = userGuideGroups.flatMap(group =>
  group.sections.map(section => ({...section, groupTitle: group.title}))
)
const defaultGuideSection = userGuideSections[0]?.id ?? ''

function guideSectionFromHash(): string {
  const id = window.location.hash.slice(1)
  return userGuideSections.some(section => section.id === id) ? id : defaultGuideSection
}

type Props = { section: 'overview' | 'user-commands' | 'administrator-guide' }

export function UserGuidePage({ section }: Props) {
  const [links, setLinks] = useState(emptyLinks)
  const [activeGuideSection, setActiveGuideSection] = useState(guideSectionFromHash)
  const isAdministratorGuide = section === 'administrator-guide'
  const isOverview = section === 'overview'
  const activeGuide = userGuideSections.find(item => item.id === activeGuideSection) ?? userGuideSections[0]

  useEffect(() => {
    let active = true
    getDashboardPublicLinks()
      .then(value => { if (active) setLinks(value) })
      .catch(error => console.warn('Could not load dashboard invite links.', error))
    return () => { active = false }
  }, [])

  useEffect(() => {
    const updateGuideSection = () => setActiveGuideSection(guideSectionFromHash())
    window.addEventListener('hashchange', updateGuideSection)
    window.addEventListener('popstate', updateGuideSection)
    if (!isAdministratorGuide) updateGuideSection()
    return () => {
      window.removeEventListener('hashchange', updateGuideSection)
      window.removeEventListener('popstate', updateGuideSection)
    }
  }, [isAdministratorGuide])

  useEffect(() => {
    if (!isAdministratorGuide && window.location.hash) {
      document.getElementById(activeGuideSection)?.scrollIntoView({block: 'start'})
    }
  }, [activeGuideSection, isAdministratorGuide])

  return <div className="user-guide-page">
    <PageHeading
      eyebrow="PUBLIC DOCS"
      title={<>{isOverview ? 'Docs' : isAdministratorGuide ? 'Administrator Guide' : 'User Guide'}<span className="heading-period">.</span></>}
      description={isOverview ? 'A quick guide to what DBIKE BOT does and how to get started.' : isAdministratorGuide ? 'Set up your server and manage its bot features from the dashboard.' : 'Learn the commands available to your server members.'}
    />
    <div className="user-guide-layout">
      <aside className="user-guide-sidebar" aria-label="User guide sections">
        <span className="user-guide-sidebar-label">DOCS</span>
        <a className={`user-guide-sidebar-link ${isOverview ? 'selected' : ''}`} href={routePaths.userGuide} aria-current={isOverview ? 'page' : undefined}>Overview</a>
        <a className={`user-guide-sidebar-link ${isAdministratorGuide ? 'selected' : ''}`} href={routePaths.administratorGuide} aria-current={isAdministratorGuide ? 'page' : undefined}>Administrator Guide</a>
        <a className={`user-guide-sidebar-link ${section === 'user-commands' ? 'selected' : ''}`} href={routePaths.commandGuide} aria-current={section === 'user-commands' ? 'page' : undefined}>User Guide</a>
        {section === 'user-commands' && <nav className="user-guide-sidebar-sections" aria-label="User guide topics">
          {userGuideGroups.map(group => <div className="user-guide-sidebar-group" key={group.title}>
            <span className="user-guide-sidebar-group-title">{group.title}</span>
            {group.sections.map(item => <a
              className={`user-guide-sidebar-section-link ${activeGuideSection === item.id ? 'selected' : ''}`}
              href={`#${item.id}`}
              aria-current={activeGuideSection === item.id ? 'location' : undefined}
              key={item.id}
              onClick={event => {
                event.preventDefault()
                if (window.location.hash !== `#${item.id}`) window.history.pushState(null, '', `#${item.id}`)
                setActiveGuideSection(item.id)
              }}
            >{item.label}</a>)}
          </div>)}
        </nav>}
      </aside>
      {isOverview
        ? <article className="markdown-document user-guide-document">
          <h2>How DBIKE BOT works</h2>
          <p>DBIKE BOT adds useful tools to your Discord server. It can welcome members, help moderators, send voice and live stream updates, and provide games and entertainment.</p>
          <p>Server administrators can choose which features and channels to use from the GuildDesk dashboard. Members use the bot's slash commands directly in Discord.</p>
          <h2>Get started</h2>
          <p>{links.bot_invite ? <a href={links.bot_invite} target="_blank" rel="noreferrer">Invite bot to your server ↗</a> : 'Bot invite link is not configured.'}</p>
          <p>{links.support_invite ? <a href={links.support_invite} target="_blank" rel="noreferrer">Join the support server ↗</a> : 'Support server link is not configured.'}</p>
          <p><a href={routePaths.commandGuide}>Read the User Guide →</a> · <a href={routePaths.administratorGuide}>Read the Administrator Guide →</a></p>
        </article>
        : isAdministratorGuide
        ? <article className="markdown-document user-guide-document">{renderMarkdown(administratorGuide)}</article>
        : <article className="markdown-document user-guide-document">
          <p>These commands are available in servers where the bot is installed. Some features depend on server settings. Command names may appear translated to match the server's language.</p>
          {activeGuide && <section id={activeGuide.id} className="user-guide-document-section">
            <h2>{activeGuide.groupTitle}</h2>
            <h3>{activeGuide.label}</h3>
            {renderMarkdown(activeGuide.content)}
          </section>}
        </article>}
    </div>
  </div>
}
