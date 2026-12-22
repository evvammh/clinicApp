// Gynaecology & obstetrics: pregnancy wheel, antenatal timeline, BP / weight / Hb trends with alerts,
// period tracker, and the mother's Baby journey link.
import clsx from 'clsx'
import { AlertTriangle, Baby, CalendarPlus, Check, CircleDot, RotateCcw, Send, Syringe, TestTube, Waves, X } from 'lucide-react'
import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { api } from '../lib/api'
import { pregnancyFrom, type Obs, type Patient } from '../lib/data'
import {
  ANC, addDays, ancStatus, ancWindow, babySize, cycleStats, daysBetween, fmtShort, isIso, nextAnc, vitalAlerts, vitalsSeries,
  type AncItem, type AncKind, type AncStatus, type VitalPoint,
} from '../lib/gynae'
import { todayIst } from '../lib/plans'
import { useApp, useRole } from '../lib/store'
import { whatsappUrl } from '../lib/util'
import { Badge, Button, Card, CardTitle, Input, Modal, Segmented } from './ui'

const TERM = 280
const KIND_ICON: Record<AncKind, typeof Baby> = { visit: Baby, scan: Waves, test: TestTube, injection: Syringe }
const lastObs = (p: Patient) => [...p.sessions].reverse().find((x) => x.obs)?.obs

