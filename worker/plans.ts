// Subscriptions: plan state for a clinic, the admin console's API, and the owner's view.
//
// A clinic's plan runs until the period_to of its latest entry that is not voided.
// States (dates in India time):
//   active    today <= validUntil
//   grace     up to GRACE_DAYS after validUntil: everything still works, with a warning
//   readonly  after that: patients can be viewed and exported, nothing new can be saved
//   none      no plan entries at all (clinics created before subscriptions): no limits
import { hashPassword, tempPassword } from './crypto'
import { istDate } from './reminders'
import { json, readJson, type Env, type Session } from './util'

export const GRACE_DAYS = 7
const METHODS = new Set(['cash', 'upi', 'bank', 'cheque', 'other'])
const KINDS = new Set(['payment', 'extension', 'adjust'])
/** Must match ClinicTypeKey in src/lib/data.ts. Only the admin can set or change a clinic's type. */
export const CLINIC_TYPES = new Set(['physio', 'general', 'gynae', 'dental', 'paeds', 'derm', 'eye'])
const DATE = /^\d{4}-\d{2}-\d{2}$/

export type PlanStateName = 'active' | 'grace' | 'readonly' | 'none'
export interface PlanSummary { state: PlanStateName; validUntil: string | null; daysLeft: number | null; graceEnds: string | null; trial: boolean }

interface EntryRow {
  id: string; clinic_id: string; kind: string; period_from: string | null; period_to: string; list_paise: number; discount_paise: number; amount_paise: number
  method: string | null; reference: string | null; paid_on: string | null; receipt_no: string | null; note: string | null; voided: number; voided_reason: string | null; created_at: string
}

// ---------- dates (plain YYYY-MM-DD, no time zones involved) ----------
const toDate = (s: string) => new Date(s + 'T00:00:00Z')
const fmt = (d: Date) => d.toISOString().slice(0, 10)
export function addDays(s: string, n: number) { const d = toDate(s); d.setUTCDate(d.getUTCDate() + n); return fmt(d) }
export function daysBetween(a: string, b: string) { return Math.round((toDate(b).getTime() - toDate(a).getTime()) / 864e5) }
/** The last day of an n-month period starting on `start`: 14 Dec + 1 month runs to 13 Jan. */
export function monthsEnd(start: string, n: number) {
  const d = toDate(start)
  const day = d.getUTCDate()
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1))
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate()
  t.setUTCDate(Math.min(day, last))
  return addDays(fmt(t), -1)
}

export function summarise(latest: Pick<EntryRow, 'kind' | 'period_to'> | null, today = istDate()): PlanSummary {
  if (!latest) return { state: 'none', validUntil: null, daysLeft: null, graceEnds: null, trial: false }
  const validUntil = latest.period_to
  const graceEnds = addDays(validUntil, GRACE_DAYS)
  const daysLeft = daysBetween(today, validUntil)
  const state: PlanStateName = daysLeft >= 0 ? 'active' : today <= graceEnds ? 'grace' : 'readonly'
  return { state, validUntil, daysLeft, graceEnds, trial: latest.kind === 'trial' }
}

async function latestEntry(env: Env, clinicId: string) {
  return env.DB.prepare('SELECT kind, period_to FROM plan_entries WHERE clinic_id = ? AND voided = 0 ORDER BY rowid DESC LIMIT 1').bind(clinicId).first<{ kind: string; period_to: string }>()
}

export async function planFor(env: Env, clinicId: string) {
  return summarise(await latestEntry(env, clinicId))
}

// ---------- shared helpers ----------
const paise = (v: unknown) => { const n = Math.round(Number(v) * 100); return Number.isFinite(n) && n >= 0 && n <= 1e10 ? n : NaN }
const clean = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n)

async function adminAudit(env: Env, s: Session, clinicId: string, action: string, kind: string | null, id: string | null) {
  await env.DB.prepare('INSERT INTO audit_log (clinic_id, user_id, action, kind, record_id) VALUES (?, ?, ?, ?, ?)').bind(clinicId, s.userId, action, kind, id).run()
}

