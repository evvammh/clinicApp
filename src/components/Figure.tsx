// Animated exercise figures, drawn in code.
// Each exercise has a start pose (a) and an end pose (b); the figure moves between them
// with a short hold at each end. Angles are absolute, in degrees: 0 points right, 90 points down.

import { useEffect, useRef, useState } from 'react'

type Limb = 'lUpper' | 'lFore' | 'rUpper' | 'rFore' | 'lThigh' | 'lShin' | 'rThigh' | 'rShin' | 'lFoot' | 'rFoot'
export interface Pose {
  root: [number, number] // hip
  torso: number // hip → shoulder
  spine?: number // bend of the back: + arches up, − sags
  neck: number // shoulder → head
  lUpper: number; lFore: number; rUpper: number; rFore: number
  lThigh: number; lShin: number; rThigh: number; rShin: number
  lFoot?: number; rFoot?: number
  rForeLen?: number // < 1 when the forearm points at the viewer
}
type Prop = { kind: 'floor' | 'mat' | 'wall' | 'table' | 'step' | 'towel' | 'band' | 'chair'; x?: number; y?: number; w?: number; h?: number; to?: [number, number] }
interface Spec { a: Pose; b: Pose; props?: Prop[]; glow?: Limb | 'torso' | 'neck' | 'hip'; period?: number }

const L = { torso: 28, neck: 10, head: 6.4, upper: 15, fore: 14, thigh: 20, shin: 19, foot: 7 }
const FLOOR = 89

// ---------- reusable poses ----------
const stand = (x = 60, extra: Partial<Pose> = {}): Pose => ({
  root: [x, 50], torso: -90, neck: -90, lUpper: 95, lFore: 100, rUpper: 85, rFore: 80, lThigh: 92, lShin: 90, rThigh: 88, rShin: 90, ...extra,
})
const supine = (extra: Partial<Pose> = {}): Pose => ({
  root: [62, 82], torso: 180, neck: 180, lUpper: 2, lFore: 0, rUpper: -2, rFore: 0, lThigh: 0, lShin: 0, rThigh: 0, rShin: 0, lFoot: -90, rFoot: -90, ...extra,
})
const kneesBent = { lThigh: -45, lShin: 48, rThigh: -48, rShin: 45, lFoot: 0, rFoot: 0 }
const quad = (extra: Partial<Pose> = {}): Pose => ({
  root: [40, 66], torso: -14, neck: -10, lUpper: 92, lFore: 90, rUpper: 88, rFore: 90, lThigh: 92, lShin: 180, rThigh: 88, rShin: 180, lFoot: 180, rFoot: 180, ...extra,
})
const side = (extra: Partial<Pose> = {}): Pose => ({
  root: [56, 78], torso: 180, neck: 185, lUpper: 120, lFore: 200, rUpper: 10, rFore: 0, lThigh: 18, lShin: 172, rThigh: 18, rShin: 172, lFoot: 100, rFoot: 100, ...extra,
})

