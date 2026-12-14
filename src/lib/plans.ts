// Subscriptions on the front end: types, labels, UPI link and QR, printable receipts.
import QRCode from 'qrcode'

export type PlanState = 'active' | 'grace' | 'readonly' | 'none'
export interface PlanSummary { state: PlanState; validUntil: string | null; daysLeft: number | null; graceEnds: string | null; trial: boolean }
export interface PlanEntry {
  id: string; kind: 'trial' | 'payment' | 'extension' | 'adjust'; from: string | null; to: string
  list: number; discount: number; amount: number; method: string | null; reference: string | null; paidOn: string | null; receiptNo: string | null; createdAt: string
  note?: string | null; voided?: boolean; voidedReason?: string | null
}
export interface Payee { name?: string; upi?: string; phone?: string; email?: string; address?: string; gstin?: string }
export interface ReceiptClinic { name: string; doctor?: string; address?: string; city?: string; phone?: string }

export const METHODS = [['upi', 'UPI'], ['cash', 'Cash'], ['bank', 'Bank transfer'], ['cheque', 'Cheque'], ['other', 'Other']] as const
export const methodLabel = (m: string | null) => METHODS.find(([k]) => k === m)?.[1] ?? '—'

export function fmtDate(iso: string | null | undefined) {
  if (!iso) return '—'
  return new Date(iso.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}
export const inr = (n: number) => '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 })

export function entryTitle(e: PlanEntry) {
  if (e.kind === 'trial') return 'Free trial'
  if (e.kind === 'extension') return 'Free extension'
  if (e.kind === 'adjust') return 'End date changed'
  return e.amount > 0 ? `Payment ${inr(e.amount)}` : 'Payment (fully discounted)'
}

/** One line for the clinic's status, e.g. "Free trial · 12 days left". */
export function planLine(p: PlanSummary | null) {
  if (!p || p.state === 'none') return 'No plan set'
  const what = p.trial ? 'Free trial' : 'Plan'
  if (p.state === 'active') return p.daysLeft === 0 ? `${what} ends today` : `${what} · ${p.daysLeft} day${p.daysLeft === 1 ? '' : 's'} left`
  if (p.state === 'grace') return `${what} ended ${fmtDate(p.validUntil)} · read-only from ${fmtDate(addDay(p.graceEnds))}`
  return `Read-only since ${fmtDate(addDay(p.graceEnds))}`
}
export function addDay(iso: string | null) {
  if (!iso) return null
  const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10)
}
export const STATE_TONE: Record<PlanState, 'good' | 'warn' | 'bad' | 'grey'> = { active: 'good', grace: 'warn', readonly: 'bad', none: 'grey' }
export function stateLabel(p: PlanSummary | null) {
  if (!p || p.state === 'none') return 'No plan'
  if (p.state === 'active') return p.trial ? 'Trial' : 'Active'
  return p.state === 'grace' ? 'Grace period' : 'Read-only'
}

