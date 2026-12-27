// Two pages opened without signing in:
// - SnapPage: the doctor's phone, from the QR on the laptop. Take a photo, it lands in the visit.
// - RxView: the patient's prescription, from the WhatsApp link. See it, save it, call the clinic.
import { AlertTriangle, Calendar, Camera, Check, Download, IndianRupee, Loader2, Phone, Printer } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { RxEditor } from '../components/PaperRx'
import { BillSheet, dueOf, printBill, type BillClinic, type BillData, type BillPatient } from '../components/Bill'
import { qrSvg, upiLink } from '../lib/plans'
import { Button } from '../components/ui'
import { applyMode, applyTheme } from '../lib/store'
import { CLINIC_TYPES, type ClinicTypeKey } from '../lib/data'

const themeFor = (t: unknown) => applyTheme((typeof t === 'string' && t in CLINIC_TYPES ? t : 'physio') as ClinicTypeKey)
import { withDr } from '../lib/util'
import { LinkLogo } from '../components/ClinicImages'

function Centre({ children }: { children: React.ReactNode }) {
  return <div className="min-h-full flex items-center justify-center p-8 text-center">{children}</div>
}

// ---------- the doctor's phone ----------

interface SnapInfo { clinic: string; doctor: string; first: string; sent: number; max: number; expiresAt: string }

export function SnapPage({ token }: { token: string }) {
  const [info, setInfo] = useState<SnapInfo | null>(null)
  const [err, setErr] = useState('')
  const [file, setFile] = useState<Blob | null>(null)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(0)
  const pick = useRef<HTMLInputElement>(null)

  useEffect(() => {
    applyTheme('physio'); applyMode('light')
    document.title = 'Send a prescription photo'
    fetch(`/api/s/${encodeURIComponent(token)}`).then(async (r) => {
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? 'This link could not be opened.')
      themeFor(j.type); setInfo(j); setSent(j.sent)
    }).catch((e) => setErr(e.message))
  }, [token])

  const send = async (jpeg: Blob) => {
    setBusy(true)
    try {
      const r = await fetch(`/api/s/${encodeURIComponent(token)}`, { method: 'PUT', headers: { 'X-Sahaj': '1', 'Content-Type': 'image/jpeg' }, body: jpeg })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? 'Could not send. Check the internet and try again.')
      setSent(j.sent); setFile(null); navigator.vibrate?.(40)
    } catch (e) { setErr(e instanceof Error ? e.message : 'Could not send.'); setFile(null) }
    setBusy(false)
  }

  if (err && !info) return <Centre><div><AlertTriangle className="mx-auto text-warn-ink" /><p className="mt-3 text-[16px] max-w-[320px]">{err}</p></div></Centre>
  if (!info) return <Centre><div className="text-ink-3 flex items-center gap-2"><Loader2 size={18} className="animate-spin" />Opening…</div></Centre>
  const full = sent >= info.max

  return (
    <div className="min-h-full bg-bg flex flex-col">
      <header className="grad text-white px-6 pt-8 pb-10">
        <div className="text-[13px] font-medium opacity-85">{info.clinic}</div>
        <h1 className="text-[26px] font-bold tracking-[-0.03em] leading-tight mt-1">Prescription for {info.first}</h1>
        <p className="text-[14px] opacity-90 mt-1.5">The photo goes straight into the visit open on your laptop.</p>
      </header>
      <main className="flex-1 px-5 -mt-5 pb-10 flex flex-col gap-4">
        <input ref={pick} type="file" accept="image/*" capture="environment" className="hidden" aria-label="Prescription photo"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setErr(''); setFile(f) } }} />
        <div className="bg-surface rounded-[24px] border border-line shadow-card p-5 flex flex-col items-center text-center gap-4">
          {sent > 0 ? (
            <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="w-16 h-16 rounded-full bg-good-bg text-good-ink flex items-center justify-center"><Check size={30} strokeWidth={2.5} /></motion.div>
          ) : (
            <div className="w-16 h-16 rounded-[20px] grad text-white flex items-center justify-center"><Camera size={28} /></div>
          )}
          <div>
            <div className="text-[18px] font-semibold">{sent === 0 ? 'Take a photo of the prescription' : sent === 1 ? 'Sent. Page 1 is on your laptop.' : `Sent. ${sent} pages are on your laptop.`}</div>
            <p className="text-[13.5px] text-ink-3 mt-1">{sent === 0 ? 'Lay the paper flat, in good light. Sahaj straightens and cleans it.' : full ? 'That is the most for one visit.' : 'Wrote on another page? Send that too.'}</p>
          </div>
          {err && <div className="w-full rounded-[14px] bg-bad-bg text-bad-ink text-[13.5px] font-medium px-4 py-3">{err}</div>}
          {!full && <Button variant="hero" size="lg" className="w-full" onClick={() => pick.current?.click()}><Camera size={18} />{sent === 0 ? 'Take photo' : 'Send another page'}</Button>}
          {sent > 0 && <p className="text-[12.5px] text-ink-3">You can close this page now.</p>}
        </div>
        <p className="text-[12px] text-ink-4 text-center">This link works for 10 minutes, for this visit only.</p>
      </main>
      <RxEditor file={file} onCancel={() => setFile(null)} onDone={(b) => void send(b)} busy={busy} doneLabel="Send to laptop" />
    </div>
  )
}