export const EXERCISE_POSES: Record<string, Spec> = {
  // Knee
  'quad-sets': { a: supine({ rThigh: -6, rShin: 6 }), b: supine(), props: [{ kind: 'mat' }, { kind: 'towel', x: 80, y: 85 }], glow: 'rThigh' },
  slr: { a: supine({ lThigh: -45, lShin: 48, lFoot: 0 }), b: supine({ lThigh: -45, lShin: 48, lFoot: 0, rThigh: -38, rShin: -38, rFoot: -128 }), props: [{ kind: 'mat' }], glow: 'rThigh' },
  'heel-slides': { a: supine(), b: supine({ rThigh: -55, rShin: 50, rFoot: 0 }), props: [{ kind: 'mat' }], glow: 'rShin' },
  'mini-squats': {
    a: stand(52, { rUpper: 25, rFore: 0, lUpper: 30, lFore: 5 }),
    b: stand(50, { root: [50, 58], torso: -78, rUpper: 30, rFore: 0, lUpper: 35, lFore: 5, lThigh: 55, lShin: 122, rThigh: 50, rShin: 125 }),
    props: [{ kind: 'table', x: 80, y: 54, w: 34 }], glow: 'rThigh',
  },
  'step-ups': {
    a: stand(48),
    b: stand(62, { root: [64, 44], rThigh: 70, rShin: 95, lThigh: 112, lShin: 118, lFoot: 30 }),
    props: [{ kind: 'step', x: 62, y: 76, w: 34 }], glow: 'rThigh', period: 3,
  },
  'wall-sit': {
    a: stand(36, { lUpper: 92, rUpper: 88 }),
    b: stand(36, { root: [36, 68], lThigh: 2, lShin: 90, rThigh: -2, rShin: 90, lUpper: 80, lFore: 20, rUpper: 80, rFore: 15 }),
    props: [{ kind: 'wall', x: 28 }], glow: 'rThigh', period: 3.4,
  },
  // Lower back
  'pelvic-tilt': { a: supine({ ...kneesBent }), b: supine({ ...kneesBent, root: [62, 80], torso: 184, spine: 2 }), props: [{ kind: 'mat' }], glow: 'hip' },
  bridging: { a: supine({ ...kneesBent }), b: supine({ ...kneesBent, root: [63, 68], torso: 155, neck: 175, lThigh: -12, lShin: 66, rThigh: -15, rShin: 64 }), props: [{ kind: 'mat' }], glow: 'hip' },
  'cat-camel': { a: quad({ spine: 4.5, neck: 65 }), b: quad({ spine: -4, neck: -35 }), props: [{ kind: 'mat' }], glow: 'torso' },
  'bird-dog': { a: quad(), b: quad({ rUpper: -8, rFore: -8, lThigh: 178, lShin: 182, lFoot: 270 }), props: [{ kind: 'mat' }], glow: 'torso', period: 3.2 },
  // Neck
  'chin-tucks': { a: stand(60, { neck: -62 }), b: stand(60, { neck: -92 }), glow: 'neck' },
  'neck-iso': { a: stand(58, { rUpper: 35, rFore: -112 }), b: stand(58, { rUpper: 38, rFore: -110, neck: -84 }), glow: 'neck', period: 2.2 },
  'trap-stretch': { a: stand(58, { rUpper: -70, rFore: 150 }), b: stand(58, { rUpper: -62, rFore: 160, neck: -45 }), glow: 'neck', period: 3.4 },
  // Shoulder
  pendulum: {
    a: { root: [36, 52], torso: -22, neck: -15, lUpper: 72, lFore: 84, rUpper: 72, rFore: 68, lThigh: 95, lShin: 90, rThigh: 82, rShin: 90 },
    b: { root: [36, 52], torso: -22, neck: -15, lUpper: 72, lFore: 84, rUpper: 108, rFore: 112, lThigh: 95, lShin: 90, rThigh: 82, rShin: 90 },
    props: [{ kind: 'table', x: 66, y: 68, w: 46 }], glow: 'rUpper', period: 2.2,
  },
  'finger-climb': { a: stand(64, { rUpper: -15, rFore: -40 }), b: stand(64, { rUpper: -68, rFore: -80 }), props: [{ kind: 'wall', x: 90 }], glow: 'rUpper', period: 3.2 },
  'band-er': { a: stand(56, { rUpper: 90, rFore: 0 }), b: stand(56, { rUpper: 90, rFore: 0, rForeLen: 0.35 }), props: [{ kind: 'band', to: [104, 37] }], glow: 'rFore' },
  // Hip
  clamshells: { a: side({ lThigh: 12, lShin: 165, rThigh: 12, rShin: 165 }), b: side({ lThigh: 12, lShin: 165, rThigh: -18, rShin: 141 }), props: [{ kind: 'mat' }], glow: 'rThigh' },
  'side-abd': { a: side({ lThigh: 2, lShin: 2, rThigh: 0, rShin: 0, lFoot: -80, rFoot: -80 }), b: side({ lThigh: 2, lShin: 2, rThigh: -28, rShin: -28, lFoot: -80, rFoot: -110 }), props: [{ kind: 'mat' }], glow: 'rThigh' },
  // Ankle
  'ankle-pumps': { a: supine({ rFoot: -20, lFoot: -20 }), b: supine({ rFoot: -118, lFoot: -118 }), props: [{ kind: 'mat' }], glow: 'rShin', period: 1.8 },
  'calf-raises': { a: stand(56, { rUpper: 40, rFore: 0, lUpper: 45, lFore: 0, lFoot: 0, rFoot: 0 }), b: stand(56, { root: [56, 44], rUpper: 45, rFore: 5, lUpper: 50, lFore: 5, lFoot: 52, rFoot: 52 }), props: [{ kind: 'chair', x: 80 }], glow: 'rShin' },
  balance: { a: stand(58), b: stand(58, { torso: -92, lThigh: 100, lShin: 178, lFoot: 260, rUpper: 60, lUpper: 120 }), glow: 'rShin', period: 3.6 },
}

