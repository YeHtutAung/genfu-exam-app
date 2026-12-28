import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { fetchAllRows } from '../hooks/useStudentReport'
import useAuthStore from '../store/authStore'
import { ResultBadge, ScoreValue } from '../components/admin/AttemptBits'
import Spinner from '../components/ui/Spinner'
import PageTransition from '../components/ui/PageTransition'
import Breadcrumbs from '../components/ui/Breadcrumbs'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import { durationSeconds, formatDuration } from '../lib/attempts'
import { localeFor, useTestTitle } from '../lib/attemptDisplay'
import { useI18n } from '../lib/i18n'

const PAGE_SIZE = 20
const MODES = ['all', 'exam', 'study']
const MODE_LABEL = { all: 'signal.all', exam: 'home.examMode', study: 'home.studyMode' }

// The learner's own finished attempts, newest first. Unfinished attempts are
// left out because their answers are never saved.
export default function History() {
  const { t } = useI18n()
  const userId = useAuthStore(s => s.user?.id)
  const testTitle = useTestTitle()
  const [attempts, setAttempts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [mode, setMode] = useState('all')
  const [testFilter, setTestFilter] = useState('all')
  const [visible, setVisible] = useState(PAGE_SIZE)

  const load = useCallback(async () => {
    if (!userId) return
    setLoading(true)
    setError(false)
    try {
      const [sessions, testsRes] = await Promise.all([
        // Admins can read every session, so always filter by user
        fetchAllRows(() => supabase
          .from('exam_sessions')
          .select('id, test_id, mode, started_at, completed_at, score, passed')
          .eq('user_id', userId)
          .not('completed_at', 'is', null)
          .order('completed_at', { ascending: false })
          .order('id')),
        supabase.from('tests').select('id, test_number, title_jp, title_en, title_my, pass_score, total_points').order('test_number'),
      ])
      if (testsRes.error) throw testsRes.error
      const tests = new Map(testsRes.data.map(test => [test.id, test]))
      // Learners cannot read disabled tests, so `test` is null for those
      setAttempts(sessions.map(s => ({ ...s, finished: true, test: tests.get(s.test_id) ?? null })))
    } catch (err) {
      console.error('History:', err)
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => { load() }, [load])

  const tests = useMemo(() => {
    const byId = new Map(attempts.filter(a => a.test).map(a => [a.test_id, a.test]))
    return [...byId.values()].sort((a, b) => a.test_number - b.test_number)
  }, [attempts])

  const filtered = attempts.filter(a =>
    (mode === 'all' || a.mode === mode) && (testFilter === 'all' || a.test_id === testFilter))

  return (
    <PageTransition>
      <div className="min-h-screen bg-bg px-3 py-6 sm:px-4 sm:py-8">
        <main className="mx-auto max-w-3xl">
          <Breadcrumbs items={[{ label: t('history.title') }]} />
          <h1 className="text-2xl font-bold text-text-primary sm:text-3xl">{t('history.title')}</h1>
          <p className="mt-2 text-sm leading-relaxed text-text-secondary">{t('history.description')}</p>

          {loading ? (
            <div className="flex justify-center py-16"><Spinner /></div>
          ) : error ? (
            <Card className="mt-6 p-6 text-center">
              <p role="alert" className="text-sm text-text-primary">{t('history.loadError')}</p>
              <Button onClick={load} size="sm" className="mt-4">{t('history.retry')}</Button>
            </Card>
          ) : attempts.length === 0 ? (
            <Card className="mt-6 p-6 text-center">
              <h2 className="text-base font-semibold text-text-primary">{t('student.noAttempts')}</h2>
              <p className="mt-1 text-sm text-text-secondary">{t('history.emptyDetail')}</p>
              <Button as={Link} to="/" size="sm" className="mt-4">{t('common.backHome')}</Button>
            </Card>
          ) : (
            <>
              <div className="mt-6 flex flex-wrap items-center gap-2">
                {MODES.map(key => (
                  <Button
                    key={key}
                    onClick={() => { setMode(key); setVisible(PAGE_SIZE) }}
                    aria-pressed={mode === key}
                    variant={mode === key ? 'primary' : 'outline'}
                    size="sm"
                    className="rounded-full"
                  >
                    {t(MODE_LABEL[key])}
                  </Button>
                ))}
                {tests.length > 1 && (
                  <select
                    value={testFilter}
                    onChange={e => { setTestFilter(e.target.value); setVisible(PAGE_SIZE) }}
                    aria-label={t('signal.tableTest')}
                    className="min-h-10 min-w-0 max-w-full rounded-full border border-theme-border bg-surface px-3 text-sm text-text-primary"
                  >
                    <option value="all">{t('student.allTests')}</option>
                    {tests.map(test => <option key={test.id} value={test.id}>{testTitle(test)}</option>)}
                  </select>
                )}
              </div>

              {filtered.length === 0 && (
                <p className="py-10 text-center text-sm text-text-secondary">{t('history.noneMatch')}</p>
              )}

              <ul className="mt-4 space-y-3">
                {filtered.slice(0, visible).map(attempt => (
                  <li key={attempt.id}><AttemptCard attempt={attempt} /></li>
                ))}
              </ul>

              {filtered.length > visible && (
                <Button onClick={() => setVisible(n => n + PAGE_SIZE)} variant="outline" className="mt-4 w-full">
                  {t('history.showMore', { count: filtered.length - visible })}
                </Button>
              )}
            </>
          )}
        </main>
      </div>
    </PageTransition>
  )
}

function AttemptCard({ attempt }) {
  const { t, language } = useI18n()
  const testTitle = useTestTitle()
  const { test } = attempt
  const isExam = attempt.mode === 'exam'
  const date = new Date(attempt.completed_at).toLocaleString(localeFor(language), { dateStyle: 'medium', timeStyle: 'short' })
  const linkProps = test && {
    as: Link,
    to: isExam ? `/results/${attempt.id}` : `/study/${attempt.test_id}/summary/${attempt.id}`,
  }

  return (
    <Card {...linkProps} className={`block ${test ? 'transition-colors hover:border-primary/40' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold text-text-primary">{test ? testTitle(test) : t('history.testUnavailable')}</p>
          <p className="num mt-0.5 text-xs text-text-secondary">{date} · {t(MODE_LABEL[attempt.mode])}</p>
        </div>
        <span className="shrink-0"><ResultBadge attempt={attempt} /></span>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-secondary">
        <span>
          {t('student.score')}: <ScoreValue score={attempt.score} passScore={test?.pass_score} />
          {test && <span className="num">/{test.total_points}</span>}
        </span>
        {isExam && (
          <span>{t('student.timeTaken')}: <span className="num text-text-primary">{formatDuration(durationSeconds(attempt))}</span></span>
        )}
        {test
          ? <span className="ml-auto font-semibold text-primary">{t('student.view')} →</span>
          : <span>{t('history.testUnavailableDetail')}</span>}
      </div>
    </Card>
  )
}
