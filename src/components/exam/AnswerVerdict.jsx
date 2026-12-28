import { useI18n } from '../../lib/i18n'

// Right / wrong / unanswered marks. ○ and × are the answers themselves in this
// app, so results always use a filled icon plus a word, never ○ or ×.
const styles = {
  correct: { labelKey: 'common.correct', icon: 'bg-correct text-white dark:text-bg', box: 'border-correct bg-tint-correct' },
  wrong: { labelKey: 'common.wrong', icon: 'bg-wrong text-white dark:text-bg', box: 'border-wrong bg-tint-wrong' },
  unanswered: { labelKey: 'common.unanswered', icon: 'bg-text-secondary text-bg', box: 'border-dashed border-text-secondary bg-subtle' },
}

const paths = {
  correct: 'M5 10.5l3.5 3.5L15 6.5',
  wrong: 'M6 6l8 8M14 6l-8 8',
  unanswered: 'M5.5 10h9',
}

export function VerdictIcon({ status, className = 'h-5 w-5', labelled = false }) {
  const { t } = useI18n()
  const a11y = labelled ? { role: 'img', 'aria-label': t(styles[status].labelKey) } : { 'aria-hidden': true }
  return (
    <svg viewBox="0 0 20 20" className={`shrink-0 rounded-full ${styles[status].icon} ${className}`} {...a11y}>
      <path d={paths[status]} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function VerdictPill({ status }) {
  const { t } = useI18n()
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border py-0.5 pl-1 pr-2.5 text-xs font-bold text-text-primary ${styles[status].box}`}>
      <VerdictIcon status={status} className="h-4 w-4" />
      {t(styles[status].labelKey)}
    </span>
  )
}

export function VerdictBanner({ status, children }) {
  const { t } = useI18n()
  return (
    <div role="status" className={`mt-4 flex items-center gap-3 rounded-xl border-[1.5px] p-3 text-text-primary ${styles[status].box}`}>
      <VerdictIcon status={status} className="h-8 w-8" />
      <div className="min-w-0">
        <p className="text-base font-extrabold leading-tight">{t(styles[status].labelKey)}</p>
        {children && <p className="mt-0.5 text-sm">{children}</p>}
      </div>
    </div>
  )
}
