import { ArrowBigUp, ArrowRight, Check, Eye, EyeOff, Lock, MessageCircle, ShieldCheck, WifiOff } from 'lucide-react'
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'motion/react'
import { useEffect, useState, type FormEvent } from 'react'
import { Logo, TypeIcon } from '../components/Art'
import { MouthChart } from '../components/ToothChart'
import { Aurora } from '../components/Shell'
import { Button, Field, Input, Ring } from '../components/ui'
import { CLINIC_TYPES, TYPE_ORDER, type ClinicTypeKey } from '../lib/data'
import type { Chart } from '../lib/dental'
import { useApp } from '../lib/store'
import { whatsappUrl, withDr } from '../lib/util'

/** A goniometer that measures by itself (physiotherapy card on the sign-in page). */
function LiveGoniometer() {
  const deg = useMotionValue(10)
  const [shown, setShown] = useState(10)
  useEffect(() => {
    const c = animate(deg, [10, 118, 64, 132, 10], { duration: 9, repeat: Infinity, ease: 'easeInOut' })
    const off = deg.on('change', (v) => setShown(Math.round(v)))
    return () => { c.stop(); off() }
  }, [deg])
  const R = 120, CX = 170, CY = 40
  const x = useTransform(deg, (d) => CX + R * Math.cos((d * Math.PI) / 180))
  const y = useTransform(deg, (d) => CY + R * Math.sin((d * Math.PI) / 180))
  const arcPath = useTransform(deg, (d) => { const r = 52; const ex = CX + r * Math.cos((d * Math.PI) / 180), ey = CY + r * Math.sin((d * Math.PI) / 180); return `M${CX + r} ${CY} A${r} ${r} 0 0 1 ${ex} ${ey}` })
  const ticks = Array.from({ length: 19 }, (_, i) => i * 10)
  return (
    <div className="relative">
      <svg viewBox="0 0 340 180" className="w-full" aria-hidden="true">
        <path d={`M${CX - R - 8} ${CY} A${R + 8} ${R + 8} 0 0 0 ${CX + R + 8} ${CY}`} fill="rgb(var(--accent) / .06)" stroke="rgb(var(--accent) / .3)" />
        {ticks.map((t) => {
          const a = (t * Math.PI) / 180, big = t % 30 === 0
          return <line key={t} x1={CX + (R + 8) * Math.cos(a)} y1={CY + (R + 8) * Math.sin(a)} x2={CX + (R - (big ? 4 : 0)) * Math.cos(a)} y2={CY + (R - (big ? 4 : 0)) * Math.sin(a)} stroke="rgb(var(--ink))" strokeOpacity={big ? 0.5 : 0.22} strokeWidth={big ? 1.5 : 1} />
        })}
        <rect x={CX - R} y={CY - 10} width={R} height="20" rx="10" fill="rgb(var(--ink) / .12)" />
        <motion.path d={arcPath} fill="none" stroke="rgb(var(--accent))" strokeWidth="8" strokeLinecap="round" opacity=".55" />
        <motion.line x1={CX} y1={CY} x2={x} y2={y} stroke="rgb(var(--accent))" strokeWidth="18" strokeLinecap="round" />
        <circle cx={CX} cy={CY} r="13" fill="white" stroke="rgb(var(--accent))" strokeWidth="3" />
        <motion.circle cx={x} cy={y} r="11" fill="white" stroke="rgb(var(--accent))" strokeWidth="3" />
      </svg>
      <div className="absolute right-1 bottom-0 text-right">
        <div className="text-[44px] font-bold leading-none tracking-[-0.05em] num">{shown}°</div>
        <div className="text-[12px] text-[#62706b] font-medium">knee flexion · live</div>
      </div>
    </div>
  )
}

const DEMO_TEETH: Chart = { 36: { c: 'caries', s: ['O', 'D'] }, 37: { c: 'caries', s: ['O'] }, 46: { c: 'rct' }, 26: { c: 'crown' }, 48: { c: 'extract' }, 15: { c: 'filled', s: ['O'] } }

