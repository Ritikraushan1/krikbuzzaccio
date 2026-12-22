import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useAuth } from '../auth/auth-context'
import { errorMessage } from '../lib/api'
import { humanize, roleTone } from '../lib/format'
import { Alert, Badge, Button } from './ui'

/** Disclosure menu: Escape or a click outside closes it and returns focus to the trigger. */
export function UserMenu() {
  const { user, logout, logoutAll } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const panelId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    const onClick = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onClick)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onClick)
    }
  }, [open])

  if (!user) return null
  const initials = user.name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase()

  const signOut = () => {
    logout()
    navigate('/login', { replace: true })
  }

  const signOutEverywhere = async () => {
    setBusy(true)
    setError(null)
    try {
      await logoutAll()
      navigate('/login', { replace: true })
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-11 items-center gap-2 rounded-full py-1 pr-1 pl-1 hover:bg-surface-2 sm:pr-3"
      >
        <span aria-hidden="true" className="grid size-9 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-fg">
          {initials || '?'}
        </span>
        <span className="hidden max-w-32 truncate text-sm font-medium sm:inline">{user.name}</span>
        <span className="sr-only">Account menu</span>
      </button>

      {open && (
        <div
          id={panelId}
          className="absolute right-0 z-20 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-surface p-3 shadow-lg"
        >
          <p className="truncate font-semibold">{user.name}</p>
          <p className="truncate text-sm text-muted">{user.email}</p>
          <div className="mt-2 flex flex-wrap gap-1">
            {user.roles.map((r) => (
              <Badge key={r} tone={roleTone(r)}>
                {humanize(r)}
              </Badge>
            ))}
          </div>
          {error && (
            <div className="mt-3">
              <Alert>{error}</Alert>
            </div>
          )}
          <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
            <Button variant="secondary" block onClick={signOut}>
              Sign out
            </Button>
            <Button variant="ghost" block loading={busy} onClick={signOutEverywhere}>
              Sign out of all devices
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
