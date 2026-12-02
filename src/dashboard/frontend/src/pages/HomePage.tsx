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
import type { Server, User } from '../types/dashboard'
import { ErrorAlert } from '../components/ErrorAlert'
import { Icon } from '../components/Icon'
import { PageHeading } from '../components/PageHeading'
import { getDashboardPublicLinks } from '../lib/publicConfig'

type Props = {
  user: User | null
  servers: Server[]
  loading: boolean
  error: string
  onDismissError: () => void
  onOpenServer: (server: Server) => void
}

export function HomePage({ user, servers, loading, error, onDismissError, onOpenServer }: Props) {
  const [botInviteUrl, setBotInviteUrl] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    getDashboardPublicLinks()
      .then(links => { if (active) setBotInviteUrl(links.bot_invite) })
      .catch(reason => console.warn('Could not load the bot invite link.', reason))
    return () => { active = false }
  }, [])

  return <>
    <PageHeading eyebrow="YOUR WORKSPACE" title={<>Good to see you, <span>{user?.username?.split(' ')[0] || 'admin'}.</span></>} description="Choose a server to get started with its settings."/>
    <ErrorAlert message={error} onDismiss={onDismissError} className="page-alert"/>
    {loading ? <div className="loading-state"><span className="spinner"/> Loading your dashboard…</div> : <>
      <div className="section-topline"><span className="section-title">Servers you manage <span>{servers.length.toString().padStart(2, '0')}</span></span><div className="home-list-actions"><span className="section-hint"><Icon name="shield" size={14}/> Verified with Discord</span>{botInviteUrl && <a className="invite-bot-link" href={botInviteUrl} target="_blank" rel="noreferrer"><Icon name="discord" size={15}/> Invite bot</a>}</div></div>
      {servers.length ? <div className="server-grid">{servers.map((server, index) => <button className="server-card" key={server.id} onClick={() => onOpenServer(server)}>
        <span className={`server-avatar tint-${index % 5}`}>{server.icon ? <img src={`https://cdn.discordapp.com/icons/${server.id}/${server.icon}.png?size=96`} alt="" loading="lazy" decoding="async"/> : server.name.slice(0, 1).toUpperCase()}</span>
        <span className="server-details"><b>{server.name}</b><small>Manage server settings</small></span>
        <span className="server-arrow"><Icon name="arrow" size={17}/></span>
      </button>)}</div> : <div className="empty-state"><span className="empty-icon"><Icon name="grid" size={24}/></span><h3>No configured servers yet</h3><p>Servers where you have Manage Server access and the bot is set up will appear here.</p></div>}
      <div className="permission-note"><Icon name="lock" size={15}/><span>Only servers where Discord confirms your admin access are shown.</span></div>
    </>}
  </>
}
