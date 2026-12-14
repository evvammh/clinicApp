// Tooth chart (odontogram): both jaws, FDI numbering, conditions per tooth and per surface,
// and a glow on teeth that have planned treatment. Used on the visit screen, the patient page
// and the patient's Smile plan page.
import { useId, type KeyboardEvent } from 'react'
import { CONDS, COND_ORDER, ROWS, isUpper, kindOf, mesialRight, toothName, type Chart, type Dentition, type Surface, type ToothKind } from '../lib/dental'

const COL = 40, GAP = 16, H = 300, VW = 16 * COL + GAP
const CROWN_W: Record<ToothKind, number> = { molar: 31, premolar: 25, canine: 22, incisor: 21 }

/** Tooth outline drawn root-up in a 40-wide column: roots from y 12 to 58, crown from 58 to 94. */
function shape(kind: ToothKind) {
  const w = CROWN_W[kind], c = 20, l = c - w / 2, r = c + w / 2, neck = w * 0.78
  const nl = c - neck / 2, nr = c + neck / 2
  const crown = kind === 'incisor' || kind === 'canine'
    ? `M${nl} 58 L${nr} 58 Q${r + 1} 74 ${r - 2} 88 Q${c + (kind === 'canine' ? 0 : 3)} ${kind === 'canine' ? 98 : 94} ${l + 2} 88 Q${l - 1} 74 ${nl} 58 Z`
    : `M${nl} 58 L${nr} 58 Q${r + 2} 66 ${r} 80 Q${r - 1} 93 ${c + 6} 93 Q${c} 89 ${c - 6} 93 Q${l + 1} 93 ${l} 80 Q${l - 2} 66 ${nl} 58 Z`
  const roots = kind === 'molar'
    ? [`M${nl} 58 Q${nl - 2} 34 ${nl + 3} 16 Q${nl + 7} 30 ${c - 1} 58`, `M${c + 1} 58 Q${nr - 7} 30 ${nr - 3} 16 Q${nr + 2} 34 ${nr} 58`]
    : [`M${nl} 58 Q${c - 4} ${kind === 'canine' ? 6 : 16} ${c} ${kind === 'canine' ? 6 : 14} Q${c + 4} ${kind === 'canine' ? 6 : 16} ${nr} 58`]
  const canals = kind === 'molar' ? [[nl + 4, 56, nl + 4, 24], [nr - 4, 56, nr - 4, 24]] : [[c, 56, c, kind === 'canine' ? 14 : 20]]
  return { crown, roots, canals }
}

function SurfaceBox({ x, y, upper, mesialOnRight, fill }: { x: number; y: number; upper: boolean; mesialOnRight: boolean; fill: (s: Surface) => string }) {
  const s = 26, i = 9, a = x, b = y, A = x + s, B = y + s, ia = x + i, ib = y + i, iA = x + s - i, iB = y + s - i
  const top: Surface = upper ? 'B' : 'L', bottom: Surface = upper ? 'L' : 'B'
  const right: Surface = mesialOnRight ? 'M' : 'D', left: Surface = mesialOnRight ? 'D' : 'M'
  const stroke = 'rgb(var(--ink) / .28)'
  return (
    <g strokeWidth="1" stroke={stroke}>
      <path d={`M${a} ${b}L${A} ${b}L${iA} ${ib}L${ia} ${ib}Z`} fill={fill(top)} />
      <path d={`M${A} ${b}L${A} ${B}L${iA} ${iB}L${iA} ${ib}Z`} fill={fill(right)} />
      <path d={`M${A} ${B}L${a} ${B}L${ia} ${iB}L${iA} ${iB}Z`} fill={fill(bottom)} />
      <path d={`M${a} ${B}L${a} ${b}L${ia} ${ib}L${ia} ${iB}Z`} fill={fill(left)} />
      <rect x={ia} y={ib} width={s - 2 * i} height={s - 2 * i} fill={fill('O')} />
    </g>
  )
}

