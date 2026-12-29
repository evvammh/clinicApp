// Bills and receipts: one sheet used on screen, on paper and on the patient's phone.
import { IndianRupee, Printer, Send } from 'lucide-react'
import { useState } from 'react'
import { api } from '../lib/api'
import { rupees, type Invoice, type Patient } from '../lib/data'
import { ageShort } from '../lib/paeds'
import { fileDate, printSheet } from '../lib/print'
import { useApp } from '../lib/store'
import { credentials, waCancel, waPending, waSend } from '../lib/util'
import { useClinicImage, PayQr, SheetLogo } from './ClinicImages'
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
export interface BillData { id: string; date: string; items: { label: string; amount: number; qty?: number; rate?: number }[]; total: number; mode: Invoice['mode'] | string; status: 'paid' | 'due' | string; period?: { from: string; to: string }; dates?: string[]; note?: string }

const dayCount = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000) + 1
/** "2, 4, 9 Dec · 3, 5 Jan 2027": chosen days, grouped by month */
export function datesText(dates: string[]) {
  const ds = [...new Set(dates)].sort()
  const groups: { key: string; days: number[]; year: string }[] = []
  for (const d of ds) {
    const key = d.slice(0, 7), g = groups[groups.length - 1]
    if (g?.key === key) g.days.push(+d.slice(8)); else groups.push({ key, days: [+d.slice(8)], year: d.slice(0, 4) })
  }
  return groups.map((g, i) => {
    const mon = new Date(g.key + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'short' })
    const lastOfYear = i === groups.length - 1 || groups[i + 1].year !== g.year
    return `${g.days.join(', ')} ${mon}${lastOfYear ? ' ' + g.year : ''}`
  }).join(' · ')
}
/** What a made bill covers, in words: "1 Dec to 15 Dec 2026 (15 days)" or the chosen dates */
export function coverText(b: Pick<BillData, 'period' | 'dates'>) {
  if (b.period) return `${short(b.period.from).replace(b.period.from.slice(0, 4) === b.period.to.slice(0, 4) ? / \d{4}$/ : /$^/, '')} to ${short(b.period.to)} (${dayCount(b.period.from, b.period.to)} day${dayCount(b.period.from, b.period.to) > 1 ? 's' : ''})`
  if (b.dates?.length) return `${datesText(b.dates)} (${b.dates.length} day${b.dates.length > 1 ? 's' : ''})`
  return ''
}

const short = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

/** "₹500", or "−₹500" for a discount */
const money = (n: number) => (n < 0 ? `−${rupees(-n)}` : rupees(n))
const modeText = (b: BillData) => (b.status === 'due' ? 'Due' : b.mode === 'Package' ? 'Package' : `Paid · ${b.mode}`)

/**
 * The bill as it prints: letterhead, items, total in figures and words, paid or due, signature.
 * Several bills of one patient print as one bill, one line per visit, with what is paid and due.
 */
