// Handwritten prescriptions: photos from the doctor's phone straight into a visit open on the laptop,
// and a page the patient opens from WhatsApp to see (and keep) the prescription.
import { b64url } from './crypto'
import { planFor } from './plans'
import { audit, json, readJson, type Env, type Session } from './util'

const SNAP_MINUTES = 10
const SNAP_MAX = 6
const MAX_BYTES = 4 * 1024 * 1024
const IMG = new Set(['image/jpeg', 'image/png', 'image/webp'])
const token = () => b64url(crypto.getRandomValues(new Uint8Array(18)))
const fileIdOk = (x: unknown): x is string => typeof x === 'string' && /^f_[A-Za-z0-9_-]{1,40}$/.test(x)

async function patientRow(env: Env, clinicId: string, patientId: string) {
  const r = await env.DB.prepare(`SELECT data FROM records WHERE clinic_id = ? AND kind = 'patient' AND id = ? AND deleted = 0`).bind(clinicId, patientId).first<{ data: string }>()
  return r ? (JSON.parse(r.data) as { name?: string; phone?: string }) : null
}
async function clinicInfo(env: Env, clinicId: string) {
  const c = await env.DB.prepare('SELECT name, type, data FROM clinics WHERE id = ?').bind(clinicId).first<{ name: string; type: string; data: string }>()
  const d = c ? (JSON.parse(c.data) as Record<string, unknown>) : {}
  return { type: c?.type ?? 'physio', clinic: c?.name ?? '', doctor: String(d.doctor ?? ''), phone: String(d.phone ?? ''), address: String(d.address ?? '') }
}
const first = (name?: string) => String(name ?? '').trim().split(/\s+/)[0]?.slice(0, 40) ?? ''

async function filesOf(env: Env, clinicId: string, ids: string[]) {
  if (!ids.length) return []
  const rows = await env.DB.prepare(`SELECT data FROM records WHERE clinic_id = ? AND kind = 'file' AND deleted = 0 AND id IN (${ids.map(() => '?').join(',')})`).bind(clinicId, ...ids).all<{ data: string }>()
  const by = new Map(rows.results.map((r) => { const m = JSON.parse(r.data); return [m.id as string, m] }))
  return ids.map((id) => by.get(id)).filter(Boolean)
}

// ---------- signed in: the laptop ----------

