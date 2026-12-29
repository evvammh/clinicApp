import clsx from 'clsx'
import { ArrowLeft, ArrowRight, CalendarPlus, Check, ChevronRight, FileText, MessageCircle, Pencil, Phone, Plus, Search, Sparkles, TrendingDown, TrendingUp, UserCheck, UserPlus, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { JourneyChart } from '../components/Journey'
import { PatientFiles } from '../components/PatientFiles'
import { SampleBanner } from '../components/SampleBanner'
import { openWhatsApp } from '../lib/util'
import { ExerciseFigure } from '../components/Figure'
import { Avatar, Badge, Button, Card, CardTitle, Empty, Progress, Segmented } from '../components/ui'
import { CLINIC_TYPES, REGIONS, TODAY, fmtDate, rupees, type Invoice, type Patient, type SessionRecord, obsLine, pregnancyFrom } from '../lib/data'
import { fmtDate as fmtIso, todayIst } from '../lib/plans'
import { DentalOverview } from '../components/Dental'
import { GynaeOverview } from '../components/Gynae'
import { ChronicTrends, ConditionsCard } from '../components/Chronic'
import { GrowthChart, VaxCard } from '../components/Paeds'
import { exById, useApp, useRole } from '../lib/store'
import { reasonFor } from '../lib/util'
import { ageShort } from '../lib/paeds'
import { RxThumbs } from '../components/PaperRx'
import { BillDialog } from '../components/Bill'
import { EditPatientDialog } from '../components/Dialogs'
import { CustomBillDialog } from '../components/CustomBill'

type Filter = 'all' | 'package' | 'due' | 'new'

export function Patients() {
  const { patients, appointments, go, setNewPatient, clinic } = useApp()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const live = new Set(appointments.filter((a) => a.date === TODAY && a.status === 'in-session').map((a) => a.patientId))
  const physio = clinic.type === 'physio'
  const list = useMemo(() => patients.filter((p) => {
    const s = q.trim().toLowerCase()
    if (s && !(p.name.toLowerCase().includes(s) || p.phone.replace(/\s/g, '').includes(s.replace(/\s/g, '')) || reasonFor(p, clinic.type).toLowerCase().includes(s))) return false
    if (filter === 'package') return !!p.pkg && p.pkg.used < p.pkg.total
    if (filter === 'due') return p.balance > 0
    if (filter === 'new') return p.sessions.length === 0
    return true
  }), [patients, q, filter, clinic.type])
  const nextAppt = (p: Patient) => appointments.filter((a) => a.patientId === p.id && a.date >= TODAY && a.status !== 'done' && a.status !== 'no-show').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0]

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-[34px] sm:text-[42px] font-bold tracking-[-0.045em] leading-none pt-2">Patients</h1><p className="text-[13.5px] text-ink-3">{patients.length} patients · {patients.filter((p) => p.pkg && p.pkg.used < p.pkg.total).length} on a package</p></div>
        <Button variant="primary" onClick={() => setNewPatient(true)}><UserPlus size={17} />New patient</Button>
      </div>
      <SampleBanner />
      <div className="flex flex-wrap gap-3 items-center">
        <label className="flex-1 min-w-[240px] max-w-[420px] flex items-center gap-2 h-11 px-3 rounded-[10px] border border-line-2 bg-surface focus-within:border-accent">
          <Search size={17} className="text-ink-3" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, phone or condition" className="flex-1 outline-none text-[15px] bg-transparent" />
        </label>
        <Segmented value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, ...(physio ? [{ value: 'package' as const, label: 'On package' }] : []), { value: 'due', label: 'Money due' }, { value: 'new', label: 'New' }]} />
      </div>
      <Card pad={false}>
        {list.length === 0 ? <Empty icon={<Users size={22} />} title="No patients match" sub="Try another name or clear the filter." /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-[14px]">
              <thead><tr className="text-left text-[12px] text-ink-3 border-b border-line">
                <th className="font-semibold px-5 py-3">Patient</th><th className="font-semibold px-3 py-3 hidden md:table-cell">{physio ? 'Condition' : 'Reason'}</th>
                {physio && <th className="font-semibold px-3 py-3 hidden lg:table-cell">Progress</th>}
                {physio && <th className="font-semibold px-3 py-3 hidden sm:table-cell">Package</th>}
                <th className="font-semibold px-3 py-3 hidden lg:table-cell">Next</th><th className="px-5 py-3" />
              </tr></thead>
              <tbody>
                {list.map((p) => {
                  const first = p.sessions[0]; const last = p.sessions[p.sessions.length - 1]
                  const n = nextAppt(p)
                  return (
                    <tr key={p.id} onClick={() => go('patient', p.id)} className="border-b border-line last:border-0 hover:bg-ink/[.03] cursor-pointer">
                      <td className="px-5 py-3"><div className="flex items-center gap-3"><Avatar name={p.name} size={38} />
                        <div className="min-w-0"><button type="button" className="font-semibold text-left hover:underline" onClick={(e) => { e.stopPropagation(); go('patient', p.id) }}>{p.name}</button><div className="text-[12.5px] text-ink-3">{ageShort(p)} {p.sex} · {p.phone}</div></div></div></td>
                      <td className="px-3 py-3 hidden md:table-cell text-ink-2 max-w-[260px]"><div className="truncate">{reasonFor(p, clinic.type)}</div>
                        <div className="flex gap-1 mt-1">{live.has(p.id) && <Badge tone="accent">In {CLINIC_TYPES[clinic.type].visitWord}</Badge>}{p.tags.slice(0, 2).map((t) => <Badge key={t}>{t}</Badge>)}{p.balance > 0 && <Badge tone="warn">Owes {rupees(p.balance)}</Badge>}</div></td>
                      {physio && <td className="px-3 py-3 hidden lg:table-cell">{first && last && p.sessions.length > 1 ? (
                        <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-good-ink"><TrendingDown size={15} />Pain {first.pain} → {last.pain}</span>
                      ) : <span className="text-[13px] text-ink-3">{p.sessions.length ? '1 session' : 'Not assessed'}</span>}</td>}
                      {physio && <td className="px-3 py-3 hidden sm:table-cell w-[160px]">{p.pkg ? (<><div className="text-[12.5px] mb-1"><span className="font-semibold num">{p.pkg.used}</span> of {p.pkg.total} used</div><Progress value={(p.pkg.used / p.pkg.total) * 100} /></>) : <span className="text-[13px] text-ink-3">—</span>}</td>}
                      <td className="px-3 py-3 hidden lg:table-cell text-[13px] text-ink-2 whitespace-nowrap">{n ? `${n.date === TODAY ? 'Today' : fmtDate(n.date, { weekday: 'short', day: 'numeric' })} · ${n.time}` : <span className="text-ink-3">Not booked</span>}</td>
                      <td className="px-5 py-3 text-right"><span className="text-ink-4">›</span></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}

export function PatientProfile() {
  const { patients, patientId, go, setBook, appointments, invoices, clinic, ai, aiPlugins, toast, startSession, markArrived, packages, mode, startWalkIn, setNewPatient } = useApp()
  const p = patients.find((x) => x.id === patientId) ?? patients[0]
  const [tab, setTab] = useState<'progress' | 'sessions' | 'billing' | 'files'>('progress')
  const { clinical } = useRole()
  const myFiles = useApp((s) => s.files.filter((f) => f.patientId === patientId).length)
  const [billOpen, setBillOpen] = useState<Invoice | null>(null)
  const [billMany, setBillMany] = useState<Invoice[] | null>(null)
  const [picking, setPicking] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [editing, setEditing] = useState(false)
  const [making, setMaking] = useState(false)
  if (!p) return <Card><Empty icon={<Users size={22} />} title="No patients yet" sub="Add your first patient to start." action={<Button variant="primary" onClick={() => setNewPatient(true)}><UserPlus size={16} />New patient</Button>} /></Card>
  const physio = clinic.type === 'physio'
  const showClinical = physio && clinical
  const ct = CLINIC_TYPES[clinic.type]
  const reg = REGIONS[p.region]
  const first = p.sessions[0]; const last = p.sessions[p.sessions.length - 1]
  const data = p.sessions.map((s) => ({ label: fmtDate(s.date), pain: s.pain, rom: s.rom }))
  const pkgInfo = p.pkg ? packages.find((k) => k.id === p.pkg!.pkgId) : null
  const upcoming = appointments.filter((a) => a.patientId === p.id && a.date >= TODAY && (a.status === 'booked' || a.status === 'arrived')).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
  const myInv = invoices.filter((i) => i.patientId === p.id)
  const pickedInv = myInv.filter((i) => picked.includes(i.id))
  const myDue = myInv.filter((i) => i.status === 'due')
  const todayLive = appointments.find((a) => a.patientId === p.id && a.date === TODAY && a.status === 'in-session')
  const todayArrived = upcoming.find((a) => a.date === TODAY && a.status === 'arrived')
  const todayBooked = upcoming.find((a) => a.date === TODAY && a.status === 'booked')

  return (
    <div className="flex flex-col gap-5">
      <button type="button" onClick={() => go('patients')} className="self-start inline-flex items-center gap-1.5 text-[13px] text-ink-3 hover:text-ink"><ArrowLeft size={15} />Patients</button>
      <div className="bg-surface border border-line rounded-[24px] shadow-card p-5 flex flex-wrap gap-5 items-center">
        <Avatar name={p.name} size={64} />
        <div className="flex-1 min-w-[220px]">
          <div className="flex flex-wrap items-center gap-2"><h1 className="text-[26px] font-bold tracking-[-0.02em]">{p.name}</h1><span className="text-ink-3">{ageShort(p)} {p.sex}</span>{p.abha && <Badge tone="good">ABHA {p.abha.slice(-4)}</Badge>}
            <button type="button" onClick={() => setEditing(true)} className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[9px] text-[13px] font-semibold text-ink-3 hover:text-ink hover:bg-ink/[.05]"><Pencil size={14} />Edit details</button></div>
          <div className="text-[14px] text-ink-2 mt-0.5">{reasonFor(p, clinic.type)}</div>
          {physio && p.goal && <div className="text-[13px] text-ink-3 mt-1">Goal: {p.goal}</div>}
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`tel:${p.phone.replace(/\s/g, '')}`} className="inline-flex items-center gap-2 h-11 px-4 rounded-[10px] border border-line-2 bg-surface text-sm font-semibold hover:bg-ink/[.03]"><Phone size={16} />{p.phone}</a>
          <Button onClick={() => mode === 'app' ? openWhatsApp(p.phone, `Hello ${p.name.split(' ')[0]}, this is ${clinic.name}.`) : toast(`WhatsApp opened for ${p.name.split(' ')[0]}`)}><MessageCircle size={16} />WhatsApp</Button>
          {todayLive
            ? <>
                <span className="inline-flex items-center gap-2 h-11 px-4 rounded-[10px] bg-accent/10 text-accent-ink text-sm font-semibold"><span className="relative flex w-2 h-2"><span className="absolute inset-0 rounded-full bg-accent animate-ping" /><span className="relative w-2 h-2 rounded-full bg-accent" /></span>In {ct.visitWord}{todayLive.startedAt ? ` · ${Math.max(0, Math.floor((Date.now() - Date.parse(todayLive.startedAt)) / 60000))} min` : ''}</span>
                {clinical && <Button variant="hero" onClick={() => startSession(todayLive.id)}>Continue {ct.visitWord}<ArrowRight size={16} /></Button>}
              </>
            : todayArrived || todayBooked
            ? <>
                {!todayArrived && <Button onClick={() => markArrived(todayBooked!.id)}><UserCheck size={16} />Arrived</Button>}
                {clinical && <Button variant="hero" onClick={() => startSession((todayArrived ?? todayBooked)!.id)}>Start {ct.visitWord}</Button>}
              </>
            : <>
                <Button onClick={() => setBook({ patientId: p.id })}><CalendarPlus size={16} />Book</Button>
                {mode === 'app' && <Button variant="hero" onClick={() => startWalkIn(p.id)}>Start {ct.visitWord} now</Button>}
              </>}
        </div>
      </div>

      {showClinical && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Kpi label="Pain" value={last ? `${last.pain}/10` : '—'} delta={first && last && p.sessions.length > 1 ? `from ${first.pain} at start` : 'not measured yet'} good={!!(first && last && last.pain < first.pain)} />
          <Kpi label={reg.rom} value={last ? `${last.rom}°` : '—'} delta={first && last && p.sessions.length > 1 ? `+${last.rom - first.rom}° · normal ${reg.normal}°` : `normal ${reg.normal}°`} good={!!(first && last && last.rom > first.rom)} />
          <Kpi label="Sessions done" value={`${p.sessions.length}`} delta={first ? `since ${fmtDate(first.date)}` : 'first visit pending'} />
          <div className="bg-surface border border-line rounded-[24px] p-4 shadow-card">
            <div className="text-[12.5px] text-ink-3 font-medium">Package</div>
            {p.pkg ? (<><div className="num text-[22px] font-semibold mt-1">{p.pkg.total - p.pkg.used} left</div><Progress value={(p.pkg.used / p.pkg.total) * 100} className="mt-2" /><div className="text-[12px] text-ink-3 mt-1.5">{pkgInfo?.name}</div></>) : <div className="text-[14px] mt-1.5 text-ink-2">No package. Pays per session.</div>}
          </div>
        </div>
      )}

      {p.precaution && <div className="px-4 py-2.5 rounded-[16px] bg-warn-bg text-warn-ink text-[13.5px] font-medium">{p.precaution}</div>}

      <div className="flex gap-1 border-b border-line overflow-x-auto [&>*]:shrink-0">
        {([['progress', showClinical ? 'Progress' : 'Overview'], ...(clinical ? [['sessions', physio ? 'Sessions' : 'Visits']] as const : []), ['billing', 'Bills'], ['files', `Files${myFiles ? ` (${myFiles})` : ''}`]] as const).map(([k, l]) => (
          <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={clsx('h-11 px-4 text-[14px] font-semibold border-b-2 -mb-px whitespace-nowrap', tab === k ? 'border-accent text-ink' : 'border-transparent text-ink-3 hover:text-ink')}>{l}</button>
        ))}
      </div>

      {tab === 'progress' && (
        <div className="grid xl:grid-cols-[minmax(0,1fr)_360px] gap-5 items-start">
          <div className="flex flex-col gap-5">
            {showClinical && ai && aiPlugins.summary && p.sessions.length > 1 && (
              <Card className="border-accent/30 bg-accent/[.03]">
                <div className="flex gap-3"><Sparkles size={18} className="text-accent flex-none mt-0.5" />
                  <div className="text-[14px] leading-relaxed"><span className="font-semibold">Summary for referral letter.</span> <span id="ai-summary">{p.name.split(' ')[0]} has had {p.sessions.length} sessions for {p.condition.charAt(0).toLowerCase() + p.condition.slice(1)}. Pain has come down from {first.pain}/10 to {last.pain}/10 and {reg.rom.toLowerCase()} has improved from {first.rom}° to {last.rom}°. Home programme: {p.current.map((x) => exById(x.id).name.toLowerCase()).join(', ') || 'not yet set'}.</span>
                    <div className="mt-2 flex gap-2"><Button size="sm" onClick={() => { const el = document.getElementById('ai-summary'); navigator.clipboard?.writeText(el?.innerText ?? '').then(() => toast('Copied. Paste it into your letter.'), () => toast('Select the text to copy it.', 'info')) }}>Copy</Button>{mode === 'demo' && <Button size="sm" variant="ghost" onClick={() => toast(`Sent to ${p.referredBy ?? 'the referring doctor'}`)}>Send to {p.referredBy ? p.referredBy.split(',')[0] : 'doctor'}</Button>}</div></div>
                </div>
              </Card>
            )}
            {showClinical ? (
              <Card>
                <CardTitle sub={p.sessions.length > 1 ? 'Movement rising, pain falling. Hover a session for details.' : undefined}>Recovery journey</CardTitle>
                {p.sessions.length < 2 ? <Empty icon={<TrendingUp size={22} />} title="Not enough sessions yet" sub="The journey appears after the second session." /> : (
                  <JourneyChart points={data} normal={reg.normal} goal={goalDeg(p.goal)} romLabel={reg.rom} />
                )}
              </Card>
            ) : (
              physio
                ? <Card><CardTitle sub="Session notes and progress charts are visible to physiotherapists">Overview</CardTitle><p className="text-[14px] text-ink-2">{p.condition}{p.pkg ? ` · ${p.pkg.total - p.pkg.used} prepaid sessions left` : ''}</p></Card>
                  : clinic.type === 'paeds' ? <div className="flex flex-col gap-5">{p.dob ? <><Card><CardTitle sub="WHO Child Growth Standards">Growth</CardTitle><GrowthChart p={p} /></Card><VaxCard p={p} /></> : null}<ConsultOverview p={p} visitWord={ct.visitWord} /></div>
  : clinic.type === 'general' ? <div className="flex flex-col gap-5"><ConditionsCard p={p} /><ChronicTrends p={p} /><ConsultOverview p={p} visitWord={ct.visitWord} /></div>
  : clinic.type === 'gynae' ? <div className="flex flex-col gap-5"><GynaeOverview p={p} /><ConsultOverview p={p} visitWord={ct.visitWord} noVitals /></div>
                : clinic.type === 'dental' ? <div className="flex flex-col gap-5"><DentalOverview p={p} /><ConsultOverview p={p} visitWord={ct.visitWord} /></div> : <ConsultOverview p={p} visitWord={ct.visitWord} />
            )}
            {showClinical && (
              <Card>
                <CardTitle sub="What they do at home right now">Home programme</CardTitle>
                {p.current.length === 0 ? <p className="text-[14px] text-ink-3">Set in the first session.</p> : (
                  <ul className="grid sm:grid-cols-2 gap-2">
                    {p.current.map((x) => { const e = exById(x.id, x); return (
                      <li key={x.id} className="flex gap-3 items-center p-3 rounded-[16px] border border-line"><span className="rounded-[12px] bg-surface-2 flex-none"><ExerciseFigure id={x.id} size={84} /></span><div><div className="text-[14px] font-semibold">{e.name}</div><div className="text-[12.5px] text-ink-3">{x.sets} × {x.reps}{x.hold ? `, ${x.hold}s hold` : ''} · {x.freq.toLowerCase()}</div></div></li>
                    ) })}
                  </ul>
                )}
              </Card>
            )}
          </div>
          <div className="flex flex-col gap-5">
            <Card>
              <CardTitle right={<Button size="sm" onClick={() => setBook({ patientId: p.id })}>Book</Button>}>Coming up</CardTitle>
              {upcoming.length === 0 ? <p className="text-[13.5px] text-ink-3">Nothing booked.</p> : (
                <ul className="flex flex-col gap-2">{upcoming.slice(0, 4).map((a) => (
                  <li key={a.id} className="flex items-center gap-3 text-[13.5px]"><span className="w-12 text-center rounded-lg bg-accent/10 text-accent-ink py-1 leading-tight"><span className="block text-[10.5px] font-semibold uppercase">{fmtDate(a.date, { month: 'short' })}</span><span className="num font-semibold text-[16px]">{fmtDate(a.date, { day: 'numeric' })}</span></span>
                    <span><span className="font-medium">{a.date === TODAY ? 'Today' : fmtDate(a.date, { weekday: 'long' })}, {a.time}</span><br /><span className="text-ink-3">{a.kind} · {a.room}</span></span></li>
                ))}</ul>
              )}
            </Card>
            <Card>
              <CardTitle>Details</CardTitle>
              <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-y-2 text-[13.5px]">
                <dt className="text-ink-3">Phone</dt><dd>{p.phone}</dd>
                <dt className="text-ink-3">ABHA</dt><dd>{p.abha ?? <span className="text-ink-3">Not linked</span>}</dd>
                {p.referredBy && (<><dt className="text-ink-3">Referred by</dt><dd>{p.referredBy}</dd></>)}
                <dt className="text-ink-3">Tags</dt><dd className="flex flex-wrap gap-1">{p.tags.map((t) => <Badge key={t}>{t}</Badge>)}</dd>
              </dl>
            </Card>
          </div>
        </div>
      )}

      {tab === 'sessions' && (
        <Card pad={false}>
          {p.sessions.length === 0 ? <Empty icon={<FileText size={22} />} title={`No ${ct.visitWord}s yet`} /> : (
            <ol className="divide-y divide-line">
              {[...p.sessions].reverse().map((s) => physio ? (
                <li key={s.id} className="p-5 flex flex-wrap gap-4">
                  <div className="w-[120px]"><div className="font-semibold">Session {s.no}</div><div className="text-[12.5px] text-ink-3">{fmtDate(s.date, { day: 'numeric', month: 'short', year: 'numeric' })}</div></div>
                  <div className="flex gap-2 w-[180px] flex-wrap"><Badge tone={s.pain <= 3 ? 'good' : s.pain <= 6 ? 'warn' : 'bad'}>Pain {s.pain}</Badge><Badge tone="accent">{s.rom}°</Badge></div>
                  <div className="flex-1 min-w-[220px] text-[13.5px]"><div>{s.note}</div><div className="text-ink-3 text-[12.5px] mt-1">{s.modalities.join(', ')} · {s.exercises.length} exercises · {s.by}</div>{s.investigations?.length ? <div className="text-[12.5px] text-ink-2 mt-0.5">Tests: {s.investigations.join(', ')}</div> : null}{s.rx?.length ? <div className="mt-2"><RxThumbs ids={s.rx} size={56} /></div> : null}</div>
                </li>
              ) : (
                <li key={s.id} className="p-5 flex flex-wrap gap-4">
                  <div className="w-[120px]"><div className="font-semibold capitalize">{ct.visitWord} {s.no}</div><div className="text-[12.5px] text-ink-3">{fmtDate(s.date, { day: 'numeric', month: 'short', year: 'numeric' })}</div></div>
                  <div className="flex-1 min-w-[220px] flex flex-col gap-2"><VisitBody s={s} />{s.rx?.length ? <RxThumbs ids={s.rx} size={56} /> : null}</div>
                </li>
              ))}
            </ol>
          )}
        </Card>
      )}

      {tab === 'billing' && (
        <Card pad={false}>
          {(
            <>
              {(
                <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-line">
                  <span className="text-[13px] text-ink-3">{picking ? 'Tick the visits to put on one bill' : myInv.length ? `${myInv.length} bill${myInv.length > 1 ? 's' : ''}` : 'For treatment over several days, make one bill'}</span>
                  <div className="flex gap-2">
                    {!picking && myDue.length > 1 && <Button size="sm" variant="primary" onClick={() => setBillMany(myDue)}>Bill all unpaid ({myDue.length}) · {rupees(myDue.reduce((a, b) => a + b.total, 0))}</Button>}
                    {myInv.length > 1 && <Button size="sm" variant={picking ? 'ghost' : 'secondary'} onClick={() => { setPicking(!picking); setPicked([]) }}>{picking ? 'Cancel' : 'Select visits'}</Button>}
                    {!picking && <Button size="sm" variant="secondary" onClick={() => setMaking(true)}><Plus size={14} />New bill</Button>}
                  </div>
                </div>
              )}
              <ul className="divide-y divide-line">
                {p.pkg && pkgInfo && <li className="p-5 flex flex-wrap justify-between gap-3"><div><div className="font-semibold">{pkgInfo.name}</div><div className="text-[12.5px] text-ink-3">Bought {fmtDate(p.pkg.boughtOn)} · {p.pkg.used} of {p.pkg.total} used</div></div><div className="num font-semibold">{rupees(p.pkg.paid)}</div></li>}
                {myInv.map((i) => {
                  const on = picked.includes(i.id)
                  const row = <><div className="flex items-center gap-3 min-w-0">{picking && <span aria-hidden="true" className={`w-5 h-5 rounded-[6px] border-2 flex items-center justify-center shrink-0 ${on ? 'bg-accent border-accent text-white' : 'border-line-2'}`}>{on && <Check size={13} strokeWidth={3} />}</span>}<div className="min-w-0"><div className="font-semibold">{i.items.map((x) => x.label).join(', ')}</div><div className="text-[12.5px] text-ink-3">{i.id} · {fmtDate(i.date)} · {i.mode}</div></div></div>
                    <div className="flex items-center gap-3"><span className="num font-semibold">{i.total ? rupees(i.total) : 'Prepaid'}</span>{i.status === 'due' ? <Badge tone="warn">Due</Badge> : <Badge tone="good">Paid</Badge>}{!picking && <ChevronRight size={16} className="text-ink-4" />}</div></>
                  return (
                    <li key={i.id}>{picking
                      ? <button type="button" role="checkbox" aria-checked={on} onClick={() => setPicked(on ? picked.filter((x) => x !== i.id) : [...picked, i.id])} aria-label={`${i.id}, ${fmtDate(i.date)}, ${rupees(i.total)}`} className={`w-full text-left p-5 flex flex-wrap justify-between gap-3 ${on ? 'bg-accent/[.06]' : 'hover:bg-ink/[.025]'}`}>{row}</button>
                      : <button type="button" onClick={() => setBillOpen(i)} aria-label={`Open bill ${i.id}: print or send`} className="w-full text-left p-5 flex flex-wrap justify-between gap-3 hover:bg-ink/[.025]">{row}</button>}</li>
                  )
                })}
              </ul>
              {picking && (
                <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-line bg-surface/95 backdrop-blur rounded-b-[24px]">
                  <span className="text-[13.5px]"><strong>{picked.length}</strong> selected{picked.length ? <> · <span className="num font-semibold">{rupees(pickedInv.reduce((a, b) => a + b.total, 0))}</span>{pickedInv.some((x) => x.status === 'due') ? <span className="text-warn-ink"> · {rupees(pickedInv.filter((x) => x.status === 'due').reduce((a, b) => a + b.total, 0))} due</span> : null}</> : null}</span>
                  <div className="flex gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setPicked(picked.length === myInv.length ? [] : myInv.map((x) => x.id))}>{picked.length === myInv.length ? 'Clear' : 'All'}</Button>
                    <Button size="sm" variant="primary" disabled={picked.length === 0} onClick={() => setBillMany(pickedInv)}>Make one bill</Button>
                  </div>
                </div>
              )}
            </>
          )}
        </Card>
      )}

      <EditPatientDialog p={p} open={editing} onClose={() => setEditing(false)} />
      <CustomBillDialog open={making} patientId={p.id} onClose={() => setMaking(false)} onMade={(inv) => setBillOpen(inv)} />
      <BillDialog inv={billOpen} onClose={() => setBillOpen(null)} />
      <BillDialog invs={billMany} onClose={() => { setBillMany(null); setPicking(false); setPicked([]) }} />
      {tab === 'files' && <PatientFiles patientId={p.id} patientName={p.name} />}
    </div>
  )
}

function Kpi({ label, value, delta, good }: { label: string; value: string; delta: string; good?: boolean }) {
  return (
    <div className="bg-surface border border-line rounded-[24px] p-4 shadow-card">
      <div className="text-[12.5px] text-ink-3 font-medium truncate">{label}</div>
      <div className="num text-[32px] font-bold tracking-[-0.04em] mt-1 leading-none">{value}</div>
      <div className={clsx('text-[12px] mt-1.5', good ? 'text-good-ink font-medium' : 'text-ink-3')}>{delta}</div>
    </div>
  )
}

function goalDeg(goal: string) {
  const m = goal.match(/(\d+)°/)
  return m ? Number(m[1]) : undefined
}

/** One visit in a non-physio clinic: complaints, diagnosis, medicines and advice. */
function VisitBody({ s }: { s: SessionRecord }) {
  return (
    <div className="flex-1 min-w-[220px] text-[13.5px] flex flex-col gap-1.5">
      {s.dx ? <div className="font-semibold">{s.dx}</div> : null}
      {s.obs && obsLine(s.obs, s.date) ? <div className="text-ink-2">{obsLine(s.obs, s.date)}</div> : null}
      {s.complaints?.length ? <div className="text-ink-2">Complaints: {s.complaints.join(', ')}</div> : null}
      {s.meds?.length ? <ul className="flex flex-col gap-0.5">{s.meds.map((m) => <li key={m.name} className="text-ink-2">℞ {m.name} · {m.pattern} · {m.days} days{m.note ? ` · ${m.note}` : ''}</li>)}</ul> : null}
      {s.investigations?.length ? <div className="text-ink-2">Investigations: {s.investigations.join(', ')}</div> : null}
      {s.txDone?.length ? <div className="text-ink-2">Treatment: {s.txDone.map((t) => t.label).join('; ')}</div> : null}
      {s.advice?.length ? <div className="text-ink-3 text-[12.5px]">Advice: {s.advice.join('; ')}</div> : null}
      {!s.dx && !s.complaints?.length && !s.meds?.length ? <div>{s.note}</div> : null}
      <div className="text-ink-3 text-[12.5px]">{s.by}</div>
    </div>
  )
}

function ConsultOverview({ p, visitWord, noVitals }: { p: Patient; visitWord: string; noVitals?: boolean }) {
  const last = p.sessions[p.sessions.length - 1]
  const lastObs = [...p.sessions].reverse().find((x) => x.obs)?.obs
  const preg = lastObs?.pregnant ? pregnancyFrom(lastObs.lmp, todayIst()) : null
  const vitals = p.sessions.filter((x) => x.obs && (x.obs.bpSys || x.obs.weight)).slice(-5).reverse()
  return (
    <Card>
      <CardTitle sub={p.sessions.length ? `${p.sessions.length} ${visitWord}${p.sessions.length === 1 ? '' : 's'} so far` : `No ${visitWord}s yet`}>Overview</CardTitle>
      {preg && (
        <div className="mb-4 rounded-[18px] grad text-white p-4 flex flex-wrap items-center gap-x-6 gap-y-1">
          <div><div className="text-[12px] text-white/80">Pregnant · today</div><div className="text-[22px] font-bold tracking-[-0.02em]">{preg.weeks} weeks {preg.days} days</div></div>
          <div><div className="text-[12px] text-white/80">EDD</div><div className="text-[17px] font-semibold">{fmtIso(preg.edd)}</div></div>
          <div><div className="text-[12px] text-white/80">Trimester</div><div className="text-[17px] font-semibold">{['1st', '2nd', '3rd'][preg.trimester - 1]}</div></div>
        </div>
      )}
      <p className="text-[14px] text-ink-2">{p.condition}</p>
      {vitals.length > 0 && !noVitals && (
        <div className="mt-4">
          <div className="text-[12.5px] font-semibold text-ink-2 mb-2">BP and weight</div>
          <ul className="flex flex-col divide-y divide-line border border-line rounded-[14px] text-[13px]">
            {vitals.map((v) => <li key={v.id} className="flex justify-between gap-3 px-3.5 py-2"><span className="text-ink-3">{fmtDate(v.date, { day: 'numeric', month: 'short' })}</span><span>{v.obs?.bpSys ? `BP ${v.obs.bpSys}/${v.obs.bpDia}` : ''}{v.obs?.bpSys && v.obs?.weight ? ' · ' : ''}{v.obs?.weight ? `${v.obs.weight} kg` : ''}</span></li>)}
          </ul>
        </div>
      )}
      {last && (
        <div className="mt-4 rounded-[16px] border border-line p-4">
          <div className="text-[12.5px] font-semibold text-ink-2 mb-2">Last {visitWord} · {fmtDate(last.date, { day: 'numeric', month: 'short', year: 'numeric' })}</div>
          <VisitBody s={last} />
        </div>
      )}
    </Card>
  )
}
