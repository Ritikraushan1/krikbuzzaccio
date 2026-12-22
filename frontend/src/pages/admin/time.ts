const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

/** "in 5 hours", "40 minutes ago" */
export function relativeTime(iso: string, now = Date.now()) {
  const diff = new Date(iso).getTime() - now
  const mins = Math.round(diff / 60_000)
  if (Math.abs(mins) < 60) return rtf.format(mins, 'minute')
  const hrs = Math.round(mins / 60)
  if (Math.abs(hrs) < 48) return rtf.format(hrs, 'hour')
  return rtf.format(Math.round(hrs / 24), 'day')
}

export const dateTime = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
