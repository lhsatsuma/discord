import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { User } from '../types/dashboard'
import { Icon } from './Icon'
import { getDashboardPublicLinks, type DashboardPublicLinks } from '../lib/publicConfig'
import { routePaths } from '../router'

type Props = {
  user: User | null
  active: string
  children: ReactNode
  onHome: () => void
  onLogout: () => void
  onTriviaLibrary: () => void
  onGameCategories: () => void
  onHangman: () => void
  onSuperadminStatus: () => void
  onSuperadminLogs: () => void
  onSuperadminTrivia: () => void
  showHeader?: boolean
}

export function DashboardTemplate({ user, active, children, onHome, onLogout, onTriviaLibrary, onGameCategories, onHangman, onSuperadminStatus, onSuperadminLogs, onSuperadminTrivia, showHeader = true }: Props) {
  const [gamesMenuOpen, setGamesMenuOpen] = useState(false)
  const [superadminMenuOpen, setSuperadminMenuOpen] = useState(false)
  const [userGuideMenuOpen, setUserGuideMenuOpen] = useState(false)
  const userGuideMenuRef = useRef<HTMLDivElement>(null)
  const superadminMenuRef = useRef<HTMLDivElement>(null)
  const gamesMenuRef = useRef<HTMLDivElement>(null)
  const [publicLinks, setPublicLinks] = useState<DashboardPublicLinks>({ bot_invite: null, support_invite: null })

  useEffect(() => {
    let active = true
    getDashboardPublicLinks()
      .then(links => { if (active) setPublicLinks(links) })
      .catch(error => console.warn('Could not load dashboard invite links.', error))
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!userGuideMenuOpen && !superadminMenuOpen && !gamesMenuOpen) return

    const closeOnOutsideClick = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (userGuideMenuOpen && !userGuideMenuRef.current?.contains(target)) setUserGuideMenuOpen(false)
      if (superadminMenuOpen && !superadminMenuRef.current?.contains(target)) setSuperadminMenuOpen(false)
      if (gamesMenuOpen && !gamesMenuRef.current?.contains(target)) setGamesMenuOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setUserGuideMenuOpen(false)
      setSuperadminMenuOpen(false)
      setGamesMenuOpen(false)
    }

    document.addEventListener('pointerdown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [userGuideMenuOpen, superadminMenuOpen, gamesMenuOpen])

  return <div className="app-shell">
    {showHeader && <header className="topbar">
      <a className="brand" href={routePaths.home} onClick={event => { event.preventDefault(); onHome() }}>
        <span className="brand-mark"><Icon name="discord" size={23}/></span>
        <span>guild<span className="brand-soft">desk</span><small>SERVER CONTROL CENTER</small></span>
      </a>
      <nav className="top-nav">
        {user && <button className={active === 'home' ? 'nav-link active' : 'nav-link'} onClick={onHome}><Icon name="grid" size={17}/> My servers</button>}
        {user && <div className="games-nav" ref={gamesMenuRef}>
          <button type="button" className={`nav-link games-trigger ${['game-categories', 'trivia-questions', 'hangman-content'].includes(active) ? 'active' : ''}`} aria-haspopup="menu" aria-expanded={gamesMenuOpen} onClick={() => { setUserGuideMenuOpen(false); setSuperadminMenuOpen(false); setGamesMenuOpen(open => !open) }}>
            Games <span className="menu-caret"/>
          </button>
          {gamesMenuOpen && <div className="games-dropdown" role="menu">
            <button type="button" role="menuitem" className={active === 'game-categories' ? 'selected' : ''} onClick={() => { setGamesMenuOpen(false); onGameCategories() }}>Categories</button>
            <button type="button" role="menuitem" className={active === 'trivia-questions' ? 'selected' : ''} onClick={() => { setGamesMenuOpen(false); onTriviaLibrary() }}>Trivia Questions</button>
            <button type="button" role="menuitem" className={active === 'hangman-content' ? 'selected' : ''} onClick={() => { setGamesMenuOpen(false); onHangman() }}>Hangman Words</button>
          </div>}
        </div>}
        <div className="user-guide-nav" ref={userGuideMenuRef}>
          <button type="button" className={`nav-link user-guide-trigger ${['privacy-policy', 'terms-of-service', 'user-commands'].includes(active) ? 'active' : ''}`} aria-haspopup="menu" aria-expanded={userGuideMenuOpen} onClick={() => { setSuperadminMenuOpen(false); setUserGuideMenuOpen(open => !open) }}>
            User Guide <span className="menu-caret"/>
          </button>
          {userGuideMenuOpen && <div className="user-guide-dropdown" role="menu">
            <a href={routePaths.privacyPolicy} role="menuitem" onClick={() => setUserGuideMenuOpen(false)}>Privacy Policy</a>
            <a href={routePaths.termsOfService} role="menuitem" onClick={() => setUserGuideMenuOpen(false)}>Terms of Service</a>
            <a href={routePaths.userCommands} role="menuitem" onClick={() => setUserGuideMenuOpen(false)}>User Commands</a>
            {publicLinks.bot_invite && <a href={publicLinks.bot_invite} target="_blank" rel="noreferrer" role="menuitem" onClick={() => setUserGuideMenuOpen(false)}>Invite bot</a>}
            {publicLinks.support_invite && <a href={publicLinks.support_invite} target="_blank" rel="noreferrer" role="menuitem" onClick={() => setUserGuideMenuOpen(false)}>Support server</a>}
          </div>}
        </div>
        {!user && <a className={`nav-link ${active === 'login' ? 'active' : ''}`} href={routePaths.login}>Login</a>}
        {user?.is_superadmin && <div className="superadmin-nav" ref={superadminMenuRef}>
          <button type="button" className={`nav-link superadmin-trigger ${active.startsWith('superadmin-') ? 'active' : ''}`} aria-haspopup="menu" aria-expanded={superadminMenuOpen} onClick={() => { setUserGuideMenuOpen(false); setSuperadminMenuOpen(open => !open) }}>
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
    <footer className="footer"><span>Guilddesk <span className="footer-dot">.</span> v{__DASHBOARD_VERSION__}</span><span className="footer-right">Your server, your settings.</span></footer>
  </div>
}
