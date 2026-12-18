// Sign-in page: a phone that plays one visit on a loop (patient arrives, the visit, the plan on
// WhatsApp, paid), with captions that follow it. Drawn in code, no video: it costs a few KB and
// starts at once. Specialty tabs switch the story; hovering pauses it.
import { Check, ChevronLeft, Play, Send } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { CLINIC_TYPES } from '../lib/data'
import { SHOW } from './SpecialtyDemos'

type Kind = 'physio' | 'dental' | 'gynae' | 'general'
interface Story { name: string; meta: string; token: string; clinic: string; amount: number; done?: string; msg: string[]; reply: string }
const STORIES: Record<Kind, Story> = {
  physio: { name: 'Meena Iyer', meta: '61 F · Knee pain', token: 'A-03', clinic: 'PhysioMitra Clinic', amount: 800, done: 'Session 4 of 10 done',
    msg: ['Hello Meena, your exercises:', '1. Quad sets · 2 × 10, hold 5s', '2. Straight leg raise · 2 × 10', '3. Heel slides · 2 × 15', 'Next session Thursday, 10:30'], reply: 'Done today ✅ Knee feels much better 🙏' },
  dental: { name: 'Arjun Mehta', meta: '34 M · Tooth pain', token: 'B-07', clinic: 'Smile Dental Care', amount: 3500, done: 'Sitting 1 of 2 done',
    msg: ['Hello Arjun, your Smile plan:', 'Root canal on 36 · 2 sittings', 'Filling on 37', 'Total ₹9,500 · ₹3,500 today', 'Tap to see your teeth and plan'], reply: 'Booked for Saturday 👍 Thank you doctor' },
  gynae: { name: 'Priya Sharma', meta: '29 F · 24 weeks', token: 'C-02', clinic: 'Shakti Women\u2019s Clinic', amount: 600, done: 'Check-up recorded',
    msg: ['Hello Priya, you are 24 weeks today 🤰', 'Baby is the size of a papaya 🍈', 'Next: sugar test this week', 'Your page updates every week'], reply: 'Thank you doctor 🙏 Will book the test' },
  general: { name: 'Rahul Gupta', meta: '42 M · Fever', token: 'A-11', clinic: 'Gupta Family Clinic', amount: 500, done: 'Visit recorded',
    msg: ['Hello Rahul, your prescription:', '1. Paracetamol 650 · 1-0-1 · 3 days', '2. Azithromycin 500 · 1-0-0 · 3 days', 'Tests: CBC, Dengue NS1'], reply: 'Fever is down today 👍' },
}
const STEPS = [
  { title: 'Patient arrives', sub: 'Next up, one tap to start', ms: 2600 },
  { title: 'The visit, on one screen', sub: 'Measure, chart, prescribe', ms: 5200 },
  { title: 'Plan on WhatsApp', sub: 'In English or हिंदी', ms: 4800 },
  { title: 'Paid and recorded', sub: 'UPI, cash or package', ms: 2600 },
]
const initials = (n: string) => n.split(' ').map((w) => w[0]).join('').slice(0, 2)
const vars = (k: Kind) => { const ct = CLINIC_TYPES[k]; return { '--accent': ct.accent, '--accent-ink': ct.accentInk, '--accent-2': ct.accent2, '--surface': '255 255 255', '--ink': '14 24 21' } as React.CSSProperties }

/** A finger tap: a ring that appears where the demo "presses". */
function Tap({ at, delay }: { at: string; delay: number }) {
  return <motion.span aria-hidden="true" className={`absolute w-11 h-11 -ml-[22px] -mt-[22px] rounded-full bg-[#0e1815]/25 ring-2 ring-white pointer-events-none ${at}`}
    initial={{ opacity: 0, scale: 1.6 }} animate={{ opacity: [0, 1, 1, 0], scale: [1.6, 0.8, 0.8, 1.3] }} transition={{ delay, duration: 0.7, times: [0, 0.35, 0.6, 1] }} />
}

