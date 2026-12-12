import clsx from 'clsx'
import { AlertTriangle, ArrowLeft, Check, History, Mic, Plus, Printer, Send, Sparkles, Trash2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { ExerciseGlyph } from '../components/Art'
import { BodyFigure, Goniometer, PainDial } from '../components/Instruments'
import { PhonePreview } from '../components/Moments'
import { Avatar, Badge, Button, Card, CardTitle, Chip, Modal, Ring, Segmented, Sparkline, Stepper, soft } from '../components/ui'
import { CLINIC_TYPES, EXERCISES, EXTRA_CHARGES, FREQ_HI, MODALITIES, REGIONS, rupees, type Invoice, type Region } from '../lib/data'
import { exById, useApp } from '../lib/store'
import { openWhatsApp, reasonFor } from '../lib/util'

const NEXT = ['Tomorrow', 'In 2 days', 'In 3 days', 'Next week']
const NEXT_HI: Record<string, string> = { Tomorrow: 'कल', 'In 2 days': '2 दिन बाद', 'In 3 days': '3 दिन बाद', 'Next week': 'अगले हफ़्ते' }

export function Session() {
  const { draft, clinic } = useApp()
  if (!draft) return null
  return clinic.type === 'physio' ? <PhysioSession /> : <ConsultSession />
}

function useElapsed() {
  const [start] = useState(() => Date.now())
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  const s = Math.floor((now - start) / 1000)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

function PatientStrip() {
  const { draft, patients, go, clinic, appointments } = useApp()
  const p = patients.find((x) => x.id === draft!.patientId)!
  const a = appointments.find((x) => x.id === draft!.apptId)
  const physio = clinic.type === 'physio'
  const elapsed = useElapsed()
  const pkgDone = p.pkg ? (p.pkg.used + 1) / p.pkg.total : 0
  return (
    <div className="flex flex-col gap-3">
      <button type="button" onClick={() => go('today')} className="self-start inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-3 hover:text-ink"><ArrowLeft size={15} />Queue</button>
      <motion.div layoutId={`patient-card-${p.id}`} transition={soft} className="relative overflow-hidden bg-surface border border-line rounded-[26px] shadow-card p-5 sm:p-6 flex flex-wrap items-center gap-5">
        <div className="absolute inset-y-0 left-0 w-1.5 grad" />
        {physio && p.pkg ? (
          <Ring value={pkgDone} size={72} stroke={5}><Avatar name={p.name} size={56} /></Ring>
        ) : <Avatar name={p.name} size={60} />}
        <div className="flex-1 min-w-[220px]">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[26px] font-bold tracking-[-0.03em] leading-none">{p.name}</h1>
            <span className="text-[15px] text-ink-3">{p.age} {p.sex}</span>
            {a?.token && <Badge tone="accent">{a.token}</Badge>}
            {p.abha && <Badge tone="good">ABHA linked</Badge>}
          </div>
          <div className="text-[13.5px] text-ink-3 mt-1.5">{reasonFor(p, clinic.type)}{physio && p.referredBy ? ` · Referred by ${p.referredBy}` : ''}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {physio && (p.pkg
            ? <div className="px-4 py-2.5 rounded-[16px] bg-ink/[.04] leading-tight"><div className="text-[11.5px] text-ink-3 font-medium">Package</div><div className="text-[15px] font-bold num">Session {p.pkg.used + 1}<span className="text-ink-3 font-medium"> / {p.pkg.total}</span></div></div>
            : <Badge tone="warn">No package · pay per session</Badge>)}
          <div className="px-4 py-2.5 rounded-[16px] bg-ink text-on leading-tight min-w-[92px]">
            <div className="text-[11.5px] opacity-70 font-medium flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-accent-2 animate-pulse" />Live</div>
            <div className="text-[15px] font-bold num">{elapsed}</div>
          </div>
          <Button size="sm" variant="ghost" onClick={() => go('patient', p.id)}><History size={15} />History</Button>
        </div>
      </motion.div>
      {p.precaution && (
        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-2.5 px-4 py-3 rounded-[16px] bg-warn-bg text-warn-ink text-[13.5px] font-semibold"><AlertTriangle size={17} />{p.precaution}</motion.div>
      )}
    </div>
  )
}

function PhysioSession() {
  const s = useApp()
  const d = s.draft!
  const p = s.patients.find((x) => x.id === d.patientId)!
  const reg = REGIONS[d.region]
  const last = p.sessions[p.sessions.length - 1]
  const sameRegion = p.region === d.region
  const lastRom = sameRegion ? last?.rom : undefined
  const [lib, setLib] = useState<'suggested' | 'all'>('suggested')
  const [dismissed, setDismissed] = useState(false)
  const [preview, setPreview] = useState<'phone' | 'paper'>('phone')
  const hi = s.lang === 'hi'

  const libList = useMemo(() => EXERCISES.filter((e) => lib === 'all' || e.region === d.region), [lib, d.region])
  const progression = EXERCISES.filter((e) => e.region === d.region && e.level === 2 && !d.exercises.some((x) => x.id === e.id)).slice(0, 2)
  const showAi = s.ai && s.aiPlugins.progression && !dismissed && progression.length > 0 && (d.pain ?? 10) <= 4
  const extras = d.modalities.filter((m) => EXTRA_CHARGES[m])
  const romHistory = sameRegion ? [...p.sessions.map((x) => x.rom), d.rom] : []
  const painHistory = [...p.sessions.map((x) => x.pain), ...(d.pain != null ? [d.pain] : [])]

  const dictate = () => s.updateDraft({ dictated: true, pain: Math.max(0, (last?.pain ?? 6) - 3), rom: (lastRom ?? d.rom) + 15, note: 'Pain much better. Stairs still slightly difficult going down. Walking without a stick at home.' })
  const pickRegion = (r: Region) => s.updateDraft({ region: r, rom: r === p.region ? (last?.rom ?? Math.round(REGIONS[r].normal * 0.5)) : Math.round(REGIONS[r].normal * 0.5) })

  return (
    <div className="flex flex-col gap-5">
      <PatientStrip />
      <div className="grid xl:grid-cols-[minmax(0,1fr)_390px] gap-5 items-start">
        <div className="flex flex-col gap-5">
          <Card>
            <CardTitle sub="Tap where it hurts, then drag the dial"
              right={s.ai && s.aiPlugins.dictation && s.mode === 'demo' && (
                <Button size="sm" variant={d.dictated ? 'secondary' : 'hero'} onClick={dictate}>
                  {d.dictated ? <Check size={15} /> : <Mic size={15} />}{d.dictated ? 'Dictated' : 'Dictate'}
                </Button>
              )}>Assessment</CardTitle>
            <AnimatePresence>
              {d.dictated && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                  <div className="mb-5 rounded-[18px] p-4 text-[14px] leading-relaxed relative overflow-hidden bg-accent/[.06] border border-accent/20">
                    <div className="absolute inset-0 shimmer opacity-60" />
                    <div className="relative flex items-center gap-2 text-[11.5px] font-bold text-accent-ink uppercase tracking-wide mb-1"><span className="flex items-end gap-[2px] h-3">{[6, 10, 4, 12, 7].map((h, i) => <motion.span key={i} className="w-[3px] rounded bg-accent" animate={{ height: [h, 3, h] }} transition={{ duration: 0.8, repeat: 2, delay: i * 0.08 }} style={{ height: h }} />)}</span>Heard</div>
                    <p className="relative">“Dard pehle se kaafi kam hai, seedhiyan utarne mein thodi takleef. Ghar par bina stick ke chal rahi hain.”</p>
                    <p className="relative text-[12.5px] text-ink-3 mt-1">Filled in pain, range and note. Check before saving.</p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            <div className="grid md:grid-cols-[250px_minmax(0,1fr)] gap-6 items-center">
              <BodyFigure value={d.region} pain={d.pain} onPick={pickRegion} past={[p.region]} />
              <div className="flex flex-col gap-4">
                <PainDial value={d.pain} onChange={(v) => s.updateDraft({ pain: v })} previous={last?.pain} />
                {painHistory.length > 1 && (
                  <div className="flex items-center justify-center gap-3 text-[12.5px] text-ink-3"><Sparkline data={painHistory} width={120} height={28} invert />Pain over {painHistory.length} sessions</div>
                )}
              </div>
            </div>
          </Card>

          <Card>
            <CardTitle sub="Drag the moving arm, or use the arrow keys">{reg.rom}</CardTitle>
            <div className="grid lg:grid-cols-[minmax(0,1fr)_200px] gap-6 items-center">
              <Goniometer value={d.rom} onChange={(v) => s.updateDraft({ rom: v })} normal={reg.normal} last={lastRom} label={reg.rom} />
              <div className="flex flex-col gap-3">
                {romHistory.length > 1 && <div className="rounded-[18px] bg-ink/[.04] p-4"><div className="text-[12px] text-ink-3 font-medium mb-2">Trend</div><Sparkline data={romHistory} width={160} height={44} /></div>}
                <div className="flex gap-2">{[-5, 5].map((n) => <Button key={n} size="sm" className="flex-1" onClick={() => s.updateDraft({ rom: Math.max(0, Math.min(reg.normal + 20, d.rom + n)) })}>{n > 0 ? '+' : '−'}5°</Button>)}</div>
              </div>
            </div>
          </Card>

          <Card>
            <CardTitle sub="Extras that are charged show their price">Treatment today</CardTitle>
            <div className="flex flex-wrap gap-2">
              {MODALITIES.map((m) => (
                <Chip key={m} on={d.modalities.includes(m)} onClick={() => s.updateDraft({ modalities: d.modalities.includes(m) ? d.modalities.filter((x) => x !== m) : [...d.modalities, m] })}>
                  {m}{EXTRA_CHARGES[m] ? <span className="ml-1 opacity-70 font-normal">+{rupees(EXTRA_CHARGES[m])}</span> : null}
                </Chip>
              ))}
            </div>
          </Card>

          <Card>
            <CardTitle sub={`${d.exercises.length} in the home programme`}
              right={<Segmented value={lib} onChange={setLib} options={[{ value: 'suggested', label: d.region }, { value: 'all', label: 'All' }]} />}>Exercises</CardTitle>
            <div className="-mx-5 sm:-mx-6 px-5 sm:px-6 flex gap-3 overflow-x-auto scroll-thin pb-3 snap-x">
              {libList.map((e) => {
                const added = d.exercises.some((x) => x.id === e.id)
                return (
                  <motion.button key={e.id} type="button" disabled={added} onClick={() => s.addExercise(e.id)} whileTap={{ scale: 0.95 }}
                    className={clsx('snap-start flex-none w-[148px] text-left p-3 rounded-[18px] border transition-colors', added ? 'border-accent bg-accent/[.06]' : 'border-line bg-surface-2 hover:border-accent/60')}>
                    <div className="flex items-center justify-between"><ExerciseGlyph region={e.region} size={40} />
                      <span className={clsx('w-7 h-7 rounded-full flex items-center justify-center', added ? 'grad text-white' : 'bg-ink/[.06] text-ink-2')}>{added ? <Check size={15} /> : <Plus size={15} />}</span></div>
                    <div className="text-[13.5px] font-semibold mt-3 leading-tight">{e.name}</div>
                    <div className="text-[11.5px] text-ink-3 mt-0.5">Level {e.level} · {e.sets}×{e.reps}</div>
                  </motion.button>
                )
              })}
            </div>
            <AnimatePresence>
              {showAi && (
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }}
                  className="mt-2 mb-4 rounded-[18px] p-[1.5px] grad">
                  <div className="rounded-[16.5px] bg-surface p-4 flex flex-wrap items-center gap-3">
                    <span className="w-9 h-9 rounded-[12px] grad text-white flex items-center justify-center"><Sparkles size={17} /></span>
                    <div className="flex-1 min-w-[220px] text-[13.5px] leading-snug">
                      <span className="font-semibold">Ready to progress.</span> Pain is {d.pain}/10{lastRom != null && d.rom > lastRom ? ` and ${reg.rom.toLowerCase()} is up ${d.rom - lastRom}°` : ''}. Add {progression.map((e) => e.name).join(' and ')}, 2 × 10.
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => setDismissed(true)}>Not now</Button>
                    <Button size="sm" variant="hero" onClick={() => progression.forEach((e) => s.addExercise(e.id))}>Add both</Button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            {d.exercises.length === 0 ? (
              <div className="mt-2 text-[13.5px] text-ink-3 border border-dashed border-line-2 rounded-[18px] p-8 text-center">Tap an exercise above to add it to the home programme.</div>
            ) : (
              <ul className="mt-2 flex flex-col gap-2">
                <AnimatePresence initial={false}>
                  {d.exercises.map((x) => {
                    const e = exById(x.id)
                    return (
                      <motion.li key={x.id} layout initial={{ opacity: 0, y: -12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 40 }} transition={soft}
                        className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3 rounded-[18px] bg-surface-2 border border-line">
                        <div className="flex items-center gap-3 flex-1 min-w-[200px]"><ExerciseGlyph region={e.region} />
                          <div className="min-w-0"><div className="text-[14px] font-semibold">{e.name}</div><div className="text-[12px] text-ink-3 truncate">{e.cue}</div></div></div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Stepper label="sets" value={x.sets} min={1} max={5} onChange={(v) => s.updateExercise(x.id, { sets: v })} unit="sets" w="w-[58px]" />
                          <Stepper label="reps" value={x.reps} min={1} max={30} onChange={(v) => s.updateExercise(x.id, { reps: v })} unit="reps" w="w-[62px]" />
                          {x.hold != null && <Stepper label="hold seconds" value={x.hold} min={3} max={60} step={x.hold >= 10 ? 5 : 1} onChange={(v) => s.updateExercise(x.id, { hold: v })} unit="s" w="w-[44px]" />}
                          <button type="button" onClick={() => s.cycleFreq(x.id)} title="Tap to change how often" className="h-9 px-3 rounded-[12px] bg-accent/[.1] text-accent-ink text-[12.5px] font-semibold hover:bg-accent/[.16]">{x.freq}</button>
                          <button type="button" aria-label={`Remove ${e.name}`} onClick={() => s.removeExercise(x.id)} className="w-9 h-9 rounded-[12px] text-ink-3 hover:bg-bad-bg hover:text-bad-ink flex items-center justify-center"><Trash2 size={16} /></button>
                        </div>
                      </motion.li>
                    )
                  })}
                </AnimatePresence>
              </ul>
            )}
          </Card>

          <Card>
            <CardTitle>Session note</CardTitle>
            <div className="flex flex-wrap gap-2 mb-3">
              {['Tolerated well', 'Swelling reduced', 'Gait improving', 'Pain after exercise', 'Needs more home practice'].map((t) => (
                <Chip key={t} onClick={() => s.updateDraft({ note: (d.note ? d.note.replace(/\.?\s*$/, '. ') : '') + t + '.' })}>+ {t}</Chip>
              ))}
            </div>
            <textarea value={d.note} onChange={(e) => s.updateDraft({ note: e.target.value })} rows={3} placeholder="Anything worth remembering next time"
              className="w-full rounded-[16px] border border-line-2 bg-surface p-4 text-[15px] focus:outline-none focus:border-accent focus:ring-4 focus:ring-accent/15" />
          </Card>
        </div>

        <div className="xl:sticky xl:top-[88px] flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <Segmented value={preview} onChange={setPreview} options={[{ value: 'phone', label: "Patient's phone" }, { value: 'paper', label: 'Printout' }]} />
            <Segmented value={s.lang} onChange={s.setLang} options={[{ value: 'en', label: 'EN' }, { value: 'hi', label: 'हिं' }]} />
          </div>
          <AnimatePresence mode="wait">
            {preview === 'phone' ? (
              <motion.div key="phone" initial={{ opacity: 0, rotateY: -12, y: 10 }} animate={{ opacity: 1, rotateY: 0, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={soft} style={{ perspective: 1000 }}>
                <PhonePreview name={p.name} clinic={s.clinic.name} exercises={d.exercises} next={hi ? NEXT_HI[d.next] : d.next} lang={s.lang} phone={s.clinic.phone} />
              </motion.div>
            ) : (
              <motion.article key="paper" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="print-area bg-white text-[#0e1815] rounded-[10px] shadow-pop p-6 flex flex-col gap-3.5" aria-label="Preview of the printed sheet">
                <div className="flex justify-between gap-3 pb-3 border-b-2 border-[rgb(var(--accent))]">
                  <div><div className="font-bold text-[15px]">{s.clinic.doctor}</div><div className="text-[11.5px] text-[#62706b]">{CLINIC_TYPES.physio.quals} · Reg. {s.clinic.reg}</div></div>
                  <div className="text-right text-[11.5px] text-[#62706b]">{s.clinic.name}{s.clinic.address ? <><br />{s.clinic.address}</> : null}{s.clinic.phone ? <><br />{s.clinic.phone}</> : null}<br />{new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                </div>
                <div className="text-[13px]"><strong>{p.name}</strong>, {p.age} {p.sex} · {hi ? reg.hi : d.region}</div>
                <div className="text-[14px] font-bold" style={{ color: 'rgb(var(--accent-ink))' }}>{hi ? 'घर पर रोज़ ये व्यायाम करें' : 'Do these exercises at home'}</div>
                <ol className="flex flex-col gap-3">
                  {d.exercises.map((x, i) => {
                    const e = exById(x.id)
                    return (
                      <li key={x.id} className="flex gap-3 text-[13px] leading-snug">
                        <ExerciseGlyph region={e.region} size={34} />
                        <div><div className="font-semibold">{i + 1}. {hi ? e.hi : e.name}</div><div>{x.sets} × {x.reps}{x.hold ? (hi ? `, ${x.hold} सेकंड रोकें` : `, hold ${x.hold}s`) : ''} · {hi ? FREQ_HI[x.freq] : x.freq.toLowerCase()}</div><div className="text-[#62706b] text-[12px]">{hi ? e.cueHi : e.cue}</div></div>
                      </li>
                    )
                  })}
                </ol>
                <div className="text-[12.5px] bg-[#fef1e2] text-[#92400e] rounded-lg px-3 py-2">{hi ? 'दर्द 5/10 से ज़्यादा हो तो व्यायाम रोकें और हमें फ़ोन करें।' : 'Stop and call us if pain goes above 5/10.'} {s.clinic.phone}</div>
              </motion.article>
            )}
          </AnimatePresence>
          <div>
            <div className="text-[12.5px] font-semibold text-ink-2 mb-2">Next session</div>
            <div className="flex flex-wrap gap-1.5">{NEXT.map((n) => <Chip key={n} on={d.next === n} onClick={() => s.updateDraft({ next: n })}>{n}</Chip>)}</div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={() => s.mode === 'app' ? openWhatsApp(p.phone, planText(p.name, s.clinic.name, s.clinic.phone, d.exercises, d.next, s.lang)) : s.toast(s.offline ? 'Queued · will send when online' : 'Plan sent on WhatsApp')} disabled={s.mode === 'app' && d.exercises.length === 0}><Send size={16} />WhatsApp</Button>
            <Button onClick={() => { if (s.mode === 'app') { setPreview('paper'); setTimeout(() => window.print(), 450) } else s.toast('Sent to the front-desk printer') }}><Printer size={16} />Print</Button>
          </div>
          <Button size="lg" variant="hero" onClick={() => s.openCheckout(true)} disabled={d.pain == null}>
            Finish session{extras.length ? ` · ${rupees(extras.reduce((a, m) => a + EXTRA_CHARGES[m], 0))} extra` : ''}
          </Button>
          {d.pain == null && <p className="text-[12px] text-ink-3 text-center -mt-2">Set today's pain on the dial to finish.</p>}
        </div>
      </div>
      <Checkout />
    </div>
  )
}

function Checkout() {
  const s = useApp()
  const d = s.draft
  const [mode, setMode] = useState<Invoice['mode']>('UPI')
  const [sell, setSell] = useState<string | null>(null)
  if (!d) return null
  const p = s.patients.find((x) => x.id === d.patientId)!
  const physio = s.clinic.type === 'physio'
  const ct = CLINIC_TYPES[s.clinic.type]
  const pkgActive = p.pkg && p.pkg.used < p.pkg.total
  const lines: { label: string; amount: number; note?: string }[] = []
  if (physio) {
    const k = sell ? s.packages.find((x) => x.id === sell)! : null
    if (k) lines.push({ label: k.name + ' package', amount: k.price })
    if (pkgActive && !k) lines.push({ label: `Session ${p.pkg!.used + 1} of ${p.pkg!.total}`, amount: 0, note: 'From package' })
    else if (k) lines.push({ label: `Session 1 of ${k.sessions}`, amount: 0, note: 'From new package' })
    else lines.push({ label: 'Physiotherapy session', amount: s.fee })
    d.modalities.filter((m) => EXTRA_CHARGES[m]).forEach((m) => lines.push({ label: m, amount: EXTRA_CHARGES[m] }))
  } else lines.push({ label: 'Consultation', amount: ct.fee })
  const total = lines.reduce((a, b) => a + b.amount, 0)

  return (
    <Modal open={s.checkoutOpen} onClose={() => s.openCheckout(false)} title={`Finish ${ct.visitWord} · ${p.name}`}
      footer={<><Button onClick={() => s.openCheckout(false)}>Back</Button><Button variant="hero" onClick={() => s.completeSession(mode, sell ?? undefined)}>{total > 0 ? `Mark ${rupees(total)} paid` : 'Record session'}</Button></>}>
      <div className="flex flex-col gap-5">
        {physio && !pkgActive && (
          <div>
            <div className="text-[13px] font-semibold mb-2">{p.pkg ? 'Package finished. Renew?' : 'No package yet. Offer one?'}</div>
            <div className="grid gap-2">
              {[null, ...s.packages.map((k) => k.id)].map((id) => {
                const k = id ? s.packages.find((x) => x.id === id)! : null
                const on = sell === id
                return (
                  <button key={id ?? 'none'} type="button" aria-pressed={on} onClick={() => setSell(id)}
                    className={clsx('flex items-center gap-3 p-3.5 rounded-[16px] border text-left transition-colors', on ? 'border-accent bg-accent/[.06]' : 'border-line-2 hover:border-ink-4')}>
                    <span className={clsx('w-5 h-5 rounded-full border-2 flex items-center justify-center', on ? 'border-accent' : 'border-line-2')}>{on && <span className="w-2.5 h-2.5 rounded-full bg-accent" />}</span>
                    <span className="flex-1 text-[14px] font-medium">{k ? k.name : 'Pay for this session only'}</span>
                    <span className="num text-[14px] font-semibold">{k ? rupees(k.price) : rupees(physio ? s.fee : ct.fee)}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
        <div className="rounded-[20px] bg-ink/[.04] p-5 flex flex-col gap-2">
          {lines.map((l) => (
            <div key={l.label} className="flex justify-between gap-3 text-[14px]"><span>{l.label}{l.note && <span className="text-ink-3"> · {l.note}</span>}</span><span className="num">{l.amount === 0 ? 'Prepaid' : rupees(l.amount)}</span></div>
          ))}
          <div className="flex justify-between border-t border-line-2 pt-2 mt-1 text-[17px] font-bold"><span>Due now</span><span className="num">{rupees(total)}</span></div>
          <div className="text-[12px] text-ink-3">Healthcare services are exempt from GST.</div>
        </div>
        {total > 0 && (
          <div>
            <div className="text-[13px] font-semibold mb-2">Paid by</div>
            <Segmented size="md" value={mode} onChange={setMode} options={[{ value: 'UPI', label: 'UPI' }, { value: 'Cash', label: 'Cash' }, { value: 'Card', label: 'Card' }]} />
          </div>
        )}
        <div className="text-[13px] text-ink-3 flex gap-2"><Check size={16} className="text-accent flex-none" />Receipt{physio ? ', exercise sheet' : ', prescription'} and next-{ct.visitWord} reminder go on WhatsApp to {p.phone}.</div>
      </div>
    </Modal>
  )
}

// ---------- Consult layout for the other clinic types (template preview) ----------

const PATTERNS = ['1-0-1', '1-1-1', '0-0-1', '1-0-0', 'SOS']

function ConsultSession() {
  const s = useApp()
  const d = s.draft!
  const ct = CLINIC_TYPES[s.clinic.type]
  const p = s.patients.find((x) => x.id === d.patientId)!
  const hi = s.lang === 'hi'
  const toggle = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v])
  const sug = ct.meds.find((m) => ct.aiSuggest.includes(m.name.split(' ')[0]))
  const showSug = s.ai && s.aiPlugins.progression && d.dx === ct.dx[0] && sug && !d.meds.some((m) => m.name === sug.name)
  const setMed = (name: string, patch: Partial<{ pattern: string; days: number }>) => s.updateDraft({ meds: d.meds.map((m) => (m.name === name ? { ...m, ...patch } : m)) })

  return (
    <div className="flex flex-col gap-5">
      <PatientStrip />
      <div className="grid xl:grid-cols-[minmax(0,1fr)_380px] gap-5 items-start">
        <div className="flex flex-col gap-5">
          <Card>
            <CardTitle right={s.ai && s.aiPlugins.dictation && s.mode === 'demo' && <Button size="sm" variant={d.dictated ? 'secondary' : 'primary'} onClick={() => s.updateDraft({ dictated: true, complaints: [...new Set([...d.complaints, ...ct.complaints.slice(0, 2)])] })}><Mic size={15} />{d.dictated ? 'Dictated' : 'Dictate'}</Button>}>Complaints</CardTitle>
            <div className="flex flex-wrap gap-2">{ct.complaints.map((c) => <Chip key={c} on={d.complaints.includes(c)} onClick={() => s.updateDraft({ complaints: toggle(d.complaints, c) })}>{c}</Chip>)}</div>
          </Card>
          <Card>
            <CardTitle>Diagnosis</CardTitle>
            <div className="flex flex-wrap gap-2">{ct.dx.map((c) => <Chip key={c} on={d.dx === c} onClick={() => s.updateDraft({ dx: d.dx === c ? '' : c })}>{c}</Chip>)}</div>
          </Card>
          <Card>
            <CardTitle sub="Tap a favourite to add">Medicines</CardTitle>
            <div className="flex flex-wrap gap-2 mb-4">{ct.meds.map((m) => {
              const added = d.meds.some((x) => x.name === m.name)
              return <button key={m.name} type="button" disabled={added} onClick={() => s.updateDraft({ meds: [...d.meds, { ...m }] })} className={clsx('h-9 px-3 rounded-[10px] text-[13px] font-medium border inline-flex items-center gap-1.5', added ? 'bg-accent/10 border-transparent text-accent-ink' : 'bg-surface-2 border-line-2 hover:border-accent')}>{added ? <Check size={14} /> : <Plus size={14} />}{m.name}</button>
            })}</div>
            {showSug && sug && (
              <div className="rise mb-4 rounded-[18px] border border-dashed border-accent p-4 flex flex-wrap items-center gap-3">
                <Sparkles size={18} className="text-accent" /><div className="flex-1 min-w-[200px] text-[13.5px]">{ct.aiSuggest}</div>
                <Button size="sm" variant="primary" onClick={() => s.updateDraft({ meds: [...d.meds, { ...sug }] })}>Add</Button>
              </div>
            )}
            {d.meds.length > 0 && (
              <ul className="border border-line rounded-[18px] divide-y divide-line">
                {d.meds.map((m) => (
                  <li key={m.name} className="flex flex-wrap items-center gap-3 p-3">
                    <span className="flex-1 min-w-[160px] text-[14px] font-semibold">{m.name}</span>
                    <button type="button" onClick={() => setMed(m.name, { pattern: PATTERNS[(PATTERNS.indexOf(m.pattern) + 1) % PATTERNS.length] })} className="h-9 min-w-[64px] px-3 rounded-[10px] border border-accent/50 text-accent-ink num font-semibold text-[13px]">{m.pattern}</button>
                    <Stepper label="days" value={m.days} min={1} max={90} onChange={(v) => setMed(m.name, { days: v })} unit="days" w="w-[64px]" />
                    <button type="button" aria-label={`Remove ${m.name}`} onClick={() => s.updateDraft({ meds: d.meds.filter((x) => x.name !== m.name) })} className="w-9 h-9 rounded-lg text-ink-3 hover:bg-bad-bg hover:text-bad-ink flex items-center justify-center"><Trash2 size={16} /></button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardTitle>Advice</CardTitle>
            <div className="flex flex-wrap gap-2">{ct.advice.map((a) => <Chip key={a.en} on={d.advice.includes(a.en)} onClick={() => s.updateDraft({ advice: toggle(d.advice, a.en) })}>{a.en}</Chip>)}</div>
          </Card>
        </div>
        <div className="xl:sticky xl:top-[88px] flex flex-col gap-3">
          <div className="flex items-center justify-between"><h2 className="text-[15px] font-semibold">Prescription</h2>
            <Segmented value={s.lang} onChange={s.setLang} options={[{ value: 'en', label: 'English' }, { value: 'hi', label: 'हिंदी' }]} /></div>
          <article className="bg-white text-[#0e1815] rounded-[10px] shadow-pop p-6 flex flex-col gap-3">
            <div className="flex justify-between gap-3 border-b-2 border-accent pb-3">
              <div><div className="font-bold text-[15px]">{s.clinic.doctor}</div><div className="text-[11.5px] text-ink-3">{ct.quals} · Reg. {s.clinic.reg}</div></div>
              <div className="text-right text-[11.5px] text-ink-3">{s.clinic.name}<br />{new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
            </div>
            <div className="text-[13px]"><strong>{p.name}</strong>, {p.age} {p.sex}</div>
            <div className="text-[12.5px] text-ink-2"><strong>{hi ? 'शिकायत' : 'Complaints'}:</strong> {d.complaints.join(', ') || '—'}<br /><strong>{hi ? 'निदान' : 'Diagnosis'}:</strong> {d.dx || '—'}</div>
            <div className="font-serif italic text-[24px] text-accent leading-none">℞</div>
            {d.meds.length === 0 && <div className="text-[13px] text-ink-3">Medicines you add will show here.</div>}
            {d.meds.map((m, i) => <div key={m.name} className="text-[13px]"><strong>{i + 1}. {m.name}</strong><br /><span className="text-ink-2">{m.pattern} · {m.days} {hi ? 'दिन' : 'days'}</span></div>)}
            {d.advice.length > 0 && <div className="text-[12.5px]"><strong>{hi ? 'सलाह' : 'Advice'}</strong>{ct.advice.filter((a) => d.advice.includes(a.en)).map((a) => <div key={a.en}>• {hi ? a.hi : a.en}</div>)}</div>}
          </article>
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={() => s.toast('Prescription sent on WhatsApp')}><Send size={16} />WhatsApp</Button>
            <Button onClick={() => s.toast('Sent to the front-desk printer')}><Printer size={16} />Print</Button>
          </div>
          <Button size="lg" variant="hero" onClick={() => s.openCheckout(true)}>Finish visit and bill</Button>
        </div>
      </div>
      <Checkout />
    </div>
  )
}

/** The home programme as a WhatsApp message. */
export function planText(name: string, clinic: string, phone: string, exercises: { id: string; sets: number; reps: number; hold?: number; freq: string }[], next: string, lang: 'en' | 'hi') {
  const hi = lang === 'hi'
  const lines = exercises.map((x, i) => {
    const e = exById(x.id)
    const freq = hi ? FREQ_HI[x.freq as keyof typeof FREQ_HI] : x.freq.toLowerCase()
    const hold = x.hold ? (hi ? `, ${x.hold} सेकंड रोकें` : `, hold ${x.hold}s`) : ''
    return `${i + 1}. *${hi ? e.hi : e.name}*: ${x.sets} × ${x.reps}${hold}, ${freq}\n   ${hi ? e.cueHi : e.cue}`
  })
  return hi
    ? `नमस्ते ${name.split(' ')[0]}, ${clinic} से आपके घर के व्यायाम:\n\n${lines.join('\n')}\n\nअगला सेशन: ${NEXT_HI[next] ?? next}\nदर्द 5/10 से ज़्यादा हो तो व्यायाम रोकें और ${phone} पर फ़ोन करें।`
    : `Hello ${name.split(' ')[0]}, your home exercises from ${clinic}:\n\n${lines.join('\n')}\n\nNext session: ${next.toLowerCase()}\nStop and call ${phone} if pain goes above 5/10.`
}
