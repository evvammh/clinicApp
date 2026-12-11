import { motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'

/** Recovery journey: range of motion rising as a filled area, pain falling as a line, goal and normal marked. */
export function JourneyChart({ points, normal, goal, romLabel }: { points: { label: string; pain: number; rom: number }[]; normal: number; goal?: number; romLabel: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(640)
  const [hover, setHover] = useState<number | null>(null)
  useEffect(() => {
    const el = ref.current; if (!el) return
    const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); return () => ro.disconnect()
  }, [])
  const H = 260, L = 40, Rr = 40, T = 24, B = 34
  const n = points.length
  const X = (i: number) => L + (n === 1 ? (w - L - Rr) / 2 : (i / (n - 1)) * (w - L - Rr))
  const top = Math.max(normal, ...points.map((p) => p.rom))
  const Yr = (v: number) => T + (1 - v / top) * (H - T - B)
  const Yp = (v: number) => T + (1 - v / 10) * (H - T - B)
  const romPath = points.map((p, i) => `${i ? 'L' : 'M'}${X(i)} ${Yr(p.rom)}`).join(' ')
  const painPath = points.map((p, i) => `${i ? 'L' : 'M'}${X(i)} ${Yp(p.pain)}`).join(' ')
  const area = `${romPath} L${X(n - 1)} ${H - B} L${X(0)} ${H - B} Z`
  const small = w < 520
  const every = Math.max(1, Math.ceil(n / (small ? 4 : 8)))
  return (
    <div ref={ref} className="relative w-full" onMouseLeave={() => setHover(null)}>
      <svg width={w} height={H} className="block overflow-visible" role="img" aria-label={`${romLabel} rising and pain falling across ${n} sessions`}>
        <defs>
          <linearGradient id="romArea" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="rgb(var(--accent))" stopOpacity=".32" /><stop offset="1" stopColor="rgb(var(--accent))" stopOpacity="0" /></linearGradient>
          <linearGradient id="romLine" x1="0" x2="1"><stop offset="0" stopColor="rgb(var(--accent))" /><stop offset="1" stopColor="rgb(var(--accent-2))" /></linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => <line key={f} x1={L} x2={w - Rr} y1={T + f * (H - T - B)} y2={T + f * (H - T - B)} stroke="rgb(var(--ink) / .06)" />)}
        {/* axes labels: degrees left, pain right */}
        {[0, 0.5, 1].map((f) => <text key={'l' + f} x={L - 8} y={T + (1 - f) * (H - T - B) + 4} textAnchor="end" fontSize="11" fill="rgb(var(--ink-3))">{Math.round(top * f)}°</text>)}
        {[0, 5, 10].map((v) => <text key={'r' + v} x={w - Rr + 8} y={Yp(v) + 4} fontSize="11" fill="#E08A0B">{v}</text>)}
        <line x1={L} x2={w - Rr} y1={Yr(normal)} y2={Yr(normal)} stroke="rgb(var(--good-dot))" strokeDasharray="4 5" />
        <text x={w - Rr - 4} y={Yr(normal) - 6} textAnchor="end" fontSize="11" fontWeight="600" fill="rgb(var(--good-ink))">Normal {normal}°</text>
        {goal != null && goal !== normal && <><line x1={L} x2={w - Rr} y1={Yr(goal)} y2={Yr(goal)} stroke="rgb(var(--accent))" strokeDasharray="2 4" opacity=".6" /><text x={L + 6} y={Yr(goal) - 6} fontSize="11" fontWeight="600" fill="rgb(var(--accent-ink))">Goal {goal}°</text></>}
        <motion.path d={area} fill="url(#romArea)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.4 }} />
        <motion.path d={romPath} fill="none" stroke="url(#romLine)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }} />
        <motion.path d={painPath} fill="none" stroke="#E08A0B" strokeWidth="2.5" strokeDasharray="1 0" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, delay: 0.25, ease: [0.16, 1, 0.3, 1] }} />
        {points.map((p, i) => (
          <g key={i}>
            <motion.circle cx={X(i)} cy={Yr(p.rom)} r={hover === i ? 7 : 5} fill="rgb(var(--surface))" stroke="rgb(var(--accent))" strokeWidth="2.5" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.3 + i * 0.06 }} style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />
            <motion.circle cx={X(i)} cy={Yp(p.pain)} r={hover === i ? 5.5 : 3.5} fill="#E08A0B" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.5 + i * 0.06 }} style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />
            {i % every === 0 || i === n - 1 ? <text x={X(i)} y={H - 10} textAnchor="middle" fontSize="11" fill="rgb(var(--ink-3))">{p.label}</text> : null}
            <rect x={X(i) - 18} y={T} width="36" height={H - T - B} fill="transparent" onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
          </g>
        ))}
        {hover != null && <line x1={X(hover)} x2={X(hover)} y1={T} y2={H - B} stroke="rgb(var(--ink) / .15)" pointerEvents="none" />}
      </svg>
      {hover != null && (
        <div className="absolute pointer-events-none bg-ink text-on rounded-[12px] px-3 py-2 text-[12px] shadow-pop -translate-x-1/2 -translate-y-full whitespace-nowrap" style={{ left: Math.min(Math.max(X(hover), 70), w - 70), top: Math.min(Yr(points[hover].rom), Yp(points[hover].pain)) - 10 }}>
          <div className="font-semibold">Session {hover + 1} · {points[hover].label}</div>
          <div>{points[hover].rom}° · pain {points[hover].pain}/10</div>
        </div>
      )}
      <div className="flex flex-wrap gap-4 mt-2 text-[12.5px] text-ink-2">
        <span className="flex items-center gap-2"><span className="w-4 h-1 rounded grad" />{romLabel}</span>
        <span className="flex items-center gap-2"><span className="w-4 h-1 rounded bg-[#E08A0B]" />Pain (0–10, right)</span>
      </div>
    </div>
  )
}
