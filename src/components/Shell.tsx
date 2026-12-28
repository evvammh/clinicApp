import clsx from 'clsx'
import { BarChart3, CalendarDays, CheckCircle2, Cloud, CloudOff, IndianRupee, LayoutGrid, LogOut, Moon, RefreshCw, Search, Settings, Sparkles, Sun, Users } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState, type ReactNode } from 'react'
import { CLINIC_TYPES } from '../lib/data'
import { useApp, useRole, type View } from '../lib/store'
import { Logo, TypeIcon } from './Art'
import { Avatar, Ring, spring } from './ui'
import { PlanBanner } from './Plan'

const NAV: { view: View; label: string; icon: typeof LayoutGrid }[] = [
  { view: 'today', label: 'Today', icon: LayoutGrid },
  { view: 'calendar', label: 'Calendar', icon: CalendarDays },
  { view: 'patients', label: 'Patients', icon: Users },
  { view: 'billing', label: 'Billing', icon: IndianRupee },
  { view: 'reports', label: 'Reports', icon: BarChart3 },
  { view: 'settings', label: 'Settings', icon: Settings },
]

export const ROLE_LABEL: Record<string, string> = { owner: 'Owner · Physio', physio: 'Physiotherapist', desk: 'Front desk' }
/** Role names fit the clinic: in a non-physio clinic the clinical role is a doctor. */
export function roleLabel(role: string, type: string) {
  if (type === 'physio') return ROLE_LABEL[role] ?? role
  return ({ owner: 'Owner', physio: 'Doctor', desk: 'Front desk' } as Record<string, string>)[role] ?? role
}

function useNav() {
  const { owner } = useRole()
  return NAV.filter((n) => n.view !== 'reports' || owner)
}

export function Aurora() {
  return <div className="aurora" aria-hidden="true"><i /><i /><i /></div>
}

