// Thin client for the Sahaj API (worker/index.ts).
import type { PlanSummary } from './plans'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch('/api/' + path, {
    method: opts.method ?? 'GET',
    credentials: 'same-origin',
    headers: { 'X-Sahaj': '1', ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  })
  const type = res.headers.get('Content-Type') ?? ''
  if (!type.includes('application/json')) throw new ApiError(res.status === 200 ? 404 : res.status, 'No API here')
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? 'Something went wrong.')
  return data as T
}

export interface Me {
  user: { id: string; email: string; name: string; role: string; mustChange: boolean; superadmin?: boolean }
  clinic: { id: string; name: string; type: string; data: Record<string, unknown> } | null
  whatsapp?: boolean
  plan?: PlanSummary
}

/** 'app' when signed in, 'login' when the API is there but nobody is signed in, 'demo' when there is no API (the hosted preview). */
export async function detect(): Promise<{ mode: 'app' | 'login' | 'demo'; me?: Me }> {
  try {
    const me = await api<Me>('me')
    return { mode: 'app', me }
  } catch (e) {
    if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return { mode: 'login' }
    if (e instanceof ApiError && e.status === 404) return { mode: 'demo' }
    // network failure: if we were signed in before, assume the app and let offline mode take over
    return { mode: localStorage.getItem('sahaj.lastUser') ? 'login' : 'demo' }
  }
}

export function uid(prefix = '') {
  const b = crypto.getRandomValues(new Uint8Array(9))
  return prefix + Array.from(b, (x) => x.toString(36).padStart(2, '0')).join('').slice(0, 14)
}
