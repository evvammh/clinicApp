// Bills and receipts: one sheet used on screen, on paper and on the patient's phone.
import { IndianRupee, Printer, Send } from 'lucide-react'
import { useState } from 'react'
import { api } from '../lib/api'
import { fmtDate, rupees, type Invoice, type Patient } from '../lib/data'
import { ageShort } from '../lib/paeds'
import { printSheet } from '../lib/print'
import { useApp } from '../lib/store'
import { credentials, whatsappUrl } from '../lib/util'
import { useClinicImage, PayQr } from './ClinicImages'
import { Button, Modal, Segmented } from './ui'

// ---------- amount in words, Indian style (lakh, crore) ----------

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']
const two = (n: number) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ' ' + ONES[n % 10] : ''}`)
const three = (n: number) => [n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred` : '', two(n % 100)].filter(Boolean).join(' ')
export function inWords(amount: number) {
  let n = Math.round(Math.max(0, amount))
  if (n === 0) return 'Rupees Zero only'
  const parts: string[] = []
  const crore = Math.floor(n / 1e7); n %= 1e7
  const lakh = Math.floor(n / 1e5); n %= 1e5
  const thousand = Math.floor(n / 1e3); n %= 1e3
  if (crore) parts.push(`${three(crore)} Crore`)
  if (lakh) parts.push(`${two(lakh)} Lakh`)
  if (thousand) parts.push(`${two(thousand)} Thousand`)
  if (n) parts.push(three(n))
  return `Rupees ${parts.join(' ')} only`
}

// ---------- the sheet ----------

export interface BillClinic { name: string; doctor: string; quals?: string; reg?: string; address?: string; city?: string; phone?: string; upi?: string }
export interface BillPatient { name: string; age?: number | null; sex?: string; dob?: string }
export interface BillData { id: string; date: string; items: { label: string; amount: number }[]; total: number; mode: Invoice['mode'] | string; status: 'paid' | 'due' | string }

const short = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

/** The bill as it prints: letterhead, items, total in figures and words, paid or due, signature. */
export function BillSheet({ clinic, patient, bill, sig, payQr, className = '' }: { clinic: BillClinic; patient: BillPatient; bill: BillData; sig?: string | null; payQr?: React.ReactNode; className?: string }) {
  const due = bill.status === 'due'
  const pkg = bill.mode === 'Package'
  const age = patient.dob || patient.age != null ? ageShort({ age: patient.age ?? 0, dob: patient.dob || undefined }) : ''
  return (
    <article className={`print-area bill-sheet bg-white text-[#0e1815] rounded-[10px] p-6 flex flex-col gap-4 ${className}`} style={{ ['--ink' as string]: '14 24 21' }} aria-label={due ? 'Bill' : 'Receipt'}>
      <header className="flex justify-between gap-4 border-b-2 border-accent pb-3">
        <div>
          <div className="font-bold text-[16px] leading-tight">{clinic.name}</div>
          <div className="text-[12px] text-[#3c4a45] mt-0.5">{clinic.doctor}</div>
          {credentials(clinic.quals, clinic.reg) && <div className="text-[11px] text-[#62706b]">{credentials(clinic.quals, clinic.reg)}</div>}
        </div>
        <div className="text-right text-[11.5px] text-[#62706b] leading-snug">
          {clinic.address || clinic.city ? <div>{clinic.address || clinic.city}</div> : null}
          {clinic.phone ? <div>{clinic.phone}</div> : null}
        </div>
      </header>
      <div className="flex justify-between items-end gap-4">
        <div>
          <div className="text-[19px] font-bold tracking-[-0.01em]">{due ? 'Bill' : 'Receipt'}</div>
          <div className="text-[12.5px] mt-1"><span className="text-[#62706b]">For </span><strong>{patient.name}</strong>{age || patient.sex ? <span className="text-[#62706b]">, {[age, patient.sex].filter(Boolean).join(' ')}</span> : null}</div>
        </div>
        <div className="text-right text-[12px] leading-snug"><div className="num font-semibold">{bill.id}</div><div className="text-[#62706b]">{short(bill.date)}</div></div>
      </div>
      <table className="w-full text-[13px]">
        <thead><tr className="text-left text-[11.5px] text-[#62706b] border-b border-[#e3e8e6]"><th className="font-semibold py-1.5 w-8">#</th><th className="font-semibold py-1.5">Description</th><th className="font-semibold py-1.5 text-right">Amount</th></tr></thead>
        <tbody>{bill.items.map((it, i) => (
          <tr key={i} className="border-b border-[#eef1f0]"><td className="py-2 text-[#62706b] num align-top">{i + 1}</td><td className="py-2 pr-3">{it.label}</td><td className="py-2 text-right num whitespace-nowrap align-top">{it.amount ? rupees(it.amount) : '—'}</td></tr>
        ))}</tbody>
        <tfoot><tr><td /><td className="pt-3 font-semibold">Total</td><td className="pt-3 text-right num text-[17px] font-bold whitespace-nowrap">{rupees(bill.total)}</td></tr></tfoot>
      </table>
      {bill.total > 0 && <div className="text-[12px] text-[#3c4a45] -mt-2">{inWords(bill.total)}</div>}
      <div className={`rounded-[10px] px-3.5 py-2.5 text-[13px] font-semibold ${due ? 'bg-[#fff4e5] text-[#9a4a00]' : 'bg-[#e8f6ef] text-[#0b6b45]'}`}>
        {due ? `Amount due: ${rupees(bill.total)}` : pkg ? 'Covered by the prepaid package' : `Paid${bill.mode ? ` by ${bill.mode}` : ''} · thank you`}
      </div>
      {(sig || (due && payQr)) && (
        <footer className="flex items-end justify-between gap-4 pt-1">
          {due && payQr ? <div className="flex items-center gap-2.5">{payQr}<div className="text-[11px] text-[#62706b] leading-tight">Scan to pay<br />{rupees(bill.total)}{clinic.upi ? <><br />{clinic.upi}</> : null}</div></div> : <span />}
          {sig && <div className="text-center min-w-[150px]"><img src={sig} alt="Signature" className="h-[46px] max-w-[190px] object-contain mx-auto" /><div className="border-t border-[#0e1815]/50 pt-1 text-[11.5px] font-semibold">{clinic.doctor}</div></div>}
        </footer>
      )}
      <div className="text-[10.5px] text-[#8a9893] text-center">This is a computer-generated {due ? 'bill' : 'receipt'}.</div>
    </article>
  )
}