// ---------------- Pregnancy wheel ----------------
const C = 150, R = 118, W = 24
const angle = (day: number) => (day / TERM) * Math.PI * 2 - Math.PI / 2
const pt = (day: number, r: number) => [C + r * Math.cos(angle(day)), C + r * Math.sin(angle(day))] as const
function arc(from: number, to: number, r: number) {
  const [x1, y1] = pt(from, r), [x2, y2] = pt(to, r)
  return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 ${to - from > TERM / 2 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`
}

/** A drag dial over the 40 weeks: where the handle sits, the date and what is due then. */
export function PregnancyWheel({ lmp, done, day, onDay }: { lmp: string; done?: Record<string, string>; day: number; onDay: (d: number) => void }) {
  const today = todayIst()
  const ga = Math.max(0, Math.min(TERM, daysBetween(lmp, today)))
  const svg = useRef<SVGSVGElement>(null)
  const dragging = useRef(false)
  const from = (e: RPointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * 300 - C, y = ((e.clientY - r.top) / r.height) * 300 - C
    let a = Math.atan2(y, x) + Math.PI / 2
    if (a < 0) a += Math.PI * 2
    let d = Math.round((a / (Math.PI * 2)) * TERM)
    // Don't jump across the top of the dial
    if (day > TERM - 40 && d < 40) d = TERM
    if (day < 40 && d > TERM - 40) d = 0
    onDay(d)
  }
  const inWindow = ANC.filter((i) => day >= i.from * 7 && day <= i.to * 7 + 6)
  const date = addDays(lmp, day)
  const [hx, hy] = pt(day, R)
  const [tx, ty] = pt(ga, R + W / 2 + 7)
  const tris = [[0, 97, 'rgb(var(--accent) / .28)'], [98, 195, 'rgb(var(--accent) / .55)'], [196, 280, 'rgb(var(--accent))']] as const
  return (
    <div className="flex flex-col items-center gap-2">
      <svg ref={svg} viewBox="0 0 300 300" className="w-full max-w-[300px] touch-none select-none cursor-grab active:cursor-grabbing"
        role="slider" tabIndex={0} aria-label="Pregnancy wheel" aria-valuemin={0} aria-valuemax={TERM} aria-valuenow={day}
        aria-valuetext={`${Math.floor(day / 7)} weeks ${day % 7} days, ${fmtShort(date)}`}
        onPointerDown={(e) => { dragging.current = true; (e.target as Element).setPointerCapture?.(e.pointerId); from(e) }}
        onPointerMove={(e) => dragging.current && from(e)}
        onPointerUp={() => { dragging.current = false }}
        onKeyDown={(e) => {
          const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 7, PageDown: -7 }[e.key]
          if (step) { e.preventDefault(); onDay(Math.max(0, Math.min(TERM, day + step))) }
        }}>
        <circle cx={C} cy={C} r={R} fill="none" stroke="rgb(var(--ink) / .06)" strokeWidth={W} />
        {tris.map(([a, b, col]) => <path key={a} d={arc(a, b + 0.6, R)} fill="none" stroke={col} strokeWidth={W} />)}
        {/* surface gaps between trimesters */}
        {[98, 196].map((d) => { const [x1, y1] = pt(d, R - W / 2 - 1), [x2, y2] = pt(d, R + W / 2 + 1); return <line key={d} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgb(var(--surface))" strokeWidth={2.5} /> })}
        {Array.from({ length: 41 }, (_, w) => {
          const [x1, y1] = pt(w * 7, R - W / 2 - 3), [x2, y2] = pt(w * 7, R - W / 2 - (w % 4 === 0 ? 9 : 5))
          return <line key={w} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgb(var(--ink) / .25)" strokeWidth={w % 4 === 0 ? 1.4 : 1} />
        })}
        {[4, 8, 12, 16, 20, 24, 28, 32, 36].map((w) => { const [x, y] = pt(w * 7, R - W / 2 - 19); return <text key={w} x={x} y={y + 3.5} textAnchor="middle" fontSize="10" fill="rgb(var(--ink-3))">{w}</text> })}
        {ANC.map((i) => {
          const st = ancStatus(i, ga, done)
          const [x, y] = pt(((i.from + i.to) / 2) * 7 + 3, R)
          return (
            <g key={i.id}>
              <circle cx={x} cy={y} r={5} fill={st === 'done' ? 'rgb(var(--good-dot))' : 'rgb(var(--surface))'} stroke={st === 'overdue' ? 'rgb(var(--bad-dot))' : st === 'done' ? 'rgb(var(--surface))' : 'rgb(var(--ink) / .45)'} strokeWidth={st === 'overdue' ? 2.2 : 1.6} />
              <title>{i.label}</title>
            </g>
          )
        })}
        <circle cx={tx} cy={ty} r={3.5} fill="rgb(var(--ink))" />
        <circle cx={hx} cy={hy} r={15} fill="rgb(var(--surface))" stroke="rgb(var(--accent))" strokeWidth={3} style={{ filter: 'drop-shadow(0 3px 6px rgb(0 0 0 / .22))' }} />
        <circle cx={hx} cy={hy} r={5} fill="rgb(var(--accent))" />
        <text x={C} y={C - 22} textAnchor="middle" fontSize="12" fill="rgb(var(--ink-3))">{day === ga ? 'Today' : day > ga ? `In ${Math.round((day - ga) / 7) || 1} wk${Math.round((day - ga) / 7) > 1 ? 's' : ''}` : 'Earlier'}</text>
        <text x={C} y={C + 6} textAnchor="middle" fontSize="28" fontWeight="700" fill="rgb(var(--ink))" letterSpacing="-0.5">{Math.floor(day / 7)}w {day % 7}d</text>
        <text x={C} y={C + 26} textAnchor="middle" fontSize="13" fontWeight="600" fill="rgb(var(--ink-2))">{new Date(date + 'T12:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</text>
        <text x={C} y={C + 44} textAnchor="middle" fontSize="11" fill="rgb(var(--accent-ink))" fontWeight="600">{inWindow.length ? (inWindow[0].label.length > 26 ? inWindow[0].label.slice(0, 25) + '…' : inWindow[0].label) : day >= TERM ? 'Due date' : ''}</text>
      </svg>
      <div className="flex gap-2">
        <Button size="sm" onClick={() => onDay(ga)}><RotateCcw size={13} />Today</Button>
        <Button size="sm" onClick={() => onDay(TERM)}>Due date · {fmtShort(addDays(lmp, TERM))}</Button>
      </div>
    </div>
  )
}

// ---------------- Antenatal timeline ----------------
const STATUS: Record<AncStatus, { tone: 'good' | 'accent' | 'bad' | 'grey'; label: string }> = {
  done: { tone: 'good', label: 'Done' }, due: { tone: 'accent', label: 'Due now' }, overdue: { tone: 'bad', label: 'Overdue' }, upcoming: { tone: 'grey', label: 'Upcoming' },
}
function AncRow({ i, lmp, ga, done, editable, onToggle, onFocus }: { i: AncItem; lmp: string; ga: number; done?: Record<string, string>; editable: boolean; onToggle: () => void; onFocus: () => void }) {
  const st = ancStatus(i, ga, done)
  const w = ancWindow(i, lmp)
  const Icon = KIND_ICON[i.kind]
  return (
    <li className={clsx('flex items-center gap-3 px-3 py-2.5 rounded-[14px]', st === 'due' && 'bg-accent/[.07]', st === 'overdue' && 'bg-bad-bg/60')}>
      <button type="button" onClick={onFocus} className="flex items-center gap-3 flex-1 min-w-0 text-left" aria-label={`Show ${i.label} on the wheel`}>
        <span className={clsx('w-8 h-8 rounded-full flex items-center justify-center shrink-0', st === 'done' ? 'bg-good-bg text-good-ink' : st === 'overdue' ? 'bg-bad-bg text-bad-ink' : st === 'due' ? 'grad text-white' : 'bg-ink/[.06] text-ink-3')}>
          {st === 'done' ? <Check size={15} /> : <Icon size={15} />}
        </span>
        <span className="min-w-0">
          <span className="block text-[13.5px] font-semibold leading-tight">{i.label}</span>
          <span className="block text-[12px] text-ink-3 leading-tight mt-0.5">{st === 'done' ? `Done ${fmtShort(done![i.id])}` : `${i.from}–${i.to + 1} wks · ${fmtShort(w.from)} – ${fmtShort(w.to)}`}</span>
        </span>
      </button>
      {st !== 'done' && st !== 'upcoming' && <Badge tone={STATUS[st].tone}>{STATUS[st].label}</Badge>}
      {editable && (st === 'done'
        ? <button type="button" onClick={onToggle} className="text-[12px] text-ink-3 hover:text-ink px-1.5" aria-label={`Undo ${i.label}`}>Undo</button>
        : st !== 'upcoming' && <Button size="sm" onClick={onToggle} aria-label={`Mark ${i.label} done`}><Check size={13} />Done</Button>)}
    </li>
  )
}

/** Pregnancy wheel and the check-up / scan / test schedule from the LMP, with the Baby journey link. */
export function PregnancyCard({ p, lmp, editable = true }: { p: Patient; lmp: string; editable?: boolean }) {
  const s = useApp()
  const role = useRole()
  const today = todayIst()
  const ga = Math.max(0, Math.min(TERM, daysBetween(lmp, today)))
  const [day, setDay] = useState(ga)
  const [share, setShare] = useState(false)
  const [all, setAll] = useState(false)
  const done = p.anc
  const toggle = (id: string) => {
    const next = { ...(done ?? {}) }
    if (next[id]) delete next[id]
    else next[id] = today
    s.patchPatient(p.id, { anc: next })
  }
  const counts = ANC.reduce((m, i) => { const st = ancStatus(i, ga, done); m[st] = (m[st] ?? 0) + 1; return m }, {} as Record<AncStatus, number>)
  // Show what matters now: overdue and due, the next two coming up, and the last two done
  const visible = all ? ANC : ANC.filter((i) => {
    const st = ancStatus(i, ga, done)
    if (st === 'due' || st === 'overdue') return true
    if (st === 'upcoming') return ANC.filter((x) => ancStatus(x, ga, done) === 'upcoming').indexOf(i) < 2
    return ANC.filter((x) => ancStatus(x, ga, done) === 'done').slice(-2).includes(i)
  })
  const size = babySize(Math.floor(ga / 7))
  return (
    <Card>
      <CardTitle
        sub={<>{counts.overdue ? <span className="text-bad-ink font-semibold">{counts.overdue} overdue · </span> : null}{counts.done ?? 0} of {ANC.length} check-ups done{size ? <> · baby is the size of {size.en} {size.emoji}</> : null}</>}
        right={role.clinical ? <Button size="sm" variant="primary" onClick={() => setShare(true)}><Send size={14} />Baby journey</Button> : undefined}>
        Pregnancy journey
      </CardTitle>
      <div className="flex flex-wrap gap-5 items-start">
        <div className="w-full max-w-[300px] mx-auto sm:mx-0"><PregnancyWheel lmp={lmp} done={done} day={day} onDay={setDay} /></div>
        <div className="flex-1 min-w-[min(100%,300px)]">
          <ul className="flex flex-col gap-1" aria-label="Antenatal schedule">
            {visible.map((i) => <AncRow key={i.id} i={i} lmp={lmp} ga={ga} done={done} editable={editable} onToggle={() => toggle(i.id)} onFocus={() => setDay(Math.min(TERM, i.from * 7))} />)}
          </ul>
          <button type="button" onClick={() => setAll(!all)} className="mt-2 ml-3 text-[12.5px] font-semibold text-accent-ink hover:underline">{all ? 'Show only what matters now' : `Show all ${ANC.length} check-ups`}</button>
        </div>
      </div>
      <BabyShare open={share} onClose={() => setShare(false)} p={p} lmp={lmp} />
    </Card>
  )
}

// ---------------- Baby journey link ----------------
function babyText(first: string, clinic: string, lmp: string, done: Record<string, string> | undefined, link: string | undefined, lang: 'en' | 'hi') {
  const ga = daysBetween(lmp, todayIst())
  const w = Math.floor(ga / 7), size = babySize(w), next = nextAnc(ga, done)
  if (lang === 'hi') return [
    `नमस्ते ${first}, ${clinic} की ओर से आपकी प्रेगनेंसी जर्नी 🤰`,
    `आज आप ${w} हफ़्ते ${ga % 7} दिन की हैं${size ? `, बच्चा ${size.hi} ${size.emoji} जितना है` : ''}।`,
    next ? `अगली जाँच: ${next.hi} (${fmtShort(ancWindow(next, lmp).from, 'hi')} – ${fmtShort(ancWindow(next, lmp).to, 'hi')})` : '',
    link ? `हर हफ़्ते अपडेट होने वाला आपका पेज: ${link}` : '',
  ].filter(Boolean).join('\n')
  return [
    `Hello ${first}, your pregnancy journey from ${clinic} 🤰`,
    `Today you are ${w} weeks ${ga % 7} days${size ? `, and your baby is about the size of ${size.en} ${size.emoji}` : ''}.`,
    next ? `Next: ${next.label} (${fmtShort(ancWindow(next, lmp).from)} – ${fmtShort(ancWindow(next, lmp).to)})` : '',
    link ? `Your page, which updates every week: ${link}` : '',
  ].filter(Boolean).join('\n')
}

function BabyShare({ open, onClose, p, lmp }: { open: boolean; onClose: () => void; p: Patient; lmp: string }) {
  const s = useApp()
  const [lang, setLang] = useState<'en' | 'hi'>(s.lang)
  const first = p.name.split(' ')[0]
  const send = async () => {
    const w = window.open('', '_blank')
    let link: string | undefined
    if (s.mode === 'app') {
      try {
        const r = await api<{ token: string }>('share', { method: 'POST', body: { patientId: p.id, plan: {
          kind: 'baby', first, clinic: s.clinic.name, phone: s.clinic.phone, doctor: s.clinic.doctor, lang, lmp, done: p.anc ?? {},
        } } })
        link = `${location.origin}/?plan=${r.token}`
      } catch { s.toast('Could not save the link; sending the details as text.', 'info') }
    }
    const url = whatsappUrl(p.phone, babyText(first, s.clinic.name, lmp, p.anc, link, lang))
    if (w) w.location.href = url
    else window.open(url, '_blank', 'noopener')
    onClose()
  }
  const ga = daysBetween(lmp, todayIst()), size = babySize(Math.floor(ga / 7))
  return (
    <Modal open={open} onClose={onClose} title="Send Baby journey" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => void send()}><Send size={15} />Send on WhatsApp</Button></>}>
      <div className="flex flex-col gap-4 text-[14px]">
        <div className="rounded-[18px] grad text-white p-4 flex items-center gap-4">
          <div className="text-[44px] leading-none" aria-hidden="true">{size?.emoji ?? '🤰'}</div>
          <div><div className="text-[13px] opacity-85">{first} will see</div><div className="text-[18px] font-bold">{Math.floor(ga / 7)} weeks {ga % 7} days{size ? `, size of ${size.en}` : ''}</div></div>
        </div>
        <p className="text-ink-2">{first} gets a personal page that moves forward every day: how far along she is, her baby's size, her next check-up or scan, tips for this trimester and when to call you. It keeps working until the due date.</p>
        <div className="flex items-center justify-between gap-3"><span className="font-semibold text-[13px]">Language</span><Segmented value={lang} onChange={setLang} options={[{ value: 'en', label: 'English' }, { value: 'hi', label: 'हिंदी' }]} /></div>
        <Badge tone="grey">Only the LMP and which check-ups are done are shared, never other records.</Badge>
      </div>
    </Modal>
  )
}

// ---------------- Trends and alerts ----------------
interface Series { key: string; label: string; values: (number | undefined)[]; strong?: boolean; /** a point at or above this is flagged; defaults to the chart's limits */ over?: number }
export function TrendChart({ title, unit, dates, series, limits, domain, foot }: { title: string; unit: string; dates: string[]; series: Series[]; limits?: { y: number; label: string }[]; domain: [number, number]; foot?: string }) {
  const Wd = 300, H = 120, padL = 30, padR = 30, padT = 12, padB = 20
  const [lo0, hi0] = domain
  const all = series.flatMap((x) => x.values.filter((v): v is number => v !== undefined))
  const lo = Math.min(lo0, ...all, ...(limits ?? []).map((l) => l.y)) , hi = Math.max(hi0, ...all, ...(limits ?? []).map((l) => l.y))
  const n = dates.length
  const X = (i: number) => (n === 1 ? (padL + Wd - padR) / 2 : padL + (i / (n - 1)) * (Wd - padL - padR))
  const Y = (v: number) => padT + (1 - (v - lo) / (hi - lo || 1)) * (H - padT - padB)
  const [sel, setSel] = useState<number | null>(null)
  const latest = sel !== null ? ([series[0].values[sel], sel] as const) : series[0].values.map((v, i) => [v, i] as const).filter(([v]) => v !== undefined).pop()
  const ticks = [lo, (lo + hi) / 2, hi].map((v) => Math.round(v))
  return (
    <div className="rounded-[16px] border border-line p-3.5">
      <div className="flex items-baseline justify-between gap-2">
        <div className="text-[12.5px] font-semibold text-ink-2">{title}</div>
        {latest && <div className="text-right shrink-0" aria-live="polite"><div className="text-[17px] font-bold tracking-[-0.02em] whitespace-nowrap">{series.map((x) => x.values[latest[1]]).filter((v) => v !== undefined).join('/')}<span className="text-[11.5px] font-medium text-ink-3 ml-1">{unit}</span></div>{sel !== null && <div className="text-[11px] text-ink-3 -mt-0.5">on {fmtShort(dates[sel])}</div>}</div>}
      </div>
      <svg viewBox={`0 0 ${Wd} ${H}`} className="w-full mt-1" role="img" aria-label={`${title} over ${n} visits`} onMouseLeave={() => setSel(null)}>
        {sel !== null && <line x1={X(sel)} x2={X(sel)} y1={padT - 4} y2={H - padB} stroke="rgb(var(--ink) / .35)" strokeWidth={1.2} strokeDasharray="3 3" />}
        {ticks.map((t) => <g key={t}><line x1={padL} x2={Wd - padR} y1={Y(t)} y2={Y(t)} stroke="rgb(var(--ink) / .06)" /><text x={padL - 6} y={Y(t) + 3.5} textAnchor="end" fontSize="9.5" fill="rgb(var(--ink-4))">{t}</text></g>)}
        {limits?.map((l) => <g key={l.label}><line x1={padL} x2={Wd - padR} y1={Y(l.y)} y2={Y(l.y)} stroke="rgb(var(--bad-dot))" strokeDasharray="4 3" strokeWidth={1.2} opacity={0.7} /><text x={padL + 3} y={Y(l.y) - 3} fontSize="9" fill="rgb(var(--bad-ink))" opacity={0.85}>{l.label === 'low' ? 'low' : l.y}</text></g>)}
        {series.map((sr) => {
          const pts = sr.values.map((v, i) => (v === undefined ? null : [X(i), Y(v), v, i] as const)).filter(Boolean) as (readonly [number, number, number, number])[]
          const col = sr.strong === false ? 'rgb(var(--accent) / .55)' : 'rgb(var(--accent))'
          return (
            <g key={sr.key}>
              {pts.length > 1 && <path d={pts.map(([x, y], k) => `${k ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')} fill="none" stroke={col} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
              {pts.map(([x, y, v, i]) => {
                const over = sr.over !== undefined ? v >= sr.over : limits?.some((l) => v >= l.y && l.label !== 'low') || limits?.some((l) => l.label === 'low' && v < l.y)
                return <circle key={i} cx={x} cy={y} r={sel === i ? 6 : 4} fill={over ? 'rgb(var(--bad-dot))' : col} stroke="rgb(var(--surface))" strokeWidth={2}><title>{`${fmtShort(dates[i])}: ${sr.label} ${v} ${unit}`}</title></circle>
              })}
              {series.length > 1 && pts.length > 0 && <text x={pts[pts.length - 1][0] + 7} y={pts[pts.length - 1][1] + 3.5} fontSize="9.5" fill="rgb(var(--ink-3))">{sr.label}</text>}
            </g>
          )
        })}
        {dates.map((dt, i) => {
          const half = n === 1 ? (Wd - padL - padR) / 2 : (Wd - padL - padR) / (n - 1) / 2
          return <rect key={`hit${i}`} x={X(i) - half} y={0} width={half * 2} height={H} fill="transparent" className="cursor-pointer focus:outline-none" tabIndex={0} role="button"
            aria-label={`${fmtShort(dt)}: ${series.map((x) => (x.values[i] !== undefined ? `${x.label} ${x.values[i]}` : '')).filter(Boolean).join(', ')} ${unit}`}
            onMouseEnter={() => setSel(i)} onFocus={() => setSel(i)} onClick={() => setSel(i)} />
        })}
        {n > 0 && <text x={X(0)} y={H - 4} textAnchor={n === 1 ? 'middle' : 'start'} fontSize="9.5" fill="rgb(var(--ink-4))">{fmtShort(dates[0])}</text>}
        {n > 1 && <text x={X(n - 1)} y={H - 4} textAnchor="end" fontSize="9.5" fill="rgb(var(--ink-4))">{fmtShort(dates[n - 1])}</text>}
      </svg>
      {foot && <div className="text-[12px] text-ink-3 mt-0.5">{foot}</div>}
    </div>
  )
}

