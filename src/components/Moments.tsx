import { ArrowRight, CheckCheck, ChevronLeft, MoreVertical, Phone, Printer, Receipt, Send } from 'lucide-react'
import { BillSheet, printBill, sendBill } from './Bill'
import { useClinicImage } from './ClinicImages'
import { sendPlan } from '../lib/plan'
import { AnimatePresence, motion } from 'motion/react'
import { useMemo } from 'react'
import { exInfo, FREQ_HI, rupees, type PrescribedExercise } from '../lib/data'
import { useApp } from '../lib/store'
import { ExerciseFigure } from './Figure'
import { Button, Ring, soft } from './ui'

/** What the patient receives: the home programme as a chat message on their phone. */
export function PhonePreview({ name, clinic, exercises, next, lang, phone }: { name: string; clinic: string; exercises: PrescribedExercise[]; next: string; lang: 'en' | 'hi'; phone: string }) {
  const hi = lang === 'hi'
  const time = new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
  return (
    <div className="mx-auto w-full max-w-[330px] rounded-[44px] p-[10px] bg-[#0d1412] shadow-pop ring-1 ring-white/10">
      <div className="rounded-[36px] overflow-hidden bg-[#ECE5DD] dark:bg-[#0b141a] relative">
        <div className="absolute left-1/2 -translate-x-1/2 top-2 w-24 h-6 rounded-full bg-black z-10" />
        <div className="h-[86px] pt-10 px-3 flex items-center gap-2 bg-[#0f6b5c] text-white">
          <ChevronLeft size={20} />
          <span className="w-8 h-8 rounded-full grad flex items-center justify-center text-[11px] font-bold">{clinic.split(' ').map((w) => w[0]).slice(0, 2).join('')}</span>
          <div className="flex-1 leading-tight"><div className="text-[13.5px] font-semibold truncate">{clinic}</div><div className="text-[11px] opacity-80">Business account</div></div>
          <Phone size={17} /><MoreVertical size={17} />
        </div>
        <div className="px-3 py-3 flex flex-col gap-2 min-h-[440px] max-h-[520px] overflow-y-auto scroll-thin text-[#111b21] dark:text-[#e9edef]">
          <div className="self-center text-[10.5px] px-2 py-0.5 rounded-md bg-white/80 dark:bg-[#182229] text-[#54656f] dark:text-[#8696a0]">Today</div>
          <motion.div layout className="self-end max-w-[92%] rounded-[12px] rounded-tr-[4px] bg-[#d9fdd3] dark:bg-[#005c4b] p-2 shadow-sm">
            <div className="rounded-[9px] bg-white/70 dark:bg-black/20 p-2.5">
              <div className="text-[11px] font-semibold text-[#0f6b5c] dark:text-[#7fe0c8]">{hi ? 'घर के व्यायाम' : 'Home exercise plan'}</div>
              <div className="text-[13px] font-semibold mt-0.5">{name}</div>
              <ul className="mt-2 flex flex-col gap-1.5">
                <AnimatePresence initial={false}>
                  {exercises.map((x) => {
                    const e = exInfo(x)
                    return (
                      <motion.li key={x.id} layout initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20, height: 0 }} transition={soft} className="flex gap-2 items-center">
                        <span className="rounded-[8px] bg-white/90 flex-none" style={{ ['--ink' as string]: '14 24 21' }}><ExerciseFigure id={e.id} size={46} /></span>
                        <span className="text-[12px] leading-tight"><b>{hi ? e.hi : e.name}</b><br />{x.sets} × {x.reps}{x.hold ? (hi ? `, ${x.hold} से.` : `, ${x.hold}s hold`) : ''} · {hi ? FREQ_HI[x.freq] : x.freq.toLowerCase()}</span>
                      </motion.li>
                    )
                  })}
                </AnimatePresence>
                {exercises.length === 0 && <li className="text-[12px] opacity-60">{hi ? 'व्यायाम जोड़ें' : 'Add exercises to fill this in'}</li>}
              </ul>
            </div>
            <div className="text-[12.5px] mt-2 px-1 leading-snug">
              {hi ? `अगला सेशन: ${next}. दर्द 5/10 से ज़्यादा हो तो व्यायाम रोकें और ${phone} पर फ़ोन करें।` : `Next session: ${next.toLowerCase()}. Stop and call ${phone} if pain goes above 5/10.`}
              <span className="block mt-1.5 text-[#027eb5] dark:text-[#53bdeb] underline underline-offset-2">{hi ? '▶ व्यायाम चलते हुए चित्रों के साथ देखें' : '▶ Watch your exercises (animated)'}</span>
            </div>
            <div className="flex justify-end items-center gap-1 text-[10px] text-[#667781] dark:text-[#8696a0] mt-0.5">{time}<CheckCheck size={14} className="text-[#53bdeb]" /></div>
          </motion.div>
        </div>
      </div>
    </div>
  )
}

