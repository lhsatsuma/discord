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
import type { ReactNode } from 'react'
import type { Server } from '../types/dashboard'
import { ErrorAlert } from './ErrorAlert'
import { Icon } from './Icon'
import { PageHeading } from './PageHeading'

type Props = {
  server: Server | null
  title: string
  description: string
  error: string
  loading: boolean
  onBack: () => void
  onDismissError: () => void
  children: ReactNode
}

export function ServerSettingsLayout({ server, title, description, error, loading, onBack, onDismissError, children }: Props) {
  return <>
    <PageHeading
      eyebrow="SERVER CONFIGURATION"
      title={<>{title}<span className="heading-period">.</span></>}
      description={description}
      action={<button className="back-button" onClick={onBack}><Icon name="back" size={17}/> All settings</button>}
    />
    <ErrorAlert message={error} onDismiss={onDismissError} className="page-alert"/>
    {loading ? <div className="loading-state"><span className="spinner"/> Loading server settings…</div> : <>
      {server && <div className="server-crumb">
        <span className="crumb-avatar">{server.icon ? <img src={`https://cdn.discordapp.com/icons/${server.id}/${server.icon}.png?size=48`} alt=""/> : server.name.slice(0, 1)}</span>
        <span><small>EDITING SETTINGS FOR</small><b>{server.name}</b></span>
        <span className="verified-chip"><Icon name="check" size={13}/> Admin verified</span>
      </div>}
      {children}
    </>}
  </>
}