/** A UPI payment link any UPI app understands. Amount is optional: there is no fixed price. */
export function upiLink(payee: Payee, note: string, amount?: number) {
  if (!payee.upi) return null
  const q = new URLSearchParams({ pa: payee.upi, pn: payee.name || 'Sahaj', cu: 'INR', tn: note.slice(0, 60) })
  if (amount && amount > 0) q.set('am', amount.toFixed(2))
  return 'upi://pay?' + q.toString().replace(/\+/g, '%20')
}
export function qrSvg(text: string) {
  return QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0d1f1a', light: '#ffffff' } })
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export function receiptHtml(e: PlanEntry, clinic: ReceiptClinic, payee: Payee) {
  const row = (k: string, v: string, strong = false) => `<tr><td>${esc(k)}</td><td class="r${strong ? ' b' : ''}">${v}</td></tr>`
  return `<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${esc(e.receiptNo)}</title>
<style>
*{box-sizing:border-box}body{font-family:Geist,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0d1f1a;margin:0;padding:40px;background:#fff}
.w{max-width:640px;margin:0 auto}.top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0d9474;padding-bottom:18px}
.logo{display:flex;align-items:center;gap:10px;font-weight:700;font-size:22px}.mk{width:36px;height:36px;border-radius:10px;background:linear-gradient(135deg,#0d9474,#84cc16)}
h1{font-size:15px;letter-spacing:.08em;text-transform:uppercase;color:#0d9474;margin:0 0 4px}.muted{color:#5b6b66;font-size:13px;line-height:1.5}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin:24px 0}.lbl{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#8a9893;margin-bottom:6px}
table{width:100%;border-collapse:collapse;font-size:14px}td{padding:10px 0;border-bottom:1px solid #e6ece9}.r{text-align:right}.b{font-weight:700;font-size:16px}
.foot{margin-top:28px;font-size:12px;color:#8a9893}@media print{body{padding:0}}
</style></head><body><div class="w">
<div class="top"><div class="logo"><span class="mk"></span>Sahaj</div><div style="text-align:right"><h1>Payment receipt</h1><div class="muted">No. ${esc(e.receiptNo)}<br>Date ${esc(fmtDate(e.paidOn))}</div></div></div>
<div class="grid"><div><div class="lbl">Received from</div><div style="font-weight:600">${esc(clinic.name)}</div><div class="muted">${esc(clinic.doctor)}${clinic.address ? '<br>' + esc(clinic.address) : ''}${clinic.city && !(clinic.address ?? '').includes(clinic.city) ? '<br>' + esc(clinic.city) : ''}</div></div>
<div><div class="lbl">Paid to</div><div style="font-weight:600">${esc(payee.name || 'Sahaj')}</div><div class="muted">${[payee.address, payee.phone, payee.email, payee.gstin ? 'GSTIN ' + payee.gstin : ''].filter(Boolean).map(esc).join('<br>')}</div></div></div>
<table>
${row('Sahaj clinic software subscription', `${esc(fmtDate(e.from))} – ${esc(fmtDate(e.to))}`)}
${row('Price', esc(inr(e.list)))}
${e.discount > 0 ? row('Discount', '− ' + esc(inr(e.discount))) : ''}
${row('Amount received', esc(inr(e.amount)), true)}
${row('Paid by', esc(methodLabel(e.method)) + (e.reference ? ' · ' + esc(e.reference) : ''))}
</table>
<div class="foot">This is a computer-generated receipt and needs no signature.</div>
</div><script>onload=()=>setTimeout(()=>print(),200)</script></body></html>`
}

/** Opens the receipt in a new tab and the print dialog, where it can also be saved as a PDF. */
export function printReceipt(e: PlanEntry, clinic: ReceiptClinic, payee: Payee) {
  const url = URL.createObjectURL(new Blob([receiptHtml(e, clinic, payee)], { type: 'text/html' }))
  const w = window.open(url, '_blank')
  if (!w) location.href = url
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

// ---- the same date rules as the server (worker/plans.ts), to preview what an entry will cover
export function todayIst() { return new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10) }
export function addDaysIso(s: string, n: number) { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
export function monthsEndIso(start: string, n: number) {
  const d = new Date(start + 'T00:00:00Z'); const day = d.getUTCDate()
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1))
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate()
  t.setUTCDate(Math.min(day, last))
  return addDaysIso(t.toISOString().slice(0, 10), -1)
}
/** Where a new payment or extension starts: the day after the plan ends, or today if it has ended. */
export function nextStart(p: PlanSummary | null) {
  const today = todayIst()
  return p?.validUntil && p.validUntil >= today ? addDaysIso(p.validUntil, 1) : today
}
export function ago(utc: string | null) {
  if (!utc) return 'Never'
  const t = new Date(utc.replace(' ', 'T') + (utc.includes('Z') ? '' : 'Z')).getTime()
  const m = Math.round((Date.now() - t) / 60000)
  if (m < 2) return 'Just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  return d === 1 ? 'Yesterday' : `${d} days ago`
}
