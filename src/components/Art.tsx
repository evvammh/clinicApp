import type { ClinicTypeKey, Region } from '../lib/data'
import clsx from 'clsx'

// Illustrations drawn in code, tinted by the clinic's accent colour.

const A = 'rgb(var(--accent))'
const AT = 'rgb(var(--accent) / .14)'
const AT2 = 'rgb(var(--accent) / .28)'

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <span className="inline-flex items-center justify-center rounded-[11px] grad shadow-glow flex-none" style={{ width: size, height: size }}>
      <svg width={size * 0.56} height={size * 0.56} viewBox="0 0 24 24" fill="none" stroke="rgb(var(--surface))" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 12h4l2-5 4 10 2-5h6" />
      </svg>
    </span>
  )
}

/** Small icon per clinic type, used on cards, chips and the header. */
export function TypeIcon({ type, size = 22, color = 'currentColor' }: { type: ClinicTypeKey; size?: number; color?: string }) {
  const p: Record<ClinicTypeKey, string> = {
    physio: 'M14 4.5a2 2 0 1 1-4 0 2 2 0 1 1 4 0M12 7l-1 6 4 2 1 6M11 13l-4 1-2 6M12 9l5 1 2-3',
    general: 'M6 3v6a4 4 0 0 0 8 0V3M10 13v2a5 5 0 0 0 10 0v-3M22 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
    gynae: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 12v9M9 18h6',
    dental: 'M8 3C5 3 3.5 5.5 4.5 9c.8 2.8 1 6 2 10 .6 2 2.5 2 2.8-.2L10 14h4l.7 4.8c.3 2.2 2.2 2.2 2.8.2 1-4 1.2-7.2 2-10C20.5 5.5 19 3 16 3c-1.6 0-2.6.8-4 .8S9.6 3 8 3z',
    paeds: 'M19 14a7 7 0 1 1-14 0 7 7 0 1 1 14 0M9.5 13h.01M14.5 13h.01M10 16.5a3 3 0 0 0 4 0M6 9.5a2.5 2.5 0 1 1 3.5-3.2M18 9.5a2.5 2.5 0 1 0-3.5-3.2',
    derm: 'M12 3s6 6.5 6 10.5a6 6 0 0 1-12 0C6 9.5 12 3 12 3zM19 3l.8 1.7 1.7.8-1.7.8L19 8l-.8-1.7-1.7-.8 1.7-.8z',
    eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={p[type]} />
    </svg>
  )
}

/** Larger scene per clinic type, shown on the setup screen. */
export function TypeScene({ type, className }: { type: ClinicTypeKey; className?: string }) {
  return (
    <svg viewBox="0 0 360 240" className={clsx('w-full h-auto', className)} role="img" aria-label="Illustration for the chosen clinic type">
      <defs>
        <radialGradient id="ball" cx=".35" cy=".3"><stop offset="0" stopColor="rgb(var(--accent-2))" /><stop offset="1" stopColor={A} /></radialGradient>
        <linearGradient id="sky" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={AT} /><stop offset="1" stopColor="rgb(var(--accent) / .04)" /></linearGradient>
      </defs>
      <rect width="360" height="240" rx="20" fill="url(#sky)" />
      <circle cx="292" cy="58" r="64" fill={AT} />
      <circle cx="58" cy="206" r="44" fill="rgb(var(--accent) / .08)" />
      <rect x="0" y="196" width="360" height="44" fill="rgb(var(--accent) / .10)" />
      <g style={{ animation: 'breathe 5s ease-in-out infinite', transformOrigin: '180px 140px' }}>
      {type === 'physio' && <PhysioScene />}
      {type === 'general' && <GeneralScene />}
      {type === 'gynae' && <GynaeScene />}
      {type === 'dental' && <DentalScene />}
      {type === 'paeds' && <PaedsScene />}
      {type === 'derm' && <DermScene />}
      {type === 'eye' && <EyeScene />}
      </g>
    </svg>
  )
}

