// POST /api/readings — admin-only furigana management (Node.js runtime).
//
// Actions (JSON body { action, ... }):
//   load      { testId }              -> questions with their saved readings
//   preview   { testId, level }       -> questions with newly generated readings (nothing saved)
//   save      { testId, questions }   -> validate and save readings the admin reviewed
//   generate  { testId, level }       -> generate and save in one step (used after an upload)
//   glossary-list | glossary-add { term, reading } | glossary-delete { id }
//
// The original *_jp text is never written here; only the furigana columns are.

import { createServiceClient, requireAdmin } from './_admin-auth.js'
import { DEFAULT_LEVEL, generateQuestionFurigana, getTokenizer, prepareGlossary, QUESTION_FIELDS, toHiragana } from './_furigana.js'
import { hasKanji, validateFurigana } from '../src/lib/furigana.js'

const QUESTION_SELECT = 'id, question_number, type, question_jp, hint_jp, scenario_context_jp, furigana, furigana_updated_at, sub_questions(id, sub_number, text_jp, furigana)'

export async function POST(request) {
  const { supabase, error: configError } = createServiceClient()
  if (configError) return json(500, { success: false, error: configError })

  const admin = await requireAdmin(request, supabase)
  if (!admin.ok) return json(admin.status, { success: false, error: admin.error })

  let body
  try {
    body = await request.json()
  } catch {
    return json(400, { success: false, error: 'Invalid JSON' })
  }

  try {
    switch (body?.action) {
      case 'load':
        return await load(supabase, body)
      case 'preview':
        return await preview(supabase, body)
      case 'save':
        return await save(supabase, body)
      case 'generate':
        return await generate(supabase, body)
      case 'glossary-list':
        return await glossaryList(supabase)
      case 'glossary-add':
        return await glossaryAdd(supabase, body)
      case 'glossary-delete':
        return await glossaryDelete(supabase, body)
      default:
        return json(400, { success: false, error: 'Unknown action' })
    }
  } catch (error) {
    console.error('readings error:', error)
    return json(500, { success: false, error: 'readings.errorServer' })
  }
}

async function fetchQuestions(supabase, testId) {
  if (!testId) return { error: json(400, { success: false, error: 'testId is required' }) }
  const { data, error } = await supabase
    .from('questions')
    .select(QUESTION_SELECT)
    .eq('test_id', testId)
    .order('question_number')
  if (error) {
    console.error('readings fetch error:', error)
    return { error: json(500, { success: false, error: 'readings.errorServer' }) }
  }
  for (const question of data) question.sub_questions?.sort((a, b) => a.sub_number - b.sub_number)
  return { questions: data }
}

async function fetchGlossary(supabase) {
  const { data, error } = await supabase.from('furigana_glossary').select('id, term, reading').order('term')
  if (error) throw error
  return data || []
}

async function buildProposals(supabase, testId, level) {
  const { questions, error } = await fetchQuestions(supabase, testId)
  if (error) return { error }
  const [tokenizer, glossaryRows] = await Promise.all([getTokenizer(), fetchGlossary(supabase)])
  const options = { tokenizer, glossary: prepareGlossary(glossaryRows), level: normalizeLevel(level) }
  const proposals = questions.map(question => {
    const generated = generateQuestionFurigana(question, options)
    return {
      ...question,
      furigana: generated.furigana,
      sub_questions: question.sub_questions.map(sub => ({
        ...sub,
        furigana: generated.sub_questions.find(item => item.id === sub.id)?.furigana ?? null,
      })),
    }
  })
  return { questions: proposals }
}

async function load(supabase, { testId }) {
  const { questions, error } = await fetchQuestions(supabase, testId)
  if (error) return error
  return json(200, { success: true, questions })
}

async function preview(supabase, { testId, level }) {
  const { questions, error } = await buildProposals(supabase, testId, level)
  if (error) return error
  return json(200, { success: true, questions })
}

