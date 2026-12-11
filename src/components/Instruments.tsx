import clsx from 'clsx'
import { animate, motion, useMotionValue, useMotionValueEvent } from 'motion/react'
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import type { Region } from '../lib/data'

// Physio instruments drawn in code: body figure, pain dial, goniometer.

export function painColor(v: number | null) {
  if (v == null) return 'rgb(var(--accent))'
  if (v <= 3) return '#10A36C'
  if (v <= 6) return '#E08A0B'
  return '#E0412F'
}
const PAIN_WORDS = ['No pain', 'Very mild', 'Mild', 'Mild', 'Moderate', 'Moderate', 'Moderate', 'Severe', 'Severe', 'Very severe', 'Worst possible']

// ---------- Body figure ----------

export const SPOTS: Record<Region, { x: number; y: number; lx: number; ly: number; side: 'l' | 'r' }> = {
  Neck: { x: 100, y: 62, lx: 150, ly: 46, side: 'r' },
  Shoulder: { x: 68, y: 80, lx: -2, ly: 62, side: 'l' },
  'Lower back': { x: 100, y: 148, lx: 150, ly: 136, side: 'r' },
  Hip: { x: 80, y: 178, lx: -2, ly: 178, side: 'l' },
  Knee: { x: 116, y: 258, lx: 150, ly: 246, side: 'r' },
  Ankle: { x: 82, y: 330, lx: -2, ly: 318, side: 'l' },
}

export function BodyFigure({ value, pain, onPick, past = [] }: { value: Region; pain: number | null; onPick: (r: Region) => void; past?: Region[] }) {
  const regions = Object.keys(SPOTS) as Region[]
  const col = painColor(pain)
  const s = SPOTS[value]
  const intensity = pain == null ? 0.5 : 0.35 + (pain / 10) * 0.65
  return (
    <div className="relative w-[236px] h-[370px] mx-auto select-none">
      <svg width="236" height="370" viewBox="-18 0 236 370" className="absolute inset-0" aria-hidden="true">
        <defs>
          <linearGradient id="skin" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="rgb(var(--ink))" stopOpacity=".13" />
            <stop offset="1" stopColor="rgb(var(--ink))" stopOpacity=".06" />
          </linearGradient>
          <radialGradient id="heat">
            <stop offset="0" stopColor={col} stopOpacity={intensity} />
            <stop offset=".55" stopColor={col} stopOpacity={intensity * 0.35} />
            <stop offset="1" stopColor={col} stopOpacity="0" />
          </radialGradient>
        </defs>
        {/* floor shadow */}
        <ellipse cx="100" cy="356" rx="54" ry="7" fill="rgb(var(--ink))" opacity=".06" />
        <g fill="url(#skin)" stroke="url(#skin)" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="100" cy="30" rx="17" ry="21" stroke="none" />
          <path d="M91 48h18l2 16H89z" stroke="none" />
          <path d="M64 70c10-7 26-9 36-9s26 2 36 9c4 3 6 8 6 14l-6 56c-1 12-4 22-6 32H70c-2-10-5-20-6-32l-6-56c0-6 2-11 6-14z" stroke="none" />
          <path d="M70 172h60l4 18c-8 6-20 8-34 8s-26-2-34-8z" stroke="none" />
          <path d="M64 76 50 140l-6 58" fill="none" strokeWidth="16" />
          <path d="M136 76l14 64 6 58" fill="none" strokeWidth="16" />
          <path d="M86 190l-4 70-2 74" fill="none" strokeWidth="24" />
          <path d="M114 190l4 70 2 74" fill="none" strokeWidth="24" />
        </g>
        {/* faint joints */}
        {regions.map((r) => {
          const p = SPOTS[r]
          return <circle key={r} cx={p.x} cy={p.y} r="3" fill={past.includes(r) ? 'rgb(var(--accent))' : 'rgb(var(--ink) / .22)'} />
        })}
        {/* glowing spot */}
        <motion.g animate={{ x: s.x, y: s.y }} initial={false} transition={{ type: 'spring', stiffness: 170, damping: 20 }}>
          <circle r="44" fill="url(#heat)" />
          <circle r="10" fill="none" stroke={col} strokeWidth="2" className="pulse-ring" />
          <circle r="6" fill={col} stroke="rgb(var(--surface))" strokeWidth="2.5" />
        </motion.g>
        {regions.map((r) => {
          const p = SPOTS[r]
          const on = r === value
          const x2 = p.side === 'r' ? p.lx + 8 : p.lx + 70
          return <line key={r} x1={p.x} y1={p.y} x2={x2} y2={p.ly + 14} stroke={on ? col : 'rgb(var(--ink) / .14)'} strokeWidth={on ? 1.5 : 1} strokeDasharray={on ? '0' : '2 4'} />
        })}
      </svg>
      {regions.map((r) => {
        const p = SPOTS[r]
        const on = r === value
        return (
          <button key={r} type="button" aria-pressed={on} onClick={() => onPick(r)}
            className={clsx('absolute h-7 px-3 rounded-full text-[12px] font-semibold border whitespace-nowrap transition-all duration-200 active:scale-95', on ? 'text-white border-transparent shadow-glow' : 'bg-surface border-line-2 text-ink hover:border-accent')}
            style={{ left: p.lx + 18 + (p.side === 'l' ? 0 : 0), top: p.ly, background: on ? col : undefined }}>
            {r}
          </button>
        )
      })}
    </div>
  )
}

