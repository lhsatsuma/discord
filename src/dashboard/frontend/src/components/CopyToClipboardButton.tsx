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
import { FeedbackModal } from './FeedbackModal'

type Props = { value: string; label?: string; className?: string }

export function CopyToClipboardButton({ value, label = 'Copy', className = '' }: Props) {
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; title: string; message: string } | null>(null)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setFeedback({ kind: 'success', title: 'Copied to clipboard', message: 'The category ID is ready to paste.' })
    } catch (error) {
      console.warn('Could not copy text to the clipboard.', error)
      setFeedback({ kind: 'error', title: 'Could not copy ID', message: 'Clipboard access was denied. You can select and copy the ID manually.' })
    }
  }

  return <>
    <button type="button" className={`copy-to-clipboard-button ${className}`.trim()} onClick={() => { void copy() }} aria-label={`${label}: ${value}`}>
      {label}
    </button>
    {feedback && <FeedbackModal {...feedback} onClose={() => setFeedback(null)}/>}
  </>
}