export function ToothChart({ chart, dentition, planned = [], selected, onSelect, glowOrder, label = 'Tooth chart' }: {
  chart: Chart; dentition: Dentition; planned?: string[]; selected?: string | string[] | null; onSelect?: (fdi: string) => void
  /** Smile plan page: planned teeth light up one after another in this order. */
  glowOrder?: string[]; label?: string
}) {
  const isSel = (f: string) => (Array.isArray(selected) ? selected.includes(f) : selected === f)
  const rows = ROWS[dentition]
  const n = rows.upper.length
  const x0 = (VW - (n * COL + GAP)) / 2
  const xOf = (i: number) => x0 + i * COL + (i >= n / 2 ? GAP : 0)
  const key = (fdi: string) => (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect?.(fdi) } }

  const tooth = (fdi: string, i: number) => {
    const up = isUpper(fdi), x = xOf(i), st = chart[fdi] ?? {}, cond = st.c ? CONDS[st.c] : null
    const g = shape(kindOf(fdi))
    const missing = st.c === 'missing', isPlanned = planned.includes(fdi), sel = isSel(fdi)
    const order = glowOrder?.indexOf(fdi) ?? -1
    const crownFill = st.c === 'crown' ? 'url(#crownGold)' : st.c === 'implant' ? 'rgb(var(--surface))' : cond?.surfaces ? `${cond.color}22` : 'rgb(var(--surface))'
    const surf = (s: Surface) => (cond?.surfaces && ((st.s?.length ? st.s : ['O']) as Surface[]).includes(s) ? cond.color : missing ? 'transparent' : 'rgb(var(--surface))')
    // The tooth is drawn root-up; lower teeth are mirrored so roots point down
    const toothY = up ? 0 : H
    const tf = up ? `translate(${x} 0)` : `translate(${x} ${toothY}) scale(1 -1)`
    const boxY = up ? 100 : H - 100 - 26
    const numY = up ? 142 : H - 134
    const name = `Tooth ${fdi}, ${toothName(fdi)}${cond ? `, ${cond.label.toLowerCase()}${cond.surfaces && st.s?.length ? ` (${st.s.join('')})` : ''}` : ''}${isPlanned ? ', treatment planned' : ''}`
    return (
      <g key={fdi} role={onSelect ? 'button' : 'img'} aria-label={name} aria-pressed={onSelect ? sel : undefined} tabIndex={onSelect ? 0 : undefined}
        onClick={onSelect ? () => onSelect(fdi) : undefined} onKeyDown={onSelect ? key(fdi) : undefined}
        className={onSelect ? 'cursor-pointer outline-none [&:focus-visible>rect:first-child]:stroke-[rgb(var(--accent))]' : undefined}
        style={order >= 0 ? { animation: `toothIn .5s ${0.15 + order * 0.25}s both cubic-bezier(.2,.8,.2,1)` } : undefined}>
        <rect x={x + 1} y={up ? 2 : H / 2 + 2} width={COL - 2} height={H / 2 - 4} rx="10" fill={sel ? 'rgb(var(--accent) / .12)' : 'transparent'} stroke={sel ? 'rgb(var(--accent))' : 'transparent'} strokeWidth="1.5" />
        {isPlanned && <ellipse cx={x + 20} cy={up ? 62 : H - 62} rx="21" ry="40" fill="rgb(var(--accent) / .35)" filter="url(#glow)" style={{ animation: `toothGlow 2.2s ${order >= 0 ? 0.4 + order * 0.25 : 0}s ease-in-out infinite` }} />}
        <g transform={tf} opacity={missing ? 0.28 : 1}>
          {st.c === 'implant'
            ? <g><rect x="15" y="20" width="10" height="38" rx="3" fill="#14b8a6" />{[26, 33, 40, 47].map((yy) => <line key={yy} x1="13" x2="27" y1={yy} y2={yy - 3} stroke="rgb(var(--surface))" strokeWidth="2" />)}</g>
            : g.roots.map((d, k) => <path key={k} d={d} fill="rgb(var(--surface))" stroke="rgb(var(--ink) / .45)" strokeWidth="1.4" strokeDasharray={missing ? '3 3' : undefined} />)}
          {st.c === 'rct' && g.canals.map(([a, b, c, d], k) => <line key={k} x1={a} y1={b} x2={c} y2={d} stroke="#8b5cf6" strokeWidth="3.2" strokeLinecap="round" />)}
          <path d={g.crown} fill={crownFill} stroke={st.c === 'crown' ? '#b45309' : 'rgb(var(--ink) / .55)'} strokeWidth="1.5" strokeDasharray={missing ? '3 3' : undefined} />
          {st.c === 'extract' && <g stroke="#dc2626" strokeWidth="3.4" strokeLinecap="round"><line x1="8" y1="14" x2="32" y2="92" /><line x1="32" y1="14" x2="8" y2="92" /></g>}
        </g>
        {!missing && <SurfaceBox x={x + 7} y={boxY} upper={up} mesialOnRight={mesialRight(fdi)} fill={surf} />}
        <text x={x + 20} y={numY} textAnchor="middle" fontSize="11.5" fontWeight={sel || isPlanned ? 700 : 500} fill={sel || isPlanned ? 'rgb(var(--accent-ink))' : 'rgb(var(--ink) / .5)'}>{fdi}</text>
      </g>
    )
  }

  return (
    <div className={onSelect ? 'overflow-x-auto -mx-1 px-1 pb-1' : undefined}>
      {/* Tappable on the visit screen: keep teeth big enough to tap, scrolling sideways on phones. Read-only: fit the width. */}
      <svg viewBox={`0 0 ${VW} ${H}`} className={`w-full max-w-[860px] mx-auto block h-auto select-none ${onSelect ? 'min-w-[540px]' : ''}`} role="group" aria-label={label}>
        <defs>
          <linearGradient id="crownGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fde68a" /><stop offset="1" stopColor="#f59e0b" /></linearGradient>
          <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5" /></filter>
        </defs>
        <line x1={VW / 2} x2={VW / 2} y1="8" y2={H - 8} stroke="rgb(var(--ink) / .12)" strokeDasharray="4 5" />
        <line x1="8" x2={VW - 8} y1={H / 2} y2={H / 2} stroke="rgb(var(--ink) / .08)" />
        <text x="4" y={H / 2 + 4} fontSize="9.5" fill="rgb(var(--ink) / .38)" fontWeight="600" letterSpacing=".06em">R</text>
        <text x={VW - 4} y={H / 2 + 4} fontSize="9.5" fill="rgb(var(--ink) / .38)" fontWeight="600" letterSpacing=".06em" textAnchor="end">L</text>
        {rows.upper.map(tooth)}
        {rows.lower.map(tooth)}
      </svg>
    </div>
  )
}

