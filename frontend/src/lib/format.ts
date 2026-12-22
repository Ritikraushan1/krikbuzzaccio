/** Badge colour for a role code. */
export function roleTone(code: string): 'danger' | 'warning' | 'neutral' | 'info' {
  if (code === 'super_admin') return 'danger'
  if (code === 'admin') return 'warning'
  if (code === 'fan') return 'neutral'
  return 'info'
}

const dateTime = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

export const formatDateTime = (iso: string | null | undefined) => (iso ? dateTime.format(new Date(iso)) : '—')

/** 'match_manager' → 'Match Manager' */
export const humanize = (code: string) =>
  code.split(/[_.]/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')

/** Value for <input type="datetime-local" min> in the user's local time. */
export function localDateTimeInputValue(date = new Date()) {
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}
