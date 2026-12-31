import clsx from 'clsx'
import { X } from 'lucide-react'
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'motion/react'
import { createPortal } from 'react-dom'
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'

export const spring = { type: 'spring', stiffness: 420, damping: 34, mass: 0.8 } as const
export const soft = { type: 'spring', stiffness: 220, damping: 28 } as const

type Variant = 'primary' | 'hero' | 'secondary' | 'ghost' | 'dark' | 'danger'
export function Button({ variant = 'secondary', size = 'md', className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <button
      type="button"
      {...rest}
      className={clsx(
        'relative inline-flex items-center justify-center gap-2 font-semibold transition-[background-color,box-shadow,transform,border-color] duration-200 active:scale-[.97] disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100 whitespace-nowrap select-none [&>svg]:shrink-0',
        size === 'sm' && 'h-9 px-3.5 text-[13px] rounded-[11px]',
        size === 'md' && 'h-11 px-4 text-sm rounded-[13px]',
        size === 'lg' && 'h-[52px] px-6 text-[15px] rounded-[15px]',
        variant === 'primary' && 'bg-accent text-white shadow-glow hover:brightness-110',
        variant === 'hero' && 'grad text-white shadow-glow hover:brightness-110',
        variant === 'secondary' && 'bg-surface text-ink border border-line-2 hover:border-ink-4 shadow-card',
        variant === 'ghost' && 'text-ink-2 hover:bg-ink/[.06]',
        variant === 'dark' && 'bg-ink text-on hover:opacity-90',
        variant === 'danger' && 'bg-surface text-bad-ink border border-line-2 hover:bg-bad-bg',
        className,
      )}
    >
      {children}
    </button>
  )
}

export function Chip({ on, onClick, children, className }: { on?: boolean; onClick?: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={!!on}
      onClick={onClick}
      className={clsx(
        'h-9 px-3.5 rounded-full text-[13px] font-medium border transition-all duration-200 whitespace-nowrap active:scale-95',
        on ? 'bg-accent text-white border-accent shadow-glow' : 'bg-surface border-line-2 text-ink hover:border-accent/60',
        className,
      )}
    >
      {children}
    </button>
  )
}

export function Card({ children, className, pad = true }: { children: ReactNode; className?: string; pad?: boolean }) {
  return <section className={clsx('relative bg-surface border border-line rounded-[22px] shadow-card', pad && 'p-5 sm:p-6', className)}>{children}</section>
}

export function CardTitle({ children, right, sub }: { children: ReactNode; right?: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 mb-5">
      <div>
        <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-ink">{children}</h2>
        {sub && <p className="text-[13px] text-ink-3 mt-0.5">{sub}</p>}
      </div>
      {right}
    </div>
  )
}

export function Label({ children }: { children: ReactNode }) {
  return <h3 className="text-[13px] font-semibold text-ink-2">{children}</h3>
}

export function Stepper({ value, onChange, min = 0, max = 999, step = 1, unit, label, w = 'w-14' }: { value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; unit?: string; label: string; w?: string }) {
  return (
    <div className="inline-flex items-center rounded-[12px] bg-ink/[.05] h-9">
      <button type="button" aria-label={`Less ${label}`} className="w-8 h-full text-ink-2 hover:text-ink disabled:opacity-30 rounded-l-[12px] hover:bg-ink/[.05]" disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>−</button>
      <span className={clsx('text-center text-[13px] font-semibold num overflow-hidden', w)}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={value} className="inline-block" initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -10, opacity: 0 }} transition={{ duration: 0.16 }}>{value}</motion.span>
        </AnimatePresence>
        {unit && <span className="text-ink-3 font-normal"> {unit}</span>}
      </span>
      <button type="button" aria-label={`More ${label}`} className="w-8 h-full text-ink-2 hover:text-ink disabled:opacity-30 rounded-r-[12px] hover:bg-ink/[.05]" disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>+</button>
    </div>
  )
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={clsx('relative w-[46px] h-[28px] rounded-full transition-colors flex-none p-[3px] flex', on ? 'bg-accent justify-end' : 'bg-ink/15 justify-start')}>
      <motion.span layout transition={spring} className="w-[22px] h-[22px] rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,.25)]" />
    </button>
  )
}

