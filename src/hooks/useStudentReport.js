import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { buildStudentReport } from '../lib/attempts'
import { calculateReadiness } from '../lib/readiness'

const PAGE_SIZE = 1000 // PostgREST returns at most 1000 rows per request by default
const IN_CHUNK = 100   // keep `in (...)` filters short enough for the URL

export async function fetchAllRows(buildQuery) {
  const rows = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await buildQuery().range(from, from + PAGE_SIZE - 1)
    if (error) throw error
    rows.push(...(data || []))
    if (!data || data.length < PAGE_SIZE) return rows
  }
}

async function fetchInChunks(ids, buildQuery) {
  const rows = []
  for (let i = 0; i < ids.length; i += IN_CHUNK) {
    rows.push(...await fetchAllRows(() => buildQuery(ids.slice(i, i + IN_CHUNK))))
  }
  return rows
}

function weakestTest(tests, sessions) {
  const testMap = new Map(tests.map(test => [test.id, test]))
  const byTest = new Map()
  for (const session of sessions) {
    if (session.mode !== 'exam' || typeof session.score !== 'number') continue
    const test = testMap.get(session.test_id)
    if (!test) continue
    const current = byTest.get(test.id) || { test, total: 0, count: 0 }
    current.total += (session.score / (test.total_points || 50)) * 100
    current.count++
    byTest.set(test.id, current)
  }
  return [...byTest.values()].sort((a, b) => (a.total / a.count) - (b.total / b.count))[0]?.test || null
}

// Loads one student's profile, attempts, answers and the questions they were
// asked, for the admin student pages. Admin read access comes from the
// existing RLS policies on exam_sessions, answers, questions and notifications.
export default function useStudentReport(userId) {
  const [state, setState] = useState({ loading: true, error: null, data: null })

  const load = useCallback(async () => {
    setState(s => ({ ...s, loading: true, error: null }))
    try {
      const [profileRes, testsRes, guidanceRes] = await Promise.all([
        supabase.from('profiles').select('id, email, role, created_at').eq('id', userId).maybeSingle(),
        supabase.from('tests').select('id, category_id, test_number, title_jp, title_en, title_my, time_limit, pass_score, total_points, active').order('test_number'),
        supabase.from('notifications').select('id, user_id, read_at, created_at').eq('user_id', userId).eq('type', 'readiness_guidance').order('created_at', { ascending: false }).limit(1),
      ])
      if (profileRes.error) throw profileRes.error
      if (testsRes.error) throw testsRes.error
      if (!profileRes.data) {
        setState({ loading: false, error: 'student.notFound', data: null })
        return
      }

      const sessions = await fetchAllRows(() => supabase
        .from('exam_sessions')
        .select('id, user_id, test_id, mode, started_at, completed_at, score, passed')
        .eq('user_id', userId)
        .order('started_at', { ascending: true }))

      const finishedIds = sessions.filter(s => s.completed_at).map(s => s.id)
      const answers = await fetchInChunks(finishedIds, ids => supabase
        .from('answers')
        .select('id, session_id, question_id, sub_question_id, user_answer, is_correct')
        .in('session_id', ids)
        .order('id'))

      const testIds = [...new Set(sessions.map(s => s.test_id))]
      const questions = await fetchInChunks(testIds, ids => supabase
        .from('questions')
        .select('*, sub_questions(*)')
        .in('test_id', ids)
        .order('id'))

      const tests = testsRes.data || []
      const activeTests = tests.filter(test => test.active)
      const finishedSessions = sessions.filter(s => s.completed_at)
      const readiness = calculateReadiness({ tests: activeTests, sessions: finishedSessions })
      const report = buildStudentReport({ sessions, answers, questions, tests })

      setState({
        loading: false,
        error: null,
        data: {
          profile: profileRes.data,
          tests,
          activeTests,
          readiness,
          weakestTest: weakestTest(activeTests, finishedSessions),
          guidance: guidanceRes.error ? null : (guidanceRes.data?.[0] || null),
          report,
        },
      })
    } catch (err) {
      console.error('useStudentReport:', err)
      setState({ loading: false, error: 'signal.loadError', data: null })
    }
  }, [userId])

  useEffect(() => { load() }, [load])

  const setGuidance = useCallback(guidance => {
    setState(s => (s.data ? { ...s, data: { ...s.data, guidance } } : s))
  }, [])

  return { ...state, reload: load, setGuidance }
}
