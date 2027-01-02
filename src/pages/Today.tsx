import { CheckinButton } from '../components/Checkin'
import clsx from 'clsx'
import { AlertTriangle, ArrowRight, Check, Timer, CalendarPlus, ChevronRight, Clock, Package, Play, QrCode, UserCheck, UserPlus, Wallet } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { AnimatedNumber, Avatar, Badge, Button, Card, CardTitle, Chip, Empty, Modal, Ring, Sparkline, soft } from '../components/ui'
import { CLINIC_TYPES, TODAY, fmtDate, rupees, type Appointment, type Patient } from '../lib/data'
import { useApp, useRole } from '../lib/store'
import { TomorrowReminders } from '../components/Reminders'
import { SampleBanner } from '../components/SampleBanner'
import { greeting, reasonFor } from '../lib/util'
import { ageShort } from '../lib/paeds'
import { InstallCard } from '../components/Install'

const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.06 } } }
const item = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0, transition: soft } }

export function Today() {
  const { appointments, patients, invoices, clinic, startSession, markArrived, closeLeftover, setBook, setNewPatient, go, mode } = useApp()
  const ct = CLINIC_TYPES[clinic.type]
  const physio = clinic.type === 'physio'
  const { desk } = useRole()
  // An appointment whose patient is gone (removed here or on another device) is skipped, never shown half-empty
  const known = new Set(patients.map((p) => p.id))
  const todays = appointments.filter((a) => a.date === TODAY && known.has(a.patientId)).sort((a, b) => a.time.localeCompare(b.time))
  const pat = (id: string) => patients.find((p) => p.id === id)!
  const inSessionAll = todays.filter((a) => a.status === 'in-session')
  const waiting = todays.filter((a) => a.status === 'arrived')
  const upcoming = todays.filter((a) => a.status === 'booked')
  const done = todays.filter((a) => a.status === 'done')
  const collected = invoices.filter((i) => i.date === TODAY && i.status === 'paid').reduce((s, i) => s + i.total, 0)
  const dues = invoices.filter((i) => i.status === 'due' && known.has(i.patientId))
  const endingPkgs = patients.filter((p) => p.pkg && p.pkg.total - p.pkg.used <= 2 && p.pkg.used < p.pkg.total)
  const noShows = appointments.filter((a) => a.status === 'no-show' && known.has(a.patientId))
  // Visits started, or patients checked in, on an earlier day and never finished
  const leftovers = appointments.filter((a) => a.date < TODAY && (a.status === 'in-session' || a.status === 'arrived') && known.has(a.patientId)).sort((a, b) => b.date.localeCompare(a.date))
  const { user } = useApp()
  const staffName = mode === 'app' && user && user.role !== 'owner' ? user.name.split(' ')[0] : null
  const firstName = clinic.doctor.replace(/^Dr\.\s*/, '').split(' ')[0]
  // With patients already in session, the next one waiting is what needs starting
  const nextUp = waiting[0] ?? upcoming[0]
  const hero = nextUp
  const prepaid = patients.reduce((s, p) => s + (p.pkg ? p.pkg.total - p.pkg.used : 0), 0)

  return (
    <motion.div className="flex flex-col gap-6" variants={stagger} initial="hidden" animate="show">
      <motion.div variants={item} className="flex flex-wrap items-end justify-between gap-4 pt-2">
        <div>
          <p className="text-[14px] text-ink-3 font-medium">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1 className="text-[34px] sm:text-[44px] font-bold tracking-[-0.045em] leading-[1.02] mt-1">{greeting()}, <span className="grad-text">{staffName ?? `Dr. ${firstName}`}</span></h1>
          <p className="text-[15px] text-ink-3 mt-2">{inSessionAll.length ? `${inSessionAll.length} in ${physio ? 'session' : 'visit'}, ` : ''}{waiting.length ? `${waiting.length} waiting in the lobby` : inSessionAll.length ? 'nobody waiting' : 'Nobody waiting right now'}{upcoming[0] ? ` · next booking ${upcoming[0].time}` : ''}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {mode === 'app' && <CheckinButton />}
          <Button onClick={() => setNewPatient(true)}><UserPlus size={17} />New patient</Button>
          <Button variant="primary" onClick={() => setBook({})}><CalendarPlus size={17} />Book</Button>
        </div>
      </motion.div>

      <motion.div variants={item}><SampleBanner /></motion.div>
      {mode === 'app' && <InstallCard />}

      {inSessionAll.length || nextUp ? (
        <motion.div variants={item}>
          <NowPanel live={inSessionAll} next={nextUp} desk={desk} onOpen={(a) => startSession(a.id)} onArrive={(a) => markArrived(a.id)} />
        </motion.div>
      ) : (
        <motion.div variants={item}><Card className="min-h-[220px] flex items-center justify-center">{patients.length === 0
            ? (mode === 'app' ? <Welcome name={firstName} clinic={clinic.name} onAdd={() => setNewPatient(true)} /> : <Empty icon={<UserPlus size={24} />} title="Add your first patient" sub="Then start a session straight away, or book one for later." action={<Button variant="hero" onClick={() => setNewPatient(true)}><UserPlus size={16} />New patient</Button>} />)
            : <Empty icon={<UserCheck size={24} />} title={inSessionAll.length ? 'Nobody waiting' : todays.length ? 'Queue is clear' : 'Nothing booked today'} sub={inSessionAll.length ? `${inSessionAll.length} in ${physio ? 'session' : 'visit'} above. A walk-in? Open the patient and start.` : todays.length ? 'Everyone booked for today has been seen.' : 'Walk-in? Open the patient and tap Start session now.'} action={<div className="flex gap-2 justify-center"><Button onClick={() => go('patients')}>Find patient</Button><Button variant="primary" onClick={() => setBook({})}>Book</Button></div>} />}</Card></motion.div>
      )}

      <motion.div variants={item}>
        <Card pad={false} className="grid grid-cols-2 lg:grid-cols-4">
          <Stat i={0} label={physio ? 'Sessions done' : 'Visits done'} aside={<Ring value={todays.length ? done.length / todays.length : 0} size={44} stroke={5} />}>
            <AnimatedNumber value={done.length} /><span className="text-ink-3 text-[15px] font-medium"> of {todays.length}</span>
          </Stat>
          <Stat i={1} label="Collected today" aside={<Sparkline data={mode === 'app' ? last7(invoices) : [2400, 3100, 1800, 4200, 3600, 2900, collected || 400]} width={84} height={26} />}>
            <AnimatedNumber value={collected} format={(n) => rupees(Math.round(n))} />
          </Stat>
          <Stat i={2} label="Waiting" warn={waiting.length > 2} aside={<div className="flex -space-x-1.5">{waiting.slice(0, 3).map((a) => <Avatar key={a.id} name={pat(a.patientId).name} size={28} ring />)}</div>}>
            <AnimatedNumber value={waiting.length} />
          </Stat>
          <Stat i={3} label={physio ? 'Prepaid sessions left' : 'Follow-ups this week'} sub={physio ? `across ${patients.filter((p) => p.pkg).length} packages` : 'booked'}>
            <AnimatedNumber value={physio ? prepaid : appointments.filter((a) => a.kind === 'Review').length} />
          </Stat>
        </Card>
      </motion.div>

      <motion.div variants={item}><DayRibbon list={todays} /></motion.div>

      <div className="grid xl:grid-cols-[minmax(0,1fr)_370px] gap-6 items-start">
        <motion.div variants={item}>
          <Card pad={false}>
            <div className="px-6 pt-6 pb-2"><CardTitle sub={`${inSessionAll.length ? `${inSessionAll.length} in ${physio ? 'session' : 'visit'} · ` : ''}${waiting.length} waiting · ${upcoming.length} still to come`}>Queue</CardTitle></div>
            <ul className="px-3 pb-3 flex flex-col gap-1">
              <AnimatePresence initial={false}>
                {[...inSessionAll, ...waiting, ...upcoming].map((a) => (
                  <QueueRow key={a.id} a={a} highlight={a.id === hero?.id} onStart={desk ? undefined : () => startSession(a.id)} onArrive={() => markArrived(a.id)} onOpen={() => go('patient', a.patientId)} />
                ))}
              </AnimatePresence>
            </ul>
            {done.length > 0 && (
              <details className="border-t border-line group">
                <summary className="px-6 h-14 flex items-center gap-2 cursor-pointer text-[13.5px] font-semibold text-ink-2 list-none">
                  <ChevronRight size={16} className="transition-transform group-open:rotate-90" />Done today ({done.length})
                </summary>
                <ul className="px-3 pb-3">{done.map((a) => <QueueRow key={a.id} a={a} onOpen={() => go('patient', a.patientId)} />)}</ul>
              </details>
            )}
          </Card>
        </motion.div>

        <motion.div variants={item} className="flex flex-col gap-6">
          {mode === 'app' && <TomorrowReminders />}
          <Card>
            <CardTitle sub="One tap each">Needs attention</CardTitle>
            <ul className="flex flex-col gap-1 -mx-2">
              {leftovers.map((a) => <Leftover key={a.id} a={a} name={pat(a.patientId).name} canFinish={!desk} onFinish={() => startSession(a.id)} onClose={() => closeLeftover(a.id)} />)}
              {endingPkgs.map((p) => <Attention key={p.id} icon={<Package size={17} />} title={`${p.name}: ${p.pkg!.total - p.pkg!.used} session${p.pkg!.total - p.pkg!.used > 1 ? 's' : ''} left`} sub="Offer to renew the package" onClick={() => go('patient', p.id)} />)}
              {dues.map((i) => <Attention key={i.id} tone="warn" icon={<Wallet size={17} />} title={`${pat(i.patientId).name} owes ${rupees(i.total)}`} sub={`From ${fmtDate(i.date)} · ${i.id}`} onClick={() => go('billing')} />)}
              {noShows.map((a) => <Attention key={a.id} tone="warn" icon={<AlertTriangle size={17} />} title={`${pat(a.patientId).name} missed ${fmtDate(a.date, { weekday: 'short' })}`} sub="Rebook and send a reminder" onClick={() => setBook({ patientId: a.patientId })} />)}
              {leftovers.length + endingPkgs.length + dues.length + noShows.length + patients.filter((p) => p.sessions.length && !appointments.some((a) => a.patientId === p.id && a.date >= TODAY)).length === 0 && (
                <li className="px-2 py-3 text-[13.5px] text-ink-3">All clear. Nothing needs you right now.</li>
              )}
              {patients.filter((p) => p.sessions.length && !appointments.some((a) => a.patientId === p.id && a.date >= TODAY)).slice(0, 2).map((p) => (
                <Attention key={p.id} icon={<CalendarPlus size={17} />} title={`${p.name} has no next ${ct.visitWord}`} sub={`Last seen ${fmtDate(p.sessions[p.sessions.length - 1].date)}`} onClick={() => setBook({ patientId: p.id })} />
              ))}
            </ul>
          </Card>
        </motion.div>
      </div>
    </motion.div>
  )
}