export function Avatar({ name, size = 36, tone = 'accent', ring }: { name: string; size?: number; tone?: 'accent' | 'grey'; ring?: boolean }) {
  const initials = name.replace(/^Dr\.\s*/, '').split(' ').map((w) => w[0]).slice(0, 2).join('')
  // a stable hue offset per name keeps avatars varied but in the family of the accent
  const h = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 3
  return (
    <span className={clsx('inline-flex items-center justify-center rounded-full font-semibold flex-none', tone === 'accent' ? 'text-accent-ink' : 'bg-ink/[.06] text-ink-3', ring && 'ring-2 ring-surface')}
      style={{ width: size, height: size, fontSize: size * 0.36, background: tone === 'accent' ? `linear-gradient(140deg, rgb(var(--accent) / ${0.12 + h * 0.05}), rgb(var(--accent-2) / ${0.16 + h * 0.04}))` : undefined }}>
      {initials}
    </span>
  )
}

export function Badge({ tone = 'grey', children, className }: { tone?: 'grey' | 'accent' | 'good' | 'warn' | 'bad' | 'dark'; children: ReactNode; className?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-1 h-6 px-2.5 rounded-full text-[11.5px] font-semibold whitespace-nowrap',
      tone === 'grey' && 'bg-ink/[.06] text-ink-2', tone === 'accent' && 'bg-accent/[.12] text-accent-ink', tone === 'good' && 'bg-good-bg text-good-ink',
      tone === 'warn' && 'bg-warn-bg text-warn-ink', tone === 'bad' && 'bg-bad-bg text-bad-ink', tone === 'dark' && 'bg-ink text-on', className)}>
      {children}
    </span>
  )
}

/** Segmented control with a sliding thumb. */
export function Segmented<T extends string>({ value, options, onChange, size = 'sm' }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; size?: 'sm' | 'md' }) {
  const id = useId()
  return (
    <div className="inline-flex p-1 bg-ink/[.06] rounded-[13px]">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className={clsx('relative rounded-[10px] font-semibold transition-colors', size === 'sm' ? 'h-8 px-3 text-[12.5px]' : 'h-10 px-4 text-sm', value === o.value ? 'text-ink' : 'text-ink-3 hover:text-ink')}>
          {value === o.value && <motion.span layoutId={`seg-${id}`} transition={spring} className="absolute inset-0 rounded-[10px] bg-surface shadow-card" />}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  )
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[12.5px] font-semibold text-ink-2">{label}</span>
      {children}
      {hint && <span className="text-[12px] text-ink-3">{hint}</span>}
    </label>
  )
}

