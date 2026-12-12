import { ArrowRight, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react'
import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import { useEffect, useState, type FormEvent } from 'react'
import { Logo } from '../components/Art'
import { Aurora } from '../components/Shell'
import { Button, Field, Input } from '../components/ui'
import { useApp } from '../lib/store'
import { withDr } from '../lib/util'

/** Brand panel: a goniometer that measures by itself. */
function LiveGoniometer() {
  const deg = useMotionValue(10)
  const [shown, setShown] = useState(10)
  useEffect(() => {
    const c = animate(deg, [10, 118, 64, 132, 10], { duration: 9, repeat: Infinity, ease: 'easeInOut' })
    const off = deg.on('change', (v) => setShown(Math.round(v)))
    return () => { c.stop(); off() }
  }, [deg])
  const R = 150, CX = 200, CY = 60
  const x = useTransform(deg, (d) => CX + R * Math.cos((d * Math.PI) / 180))
  const y = useTransform(deg, (d) => CY + R * Math.sin((d * Math.PI) / 180))
  const arcPath = useTransform(deg, (d) => { const r = 64; const ex = CX + r * Math.cos((d * Math.PI) / 180), ey = CY + r * Math.sin((d * Math.PI) / 180); return `M${CX + r} ${CY} A${r} ${r} 0 0 1 ${ex} ${ey}` })
  const ticks = Array.from({ length: 19 }, (_, i) => i * 10)
  return (
    <div className="relative">
      <svg viewBox="0 0 400 240" className="w-full max-w-[460px]" aria-hidden="true">
        <path d={`M${CX - R - 10} ${CY} A${R + 10} ${R + 10} 0 0 0 ${CX + R + 10} ${CY}`} fill="rgb(255 255 255 / .07)" stroke="rgb(255 255 255 / .25)" />
        {ticks.map((t) => {
          const a = (t * Math.PI) / 180, big = t % 30 === 0
          return <line key={t} x1={CX + (R + 10) * Math.cos(a)} y1={CY + (R + 10) * Math.sin(a)} x2={CX + (R - (big ? 4 : 0)) * Math.cos(a)} y2={CY + (R - (big ? 4 : 0)) * Math.sin(a)} stroke="white" strokeOpacity={big ? 0.7 : 0.35} strokeWidth={big ? 1.6 : 1} />
        })}
        <rect x={CX - R} y={CY - 12} width={R} height="24" rx="12" fill="rgb(255 255 255 / .22)" />
        <motion.path d={arcPath} fill="none" stroke="white" strokeWidth="9" strokeLinecap="round" opacity=".9" />
        <motion.line x1={CX} y1={CY} x2={x} y2={y} stroke="white" strokeWidth="22" strokeLinecap="round" opacity=".95" />
        <circle cx={CX} cy={CY} r="16" fill="rgb(var(--accent))" stroke="white" strokeWidth="3" />
        <motion.circle cx={x} cy={y} r="14" fill="white" />
      </svg>
      <div className="absolute right-2 bottom-2 text-right">
        <div className="text-[64px] font-bold leading-none tracking-[-0.05em] num">{shown}°</div>
        <div className="text-[13px] opacity-80 font-medium">knee flexion · live</div>
      </div>
    </div>
  )
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-full grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] relative grain">
      <section className="relative overflow-hidden grad text-white px-7 sm:px-12 py-8 sm:py-12 flex flex-col gap-10 min-h-[340px] lg:min-h-screen">
        <svg className="absolute -left-24 -bottom-40 w-[620px] opacity-[.12]" viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="90" fill="none" stroke="white" strokeWidth="14" /><circle cx="100" cy="100" r="56" fill="none" stroke="white" strokeWidth="8" /></svg>
        <div className="relative flex items-center gap-3"><span className="w-10 h-10 rounded-[12px] bg-white/20 flex items-center justify-center"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12h4l2-5 4 10 2-5h6" /></svg></span><span className="font-bold text-[22px] tracking-[-0.03em]">sahaj</span><span className="ml-1 text-[12px] font-semibold px-2.5 py-1 rounded-full bg-white/20">for physiotherapists</span></div>
        <div className="relative mt-auto lg:mt-16">
          <h1 className="text-[40px] sm:text-[60px] font-bold tracking-[-0.05em] leading-[0.95] [text-wrap:balance]">Every session,<br />measured.</h1>
          <p className="mt-4 text-[16px] sm:text-[17px] text-white/85 max-w-[440px]">Pain, range of motion and home exercises in one calm screen. Patients see their progress; you see your whole clinic.</p>
        </div>
        <div className="relative hidden sm:block lg:mt-auto"><LiveGoniometer /></div>
      </section>
      <section className="relative flex items-center justify-center px-6 py-10 sm:py-16">
        <Aurora />
        <div className="relative z-10 w-full max-w-[400px]">{children}</div>
      </section>
    </div>
  )
}

export function Login() {
  const signIn = useApp((s) => s.signIn)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [shake, setShake] = useState(0)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setBusy(true); setErr(null)
    const r = await signIn(email.trim(), password)
    setBusy(false)
    if (r) { setErr(r); setShake((n) => n + 1) }
  }

  return (
    <Frame>
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
        <div className="lg:hidden mb-6"><Logo size={40} /></div>
        <h2 className="text-[32px] font-bold tracking-[-0.04em] leading-tight">Welcome back</h2>
        <p className="text-[15px] text-ink-3 mt-1.5">Sign in to your clinic.</p>
        <motion.form key={shake} onSubmit={submit} className="mt-8 flex flex-col gap-4" animate={shake ? { x: [0, -10, 10, -6, 6, 0] } : undefined} transition={{ duration: 0.4 }} noValidate>
          <Field label="Email"><Input type="email" autoComplete="username" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@clinic.in" required autoFocus /></Field>
          <Field label="Password">
            <span className="relative block">
              <Input type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full pr-12" required />
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-1.5 top-1.5 w-9 h-9 rounded-[10px] flex items-center justify-center text-ink-3 hover:bg-ink/[.05]">{show ? <EyeOff size={17} /> : <Eye size={17} />}</button>
            </span>
          </Field>
          {err && <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} role="alert" className="text-[13.5px] font-medium text-bad-ink bg-bad-bg rounded-[12px] px-3.5 py-2.5">{err}</motion.p>}
          <Button type="submit" size="lg" variant="hero" disabled={busy || !email || !password} className="mt-2">
            {busy ? <span className="w-5 h-5 rounded-full border-2 border-white/40 border-t-white animate-spin" /> : <>Sign in<ArrowRight size={18} /></>}
          </Button>
        </motion.form>
        <p className="mt-6 text-[13px] text-ink-3">Forgot your password? Message your Sahaj contact and we'll reset it.</p>
        <div className="mt-10 flex items-start gap-3 text-[12.5px] text-ink-3"><ShieldCheck size={18} className="text-accent flex-none" />Your patients' records are private to your clinic. Every view and change is logged.</div>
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
