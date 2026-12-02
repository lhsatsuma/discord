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
import { Icon } from './Icon'
import { FeedbackModal } from './FeedbackModal'
import { useEffect, useState } from 'react'

type Props = {
  saving: boolean
  saveError: string
  notice: string
  onSave: () => void
}

export function SaveBar({ saving, saveError, notice, onSave }: Props) {
  const [dismissedMessage, setDismissedMessage] = useState('')
  const feedbackMessage = saveError || notice
  useEffect(() => setDismissedMessage(''), [saveError, notice])

  return <div className="save-bar">
    <span><i/> All changes are saved to this server only</span>
    <div className="save-actions">
      <button className="save-button" disabled={saving} onClick={onSave}>
        {saving ? <><span className="button-spinner"/> Saving…</> : <><Icon name="check" size={17}/> Save changes</>}
      </button>
    </div>
    {feedbackMessage && feedbackMessage !== dismissedMessage && <FeedbackModal
      kind={saveError ? 'error' : 'success'}
      title={saveError ? 'Could not save settings' : 'Settings saved'}
      message={feedbackMessage}
      onClose={() => setDismissedMessage(feedbackMessage)}
    />}
  </div>
}