async function payee(env: Env) {
  const r = await env.DB.prepare(`SELECT value FROM app_settings WHERE key = 'payee'`).first<{ value: string }>()
  return r ? (JSON.parse(r.value) as Record<string, string>) : {}
}

/** Public parts of an entry, as the clinic owner sees it (no internal note). */
function publicEntry(e: EntryRow) {
  return { id: e.id, kind: e.kind, from: e.period_from, to: e.period_to, list: e.list_paise / 100, discount: e.discount_paise / 100, amount: e.amount_paise / 100, method: e.method, reference: e.reference, paidOn: e.paid_on, receiptNo: e.receipt_no, createdAt: e.created_at }
}
function adminEntry(e: EntryRow) {
  return { ...publicEntry(e), note: e.note, voided: !!e.voided, voidedReason: e.voided_reason }
}

// ---------- owner: their own subscription ----------
export async function ownerSubscription(env: Env, s: Session) {
  const rows = await env.DB.prepare('SELECT * FROM plan_entries WHERE clinic_id = ? AND voided = 0 ORDER BY rowid DESC').bind(s.clinicId).all<EntryRow>()
  const clinic = await env.DB.prepare('SELECT name, data FROM clinics WHERE id = ?').bind(s.clinicId).first<{ name: string; data: string }>()
  const d = JSON.parse(clinic?.data ?? '{}')
  return json({
    plan: summarise(rows.results[0] ?? null),
    entries: rows.results.map(publicEntry),
    payee: await payee(env),
    clinic: { name: clinic?.name ?? '', doctor: d.doctor ?? '', address: d.address ?? '', city: d.city ?? '', phone: d.phone ?? '' },
  })
}

// ---------- admin console ----------
export async function adminRoute(req: Request, env: Env, s: Session, p: string, m: string): Promise<Response> {
  if (p === '/api/admin/overview' && m === 'GET') return overview(env)
  if (p === '/api/admin/clinics' && m === 'POST') return createClinic(req, env, s)
  if (p === '/api/admin/settings' && m === 'GET') return json({ payee: await payee(env) })
  if (p === '/api/admin/settings' && m === 'PUT') {
    const b = await readJson(req)
    const v = { name: clean(b?.name, 80), upi: clean(b?.upi, 80), phone: clean(b?.phone, 30), email: clean(b?.email, 120), address: clean(b?.address, 240), gstin: clean(b?.gstin, 20).toUpperCase() }
    if (v.upi && !/^[\w.-]{2,}@[a-zA-Z][\w.-]*$/.test(v.upi)) return json({ error: 'That UPI ID does not look right. It should look like name@bank.' }, 400)
    await env.DB.prepare(`INSERT INTO app_settings (key, value) VALUES ('payee', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`).bind(JSON.stringify(v)).run()
    return json({ ok: true })
  }
  const cm = p.match(/^\/api\/admin\/clinics\/(c_[A-Za-z0-9-]{1,40})(\/entries)?$/)
  if (cm && !cm[2] && m === 'GET') return clinicDetail(env, cm[1])
  if (cm && cm[2] && m === 'POST') return addEntry(req, env, s, cm[1])
  const tm = p.match(/^\/api\/admin\/clinics\/(c_[A-Za-z0-9-]{1,40})\/type$/)
  if (tm && m === 'PUT') {
    const b = await readJson(req)
    const type = String(b?.type ?? '')
    if (!CLINIC_TYPES.has(type)) return json({ error: 'Unknown clinic type.' }, 400)
    const r = await env.DB.prepare(`UPDATE clinics SET type = ? WHERE id = ? AND NOT EXISTS (SELECT 1 FROM users u WHERE u.clinic_id = clinics.id AND u.superadmin = 1)`).bind(type, tm[1]).run()
    if (!r.meta.changes) return json({ error: 'Not found.' }, 404)
    await adminAudit(env, s, tm[1], 'admin_clinic_type', 'clinic', type)
    return json({ ok: true, type })
  }
  const vm = p.match(/^\/api\/admin\/entries\/(e_[A-Za-z0-9-]{1,40})\/void$/)
  if (vm && m === 'POST') {
    const b = await readJson(req)
    const e = await env.DB.prepare('SELECT clinic_id, voided FROM plan_entries WHERE id = ?').bind(vm[1]).first<{ clinic_id: string; voided: number }>()
    if (!e) return json({ error: 'Not found.' }, 404)
    if (e.voided) return json({ error: 'Already cancelled.' }, 409)
    await env.DB.prepare('UPDATE plan_entries SET voided = 1, voided_reason = ? WHERE id = ?').bind(clean(b?.reason, 200) || null, vm[1]).run()
    await adminAudit(env, s, e.clinic_id, 'plan_void', 'plan', vm[1])
    return json({ ok: true, plan: await planFor(env, e.clinic_id) })
  }
  const um = p.match(/^\/api\/admin\/users\/(u_[A-Za-z0-9-]{1,40})\/reset$/)
  if (um && m === 'POST') {
    const u = await env.DB.prepare('SELECT clinic_id, superadmin FROM users WHERE id = ?').bind(um[1]).first<{ clinic_id: string; superadmin: number }>()
    if (!u || u.superadmin) return json({ error: 'Not found.' }, 404)
    const temp = tempPassword()
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET password_hash = ?, must_change = 1, active = 1 WHERE id = ?').bind(await hashPassword(temp), um[1]),
      env.DB.prepare('DELETE FROM auth_sessions WHERE user_id = ?').bind(um[1]),
    ])
    await adminAudit(env, s, u.clinic_id, 'admin_reset_password', 'user', um[1])
    return json({ tempPassword: temp })
  }
  return json({ error: 'Not found.' }, 404)
}