// ---------- in the app ----------

/** Sends the bill on WhatsApp: a short message and a link to the bill (with a pay button if due). */
export async function sendBill(inv: Invoice) {
  const s = useApp.getState()
  const p = s.patients.find((x) => x.id === inv.patientId)
  if (!p) return
  const first = p.name.split(' ')[0]
  const hi = s.lang === 'hi'
  if (s.mode !== 'app') { s.toast(`Bill sent to ${first} on WhatsApp`); return }
  const w = window.open('', '_blank')
  try {
    // A bill made a moment ago may still be on its way to the server: give it a few seconds
    let r: { token: string } | null = null
    for (let i = 0; i < 6 && !r; i++) {
      try { r = await api<{ token: string }>('bill-link', { method: 'POST', body: { invoiceId: inv.id } }) }
      catch (e) { if (i === 5 || !(e instanceof Error && /not found/i.test(e.message))) throw e; await new Promise((ok) => setTimeout(ok, 1500)) }
    }
    if (!r) throw new Error('Could not send. Try again.')
    const link = `${location.origin}/?bill=${r.token}`
    const due = inv.status === 'due'
    const text = hi
      ? `नमस्ते ${first}, ${s.clinic.name} ${due ? 'का बिल' : 'की रसीद'}: ${rupees(inv.total)}${due ? ' (बाकी)' : ` (${inv.mode} से भुगतान हुआ)`}${due && s.clinic.upi ? '\nलिंक से UPI द्वारा भुगतान कर सकते हैं।' : ''}\n${link}`
      : `Namaste ${first}, your ${due ? 'bill' : 'receipt'} from ${s.clinic.name}: ${rupees(inv.total)}${due ? ' due' : inv.mode === 'Package' ? ' (prepaid package)' : ` paid by ${inv.mode}`}. ${due ? (s.clinic.upi ? 'You can pay by UPI from the link.' : 'Please pay at the clinic.') : 'Thank you!'}\n${link}`
    const url = whatsappUrl(p.phone, text)
    if (w) w.location.href = url
    else window.open(url, '_blank', 'noopener')
  } catch (e) {
    w?.close()
    s.toast(e instanceof Error ? e.message : 'Could not send. Check the internet and try again.', 'info')
  }
}

export function printBill() { printSheet('.bill-sheet') }

function patientLine(p?: Patient): BillPatient { return p ? { name: p.name, age: p.age, sex: p.sex, dob: p.dob } : { name: 'Patient' } }

/** One bill: see it, print it, send it, collect it if due. */
export function BillDialog({ inv, onClose }: { inv: Invoice | null; onClose: () => void }) {
  const s = useApp()
  const sig = useClinicImage('signature')
  const qrImg = useClinicImage('payqr')
  const [collecting, setCollecting] = useState(false)
  const [mode, setMode] = useState<Invoice['mode']>('UPI')
  const live = inv ? s.invoices.find((x) => x.id === inv.id) ?? inv : null
  const p = live ? s.patients.find((x) => x.id === live.patientId) : undefined
  const due = live?.status === 'due'
  const close = () => { setCollecting(false); onClose() }
  return (
    <Modal open={!!live} onClose={close} title={live ? `${due ? 'Bill' : 'Receipt'} ${live.id}` : ''}
      footer={live && (collecting
        ? <><Button onClick={() => setCollecting(false)}>Back</Button><Button variant="primary" onClick={() => { s.collectDue(live.id, mode); setCollecting(false) }}><IndianRupee size={16} />Mark {rupees(live.total)} paid</Button></>
        : <>
            <Button onClick={() => printBill()}><Printer size={16} />Print</Button>
            {p?.phone && <Button onClick={() => void sendBill(live)}><Send size={16} />Send on WhatsApp</Button>}
            {due && <Button variant="primary" onClick={() => { setMode('UPI'); setCollecting(true) }}><IndianRupee size={16} />Collect</Button>}
          </>)}>
      {live && (collecting
        ? <div className="flex flex-col gap-4"><p className="text-[14px]">{p?.name} · {live.items.map((x) => x.label).join(', ')} · {fmtDate(live.date)}</p>
            <Segmented size="md" value={mode} onChange={setMode} options={[{ value: 'UPI', label: 'UPI' }, { value: 'Cash', label: 'Cash' }, { value: 'Card', label: 'Card' }]} /></div>
        : <div className="bg-ink/[.04] rounded-[16px] p-3"><BillSheet clinic={s.clinic} patient={patientLine(p)} bill={live} sig={sig} payQr={qrImg || s.clinic.upi ? <PayQr amount={live.total} size={64} note={live.id} /> : null} className="shadow-card" /></div>)}
    </Modal>
  )
}