function PregnancyCard() {
  return (
    <div className="flex items-center gap-5 py-2">
      <Ring value={170 / 280} size={132} stroke={12}><div className="text-center leading-tight"><div className="text-[26px] font-bold num">24w</div><div className="text-[12px] text-[#62706b]">2 days</div></div></Ring>
      <div className="flex flex-col gap-2 text-[14px]">
        <div><div className="text-[12px] text-[#62706b]">EDD</div><div className="text-[19px] font-bold">3 Apr 2027</div></div>
        <div className="text-[#3c4a45]">2nd trimester · G2 P1 L1 A0</div>
        <div className="flex gap-1.5"><span className="px-2.5 py-1 rounded-full text-[12px] font-semibold bg-[rgb(var(--accent)/.1)] text-[rgb(var(--accent-ink))]">BP 118/76</span><span className="px-2.5 py-1 rounded-full text-[12px] font-semibold bg-[rgb(var(--accent)/.1)] text-[rgb(var(--accent-ink))]">Wt 64 kg</span></div>
      </div>
    </div>
  )
}

function RxCard() {
  const lines = [['Paracetamol 650 mg', '1-0-1 · 3 days · After food'], ['Azithromycin 500 mg', '1-0-0 · 3 days']]
  return (
    <div className="flex flex-col gap-2.5 py-1">
      <div className="flex justify-between border-b-2 border-[rgb(var(--accent))] pb-2 text-[12.5px]"><b>Dr. Anil Kumar</b><span className="text-[#62706b]">Fever, sore throat · Viral fever</span></div>
      <div className="font-serif italic text-[26px] text-[rgb(var(--accent))] leading-none">℞</div>
      {lines.map(([a, b], i) => (
        <motion.div key={a} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.35 + i * 0.45 }} className="text-[13.5px]"><b>{i + 1}. {a}</b><div className="text-[#3c4a45]">{b}</div></motion.div>
      ))}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.4 }} className="text-[12.5px] text-[#3c4a45]"><b>Investigations:</b> CBC, Dengue NS1</motion.div>
    </div>
  )
}

const SHOW: { type: ClinicTypeKey; title: string; body: () => React.ReactNode }[] = [
  { type: 'physio', title: 'Range of motion, measured', body: () => <LiveGoniometer /> },
  { type: 'dental', title: 'Tooth chart and Smile plan', body: () => <MouthChart chart={DEMO_TEETH} dentition="adult" planned={['36', '37']} glowOrder={['36', '37']} label="Example tooth chart" /> },
  { type: 'gynae', title: 'Pregnancy dated from the LMP', body: () => <PregnancyCard /> },
  { type: 'general', title: 'Prescriptions in seconds', body: () => <RxCard /> },
]