// ---------- geometry ----------
const rad = (d: number) => (d * Math.PI) / 180
const step = ([x, y]: [number, number], ang: number, len: number): [number, number] => [x + len * Math.cos(rad(ang)), y + len * Math.sin(rad(ang))]

function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const m = (x: number, y: number) => x + (y - x) * t
  const out = { ...a } as Pose
  for (const k of Object.keys(b) as (keyof Pose)[]) {
    const av = a[k], bv = b[k]
    if (Array.isArray(av) && Array.isArray(bv)) (out as any)[k] = [m(av[0], bv[0]), m(av[1], bv[1])]
    else if (typeof bv === 'number') (out as any)[k] = m(typeof av === 'number' ? av : k === 'rForeLen' ? 1 : k === 'spine' ? 0 : bv, bv)
  }
  return out
}

function joints(p: Pose) {
  const hip = p.root
  const sh = step(hip, p.torso, L.torso)
  const head = step(sh, p.neck, L.neck)
  const arm = (u: number, f: number, fl = 1) => { const e = step(sh, u, L.upper); return [e, step(e, f, L.fore * fl)] as const }
  const leg = (th: number, sn: number, ft?: number) => { const k = step(hip, th, L.thigh); const an = step(k, sn, L.shin); return [k, an, step(an, ft ?? sn - 90, L.foot)] as const }
  return { hip, sh, head, lArm: arm(p.lUpper, p.lFore), rArm: arm(p.rUpper, p.rFore, p.rForeLen ?? 1), lLeg: leg(p.lThigh, p.lShin, p.lFoot), rLeg: leg(p.rThigh, p.rShin, p.rFoot) }
}

// One clock for every figure on screen
const subs = new Set<(t: number) => void>()
let raf = 0
function tick(now: number) { subs.forEach((f) => f(now / 1000)); raf = subs.size ? requestAnimationFrame(tick) : 0 }
function subscribe(f: (t: number) => void) { subs.add(f); if (!raf) raf = requestAnimationFrame(tick); return () => { subs.delete(f) } }

const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** 0 → 1 → 0 with holds at both ends. */
function phase(t: number) {
  const x = t % 1
  const s = (v: number) => v * v * (3 - 2 * v)
  if (x < 0.12) return 0
  if (x < 0.48) return s((x - 0.12) / 0.36)
  if (x < 0.62) return 1
  return 1 - s((x - 0.62) / 0.38)
}

