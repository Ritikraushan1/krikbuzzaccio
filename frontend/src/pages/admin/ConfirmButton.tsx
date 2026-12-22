import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from 'react'
import { Button } from '../../components/ui'

/**
 * Two-step inline confirmation instead of window.confirm(): the first click reveals
 * "Confirm / Cancel" and moves focus to Confirm; Escape or Cancel backs out.
 */
export function ConfirmButton({
  children,
  confirmLabel = 'Confirm',
  prompt,
  onConfirm,
  loading,
  variant = 'danger',
  size = 'md',
}: {
  children: ReactNode
  confirmLabel?: string
  prompt?: string
  onConfirm: () => void
  loading?: boolean
  variant?: ComponentProps<typeof Button>['variant']
  size?: 'sm' | 'md'
}) {
  const [asking, setAsking] = useState(false)
  const confirmRef = useRef<HTMLButtonElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (asking) confirmRef.current?.focus()
  }, [asking])

  const cancel = () => {
    setAsking(false)
    requestAnimationFrame(() => triggerRef.current?.focus())
  }

  if (!asking) {
    return (
      <Button ref={triggerRef} variant={variant} size={size} loading={loading} onClick={() => setAsking(true)}>
        {children}
      </Button>
    )
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2" onKeyDown={(e) => e.key === 'Escape' && cancel()}>
      {prompt && <span className="text-sm text-muted">{prompt}</span>}
      <Button
        ref={confirmRef}
        variant="danger"
        size={size}
        onClick={() => {
          setAsking(false)
          onConfirm()
        }}
      >
        {confirmLabel}
      </Button>
      <Button variant="ghost" size={size} onClick={cancel}>
        Cancel
      </Button>
    </div>
  )
}
