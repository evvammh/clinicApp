// Self check-in: the clinic prints (or shows) a QR code; the patient scans it, fills in their own
// details on their phone, and appears on Today as waiting, with a token number. Repeat patients
// (same mobile number and first name) are matched to their record; a visit already booked for today
// is marked arrived instead of a second one being made. The public side sees nothing of the record.
import { b64url } from './crypto'
import { planFor } from './plans'
import { audit, json, readJson, type Env, type Session } from './util'

export const SELF = 'self-checkin'
const PER_PHONE_HOUR = 6 // check-ins from one phone's network in an hour
const PER_CLINIC_DAY = 200
const REGIONS = ['Neck', 'Shoulder', 'Lower back', 'Hip', 'Knee', 'Ankle']
const token = () => b64url(crypto.getRandomValues(new Uint8Array(15)))
const rid = (p: string) => p + b64url(crypto.getRandomValues(new Uint8Array(9))).replace(/[-_]/g, 'x')

/** Today's date and time where the clinic is (India) */
function istNow() {
  const d = new Date(Date.now() + 330 * 60_000).toISOString()
  return { date: d.slice(0, 10), time: d.slice(11, 16) }
}
const digits = (s: string) => s.replace(/\D/g, '').slice(-10)

// ---------- signed in: the owner turns it on, and the app picks up check-ins ----------

export async function getJoinLink(env: Env, s: Session) {
  const r = await env.DB.prepare('SELECT token FROM join_links WHERE clinic_id = ?').bind(s.clinicId).first<{ token: string }>()
  return json({ token: r?.token ?? null })
}

/** Turns check-in on, or makes a new link (the old QR code stops working) */
export async function newJoinLink(env: Env, s: Session) {
  const t = token()
  await env.DB.prepare(`INSERT INTO join_links (token, clinic_id) VALUES (?, ?) ON CONFLICT (clinic_id) DO UPDATE SET token = excluded.token, created_at = datetime('now')`).bind(t, s.clinicId).run()
  await audit(env, s, 'join_link', 'clinic', null)
  return json({ token: t })
}

export async function endJoinLink(env: Env, s: Session) {
  await env.DB.prepare('DELETE FROM join_links WHERE clinic_id = ?').bind(s.clinicId).run()
  await audit(env, s, 'join_link_off', 'clinic', null)
  return json({ ok: true })
}

/** Patients and visits saved by check-ins after `since` (server time), for the app to add to Today */
export async function joinsSince(env: Env, s: Session, since: string | null) {
  const now = (await env.DB.prepare(`SELECT datetime('now') AS t`).first<{ t: string }>())!.t
  const from = since && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(since) ? since : now
  const rows = await env.DB.prepare(`SELECT kind, data FROM records WHERE clinic_id = ? AND updated_by = ? AND updated_at >= ? AND deleted = 0 AND kind IN ('patient', 'appointment') ORDER BY updated_at LIMIT 100`)
    .bind(s.clinicId, SELF, from).all<{ kind: string; data: string }>()
  const out: { now: string; patient: unknown[]; appointment: unknown[] } = { now, patient: [], appointment: [] }
  for (const r of rows.results) (r.kind === 'patient' ? out.patient : out.appointment).push(JSON.parse(r.data))
  return json(out)
}

// ---------- public: the patient's phone ----------

async function linkClinic(env: Env, t: string) {
  const r = await env.DB.prepare('SELECT clinic_id FROM join_links WHERE token = ?').bind(t).first<{ clinic_id: string }>()
  if (!r) return null
  const c = await env.DB.prepare('SELECT name, type, data FROM clinics WHERE id = ?').bind(r.clinic_id).first<{ name: string; type: string; data: string }>()
  if (!c) return null
  const d = JSON.parse(c.data || '{}') as Record<string, unknown>
  return { id: r.clinic_id, type: c.type, name: c.name, doctor: String(d.doctor ?? '').slice(0, 80), phone: String(d.phone ?? '').slice(0, 30), address: String(d.address ?? '').slice(0, 160), lang: d.sheetLang === 'hi' ? 'hi' : 'en' }
}

export async function joinInfo(env: Env, t: string) {
  const c = await linkClinic(env, t)
  if (!c) return json({ error: 'This check-in code is no longer in use. Please tell the front desk.' }, 404)
  const plan = await planFor(env, c.id)
  const logo = await env.FILES.getWithMetadata(`${c.id}/_clinic_logo`, 'stream').then((g) => { void g.value?.cancel(); return !!g.value })
  const { id: _id, ...pub } = c; void _id
  return json({ ...pub, logo, open: plan.state !== 'readonly' })
}

async function hashWho(req: Request, clinicId: string) {
  const ip = req.headers.get('CF-Connecting-IP') ?? 'local'
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(clinicId + '|' + ip))
  return b64url(new Uint8Array(h).slice(0, 12))
}

