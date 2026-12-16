// Dental: tooth chart and treatment plan on the visit screen and the patient page,
// and the patient's Smile plan link.
import clsx from 'clsx'
import { Check, Plus, Send, Smile, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { api } from '../lib/api'
import { rupees, uidLite, type Patient } from '../lib/data'
import {
  COND_ORDER, CONDS, PROCS, SURFACES, defaultDentition, planTotals, priceFor, sittingsToday, stepTitle, toothName,
  type Chart, type CondKey, type Proc, type Surface, type ToothState, type TxStep,
} from '../lib/dental'
import { useApp, useRole } from '../lib/store'
import { whatsappUrl } from '../lib/util'
import { ChartLegend, MouthChart, ToothChart } from './ToothChart'
import { Badge, Button, Card, CardTitle, Chip, Input, Modal, Segmented, Stepper } from './ui'

const pending = (tx: TxStep[]) => tx.filter((t) => t.done < t.sittings)
const plannedTeeth = (tx: TxStep[]) => [...new Set(pending(tx).map((t) => t.tooth).filter(Boolean) as string[])]

function Dots({ step, today }: { step: TxStep; today?: boolean }) {
  return (
    <span className="inline-flex gap-1" aria-label={`${step.done} of ${step.sittings} sittings done`}>
      {Array.from({ length: Math.min(step.sittings, 18) }, (_, i) => (
        <span key={i} className={clsx('w-2.5 h-2.5 rounded-full', i < step.done ? 'bg-accent' : today && i === step.done ? 'bg-accent/50 ring-2 ring-accent/40' : 'bg-ink/15')} />
      ))}
    </span>
  )
}

/** Tooth chart, the selected tooth, and the treatment plan, inside a visit. */
export function DentalCard({ p }: { p: Patient }) {
  const s = useApp()
  const d = s.draft!
  const dentition = p.dentition ?? defaultDentition(p.age)
  const chart: Chart = p.teeth ?? {}
  const tx = p.tx ?? []
  // Several teeth can be selected; whatever is chosen applies to all of them
  const [sel, setSel] = useState<string[]>([])
  const [share, setShare] = useState(false)
  const [view, setViewRaw] = useState<'mouth' | 'chart'>(() => { try { return localStorage.getItem('sahaj.toothView') === 'chart' ? 'chart' : 'mouth' } catch { return 'mouth' } })
  const setView = (v: 'mouth' | 'chart') => { setViewRaw(v); try { localStorage.setItem('sahaj.toothView', v) } catch { /* private mode */ } }
  const states = sel.map((f) => chart[f] ?? {})
  const common = states.length && states.every((x) => x.c === states[0].c) ? states[0].c : undefined
  const mixed = states.length > 1 && !states.every((x) => x.c === states[0].c)

  const setTeeth = (update: (fdi: string, cur: ToothState) => ToothState) => {
    const teeth = { ...chart }
    for (const f of sel) { const next = update(f, chart[f] ?? {}); if (next.c) teeth[f] = next; else delete teeth[f] }
    s.patchPatient(p.id, { teeth })
  }
  const setCond = (c: CondKey | null) => setTeeth((_, cur) => (c ? { c, s: CONDS[c].surfaces ? (cur.c === c ? cur.s : undefined) : undefined } : {}))
  const hasSurface = (k: Surface) => states.length > 0 && states.every((x) => (x.s ?? []).includes(k))
  const toggleSurface = (k: Surface) => { const on = hasSurface(k); setTeeth((_, cur) => ({ ...cur, s: on ? (cur.s ?? []).filter((x) => x !== k) : [...new Set([...(cur.s ?? []), k])] })) }
  const addSteps = (proc: Proc, teeth: (string | undefined)[]) => {
    const fresh = teeth.filter((tooth) => !tx.some((t) => t.proc === proc.key && t.tooth === tooth && t.done < t.sittings))
    if (!fresh.length) { s.toast(`${proc.label} is already in the plan${teeth[0] ? ` for ${teeth.join(', ')}` : ''}`); return }
    s.patchPatient(p.id, { tx: [...tx, ...fresh.map((tooth) => ({ id: 't_' + uidLite(), proc: proc.key, label: proc.label, tooth, price: priceFor(proc.key, s.clinic.prices), sittings: proc.sittings, done: 0 }))] })
  }
  const toggleTooth = (f: string) => setSel(sel.includes(f) ? sel.filter((x) => x !== f) : [...sel, f])
  const setStep = (id: string, patch: Partial<TxStep>) => s.patchPatient(p.id, { tx: tx.map((t) => (t.id === id ? { ...t, ...patch } : t)) })
  const removeStep = (id: string) => { s.patchPatient(p.id, { tx: tx.filter((t) => t.id !== id) }); s.updateDraft({ txDone: (d.txDone ?? []).filter((x) => x !== id) }) }
  const toggleToday = (id: string) => { const cur = d.txDone ?? []; s.updateDraft({ txDone: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] }) }
  const tot = planTotals(tx)
  const todayLines = sittingsToday(tx, d.txDone)

  return (
    <>
      <Card>
        <CardTitle sub="Tap one or more teeth to mark them or plan treatment" right={<div className="flex flex-wrap gap-2 justify-end">
          <Segmented value={view} onChange={setView} options={[{ value: 'mouth', label: 'Mouth' }, { value: 'chart', label: 'Chart' }]} />
          <Segmented value={dentition} onChange={(v) => { s.patchPatient(p.id, { dentition: v }); setSel([]) }} options={[{ value: 'adult', label: 'Adult' }, { value: 'child', label: 'Child' }]} />
        </div>}>Teeth</CardTitle>
        <div className={view === 'mouth' ? 'grid lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)] gap-x-6 gap-y-4 items-start' : undefined}>
        <div>
          {view === 'mouth'
            ? <MouthChart chart={chart} dentition={dentition} planned={plannedTeeth(tx)} selected={sel} onSelect={toggleTooth} />
            : <ToothChart chart={chart} dentition={dentition} planned={plannedTeeth(tx)} selected={sel} onSelect={toggleTooth} />}
          <div className="mt-3"><ChartLegend /></div>
        </div>
        {view === 'mouth' && sel.length === 0 && (
          <div className="hidden lg:flex flex-col gap-2 rounded-[18px] border border-dashed border-line-2 p-5 text-[13.5px] text-ink-2 self-center">
            <span className="text-[15px] font-semibold text-ink">Tap the teeth to start</span>
            Tap one tooth, or several, to mark decay, fillings, root canals, crowns or missing teeth, and to add treatment to the plan.
          </div>
        )}
        {sel.length > 0 && (
          <div className={clsx('rounded-[18px] border border-accent/40 bg-accent/[.05] p-4 flex flex-col gap-3.5', view === 'chart' && 'mt-4')} role="region" aria-label="Selected teeth">
            <div className="flex items-center gap-3">
              <div className="flex flex-wrap gap-1.5">{sel.map((f) => <span key={f} className="min-w-10 h-10 px-2 rounded-[12px] grad text-white font-bold flex items-center justify-center">{f}</span>)}</div>
              <div className="flex-1 min-w-[140px]">
                <div className="text-[15px] font-semibold capitalize">{sel.length === 1 ? toothName(sel[0]) : `${sel.length} teeth selected`}</div>
                <div className="text-[12.5px] text-ink-3">{mixed ? 'Different conditions · choose one to set all' : common ? CONDS[common].label : 'Healthy'}{sel.length === 1 ? ' · tap more teeth to select them together' : ''}</div>
              </div>
              <button type="button" aria-label="Clear selection" onClick={() => setSel([])} className="w-9 h-9 rounded-full hover:bg-ink/[.06] flex items-center justify-center text-ink-3"><X size={17} /></button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Chip on={!mixed && !common} onClick={() => setCond(null)}>Healthy</Chip>
              {COND_ORDER.map((k) => <Chip key={k} on={common === k} onClick={() => setCond(k)}><span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full" style={{ background: CONDS[k].color }} />{CONDS[k].label}</span></Chip>)}
            </div>
            {common && CONDS[common].surfaces && (
              <div><div className="text-[12px] font-semibold text-ink-2 mb-1.5">Surfaces</div>
                <div className="flex flex-wrap gap-2">{SURFACES.map((x) => <Chip key={x.k} on={hasSurface(x.k)} onClick={() => toggleSurface(x.k)}>{x.label}</Chip>)}</div></div>
            )}
            <div><div className="text-[12px] font-semibold text-ink-2 mb-1.5">Plan treatment on {sel.join(', ')}{sel.length > 1 ? ' (one step per tooth)' : ''}</div>
              <div className="flex flex-wrap gap-2">{PROCS.filter((x) => x.perTooth).map((x) => (
                <button key={x.key} type="button" onClick={() => addSteps(x, sel)} className="h-9 px-3 rounded-[10px] text-[13px] font-medium border bg-surface-2 border-line-2 hover:border-accent inline-flex items-center gap-1.5"><Plus size={14} />{x.label}<span className="text-ink-3 num">{rupees(priceFor(x.key, s.clinic.prices))}{sel.length > 1 ? ' each' : ''}</span></button>
              ))}</div></div>
          </div>
        )}
        </div>
      </Card>

      <Card>
        <CardTitle sub={tx.length ? `${tot.sittingsDone} of ${tot.sittings} sittings done · ${rupees(tot.done)} of ${rupees(tot.total)}` : 'Pick a tooth above, or add a full-mouth treatment'}
          right={tx.length > 0 && <Button size="sm" onClick={() => setShare(true)}><Smile size={15} />Send Smile plan</Button>}>Treatment plan</CardTitle>
        <div className="flex flex-wrap gap-2 mb-4">{PROCS.filter((x) => !x.perTooth).map((x) => (
          <button key={x.key} type="button" onClick={() => addSteps(x, [undefined])} className="h-9 px-3 rounded-[10px] text-[13px] font-medium border bg-surface-2 border-line-2 hover:border-accent inline-flex items-center gap-1.5"><Plus size={14} />{x.label}</button>
        ))}</div>
        {tx.length > 0 && (
          <ul className="border border-line rounded-[18px] divide-y divide-line">
            {tx.map((t) => {
              const finished = t.done >= t.sittings, on = (d.txDone ?? []).includes(t.id)
              return (
                <li key={t.id} className={clsx('flex flex-wrap items-center gap-3 p-3', finished && 'opacity-60')}>
                  {t.tooth ? <span className="w-9 h-9 rounded-[10px] bg-accent/10 text-accent-ink text-[13px] font-bold flex items-center justify-center flex-none">{t.tooth}</span> : <span className="w-9 h-9 rounded-[10px] bg-ink/[.06] flex items-center justify-center flex-none"><Smile size={16} className="text-ink-3" /></span>}
                  <div className="flex-1 min-w-[150px]">
                    <div className="text-[14px] font-semibold">{t.label}</div>
                    <div className="flex items-center gap-2 mt-1"><Dots step={t} today={on} /><span className="text-[12px] text-ink-3">{finished ? 'Done' : `${t.done}/${t.sittings} sittings`}</span></div>
                  </div>
                  <label className="flex items-center gap-1 text-[13px] text-ink-3">₹<Input aria-label={`Price for ${stepTitle(t)}`} inputMode="numeric" value={String(t.price)} disabled={t.done > 0} onChange={(e) => setStep(t.id, { price: Number(e.target.value.replace(/\D/g, '')) || 0 })} className="!h-9 !w-[84px] num" /></label>
                  {t.done === 0 && <Stepper label={`sittings for ${stepTitle(t)}`} value={t.sittings} min={1} max={30} onChange={(v) => setStep(t.id, { sittings: v })} unit="sittings" w="w-[56px]" />}
                  {!finished && <Button size="sm" variant={on ? 'primary' : 'secondary'} aria-pressed={on} onClick={() => toggleToday(t.id)}>{on ? <><Check size={15} />Done today</> : 'Done today'}</Button>}
                  {t.done === 0 && <button type="button" aria-label={`Remove ${stepTitle(t)}`} onClick={() => removeStep(t.id)} className="w-9 h-9 rounded-lg text-ink-3 hover:bg-bad-bg hover:text-bad-ink flex items-center justify-center"><Trash2 size={16} /></button>}
                </li>
              )
            })}
          </ul>
        )}
        {todayLines.length > 0 && <div className="mt-3 rounded-[14px] bg-accent/[.07] px-4 py-3 text-[13px]"><b>Billed today:</b> {todayLines.map((l) => `${l.label} ${rupees(l.amount)}`).join(' · ')}</div>}
      </Card>
      <SmileShare open={share} onClose={() => setShare(false)} p={p} />
    </>
  )
}

/** On the patient page: the chart, the plan with progress, and the Smile plan button. */
export function DentalOverview({ p }: { p: Patient }) {
  const [share, setShare] = useState(false)
  const { clinical } = useRole()
  const tx = p.tx ?? []
  const tot = planTotals(tx)
  return (
    <Card>
      <CardTitle sub={tx.length ? `${tot.sittingsDone} of ${tot.sittings} sittings done` : 'No treatment planned yet'} right={clinical && tx.length > 0 && <Button size="sm" onClick={() => setShare(true)}><Smile size={15} />Send Smile plan</Button>}>Teeth and treatment</CardTitle>
      <MouthChart chart={p.teeth ?? {}} dentition={p.dentition ?? defaultDentition(p.age)} planned={plannedTeeth(tx)} label={`${p.name}'s teeth`} />
      <div className="mt-2"><ChartLegend /></div>
      {tx.length > 0 && (
        <>
          <div className="mt-4 h-2.5 rounded-full bg-ink/10 overflow-hidden"><div className="h-full grad rounded-full" style={{ width: `${tot.sittings ? (tot.sittingsDone / tot.sittings) * 100 : 0}%` }} /></div>
          <ul className="mt-3 flex flex-col gap-2">
            {tx.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 text-[13.5px]">
                <span className="flex-1 min-w-[160px] font-medium">{stepTitle(t)}</span>
                <Dots step={t} />
                <span className="num text-ink-2 w-[80px] text-right">{rupees(t.price)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-ink-2 border-t border-line pt-3">
            <span>Total <b className="num text-ink">{rupees(tot.total)}</b></span><span>Done <b className="num text-ink">{rupees(tot.done)}</b></span><span>Left <b className="num text-ink">{rupees(tot.left)}</b></span>
          </div>
        </>
      )}
      <SmileShare open={share} onClose={() => setShare(false)} p={p} />
    </Card>
  )
}

const smileText = (first: string, clinic: string, steps: TxStep[], link: string | undefined, lang: 'en' | 'hi') => {
  const tot = planTotals(steps)
  const lines = lang === 'hi'
    ? [`नमस्ते ${first}, ${clinic} की ओर से आपका स्माइल प्लान:`, ...steps.map((s, i) => `${i + 1}. ${stepTitle(s)}`), `कुल: ${rupees(tot.total)}`]
    : [`Hello ${first}, here is your smile plan from ${clinic}:`, ...steps.map((s, i) => `${i + 1}. ${stepTitle(s)}`), `Total: ${rupees(tot.total)}`]
  if (link) lines.push('', lang === 'hi' ? `अपने दाँत और हर स्टेप यहाँ देखें: ${link}` : `See your teeth and every step here: ${link}`)
  return lines.join('\n')
}

/** Choose X-rays to include, then send the patient's Smile plan link on WhatsApp. */
function SmileShare({ open, onClose, p }: { open: boolean; onClose: () => void; p: Patient }) {
  const s = useApp()
  const images = s.files.filter((f) => f.patientId === p.id && f.type.startsWith('image/') && f.type !== 'image/heic')
  const [pick, setPick] = useState<string[] | null>(null)
  const chosen = pick ?? images.filter((f) => /marked/i.test(f.name + ' ' + (f.label ?? ''))).map((f) => f.id)
  const [lang, setLang] = useState<'en' | 'hi'>(s.lang)
  const send = async () => {
    const steps = p.tx ?? []
    const w = window.open('', '_blank')
    let link: string | undefined
    if (s.mode === 'app') {
      try {
        const r = await api<{ token: string }>('share', { method: 'POST', body: { patientId: p.id, plan: {
          kind: 'smile', first: p.name.split(' ')[0], clinic: s.clinic.name, phone: s.clinic.phone, doctor: s.clinic.doctor, lang,
          dentition: p.dentition ?? defaultDentition(p.age), teeth: p.teeth ?? {}, steps, files: chosen,
        } } })
        link = `${location.origin}/?plan=${r.token}`
      } catch { s.toast('Could not save the link; sending the plan as text.', 'info') }
    }
    const url = whatsappUrl(p.phone, smileText(p.name.split(' ')[0], s.clinic.name, steps, link, lang))
    if (w) w.location.href = url
    else window.open(url, '_blank', 'noopener')
    onClose()
  }
  return (
    <Modal open={open} onClose={onClose} title="Send Smile plan" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => void send()}><Send size={15} />Send on WhatsApp</Button></>}>
      <div className="flex flex-col gap-4 text-[14px]">
        <p className="text-ink-2">{p.name.split(' ')[0]} gets a personal link showing their own teeth, each treatment step explained in simple words, the cost and their progress. It updates each time you send it again.</p>
        <div className="flex items-center justify-between gap-3"><span className="font-semibold text-[13px]">Language</span><Segmented value={lang} onChange={setLang} options={[{ value: 'en', label: 'English' }, { value: 'hi', label: 'हिंदी' }]} /></div>
        {images.length > 0 && (
          <div><div className="font-semibold text-[13px] mb-2">X-rays and photos to show</div>
            <div className="grid grid-cols-3 gap-2">{images.map((f) => {
              const on = chosen.includes(f.id)
              return (
                <button key={f.id} type="button" aria-pressed={on} onClick={() => setPick(on ? chosen.filter((x) => x !== f.id) : [...chosen, f.id])} className={clsx('relative rounded-[12px] overflow-hidden border-2 aspect-[4/3]', on ? 'border-accent' : 'border-transparent opacity-70')}>
                  <img src={`/api/files/${f.id}`} alt={f.name} className="w-full h-full object-cover" />
                  {on && <span className="absolute right-1.5 top-1.5 w-6 h-6 rounded-full grad text-white flex items-center justify-center"><Check size={14} /></span>}
                </button>
              )
            })}</div></div>
        )}
        <Badge tone="grey">Only the treatment plan, chart and chosen images are shared, never other records.</Badge>
      </div>
    </Modal>
  )
}

/** Settings: this clinic's own prices for each procedure. */
export function DentalPrices() {
  const { clinic, setClinic } = useApp()
  const prices = clinic.prices ?? {}
  return (
    <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2.5">
      {PROCS.map((x) => (
        <label key={x.key} className="flex items-center justify-between gap-3 text-[14px]"><span>{x.label} <span className="text-ink-3 text-[12px]">· {x.sittings} sitting{x.sittings > 1 ? 's' : ''}</span></span>
          <span className="flex items-center gap-1 text-ink-3">₹<Input aria-label={`Price for ${x.label}`} inputMode="numeric" value={String(prices[x.key] ?? x.price)} onChange={(e) => setClinic({ prices: { ...prices, [x.key]: Number(e.target.value.replace(/\D/g, '')) || 0 } })} className="!h-9 !w-[96px] num" /></span></label>
      ))}
    </div>
  )
}
