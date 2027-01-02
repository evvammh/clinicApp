import { JoinPage } from './pages/JoinPage'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Logo } from './components/Art'
import { Button } from './components/ui'
import { Celebration } from './components/Moments'
import { BookDialog, CommandPalette, NewPatientDialog } from './components/Dialogs'
import { Shell } from './components/Shell'
import { useApp, VIEWS, type View } from './lib/store'
import { Billing } from './pages/Billing'
import { Reports } from './pages/Reports'
import { Calendar } from './pages/Calendar'
import { Login, SetPassword, Splash } from './pages/Login'
import { FigureSheet } from './pages/FigureSheet'
import { PatientPlan } from './pages/PatientPlan'
import { BillPage, RxView, SnapPage } from './pages/PaperPages'

const query = new URLSearchParams(location.search)
const planToken = query.get('plan')
const snapToken = query.get('snap')
const rxToken = query.get('rx')
const billToken = query.get('bill')
const joinToken = query.get('join')
const publicPage = !!(planToken || snapToken || rxToken || billToken || joinToken)
import { Onboarding } from './pages/Onboarding'
import { PatientProfile, Patients } from './pages/Patients'
import { Session } from './pages/Session'
import { Settings } from './pages/Settings'
import { Admin } from './pages/Admin'
import { RenewDialog } from './components/Plan'
import { Today } from './pages/Today'

export default function App() {
  const view = useApp((s) => s.view)
  const go = useApp((s) => s.go)
  const onboarded = useApp((s) => s.clinic.onboarded)
  const mode = useApp((s) => s.mode)
  const boot = useApp((s) => s.boot)

  useEffect(() => { if (!publicPage) void boot() }, [boot])

  useEffect(() => {
    const onHash = () => {
      const h = location.hash.replace('#', '') as View
      if ((VIEWS as string[]).includes(h) && h !== useApp.getState().view && (onboarded || h === 'onboarding')) go(h)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [go, onboarded])

  if (planToken) return <PatientPlan token={planToken} />
  if (snapToken) return <SnapPage token={snapToken} />
  if (rxToken) return <RxView token={rxToken} />
  if (billToken) return <BillPage token={billToken} />
  if (joinToken) return <JoinPage token={joinToken} />
  if (location.search.includes('figures')) return <FigureSheet />
  if (mode === 'loading') return <Splash />
  if (mode === 'offline') return <Offline />
  if (mode === 'login') return <Login />
  if (mode === 'password') return <SetPassword />
  if (mode === 'admin') return <Admin />
  if (view === 'onboarding' && mode === 'demo') return <Onboarding />

  return (
    <>
      <Shell>
        <AnimatePresence mode="wait">
        <motion.div key={view} initial={{ opacity: 0, y: 14, filter: 'blur(4px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -8, filter: 'blur(4px)' }} transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}>
          {view === 'today' && <Today />}
          {view === 'session' && <Session />}
          {view === 'patients' && <Patients />}
          {view === 'patient' && <PatientProfile />}
          {view === 'calendar' && <Calendar />}
          {view === 'billing' && <Billing />}
          {view === 'reports' && <Reports />}
          {view === 'settings' && <Settings />}
        </motion.div>
        </AnimatePresence>
      </Shell>
      <CommandPalette />
      <BookDialog />
      <NewPatientDialog />
      <Celebration />
      <RenewDialog />
    </>
  )
}

/** Opened with no internet: say so, and open by itself when the internet is back. */
function Offline() {
  const boot = useApp((s) => s.boot)
  const [trying, setTrying] = useState(false)
  const retry = async () => { setTrying(true); await boot(); setTrying(false) }
  useEffect(() => {
    const on = () => void retry()
    window.addEventListener('online', on)
    const t = setInterval(() => { if (navigator.onLine) void retry() }, 15000)
    return () => { window.removeEventListener('online', on); clearInterval(t) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="min-h-full flex items-center justify-center p-8">
      <div className="max-w-[360px] text-center flex flex-col items-center gap-4">
        <Logo size={56} />
        <h1 className="text-[22px] font-bold tracking-[-0.02em]">No internet right now</h1>
        <p className="text-[15px] text-ink-3">Sahaj will open by itself as soon as you are back online. Nothing you saved is lost.</p>
        <Button variant="primary" onClick={() => void retry()} disabled={trying}>{trying ? 'Trying…' : 'Try again'}</Button>
      </div>
    </div>
  )
}