/** Brand panel: one card per specialty. The active tab fills as a timer; hover or focus pauses it. */
function Showcase() {
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)
  const still = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  useEffect(() => {
    if (still || paused) return
    const t = setTimeout(() => { if (!document.hidden) setI((n) => (n + 1) % SHOW.length) }, 5200)
    return () => clearTimeout(t)
  }, [i, paused, still])
  const cur = SHOW[i], ct = CLINIC_TYPES[cur.type]
  // Each card keeps its own specialty's colours and a light look, whatever the page theme is
  const vars = { '--accent': ct.accent, '--accent-ink': ct.accentInk, '--accent-2': ct.accent2, '--surface': '255 255 255', '--ink': '14 24 21' } as React.CSSProperties
  const others = TYPE_ORDER.filter((k) => !SHOW.some((x) => x.type === k)).map((k) => CLINIC_TYPES[k].label.toLowerCase())
  return (
    <div className="flex flex-col gap-4 w-full max-w-[470px]" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="What Sahaj does for each specialty">
        {SHOW.map((x, k) => {
          const on = k === i
          return (
            <button key={x.type} type="button" role="tab" aria-selected={on} aria-controls="showcase-card" onClick={() => setI(k)}
              className={`relative overflow-hidden h-9 px-3.5 rounded-full text-[13px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${on ? 'bg-white text-[#0e1815]' : 'bg-white/15 text-white/90 hover:bg-white/25'}`}>
              {on && !still && <span key={`${i}-${paused}`} aria-hidden="true" className="absolute left-0 bottom-0 h-[3px] bg-[rgb(var(--accent))]" style={{ animation: paused ? 'none' : 'showcase-fill 5.2s linear forwards', width: paused ? '100%' : undefined, opacity: paused ? 0.35 : 1, ...{ '--accent': ct.accent } as React.CSSProperties }} />}
              <span className="relative">{x.type === 'general' ? 'Family doctor' : CLINIC_TYPES[x.type].label.replace(' & obstetrics', '')}</span>
            </button>
          )
        })}
      </div>
      <div className="relative h-[300px]" id="showcase-card" role="tabpanel" aria-label={cur.title}>
        <AnimatePresence mode="wait">
          <motion.div key={cur.type} style={vars} initial={{ opacity: 0, y: 16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -12, scale: 0.98 }} transition={{ duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
            className="absolute inset-0 rounded-[26px] bg-white text-[#0e1815] shadow-[0_30px_80px_-20px_rgb(0_0_0/.45)] p-5 flex flex-col overflow-hidden">
            <div className="flex items-center gap-2.5 mb-2">
              <span className="w-8 h-8 rounded-[10px] flex items-center justify-center" style={{ background: `rgb(${ct.accent} / .12)`, color: `rgb(${ct.accent})` }}><TypeIcon type={cur.type} size={17} /></span>
              <div className="leading-tight"><div className="text-[12px] font-semibold" style={{ color: `rgb(${ct.accentInk})` }}>{ct.label}</div><div className="text-[14px] font-semibold">{cur.title}</div></div>
            </div>
            <div className="flex-1 min-h-0 flex items-center justify-center [&>*]:w-full [&_svg]:max-h-[220px]">{cur.body()}</div>
          </motion.div>
        </AnimatePresence>
      </div>
      {others.length > 0 && <p className="text-[13px] text-white/80">Also for {others.slice(0, -1).join(', ')}{others.length > 1 ? ' and ' : ''}{others[others.length - 1]}.</p>}
    </div>
  )
}

const FACTS = ['Works on any phone', 'English and हिंदी', 'WhatsApp built in']

/** The sahaj mark: the pulse line in a rounded square. */
function Mark({ light }: { light?: boolean }) {
  return (
    <span className={`w-10 h-10 rounded-[12px] flex items-center justify-center ${light ? 'bg-white/20' : 'grad shadow-glow'}`}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12h4l2-5 4 10 2-5h6" /></svg>
    </span>
  )
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-full grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] relative grain">
      {/* Large screens: the brand panel. The name, written as it is meant, is the picture. */}
      <section className="relative overflow-hidden grad text-white px-12 py-12 hidden lg:flex flex-col gap-10 min-h-screen">
        <span aria-hidden="true" lang="hi" className="absolute -right-8 top-[-0.06em] text-[min(19vw,300px)] font-extrabold leading-none tracking-[-0.02em] text-white/[.12] select-none pointer-events-none" style={{ fontFamily: "'Noto Sans Devanagari', system-ui, sans-serif" }}>सहज</span>
        <div className="relative flex items-center gap-3"><Mark light /><span className="font-bold text-[22px] tracking-[-0.03em]">sahaj</span></div>
        <div className="relative">
          <h1 className="text-[60px] font-bold tracking-[-0.05em] leading-[0.95] [text-wrap:balance]">Your clinic,<br />made simple.</h1>
          <p className="mt-4 text-[17px] text-white/85 max-w-[460px]"><span lang="hi" style={{ fontFamily: "'Noto Sans Devanagari', system-ui, sans-serif" }}>सहज</span> means simple. Visits, prescriptions, bills and reminders on one calm screen, for clinics across India.</p>
          <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[14px] font-semibold text-white/95">
            {FACTS.map((f) => <li key={f} className="flex items-center gap-2"><Check size={16} strokeWidth={2.6} />{f}</li>)}
          </ul>
        </div>
        <div className="relative mt-auto"><Showcase /></div>
      </section>
      <section className="relative flex flex-col min-h-screen lg:min-h-0">
        <Aurora />
        {/* Phones: a slim header, so the form is first */}
        <header className="lg:hidden relative z-10 flex items-center gap-2.5 px-6 pt-6"><Mark /><span className="font-bold text-[20px] tracking-[-0.03em]">sahaj</span></header>
        <div className="relative z-10 flex-1 flex items-center justify-center px-6 py-8 sm:py-14">
          <div className="w-full max-w-[400px]">{children}</div>
        </div>
        {/* Phones: what Sahaj does, after the form */}
        <div className="lg:hidden relative z-10 mx-4 mb-6 rounded-[28px] grad text-white p-5 overflow-hidden">
          <span aria-hidden="true" lang="hi" className="absolute -right-3 -top-8 text-[150px] font-extrabold leading-none text-white/[.1] select-none pointer-events-none" style={{ fontFamily: "'Noto Sans Devanagari', system-ui, sans-serif" }}>सहज</span>
          <h2 className="relative text-[22px] font-bold tracking-[-0.03em] leading-tight">One calm screen for your clinic</h2>
          <p className="relative mt-1 mb-4 text-[14px] text-white/85">{FACTS.join(' · ')}</p>
          <div className="relative"><Showcase /></div>
        </div>
      </section>
    </div>
  )
}

