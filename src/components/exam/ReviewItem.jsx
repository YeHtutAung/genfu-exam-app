import ImageRenderer from '../signs/ImageRenderer'
import Card from '../ui/Card'
import Badge from '../ui/Badge'
import { VerdictIcon, VerdictPill } from './AnswerVerdict'
import { useI18n } from '../../lib/i18n'
import { scoreQuestion } from '../../lib/attempts'

// One reviewed question with the answer given and the correct answer.
// Used by the learner Results page and by the admin attempt breakdown.
//   showPoints   – show points earned out of points possible (admin view)
//   answerLabel  – label for the given answer (defaults to "Your answer")
//   missedBefore – mark a question this learner also missed in an earlier attempt
export default function ReviewItem({ question, answerMap, showPoints = false, answerLabel, missedBefore = false }) {
  const { t, field } = useI18n()
  const isScenario = question.type === 'scenario'
  const hint = field(question, 'hint')
  const givenLabel = answerLabel || t('common.yourAnswer')
  const scored = scoreQuestion(question, answerMap)

  const verdict = (
    <div className="mb-1.5 flex flex-wrap items-center gap-2">
      <VerdictPill status={scored.status} />
      {showPoints && (
        <Badge tone={scored.status === 'correct' ? 'correct' : scored.status === 'unanswered' ? 'default' : 'wrong'} className="num">
          {t('student.pointsEarned', { earned: scored.earned, possible: scored.possible })}
        </Badge>
      )}
      {missedBefore && <Badge tone="ai">{t('student.missedBefore')}</Badge>}
    </div>
  )

  if (isScenario) {
    return (
      <Card>
        <div className="min-w-0">
          {verdict}
          <Badge tone="ai" className="mb-1 rounded">
            {showPoints && <span className="font-medium">{t('common.questionShort')}{question.question_number} · </span>}
            {t('exam.dangerScenario')} ({question.points}{t('common.points')})
          </Badge>
          <p className="text-sm text-text-primary mt-1 font-jp">{field(question, 'question')}</p>

          {question.image && (
            <div className="my-2">
              <ImageRenderer image={question.image} />
            </div>
          )}

          <div className="mt-2 space-y-1">
            {question.sub_questions.map(sq => {
              const a = answerMap[sq.id]
              const status = scored.subs.find(sub => sub.id === sq.id).status
              return (
                <div key={sq.id} className="flex flex-wrap items-center gap-2 text-xs">
                  <VerdictIcon status={status} className="h-4 w-4" labelled />
                  <span className="text-text-secondary">({sq.sub_number})</span>
                  <span className="text-text-primary">{field(sq, 'text')}</span>
                  <span className="text-text-secondary sm:ml-auto">
                    {givenLabel}: {a?.user_answer === true ? '○' : a?.user_answer === false ? '×' : t('exam.unansweredAnswer')}
                    {' '}/ {t('common.correctAnswer')}: {sq.answer ? '○' : '×'}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      </Card>
    )
  }

  // Standard question
  const a = answerMap[question.id]
  const correct = scored.status === 'correct'
  const givenTone = correct ? 'text-correct' : scored.status === 'wrong' ? 'text-wrong' : 'text-text-secondary'

  return (
    <Card>
      <div className="min-w-0">
        {verdict}
        <p className="text-sm text-text-primary font-jp">
          <span className="font-medium text-text-secondary">{t('common.questionShort')}{question.question_number}.</span>{' '}
          {field(question, 'question')}
        </p>

        {question.image && (
          <div className="my-2">
            <ImageRenderer image={question.image} />
          </div>
        )}

        <div className="mt-1 flex flex-wrap gap-2 text-xs sm:gap-4">
          <span className={`font-semibold ${givenTone}`}>
            {givenLabel}: {a?.user_answer === true ? '○' : a?.user_answer === false ? '×' : t('exam.unansweredAnswer')}
          </span>
          <span className="text-text-secondary">
            {t('common.correctAnswer')}: {question.answer ? '○' : '×'}
          </span>
        </div>

        {!correct && hint && (
          <p className="mt-1 text-xs text-primary">{hint}</p>
        )}
      </div>
    </Card>
  )
}
