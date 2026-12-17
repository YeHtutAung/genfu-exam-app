// Checks furigana markup helpers and generation against reference/test_03.json.
// Run: npm run test:furigana   (no network or database needed)
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { parseFurigana, stripFurigana, validateFurigana, countReadings } from '../src/lib/furigana.js'
import { alignReading, generateFurigana, getTokenizer, makeNeedsReading, prepareGlossary } from '../api/_furigana.js'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))

// ── Markup helpers ───────────────────────────────────────────
assert.deepEqual(parseFurigana('安全な{間隔|かんかく}を'), [
  { text: '安全な' },
  { base: '間隔', reading: 'かんかく' },
  { text: 'を' },
])
assert.equal(stripFurigana('{徐行|じょこう}しなければ'), '徐行しなければ')
assert.deepEqual(validateFurigana('{徐行|じょこう}する', '徐行する'), [])
assert.deepEqual(validateFurigana('{徐行|jokou}する', '徐行する'), ['readings.errorReadingNotKana'])
assert.deepEqual(validateFurigana('{じょ|じょ}行', 'じょ行'), ['readings.errorBaseNoKanji'])
assert.deepEqual(validateFurigana('{徐行|じょこう}した', '徐行する'), ['readings.errorTextChanged'])
assert.deepEqual(validateFurigana('{徐行|じょこう する', '徐行 する'), ['readings.errorFormat', 'readings.errorTextChanged'])
assert.equal(countReadings('{間隔|かんかく}を{徐行|じょこう}'), 2)

// ── Alignment and grade levels ───────────────────────────────
assert.deepEqual(alignReading('取り扱い', 'とりあつかい'), [
  { base: '取', reading: 'と' }, { text: 'り' }, { base: '扱', reading: 'あつか' }, { text: 'い' },
])
assert.deepEqual(alignReading('見落とさ', 'みおとさ'), [{ base: '見落', reading: 'みお' }, { text: 'とさ' }])
const level6 = makeNeedsReading(6)
assert.equal(level6('間隔'), true)   // 隔 is not taught in elementary school
assert.equal(level6('安全'), false)  // both grade 3
assert.equal(makeNeedsReading(0)('安全'), true)

// ── Generation on Test 3 ─────────────────────────────────────
const tokenizer = await getTokenizer(path.join(root, 'node_modules', 'kuromoji', 'dict'))
const glossary = prepareGlossary([
  { term: '空走距離', reading: 'くうそうきょり' },
  { term: '前照灯', reading: 'ぜんしょうとう' },
  { term: '後輪', reading: 'こうりん' },
  { term: '徐行', reading: 'じょこう' },
])

assert.equal(
  generateFurigana('歩行者や自転車のそばを通るときは、安全な間隔をあけるか徐行しなければならない。', { tokenizer, glossary }),
  '歩行者や自転車のそばを通るときは、安全な{間隔|かんかく}をあけるか{徐行|じょこう}しなければならない。',
)
assert.equal(generateFurigana('空走距離が長くなる', { tokenizer, glossary, level: 0 }), '{空走距離|くうそうきょり}が{長|なが}くなる')
assert.equal(generateFurigana('ひらがなだけ', { tokenizer, glossary }), null)

const data = JSON.parse(readFileSync(path.join(root, 'reference', 'test_03.json'), 'utf8'))
const texts = []
for (const q of data.questions) {
  texts.push(q.question_jp)
  if (q.hint_jp) texts.push(q.hint_jp)
  if (q.scenario_context_jp) texts.push(q.scenario_context_jp)
  for (const sub of q.sub_questions || []) texts.push(sub.text_jp)
}

for (const level of [6, 0]) {
  let withReadings = 0
  let readings = 0
  for (const text of texts) {
    const markup = generateFurigana(text, { tokenizer, glossary, level })
    if (!markup) continue
    assert.equal(stripFurigana(markup), text, `markup changed the text: ${markup}`)
    assert.deepEqual(validateFurigana(markup, text), [], `invalid markup: ${markup}`)
    withReadings += 1
    readings += countReadings(markup)
  }
  console.log(`level ${level}: ${withReadings}/${texts.length} texts get readings, ${readings} readings in total`)
}

console.log('furigana tests passed')
