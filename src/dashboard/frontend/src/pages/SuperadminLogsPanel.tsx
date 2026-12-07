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

import { useEffect, useRef, useState } from 'react'
import { ErrorAlert } from '../components/ErrorAlert'
import { Icon } from '../components/Icon'
import { api } from '../lib/api'

type ProcessName = 'app' | 'scheduler'
type LogsResponse = { process: ProcessName; date: string | null; lines: string[]; offset: number | null; available: boolean }
type Props = { token: string; process: ProcessName }
const LOG_REFRESH_INTERVAL_MS = 2_000
const MAX_LOG_LINES = 1_000

function getLogLevelClass(line: string): string {
  const level = line.match(/\[(DEBUG|INFO|WARN|ERROR|FATAL)\s*\]/)?.[1]?.toLowerCase()
  return level ? `bot-log-line--${level}` : ''
}

function getLogLineClasses(lines: string[]): string[] {
  let currentLevelClass = ''
  return lines.map(line => {
    currentLevelClass = getLogLevelClass(line) || currentLevelClass
    return currentLevelClass
  })
}

export function SuperadminLogsPanel({ token, process }: Props) {
  const [logsByProcess, setLogsByProcess] = useState<Partial<Record<ProcessName, LogsResponse>>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [lastUpdatedByProcess, setLastUpdatedByProcess] = useState<Partial<Record<ProcessName, Date>>>({})
  const logOutputRef = useRef<HTMLPreElement | null>(null)
  const shouldStickToBottom = useRef(true)
  const logCursors = useRef<Partial<Record<ProcessName, {date: string; offset: number}>>>({})
  const logs = logsByProcess[process] ?? null
  const lastUpdated = lastUpdatedByProcess[process] ?? null

  useEffect(() => {
    let active = true
    let requestActive = false

    const loadLogs = async (initialLoad = false) => {
      if (requestActive) return
      requestActive = true
      if (initialLoad) {
        setLoading(true)
        setError('')
      }
      try {
        const cursor = logCursors.current[process]
        const query = cursor
          ? `?${new URLSearchParams({date: cursor.date, offset: String(cursor.offset)})}`
          : ''
        const result = await api<LogsResponse>(`/superadmin/logs/${process}${query}`, token)
        if (!active) return
        setLogsByProcess(currentLogs => {
          const current = currentLogs[result.process]
          if (!current) return {...currentLogs, [result.process]: result}
          return {
            ...currentLogs,
            [result.process]: {
              ...result,
              date: result.date ?? current.date,
              offset: result.offset ?? current.offset,
              available: result.available || current.available,
              lines: [...current.lines, ...result.lines].slice(-MAX_LOG_LINES),
            },
          }
        })
        if (result.available && result.date && result.offset !== null) {
          logCursors.current[result.process] = {date: result.date, offset: result.offset}
        }
        setError('')
        setLastUpdatedByProcess(current => ({...current, [result.process]: new Date()}))
        requestAnimationFrame(() => {
          const output = logOutputRef.current
          if (output && shouldStickToBottom.current) output.scrollTop = output.scrollHeight
        })
      } catch (reason) {
        if (!active) return
        console.error('Could not load bot logs.', reason)
        setError(reason instanceof Error ? reason.message : 'Could not load bot logs.')
      } finally {
        requestActive = false
        if (active && initialLoad) setLoading(false)
      }
    }

    void loadLogs(true)
    const refreshTimer = window.setInterval(() => { void loadLogs() }, LOG_REFRESH_INTERVAL_MS)
    return () => {
      active = false
      window.clearInterval(refreshTimer)
    }
  }, [process, token, refreshKey])

  const refresh = () => setRefreshKey(current => current + 1)
  const updateScrollPin = () => {
    const output = logOutputRef.current
    if (!output) return
    shouldStickToBottom.current = output.scrollHeight - output.scrollTop - output.clientHeight < 48
  }

  const logLineClasses = logs ? getLogLineClasses(logs.lines) : []

  return <section className="superadmin-logs-panel">
    <ErrorAlert message={error} className="page-alert"/>
    <div className="logs-toolbar">
      <button type="button" className="back-button" onClick={refresh}><Icon name="spark" size={16}/> Refresh logs</button>
      <span>{logs?.date ? `Log date ${logs.date}` : ''} · Live refresh every 2 seconds{lastUpdated ? ` · Updated ${lastUpdated.toLocaleTimeString()}` : ''}</span>
    </div>
    {loading && !logs ? <div className="loading-state"><span className="spinner"/> Loading logs…</div> : logs?.available
      ? <pre ref={logOutputRef} onScroll={updateScrollPin} className="bot-log-output">{logs.lines.map((line, index) => <span className={`bot-log-line ${logLineClasses[index]}`} key={`${index}-${line}`}>{line}</span>)}</pre>
      : <div className="empty-state logs-empty"><span className="empty-icon"><Icon name="spark" size={24}/></span><h3>No log file available</h3><p>Start the bot process or check the configured bot log directory.</p></div>}
  </section>
}