const LAST_EMAIL = 'sahaj.lastEmail'
const readLast = () => { try { return localStorage.getItem(LAST_EMAIL) ?? '' } catch { return '' } }

/** Sahaj's own WhatsApp number (from the admin's payment settings), for password help and demos. */
function useSupport() {
  const [phone, setPhone] = useState('')
  useEffect(() => { fetch('/api/public/contact').then((r) => (r.ok ? r.json() : null)).then((j) => j?.phone && setPhone(j.phone)).catch(() => {}) }, [])
  return phone
}

export function Login() {
  const signIn = useApp((s) => s.signIn)
  const support = useSupport()
  const [remembered, setRemembered] = useState(readLast)
  const [email, setEmail] = useState(remembered)
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [caps, setCaps] = useState(false)
  const [online, setOnline] = useState(() => navigator.onLine !== false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [shake, setShake] = useState(0)
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false)
    window.addEventListener('online', on); window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const who = email.trim().toLowerCase()
    setBusy(true); setErr(null)
    const r = await signIn(who, password)
    setBusy(false)
    if (r) { setErr(r); setShake((n) => n + 1); return }
    try { localStorage.setItem(LAST_EMAIL, who) } catch { /* private browsing */ }
  }
  const notYou = () => { try { localStorage.removeItem(LAST_EMAIL) } catch { /* ignore */ } setRemembered(''); setEmail(''); setPassword(''); setErr(null) }
  const capsFrom = (e: React.KeyboardEvent) => setCaps(e.getModifierState?.('CapsLock') ?? false)
  const help = support ? whatsappUrl(support, `Hi, I've forgotten my Sahaj password.${email.trim() ? ` My login is ${email.trim().toLowerCase()}.` : ''} Please reset it.`) : null
  const demo = support ? whatsappUrl(support, "Hi, I'd like a demo of Sahaj for my clinic.") : null

  return (
    <Frame>
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
        <h2 className="text-[32px] font-bold tracking-[-0.04em] leading-tight">{remembered ? 'Welcome back' : 'Sign in to your clinic'}</h2>
        <p className="text-[15px] text-ink-3 mt-1.5">{remembered ? 'Your password, and you are in.' : 'Use the email and password Sahaj gave you.'}</p>
        <motion.form key={shake} onSubmit={submit} className="mt-7 flex flex-col gap-4" animate={shake ? { x: [0, -10, 10, -6, 6, 0] } : undefined} transition={{ duration: 0.4 }} noValidate>
          {remembered ? (
            <div className="flex items-center gap-3 rounded-[16px] border border-line bg-surface px-3.5 py-3">
              <span className="w-9 h-9 rounded-full grad text-white flex items-center justify-center text-[14px] font-bold uppercase">{remembered[0]}</span>
              <div className="min-w-0 flex-1"><div className="text-[12px] text-ink-3">Signing in as</div><div className="text-[14.5px] font-semibold truncate">{remembered}</div></div>
              <button type="button" onClick={notYou} className="text-[13px] font-semibold text-accent-ink hover:underline shrink-0">Not you?</button>
              <input type="email" autoComplete="username" value={email} readOnly hidden />
            </div>
          ) : (
            <Field label="Email"><Input type="email" autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@clinic.in" required autoFocus /></Field>
          )}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="pw" className="text-[12.5px] font-semibold text-ink-2">Password</label>
              {help ? <a href={help} target="_blank" rel="noopener" className="text-[13px] font-semibold text-accent-ink hover:underline">Forgot password?</a> : null}
            </div>
            <span className="relative block">
              <Input id="pw" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={capsFrom} onKeyUp={capsFrom} className="w-full pr-12" required autoFocus={!!remembered} aria-describedby={caps ? 'caps' : undefined} />
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-1.5 top-1.5 w-9 h-9 rounded-[10px] flex items-center justify-center text-ink-3 hover:bg-ink/[.05]">{show ? <EyeOff size={17} /> : <Eye size={17} />}</button>
            </span>
            {caps && <p id="caps" className="text-[12.5px] font-medium text-warn-ink flex items-center gap-1.5"><ArrowBigUp size={15} />Caps Lock is on</p>}
          </div>
          {!online && <p role="status" className="text-[13.5px] font-medium text-warn-ink bg-warn-bg rounded-[12px] px-3.5 py-2.5 flex items-center gap-2"><WifiOff size={16} />No internet connection. Connect to sign in.</p>}
          {err && <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} role="alert" className="text-[13.5px] font-medium text-bad-ink bg-bad-bg rounded-[12px] px-3.5 py-2.5">{err}</motion.p>}
          <Button type="submit" size="lg" variant="hero" disabled={busy || !email || !password || !online} className="mt-1">
            {busy ? <span className="w-5 h-5 rounded-full border-2 border-white/40 border-t-white animate-spin" /> : <>Sign in<ArrowRight size={18} /></>}
          </Button>
        </motion.form>
        {!help && <p className="mt-5 text-[13px] text-ink-3">Forgot your password? Message your Sahaj contact and we'll reset it.</p>}
        <div className="mt-8 flex items-start gap-3 text-[12.5px] text-ink-3"><ShieldCheck size={18} className="text-accent flex-none" />Your patients' records are private to your clinic. Every view and change is logged.</div>
        {demo && (
          <a href={demo} target="_blank" rel="noopener" className="mt-8 flex items-center gap-3 rounded-[18px] border border-dashed border-line-2 px-4 py-3.5 hover:border-accent hover:bg-accent/[.04] transition-colors">
            <MessageCircle size={20} className="text-accent shrink-0" />
            <span className="text-[13.5px]"><b className="font-semibold">New to Sahaj?</b> <span className="text-ink-3">Book a free demo for your clinic on WhatsApp.</span></span>
          </a>
        )}
      </motion.div>
    </Frame>
  )
}

