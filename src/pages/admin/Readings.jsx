import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { readingsRequest } from '../../lib/api'
import { countReadings, validateFurigana } from '../../lib/furigana'
import { useI18n } from '../../lib/i18n'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import Spinner from '../../components/ui/Spinner'
import useToast from '../../components/ui/useToast'
import { RubyText } from '../../components/ui/FuriganaText'

const LEVELS = [6, 5, 4, 3, 2, 1, 0]
const QUESTION_FIELDS = ['question', 'scenario_context', 'hint']

// Flatten a question into the texts an admin can give readings to.
function entriesFor(question) {
  const entries = []
  for (const name of QUESTION_FIELDS) {
    const original = question[`${name}_jp`]
    if (!original) continue
    entries.push({ key: `${question.id}:${name}`, kind: name, original, markup: question.furigana?.[name] || '' })
  }
  for (const sub of question.sub_questions || []) {
    if (!sub.text_jp) continue
    entries.push({ key: `${question.id}:sub:${sub.id}`, kind: 'sub', subNumber: sub.sub_number, original: sub.text_jp, markup: sub.furigana?.text || '' })
  }
  return entries
}

function buildEdits(questions) {
  const edits = {}
  for (const question of questions) {
    for (const entry of entriesFor(question)) edits[entry.key] = entry.markup || entry.original
  }
  return edits
}

// Text equal to the original (no markers) means "no readings".
function markupValue(value, original) {
  return value && value !== original ? value : null
}