// ---------- Pain dial ----------

const DW = 300, DH = 176, CX = 150, CY = 156, R = 118
const angFor = (v: number) => Math.PI - (v / 10) * Math.PI // 0 → left, 10 → right
const pt = (a: number, r = R) => [CX + r * Math.cos(a), CY - r * Math.sin(a)]

export function PainDial({ value, onChange, previous }: { value: number | null; onChange: (v: number) => void; previous?: number }) {
  const ref = useRef<SVGSVGElement>(null)
  const [drag, setDrag] = useState(false)
  const pick = (e: RPointerEvent) => {
    const box = ref.current!.getBoundingClientRect()
    const x = ((e.clientX - box.left) / box.width) * DW - CX
    const y = CY - ((e.clientY - box.top) / box.height) * DH
    let a = Math.atan2(Math.max(y, -20), x)
    if (a < 0) a = x < 0 ? Math.PI : 0
    onChange(Math.round(((Math.PI - a) / Math.PI) * 10))
  }
  const v = value ?? 0
  const [hx, hy] = pt(angFor(v))
  const col = painColor(value)
  const segs = Array.from({ length: 11 }, (_, i) => i)
  return (
    <div className="flex flex-col items-center">
      <svg ref={ref} viewBox={`0 0 ${DW} ${DH}`} className="w-full max-w-[340px] touch-none cursor-pointer"
        role="slider" tabIndex={0} aria-label="Pain today, 0 to 10" aria-valuemin={0} aria-valuemax={10} aria-valuenow={value ?? undefined} aria-valuetext={value == null ? 'Not set' : `${value}, ${PAIN_WORDS[value]}`}
        onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); setDrag(true); pick(e) }}
        onPointerMove={(e) => drag && pick(e)} onPointerUp={() => setDrag(false)}
        onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); onChange(Math.min(10, v + 1)) } if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); onChange(Math.max(0, v - 1)) } }}>
        <defs>
          <linearGradient id="painGrad" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#10A36C" /><stop offset=".45" stopColor="#E9B10E" /><stop offset=".7" stopColor="#E08A0B" /><stop offset="1" stopColor="#E0412F" />
          </linearGradient>
        </defs>
        <path d={`M${CX - R} ${CY} A${R} ${R} 0 0 1 ${CX + R} ${CY}`} fill="none" stroke="rgb(var(--ink) / .07)" strokeWidth="22" strokeLinecap="round" />
        <path d={`M${CX - R} ${CY} A${R} ${R} 0 0 1 ${CX + R} ${CY}`} fill="none" stroke="url(#painGrad)" strokeWidth="22" strokeLinecap="round" opacity={value == null ? 0.35 : 0.95} />
        {segs.map((i) => {
          const [x1, y1] = pt(angFor(i), R - 20), [x2, y2] = pt(angFor(i), R - 28)
          const [tx, ty] = pt(angFor(i), R - 42)
          return (
            <g key={i}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgb(var(--ink) / .25)" strokeWidth="1.5" />
              <text x={tx} y={ty + 4} textAnchor="middle" fontSize="11" fontWeight={i === value ? 700 : 500} fill={i === value ? col : 'rgb(var(--ink-3))'}>{i}</text>
            </g>
          )
        })}
        {previous != null && (() => { const [px, py] = pt(angFor(previous), R + 16); return <g><circle cx={px} cy={py} r="3" fill="rgb(var(--ink-3))" /><text x={px} y={py - 7} textAnchor="middle" fontSize="9.5" fill="rgb(var(--ink-3))">last</text></g> })()}
        {value != null && (
          <motion.g initial={false} animate={{ x: hx, y: hy }} transition={{ type: 'spring', stiffness: 300, damping: 24 }}>
            <circle r="17" fill="rgb(var(--surface))" stroke={col} strokeWidth="4" style={{ filter: 'drop-shadow(0 4px 8px rgb(0 0 0 / .2))' }} />
            <circle r="5" fill={col} />
          </motion.g>
        )}
      </svg>
      <div className="-mt-[74px] h-[74px] flex flex-col items-center justify-end pointer-events-none">
        <motion.div key={value ?? 'x'} initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 20 }}
          className="text-[44px] font-bold leading-none num tracking-[-0.04em]" style={{ color: value == null ? 'rgb(var(--ink-4))' : col }}>
          {value ?? '–'}
        </motion.div>
        <div className="text-[12.5px] font-medium text-ink-3 mt-1">{value == null ? 'Drag or tap the dial' : PAIN_WORDS[value]}</div>
      </div>
    </div>
  )
}

