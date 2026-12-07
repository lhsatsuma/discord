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
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ErrorAlert } from '../components/ErrorAlert'
import { FeedbackModal } from '../components/FeedbackModal'
import { Icon } from '../components/Icon'
import { PageHeading } from '../components/PageHeading'
import { api } from '../lib/api'
import type { LocaleCode, TriviaCategory } from '../types/dashboard'

type Props = { token: string; onBack: () => void; mode?: 'all' | 'categories' | 'trivia' | 'hangman' }
type SubmissionFeedback = { kind: 'success' | 'error'; title: string; message: string }
type Difficulty = 'easy' | 'medium' | 'hard'
type QuestionInput = {
  category: string
  difficulty: Difficulty
  question: string
  alternatives: string[]
  correctIndex: number
  explanation: string
}
type HangmanWordInput = { category: string; difficulty: Difficulty; word: string; hints: string[] }
const blankQuestion = (): QuestionInput => ({ category: '', difficulty: 'easy', question: '', alternatives: ['', ''], correctIndex: 0, explanation: '' })
const blankHangmanWord = (): HangmanWordInput => ({ category: '', difficulty: 'easy', word: '', hints: [''] })

export function TriviaContentPage({ token, onBack, mode = 'all' }: Props) {
  const [categories, setCategories] = useState<TriviaCategory[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState<SubmissionFeedback | null>(null)
  const [categoryLocale, setCategoryLocale] = useState<LocaleCode>('en-US')
  const [shortDescription, setShortDescription] = useState('')
  const [categoryDescription, setCategoryDescription] = useState('')
  const [question, setQuestion] = useState<QuestionInput>(blankQuestion)
  const [importQuestions, setImportQuestions] = useState<unknown[] | null>(null)
  const [hangmanWord, setHangmanWord] = useState<HangmanWordInput>(blankHangmanWord)
  const [importWords, setImportWords] = useState<unknown[] | null>(null)

  const loadCategories = useCallback(() => {
    setCategories([])
    setLoading(true)
    setError('')
    api<{ categories: TriviaCategory[] }>('/games/submission-categories', token)
      .then(result => setCategories(result.categories))
      .catch(reason => {
        console.error('Could not load trivia categories for submissions.', reason)
        setError(reason instanceof Error ? reason.message : 'Could not load trivia categories.')
      })
      .finally(() => setLoading(false))
  }, [token])

  useEffect(() => { loadCategories() }, [loadCategories])

  const submitCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    setFeedback(null)
    try {
      const result = await api<{ category: { id: string; description: string; locale: string } }>('/games/categories', token, {
        method: 'POST',
        body: JSON.stringify({ locale: categoryLocale, short_description: shortDescription, description: categoryDescription }),
      })
      setFeedback({ kind: 'success', title: 'Category submitted', message: `“${result.category.description}” was submitted for superadmin approval. Submission ID: ${result.category.id}` })
      setShortDescription('')
      setCategoryDescription('')
      loadCategories()
    } catch (reason) {
      console.error('Could not submit trivia category.', reason)
      setFeedback({ kind: 'error', title: 'Category submission failed', message: reason instanceof Error ? reason.message : 'Could not submit trivia category.' })
    } finally {
      setSubmitting(false)
    }
  }

  const submitQuestion = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    setFeedback(null)
    try {
      const correct = question.alternatives[question.correctIndex]
      const incorrects = question.alternatives.filter((_, index) => index !== question.correctIndex)
      await api('/trivia/questions', token, { method: 'POST', body: JSON.stringify({
        category: question.category,
        difficulty: question.difficulty,
        question: question.question,
        correct,
        incorrects,
        explanation: question.explanation,
      }) })
      setFeedback({ kind: 'success', title: 'Question submitted', message: 'The question and its alternatives were submitted for superadmin approval.' })
      setQuestion(blankQuestion())
    } catch (reason) {
      console.error('Could not submit trivia question.', reason)
      setFeedback({ kind: 'error', title: 'Question submission failed', message: reason instanceof Error ? reason.message : 'Could not submit trivia question.' })
    } finally {
      setSubmitting(false)
    }
  }

  const selectImportFile = async (file?: File) => {
    setImportQuestions(null)
    setError('')
    setFeedback(null)
    if (!file) return
    try {
      const parsed: unknown = JSON.parse(await file.text())
      if (!Array.isArray(parsed)) throw new Error('The JSON file must contain an array of questions.')
      if (parsed.length < 1 || parsed.length > 100) throw new Error('Import between 1 and 100 questions at a time.')
      setImportQuestions(parsed)
    } catch (reason) {
      console.error('Could not read trivia JSON file.', reason)
      setFeedback({ kind: 'error', title: 'Could not read JSON file', message: reason instanceof Error ? reason.message : 'Could not read this JSON file.' })
    }
  }

  const submitImport = async () => {
    if (!importQuestions) return
    setSubmitting(true)
    setError('')
    setFeedback(null)
    try {
      const result = await api<{ submitted: number }>('/trivia/questions/import', token, {
        method: 'POST',
        body: JSON.stringify({ questions: importQuestions }),
      })
      setFeedback({ kind: 'success', title: 'Questions submitted', message: `${result.submitted} question(s) and their alternatives were submitted for superadmin approval.` })
      setImportQuestions(null)
      const input = document.getElementById('trivia-json-file') as HTMLInputElement | null
      if (input) input.value = ''
    } catch (reason) {
      console.error('Could not import trivia questions.', reason)
      setFeedback({ kind: 'error', title: 'Import failed', message: reason instanceof Error ? reason.message : 'Could not import trivia questions.' })
    } finally {
      setSubmitting(false)
    }
  }

  const submitHangmanWord = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    setFeedback(null)
    try {
      await api('/hangman/words', token, { method: 'POST', body: JSON.stringify(hangmanWord) })
      setFeedback({ kind: 'success', title: 'Hangman word submitted', message: 'The word and its hints were submitted for superadmin approval.' })
      setHangmanWord(blankHangmanWord())
    } catch (reason) {
      console.error('Could not submit Hangman word.', reason)
      setFeedback({ kind: 'error', title: 'Hangman submission failed', message: reason instanceof Error ? reason.message : 'Could not submit Hangman word.' })
    } finally {
      setSubmitting(false)
    }
  }

  const selectWordImportFile = async (file?: File) => {
    setImportWords(null)
    setError('')
    setFeedback(null)
    if (!file) return
    try {
      const parsed: unknown = JSON.parse(await file.text())
      if (!Array.isArray(parsed)) throw new Error('The JSON file must contain an array of Hangman words.')
      if (parsed.length < 1 || parsed.length > 100) throw new Error('Import between 1 and 100 words at a time.')
      setImportWords(parsed)
    } catch (reason) {
      console.error('Could not read Hangman JSON file.', reason)
      setFeedback({ kind: 'error', title: 'Could not read JSON file', message: reason instanceof Error ? reason.message : 'Could not read this JSON file.' })
    }
  }

  const submitWordImport = async () => {
    if (!importWords) return
    setSubmitting(true)
    setError('')
    setFeedback(null)
    try {
      const result = await api<{ submitted: number }>('/hangman/words/import', token, { method: 'POST', body: JSON.stringify({ words: importWords }) })
      setFeedback({ kind: 'success', title: 'Hangman words submitted', message: `${result.submitted} word(s) and their hints were submitted for superadmin approval.` })
      setImportWords(null)
      const input = document.getElementById('hangman-json-file') as HTMLInputElement | null
      if (input) input.value = ''
    } catch (reason) {
      console.error('Could not import Hangman words.', reason)
      setFeedback({ kind: 'error', title: 'Import failed', message: reason instanceof Error ? reason.message : 'Could not import Hangman words.' })
    } finally {
      setSubmitting(false)
    }
  }

  const updateHangmanHint = (index: number, value: string) => {
    const hints = [...hangmanWord.hints]
    hints[index] = value
    setHangmanWord(current => ({ ...current, hints }))
  }

  const addHangmanHint = () => setHangmanWord(current => current.hints.length >= 4 ? current : { ...current, hints: [...current.hints, ''] })
  const removeHangmanHint = (index: number) => setHangmanWord(current => current.hints.length <= 1 ? current : { ...current, hints: current.hints.filter((_, hintIndex) => hintIndex !== index) })

  const updateAlternative = (index: number, value: string) => {
    const alternatives = [...question.alternatives]
    alternatives[index] = value
    setQuestion(current => ({ ...current, alternatives }))
  }

  const addAlternative = () => setQuestion(current => current.alternatives.length >= 23 ? current : { ...current, alternatives: [...current.alternatives, ''] })
  const removeAlternative = (index: number) => setQuestion(current => {
    if (current.alternatives.length <= 2) return current
    const alternatives = current.alternatives.filter((_, alternativeIndex) => alternativeIndex !== index)
    const correctIndex = index === current.correctIndex ? 0 : index < current.correctIndex ? current.correctIndex - 1 : current.correctIndex
    return { ...current, alternatives, correctIndex }
  })

  return <div className="trivia-content-page">
    <PageHeading eyebrow={mode === 'hangman' ? 'HANGMAN SUBMISSIONS' : mode === 'trivia' ? 'TRIVIA SUBMISSIONS' : 'GAME SUBMISSIONS'} title={<>{mode === 'hangman' ? 'Hangman Words' : mode === 'trivia' ? 'Trivia Questions' : mode === 'categories' ? 'Game Categories' : 'Create game content'}<span className="heading-period">.</span></>} description={mode === 'hangman' ? 'Submit Hangman words and up to four hints for review by the system superadmin.' : mode === 'trivia' ? 'Submit Trivia questions for review by the system superadmin.' : mode === 'categories' ? 'Create shared categories for Trivia and Hangman.' : 'Submit shared game categories, Trivia questions, and Hangman words for review by the system superadmin.'} action={<button type="button" className="back-button" onClick={onBack}><Icon name="back" size={16}/> Back to games</button>}/>
    <ErrorAlert message={error} className="page-alert"/>


    {(mode === 'all' || mode === 'categories') && <section className="settings-card">
      <div className="card-heading"><span className="card-icon violet"><Icon name="spark"/></span><div><h2>Create a game category</h2><p>Game categories can be used by Trivia and Hangman. New categories stay unavailable until approved.</p></div></div>
      <form className="card-fields" onSubmit={event => { void submitCategory(event) }}>
        <div className="field-row">
          <label className="field"><span>Language</span><select value={categoryLocale} onChange={event => setCategoryLocale(event.target.value as LocaleCode)}><option value="en-US">English (United States)</option><option value="pt-BR">Portuguese (Brazil)</option></select></label>
          <label className="field"><span>Short name</span><input required maxLength={30} value={shortDescription} onChange={event => setShortDescription(event.target.value)} placeholder="technology"/><small>Up to 30 characters.</small></label>
        </div>
        <label className="field"><span>Game category name</span><input required maxLength={80} value={categoryDescription} onChange={event => setCategoryDescription(event.target.value)} placeholder="Technology"/></label>
        <button className="save-button" type="submit" disabled={submitting}>{submitting ? 'Submitting…' : 'Submit category for approval'}</button>
      </form>
    </section>}

    {(mode === 'all' || mode === 'hangman') && <section className="settings-card">
      <div className="card-heading"><span className="card-icon violet"><Icon name="spark"/></span><div><h2>Create a Hangman word</h2><p>Add between one and four hints. Submissions remain unavailable until a superadmin approves them.</p></div></div>
      <form className="card-fields" onSubmit={event => { void submitHangmanWord(event) }}>
        {categories.length > 0 ? <label className="field"><span>Game category</span><select required value={hangmanWord.category} onChange={event => setHangmanWord(current => ({ ...current, category: event.target.value }))}><option value="">Select a category</option>{categories.map(item => <option value={item.id} key={item.id}>{item.description} ({item.locale}){item.approved ? '' : ' — Pending superadmin approval'}</option>)}</select></label> : <p className="trivia-categories-empty">{loading ? 'Loading categories…' : 'No categories are available. Submit a category above or ask a superadmin to approve one.'}</p>}
        <label className="field"><span>Difficulty</span><select value={hangmanWord.difficulty} onChange={event => setHangmanWord(current => ({ ...current, difficulty: event.target.value as Difficulty }))}><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></label>
        <label className="field"><span>Word</span><input required maxLength={255} value={hangmanWord.word} onChange={event => setHangmanWord(current => ({ ...current, word: event.target.value }))}/></label>
        <div className="hangman-hints-list">{hangmanWord.hints.map((value, index) => <div className="hangman-hint-row" key={index}>
          <label className="field"><span>Hint {index + 1}</span><textarea required maxLength={1000} rows={2} value={value} onChange={event => updateHangmanHint(index, event.target.value)}/></label>
          <button type="button" className="danger-button" disabled={submitting || hangmanWord.hints.length <= 1} onClick={() => removeHangmanHint(index)}>Remove hint</button>
        </div>)}</div>
        <button type="button" className="back-button" disabled={submitting || hangmanWord.hints.length >= 4} onClick={addHangmanHint}>Add hint ({hangmanWord.hints.length}/4)</button>
        <button className="save-button" type="submit" disabled={submitting || categories.length === 0}>{submitting ? 'Submitting…' : 'Submit Hangman word for approval'}</button>
      </form>
    </section>}

    {(mode === 'all' || mode === 'hangman') && <section className="settings-card">
      <div className="card-heading"><span className="card-icon violet"><Icon name="spark"/></span><div><h2>Import Hangman words from JSON</h2><p>Select a JSON file containing up to 20 words, each with one to four hints.</p></div></div>
      <div className="card-fields">
        <label className="field"><span>JSON file</span><input id="hangman-json-file" type="file" accept=".json,application/json" onChange={event => { void selectWordImportFile(event.target.files?.[0]) }}/></label>
        <small>Every word must use an available game category. Imported words remain pending until approved.</small>
        <details className="trivia-json-example"><summary>View the expected JSON structure</summary><pre>{`[
  {
    "category": "game-category-uuid",
    "difficulty": "easy",
    "word": "EXAMPLE",
    "hints": ["Hint one", "Hint two"]
  }
]`}</pre></details>
        {importWords && <div className="trivia-import-ready"><b>{importWords.length} word(s) ready to import.</b><button type="button" className="save-button" disabled={submitting} onClick={() => { void submitWordImport() }}>{submitting ? 'Importing…' : 'Submit for approval'}</button></div>}
      </div>
    </section>}

    {(mode === 'all' || mode === 'trivia') && <section className="settings-card">
      <div className="card-heading"><span className="card-icon violet"><Icon name="spark"/></span><div><h2>Create a question</h2><p>Add between two and 23 alternatives, then choose the correct answer.</p></div></div>
      <form className="card-fields" onSubmit={event => { void submitQuestion(event) }}>
        {categories.length > 0 ? <label className="field"><span>Category</span><select required value={question.category} onChange={event => setQuestion(current => ({ ...current, category: event.target.value }))}><option value="">Select a category</option>{categories.map(category => <option value={category.id} key={category.id}>{category.description} ({category.locale}){category.approved ? '' : ' — Pending superadmin approval'} — {category.id}</option>)}</select></label> : <p className="trivia-categories-empty">{loading ? 'Loading categories…' : 'No categories are available. Submit a category above or ask a superadmin to approve one.'}</p>}
        <label className="field"><span>Difficulty</span><select value={question.difficulty} onChange={event => setQuestion(current => ({ ...current, difficulty: event.target.value as Difficulty }))}><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></label>
        <label className="field"><span>Question</span><textarea required maxLength={4096} rows={3} value={question.question} onChange={event => setQuestion(current => ({ ...current, question: event.target.value }))}/></label>
        <div className="trivia-alternatives-list">{question.alternatives.map((value, index) => <div className="trivia-alternative-row" key={index}>
          <label className="field"><span>Alternative {index + 1}</span><input required maxLength={255} value={value} onChange={event => updateAlternative(index, event.target.value)}/></label>
          <label className="trivia-correct-toggle"><input type="radio" name="trivia-correct-alternative" checked={question.correctIndex === index} onChange={() => setQuestion(current => ({ ...current, correctIndex: index }))}/> Correct answer</label>
          <button type="button" className="danger-button" disabled={submitting || question.alternatives.length <= 2} onClick={() => removeAlternative(index)}>Remove alternative</button>
        </div>)}</div>
        <button type="button" className="back-button" disabled={submitting || question.alternatives.length >= 23} onClick={addAlternative}>Add alternative ({question.alternatives.length}/23)</button>
        <label className="field"><span>Explanation</span><textarea maxLength={1024} rows={3} value={question.explanation} onChange={event => setQuestion(current => ({ ...current, explanation: event.target.value }))}/></label>
        <button className="save-button" type="submit" disabled={submitting || categories.length === 0}>{submitting ? 'Submitting…' : 'Submit question for approval'}</button>
      </form>
    </section>}

    {(mode === 'all' || mode === 'trivia') && <section className="settings-card">
      <div className="card-heading"><span className="card-icon violet"><Icon name="spark"/></span><div><h2>Import questions from JSON</h2><p>Select a JSON file containing up to 100 questions in the documented format.</p></div></div>
      <div className="card-fields">
        <label className="field"><span>JSON file</span><input id="trivia-json-file" type="file" accept=".json,application/json" onChange={event => { void selectImportFile(event.target.files?.[0]) }}/></label>
        <small>Every category ID must belong to an approved category. All imported questions remain pending until approved.</small>
        <details className="trivia-json-example"><summary>View the expected JSON structure</summary><pre>{`[
  {
    "category": "approved-category-uuid",
    "difficulty": "easy",
    "question": "Question text",
    "correct": "Correct alternative",
    "incorrects": ["Wrong answer 1", "Wrong answer 2"],
    "explanation": "Optional explanation"
  }
]`}</pre></details>
        {importQuestions && <div className="trivia-import-ready"><b>{importQuestions.length} question(s) ready to import.</b><button type="button" className="save-button" disabled={submitting} onClick={() => { void submitImport() }}>{submitting ? 'Importing…' : 'Submit for approval'}</button></div>}
      </div>
    </section>}
    {feedback && <FeedbackModal kind={feedback.kind} title={feedback.title} message={feedback.message} onClose={() => setFeedback(null)}/>}
  </div>
}
