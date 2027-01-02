// Sahaj API on Cloudflare Workers + D1.
// Serves /api/* and hands everything else to the static front end.
//
// Security notes
// - Passwords: PBKDF2-SHA256, 100,000 iterations, 16-byte random salt.
// - Sessions: random 32-byte token in an HttpOnly, Secure, SameSite=Strict cookie;
//   only its SHA-256 is stored. 30-day expiry. Switched-off staff are signed out.
// - Every query is scoped to the signed-in user's clinic_id.
// - Roles: owner (everything), physio (clinical work and billing), desk (front desk:
//   patients, bookings, billing, files; no session notes, no settings, no team).
// - Writes need the X-Sahaj header and a same-origin Origin (CSRF guard).
// - Login is throttled per email: 8 failures in 15 minutes locks for 15 minutes.

import { endJoinLink, getJoinLink, joinInfo, joinSubmit, joinsSince, newJoinLink } from './join'
import { b64url, hashPassword, sha256, tempPassword, verifyPassword, DUMMY_HASH } from './crypto'
import { deleteFile, labelFile, readFile, uploadFile } from './files'
import { reminderStatus, runReminders } from './reminders'
import { billImage, billView, createBillLink } from './bills'
import { createRxLink, createSnap, endSnap, rxImage, rxView, snapInfo, snapStatus, snapUpload } from './rx'
import { adminRoute, ownerSubscription, planFor } from './plans'
import { API_VERSION, audit, json, readCookie, readJson, sameOrigin, type Env, type Session } from './util'

const KINDS = new Set(['patient', 'session', 'appointment', 'invoice'])
const ROLES = new Set(['owner', 'physio', 'desk'])
const COOKIE = 'sahaj_sid'
const SESSION_DAYS = 30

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
  // Daily at 18:00 IST (see wrangler.jsonc): WhatsApp reminders for tomorrow's appointments
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runReminders(env).then((r) => console.log('reminders', JSON.stringify(r))))
  },
} satisfies ExportedHandler<Env>

