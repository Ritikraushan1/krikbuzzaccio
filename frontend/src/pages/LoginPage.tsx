import { type FormEvent, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../auth/auth-context'
import { Alert, Button, PasswordField, TextField } from '../components/ui'
import { ApiError, errorMessage } from '../lib/api'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { focusFirstInvalid } from '../lib/forms'
import { AuthLayout } from './AuthLayout'

export function LoginPage() {
  useDocumentTitle('Log in')
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: { pathname: string; search: string } } | null)?.from
  const formRef = useRef<HTMLFormElement>(null)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const next: typeof errors = {}
    if (!email.trim()) next.email = 'Enter your email'
    if (!password) next.password = 'Enter your password'
    setErrors(next)
    setFormError(null)
    if (Object.keys(next).length) return focusFirstInvalid(formRef.current)

    setSubmitting(true)
    try {
      await login(email.trim(), password)
      navigate(from ? `${from.pathname}${from.search}` : '/', { replace: true })
    } catch (err) {
      setFormError(
        err instanceof ApiError && err.code === 'invalid_credentials'
          ? 'That email and password don’t match. Check them and try again.'
          : errorMessage(err),
      )
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Log in to predict overs, chat with fans and ask the match."
      footer={
        <>
          New to Krikbuzz?{' '}
          <Link to="/signup" state={location.state} className="font-medium text-primary underline-offset-2 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form ref={formRef} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {formError && <Alert>{formError}</Alert>}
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
        <Button type="submit" block loading={submitting}>
          {submitting ? 'Logging in…' : 'Log in'}
        </Button>
      </form>
    </AuthLayout>
  )
}
