// Paediatrics: date of birth and today's measurements with WHO growth percentiles, the growth
// chart, the IAP vaccine schedule (mark given, remind on WhatsApp), and the dose-by-weight calculator.
import clsx from 'clsx'
import { Calculator, Check, MessageCircle, Plus, Syringe } from 'lucide-react'
import { useState } from 'react'
import type { Vitals } from '../lib/chronic'
import type { Med, Patient } from '../lib/data'
import {
  CENTILES, DOSE_PRESETS, IND, VACCINES, ageDays, ageText, curve, doseFor, growthOf, isIso, pctText, vaxStatus, vaxWindow,
  type Indicator, type VaxStatus,
} from '../lib/paeds'
import { todayIst } from '../lib/plans'
import { useApp, useRole } from '../lib/store'
import { whatsappUrl } from '../lib/util'
import { Badge, Button, Card, CardTitle, DecimalInput, Input, Segmented, Select } from './ui'

const fmt = (iso: string) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const measureKey: Record<Indicator, keyof Vitals> = { wfa: 'weight', lhfa: 'height', hcfa: 'hc' }

/** Measurements over time from saved visits, plus today's. */
function points(p: Patient, ind: Indicator, current?: Vitals) {
  if (!p.dob) return []
  const k = measureKey[ind]
  const today = todayIst()
  const pts = p.sessions.filter((x) => x.vit?.[k]).map((x) => ({ date: x.date, v: x.vit![k] as number }))
  if (current?.[k]) pts.push({ date: today, v: current[k] as number })
  return pts.map((x) => ({ ...x, m: ageDays(p.dob!, x.date) / 30.4375 })).filter((x) => x.m >= 0 && x.m <= 60)
}

const ageShort = (m: number) => { const mm = Math.floor(m), d = Math.round((m - mm) * 30.4375); return mm >= 24 ? `${Math.floor(mm / 12)}y ${mm % 12}m` : mm ? `${mm}m${d ? ` ${d}d` : ''}` : `${d} days` }
const TONE_FILL = { good: 'rgb(var(--good-dot))', warn: 'rgb(var(--warn-dot))', bad: 'rgb(var(--bad-dot))' }
const still = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Points exactly at one measurement: a pulsing ring, guides to both axes, and a label with its percentile. */
function Pin({ x, y, left, right, top, bottom, value, g, when }: { x: number; y: number; left: number; right: number; top: number; bottom: number; value: string; g: ReturnType<typeof growthOf>; when: string }) {
  const col = g ? TONE_FILL[g.tone] : 'rgb(var(--ink))'
  const l1 = `${value}${g ? ` · ${pctText(g.pct)}` : ''}`
  const l2 = g ? g.label : ''
  const w = Math.max(l1.length * 6.4, when.length * 5.6, l2.length * 6.2) + 22, h = l2 ? 58 : 38
  const above = y - h - 16 > top
  const bx = Math.min(Math.max(x - w / 2, left + 2), right - w - 2), by = above ? y - h - 14 : y + 14
  return (
    <g pointerEvents="none" aria-hidden="true">
      <line x1={x} x2={x} y1={y + 6} y2={bottom} stroke={col} strokeWidth={1.3} strokeDasharray="3 3" />
      <line x1={left} x2={x - 6} y1={y} y2={y} stroke={col} strokeWidth={1.3} strokeDasharray="3 3" />
      <rect x={left - 36} y={y - 9} width={34} height={18} rx={5} fill={col} /><text x={left - 19} y={y + 4} textAnchor="middle" fontSize="10" fontWeight="700" fill="#fff">{parseFloat(value)}</text>
      <circle cx={x} cy={y} r={9} fill="none" stroke={col} strokeWidth={2} opacity={0.6}>
        {!still() && <><animate attributeName="r" values="7;15;7" dur="1.8s" repeatCount="indefinite" /><animate attributeName="opacity" values="0.7;0;0.7" dur="1.8s" repeatCount="indefinite" /></>}
      </circle>
      <circle cx={x} cy={y} r={6} fill={col} stroke="rgb(var(--surface))" strokeWidth={2.5} />
      <polygon points={above ? `${x - 6},${by + h} ${x + 6},${by + h} ${x},${by + h + 7}` : `${x - 6},${by} ${x + 6},${by} ${x},${by - 7}`} fill="rgb(var(--ink))" />
      <rect x={bx} y={by} width={w} height={h} rx={10} fill="rgb(var(--ink))" />
      <text x={bx + 11} y={by + 17} fontSize="12" fontWeight="700" fill="rgb(var(--surface))">{l1}</text>
      {l2 && <><circle cx={bx + 15} cy={by + 31} r={4} fill={col} /><text x={bx + 24} y={by + 35} fontSize="11" fontWeight="600" fill="rgb(var(--surface))">{l2}</text></>}
      <text x={bx + 11} y={by + h - 8} fontSize="10" fill="rgb(var(--surface))" opacity={0.7}>{when}</text>
    </g>
  )
}