async function route(req: Request, env: Env, url: URL): Promise<Response> {
  const p = url.pathname
  const m = req.method

  if (m !== 'GET' && !sameOrigin(req, url)) return json({ error: 'Blocked request.' }, 403)

  if (p === '/api/health') return json({ ok: true, version: API_VERSION })
  if (p === '/api/login' && m === 'POST') return login(req, env)
  // Who to message from the sign-in page (forgot password, book a demo): only a name and phone
  if (p === '/api/public/contact' && m === 'GET') {
    const r = await env.DB.prepare(`SELECT value FROM app_settings WHERE key = 'payee'`).first<{ value: string }>()
    const v = r ? (JSON.parse(r.value) as { name?: string; phone?: string }) : {}
    const phone = String(v.phone ?? '').replace(/[^\d+]/g, '').slice(0, 16)
    return new Response(JSON.stringify({ name: String(v.name ?? 'Sahaj').slice(0, 60), phone }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' } })
  }
  if (p === '/api/logout' && m === 'POST') return logout(req, env)

  // Public: a patient's own exercise plan, opened from the WhatsApp link
  const pub = p.match(/^\/api\/p\/([A-Za-z0-9_-]{16,40})$/)
  if (pub && m === 'GET') {
    const r = await env.DB.prepare('SELECT data, updated_at FROM shares WHERE token = ?').bind(pub[1]).first<{ data: string; updated_at: string }>()
    if (!r) return json({ error: 'This link is no longer active. Please ask your clinic for a new one.' }, 404)
    return json({ ...JSON.parse(r.data), updatedAt: r.updated_at })
  }

  // Public: an image the clinic chose to show on a patient's Smile plan
  const pubFile = p.match(/^\/api\/p\/([A-Za-z0-9_-]{16,40})\/files\/(f_[A-Za-z0-9_-]{1,40})$/)
  if (pubFile && m === 'GET') {
    const r = await env.DB.prepare('SELECT clinic_id, data FROM shares WHERE token = ?').bind(pubFile[1]).first<{ clinic_id: string; data: string }>()
    const files: string[] = r ? (JSON.parse(r.data).files ?? []) : []
    if (!r || !files.includes(pubFile[2])) return json({ error: 'Not found.' }, 404)
    const meta = await env.DB.prepare(`SELECT data FROM records WHERE clinic_id = ? AND kind = 'file' AND id = ? AND deleted = 0`).bind(r.clinic_id, pubFile[2]).first<{ data: string }>()
    const type = meta ? (JSON.parse(meta.data) as { type: string }).type : ''
    const body = meta && type.startsWith('image/') ? await env.FILES.get(`${r.clinic_id}/${pubFile[2]}`, 'arrayBuffer') : null
    if (!body) return json({ error: 'Not found.' }, 404)
    return new Response(body, { headers: { 'Content-Type': type, 'Cache-Control': 'private, max-age=600', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" } })
  }

  // Public: the doctor's phone sending prescription photos into a visit open on the laptop (one-time link)
  const sn = p.match(/^\/api\/s\/([A-Za-z0-9_-]{20,40})$/)
  if (sn && m === 'GET') return snapInfo(env, sn[1])
  if (sn && m === 'PUT') return snapUpload(req, env, sn[1])
  // Public: a patient checking in by scanning the clinic's QR code
  const jn = p.match(/^\/api\/join\/([A-Za-z0-9_-]{16,40})$/)
  if (jn && m === 'GET') return joinInfo(env, jn[1])
  if (jn && m === 'POST') return joinSubmit(req, env, jn[1])
  // Public: the clinic's logo on pages patients open from a link (exercise plan, prescription, bill)
  const lg = p.match(/^\/api\/public\/logo\/([A-Za-z0-9_-]{16,60})$/)
  if (lg && m === 'GET') {
    const t = lg[1]
    const row = await env.DB.prepare(`SELECT clinic_id FROM shares WHERE token = ?1 UNION ALL SELECT clinic_id FROM rx_links WHERE token = ?1 UNION ALL SELECT clinic_id FROM bill_links WHERE token = ?1 UNION ALL SELECT clinic_id FROM snaps WHERE token = ?1 UNION ALL SELECT clinic_id FROM join_links WHERE token = ?1 LIMIT 1`).bind(t).first<{ clinic_id: string }>()
    const got = row ? await env.FILES.getWithMetadata<{ type: string }>(`${row.clinic_id}/_clinic_logo`, 'arrayBuffer') : null
    if (!got?.value) return new Response(null, { status: 404, headers: { 'Cache-Control': 'private, max-age=300' } })
    return new Response(got.value, { headers: { 'Content-Type': got.metadata?.type ?? 'image/png', 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" } })
  }
  // Public: a bill or receipt, opened from WhatsApp
  const bv = p.match(/^\/api\/bill\/([A-Za-z0-9_-]{20,40})$/)
  if (bv && m === 'GET') return billView(env, bv[1])
  const bi = p.match(/^\/api\/bill\/([A-Za-z0-9_-]{20,40})\/(signature|payqr)$/)
  if (bi && m === 'GET') return billImage(env, bi[1], bi[2] as 'signature' | 'payqr')
  // Public: a patient's handwritten prescription, opened from WhatsApp
  const rv = p.match(/^\/api\/rx\/([A-Za-z0-9_-]{20,40})$/)
  if (rv && m === 'GET') return rxView(env, rv[1])
  const ri = p.match(/^\/api\/rx\/([A-Za-z0-9_-]{20,40})\/files\/(f_[A-Za-z0-9_-]{1,40})$/)
  if (ri && m === 'GET') return rxImage(env, ri[1], ri[2])

  const s = await currentSession(req, env)
  if (!s) return json({ error: 'Please sign in.' }, 401)

  if (p === '/api/me' && m === 'GET') {
    const clinic = await env.DB.prepare('SELECT id, name, type, data FROM clinics WHERE id = ?').bind(s.clinicId).first<{ id: string; name: string; type: string; data: string }>()
    const user = { id: s.userId, email: s.email, name: s.name, role: s.role, mustChange: s.mustChange, superadmin: s.superadmin }
    if (s.superadmin) return json({ user, clinic: null })
    return json({ user, clinic: clinic && { ...clinic, data: JSON.parse(clinic.data) }, whatsapp: !!(env.WA_TOKEN && env.WA_PHONE_ID), plan: await planFor(env, s.clinicId) })
  }
  if (p === '/api/seen' && m === 'POST') { await markSeen(env, s); return json({ ok: true }) }
  if (p === '/api/password' && m === 'POST') return changePassword(req, env, s)
  if (s.mustChange) return json({ error: 'Please set a new password first.' }, 403)

  // Sahaj admin (Manish): only the admin console, never a clinic's patient data
  if (p.startsWith('/api/admin/')) return s.superadmin ? adminRoute(req, env, s, p, m) : json({ error: 'Not found.' }, 404)
  if (s.superadmin) return json({ error: 'The admin login has no clinic of its own.' }, 403)

  const owner = s.role === 'owner'
  const clinical = s.role === 'owner' || s.role === 'physio'

  if (p === '/api/subscription' && m === 'GET') {
    if (!owner) return json({ error: 'Only the clinic owner can see this.' }, 403)
    return ownerSubscription(env, s)
  }

  // Read-only after the plan and its grace days have run out: viewing and exporting still work,
  // saving new or changed records does not. Nothing already saved is touched.
  if (m !== 'GET' && (p.startsWith('/api/records/') || p.startsWith('/api/files') || p === '/api/share')) {
    const plan = await planFor(env, s.clinicId)
    if (plan.state === 'readonly') return json({ error: 'Your Sahaj plan has ended, so the app is read-only. Renew to keep adding patients and sessions.', plan }, 402)
  }

  if (p === '/api/joins' && m === 'GET') return joinsSince(env, s, url.searchParams.get('since'))
  if (p === '/api/join-link') {
    if (m === 'GET') return getJoinLink(env, s)
    if (!owner) return json({ error: 'Only the clinic owner can change this.' }, 403)
    if (m === 'POST') return newJoinLink(env, s)
    if (m === 'DELETE') return endJoinLink(env, s)
  }

  if (p === '/api/data' && m === 'GET') {
    const rows = await env.DB.prepare('SELECT kind, data FROM records WHERE clinic_id = ? AND deleted = 0').bind(s.clinicId).all<{ kind: string; data: string }>()
    const out: Record<string, unknown[]> = { patient: [], session: [], appointment: [], invoice: [], file: [] }
    for (const r of rows.results) {
      if (r.kind === 'session' && !clinical) continue // front desk does not see clinical notes
      out[r.kind]?.push(JSON.parse(r.data))
    }
    const sent = await env.DB.prepare('SELECT appointment_id, status, sent_at FROM reminders WHERE clinic_id = ?').bind(s.clinicId).all<{ appointment_id: string; status: string; sent_at: string }>()
    await audit(env, s, 'read', 'all', null)
    await markSeen(env, s)
    return json({ ...out, reminders: sent.results })
  }

  if (p === '/api/share' && m === 'POST') {
    if (!clinical) return json({ error: 'Only the doctor can send treatment plans.' }, 403)
    const body = await readJson(req)
    const patientId = String(body?.patientId ?? '').slice(0, 80)
    const plan = body?.plan
    if (!patientId || typeof plan !== 'object' || !plan) return json({ error: 'Missing plan.' }, 400)
    const base = {
      first: String(plan.first ?? '').slice(0, 40), clinic: String(plan.clinic ?? '').slice(0, 120), phone: String(plan.phone ?? '').slice(0, 30),
      doctor: String(plan.doctor ?? '').slice(0, 80), lang: plan.lang === 'hi' ? 'hi' : 'en',
    }
    let data: string
    if (plan.kind === 'smile') {
      // Dental Smile plan: tooth chart, treatment steps and chosen images of this patient only
      const fileIds: string[] = Array.isArray(plan.files) ? plan.files.filter((x: unknown) => typeof x === 'string' && /^f_[A-Za-z0-9_-]{1,40}$/.test(x)).slice(0, 8) : []
      const owned = fileIds.length
        ? (await env.DB.prepare(`SELECT id, data FROM records WHERE clinic_id = ? AND kind = 'file' AND deleted = 0 AND id IN (${fileIds.map(() => '?').join(',')})`).bind(s.clinicId, ...fileIds).all<{ id: string; data: string }>()).results
            .filter((r) => (JSON.parse(r.data) as { patientId?: string }).patientId === patientId).map((r) => r.id)
        : []
      const teeth: Record<string, { c?: string; s?: string[] }> = {}
      for (const [k, v] of Object.entries((plan.teeth ?? {}) as Record<string, any>).slice(0, 52)) if (/^[1-8][1-8]$/.test(k) && v && typeof v.c === 'string') teeth[k] = { c: String(v.c).slice(0, 12), ...(Array.isArray(v.s) ? { s: v.s.filter((x: unknown) => typeof x === 'string').slice(0, 5) } : {}) }
      data = JSON.stringify({
        ...base, kind: 'smile', dentition: plan.dentition === 'child' ? 'child' : 'adult', teeth, files: owned,
        steps: Array.isArray(plan.steps) ? plan.steps.slice(0, 40).map((x: any) => ({ proc: String(x.proc ?? '').slice(0, 20), label: String(x.label ?? '').slice(0, 60), tooth: x.tooth ? String(x.tooth).slice(0, 2) : undefined, price: Math.max(0, Math.round(+x.price || 0)), sittings: Math.max(1, Math.min(60, +x.sittings || 1)), done: Math.max(0, Math.min(60, +x.done || 0)) })) : [],
      })
    } else if (plan.kind === 'health') {
      // My Health: medicines, a few readings, conditions, tests due and the next visit, nothing else
      const str = (v: unknown, n: number) => String(v ?? '').slice(0, n)
      const iso = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v) : '')
      const numOr = (v: unknown, max: number) => { const x = Number(v); return Number.isFinite(x) && x > 0 && x <= max ? x : undefined }
      const arr = (v: unknown, n: number) => (Array.isArray(v) ? v.slice(0, n) : [])
      data = JSON.stringify({
        ...base, kind: 'health', start: iso(plan.start),
        meds: arr(plan.meds, 20).map((m: any) => ({ name: str(m?.name, 80), pattern: str(m?.pattern, 20), days: numOr(m?.days, 400) ?? 1, note: m?.note ? str(m.note, 40) : undefined })).filter((m) => m.name),
        conditions: arr(plan.conditions, 10).map((c) => str(c, 40)),
        readings: arr(plan.readings, 12).map((r: any) => ({ date: iso(r?.date), bpSys: numOr(r?.bpSys, 300), bpDia: numOr(r?.bpDia, 200), fbs: numOr(r?.fbs, 900), ppbs: numOr(r?.ppbs, 900), hba1c: numOr(r?.hba1c, 20), weight: numOr(r?.weight, 300) })).filter((r) => r.date),
        due: arr(plan.due, 10).map((t) => str(t, 60)),
        next: plan.next && iso(plan.next.date) ? { date: iso(plan.next.date), time: str(plan.next.time, 5) } : null,
      })
    } else if (plan.kind === 'baby') {
      // Baby journey: only the LMP and which antenatal check-ups are done
      const lmp = String(plan.lmp ?? '')
      if (!/^\d{4}-\d{2}-\d{2}$/.test(lmp)) return json({ error: 'Missing LMP.' }, 400)
      const done: Record<string, string> = {}
      for (const [k, v] of Object.entries((plan.done ?? {}) as Record<string, unknown>).slice(0, 20)) if (/^[a-z0-9_]{1,20}$/.test(k) && typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) done[k] = v
      data = JSON.stringify({ ...base, kind: 'baby', lmp, done })
    } else {
      data = JSON.stringify({
        ...base, next: String(plan.next ?? '').slice(0, 40),
        exercises: Array.isArray(plan.exercises) ? plan.exercises.slice(0, 20).map((x: any) => ({ id: String(x.id).slice(0, 40), sets: +x.sets || 1, reps: +x.reps || 1, hold: x.hold ? +x.hold : undefined, freq: String(x.freq ?? '').slice(0, 30), ...(String(x.id).startsWith('cx_') ? { name: String(x.name ?? '').slice(0, 80), cue: String(x.cue ?? '').slice(0, 200) } : {}) })) : [],
      })
    }
    const existing = await env.DB.prepare('SELECT token FROM shares WHERE clinic_id = ? AND patient_id = ?').bind(s.clinicId, patientId).first<{ token: string }>()
    const token = existing?.token ?? b64url(crypto.getRandomValues(new Uint8Array(18)))
    await env.DB.prepare(
      `INSERT INTO shares (token, clinic_id, patient_id, data, updated_at) VALUES (?, ?, ?, ?, datetime('now'))
       ON CONFLICT (clinic_id, patient_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
    ).bind(token, s.clinicId, patientId, data).run()
    await audit(env, s, 'share', 'patient', patientId)
    return json({ token })
  }

  // Doctors (not only the owner) save what they typed in visits, so it is offered again next time
  if (p === '/api/clinic/favs' && m === 'PUT') {
    if (!clinical) return json({ error: 'Not allowed.' }, 403)
    const body = await readJson(req)
    const f = body?.favs ?? {}
    const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').map((x: string) => x.slice(0, 120)).slice(0, 80) : [])
    const meds = Array.isArray(f.meds) ? f.meds.filter((x: any) => x && typeof x.name === 'string').slice(0, 80).map((x: any) => ({ name: String(x.name).slice(0, 120), pattern: String(x.pattern ?? '').slice(0, 20), days: Math.max(1, Math.min(365, Number(x.days) || 1)), ...(x.note ? { note: String(x.note).slice(0, 60) } : {}) })) : []
    const n = (v: unknown, lo: number, hi: number, d: number) => Math.max(lo, Math.min(hi, Math.round(Number(v)) || d))
    const exercises = Array.isArray(f.exercises) ? f.exercises.filter((x: any) => x && typeof x.name === 'string').slice(0, 80).map((x: any) => ({ name: String(x.name).slice(0, 80), ...(x.cue ? { cue: String(x.cue).slice(0, 200) } : {}), sets: n(x.sets, 1, 5, 2), reps: n(x.reps, 1, 30, 10), ...(x.hold ? { hold: n(x.hold, 1, 120, 10) } : {}) })) : []
    const favs = { meds, tests: strs(f.tests), complaints: strs(f.complaints), dx: strs(f.dx), advice: strs(f.advice), exercises, treatments: strs(f.treatments) }
    const row = await env.DB.prepare('SELECT data FROM clinics WHERE id = ?').bind(s.clinicId).first<{ data: string }>()
    const data = { ...JSON.parse(row?.data ?? '{}'), favs }
    await env.DB.prepare('UPDATE clinics SET data = ? WHERE id = ?').bind(JSON.stringify(data), s.clinicId).run()
    return json({ ok: true })
  }
  // Clinic logo, signature and payment QR: small images kept beside the clinic, shown on printouts and at checkout
  const ci = p.match(/^\/api\/clinic\/image\/(signature|payqr|logo)$/)
  if (ci) {
    const key = `${s.clinicId}/_clinic_${ci[1]}`
    if (m === 'GET') {
      const got = await env.FILES.getWithMetadata<{ type: string }>(key, 'arrayBuffer')
      if (!got.value) return json({ error: 'Not set.' }, 404)
      return new Response(got.value, { headers: { 'Content-Type': got.metadata?.type ?? 'image/png', 'Cache-Control': 'private, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } })
    }
    if (!owner) return json({ error: 'Only the clinic owner can change this.' }, 403)
    if (m === 'DELETE') { await env.FILES.delete(key); await audit(env, s, 'delete', 'clinic_image', ci[1]); return json({ ok: true }) }
    if (m === 'PUT') {
      const type = (req.headers.get('Content-Type') ?? '').split(';')[0]
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(type)) return json({ error: 'Use a PNG or JPG image.' }, 415)
      const body = await req.arrayBuffer()
      if (!body.byteLength || body.byteLength > 400_000) return json({ error: 'Image too large (400 KB at most).' }, 413)
      await env.FILES.put(key, body, { metadata: { type } })
      await audit(env, s, 'update', 'clinic_image', ci[1])
      return json({ ok: true, v: Date.now() })
    }
  }
  if (p === '/api/clinic' && m === 'PUT') {
    if (!owner) return json({ error: 'Only the clinic owner can change clinic settings.' }, 403)
    const body = await readJson(req)
    const name = String(body?.name ?? '').slice(0, 120).trim()
    if (!name) return json({ error: 'Clinic name is required.' }, 400)
    const data = JSON.stringify(body?.data ?? {})
    if (data.length > 50_000) return json({ error: 'Too large.' }, 413)
    await env.DB.prepare('UPDATE clinics SET name = ?, data = ? WHERE id = ?').bind(name, data, s.clinicId).run()
    await audit(env, s, 'update', 'clinic', s.clinicId)
    return json({ ok: true })
  }

  // ----- team (owner only) -----
  if (p === '/api/team' && m === 'GET') {
    if (!owner) return json({ error: 'Only the clinic owner can manage the team.' }, 403)
    const r = await env.DB.prepare('SELECT id, email, name, role, active, must_change AS mustChange, last_login_at AS lastLogin, created_at AS createdAt FROM users WHERE clinic_id = ? ORDER BY created_at').bind(s.clinicId).all()
    return json({ team: r.results })
  }
  if (p === '/api/team' && m === 'POST') {
    if (!owner) return json({ error: 'Only the clinic owner can add staff.' }, 403)
    const body = await readJson(req)
    const name = String(body?.name ?? '').trim().slice(0, 80)
    const email = String(body?.email ?? '').trim().toLowerCase().slice(0, 200)
    const role = String(body?.role ?? '')
    if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !ROLES.has(role) || role === 'owner') return json({ error: 'Enter a name, a valid email and a role.' }, 400)
    const taken = await env.DB.prepare('SELECT 1 FROM users WHERE email = ?').bind(email).first()
    if (taken) return json({ error: 'That email already has a Sahaj login.' }, 409)
    const temp = tempPassword()
    const id = 'u_' + crypto.randomUUID().slice(0, 8)
    await env.DB.prepare('INSERT INTO users (id, clinic_id, email, name, role, password_hash, must_change) VALUES (?, ?, ?, ?, ?, ?, 1)').bind(id, s.clinicId, email, name, role, await hashPassword(temp)).run()
    await audit(env, s, 'team_add', 'user', id)
    return json({ id, tempPassword: temp })
  }
  const tm = p.match(/^\/api\/team\/(u_[A-Za-z0-9-]{1,40})$/)
  if (tm && m === 'PATCH') {
    if (!owner) return json({ error: 'Only the clinic owner can manage the team.' }, 403)
    const id = tm[1]
    if (id === s.userId) return json({ error: 'You cannot change your own access here.' }, 400)
    const u = await env.DB.prepare('SELECT id FROM users WHERE id = ? AND clinic_id = ?').bind(id, s.clinicId).first()
    if (!u) return json({ error: 'Not found.' }, 404)
    const body = await readJson(req)
    const stmts: D1PreparedStatement[] = []
    let temp: string | undefined
    if (body?.role !== undefined) {
      if (!ROLES.has(body.role) || body.role === 'owner') return json({ error: 'Unknown role.' }, 400)
      stmts.push(env.DB.prepare('UPDATE users SET role = ? WHERE id = ?').bind(body.role, id))
    }
    if (body?.active !== undefined) {
      stmts.push(env.DB.prepare('UPDATE users SET active = ? WHERE id = ?').bind(body.active ? 1 : 0, id))
      if (!body.active) stmts.push(env.DB.prepare('DELETE FROM auth_sessions WHERE user_id = ?').bind(id))
    }
    if (body?.resetPassword) {
      temp = tempPassword()
      stmts.push(env.DB.prepare('UPDATE users SET password_hash = ?, must_change = 1 WHERE id = ?').bind(await hashPassword(temp), id))
      stmts.push(env.DB.prepare('DELETE FROM auth_sessions WHERE user_id = ?').bind(id))
    }
    if (stmts.length) await env.DB.batch(stmts)
    await audit(env, s, 'team_update', 'user', id)
    return json({ ok: true, tempPassword: temp })
  }

  // ----- files -----
  if (p === '/api/files' && m === 'POST') return uploadFile(req, env, s, url)
  const fm = p.match(/^\/api\/files\/(f_[A-Za-z0-9_-]{6,40})$/)
  if (fm && m === 'GET') return readFile(env, s, fm[1])
  if (fm && m === 'DELETE') return deleteFile(env, s, fm[1])
  if (fm && m === 'PATCH') return labelFile(req, env, s, fm[1])

  // ----- handwritten prescriptions -----
  if (p === '/api/snap' && m === 'POST') return clinical ? createSnap(req, env, s) : json({ error: 'Only the doctor can do this.' }, 403)
  const st = p.match(/^\/api\/snap\/([A-Za-z0-9_-]{20,40})$/)
  if (st && m === 'GET') return snapStatus(env, s, st[1])
  if (st && m === 'DELETE') return endSnap(env, s, st[1])
  if (p === '/api/bill-link' && m === 'POST') return createBillLink(req, env, s)
  if (p === '/api/rx-link' && m === 'POST') return clinical ? createRxLink(req, env, s) : json({ error: 'Only the doctor can send prescriptions.' }, 403)

  // ----- reminders -----
  if (p === '/api/reminders' && m === 'GET') {
    if (!owner) return json({ error: 'Only the clinic owner can see this.' }, 403)
    return json(await reminderStatus(env, s.clinicId))
  }
  if (p === '/api/reminders/run' && m === 'POST') {
    if (!owner) return json({ error: 'Only the clinic owner can do this.' }, 403)
    await audit(env, s, 'reminders_run', null, null)
    return json(await runReminders(env, s.clinicId))
  }

  // ----- clinic records -----
  const rec = p.match(/^\/api\/records\/([a-z]+)\/([A-Za-z0-9_.:-]{1,80})$/)
  if (rec) {
    const [, kind, id] = rec
    if (!KINDS.has(kind)) return json({ error: 'Unknown record type.' }, 400)
    if (kind === 'session' && !clinical) return json({ error: 'Only physiotherapists can record sessions.' }, 403)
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
      if (kind === 'patient' && !owner) return json({ error: 'Only the clinic owner can delete patients.' }, 403)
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

  const u = await env.DB.prepare('SELECT id, clinic_id, password_hash, active FROM users WHERE email = ?').bind(email).first<{ id: string; clinic_id: string; password_hash: string; active: number }>()
  const ok = u ? await verifyPassword(password, u.password_hash) : (await verifyPassword(password, DUMMY_HASH), false)
  if (!u || !ok) {
    await env.DB.prepare('INSERT INTO login_attempts (email) VALUES (?)').bind(email).run()
    return json({ error: 'That email and password do not match.' }, 401)
  }
  if (!u.active) return json({ error: 'This login has been switched off. Please ask the clinic owner.' }, 403)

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

/** Notes that this login has Sahaj open now; at most one write every 10 minutes */
async function markSeen(env: Env, s: Session) {
  await env.DB.prepare(`UPDATE users SET last_seen_at = datetime('now') WHERE id = ? AND (last_seen_at IS NULL OR last_seen_at < datetime('now', '-10 minutes'))`).bind(s.userId).run()
}

async function currentSession(req: Request, env: Env): Promise<Session | null> {
  const token = readCookie(req, COOKIE)
  if (!token || token.length > 100) return null
  const r = await env.DB.prepare(
    `SELECT u.id AS userId, u.clinic_id AS clinicId, u.email, u.name, u.role, u.must_change AS mustChange, u.superadmin
     FROM auth_sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1`,
  ).bind(await sha256(token), new Date().toISOString()).first<Omit<Session, 'mustChange' | 'superadmin'> & { mustChange: number; superadmin: number }>()
  return r ? { ...r, mustChange: !!r.mustChange, superadmin: !!r.superadmin } : null
}
