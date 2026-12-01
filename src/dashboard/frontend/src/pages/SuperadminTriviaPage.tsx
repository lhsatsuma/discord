import { useCallback, useEffect, useState } from 'react'
import { ConfirmationModal } from '../components/ConfirmationModal'
import { FeedbackModal } from '../components/FeedbackModal'
import { Icon } from '../components/Icon'
import { PageHeading } from '../components/PageHeading'
import { api } from '../lib/api'

type PendingCategory = { id: string; created_by: string; created_at: string; locale: string; short_description: string; description: string }
type PendingAlternative = { id: string; description: string; correct_answer: boolean }
type PendingQuestion = {
  id: string
  created_by: string
  created_at: string
  question: string
  difficulty: number
  explanation: string | null
  category: { id: string; locale: string; description: string; approved: boolean } | null
  alternatives: PendingAlternative[]
}
type PendingHangmanWord = {
  id: string
  created_by: string
  created_at: string
  word: string
  difficulty: number
  category: { id: string; locale: string; description: string; approved: boolean } | null
  hints: { position: number; hint: string }[]
}
type Pagination = { current_page: number; last_page: number; per_page: number; total: number }
type QueueKey = 'categories' | 'questions' | 'words'
type ReviewKind = 'category' | 'question' | 'word'
type ReviewQueue = {
  categories: PendingCategory[]
  questions: PendingQuestion[]
  words: PendingHangmanWord[]
  categories_pagination: Pagination
  questions_pagination: Pagination
  words_pagination: Pagination
}
type Props = { token: string }
type PendingRejection = { kind: ReviewKind; id: string; label: string } | null

const PAGE_SIZE = 20
const emptyPagination: Pagination = { current_page: 1, last_page: 1, per_page: PAGE_SIZE, total: 0 }
const queueInfo: Record<QueueKey, { title: string; description: string; icon: 'grid' | 'spark' | 'hello'; kind: ReviewKind }> = {
  categories: { title: 'Game Categories', description: 'Shared categories used by Trivia and Hangman.', icon: 'grid', kind: 'category' },
  questions: { title: 'Trivia Questions', description: 'Questions and answer alternatives submitted for review.', icon: 'spark', kind: 'question' },
  words: { title: 'Hangman Words', description: 'Words and hints submitted for review.', icon: 'hello', kind: 'word' },
}

function PaginationControls({ pagination, disabled, onPageChange }: { pagination: Pagination; disabled: boolean; onPageChange: (page: number) => void }) {
  if (pagination.total <= pagination.per_page) return null
  return <nav className="trivia-review-pagination" aria-label="Submission pages">
    <button type="button" className="back-button" disabled={disabled || pagination.current_page <= 1} onClick={() => onPageChange(pagination.current_page - 1)}>Previous</button>
    <span>Page {pagination.current_page} of {pagination.last_page} · {pagination.total} total</span>
    <button type="button" className="back-button" disabled={disabled || pagination.current_page >= pagination.last_page} onClick={() => onPageChange(pagination.current_page + 1)}>Next</button>
  </nav>
}

const PAGE_SIZE = 20
const emptyPagination: Pagination = { current_page: 1, last_page: 1, per_page: PAGE_SIZE, total: 0 }

function PaginationControls({ pagination, disabled, onPageChange }: { pagination: Pagination; disabled: boolean; onPageChange: (page: number) => void }) {
  if (pagination.total <= pagination.per_page) return null
  return <nav className="trivia-review-pagination" aria-label="Submission pages">
    <button type="button" className="back-button" disabled={disabled || pagination.current_page <= 1} onClick={() => onPageChange(pagination.current_page - 1)}>Previous</button>
    <span>Page {pagination.current_page} of {pagination.last_page} · {pagination.total} total</span>
    <button type="button" className="back-button" disabled={disabled || pagination.current_page >= pagination.last_page} onClick={() => onPageChange(pagination.current_page + 1)}>Next</button>
  </nav>
}