export function AlertList({ series, pregnant }: { series: VitalPoint[]; pregnant: boolean }) {
  const alerts = vitalAlerts(series, pregnant)
  if (!alerts.length) return null
  return (
    <ul className="flex flex-col gap-2" aria-label="Alerts">
      {alerts.map((a) => (
        <li key={a.title} role="alert" className={clsx('flex items-start gap-2.5 rounded-[14px] px-3.5 py-2.5 text-[13px]', a.tone === 'bad' ? 'bg-bad-bg text-bad-ink' : 'bg-warn-bg text-warn-ink')}>
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span><b className="font-semibold">{a.title}.</b> {a.detail}</span>
        </li>
      ))}
    </ul>
  )
}

/** BP, weight and Hb across visits, with red flags. `current` adds today's unsaved readings. */
export function VitalsTrends({ p, current, pregnant }: { p: Patient; current?: Obs; pregnant: boolean }) {
  const today = todayIst()
  const series = vitalsSeries(p.sessions, current ? { date: today, obs: current } : undefined)
  if (!series.length) return null
  const pick = (k: keyof VitalPoint) => series.filter((x) => x[k] !== undefined)
  const bp = pick('sys'), wt = pick('weight'), hb = pick('hb')
  const gain = wt.length > 1 ? wt[wt.length - 1].weight! - wt[0].weight! : null
  return (
    <Card>
      <CardTitle sub={`${series.length} reading${series.length > 1 ? 's' : ''}${current ? ', including today' : ''}`}>BP, weight and Hb</CardTitle>
      <div className="flex flex-col gap-3">
        <AlertList series={series} pregnant={pregnant} />
        <div className="grid grid-cols-[repeat(auto-fit,minmax(230px,1fr))] gap-3">
          {bp.length > 0 && <TrendChart title="Blood pressure" unit="mmHg" dates={bp.map((x) => x.date)} domain={[60, 150]} limits={[{ y: 140, label: '140' }, { y: 90, label: '90' }]}
            series={[{ key: 's', label: 'Sys', values: bp.map((x) => x.sys), over: 140 }, { key: 'd', label: 'Dia', values: bp.map((x) => x.dia), strong: false, over: 90 }]} />}
          {wt.length > 0 && <TrendChart title="Weight" unit="kg" dates={wt.map((x) => x.date)} domain={[Math.min(...wt.map((x) => x.weight!)) - 2, Math.max(...wt.map((x) => x.weight!)) + 2]}
            series={[{ key: 'w', label: 'Weight', values: wt.map((x) => x.weight) }]}
            foot={gain !== null ? `${gain >= 0 ? '+' : ''}${gain.toFixed(1)} kg since ${fmtShort(wt[0].date)}` : undefined} />}
          {hb.length > 0 && <TrendChart title="Haemoglobin" unit="g/dL" dates={hb.map((x) => x.date)} domain={[8, 14]} limits={[{ y: pregnant ? 11 : 12, label: 'low' }]}
            series={[{ key: 'h', label: 'Hb', values: hb.map((x) => x.hb) }]} />}
        </div>
      </div>
    </Card>
  )
}