function Arrive({ s }: { s: Story }) {
  return (
    <div className="h-full flex flex-col px-3.5 pt-2 gap-3 relative">
      <div className="flex items-center justify-between"><div className="text-[19px] font-bold tracking-[-0.03em]">Today</div><span className="w-7 h-7 rounded-full grad text-white text-[11px] font-bold flex items-center justify-center">Dr</span></div>
      <motion.div initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 }} className="rounded-[20px] grad text-white p-3.5 shadow-glow">
        <div className="text-[11.5px] font-semibold opacity-90">Next up, waiting</div>
        <div className="flex items-center gap-2.5 mt-2.5">
          <span className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center text-[14px] font-bold">{initials(s.name)}</span>
          <div className="min-w-0"><div className="text-[16px] font-bold leading-tight">{s.name}</div><div className="text-[11.5px] opacity-85">{s.meta}</div></div>
        </div>
        <div className="mt-3 h-9 rounded-[12px] bg-white text-[#0e1815] text-[12.5px] font-semibold flex items-center justify-center gap-1.5"><Play size={12} />Start</div>
      </motion.div>
      {[['RV', 'Rohit Verma', '11:00'], ['AK', 'Asha Khan', '11:30'], ['SN', 'Sunil Nair', '12:00']].map(([i, n, t], k) => (
        <motion.div key={n} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 + k * 0.1 }} className="flex items-center gap-2.5 px-1">
          <span className="w-8 h-8 rounded-full bg-[rgb(var(--accent)/.12)] text-[rgb(var(--accent-ink))] text-[11px] font-bold flex items-center justify-center">{i}</span>
          <span className="flex-1 text-[12.5px] font-semibold">{n}</span><span className="text-[11px] text-[#62706b]">{t}</span>
        </motion.div>
      ))}
      <Tap at="left-1/2 top-[183px]" delay={1.7} />
    </div>
  )
}

function Visit({ s, k }: { s: Story; k: Kind }) {
  const [sec, setSec] = useState(0)
  useEffect(() => { const t = setInterval(() => setSec((n) => n + 1), 1000); return () => clearInterval(t) }, [])
  const show = SHOW.find((x) => x.type === k)!
  return (
    <div className="h-full flex flex-col px-3 pt-1 gap-2.5 relative">
      <div className="flex items-center gap-2.5 rounded-[16px] bg-white border border-[#e3e8e6] p-2.5">
        <span className="w-9 h-9 rounded-full bg-[rgb(var(--accent)/.12)] text-[rgb(var(--accent-ink))] text-[12px] font-bold flex items-center justify-center">{initials(s.name)}</span>
        <div className="min-w-0 flex-1"><div className="text-[13.5px] font-bold leading-tight truncate">{s.name}</div><div className="text-[10.5px] text-[#62706b]">{s.meta}</div></div>
        <span className="h-7 px-2 rounded-[9px] bg-[#0e1815] text-white text-[11px] font-bold num flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-[rgb(var(--accent-2))]" />00:{String(sec + 1).padStart(2, '0')}</span>
      </div>
      <div className="rounded-[16px] bg-white border border-[#e3e8e6] p-2.5 overflow-hidden">
        <div className="text-[11.5px] font-semibold mb-1">{show.title}</div>
        <div className="h-[170px] overflow-hidden"><div className="w-[380px] origin-top-left scale-[0.62] [&_svg]:max-h-[240px]">{show.body()}</div></div>
      </div>
      <div className="flex gap-1.5 flex-wrap">{(k === 'physio' ? ['IFT', 'Hot pack', '3 exercises'] : k === 'dental' ? ['RCT 36', 'Filling 37', '2 sittings'] : k === 'gynae' ? ['BP 118/76', 'Wt 64 kg', 'Hb 11.2'] : ['2 medicines', 'CBC', 'Review 3 days']).map((c) => <span key={c} className="h-6 px-2 rounded-full bg-[rgb(var(--accent)/.1)] text-[rgb(var(--accent-ink))] text-[10.5px] font-semibold flex items-center">{c}</span>)}</div>
      <div className="flex flex-col gap-1.5">
        {(k === 'physio' ? ['Quad sets · 2 × 10', 'Straight leg raise · 2 × 10'] : k === 'dental' ? ['Root canal 36 · sitting 1 of 2', 'Next: Saturday, 11:00'] : k === 'gynae' ? ['Sugar test due this week', 'Next check-up in 4 weeks'] : ['Paracetamol 650 · 1-0-1 · 3 days', 'Review in 3 days']).map((x, i) => (
          <motion.div key={x} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.6 + i * 0.5 }} className="flex items-center gap-2 rounded-[11px] bg-white border border-[#e3e8e6] px-2.5 py-2 text-[11.5px] font-semibold">
            <span className="w-4 h-4 rounded-full grad text-white flex items-center justify-center"><Check size={10} strokeWidth={3.4} /></span>{x}
          </motion.div>
        ))}
      </div>
      <div className="mt-auto mb-3 h-10 rounded-[13px] grad text-white text-[13px] font-semibold flex items-center justify-center gap-1.5 shadow-glow"><Send size={13} />Send on WhatsApp</div>
      <Tap at="left-1/2 bottom-[33px]" delay={4.3} />
    </div>
  )
}

