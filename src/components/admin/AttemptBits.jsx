import Badge from '../ui/Badge'
import { useI18n } from '../../lib/i18n'

export function ScoreValue({ score, passScore = 45 }) {
  if (typeof score !== 'number') return <span className="num text-text-secondary">—</span>
  const tone = score >= passScore ? 'text-correct' : score >= passScore - 5 ? 'text-warning' : 'text-wrong'
  return <strong className={`num ${tone}`}>{score}</strong>
}

export function ResultBadge({ attempt }) {
  const { t } = useI18n()
  if (!attempt.finished) return <Badge tone="warning">{t('student.notFinished')}</Badge>
  if (attempt.mode === 'study') return <Badge>{t('home.studied')}</Badge>
  return attempt.passed ? <Badge tone="correct">{t('home.passed')}</Badge> : <Badge tone="wrong">{t('home.failed')}</Badge>
}

// Question-level counts: correct, wrong, unanswered.
export function Counts({ summary }) {
  const { t } = useI18n()
  return (
    <span className="inline-flex flex-wrap gap-2">
      <span className="text-correct" title={t('common.correct')}>✓ {summary.correct}</span>
      <span className="text-wrong" title={t('common.wrong')}>✗ {summary.wrong}</span>
      <span className="text-text-secondary" title={t('common.unanswered')}>— {summary.unanswered}</span>
    </span>
  )
}