// ---------- the patient ----------

interface RxData { clinic: string; doctor: string; phone: string; address: string; first: string; date: string; next: string; lang: 'en' | 'hi'; files: string[] }

const T = {
  en: { hello: 'Namaste', yours: 'Your prescription', from: 'From', on: 'Written on', next: 'Next visit', save: 'Save to phone', call: 'Call the clinic', page: 'Page', show: 'Show this at the chemist.', gone: 'This prescription is no longer available. Please ask your clinic to send it again.' },
  hi: { hello: 'नमस्ते', yours: 'आपका पर्चा', from: 'की ओर से', on: 'तारीख़', next: 'अगली विज़िट', save: 'फ़ोन में सेव करें', call: 'क्लिनिक को फ़ोन करें', page: 'पेज', show: 'केमिस्ट को यही दिखाएँ।', gone: 'यह पर्चा अब उपलब्ध नहीं है। क्लिनिक से दोबारा भेजने को कहें।' },
}
const fmt = (iso: string, lang: 'en' | 'hi') => new Date(iso + 'T00:00:00').toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })

export function RxView({ token }: { token: string }) {
  const [rx, setRx] = useState<RxData | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    applyTheme('physio'); applyMode('light')
    document.title = 'Your prescription'
    fetch(`/api/rx/${encodeURIComponent(token)}`).then(async (r) => {
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? 'This link could not be opened.')
      themeFor(j.type); setRx(j); document.title = `${j.clinic} · prescription`
    }).catch((e) => setErr(e.message))
  }, [token])

  if (err) return <Centre><div><AlertTriangle className="mx-auto text-warn-ink" /><p className="mt-3 text-[16px] max-w-[320px]">{err}</p></div></Centre>
  if (!rx) return <Centre><div className="text-ink-3 flex items-center gap-2"><Loader2 size={18} className="animate-spin" />Opening your prescription…</div></Centre>
  const t = T[rx.lang]
  const tel = rx.phone.replace(/[^\d+]/g, '')
  const img = (id: string) => `/api/rx/${encodeURIComponent(token)}/files/${id}`

  return (
    <div className="min-h-full bg-bg">
      <header className="grad text-white px-6 pt-8 pb-14">
        <div className="max-w-[640px] mx-auto">
          <div className="flex items-center gap-2.5"><LinkLogo token={token} /><div className="text-[13px] font-medium opacity-85">{rx.clinic}</div></div>
          <h1 className="text-[28px] font-bold tracking-[-0.03em] leading-tight mt-1">{t.hello} {rx.first}</h1>
          <p className="text-[14.5px] opacity-90 mt-1">{t.yours} · {rx.lang === 'hi' ? `${withDr(rx.doctor)} ${t.from}` : `${t.from} ${withDr(rx.doctor)}`}</p>
        </div>
      </header>
      <main className="max-w-[640px] mx-auto px-4 -mt-8 pb-12 flex flex-col gap-4">
        <div className="bg-surface rounded-[24px] border border-line shadow-card p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between text-[13px] text-ink-3 px-1"><span>{t.on} {fmt(rx.date, rx.lang)}</span><span>{t.show}</span></div>
          {rx.files.map((id, i) => (
            <figure key={id} className="flex flex-col gap-2">
              <img src={img(id)} alt={`${t.yours}, ${t.page} ${i + 1}`} className="w-full rounded-[10px] border border-line bg-white" />
              <figcaption className="flex items-center justify-between px-1">
                <span className="text-[12.5px] text-ink-3">{rx.files.length > 1 ? `${t.page} ${i + 1} / ${rx.files.length}` : ''}</span>
                <a href={img(id)} download={`prescription-${rx.date}${rx.files.length > 1 ? `-${i + 1}` : ''}.jpg`} className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-accent-ink"><Download size={15} />{t.save}</a>
              </figcaption>
            </figure>
          ))}
        </div>
        {rx.next && (
          <div className="bg-surface rounded-[20px] border border-line p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-[14px] bg-accent/10 text-accent-ink flex items-center justify-center"><Calendar size={20} /></div>
            <div><div className="text-[12.5px] text-ink-3">{t.next}</div><div className="text-[16px] font-semibold">{fmt(rx.next, rx.lang)}</div></div>
          </div>
        )}
        {tel && <a href={`tel:${tel}`} className="h-14 rounded-[18px] grad text-white font-semibold text-[16px] flex items-center justify-center gap-2 shadow-card"><Phone size={18} />{t.call}</a>}
        <p className="text-[12px] text-ink-4 text-center">{rx.clinic}{rx.address ? ` · ${rx.address}` : ''}</p>
      </main>
    </div>
  )
}

