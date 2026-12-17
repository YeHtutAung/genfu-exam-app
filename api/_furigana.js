// Server-side furigana generation (Node.js runtime only: kuromoji reads its
// dictionary from disk). Produces "{base|reading}" markup that strips back to
// the original text exactly. See src/lib/furigana.js for the markup format.

import path from 'node:path'
import kuromoji from 'kuromoji'
import { KANJI_GRADES } from './_kanji-grades.js'
import { hasKanji, stripFurigana } from '../src/lib/furigana.js'

// Kanji runs: CJK ideographs plus 々 〆 ヵ ヶ, which only make sense next to kanji.
const KANJI_CHAR = /[\u4e00-\u9fff\u3005\u3006\u30f5\u30f6]/
const IDEOGRAPH = /[\u4e00-\u9fff]/

/** Level 0 = every word with kanji. Level N (1-6) = only words with a kanji above school grade N. */
export const DEFAULT_LEVEL = 6

let tokenizerPromise = null

export function getTokenizer(dicPath = path.join(process.cwd(), 'node_modules', 'kuromoji', 'dict')) {
  if (!tokenizerPromise) {
    tokenizerPromise = new Promise((resolve, reject) => {
      kuromoji.builder({ dicPath }).build((error, tokenizer) => {
        if (error) {
          tokenizerPromise = null
          reject(error)
        } else {
          resolve(tokenizer)
        }
      })
    })
  }
  return tokenizerPromise
}

export function toHiragana(text) {
  return (text || '').replace(/[\u30a1-\u30f6]/g, char => String.fromCharCode(char.charCodeAt(0) - 0x60))
}

function knownKanjiUpTo(level) {
  let known = ''
  for (let grade = 1; grade <= level; grade += 1) known += KANJI_GRADES[grade] || ''
  return new Set(known)
}

export function makeNeedsReading(level = DEFAULT_LEVEL) {
  const normalized = Math.max(0, Math.min(6, Number.isFinite(Number(level)) ? Number(level) : DEFAULT_LEVEL))
  if (normalized === 0) return word => hasKanji(word)
  const known = knownKanjiUpTo(normalized)
  return word => [...(word || '')].some(char => IDEOGRAPH.test(char) && !known.has(char))
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Line a reading up with a word that mixes kanji and kana, so the reading
 * sits over the kanji only: 取り扱い + とりあつかい -> {取|と}り{扱|あつか}い.
 */
export function alignReading(surface, reading) {
  const runs = surface.match(/[\u4e00-\u9fff\u3005\u3006\u30f5\u30f6]+|[^\u4e00-\u9fff\u3005\u3006\u30f5\u30f6]+/g) || []
  const pattern = runs.map(run => (KANJI_CHAR.test(run) ? '(.+?)' : escapeRegExp(toHiragana(run)))).join('')
  const match = new RegExp(`^${pattern}$`).exec(reading)
  if (!match) return [{ base: surface, reading }]

  const segments = []
  let group = 1
  for (const run of runs) {
    if (KANJI_CHAR.test(run)) {
      const runReading = match[group]
      group += 1
      if (toHiragana(run) === runReading) segments.push({ text: run })
      else segments.push({ base: run, reading: runReading })
    } else {
      segments.push({ text: run })
    }
  }
  return segments
}

/** Normalise glossary rows into a list sorted longest term first. */
export function prepareGlossary(rows = []) {
  return rows
    .filter(row => row?.term && row?.reading && hasKanji(row.term))
    .map(row => ({ term: row.term, reading: toHiragana(row.reading) }))
    .sort((a, b) => b.term.length - a.term.length)
}

function serialize(segments) {
  return segments.map(segment => (segment.base ? `{${segment.base}|${segment.reading}}` : segment.text)).join('')
}

function tokenSegments(tokenizer, text, needsReading) {
  const segments = []
  for (const token of tokenizer.tokenize(text)) {
    const surface = token.surface_form
    const reading = token.reading && token.reading !== '*' ? toHiragana(token.reading) : null
    if (!hasKanji(surface) || !reading || !needsReading(surface)) {
      segments.push({ text: surface })
    } else {
      segments.push(...alignReading(surface, reading))
    }
  }
  return segments
}

/**
 * Build furigana markup for one text. Glossary terms are matched first (longest
 * first) and read as written in the glossary; the rest goes through kuromoji.
 * Returns null when nothing in the text needs a reading.
 */
export function generateFurigana(text, { tokenizer, glossary = [], level = DEFAULT_LEVEL } = {}) {
  if (!text || !hasKanji(text)) return null
  const needsReading = makeNeedsReading(level)
  const segments = []
  let pending = ''

  const flush = () => {
    if (pending) segments.push(...tokenSegments(tokenizer, pending, needsReading))
    pending = ''
  }

  let index = 0
  while (index < text.length) {
    const entry = glossary.find(item => text.startsWith(item.term, index))
    if (entry) {
      flush()
      if (needsReading(entry.term)) segments.push(...alignReading(entry.term, entry.reading))
      else segments.push({ text: entry.term })
      index += entry.term.length
    } else {
      pending += text[index]
      index += 1
    }
  }
  flush()

  const markup = serialize(segments)
  // Safety net: never return markup that would change the question text.
  if (stripFurigana(markup) !== text) return null
  return segments.some(segment => segment.base) ? markup : null
}

const QUESTION_FIELDS = ['question', 'hint', 'scenario_context']

/** Generate readings for a question row (with sub_questions) from its *_jp columns. */
export function generateQuestionFurigana(question, options) {
  const furigana = {}
  for (const name of QUESTION_FIELDS) {
    const markup = generateFurigana(question[`${name}_jp`], options)
    if (markup) furigana[name] = markup
  }
  const subQuestions = (question.sub_questions || []).map(sub => {
    const markup = generateFurigana(sub.text_jp, options)
    return { id: sub.id, sub_number: sub.sub_number, text_jp: sub.text_jp, furigana: markup ? { text: markup } : null }
  })
  return { furigana: Object.keys(furigana).length ? furigana : null, sub_questions: subQuestions }
}

export { QUESTION_FIELDS }
