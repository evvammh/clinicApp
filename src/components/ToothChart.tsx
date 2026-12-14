// Tooth chart (odontogram): both jaws, FDI numbering, conditions per tooth and per surface,
// and a glow on teeth that have planned treatment. Used on the visit screen, the patient page
// and the patient's Smile plan page.
import { type KeyboardEvent } from 'react'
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
  chart: Chart; dentition: Dentition; planned?: string[]; selected?: string | null; onSelect?: (fdi: string) => void
  /** Smile plan page: planned teeth light up one after another in this order. */
  glowOrder?: string[]; label?: string
}) {
  const rows = ROWS[dentition]
  const n = rows.upper.length
  const x0 = (VW - (n * COL + GAP)) / 2
  const xOf = (i: number) => x0 + i * COL + (i >= n / 2 ? GAP : 0)
  const key = (fdi: string) => (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect?.(fdi) } }

  const tooth = (fdi: string, i: number) => {
    const up = isUpper(fdi), x = xOf(i), st = chart[fdi] ?? {}, cond = st.c ? CONDS[st.c] : null
    const g = shape(kindOf(fdi))
    const missing = st.c === 'missing', isPlanned = planned.includes(fdi), sel = selected === fdi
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