async function overview(env: Env) {
  const today = istDate()
  const [clinics, owners, entries, activity] = await env.DB.batch([
    env.DB.prepare(`SELECT c.id, c.name, c.type, c.data, c.created_at AS createdAt FROM clinics c WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.clinic_id = c.id AND u.superadmin = 1) ORDER BY c.created_at`),
    env.DB.prepare(`SELECT clinic_id, id, email, name, must_change AS mustChange, last_login_at AS lastLogin, last_seen_at AS lastSeen FROM users WHERE role = 'owner' AND superadmin = 0`),
    env.DB.prepare(`SELECT clinic_id, kind, period_to, amount_paise, paid_on, rowid AS rid FROM plan_entries WHERE voided = 0 ORDER BY rowid`),
    env.DB.prepare(`SELECT clinic_id, MAX(at) AS last FROM (SELECT clinic_id, at FROM audit_log UNION ALL SELECT clinic_id, last_seen_at FROM users WHERE last_seen_at IS NOT NULL) GROUP BY clinic_id`),
  ])
  const owner = new Map((owners.results as any[]).map((o) => [o.clinic_id, o]))
  const last = new Map((activity.results as any[]).map((a) => [a.clinic_id, a.last]))
  const latest = new Map<string, any>(); const paid = new Map<string, number>()
  const month = today.slice(0, 7); let monthPaise = 0
  for (const e of entries.results as any[]) {
    latest.set(e.clinic_id, e)
    paid.set(e.clinic_id, (paid.get(e.clinic_id) ?? 0) + e.amount_paise)
    if (e.paid_on?.slice(0, 7) === month) monthPaise += e.amount_paise
  }
  const list = (clinics.results as any[]).map((c) => {
    const d = JSON.parse(c.data ?? '{}')
    return { id: c.id, name: c.name, type: c.type, doctor: d.doctor ?? '', city: d.city ?? '', createdAt: c.createdAt, owner: owner.get(c.id) ?? null, lastActive: last.get(c.id) ?? null, paid: (paid.get(c.id) ?? 0) / 100, plan: summarise(latest.get(c.id) ?? null, today) }
  })
  return json({ today, collectedThisMonth: monthPaise / 100, clinics: list })
}