export function ExerciseFigure({ id, size = 120, frame, className, offset = 0 }: { id: string; size?: number; frame?: 'a' | 'b'; className?: string; offset?: number }) {
  const spec = EXERCISE_POSES[id]
  const ref = useRef<SVGSVGElement>(null)
  const [t, setT] = useState(frame === 'b' ? 1 : frame === 'a' ? 0 : reduced ? 1 : 0)
  useEffect(() => {
    if (frame || reduced || !spec) return
    let visible = false
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting })
    if (ref.current) io.observe(ref.current)
    const period = spec.period ?? 2.6
    const un = subscribe((s) => { if (visible) setT(phase(s / period + offset)) })
    return () => { un(); io.disconnect() }
  }, [frame, spec, offset])
  if (!spec) return ( // a typed exercise: a simple figure, no animation
    <svg viewBox="0 0 120 96" width={size} height={(size * 96) / 120} className={className} role="img" aria-label="Exercise">
      <line x1="16" y1="86" x2="104" y2="86" stroke="rgb(var(--ink) / .12)" strokeWidth="3" strokeLinecap="round" />
      <circle cx="60" cy="20" r="8" fill="rgb(var(--ink) / .82)" />
      <path d="M60 30 L60 56 M60 56 L50 84 M60 56 L70 84 M60 36 L42 48 M60 36 L78 48" stroke="rgb(var(--ink) / .82)" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="60" cy="46" r="15" fill="rgb(var(--accent))" opacity=".14" />
    </svg>
  )
  const vb = frameFor(id)
  const p = lerpPose(spec.a, spec.b, t)
  const j = joints(p)
  const glow = spec.glow
  const near = 'rgb(var(--ink) / .82)', far = 'rgb(var(--ink) / .26)', hot = 'rgb(var(--accent))'
  const seg = (a: [number, number], b: [number, number], w: number, c: string, key: string) => <line key={key} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={c} strokeWidth={w} strokeLinecap="round" />
  const glowOn = 0.25 + 0.75 * t
  const isHot = (k: string) => glow === k
  const col = (k: string, base: string) => (isHot(k) ? hot : base)
  const ctrl = (() => { // spine curve control point
    const mx = (j.hip[0] + j.sh[0]) / 2, my = (j.hip[1] + j.sh[1]) / 2
    const a = rad(p.torso - 90)
    return [mx + Math.cos(a) * (p.spine ?? 0) * 1.6, my + Math.sin(a) * (p.spine ?? 0) * 1.6]
  })()

  return (
    <svg ref={ref} viewBox={`0 ${vb.y} 120 ${vb.h}`} width={size} height={(size * vb.h) / 120} className={className} role="img" aria-label="Exercise demonstration">
      {/* props behind the figure */}
      {(spec.props ?? [{ kind: 'floor' }]).concat(spec.props?.some((x) => x.kind === 'floor' || x.kind === 'mat') ? [] : [{ kind: 'floor' }]).map((pr, i) => <PropShape key={i} p={pr} />)}
      {glow && (
        <circle cx={glow === 'hip' ? j.hip[0] : glow === 'neck' ? j.head[0] : glow === 'torso' ? ctrl[0] : (glowPoint(j, glow)[0])} cy={glow === 'hip' ? j.hip[1] : glow === 'neck' ? j.head[1] : glow === 'torso' ? ctrl[1] : glowPoint(j, glow)[1]}
          r="13" fill="rgb(var(--accent))" opacity={0.16 * glowOn} />
      )}
      {/* far side */}
      {seg(j.lLeg[0], j.lLeg[1], 6, col('lShin', far), 'ls')}
      {seg(j.hip, j.lLeg[0], 7, col('lThigh', far), 'lt')}
      {seg(j.lLeg[1], j.lLeg[2], 4, far, 'lf')}
      {seg(j.sh, j.lArm[0], 5.5, col('lUpper', far), 'lu')}
      {seg(j.lArm[0], j.lArm[1], 5, far, 'lfa')}
      {/* body */}
      <path d={`M${j.hip[0]} ${j.hip[1]} Q${ctrl[0]} ${ctrl[1]} ${j.sh[0]} ${j.sh[1]}`} fill="none" stroke={isHot('torso') || isHot('hip') ? hot : near} strokeWidth="10" strokeLinecap="round" />
      <line x1={j.sh[0]} y1={j.sh[1]} x2={(j.sh[0] + j.head[0]) / 2} y2={(j.sh[1] + j.head[1]) / 2} stroke={isHot('neck') ? hot : near} strokeWidth="5" strokeLinecap="round" />
      <circle cx={j.head[0]} cy={j.head[1]} r={L.head} fill={isHot('neck') ? hot : near} />
      {/* near side */}
      {seg(j.hip, j.rLeg[0], 7.5, col('rThigh', near), 'rt')}
      {seg(j.rLeg[0], j.rLeg[1], 6.5, col('rShin', near), 'rs')}
      {seg(j.rLeg[1], j.rLeg[2], 4.5, near, 'rf')}
      {seg(j.sh, j.rArm[0], 6, col('rUpper', near), 'ru')}
      {seg(j.rArm[0], j.rArm[1], 5.5, col('rFore', near), 'rfa')}
      {spec.props?.filter((x) => x.kind === 'band').map((b, i) => <line key={'b' + i} x1={j.rArm[1][0]} y1={j.rArm[1][1]} x2={b.to![0]} y2={b.to![1]} stroke="rgb(var(--accent-2))" strokeWidth="2.2" strokeLinecap="round" />)}
      {spec.props?.filter((x) => x.kind === 'towel').map((b, i) => <circle key={'t' + i} cx={b.x} cy={b.y} r="4.2" fill="rgb(var(--accent-2))" opacity=".85" />)}
    </svg>
  )
}

