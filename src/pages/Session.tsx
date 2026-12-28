import clsx from 'clsx'
import { AlertTriangle, ArrowLeft, Check, History, Mic, Plus, Printer, Send, Sparkles, Trash2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { ExerciseFigure } from '../components/Figure'
import { BodyFigure, Goniometer, PainDial } from '../components/Instruments'
import { PhonePreview } from '../components/Moments'
import { Avatar, Badge, Button, Card, CardTitle, Chip, Input, Modal, Ring, Segmented, Select, Sparkline, Stepper, soft, DecimalInput } from '../components/ui'
import { CLINIC_TYPES, customExId, EXERCISES, EXTRA_CHARGES, FREQ_HI, MED_NOTES, MED_PATTERNS, MODALITIES, REGIONS, TESTS, TODAY, obsLine, pregnancyFrom, rupees, type Invoice, type Med, type Obs, type Patient, type Region } from '../lib/data'
import { fmtDate, todayIst } from '../lib/plans'
import { sittingsToday } from '../lib/dental'
import { fileDate, printSheet } from '../lib/print'
import { PayQr, PrintFoot, SheetLogo, useClinicImage } from '../components/ClinicImages'
import { GynaeSessionExtras } from '../components/Gynae'
import { ChronicTrends, ConditionsCard, HealthShare, RepeatRx, Timetable, VitalsCard, timetableText, vitalsLine } from '../components/Chronic'
import { lastHeight } from '../lib/chronic'
import { DoseCalc, PaedsCard, VaxCard } from '../components/Paeds'
import { ageDays, ageShort, ageText } from '../lib/paeds'
import { DentalCard } from '../components/Dental'
import { exById, useApp, useRole } from '../lib/store'
import { sendPlan } from '../lib/plan'
import { openWhatsApp, reasonFor } from '../lib/util'
import { FollowUp, PaperRxCard } from '../components/PaperRx'
import { credentials } from '../lib/util'

const NEXT = ['Tomorrow', 'In 2 days', 'In 3 days', 'Next week']
const NEXT_HI: Record<string, string> = { Tomorrow: 'कल', 'In 2 days': '2 दिन बाद', 'In 3 days': '3 दिन बाद', 'Next week': 'अगले हफ़्ते' }

export function Session() {
  const { draft, clinic } = useApp()
  if (!draft) return null
  // A fresh screen for each patient in session, so nothing carries over when switching
  return clinic.type === 'physio' ? <PhysioSession key={draft.apptId} /> : <ConsultSession key={draft.apptId} />
}

function useElapsed(started?: number) {
  const [start] = useState(() => started ?? Date.now())
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  const s = Math.floor((now - start) / 1000)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

/** Patients in session at the same time: one tap switches, each keeps its own work. */
function InSession() {
  const { draft, parked, patients, startSession, clinic } = useApp()
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t) }, [])
  if (!parked.length) return null
  const all = [draft!, ...parked].sort((a, b) => (a.startedAt ?? 0) - (b.startedAt ?? 0))
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label={`Patients in ${CLINIC_TYPES[clinic.type].visitWord}`}>
      {all.map((d) => {
        const p = patients.find((x) => x.id === d.patientId)
        if (!p) return null
        const on = d.apptId === draft!.apptId
        const min = d.startedAt ? Math.max(0, Math.floor((now - d.startedAt) / 60000)) : null
        return (
          <button key={d.apptId} type="button" role="tab" aria-selected={on} onClick={() => !on && startSession(d.apptId)}
            className={`h-8 pl-1 pr-3 rounded-full inline-flex items-center gap-2 text-[13px] font-semibold border transition-colors ${on ? 'bg-ink text-on border-ink' : 'bg-surface border-line-2 text-ink-2 hover:border-accent'}`}>
            <Avatar name={p.name} size={24} />{p.name.split(' ')[0]}{min !== null && <span className={`font-medium ${on ? 'opacity-70' : 'text-ink-4'}`}>{min} min</span>}
          </button>
        )
      })}
    </div>
  )
}

