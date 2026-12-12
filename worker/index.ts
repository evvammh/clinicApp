// Sahaj API on Cloudflare Workers + D1.
// Serves /api/* and hands everything else to the static front end.
//
// Security notes
// - Passwords: PBKDF2-SHA256, 100,000 iterations, 16-byte random salt.
// - Sessions: random 32-byte token in an HttpOnly, Secure, SameSite=Strict cookie;
//   only its SHA-256 is stored. 30-day expiry.
// - Every query is scoped to the signed-in user's clinic_id.
// - Writes need the X-Sahaj header and a same-origin Origin (CSRF guard).
// - Login is throttled per email: 8 failures in 15 minutes locks for 15 minutes.

interface Env {
  DB: D1Database
  ASSETS: Fetcher
}

interface Session { userId: string; clinicId: string; email: string; name: string; role: string; mustChange: boolean }

const KINDS = new Set(['patient', 'session', 'appointment', 'invoice'])
const COOKIE = 'sahaj_sid'
const SESSION_DAYS = 30
const ITER = 100_000

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url)
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req)
    try {
      return await route(req, env, url)
    } catch (e) {
      console.error('api error', e)
      return json({ error: 'Something went wrong. Please try again.' }, 500)
    }
  },
} satisfies ExportedHandler<Env>

