import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import useStudentReport from '../../hooks/useStudentReport'
import ReviewItem from '../../components/exam/ReviewItem'
import { Counts, ResultBadge, ScoreValue } from '../../components/admin/AttemptBits'
import Spinner from '../../components/ui/Spinner'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import { formatDuration, missedBefore, pointsToPass } from '../../lib/attempts'
import { localeFor, useTestTitle } from '../../lib/attemptDisplay'
import { useI18n } from '../../lib/i18n'

const FILTERS = ['all', 'wrong', 'unanswered']

export default function StudentAttempt() {
  const { userId, sessionId } = useParams()
  const { t, language } = useI18n()
  const locale = localeFor(language)
  const testTitle = useTestTitle()
  const { loading, error, data } = useStudentReport(userId)
  const [filter, setFilter] = useState('all')

  const attempt = data?.report.attempts.find(a => a.id === sessionId) || null
  const questions = useMemo(
    () => (attempt && data ? data.report.questionsByTest.get(attempt.test_id) || [] : []),
    [attempt, data]
  )
  const missed = useMemo(() => (attempt && data ? missedBefore(data.report, attempt) : new Set()), [attempt, data])

  const back = <Link to={`/admin/users/${userId}`} className="text-sm font-semibold text-primary hover:underline">← {data?.profile?.email || t('student.backToStudent')}</Link>

  if (loading) return <div className="flex justify-center py-20"><Spinner /></div>
  if (error || !data || !attempt) {
    return (
      <div>
        {back}
        <p className="mt-6 text-sm text-wrong">{t(error || 'student.attemptNotFound')}</p>
      </div>
    )
  }

  const { summary } = attempt
  const statusById = new Map((summary?.items || []).map(item => [item.questionId, item.status]))
  const visible = filter === 'all' ? questions : questions.filter(q => statusById.get(q.id) === filter)
  const gap = attempt.mode === 'exam' ? pointsToPass(attempt.score, attempt.passScore) : null
  const timeLimit = attempt.test?.time_limit

  return (
    <div>
      {back}
      <p className="signal-eyebrow mt-4">{t('student.attemptEyebrow', { order: attempt.order })}</p>
      <h1 className="mt-1 text-[24px] font-extrabold tracking-tight text-text-primary sm:text-[28px]">{testTitle(attempt.test)}</h1>
      <p className="num mt-1 text-sm text-text-secondary">
        {new Date(attempt.started_at).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })} · {attempt.mode === 'exam' ? t('home.examMode') : t('home.studyMode')}
      </p>

      <Card className="mt-5">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
          <div>
            <p className="text-[11px] font-semibold text-text-secondary">{t('student.score')}</p>
            <p className="text-3xl font-extrabold"><ScoreValue score={attempt.score} passScore={attempt.passScore} /><span className="num text-base text-text-secondary">/{attempt.totalPoints}</span></p>
            {gap !== null && <p className="text-xs text-text-secondary">{gap === 0 ? t('student.atPassLine') : t('student.pointsToPass', { count: gap })}</p>}
          </div>
          <div><p className="text-[11px] font-semibold text-text-secondary">{t('student.result')}</p><div className="mt-1"><ResultBadge attempt={attempt} /></div></div>
          <div>
            <p className="text-[11px] font-semibold text-text-secondary">{t('student.timeTaken')}</p>
            <p className="num mt-1 text-lg font-bold text-text-primary">{formatDuration(attempt.duration)}{attempt.mode === 'exam' && timeLimit ? <span className="text-xs font-normal text-text-secondary"> / {formatDuration(timeLimit)}</span> : null}</p>
          </div>
          {summary && (
            <div><p className="text-[11px] font-semibold text-text-secondary">{t('student.answerCounts')}</p><p className="num mt-1 text-sm font-bold"><Counts summary={summary} /></p></div>
          )}
        </div>
        {attempt.scoreMismatch && (
          <p className="mt-4 rounded-lg bg-warning/10 p-3 text-xs text-warning">{t('student.scoreMismatch', { saved: attempt.score, worked: summary.earned })}</p>
        )}
      </Card>

      {!attempt.finished ? (
        <p className="mt-6 text-sm text-text-secondary">{t('student.notFinishedBody')}</p>
      ) : !summary ? (
        <p className="mt-6 text-sm text-text-secondary">{t('student.noAnswersBody')}</p>
      ) : (
        <section className="mt-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-text-primary">{t('student.breakdown')}</h2>
            <div className="flex flex-wrap gap-2">
              {FILTERS.map(key => (
                <Button key={key} onClick={() => setFilter(key)} variant={filter === key ? 'primary' : 'outline'} size="sm" className="rounded-full">
                  {key === 'all' ? t('signal.all') : key === 'wrong' ? t('common.wrong') : t('common.unanswered')}
                  {key !== 'all' && <span className="num ml-1">({summary[key]})</span>}
                </Button>
              ))}
            </div>
          </div>
          <div className="space-y-3">
            {visible.map(q => (
              <ReviewItem key={q.id} question={q} answerMap={attempt.answerMap} showPoints answerLabel={t('student.studentAnswer')} missedBefore={missed.has(q.id)} />
            ))}
          </div>
          {visible.length === 0 && <p className="py-8 text-center text-sm text-text-secondary">{t('student.noneMatch')}</p>}
        </section>
      )}
    </div>
  )
}
