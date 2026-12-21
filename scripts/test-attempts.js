// Run with: npm run test:attempts
import assert from 'node:assert/strict'
import { buildStudentReport, scoreQuestion, summarizeAttempt, buildAnswerMap, formatDuration, pointsToPass, missedBefore } from '../src/lib/attempts.js'

const std = (id, n, answer = true) => ({ id, test_id: 't1', question_number: n, type: 'standard', answer, points: 1, sub_questions: [] })
const scen = (id, n) => ({
  id, test_id: 't1', question_number: n, type: 'scenario', answer: null, points: 2,
  sub_questions: [1, 2, 3].map(s => ({ id: `${id}_${s}`, sub_number: s, answer: true })),
})
const questions = [std('q1', 1), std('q2', 2), std('q3', 3), scen('q4', 4)]
const tests = [{ id: 't1', test_number: 1, pass_score: 4, total_points: 5 }]

// Standard question
assert.equal(scoreQuestion(questions[0], buildAnswerMap([{ question_id: 'q1', user_answer: true, is_correct: true }])).earned, 1)
assert.equal(scoreQuestion(questions[0], {}).status, 'unanswered')
assert.equal(scoreQuestion(questions[0], buildAnswerMap([{ question_id: 'q1', user_answer: null, is_correct: false }])).status, 'unanswered')

// Scenario: 2 points only when all three sub-questions are right
const allRight = buildAnswerMap([1, 2, 3].map(s => ({ question_id: 'q4', sub_question_id: `q4_${s}`, user_answer: true, is_correct: true })))
assert.deepEqual([scoreQuestion(questions[3], allRight).earned, scoreQuestion(questions[3], allRight).status], [2, 'correct'])
const oneWrong = buildAnswerMap([1, 2, 3].map(s => ({ question_id: 'q4', sub_question_id: `q4_${s}`, user_answer: s !== 2, is_correct: s !== 2 })))
assert.deepEqual([scoreQuestion(questions[3], oneWrong).earned, scoreQuestion(questions[3], oneWrong).status], [0, 'wrong'])

// Summary
const rows = s => [
  { session_id: s, question_id: 'q1', sub_question_id: null, user_answer: true, is_correct: true },
  { session_id: s, question_id: 'q2', sub_question_id: null, user_answer: false, is_correct: false },
  { session_id: s, question_id: 'q3', sub_question_id: null, user_answer: null, is_correct: false },
  ...[1, 2, 3].map(n => ({ session_id: s, question_id: 'q4', sub_question_id: `q4_${n}`, user_answer: true, is_correct: true })),
]
const sum = summarizeAttempt(questions, buildAnswerMap(rows('s1')))
assert.deepEqual([sum.correct, sum.wrong, sum.unanswered, sum.earned, sum.possible], [2, 1, 1, 3, 5])

// Report across attempts
const sessions = [
  { id: 's1', user_id: 'u', test_id: 't1', mode: 'exam', started_at: '2026-12-01T10:00:00Z', completed_at: '2026-12-01T10:20:00Z', score: 3, passed: false },
  { id: 's2', user_id: 'u', test_id: 't1', mode: 'exam', started_at: '2026-12-02T10:00:00Z', completed_at: '2026-12-02T10:25:30Z', score: 99, passed: false },
  { id: 's3', user_id: 'u', test_id: 't1', mode: 'exam', started_at: '2026-12-03T10:00:00Z', completed_at: null, score: null, passed: null },
]
const report = buildStudentReport({ sessions, answers: [...rows('s1'), ...rows('s2')], questions, tests })
assert.equal(report.attempts[0].id, 's3', 'newest first')
assert.equal(report.unfinishedCount, 1)
assert.equal(report.finishedExamCount, 2)
assert.equal(report.attemptsAsc[0].scoreMismatch, false)
assert.equal(report.attemptsAsc[1].scoreMismatch, true, 'saved 99 vs worked-out 3')
assert.equal(report.attemptsAsc[1].duration, 1530)
assert.deepEqual(report.repeatedMistakes.map(m => [m.question.id, m.missCount]), [['q2', 2], ['q3', 2]])
assert.equal(report.perTest[0].examAttempts, 2)
assert.equal(report.perTest[0].unfinished, 1)
assert.deepEqual([...missedBefore(report, report.attemptsAsc[1])].sort(), ['q2', 'q3'])
assert.equal(missedBefore(report, report.attemptsAsc[0]).size, 0)

assert.equal(formatDuration(1530), '25:30')
assert.equal(formatDuration(3725), '1:02:05')
assert.equal(formatDuration(null), '—')
assert.equal(pointsToPass(42, 45), 3)
assert.equal(pointsToPass(47, 45), 0)

console.log('attempts helpers: all checks passed')