async function route(req: Request, env: Env, url: URL): Promise<Response> {
  const p = url.pathname
  const m = req.method

  if (m !== 'GET' && !sameOrigin(req, url)) return json({ error: 'Blocked request.' }, 403)

  if (p === '/api/health') return json({ ok: true })
  if (p === '/api/login' && m === 'POST') return login(req, env)
  if (p === '/api/logout' && m === 'POST') return logout(req, env)

  // Public: a patient's own exercise plan, opened from the WhatsApp link
  const pub = p.match(/^\/api\/p\/([A-Za-z0-9_-]{16,40})$/)
  if (pub && m === 'GET') {
    const r = await env.DB.prepare('SELECT data, updated_at FROM shares WHERE token = ?').bind(pub[1]).first<{ data: string; updated_at: string }>()
    if (!r) return json({ error: 'This link is no longer active. Please ask your clinic for a new one.' }, 404)
    return json({ ...JSON.parse(r.data), updatedAt: r.updated_at })
  }

  const s = await currentSession(req, env)
  if (!s) return json({ error: 'Please sign in.' }, 401)

  if (p === '/api/me' && m === 'GET') {
    const clinic = await env.DB.prepare('SELECT id, name, type, data FROM clinics WHERE id = ?').bind(s.clinicId).first<{ id: string; name: string; type: string; data: string }>()
    return json({ user: { id: s.userId, email: s.email, name: s.name, role: s.role, mustChange: s.mustChange }, clinic: clinic && { ...clinic, data: JSON.parse(clinic.data) } })
  }
  if (p === '/api/password' && m === 'POST') return changePassword(req, env, s)
  if (s.mustChange) return json({ error: 'Please set a new password first.' }, 403)

  if (p === '/api/data' && m === 'GET') {
    const rows = await env.DB.prepare('SELECT kind, data FROM records WHERE clinic_id = ? AND deleted = 0').bind(s.clinicId).all<{ kind: string; data: string }>()
    const out: Record<string, unknown[]> = { patient: [], session: [], appointment: [], invoice: [] }
    for (const r of rows.results) out[r.kind]?.push(JSON.parse(r.data))
    await audit(env, s, 'read', 'all', null)
    return json(out)
  }

  if (p === '/api/share' && m === 'POST') {
    const body = await readJson(req)
    const patientId = String(body?.patientId ?? '').slice(0, 80)
    const plan = body?.plan
    if (!patientId || typeof plan !== 'object' || !plan) return json({ error: 'Missing plan.' }, 400)
    const data = JSON.stringify({
      first: String(plan.first ?? '').slice(0, 40), clinic: String(plan.clinic ?? '').slice(0, 120), phone: String(plan.phone ?? '').slice(0, 30),
      doctor: String(plan.doctor ?? '').slice(0, 80), next: String(plan.next ?? '').slice(0, 40), lang: plan.lang === 'hi' ? 'hi' : 'en',
      exercises: Array.isArray(plan.exercises) ? plan.exercises.slice(0, 20).map((x: any) => ({ id: String(x.id).slice(0, 40), sets: +x.sets || 1, reps: +x.reps || 1, hold: x.hold ? +x.hold : undefined, freq: String(x.freq ?? '').slice(0, 30) })) : [],
    })
    const existing = await env.DB.prepare('SELECT token FROM shares WHERE clinic_id = ? AND patient_id = ?').bind(s.clinicId, patientId).first<{ token: string }>()
    const token = existing?.token ?? b64url(crypto.getRandomValues(new Uint8Array(18)))
    await env.DB.prepare(
      `INSERT INTO shares (token, clinic_id, patient_id, data, updated_at) VALUES (?, ?, ?, ?, datetime('now'))
       ON CONFLICT (clinic_id, patient_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
    ).bind(token, s.clinicId, patientId, data).run()
    await audit(env, s, 'share', 'patient', patientId)
    return json({ token })
  }

  if (p === '/api/clinic' && m === 'PUT') {
    const body = await readJson(req)
    const name = String(body?.name ?? '').slice(0, 120).trim()
    if (!name) return json({ error: 'Clinic name is required.' }, 400)
    const data = JSON.stringify(body?.data ?? {})
    if (data.length > 50_000) return json({ error: 'Too large.' }, 413)
    await env.DB.prepare('UPDATE clinics SET name = ?, data = ? WHERE id = ?').bind(name, data, s.clinicId).run()
    await audit(env, s, 'update', 'clinic', s.clinicId)
    return json({ ok: true })
  }

  const rec = p.match(/^\/api\/records\/([a-z]+)\/([A-Za-z0-9_.:-]{1,80})$/)
  if (rec) {
    const [, kind, id] = rec
    if (!KINDS.has(kind)) return json({ error: 'Unknown record type.' }, 400)
    if (m === 'PUT') {
      const body = await readJson(req)
      if (!body || typeof body.data !== 'object' || body.data === null) return json({ error: 'Missing data.' }, 400)
      const data = JSON.stringify({ ...body.data, id })
      if (data.length > 500_000) return json({ error: 'Record too large.' }, 413)
      await env.DB.prepare(
        `INSERT INTO records (clinic_id, kind, id, data, updated_at, updated_by, deleted) VALUES (?, ?, ?, ?, datetime('now'), ?, 0)
         ON CONFLICT (clinic_id, kind, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at, updated_by = excluded.updated_by, deleted = 0`,
      ).bind(s.clinicId, kind, id, data, s.userId).run()
      await audit(env, s, 'write', kind, id)
      return json({ ok: true })
    }
    if (m === 'DELETE') {
      await env.DB.prepare(`UPDATE records SET deleted = 1, updated_at = datetime('now'), updated_by = ? WHERE clinic_id = ? AND kind = ? AND id = ?`).bind(s.userId, s.clinicId, kind, id).run()
      await audit(env, s, 'delete', kind, id)
      return json({ ok: true })
    }
  }

  return json({ error: 'Not found.' }, 404)
}

// ---------- auth ----------

async function login(req: Request, env: Env) {
  const body = await readJson(req)
  const email = String(body?.email ?? '').trim().toLowerCase().slice(0, 200)
  const password = String(body?.password ?? '')
  if (!email || !password) return json({ error: 'Enter your email and password.' }, 400)

  const fails = await env.DB.prepare(`SELECT COUNT(*) AS n FROM login_attempts WHERE email = ? AND at > datetime('now', '-15 minutes')`).bind(email).first<{ n: number }>()
  if ((fails?.n ?? 0) >= 8) return json({ error: 'Too many attempts. Wait 15 minutes and try again.' }, 429)

  const u = await env.DB.prepare('SELECT id, clinic_id, password_hash FROM users WHERE email = ?').bind(email).first<{ id: string; clinic_id: string; password_hash: string }>()
  const ok = u ? await verifyPassword(password, u.password_hash) : (await verifyPassword(password, DUMMY_HASH), false)
  if (!u || !ok) {
    await env.DB.prepare('INSERT INTO login_attempts (email) VALUES (?)').bind(email).run()
    return json({ error: 'That email and password do not match.' }, 401)
  }

  const token = b64url(crypto.getRandomValues(new Uint8Array(32)))
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString()
  await env.DB.batch([
    env.DB.prepare('INSERT INTO auth_sessions (token_hash, user_id, clinic_id, expires_at) VALUES (?, ?, ?, ?)').bind(await sha256(token), u.id, u.clinic_id, expires),
    env.DB.prepare(`UPDATE users SET last_login_at = datetime('now') WHERE id = ?`).bind(u.id),
    env.DB.prepare('DELETE FROM login_attempts WHERE email = ?').bind(email),
    env.DB.prepare(`DELETE FROM auth_sessions WHERE expires_at < ?`).bind(new Date().toISOString()),
    env.DB.prepare(`INSERT INTO audit_log (clinic_id, user_id, action) VALUES (?, ?, 'login')`).bind(u.clinic_id, u.id),
  ])
  return json({ ok: true }, 200, { 'Set-Cookie': `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_DAYS * 86400}` })
}

async function logout(req: Request, env: Env) {
  const token = readCookie(req, COOKIE)
  if (token) await env.DB.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').bind(await sha256(token)).run()
  return json({ ok: true }, 200, { 'Set-Cookie': `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0` })
}

async function changePassword(req: Request, env: Env, s: Session) {
  const body = await readJson(req)
  const current = String(body?.current ?? '')
  const next = String(body?.next ?? '')
  if (next.length < 10) return json({ error: 'Use at least 10 characters.' }, 400)
  const u = await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(s.userId).first<{ password_hash: string }>()
  if (!u || !(await verifyPassword(current, u.password_hash))) return json({ error: 'Your current password is not right.' }, 401)
  if (current === next) return json({ error: 'Choose a password different from the current one.' }, 400)
  const token = readCookie(req, COOKIE)!
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET password_hash = ?, must_change = 0 WHERE id = ?').bind(await hashPassword(next), s.userId),
    // sign out every other device
    env.DB.prepare('DELETE FROM auth_sessions WHERE user_id = ? AND token_hash != ?').bind(s.userId, await sha256(token)),
    env.DB.prepare(`INSERT INTO audit_log (clinic_id, user_id, action) VALUES (?, ?, 'password_change')`).bind(s.clinicId, s.userId),
  ])
  return json({ ok: true })
}

async function currentSession(req: Request, env: Env): Promise<Session | null> {
  const token = readCookie(req, COOKIE)
  if (!token || token.length > 100) return null
  const r = await env.DB.prepare(
    `SELECT u.id AS userId, u.clinic_id AS clinicId, u.email, u.name, u.role, u.must_change AS mustChange
     FROM auth_sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
  ).bind(await sha256(token), new Date().toISOString()).first<Omit<Session, "mustChange"> & { mustChange: number }>()
  return r ? { ...r, mustChange: !!r.mustChange } : null
}

// ---------- crypto ----------

const DUMMY_HASH = 'pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'

async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const bits = await pbkdf2(password, salt, ITER)
  return `pbkdf2$${ITER}$${b64(salt)}$${b64(bits)}`
}

