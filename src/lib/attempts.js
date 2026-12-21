// Pure helpers for reading exam attempts back from `exam_sessions` + `answers`.
// Points per question are not stored, so they are worked out here with the
// same rule the exam scores by (see CLAUDE.md "Exam Scoring Rules"):
//   - standard: full points when the answer is correct
//   - scenario: full points only when every sub-question is correct, else 0

const DEFAULT_POINTS = { standard: 1, scenario: 2 }

export function normalizeQuestions(questions = []) {
  return [...questions]
    .sort((a, b) => a.question_number - b.question_number)
    .map(q => ({
      ...q,
      sub_questions: [...(q.sub_questions || [])].sort((a, b) => a.sub_number - b.sub_number),
      image: q.image_render
        ? { render: q.image_render, sign_code: q.sign_code, src: q.image_url, alt: q.image_alt }
        : null,
    }))
}

// { [questionId | subQuestionId]: { user_answer, is_correct } }
export function buildAnswerMap(rows = []) {
  const map = {}
  for (const row of rows) {
    const key = row.sub_question_id || row.question_id
    map[key] = { user_answer: row.user_answer, is_correct: row.is_correct }
  }
  return map
}

function isBlank(answer) {
  return !answer || answer.user_answer === null || answer.user_answer === undefined
}

function answerStatus(answer) {
  if (isBlank(answer)) return 'unanswered'
  return answer.is_correct === true ? 'correct' : 'wrong'
}

export function questionPoints(question) {
  return typeof question.points === 'number' ? question.points : (DEFAULT_POINTS[question.type] ?? 1)
}

// Returns { questionId, number, type, status, earned, possible, subs }
// status: 'correct' | 'wrong' | 'unanswered'
export function scoreQuestion(question, answerMap = {}) {
  const possible = questionPoints(question)
  if (question.type === 'scenario') {
    const subs = (question.sub_questions || []).map(sq => {
      const answer = answerMap[sq.id]
      return { id: sq.id, number: sq.sub_number, status: answerStatus(answer), answer }
    })
    const allCorrect = subs.length > 0 && subs.every(s => s.status === 'correct')
    const allBlank = subs.length > 0 && subs.every(s => s.status === 'unanswered')
    return {
      questionId: question.id,
      number: question.question_number,
      type: 'scenario',
      status: allCorrect ? 'correct' : allBlank ? 'unanswered' : 'wrong',
      earned: allCorrect ? possible : 0,
      possible,
      subs,
    }
  }
  const status = answerStatus(answerMap[question.id])
  return {
    questionId: question.id,
    number: question.question_number,
    type: 'standard',
    status,
    earned: status === 'correct' ? possible : 0,
    possible,
    subs: [],
  }
}

// Question-level counts (a scenario counts once) and the points worked out
// from the saved answers.
export function summarizeAttempt(questions = [], answerMap = {}) {
  const items = questions.map(q => scoreQuestion(q, answerMap))
  const count = status => items.filter(item => item.status === status).length
  return {
    items,
    correct: count('correct'),
    wrong: count('wrong'),
    unanswered: count('unanswered'),
    earned: items.reduce((sum, item) => sum + item.earned, 0),
    possible: items.reduce((sum, item) => sum + item.possible, 0),
  }
}

export function durationSeconds(session) {
  if (!session?.started_at || !session?.completed_at) return null
  const seconds = Math.round((new Date(session.completed_at) - new Date(session.started_at)) / 1000)
  return seconds >= 0 ? seconds : null
}