function Chat({ s }: { s: Story }) {
  const n = s.msg.length
  return (
    <div className="h-full flex flex-col bg-[#ece8df]">
      <div className="flex items-center gap-2 px-2.5 py-2 bg-[#1f6f5c] text-white">
        <ChevronLeft size={16} /><span className="w-7 h-7 rounded-full bg-white/25 text-[10.5px] font-bold flex items-center justify-center">{initials(s.clinic)}</span>
        <div className="leading-tight"><div className="text-[12.5px] font-semibold">{s.clinic}</div><div className="text-[10px] opacity-80">online</div></div>
      </div>
      <div className="flex-1 flex flex-col gap-1.5 px-2.5 py-3 text-[11.5px] leading-snug">
        <motion.div initial={{ opacity: 0, y: 10, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: 0.25 }} className="self-end max-w-[88%] rounded-[12px] rounded-tr-[4px] bg-[#d6f5cf] px-2.5 py-2 shadow-sm">
          {s.msg.map((l, i) => <motion.div key={l} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 + i * 0.22 }} className={i === 0 ? 'font-semibold mb-0.5' : ''}>{l}</motion.div>)}
          <div className="text-right text-[9.5px] text-[#4b6b62] mt-0.5">10:42 <span className="text-[#2f8fd8]">✓✓</span></div>
        </motion.div>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0] }} transition={{ delay: 0.6 + n * 0.22, duration: 1.3, times: [0, 0.15, 0.85, 1] }} className="self-start rounded-[12px] bg-white px-3 py-2 flex gap-1 shadow-sm" aria-hidden="true">
          {[0, 1, 2].map((d) => <motion.span key={d} className="w-1.5 h-1.5 rounded-full bg-[#8a9692]" animate={{ y: [0, -3, 0] }} transition={{ repeat: Infinity, duration: 0.7, delay: d * 0.15 }} />)}
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 10, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: 1.95 + n * 0.22 }} className="self-start max-w-[85%] rounded-[12px] rounded-tl-[4px] bg-white px-2.5 py-2 shadow-sm">
          {s.reply}<div className="text-right text-[9.5px] text-[#62706b] mt-0.5">10:51</div>
        </motion.div>
      </div>
    </div>
  )
}

function Paid({ s }: { s: Story }) {
  return (
    <div className="h-full flex flex-col items-center justify-center gap-3 px-5 text-center">
      <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 320, damping: 14, delay: 0.1 }} className="w-16 h-16 rounded-full grad text-white flex items-center justify-center shadow-glow"><Check size={30} strokeWidth={3} /></motion.span>
      <div><div className="text-[30px] font-bold tracking-[-0.04em] num">₹{s.amount.toLocaleString('en-IN')}</div><div className="text-[12.5px] text-[#62706b]">paid by UPI</div></div>
      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }} className="rounded-[14px] bg-[rgb(var(--accent)/.1)] text-[rgb(var(--accent-ink))] px-3.5 py-2 text-[12.5px] font-semibold">{s.done}</motion.div>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }} className="text-[11.5px] text-[#62706b]">Reminder for the next visit is set</motion.div>
    </div>
  )
}