/** A new one-time link for this patient's visit. Shown on the laptop as a QR code. */
export async function createSnap(req: Request, env: Env, s: Session) {
  const body = await readJson(req)
  const patientId = String(body?.patientId ?? '').slice(0, 80)
  if (!(await patientRow(env, s.clinicId, patientId))) return json({ error: 'Patient not found.' }, 404)
  const t = token()
  const expires = new Date(Date.now() + SNAP_MINUTES * 60_000).toISOString()
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM snaps WHERE expires_at < ?`).bind(new Date(Date.now() - 86_400_000).toISOString()),
    env.DB.prepare(`INSERT INTO snaps (token, clinic_id, patient_id, user_id, expires_at) VALUES (?, ?, ?, ?, ?)`).bind(t, s.clinicId, patientId, s.userId, expires),
  ])
  await audit(env, s, 'snap_link', 'patient', patientId)
  return json({ token: t, expiresAt: expires })
}

/** What the phone has sent so far (the laptop asks every second or two). */
export async function snapStatus(env: Env, s: Session, t: string) {
  const r = await env.DB.prepare(`SELECT files, expires_at FROM snaps WHERE token = ? AND clinic_id = ?`).bind(t, s.clinicId).first<{ files: string; expires_at: string }>()
  if (!r) return json({ error: 'Not found.' }, 404)
  return json({ files: await filesOf(env, s.clinicId, JSON.parse(r.files)), expiresAt: r.expires_at, expired: r.expires_at < new Date().toISOString() })
}

/** Ends a link early (the doctor closed the QR window). */
export async function endSnap(env: Env, s: Session, t: string) {
  await env.DB.prepare(`UPDATE snaps SET expires_at = ? WHERE token = ? AND clinic_id = ?`).bind(new Date().toISOString(), t, s.clinicId).run()
  return json({ ok: true })
}

/** The link the patient opens from WhatsApp: these photos, the clinic, and the next visit. */
export async function createRxLink(req: Request, env: Env, s: Session) {
  const body = await readJson(req)
  const patientId = String(body?.patientId ?? '').slice(0, 80)
  const p = await patientRow(env, s.clinicId, patientId)
  if (!p) return json({ error: 'Patient not found.' }, 404)
  const ids = (Array.isArray(body?.files) ? body.files : []).filter(fileIdOk).slice(0, SNAP_MAX)
  const owned = (await filesOf(env, s.clinicId, ids)).filter((m: any) => m.patientId === patientId && String(m.type).startsWith('image/')).map((m: any) => m.id as string)
  if (!owned.length) return json({ error: 'No prescription photo to send.' }, 400)
  const next = /^\d{4}-\d{2}-\d{2}$/.test(String(body?.next ?? '')) ? String(body?.next) : ''
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(body?.date ?? '')) ? String(body?.date) : new Date().toISOString().slice(0, 10)
  const t = token()
  await env.DB.prepare(`INSERT INTO rx_links (token, clinic_id, patient_id, data) VALUES (?, ?, ?, ?)`)
    .bind(t, s.clinicId, patientId, JSON.stringify({ first: first(p.name), files: owned, date, next, lang: body?.lang === 'hi' ? 'hi' : 'en' })).run()
  await audit(env, s, 'share', 'rx', patientId)
  return json({ token: t })
}

// ---------- public: the phone, and the patient ----------

/** The phone opening the QR: who it is for and how long is left. No patient details beyond a first name. */
export async function snapInfo(env: Env, t: string) {
  const r = await env.DB.prepare(`SELECT clinic_id, patient_id, files, expires_at FROM snaps WHERE token = ?`).bind(t).first<{ clinic_id: string; patient_id: string; files: string; expires_at: string }>()
  if (!r || r.expires_at < new Date().toISOString()) return json({ error: 'This link has expired. Open the visit on your laptop and tap “Snap from phone” again.' }, 410)
  const p = await patientRow(env, r.clinic_id, r.patient_id)
  const c = await clinicInfo(env, r.clinic_id)
  return json({ type: c.type, clinic: c.clinic, doctor: c.doctor, first: first(p?.name), sent: (JSON.parse(r.files) as string[]).length, max: SNAP_MAX, expiresAt: r.expires_at })
}

/** The phone sending one photo (already straightened and cleaned on the phone). */
export async function snapUpload(req: Request, env: Env, t: string) {
  const r = await env.DB.prepare(`SELECT clinic_id, patient_id, user_id, files, expires_at FROM snaps WHERE token = ?`).bind(t).first<{ clinic_id: string; patient_id: string; user_id: string; files: string; expires_at: string }>()
  if (!r || r.expires_at < new Date().toISOString()) return json({ error: 'This link has expired. Tap “Snap from phone” on your laptop again.' }, 410)
  const plan = await planFor(env, r.clinic_id)
  if (plan.state === 'readonly') return json({ error: 'Your Sahaj plan has ended, so the app is read-only.' }, 402)
  const files = JSON.parse(r.files) as string[]
  if (files.length >= SNAP_MAX) return json({ error: `That's ${SNAP_MAX} photos already for this visit.` }, 409)
  const type = (req.headers.get('Content-Type') ?? '').split(';')[0].trim()
  if (!IMG.has(type)) return json({ error: 'Send a photo (JPG, PNG or WebP).' }, 415)
  const body = await req.arrayBuffer()
  if (!body.byteLength) return json({ error: 'The photo is empty.' }, 400)
  if (body.byteLength > MAX_BYTES) return json({ error: 'The photo is too large (4 MB at most).' }, 413)
  if (!(await patientRow(env, r.clinic_id, r.patient_id))) return json({ error: 'Patient not found.' }, 404)
  const user = await env.DB.prepare('SELECT name FROM users WHERE id = ? AND active = 1').bind(r.user_id).first<{ name: string }>()
  if (!user) return json({ error: 'This link is no longer valid.' }, 410)

  const id = 'f_' + crypto.randomUUID().replace(/-/g, '').slice(0, 16)
  const n = files.length + 1
  const name = `Prescription ${new Date().toISOString().slice(0, 10)}${n > 1 ? ` page ${n}` : ''}.jpg`
  await env.FILES.put(`${r.clinic_id}/${id}`, body, { metadata: { type, name } })
  const meta = { id, patientId: r.patient_id, name, type, size: body.byteLength, at: new Date().toISOString(), by: user.name, label: 'Prescription', rx: true }
  // Add the photo and its id together; the WHERE keeps two quick uploads from going over the limit
  const res = await env.DB.batch([
    env.DB.prepare(`UPDATE snaps SET files = json_insert(files, '$[#]', ?) WHERE token = ? AND json_array_length(files) < ?`).bind(id, t, SNAP_MAX),
    env.DB.prepare(`INSERT INTO records (clinic_id, kind, id, data, updated_by) SELECT ?, 'file', ?, ?, ? WHERE EXISTS (SELECT 1 FROM snaps WHERE token = ? AND files LIKE ?)`).bind(r.clinic_id, id, JSON.stringify(meta), r.user_id, t, `%"${id}"%`),
  ])
  if (!res[1].meta.changes) { await env.FILES.delete(`${r.clinic_id}/${id}`); return json({ error: `That's ${SNAP_MAX} photos already for this visit.` }, 409) }
  await env.DB.prepare('INSERT INTO audit_log (clinic_id, user_id, action, kind, record_id) VALUES (?, ?, ?, ?, ?)').bind(r.clinic_id, r.user_id, 'upload_phone', 'file', id).run()
  return json({ ok: true, sent: n })
}

