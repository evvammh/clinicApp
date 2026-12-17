import clsx from 'clsx'
import { AlertTriangle, ArrowRight, Timer, CalendarPlus, ChevronRight, Clock, Package, Play, UserCheck, UserPlus, Wallet } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { AnimatedNumber, Avatar, Badge, Button, Card, CardTitle, Empty, Ring, Sparkline, soft } from '../components/ui'
import { CLINIC_TYPES, TODAY, fmtDate, rupees, type Appointment } from '../lib/data'
import { useApp, useRole } from '../lib/store'
import { TomorrowReminders } from '../components/Reminders'
import { SampleBanner } from '../components/SampleBanner'
import { greeting, reasonFor } from '../lib/util'

const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.06 } } }
const item = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0, transition: soft } }

export function Today() {
  const { appointments, patients, invoices, clinic, startSession, markArrived, setBook, setNewPatient, go, mode } = useApp()
  const ct = CLINIC_TYPES[clinic.type]
  const physio = clinic.type === 'physio'
  const { desk } = useRole()
  // An appointment whose patient is gone (removed here or on another device) is skipped, never shown half-empty
  const known = new Set(patients.map((p) => p.id))
  const todays = appointments.filter((a) => a.date === TODAY && known.has(a.patientId)).sort((a, b) => a.time.localeCompare(b.time))
  const pat = (id: string) => patients.find((p) => p.id === id)!
  const inSessionAll = todays.filter((a) => a.status === 'in-session')
  const inSession = inSessionAll[0]
  const waiting = todays.filter((a) => a.status === 'arrived')
  const upcoming = todays.filter((a) => a.status === 'booked')
  const done = todays.filter((a) => a.status === 'done')
  const collected = invoices.filter((i) => i.date === TODAY && i.status === 'paid').reduce((s, i) => s + i.total, 0)
  const dues = invoices.filter((i) => i.status === 'due' && known.has(i.patientId))
  const endingPkgs = patients.filter((p) => p.pkg && p.pkg.total - p.pkg.used <= 2 && p.pkg.used < p.pkg.total)
  const noShows = appointments.filter((a) => a.status === 'no-show' && known.has(a.patientId))
  const { user } = useApp()
  const staffName = mode === 'app' && user && user.role !== 'owner' ? user.name.split(' ')[0] : null
  const firstName = clinic.doctor.replace(/^Dr\.\s*/, '').split(' ')[0]
  // With patients already in session, the next one waiting is what needs starting
  // In-session patients have their own live board above, so the big card shows who is next
  const hero = waiting[0] ?? upcoming[0] ?? (inSessionAll.length ? undefined : inSession)
  const heroP = hero ? pat(hero.patientId) : null
  const prepaid = patients.reduce((s, p) => s + (p.pkg ? p.pkg.total - p.pkg.used : 0), 0)

  return (
    <motion.div className="flex flex-col gap-6" variants={stagger} initial="hidden" animate="show">
      <motion.div variants={item} className="flex flex-wrap items-end justify-between gap-4 pt-2">
        <div>
          <p className="text-[14px] text-ink-3 font-medium">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1 className="text-[34px] sm:text-[44px] font-bold tracking-[-0.045em] leading-[1.02] mt-1">{greeting()}, <span className="grad-text">{staffName ?? `Dr. ${firstName}`}</span></h1>
          <p className="text-[15px] text-ink-3 mt-2">{waiting.length ? `${waiting.length} waiting in the lobby` : 'Nobody waiting right now'}{upcoming[0] ? ` · next booking ${upcoming[0].time}` : ''}</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setNewPatient(true)}><UserPlus size={17} />New patient</Button>
          <Button variant="primary" onClick={() => setBook({})}><CalendarPlus size={17} />Book</Button>
        </div>
      </motion.div>

      <motion.div variants={item}><SampleBanner /></motion.div>

      {inSessionAll.length > 0 && <motion.div variants={item}><LiveBoard list={inSessionAll} desk={desk} onOpen={(a) => startSession(a.id)} /></motion.div>}

      {/* bento */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {hero && heroP ? (
          <motion.div variants={item} layoutId={`patient-card-${heroP.id}`} className="col-span-2 row-span-2 relative overflow-hidden rounded-[28px] grad text-white p-6 sm:p-7 shadow-glow flex flex-col min-h-[260px]">
            <svg className="absolute -right-16 -bottom-24 w-[380px] opacity-[.16]" viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="90" fill="none" stroke="white" strokeWidth="18" /><circle cx="100" cy="100" r="54" fill="none" stroke="white" strokeWidth="10" /></svg>
            <div className="relative flex items-center gap-2 text-[12.5px] font-semibold uppercase tracking-[.08em] opacity-90">
              <span className="relative flex w-2 h-2"><span className="absolute inset-0 rounded-full bg-white animate-ping" /><span className="relative w-2 h-2 rounded-full bg-white" /></span>
              {hero.status === 'in-session' ? `In ${ct.visitWord} now` : hero.status === 'arrived' ? 'Next up · waiting' : 'Next booking'}
            </div>
            <div className="relative flex items-center gap-4 mt-5">
              {physio && heroP.pkg ? <Ring value={(heroP.pkg.used + 1) / heroP.pkg.total} size={76} stroke={5} track="rgb(255 255 255 / .25)"><span className="w-[60px] h-[60px] rounded-full bg-white/20 flex items-center justify-center text-[20px] font-bold">{heroP.name.split(' ').map((w) => w[0]).join('')}</span></Ring>
                : <span className="w-[64px] h-[64px] rounded-full bg-white/20 flex items-center justify-center text-[22px] font-bold">{heroP.name.split(' ').map((w) => w[0]).join('')}</span>}
              <div className="min-w-0">
                <div className="text-[28px] sm:text-[32px] font-bold tracking-[-0.03em] leading-none truncate">{heroP.name}</div>
                <div className="text-[14px] opacity-85 mt-1.5 truncate">{reasonFor(heroP, clinic.type)}</div>
              </div>
            </div>
            <div className="relative mt-auto pt-6 flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-white/15 text-[13px] font-semibold"><Clock size={14} />{hero.time}{hero.token ? ` · ${hero.token}` : ''}</span>
              {physio && heroP.pkg && <span className="inline-flex items-center h-9 px-3 rounded-full bg-white/15 text-[13px] font-semibold">Session {heroP.pkg.used + 1} of {heroP.pkg.total}</span>}
              {heroP.precaution && <span className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-white/15 text-[13px] font-semibold"><AlertTriangle size={14} />Precaution</span>}
              {desk && hero.status !== 'booked' ? (
                <span className="ml-auto inline-flex items-center gap-2 h-12 px-5 rounded-[15px] bg-white/20 font-semibold text-[15px]">{hero.status === 'in-session' ? 'With the physio' : 'Waiting for the physio'}</span>
              ) : (
              <button type="button"
                onClick={() => hero.status === 'in-session' || hero.status === 'arrived' ? startSession(hero.id) : markArrived(hero.id)}
                className="ml-auto inline-flex items-center gap-2 h-12 px-5 rounded-[15px] bg-white text-[#0e1815] font-semibold text-[15px] shadow-pop hover:scale-[1.02] active:scale-[.98] transition-transform">
                {hero.status === 'in-session' ? 'Continue' : hero.status === 'arrived' ? <><Play size={16} />Start {ct.visitWord}</> : <><UserCheck size={16} />Mark arrived</>}<ArrowRight size={16} />
              </button>
              )}
            </div>
          </motion.div>
        ) : (
          <motion.div variants={item} className="col-span-2 row-span-2"><Card className="h-full flex items-center justify-center">{patients.length === 0
            ? (mode === 'app' ? <Welcome name={firstName} clinic={clinic.name} onAdd={() => setNewPatient(true)} /> : <Empty icon={<UserPlus size={24} />} title="Add your first patient" sub="Then start a session straight away, or book one for later." action={<Button variant="hero" onClick={() => setNewPatient(true)}><UserPlus size={16} />New patient</Button>} />)
            : <Empty icon={<UserCheck size={24} />} title={inSessionAll.length ? 'Nobody waiting' : todays.length ? 'Queue is clear' : 'Nothing booked today'} sub={inSessionAll.length ? `${inSessionAll.length} in ${physio ? 'session' : 'visit'} above. A walk-in? Open the patient and start.` : todays.length ? 'Everyone booked for today has been seen.' : 'Walk-in? Open the patient and tap Start session now.'} action={<div className="flex gap-2 justify-center"><Button onClick={() => go('patients')}>Find patient</Button><Button variant="primary" onClick={() => setBook({})}>Book</Button></div>} />}</Card></motion.div>
        )}
        <Tile label={physio ? 'Sessions done' : 'Visits done'}>
          <div className="flex items-center justify-between">
            <div><AnimatedNumber value={done.length} className="text-[40px] font-bold leading-none tracking-[-0.04em]" /><span className="text-ink-3 text-[15px] font-medium"> / {todays.length}</span></div>
            <Ring value={todays.length ? done.length / todays.length : 0} size={54} stroke={6} />
          </div>
        </Tile>
        <Tile label="Collected today">
          <AnimatedNumber value={collected} format={(n) => rupees(Math.round(n))} className="text-[34px] font-bold leading-none tracking-[-0.04em]" />
          <div className="mt-2 flex items-center justify-between text-[12px] text-ink-3"><span>Last 7 days</span><Sparkline data={mode === 'app' ? last7(invoices) : [2400, 3100, 1800, 4200, 3600, 2900, collected || 400]} width={92} height={26} /></div>
        </Tile>
        <Tile label="Waiting now">
          <AnimatedNumber value={waiting.length} className={clsx('text-[40px] font-bold leading-none tracking-[-0.04em]', waiting.length > 2 && 'text-warn-ink')} />
          <div className="mt-2 flex -space-x-1.5">{waiting.slice(0, 5).map((a) => <Avatar key={a.id} name={pat(a.patientId).name} size={30} ring />)}</div>
        </Tile>
        <Tile label={physio ? 'Prepaid sessions left' : 'Follow-ups this week'}>
          <AnimatedNumber value={physio ? prepaid : appointments.filter((a) => a.kind === 'Review').length} className="text-[40px] font-bold leading-none tracking-[-0.04em]" />
          <div className="text-[12px] text-ink-3 mt-2">{physio ? `across ${patients.filter((p) => p.pkg).length} packages` : 'booked'}</div>
        </Tile>
      </div>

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
              {endingPkgs.map((p) => <Attention key={p.id} icon={<Package size={17} />} title={`${p.name}: ${p.pkg!.total - p.pkg!.used} session${p.pkg!.total - p.pkg!.used > 1 ? 's' : ''} left`} sub="Offer to renew the package" onClick={() => go('patient', p.id)} />)}
              {dues.map((i) => <Attention key={i.id} tone="warn" icon={<Wallet size={17} />} title={`${pat(i.patientId).name} owes ${rupees(i.total)}`} sub={`From ${fmtDate(i.date)} · ${i.id}`} onClick={() => go('billing')} />)}
              {noShows.map((a) => <Attention key={a.id} tone="warn" icon={<AlertTriangle size={17} />} title={`${pat(a.patientId).name} missed ${fmtDate(a.date, { weekday: 'short' })}`} sub="Rebook and send a reminder" onClick={() => setBook({ patientId: a.patientId })} />)}
              {endingPkgs.length + dues.length + noShows.length + patients.filter((p) => p.sessions.length && !appointments.some((a) => a.patientId === p.id && a.date >= TODAY)).length === 0 && (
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

function Tile({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <motion.div variants={item} whileHover={{ y: -3 }} transition={soft} className="bg-surface border border-line rounded-[24px] p-5 shadow-card flex flex-col justify-between gap-3 min-h-[124px]">
      <div className="text-[13px] text-ink-3 font-semibold">{label}</div>
      <div>{children}</div>
    </motion.div>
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
          <span className="block text-[14.5px] font-semibold truncate">{p.name} <span className="font-normal text-ink-3">{p.age} {p.sex}</span></span>
          <span className="block text-[12.5px] text-ink-3 truncate">{reasonFor(p, clinic.type)}{physio && p.pkg ? ` · ${a.status === 'done' ? p.pkg.used : p.pkg.used + 1} of ${p.pkg.total}` : ''}</span>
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

/** Everyone in session right now, each with a running clock against the booked length. */
function LiveBoard({ list, desk, onOpen }: { list: Appointment[]; desk: boolean; onOpen: (a: Appointment) => void }) {
  const { patients, clinic } = useApp()
  const now = useNow()
  const physio = clinic.type === 'physio'
  const word = CLINIC_TYPES[clinic.type].visitWord
  const sorted = [...list].sort((a, b) => (a.startedAt ?? '').localeCompare(b.startedAt ?? ''))
  return (
    <section aria-label={`In ${word} now`}>
      <div className="flex items-center gap-2 mb-3 text-[13px] font-semibold uppercase tracking-[.08em] text-ink-2">
        <span className="relative flex w-2 h-2"><span className="absolute inset-0 rounded-full bg-accent animate-ping" /><span className="relative w-2 h-2 rounded-full bg-accent" /></span>
        In {word} now · {list.length}
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(310px,1fr))] gap-4">
        <AnimatePresence initial={false}>
          {sorted.map((a) => {
            const p = patients.find((x) => x.id === a.patientId)
            if (!p) return null
            const sec = a.startedAt ? Math.max(0, Math.floor((now - Date.parse(a.startedAt)) / 1000)) : 0
            const planned = (a.mins || 30) * 60
            const over = a.startedAt && sec > planned
            const pct = Math.min(1, sec / planned)
            return (
              <motion.div key={a.id} layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}
                className={`relative overflow-hidden rounded-[24px] p-5 flex flex-col gap-4 shadow-card border ${over ? 'bg-warn-bg/60 border-[rgb(var(--warn-dot)/.35)]' : 'bg-surface border-line'}`}>
                <div className="absolute inset-y-0 left-0 w-1.5 grad" />
                <div className="flex items-start gap-3">
                  <Avatar name={p.name} size={44} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2"><span className="text-[17px] font-bold tracking-[-0.02em] truncate">{p.name}</span>{a.token && <Badge tone="accent">{a.token}</Badge>}</div>
                    <div className="text-[13px] text-ink-3 truncate">{reasonFor(p, clinic.type)}</div>
                  </div>
                  {p.precaution && <span title={p.precaution} className="text-warn-ink"><AlertTriangle size={17} /></span>}
                </div>
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <div className={`text-[34px] font-bold leading-none tracking-[-0.04em] num ${over ? 'text-warn-ink' : ''}`} aria-label={`${Math.floor(sec / 60)} minutes in ${word}`}>{a.startedAt ? clock(sec) : '--:--'}</div>
                    <div className="text-[12.5px] text-ink-3 mt-1">{over ? `${Math.floor((sec - planned) / 60)} min over the ${a.mins || 30} booked` : `of ${a.mins || 30} min · started ${a.startedAt ? new Date(a.startedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : a.time}`}</div>
                  </div>
                  {desk
                    ? <span className="text-[12.5px] font-semibold text-ink-3">With the {physio ? 'physio' : 'doctor'}</span>
                    : <Button size="sm" variant="primary" onClick={() => onOpen(a)}>Continue<ArrowRight size={14} /></Button>}
                </div>
                <div className="h-1.5 rounded-full bg-ink/[.07] overflow-hidden" aria-hidden="true">
                  <div className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${over ? 'bg-[rgb(var(--warn-dot))]' : 'grad'}`} style={{ width: `${pct * 100}%` }} />
                </div>
                {physio && p.pkg && <div className="-mt-2 text-[12px] text-ink-3">Session {p.pkg.used + 1} of {p.pkg.total}</div>}
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </section>
  )
}