function PhysioScene() {
  return (
    <g>
      {/* exercise mat */}
      <rect x="70" y="186" width="220" height="14" rx="7" fill={AT2} />
      {/* gym ball */}
      <circle cx="248" cy="156" r="32" fill="url(#ball)" />
      <path d="M220 146c18 8 38 8 56 0" stroke="rgb(var(--surface))" strokeOpacity=".5" strokeWidth="3" fill="none" />
      {/* person doing a lunge stretch */}
      <circle cx="150" cy="70" r="13" fill="rgb(var(--ink))" />
      <path d="M150 84l-6 44" stroke="rgb(var(--ink))" strokeWidth="12" strokeLinecap="round" />
      <path d="M146 96l34-14M146 98l-30 12" stroke="rgb(var(--ink))" strokeWidth="8" strokeLinecap="round" />
      <path d="M144 128l38 20 6 38M144 128l-30 26-28 30" stroke="rgb(var(--ink))" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      {/* motion arcs */}
      <path d="M190 64a40 40 0 0 1 20 30" stroke={A} strokeWidth="3" fill="none" strokeLinecap="round" strokeDasharray="2 7" />
      {/* dumbbell */}
      <g transform="translate(92 168)"><rect x="0" y="0" width="8" height="18" rx="2" fill={A} /><rect x="8" y="7" width="22" height="4" fill="rgb(var(--ink))" /><rect x="30" y="0" width="8" height="18" rx="2" fill={A} /></g>
    </g>
  )
}
function GeneralScene() {
  return (
    <g>
      <rect x="110" y="64" width="140" height="124" rx="14" fill="rgb(var(--surface))" stroke={AT2} strokeWidth="2" />
      <rect x="160" y="52" width="40" height="22" rx="6" fill={A} />
      <path d="M136 100h88M136 120h70M136 140h80M136 160h50" stroke={AT2} strokeWidth="6" strokeLinecap="round" />
      <path d="M250 100c30 0 30 50 0 60" stroke="rgb(var(--ink))" strokeWidth="5" fill="none" strokeLinecap="round" />
      <circle cx="250" cy="168" r="10" fill={A} />
      <path d="M86 118h20l6-14 10 30 6-16h18" stroke={A} strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  )
}
function DentalScene() {
  return (
    <g>
      <path d="M150 58c-26 0-38 22-30 50 7 24 8 50 16 82 5 18 22 18 25-2l6-40h26l6 40c3 20 20 20 25 2 8-32 9-58 16-82 8-28-4-50-30-50-14 0-22 7-34 7s-20-7-26-7z" fill="rgb(var(--surface))" stroke="rgb(var(--ink))" strokeWidth="4" />
      <path d="M150 84c10 6 26 6 36 0" stroke={AT2} strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M262 70l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill={A} />
      <path d="M96 120l3 6 6 3-6 3-3 6-3-6-6-3 6-3z" fill={A} opacity=".7" />
      <rect x="250" y="126" width="12" height="62" rx="6" fill={A} transform="rotate(18 256 156)" />
    </g>
  )
}
function PaedsScene() {
  return (
    <g>
      <circle cx="180" cy="122" r="56" fill="rgb(var(--accent-2) / .25)" stroke="rgb(var(--ink))" strokeWidth="4" />
      <circle cx="160" cy="118" r="5" fill="rgb(var(--ink))" /><circle cx="200" cy="118" r="5" fill="rgb(var(--ink))" />
      <path d="M164 140c10 10 22 10 32 0" stroke="rgb(var(--ink))" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M150 74c10-14 50-14 60 0" stroke="rgb(var(--ink))" strokeWidth="4" fill="none" strokeLinecap="round" />
      <circle cx="96" cy="88" r="20" fill={A} /><path d="M96 108v50" stroke="rgb(var(--ink))" strokeWidth="2" />
      <circle cx="266" cy="80" r="16" fill={AT2} /><path d="M266 96v44" stroke="rgb(var(--ink))" strokeWidth="2" />
      <rect x="248" y="160" width="36" height="28" rx="5" fill={A} /><rect x="254" y="150" width="24" height="12" rx="3" fill={AT2} />
    </g>
  )
}
function DermScene() {
  return (
    <g>
      <rect x="120" y="70" width="58" height="118" rx="14" fill="rgb(var(--surface))" stroke="rgb(var(--ink))" strokeWidth="4" />
      <rect x="132" y="50" width="34" height="24" rx="6" fill={A} />
      <rect x="132" y="110" width="34" height="40" rx="6" fill={AT2} />
      <path d="M232 70s34 36 34 60a34 34 0 0 1-68 0c0-24 34-60 34-60z" fill={A} opacity=".85" />
      <path d="M220 134a14 14 0 0 0 14 14" stroke="rgb(var(--surface))" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M96 94l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill={A} />
    </g>
  )
}
function GynaeScene() {
  // A 40-week ring filling up, with a heart in the middle and a small calendar
  const r = 52, c = 2 * Math.PI * r
  return (
    <g>
      <circle cx="160" cy="124" r={r} fill="rgb(var(--surface))" stroke="rgb(var(--accent) / .18)" strokeWidth="14" />
      <circle cx="160" cy="124" r={r} fill="none" stroke={A} strokeWidth="14" strokeLinecap="round" strokeDasharray={`${c * 0.65} ${c}`} transform="rotate(-90 160 124)" />
      <path d="M160 142s-22-12-22-27a11 11 0 0 1 22-4 11 11 0 0 1 22 4c0 15-22 27-22 27z" fill="url(#ball)" />
      <g transform="translate(240 70)">
        <rect width="76" height="70" rx="12" fill="rgb(var(--surface))" stroke="rgb(var(--ink))" strokeWidth="3" />
        <rect width="76" height="20" rx="10" fill={A} />
        <g fill="rgb(var(--ink) / .25)">{[0, 1, 2, 3].map((i) => [0, 1, 2].map((j) => <rect key={`${i}${j}`} x={10 + i * 15} y={28 + j * 13} width="9" height="8" rx="2" />))}</g>
        <circle cx="44.5" cy="45" r="8" fill="none" stroke={A} strokeWidth="3" />
      </g>
    </g>
  )
}

