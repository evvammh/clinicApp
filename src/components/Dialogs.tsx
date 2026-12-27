import clsx from 'clsx'
import { CalendarPlus, CornerDownLeft, Dumbbell, LayoutGrid, Search, Settings, UserPlus, Users } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { EXERCISES, REGIONS, TODAY, addDays, iso, today, type Patient, type Region } from '../lib/data'
import { CLINIC_TYPES } from '../lib/data'
import { useApp } from '../lib/store'
import { Avatar, Button, Chip, Field, Input, Modal, Segmented, Select } from './ui'
import { ageShort } from '../lib/paeds'

interface Item { id: string; group: string; label: string; sub?: string; icon: React.ReactNode; run: () => void }

export function CommandPalette() {
  const { paletteOpen, setPalette, patients, go, setBook, setNewPatient, draft, addExercise, toast, appointments, startSession } = useApp()
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => { if (paletteOpen) { setQ(''); setSel(0); inputRef.current?.focus(); setTimeout(() => inputRef.current?.focus(), 10) } }, [paletteOpen])

  const items = useMemo<Item[]>(() => {
    const s = q.trim().toLowerCase()
    const match = (t: string) => !s || t.toLowerCase().includes(s)
    const out: Item[] = []
    patients.filter((p) => match(p.name) || match(p.phone.replace(/\s/g, '')) || match(p.condition)).slice(0, s ? 6 : 4).forEach((p) => {
      out.push({ id: 'p' + p.id, group: 'Patients', label: p.name, sub: `${ageShort(p)} ${p.sex} · ${p.condition}`, icon: <Avatar name={p.name} size={28} />, run: () => go('patient', p.id) })
    })
    const actions: Item[] = [
      { id: 'a-new', group: 'Actions', label: 'Add new patient', icon: <UserPlus size={16} />, run: () => { setPalette(false); setNewPatient(true) } },
      { id: 'a-book', group: 'Actions', label: 'Book an appointment', icon: <CalendarPlus size={16} />, run: () => { setPalette(false); setBook({}) } },
      { id: 'a-today', group: 'Go to', label: "Today's queue", icon: <LayoutGrid size={16} />, run: () => go('today') },
      { id: 'a-pat', group: 'Go to', label: 'All patients', icon: <Users size={16} />, run: () => go('patients') },
      { id: 'a-set', group: 'Go to', label: 'Settings and packages', icon: <Settings size={16} />, run: () => go('settings') },
    ]
    appointments.filter((a) => a.date === TODAY && a.status === 'in-session').forEach((a) => {
      const p = patients.find((x) => x.id === a.patientId)
      if (p) actions.unshift({ id: 'a-live-' + a.id, group: 'Actions', label: `Continue session: ${p.name}`, sub: `${a.token ?? ''} · in session`, icon: <CornerDownLeft size={16} />, run: () => { setPalette(false); startSession(a.id) } })
    })
    const next = appointments.find((a) => a.date === TODAY && a.status === 'arrived')
    if (next) {
      const p = patients.find((x) => x.id === next.patientId)
      actions.unshift({ id: 'a-next', group: 'Actions', label: `Start session: ${p?.name}`, sub: `${next.token} · ${next.time}`, icon: <CornerDownLeft size={16} />, run: () => { setPalette(false); startSession(next.id) } })
    }
    out.push(...actions.filter((a) => match(a.label)))
    if (draft && s) {
      EXERCISES.filter((e) => match(e.name)).slice(0, 5).forEach((e) => out.push({ id: 'e' + e.id, group: 'Add exercise to this session', label: e.name, sub: e.region, icon: <Dumbbell size={16} />, run: () => { addExercise(e.id); setPalette(false); toast(`${e.name} added`) } }))
    }
    return out
  }, [q, patients, draft, appointments, go, setBook, setNewPatient, setPalette, addExercise, toast, startSession])

  useEffect(() => { setSel(0) }, [q])
  if (!paletteOpen) return null
  const groups = [...new Set(items.map((i) => i.group))]

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4">
      <div className="absolute inset-0 bg-[rgb(5_10_9/.45)] backdrop-blur-[3px]" onClick={() => setPalette(false)} />
      <div role="dialog" aria-modal="true" aria-label="Search" className="pop relative w-full max-w-[600px] bg-surface rounded-[26px] shadow-pop overflow-hidden border border-line">
        <div className="flex items-center gap-3 px-4 h-14 border-b border-line">
          <Search size={18} className="text-ink-3" />
          <input ref={inputRef} autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a name, phone number, exercise or action"
            className="flex-1 h-full text-[16px] outline-none bg-transparent"
            onKeyDown={(e) => {
              if (e.key === 'Escape') setPalette(false)
              if (e.key === 'ArrowDown') { e.preventDefault(); setSel((x) => Math.min(items.length - 1, x + 1)) }
              if (e.key === 'ArrowUp') { e.preventDefault(); setSel((x) => Math.max(0, x - 1)) }
              if (e.key === 'Enter') items[sel]?.run()
            }} />
          <kbd className="text-[11px] px-1.5 py-0.5 rounded-md border border-line-2 bg-surface-2 text-ink-3">Esc</kbd>
        </div>
        <div className="max-h-[60vh] overflow-y-auto scroll-thin p-2">
          {items.length === 0 && <div className="p-6 text-center text-[14px] text-ink-3">Nothing matches “{q}”.</div>}
          {groups.map((g) => (
            <div key={g} className="mb-1">
              <div className="px-3 pt-2 pb-1 text-[11.5px] font-semibold text-ink-3">{g}</div>
              {items.filter((i) => i.group === g).map((i) => {
                const idx = items.indexOf(i)
                return (
                  <button key={i.id} type="button" onMouseEnter={() => setSel(idx)} onClick={i.run}
                    className={clsx('w-full flex items-center gap-3 px-3 h-12 rounded-[10px] text-left', idx === sel ? 'bg-accent/[.1]' : '')}>
                    <span className="w-7 h-7 flex items-center justify-center text-ink-2">{i.icon}</span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[14px] font-medium truncate">{i.label}</span>
                      {i.sub && <span className="block text-[12px] text-ink-3 truncate">{i.sub}</span>}
                    </span>
                    {idx === sel && <CornerDownLeft size={14} className="text-ink-3" />}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

const TIMES = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '12:30', '16:00', '16:30', '17:00', '17:30', '18:00', '18:30', '19:00']

export function BookDialog() {
  const { bookOpen, setBook, patients, appointments, book } = useApp()
  const [pid, setPid] = useState('')
  const [date, setDate] = useState(TODAY)
  const [time, setTime] = useState('')
  const [kind, setKind] = useState<'Session' | 'Assessment' | 'Review'>('Session')
  useEffect(() => {
    if (bookOpen) { setPid(bookOpen.patientId ?? ''); setDate(bookOpen.date ?? TODAY); setTime(bookOpen.time ?? ''); setKind('Session') }
  }, [bookOpen])
  const taken = new Set(appointments.filter((a) => a.date === date && a.status !== 'no-show').map((a) => a.time))
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i))
  const ok = pid && time
  return (
    <Modal open={!!bookOpen} onClose={() => setBook(null)} title="Book appointment"
      footer={<><Button onClick={() => setBook(null)}>Cancel</Button><Button variant="primary" disabled={!ok} onClick={() => book({ patientId: pid, date, time, mins: kind === 'Assessment' ? 60 : 45, kind, room: 'Bay 1' })}>Book and send WhatsApp</Button></>}>
      <div className="flex flex-col gap-4">
        <Field label="Patient">
          <Select value={pid} onChange={(e) => setPid(e.target.value)}>
            <option value="">Choose a patient</option>
            {patients.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.phone}</option>)}
          </Select>
        </Field>
        <div className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-semibold text-ink-2">Type</span>
          <Segmented value={kind} onChange={setKind} options={[{ value: 'Session', label: 'Session' }, { value: 'Assessment', label: 'Assessment' }, { value: 'Review', label: 'Review' }]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-semibold text-ink-2">Day</span>
          <div className="flex gap-1.5 overflow-x-auto [&>*]:shrink-0 scroll-thin pb-1">
            {days.map((d) => {
              const v = iso(d); const on = v === date
              return (
                <button key={v} type="button" aria-pressed={on} onClick={() => { setDate(v); setTime('') }}
                  className={clsx('flex-none w-14 h-16 rounded-[16px] border flex flex-col items-center justify-center', on ? 'grad border-transparent text-white shadow-glow' : 'bg-surface border-line-2 hover:border-ink-4')}>
                  <span className="text-[11px] font-medium opacity-80">{d.toLocaleDateString('en-IN', { weekday: 'short' })}</span>
                  <span className="num text-[18px] font-semibold">{d.getDate()}</span>
                </button>
              )
            })}
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-semibold text-ink-2">Time</span>
          <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5">
            {TIMES.map((t) => {
              const busy = taken.has(t); const on = t === time
              return (
                <button key={t} type="button" disabled={busy} aria-pressed={on} onClick={() => setTime(t)}
                  className={clsx('h-10 rounded-[10px] border text-[13px] num font-medium', busy ? 'bg-ink/[.04] border-transparent text-ink-4 line-through' : on ? 'grad border-transparent text-white shadow-glow' : 'bg-surface border-line-2 hover:border-ink-4')}>
                  {t}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </Modal>
  )
}

export function NewPatientDialog() {
  const { newPatientOpen, setNewPatient, addPatient, go } = useApp()
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [age, setAge] = useState('')
  const [sex, setSex] = useState<'M' | 'F'>('F')
  const [region, setRegion] = useState<Region>('Knee')
  const [condition, setCondition] = useState('')
  const [consent, setConsent] = useState(false)
  const [ref, setRef] = useState('')
  const referrers = useApp((s) => s.clinic.referrers ?? [])
  const ctype = useApp((s) => s.clinic.type)
  const physio = ctype === 'physio'
  // Children: the date of birth, not an age in years (a 9-month-old is not "0"); growth charts and vaccines need it
  const child = ctype === 'paeds'
  const [dob, setDob] = useState('')
  const todayIso = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  const dobOk = /^\d{4}-\d{2}-\d{2}$/.test(dob) && dob <= todayIso && dob >= '1990-01-01'
  const yearsFrom = (d: string) => { const b = new Date(d + 'T00:00:00'), n = new Date(); return Math.max(0, n.getFullYear() - b.getFullYear() - (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate()) ? 1 : 0)) }
  useEffect(() => { if (newPatientOpen) { setName(''); setPhone(''); setAge(''); setDob(''); setCondition(''); setConsent(false); setRef('') } }, [newPatientOpen])
  const ok = name.trim().length > 1 && phone.replace(/\D/g, '').length >= 10 && consent && (!child || dobOk)
  return (
    <Modal open={newPatientOpen} onClose={() => setNewPatient(false)} title="New patient"
      footer={<><Button onClick={() => setNewPatient(false)}>Cancel</Button><Button variant="primary" disabled={!ok} onClick={() => { const id = addPatient({ name: name.trim(), phone, age: child ? yearsFrom(dob) : Number(age) || 30, ...(child ? { dob } : {}), sex, region, condition: condition.trim() || (physio ? `${region} pain` : 'Consultation'), consentAt: new Date().toISOString(), referredBy: ref.trim() || undefined }); go('patient', id) }}>Add patient</Button></>}>
      <form className="flex flex-col gap-4" onSubmit={(e) => e.preventDefault()}>
        <Field label={child ? "Parent's mobile number" : 'Mobile number'} hint={child ? 'Reminders, vaccine dates and prescriptions go to this number on WhatsApp.' : "We'll look up their ABHA from this number when ABDM is connected."}>
          <Input inputMode="tel" placeholder="+91 98765 43210" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        <Field label={child ? "Child's full name" : 'Full name'}><Input value={name} onChange={(e) => setName(e.target.value)} placeholder={child ? 'e.g. Ishaan Verma' : 'As on Aadhaar'} /></Field>
        <div className="grid grid-cols-2 gap-3">
          {child
            ? <Field label="Date of birth"><Input type="date" max={todayIso} min="1990-01-01" value={dob} onChange={(e) => setDob(e.target.value)} /></Field>
            : <Field label="Age"><Input inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, ''))} /></Field>}
          <div className="flex flex-col gap-1.5"><span className="text-[12.5px] font-semibold text-ink-2">Sex</span>
            <Segmented size="md" value={sex} onChange={setSex} options={[{ value: 'F', label: 'Female' }, { value: 'M', label: 'Male' }]} /></div>
        </div>
        {physio && <Field label="Main problem area">
          <Select value={region} onChange={(e) => setRegion(e.target.value as Region)}>{Object.keys(REGIONS).map((r) => <option key={r}>{r}</option>)}</Select>
        </Field>}
        <Field label={physio ? 'Condition (optional)' : 'Reason for visit (optional)'}><Input value={condition} onChange={(e) => setCondition(e.target.value)} placeholder={physio ? 'e.g. Knee pain after a fall' : `e.g. ${CLINIC_TYPES[ctype].reasons[0]}`} /></Field>
        <div className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-semibold text-ink-2">Referred by (optional)</span>
          {referrers.length > 0 && <div className="flex flex-wrap gap-1.5">{referrers.map((r) => <Chip key={r} on={ref === r} onClick={() => setRef(ref === r ? '' : r)}>{r}</Chip>)}</div>}
          <Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Doctor or hospital" />
        </div>
        <label className="flex items-start gap-3 p-3.5 rounded-[14px] bg-ink/[.04] cursor-pointer">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 w-5 h-5 accent-[rgb(var(--accent))] flex-none" />
          <span className="text-[13px] text-ink-2 leading-snug">{child ? "The parent or guardian agrees that the clinic may keep the child's health records to treat them, and knows they can ask for a copy or for deletion." : 'The patient agrees that the clinic may keep their health records to treat them, and knows they can ask for a copy or for deletion.'}</span>
        </label>
      </form>
    </Modal>
  )
}

/** Fix or update a patient's details: a wrong mobile number means reminders and WhatsApp go to someone else. */
export function EditPatientDialog({ p, open, onClose }: { p: Patient; open: boolean; onClose: () => void }) {
  const s = useApp()
  const child = s.clinic.type === 'paeds'
  const physio = s.clinic.type === 'physio'
  const [f, setF] = useState({ name: '', phone: '', age: '', dob: '', sex: 'F' as 'M' | 'F', condition: '', referredBy: '', precaution: '', goal: '' })
  useEffect(() => {
    if (open) setF({ name: p.name, phone: p.phone, age: String(p.age ?? ''), dob: p.dob ?? '', sex: p.sex, condition: p.condition ?? '', referredBy: p.referredBy ?? '', precaution: p.precaution ?? '', goal: p.goal ?? '' })
  }, [open, p])
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }))
  const todayIso = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  const digits = f.phone.replace(/\D/g, '')
  const phoneOk = digits.length >= 10 && digits.length <= 13
  const dobOk = !f.dob || (/^\d{4}-\d{2}-\d{2}$/.test(f.dob) && f.dob <= todayIso && f.dob >= '1900-01-01')
  const ageN = Number(f.age)
  const ageOk = child ? dobOk && (!!f.dob || f.age !== '') : f.age !== '' && ageN >= 0 && ageN <= 120
  const ok = f.name.trim().length > 1 && phoneOk && ageOk && dobOk
  const years = (d: string) => { const b = new Date(d + 'T00:00:00'), n = new Date(); return Math.max(0, n.getFullYear() - b.getFullYear() - (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate()) ? 1 : 0)) }
  const save = () => {
    if (!ok) return
    const patch: Partial<Patient> = {
      name: f.name.trim().replace(/\s+/g, ' '), phone: f.phone.trim(), sex: f.sex,
      age: f.dob ? years(f.dob) : ageN, dob: f.dob || undefined,
      condition: f.condition.trim(), referredBy: f.referredBy.trim() || undefined, precaution: f.precaution.trim() || undefined,
      ...(physio ? { goal: f.goal.trim() } : {}),
    }
    const phoneChanged = patch.phone!.replace(/\D/g, '') !== p.phone.replace(/\D/g, '')
    s.patchPatient(p.id, patch)
    s.toast(phoneChanged ? `Saved. Reminders and WhatsApp now go to ${patch.phone}` : 'Details saved')
    onClose()
  }
  return (
    <Modal open={open} onClose={onClose} title="Edit details"
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save} disabled={!ok}>Save changes</Button></>}>
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); save() }}>
        <Field label={child ? "Child's full name" : 'Full name'}><Input value={f.name} onChange={(e) => set('name')(e.target.value)} /></Field>
        <Field label={child ? "Parent's mobile number" : 'Mobile number'} hint={phoneOk ? 'Reminders, bills and prescriptions go to this number on WhatsApp.' : 'Enter a 10-digit mobile number.'}>
          <Input inputMode="tel" value={f.phone} onChange={(e) => set('phone')(e.target.value.replace(/[^\d+\s-]/g, ''))} aria-invalid={!phoneOk} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          {child || p.dob
            ? <Field label="Date of birth"><Input type="date" max={todayIso} value={f.dob} onChange={(e) => set('dob')(e.target.value)} /></Field>
            : <Field label="Age"><Input inputMode="numeric" value={f.age} onChange={(e) => set('age')(e.target.value.replace(/\D/g, '').slice(0, 3))} /></Field>}
          <Field label="Sex"><Segmented value={f.sex} onChange={(v) => setF((x) => ({ ...x, sex: v }))} options={[{ value: 'F', label: 'Female' }, { value: 'M', label: 'Male' }]} /></Field>
        </div>
        <Field label={physio ? 'Condition' : 'Reason for visit'}><Input value={f.condition} onChange={(e) => set('condition')(e.target.value)} /></Field>
        {physio && <Field label="Goal"><Input value={f.goal} onChange={(e) => set('goal')(e.target.value)} placeholder="e.g. Climb stairs without pain" /></Field>}
        <Field label="Referred by"><Input value={f.referredBy} onChange={(e) => set('referredBy')(e.target.value)} placeholder="Doctor or hospital" /></Field>
        <Field label="Important note" hint="Shown at the top of every visit, e.g. allergies or a precaution."><Input value={f.precaution} onChange={(e) => set('precaution')(e.target.value)} placeholder="e.g. Allergic to penicillin" /></Field>
      </form>
    </Modal>
  )
}
