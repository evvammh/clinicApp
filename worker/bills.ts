// Bills and receipts sent to patients on WhatsApp: a private link to the bill as it is now.
import { b64url } from './crypto'
import { audit, json, readJson, type Env, type Session } from './util'

const token = () => b64url(crypto.getRandomValues(new Uint8Array(18)))

async function invoiceRow(env: Env, clinicId: string, id: string) {
  const r = await env.DB.prepare(`SELECT data FROM records WHERE clinic_id = ? AND kind = 'invoice' AND id = ? AND deleted = 0`).bind(clinicId, id).first<{ data: string }>()
  return r ? (JSON.parse(r.data) as { id: string; patientId: string; date: string; items: { label: string; amount: number }[]; total: number; mode: string; status: string }) : null
}

/** The link for one bill; the same link every time it is sent. */
export async function createBillLink(req: Request, env: Env, s: Session) {
  const body = await readJson(req)
  const id = String(body?.invoiceId ?? '').slice(0, 60)
  if (!(await invoiceRow(env, s.clinicId, id))) return json({ error: 'Bill not found. Wait a moment for it to save, then try again.' }, 404)
  const had = await env.DB.prepare(`SELECT token FROM bill_links WHERE clinic_id = ? AND invoice_id = ?`).bind(s.clinicId, id).first<{ token: string }>()
  const t = had?.token ?? token()
  if (!had) await env.DB.prepare(`INSERT INTO bill_links (token, clinic_id, invoice_id) VALUES (?, ?, ?) ON CONFLICT (clinic_id, invoice_id) DO NOTHING`).bind(t, s.clinicId, id).run()
  const row = had ? had : await env.DB.prepare(`SELECT token FROM bill_links WHERE clinic_id = ? AND invoice_id = ?`).bind(s.clinicId, id).first<{ token: string }>()
  await audit(env, s, 'share', 'invoice', id)
  return json({ token: row?.token ?? t })
}

async function linkRow(env: Env, t: string) {
  return env.DB.prepare(`SELECT clinic_id, invoice_id FROM bill_links WHERE token = ?`).bind(t).first<{ clinic_id: string; invoice_id: string }>()
}

/** The patient's page: the clinic's letterhead, the bill, and how to pay if it is due. */
export async function billView(env: Env, t: string) {
  const l = await linkRow(env, t)
  const inv = l && (await invoiceRow(env, l.clinic_id, l.invoice_id))
  if (!l || !inv) return json({ error: 'This bill is no longer available. Please ask your clinic to send it again.' }, 404)
  const c = await env.DB.prepare('SELECT name, type, data FROM clinics WHERE id = ?').bind(l.clinic_id).first<{ name: string; type: string; data: string }>()
  const d = c ? (JSON.parse(c.data) as Record<string, unknown>) : {}
  const p = await env.DB.prepare(`SELECT data FROM records WHERE clinic_id = ? AND kind = 'patient' AND id = ? AND deleted = 0`).bind(l.clinic_id, inv.patientId).first<{ data: string }>()
  const pd = p ? (JSON.parse(p.data) as { name?: string; age?: number; sex?: string; dob?: string }) : {}
  const [sig, qr] = await Promise.all(['signature', 'payqr'].map((k) => env.FILES.getWithMetadata(`${l.clinic_id}/_clinic_${k}`, 'stream').then((g) => { void g.value?.cancel(); return !!g.value })))
  const str = (k: string) => String(d[k] ?? '').slice(0, 200)
  return json({
    clinic: { type: c?.type ?? 'physio', name: c?.name ?? '', doctor: str('doctor'), quals: str('quals'), reg: str('reg'), address: str('address'), city: str('city'), phone: str('phone'), upi: str('upi'), signature: sig, payqr: qr },
    patient: { name: String(pd.name ?? '').slice(0, 120), age: pd.age ?? null, sex: pd.sex ?? '', dob: pd.dob ?? '' },
    bill: { id: inv.id, date: inv.date, items: inv.items, total: inv.total, mode: inv.mode, status: inv.status },
  })
}

export async function billImage(env: Env, t: string, which: 'signature' | 'payqr') {
  const l = await linkRow(env, t)
  if (!l) return json({ error: 'Not found.' }, 404)
  const got = await env.FILES.getWithMetadata<{ type: string }>(`${l.clinic_id}/_clinic_${which}`, 'arrayBuffer')
  if (!got.value) return json({ error: 'Not found.' }, 404)
  return new Response(got.value, { headers: { 'Content-Type': got.metadata?.type ?? 'image/png', 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" } })
}
