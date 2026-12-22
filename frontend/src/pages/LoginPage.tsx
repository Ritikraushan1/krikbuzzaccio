import { type FormEvent, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../auth/auth-context'
import { demoNameFor, devPreviewEnabled, type PreviewRole, setDevPreview } from '../auth/devPreview'
import { bestRoleFor, canUseRole, LOGIN_ROLES, type LoginRole, RoleMismatchError } from '../auth/roles'
import { Icon } from '../components/Icon'
import { Alert, Button, FieldLegend, PasswordField, RequiredNote, TextField } from '../components/ui'
import { ApiError, errorMessage } from '../lib/api'
import { cx } from '../lib/cx'
import { focusFirstInvalid } from '../lib/forms'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { AuthLayout } from './AuthLayout'

const DEMO_ROLE: Record<LoginRole['code'], PreviewRole> = { fan: 'fan', commentator: 'commentator', match_manager: 'match_manager', admin: 'super_admin' }

export function LoginPage() {
  useDocumentTitle('Log in')
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const from = (location.state as { from?: { pathname: string; search: string } } | null)?.from
  const formRef = useRef<HTMLFormElement>(null)

  // ?as=admin preselects a portal, so staff can bookmark their sign-in link.
  const role = LOGIN_ROLES.find((r) => r.code === params.get('as')) ?? LOGIN_ROLES[0]
  const setRole = (r: LoginRole) => {
    setMismatch(null)
    setParams(r.code === 'fan' ? {} : { as: r.code }, { replace: true, state: location.state })
  }

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [mismatch, setMismatch] = useState<LoginRole | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function signIn(as: LoginRole) {
    const next: typeof errors = {}
    if (!email.trim()) next.email = 'Enter your email'
    if (!password) next.password = 'Enter your password'
    setErrors(next)
    setFormError(null)
    setMismatch(null)
    if (Object.keys(next).length) return focusFirstInvalid(formRef.current)

    setSubmitting(true)
    try {
      await login(email.trim(), password, (user) => canUseRole(user, as))
      navigate(from ? `${from.pathname}${from.search}` : as.home, { replace: true })
    } catch (err) {
      setSubmitting(false)
      if (err instanceof RoleMismatchError) {
        setMismatch(bestRoleFor(err.user))
        return
      }
      setFormError(
        err instanceof ApiError && err.code === 'invalid_credentials'
          ? 'That email and password don’t match. Check them and try again.'
          : errorMessage(err),
      )
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    void signIn(role)
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Pick your gate, then show your pass."
      pass={`${role.label} gate`}
      footer={
        <>
          New to Krikbuzz?{' '}
          <Link to="/signup" state={location.state} className="font-medium text-primary underline-offset-2 hover:underline">
            Create a fan account
          </Link>
        </>
      }
    >
      <form ref={formRef} onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        <RequiredNote />
        <fieldset aria-required="true">
          <FieldLegend required className="mb-2">
            Sign in as
          </FieldLegend>
          <div className="grid grid-cols-2 gap-2">
            {LOGIN_ROLES.map((r) => {
              const checked = r === role
              return (
                <label
                  key={r.code}
                  className={cx(
                    'relative flex cursor-pointer flex-col gap-1 rounded-xl border-2 p-3 transition',
                    'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary',
                    checked ? 'border-primary bg-primary-soft' : 'border-border bg-surface hover:border-primary/50',
                  )}
                >
                  <input type="radio" name="role" value={r.code} checked={checked} onChange={() => setRole(r)} className="sr-only" />
                  <span className="flex items-center gap-2">
                    <span className={cx('grid size-8 place-items-center rounded-lg', checked ? 'bg-primary text-primary-fg' : 'bg-surface-2 text-muted')}>
                      <Icon name={r.icon} className="size-4" />
                    </span>
                    <span className={cx('text-sm font-semibold', checked && 'text-primary')}>{r.label}</span>
                  </span>
                  <span className="text-xs leading-snug text-muted">{r.blurb}</span>
                  {checked && (
                    <span aria-hidden="true" className="absolute top-2 right-2 grid size-5 place-items-center rounded-full bg-primary text-primary-fg">
                      <Icon name="check" className="size-3.5" />
                    </span>
                  )}
                </label>
              )
            })}
          </div>
          {role.code !== 'fan' && <p className="mt-2 text-xs text-muted">Staff access is given by an admin. Your account's real roles are checked when you sign in.</p>}
        </fieldset>

        {formError && <Alert>{formError}</Alert>}
        {mismatch && (
          <Alert tone="warning" title={`This account doesn't have ${role.label} access`}>
            <p>
              It can sign in as <strong>{mismatch.label}</strong>. Ask an admin if you need {role.label.toLowerCase()} access.
            </p>
            <button
              type="button"
              onClick={() => {
                setRole(mismatch)
                void signIn(mismatch)
              }}
              className="mt-2 min-h-9 font-semibold underline underline-offset-2"
            >
              Sign in as {mismatch.label} instead
            </button>
          </Alert>
        )}

        <TextField
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          required
        />
        <PasswordField
          label="Password"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          required
        />
        <Button type="submit" block loading={submitting} className="min-h-12 text-base">
          {submitting ? 'Logging in…' : `Log in as ${role.label}`}
        </Button>
        {devPreviewEnabled && (
          <div className="rounded-2xl border border-dashed border-warning/60 bg-warning-soft/50 p-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold tracking-[0.12em] text-warning uppercase">
              <Icon name="zap" className="size-3.5" /> Demo access · dev only
            </p>
            <p className="mt-1 text-xs text-muted">No backend needed. Explore the {role.label.toLowerCase()} screens with sample data.</p>
            <button
              type="button"
              onClick={() => {
                // Full load: an in-app navigate loses the race with the guest-page redirect to /.
                setDevPreview(DEMO_ROLE[role.code])
                window.location.assign(role.home)
              }}
              className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-stadium px-4 text-sm font-semibold text-white hover:brightness-125"
            >
              <Icon name={role.icon} className="size-4" />
              Demo login as {role.label}
              <span className="font-normal text-white/60">({demoNameFor(DEMO_ROLE[role.code])})</span>
            </button>
          </div>
        )}
      </form>
    </AuthLayout>
  )
}
