import { Link } from 'react-router'
import { useAuth } from '../auth/auth-context'
import { Badge, Card } from '../components/ui'
import { humanize, roleTone } from '../lib/format'
import { useDocumentTitle } from '../lib/useDocumentTitle'

export function HomePage() {
  useDocumentTitle('Match centre')
  const { user, status } = useAuth()

  return (
    <Card className="bg-gradient-to-br from-primary-soft to-surface">
      <h1 className="text-2xl font-bold tracking-tight">
        {user ? `Hi ${user.name.split(' ')[0]} 👋` : 'Every ball, live.'}
      </h1>
      <p className="mt-2 max-w-prose text-sm text-muted">
        The live match is coming soon: scores, ball-by-ball commentary, over predictions and fan chat.
      </p>
      {user?.role && (
        <p className="mt-3 flex items-center gap-2 text-sm text-muted">
          Signed in as <Badge tone={roleTone(user.role)}>{humanize(user.role)}</Badge>
        </p>
      )}
      {status === 'anonymous' && (
        <div className="mt-4 grid gap-2 sm:flex">
          <Link to="/signup" className="flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-fg hover:bg-primary-hover">
            Create a free account
          </Link>
          <Link to="/login" className="flex min-h-11 items-center justify-center rounded-lg border border-border bg-surface px-4 text-sm font-medium hover:bg-surface-2">
            Log in
          </Link>
        </div>
      )}
    </Card>
  )
}