export default function Readings() {
  const { testId } = useParams()
  const { t, field } = useI18n()
  const { showToast } = useToast()
  const [test, setTest] = useState(null)
  const [questions, setQuestions] = useState(null)
  const [edits, setEdits] = useState({})
  const [dirty, setDirty] = useState(false)
  const [level, setLevel] = useState(6)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const [problems, setProblems] = useState([])

  const load = useCallback(async () => {
    setError(null)
    try {
      const [{ data: testRow }, result] = await Promise.all([
        supabase.from('tests').select('id, test_number, title_jp, title_en, title_my').eq('id', testId).single(),
        readingsRequest('load', { testId }),
      ])
      setTest(testRow)
      setQuestions(result.questions)
      setEdits(buildEdits(result.questions))
      setDirty(false)
    } catch (err) {
      setError(err.message)
      setQuestions([])
    }
  }, [testId])

  useEffect(() => { load() }, [load])

  const errorsByKey = useMemo(() => {
    const result = {}
    for (const question of questions || []) {
      for (const entry of entriesFor(question)) {
        const errors = validateFurigana(markupValue(edits[entry.key], entry.original), entry.original)
        if (errors.length) result[entry.key] = errors
      }
    }
    return result
  }, [questions, edits])

  const totals = useMemo(() => {
    let withReadings = 0
    let readings = 0
    for (const question of questions || []) {
      let any = false
      for (const entry of entriesFor(question)) {
        const count = countReadings(markupValue(edits[entry.key], entry.original) || '')
        readings += count
        if (count) any = true
      }
      if (any) withReadings += 1
    }
    return { withReadings, readings }
  }, [questions, edits])

  const handleGenerate = async () => {
    setBusy('generate')
    setError(null)
    setProblems([])
    try {
      const result = await readingsRequest('preview', { testId, level })
      setEdits(buildEdits(result.questions))
      setDirty(true)
      showToast(t('readings.generated'), 'success')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }

  const handleSave = async () => {
    setBusy('save')
    setError(null)
    setProblems([])
    const payload = questions.map(question => {
      const furigana = {}
      for (const name of QUESTION_FIELDS) {
        const original = question[`${name}_jp`]
        const value = original ? markupValue(edits[`${question.id}:${name}`], original) : null
        if (value) furigana[name] = value
      }
      return {
        id: question.id,
        furigana,
        sub_questions: (question.sub_questions || []).map(sub => {
          const value = markupValue(edits[`${question.id}:sub:${sub.id}`], sub.text_jp)
          return { id: sub.id, furigana: value ? { text: value } : null }
        }),
      }
    })
    try {
      await readingsRequest('save', { testId, questions: payload })
      showToast(t('readings.saved'), 'success')
      await load()
    } catch (err) {
      setError(err.message)
      setProblems(err.problems || [])
    } finally {
      setBusy(null)
    }
  }

  const updateEdit = (key, value) => {
    setEdits(current => ({ ...current, [key]: value }))
    setDirty(true)
  }

  if (!questions) {
    return <div className="flex justify-center py-12"><Spinner /></div>
  }

  const hasErrors = Object.keys(errorsByKey).length > 0
  const testTitle = field(test, 'title') || t('home.mockTest', { number: test?.test_number ?? '-' })

  return (
    <div>
      <Link to="/admin/tests" className="text-sm font-semibold text-text-secondary hover:text-text-primary">← {t('readings.back')}</Link>
      <p className="signal-eyebrow mt-4">{testTitle}</p>
      <h1 className="mt-1 text-[28px] font-extrabold tracking-tight text-text-primary">{t('readings.title')}</h1>
      <p className="mt-1 max-w-2xl text-sm text-text-secondary">{t('readings.subtitle')}</p>

      <Card className="mt-6">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-semibold text-text-secondary">
            {t('readings.level')}
            <select
              value={level}
              onChange={event => setLevel(Number(event.target.value))}
              className="rounded-lg border border-theme-border bg-surface px-3 py-2 text-sm text-text-primary"
            >
              {LEVELS.map(value => (
                <option key={value} value={value}>
                  {value === 0 ? t('readings.levelAll') : t('readings.levelGrade', { grade: value })}
                  {value === 6 ? ` (${t('readings.levelRecommended')})` : ''}
                </option>
              ))}
            </select>
          </label>
          <Button onClick={handleGenerate} disabled={!!busy || questions.length === 0} variant="outline">
            {busy === 'generate' ? t('readings.generating') : t('readings.generate')}
          </Button>
          <Button onClick={handleSave} disabled={!!busy || !dirty || hasErrors}>
            {busy === 'save' ? t('readings.saving') : t('readings.save')}
          </Button>
          {dirty && <span className="text-xs font-semibold text-warning">{t('readings.unsaved')}</span>}
        </div>
        <p className="mt-3 text-xs text-text-secondary">
          {t('readings.summary', { questions: totals.withReadings, total: questions.length, readings: totals.readings })}
        </p>
        <p className="mt-1 text-xs text-text-secondary">{t('readings.editHelp')}</p>
      </Card>

      {error && (
        <div className="mt-4 rounded-xl border border-wrong/20 bg-wrong/10 p-3 text-sm text-wrong">
          <p>{t(error)}</p>
          {problems.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-xs">
              {problems.slice(0, 10).map((problem, index) => (
                <li key={index}>
                  {t('common.questionShort')}{problem.questionNumber ?? '?'}
                  {problem.subNumber ? ` (${problem.subNumber})` : ''}: {(problem.errors || [problem.error]).map(key => t(key)).join(', ')}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {questions.length === 0 && !error && (
        <p className="py-12 text-center text-text-secondary">{t('readings.noQuestions')}</p>
      )}

      <div className="mt-6 space-y-3">
        {questions.map(question => (
          <Card key={question.id}>
            <p className="mb-2 text-xs font-bold text-text-secondary">
              {t('common.questionShort')}{question.question_number}
            </p>
            <div className="space-y-4">
              {entriesFor(question).map(entry => (
                <ReadingEditor
                  key={entry.key}
                  label={entryLabel(entry, t)}
                  original={entry.original}
                  value={edits[entry.key] ?? entry.original}
                  errors={errorsByKey[entry.key]}
                  onChange={value => updateEdit(entry.key, value)}
                />
              ))}
            </div>
          </Card>
        ))}
      </div>

      <Glossary />
    </div>
  )
}

function entryLabel(entry, t) {
  if (entry.kind === 'sub') return t('readings.subQuestion', { number: entry.subNumber })
  if (entry.kind === 'hint') return t('readings.hint')
  if (entry.kind === 'scenario_context') return t('readings.scenario')
  return t('readings.questionText')
}

function ReadingEditor({ label, original, value, errors, onChange }) {
  const { t } = useI18n()
  const markup = markupValue(value, original)
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">{label}</p>
      <p className="mt-1 font-jp text-base text-text-primary">
        {markup && !errors ? <RubyText markup={markup} /> : original}
      </p>
      <textarea
        value={value}
        onChange={event => onChange(event.target.value)}
        rows={2}
        spellCheck={false}
        aria-label={label}
        className={`mt-2 w-full rounded-lg border bg-bg px-3 py-2 font-jp text-xs text-text-primary ${errors ? 'border-wrong' : 'border-theme-border'}`}
      />
      {errors && <p className="mt-1 text-xs text-wrong">{errors.map(key => t(key)).join(', ')}</p>}
    </div>
  )
}

function Glossary() {
  const { t } = useI18n()
  const { showToast } = useToast()
  const [entries, setEntries] = useState(null)
  const [term, setTerm] = useState('')
  const [reading, setReading] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    readingsRequest('glossary-list')
      .then(result => setEntries(result.glossary))
      .catch(() => setEntries([]))
  }, [])

  const handleAdd = async event => {
    event.preventDefault()
    setSaving(true)
    try {
      const result = await readingsRequest('glossary-add', { term, reading })
      setEntries(current => [...(current || []).filter(item => item.term !== result.entry.term), result.entry].sort((a, b) => a.term.localeCompare(b.term, 'ja')))
      setTerm('')
      setReading('')
      showToast(t('readings.glossaryAdded'), 'success')
    } catch (err) {
      showToast(t(err.message), 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleRemove = async id => {
    try {
      await readingsRequest('glossary-delete', { id })
      setEntries(current => current.filter(item => item.id !== id))
    } catch (err) {
      showToast(t(err.message), 'error')
    }
  }

  return (
    <Card className="mt-8">
      <h2 className="text-lg font-bold text-text-primary">{t('readings.glossaryTitle')}</h2>
      <p className="mt-1 text-xs text-text-secondary">{t('readings.glossaryHelp')}</p>
      <form onSubmit={handleAdd} className="mt-4 flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-xs font-semibold text-text-secondary">
          {t('readings.term')}
          <input value={term} onChange={event => setTerm(event.target.value)} className="w-40 rounded-lg border border-theme-border bg-surface px-3 py-2 font-jp text-sm text-text-primary" placeholder="空走距離" />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-text-secondary">
          {t('readings.reading')}
          <input value={reading} onChange={event => setReading(event.target.value)} className="w-48 rounded-lg border border-theme-border bg-surface px-3 py-2 font-jp text-sm text-text-primary" placeholder="くうそうきょり" />
        </label>
        <Button type="submit" size="sm" disabled={saving || !term.trim() || !reading.trim()}>{t('readings.add')}</Button>
      </form>
      {entries === null ? (
        <div className="py-4"><Spinner /></div>
      ) : (
        <ul className="mt-4 flex flex-wrap gap-2">
          {entries.map(entry => (
            <li key={entry.id} className="flex items-center gap-2 rounded-full border border-theme-border px-3 py-1 font-jp text-sm text-text-primary">
              <RubyText markup={`{${entry.term}|${entry.reading}}`} />
              <button type="button" onClick={() => handleRemove(entry.id)} className="text-xs text-text-secondary hover:text-wrong" aria-label={t('readings.remove')}>×</button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