function PatientStrip() {
  const { draft, patients, go, clinic, appointments } = useApp()
  const p = patients.find((x) => x.id === draft!.patientId)!
  const a = appointments.find((x) => x.id === draft!.apptId)
  const physio = clinic.type === 'physio'
  const elapsed = useElapsed(draft!.startedAt)
  const pkgDone = p.pkg ? (p.pkg.used + 1) / p.pkg.total : 0
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => go('today')} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-3 hover:text-ink mr-2"><ArrowLeft size={15} />Queue</button>
        <InSession />
      </div>
      <motion.div layoutId={`patient-card-${p.id}`} transition={soft} className="relative overflow-hidden bg-surface border border-line rounded-[26px] shadow-card p-5 sm:p-6 flex flex-wrap items-center gap-5">
        <div className="absolute inset-y-0 left-0 w-1.5 grad" />
        {physio && p.pkg ? (
          <Ring value={pkgDone} size={72} stroke={5}><Avatar name={p.name} size={56} /></Ring>
        ) : <Avatar name={p.name} size={60} />}
        <div className="flex-1 min-w-[220px]">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[26px] font-bold tracking-[-0.03em] leading-none">{p.name}</h1>
            <span className="text-[15px] text-ink-3">{ageShort(p)} {p.sex}</span>
            {a?.token && <Badge tone="accent">{a.token}</Badge>}
            {p.abha && <Badge tone="good">ABHA linked</Badge>}
          </div>
          <div className="text-[13.5px] text-ink-3 mt-1.5">{reasonFor(p, clinic.type)}{physio && p.referredBy ? ` · Referred by ${p.referredBy}` : ''}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {physio && (p.pkg
            ? <div className="px-4 py-2.5 rounded-[16px] bg-ink/[.04] leading-tight"><div className="text-[11.5px] text-ink-3 font-medium">Package</div><div className="text-[15px] font-bold num">Session {p.pkg.used + 1}<span className="text-ink-3 font-medium"> / {p.pkg.total}</span></div></div>
            : <Badge tone="warn">No package · pay per session</Badge>)}
          <div className="px-4 py-2.5 rounded-[16px] grad text-white leading-tight min-w-[92px] shadow-card">
            <div className="text-[11.5px] opacity-85 font-medium flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />Live</div>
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
  const logo = useClinicImage('logo')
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
      <PaperRxCard p={p} />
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
              {[...new Set([...MODALITIES, ...(s.clinic.favs?.treatments ?? []), ...d.modalities])].map((m) => (
                <Chip key={m} on={d.modalities.includes(m)} onClick={() => s.updateDraft({ modalities: d.modalities.includes(m) ? d.modalities.filter((x) => x !== m) : [...d.modalities, m] })}>
                  {m}{EXTRA_CHARGES[m] ? <span className="ml-1 opacity-70 font-normal">+{rupees(EXTRA_CHARGES[m])}</span> : null}
                </Chip>
              ))}
            </div>
            <AddBox label="Add a treatment" placeholder="Type a treatment, e.g. Cupping, Kinesio taping" onAdd={(v) => { if (!d.modalities.includes(v)) s.updateDraft({ modalities: [...d.modalities, v] }); s.rememberFav('treatments', v) }} />
          </Card>

          <PhysioTests region={d.region} />

          <Card>
            <CardTitle sub={`${d.exercises.length} in the home programme`}
              right={<Segmented value={lib} onChange={setLib} options={[{ value: 'suggested', label: d.region }, { value: 'all', label: 'All' }]} />}>Exercises</CardTitle>
            <div className="-mx-5 sm:-mx-6 px-5 sm:px-6 flex gap-3 overflow-x-auto [&>*]:shrink-0 scroll-thin pb-3 snap-x">
              {libList.map((e, i) => {
                const added = d.exercises.some((x) => x.id === e.id)
                return (
                  <motion.button key={e.id} type="button" disabled={added} aria-label={added ? `${e.name}, added` : `Add ${e.name}`} onClick={() => s.addExercise(e.id)} whileTap={{ scale: 0.95 }}
                    className={clsx('relative snap-start flex-none w-[168px] text-left p-3 rounded-[18px] border transition-colors', added ? 'border-accent bg-accent/[.06]' : 'border-line bg-surface-2 hover:border-accent/60')}>
                    <span className={clsx('absolute right-2.5 top-2.5 w-7 h-7 rounded-full flex items-center justify-center z-10', added ? 'grad text-white' : 'bg-surface text-ink-2 shadow-card')}>{added ? <Check size={15} /> : <Plus size={15} />}</span>
                    <div className="rounded-[12px] bg-surface -mx-1 -mt-1"><ExerciseFigure id={e.id} size={150} offset={i * 0.17} /></div>
                    <div className="text-[13.5px] font-semibold mt-2 leading-tight">{e.name}</div>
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
            <OwnExercises />
            {d.exercises.length === 0 ? (
              <div className="mt-2 text-[13.5px] text-ink-3 border border-dashed border-line-2 rounded-[18px] p-8 text-center">Tap an exercise above, or type your own, to add it to the home programme.</div>
            ) : (
              <ul className="mt-2 flex flex-col gap-2">
                <AnimatePresence initial={false}>
                  {d.exercises.map((x) => {
                    const e = exById(x.id, x)
                    return (
                      <motion.li key={x.id} layout initial={{ opacity: 0, y: -12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 40 }} transition={soft}
                        className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3 rounded-[18px] bg-surface-2 border border-line">
                        <div className="flex items-center gap-3 flex-1 min-w-[200px]"><span className="rounded-[12px] bg-surface flex-none"><ExerciseFigure id={e.id} size={78} /></span>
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
              <motion.article key="paper" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="print-area bg-white text-[#0e1815] rounded-[10px] shadow-pop p-6 flex flex-col gap-3.5" style={{ ['--ink' as string]: '14 24 21' }} aria-label="Preview of the printed sheet">
                <div className="flex justify-between gap-3 pb-3 border-b-2 border-[rgb(var(--accent))]">
                  <div className="flex flex-col items-start sm:flex-row sm:items-center gap-2 sm:gap-3"><SheetLogo src={logo} size={42} /><div><div className="font-bold text-[15px]">{s.clinic.doctor}</div><div className="text-[11.5px] text-[#62706b]">{credentials(s.mode === 'app' ? s.clinic.quals : CLINIC_TYPES.physio.quals, s.clinic.reg)}</div></div></div>
                  <div className="text-right text-[11.5px] text-[#62706b]">{s.clinic.name}{s.clinic.address ? <><br />{s.clinic.address}</> : null}{s.clinic.phone ? <><br />{s.clinic.phone}</> : null}<br />{new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                </div>
                <div className="text-[13px]"><strong>{p.name}</strong>, {ageShort(p)} {p.sex} · {hi ? reg.hi : d.region}</div>
                <div className="text-[14px] font-bold" style={{ color: 'rgb(var(--accent-ink))' }}>{hi ? 'घर पर रोज़ ये व्यायाम करें' : 'Do these exercises at home'}</div>
                <ol className="flex flex-col gap-3">
                  {d.exercises.map((x, i) => {
                    const e = exById(x.id, x)
                    return (
                      <li key={x.id} className="flex gap-3 text-[13px] leading-snug">
                        <span className="flex flex-none -my-1"><ExerciseFigure id={e.id} frame="a" size={52} /><ExerciseFigure id={e.id} frame="b" size={52} /></span>
                        <div><div className="font-semibold">{i + 1}. {hi ? e.hi : e.name}</div><div>{x.sets} × {x.reps}{x.hold ? (hi ? `, ${x.hold} सेकंड रोकें` : `, hold ${x.hold}s`) : ''} · {hi ? FREQ_HI[x.freq] : x.freq.toLowerCase()}</div><div className="text-[#62706b] text-[12px]">{hi ? e.cueHi : e.cue}</div></div>
                      </li>
                    )
                  })}
                </ol>
                {d.investigations.length > 0 && <div className="text-[12.5px]"><strong>{hi ? 'ये जाँचें करवाएँ' : 'Tests to get done'}</strong>{d.investigations.map((t) => <div key={t}>• {t}</div>)}</div>}
                <div className="text-[12.5px] bg-[#fef1e2] text-[#92400e] rounded-lg px-3 py-2">{hi ? 'दर्द 5/10 से ज़्यादा हो तो व्यायाम रोकें और हमें फ़ोन करें।' : 'Stop and call us if pain goes above 5/10.'} {s.clinic.phone}</div>
                <PrintFoot />
              </motion.article>
            )}
          </AnimatePresence>
          <div>
            <div className="text-[12.5px] font-semibold text-ink-2 mb-2">Next session</div>
            <div className="flex flex-wrap gap-1.5">{NEXT.map((n) => <Chip key={n} on={d.next === n} onClick={() => s.updateDraft({ next: n })}>{n}</Chip>)}</div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={() => s.mode === 'app' ? void sendPlan(p, d.exercises, d.next, d.investigations) : s.toast(s.offline ? 'Queued · will send when online' : 'Plan sent on WhatsApp')} disabled={s.mode === 'app' && d.exercises.length === 0}><Send size={16} />WhatsApp</Button>
            <Button onClick={() => { if (s.mode === 'app') { setPreview('paper'); setTimeout(() => printSheet('.print-area', `Exercise plan - ${p.name} - ${fileDate(TODAY)}`), 150) } else s.toast('Sent to the front-desk printer') }}><Printer size={16} />Print</Button>
          </div>
          <Button size="lg" variant="hero" onClick={() => s.openCheckout(true)} disabled={d.pain == null && !d.rx?.length}>
            Finish session{extras.length ? ` · ${rupees(extras.reduce((a, m) => a + EXTRA_CHARGES[m], 0))} extra` : ''}
          </Button>
          {d.pain == null && !d.rx?.length && <p className="text-[12px] text-ink-3 text-center -mt-2">Set today's pain on the dial, or snap your handwritten notes, to finish.</p>}
        </div>
      </div>
      <Checkout />
    </div>
  )
}

/** At checkout with UPI: the clinic's QR, big enough to scan from across the desk. */
function CheckoutQr({ amount, who }: { amount: number; who: string }) {
  const s = useApp()
  const { owner } = useRole()
  const img = useClinicImage('payqr')
  if (!img && !s.clinic.upi) {
    return owner ? <button type="button" onClick={() => { s.openCheckout(false); s.go('settings') }} className="text-left text-[13px] text-accent-ink font-semibold hover:underline">Add your payment QR in Settings so patients can scan and pay</button> : null
  }
  return (
    <div className="rounded-[20px] border border-line p-4 flex items-center gap-4">
      <div className="rounded-[14px] bg-white p-2 border border-line shrink-0"><PayQr amount={amount} size={150} note={`${who.split(' ')[0]} visit`} /></div>
      <div className="min-w-0">
        <div className="text-[13px] text-ink-3">Patient scans to pay</div>
        <div className="text-[26px] font-bold tracking-[-0.03em] num">{rupees(amount)}</div>
        <div className="text-[12.5px] text-ink-3 mt-1">{img ? 'Ask them to type the amount, then show you the payment screen.' : `Amount is filled in. Paying ${s.clinic.upi}.`}</div>
      </div>
    </div>
  )
}

function Checkout() {
  const s = useApp()
  const d = s.draft
  const [mode, setMode] = useState<Invoice['mode']>('UPI')
  const [sell, setSell] = useState<string | null>(null)
  const [consultPick, setConsult] = useState<boolean | null>(null)
  if (!d) return null
  const p = s.patients.find((x) => x.id === d.patientId)!
  const sittings = s.clinic.type === 'dental' ? sittingsToday(p.tx, d.txDone) : []
  const consult = consultPick ?? sittings.length === 0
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
  } else {
    if (consult) lines.push({ label: 'Consultation', amount: s.fee })
    sittings.forEach((l) => lines.push({ label: l.label, amount: l.amount }))
  }
  const total = lines.reduce((a, b) => a + b.amount, 0)

  return (
    <Modal open={s.checkoutOpen} onClose={() => s.openCheckout(false)} title={`Finish ${ct.visitWord} · ${p.name}`}
      footer={<><Button onClick={() => s.openCheckout(false)}>Back</Button><Button variant="hero" onClick={() => s.completeSession(mode, sell ?? undefined, { consult })}>{total > 0 ? `Mark ${rupees(total)} paid` : `Record ${ct.visitWord}`}</Button></>}>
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
                    <span className="num text-[14px] font-semibold">{k ? rupees(k.price) : rupees(s.fee)}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
        {sittings.length > 0 && (
          <label className="flex items-center gap-2.5 text-[14px] cursor-pointer"><input type="checkbox" className="w-4 h-4 accent-[rgb(var(--accent))]" checked={consult} onChange={(e) => setConsult(e.target.checked)} />Add consultation fee ({rupees(s.fee)})</label>
        )}
        <FollowUp />
        <div className="rounded-[20px] bg-ink/[.04] p-5 flex flex-col gap-2">
          {lines.length === 0 && <div className="text-[14px] text-ink-3">Nothing to charge for this {ct.visitWord}.</div>}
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
        {total > 0 && mode === 'UPI' && <CheckoutQr amount={total} who={p.name} />}
        {s.mode !== 'app'
          ? <div className="text-[13px] text-ink-3 flex gap-2"><Check size={16} className="text-accent flex-none" />Receipt{physio ? ', exercise sheet' : ', prescription'} and next-{ct.visitWord} reminder go on WhatsApp to {p.phone}.</div>
          : s.whatsapp && <div className="text-[13px] text-ink-3 flex gap-2"><Check size={16} className="text-accent flex-none" />Appointment reminders go to {p.phone} on WhatsApp automatically.</div>}
      </div>
    </Modal>
  )
}

// ---------- General visit screen for the other clinic types ----------

/** Built-in choices first, then what this clinic has typed before, then anything already picked. */
function merge(...lists: (string[] | undefined)[]) {
  const seen = new Set<string>(); const out: string[] = []
  for (const l of lists) for (const v of l ?? []) { const k = v.trim().toLowerCase(); if (k && !seen.has(k)) { seen.add(k); out.push(v.trim()) } }
  return out
}

/** A small "type and add" box; Enter adds. */
/** Tests to get done: scans are named for today's body part (X-ray knee), anything else can be typed. */
const IMAGING = new Set(['X-ray', 'MRI', 'CT scan', 'Ultrasound'])
function PhysioTests({ region }: { region: Region }) {
  const s = useApp()
  const d = s.draft!
  const part = region.toLowerCase()
  const base = TESTS.physio.map((t) => (IMAGING.has(t) ? `${t} ${part}` : t))
  const all = [...new Set([...base, ...(s.clinic.favs?.tests ?? []), ...d.investigations])]
  const toggle = (t: string) => s.updateDraft({ investigations: d.investigations.includes(t) ? d.investigations.filter((x) => x !== t) : [...d.investigations, t] })
  return (
    <Card>
      <CardTitle sub={d.investigations.length ? `${d.investigations.length} on the sheet and the WhatsApp plan` : 'Tests to get done before the next session'}>Investigations</CardTitle>
      <div className="flex flex-wrap gap-2">{all.map((t) => <Chip key={t} on={d.investigations.includes(t)} onClick={() => toggle(t)}>{t}</Chip>)}</div>
      <AddBox label="Add an investigation" placeholder="Type a test, e.g. X-ray left knee AP & lateral" onAdd={(v) => { if (!d.investigations.includes(v)) s.updateDraft({ investigations: [...d.investigations, v] }); s.rememberFav('tests', v) }} />
    </Card>
  )
}

/** The doctor's own exercises: typed once, then one tap from the favourites row. */
function OwnExercises() {
  const s = useApp()
  const d = s.draft!
  const favs = s.clinic.favs?.exercises ?? []
  const [open, setOpen] = useState(false)
  const [f, setF] = useState({ name: '', cue: '', sets: 2, reps: 10, hold: '' })
  const add = () => {
    if (!f.name.trim()) return
    const hold = parseInt(f.hold, 10)
    s.addCustomExercise({ name: f.name, cue: f.cue, sets: f.sets, reps: f.reps, hold: Number.isFinite(hold) && hold > 0 ? Math.min(120, hold) : undefined })
    setF({ name: '', cue: '', sets: 2, reps: 10, hold: '' }); setOpen(false)
  }
  return (
    <div className="mt-1 mb-3">
      {favs.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <span className="text-[12.5px] font-semibold text-ink-3 mr-1">Your exercises</span>
          {favs.slice(0, 16).map((x) => {
            const added = d.exercises.some((e) => e.id === customExId(x.name))
            return <Chip key={x.name} on={added} onClick={() => !added && s.addCustomExercise(x)}><span className="inline-flex items-center gap-1">{added ? <Check size={13} /> : <Plus size={13} />}{x.name}</span></Chip>
          })}
        </div>
      )}
      {!open ? (
        <Button size="sm" variant="ghost" onClick={() => setOpen(true)}><Plus size={15} />Type your own exercise</Button>
      ) : (
        <div className="rounded-[18px] border border-line bg-surface-2 p-3.5 flex flex-col gap-2.5">
          <Input autoFocus aria-label="Exercise name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') add() }} placeholder="Exercise name, e.g. Wall push-ups" className="!h-10" />
          <Input aria-label="How to do it" value={f.cue} onChange={(e) => setF({ ...f, cue: e.target.value })} placeholder="How to do it (optional), e.g. Hands on the wall, bend the elbows slowly" className="!h-10" />
          <div className="flex flex-wrap items-center gap-2">
            <Stepper label="sets" value={f.sets} min={1} max={5} onChange={(v) => setF({ ...f, sets: v })} unit="sets" w="w-[58px]" />
            <Stepper label="reps" value={f.reps} min={1} max={30} onChange={(v) => setF({ ...f, reps: v })} unit="reps" w="w-[62px]" />
            <Input aria-label="Hold for, in seconds (optional)" inputMode="numeric" value={f.hold} onChange={(e) => setF({ ...f, hold: e.target.value.replace(/\D/g, '').slice(0, 3) })} placeholder="Hold (s)" className="!h-9 !w-[84px] text-center" />
            <div className="flex-1" />
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button size="sm" variant="primary" onClick={add} disabled={!f.name.trim()}><Plus size={15} />Add exercise</Button>
          </div>
        </div>
      )}
    </div>
  )
}

function AddBox({ label, placeholder, onAdd, list }: { label: string; placeholder: string; onAdd: (v: string) => void; list?: string }) {
  const [v, setV] = useState('')
  const add = () => { const t = v.trim(); if (t) { onAdd(t); setV('') } }
  return (
    <div className="flex gap-2 mt-3">
      <Input aria-label={label} value={v} list={list} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} placeholder={placeholder} className="flex-1 !h-10" />
      <Button size="sm" className="!h-10" onClick={add} disabled={!v.trim()}><Plus size={15} />Add</Button>
    </div>
  )
}

function ConsultSession() {
  const s = useApp()
  const logo = useClinicImage('logo')
  const d = s.draft!
  const ct = CLINIC_TYPES[s.clinic.type]
  const p = s.patients.find((x) => x.id === d.patientId)!
  const favs = s.clinic.favs ?? {}
  const hi = s.lang === 'hi'
  const toggle = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v])
  const sug = ct.meds.find((m) => ct.aiSuggest.includes(m.name.split(' ')[0]))
  // The suggestion text is written for the demo; it is not drawn from real past visits, so real clinics don't see it
  const showSug = s.mode === 'demo' && s.ai && s.aiPlugins.progression && d.dx === ct.dx[0] && sug && !d.meds.some((m) => m.name === sug.name)
  const setMed = (name: string, patch: Partial<Med>) => s.updateDraft({ meds: d.meds.map((m) => (m.name === name ? { ...m, ...patch } : m)) })

  const complaints = merge(ct.complaints, favs.complaints, d.complaints)
  const dxs = merge(ct.dx, favs.dx, d.dx ? [d.dx] : [])
  const tests = merge(TESTS[s.clinic.type], favs.tests, d.investigations)
  const advice = merge(ct.advice.map((a) => a.en), favs.advice, d.advice)
  const favMeds = [...ct.meds, ...(favs.meds ?? []).filter((m) => !ct.meds.some((x) => x.name.toLowerCase() === m.name.toLowerCase()))]
  const adviceText = (en: string) => (hi ? ct.advice.find((a) => a.en === en)?.hi ?? en : en)
  // With a handwritten prescription attached, typing is optional: the typed sections fold away
  const [typed, setTyped] = useState(false)
  const showTyped = !d.rx?.length || typed || d.meds.length > 0 || d.complaints.length > 0 || !!d.dx || d.investigations.length > 0 || d.advice.length > 0

  // New medicine form
  const [mName, setMName] = useState('')
  const [mPattern, setMPattern] = useState('1-0-1')
  const [mDays, setMDays] = useState(5)
  const [mNote, setMNote] = useState('After food')
  const addMed = (m: Med) => {
    if (d.meds.some((x) => x.name.toLowerCase() === m.name.toLowerCase())) { s.toast(`${m.name} is already on the prescription`); return }
    s.updateDraft({ meds: [...d.meds, m] })
  }
  const addTyped = () => {
    const name = mName.trim(); if (!name) return
    const known = favMeds.find((x) => x.name.toLowerCase() === name.toLowerCase())
    const m: Med = { name: known?.name ?? name, pattern: mPattern, days: mDays, note: mNote || undefined }
    addMed(m); s.rememberFav('meds', m); setMName('')
  }

  const share = () => {
    if (s.mode !== 'app') { s.toast('Prescription sent on WhatsApp'); return }
    openWhatsApp(p.phone, prescriptionText({ clinic: s.clinic.name, doctor: s.clinic.doctor, creds: credentials(s.clinic.quals, s.clinic.reg), patient: `${p.name}, ${ageShort(p)} ${p.sex}`, d, hi, adviceText, vitals: vitalsLine(d.vit, lastHeight(p.sessions), s.clinic.type === 'paeds'), timetable: s.clinic.type === 'general' || s.clinic.type === 'paeds' }))
  }

  return (
    <div className="flex flex-col gap-5">
      <PatientStrip />
      <PaperRxCard p={p} />
      {s.clinic.type === 'dental' && <DentalCard p={p} />}
      <div className="grid xl:grid-cols-[minmax(0,1fr)_380px] gap-5 items-start">
        <div className="flex flex-col gap-5">
          {s.clinic.type === 'gynae' && <><GynaeCard p={p} /><GynaeSessionExtras p={p} /></>}
          {s.clinic.type === 'general' && <><ConditionsCard p={p} /><VitalsCard p={p} /><ChronicTrends p={p} current={d.vit} /></>}
          {s.clinic.type === 'paeds' && <><PaedsCard p={p} /><VaxCard p={p} /></>}
          {showTyped ? (<>
          <Card>
            <CardTitle right={s.ai && s.aiPlugins.dictation && s.mode === 'demo' && <Button size="sm" variant={d.dictated ? 'secondary' : 'primary'} onClick={() => s.updateDraft({ dictated: true, complaints: [...new Set([...d.complaints, ...ct.complaints.slice(0, 2)])] })}><Mic size={15} />{d.dictated ? 'Dictated' : 'Dictate'}</Button>}>Complaints</CardTitle>
            <div className="flex flex-wrap gap-2">{complaints.map((c) => <Chip key={c} on={d.complaints.includes(c)} onClick={() => s.updateDraft({ complaints: toggle(d.complaints, c) })}>{c}</Chip>)}</div>
            <AddBox label="Add a complaint" placeholder="Type a complaint, e.g. Pain for 3 days" onAdd={(v) => { if (!d.complaints.includes(v)) s.updateDraft({ complaints: [...d.complaints, v] }); s.rememberFav('complaints', v) }} />
          </Card>
          <Card>
            <CardTitle>Diagnosis</CardTitle>
            <div className="flex flex-wrap gap-2">{dxs.map((c) => <Chip key={c} on={d.dx === c} onClick={() => s.updateDraft({ dx: d.dx === c ? '' : c })}>{c}</Chip>)}</div>
            <AddBox label="Add a diagnosis" placeholder="Type a diagnosis" onAdd={(v) => { s.updateDraft({ dx: v }); s.rememberFav('dx', v) }} />
          </Card>
          <Card>
            <CardTitle sub="Tap a favourite, or type any medicine" right={<RepeatRx p={p} />}>Medicines</CardTitle>
            {s.clinic.type === 'paeds' && <DoseCalc weight={d.vit?.weight} ageDaysNow={p.dob ? ageDays(p.dob, todayIst()) : null} onAdd={addMed} />}
            <div className="flex flex-wrap gap-2 mb-4">{favMeds.map((m) => {
              const added = d.meds.some((x) => x.name === m.name)
              return <button key={m.name} type="button" disabled={added} onClick={() => addMed({ ...m })} className={clsx('h-9 px-3 rounded-[10px] text-[13px] font-medium border inline-flex items-center gap-1.5', added ? 'bg-accent/10 border-transparent text-accent-ink' : 'bg-surface-2 border-line-2 hover:border-accent')}>{added ? <Check size={14} /> : <Plus size={14} />}{m.name}</button>
            })}</div>
            {showSug && sug && (
              <div className="rise mb-4 rounded-[18px] border border-dashed border-accent p-4 flex flex-wrap items-center gap-3">
                <Sparkles size={18} className="text-accent" /><div className="flex-1 min-w-[200px] text-[13.5px]">{ct.aiSuggest}</div>
                <Button size="sm" variant="primary" onClick={() => s.updateDraft({ meds: [...d.meds, { ...sug }] })}>Add</Button>
              </div>
            )}
            <form onSubmit={(e) => { e.preventDefault(); addTyped() }} className="mb-4 rounded-[16px] bg-ink/[.03] border border-line p-3 grid grid-cols-2 sm:grid-cols-[minmax(0,1fr)_88px_minmax(0,1fr)_auto] gap-2 items-end">
              <label className="col-span-full flex flex-col gap-1"><span className="text-[12px] font-semibold text-ink-2">Medicine</span>
                <Input aria-label="Medicine name" list="rx-meds" value={mName} onChange={(e) => setMName(e.target.value)} placeholder="e.g. Azithromycin 500 mg" className="!h-10" /></label>
              <datalist id="rx-meds">{favMeds.map((m) => <option key={m.name} value={m.name} />)}</datalist>
              <label className="flex flex-col gap-1"><span className="text-[12px] font-semibold text-ink-2">Dose</span>
                <Select aria-label="Dose pattern" value={mPattern} onChange={(e) => setMPattern(e.target.value)} className="!h-10">{MED_PATTERNS.map((x) => <option key={x}>{x}</option>)}</Select></label>
              <label className="flex flex-col gap-1"><span className="text-[12px] font-semibold text-ink-2">Days</span>
                <Input aria-label="Number of days" inputMode="numeric" value={String(mDays)} onChange={(e) => setMDays(Math.min(365, Number(e.target.value.replace(/\D/g, '')) || 0))} className="!h-10" /></label>
              <label className="flex flex-col gap-1"><span className="text-[12px] font-semibold text-ink-2">How to take</span>
                <Select aria-label="How to take" value={mNote} onChange={(e) => setMNote(e.target.value)} className="!h-10"><option value="">—</option>{MED_NOTES.map((x) => <option key={x}>{x}</option>)}</Select></label>
              <Button type="submit" variant="primary" className="col-span-2 sm:col-span-1 !h-10 whitespace-nowrap" disabled={!mName.trim() || mDays < 1}><Plus size={15} />Add medicine</Button>
            </form>
            {d.meds.length > 0 && (
              <ul className="border border-line rounded-[18px] divide-y divide-line">
                {d.meds.map((m) => (
                  <li key={m.name} className="flex flex-wrap items-center gap-3 p-3">
                    <span className="flex-1 min-w-[160px] text-[14px] font-semibold">{m.name}</span>
                    <Select aria-label={`Dose for ${m.name}`} value={m.pattern} onChange={(e) => setMed(m.name, { pattern: e.target.value })} className="!h-9 !w-auto num">{merge(MED_PATTERNS, [m.pattern]).map((x) => <option key={x}>{x}</option>)}</Select>
                    <Stepper label="days" value={m.days} min={1} max={365} onChange={(v) => setMed(m.name, { days: v })} unit="days" w="w-[64px]" />
                    <Select aria-label={`How to take ${m.name}`} value={m.note ?? ''} onChange={(e) => setMed(m.name, { note: e.target.value || undefined })} className="!h-9 !w-auto"><option value="">—</option>{merge(MED_NOTES, m.note ? [m.note] : []).map((x) => <option key={x}>{x}</option>)}</Select>
                    <button type="button" aria-label={`Remove ${m.name}`} onClick={() => s.updateDraft({ meds: d.meds.filter((x) => x.name !== m.name) })} className="w-9 h-9 rounded-lg text-ink-3 hover:bg-bad-bg hover:text-bad-ink flex items-center justify-center"><Trash2 size={16} /></button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardTitle sub="Tests to get done">Investigations</CardTitle>
            <div className="flex flex-wrap gap-2">{tests.map((t) => <Chip key={t} on={d.investigations.includes(t)} onClick={() => s.updateDraft({ investigations: toggle(d.investigations, t) })}>{t}</Chip>)}</div>
            <AddBox label="Add an investigation" placeholder="Type a test, e.g. Serum creatinine" onAdd={(v) => { if (!d.investigations.includes(v)) s.updateDraft({ investigations: [...d.investigations, v] }); s.rememberFav('tests', v) }} />
          </Card>
          <Card>
            <CardTitle>Advice</CardTitle>
            <div className="flex flex-wrap gap-2">{advice.map((a) => <Chip key={a} on={d.advice.includes(a)} onClick={() => s.updateDraft({ advice: toggle(d.advice, a) })}>{a}</Chip>)}</div>
            <AddBox label="Add advice" placeholder="Type advice for the patient" onAdd={(v) => { if (!d.advice.includes(v)) s.updateDraft({ advice: [...d.advice, v] }); s.rememberFav('advice', v) }} />
          </Card>
          </>) : (
            <button type="button" onClick={() => setTyped(true)} className="rounded-[22px] border border-dashed border-line-2 p-4 text-left text-[14px] text-ink-2 hover:border-accent hover:text-ink flex items-center gap-3">
              <Plus size={17} className="text-accent shrink-0" /><span><strong className="font-semibold">Also type complaints, diagnosis or medicines</strong><span className="block text-[12.5px] text-ink-3 mt-0.5">Optional. Your handwritten prescription is enough to finish this {ct.visitWord}.</span></span>
            </button>
          )}
        </div>
        <div className="xl:sticky xl:top-[88px] flex flex-col gap-3">
          {showTyped && <>
          <div className="flex items-center justify-between"><h2 className="text-[15px] font-semibold">Prescription</h2>
            <Segmented value={s.lang} onChange={s.setLang} options={[{ value: 'en', label: 'English' }, { value: 'hi', label: 'हिंदी' }]} /></div>
          <article className="print-area bg-white text-[#0e1815] rounded-[10px] shadow-pop p-6 flex flex-col gap-3" style={{ ['--ink' as string]: '14 24 21' }} aria-label="Prescription">
            <div className="flex justify-between gap-3 border-b-2 border-accent pb-3">
              <div className="flex flex-col items-start sm:flex-row sm:items-center gap-2 sm:gap-3"><SheetLogo src={logo} size={42} /><div><div className="font-bold text-[15px]">{s.clinic.doctor}</div><div className="text-[11.5px] text-[#62706b]">{credentials(s.mode === 'app' ? s.clinic.quals : ct.quals, s.clinic.reg)}</div></div></div>
              <div className="text-right text-[11.5px] text-[#62706b]">{s.clinic.name}{s.clinic.address ? <><br />{s.clinic.address}</> : null}<br />{new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
            </div>
            <div className="text-[13px]"><strong>{p.name}</strong>, {ageShort(p)} {p.sex}</div>
            {d.obs && obsLine(d.obs, todayIst()) && <div className="text-[12px] text-[#3c4a45] -mt-1">{obsLine(d.obs, todayIst())}</div>}
            {vitalsLine(d.vit, lastHeight(p.sessions), s.clinic.type === 'paeds') && <div className="text-[12px] text-[#3c4a45] -mt-1">{p.dob && s.clinic.type === 'paeds' ? `Age ${ageText(ageDays(p.dob, todayIst()))} · ` : ''}{vitalsLine(d.vit, lastHeight(p.sessions), s.clinic.type === 'paeds')}</div>}
            <div className="text-[12.5px] text-[#3c4a45]"><strong>{hi ? 'शिकायत' : 'Complaints'}:</strong> {d.complaints.join(', ') || '—'}<br /><strong>{hi ? 'निदान' : 'Diagnosis'}:</strong> {d.dx || '—'}</div>
            {s.clinic.type === 'dental' && sittingsToday(p.tx, d.txDone).length > 0 && <div className="text-[12.5px] text-[#3c4a45]"><strong>{hi ? 'आज का इलाज' : 'Treatment today'}:</strong> {sittingsToday(p.tx, d.txDone).map((l) => l.label).join('; ')}</div>}
            <div className="font-serif italic text-[24px] text-accent leading-none">℞</div>
            {d.meds.length === 0 && <div className="text-[13px] text-[#62706b]">{d.rx?.length ? `Handwritten prescription attached (${d.rx.length} page${d.rx.length > 1 ? 's' : ''}). Typing is optional.` : 'Medicines you add will show here.'}</div>}
            {d.meds.map((m, i) => <div key={m.name} className="text-[13px]"><strong>{i + 1}. {m.name}</strong><br /><span className="text-[#3c4a45]">{m.pattern} · {m.days} {hi ? 'दिन' : 'days'}{m.note ? ` · ${m.note}` : ''}</span></div>)}
            {(s.clinic.type === 'general' || s.clinic.type === 'paeds') && d.meds.length > 0 && <div><div className="text-[12.5px] font-semibold mb-0.5">{hi ? 'कब लेनी है' : 'When to take'}</div><Timetable meds={d.meds} lang={hi ? 'hi' : 'en'} print /></div>}
            {d.investigations.length > 0 && <div className="text-[12.5px]"><strong>{hi ? 'जाँच' : 'Investigations'}</strong>{d.investigations.map((t) => <div key={t}>• {t}</div>)}</div>}
            {d.advice.length > 0 && <div className="text-[12.5px]"><strong>{hi ? 'सलाह' : 'Advice'}</strong>{d.advice.map((a) => <div key={a}>• {adviceText(a)}</div>)}</div>}
            <PrintFoot />
          </article>
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={share}><Send size={16} />WhatsApp</Button>
            <Button onClick={() => (s.mode === 'app' ? printSheet('.print-area', `Prescription - ${p.name} - ${fileDate(TODAY)}`) : s.toast('Sent to the front-desk printer'))}><Printer size={16} />Print</Button>
          </div>
          </>}
          {s.clinic.type === 'general' && <HealthShare p={p} meds={d.meds} vit={d.vit} />}
          <Button size="lg" variant="hero" onClick={() => s.openCheckout(true)}>Finish visit and bill</Button>
        </div>
      </div>
      <Checkout />
    </div>
  )
}

/** Gynae and antenatal details: pregnancy dating from the LMP, G P L A, BP and weight. */
function GynaeCard({ p }: { p: Patient }) {
  const s = useApp()
  const d = s.draft!
  const o: Obs = d.obs ?? { pregnant: false }
  const today = todayIst()
  // Carry forward what doesn't change between visits (LMP, pregnancy, G P L A) from the last visit
  useEffect(() => {
    if (d.obs) return
    const last = [...p.sessions].reverse().find((x) => x.obs)?.obs
    s.updateDraft({ obs: last ? { pregnant: last.pregnant, lmp: last.lmp, g: last.g, p: last.p, l: last.l, a: last.a, cycle: last.cycle } : { pregnant: false } })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const set = (patch: Partial<Obs>) => s.updateDraft({ obs: { ...o, ...patch } })
  const num = (v: string, max: number) => { const n = Number(v.replace(/[^\d.]/g, '')); return v === '' || !Number.isFinite(n) ? undefined : Math.min(max, n) }
  const preg = o.pregnant ? pregnancyFrom(o.lmp, today) : null
  const highBp = (o.bpSys ?? 0) >= 140 || (o.bpDia ?? 0) >= 90
  const field = 'flex flex-col gap-1'
  const lbl = 'text-[12px] font-semibold text-ink-2'
  return (
    <Card>
      <CardTitle sub="Carried forward from the last visit where it applies" right={<Segmented value={o.pregnant ? 'yes' : 'no'} onChange={(v) => set({ pregnant: v === 'yes' })} options={[{ value: 'no', label: 'Not pregnant' }, { value: 'yes', label: 'Pregnant' }]} />}>Pregnancy & history</CardTitle>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className={field}><span className={lbl}>LMP (first day of last period)</span>
            <Input type="date" aria-label="LMP" value={o.lmp ?? ''} max={today} onChange={(e) => set({ lmp: e.target.value || undefined })} className="!h-10 !w-[190px]" /></label>
          {o.pregnant ? (
            preg ? (
              <div role="status" className="flex-1 min-w-[220px] rounded-[14px] bg-accent/[.08] px-4 py-2.5">
                <div className="text-[15px] font-semibold">{preg.weeks} weeks {preg.days} days <span className="text-ink-3 font-normal text-[13px]">· {['1st', '2nd', '3rd'][preg.trimester - 1]} trimester</span></div>
                <div className="text-[13px] text-ink-2">EDD {fmtDate(preg.edd)}</div>
              </div>
            ) : <div className="flex-1 min-w-[200px] text-[13px] text-ink-3">{o.lmp ? 'Check the LMP: it is more than 44 weeks ago or in the future.' : 'Enter the LMP to work out the EDD and weeks.'}</div>
          ) : (
            <div className={field}><span className={lbl}>Cycles</span>
              <div className="flex gap-2">{(['Regular', 'Irregular'] as const).map((c) => <Chip key={c} on={o.cycle === c} onClick={() => set({ cycle: o.cycle === c ? undefined : c })}>{c}</Chip>)}</div></div>
          )}
        </div>
        <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
          <div className={field}><span className={lbl}>Obstetric history</span>
            <div className="flex gap-2">{(['g', 'p', 'l', 'a'] as const).map((k) => (
              <label key={k} className="flex items-center gap-1"><span className="text-[13px] font-semibold text-ink-3 w-3">{k.toUpperCase()}</span>
                <Input aria-label={{ g: 'Gravida', p: 'Para', l: 'Living children', a: 'Abortions' }[k]} inputMode="numeric" value={o[k] ?? ''} onChange={(e) => set({ [k]: num(e.target.value, 20) })} className="!h-10 !w-[46px] text-center" /></label>
            ))}</div></div>
          <div className={field}><span className={lbl}>BP (mmHg)</span>
            <div className="flex items-center gap-1.5">
              <Input aria-label="BP systolic" inputMode="numeric" value={o.bpSys ?? ''} onChange={(e) => set({ bpSys: num(e.target.value, 260) })} className="!h-10 !w-[58px] text-center" placeholder="120" />
              <span className="text-ink-3">/</span>
              <Input aria-label="BP diastolic" inputMode="numeric" value={o.bpDia ?? ''} onChange={(e) => set({ bpDia: num(e.target.value, 160) })} className="!h-10 !w-[58px] text-center" placeholder="80" />
              {highBp && <Badge tone="bad">High</Badge>}
            </div></div>
          <label className={field}><span className={lbl}>Weight (kg)</span>
            <DecimalInput aria-label="Weight" value={o.weight} max={250} onValue={(v) => set({ weight: v })} className="!h-10 !w-[72px] text-center" placeholder="60" /></label>
          <label className={field}><span className={lbl}>Hb (g/dL)</span>
            <div className="flex items-center gap-1.5"><DecimalInput aria-label="Hb" value={o.hb} max={25} onValue={(v) => set({ hb: v })} className="!h-10 !w-[64px] text-center" placeholder="11.5" />
              {o.hb !== undefined && o.hb < (o.pregnant ? 11 : 12) && <Badge tone={o.hb < 7 ? 'bad' : 'warn'}>Low</Badge>}</div></label>
        </div>
      </div>
    </Card>
  )
}

/** The prescription as a WhatsApp message. */
function prescriptionText({ clinic, doctor, creds, patient, d, hi, adviceText, vitals, timetable }: { clinic: string; doctor: string; creds: string; patient: string; d: { complaints: string[]; dx: string; meds: Med[]; investigations: string[]; advice: string[]; obs?: Obs }; hi: boolean; adviceText: (en: string) => string; vitals?: string; timetable?: boolean }) {
  const L = hi ? { c: 'शिकायत', dx: 'निदान', m: 'दवाइयाँ', days: 'दिन', t: 'जाँच', a: 'सलाह' } : { c: 'Complaints', dx: 'Diagnosis', m: 'Medicines', days: 'days', t: 'Investigations', a: 'Advice' }
  const lines = [`*${clinic}*`, [doctor, creds].filter(Boolean).join(' · '), new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }), '', patient]
  if (d.obs && obsLine(d.obs, todayIst())) lines.push(obsLine(d.obs, todayIst()))
  if (vitals) lines.push(vitals)
  if (d.complaints.length) lines.push(`${L.c}: ${d.complaints.join(', ')}`)
  if (d.dx) lines.push(`${L.dx}: ${d.dx}`)
  if (d.meds.length) { lines.push('', `*℞ ${L.m}*`); d.meds.forEach((m, i) => lines.push(`${i + 1}. ${m.name} — ${m.pattern} × ${m.days} ${L.days}${m.note ? ` (${m.note})` : ''}`)) }
  if (timetable && d.meds.length) { const t = timetableText(d.meds, hi ? 'hi' : 'en'); if (t.length) lines.push('', `*${hi ? 'कब लेनी है' : 'When to take'}*`, ...t) }
  if (d.investigations.length) { lines.push('', `*${L.t}*`); d.investigations.forEach((t) => lines.push(`• ${t}`)) }
  if (d.advice.length) { lines.push('', `*${L.a}*`); d.advice.forEach((a) => lines.push(`• ${adviceText(a)}`)) }
  return lines.join('\n')
}



