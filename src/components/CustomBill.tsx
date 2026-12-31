// A bill made by hand: treatment given over a date range or on chosen dates, whether or not each visit
// was recorded in Sahaj. "12 sessions × ₹500", other lines, paid or not, then print or send it.
import clsx from 'clsx'
import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { CLINIC_TYPES, EXTRA_CHARGES, MODALITIES, rupees, TODAY, type Invoice } from '../lib/data'
import { useApp } from '../lib/store'
import { coverText } from './Bill'
import { Button, Chip, Field, Input, Modal, Segmented, Select } from './ui'

interface Line { label: string; qty: string; rate: string }
const days = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000) + 1
const isoOf = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`

/** A month to tap days on; several months can be visited, choices are kept. */
function DayPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [ym, setYm] = useState(() => ({ y: +TODAY.slice(0, 4), m: +TODAY.slice(5, 7) - 1 }))
  const first = new Date(ym.y, ym.m, 1)
  const lead = (first.getDay() + 6) % 7 // weeks start on Monday
  const n = new Date(ym.y, ym.m + 1, 0).getDate()
  const move = (k: number) => setYm(({ y, m }) => { const d = new Date(y, m + k, 1); return { y: d.getFullYear(), m: d.getMonth() } })
  const toggle = (d: string) => onChange(value.includes(d) ? value.filter((x) => x !== d) : [...value, d].sort())
  return (
    <div className="rounded-[16px] border border-line-2 p-3 select-none">
      <div className="flex items-center justify-between mb-2">
        <Button size="sm" variant="ghost" onClick={() => move(-1)} aria-label="Previous month"><ChevronLeft size={16} /></Button>
        <div className="text-[14px] font-semibold">{first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</div>
        <Button size="sm" variant="ghost" onClick={() => move(1)} aria-label="Next month"><ChevronRight size={16} /></Button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-ink-3 mb-1">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i}>{d}</span>)}</div>
      <div className="grid grid-cols-7 gap-1" role="group" aria-label="Treatment dates">
        {Array.from({ length: lead }, (_, i) => <span key={'b' + i} />)}
        {Array.from({ length: n }, (_, i) => {
          const d = isoOf(ym.y, ym.m, i + 1), on = value.includes(d), future = d > TODAY
          return (
            <button key={d} type="button" aria-pressed={on} aria-label={new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })} onClick={() => toggle(d)}
              className={clsx('h-9 rounded-[10px] text-[13.5px] num font-medium transition-colors', on ? 'grad text-white' : future ? 'text-ink-4 hover:bg-ink/[.05]' : 'hover:bg-ink/[.06]', d === TODAY && !on && 'ring-1 ring-accent/60')}>{i + 1}</button>
          )
        })}
      </div>
    </div>
  )
}

export function CustomBillDialog({ open, onClose, patientId, onMade }: { open: boolean; onClose: () => void; patientId?: string; onMade: (inv: Invoice) => void }) {
  const s = useApp()
  const physio = s.clinic.type === 'physio'
  const ct = CLINIC_TYPES[s.clinic.type]
  const [pid, setPid] = useState('')
  const [how, setHow] = useState<'range' | 'dates'>('range')
  const [from, setFrom] = useState(TODAY)
  const [to, setTo] = useState(TODAY)
  const [picked, setPicked] = useState<string[]>([])
  const [lines, setLines] = useState<Line[]>([])
  const [qtyTouched, setQtyTouched] = useState(false)
  const [pay, setPay] = useState<Invoice['mode'] | 'due'>('UPI')
  const [note, setNote] = useState('')

  const first = physio ? 'Physiotherapy session' : 'Consultation'
  useEffect(() => {
    if (!open) return
    const start = new Date(Date.parse(TODAY + 'T00:00:00Z') - 14 * 86400000).toISOString().slice(0, 10)
    setPid(patientId ?? ''); setHow('range'); setFrom(start); setTo(TODAY); setPicked([]); setQtyTouched(false); setPay('UPI'); setNote('')
    setLines([{ label: first, qty: '15', rate: String(s.fee) }])
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const rangeOk = /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to) && from <= to && days(from, to) <= 366
  const count = how === 'range' ? (rangeOk ? days(from, to) : 0) : picked.length
  // The first line's quantity follows the days chosen, until it is changed by hand
  useEffect(() => { if (!qtyTouched && count) setLines((l) => l.map((x, i) => (i === 0 ? { ...x, qty: String(count) } : x))) }, [count, qtyTouched])

  const suggestions = useMemo(() => [...new Set([first, 'Consultation', 'Home visit', 'Follow-up consultation', ...(physio ? [...MODALITIES, ...(s.clinic.favs?.treatments ?? [])] : []), 'Discount'])], [first, physio, s.clinic.favs])
  const amount = (l: Line) => Math.round((Number(l.qty) || 0) * (Number(l.rate) || 0) * (l.label.trim().toLowerCase() === 'discount' ? -1 : 1))
  const total = lines.reduce((a, l) => a + amount(l), 0)
  const set = (i: number, k: keyof Line, v: string) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, [k]: v } : x)))
  const ok = !!pid && count > 0 && lines.length > 0 && lines.every((l) => l.label.trim() && Number(l.qty) > 0 && Number(l.rate) >= 0) && total >= 0

  const make = () => {
    if (!ok) return
    const inv = s.addBill({
      patientId: pid,
      items: lines.map((l) => ({ label: l.label.trim(), qty: Number(l.qty), rate: Number(l.rate), amount: amount(l) })),
      total, mode: pay === 'due' ? 'Cash' : pay, status: pay === 'due' && total > 0 ? 'due' : 'paid',
      ...(how === 'range' ? { period: { from, to } } : { dates: picked }),
      ...(note.trim() ? { note: note.trim().slice(0, 300) } : {}),
    })
    onClose(); onMade(inv)
  }

  const patients = [...s.patients].sort((a, b) => a.name.localeCompare(b.name))
  return (
    <Modal open={open} onClose={onClose} wide title="New bill"
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={make} disabled={!ok}>Make bill · {rupees(Math.max(0, total))}</Button></>}>
      <form className="flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); make() }}>
        <p className="text-[13.5px] text-ink-3 -mt-1">For treatment given over several days, whether or not each {ct.visitWord} was recorded in Sahaj.</p>
        <Field label="Patient">
          <Select value={pid} onChange={(e) => setPid(e.target.value)} disabled={!!patientId}>
            <option value="">Choose a patient</option>
            {patients.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.phone}</option>)}
          </Select>
        </Field>
        <div>
          <div className="text-[13px] font-semibold mb-2">Treatment days</div>
          <Segmented size="md" value={how} onChange={setHow} options={[{ value: 'range', label: 'From and to' }, { value: 'dates', label: 'Choose dates' }]} />
          <div className="mt-3">
            {how === 'range' ? (
              <div className="grid grid-cols-2 gap-3">
                <Field label="From"><Input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} /></Field>
                <Field label="To"><Input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></Field>
              </div>
            ) : <DayPicker value={picked} onChange={setPicked} />}
            <p className="text-[12.5px] text-ink-3 mt-2" aria-live="polite">{count ? coverText(how === 'range' ? { period: { from, to } } : { dates: picked }) : how === 'range' ? 'Choose a start and end date.' : 'Tap the days the patient came.'}</p>
          </div>
        </div>
        <div>
          <div className="text-[13px] font-semibold mb-2">Charges</div>
          <datalist id="bill-items">{suggestions.map((x) => <option key={x} value={x} />)}</datalist>
          <div className="flex flex-col gap-2">
            {lines.map((l, i) => (
              <div key={i} className="grid grid-cols-[64px_10px_96px_1fr_32px] sm:grid-cols-[1fr_72px_100px_96px_32px] gap-x-2 gap-y-1.5 items-center rounded-[14px] border border-line p-2 sm:p-0 sm:border-0 sm:rounded-none">
                <div className="col-span-4 sm:col-span-1"><Input list="bill-items" value={l.label} onChange={(e) => set(i, 'label', e.target.value)} aria-label={`Line ${i + 1}: what for`} placeholder="e.g. Physiotherapy session" /></div>
                <button type="button" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} disabled={lines.length === 1} aria-label={`Remove line ${i + 1}`} className="sm:order-last w-8 h-8 rounded-full flex items-center justify-center text-ink-3 hover:bg-ink/[.06] disabled:opacity-30"><X size={15} /></button>
                <Input inputMode="numeric" value={l.qty} onChange={(e) => { set(i, 'qty', e.target.value.replace(/\D/g, '').slice(0, 4)); if (i === 0) setQtyTouched(true) }} aria-label={`Line ${i + 1}: how many`} />
                <span className="sm:hidden text-center text-ink-3 text-[13px]" aria-hidden>×</span>
                <Input inputMode="decimal" value={l.rate} onChange={(e) => set(i, 'rate', e.target.value.replace(/[^\d.]/g, '').slice(0, 8))} aria-label={`Line ${i + 1}: rate in rupees`} />
                <span className="text-right num font-semibold text-[14px]">{amount(l) < 0 ? `−${rupees(-amount(l))}` : rupees(amount(l))}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5 mt-2.5">
            <Button size="sm" variant="ghost" onClick={() => setLines((ls) => [...ls, { label: '', qty: String(count || 1), rate: '' }])}><Plus size={14} />Add a line</Button>
            {physio && MODALITIES.filter((m) => !lines.some((l) => l.label === m)).slice(0, 4).map((m) => (
              <Chip key={m} onClick={() => setLines((ls) => [...ls, { label: m, qty: String(count || 1), rate: String(s.clinic.prices?.[m] ?? EXTRA_CHARGES[m] ?? '') }])}>+ {m}</Chip>
            ))}
            <Chip onClick={() => setLines((ls) => [...ls, { label: 'Discount', qty: '1', rate: '' }])}>+ Discount</Chip>
          </div>
          <div className="flex justify-between items-baseline border-t border-line-2 pt-3 mt-3"><span className="text-[15px] font-semibold">Total</span><span className={clsx('num text-[20px] font-bold', total < 0 && 'text-bad-ink')}>{rupees(total)}</span></div>
          {total < 0 && <p className="text-[12.5px] text-bad-ink">The discount is more than the charges.</p>}
        </div>
        <div>
          <div className="text-[13px] font-semibold mb-2">Payment</div>
          <Segmented size="md" value={pay} onChange={setPay} options={[{ value: 'UPI', label: 'UPI' }, { value: 'Cash', label: 'Cash' }, { value: 'Card', label: 'Card' }, { value: 'due', label: 'Not paid yet' }]} />
        </div>
        <Field label="Note on the bill (optional)"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. For insurance claim; post knee replacement rehab" maxLength={300} /></Field>
      </form>
    </Modal>
  )
}
