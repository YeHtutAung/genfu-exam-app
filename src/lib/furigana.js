// Furigana markup shared by the browser and the /api/readings endpoint.
//
// A marked-up string is the original Japanese text with readings added as
// "{base|reading}", for example: "安全な{間隔|かんかく}をあける".
// Removing the markers must always give back the original text exactly.

const MARKER = /\{([^{}|]+)\|([^{}|]+)\}/g
const KANA_ONLY = /^[\u3041-\u3096\u30a1-\u30fa\u30fc]+$/
const HAS_KANJI = /[\u4e00-\u9fff\u3005\u3006\u30f5\u30f6]/

export function hasKanji(text) {
  return HAS_KANJI.test(text || '')
}

/** Split marked-up text into [{ text }] and [{ base, reading }] segments. */
export function parseFurigana(markup) {
  const segments = []
  if (!markup) return segments
  let last = 0
  for (const match of markup.matchAll(MARKER)) {
    if (match.index > last) segments.push({ text: markup.slice(last, match.index) })
    segments.push({ base: match[1], reading: match[2] })
    last = match.index + match[0].length
  }
  if (last < markup.length) segments.push({ text: markup.slice(last) })
  return segments
}

/** Remove readings and return the plain text. */
export function stripFurigana(markup) {
  return (markup || '').replace(MARKER, '$1')
}

/**
 * Check a marked-up string against the original text.
 * Returns a list of error keys (empty when valid).
 */
export function validateFurigana(markup, original) {
  const errors = []
  if (markup == null || markup === '') return errors
  if (typeof markup !== 'string') return ['readings.errorFormat']

  for (const segment of parseFurigana(markup)) {
    if (segment.base) {
      if (!hasKanji(segment.base)) errors.push('readings.errorBaseNoKanji')
      if (!KANA_ONLY.test(segment.reading)) errors.push('readings.errorReadingNotKana')
    } else if (/[{}|]/.test(segment.text)) {
      errors.push('readings.errorFormat')
    }
  }

  if (stripFurigana(markup) !== (original || '')) errors.push('readings.errorTextChanged')
  return [...new Set(errors)]
}

export function countReadings(markup) {
  return parseFurigana(markup).filter(segment => segment.base).length
}