/** Fit the frame to how high the figure reaches (lying exercises get a short, wide frame). */
const frames = new Map<string, { y: number; h: number }>()
function frameFor(id: string) {
  const hit = frames.get(id); if (hit) return hit
  const spec = EXERCISE_POSES[id]
  let top = FLOOR
  for (const pose of [spec.a, spec.b, lerpPose(spec.a, spec.b, 0.5)]) {
    const j = joints(pose)
    const pts = [j.hip, j.sh, j.head, ...j.lArm, ...j.rArm, ...j.lLeg, ...j.rLeg]
    for (const [, y] of pts) top = Math.min(top, y)
    top = Math.min(top, j.head[1] - L.head)
  }
  if (spec.props?.some((x) => x.kind === 'wall' || x.kind === 'chair')) top = Math.min(top, 30)
  const y = Math.max(-8, Math.floor(top - 10))
  const f = { y, h: Math.max(46, FLOOR + 5 - y) }
  frames.set(id, f)
  return f
}

function glowPoint(j: ReturnType<typeof joints>, g: Limb): [number, number] {
  const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  switch (g) {
    case 'rThigh': return mid(j.hip, j.rLeg[0])
    case 'lThigh': return mid(j.hip, j.lLeg[0])
    case 'rShin': return mid(j.rLeg[0], j.rLeg[1])
    case 'lShin': return mid(j.lLeg[0], j.lLeg[1])
    case 'rUpper': return mid(j.sh, j.rArm[0])
    case 'lUpper': return mid(j.sh, j.lArm[0])
    case 'rFore': return mid(j.rArm[0], j.rArm[1])
    default: return j.hip
  }
}

function PropShape({ p }: { p: Prop }) {
  const line = 'rgb(var(--ink) / .14)', fill = 'rgb(var(--ink) / .06)'
  switch (p.kind) {
    case 'floor': return <line x1="4" x2="116" y1={FLOOR + 1} y2={FLOOR + 1} stroke={line} strokeWidth="1.5" strokeLinecap="round" />
    case 'mat': return <rect x="8" y={FLOOR - 2} width="104" height="5" rx="2.5" fill="rgb(var(--accent) / .18)" />
    case 'wall': return <rect x={(p.x ?? 28) - 4} y="-6" width="4" height={FLOOR + 7} rx="1" fill={fill} stroke={line} />
    case 'table': return <g><rect x={p.x} y={p.y} width={p.w} height="4" rx="1.5" fill={fill} stroke={line} /><line x1={(p.x ?? 0) + (p.w ?? 0) - 5} x2={(p.x ?? 0) + (p.w ?? 0) - 5} y1={(p.y ?? 0) + 4} y2={FLOOR} stroke={line} strokeWidth="2" /><line x1={(p.x ?? 0) + 5} x2={(p.x ?? 0) + 5} y1={(p.y ?? 0) + 4} y2={FLOOR} stroke={line} strokeWidth="2" /><line x1="4" x2="116" y1={FLOOR + 1} y2={FLOOR + 1} stroke={line} strokeWidth="1.5" /></g>
    case 'step': return <rect x={p.x} y={p.y} width={p.w} height={FLOOR + 1 - (p.y ?? 0)} rx="2" fill={fill} stroke={line} />
    case 'chair': return <g stroke={line} strokeWidth="2" fill="none" strokeLinecap="round"><path d={`M${p.x} 40 V${FLOOR} M${p.x} 62 H${(p.x ?? 0) + 22} V${FLOOR}`} /></g>
    default: return null
  }
}
