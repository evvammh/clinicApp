// Bills and receipts sent to patients on WhatsApp: a private link to the bill as it is now.
import { b64url } from './crypto'
import { audit, json, readJson, type Env, type Session } from './util'

const token = () => b64url(crypto.getRandomValues(new Uint8Array(18)))

async function invoiceRow(env: Env, clinicId: string, id: string) {
  const r = await env.DB.prepare(`SELECT data FROM records WHERE clinic_id = ? AND kind = 'invoice' AND id = ? AND deleted = 0`).bind(clinicId, id).first<{ data: string }>()
  return r ? (JSON.parse(r.data) as { id: string; patientId: string; date: string; items: { label: string; amount: number; qty?: number; rate?: number }[]; total: number; mode: string; status: string; period?: { from: string; to: string }; dates?: string[]; note?: string }) : null
}

const MAX_BILLS = 60
const idOk = (x: unknown): x is string => typeof x === 'string' && /^[A-Za-z0-9_-]{1,60}$/.test(x)

/**
 * The link for one bill, or for several bills of one patient sent together.
 * The same bills always get the same link.
 */
export async function createBillLink(req: Request, env: Env, s: Session) {
  const body = await readJson(req)
  const raw = Array.isArray(body?.invoiceIds) ? body.invoiceIds : [body?.invoiceId]
  const ids = [...new Set(raw.filter(idOk))].sort() as string[]
  if (!ids.length || ids.length > MAX_BILLS) return json({ error: `Choose between 1 and ${MAX_BILLS} bills.` }, 400)
  const rows = await Promise.all(ids.map((id) => invoiceRow(env, s.clinicId, id)))
  if (rows.some((r) => !r)) return json({ error: 'Bill not found. Wait a moment for it to save, then try again.' }, 404)
  if (new Set(rows.map((r) => r!.patientId)).size > 1) return json({ error: 'Bills sent together must be for one patient.' }, 400)
  const key = ids.join(',')
  await env.DB.prepare(`INSERT INTO bill_links (token, clinic_id, invoice_id) VALUES (?, ?, ?) ON CONFLICT (clinic_id, invoice_id) DO NOTHING`).bind(token(), s.clinicId, key).run()
  const row = await env.DB.prepare(`SELECT token FROM bill_links WHERE clinic_id = ? AND invoice_id = ?`).bind(s.clinicId, key).first<{ token: string }>()
  await audit(env, s, 'share', 'invoice', key.slice(0, 200))
  return json({ token: row!.token })
}

async function linkRow(env: Env, t: string) {
  return env.DB.prepare(`SELECT clinic_id, invoice_id FROM bill_links WHERE token = ?`).bind(t).first<{ clinic_id: string; invoice_id: string }>()
}

/** The patient's page: the clinic's letterhead, the bill (or bills), and how to pay what is due. */
export async function billView(env: Env, t: string) {
  const l = await linkRow(env, t)
  const bills = l ? (await Promise.all(l.invoice_id.split(',').map((id) => invoiceRow(env, l.clinic_id, id)))).filter((x) => !!x) : []
  if (!l || !bills.length) return json({ error: 'This bill is no longer available. Please ask your clinic to send it again.' }, 404)
  bills.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
  const c = await env.DB.prepare('SELECT name, type, data FROM clinics WHERE id = ?').bind(l.clinic_id).first<{ name: string; type: string; data: string }>()
  const d = c ? (JSON.parse(c.data) as Record<string, unknown>) : {}
  const p = await env.DB.prepare(`SELECT data FROM records WHERE clinic_id = ? AND kind = 'patient' AND id = ? AND deleted = 0`).bind(l.clinic_id, bills[0].patientId).first<{ data: string }>()
  const pd = p ? (JSON.parse(p.data) as { name?: string; age?: number; sex?: string; dob?: string }) : {}
  const [sig, qr] = await Promise.all(['signature', 'payqr'].map((k) => env.FILES.getWithMetadata(`${l.clinic_id}/_clinic_${k}`, 'stream').then((g) => { void g.value?.cancel(); return !!g.value })))
  const str = (k: string) => String(d[k] ?? '').slice(0, 200)
  const out = bills.map((b) => ({ id: b.id, date: b.date, items: b.items, total: b.total, mode: b.mode, status: b.status, ...(b.period ? { period: b.period } : {}), ...(b.dates ? { dates: b.dates } : {}), ...(b.note ? { note: String(b.note).slice(0, 300) } : {}) }))
  return json({
    clinic: { type: c?.type ?? 'physio', name: c?.name ?? '', doctor: str('doctor'), quals: str('quals'), reg: str('reg'), address: str('address'), city: str('city'), phone: str('phone'), upi: str('upi'), signature: sig, payqr: qr },
    patient: { name: String(pd.name ?? '').slice(0, 120), age: pd.age ?? null, sex: pd.sex ?? '', dob: pd.dob ?? '' },
    bill: out[0],
    bills: out,
  })
}

export async function billImage(env: Env, t: string, which: 'signature' | 'payqr') {
  const l = await linkRow(env, t)
  if (!l) return json({ error: 'Not found.' }, 404)
  const got = await env.FILES.getWithMetadata<{ type: string }>(`${l.clinic_id}/_clinic_${which}`, 'arrayBuffer')
  if (!got.value) return json({ error: 'Not found.' }, 404)
  return new Response(got.value, { headers: { 'Content-Type': got.metadata?.type ?? 'image/png', 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" } })
}