export async function joinSubmit(req: Request, env: Env, t: string) {
  const c = await linkClinic(env, t)
  if (!c) return json({ error: 'This check-in code is no longer in use. Please tell the front desk.' }, 404)
  if ((await planFor(env, c.id)).state === 'readonly') return json({ error: 'Check-in is not available right now. Please tell the front desk.' }, 402)
  const b = await readJson(req)
  if (!b) return json({ error: 'Something went wrong. Please try again.' }, 400)
  if (b.website) return json({ token: 'A-00' }) // a box only robots fill in
  const who = await hashWho(req, c.id)
  const [mine, all] = await Promise.all([
    env.DB.prepare(`SELECT COUNT(*) AS n FROM join_log WHERE clinic_id = ? AND who = ? AND at > datetime('now', '-1 hour')`).bind(c.id, who).first<{ n: number }>(),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM join_log WHERE clinic_id = ? AND at > datetime('now', '-1 day')`).bind(c.id).first<{ n: number }>(),
  ])
  if ((mine?.n ?? 0) >= PER_PHONE_HOUR || (all?.n ?? 0) >= PER_CLINIC_DAY) return json({ error: 'Too many check-ins from this phone. Please tell the front desk.' }, 429)

  const child = c.type === 'paeds'
  const name = String(b.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 80)
  const phone10 = digits(String(b.phone ?? ''))
  const sex = b.sex === 'M' ? 'M' : b.sex === 'F' ? 'F' : null
  const dob = /^\d{4}-\d{2}-\d{2}$/.test(String(b.dob ?? '')) ? String(b.dob) : ''
  const age = Math.round(Number(b.age))
  const { date, time } = istNow()
  if (name.length < 2) return json({ error: child ? "Please type the child's name." : 'Please type your name.' }, 400)
  if (!/^[6-9]\d{9}$/.test(phone10)) return json({ error: 'Please type a 10-digit mobile number.' }, 400)
  if (!sex) return json({ error: 'Please choose male or female.' }, 400)
  if (child ? !(dob && dob <= date && dob >= '1990-01-01') : !(age >= 0 && age <= 110 && String(b.age ?? '').trim() !== '')) return json({ error: child ? 'Please choose the date of birth.' : 'Please type your age.' }, 400)
  if (b.consent !== true) return json({ error: 'Please tick the box to agree.' }, 400)
  const problem = String(b.problem ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)
  const region = REGIONS.includes(String(b.region)) ? String(b.region) : null

  // A repeat patient: same mobile number and first name
  const first = name.split(' ')[0].toLowerCase()
  const pats = await env.DB.prepare(`SELECT data FROM records WHERE clinic_id = ? AND kind = 'patient' AND deleted = 0`).bind(c.id).all<{ data: string }>()
  const found = pats.results.map((r) => JSON.parse(r.data) as { id: string; name?: string; phone?: string })
    .find((p) => digits(String(p.phone ?? '')) === phone10 && String(p.name ?? '').trim().split(/\s+/)[0]?.toLowerCase() === first)

  const appts = (await env.DB.prepare(`SELECT data FROM records WHERE clinic_id = ? AND kind = 'appointment' AND deleted = 0 AND json_extract(data, '$.date') = ?`).bind(c.id, date).all<{ data: string }>())
    .results.map((r) => JSON.parse(r.data) as { id: string; patientId: string; status: string; token?: string; time: string })
  const stmts: D1PreparedStatement[] = []
  const put = (kind: string, id: string, data: unknown) => stmts.push(env.DB.prepare(
    `INSERT INTO records (clinic_id, kind, id, data, updated_at, updated_by, deleted) VALUES (?, ?, ?, ?, datetime('now'), ?, 0)
     ON CONFLICT (clinic_id, kind, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at, updated_by = excluded.updated_by, deleted = 0`).bind(c.id, kind, id, JSON.stringify(data), SELF))

  let patientId = found?.id
  if (!patientId) {
    patientId = rid('p_')
    const condition = problem || (c.type === 'physio' ? `${region ?? 'Back'} pain` : 'Consultation')
    put('patient', patientId, {
      id: patientId, name, phone: '+91 ' + phone10.slice(0, 5) + ' ' + phone10.slice(5), sex,
      age: child ? Math.max(0, Math.floor((Date.parse(date) - Date.parse(dob)) / (365.25 * 86_400_000))) : age, ...(child ? { dob } : {}),
      region: region ?? (c.type === 'physio' ? 'Lower back' : 'Knee'), condition, goal: '', current: [], tags: ['New'], balance: 0,
      consentAt: new Date().toISOString(),
    })
  }
  const live = appts.filter((a) => a.patientId === patientId && ['in-session', 'arrived', 'booked'].includes(a.status))
  const order = ['in-session', 'arrived', 'booked']
  live.sort((a, x) => order.indexOf(a.status) - order.indexOf(x.status) || a.time.localeCompare(x.time))
  const next = 'A-' + String(appts.length + 1).padStart(2, '0')
  let tok: string
  if (live[0] && live[0].status !== 'booked') tok = live[0].token ?? next // already here: same token again
  else if (live[0]) { tok = live[0].token ?? next; put('appointment', live[0].id, { ...live[0], status: 'arrived', token: tok, self: true, ...(problem && found ? { note: problem } : {}) }) }
  else {
    tok = next
    const id = rid('a_')
    put('appointment', id, { id, patientId, date, time, mins: 45, kind: found ? 'Session' : 'Assessment', status: 'arrived', token: tok, self: true, ...(problem && found ? { note: problem } : {}) })
  }
  stmts.push(env.DB.prepare('INSERT INTO join_log (clinic_id, who) VALUES (?, ?)').bind(c.id, who))
  stmts.push(env.DB.prepare('INSERT INTO audit_log (clinic_id, user_id, action, kind, record_id) VALUES (?, ?, ?, ?, ?)').bind(c.id, SELF, found ? 'checkin' : 'create', 'patient', patientId))
  stmts.push(env.DB.prepare(`DELETE FROM join_log WHERE at < datetime('now', '-2 days')`))
  await env.DB.batch(stmts)
  return json({ token: tok, first: name.split(' ')[0], clinic: c.name })
}
