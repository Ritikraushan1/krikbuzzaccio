export function Logo({ className = 'size-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <circle cx="16" cy="16" r="14" className="fill-ball" />
      <path
        d="M9 6.5c3.5 5.5 3.5 13.5 0 19M23 6.5c-3.5 5.5-3.5 13.5 0 19"
        fill="none"
        stroke="#fff"
        strokeWidth="1.6"
        strokeDasharray="2 2"
      />
    </svg>
  )
}