const inputCls = 'h-12 px-3.5 rounded-[13px] border border-line-2 bg-surface text-[15px] text-ink placeholder:text-ink-4 focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15 transition-shadow'
export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={clsx(inputCls, props.className)} />
}
export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={clsx(inputCls, props.className)} />
}

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  // Keep the latest onClose without re-running the effect: callers pass a new function on
  // every render, and re-running would move the cursor back to the first field on each keystroke.
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    // Focus at once so keys typed right after opening land in the pop-up; try again once it has animated in
    const first = () => ref.current?.querySelector<HTMLElement>('input,select,textarea,button:not([data-close])')?.focus()
    first()
    const t = setTimeout(() => { if (!ref.current?.contains(document.activeElement)) first() }, 30)
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current() }
    document.addEventListener('keydown', onKey)
    return () => { clearTimeout(t); document.removeEventListener('keydown', onKey); prev?.focus?.() }
  }, [open])
  // Rendered on <body> so a transformed page wrapper can never trap or clip it
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6">
          <motion.div className="absolute inset-0 bg-[rgb(5_10_9/.45)] backdrop-blur-[3px]" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          <motion.div ref={ref} role="dialog" aria-modal="true" aria-label={title}
            initial={{ opacity: 0, y: 40, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 30, scale: 0.98 }} transition={soft}
            className={clsx('relative bg-surface w-full min-w-0 rounded-t-[28px] sm:rounded-[28px] shadow-pop max-h-[92vh] flex flex-col border border-line', wide ? 'sm:max-w-[760px]' : 'sm:max-w-[500px]')}>
            <div className="flex items-center justify-between px-6 h-16 flex-none">
              <h2 className="text-[17px] font-semibold tracking-[-0.01em]">{title}</h2>
              <button type="button" data-close aria-label="Close" onClick={onClose} className="w-10 h-10 rounded-full hover:bg-ink/[.06] flex items-center justify-center text-ink-3"><X size={18} /></button>
            </div>
            <div className="px-6 pb-6 overflow-y-auto scroll-thin">{children}</div>
            {footer && <div className="px-6 py-4 border-t border-line flex flex-wrap gap-2 justify-end flex-none">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

export function Empty({ icon, title, sub, action }: { icon: ReactNode; title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center gap-2 py-12 px-4">
      <div className="w-14 h-14 rounded-[18px] grad text-white flex items-center justify-center mb-2 shadow-glow">{icon}</div>
      <div className="font-semibold text-[15px]">{title}</div>
      {sub && <div className="text-[13px] text-ink-3 max-w-[320px]">{sub}</div>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}

export function Progress({ value, className }: { value: number; className?: string }) {
  return (
    <div className={clsx('h-2 rounded-full bg-ink/[.07] overflow-hidden', className)}>
      <motion.div className="h-full grad rounded-full" initial={{ width: 0 }} animate={{ width: `${Math.max(0, Math.min(100, value))}%` }} transition={soft} />
    </div>
  )
}

/** Counts up to the value when it changes. */
export function AnimatedNumber({ value, format = (n) => Math.round(n).toLocaleString('en-IN'), className }: { value: number; format?: (n: number) => string; className?: string }) {
  const mv = useMotionValue(0)
  const text = useTransform(mv, (v) => format(v))
  useEffect(() => { const c = animate(mv, value, { duration: 0.9, ease: [0.16, 1, 0.3, 1] }); return () => c.stop() }, [value, mv])
  return <motion.span className={clsx('num', className)}>{text}</motion.span>
}

/** Circular progress with a gradient stroke. */
export function Ring({ value, size = 56, stroke = 6, children, track = 'rgb(var(--ink) / .08)', color }: { value: number; size?: number; stroke?: number; children?: ReactNode; track?: string; color?: string }) {
  const id = useId().replace(/:/g, '')
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <span className="relative inline-flex items-center justify-center flex-none" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90 absolute inset-0" aria-hidden="true">
        <defs><linearGradient id={`rg${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="rgb(var(--accent))" /><stop offset="1" stopColor="rgb(var(--accent-2))" /></linearGradient></defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color ?? `url(#rg${id})`} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c}
          initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - Math.max(0, Math.min(1, value))) }} transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }} />
      </svg>
      <span className="relative">{children}</span>
    </span>
  )
}

/** A tiny line that draws itself. */
export function Sparkline({ data, width = 96, height = 32, invert }: { data: number[]; width?: number; height?: number; invert?: boolean }) {
  const id = useId().replace(/:/g, '')
  if (data.length < 2) return null
  const min = Math.min(...data), max = Math.max(...data)
  const pts = data.map((d, i) => [(i / (data.length - 1)) * (width - 4) + 2, height - 3 - ((invert ? max - d : d - min) / (max - min || 1)) * (height - 6)])
  const path = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ')
  return (
    <svg width={width} height={height} aria-hidden="true" className="overflow-visible">
      <defs><linearGradient id={`sf${id}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="rgb(var(--accent))" stopOpacity=".25" /><stop offset="1" stopColor="rgb(var(--accent))" stopOpacity="0" /></linearGradient></defs>
      <path d={`${path} L${pts[pts.length - 1][0]} ${height} L${pts[0][0]} ${height} Z`} fill={`url(#sf${id})`} />
      <motion.path d={path} fill="none" stroke="rgb(var(--accent))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2, ease: 'easeOut' }} />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="3" fill="rgb(var(--accent))" />
    </svg>
  )
}

/** A number box that keeps what is typed ("11.") while it is being typed. */
export function DecimalInput({ value, max, onValue, ...rest }: { value?: number; max: number; onValue: (v: number | undefined) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [text, setText] = useState(value?.toString() ?? '')
  useEffect(() => { if ((value?.toString() ?? '') !== text && Number(text) !== value) setText(value?.toString() ?? '') // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return <Input inputMode="decimal" value={text} onChange={(e) => {
    const t = e.target.value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1').slice(0, 6)
    setText(t)
    const n = parseFloat(t)
    onValue(t === '' || !Number.isFinite(n) ? undefined : Math.min(max, n))
  }} {...rest} />
}