export function SetPassword() {
  const { setPassword, user, signOut } = useApp()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const strong = next.length >= 10
  const match = next === again && again.length > 0

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!strong || !match || busy) return
    setBusy(true); setErr(null)
    const r = await setPassword(current, next)
    setBusy(false)
    if (r) setErr(r)
  }

  return (
    <Frame>
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
        <span className="w-12 h-12 rounded-[15px] grad text-white flex items-center justify-center shadow-glow"><Lock size={22} /></span>
        <h2 className="mt-5 text-[30px] font-bold tracking-[-0.04em] leading-tight">Set your own password</h2>
        <p className="text-[15px] text-ink-3 mt-1.5">Welcome{user ? `, ${withDr(user.name)}` : ''}. Replace the temporary password you were given with one only you know.</p>
        <form onSubmit={submit} className="mt-7 flex flex-col gap-4">
          <input type="email" autoComplete="username" value={user?.email ?? ''} readOnly hidden />
          <Field label="Temporary password"><Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} autoFocus /></Field>
          <Field label="New password" hint={next ? (strong ? 'Good length.' : `${10 - next.length} more characters`) : 'At least 10 characters. A short sentence works well.'}><Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
          <Field label="New password again" hint={again && !match ? 'These do not match yet.' : undefined}><Input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} /></Field>
          {err && <p role="alert" className="text-[13.5px] font-medium text-bad-ink bg-bad-bg rounded-[12px] px-3.5 py-2.5">{err}</p>}
          <Button type="submit" size="lg" variant="hero" disabled={!strong || !match || !current || busy} className="mt-2">{busy ? 'Saving…' : 'Save and open my clinic'}</Button>
        </form>
        <button type="button" onClick={() => void signOut()} className="mt-5 text-[13px] text-ink-3 hover:text-ink underline">Sign out</button>
      </motion.div>
    </Frame>
  )
}

export function Splash() {
  return (
    <div className="min-h-full flex items-center justify-center">
      <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center gap-4">
        <Logo size={52} />
        <div className="w-28 h-1 rounded-full bg-ink/10 overflow-hidden"><div className="h-full w-1/2 grad rounded-full animate-[shimmer_1.2s_linear_infinite]" style={{ animation: 'slide 1.1s ease-in-out infinite' }} /></div>
      </motion.div>
    </div>
  )
}
