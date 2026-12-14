export interface Env {
  DB: D1Database
  ASSETS: Fetcher
  FILES: KVNamespace
  // WhatsApp Cloud API (optional; reminders stay off until these are set as secrets)
  WA_TOKEN?: string
  WA_PHONE_ID?: string
  WA_TEMPLATE?: string // approved template name, default "appointment_reminder"
  WA_API_VERSION?: string // default "v26.0"
}

export interface Session { userId: string; clinicId: string; email: string; name: string; role: string; mustChange: boolean; superadmin: boolean }

/** Bump with every change the front end must match; pages from an older build reload themselves at sign-in. */
export const API_VERSION = 4

export function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Sahaj-Version': String(API_VERSION), ...headers } })
}

export async function readJson(req: Request): Promise<Record<string, any> | null> {
  try { return (await req.json()) as Record<string, any> } catch { return null }
}

export function readCookie(req: Request, name: string) {
  const c = req.headers.get('Cookie') ?? ''
  const m = c.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`))
  return m ? m[1] : null
}

export function sameOrigin(req: Request, url: URL) {
  if (req.headers.get('X-Sahaj') !== '1') return false
  const origin = req.headers.get('Origin')
  return !origin || origin === url.origin
}

export async function audit(env: Env, s: Session, action: string, kind: string | null, id: string | null) {
  await env.DB.prepare('INSERT INTO audit_log (clinic_id, user_id, action, kind, record_id) VALUES (?, ?, ?, ?, ?)').bind(s.clinicId, s.userId, action, kind, id).run()
}
