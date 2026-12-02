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
import userCommands from '../content/User-Commands.md?raw'
import administratorGuide from '../content/Administrator-Guide.md?raw'
import { PageHeading } from '../components/PageHeading'
import { getDashboardPublicLinks, type DashboardPublicLinks } from '../lib/publicConfig'
import { renderMarkdown } from '../lib/renderMarkdown'
import { routePaths } from '../router'

const emptyLinks: DashboardPublicLinks = { bot_invite: null, support_invite: null, bot_status: 'unknown', total_servers: null }

type Props = { section: 'user-commands' | 'administrator-guide' }

export function UserGuidePage({ section }: Props) {
  const [links, setLinks] = useState(emptyLinks)
  const isAdministratorGuide = section === 'administrator-guide'

  useEffect(() => {
    let active = true
    getDashboardPublicLinks()
      .then(value => { if (active) setLinks(value) })
      .catch(error => console.warn('Could not load dashboard invite links.', error))
    return () => { active = false }
  }, [])

  return <div className="user-guide-page">
    <PageHeading
      eyebrow="PUBLIC GUIDE"
      title={<>{isAdministratorGuide ? 'Administrator Guide' : 'User Guide'}<span className="heading-period">.</span></>}
      description={isAdministratorGuide ? 'Set up your server and manage its bot features from the dashboard.' : 'Learn the bot commands and find links to join or invite DBIKE BOT.'}
    />
    <div className="user-guide-layout">
      <aside className="user-guide-sidebar" aria-label="User guide sections">
        <span className="user-guide-sidebar-label">USER GUIDE</span>
        {links.bot_invite
          ? <a className="user-guide-sidebar-link" href={links.bot_invite} target="_blank" rel="noreferrer">Invite bot <span aria-hidden="true">↗</span></a>
          : <span className="user-guide-sidebar-link unavailable" aria-disabled="true">Invite bot <small>Not configured</small></span>}
        {links.support_invite
          ? <a className="user-guide-sidebar-link" href={links.support_invite} target="_blank" rel="noreferrer">Support Server <span aria-hidden="true">↗</span></a>
          : <span className="user-guide-sidebar-link unavailable" aria-disabled="true">Support Server <small>Not configured</small></span>}
        <a className={`user-guide-sidebar-link ${isAdministratorGuide ? 'selected' : ''}`} href={routePaths.administratorGuide} aria-current={isAdministratorGuide ? 'page' : undefined}>Administrator Guide</a>
        <a className={`user-guide-sidebar-link ${!isAdministratorGuide ? 'selected' : ''}`} href={routePaths.userGuide} aria-current={!isAdministratorGuide ? 'page' : undefined}>User Guide</a>
      </aside>
      <article className="markdown-document user-guide-document">{renderMarkdown(isAdministratorGuide ? administratorGuide : userCommands)}</article>
    </div>
  </div>
}