function Phone({ k, step }: { k: Kind; step: number }) {
  const s = STORIES[k]
  const screens = [<Arrive s={s} />, <Visit s={s} k={k} />, <Chat s={s} />, <Paid s={s} />]
  return (
    <div style={vars(k)} className="relative w-[286px] h-[588px] rounded-[46px] bg-[#0e1815] p-[10px] shadow-[0_40px_90px_-25px_rgb(0_0_0/.55)] ring-1 ring-white/20" aria-hidden="true">
      <div className="relative w-full h-full rounded-[37px] overflow-hidden bg-[#f6f8f7] text-[#0e1815] flex flex-col">
        <div className="relative h-9 flex items-center justify-between px-6 text-[11px] font-semibold shrink-0">
          <span className="num">10:42</span><span className="absolute left-1/2 -translate-x-1/2 top-2 w-20 h-5 rounded-full bg-[#0e1815]" />
          <span className="flex items-center gap-1"><span className="flex items-end gap-[2px] h-2.5">{[4, 6, 8, 10].map((h) => <i key={h} className="w-[3px] rounded-sm bg-current" style={{ height: h }} />)}</span><i className="w-5 h-2.5 rounded-[3px] border border-current p-[1px]"><i className="block h-full w-3/4 bg-current rounded-[1px]" /></i></span>
        </div>
        <div className="flex-1 min-h-0 relative">
          <AnimatePresence initial={false}>
            <motion.div key={`${k}-${step}`} className="absolute inset-0 bg-[#f6f8f7]" initial={{ opacity: 0, x: 28 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -28 }} transition={{ duration: 0.38, ease: [0.2, 0.8, 0.2, 1] }}>{screens[step]}</motion.div>
          </AnimatePresence>
        </div>
        <div className="h-5 flex items-center justify-center shrink-0"><span className="w-24 h-1 rounded-full bg-[#0e1815]/70" /></div>
      </div>
    </div>
  )
}

const KINDS: Kind[] = ['physio', 'dental', 'gynae', 'general']
const tabName = (k: Kind) => (k === 'general' ? 'Family doctor' : CLINIC_TYPES[k].label.replace(' & obstetrics', ''))

/** Specialty tabs, the four steps as captions, and the phone. */
export default function PhoneDemo({ intro }: { intro?: React.ReactNode }) {
  const still = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const [k, setK] = useState(0)
  const [step, setStep] = useState(still ? 1 : 0)
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (still || paused) return
    const t = setTimeout(() => {
      if (document.hidden) return
      if (step < STEPS.length - 1) setStep(step + 1)
      else { setStep(0); setK((n) => (n + 1) % KINDS.length) }
    }, STEPS[step].ms)
    return () => clearTimeout(t)
  }, [step, k, paused, still])
  const kind = KINDS[k]
  return (
    <div className="w-full grid grid-cols-[minmax(0,1fr)_286px] gap-10" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="flex flex-col gap-6 min-w-0">
        {intro}
        <div className="mt-auto flex flex-col gap-4">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="See a visit in each specialty">
          {KINDS.map((x, i) => (
            <button key={x} type="button" role="tab" aria-selected={i === k} onClick={() => { setK(i); setStep(0) }}
              className={`h-9 px-3.5 rounded-full text-[13px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${i === k ? 'bg-white text-[#0e1815]' : 'bg-white/15 text-white/90 hover:bg-white/25'}`}>{tabName(x)}</button>
          ))}
        </div>
        <ol className="flex flex-col gap-1" aria-label="One visit in Sahaj">
          {STEPS.map((st, i) => {
            const on = i === step
            return (
              <li key={st.title}>
                <button type="button" onClick={() => setStep(i)} aria-current={on ? 'step' : undefined}
                  className={`w-full text-left flex items-start gap-3.5 rounded-[18px] px-3.5 transition-colors ${on ? 'py-3' : 'py-2'} focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${on ? 'bg-white/[.16]' : 'hover:bg-white/[.08]'}`}>
                  <span className={`mt-0.5 w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-[13px] font-bold transition-colors ${on ? 'bg-white text-[#0e1815]' : i < step ? 'bg-white/30 text-white' : 'bg-white/10 text-white/70'}`}>{i < step ? <Check size={14} strokeWidth={3} /> : i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-[16px] font-semibold leading-tight ${on ? 'text-white' : 'text-white/75'}`}>{st.title}</span>
                    {on && <span className="block text-[13px] mt-0.5 text-white/85">{st.sub}</span>}
                    {on && !still && <span className="block mt-2 h-[3px] rounded-full bg-white/20 overflow-hidden"><span key={`${k}-${step}-${paused}`} className="block h-full bg-white rounded-full" style={{ animation: paused ? 'none' : `showcase-fill ${st.ms}ms linear forwards`, width: paused ? '35%' : undefined }} /></span>}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
        </div>
      </div>
      <div className="self-center"><Phone k={kind} step={step} /></div>
    </div>
  )
}