function EyeScene() {
  return (
    <g>
      <path d="M90 124s38-56 90-56 90 56 90 56-38 56-90 56-90-56-90-56z" fill="rgb(var(--surface))" stroke="rgb(var(--ink))" strokeWidth="4" />
      <circle cx="180" cy="124" r="34" fill={A} /><circle cx="180" cy="124" r="14" fill="rgb(var(--ink))" /><circle cx="188" cy="114" r="6" fill="rgb(var(--surface))" />
      <g fill="rgb(var(--ink))" fontFamily="Space Grotesk, sans-serif" fontWeight="700">
        <text x="286" y="78" fontSize="18">E</text><text x="284" y="100" fontSize="13">F P</text><text x="282" y="118" fontSize="9">T O Z</text>
      </g>
    </g>
  )
}

/** Small figure used on exercise rows. */
export function ExerciseGlyph({ region, size = 36 }: { region: Region; size?: number }) {
  const paths: Record<Region, string> = {
    Knee: 'M7 20h10M9 20l2-6 4-2M11 14l-3-4 2-3M10 5a1.5 1.5 0 1 0 0-.1',
    'Lower back': 'M4 18h16M6 18c2-6 10-6 12 0M8 13a1.5 1.5 0 1 0 0-.1',
    Neck: 'M12 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4M12 9v6M8 20l4-5 4 5M9 11h6',
    Shoulder: 'M12 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4M12 9v6M8 20l4-5 4 5M12 10l6-5M12 11l-5 2',
    Hip: 'M4 17h16M7 17l3-5 6 0M10 12l-2-3M7 8a1.5 1.5 0 1 0 0-.1',
    Ankle: 'M10 4v10l-4 4h10M14 14h-4M8 20h10',
  }
  return (
    <span className="inline-flex items-center justify-center rounded-[10px] bg-accent/10 flex-none" style={{ width: size, height: size }}>
      <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" fill="none" stroke={A} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[region]} /></svg>
    </span>
  )
}