async function generate(supabase, { testId, level }) {
  const { questions, error } = await buildProposals(supabase, testId, level)
  if (error) return error
  const result = await writeReadings(supabase, questions, questions)
  if (result.error) return result.error
  return json(200, { success: true, saved: result.saved })
}

async function save(supabase, { testId, questions: submitted }) {
  if (!Array.isArray(submitted)) return json(400, { success: false, error: 'questions must be an array' })
  const { questions: current, error } = await fetchQuestions(supabase, testId)
  if (error) return error
  const result = await writeReadings(supabase, current, submitted)
  if (result.error) return result.error
  return json(200, { success: true, saved: result.saved })
}

/** Validate submitted readings against the stored original text, then write them. */
async function writeReadings(supabase, current, submitted) {
  const byId = new Map(current.map(question => [question.id, question]))
  const problems = []
  const questionUpdates = []
  const subUpdates = []

  for (const item of submitted) {
    const question = byId.get(item?.id)
    if (!question) {
      problems.push({ questionId: item?.id, error: 'readings.errorUnknownQuestion' })
      continue
    }

    const furigana = {}
    for (const name of QUESTION_FIELDS) {
      const markup = item.furigana?.[name]
      if (!markup) continue
      const errors = validateFurigana(markup, question[`${name}_jp`])
      if (errors.length) problems.push({ questionNumber: question.question_number, field: name, errors })
      else furigana[name] = markup
    }
    questionUpdates.push({ id: question.id, furigana: Object.keys(furigana).length ? furigana : null })

    for (const subItem of item.sub_questions || []) {
      const sub = question.sub_questions.find(entry => entry.id === subItem?.id)
      if (!sub) continue
      const markup = subItem.furigana?.text
      if (markup) {
        const errors = validateFurigana(markup, sub.text_jp)
        if (errors.length) {
          problems.push({ questionNumber: question.question_number, subNumber: sub.sub_number, field: 'text', errors })
          continue
        }
      }
      subUpdates.push({ id: sub.id, furigana: markup ? { text: markup } : null })
    }
  }

  // Save nothing unless everything is valid, so a test never ends up half-updated.
  if (problems.length) return { error: json(422, { success: false, error: 'readings.errorInvalid', problems }) }

  const now = new Date().toISOString()
  for (const update of questionUpdates) {
    const { error } = await supabase
      .from('questions')
      .update({ furigana: update.furigana, furigana_updated_at: now })
      .eq('id', update.id)
    if (error) throw error
  }
  for (const update of subUpdates) {
    const { error } = await supabase.from('sub_questions').update({ furigana: update.furigana }).eq('id', update.id)
    if (error) throw error
  }
  return { saved: questionUpdates.length }
}

async function glossaryList(supabase) {
  return json(200, { success: true, glossary: await fetchGlossary(supabase) })
}

async function glossaryAdd(supabase, { term, reading }) {
  const cleanTerm = String(term || '').trim()
  const cleanReading = toHiragana(String(reading || '').trim())
  if (!hasKanji(cleanTerm) || !/^[\u3041-\u3096\u30fc]+$/.test(cleanReading)) {
    return json(400, { success: false, error: 'readings.errorGlossaryInvalid' })
  }
  const { data, error } = await supabase
    .from('furigana_glossary')
    .upsert({ term: cleanTerm, reading: cleanReading }, { onConflict: 'term' })
    .select('id, term, reading')
    .single()
  if (error) throw error
  return json(200, { success: true, entry: data })
}

async function glossaryDelete(supabase, { id }) {
  if (!id) return json(400, { success: false, error: 'id is required' })
  const { error } = await supabase.from('furigana_glossary').delete().eq('id', id)
  if (error) throw error
  return json(200, { success: true })
}

function normalizeLevel(level) {
  const value = Number(level)
  return Number.isInteger(value) && value >= 0 && value <= 6 ? value : DEFAULT_LEVEL
}

function json(status, data) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}
