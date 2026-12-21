import { useCallback } from 'react'
import { useI18n } from './i18n'

export function localeFor(language) {
  return language === 'ja' ? 'ja-JP' : language === 'my' ? 'my-MM' : 'en-US'
}

// Test title in the current language, falling back to "Mock test N".
export function useTestTitle() {
  const { t, field } = useI18n()
  return useCallback(test => field(test, 'title') || t('home.mockTest', { number: test?.test_number ?? '-' }), [t, field])
}
