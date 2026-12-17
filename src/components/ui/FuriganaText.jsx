import { Fragment } from 'react'
import { useI18n } from '../../lib/i18n'
import { parseFurigana, stripFurigana } from '../../lib/furigana'
import useReadingsStore from '../../store/readingsStore'

/** Render furigana markup as <ruby> elements (built as React elements, never raw HTML). */
export function RubyText({ markup }) {
  const segments = parseFurigana(markup)
  return (
    <span className="furigana-text">
      {segments.map((segment, index) => (
        segment.base ? (
          <ruby key={index} className="furigana">
            {segment.base}
            <rp>(</rp>
            <rt>{segment.reading}</rt>
            <rp>)</rp>
          </ruby>
        ) : (
          <Fragment key={index}>{segment.text}</Fragment>
        )
      ))}
    </span>
  )
}

/**
 * Localized question text with furigana when the Japanese text is shown and
 * the learner has readings on. Falls back to the plain text otherwise.
 *   <FuriganaText item={question} name="question" />
 *   <FuriganaText item={subQuestion} name="text" />
 */
export default function FuriganaText({ item, name }) {
  const { field } = useI18n()
  const showReadings = useReadingsStore(s => s.showReadings)
  const text = field(item, name)
  const original = item?.[`${name}_jp`]
  const markup = item?.furigana?.[name]

  // Only decorate the Japanese text, and only if the readings still match it exactly.
  if (!showReadings || !markup || !original || text !== original || stripFurigana(markup) !== original) {
    return text
  }

  return <RubyText markup={markup} />
}