export function ChartLegend({ planned = true }: { planned?: boolean }) {
  return (
    <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-[12px] text-ink-3">
      {COND_ORDER.map((k) => <span key={k} className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ background: CONDS[k].color, opacity: k === 'missing' ? 0.6 : 1 }} />{CONDS[k].label}</span>)}
      {planned && <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-accent shadow-[0_0_8px_rgb(var(--accent))]" />Treatment planned</span>}
    </div>
  )
}

// ---------------------------------------------------------------- mouth view
// The two arches as you see them looking into an open mouth: upper arch on top (front teeth at the top),
// lower arch below. Each tooth is seen from above, so its five surfaces are still there to mark.

const FACTOR: Record<ToothKind, number> = { molar: 1.3, premolar: 0.98, canine: 0.92, incisor: 0.86 }
const DEPTH: Record<ToothKind, number> = { molar: 0.94, premolar: 0.86, canine: 0.82, incisor: 0.56 }

/** Points along an arch, spaced by true arc length so big molars get their room. */
function archPlaces(teeth: string[], upper: boolean, cx: number, a: number, b: number, yEdge: number, T: number) {
  const N = 600, ts: number[] = [], cum: number[] = [0]
  for (let i = 0; i <= N; i++) ts.push(-T + (2 * T * i) / N)
  for (let i = 1; i <= N; i++) { const t = (ts[i] + ts[i - 1]) / 2; cum.push(cum[i - 1] + Math.hypot(a * Math.cos(t), b * Math.sin(t)) * ((2 * T) / N)) }
  const L = cum[N], w = teeth.map((f) => FACTOR[kindOf(f)]), total = w.reduce((x, y) => x + y, 0)
  let acc = 0
  return teeth.map((f, i) => {
    const target = ((acc + w[i] / 2) / total) * L; acc += w[i]
    let k = 1; while (k < N && cum[k] < target) k++
    const t = ts[k - 1] + ((target - cum[k - 1]) / (cum[k] - cum[k - 1] || 1)) * (ts[k] - ts[k - 1])
    const x = cx + a * Math.sin(t), y = upper ? yEdge + b * (1 - Math.cos(t)) : yEdge - b * (1 - Math.cos(t))
    return { f, x, y, t, rot: upper ? (t * 180) / Math.PI : 180 - (t * 180) / Math.PI, wide: (L / total) * w[i] * 0.86 }
  })
}