function last7(invoices: { date: string; total: number; status: string }[]) {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - 6 + i)
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    return invoices.filter((x) => x.date === k && x.status === 'paid').reduce((a, b) => a + b.total, 0)
  })
}

function Welcome({ name, clinic, onAdd }: { name: string; clinic: string; onAdd: () => void }) {
  const steps = [
    ['Add a patient', 'Name, mobile and consent. Takes 20 seconds.'],
    ['Start a session', 'Tap where it hurts, drag the pain dial and the goniometer.'],
    ['Send the plan', 'Home exercises go to the patient on WhatsApp, in Hindi or English.'],
  ]
  return (
    <div className="w-full p-6 sm:p-8">
      <div className="text-[13px] font-semibold text-accent-ink uppercase tracking-[.08em]">Welcome to {clinic}</div>
      <h2 className="text-[28px] font-bold tracking-[-0.03em] leading-tight mt-2">Dr. {name}, your clinic is ready.</h2>
      <ol className="mt-5 flex flex-col gap-3">
        {steps.map(([t, s], i) => (
          <li key={t} className="flex gap-3"><span className="w-7 h-7 rounded-full grad text-white flex items-center justify-center text-[13px] font-bold flex-none">{i + 1}</span><span><span className="block text-[14.5px] font-semibold">{t}</span><span className="block text-[13px] text-ink-3">{s}</span></span></li>
        ))}
      </ol>
      <Button variant="hero" className="mt-6" onClick={onAdd}><UserPlus size={16} />Add first patient</Button>
    </div>
  )
}