/** The patient's page from WhatsApp. */
export async function rxView(env: Env, t: string) {
  const r = await env.DB.prepare(`SELECT clinic_id, data, created_at FROM rx_links WHERE token = ?`).bind(t).first<{ clinic_id: string; data: string; created_at: string }>()
  if (!r) return json({ error: 'This link is no longer active. Please ask your clinic to send it again.' }, 404)
  const d = JSON.parse(r.data)
  const live = (await filesOf(env, r.clinic_id, d.files)).map((m: any) => m.id)
  return json({ ...(await clinicInfo(env, r.clinic_id)), first: d.first, date: d.date, next: d.next, lang: d.lang, files: live })
}

export async function rxImage(env: Env, t: string, fileId: string) {
  const r = await env.DB.prepare(`SELECT clinic_id, data FROM rx_links WHERE token = ?`).bind(t).first<{ clinic_id: string; data: string }>()
  if (!r || !(JSON.parse(r.data).files as string[]).includes(fileId)) return json({ error: 'Not found.' }, 404)
  const meta = await env.DB.prepare(`SELECT data FROM records WHERE clinic_id = ? AND kind = 'file' AND id = ? AND deleted = 0`).bind(r.clinic_id, fileId).first<{ data: string }>()
  const type = meta ? (JSON.parse(meta.data) as { type: string }).type : ''
  const body = meta && type.startsWith('image/') ? await env.FILES.get(`${r.clinic_id}/${fileId}`, 'arrayBuffer') : null
  if (!body) return json({ error: 'Not found.' }, 404)
  return new Response(body, { headers: { 'Content-Type': type, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'", 'Content-Disposition': `inline; filename="prescription.jpg"` } })
}
