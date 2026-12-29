import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import useAuthStore from '../../store/authStore'
import useToast from '../ui/useToast'
import { useI18n } from '../../lib/i18n'

// Avatar button that opens language, theme and logout.
//   placement – 'below' (top bars) or 'above' (bottom of the admin sidebar)
export default function AccountMenu({ theme, toggleTheme, placement = 'below' }) {
  const { t, language, setLanguage, languages } = useI18n()
  const user = useAuthStore(s => s.user)
  const signOut = useAuthStore(s => s.signOut)
  const { showToast } = useToast()
  const [open, setOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const rootRef = useRef(null)
  const triggerRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const onPointerDown = event => {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    const onKeyDown = event => {
      if (event.key !== 'Escape') return
      setOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const handleSignOut = async () => {
    setSigningOut(true)
    const { error } = await signOut()
    if (error) {
      setSigningOut(false)
      showToast(t('account.logoutError'), 'error')
    }
  }

  const initials = user?.email?.slice(0, 2).toUpperCase() || '??'
  const position = placement === 'above' ? 'bottom-full left-0 mb-2' : 'right-0 top-full mt-2'

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(value => !value)}
        aria-label={t('account.menu')}
        aria-expanded={open}
        className="flex h-11 w-11 items-center justify-center rounded-full"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#33302A] bg-[#17150F] text-xs font-bold text-white">{initials}</span>
      </button>

      {open && (
        <div className={`absolute z-50 w-[min(17rem,calc(100vw-2rem))] rounded-2xl border border-theme-border bg-bg p-4 text-text-primary shadow-xl ${position}`}>
          <p className="truncate text-xs font-semibold text-text-secondary">{user?.email}</p>

          <Link
            to="/history"
            onClick={() => setOpen(false)}
            className="mt-4 flex min-h-11 items-center justify-center rounded-xl border border-theme-border bg-surface text-sm font-bold text-text-primary transition-colors hover:border-primary/50"
          >
            {t('history.title')}
          </Link>

          <OptionGroup
            label={t('language.label')}
            options={languages.map(item => ({ value: item.code, label: item.label }))}
            value={language}
            onSelect={setLanguage}
          />
          <OptionGroup
            label={t('account.theme')}
            options={[{ value: 'light', label: t('account.light') }, { value: 'dark', label: t('account.dark') }]}
            value={theme}
            onSelect={value => { if (value !== theme) toggleTheme() }}
          />

          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="mt-4 min-h-11 w-full rounded-xl border border-wrong/40 text-sm font-bold text-wrong transition-colors hover:bg-wrong/10 disabled:opacity-50"
          >
            {t('common.logout')}
          </button>
        </div>
      )}
    </div>
  )
}

function OptionGroup({ label, options, value, onSelect }) {
  return (
    <div role="group" aria-label={label} className="mt-4">
      <p className="mb-1.5 text-xs font-semibold text-text-secondary">{label}</p>
      <div className="flex gap-1.5">
        {options.map(option => (
          <button
            key={option.value}
            type="button"
            onClick={() => onSelect(option.value)}
            aria-pressed={option.value === value}
            className={`min-h-11 flex-1 rounded-xl border px-1 text-xs font-semibold transition-colors ${option.value === value ? 'border-primary bg-primary/10 text-primary' : 'border-theme-border bg-surface text-text-primary hover:border-primary/50'}`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}
