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
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { User } from '../types/dashboard'
import { Icon } from './Icon'
import { routePaths } from '../router'

type Props = {
  user: User | null
  active: string
  children: ReactNode
  onHome: () => void
  onUserGuide: () => void
  onLogout: () => void
  onTriviaLibrary: () => void
  onGameCategories: () => void
  onHangman: () => void
  onSuperadminStatus: () => void
  onSuperadminLogs: () => void
  onSuperadminTrivia: () => void
  showHeader?: boolean
}

export function DashboardTemplate({ user, active, children, onHome, onUserGuide, onLogout, onTriviaLibrary, onGameCategories, onHangman, onSuperadminStatus, onSuperadminLogs, onSuperadminTrivia, showHeader = true }: Props) {
  const [gamesMenuOpen, setGamesMenuOpen] = useState(false)
  const [superadminMenuOpen, setSuperadminMenuOpen] = useState(false)
  const superadminMenuRef = useRef<HTMLDivElement>(null)
  const gamesMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!superadminMenuOpen && !gamesMenuOpen) return

    const closeOnOutsideClick = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (superadminMenuOpen && !superadminMenuRef.current?.contains(target)) setSuperadminMenuOpen(false)
      if (gamesMenuOpen && !gamesMenuRef.current?.contains(target)) setGamesMenuOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setSuperadminMenuOpen(false)
      setGamesMenuOpen(false)
    }

    document.addEventListener('pointerdown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [superadminMenuOpen, gamesMenuOpen])

  return <div className="app-shell">
    {showHeader && <header className="topbar">
      <a className="brand" href={routePaths.landing}>
        <span className="brand-mark"><Icon name="discord" size={23}/></span>
        <span>guild<span className="brand-soft">desk</span><small>SERVER CONTROL CENTER</small></span>
      </a>
      <nav className="top-nav">
        {user && <button className={active === 'home' ? 'nav-link active' : 'nav-link'} onClick={onHome}><Icon name="grid" size={17}/> My servers</button>}
        {user && <div className="games-nav" ref={gamesMenuRef}>
          <button type="button" className={`nav-link games-trigger ${['game-categories', 'trivia-questions', 'hangman-content'].includes(active) ? 'active' : ''}`} aria-haspopup="menu" aria-expanded={gamesMenuOpen} onClick={() => { setSuperadminMenuOpen(false); setGamesMenuOpen(open => !open) }}>
            Games <span className="menu-caret"/>
          </button>
          {gamesMenuOpen && <div className="games-dropdown" role="menu">
            <button type="button" role="menuitem" className={active === 'game-categories' ? 'selected' : ''} onClick={() => { setGamesMenuOpen(false); onGameCategories() }}>Categories</button>
            <button type="button" role="menuitem" className={active === 'trivia-questions' ? 'selected' : ''} onClick={() => { setGamesMenuOpen(false); onTriviaLibrary() }}>Trivia Questions</button>
            <button type="button" role="menuitem" className={active === 'hangman-content' ? 'selected' : ''} onClick={() => { setGamesMenuOpen(false); onHangman() }}>Hangman Words</button>
          </div>}
        </div>}
        <button type="button" className={`nav-link ${['user-guide', 'command-guide', 'administrator-guide'].includes(active) ? 'active' : ''}`} onClick={onUserGuide}>Docs</button>
        {!user && <a className={`nav-link ${active === 'login' ? 'active' : ''}`} href={routePaths.login}>Login</a>}
        {user?.is_superadmin && <div className="superadmin-nav" ref={superadminMenuRef}>
          <button type="button" className={`nav-link superadmin-trigger ${active.startsWith('superadmin-') ? 'active' : ''}`} aria-haspopup="menu" aria-expanded={superadminMenuOpen} onClick={() => { setSuperadminMenuOpen(open => !open) }}>
            <Icon name="shield" size={17}/> Superadmin <span className="menu-caret"/>
          </button>
          {superadminMenuOpen && <div className="superadmin-dropdown" role="menu">
            <button type="button" role="menuitem" className={active === 'superadmin-status' ? 'selected' : ''} onClick={() => { setSuperadminMenuOpen(false); onSuperadminStatus() }}>Process status</button>
            <button type="button" role="menuitem" className={active === 'superadmin-logs' ? 'selected' : ''} onClick={() => { setSuperadminMenuOpen(false); onSuperadminLogs() }}>Bot logs</button>
            <button type="button" role="menuitem" className={active === 'superadmin-trivia' ? 'selected' : ''} onClick={() => { setSuperadminMenuOpen(false); onSuperadminTrivia() }}>Games Review</button>
          </div>}
        </div>}
      </nav>
      <div className="profile-area">{user && <><span className="profile-name">{user.username}</span><span className="avatar">{user.avatar ? <img src={`https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=64`} alt=""/> : user.username.slice(0, 1).toUpperCase()}</span><button className="quiet-button" onClick={onLogout}>Sign out</button></>}</div>
    </header>}
    <main className="page-content">{children}</main>
    <footer className="footer"><span>Guilddesk <span className="footer-dot">.</span> v{__DASHBOARD_VERSION__}</span><nav className="footer-legal" aria-label="Legal information"><a href={routePaths.privacyPolicy}>Privacy Policy</a><a href={routePaths.termsOfService}>Terms of Service</a></nav><span className="footer-right">Your server, your settings.</span></footer>
  </div>
}
