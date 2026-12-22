import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Logo } from '../components/Logo'

export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center bg-bg px-4 py-8 sm:justify-center">
      <Link to="/" className="mb-6 flex min-h-11 items-center gap-2 text-lg font-bold tracking-tight">
        <Logo className="size-8" />
        <span>
          Krikbuzz <span className="text-ball">Live</span>
        </span>
      </Link>
      <main id="main" className="w-full max-w-sm">
        <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6">
          <h1 className="text-xl font-bold tracking-tight">{title}</h1>
          <p className="mt-1 mb-5 text-sm text-muted">{subtitle}</p>
          {children}
        </div>
        <p className="mt-5 text-center text-sm text-muted">{footer}</p>
      </main>
    </div>
  )
}