/** WHO growth chart: percentile lines (3rd to 97th) and the child's own points. */
export function GrowthChart({ p, current }: { p: Patient; current?: Vitals }) {
  const [ind, setIndRaw] = useState<Indicator>('wfa')
  const [sel, setSel] = useState<number | null>(null)
  const setInd = (k: Indicator) => { setIndRaw(k); setSel(null) }
  if (!p.dob) return null
  const days = ageDays(p.dob, todayIst())
  if (days > 60 * 30.4375) return <p className="text-[13px] text-ink-3">Growth charts here follow the WHO standards for birth to 5 years.</p>
  const pts = points(p, ind, current)
  const toM = days < 24 * 30.4375 ? 24 : 60
  const lines = CENTILES.map((c) => ({ ...c, pts: curve(ind, p.sex, c.z, toM) }))
  const all = [...lines.flatMap((l) => l.pts.map((x) => x.v)), ...pts.map((x) => x.v)]
  const lo = Math.floor(Math.min(...all)), hi = Math.ceil(Math.max(...all))
  const W = 560, H = 300, pl = 40, pr = 40, pt = 14, pb = 30
  const X = (m: number) => pl + (m / toM) * (W - pl - pr)
  const Yv = (v: number) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb)
  const ticksY = Array.from({ length: 6 }, (_, i) => Math.round(lo + ((hi - lo) * i) / 5))
  const ticksX = Array.from({ length: toM / (toM === 24 ? 3 : 6) + 1 }, (_, i) => i * (toM === 24 ? 3 : 6))
  const last = pts[pts.length - 1]
  const lastG = last ? growthOf(ind, p.sex, Math.round(last.m * 30.4375), last.v) : null
  const pin = pts[sel ?? pts.length - 1]
  const pinG = pin ? growthOf(ind, p.sex, Math.round(pin.m * 30.4375), pin.v) : null
  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 mb-2">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold leading-tight">{IND[ind].label} <span className="font-normal text-ink-3">({IND[ind].unit})</span></h3>
          <div className="text-[12.5px] text-ink-3 mt-0.5">{/^f/i.test(p.sex) ? 'Girls' : 'Boys'}, birth to {toM === 24 ? '2 years' : '5 years'} · WHO standard{lastG ? <> · latest <b className="text-ink font-semibold">{last!.v} {IND[ind].unit}</b>, {pctText(lastG.pct)}</> : null}</div>
        </div>
        <Segmented value={ind} onChange={setInd} options={(['wfa', 'lhfa', 'hcfa'] as Indicator[]).map((k) => ({ value: k, label: IND[k].short }))} />
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${IND[ind].label} chart, ${/^f/i.test(p.sex) ? 'girls' : 'boys'}, with ${pts.length} measurement${pts.length === 1 ? '' : 's'}`}>
        <rect x={pl} y={pt} width={W - pl - pr} height={H - pt - pb} fill="rgb(var(--accent) / .035)" rx={6} />
        {ticksY.map((v) => <g key={v}><line x1={pl} x2={W - pr} y1={Yv(v)} y2={Yv(v)} stroke="rgb(var(--ink) / .06)" /><text x={pl - 6} y={Yv(v) + 3.5} textAnchor="end" fontSize="10" fill="rgb(var(--ink-4))">{v}</text></g>)}
        {ticksX.map((m) => <text key={m} x={X(m)} y={H - 10} textAnchor="middle" fontSize="10" fill="rgb(var(--ink-4))">{m === 0 ? 'Birth' : m % 12 === 0 ? `${m / 12}y` : `${m}m`}</text>)}
        {/* band between the 3rd and 97th percentiles */}
        <path d={`${lines[0].pts.map((x, i) => `${i ? 'L' : 'M'}${X(x.m).toFixed(1)} ${Yv(x.v).toFixed(1)}`).join(' ')} ${[...lines[4].pts].reverse().map((x) => `L${X(x.m).toFixed(1)} ${Yv(x.v).toFixed(1)}`).join(' ')} Z`} fill="rgb(var(--accent) / .07)" />
        {lines.map((l) => (
          <g key={l.p}>
            <path d={l.pts.map((x, i) => `${i ? 'L' : 'M'}${X(x.m).toFixed(1)} ${Yv(x.v).toFixed(1)}`).join(' ')} fill="none" stroke={l.p === 50 ? 'rgb(var(--accent))' : l.p === 3 || l.p === 97 ? 'rgb(var(--bad-dot) / .55)' : 'rgb(var(--ink) / .22)'} strokeWidth={l.p === 50 ? 1.8 : 1.2} strokeDasharray={l.p === 50 ? undefined : '4 3'} />
            <text x={W - pr + 5} y={Yv(l.pts[l.pts.length - 1].v) + 3.5} fontSize="10" fill="rgb(var(--ink-3))">{l.p}th</text>
          </g>
        ))}
        {pts.length === 0 && (
          <g aria-hidden="true">
            <rect x={(pl + W - pr) / 2 - 150} y={(pt + H - pb) / 2 - 20} width={300} height={40} rx={12} fill="rgb(var(--surface))" stroke="rgb(var(--line-2))" />
            <text x={(pl + W - pr) / 2} y={(pt + H - pb) / 2 + 5} textAnchor="middle" fontSize="13" fontWeight="600" fill="rgb(var(--ink-2))">{`Enter the ${{ wfa: 'weight', lhfa: days < 730 ? 'length' : 'height', hcfa: 'head circumference' }[ind]} to see where ${p.name.split(' ')[0]} is`}</text>
          </g>
        )}
        {pts.length > 1 && <path d={pts.map((x, i) => `${i ? 'L' : 'M'}${X(x.m).toFixed(1)} ${Yv(x.v).toFixed(1)}`).join(' ')} fill="none" stroke="rgb(var(--ink))" strokeWidth={2} />}
        {pts.map((x, i) => <circle key={i} cx={X(x.m)} cy={Yv(x.v)} r={4.5} fill="rgb(var(--ink))" stroke="rgb(var(--surface))" strokeWidth={2} />)}
        {pin && <Pin x={X(pin.m)} y={Yv(pin.v)} left={pl} right={W - pr} top={pt} bottom={H - pb} value={`${pin.v} ${IND[ind].unit}`} g={pinG} when={`${ageShort(pin.m)} · ${fmt(pin.date)}`} />}
        {/* larger tap targets: tap or hover a point to read it */}
        {pts.map((x, i) => <circle key={`h${i}`} cx={X(x.m)} cy={Yv(x.v)} r={14} fill="transparent" className="cursor-pointer focus:outline-none" tabIndex={0} role="button"
          aria-label={`${fmt(x.date)}: ${x.v} ${IND[ind].unit}`} onMouseEnter={() => setSel(i)} onFocus={() => setSel(i)} onClick={() => setSel(i)} />)}
      </svg>
    </div>
  )
}

/** Date of birth, today's measurements and what they mean. */
export function PaedsCard({ p }: { p: Patient }) {
  const s = useApp()
  const d = s.draft!
  const v: Vitals = d.vit ?? {}
  const today = todayIst()
  const days = p.dob ? ageDays(p.dob, today) : null
  const set = (patch: Partial<Vitals>) => s.updateDraft({ vit: { ...v, ...patch } })
  const g = (ind: Indicator) => (days !== null ? growthOf(ind, p.sex, days, v[measureKey[ind]] as number | undefined) : null)
  const lbl = 'text-[12px] font-semibold text-ink-3'
  const box = 'flex flex-col gap-1.5'
  const res = (ind: Indicator) => { const x = g(ind); return x ? <span className="flex flex-col gap-0.5 self-start"><Badge tone={x.tone}>{x.label}</Badge><span className="text-[11.5px] text-ink-3">{pctText(x.pct)}</span></span> : null }
  return (
    <Card>
      <CardTitle sub={days !== null ? `${ageText(days)} old${days > 60 * 30.4375 ? ' · growth percentiles cover birth to 5 years' : ''}` : 'Add the date of birth for age, growth and vaccines'}>Child's growth</CardTitle>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-4 gap-y-4">
        <label className={box}><span className={lbl}>Date of birth</span>
          <Input type="date" aria-label="Date of birth" value={p.dob ?? ''} max={today} onChange={(e) => isIso(e.target.value) && s.patchPatient(p.id, { dob: e.target.value })} className="!h-10" /></label>
        <label className={box}><span className={lbl}>Weight (kg)</span><DecimalInput aria-label="Weight" value={v.weight} max={150} onValue={(x) => set({ weight: x })} className="!h-10 w-[80px] text-center" placeholder="9.5" />{res('wfa')}</label>
        <label className={box}><span className={lbl}>{days !== null && days < 730 ? 'Length' : 'Height'} (cm)</span><DecimalInput aria-label="Length or height" value={v.height} max={200} onValue={(x) => set({ height: x })} className="!h-10 w-[80px] text-center" placeholder="75" />{res('lhfa')}</label>
        <label className={box}><span className={lbl}>Head circumference (cm)</span><DecimalInput aria-label="Head circumference" value={v.hc} max={70} onValue={(x) => set({ hc: x })} className="!h-10 w-[80px] text-center" placeholder="45" />{res('hcfa')}</label>
        <label className={box}><span className={lbl}>Temperature (°F)</span><DecimalInput aria-label="Temperature" value={v.temp} max={110} onValue={(x) => set({ temp: x })} className="!h-10 w-[80px] text-center" placeholder="98.6" />{v.temp && v.temp >= 100.4 ? <span className="self-start"><Badge tone={v.temp >= 103 ? 'bad' : 'warn'}>{v.temp >= 103 ? 'High fever' : 'Fever'}</Badge></span> : null}</label>
        <label className={box}><span className={lbl}>SpO₂ (%)</span><DecimalInput aria-label="SpO2" value={v.spo2} max={100} onValue={(x) => set({ spo2: x })} className="!h-10 w-[80px] text-center" placeholder="98" />{v.spo2 && v.spo2 < 94 ? <span className="self-start"><Badge tone={v.spo2 < 90 ? 'bad' : 'warn'}>{v.spo2 < 90 ? 'Very low' : 'Low'}</Badge></span> : null}</label>
      </div>
      {p.dob && days !== null && days <= 60 * 30.4375 && <div className="mt-5 pt-4 border-t border-line"><GrowthChart p={p} current={v} /></div>}
    </Card>
  )
}

const VAX_TONE: Record<VaxStatus, string> = {
  given: 'bg-good-bg text-good-ink border-transparent', due: 'bg-accent/10 text-accent-ink border-accent/40', overdue: 'bg-bad-bg text-bad-ink border-transparent', upcoming: 'bg-surface text-ink-3 border-line',
}

/** The IAP schedule for this child: tap a dose to mark it given today (tap again to undo). */
export function VaxCard({ p, editable = true }: { p: Patient; editable?: boolean }) {
  const s = useApp()
  const { clinical } = useRole()
  const [all, setAll] = useState(false)
  if (!p.dob) return null
  const today = todayIst()
  const days = ageDays(p.dob, today)
  const given = p.vax ?? {}
  const st = (v: (typeof VACCINES)[number]) => vaxStatus(v, days, given, p.dob!)
  const overdue = VACCINES.filter((v) => st(v) === 'overdue'), due = VACCINES.filter((v) => st(v) === 'due')
  const next = VACCINES.filter((v) => st(v) === 'upcoming')[0]
  const toggle = (id: string) => {
    const nx = { ...given }
    if (nx[id]) delete nx[id]; else nx[id] = today
    s.patchPatient(p.id, { vax: nx })
  }
  const markEarlier = () => {
    const nx = { ...given }
    VACCINES.filter((v) => st(v) === 'overdue').forEach((v) => { nx[v.id] = nx[v.id] ?? 'before' })
    s.patchPatient(p.id, { vax: nx })
  }
  const groups = [...new Set(VACCINES.map((v) => v.age))].map((age) => ({ age, list: VACCINES.filter((v) => v.age === age) }))
  // Show what matters: groups with anything due or overdue, the next upcoming group, and the last given group
  const visible = all ? groups : groups.filter((gr, i) => gr.list.some((v) => st(v) === 'due' || st(v) === 'overdue') || gr.list.includes(next!) || (groups[i + 1]?.list.includes(next!) && gr.list.every((v) => st(v) === 'given')))
  const first = p.name.split(' ')[0]
  const remind = () => {
    const now = [...overdue, ...due]
    const text = now.length
      ? `Hello, ${first}'s vaccines are due at ${s.clinic.name}: ${now.map((v) => v.label).join(', ')}. Please book a visit. Call ${s.clinic.phone}.`
      : next ? `Hello, ${first}'s next vaccines at ${s.clinic.name}: ${VACCINES.filter((v) => v.age === next.age).map((v) => v.label).join(', ')}, from ${fmt(vaxWindow(next, p.dob!).from)}. Call ${s.clinic.phone} to book.` : ''
    if (text) window.open(whatsappUrl(p.phone, text), '_blank', 'noopener')
  }
  return (
    <Card>
      <CardTitle sub={`IAP schedule 2023 · ${Object.keys(given).length} given${overdue.length ? ` · ${overdue.length} overdue` : ''}${due.length ? ` · ${due.length} due now` : ''}`}
        right={clinical ? <Button size="sm" onClick={remind} disabled={!overdue.length && !due.length && !next}><MessageCircle size={14} />Remind</Button> : undefined}>Vaccines</CardTitle>
      {overdue.length > 0 && editable && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-bad-bg/60 px-3.5 py-2.5 text-[13px]">
          <span className="text-bad-ink font-semibold">{overdue.length} overdue: {overdue.slice(0, 4).map((v) => v.label).join(', ')}{overdue.length > 4 ? '…' : ''}</span>
          <button type="button" onClick={markEarlier} className="text-[12.5px] font-semibold text-accent-ink hover:underline">Already given elsewhere? Mark them</button>
        </div>
      )}
      <ol className="flex flex-col gap-3" aria-label="Vaccine schedule">
        {visible.map((gr) => (
          <li key={gr.age} className="flex flex-col sm:flex-row sm:items-start gap-2">
            <div className="w-[120px] shrink-0 pt-1.5"><div className="text-[13px] font-semibold">{gr.age}</div><div className="text-[11px] text-ink-3">{fmt(vaxWindow(gr.list[0], p.dob!).from)}</div></div>
            <div className="flex flex-wrap gap-1.5">
              {gr.list.map((v) => {
                const k = st(v)
                return (
                  <button key={v.id} type="button" disabled={!editable || k === 'upcoming'} onClick={() => toggle(v.id)} title={v.note}
                    aria-label={`${v.label}: ${k}${given[v.id] && given[v.id] !== 'before' ? ` on ${fmt(given[v.id])}` : ''}`} aria-pressed={k === 'given'}
                    className={clsx('h-8 px-3 rounded-full border text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors disabled:cursor-default', VAX_TONE[k], editable && k !== 'upcoming' && 'hover:brightness-95')}>
                    {k === 'given' ? <Check size={13} strokeWidth={3} /> : k !== 'upcoming' ? <Syringe size={13} /> : null}{v.label}
                  </button>
                )
              })}
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink-3">
        <button type="button" onClick={() => setAll(!all)} className="font-semibold text-accent-ink hover:underline">{all ? 'Show only what matters now' : `Show the full schedule (${VACCINES.length} doses)`}</button>
        {editable && <span>Tap a dose to mark it given today</span>}
      </div>
    </Card>
  )
}

/** Dose by weight: mg/kg and the syrup's strength give mg and mL per dose. */
export function DoseCalc({ weight, ageDaysNow, onAdd }: { weight?: number; ageDaysNow: number | null; onAdd: (m: Med) => void }) {
  const [key, setKey] = useState(DOSE_PRESETS[0].key)
  const pre = DOSE_PRESETS.find((x) => x.key === key)!
  const [mgPerKg, setMgPerKg] = useState<number | undefined>(pre.mgPerKg)
  const [mgPerMl, setMgPerMl] = useState<number | undefined>(pre.mgPerMl)
  const [name, setName] = useState('')
  const [pattern, setPattern] = useState('SOS')
  const [days, setDays] = useState(3)
  const pick = (k: string) => { const x = DOSE_PRESETS.find((y) => y.key === k)!; setKey(k); setMgPerKg(x.mgPerKg); setMgPerMl(x.mgPerMl); setPattern(k === 'custom' ? '1-0-1' : 'SOS') }
  const d = weight && mgPerKg && mgPerMl ? doseFor(weight, mgPerKg, mgPerMl, pre.maxMg, pre.form) : null
  const young = pre.minDays && ageDaysNow !== null && ageDaysNow < pre.minDays
  const medName = key === 'custom' ? name.trim() : pre.label
  return (
    <div className="mb-4 rounded-[16px] border border-accent/30 bg-accent/[.04] p-3.5">
      <div className="flex items-center gap-2 text-[13.5px] font-semibold mb-3"><Calculator size={16} className="text-accent" />Dose by weight{weight ? <span className="font-normal text-ink-3">· {weight} kg</span> : <span className="font-normal text-ink-3">· enter the weight above</span>}</div>
      <div className="grid grid-cols-2 sm:grid-cols-[minmax(0,1.6fr)_90px_110px] gap-2 items-end">
        <label className="col-span-2 sm:col-span-1 flex flex-col gap-1"><span className="text-[12px] font-semibold text-ink-2">Medicine</span>
          <Select aria-label="Medicine for dose" value={key} onChange={(e) => pick(e.target.value)} className="!h-10">{DOSE_PRESETS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</Select></label>
        <label className="flex flex-col gap-1"><span className="text-[12px] font-semibold text-ink-2">mg per kg</span><DecimalInput aria-label="mg per kg per dose" value={mgPerKg} max={100} onValue={setMgPerKg} className="!h-10 text-center" /></label>
        <label className="flex flex-col gap-1"><span className="text-[12px] font-semibold text-ink-2">mg in 1 mL</span><DecimalInput aria-label="mg in 1 mL" value={mgPerMl} max={1000} onValue={setMgPerMl} className="!h-10 text-center" /></label>
      </div>
      {key === 'custom' && <Input aria-label="Medicine name for dose" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name and strength, e.g. Amoxicillin syrup 250 mg/5 mL" className="!h-10 mt-2" />}
      {d && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <div role="status" className="rounded-[12px] bg-surface border border-line px-3.5 py-2">
            <span className="text-[20px] font-bold num">{d.ml} mL</span><span className="text-[13px] text-ink-3"> = {d.mg} mg per dose{pre.every ? `, ${pre.every}` : ''}</span>
            {d.capped && <div className="text-[11.5px] text-warn-ink">Capped at the {pre.maxMg} mg single-dose maximum</div>}
          </div>
          <Select aria-label="Dose pattern for calculated dose" value={pattern} onChange={(e) => setPattern(e.target.value)} className="!h-10 !w-[110px]">{['1-1-1', '1-0-1', '1-1-1-1', 'SOS'].map((x) => <option key={x}>{x}</option>)}</Select>
          <Input aria-label="Days for calculated dose" inputMode="numeric" value={String(days)} onChange={(e) => setDays(Math.min(60, Number(e.target.value.replace(/\D/g, '')) || 0))} className="!h-10 !w-[64px] text-center" />
          <Button size="sm" variant="primary" aria-label="Add this dose to the prescription" disabled={!medName || days < 1} onClick={() => onAdd({ name: `${medName} — ${d.ml} mL (${d.mg} mg)`, pattern, days, note: 'After food' })}><Plus size={14} />Add</Button>
        </div>
      )}
      <p className="text-[11.5px] text-ink-3 mt-2.5">{young ? <b className="text-bad-ink">Not for infants under 3 months. </b> : null}{pre.note ? `${pre.note}. ` : ''}Starting values only: check the dose for this child before prescribing.</p>
    </div>
  )
}
