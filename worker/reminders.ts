// Automatic appointment reminders on WhatsApp (Cloud API, approved template).
// Runs daily at 18:00 IST for tomorrow's appointments. Does nothing until the clinic
// switches reminders on in Settings AND the WhatsApp secrets are set on the Worker.
import type { Env } from './util'
import { planFor } from './plans'

interface Appt { id: string; patientId: string; date: string; time: string; status: string }
interface Patient { id: string; name: string; phone: string }

export function istDate(offsetDays = 0) {
  const d = new Date(Date.now() + 5.5 * 3600e3 + offsetDays * 864e5)
  return d.toISOString().slice(0, 10)
}

const configured = (env: Env) => !!(env.WA_TOKEN && env.WA_PHONE_ID)

function mobile(phone: string) {
  let d = (phone ?? '').replace(/\D/g, '')
  if (d.length === 10) d = '91' + d
  return /^91[6-9]\d{9}$/.test(d) ? d : null
}

function time12(t: string) {
  const [h, m] = t.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

function dateText(iso: string, lang: 'en' | 'hi') {
  const d = new Date(iso + 'T12:00:00Z')
  return d.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
}

/** Due reminders for one clinic and date: booked appointments with a real mobile number, not yet sent. */
async function due(env: Env, clinicId: string, date: string) {
  const appts = await env.DB.prepare(
    `SELECT data FROM records WHERE clinic_id = ? AND kind = 'appointment' AND deleted = 0 AND json_extract(data, '$.date') = ?`,
  ).bind(clinicId, date).all<{ data: string }>()
  const list = appts.results.map((r) => JSON.parse(r.data) as Appt).filter((a) => a.status === 'booked' && !a.patientId.startsWith('sample_'))
  if (!list.length) return []
  const sent = new Set((await env.DB.prepare('SELECT appointment_id FROM reminders WHERE clinic_id = ?').bind(clinicId).all<{ appointment_id: string }>()).results.map((r) => r.appointment_id))
  // One query for all of the clinic's patients (the free plan allows only 50 queries per run)
  const pats = await env.DB.prepare(`SELECT data FROM records WHERE clinic_id = ? AND kind = 'patient' AND deleted = 0`).bind(clinicId).all<{ data: string }>()
  const byId = new Map(pats.results.map((r) => { const p = JSON.parse(r.data) as Patient; return [p.id, p] }))
  const out: { appt: Appt; patient: Patient; to: string }[] = []
  for (const a of list) {
    if (sent.has(a.id)) continue
    const patient = byId.get(a.patientId)
    if (!patient) continue
    const to = mobile(patient.phone)
    if (to) out.push({ appt: a, patient, to })
  }
  return out
}

async function send(env: Env, to: string, lang: 'en' | 'hi', params: string[]) {
  const v = env.WA_API_VERSION ?? 'v26.0'
  const res = await fetch(`https://graph.facebook.com/${v}/${env.WA_PHONE_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.WA_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'template',
      template: { name: env.WA_TEMPLATE ?? 'appointment_reminder', language: { code: lang }, components: [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text })) }] },
    }),
  })
  const body = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string } }
  if (!res.ok) throw new Error(body.error?.message ?? `WhatsApp error ${res.status}`)
  return body.messages?.[0]?.id ?? ''
}

export async function runReminders(env: Env, onlyClinic?: string) {
  const date = istDate(1)
  const clinics = onlyClinic
    ? await env.DB.prepare('SELECT id, name, data FROM clinics WHERE id = ?').bind(onlyClinic).all<{ id: string; name: string; data: string }>()
    : await env.DB.prepare('SELECT id, name, data FROM clinics').all<{ id: string; name: string; data: string }>()
  const summary = { date, configured: configured(env), sent: 0, failed: 0, waiting: 0 }
  for (const c of clinics.results) {
    const d = JSON.parse(c.data) as { reminders?: { enabled?: boolean; lang?: 'en' | 'hi' }; sheetLang?: 'en' | 'hi' }
    if (!d.reminders?.enabled) continue
    if ((await planFor(env, c.id)).state === 'readonly') continue // plan ended: no automatic messages
    const lang = d.reminders.lang ?? d.sheetLang ?? 'hi'
    const list = await due(env, c.id, date)
    if (!summary.configured) { summary.waiting += list.length; continue }
    const rows: D1PreparedStatement[] = []
    for (const { appt, patient, to } of list) {
      let status = 'sent', detail = ''
      try { detail = await send(env, to, lang, [patient.name.split(' ')[0], c.name, dateText(date, lang), time12(appt.time)]) }
      catch (e) { status = 'failed'; detail = e instanceof Error ? e.message.slice(0, 300) : 'failed' }
      rows.push(env.DB.prepare(`INSERT OR REPLACE INTO reminders (clinic_id, appointment_id, status, detail) VALUES (?, ?, ?, ?)`).bind(c.id, appt.id, status, detail))
      if (status === 'sent') summary.sent++
      else summary.failed++
    }
    if (rows.length) await env.DB.batch(rows)
  }
  await env.DB.prepare(`INSERT OR REPLACE INTO job_runs (name, at, info) VALUES (?, datetime('now'), ?)`).bind(onlyClinic ? `reminders:${onlyClinic}` : 'reminders', JSON.stringify(summary)).run()
  return summary
}

export async function reminderStatus(env: Env, clinicId: string) {
  const last = await env.DB.prepare(`SELECT at, info FROM job_runs WHERE name IN ('reminders', ?) ORDER BY at DESC LIMIT 1`).bind(`reminders:${clinicId}`).first<{ at: string; info: string }>()
  const recent = await env.DB.prepare('SELECT appointment_id AS appointmentId, status, detail, sent_at AS sentAt FROM reminders WHERE clinic_id = ? ORDER BY sent_at DESC LIMIT 20').bind(clinicId).all()
  const tomorrow = (await due(env, clinicId, istDate(1))).length
  return { configured: configured(env), template: env.WA_TEMPLATE ?? 'appointment_reminder', lastRun: last ? { at: last.at, ...JSON.parse(last.info) } : null, tomorrow, recent: recent.results }
}
