// Family doctor: long-term conditions with tests due, vitals with flags, trends across visits,
// "same as last time", the medicine timetable and the patient's My Health link.
import clsx from 'clsx'
import { HeartPulse, Plus, RotateCcw, Send } from 'lucide-react'
import { useState } from 'react'
import { api } from '../lib/api'
import { CONDITIONS, SLOTS, agoText, bmiOf, doseText, lastHeight, noteText, testsDue, timetable, timetableText, vitalFlags, type Flag, type Vitals } from '../lib/chronic'
import type { Med, Patient } from '../lib/data'
import { todayIst } from '../lib/plans'
import { useApp, useRole } from '../lib/store'
import { whatsappUrl } from '../lib/util'
import { TrendChart } from './Gynae'
import { Badge, Button, Card, CardTitle, Chip, DecimalInput, Modal, Segmented } from './ui'

const FlagBadge = ({ f }: { f?: Flag }) => (f ? <span className="self-start"><Badge tone={f.tone}>{f.text}</Badge></span> : null)
const isDiabetic = (p: Patient) => !!p.conditions?.includes('Diabetes')

/** Conditions the patient lives with, and the tests that are due because of them. */
export function ConditionsCard({ p, editable = true }: { p: Patient; editable?: boolean }) {
  const s = useApp()
  const today = todayIst()
  const due = testsDue(p.conditions, p.sessions, today)
  const d = s.draft
  const inVisit = editable && d && d.patientId === p.id
  const toggle = (c: string) => s.patchPatient(p.id, { conditions: p.conditions?.includes(c) ? p.conditions.filter((x) => x !== c) : [...(p.conditions ?? []), c] })
  const addTest = (t: string) => d && !d.investigations.includes(t) && s.updateDraft({ investigations: [...d.investigations, t] })
  return (
    <Card>
      <CardTitle sub={p.conditions?.length ? 'Tests due are worked out from these' : 'Mark what the patient lives with'}>Long-term conditions</CardTitle>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Long-term conditions">
        {(editable ? CONDITIONS : (p.conditions ?? [])).map((c) => (
          editable ? <Chip key={c} on={!!p.conditions?.includes(c)} onClick={() => toggle(c)}>{c}</Chip> : <Badge key={c} tone="accent">{c}</Badge>
        ))}
        {!editable && !p.conditions?.length && <span className="text-[13px] text-ink-3">None marked</span>}
      </div>
      {due.length > 0 && (
        <div className="mt-4 rounded-[16px] bg-warn-bg/60 p-3.5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="text-[13.5px] font-semibold text-warn-ink">Tests due · {due.length}</div>
            {inVisit && due.some((t) => !d!.investigations.includes(t.test)) && <Button size="sm" onClick={() => s.updateDraft({ investigations: [...d!.investigations, ...due.map((t) => t.test).filter((t) => !d!.investigations.includes(t))] })}><Plus size={14} />Add all</Button>}
          </div>
          <ul className="flex flex-col gap-1.5" aria-label="Tests due">
            {due.map((t) => {
              const added = inVisit && d!.investigations.includes(t.test)
              return (
                <li key={t.test} className="flex items-center justify-between gap-3 text-[13px]">
                  <span><b className="font-semibold">{t.test}</b> <span className="text-ink-3">· every {t.months === 12 ? 'year' : `${t.months} months`} for {t.why.join(', ')} · {t.last ? `last ${agoText(t.last, today)}` : 'not done yet'}</span></span>
                  {inVisit && (added ? <Badge tone="good">Added</Badge> : <button type="button" onClick={() => addTest(t.test)} className="text-[12.5px] font-semibold text-accent-ink hover:underline shrink-0">Add</button>)}
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </Card>
  )
}

/** Readings for this visit, each flagged as it is typed. */
export function VitalsCard({ p }: { p: Patient }) {
  const s = useApp()
  const d = s.draft!
  const v: Vitals = d.vit ?? {}
  const height = v.height ?? lastHeight(p.sessions)
  const flags = vitalFlags({ ...v, height }, isDiabetic(p))
  const set = (patch: Partial<Vitals>) => s.updateDraft({ vit: { ...v, ...patch } })
  const bmi = bmiOf(v.weight, height)
  const box = 'flex flex-col gap-1.5'
  const lbl = 'text-[12px] font-semibold text-ink-3'
  const num = (label: string, k: keyof Vitals, max: number, ph: string, w = 'w-[74px]') => (
    <DecimalInput aria-label={label} value={v[k]} max={max} onValue={(x) => set({ [k]: x })} className={`!h-10 ${w} text-center`} placeholder={ph} />
  )
  return (
    <Card>
      <CardTitle sub="Flags appear as you type">Vitals</CardTitle>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-4 gap-y-4">
        <label className={box}><span className={lbl}>BP (mmHg)</span>
          <span className="flex items-center gap-1">{num('BP systolic', 'bpSys', 260, '120', 'w-[60px]')}<span className="text-ink-4">/</span>{num('BP diastolic', 'bpDia', 160, '80', 'w-[60px]')}</span><FlagBadge f={flags.bp} /></label>
        <label className={box}><span className={lbl}>Pulse (/min)</span>{num('Pulse', 'pulse', 250, '76')}<FlagBadge f={flags.pulse} /></label>
        <label className={box}><span className={lbl}>Temperature (°F)</span>{num('Temperature', 'temp', 110, '98.6')}<FlagBadge f={flags.temp} /></label>
        <label className={box}><span className={lbl}>SpO₂ (%)</span>{num('SpO2', 'spo2', 100, '98')}<FlagBadge f={flags.spo2} /></label>
        <label className={box}><span className={lbl}>Sugar, fasting (mg/dL)</span>{num('Fasting sugar', 'fbs', 700, '95')}<FlagBadge f={flags.fbs} /></label>
        <label className={box}><span className={lbl}>Sugar, after food (mg/dL)</span>{num('After-food sugar', 'ppbs', 800, '130')}<FlagBadge f={flags.ppbs} /></label>
        <label className={box}><span className={lbl}>Sugar, random (mg/dL)</span>{num('Random sugar', 'rbs', 800, '120')}<FlagBadge f={flags.rbs} /></label>
        <label className={box}><span className={lbl}>HbA1c (%)</span>{num('HbA1c', 'hba1c', 20, '6.2')}<FlagBadge f={flags.hba1c} /></label>
        <label className={box}><span className={lbl}>Weight (kg)</span>{num('Weight', 'weight', 300, '68')}</label>
        <label className={box}><span className={lbl}>Height (cm){!v.height && height ? ' · last' : ''}</span>
          <DecimalInput aria-label="Height" value={v.height ?? height} max={230} onValue={(x) => set({ height: x })} className="!h-10 w-[74px] text-center" placeholder="165" /></label>
        <div className={box}><span className={lbl}>BMI</span><span className="h-10 flex items-center text-[17px] font-bold num">{bmi ? bmi.v : '—'}</span>{bmi && (bmi.tone ? <FlagBadge f={flags.bmi} /> : <span className="self-start"><Badge tone="good">Healthy</Badge></span>)}</div>
      </div>
    </Card>
  )
}

/** BP, sugar, HbA1c and weight over visits. `current` adds today's unsaved readings. */
export function ChronicTrends({ p, current }: { p: Patient; current?: Vitals }) {
  const today = todayIst()
  const pts = [...p.sessions.filter((x) => x.vit).map((x) => ({ date: x.date, ...x.vit! })), ...(current && Object.values(current).some((x) => x !== undefined) ? [{ date: today, ...current }] : [])]
  const has = (k: keyof Vitals) => pts.filter((x) => x[k] !== undefined)
  const bp = has('bpSys'), fbs = pts.filter((x) => x.fbs !== undefined || x.ppbs !== undefined), a1c = has('hba1c'), wt = has('weight')
  if (bp.length + fbs.length + a1c.length + wt.length === 0) return null
  const diabetic = isDiabetic(p)
  return (
    <Card>
      <CardTitle sub={`${pts.length} visit${pts.length > 1 ? 's' : ''} with readings${current ? ', including today' : ''}`}>Readings over time</CardTitle>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(230px,1fr))] gap-3">
        {bp.length > 0 && <TrendChart title="Blood pressure" unit="mmHg" dates={bp.map((x) => x.date)} domain={[60, 150]} limits={[{ y: 140, label: '140' }, { y: 90, label: '90' }]}
          series={[{ key: 's', label: 'Sys', values: bp.map((x) => x.bpSys), over: 140 }, { key: 'd', label: 'Dia', values: bp.map((x) => x.bpDia), strong: false, over: 90 }]} />}
        {fbs.length > 0 && <TrendChart title="Blood sugar" unit="mg/dL" dates={fbs.map((x) => x.date)} domain={[70, 200]} limits={[{ y: 126, label: '126' }]}
          series={[{ key: 'f', label: 'Fasting', values: fbs.map((x) => x.fbs), over: 126 }, { key: 'p', label: 'PP', values: fbs.map((x) => x.ppbs), strong: false, over: 200 }]} />}
        {a1c.length > 0 && <TrendChart title="HbA1c" unit="%" dates={a1c.map((x) => x.date)} domain={[5, 9]} limits={[{ y: diabetic ? 7 : 6.5, label: diabetic ? '7' : '6.5' }]}
          series={[{ key: 'a', label: 'HbA1c', values: a1c.map((x) => x.hba1c) }]} />}
        {wt.length > 0 && <TrendChart title="Weight" unit="kg" dates={wt.map((x) => x.date)} domain={[Math.min(...wt.map((x) => x.weight!)) - 2, Math.max(...wt.map((x) => x.weight!)) + 2]}
          series={[{ key: 'w', label: 'Weight', values: wt.map((x) => x.weight) }]}
          foot={wt.length > 1 ? `${wt[wt.length - 1].weight! - wt[0].weight! >= 0 ? '+' : ''}${(wt[wt.length - 1].weight! - wt[0].weight!).toFixed(1)} kg since ${new Date(wt[0].date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : undefined} />}
      </div>
    </Card>
  )
}

/** "Same as last time": the last prescription's medicines, one tap. */
export function RepeatRx({ p }: { p: Patient }) {
  const s = useApp()
  const d = s.draft!
  const last = [...p.sessions].reverse().find((x) => x.meds?.length)
  if (!last?.meds?.length) return null
  const same = last.meds.length === d.meds.length && last.meds.every((m) => d.meds.some((x) => x.name === m.name))
  if (same) return null
  return (
    <Button size="sm" onClick={() => { s.updateDraft({ meds: [...d.meds, ...last.meds!.filter((m) => !d.meds.some((x) => x.name === m.name)).map((m) => ({ ...m }))] }); s.toast(`${last.meds!.length} medicines from ${new Date(last.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`) }}>
      <RotateCcw size={14} />Same as last time
    </Button>
  )
}

/** Morning / afternoon / evening / night: what to take when. `ticks` lets the patient mark doses taken. */
export function Timetable({ meds, lang, print, ticks }: { meds: Med[]; lang: 'en' | 'hi'; print?: boolean; ticks?: { done: (k: string) => boolean; toggle: (k: string) => void } }) {
  const { rows, slots } = timetable(meds)
  if (!rows.length) return null
  const slotInfo = SLOTS.filter((x) => slots.includes(x.k))
  const timed = rows.filter((r) => !r.other)
  const others = rows.filter((r) => r.other)
  return (
    <div className={clsx(print ? 'text-[12px]' : 'text-[13px]')}>
      {timed.length > 0 && (
        <table className="w-full border-collapse" aria-label={lang === 'hi' ? 'दवा का समय' : 'Medicine timetable'}>
          <thead><tr>
            <th className="text-left font-semibold py-1.5 pr-2">{lang === 'hi' ? 'दवा' : 'Medicine'}</th>
            {slotInfo.map((x) => <th key={x.k} className="font-semibold py-1.5 px-1 text-center w-[64px]"><span className="block text-[15px] leading-none" aria-hidden="true">{x.icon}</span><span className="text-[11px]">{lang === 'hi' ? x.hi : x.en}</span></th>)}
          </tr></thead>
          <tbody>
            {timed.map((r) => (
              <tr key={r.med.name} className="border-t border-[#e3e8e6]">
                <td className="py-1.5 pr-2"><div className="font-semibold leading-tight">{r.med.name}</div><div className="text-[11px] text-[#62706b]">{[noteText(r.med.note, lang), `${r.med.days} ${lang === 'hi' ? 'दिन' : 'days'}`].filter(Boolean).join(' · ')}</div></td>
                {slotInfo.map((x) => {
                  const n = r.doses[x.k]
                  const key = `${r.med.name}|${x.k}`
                  const done = ticks?.done(key)
                  return (
                    <td key={x.k} className="text-center py-1.5 px-1">
                      {n ? (ticks
                        ? <button type="button" onClick={() => ticks.toggle(key)} aria-pressed={done} aria-label={`${r.med.name}, ${x.en}${done ? ', taken' : ''}`}
                            className={clsx('w-10 h-10 rounded-full font-bold text-[14px] transition-colors', done ? 'grad text-white' : 'bg-[rgb(var(--accent)/.12)] text-[rgb(var(--accent-ink))] ring-1 ring-[rgb(var(--accent)/.3)]')}>{done ? '✓' : doseText(n)}</button>
                        : <span className="inline-flex w-7 h-7 rounded-full bg-[rgb(var(--accent)/.14)] text-[rgb(var(--accent-ink))] font-bold items-center justify-center">{doseText(n)}</span>)
                        : <span className="text-[#c3ccc9]">–</span>}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {others.map((r) => <div key={r.med.name} className="mt-1"><b className="font-semibold">{r.med.name}</b> · {r.other === 'sos' ? (lang === 'hi' ? 'ज़रूरत पड़ने पर' : 'when needed') : r.other === 'weekly' ? (lang === 'hi' ? 'हफ़्ते में एक बार' : 'once a week') : r.med.pattern}{r.med.note ? ` · ${noteText(r.med.note, lang)}` : ''}</div>)}
    </div>
  )
}

export { timetableText }

/** The patient's own page: medicines by time of day, readings, tests due, next visit. */
export function HealthShare({ p, meds, vit }: { p: Patient; meds: Med[]; vit?: Vitals }) {
  const s = useApp()
  const { clinical } = useRole()
  const [open, setOpen] = useState(false)
  const [lang, setLang] = useState<'en' | 'hi'>(s.lang)
  if (!clinical) return null
  const first = p.name.split(' ')[0]
  const today = todayIst()
  const send = async () => {
    const w = window.open('', '_blank')
    let link: string | undefined
    const readings = [...p.sessions.filter((x) => x.vit).map((x) => ({ date: x.date, ...x.vit! })), ...(vit && Object.values(vit).some((x) => x !== undefined) ? [{ date: today, ...vit }] : [])].slice(-12)
      .map((r) => ({ date: r.date, bpSys: r.bpSys, bpDia: r.bpDia, fbs: r.fbs, ppbs: r.ppbs, hba1c: r.hba1c, weight: r.weight }))
    const next = s.appointments.filter((a) => a.patientId === p.id && a.date > today && a.status === 'booked').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0]
    if (s.mode === 'app') {
      try {
        const r = await api<{ token: string }>('share', { method: 'POST', body: { patientId: p.id, plan: {
          kind: 'health', first, clinic: s.clinic.name, phone: s.clinic.phone, doctor: s.clinic.doctor, lang, start: today,
          meds: meds.map((m) => ({ name: m.name, pattern: m.pattern, days: m.days, note: m.note })), conditions: p.conditions ?? [], readings,
          due: testsDue(p.conditions, p.sessions, today).map((t) => t.test), next: next ? { date: next.date, time: next.time } : null,
        } } })
        link = `${location.origin}/?plan=${r.token}`
      } catch { s.toast('Could not save the link; sending the timetable as text.', 'info') }
    }
    const hi = lang === 'hi'
    const text = [hi ? `नमस्ते ${first}, ${s.clinic.name} की ओर से आपकी दवाइयाँ:` : `Hello ${first}, your medicines from ${s.clinic.name}:`, '', ...timetableText(meds, lang),
      ...(link ? ['', hi ? `आपका पेज (दवा, रीडिंग, अगली जाँच): ${link}` : `Your page with medicines, readings and next visit: ${link}`] : [])].join('\n')
    const url = whatsappUrl(p.phone, text)
    if (w) w.location.href = url
    else window.open(url, '_blank', 'noopener')
    setOpen(false)
  }
  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={!meds.length} className="w-full"><HeartPulse size={16} />Send My Health link</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Send My Health link" footer={<><Button onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" onClick={() => void send()}><Send size={15} />Send on WhatsApp</Button></>}>
        <div className="flex flex-col gap-4 text-[14px]">
          <p className="text-ink-2">{first} gets their medicine timetable on WhatsApp, and a page with it, their BP and sugar readings, tests due and next visit. They can tick each dose as they take it.</p>
          <div className="rounded-[16px] border border-line p-3"><Timetable meds={meds} lang={lang} /></div>
          <div className="flex items-center justify-between gap-3"><span className="font-semibold text-[13px]">Language</span><Segmented value={lang} onChange={setLang} options={[{ value: 'en', label: 'English' }, { value: 'hi', label: 'हिंदी' }]} /></div>
        </div>
      </Modal>
    </>
  )
}

/** One line of today's readings for the printout and WhatsApp. */
export function vitalsLine(v?: Vitals, height?: number, child = false) {
  if (!v) return ''
  const b = child ? null : bmiOf(v.weight, v.height ?? height)
  return [v.bpSys && v.bpDia ? `BP ${v.bpSys}/${v.bpDia}` : '', v.pulse ? `Pulse ${v.pulse}` : '', v.temp ? `Temp ${v.temp}°F` : '', v.spo2 ? `SpO₂ ${v.spo2}%` : '',
    v.fbs ? `FBS ${v.fbs}` : '', v.ppbs ? `PPBS ${v.ppbs}` : '', v.rbs ? `RBS ${v.rbs}` : '', v.hba1c ? `HbA1c ${v.hba1c}%` : '', v.weight ? `Wt ${v.weight} kg` : '', child && v.height ? `Ht ${v.height} cm` : '', v.hc ? `HC ${v.hc} cm` : '', b ? `BMI ${b.v}` : ''].filter(Boolean).join(' · ')
}