// ---------- the patient's bill ----------

interface BillView { clinic: BillClinic & { type: string; signature: boolean; payqr: boolean }; patient: BillPatient; bill: BillData; bills?: BillData[] }

export function BillPage({ token }: { token: string }) {
  const [v, setV] = useState<BillView | null>(null)
  const [err, setErr] = useState('')
  const [qr, setQr] = useState('')
  useEffect(() => {
    applyMode('light')
    document.title = 'Your bill'
    fetch(`/api/bill/${encodeURIComponent(token)}`).then(async (r) => {
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? 'This link could not be opened.')
      themeFor(j.clinic.type); setV(j); document.title = `${j.clinic.name} · ${dueOf(j.bills ?? [j.bill]) > 0 ? 'bill' : 'receipt'}`
    }).catch((e) => setErr(e.message))
  }, [token])
  const bills = v ? v.bills ?? [v.bill] : []
  const dueAmt = dueOf(bills)
  const total = bills.reduce((a, b) => a + b.total, 0)
  const pay = v && dueAmt > 0 ? upiLink({ upi: v.clinic.upi ?? '', name: v.clinic.name }, `${v.clinic.name} ${bills.length > 1 ? `${bills.length} visits` : v.bill.id}`, dueAmt) : null
  useEffect(() => { if (pay && !v?.clinic.payqr) void qrSvg(pay).then(setQr) }, [pay, v?.clinic.payqr])

  if (err) return <Centre><div><AlertTriangle className="mx-auto text-warn-ink" /><p className="mt-3 text-[16px] max-w-[320px]">{err}</p></div></Centre>
  if (!v) return <Centre><div className="text-ink-3 flex items-center gap-2"><Loader2 size={18} className="animate-spin" />Opening your bill…</div></Centre>
  const due = dueAmt > 0
  const base = `/api/bill/${encodeURIComponent(token)}`
  const payQr = due ? (v.clinic.payqr ? <img src={`${base}/payqr`} alt="Payment QR code" className="w-16 h-16 object-contain bg-white" /> : qr ? <div role="img" aria-label="UPI QR code" className="w-16 h-16 [&>svg]:w-full [&>svg]:h-full" dangerouslySetInnerHTML={{ __html: qr }} /> : null) : null
  const tel = (v.clinic.phone ?? '').replace(/[^\d+]/g, '')
  return (
    <div className="min-h-full bg-bg">
      <header className="grad text-white px-6 pt-8 pb-14">
        <div className="max-w-[640px] mx-auto">
          <div className="flex items-center gap-2.5"><LinkLogo token={token} /><div className="text-[13px] font-medium opacity-85">{v.clinic.name}</div></div>
          <h1 className="text-[28px] font-bold tracking-[-0.03em] leading-tight mt-1">{due ? 'Your bill' : 'Your receipt'}</h1>
          <p className="text-[14.5px] opacity-90 mt-1">{due ? `₹${dueAmt.toLocaleString('en-IN')} to pay` : `₹${total.toLocaleString('en-IN')} · paid, thank you`}</p>
        </div>
      </header>
      <main className="max-w-[640px] mx-auto px-4 -mt-8 pb-12 flex flex-col gap-4">
        <BillSheet clinic={v.clinic} patient={v.patient} bills={bills} logo={`/api/public/logo/${encodeURIComponent(token)}`} sig={v.clinic.signature ? `${base}/signature` : null} payQr={payQr} className="shadow-card border border-line" />
        {pay && <a href={pay} className="h-14 rounded-[18px] grad text-white font-semibold text-[16px] flex items-center justify-center gap-2 shadow-card"><IndianRupee size={18} />Pay ₹{dueAmt.toLocaleString('en-IN')} by UPI</a>}
        <div className="flex flex-col sm:flex-row gap-3">
          <Button size="lg" className="sm:flex-1" onClick={() => printBill(bills, v.patient.name)}><Printer size={17} />Print or save as PDF</Button>
          {tel && <a href={`tel:${tel}`} className="sm:flex-1 h-[52px] rounded-[15px] border border-line-2 bg-surface font-semibold text-[15px] flex items-center justify-center gap-2"><Phone size={17} />Call the clinic</a>}
        </div>
      </main>
    </div>
  )
}