/** One number in the strip under the Now panel. Borders depend on its place in the 2- or 4-column grid. */
function Stat({ i, label, sub, aside, warn, children }: { i: number; label: string; sub?: string; aside?: React.ReactNode; warn?: boolean; children: React.ReactNode }) {
  return (
    <div className={clsx('p-5 flex items-end justify-between gap-3 min-h-[104px] border-line', i % 2 === 1 && 'border-l', i >= 1 && 'lg:border-l', i >= 2 && 'border-t lg:border-t-0')}>
      <div className="min-w-0">
        <div className="text-[13px] text-ink-3 font-semibold">{label}</div>
        <div className={clsx('mt-2 text-[30px] font-bold leading-none tracking-[-0.04em] num', warn && 'text-warn-ink')}>{children}</div>
        {sub && <div className="text-[12px] text-ink-3 mt-1.5">{sub}</div>}
      </div>
      {aside && <div className="shrink-0 mb-0.5 hidden sm:block">{aside}</div>}
    </div>
  )
}

/** The clinic day as a horizontal ribbon with a live "now" line. */
function DayRibbon({ list }: { list: Appointment[] }) {
  const { patients, go } = useApp()
  const START = 8.5, END = 20
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t) }, [])
  const x = (h: number) => `${((h - START) / (END - START)) * 100}%`
  const nh = now.getHours() + now.getMinutes() / 60
  const hours = [9, 11, 13, 15, 17, 19]
  return (
    <div className="bg-surface border border-line rounded-[24px] shadow-card px-5 sm:px-6 pt-5 pb-4">
      <div className="flex items-center justify-between mb-3"><div className="text-[15px] font-semibold">Your day</div><div className="text-[12.5px] text-ink-3">{list.length} appointments</div></div>
      <div className="relative h-[86px] overflow-x-auto scroll-thin">
        <div className="relative h-full min-w-[640px]">
          <div className="absolute left-0 right-0 top-[38px] h-[10px] rounded-full bg-ink/[.06]" />
          <div className="absolute top-[38px] h-[10px] rounded-full bg-[repeating-linear-gradient(135deg,rgb(var(--ink)/.08)_0_4px,transparent_4px_8px)]" style={{ left: x(13), width: `calc(${x(16)} - ${x(13)})` }} />
          {nh > START && (
            <motion.div className="absolute top-[38px] h-[10px] rounded-full grad" initial={{ width: 0 }} animate={{ width: x(Math.min(nh, END)) }} transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }} />
          )}
          {hours.map((h) => <span key={h} className="absolute top-[60px] text-[11px] text-ink-3 -translate-x-1/2 num" style={{ left: x(h) }}>{h > 12 ? h - 12 : h} {h >= 12 ? 'pm' : 'am'}</span>)}
          {list.map((a, i) => {
            const [hh, mm] = a.time.split(':').map(Number)
            const p = patients.find((q) => q.id === a.patientId)
            if (!p) return null
            const st = a.status
            return (
              <motion.button key={a.id} type="button" onClick={() => go('patient', p.id)} title={`${a.time} · ${p.name}`}
                initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...soft, delay: 0.3 + i * 0.05 }} whileHover={{ y: -4, scale: 1.08 }}
                className={clsx('absolute top-[4px] -translate-x-1/2 w-[34px] h-[34px] rounded-full flex items-center justify-center text-[11px] font-bold ring-[3px] ring-surface',
                  st === 'done' ? 'bg-ink/[.08] text-ink-3' : st === 'in-session' || st === 'arrived' ? 'grad text-white shadow-glow' : 'bg-accent/[.14] text-accent-ink')}
                style={{ left: x(hh + mm / 60) }}>
                {p.name.split(' ').map((w) => w[0]).join('')}
              </motion.button>
            )
          })}
          {nh > START && nh < END && (
            <div className="absolute top-0 bottom-[22px] w-[2px] bg-bad-dot rounded-full" style={{ left: x(nh) }}>
              <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-bad-dot animate-pulse" />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/** A visit from an earlier day that was never finished: finish it now, or close it. */
function Leftover({ a, name, canFinish, onFinish, onClose }: { a: Appointment; name: string; canFinish: boolean; onFinish: () => void; onClose: () => void }) {
  const { clinic } = useApp()
  const [ask, setAsk] = useState(false)
  const word = CLINIC_TYPES[clinic.type].visitWord
  const day = fmtDate(a.date, { weekday: 'short', day: 'numeric', month: 'short' })
  const first = name.split(' ')[0]
  const started = a.status === 'in-session'
  return (
    <li className="flex items-center gap-3 p-2.5 rounded-[16px] bg-warn-bg/50">
      <span className="w-10 h-10 rounded-[13px] flex items-center justify-center flex-none bg-warn-bg text-warn-ink"><Timer size={17} /></span>
      <span className="flex-1 min-w-0">
        <span className="block text-[13.5px] font-semibold">{started ? `${name}'s ${word} on ${day} wasn't finished` : `${name} checked in on ${day} but wasn't seen`}</span>
        <span className="block text-[12px] text-ink-3">{canFinish ? `Was ${first} seen that day?` : `Ask the doctor to record or close it`}</span>
        <span className="flex flex-wrap gap-2 mt-2">
          {canFinish && <Button size="sm" variant="primary" onClick={() => setAsk(true)} aria-label={`Yes, ${first} was seen on ${day}: record it`}><Check size={14} />Yes, record it</Button>}
          {canFinish && <Button size="sm" onClick={onFinish}>{started ? 'Open and add notes' : `Start ${word} now`}</Button>}
          <Button size="sm" variant="ghost" onClick={onClose} aria-label={`${first} was not seen on ${day}: close it`}>Not seen</Button>
        </span>
      </span>
      {canFinish && <RecordLeftover open={ask} a={a} name={name} day={day} onClose={() => setAsk(false)} />}
    </li>
  )
}

/** "Yes, they were seen": record the visit on its own date, and how it was paid. */
function RecordLeftover({ open, a, name, day, onClose }: { open: boolean; a: Appointment; name: string; day: string; onClose: () => void }) {
  const s = useApp()
  const p = s.patients.find((x) => x.id === a.patientId)
  const [pay, setPay] = useState<'Cash' | 'UPI' | 'Card' | 'due' | 'free'>('Cash')
  const word = CLINIC_TYPES[s.clinic.type].visitWord
  const pkgLeft = s.clinic.type === 'physio' && p?.pkg && p.pkg.used < p.pkg.total
  const notes = s.draft?.apptId === a.id || s.parked.some((d) => d.apptId === a.id)
  const options: { v: typeof pay; label: string }[] = [{ v: 'Cash', label: 'Cash' }, { v: 'UPI', label: 'UPI' }, { v: 'Card', label: 'Card' }, { v: 'due', label: 'Not paid yet' }, { v: 'free', label: 'No charge' }]
  const save = () => { s.recordLeftover(a.id, pkgLeft ? 'Cash' : pay); onClose() }
  return (
    <Modal open={open} onClose={onClose} title={`Record ${name.split(' ')[0]}'s ${word} on ${day}`}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="hero" onClick={save}><Check size={16} />Record {word}</Button></>}>
      <div className="flex flex-col gap-4">
        <p className="text-[14px] text-ink-2">{notes ? `The notes you typed in that ${word} are kept.` : `It goes into ${name}'s history as seen on ${day}. You can add notes there later.`}</p>
        {pkgLeft ? (
          <div className="rounded-[16px] bg-ink/[.04] p-4 text-[14px]">Counts as session {p!.pkg!.used + 1} of {p!.pkg!.total} from {name.split(' ')[0]}'s package. Nothing to pay.</div>
        ) : (
          <div>
            <div className="flex items-baseline justify-between mb-2"><span className="text-[13px] font-semibold text-ink-2">Fee</span><span className="num text-[18px] font-bold">{pay === 'free' ? rupees(0) : rupees(s.fee)}</span></div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="How was it paid">
              {options.map((o) => <Chip key={o.v} on={pay === o.v} onClick={() => setPay(o.v)}>{o.label}</Chip>)}
            </div>
            {pay === 'due' && <p className="text-[12.5px] text-ink-3 mt-2">It shows under "owes" on Today until it is paid.</p>}
          </div>
        )}
      </div>
    </Modal>
  )
}

function Attention({ icon, title, sub, onClick, tone = 'accent' }: { icon: React.ReactNode; title: string; sub: string; onClick: () => void; tone?: 'accent' | 'warn' }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="group w-full flex items-center gap-3 p-2.5 rounded-[16px] hover:bg-ink/[.04] text-left">
        <span className={clsx('w-10 h-10 rounded-[13px] flex items-center justify-center flex-none', tone === 'warn' ? 'bg-warn-bg text-warn-ink' : 'bg-accent/[.12] text-accent-ink')}>{icon}</span>
        <span className="flex-1 min-w-0"><span className="block text-[13.5px] font-semibold truncate">{title}</span><span className="block text-[12px] text-ink-3 truncate">{sub}</span></span>
        <ChevronRight size={16} className="text-ink-4 transition-transform group-hover:translate-x-0.5" />
      </button>
    </li>
  )
}