// ---------- Goniometer ----------

const GW = 340, GH = 196, GX = 170, GY = 34, GR = 128

export function Goniometer({ value, onChange, normal, last, label }: { value: number; onChange: (v: number) => void; normal: number; last?: number; label: string }) {
  const ref = useRef<SVGSVGElement>(null)
  const max = Math.min(180, normal + 20)
  const mv = useMotionValue(value)
  const [shown, setShown] = useState(value)
  const [drag, setDrag] = useState(false)
  useMotionValueEvent(mv, 'change', (v) => setShown(v))
  useEffect(() => { if (!drag) { const c = animate(mv, value, { type: 'spring', stiffness: 160, damping: 18 }); return () => c.stop() } }, [value, drag, mv])

  const scale = 180 / max // draw so the full scale always fills the half circle
  const toRad = (deg: number) => (Math.min(deg, max) * scale * Math.PI) / 180
  const tip = (deg: number, r = GR) => [GX + r * Math.cos(toRad(deg)), GY + r * Math.sin(toRad(deg))]
  const pick = (e: RPointerEvent) => {
    const box = ref.current!.getBoundingClientRect()
    const x = ((e.clientX - box.left) / box.width) * GW - GX
    const y = ((e.clientY - box.top) / box.height) * GH - GY
    let a = (Math.atan2(Math.max(y, -10), x) * 180) / Math.PI
    if (a < 0) a = x < 0 ? 180 : 0
    const deg = Math.round(a / scale)
    const snapped = Math.max(0, Math.min(max, Math.round(deg / 1)))
    mv.set(snapped); onChange(snapped)
  }
  const [tx, ty] = tip(shown)
  const arc = (deg: number, r: number) => { const [x, y] = tip(deg, r); return `M${GX + r} ${GY} A${r} ${r} 0 0 1 ${x} ${y}` }
  const ticks = Array.from({ length: Math.floor(max / 10) + 1 }, (_, i) => i * 10)
  const pct = Math.round((value / normal) * 100)

  return (
    <div className="flex flex-col gap-2">
      <svg ref={ref} viewBox={`0 0 ${GW} ${GH}`} className="w-full max-w-[420px] touch-none cursor-grab active:cursor-grabbing select-none"
        role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-valuetext={`${value} degrees`}
        onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); setDrag(true); pick(e) }}
        onPointerMove={(e) => drag && pick(e)} onPointerUp={() => setDrag(false)} onPointerCancel={() => setDrag(false)}
        onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); onChange(Math.min(max, value + 5)) } if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); onChange(Math.max(0, value - 5)) } }}>
        <defs>
          <linearGradient id="gonio" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="rgb(var(--accent))" /><stop offset="1" stopColor="rgb(var(--accent-2))" /></linearGradient>
          <linearGradient id="limb" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="rgb(var(--ink) / .16)" /><stop offset="1" stopColor="rgb(var(--ink) / .10)" /></linearGradient>
        </defs>
        {/* protractor */}
        <path d={`M${GX - GR - 6} ${GY} A${GR + 6} ${GR + 6} 0 0 0 ${GX + GR + 6} ${GY}`} fill="rgb(var(--ink) / .03)" stroke="rgb(var(--ink) / .10)" />
        {ticks.map((d) => {
          const big = d % 30 === 0
          const [x1, y1] = tip(d, GR + 6), [x2, y2] = tip(d, GR - (big ? 8 : 3))
          const [lx, ly] = tip(d, GR + 18)
          return (
            <g key={d}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgb(var(--ink) / .3)" strokeWidth={big ? 1.4 : 1} />
              {big && <text x={lx} y={ly + 4} textAnchor="middle" fontSize="10" fill="rgb(var(--ink-3))">{d}°</text>}
            </g>
          )
        })}
        {/* normal marker */}
        {(() => { const [x1, y1] = tip(normal, GR - 30), [x2, y2] = tip(normal, GR + 6); return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgb(var(--good-dot))" strokeWidth="2" strokeDasharray="3 3" /> })()}
        {/* swept arc */}
        <path d={arc(shown, 54)} fill="none" stroke="url(#gonio)" strokeWidth="10" strokeLinecap="round" opacity=".9" />
        {last != null && <path d={arc(last, 40)} fill="none" stroke="rgb(var(--ink) / .2)" strokeWidth="4" strokeLinecap="round" />}
        {/* fixed limb (e.g. thigh) */}
        <rect x={GX - GR} y={GY - 11} width={GR} height="22" rx="11" fill="url(#limb)" />
        {/* ghost of last session */}
        {last != null && (() => { const [lx, ly] = tip(last, GR - 8); return <line x1={GX} y1={GY} x2={lx} y2={ly} stroke="rgb(var(--ink) / .18)" strokeWidth="18" strokeLinecap="round" strokeDasharray="2 6" /> })()}
        {/* moving limb */}
        <line x1={GX} y1={GY} x2={tx} y2={ty} stroke="url(#gonio)" strokeWidth="20" strokeLinecap="round" opacity=".92" />
        <circle cx={GX} cy={GY} r="15" fill="rgb(var(--surface))" stroke="rgb(var(--ink) / .2)" strokeWidth="2" />
        <circle cx={GX} cy={GY} r="5" fill="rgb(var(--ink))" />
        {/* handle */}
        <g style={{ filter: 'drop-shadow(0 4px 10px rgb(0 0 0 / .25))' }}>
          <circle cx={tx} cy={ty} r="14" fill="rgb(var(--surface))" stroke="rgb(var(--accent))" strokeWidth="3" />
          <path d={`M${tx - 4} ${ty - 3}l4 -4 4 4M${tx - 4} ${ty + 3}l4 4 4 -4`} stroke="rgb(var(--accent))" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </g>
      </svg>
      <div className="flex items-end justify-between gap-3 px-1">
        <div>
          <div className="text-[44px] font-bold leading-none num tracking-[-0.04em]">{Math.round(shown)}°</div>
          <div className="text-[12.5px] text-ink-3 mt-1">{pct}% of normal · normal {normal}°</div>
        </div>
        {last != null && (
          <div className={clsx('text-right text-[13px] font-semibold', value > last ? 'text-good-ink' : value < last ? 'text-bad-ink' : 'text-ink-3')}>
            {value === last ? 'Same as last' : `${value > last ? '+' : ''}${value - last}° since last`}
            <div className="text-[12px] font-normal text-ink-3">last {last}°</div>
          </div>
        )}
      </div>
    </div>
  )
}
