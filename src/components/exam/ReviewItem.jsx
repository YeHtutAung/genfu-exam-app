import ImageRenderer from '../signs/ImageRenderer'
import Card from '../ui/Card'
import Badge from '../ui/Badge'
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
  const scored = showPoints ? scoreQuestion(question, answerMap) : null

  const extras = (showPoints || missedBefore) && (
    <div className="mb-1 flex flex-wrap items-center gap-2">
      {scored && (
        <Badge tone={scored.status === 'correct' ? 'correct' : scored.status === 'unanswered' ? 'warning' : 'wrong'} className="num">
          {t('student.pointsEarned', { earned: scored.earned, possible: scored.possible })}
        </Badge>
      )}
      {scored?.status === 'unanswered' && <Badge tone="warning">{t('common.unanswered')}</Badge>}
      {missedBefore && <Badge tone="ai">{t('student.missedBefore')}</Badge>}
    </div>
  )

  if (isScenario) {
    const allCorrect = question.sub_questions.every(sq => answerMap[sq.id]?.is_correct)
    return (
      <Card>
        <div className="flex items-start gap-3">
          <Badge tone={allCorrect ? 'correct' : 'wrong'} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full px-0 py-0 text-sm font-bold">
            {allCorrect ? '○' : '×'}
          </Badge>
          <div className="min-w-0 flex-1">
            {extras}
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
                return (
                  <div key={sq.id} className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={a?.is_correct ? 'text-correct font-semibold' : 'text-wrong font-semibold'}>
                      {a?.is_correct ? '○' : '×'}
                    </span>
                    <span className="text-text-secondary">({sq.sub_number})</span>
                    <span className="text-text-primary">{field(sq, 'text')}</span>
                    <span className="text-text-secondary sm:ml-auto">
                      {givenLabel}: {a?.user_answer === true ? '○' : a?.user_answer === false ? '×' : '—'}
                      {' '}/ {t('common.correct')}: {sq.answer ? '○' : '×'}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </Card>
    )
  }

  // Standard question
  const a = answerMap[question.id]
  const correct = a?.is_correct

  return (
    <Card>
        <div className="flex items-start gap-3">
          <Badge tone={correct ? 'correct' : 'wrong'} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full px-0 py-0 text-sm font-bold">
            {correct ? '○' : '×'}
          </Badge>
        <div className="min-w-0 flex-1">
          {extras}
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
            <span className={a?.user_answer === question.answer ? 'text-correct font-semibold' : 'text-wrong font-semibold'}>
              {givenLabel}: {a?.user_answer === true ? '○' : a?.user_answer === false ? '×' : t('exam.unansweredAnswer')}
            </span>
            <span className="text-text-secondary">
              {t('common.correct')}: {question.answer ? '○' : '×'}
            </span>
          </div>

          {!correct && hint && (
            <p className="mt-1 text-xs text-primary">{hint}</p>
          )}
        </div>
      </div>
    </Card>
  )
}
