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
import { Icon } from '../components/Icon'

export function LoginPage({ error }: { error: string }) {
  const [rememberLogin, setRememberLogin] = useState(false)
  return <section className="login-layout">
    <div className="login-copy">
      <div className="eyebrow"><span className="eyebrow-line"/>THE CONTROL ROOM FOR YOUR COMMUNITY</div>
      <h1>Your server.<br/><span>Under control.</span></h1>
      <p className="login-description">Manage the settings that keep your community running, all in one calm place.</p>
      <div className="feature-list">
        <div><span className="feature-icon"><Icon name="shield"/></span><span><b>Made for admins</b><small>Only server managers can make changes.</small></span></div>
        <div><span className="feature-icon"><Icon name="spark"/></span><span><b>Changes take effect fast</b><small>Your bot picks up saved settings right away.</small></span></div>
      </div>
    </div>
    <div className="login-card">
      <div className="login-card-icon"><Icon name="discord" size={27}/></div>
      <span className="eyebrow">WELCOME TO GUILDDESK</span>
      <h2>Sign in to continue</h2>
      <p>Use your Discord account to manage the servers where you have admin access.</p>
      {error && <div className="alert error" role="alert">{error}</div>}
      <label className="remember-login"><input type="checkbox" checked={rememberLogin} onChange={event => setRememberLogin(event.target.checked)}/><span>Remember my login<small>Keep me signed in for up to 7 days.</small></span></label>
      <a className="discord-button" href={`/api/auth/discord?remember=${rememberLogin ? '1' : '0'}`}><Icon name="discord" size={20}/> Continue with Discord <Icon name="arrow" size={17}/></a>
      <div className="trust-note"><Icon name="lock" size={14}/> We never ask for your Discord password</div>
    </div>
    <div className="login-stamp"><span>01</span><i/> PRIVATE BY DESIGN</div>
  </section>
}
