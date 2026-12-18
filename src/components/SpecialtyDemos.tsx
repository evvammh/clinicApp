// The four specialty demos on the sign-in page: shown in the showcase card and on the phone demo.
import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import { useEffect, useState } from 'react'
import { MouthChart } from './ToothChart'
import { Ring } from './ui'
import type { ClinicTypeKey } from '../lib/data'
import type { Chart } from '../lib/dental'

/** A goniometer that measures by itself (physiotherapy card on the sign-in page). */
export function LiveGoniometer() {
  const deg = useMotionValue(10)
  const [shown, setShown] = useState(10)
  useEffect(() => {
    const c = animate(deg, [10, 118, 64, 132, 10], { duration: 9, repeat: Infinity, ease: 'easeInOut' })
    const off = deg.on('change', (v) => setShown(Math.round(v)))
    return () => { c.stop(); off() }
  }, [deg])
  const R = 120, CX = 170, CY = 40
  const x = useTransform(deg, (d) => CX + R * Math.cos((d * Math.PI) / 180))
  const y = useTransform(deg, (d) => CY + R * Math.sin((d * Math.PI) / 180))
  const arcPath = useTransform(deg, (d) => { const r = 52; const ex = CX + r * Math.cos((d * Math.PI) / 180), ey = CY + r * Math.sin((d * Math.PI) / 180); return `M${CX + r} ${CY} A${r} ${r} 0 0 1 ${ex} ${ey}` })
  const ticks = Array.from({ length: 19 }, (_, i) => i * 10)
  return (
    <div className="relative">
      <svg viewBox="0 0 340 180" className="w-full" aria-hidden="true">
        <path d={`M${CX - R - 8} ${CY} A${R + 8} ${R + 8} 0 0 0 ${CX + R + 8} ${CY}`} fill="rgb(var(--accent) / .06)" stroke="rgb(var(--accent) / .3)" />
        {ticks.map((t) => {
          const a = (t * Math.PI) / 180, big = t % 30 === 0
          return <line key={t} x1={CX + (R + 8) * Math.cos(a)} y1={CY + (R + 8) * Math.sin(a)} x2={CX + (R - (big ? 4 : 0)) * Math.cos(a)} y2={CY + (R - (big ? 4 : 0)) * Math.sin(a)} stroke="rgb(var(--ink))" strokeOpacity={big ? 0.5 : 0.22} strokeWidth={big ? 1.5 : 1} />
        })}
        <rect x={CX - R} y={CY - 10} width={R} height="20" rx="10" fill="rgb(var(--ink) / .12)" />
        <motion.path d={arcPath} fill="none" stroke="rgb(var(--accent))" strokeWidth="8" strokeLinecap="round" opacity=".55" />
        <motion.line x1={CX} y1={CY} x2={x} y2={y} stroke="rgb(var(--accent))" strokeWidth="18" strokeLinecap="round" />
        <circle cx={CX} cy={CY} r="13" fill="white" stroke="rgb(var(--accent))" strokeWidth="3" />
        <motion.circle cx={x} cy={y} r="11" fill="white" stroke="rgb(var(--accent))" strokeWidth="3" />
      </svg>
      <div className="absolute right-1 bottom-0 text-right">
        <div className="text-[44px] font-bold leading-none tracking-[-0.05em] num">{shown}°</div>
        <div className="text-[12px] text-[#62706b] font-medium">knee flexion · live</div>
      </div>
    </div>
  )
}

export const DEMO_TEETH: Chart = { 36: { c: 'caries', s: ['O', 'D'] }, 37: { c: 'caries', s: ['O'] }, 46: { c: 'rct' }, 26: { c: 'crown' }, 48: { c: 'extract' }, 15: { c: 'filled', s: ['O'] } }

export function PregnancyCard() {
  return (
    <div className="flex items-center gap-5 py-2">
      <Ring value={170 / 280} size={132} stroke={12}><div className="text-center leading-tight"><div className="text-[26px] font-bold num">24w</div><div className="text-[12px] text-[#62706b]">2 days</div></div></Ring>
      <div className="flex flex-col gap-2 text-[14px]">
        <div><div className="text-[12px] text-[#62706b]">EDD</div><div className="text-[19px] font-bold">3 Apr 2027</div></div>
        <div className="text-[#3c4a45]">2nd trimester · G2 P1 L1 A0</div>
        <div className="flex gap-1.5"><span className="px-2.5 py-1 rounded-full text-[12px] font-semibold bg-[rgb(var(--accent)/.1)] text-[rgb(var(--accent-ink))]">BP 118/76</span><span className="px-2.5 py-1 rounded-full text-[12px] font-semibold bg-[rgb(var(--accent)/.1)] text-[rgb(var(--accent-ink))]">Wt 64 kg</span></div>
      </div>
    </div>
  )
}

export function RxCard() {
  const lines = [['Paracetamol 650 mg', '1-0-1 · 3 days · After food'], ['Azithromycin 500 mg', '1-0-0 · 3 days']]
  return (
    <div className="flex flex-col gap-2.5 py-1">
      <div className="flex justify-between border-b-2 border-[rgb(var(--accent))] pb-2 text-[12.5px]"><b>Dr. Anil Kumar</b><span className="text-[#62706b]">Fever, sore throat · Viral fever</span></div>
      <div className="font-serif italic text-[26px] text-[rgb(var(--accent))] leading-none">℞</div>
      {lines.map(([a, b], i) => (
        <motion.div key={a} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.35 + i * 0.45 }} className="text-[13.5px]"><b>{i + 1}. {a}</b><div className="text-[#3c4a45]">{b}</div></motion.div>
      ))}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.4 }} className="text-[12.5px] text-[#3c4a45]"><b>Investigations:</b> CBC, Dengue NS1</motion.div>
    </div>
  )
}

export const SHOW: { type: ClinicTypeKey; title: string; body: () => React.ReactNode }[] = [
  { type: 'physio', title: 'Range of motion, measured', body: () => <LiveGoniometer /> },
  { type: 'dental', title: 'Tooth chart and Smile plan', body: () => <MouthChart chart={DEMO_TEETH} dentition="adult" planned={['36', '37']} glowOrder={['36', '37']} label="Example tooth chart" /> },
  { type: 'gynae', title: 'Pregnancy dated from the LMP', body: () => <PregnancyCard /> },
  { type: 'general', title: 'Prescriptions in seconds', body: () => <RxCard /> },
]