export function Shell({ children }: { children: ReactNode }) {
  const { view, go, clinic, setPalette, mode, signOut } = useApp()
  const ct = CLINIC_TYPES[clinic.type]
  const draft = useApp((s) => s.draft)
  const patients = useApp((s) => s.patients)
  const parked = useApp((s) => s.parked)
  const startSession = useApp((s) => s.startSession)
  const inProgress = [...(draft ? [draft] : []), ...parked].map((d) => ({ d, p: patients.find((p) => p.id === d.patientId) })).filter((x) => x.p)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette(true) }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [setPalette])

  const navActive = (v: View) => view === v || (v === 'patients' && view === 'patient') || (v === 'today' && view === 'session')
  const nav = useNav()

  return (
    <div className="min-h-full flex relative grain">
      <Aurora />
      <aside className="hidden lg:flex w-[248px] flex-none flex-col sticky top-0 h-screen p-3 z-20">
        <div className="glass flex-1 flex flex-col rounded-[26px] border border-line/80 shadow-card">
          <div className="flex items-center gap-3 px-5 h-[76px]">
            <Logo size={36} />
            <div className="leading-tight min-w-0">
              <div className="font-bold text-[19px] tracking-[-0.03em]">sahaj</div>
              <div className="text-[12px] text-ink-3 truncate">{clinic.name}</div>
            </div>
          </div>
          <nav className="px-3 pt-1 flex flex-col gap-1" aria-label="Main">
            {nav.map(({ view: v, label, icon: Icon }) => (
              <button key={v} type="button" onClick={() => go(v)} aria-current={navActive(v) ? 'page' : undefined}
                className={clsx('relative flex items-center gap-3 h-12 px-4 rounded-[15px] text-[14.5px] font-medium transition-colors', navActive(v) ? 'text-white' : 'text-ink-2 hover:bg-ink/[.05]')}>
                {navActive(v) && <motion.span layoutId="nav-pill" transition={spring} className="absolute inset-0 rounded-[15px] grad shadow-glow" />}
                <Icon size={19} strokeWidth={2} className="relative" /><span className="relative">{label}</span>
              </button>
            ))}
          </nav>
          <AnimatePresence>
            {inProgress.length > 0 && view !== 'session' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} className="mx-3 mt-5 p-2 rounded-[18px] bg-ink text-on flex flex-col">
                <span className="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold opacity-70 uppercase tracking-wide">In {ct.visitWord}{inProgress.length > 1 ? ` · ${inProgress.length}` : ''}</span>
                {inProgress.map(({ d, p }) => (
                  <button key={d.apptId} type="button" onClick={() => startSession(d.apptId)} className="px-2.5 py-2 rounded-[12px] hover:bg-white/10 text-left flex items-center gap-2.5">
                    <span className="relative flex w-2 h-2 shrink-0"><span className="absolute inset-0 rounded-full bg-accent-2 animate-ping" /><span className="relative w-2 h-2 rounded-full bg-accent-2" /></span>
                    <span className="font-semibold text-[14px] truncate">{p!.name}</span>
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
          <div className="mt-auto p-3 flex flex-col gap-2">
            {mode === 'app' && (
              <button type="button" onClick={() => void signOut()} className="flex items-center gap-3 h-11 px-4 rounded-[15px] text-[14px] font-medium text-ink-3 hover:bg-ink/[.05] hover:text-ink">
                <LogOut size={18} />Sign out
              </button>
            )}
            <button type="button" onClick={() => go('settings')} className="w-full flex items-center gap-3 p-3 rounded-[18px] bg-ink/[.04] hover:bg-ink/[.07] text-left">
              <span className="w-10 h-10 rounded-[13px] grad text-white flex items-center justify-center"><TypeIcon type={clinic.type} size={19} /></span>
              <span className="leading-tight min-w-0">
                <span className="block text-[13.5px] font-semibold truncate">{ct.label}</span>
                <span className="block text-[11.5px] text-ink-3">{ct.ready || mode === 'app' ? 'Template active' : 'Template preview'}</span>
              </span>
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        <TopBar />
        <main className="flex-1 px-4 sm:px-6 lg:px-8 pt-2 pb-32 lg:pb-12 max-w-[1440px] w-full mx-auto"><PlanBanner />{children}</main>
      </div>

      <nav className="lg:hidden fixed bottom-3 inset-x-3 z-30 bg-surface/[.97] backdrop-blur-xl border border-line-2 rounded-[24px] shadow-pop flex p-1.5 pb-[calc(6px+env(safe-area-inset-bottom))]" aria-label="Main">
        {nav.map(({ view: v, label, icon: Icon }) => (
          <button key={v} type="button" onClick={() => go(v)} aria-current={navActive(v) ? 'page' : undefined}
            className={clsx('relative flex-1 flex flex-col items-center justify-center gap-0.5 h-14 rounded-[18px] text-[10.5px] font-semibold', navActive(v) ? 'text-white' : 'text-ink-3')}>
            {navActive(v) && <motion.span layoutId="nav-pill-m" transition={spring} className="absolute inset-0 rounded-[18px] grad" />}
            <Icon size={20} className="relative" /><span className="relative">{label}</span>
          </button>
        ))}
      </nav>
      <Toasts />
    </div>
  )
}

function TopBar() {
  const { clinic, ai, toggleAi, offline, toggleOffline, pendingSync, setPalette, go, theme, setTheme, mode, sync, user } = useApp()
  const { role } = useRole()
  const who = mode === 'app' && user && role !== 'owner' ? user.name : clinic.doctor
  const ct = CLINIC_TYPES[clinic.type]
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8)
    on(); window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  return (
    <header className={clsx('sticky top-0 z-30 transition-[background-color,box-shadow,border-color] duration-300 border-b',
      scrolled ? 'bg-bg/[.97] backdrop-blur-xl backdrop-saturate-150 border-line shadow-[0_8px_24px_-16px_rgb(0_0_0/.25)]' : 'bg-transparent border-transparent')}>
      <div className="flex items-center gap-2 sm:gap-3 px-4 sm:px-6 lg:px-8 h-[76px] max-w-[1440px] mx-auto">
        <div className="lg:hidden"><Logo size={34} /></div>
        <button type="button" onClick={() => setPalette(true)} className="glass flex-1 max-w-[540px] flex items-center gap-3 h-12 px-4 rounded-[16px] border border-line/80 text-ink-3 text-[14px] hover:border-ink-4 text-left shadow-card">
          <Search size={17} />
          <span className="flex-1 truncate">Search patients, exercises, actions</span>
          <kbd className="hidden sm:inline text-[11px] font-sans px-2 py-0.5 rounded-md border border-line-2 bg-surface">Ctrl K</kbd>
        </button>
        <div className="flex-1 hidden md:block" />
        <div className="glass flex items-center gap-1 p-1 rounded-[16px] border border-line/80 shadow-card">
          {mode === 'app' ? (
            <span role="status" title={sync.state === 'synced' ? 'Everything is saved' : sync.state === 'saving' ? 'Saving changes' : 'No internet. Changes are kept on this device and will save when you are back online.'}
              className={clsx('hidden sm:inline-flex items-center gap-2 h-10 px-3 rounded-[12px] text-[12.5px] font-semibold', sync.state === 'offline' ? 'bg-warn-bg text-warn-ink' : 'text-ink-2')}>
              {sync.state === 'offline' ? <CloudOff size={16} /> : sync.state === 'saving' ? <RefreshCw size={15} className="animate-spin" /> : <Cloud size={16} />}
              {sync.state === 'offline' ? `Offline · ${sync.queued} to save` : sync.state === 'saving' ? 'Saving…' : 'Saved'}
              {sync.state === 'synced' && <CheckCircle2 size={14} className="text-good-dot" />}
            </span>
          ) : (
          <button type="button" onClick={toggleOffline} aria-pressed={offline} title="Try offline mode"
            className={clsx('hidden sm:inline-flex items-center gap-2 h-10 px-3 rounded-[12px] text-[12.5px] font-semibold transition-colors', offline ? 'bg-warn-bg text-warn-ink' : 'text-ink-2 hover:bg-ink/[.05]')}>
            {offline ? <CloudOff size={16} /> : <Cloud size={16} />}
            {offline ? (pendingSync ? `${pendingSync} to sync` : 'Offline') : 'Synced'}
            {!offline && <CheckCircle2 size={14} className="text-good-dot" />}
          </button>
          )}
          <button type="button" onClick={toggleAi} aria-pressed={ai} title="AI plugins"
            className={clsx('inline-flex items-center gap-2 h-10 px-3 rounded-[12px] text-[12.5px] font-semibold transition-all', ai ? 'grad text-white shadow-glow' : 'text-ink-3 hover:bg-ink/[.05]')}>
            <Sparkles size={16} /> <span className="hidden sm:inline">AI</span>
          </button>
          <button type="button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Switch to light' : 'Switch to dark'}
            className="w-10 h-10 rounded-[12px] flex items-center justify-center text-ink-2 hover:bg-ink/[.05] overflow-hidden">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={theme} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.2 }}>
                {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
              </motion.span>
            </AnimatePresence>
          </button>
        </div>
        <button type="button" onClick={() => go('settings')} className="flex items-center gap-2 h-12 pl-1 pr-1 xl:pr-3 rounded-full hover:bg-ink/[.04]">
          <Ring value={1} size={40} stroke={2.5}><Avatar name={who} size={32} /></Ring>
          <span className="hidden xl:block text-[13px] font-semibold leading-tight text-left">{who}<br /><span className="font-normal text-ink-3 text-[11.5px]">{mode === 'app' ? roleLabel(role, clinic.type) : ct.short}</span></span>
        </button>
      </div>
      {!ct.ready && mode === 'demo' && (
        <div className="mx-4 sm:mx-6 lg:mx-8 mb-2 rounded-[14px] grad text-white text-[12.5px] text-center py-2 px-4 max-w-[1376px] xl:mx-auto">
          {ct.label} is a template preview. Physiotherapy is fully built. <button type="button" className="underline font-semibold" onClick={() => go('settings')}>Change clinic type</button>
        </div>
      )}
    </header>
  )
}

function Toasts() {
  const toasts = useApp((s) => s.toasts)
  const dismiss = useApp((s) => s.dismissToast)
  return (
    <div className="fixed z-[80] bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 flex flex-col gap-2 items-center w-[min(92vw,440px)]" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.button key={t.id} layout type="button" onClick={() => dismiss(t.id)}
            initial={{ opacity: 0, y: 24, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.95 }} transition={spring}
            className="w-full flex items-center gap-3 px-4 py-3.5 rounded-[18px] bg-ink text-on shadow-pop text-[13.5px] font-medium text-left">
            <span className="w-7 h-7 rounded-full grad flex items-center justify-center flex-none"><CheckCircle2 size={16} className="text-white" /></span>{t.text}
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  )
}