/** Full-screen moment after a session is recorded. */
export function Celebration() {
  const { celebration: c, closeCelebration, appointments, patients, mode } = useApp()
  const next = useMemo(() => {
    const a = appointments.filter((x) => x.status === 'arrived').sort((x, y) => x.time.localeCompare(y.time))[0]
    return a ? patients.find((p) => p.id === a.patientId) : undefined
  }, [appointments, patients])
  const dots = useMemo(() => Array.from({ length: 26 }, (_, i) => ({ a: (i / 26) * Math.PI * 2, d: 120 + (i % 5) * 28, s: 4 + (i % 3) * 2, k: i })), [])
  return (
    <AnimatePresence>
      {c && (
        <motion.div className="fixed inset-0 z-[70] flex items-center justify-center p-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-[rgb(5_10_9/.55)] backdrop-blur-md" />
          <motion.div role="dialog" aria-modal="true" aria-label="Session recorded" initial={{ scale: 0.9, y: 30 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 22 }}
            className="relative w-full max-w-[460px] rounded-[32px] bg-surface border border-line shadow-pop overflow-hidden">
            <div className="relative h-[200px] grad flex items-center justify-center overflow-hidden">
              {dots.map((d) => (
                <motion.span key={d.k} className="absolute rounded-full bg-white" style={{ width: d.s, height: d.s }}
                  initial={{ x: 0, y: 0, opacity: 0 }} animate={{ x: Math.cos(d.a) * d.d, y: Math.sin(d.a) * d.d * 0.6, opacity: [0, 1, 0] }} transition={{ duration: 1.4, delay: 0.25 + (d.k % 6) * 0.03, ease: 'easeOut' }} />
              ))}
              <Ring value={c.total ? (c.used ?? 0) / c.total : 1} size={128} stroke={10} track="rgb(255 255 255 / .25)">
                <motion.svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.5, duration: 0.45 }} />
                </motion.svg>
              </Ring>
            </div>
            <div className="p-6 sm:p-7 flex flex-col gap-5">
              <div>
                <motion.h2 initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="text-[24px] font-bold tracking-[-0.02em]">
                  {c.physio && c.total ? `Session ${c.used} of ${c.total} done` : 'Visit recorded'}
                </motion.h2>
                <p className="text-[14px] text-ink-3 mt-1">{mode === 'app'
                  ? `Saved to ${c.name.split(' ')[0]}'s record${c.paid ? `, with a ${rupees(c.paid)} bill` : ''}.${c.physio ? ` Next session ${c.next.toLowerCase()}.` : ''}`
                  : `${c.name.split(' ')[0]}'s ${c.physio ? 'exercise plan' : 'prescription'}${c.paid ? ` and ${rupees(c.paid)} receipt` : ' and receipt'} went out on WhatsApp. Next ${c.physio ? 'session' : 'visit'} ${c.next.toLowerCase()}; a reminder will go the day before.`}</p>
              </div>
              {c.physio && (
                <div className="grid grid-cols-2 gap-3">
                  <Delta label="Pain" from={c.painFrom} to={c.painTo} unit="/10" better="down" />
                  <Delta label={c.romLabel} from={c.romFrom} to={c.romTo} unit="°" better="up" />
                </div>
              )}
              {mode === 'app' && c.physio && (() => {
                const p = patients.find((x) => x.id === c.patientId)
                return p && p.current.length > 0 ? (
                  <Button variant="secondary" onClick={() => void sendPlan(p, p.current, c.next, p.sessions[p.sessions.length - 1]?.investigations ?? [])}><Send size={16} />Send exercise plan on WhatsApp</Button>
                ) : null
              })()}
              {c.invId && c.paid > 0 && <BillButtons invId={c.invId} />}
              <div className="flex flex-wrap gap-2">
                <Button className="flex-1" onClick={() => closeCelebration('today')}>Back to queue</Button>
                {next && <Button variant="hero" className="flex-[1.4]" onClick={() => closeCelebration('next')}>Start {next.name.split(' ')[0]}<ArrowRight size={17} /></Button>}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function Delta({ label, from, to, unit, better }: { label: string; from?: number; to: number; unit: string; better: 'up' | 'down' }) {
  const d = from == null ? null : to - from
  const good = d != null && (better === 'up' ? d > 0 : d < 0)
  return (
    <div className="rounded-[18px] bg-ink/[.04] p-4">
      <div className="text-[12px] text-ink-3 font-medium truncate">{label}</div>
      <div className="flex items-baseline gap-2 mt-1">
        {from != null && <span className="text-[15px] text-ink-4 line-through num">{from}</span>}
        <span className="text-[26px] font-bold num leading-none">{to}<span className="text-[14px] text-ink-3 font-medium">{unit}</span></span>
      </div>
      {d != null && d !== 0 && <div className={good ? 'text-[12px] font-semibold text-good-ink mt-1' : 'text-[12px] font-semibold text-bad-ink mt-1'}>{good ? 'Better' : 'Worse'} by {Math.abs(d)}{unit === '°' ? '°' : ''}</div>}
    </div>
  )
}

/** After a visit: the bill to the patient on WhatsApp, or on paper. */
function BillButtons({ invId }: { invId: string }) {
  const s = useApp()
  const sig = useClinicImage('signature')
  const logo = useClinicImage('logo')
  const inv = s.invoices.find((i) => i.id === invId)
  const p = inv && s.patients.find((x) => x.id === inv.patientId)
  if (!inv || !p) return null
  return (
    <div className="flex flex-wrap gap-2">
      {p.phone && <Button variant="secondary" className="flex-1" onClick={() => void sendBill(inv)}><Receipt size={16} />Send bill</Button>}
      <Button variant="secondary" className="flex-1" onClick={() => printBill([inv], p.name)}><Printer size={16} />Print bill</Button>
      {/* the sheet the printer copies; kept off screen */}
      <div className="fixed -left-[10000px] top-0 w-[620px]" aria-hidden="true"><BillSheet clinic={s.clinic} patient={{ name: p.name, age: p.age, sex: p.sex, dob: p.dob }} bills={[inv]} sig={sig} logo={logo} /></div>
    </div>
  )
}
