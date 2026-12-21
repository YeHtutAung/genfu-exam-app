import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import useStudentReport from '../../hooks/useStudentReport'
import useAdminStore from '../../store/adminStore'
import ScoreTrend from '../../components/admin/ScoreTrend'
import Spinner from '../../components/ui/Spinner'
import Button from '../../components/ui/Button'
import Badge from '../../components/ui/Badge'
import Card from '../../components/ui/Card'
import Modal from '../../components/ui/Modal'
import useToast from '../../components/ui/useToast'
import { formatDuration, pointsToPass } from '../../lib/attempts'
import { guidanceRecommendation, readinessBandLabel, readinessPresentation } from '../../lib/readiness'
import { useI18n } from '../../lib/i18n'
import { localeFor, useTestTitle } from '../../lib/attemptDisplay'
import { Counts, ResultBadge, ScoreValue } from '../../components/admin/AttemptBits'

function Stat({ label, children, hint }) {
  return (
    <div className="rounded-xl bg-[#FAF8F3] p-3 dark:bg-surface">
      <p className="text-[11px] font-semibold text-text-secondary">{label}</p>
      <div className="mt-1 text-lg font-extrabold text-text-primary">{children}</div>
      {hint && <p className="mt-0.5 text-[11px] text-text-secondary">{hint}</p>}
    </div>
  )
}

