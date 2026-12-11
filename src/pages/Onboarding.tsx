import clsx from 'clsx'
import { ArrowLeft, ArrowRight, Check, ImagePlus, Sparkles } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Logo, TypeIcon, TypeScene } from '../components/Art'
import { Aurora } from '../components/Shell'
import { Badge, Button, Field, Input, Ring, Switch, soft, spring } from '../components/ui'
import { CLINIC_TYPES, PACKAGES, TYPE_ORDER, rupees } from '../lib/data'
import { useApp } from '../lib/store'

const STEPS = ['Clinic type', 'Your details', 'Final touches']

export function Onboarding() {
  const { clinic, setType, setClinic, go, aiPlugins, setPlugin, toast } = useApp()
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [logo, setLogo] = useState<string | null>(null)
  const [building, setBuilding] = useState(false)
  const ct = CLINIC_TYPES[clinic.type]
  const physio = clinic.type === 'physio'
  const move = (n: number) => { setDir(n > step ? 1 : -1); setStep(n) }

  return (
    <div className="min-h-full flex flex-col relative grain">
      <Aurora />
      <header className="relative z-10 h-[76px] flex items-center px-5 sm:px-10 gap-3">
        <Logo size={36} /><span className="font-bold text-[20px] tracking-[-0.03em]">sahaj</span>
        <div className="flex-1" />
        <ol className="hidden md:flex items-center gap-1 glass rounded-full p-1 border border-line/80">
          {STEPS.map((s, i) => (
            <li key={s} className={clsx('relative h-9 px-4 rounded-full flex items-center gap-2 text-[13px] font-semibold', i === step ? 'text-white' : i < step ? 'text-ink-2' : 'text-ink-4')}>
              {i === step && <motion.span layoutId="step-pill" transition={spring} className="absolute inset-0 rounded-full grad" />}
              <span className="relative">{i < step ? <Check size={14} /> : i + 1}</span><span className="relative">{s}</span>
            </li>
          ))}
        </ol>
        <span className="md:hidden text-[13px] text-ink-3 font-medium">Step {step + 1} of 3</span>
      </header>

      <div className="relative z-10 flex-1 w-full max-w-[1280px] mx-auto px-5 sm:px-10 py-6 sm:py-10 grid lg:grid-cols-[minmax(0,1fr)_440px] gap-10 items-start">
        <div>
          <AnimatePresence mode="wait" custom={dir}>
            <motion.div key={step} custom={dir} initial={{ opacity: 0, x: dir * 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * -40 }} transition={soft}>
              {step === 0 && (
                <>
                  <h1 className="text-[38px] sm:text-[56px] font-bold tracking-[-0.05em] leading-[0.98] [text-wrap:balance]">What kind of clinic<br />do you <span className="grad-text">run?</span></h1>
                  <p className="mt-4 text-[16px] text-ink-3 max-w-[520px]">Sahaj reshapes its screens, words, colours and suggestions around your speciality. Pick one and watch it change.</p>
                  <div className="mt-8 grid grid-cols-2 xl:grid-cols-3 gap-3">
                    {TYPE_ORDER.map((k, i) => {
                      const t = CLINIC_TYPES[k]; const on = k === clinic.type
                      return (
                        <motion.button key={k} type="button" aria-pressed={on} onClick={() => setType(k)}
                          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ ...soft, delay: i * 0.05 }} whileHover={{ y: -4 }} whileTap={{ scale: 0.97 }}
                          className={clsx('relative text-left p-5 rounded-[24px] min-h-[168px] flex flex-col gap-3 overflow-hidden border transition-shadow', on ? 'border-transparent text-white shadow-pop' : 'bg-surface/80 border-line hover:shadow-card')}>
                          {on && <motion.span layoutId="type-bg" transition={spring} className="absolute inset-0" style={{ background: `linear-gradient(135deg, rgb(${t.accent}), rgb(${t.accent2}))` }} />}
                          <span className="relative flex items-center justify-between">
                            <span className="w-12 h-12 rounded-[16px] flex items-center justify-center" style={on ? { background: 'rgb(255 255 255 / .2)', color: '#fff' } : { background: `rgb(${t.accent} / .1)`, color: `rgb(${t.accent})` }}><TypeIcon type={k} size={25} /></span>
                            {t.ready ? <Badge tone={on ? 'grey' : 'dark'} className={on ? '!bg-white/20 !text-white' : ''}>Ready first</Badge> : <Badge className={on ? '!bg-white/20 !text-white' : ''}>Preview</Badge>}
                          </span>
                          <span className="relative font-bold text-[17px] tracking-[-0.02em]">{t.label}</span>
                          <span className={clsx('relative text-[13px] leading-snug', on ? 'text-white/85' : 'text-ink-3')}>{t.blurb}</span>
                        </motion.button>
                      )
                    })}
                  </div>
                </>
              )}

              {step === 1 && (
                <>
                  <h1 className="text-[38px] sm:text-[52px] font-bold tracking-[-0.05em] leading-[1]">Make it <span className="grad-text">yours</span></h1>
                  <p className="mt-4 text-[16px] text-ink-3 max-w-[540px]">This goes on every {physio ? 'exercise plan' : 'prescription'}, bill and WhatsApp message. Watch the preview update as you type.</p>
                  <form className="mt-8 grid sm:grid-cols-2 gap-4 max-w-[660px]" onSubmit={(e) => e.preventDefault()}>
                    <Field label="Clinic name"><Input value={clinic.name} onChange={(e) => setClinic({ name: e.target.value })} /></Field>
                    <Field label="Your name"><Input value={clinic.doctor} onChange={(e) => setClinic({ doctor: e.target.value })} /></Field>
                    <Field label="City"><Input value={clinic.city} onChange={(e) => setClinic({ city: e.target.value })} /></Field>
                    <Field label="Clinic phone"><Input inputMode="tel" value={clinic.phone} onChange={(e) => setClinic({ phone: e.target.value })} /></Field>
                    <Field label={physio ? 'Council registration number' : 'Medical registration number'}><Input value={clinic.reg} onChange={(e) => setClinic({ reg: e.target.value })} /></Field>
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[12.5px] font-semibold text-ink-2">Logo</span>
                      <label className="h-12 flex items-center gap-3 px-3.5 rounded-[13px] border border-dashed border-line-2 bg-surface cursor-pointer hover:border-accent text-[14px] text-ink-2">
                        {logo ? <img src={logo} alt="" className="w-8 h-8 rounded-lg object-contain" /> : <ImagePlus size={18} className="text-ink-3" />}
                        {logo ? 'Change logo' : 'Upload PNG or JPG'}
                        <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) setLogo(URL.createObjectURL(f)) }} />
                      </label>
                    </div>
                  </form>
                </>
              )}

              {step === 2 && (
                <>
                  <h1 className="text-[38px] sm:text-[52px] font-bold tracking-[-0.05em] leading-[1]">Almost <span className="grad-text">there</span></h1>
                  <p className="mt-4 text-[16px] text-ink-3 max-w-[540px]">Sensible defaults are filled in. Change any of them later in Settings.</p>
                  <div className="mt-8 grid gap-4 max-w-[700px]">
                    {physio && (
                      <div className="bg-surface/90 border border-line rounded-[24px] p-5 shadow-card">
                        <div className="font-semibold">Session packages</div>
                        <div className="text-[13px] text-ink-3 mb-4">Patients buy these up front. Each session counts down by itself.</div>
                        <div className="grid sm:grid-cols-3 gap-3">
                          {PACKAGES.map((p, i) => (
                            <motion.div key={p.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ ...soft, delay: 0.1 + i * 0.07 }} className={clsx('rounded-[18px] p-4', i === 0 ? 'grad text-white shadow-glow' : 'bg-ink/[.04]')}>
                              <div className="text-[13px] font-semibold">{p.name}</div>
                              <div className="num text-[26px] font-bold mt-1 tracking-[-0.03em]">{rupees(p.price)}</div>
                              <div className={clsx('text-[12px]', i === 0 ? 'text-white/80' : 'text-ink-3')}>{rupees(Math.round(p.price / p.sessions))} a session · {p.validityDays} days</div>
                            </motion.div>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="bg-surface/90 border border-line rounded-[24px] p-5 shadow-card">
                      <div className="flex items-center gap-2 font-semibold"><Sparkles size={17} className="text-accent" />AI helpers</div>
                      <div className="text-[13px] text-ink-3 mb-2">Optional. AI only suggests; nothing is saved until you accept it.</div>
                      {([
                        ['dictation', 'Dictation in Hindi or English', 'Speak your notes, the form fills itself'],
                        ['progression', physio ? 'Exercise progression' : 'Prescription suggestions', physio ? 'Suggests the next step when pain and movement improve' : 'Learns from your past prescriptions'],
                        ['translate', 'Hindi handouts', 'Writes the patient sheet in Hindi'],
                      ] as const).map(([k, t, s]) => (
                        <div key={k} className="flex items-center gap-3 py-3 border-t border-line first-of-type:border-0">
                          <div className="flex-1"><div className="text-[14px] font-semibold">{t}</div><div className="text-[12.5px] text-ink-3">{s}</div></div>
                          <Switch on={aiPlugins[k]} onChange={(v) => setPlugin(k, v)} label={t} />
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </motion.div>
          </AnimatePresence>

          <div className="mt-10 flex items-center gap-3">
            {step > 0 && <Button size="lg" onClick={() => move(step - 1)}><ArrowLeft size={18} />Back</Button>}
            {step < 2
              ? <Button size="lg" variant="hero" onClick={() => move(step + 1)}>{step === 0 ? `Continue as ${ct.label}` : 'Continue'}<ArrowRight size={18} /></Button>
              : <Button size="lg" variant="hero" onClick={() => setBuilding(true)}>Open my clinic<ArrowRight size={18} /></Button>}
          </div>
        </div>

        <aside className="lg:sticky lg:top-8">
          <MiniPreview logo={logo} />
        </aside>
      </div>

      <AnimatePresence>{building && <Building onDone={() => { setClinic({ onboarded: true }); go('today'); toast(`${clinic.name} is ready`) }} />}</AnimatePresence>
    </div>
  )
}

/** A live, themed miniature of the clinic: changes with the clinic type and the details typed. */
function MiniPreview({ logo }: { logo: string | null }) {
  const { clinic } = useApp()
  const ct = CLINIC_TYPES[clinic.type]
  return (
    <motion.div layout className="rounded-[32px] bg-surface/90 border border-line shadow-pop overflow-hidden">
      <AnimatePresence mode="wait">
        <motion.div key={clinic.type} initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: 0.35 }}>
          <TypeScene type={clinic.type} />
        </motion.div>
      </AnimatePresence>
      <div className="p-5 flex flex-col gap-4">
        <div className="flex items-center gap-3">
          {logo ? <img src={logo} alt="" className="w-11 h-11 rounded-[13px] object-contain bg-white border border-line" /> : <span className="w-11 h-11 rounded-[13px] grad text-white flex items-center justify-center"><TypeIcon type={clinic.type} size={22} /></span>}
          <div className="min-w-0"><div className="font-bold text-[17px] tracking-[-0.02em] truncate">{clinic.name || 'Your clinic'}</div><div className="text-[12.5px] text-ink-3 truncate">{clinic.doctor} · {clinic.city}</div></div>
        </div>
        {/* a slice of the real app, themed */}
        <div className="rounded-[22px] grad text-white p-4 relative overflow-hidden">
          <div className="text-[10.5px] font-semibold uppercase tracking-[.08em] opacity-85">Next up · waiting</div>
          <div className="flex items-center gap-3 mt-2">
            <Ring value={0.4} size={44} stroke={3.5} track="rgb(255 255 255 / .25)"><span className="w-[34px] h-[34px] rounded-full bg-white/20 flex items-center justify-center text-[12px] font-bold">MI</span></Ring>
            <div><div className="font-bold text-[16px] leading-tight">Meena Iyer</div><div className="text-[12px] opacity-85">{clinic.type === 'physio' ? 'Knee rehab · session 4 of 10' : ct.reasons[0]}</div></div>
          </div>
        </div>
        <ul className="flex flex-col gap-2">
          {ct.setup.map((s, i) => (
            <motion.li key={clinic.type + s} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.06 }} className="flex gap-2.5 text-[13.5px] text-ink-2 leading-snug">
              <span className="w-5 h-5 rounded-full grad text-white flex items-center justify-center flex-none mt-px"><Check size={12} strokeWidth={3} /></span>{s}
            </motion.li>
          ))}
        </ul>
      </div>
    </motion.div>
  )
}

function Building({ onDone }: { onDone: () => void }) {
  const { clinic } = useApp()
  const ct = CLINIC_TYPES[clinic.type]
  const items = ['Setting up your queue and calendar', ...ct.setup.slice(0, 3), 'Securing patient data in India']
  const [n, setN] = useState(0)
  useEffect(() => {
    if (n < items.length) { const t = setTimeout(() => setN(n + 1), 420); return () => clearTimeout(t) }
    const t = setTimeout(onDone, 650); return () => clearTimeout(t)
  }, [n, items.length, onDone])
  return (
    <motion.div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-bg/80 backdrop-blur-xl" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="w-full max-w-[420px] flex flex-col items-center text-center">
        <Ring value={n / items.length} size={120} stroke={8}><TypeIcon type={clinic.type} size={40} color="rgb(var(--accent))" /></Ring>
        <h2 className="mt-6 text-[26px] font-bold tracking-[-0.03em]">Building {clinic.name}</h2>
        <ul className="mt-6 w-full flex flex-col gap-2.5 text-left">
          {items.map((s, i) => (
            <li key={s} className={clsx('flex items-center gap-3 text-[14px] transition-opacity', i < n ? 'opacity-100' : 'opacity-35')}>
              <span className={clsx('w-6 h-6 rounded-full flex items-center justify-center flex-none transition-colors', i < n ? 'grad text-white' : 'bg-ink/[.08]')}>{i < n && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={spring}><Check size={13} strokeWidth={3} /></motion.span>}</span>{s}
            </li>
          ))}
        </ul>
      </div>
    </motion.div>
  )
}