export function BillSheet({ clinic, patient, bills, sig, logo, payQr, className = '' }: { clinic: BillClinic; patient: BillPatient; bills: BillData[]; sig?: string | null; logo?: string | null; payQr?: React.ReactNode; className?: string }) {
  const list = [...bills].sort((x, y) => x.date.localeCompare(y.date) || x.id.localeCompare(y.id))
  const one = list.length === 1 ? list[0] : null
  const total = list.reduce((a, b) => a + b.total, 0)
  const dueAmt = list.filter((b) => b.status === 'due').reduce((a, b) => a + b.total, 0)
  const paidAmt = total - dueAmt
  const due = dueAmt > 0
  const age = patient.dob || patient.age != null ? ageShort({ age: patient.age ?? 0, dob: patient.dob || undefined }) : ''
  const span = list.length > 1 ? `${list.length} visits · ${short(list[0].date)} to ${short(list[list.length - 1].date)}` : ''
  return (
    <article className={`print-area bill-sheet bg-white text-[#0e1815] rounded-[10px] p-6 flex flex-col gap-4 ${className}`} style={{ ['--ink' as string]: '14 24 21' }} aria-label={due ? 'Bill' : 'Receipt'}>
      <header className="flex justify-between gap-4 border-b-2 border-accent pb-3">
        <div className="flex flex-col items-start sm:flex-row sm:items-center gap-2 sm:gap-3 min-w-0"><SheetLogo src={logo} size={46} /><div>
          <div className="font-bold text-[16px] leading-tight">{clinic.name}</div>
          <div className="text-[12px] text-[#3c4a45] mt-0.5">{clinic.doctor}</div>
          {credentials(clinic.quals, clinic.reg) && <div className="text-[11px] text-[#62706b]">{credentials(clinic.quals, clinic.reg)}</div>}
        </div></div>
        <div className="text-right text-[11.5px] text-[#62706b] leading-snug">
          {clinic.address || clinic.city ? <div>{clinic.address || clinic.city}</div> : null}
          {clinic.phone ? <div>{clinic.phone}</div> : null}
        </div>
      </header>
      <div className="flex justify-between items-end gap-4">
        <div>
          <div className="text-[19px] font-bold tracking-[-0.01em]">{due ? 'Bill' : 'Receipt'}</div>
          <div className="text-[12.5px] mt-1"><span className="text-[#62706b]">For </span><strong>{patient.name}</strong>{age || patient.sex ? <span className="text-[#62706b]">, {[age, patient.sex].filter(Boolean).join(' ')}</span> : null}</div>
          {span && <div className="text-[12px] text-[#62706b] mt-0.5">{span}</div>}
          {one && coverText(one) && <div className="text-[12.5px] mt-1"><span className="text-[#62706b]">{one.period ? 'Treatment period: ' : 'Treatment dates: '}</span><span className="font-medium">{coverText(one)}</span></div>}
        </div>
        <div className="text-right text-[12px] leading-snug shrink-0">{one ? <><div className="num font-semibold whitespace-nowrap">{one.id}</div><div className="text-[#62706b]">{short(one.date)}</div></> : <div className="text-[#62706b]">Issued {short(new Date().toISOString().slice(0, 10))}</div>}</div>
      </div>
      <table className="w-full text-[13px]">
        <thead><tr className="text-left text-[11.5px] text-[#62706b] border-b border-[#e3e8e6]">
          {one ? <th className="font-semibold py-1.5 w-8">#</th> : <th className="font-semibold py-1.5 w-[92px]">Date</th>}
          <th className="font-semibold py-1.5">Description</th><th className="font-semibold py-1.5 text-right">Amount</th></tr></thead>
        <tbody>{one
          ? one.items.map((it, i) => (
              <tr key={i} className="border-b border-[#eef1f0]"><td className="py-2 text-[#62706b] num align-top">{i + 1}</td><td className="py-2 pr-3">{it.label}{it.qty && it.rate && it.amount > 0 && !(it.qty === 1 && it.rate === it.amount) ? <div className="text-[11.5px] text-[#62706b] num">{it.qty} × {rupees(it.rate)}</div> : null}</td><td className="py-2 text-right num whitespace-nowrap align-top">{it.amount ? money(it.amount) : '—'}</td></tr>
            ))
          : list.map((b) => (
              <tr key={b.id} className="border-b border-[#eef1f0]">
                <td className="py-2 text-[#3c4a45] num align-top whitespace-nowrap">{short(b.date)}</td>
                <td className="py-2 pr-3">{b.items.map((x) => x.label).join(', ')}{coverText(b) && <div className="text-[11px] text-[#3c4a45]">{coverText(b)}</div>}<div className="text-[11px] text-[#62706b] num">{b.id} · {modeText(b)}</div></td>
                <td className="py-2 text-right num whitespace-nowrap align-top">{b.total ? rupees(b.total) : '—'}</td>
              </tr>
            ))}</tbody>
        <tfoot>
          <tr><td /><td className="pt-3 font-semibold">Total</td><td className="pt-3 text-right num text-[17px] font-bold whitespace-nowrap">{rupees(total)}</td></tr>
          {!one && paidAmt > 0 && due && <tr><td /><td className="pt-1 text-[#3c4a45]">Paid</td><td className="pt-1 text-right num whitespace-nowrap text-[#3c4a45]">{rupees(paidAmt)}</td></tr>}
          {!one && paidAmt > 0 && due && <tr><td /><td className="pt-1 font-semibold">Balance due</td><td className="pt-1 text-right num font-bold whitespace-nowrap">{rupees(dueAmt)}</td></tr>}
        </tfoot>
      </table>
      {total > 0 && <div className="text-[12px] text-[#3c4a45] -mt-2">{inWords(due ? dueAmt : total)}{due && paidAmt > 0 ? ' due' : ''}</div>}
      {one?.note && <div className="text-[12.5px] text-[#3c4a45]"><span className="text-[#62706b]">Note: </span>{one.note}</div>}
      <div className={`rounded-[10px] px-3.5 py-2.5 text-[13px] font-semibold ${due ? 'bg-[#fff4e5] text-[#9a4a00]' : 'bg-[#e8f6ef] text-[#0b6b45]'}`}>
        {due ? `Amount due: ${rupees(dueAmt)}` : one?.mode === 'Package' ? 'Covered by the prepaid package' : one ? `Paid${one.mode ? ` by ${one.mode}` : ''} · thank you` : 'Paid in full · thank you'}
      </div>
      {(sig || (due && payQr)) && (
        <footer className="flex items-end justify-between gap-4 pt-1">
          {due && payQr ? <div className="flex items-center gap-2.5">{payQr}<div className="text-[11px] text-[#62706b] leading-tight">Scan to pay<br />{rupees(dueAmt)}{clinic.upi ? <><br />{clinic.upi}</> : null}</div></div> : <span />}
          {sig && <div className="text-center min-w-[150px]"><img src={sig} alt="Signature" className="h-[46px] max-w-[190px] object-contain mx-auto" /><div className="border-t border-[#0e1815]/50 pt-1 text-[11.5px] font-semibold">{clinic.doctor}</div></div>}
        </footer>
      )}
      <div className="text-[10.5px] text-[#8a9893] text-center">This is a computer-generated {due ? 'bill' : 'receipt'}.</div>
    </article>
  )
}

export const dueOf = (bills: { status: string; total: number }[]) => bills.filter((b) => b.status === 'due').reduce((a, b) => a + b.total, 0)

// ---------- in the app ----------

/** Sends the bill (or several, as one) on WhatsApp: a short message and a link, with a pay button if anything is due. */
export async function sendBill(invs: Invoice | Invoice[]) {
  const list = Array.isArray(invs) ? invs : [invs]
  const s = useApp.getState()
  const p = list[0] && s.patients.find((x) => x.id === list[0].patientId)
  if (!p) return
  const first = p.name.split(' ')[0]
  const hi = s.lang === 'hi'
  if (s.mode !== 'app') { s.toast(`Bill sent to ${first} on WhatsApp`); return }
  const w = waPending()
  try {
    // A bill made a moment ago may still be on its way to the server: give it a few seconds
    let r: { token: string } | null = null
    for (let i = 0; i < 6 && !r; i++) {
      try { r = await api<{ token: string }>('bill-link', { method: 'POST', body: { invoiceIds: list.map((x) => x.id) } }) }
      catch (e) { if (i === 5 || !(e instanceof Error && /not found/i.test(e.message))) throw e; await new Promise((ok) => setTimeout(ok, 1500)) }
    }
    if (!r) throw new Error('Could not send. Try again.')
    const link = `${location.origin}/?bill=${r.token}`
    const total = list.reduce((a, b) => a + b.total, 0)
    const dueAmt = dueOf(list)
    const due = dueAmt > 0
    const many = list.length > 1
    const one = list[0]
    const what = many ? (hi ? `${list.length} विज़िट का` : `for ${list.length} visits`) : ''
    const text = hi
      ? `नमस्ते ${first}, ${s.clinic.name} ${due ? 'का बिल' : 'की रसीद'}${many ? ` (${list.length} विज़िट)` : ''}: ${rupees(total)}${due ? ` · ${rupees(dueAmt)} बाकी` : ' · भुगतान हो गया'}${due && s.clinic.upi ? '\nलिंक से UPI द्वारा भुगतान कर सकते हैं।' : ''}\n${link}`
      : `Namaste ${first}, your ${due ? 'bill' : 'receipt'} from ${s.clinic.name}${many ? ` ${what}` : ''}: ${rupees(total)}${due ? (dueAmt < total ? `, ${rupees(dueAmt)} still due` : ' due') : many ? ', paid in full' : one.mode === 'Package' ? ' (prepaid package)' : ` paid by ${one.mode}`}. ${due ? (s.clinic.upi ? 'You can pay by UPI from the link.' : 'Please pay at the clinic.') : 'Thank you!'}\n${link}`
    void what
    waSend(w, p.phone, text)
  } catch (e) {
    waCancel(w)
    s.toast(e instanceof Error ? e.message : 'Could not send. Check the internet and try again.', 'info')
  }
}

/** Prints the bill; "Save as PDF" then offers e.g. "Receipt - Kamla Devi - 26 Dec 2026". */
export function printBill(bills: { date: string; status: string; total: number; period?: { from: string; to: string }; dates?: string[] }[], patientName: string) {
  const dates = bills.flatMap((b) => (b.period ? [b.period.from, b.period.to] : b.dates?.length ? b.dates : [b.date])).sort()
  const when = !dates.length ? '' : dates[0] === dates[dates.length - 1] ? fileDate(dates[0]) : `${fileDate(dates[0]).replace(/ \d{4}$/, dates[0].slice(0, 4) === dates[dates.length - 1].slice(0, 4) ? '' : ' ' + dates[0].slice(0, 4))} to ${fileDate(dates[dates.length - 1])}`
  printSheet('.bill-sheet', [dueOf(bills) > 0 ? 'Bill' : 'Receipt', patientName, when].filter(Boolean).join(' - '))
}

function patientLine(p?: Patient): BillPatient { return p ? { name: p.name, age: p.age, sex: p.sex, dob: p.dob } : { name: 'Patient' } }

/** One bill, or several of one patient as one: see it, print it, send it, collect what is due. */
export function BillDialog({ inv, invs, onClose }: { inv?: Invoice | null; invs?: Invoice[] | null; onClose: () => void }) {
  const s = useApp()
  const sig = useClinicImage('signature')
  const qrImg = useClinicImage('payqr')
  const logo = useClinicImage('logo')
  const [collecting, setCollecting] = useState(false)
  const [mode, setMode] = useState<Invoice['mode']>('UPI')
  const picked = invs?.length ? invs : inv ? [inv] : []
  const live = picked.map((x) => s.invoices.find((y) => y.id === x.id) ?? x)
  const open = live.length > 0
  const p = open ? s.patients.find((x) => x.id === live[0].patientId) : undefined
  const dueList = live.filter((x) => x.status === 'due')
  const dueAmt = dueOf(live)
  const close = () => { setCollecting(false); onClose() }
  const title = !open ? '' : live.length > 1 ? `${dueAmt ? 'Bill' : 'Receipt'} for ${live.length} visits` : `${dueAmt ? 'Bill' : 'Receipt'} ${live[0].id}`
  const collect = () => {
    dueList.forEach((x) => s.collectDue(x.id, mode))
    setCollecting(false)
  }
  return (
    <Modal open={open} onClose={close} title={title} wide={live.length > 1}
      footer={open && (collecting
        ? <><Button onClick={() => setCollecting(false)}>Back</Button><Button variant="primary" onClick={collect}><IndianRupee size={16} />Mark {rupees(dueAmt)} paid</Button></>
        : <>
            <Button onClick={() => printBill(live, p?.name ?? 'Patient')}><Printer size={16} />Print</Button>
            {p?.phone && <Button onClick={() => void sendBill(live)}><Send size={16} />Send on WhatsApp</Button>}
            {dueAmt > 0 && <Button variant="primary" onClick={() => { setMode('UPI'); setCollecting(true) }}><IndianRupee size={16} />Collect</Button>}
          </>)}>
      {open && (collecting
        ? <div className="flex flex-col gap-4"><p className="text-[14px]">{p?.name} · {dueList.length > 1 ? `${dueList.length} unpaid visits` : dueList[0]?.items.map((x) => x.label).join(', ')} · {rupees(dueAmt)}</p>
            <Segmented size="md" value={mode} onChange={setMode} options={[{ value: 'UPI', label: 'UPI' }, { value: 'Cash', label: 'Cash' }, { value: 'Card', label: 'Card' }]} /></div>
        : <div className="bg-ink/[.04] rounded-[16px] p-3"><BillSheet clinic={s.clinic} patient={patientLine(p)} bills={live} sig={sig} logo={logo} payQr={qrImg || s.clinic.upi ? <PayQr amount={dueAmt} size={64} note={live.length > 1 ? `${live.length} visits` : live[0].id} /> : null} className="shadow-card" /></div>)}
    </Modal>
  )
}