// ---------------- Period tracker ----------------
function MonthGrid({ year, month, mark }: { year: number; month: number; mark: (iso: string) => { cls: string; title?: string } }) {
  const first = new Date(Date.UTC(year, month, 1))
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const lead = (first.getUTCDay() + 6) % 7
  const iso = (d: number) => `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  return (
    <div>
      <div className="text-[12.5px] font-semibold mb-1.5">{first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</div>
      <div className="grid grid-cols-7 gap-[3px] text-center">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <div key={i} className="text-[10px] text-ink-4">{d}</div>)}
        {Array.from({ length: lead }, (_, i) => <div key={'l' + i} />)}
        {Array.from({ length: days }, (_, i) => { const m = mark(iso(i + 1)); return <div key={i} title={m.title} className={clsx('h-7 rounded-[8px] flex items-center justify-center text-[11.5px] tabular-nums', m.cls)}>{i + 1}</div> })}
      </div>
    </div>
  )
}

/** Logged period start dates, predicted next period and fertile window, over three months. */
export function CycleCard({ p, lmp, editable = true }: { p: Patient; lmp?: string; editable?: boolean }) {
  const s = useApp()
  const today = todayIst()
  const [add, setAdd] = useState('')
  const starts = useMemo(() => [...new Set([...(p.periods ?? []), ...(isIso(lmp) ? [lmp] : [])])].filter(isIso).sort(), [p.periods, lmp])
  const st = cycleStats(starts, today)
  const log = (d: string) => { if (!isIso(d) || d > today) return; s.patchPatient(p.id, { periods: [...new Set([...(p.periods ?? []), d])].sort() }); setAdd('') }
  const remove = (d: string) => s.patchPatient(p.id, { periods: (p.periods ?? []).filter((x) => x !== d) })
  const mark = (iso: string) => {
    const isToday = iso === today
    const inPeriod = starts.some((d) => iso >= d && iso <= addDays(d, 4))
    const predicted = st && iso >= st.next && iso <= addDays(st.next, 4)
    const ov = st && iso === st.ovulation
    const fertile = st && iso >= st.fertileFrom && iso <= st.fertileTo
    return {
      cls: clsx(inPeriod ? 'bg-[rgb(var(--bad-dot))] text-white font-semibold' : predicted ? 'bg-bad-bg text-bad-ink border border-dashed border-[rgb(var(--bad-dot)/.6)]' : fertile ? 'bg-accent/[.14] text-accent-ink' : 'text-ink-2',
        ov && 'ring-2 ring-accent font-semibold', isToday && 'outline outline-2 outline-ink outline-offset-[-2px]'),
      title: inPeriod ? 'Period' : predicted ? 'Expected period' : ov ? 'Likely ovulation' : fertile ? 'Fertile window' : undefined,
    }
  }
  const [y, m] = [+today.slice(0, 4), +today.slice(5, 7) - 1]
  const months = [-1, 0, 1].map((k) => { const d = new Date(Date.UTC(y, m + k, 1)); return [d.getUTCFullYear(), d.getUTCMonth()] as const })
  return (
    <Card>
      <CardTitle sub="Log the first day of each period; the rest is worked out" right={st?.irregular ? <Badge tone="warn">Looks irregular</Badge> : st && st.lengths.length >= 2 ? <Badge tone="good">Regular</Badge> : undefined}>Period tracker</CardTitle>
      {!st ? (
        <p className="text-[13.5px] text-ink-3">No periods logged yet. Add the LMP above or a period start below.</p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-3 mb-4">
          {[
            ['Average cycle', `${st.avg} days`, st.lengths.length >= 2 ? `range ${st.min}–${st.max}` : 'assumed until 2 periods are logged'],
            [st.lateBy > 0 ? 'Period late' : 'Next period', st.lateBy > 0 ? `${st.lateBy} day${st.lateBy > 1 ? 's' : ''}` : fmtShort(st.next), st.lateBy > 0 ? `expected ${fmtShort(st.next)}` : `in ${daysBetween(today, st.next)} days`],
            ['Fertile window', `${fmtShort(st.fertileFrom)} – ${fmtShort(st.fertileTo)}`, `ovulation about ${fmtShort(st.ovulation)}`],
            ['Logged', `${starts.length} period${starts.length > 1 ? 's' : ''}`, `since ${fmtShort(starts[0])}`],
          ].map(([k, v, sub], i) => (
            <div key={k} className={clsx('rounded-[14px] px-3.5 py-2.5', i === 1 && st.lateBy > 7 ? 'bg-warn-bg' : 'bg-ink/[.035]')}>
              <div className="text-[11.5px] text-ink-3">{k}</div><div className="text-[16px] font-bold tracking-[-0.01em]">{v}</div><div className="text-[11.5px] text-ink-3">{sub}</div>
            </div>
          ))}
        </div>
      )}
      {st && st.lateBy > 7 && <p className="mb-4 text-[13px] text-warn-ink flex items-center gap-2"><CircleDot size={14} />Period is {st.lateBy} days late. Consider a pregnancy test.</p>}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-4">{months.map(([yy, mm]) => <MonthGrid key={`${yy}-${mm}`} year={yy} month={mm} mark={mark} />)}</div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-[11.5px] text-ink-3">
        <span className="flex items-center gap-1.5"><i className="w-3 h-3 rounded-[4px] bg-[rgb(var(--bad-dot))]" />Period</span>
        <span className="flex items-center gap-1.5"><i className="w-3 h-3 rounded-[4px] bg-bad-bg border border-dashed border-[rgb(var(--bad-dot)/.6)]" />Expected</span>
        <span className="flex items-center gap-1.5"><i className="w-3 h-3 rounded-[4px] bg-accent/[.14]" />Fertile</span>
        <span className="flex items-center gap-1.5"><i className="w-3 h-3 rounded-[4px] ring-2 ring-accent" />Ovulation</span>
      </div>
      {editable && (
        <div className="mt-4 pt-4 border-t border-line flex flex-wrap items-center gap-2">
          <Input type="date" aria-label="Period start date" value={add} max={today} onChange={(e) => setAdd(e.target.value)} className="!h-9 !w-[170px]" />
          <Button size="sm" onClick={() => log(add)} disabled={!add}><CalendarPlus size={14} />Log period start</Button>
          {(p.periods ?? []).slice(-6).map((d) => (
            <span key={d} className="inline-flex items-center gap-1 h-7 pl-2.5 pr-1 rounded-full bg-ink/[.06] text-[12px]">{fmtShort(d)}
              <button type="button" onClick={() => remove(d)} aria-label={`Remove ${d}`} className="w-5 h-5 rounded-full hover:bg-ink/10 flex items-center justify-center"><X size={12} /></button></span>
          ))}
        </div>
      )}
    </Card>
  )
}

// ---------------- Placement ----------------
/** On the visit screen, under the pregnancy card: journey or period tracker, and trends including today's readings. */
export function GynaeSessionExtras({ p }: { p: Patient }) {
  const s = useApp()
  const o = s.draft?.obs
  if (!o) return null
  const preg = o.pregnant ? pregnancyFrom(o.lmp, todayIst()) : null
  return (
    <>
      {preg && o.lmp ? <PregnancyCard p={p} lmp={o.lmp} /> : !o.pregnant ? <CycleCard p={p} lmp={o.lmp} /> : null}
      <VitalsTrends p={p} current={o} pregnant={o.pregnant} />
    </>
  )
}

/** On the patient page. */
export function GynaeOverview({ p }: { p: Patient }) {
  const o = lastObs(p)
  const preg = o?.pregnant ? pregnancyFrom(o.lmp, todayIst()) : null
  return (
    <>
      {preg && o?.lmp ? <PregnancyCard p={p} lmp={o.lmp} /> : !o?.pregnant ? <CycleCard p={p} lmp={o?.lmp} /> : null}
      <VitalsTrends p={p} pregnant={!!o?.pregnant} />
    </>
  )
}
