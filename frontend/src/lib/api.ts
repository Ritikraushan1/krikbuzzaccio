export interface FieldIssue {
  path: string
  message: string
}

export class ApiError extends Error {
  status: number
  code: string
  details?: FieldIssue[]

  constructor(status: number, code: string, message: string, details?: FieldIssue[]) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

export const TOKEN_KEY = 'krikbuzz.token'

// Storage can throw (private mode, blocked site data); the app must still work for the session.
export const tokenStore = {
  get(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY)
    } catch {
      return null
    }
  },
  set(token: string | null) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token)
      else localStorage.removeItem(TOKEN_KEY)
    } catch {
      /* ignore */
    }
  },
}

const isDevPreviewOn = () => {
  try {
    return !!localStorage.getItem('krikbuzz.devPreview')
  } catch {
    return false
  }
}

let onUnauthorized: (() => void) | null = null
/** Called when an authenticated request comes back 401 (token expired, revoked or account disabled). */
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  /** Attach the bearer token (default true). Login/signup pass false. */
  auth?: boolean
  signal?: AbortSignal
}

export async function api<T>(path: string, { method = 'GET', body, auth = true, signal }: RequestOptions = {}): Promise<T> {
  // DEV-only UI preview: answer admin reads from sample data while the backend is stopped.
  if (import.meta.env.DEV && path.startsWith('/api/admin/') && isDevPreviewOn()) {
    const { previewApi } = await import('../auth/devPreviewApi')
    return (await previewApi(path, method)) as T
  }
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['content-type'] = 'application/json'
  const token = auth ? tokenStore.get() : null
  if (token) headers.authorization = `Bearer ${token}`

  let res: Response
  try {
    res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal })
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err
    throw new ApiError(0, 'network', "Can't reach the server. Check your connection and try again.")
  }

  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const error = data?.error
    if (res.status === 401 && token) onUnauthorized?.()
    throw new ApiError(res.status, error?.code ?? 'error', friendlyMessage(res.status, error?.message), error?.details)
  }
  return data as T
}

function friendlyMessage(status: number, serverMessage?: string): string {
  if (status === 429) return 'Too many attempts. Please wait a minute and try again.'
  if (status >= 500) return 'Something went wrong on our side. Please try again.'
  return serverMessage ?? `Request failed (${status})`
}

/** Maps server validation details ([{ path, message }]) to { field: message }. */
export function fieldErrorsFrom(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || !err.details) return {}
  return Object.fromEntries(err.details.map((d) => [d.path, d.message]))
}

export const errorMessage = (err: unknown) =>
  err instanceof Error ? err.message : 'Something went wrong. Please try again.'