async function clinicDetail(env: Env, id: string) {
  const c = await env.DB.prepare('SELECT id, name, type, data, created_at AS createdAt FROM clinics WHERE id = ?').bind(id).first<{ id: string; name: string; type: string; data: string; createdAt: string }>()
  if (!c) return json({ error: 'Not found.' }, 404)
  const [users, entries, counts] = await env.DB.batch([
    env.DB.prepare('SELECT id, email, name, role, active, must_change AS mustChange, last_login_at AS lastLogin, last_seen_at AS lastSeen FROM users WHERE clinic_id = ? ORDER BY created_at').bind(id),
    env.DB.prepare('SELECT * FROM plan_entries WHERE clinic_id = ? ORDER BY rowid DESC').bind(id),
    env.DB.prepare(`SELECT kind, SUM(id NOT LIKE 'sample_%') AS own FROM records WHERE clinic_id = ? AND deleted = 0 GROUP BY kind`).bind(id),
  ])
  const rows = entries.results as unknown as EntryRow[]
  const live = rows.find((e) => !e.voided) ?? null
  return json({
    clinic: { id: c.id, name: c.name, type: c.type, createdAt: c.createdAt, ...pick(JSON.parse(c.data ?? '{}')) },
    users: users.results, entries: rows.map(adminEntry), plan: summarise(live),
    usage: Object.fromEntries((counts.results as any[]).map((r) => [r.kind, r.own ?? 0])),
  })
}
const pick = (d: Record<string, any>) => ({ doctor: d.doctor ?? '', city: d.city ?? '', phone: d.phone ?? '', address: d.address ?? '' })

async function nextReceipt(env: Env, year: string) {
  const r = await env.DB.prepare(`SELECT receipt_no FROM plan_entries WHERE receipt_no LIKE ? ORDER BY receipt_no DESC LIMIT 1`).bind(`SHJ-${year}-%`).first<{ receipt_no: string }>()
  const n = r ? Number(r.receipt_no.split('-')[2]) + 1 : 1
  return `SHJ-${year}-${String(n).padStart(4, '0')}`
}

/**
 * Record a payment, a free extension, or a changed end date.
 * body: { kind, months?, days?, until?, startOn?, list?, discount?, method?, reference?, paidOn?, note? }
 * A payment or extension starts the day after the current plan ends (or today, if it has already ended),
 * unless startOn is given.
 */