export default function StudentDetail() {
  const { userId } = useParams()
  const { t, field, language } = useI18n()
  const locale = localeFor(language)
  const testTitle = useTestTitle()
  const { loading, error, data, setGuidance } = useStudentReport(userId)
  const sendGuidance = useAdminStore(s => s.sendGuidance)
  const { showToast } = useToast()
  const [mode, setMode] = useState('exam')
  const [testFilter, setTestFilter] = useState('all')
  const [confirmSend, setConfirmSend] = useState(false)
  const [sending, setSending] = useState(false)

  const attempts = useMemo(() => {
    if (!data) return []
    return data.report.attempts.filter(a => (mode === 'all' || a.mode === mode) && (testFilter === 'all' || a.test_id === testFilter))
  }, [data, mode, testFilter])

  if (loading) return <div className="flex justify-center py-20"><Spinner /></div>
  if (error || !data) {
    return (
      <div>
        <BackLink />
        <p className="mt-6 text-sm text-wrong">{t(error || 'signal.loadError')}</p>
      </div>
    )
  }

  const { profile, readiness, report, activeTests, weakestTest, guidance } = data
  const band = readiness.band
  const latest = report.latest
  const gap = latest ? pointsToPass(latest.score, latest.passScore) : null
  const guidanceText = guidanceRecommendation({ band, weakestTest }, t, field)
  const lastActive = report.attempts.find(a => a.finished)?.completed_at

  const handleSend = async () => {
    setSending(true)
    try {
      const result = await sendGuidance({ userId: profile.id, band, weakestTestId: weakestTest?.id })
      if (result.notification) setGuidance(result.notification)
      showToast(t(result.duplicate ? 'signal.guidanceAlreadySent' : 'signal.guidanceSent', { email: profile.email }), 'success')
      setConfirmSend(false)
    } catch (sendError) {
      showToast(sendError.message || t('signal.guidanceSendError'), 'error')
    } finally {
      setSending(false)
    }
  }

  return (
    <div>
      <BackLink />
      <p className="signal-eyebrow mt-4">{t('student.eyebrow')}</p>
      <div className="mt-1 flex flex-wrap items-center gap-3">
        <h1 className="break-all text-[24px] font-extrabold tracking-tight text-text-primary sm:text-[28px]">{profile.email}</h1>
        {profile.role === 'admin' && <Badge className="bg-[#17150F] text-white">{t('admin.adminRole')}</Badge>}
      </div>
      <p className="mt-1 text-sm text-text-secondary">
        {t('student.joined', { date: new Date(profile.created_at).toLocaleDateString(locale) })}
        {lastActive && <> · {t('student.lastActive', { date: new Date(lastActive).toLocaleDateString(locale) })}</>}
      </p>

      {/* Overview */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label={t('signal.readiness')}>
          <span style={{ color: readinessPresentation[band]?.color }}>{readinessBandLabel(band, t)}</span>
        </Stat>
        <Stat label={t('signal.bestScore')} hint={report.best ? testTitle(report.best.test) : null}>
          <ScoreValue score={report.best?.score} passScore={report.best?.passScore} />
        </Stat>
        <Stat label={t('student.latestScore')} hint={gap === null ? null : gap === 0 ? t('student.atPassLine') : t('student.pointsToPass', { count: gap })}>
          <ScoreValue score={latest?.score} passScore={latest?.passScore} />
        </Stat>
        <Stat label={t('signal.passRate')}><span className="num">{readiness.passRate}%</span></Stat>
        <Stat label={t('student.testsPassed')}><span className="num">{t('student.ofTotal', { count: readiness.passedTests, total: activeTests.length })}</span></Stat>
        <Stat label={t('signal.examAttempts')} hint={report.unfinishedCount ? t('student.unfinishedCount', { count: report.unfinishedCount }) : null}>
          <span className="num">{report.finishedExamCount}</span>
        </Stat>
      </div>

      {/* Guidance */}
      <Card className="mt-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-bold text-text-primary">{t('signal.recommendedAction')}</p>
            <p className="mt-1 text-sm text-text-secondary">{guidanceText}</p>
            {guidance && (
              <p className="mt-1 text-[11px] font-semibold text-text-secondary">
                {t('student.lastGuidance', { date: new Date(guidance.created_at).toLocaleDateString(locale) })} · {t(guidance.read_at ? 'signal.guidanceRead' : 'signal.guidanceDelivered')}
              </p>
            )}
          </div>
          <Button onClick={() => setConfirmSend(true)} disabled={sending} size="sm" className="shrink-0">
            {band === 'ready' ? t('signal.sendReady') : t('signal.sendGuide')}
          </Button>
        </div>
      </Card>

      {/* Score trend */}
      <section className="mt-6">
        <h2 className="text-lg font-bold text-text-primary">{t('student.scoreTrend')}</h2>
        <Card className="mt-3"><ScoreTrend attempts={report.attemptsAsc} field={field} /></Card>
      </section>

      {/* Per test */}
      <section className="mt-6">
        <h2 className="text-lg font-bold text-text-primary">{t('student.perTest')}</h2>
        {report.perTest.length === 0 ? (
          <p className="mt-3 text-sm text-text-secondary">{t('student.noAttempts')}</p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-2xl border border-theme-border bg-surface">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="border-b border-theme-border bg-[#FAF8F3] text-xs text-text-secondary dark:bg-surface">
                <tr>
                  <th className="px-4 py-3">{t('signal.tableTest')}</th>
                  <th className="px-4 py-3 text-right">{t('signal.examAttempts')}</th>
                  <th className="px-4 py-3 text-right">{t('signal.bestScore')}</th>
                  <th className="px-4 py-3 text-right">{t('student.latestScore')}</th>
                  <th className="px-4 py-3">{t('student.result')}</th>
                  <th className="px-4 py-3 text-right">{t('home.studyMode')}</th>
                </tr>
              </thead>
              <tbody>
                {report.perTest.map(row => (
                  <tr key={row.testId} className="border-b border-theme-border last:border-0">
                    <td className="px-4 py-3 font-semibold text-text-primary">
                      <button type="button" onClick={() => { setTestFilter(row.testId); setMode('all') }} className="text-left hover:text-primary hover:underline">{testTitle(row.test)}</button>
                    </td>
                    <td className="num px-4 py-3 text-right">{row.examAttempts}{row.unfinished > 0 && <span className="text-text-secondary"> (+{row.unfinished})</span>}</td>
                    <td className="px-4 py-3 text-right"><ScoreValue score={row.best} passScore={row.test?.pass_score} /></td>
                    <td className="px-4 py-3 text-right"><ScoreValue score={row.latest} passScore={row.test?.pass_score} /></td>
                    <td className="px-4 py-3">{row.passed ? <Badge tone="correct">{t('home.passed')}</Badge> : row.examAttempts ? <Badge tone="wrong">{t('student.notYet')}</Badge> : <span className="text-text-secondary">—</span>}</td>
                    <td className="num px-4 py-3 text-right">{row.studyAttempts}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Repeated mistakes */}
      <section className="mt-6">
        <h2 className="text-lg font-bold text-text-primary">{t('student.repeatedMistakes')}</h2>
        <p className="mt-1 text-xs text-text-secondary">{t('student.repeatedMistakesHint')}</p>
        {report.repeatedMistakes.length === 0 ? (
          <p className="mt-3 text-sm text-text-secondary">{t('student.repeatedNone')}</p>
        ) : (
          <div className="mt-3 space-y-2">
            {report.repeatedMistakes.slice(0, 10).map(({ question, test, missCount, attemptsOnTest }) => (
              <Card key={question.id} className="p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="min-w-0 flex-1 text-sm text-text-primary font-jp">
                    <span className="font-semibold text-text-secondary">{testTitle(test)} · {t('common.questionShort')}{question.question_number}</span>{' '}
                    <span className="line-clamp-2">{field(question, 'question')}</span>
                  </p>
                  <Badge tone="wrong" className="num shrink-0">{t('student.missedCount', { count: missCount, total: attemptsOnTest })}</Badge>
                </div>
              </Card>
            ))}
            {report.repeatedMistakes.length > 10 && (
              <p className="text-xs text-text-secondary">{t('student.moreRepeated', { count: report.repeatedMistakes.length - 10 })}</p>
            )}
          </div>
        )}
      </section>

      {/* Attempt history */}
      <section className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-text-primary">{t('student.history')}</h2>
          <div className="flex flex-wrap items-center gap-2">
            {['exam', 'study', 'all'].map(key => (
              <Button key={key} onClick={() => setMode(key)} variant={mode === key ? 'primary' : 'outline'} size="sm" className="rounded-full">
                {key === 'exam' ? t('home.examMode') : key === 'study' ? t('home.studyMode') : t('signal.all')}
              </Button>
            ))}
            <select value={testFilter} onChange={e => setTestFilter(e.target.value)} className="rounded-full border border-theme-border bg-surface px-3 py-1.5 text-sm text-text-primary" aria-label={t('signal.tableTest')}>
              <option value="all">{t('student.allTests')}</option>
              {report.perTest.map(row => <option key={row.testId} value={row.testId}>{testTitle(row.test)}</option>)}
            </select>
          </div>
        </div>

        {attempts.length === 0 ? (
          <p className="mt-4 text-sm text-text-secondary">{t('student.noAttempts')}</p>
        ) : (
          <>
            <div className="mt-3 hidden overflow-x-auto rounded-2xl border border-theme-border bg-surface lg:block">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="border-b border-theme-border bg-[#FAF8F3] text-xs text-text-secondary dark:bg-surface">
                  <tr>
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">{t('student.date')}</th>
                    <th className="px-4 py-3">{t('signal.tableTest')}</th>
                    <th className="px-4 py-3">{t('student.mode')}</th>
                    <th className="px-4 py-3 text-right">{t('student.score')}</th>
                    <th className="px-4 py-3">{t('student.result')}</th>
                    <th className="px-4 py-3 text-right">{t('student.timeTaken')}</th>
                    <th className="px-4 py-3">{t('student.answerCounts')}</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {attempts.map(a => (
                    <tr key={a.id} className="border-b border-theme-border last:border-0">
                      <td className="num px-4 py-3 text-text-secondary">{a.order}</td>
                      <td className="num px-4 py-3 text-text-secondary">{new Date(a.started_at).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}</td>
                      <td className="px-4 py-3 font-semibold text-text-primary">{testTitle(a.test)}</td>
                      <td className="px-4 py-3">{a.mode === 'exam' ? t('home.examMode') : t('home.studyMode')}</td>
                      <td className="px-4 py-3 text-right"><ScoreValue score={a.score} passScore={a.passScore} /><span className="num text-text-secondary">/{a.totalPoints}</span>{a.scoreMismatch && <span title={t('student.scoreMismatchShort')} className="ml-1 text-warning">⚠</span>}</td>
                      <td className="px-4 py-3"><ResultBadge attempt={a} /></td>
                      <td className="num px-4 py-3 text-right">{formatDuration(a.duration)}</td>
                      <td className="num px-4 py-3 text-xs">{a.summary ? <Counts summary={a.summary} /> : <span className="text-text-secondary">—</span>}</td>
                      <td className="px-4 py-3 text-right">
                        <Button as={Link} to={`/admin/users/${profile.id}/attempts/${a.id}`} variant="outline" size="sm">{t('student.view')}</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3 space-y-3 lg:hidden">
              {attempts.map(a => (
                <Card key={a.id} as={Link} to={`/admin/users/${profile.id}/attempts/${a.id}`} className="block hover:border-primary/40">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-text-primary">#{a.order} · {testTitle(a.test)}</p>
                        <p className="num text-xs text-text-secondary">{new Date(a.started_at).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })} · {a.mode === 'exam' ? t('home.examMode') : t('home.studyMode')}</p>
                      </div>
                      <ResultBadge attempt={a} />
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-text-secondary">
                      <span>{t('student.score')}: <ScoreValue score={a.score} passScore={a.passScore} />/{a.totalPoints}{a.scoreMismatch && <span className="ml-1 text-warning">⚠</span>}</span>
                      <span>{t('student.timeTaken')}: <span className="num text-text-primary">{formatDuration(a.duration)}</span></span>
                      {a.summary && <Counts summary={a.summary} />}
                    </div>
                </Card>
              ))}
            </div>
          </>
        )}
      </section>

      <Modal
        isOpen={confirmSend}
        title={t('signal.confirmGuidanceTitle')}
        message={`${profile.email}\n\n${guidanceText}`}
        confirmLabel={t('signal.confirmSend')}
        onConfirm={handleSend}
        onCancel={() => setConfirmSend(false)}
      />
    </div>
  )
}

function BackLink() {
  const { t } = useI18n()
  return <Link to="/admin/users" className="text-sm font-semibold text-primary hover:underline">← {t('admin.usersManagement')}</Link>
}