async function verifyPassword(password: string, stored: string) {
  const [alg, it, saltB64, hashB64] = stored.split('$')
  if (alg !== 'pbkdf2') return false
  const bits = await pbkdf2(password, unb64(saltB64), Number(it))
  return timingSafeEqual(bits, unb64(hashB64))
}

async function pbkdf2(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256))
}

async function sha256(s: string) {
  return b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))))
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]
  return d === 0
}

const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u))
const b64url = (u: Uint8Array) => b64(u).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

// ---------- helpers ----------

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } })
}

async function readJson(req: Request): Promise<Record<string, any> | null> {
  try { return (await req.json()) as Record<string, any> } catch { return null }
}

function readCookie(req: Request, name: string) {
  const c = req.headers.get('Cookie') ?? ''
  const m = c.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`))
  return m ? m[1] : null
}

function sameOrigin(req: Request, url: URL) {
  if (req.headers.get('X-Sahaj') !== '1') return false
  const origin = req.headers.get('Origin')
  return !origin || origin === url.origin
}

async function audit(env: Env, s: Session, action: string, kind: string | null, id: string | null) {
  await env.DB.prepare('INSERT INTO audit_log (clinic_id, user_id, action, kind, record_id) VALUES (?, ?, ?, ?, ?)').bind(s.clinicId, s.userId, action, kind, id).run()
}