async function addEntry(req: Request, env: Env, s: Session, clinicId: string) {
  const exists = await env.DB.prepare('SELECT 1 FROM clinics WHERE id = ?').bind(clinicId).first()
  if (!exists) return json({ error: 'Not found.' }, 404)
  const b = await readJson(req)
  const kind = String(b?.kind ?? '')
  if (!KINDS.has(kind)) return json({ error: 'Unknown entry type.' }, 400)
  const today = istDate()
  const current = await latestEntry(env, clinicId)

  let from: string | null = null
  let to: string
  if (kind === 'adjust') {
    to = String(b?.until ?? '')
    if (!DATE.test(to)) return json({ error: 'Choose the new end date.' }, 400)
  } else {
    const months = Math.round(Number(b?.months ?? 0)); const days = Math.round(Number(b?.days ?? 0))
    if (!(months > 0 && months <= 36) && !(days > 0 && days <= 1100)) return json({ error: 'Choose how long it covers: months or days.' }, 400)
    if (b?.startOn) {
      if (!DATE.test(String(b.startOn))) return json({ error: 'The start date is not valid.' }, 400)
      from = String(b.startOn)
    } else from = current && current.period_to >= today ? addDays(current.period_to, 1) : today
    to = months > 0 ? monthsEnd(from, months) : addDays(from, days - 1)
  }

  let list = 0, discount = 0, amount = 0, method: string | null = null, paidOn: string | null = null, receipt: string | null = null
  if (kind === 'payment') {
    list = paise(b?.list); discount = paise(b?.discount ?? 0)
    if (Number.isNaN(list) || Number.isNaN(discount)) return json({ error: 'Enter the amounts in rupees.' }, 400)
    if (discount > list) return json({ error: 'The discount is more than the price.' }, 400)
    amount = list - discount
    method = String(b?.method ?? '')
    if (!METHODS.has(method)) return json({ error: 'Choose how it was paid.' }, 400)
    paidOn = String(b?.paidOn ?? today)
    if (!DATE.test(paidOn)) return json({ error: 'The payment date is not valid.' }, 400)
    if (amount > 0) receipt = await nextReceipt(env, paidOn.slice(0, 4))
  }
  const id = 'e_' + crypto.randomUUID().slice(0, 12)
  await env.DB.prepare(
    `INSERT INTO plan_entries (id, clinic_id, kind, period_from, period_to, list_paise, discount_paise, amount_paise, method, reference, paid_on, receipt_no, note, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(id, clinicId, kind, from, to, list, discount, amount, method, clean(b?.reference, 80) || null, paidOn, receipt, clean(b?.note, 400) || null, s.userId).run()
  await adminAudit(env, s, clinicId, 'plan_' + kind, 'plan', id)
  return json({ ok: true, id, receiptNo: receipt, plan: await planFor(env, clinicId) })
}

async function createClinic(req: Request, env: Env, s: Session) {
  const b = await readJson(req)
  const clinicName = clean(b?.clinicName, 120)
  const doctor = clean(b?.doctor, 80)
  const email = clean(b?.email, 200).toLowerCase()
  const trialDays = Math.round(Number(b?.trialDays ?? 30))
  const type = String(b?.type ?? 'physio')
  if (!CLINIC_TYPES.has(type)) return json({ error: 'Unknown clinic type.' }, 400)
  if (!clinicName || !doctor) return json({ error: 'Enter the clinic name and the doctor\'s name.' }, 400)
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'Enter a valid email for their login.' }, 400)
  if (!(trialDays >= 0 && trialDays <= 365)) return json({ error: 'Trial length must be 0 to 365 days.' }, 400)
  const taken = await env.DB.prepare('SELECT 1 FROM users WHERE email = ?').bind(email).first()
  if (taken) return json({ error: 'That email already has a Sahaj login.' }, 409)
  const name = doctor.replace(/^dr\.?\s*/i, '')
  const data = { doctor: 'Dr. ' + name, city: clean(b?.city, 60), phone: clean(b?.phone, 30), reg: '', address: clean(b?.address, 240) }
  const clinicId = 'c_' + crypto.randomUUID().slice(0, 8)
  const userId = 'u_' + crypto.randomUUID().slice(0, 8)
  const temp = tempPassword()
  const today = istDate()
  const stmts = [
    env.DB.prepare(`INSERT INTO clinics (id, name, type, data) VALUES (?, ?, ?, ?)`).bind(clinicId, clinicName, type, JSON.stringify(data)),
    env.DB.prepare(`INSERT INTO users (id, clinic_id, email, name, role, password_hash, must_change) VALUES (?, ?, ?, ?, 'owner', ?, 1)`).bind(userId, clinicId, email, 'Dr. ' + name, await hashPassword(temp)),
  ]
  if (trialDays > 0) stmts.push(env.DB.prepare(`INSERT INTO plan_entries (id, clinic_id, kind, period_from, period_to, note, created_by) VALUES (?, ?, 'trial', ?, ?, ?, ?)`).bind('e_' + crypto.randomUUID().slice(0, 12), clinicId, today, addDays(today, trialDays - 1), `${trialDays}-day free trial`, s.userId))
  await env.DB.batch(stmts)
  await adminAudit(env, s, clinicId, 'admin_create_clinic', 'clinic', clinicId)
  return json({ clinicId, userId, email, tempPassword: temp })
}