export function SuperadminTriviaPage({ token }: Props) {
  const [queue, setQueue] = useState<ReviewQueue>({
    categories: [], questions: [], words: [],
    categories_pagination: emptyPagination,
    questions_pagination: emptyPagination,
    words_pagination: emptyPagination,
  })
  const [categoryPage, setCategoryPage] = useState(1)
  const [questionPage, setQuestionPage] = useState(1)
  const [wordPage, setWordPage] = useState(1)
  const [selectedQueue, setSelectedQueue] = useState<QueueKey | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; title: string; message: string } | null>(null)
  const [rejecting, setRejecting] = useState<PendingRejection>(null)
  const [confirmBulk, setConfirmBulk] = useState<'approve' | 'reject' | null>(null)

  const refresh = useCallback(() => {
    setLoading(true)
    api<ReviewQueue>(`/superadmin/games/review?category_page=${categoryPage}&question_page=${questionPage}&word_page=${wordPage}&per_page=${PAGE_SIZE}`, token)
      .then(setQueue)
      .catch(reason => {
        console.error('Could not load game approval queues.', reason)
        setFeedback({ kind: 'error', title: 'Could not load game submissions', message: reason instanceof Error ? reason.message : 'Could not load game submissions.' })
      })
      .finally(() => setLoading(false))
  }, [token, categoryPage, questionPage, wordPage])

  useEffect(() => { refresh() }, [refresh])

  useEffect(() => {
    if (loading) return
    if (queue.categories.length === 0 && queue.categories_pagination.total > 0 && categoryPage > 1) setCategoryPage(page => page - 1)
    if (queue.questions.length === 0 && queue.questions_pagination.total > 0 && questionPage > 1) setQuestionPage(page => page - 1)
    if (queue.words.length === 0 && queue.words_pagination.total > 0 && wordPage > 1) setWordPage(page => page - 1)
  }, [loading, queue, categoryPage, questionPage, wordPage])

  const reviewPath = (kind: ReviewKind, id: string) => kind === 'word'
    ? `/superadmin/hangman/words/${id}`
    : `/superadmin/${kind === 'category' ? 'games/categories' : 'trivia/questions'}/${id}`

  const update = async (kind: ReviewKind, id: string, action: 'approve' | 'reject') => {
    setBusy(`${kind}:${id}`)
    setFeedback(null)
    try {
      await api(reviewPath(kind, id) + (action === 'approve' ? '/approve' : ''), token, { method: action === 'approve' ? 'POST' : 'DELETE' })
      const label = kind === 'category' ? 'Game category' : kind === 'word' ? 'Hangman word' : 'Trivia question'
      setFeedback({ kind: 'success', title: `${label} ${action === 'approve' ? 'approved' : 'rejected'}`, message: `${label} ${action === 'approve' ? 'approved' : 'rejected'} successfully.` })
      setRejecting(null)
      refresh()
    } catch (reason) {
      console.error(`Could not ${action} ${kind}.`, reason)
      setFeedback({ kind: 'error', title: `Could not ${action} submission`, message: reason instanceof Error ? reason.message : `Could not ${action} submission.` })
    } finally {
      setBusy('')
    }
  }

  const runBulkAction = async () => {
    if (!selectedQueue || !confirmBulk) return
    const action = confirmBulk
    const kind = queueInfo[selectedQueue].kind
    const items = queue[selectedQueue]
    if (items.length === 0) return

    setBusy(`all-${action}`)
    setFeedback(null)
    setConfirmBulk(null)
    const results = await Promise.allSettled(items.map(item => {
      const approve = action === 'approve'
      return api(reviewPath(kind, item.id) + (approve ? '/approve' : ''), token, { method: approve ? 'POST' : 'DELETE' })
    }))
    const completed = results.filter(result => result.status === 'fulfilled').length
    const failed = items.length - completed
    const title = queueInfo[selectedQueue].title
    if (completed > 0) {
      setFeedback({ kind: 'success', title: `${title} ${action} complete`, message: failed === 0
        ? `All ${completed} records on this page were ${action === 'approve' ? 'approved' : 'rejected'}.`
        : `${completed} records were ${action === 'approve' ? 'approved' : 'rejected'}; ${failed} remain pending.` })
    } else {
      setFeedback({ kind: 'error', title: `No ${title.toLowerCase()} were ${action === 'approve' ? 'approved' : 'rejected'}`, message: action === 'approve' ? 'Check that related categories are approved and each submission is valid.' : 'Refresh the page and try again.' })
    }
    setBusy('')
    refresh()
  }

  const setPageForQueue = (key: QueueKey, page: number) => {
    if (key === 'categories') setCategoryPage(page)
    else if (key === 'questions') setQuestionPage(page)
    else setWordPage(page)
  }

  const pendingCount = queue.categories_pagination.total + queue.questions_pagination.total + queue.words_pagination.total
  const interactionDisabled = busy !== '' || loading
  const selectedInfo = selectedQueue ? queueInfo[selectedQueue] : null
  const selectedItems = selectedQueue ? queue[selectedQueue] : []
  const selectedPagination = selectedQueue ? queue[`${selectedQueue}_pagination`] : null
  const selectedPage = selectedQueue === 'categories' ? categoryPage : selectedQueue === 'questions' ? questionPage : wordPage

  return <div className="superadmin-trivia-page">
    <PageHeading eyebrow="SYSTEM SUPERADMIN" title={<>Games Review<span className="heading-period">.</span></>} description="Choose a game content queue and review submissions from server administrators." action={<button type="button" className="back-button" onClick={refresh}><Icon name="spark" size={16}/> Refresh</button>}/>
    {feedback && <FeedbackModal {...feedback} onClose={() => setFeedback(null)}/>}
    <div className="section-topline"><span className="section-title">Pending approvals</span><span className="section-hint">{pendingCount} waiting for review</span></div>

    {!selectedQueue ? <>
      {loading && pendingCount === 0 ? <div className="loading-state"><span className="spinner"/> Loading game submissions…</div> : <div className="server-grid games-review-grid">
        {(Object.keys(queueInfo) as QueueKey[]).map((key, index) => {
          const info = queueInfo[key]
          const count = queue[`${key}_pagination`].total
          return <button className="server-card" type="button" key={key} onClick={() => setSelectedQueue(key)}>
            <span className={`server-avatar tint-${index}`}><Icon name={info.icon} size={20}/></span>
            <span className="server-details"><b>{info.title}</b><small>{info.description}</small><small>{count} pending approval{count === 1 ? '' : 's'}</small></span>
            <span className="server-arrow"><Icon name="arrow" size={17}/></span>
          </button>
        })}
      </div>}
    </> : <>
      <div className="trivia-review-toolbar">
        <button type="button" className="back-button" disabled={busy !== ''} onClick={() => setSelectedQueue(null)}><Icon name="back" size={16}/> All review queues</button>
        <div className="trivia-review-question-tools">
          {selectedPagination && <PaginationControls pagination={selectedPagination} disabled={interactionDisabled} onPageChange={page => setPageForQueue(selectedQueue, page)}/>}
          {selectedItems.length > 0 && <div className="trivia-review-bulk-actions">
            <button type="button" className="approve-all-button" disabled={interactionDisabled} onClick={() => setConfirmBulk('approve')}><Icon name="check" size={15}/> Approve all ({selectedItems.length})</button>
            <button type="button" className="reject-all-button" disabled={interactionDisabled} onClick={() => setConfirmBulk('reject')}>Reject all ({selectedItems.length})</button>
          </div>}
        </div>
      </div>
      <section className="trivia-review-section">
        <div className="trivia-review-section-heading"><div><h2>{selectedInfo?.title}</h2><span className="section-hint">Page {selectedPage} · actions apply to this page only</span></div></div>
        {loading ? <div className="loading-state"><span className="spinner"/> Loading pending approvals…</div> : selectedItems.length === 0
          ? <div className="empty-state"><span className="empty-icon"><Icon name="check" size={24}/></span><h3>No pending approvals</h3><p>There are no records in this queue on this page.</p></div>
          : <div className="trivia-review-list">
            {selectedQueue === 'categories' && queue.categories.map(category => <section className="settings-card trivia-review-card" key={category.id}>
              <div className="trivia-review-title"><div><small>NEW GAME CATEGORY · {category.locale}</small><h2>{category.description}</h2></div><span className="review-kind">Game category</span></div>
              <dl className="trivia-review-meta"><div><dt>Short name</dt><dd>{category.short_description}</dd></div><div><dt>Submission ID</dt><dd>{category.id}</dd></div><div><dt>Submitted by</dt><dd>{category.created_by}</dd></div></dl>
              <div className="trivia-review-actions"><button type="button" className="save-button" disabled={interactionDisabled} onClick={() => { void update('category', category.id, 'approve') }}>{busy === `category:${category.id}` ? 'Approving…' : 'Approve category'}</button><button type="button" className="danger-button" disabled={interactionDisabled} onClick={() => setRejecting({ kind: 'category', id: category.id, label: category.description })}>Reject</button></div>
            </section>)}
            {selectedQueue === 'questions' && queue.questions.map(question => <section className="settings-card trivia-review-card" key={question.id}>
              <div className="trivia-review-title"><div><small>NEW TRIVIA QUESTION · {question.category?.locale || 'Unknown language'} · {['', 'Easy', 'Medium', 'Hard'][question.difficulty] || `Level ${question.difficulty}`}</small><h2>{question.question}</h2></div><span className="review-kind">Trivia question</span></div>
              <p className="trivia-review-category">Category: <b>{question.category?.description || 'Missing category'}</b></p>
              <ol className="trivia-review-options">{question.alternatives.map(alternative => <li className={alternative.correct_answer ? 'correct' : ''} key={alternative.id}>{alternative.description}{alternative.correct_answer && <b> · Correct</b>}</li>)}</ol>
              {question.explanation && <p className="trivia-review-explanation"><b>Explanation:</b> {question.explanation}</p>}
              <dl className="trivia-review-meta"><div><dt>Submission ID</dt><dd>{question.id}</dd></div><div><dt>Submitted by</dt><dd>{question.created_by}</dd></div></dl>
              <div className="trivia-review-actions"><button type="button" className="save-button" disabled={interactionDisabled} onClick={() => { void update('question', question.id, 'approve') }}>{busy === `question:${question.id}` ? 'Approving…' : 'Approve question'}</button><button type="button" className="danger-button" disabled={interactionDisabled} onClick={() => setRejecting({ kind: 'question', id: question.id, label: question.question })}>Reject</button></div>
            </section>)}
            {selectedQueue === 'words' && queue.words.map(word => <section className="settings-card trivia-review-card" key={word.id}>
              <div className="trivia-review-title"><div><small>NEW HANGMAN WORD · {word.category?.locale || 'Unknown language'} · {['', 'Easy', 'Medium', 'Hard'][word.difficulty] || `Level ${word.difficulty}`}</small><h2>{word.word}</h2></div><span className="review-kind">Hangman word</span></div>
              <p className="trivia-review-category">Game category: <b>{word.category?.description || 'Missing category'}</b></p>
              <ol className="trivia-review-options">{word.hints.map(hint => <li key={hint.position}>Hint {hint.position}: {hint.hint}</li>)}</ol>
              <dl className="trivia-review-meta"><div><dt>Submission ID</dt><dd>{word.id}</dd></div><div><dt>Submitted by</dt><dd>{word.created_by}</dd></div></dl>
              <div className="trivia-review-actions"><button type="button" className="save-button" disabled={interactionDisabled} onClick={() => { void update('word', word.id, 'approve') }}>{busy === `word:${word.id}` ? 'Approving…' : 'Approve word'}</button><button type="button" className="danger-button" disabled={interactionDisabled} onClick={() => setRejecting({ kind: 'word', id: word.id, label: word.word })}>Reject</button></div>
            </section>)}
          </div>}
      </section>
    </>}

    {rejecting && <ConfirmationModal
      title={`Reject ${rejecting.kind}?`}
      message={`This will permanently delete “${rejecting.label}” and its associated submission data.`}
      confirmLabel="Reject submission"
      busyLabel="Rejecting…"
      busy={busy !== ''}
      onConfirm={() => { void update(rejecting.kind, rejecting.id, 'reject') }}
      onCancel={() => setRejecting(null)}
    />}
    {confirmBulk && selectedQueue && <ConfirmationModal
      title={`${confirmBulk === 'approve' ? 'Approve' : 'Reject'} all ${selectedInfo?.title.toLowerCase()} on this page?`}
      message={confirmBulk === 'approve'
        ? `This will attempt to approve the ${selectedItems.length} records shown on this page. Invalid submissions or submissions with unapproved categories will remain pending.`
        : `This will permanently delete the ${selectedItems.length} records shown on this page. This action cannot be undone.`}
      confirmLabel={`${confirmBulk === 'approve' ? 'Approve' : 'Reject'} page records`}
      busyLabel={confirmBulk === 'approve' ? 'Approving records…' : 'Rejecting records…'}
      busy={busy !== ''}
      onConfirm={() => { void runBulkAction() }}
      onCancel={() => setConfirmBulk(null)}
    />}
    {confirmRejectAll && <ConfirmationModal
      title="Reject all questions on this page?"
      message={`This will permanently delete the ${queue.questions.length} questions currently shown on this page, including their alternatives. This action cannot be undone.`}
      confirmLabel="Reject page questions"
      busyLabel="Rejecting questions…"
      busy={busy === 'all-reject-questions'}
      onConfirm={() => { void rejectAllQuestions() }}
      onCancel={() => setConfirmRejectAll(false)}
    />}
  </div>
}
