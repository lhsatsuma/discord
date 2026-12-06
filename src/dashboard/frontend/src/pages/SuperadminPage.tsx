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
import { useCallback, useEffect, useState } from 'react'
import { ErrorAlert } from '../components/ErrorAlert'
import { Icon } from '../components/Icon'
import { PageHeading } from '../components/PageHeading'
import { api } from '../lib/api'
import { SuperadminLogsPanel } from './SuperadminLogsPanel'

type ProcessStatus = {
  name: 'app' | 'scheduler'
  state: 'online' | 'offline' | 'unknown'
  pid: number | null
  last_heartbeat_at?: string | null
  uptime_seconds?: number | null
  platform?: string | null
  node_version?: string | null
  discord_js_version?: string | null
  app_version?: string | null
  heartbeat_interval?: number | null
}

type StatusResponse = { checked_at: string; processes: { app: ProcessStatus; scheduler: ProcessStatus } }
type Props = { token: string }
type ProcessName = 'app' | 'scheduler'

function duration(totalSeconds: number | null | undefined) {
  if (totalSeconds == null) return 'Unavailable'
  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return [days ? `${days}d` : '', hours ? `${hours}h` : '', minutes ? `${minutes}m` : '', `${seconds}s`].filter(Boolean).join(' ')
}

export function SuperadminPage({ token }: Props) {
  const [selectedProcess, setSelectedProcess] = useState<ProcessName>('app')
  const [status, setStatus] = useState<StatusResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const refresh = useCallback(() => {
    setLoading(true)
    setError('')
    api<StatusResponse>('/superadmin/status', token)
      .then(setStatus)
      .catch(reason => {
        console.error('Could not load bot process status.', reason)
        setError(reason instanceof Error ? reason.message : 'Could not load bot process status.')
      })
      .finally(() => setLoading(false))
  }, [token])

  useEffect(() => { refresh() }, [refresh])
  const selectedStatus = status?.processes[selectedProcess]

  return <>
    <PageHeading eyebrow="SYSTEM SUPERADMIN" title={<>Process status & logs<span className="heading-period">.</span></>} description="Review bot process health and follow live application or scheduler logs."/>
    <ErrorAlert message={error} className="page-alert"/>
    <div className="logs-process-select superadmin-process-tabs" role="tablist" aria-label="Bot processes">
      {(['app', 'scheduler'] as const).map(name => <button
        type="button"
        role="tab"
        aria-selected={selectedProcess === name}
        className={selectedProcess === name ? 'selected' : ''}
        key={name}
        onClick={() => setSelectedProcess(name)}
      >{name === 'app' ? 'Application' : 'Scheduler'}</button>)}
    </div>
    {loading && !status ? <div className="loading-state"><span className="spinner"/> Loading process status…</div> : <>
      <section className="settings-card process-card">
          <div className="process-card-heading">
            <div><small>DBIKE BOT</small><h2>{selectedProcess === 'app' ? 'Application' : 'Scheduler'}</h2></div>
            <div className="process-card-status-actions">
              <span className={`process-state ${selectedStatus?.state || 'unknown'}`}><i/>{selectedStatus?.state || 'unknown'}</span>
              <button type="button" className="back-button" onClick={refresh}><Icon name="spark" size={16}/> Refresh Status</button>
            </div>
          </div>
          {selectedStatus ? <div className="process-details process-details--four">
            <div><span>Bot Version</span><b>{selectedStatus.app_version || 'Unavailable'}</b></div>
            <div><span>Uptime</span><b>{selectedStatus.state === 'online' ? duration(selectedStatus.uptime_seconds) : 'Offline'}</b></div>
            <div><span>Last heartbeat</span><b>{selectedStatus.last_heartbeat_at ? new Date(selectedStatus.last_heartbeat_at).toLocaleTimeString() : 'Unavailable'}</b></div>
            <div><span>Process ID</span><b>{selectedStatus.pid ?? 'Unavailable'}</b></div>
          </div> : <p className="process-empty">Process metadata is not available. Start the bot process to create its PID file.</p>}
          {status?.checked_at && <div className="process-status-checked">Checked {new Date(status.checked_at).toLocaleTimeString()}</div>}
      </section>
    </>}
    <section className="superadmin-logs-section">
      <div className="section-topline"><span className="section-title">Bot logs</span></div>
      <SuperadminLogsPanel token={token} process={selectedProcess}/>
    </section>
  </>
}
