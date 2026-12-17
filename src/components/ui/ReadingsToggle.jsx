import { useI18n } from '../../lib/i18n'
import useReadingsStore from '../../store/readingsStore'

export default function ReadingsToggle() {
  const { t } = useI18n()
  const showReadings = useReadingsStore(s => s.showReadings)
  const toggleReadings = useReadingsStore(s => s.toggleReadings)
  const label = showReadings ? t('readings.hideReadings') : t('readings.showReadings')

  return (
    <button
      type="button"
      onClick={toggleReadings}
      aria-pressed={showReadings}
      aria-label={label}
      title={label}
      className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
        showReadings ? 'bg-primary/10 text-primary' : 'bg-surface text-text-secondary hover:bg-theme-border'
      }`}
    >
      <ruby className="text-sm font-bold leading-none" aria-hidden="true">
        字<rt className="text-[8px] font-semibold">じ</rt>
      </ruby>
    </button>
  )
}