function QueueRow({ a, highlight, onStart, onArrive, onOpen }: { a: Appointment; highlight?: boolean; onStart?: () => void; onArrive?: () => void; onOpen: () => void }) {
  const { patients, clinic } = useApp()
  const p = patients.find((x) => x.id === a.patientId)
  const physio = clinic.type === 'physio'
  if (!p) return null // the row can still be animating out after its patient was removed
  return (
    <motion.li layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -30 }} transition={soft}
      className={clsx('flex flex-wrap sm:flex-nowrap items-center gap-3 px-3 py-3 rounded-[18px] transition-colors', highlight ? 'bg-accent/[.07]' : 'hover:bg-ink/[.03]')}>
      <span className="num text-[13px] font-bold text-accent-ink w-11 text-center">{a.token}</span>
      <button type="button" onClick={onOpen} className="flex items-center gap-3 flex-1 min-w-[180px] text-left">
        <Avatar name={p.name} size={42} tone={a.status === 'done' ? 'grey' : 'accent'} />
        <span className="min-w-0">
          <span className="block text-[14.5px] font-semibold truncate">{p.name} <span className="font-normal text-ink-3">{ageShort(p)} {p.sex}</span></span>
          <span className="block text-[12.5px] text-ink-3 truncate">{a.self && a.status === 'arrived' && <span className="inline-flex items-center gap-1 mr-1.5 px-1.5 rounded-full bg-accent/[.12] text-accent-ink font-semibold text-[11px] align-[1px]"><QrCode size={10} />Checked in by QR</span>}{a.note ? `“${a.note}”` : reasonFor(p, clinic.type)}{physio && p.pkg ? ` · ${a.status === 'done' ? p.pkg.used : p.pkg.used + 1} of ${p.pkg.total}` : ''}</span>
        </span>
      </button>
      {a.status === 'in-session' && a.startedAt
        ? <span className="hidden md:flex items-center gap-1.5 text-[12.5px] font-semibold text-accent-ink w-[64px] num" title={`Started ${a.time}`}><Timer size={13} /><Running since={a.startedAt} short /></span>
        : <span className="hidden md:flex items-center gap-1.5 text-[12.5px] text-ink-3 w-[64px] num"><Clock size={13} />{a.time}</span>}
      <span className="w-[92px] hidden sm:block">
        {a.status === 'arrived' && <Badge tone="warn">Waiting</Badge>}
        {a.status === 'booked' && <Badge>{a.kind}</Badge>}
        {a.status === 'done' && <Badge tone="good">Done</Badge>}
        {a.status === 'in-session' && <Badge tone="accent">In {physio ? 'session' : 'visit'}</Badge>}
      </span>
      <span className="ml-auto flex gap-2">
        {a.status === 'arrived' && onStart && <Button size="sm" variant={highlight ? 'hero' : 'secondary'} onClick={onStart}><Play size={14} />Start</Button>}
        {a.status === 'in-session' && onStart && <Button size="sm" variant="secondary" onClick={onStart}>Continue<ArrowRight size={14} /></Button>}
        {a.status === 'booked' && onArrive && <Button size="sm" onClick={onArrive}><UserCheck size={14} />Arrived</Button>}
      </span>
    </motion.li>
  )
}

