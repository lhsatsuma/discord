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
import { ErrorAlert } from '../components/ErrorAlert'
import { PageHeading } from '../components/PageHeading'
import { api } from '../lib/api'
import { TriviaContentPage } from './TriviaContentPage'

type Category = { id: string; locale: 'en-US' | 'pt-BR'; description: string; approved: boolean }
type Word = {
  id: string
  word: string
  difficulty: number
  approved: boolean
  category: Pick<Category, 'id' | 'locale' | 'description' | 'approved'>
  hints: { position: number; hint: string }[]
}
type LibraryResponse = {
  categories: Category[]
  words: { data: Word[]; current_page: number; last_page: number; per_page: number; total: number }
}
type Props = { token: string; isSuperadmin: boolean }

const difficultyLabels: Record<number, string> = { 1: 'Easy', 2: 'Medium', 3: 'Hard' }

export function HangmanWordsPage({ token, isSuperadmin }: Props) {
  const [creating, setCreating] = useState(false)
  const [locale, setLocale] = useState('')
  const [category, setCategory] = useState('')
  const [difficulty, setDifficulty] = useState('')
  const [page, setPage] = useState(1)
  const [categories, setCategories] = useState<Category[]>([])
  const [words, setWords] = useState<Word[]>([])
  const [pagination, setPagination] = useState<LibraryResponse['words'] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let active = true
    const params = new URLSearchParams({ page: String(page) })
    if (locale) params.set('locale', locale)
    if (category) params.set('category', category)
    if (difficulty) params.set('difficulty', difficulty)

    setLoading(true)
    setError('')
    api<LibraryResponse>(`/hangman/library/words?${params.toString()}`, token)
      .then(result => {
        if (!active) return
        setCategories(result.categories)
        setWords(result.words.data)
        setPagination(result.words)
      })
      .catch(reason => {
        if (!active) return
        console.error('Could not load Hangman words.', reason)
        setError(reason instanceof Error ? reason.message : 'Could not load Hangman words.')
      })
      .finally(() => { if (active) setLoading(false) })

    return () => { active = false }
  }, [token, locale, category, difficulty, page, refreshKey])

  const changeFilter = (update: () => void) => {
    update()
    setPage(1)
  }

  if (creating) {
    return <TriviaContentPage token={token} mode="hangman" onBack={() => { setCreating(false); setRefreshKey(value => value + 1) }}/>
  }

  return <div className="trivia-library-page">
    <PageHeading
      eyebrow="GAME CONTENT"
      title={<>Hangman Words<span className="heading-period">.</span></>}
      description="Browse approved Hangman words and review their submission status."
      action={<button type="button" className="save-button" onClick={() => setCreating(true)}>Create Hangman words</button>}
    />
    <ErrorAlert message={error} className="page-alert"/>
    <section className="settings-card trivia-library-filters">
      <div className="field-row">
        <label className="field"><span>Language</span><select value={locale} onChange={event => changeFilter(() => { setLocale(event.target.value); setCategory('') })}><option value="">All languages</option><option value="en-US">English (United States)</option><option value="pt-BR">Português (Brasil)</option></select></label>
        <label className="field"><span>Game category</span><select value={category} onChange={event => changeFilter(() => setCategory(event.target.value))}><option value="">All categories</option>{categories.map(item => <option value={item.id} key={item.id}>{item.description}{item.approved ? '' : ' · Pending approval'}</option>)}</select></label>
        <label className="field"><span>Difficulty</span><select value={difficulty} onChange={event => changeFilter(() => setDifficulty(event.target.value))}><option value="">All difficulties</option>{Object.entries(difficultyLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
      </div>
    </section>
    <section className="trivia-library-questions">
      <div className="section-topline"><span className="section-title">Hangman Words</span><span className="section-hint">{loading ? 'Loading…' : `${pagination?.total ?? 0} words`}</span></div>
      {loading && words.length === 0 ? <div className="loading-state"><span className="spinner"/> Loading Hangman words…</div>
        : words.length > 0 ? <div className="trivia-library-question-list">{words.map(item => <article className="trivia-library-question-row" key={item.id}>
          <div className="trivia-library-question-heading"><div><small>{item.category.locale} · {item.category.description} · {difficultyLabels[item.difficulty] || `Level ${item.difficulty}`}</small><h2>{item.word}</h2></div><span className={`trivia-library-status ${item.approved ? 'approved' : 'pending'}`}>{item.approved ? 'Approved' : 'Pending review'}</span></div>
          {isSuperadmin && <details className="trivia-library-question-details"><summary>Show hints</summary><ol className="trivia-library-alternatives">{item.hints.map(hint => <li key={hint.position}>{hint.hint}</li>)}</ol></details>}
        </article>)}</div> : <div className="empty-state"><h3>No Hangman words found</h3><p>Try changing the language, category, or difficulty filters.</p></div>}
      {pagination && pagination.last_page > 1 && <div className="trivia-library-pagination"><button type="button" className="back-button" disabled={page <= 1 || loading} onClick={() => setPage(value => value - 1)}>Previous</button><span>Page {pagination.current_page} of {pagination.last_page}</span><button type="button" className="back-button" disabled={page >= pagination.last_page || loading} onClick={() => setPage(value => value + 1)}>Next</button></div>}
    </section>
  </div>
}