export function formatDuration(seconds) {
  if (seconds === null || seconds === undefined) return '—'
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  const pad = n => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`
}

function byStartedAsc(a, b) {
  return new Date(a.started_at) - new Date(b.started_at)
}

// Builds everything the admin student pages need from raw rows.
//   sessions:  exam_sessions rows for one user
//   answers:   answers rows for those sessions
//   questions: questions rows (with sub_questions) for the tests attempted
//   tests:     tests rows
export function buildStudentReport({ sessions = [], answers = [], questions = [], tests = [] }) {
  const testMap = new Map(tests.map(test => [test.id, test]))
  const questionsByTest = new Map()
  for (const q of normalizeQuestions(questions)) {
    if (!questionsByTest.has(q.test_id)) questionsByTest.set(q.test_id, [])
    questionsByTest.get(q.test_id).push(q)
  }
  const answersBySession = new Map()
  for (const row of answers) {
    if (!answersBySession.has(row.session_id)) answersBySession.set(row.session_id, [])
    answersBySession.get(row.session_id).push(row)
  }

  const attempts = [...sessions].sort(byStartedAsc).map((session, index) => {
    const test = testMap.get(session.test_id) || null
    const testQuestions = questionsByTest.get(session.test_id) || []
    const rows = answersBySession.get(session.id) || []
    const answerMap = buildAnswerMap(rows)
    const finished = Boolean(session.completed_at)
    const summary = finished && rows.length > 0 ? summarizeAttempt(testQuestions, answerMap) : null
    const scoreMismatch = Boolean(summary && typeof session.score === 'number' && summary.earned !== session.score)
    return {
      ...session,
      order: index + 1,
      test,
      finished,
      answerMap,
      answerCount: rows.length,
      summary,
      scoreMismatch,
      duration: durationSeconds(session),
      passScore: test?.pass_score ?? 45,
      totalPoints: test?.total_points ?? 50,
    }
  })

  // Missed = wrong or unanswered, across finished attempts, oldest first.
  const missHistory = new Map()
  for (const attempt of attempts) {
    if (!attempt.summary) continue
    for (const item of attempt.summary.items) {
      if (item.status === 'correct') continue
      if (!missHistory.has(item.questionId)) missHistory.set(item.questionId, [])
      missHistory.get(item.questionId).push(attempt.id)
    }
  }

  const questionMap = new Map()
  for (const list of questionsByTest.values()) for (const q of list) questionMap.set(q.id, q)

  const repeatedMistakes = [...missHistory.entries()]
    .filter(([, sessionIds]) => sessionIds.length >= 2)
    .map(([questionId, sessionIds]) => {
      const question = questionMap.get(questionId)
      const attemptsOnTest = attempts.filter(a => a.summary && a.test_id === question?.test_id).length
      return { question, test: testMap.get(question?.test_id) || null, missCount: sessionIds.length, attemptsOnTest }
    })
    .filter(entry => entry.question)
    .sort((a, b) => b.missCount - a.missCount
      || (a.test?.test_number ?? 0) - (b.test?.test_number ?? 0)
      || a.question.question_number - b.question.question_number)

  const finishedExams = attempts.filter(a => a.finished && a.mode === 'exam' && typeof a.score === 'number')
  const best = finishedExams.reduce((top, a) => (top === null || a.score > top.score ? a : top), null)
  const latest = finishedExams.length ? finishedExams[finishedExams.length - 1] : null

  const perTest = new Map()
  for (const attempt of attempts) {
    const key = attempt.test_id
    if (!perTest.has(key)) {
      perTest.set(key, { test: attempt.test, testId: key, examAttempts: 0, studyAttempts: 0, unfinished: 0, best: null, latest: null, passed: false, lastAt: null })
    }
    const entry = perTest.get(key)
    if (!attempt.finished) { entry.unfinished++; continue }
    entry.lastAt = attempt.completed_at
    if (attempt.mode === 'study') { entry.studyAttempts++; continue }
    entry.examAttempts++
    if (typeof attempt.score === 'number') {
      entry.best = entry.best === null ? attempt.score : Math.max(entry.best, attempt.score)
      entry.latest = attempt.score
    }
    if (attempt.passed) entry.passed = true
  }

  return {
    attempts: [...attempts].reverse(), // newest first for display
    attemptsAsc: attempts,
    repeatedMistakes,
    missHistory,
    questionsByTest,
    perTest: [...perTest.values()].sort((a, b) => (a.test?.test_number ?? 0) - (b.test?.test_number ?? 0)),
    finishedExamCount: finishedExams.length,
    unfinishedCount: attempts.filter(a => !a.finished).length,
    best,
    latest,
  }
}

// Question ids this student missed in a finished attempt that started before `attempt`.
export function missedBefore(report, attempt) {
  const earlier = new Set(
    report.attemptsAsc.filter(a => a.summary && new Date(a.started_at) < new Date(attempt.started_at)).map(a => a.id)
  )
  const result = new Set()
  for (const [questionId, sessionIds] of report.missHistory.entries()) {
    if (sessionIds.some(id => earlier.has(id))) result.add(questionId)
  }
  return result
}

// Points still needed to reach the pass line (0 when already at or above it).
export function pointsToPass(score, passScore = 45) {
  if (typeof score !== 'number') return null
  return Math.max(0, passScore - score)
}