/** Ticks every second; one timer for the whole page. */
function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t) }, [ms])
  return now
}
const clock = (sec: number) => {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), x = sec % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}`
}
function Running({ since, short }: { since: string; short?: boolean }) {
  const now = useNow(short ? 15000 : 1000)
  const sec = Math.max(0, Math.floor((now - Date.parse(since)) / 1000))
  return <>{short ? `${Math.floor(sec / 60)} min` : clock(sec)}</>
}

const initials = (name: string) => name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()

/** The top of Today: everyone in session with a live clock, and who is next. */
function NowPanel({ live, next, desk, onOpen, onArrive }: { live: Appointment[]; next?: Appointment; desk: boolean; onOpen: (a: Appointment) => void; onArrive: (a: Appointment) => void }) {
  const { patients, clinic } = useApp()
  const now = useNow()
  const physio = clinic.type === 'physio'
  const word = CLINIC_TYPES[clinic.type].visitWord
  const sorted = [...live].sort((a, b) => (a.startedAt ?? '').localeCompare(b.startedAt ?? ''))
  const nextP = next ? patients.find((p) => p.id === next.patientId) : undefined
  const split = live.length > 0 && !!nextP
  return (
    <section aria-label={live.length ? `In ${word} now` : 'Next up'} className="relative overflow-hidden rounded-[28px] grad text-white shadow-glow">
      <svg className="absolute -right-16 -bottom-24 w-[380px] opacity-[.14] pointer-events-none" viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="90" fill="none" stroke="white" strokeWidth="18" /><circle cx="100" cy="100" r="54" fill="none" stroke="white" strokeWidth="10" /></svg>
      <div className={clsx('relative grid', split && 'lg:grid-cols-[minmax(0,1fr)_330px]')}>
        {live.length > 0 && (
          <div className="p-5 sm:p-6">
            <div className="flex items-center gap-2 text-[15px] font-semibold">
              <span className="relative flex w-2 h-2"><span className="absolute inset-0 rounded-full bg-white animate-ping" /><span className="relative w-2 h-2 rounded-full bg-white" /></span>
              In {word} now<span className="ml-1 inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-full bg-white/20 text-[13px]">{live.length}</span>
            </div>
            <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(270px,1fr))] gap-3">
              <AnimatePresence initial={false}>
                {sorted.map((a) => {
                  const p = patients.find((x) => x.id === a.patientId)
                  if (!p) return null
                  const sec = a.startedAt ? Math.max(0, Math.floor((now - Date.parse(a.startedAt)) / 1000)) : 0
                  const mins = a.mins || 30
                  const over = !!a.startedAt && sec > mins * 60
                  return (
                    <motion.li key={a.id} layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}
                      className={clsx('rounded-[20px] p-3.5 pr-4 flex items-center gap-3.5 ring-1', over ? 'bg-[#422006]/30 ring-[#fcd34d]/50' : 'bg-white/[.13] ring-white/15')}>
                      <Ring value={sec / (mins * 60)} size={62} stroke={5} track="rgb(255 255 255 / .22)" color={over ? '#fcd34d' : '#ffffff'}>
                        <span className="w-[46px] h-[46px] rounded-full bg-white/20 flex items-center justify-center text-[15px] font-bold">{initials(p.name)}</span>
                      </Ring>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-[14.5px] font-semibold"><span className="truncate">{p.name}</span>{p.precaution && <AlertTriangle size={14} className="shrink-0 text-[#fcd34d]" aria-label="Precaution" />}</div>
                        <div className={clsx('text-[28px] font-bold leading-[1.05] tracking-[-0.04em] num', over && 'text-[#fde68a]')} aria-label={`${Math.floor(sec / 60)} minutes in ${word}`}>{a.startedAt ? clock(sec) : '--:--'}</div>
                        <div className="text-[12px] opacity-80 truncate">{over ? `${Math.floor(sec / 60 - mins)} min over the ${mins}` : `of ${mins} min`}{a.token ? ` · ${a.token}` : ''}{physio && p.pkg ? ` · ${p.pkg.used + 1} of ${p.pkg.total}` : ''}</div>
                      </div>
                      {!desk && <button type="button" onClick={() => onOpen(a)} aria-label={`Continue ${p.name}`} className="shrink-0 h-10 px-4 rounded-[13px] bg-white text-[#0e1815] text-[13.5px] font-semibold shadow-pop hover:scale-[1.03] active:scale-[.97] transition-transform">Continue</button>}
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ul>
          </div>
        )}
        {next && nextP && <NextUp a={next} p={nextP} compact={split} desk={desk} onStart={() => onOpen(next)} onArrive={() => onArrive(next)} />}
      </div>
    </section>
  )
}

function NextUp({ a, p, compact, desk, onStart, onArrive }: { a: Appointment; p: Patient; compact: boolean; desk: boolean; onStart: () => void; onArrive: () => void }) {
  const { clinic } = useApp()
  const physio = clinic.type === 'physio'
  const word = CLINIC_TYPES[clinic.type].visitWord
  const waiting = a.status === 'arrived'
  return (
    <div className={clsx('flex flex-col p-5 sm:p-6', compact ? 'border-t lg:border-t-0 lg:border-l border-white/15 bg-white/[.06]' : 'min-h-[240px]')}>
      <div className="text-[15px] font-semibold">{waiting ? 'Next up, waiting' : `Next booking at ${a.time}`}</div>
      <div className={clsx('flex items-center gap-4', compact ? 'mt-4' : 'mt-5')}>
        {physio && p.pkg ? <Ring value={(p.pkg.used + 1) / p.pkg.total} size={compact ? 58 : 76} stroke={5} track="rgb(255 255 255 / .25)" color="#ffffff"><span className={clsx('rounded-full bg-white/20 flex items-center justify-center font-bold', compact ? 'w-[44px] h-[44px] text-[15px]' : 'w-[60px] h-[60px] text-[20px]')}>{initials(p.name)}</span></Ring>
          : <span className={clsx('rounded-full bg-white/20 flex items-center justify-center font-bold shrink-0', compact ? 'w-[52px] h-[52px] text-[17px]' : 'w-[64px] h-[64px] text-[22px]')}>{initials(p.name)}</span>}
        <div className="min-w-0">
          <div className={clsx('font-bold tracking-[-0.03em] leading-none truncate', compact ? 'text-[22px]' : 'text-[28px] sm:text-[32px]')}>{p.name}</div>
          <div className="text-[13.5px] opacity-85 mt-1.5 truncate">{reasonFor(p, clinic.type)}</div>
        </div>
      </div>
      <div className={clsx('flex flex-wrap items-center gap-2', compact ? 'mt-4' : 'mt-auto pt-6')}>
        <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-white/15 text-[12.5px] font-semibold"><Clock size={13} />{a.time}{a.token ? ` · ${a.token}` : ''}</span>
        {physio && p.pkg && <span className="inline-flex items-center h-8 px-3 rounded-full bg-white/15 text-[12.5px] font-semibold">Session {p.pkg.used + 1} of {p.pkg.total}</span>}
        {p.precaution && <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-white/15 text-[12.5px] font-semibold"><AlertTriangle size={13} />Precaution</span>}
        {desk && waiting ? (
          <span className={clsx('inline-flex items-center h-11 px-4 rounded-[14px] bg-white/20 font-semibold text-[14px]', compact ? 'w-full justify-center mt-1' : 'ml-auto')}>Waiting for the {physio ? 'physio' : 'doctor'}</span>
        ) : (
          <button type="button" onClick={waiting ? onStart : onArrive}
            className={clsx('inline-flex items-center justify-center gap-2 h-12 px-5 rounded-[15px] bg-white text-[#0e1815] font-semibold text-[15px] shadow-pop hover:scale-[1.02] active:scale-[.98] transition-transform', compact ? 'w-full mt-1' : 'ml-auto')}>
            {waiting ? <><Play size={16} />Start {word}</> : <><UserCheck size={16} />Mark arrived</>}
          </button>
        )}
      </div>
    </div>
  )
}
