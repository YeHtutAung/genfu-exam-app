import { useI18n } from '../../lib/i18n'

// Small line chart of finished exam scores, oldest to newest, with the pass line.
export default function ScoreTrend({ attempts, field }) {
  const { t } = useI18n()
  const points = attempts.filter(a => a.finished && a.mode === 'exam' && typeof a.score === 'number')
  if (points.length === 0) return <p className="py-6 text-center text-sm text-text-secondary">{t('student.scoreTrendEmpty')}</p>

  const maxScore = Math.max(50, ...points.map(p => p.totalPoints))
  const passScore = points[points.length - 1].passScore
  const width = 640
  const height = 200
  const pad = { top: 12, right: 16, bottom: 24, left: 32 }
  const innerW = width - pad.left - pad.right
  const innerH = height - pad.top - pad.bottom
  const x = i => pad.left + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW)
  const y = score => pad.top + innerH - (score / maxScore) * innerH
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.score).toFixed(1)}`).join(' ')
  const ticks = [0, 25, passScore, maxScore].filter((v, i, arr) => arr.indexOf(v) === i)

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label={t('student.scoreTrend')}>
      {ticks.map(v => (
        <g key={v}>
          <line x1={pad.left} x2={width - pad.right} y1={y(v)} y2={y(v)} className={v === passScore ? 'text-warning' : 'text-theme-border'} stroke="currentColor" strokeDasharray={v === passScore ? '4 4' : undefined} />
          <text x={pad.left - 6} y={y(v) + 4} textAnchor="end" className="fill-current text-[10px] text-text-secondary">{v}</text>
        </g>
      ))}
      <text x={width - pad.right} y={y(passScore) - 4} textAnchor="end" className="fill-current text-[10px] font-semibold text-warning">{t('common.passLine')} {passScore}</text>
      <path d={path} fill="none" stroke="currentColor" strokeWidth="2" className="text-primary" />
      {points.map((p, i) => (
        <circle key={p.id} cx={x(i)} cy={y(p.score)} r="4" stroke="white" strokeWidth="1.5" fill="currentColor" className={p.passed ? 'text-correct' : 'text-wrong'}>
          <title>{`${field(p.test, 'title') || t('home.mockTest', { number: p.test?.test_number ?? '-' })}: ${p.score}`}</title>
        </circle>
      ))}
    </svg>
  )
}