export function MouthChart({ chart, dentition, planned = [], selected, onSelect, glowOrder, label = 'Teeth in the mouth' }: {
  chart: Chart; dentition: Dentition; planned?: string[]; selected?: string | string[] | null; onSelect?: (fdi: string) => void; glowOrder?: string[]; label?: string
}) {
  const uid = useId().replace(/:/g, '')
  const child = dentition === 'child'
  const VW = 480, VH = child ? 400 : 486, cx = VW / 2
  const a = child ? 160 : 200, b = child ? 112 : 146, T = child ? 1.6 : 1.68, yTop = 40, yBot = VH - 40
  const rows = ROWS[dentition]
  const upper = archPlaces(rows.upper, true, cx, a, b, yTop, T)
  const lower = archPlaces(rows.lower, false, cx, a, b, yBot, T)
  const isSel = (f: string) => (Array.isArray(selected) ? selected.includes(f) : selected === f)
  const key = (fdi: string) => (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect?.(fdi) } }
  const gum = (ps: { x: number; y: number }[]) => 'M' + ps.map((q) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join(' L')

  const tooth = ({ f, x, y, t, rot, wide }: ReturnType<typeof archPlaces>[number], up: boolean) => {
    const kind = kindOf(f), w = wide, h = wide * DEPTH[kind], st = chart[f] ?? {}, cond = st.c ? CONDS[st.c] : null
    const missing = st.c === 'missing', isPlanned = planned.includes(f), sel = isSel(f), order = glowOrder?.indexOf(f) ?? -1
    const rx = Math.min(w, h) * (kind === 'molar' ? 0.32 : kind === 'premolar' ? 0.42 : 0.5)
    const iw = w * (kind === 'incisor' ? 0.5 : 0.4), ih = h * (kind === 'incisor' ? 0.3 : 0.4)
    const [W2, H2, I2, J2] = [w / 2, h / 2, iw / 2, ih / 2]
    const mesialPlusX = [1, 3, 5, 7].includes(+f[0])
    const fill = (sf: Surface) => (cond?.surfaces && ((st.s?.length ? st.s : ['O']) as Surface[]).includes(sf) ? cond.color : 'rgb(var(--surface))')
    const out = up ? [Math.sin(t), -Math.cos(t)] : [Math.sin(t), Math.cos(t)]
    const lab = h / 2 + 13
    const name = `Tooth ${f}, ${toothName(f)}${cond ? `, ${cond.label.toLowerCase()}${cond.surfaces && st.s?.length ? ` (${st.s.join('')})` : ''}` : ''}${isPlanned ? ', treatment planned' : ''}`
    const cp = `${uid}c${f}`
    return (
      <g key={f} role={onSelect ? 'button' : 'img'} aria-label={name} aria-pressed={onSelect ? sel : undefined} tabIndex={onSelect ? 0 : undefined}
        onClick={onSelect ? () => onSelect(f) : undefined} onKeyDown={onSelect ? key(f) : undefined}
        className={onSelect ? 'cursor-pointer outline-none [&:focus-visible_.ring]:stroke-[rgb(var(--accent))]' : undefined}
        style={order >= 0 ? { animation: `toothIn .5s ${0.15 + order * 0.25}s both cubic-bezier(.2,.8,.2,1)` } : undefined}>
        <circle cx={x} cy={y} r={Math.max(w, h) * 0.7} fill="transparent" />
        {isPlanned && <ellipse cx={x} cy={y} rx={w * 0.85} ry={w * 0.85} fill="rgb(var(--accent) / .45)" filter={`url(#${uid}glow)`} style={{ animation: `toothGlow 2.2s ${order >= 0 ? 0.4 + order * 0.25 : 0}s ease-in-out infinite` }} />}
        <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${sel ? 1.1 : 1})`} opacity={missing ? 0.45 : 1}>
          <clipPath id={cp}><rect x={-W2} y={-H2} width={w} height={h} rx={rx} /></clipPath>
          {missing ? <rect x={-W2} y={-H2} width={w} height={h} rx={rx} fill="none" stroke="rgb(var(--ink) / .5)" strokeWidth="1.4" strokeDasharray="3 3" />
            : st.c === 'crown' ? <rect x={-W2} y={-H2} width={w} height={h} rx={rx} fill={`url(#${uid}gold)`} stroke="#b45309" strokeWidth="1.5" />
            : (
              <g clipPath={`url(#${cp})`} stroke="rgb(var(--ink) / .2)" strokeWidth=".8">
                <path d={`M${-W2} ${-H2}H${W2}L${I2} ${-J2}H${-I2}Z`} fill={fill('B')} />
                <path d={`M${-W2} ${H2}H${W2}L${I2} ${J2}H${-I2}Z`} fill={fill('L')} />
                <path d={`M${W2} ${-H2}V${H2}L${I2} ${J2}V${-J2}Z`} fill={fill(mesialPlusX ? 'M' : 'D')} />
                <path d={`M${-W2} ${-H2}V${H2}L${-I2} ${J2}V${-J2}Z`} fill={fill(mesialPlusX ? 'D' : 'M')} />
                <rect x={-I2} y={-J2} width={iw} height={ih} fill={fill('O')} />
              </g>
            )}
          {!missing && st.c !== 'crown' && <rect className="ring" x={-W2} y={-H2} width={w} height={h} rx={rx} fill="none" stroke={sel ? 'rgb(var(--accent))' : 'rgb(var(--ink) / .5)'} strokeWidth={sel ? 2.6 : 1.4} />}
          {st.c === 'crown' && sel && <rect x={-W2 - 2} y={-H2 - 2} width={w + 4} height={h + 4} rx={rx + 2} fill="none" stroke="rgb(var(--accent))" strokeWidth="2.6" />}
          {st.c === 'rct' && <g><circle r={Math.min(w, h) * 0.2} fill="#8b5cf6" /><circle r={Math.min(w, h) * 0.32} fill="none" stroke="#8b5cf6" strokeWidth="1.6" /></g>}
          {st.c === 'implant' && <g stroke="#14b8a6" strokeWidth="2.2" strokeLinecap="round"><circle r={Math.min(w, h) * 0.3} fill="#14b8a633" /><line x1={-Math.min(w, h) * 0.2} x2={Math.min(w, h) * 0.2} /><line y1={-Math.min(w, h) * 0.2} y2={Math.min(w, h) * 0.2} /></g>}
          {st.c === 'extract' && <g stroke="#dc2626" strokeWidth="3" strokeLinecap="round"><line x1={-W2} y1={-H2} x2={W2} y2={H2} /><line x1={W2} y1={-H2} x2={-W2} y2={H2} /></g>}
        </g>
        <text x={x + out[0] * lab} y={y + out[1] * lab + 4} textAnchor="middle" fontSize="11.5" fontWeight={sel || isPlanned ? 700 : 500} fill={sel || isPlanned ? 'rgb(var(--accent-ink))' : 'rgb(var(--ink) / .5)'}>{f}</text>
      </g>
    )
  }

  return (
    <svg viewBox={`0 0 ${VW} ${VH}`} className="w-full max-w-[460px] mx-auto block h-auto select-none" role="group" aria-label={label}>
      <defs>
        <linearGradient id={`${uid}gold`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fde68a" /><stop offset="1" stopColor="#f59e0b" /></linearGradient>
        <filter id={`${uid}glow`} x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="6" /></filter>
        <radialGradient id={`${uid}mouth`} cx=".5" cy=".5" r=".55"><stop offset="0" stopColor="rgb(244 114 182 / .10)" /><stop offset="1" stopColor="rgb(244 114 182 / 0)" /></radialGradient>
      </defs>
      <ellipse cx={cx} cy={VH / 2} rx={a * 0.9} ry={(yBot - yTop) / 2 - 20} fill={`url(#${uid}mouth)`} />
      <path d={gum(upper)} fill="none" stroke="rgb(236 72 153 / .16)" strokeWidth={upper[0].wide * 1.55} strokeLinecap="round" strokeLinejoin="round" />
      <path d={gum(lower)} fill="none" stroke="rgb(236 72 153 / .16)" strokeWidth={lower[0].wide * 1.55} strokeLinecap="round" strokeLinejoin="round" />
      <text x={cx} y={yTop + b * 0.62} textAnchor="middle" fontSize="11" fontWeight="600" letterSpacing=".12em" fill="rgb(var(--ink) / .32)">UPPER</text>
      <text x={cx} y={yBot - b * 0.62 + 4} textAnchor="middle" fontSize="11" fontWeight="600" letterSpacing=".12em" fill="rgb(var(--ink) / .32)">LOWER</text>
      <text x="6" y={VH / 2 + 4} fontSize="12" fontWeight="700" fill="rgb(var(--ink) / .3)">R</text>
      <text x={VW - 6} y={VH / 2 + 4} fontSize="12" fontWeight="700" fill="rgb(var(--ink) / .3)" textAnchor="end">L</text>
      {upper.map((q) => tooth(q, true))}
      {lower.map((q) => tooth(q, false))}
    </svg>
  )
}
