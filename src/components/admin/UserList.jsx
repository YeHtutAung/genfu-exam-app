import { Link } from 'react-router-dom'
import { useI18n } from '../../lib/i18n'
import Badge from '../ui/Badge'
import Button from '../ui/Button'
import Card from '../ui/Card'

export default function UserList({ users, currentUserId, pendingUserId, onChangeRole }) {
  const { language, t } = useI18n()
  const locale = language === 'ja' ? 'ja-JP' : language === 'my' ? 'my-MM' : 'en-US'
  const rowProps = user => ({ user, locale, isSelf: user.id === currentUserId, pending: pendingUserId === user.id, onChangeRole })
  return <><div className="hidden overflow-hidden rounded-2xl border border-theme-border bg-surface lg:block"><table className="w-full text-left text-sm"><thead className="border-b border-theme-border bg-[#FAF8F3] text-xs text-text-secondary"><tr><th className="px-5 py-3">{t('admin.email')}</th><th className="px-5 py-3">{t('admin.role')}</th><th className="px-5 py-3">{t('admin.createdAt')}</th><th className="px-5 py-3 text-right">{t('admin.examCount')}</th><th className="px-5 py-3 text-right">{t('admin.bestScore')}</th><th className="px-5 py-3 text-right">{t('student.testsPassed')}</th><th className="px-5 py-3">{t('student.lastAttempt')}</th><th className="px-5 py-3 text-right">{t('admin.actions')}</th></tr></thead><tbody>{users.map(user => <UserRow key={user.id} {...rowProps(user)} />)}</tbody></table></div><div className="space-y-3 lg:hidden">{users.map(user => <UserCard key={user.id} {...rowProps(user)} />)}</div></>
}

function Avatar({ email }) { return <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#17150F] text-[11px] font-extrabold text-white">{email?.slice(0, 2).toUpperCase()}</span> }
function Role({ role }) { const { t } = useI18n(); return <Badge className={role === 'admin' ? 'bg-[#17150F] text-white' : 'bg-[#EAE5D8] text-text-secondary'}>{role === 'admin' ? t('admin.adminRole') : t('admin.userRole')}</Badge> }
function Score({ score }) { const tone = score >= 45 ? 'text-correct' : score >= 40 ? 'text-warning' : 'text-wrong'; return <strong className={`num ${score == null ? 'text-text-secondary' : tone}`}>{score ?? '—'}</strong> }

function RoleAction({ user, isSelf, pending, onChangeRole, className = '' }) {
  const { t } = useI18n()
  // Admins can't demote themselves here; the server enforces this too.
  if (isSelf) return <span className={`text-xs font-semibold text-text-secondary ${className}`}>{t('admin.you')}</span>
  const isAdmin = user.role === 'admin'
  return (
    <Button
      onClick={() => onChangeRole(user, isAdmin ? 'user' : 'admin')}
      disabled={pending}
      variant="outline"
      size="sm"
      className={`${isAdmin ? 'border-wrong/40 text-wrong hover:bg-wrong/5' : ''} ${className}`}
    >
      {isAdmin ? t('admin.removeAdmin') : t('admin.makeAdmin')}
    </Button>
  )
}

function UserRow(props) { const { user, locale } = props; return <tr className="border-b border-theme-border last:border-0"><td className="px-5 py-4"><div className="flex items-center gap-3"><Avatar email={user.email} /><Link to={`/admin/users/${user.id}`} className="font-semibold text-text-primary hover:text-primary hover:underline">{user.email}</Link></div></td><td className="px-5 py-4"><Role role={user.role} /></td><td className="num px-5 py-4 text-text-secondary">{new Date(user.created_at).toLocaleDateString(locale)}</td><td className="num px-5 py-4 text-right text-text-primary">{user.exam_count}</td><td className="px-5 py-4 text-right"><Score score={user.best_score} /></td><td className="num px-5 py-4 text-right text-text-primary">{user.tests_passed ?? 0}</td><td className="num px-5 py-4 text-text-secondary"><LastAttempt at={user.last_attempt_at} locale={locale} /></td><td className="px-5 py-4 text-right"><div className="flex justify-end gap-2"><ViewAttempts user={user} /><RoleAction {...props} /></div></td></tr> }
function UserCard(props) { const { user, locale } = props; const { t } = useI18n(); return <Card><div className="flex items-center gap-3"><Avatar email={user.email} /><div className="min-w-0 flex-1"><Link to={`/admin/users/${user.id}`} className="block truncate text-sm font-bold text-text-primary hover:text-primary hover:underline">{user.email}</Link><p className="num text-xs text-text-secondary">{new Date(user.created_at).toLocaleDateString(locale)}</p></div><Role role={user.role} /></div><div className="mt-4 grid grid-cols-3 rounded-xl bg-[#FAF8F3] p-3 text-center text-xs text-text-secondary"><span>{t('signal.examAttempts')} <strong className="num block text-lg text-text-primary">{user.exam_count}</strong></span><span>{t('signal.bestScore')} <Score score={user.best_score} /></span><span>{t('student.testsPassed')} <strong className="num block text-lg text-text-primary">{user.tests_passed ?? 0}</strong></span></div><p className="mt-2 text-xs text-text-secondary">{t('student.lastAttempt')}: <LastAttempt at={user.last_attempt_at} locale={locale} /></p><div className="mt-3 grid grid-cols-2 gap-2"><ViewAttempts user={user} className="w-full" /><RoleAction {...props} className="w-full" /></div></Card> }

function LastAttempt({ at, locale }) { return at ? <>{new Date(at).toLocaleDateString(locale)}</> : <>—</> }
function ViewAttempts({ user, className = '' }) { const { t } = useI18n(); return <Button as={Link} to={`/admin/users/${user.id}`} variant="outline" size="sm" className={className}>{t('student.viewAttempts')}</Button> }
