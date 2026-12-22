import { type FormEvent, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../auth/auth-context'
import { Icon } from '../components/Icon'
import { Alert, Button, PasswordField, RequiredNote, TextField } from '../components/ui'
import { ApiError, errorMessage, fieldErrorsFrom } from '../lib/api'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { focusFirstInvalid } from '../lib/forms'
import { AuthLayout } from './AuthLayout'

type Fields = { name: string; email: string; password: string }
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Mirrors the server's rules so most mistakes are caught before a round trip.
function validate({ name, email, password }: Fields): Partial<Fields> {
  const errors: Partial<Fields> = {}
  if (!name.trim()) errors.name = 'Enter your name'
  else if (name.trim().length > 60) errors.name = 'Keep it under 60 characters'
  if (!EMAIL_RE.test(email.trim())) errors.email = 'Enter a valid email, like you@example.com'
  if (password.length < 8) errors.password = 'Use at least 8 characters'
  else if (password.length > 128) errors.password = 'Use at most 128 characters'
  return errors
}

export function SignupPage() {
  useDocumentTitle('Sign up')
  const { signup } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: { pathname: string; search: string } } | null)?.from
  const formRef = useRef<HTMLFormElement>(null)

  const [fields, setFields] = useState<Fields>({ name: '', email: '', password: '' })
  const [errors, setErrors] = useState<Partial<Fields>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [emailTaken, setEmailTaken] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const set = (key: keyof Fields) => (e: { target: { value: string } }) => setFields((f) => ({ ...f, [key]: e.target.value }))

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const next = validate(fields)
    setErrors(next)
    setFormError(null)
    setEmailTaken(false)
    if (Object.keys(next).length) return focusFirstInvalid(formRef.current)

    setSubmitting(true)
    try {
      await signup({ name: fields.name.trim(), email: fields.email.trim(), password: fields.password })
      navigate(from ? `${from.pathname}${from.search}` : '/', { replace: true })
    } catch (err) {
      setSubmitting(false)
      if (err instanceof ApiError && err.status === 409) {
        setEmailTaken(true)
        setErrors({ email: 'An account with this email already exists' })
        return focusFirstInvalid(formRef.current)
      }
      const serverFields = fieldErrorsFrom(err)
      if (Object.keys(serverFields).length) {
        setErrors(serverFields)
        return focusFirstInvalid(formRef.current)
      }
      setFormError(errorMessage(err))
    }
  }

  return (
    <AuthLayout
      title="Join the match"
      subtitle="Free account. Predict every over and climb the leaderboard."
      pass="New fan"
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" state={location.state} className="font-medium text-primary underline-offset-2 hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <form ref={formRef} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <div className="flex items-center gap-3 rounded-xl border-2 border-primary bg-primary-soft p-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-fg">
            <Icon name="fan" />
          </span>
          <div className="text-sm">
            <p className="font-semibold text-primary">You'll join as a Fan</p>
            <p className="text-muted">Commentator, match manager and admin access is given by an admin later.</p>
          </div>
        </div>
        <RequiredNote />
        {formError && <Alert>{formError}</Alert>}
        {emailTaken && (
          <Alert tone="info">
            Looks like you already have an account.{' '}
            <Link to="/login" state={location.state} className="font-semibold underline">
              Log in instead
            </Link>
          </Alert>
        )}
        <TextField label="Name" name="name" autoComplete="name" maxLength={60} value={fields.name} onChange={set('name')} error={errors.name} required />
        <TextField
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          value={fields.email}
          onChange={set('email')}
          error={errors.email}
          required
        />
        <PasswordField
          label="Password"
          name="password"
          autoComplete="new-password"
          hint="At least 8 characters"
          value={fields.password}
          onChange={set('password')}
          error={errors.password}
          required
        />
        <Button type="submit" block loading={submitting}>
          {submitting ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
    </AuthLayout>
  )
}
