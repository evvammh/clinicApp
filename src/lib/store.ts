import { create } from 'zustand'
import type { PlanSummary } from './plans'
import { sittingsToday } from './dental'
import { api, detect, uid, type Me } from './api'
import { buildSample, isSample } from './sample'
import { withDr } from './util'
import { enqueueDelete, pendingFor, startSync, stopSync, withPending } from './sync'
import {
  APPOINTMENTS, CLINIC_TYPES, EXERCISES, EXTRA_CHARGES, INVOICES, PACKAGES, PATIENTS, REGIONS, TODAY,
  type Appointment, type ClinicTypeKey, type Med, type Obs, type Freq, type Invoice, type Patient, type PrescribedExercise, type Region, type Pkg, type SessionRecord,
  exInfo, customExId, type CustomExercise,
} from './data'
import type { Vitals } from './chronic'

export type View = 'onboarding' | 'today' | 'session' | 'patients' | 'patient' | 'calendar' | 'billing' | 'reports' | 'settings'
export const VIEWS: View[] = ['onboarding', 'today', 'session', 'patients', 'patient', 'calendar', 'billing', 'reports', 'settings']

export type Role = 'owner' | 'physio' | 'desk'
export interface FileMeta { id: string; patientId: string; name: string; type: string; size: number; at: string; by: string; label?: string; /** a photo of a handwritten prescription */ rx?: boolean }
export interface ReminderRow { appointment_id: string; status: string; sent_at: string }

export interface Draft {
  apptId: string
  /** When this visit started; several can be in progress at once */
  startedAt?: number
  patientId: string
  region: Region
  pain: number | null
  rom: number
  modalities: string[]
  exercises: PrescribedExercise[]
  note: string
  next: string // label
  dictated: boolean
  // consult (non-physio)
  complaints: string[]
  dx: string
  meds: Med[]
  investigations: string[]
  advice: string[]
  obs?: Obs
  vit?: Vitals
  /** Dental: plan steps with a sitting done in this visit */
  txDone?: string[]
  /** Photos of the prescription the doctor wrote by hand (file ids, page order) */
  rx?: string[]
  /** Book the next visit this many days from today when the visit is finished */
  followUp?: number
}

export interface Celebration { patientId: string; name: string; used?: number; total?: number; painFrom?: number; painTo: number; romFrom?: number; romTo: number; romLabel: string; paid: number; next: string; physio: boolean; invId?: string }

export interface Toast { id: number; text: string; tone?: 'good' | 'info' }

export type Mode = 'loading' | 'offline' | 'demo' | 'login' | 'password' | 'app' | 'admin'
export interface SyncInfo { state: 'synced' | 'saving' | 'offline'; queued: number }

/** What a clinic has typed in visits, offered again as one-tap choices. */
export interface Favs { meds?: Med[]; tests?: string[]; complaints?: string[]; dx?: string[]; advice?: string[]; exercises?: CustomExercise[]; treatments?: string[] }
interface Clinic { reminders?: { enabled: boolean; lang: 'en' | 'hi' }; type: ClinicTypeKey; name: string; doctor: string; city: string; phone: string; onboarded: boolean; reg: string; quals?: string; address?: string; referrers?: string[]; favs?: Favs; prices?: Record<string, number>; sheetLang?: 'en' | 'hi'; seeded?: boolean
  /** Signature and payment QR: version numbers of the saved images (demo keeps the pictures in sigData / qrData) */
  sigV?: number; qrV?: number; logoV?: number; sigData?: string; qrData?: string; logoData?: string; upi?: string; qrOnSheet?: boolean }

interface State {
  plan: PlanSummary | null
  renewOpen: boolean
  setRenew: (o: boolean) => void
  /** True (and shows how to renew) when the plan has ended and the app is read-only. */
  blocked: () => boolean
  files: FileMeta[]
  reminders: Record<string, ReminderRow>
  whatsapp: boolean
  addFile: (f: FileMeta) => void
  removeFile: (id: string) => void
  updateFile: (f: FileMeta) => void
  markReminded: (apptId: string) => void
  mode: Mode
  user: Me['user'] | null
  sync: SyncInfo
  packages: Pkg[]
  fee: number
  boot: () => Promise<void>
  signIn: (email: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
  setPassword: (current: string, next: string) => Promise<string | null>
  setPackages: (p: Pkg[]) => void
  setFee: (n: number) => void
  startWalkIn: (patientId: string) => void
  removeSample: () => void

  clinic: Clinic
  ai: boolean
  offline: boolean
  pendingSync: number
  lang: 'en' | 'hi'
  view: View
  patientId: string | null
  patients: Patient[]
  appointments: Appointment[]
  invoices: Invoice[]
  draft: Draft | null
  /** Other visits in progress, kept with their work while the doctor sees this one */
  parked: Draft[]
  checkoutOpen: boolean
  paletteOpen: boolean
  bookOpen: { date?: string; time?: string; patientId?: string } | null
  newPatientOpen: boolean
  toasts: Toast[]
  theme: Theme
  celebration: Celebration | null
  setTheme: (t: Theme) => void
  closeCelebration: (then?: 'today' | 'next') => void
  aiPlugins: { dictation: boolean; progression: boolean; summary: boolean; translate: boolean }

  go: (v: View, patientId?: string) => void
  setClinic: (c: Partial<Clinic>) => void
  setType: (t: ClinicTypeKey) => void
  /** Keep something a doctor typed, so it is a one-tap choice next time. */
  rememberFav: <K extends keyof Favs>(kind: K, value: NonNullable<Favs[K]>[number]) => void
  toggleAi: () => void
  toggleOffline: () => void
  setLang: (l: 'en' | 'hi') => void
  toast: (text: string, tone?: Toast['tone'], ms?: number) => void
  dismissToast: (id: number) => void
  setPalette: (o: boolean) => void
  setBook: (o: State['bookOpen']) => void
  setNewPatient: (o: boolean) => void
  setPlugin: (k: keyof State['aiPlugins'], v: boolean) => void

  markArrived: (apptId: string) => void
  closeLeftover: (apptId: string) => void
  startSession: (apptId: string) => void
  updateDraft: (p: Partial<Draft>) => void
  addExercise: (id: string) => void
  addCustomExercise: (c: CustomExercise) => void
  updateExercise: (id: string, p: Partial<PrescribedExercise>) => void
  removeExercise: (id: string) => void
  cycleFreq: (id: string) => void
  openCheckout: (o: boolean) => void
  completeSession: (mode: Invoice['mode'], sellPkgId?: string, opts?: { consult?: boolean; date?: string; pay?: 'due' | 'free'; quiet?: boolean }) => void
  /** A visit left open from an earlier day really happened: record it on its own date, with how it was paid. */
  recordLeftover: (apptId: string, pay: Invoice['mode'] | 'due' | 'free') => void
  patchPatient: (id: string, patch: Partial<Patient>) => void
  book: (a: Omit<Appointment, 'id' | 'status'>) => void
  addPatient: (p: Pick<Patient, 'name' | 'age' | 'sex' | 'phone' | 'region' | 'condition'> & { consentAt?: string; referredBy?: string; dob?: string }) => string
  collectDue: (invId: string, mode: Invoice['mode']) => void
  /** A bill made by hand (treatment over a period or on chosen dates); returns it */
  addBill: (b: Omit<Invoice, 'id' | 'date'> & { date?: string }) => Invoice
}

function readStored(): Partial<Clinic> | null {
  try { const s = localStorage.getItem('sahaj.clinic'); return s ? JSON.parse(s) : null } catch { return null }
}
function writeStored(c: Clinic) {
  try { localStorage.setItem('sahaj.clinic', JSON.stringify(c)) } catch { /* storage may be blocked */ }
}

export function applyTheme(t: ClinicTypeKey) {
  const ct = CLINIC_TYPES[t]
  document.documentElement.style.setProperty('--accent', ct.accent)
  const r = document.documentElement.style
  r.setProperty('--accent-ink-light', ct.accentInk)
  r.setProperty('--accent-2', ct.accent2)
  r.setProperty('--accent-ink-dark', ct.inkDark)
}

export type Theme = 'light' | 'dark'
function readTheme(): Theme {
  try { const t = localStorage.getItem('sahaj.theme'); if (t === 'dark' || t === 'light') return t } catch { /* blocked */ }
  return 'light'
}
export function applyMode(t: Theme) {
  document.documentElement.dataset.theme = t
  // The phone's status bar (and the installed app's title bar) follows light or dark, not a fixed green
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#090e0d' : '#f3f5f3')
  try { localStorage.setItem('sahaj.theme', t) } catch { /* blocked */ }
}

const stored = readStored()
const startClinic: Clinic = {
  type: 'physio', name: CLINIC_TYPES.physio.clinicName, doctor: CLINIC_TYPES.physio.doctor, city: 'Bengaluru', phone: '+91 80 4123 7788', reg: 'KAR/PT/2016/0412', onboarded: false,
  ...(stored ?? {}),
}

function viewFromHash(): View | null {
  const h = location.hash.replace('#', '')
  return (VIEWS as string[]).includes(h) ? (h as View) : null
}

let toastId = 1

function invoiceId() {
  const d = new Date()
  return `INV-${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${uid().slice(0, 4).toUpperCase()}`
}

/** Turn the server's records into the shapes the screens use. */
function assemble(data: { patient: Patient[]; session: (SessionRecord & { patientId: string })[]; appointment: Appointment[]; invoice: Invoice[] }) {
  const byPatient = new Map<string, SessionRecord[]>()
  for (const r of data.session) { const { patientId, ...rec } = r; (byPatient.get(patientId) ?? byPatient.set(patientId, []).get(patientId)!).push(rec) }
  const patients = data.patient.map((p) => ({ ...p, current: p.current ?? [], tags: p.tags ?? [], balance: p.balance ?? 0, sessions: (byPatient.get(p.id) ?? []).sort((a, b) => a.date.localeCompare(b.date) || a.no - b.no) }))
  patients.sort((a, b) => a.name.localeCompare(b.name))
  return { patients, appointments: data.appointment, invoices: [...data.invoice].sort((a, b) => b.date.localeCompare(a.date)) }
}

export const useApp = create<State>((set, get) => ({
  mode: 'loading',
  plan: null,
  renewOpen: false,
  setRenew: (o) => set({ renewOpen: o }),
  blocked: () => {
    const s = get()
    if (s.mode === 'app' && s.plan?.state === 'readonly') { set({ renewOpen: true, paletteOpen: false }); return true }
    return false
  },
  files: [],
  reminders: {},
  whatsapp: false,
  addFile: (f) => set({ files: [f, ...get().files] }),
  removeFile: (id) => set({ files: get().files.filter((f) => f.id !== id) }),
  updateFile: (f) => set({ files: get().files.map((x) => (x.id === f.id ? f : x)) }),
  markReminded: (apptId) => set({ appointments: get().appointments.map((a) => (a.id === apptId ? { ...a, reminded: new Date().toISOString() } : a)) }),
  user: null,
  sync: { state: 'synced', queued: 0 },
  packages: PACKAGES,
  fee: CLINIC_TYPES.physio.fee,

  boot: async () => {
    const r = await detect()
    if (r.mode === 'offline') { set({ mode: 'offline' }); return }
    if (r.mode === 'demo') { set({ mode: 'demo' }); return }
    if (r.mode === 'login' || !r.me) { set({ mode: 'login' }); return }
    await enterApp(r.me)
  },
  signIn: async (email, password) => {
    try {
      await api('login', { method: 'POST', body: { email, password }, checkVersion: true })
      const me = await api<Me>('me')
      await enterApp(me)
      return null
    } catch (e) { return e instanceof Error ? e.message : 'Could not sign in.' }
  },
  signOut: async () => {
    try { await api('logout', { method: 'POST' }) } catch { /* signed out locally anyway */ }
    stopSync(true)
    try { localStorage.removeItem('sahaj.lastUser') } catch { /* ignore */ }
    set({ mode: 'login', user: null, plan: null, patients: [], appointments: [], invoices: [], draft: null, parked: [], patientId: null })
  },
  setPassword: async (current, next) => {
    try {
      await api('password', { method: 'POST', body: { current, next } })
      const me = await api<Me>('me')
      await enterApp(me)
      return null
    } catch (e) { return e instanceof Error ? e.message : 'Could not change the password.' }
  },
  setPackages: (p) => set({ packages: p }),
  setFee: (n) => set({ fee: n }),
  removeSample: () => {
    const s = get()
    const gone = s.patients.filter((p) => isSample(p.id))
    const appts = s.appointments.filter((a) => isSample(a.patientId))
    const invs = s.invoices.filter((i) => isSample(i.patientId))
    set({
      patients: s.patients.filter((p) => !isSample(p.id)),
      appointments: s.appointments.filter((a) => !isSample(a.patientId)),
      invoices: s.invoices.filter((i) => !isSample(i.patientId)),
      draft: s.draft && isSample(s.draft.patientId) ? null : s.draft,
      parked: s.parked.filter((d) => !isSample(d.patientId)),
      patientId: null,
    })
    for (const p of gone) { for (const r of p.sessions) enqueueDelete('session', r.id); enqueueDelete('patient', p.id) }
    for (const a of appts) enqueueDelete('appointment', a.id)
    for (const i of invs) enqueueDelete('invoice', i.id)
    get().toast(`Removed ${gone.length} sample patients`)
    get().go('today')
  },
  startWalkIn: (patientId) => {
    if (get().blocked()) return
    const s = get()
    // Already in session, waiting, or booked for today: carry on with that appointment, never a second one
    const order = ['in-session', 'arrived', 'booked']
    const mine = s.appointments.filter((x) => x.patientId === patientId && x.date === TODAY && order.includes(x.status))
      .sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || a.time.localeCompare(b.time))[0]
    if (mine) { get().startSession(mine.id); return }
    const now = new Date()
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    const id = uid('a_')
    const n = s.appointments.filter((x) => x.date === TODAY).length + 1
    set({ appointments: [...s.appointments, { id, patientId, date: TODAY, time, mins: 45, kind: 'Session', status: 'arrived', token: 'A-' + String(n).padStart(2, '0'), room: 'Bay 1' }] })
    get().startSession(id)
  },

  clinic: startClinic,
  ai: true,
  offline: false,
  pendingSync: 0,
  lang: 'en',
  view: startClinic.onboarded ? (viewFromHash() ?? 'today') : 'onboarding',
  patientId: 'meena',
  patients: PATIENTS,
  appointments: APPOINTMENTS,
  invoices: INVOICES,
  draft: null,
  parked: [],
  checkoutOpen: false,
  paletteOpen: false,
  bookOpen: null,
  newPatientOpen: false,
  toasts: [],
  theme: readTheme(),
  celebration: null,
  setTheme: (t) => { applyMode(t); set({ theme: t }) },
  closeCelebration: (then = 'today') => {
    set({ celebration: null })
    if (then === 'next') {
      const n = get().appointments.filter((a) => a.date === TODAY && a.status === 'arrived').sort((a, b) => a.time.localeCompare(b.time))[0]
      if (n) { get().startSession(n.id); return }
    }
    get().go('today')
  },
  aiPlugins: { dictation: true, progression: true, summary: true, translate: true },

  go: (v, patientId) => {
    const s = get()
    if (v === 'session' && !s.draft) v = 'today'
    set({ view: v, patientId: patientId ?? s.patientId, paletteOpen: false })
    if (location.hash !== '#' + v) history.replaceState(null, '', '#' + v)
    window.scrollTo({ top: 0 })
  },
  setClinic: (c) => { const clinic = { ...get().clinic, ...c }; set({ clinic }); if (get().mode === 'demo') writeStored(clinic) },
  setType: (t) => {
    const ct = CLINIC_TYPES[t]
    const clinic = { ...get().clinic, type: t, name: ct.clinicName, doctor: ct.doctor }
    applyTheme(t)
    set({ clinic, draft: null, parked: [], fee: ct.fee })
    writeStored(clinic)
  },
  rememberFav: (kind, value) => {
    const c = get().clinic
    const list = (c.favs?.[kind] ?? []) as unknown[]
    const key = (v: unknown) => (typeof v === 'string' ? v : (v as Med).name).trim().toLowerCase()
    const next = [value, ...list.filter((v) => key(v) !== key(value))].slice(0, 80)
    const favs = { ...c.favs, [kind]: next }
    set({ clinic: { ...c, favs } })
    // The owner's clinic settings are saved by sync; other doctors save just their favourites
    const s = get()
    if (s.mode === 'app' && s.user?.role !== 'owner') void api('clinic/favs', { method: 'PUT', body: { favs } }).catch(() => {})
  },
  toggleAi: () => set({ ai: !get().ai }),
  toggleOffline: () => {
    const s = get()
    if (s.mode === 'app') return
    if (s.offline && s.pendingSync > 0) { get().toast(`Back online · ${s.pendingSync} change${s.pendingSync > 1 ? 's' : ''} synced`, 'good'); set({ offline: false, pendingSync: 0 }) }
    else set({ offline: !s.offline })
  },
  setLang: (l) => set({ lang: l }),
  toast: (text, tone = 'good', ms = 3600) => {
    const id = toastId++
    set({ toasts: [...get().toasts, { id, text, tone }] })
    setTimeout(() => get().dismissToast(id), ms)
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
  setPalette: (o) => set({ paletteOpen: o }),
  setBook: (o) => { if (o && get().blocked()) return; set({ bookOpen: o }) },
  setNewPatient: (o) => { if (o && get().blocked()) return; set({ newPatientOpen: o }) },
  setPlugin: (k, v) => set({ aiPlugins: { ...get().aiPlugins, [k]: v } }),

  // A visit left open (or a patient left waiting) on an earlier day: take it off the lists without recording a visit
  closeLeftover: (apptId) => {
    const s = get()
    set({ appointments: s.appointments.map((x) => (x.id === apptId ? { ...x, status: 'done', closed: true } : x)), parked: s.parked.filter((d) => d.apptId !== apptId), draft: s.draft?.apptId === apptId ? null : s.draft })
    bump(get, set)
  },
  recordLeftover: (apptId, pay) => {
    if (get().blocked()) return
    const s = get()
    const a = s.appointments.find((x) => x.id === apptId)
    const p = a && s.patients.find((x) => x.id === a.patientId)
    if (!a || !p) return
    const last = p.sessions[p.sessions.length - 1]
    // Notes typed on this device are kept; otherwise the visit is recorded as seen
    const d: Draft = (s.draft?.apptId === apptId ? s.draft : s.parked.find((x) => x.apptId === apptId)) ?? {
      startedAt: Date.parse(a.startedAt ?? new Date().toISOString()), apptId, patientId: p.id, region: p.region, pain: null, rom: last?.rom ?? Math.round(REGIONS[p.region].normal * 0.5),
      modalities: [], exercises: p.current.map((e) => ({ ...e })), note: '', next: 'In 2 days', dictated: false, complaints: [], dx: '', meds: [], investigations: [], advice: [],
    }
    const keep = s.draft && s.draft.apptId !== apptId ? s.draft : null
    set({ draft: d, parked: s.parked.filter((x) => x.apptId !== apptId) })
    get().completeSession(pay === 'due' || pay === 'free' ? 'Cash' : pay, undefined, { date: a.date, pay: pay === 'due' || pay === 'free' ? pay : undefined, quiet: true })
    set({ draft: keep })
    const day = new Date(a.date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
    get().toast(`${p.name.split(' ')[0]}'s ${CLINIC_TYPES[s.clinic.type].visitWord} on ${day} recorded${pay === 'due' ? ' · payment due' : ''}`)
  },
  markArrived: (apptId) => {
    set({ appointments: get().appointments.map((a) => (a.id === apptId ? { ...a, status: 'arrived' } : a)) })
    bump(get, set)
    get().toast('Marked as arrived')
  },
  startSession: (apptId) => {
    if (get().blocked()) return
    const s = get()
    const a = s.appointments.find((x) => x.id === apptId)
    if (!a) return
    const p = s.patients.find((x) => x.id === a.patientId)!
    // Several patients can be in session at once: keep the current visit aside, or pick up one already started
    if (s.draft?.apptId === apptId) { set({ patientId: p.id }); get().go('session'); return }
    const resume = s.parked.find((d) => d.apptId === apptId)
    const parked = [...s.parked.filter((d) => d.apptId !== apptId), ...(s.draft ? [s.draft] : [])]
    const last = p.sessions[p.sessions.length - 1]
    const began = (a.date === TODAY && a.startedAt) || new Date().toISOString()
    const draft: Draft = resume ?? {
      startedAt: Date.parse(began), apptId, patientId: p.id, region: p.region, pain: null, rom: last?.rom ?? Math.round(REGIONS[p.region].normal * 0.5),
      modalities: last?.modalities ?? [], exercises: p.current.map((e) => ({ ...e })), note: '', next: 'In 2 days', dictated: false,
      complaints: [], dx: '', meds: [], investigations: [], advice: [],
    }
    set({
      draft, parked, patientId: p.id, checkoutOpen: false,
      // A visit left from an earlier day moves to today when it is picked up again
      appointments: s.appointments.map((x) => (x.id === apptId ? { ...x, status: 'in-session', startedAt: began, ...(x.date < TODAY ? { date: TODAY } : {}) } : x)),
    })
    get().go('session')
  },
  updateDraft: (p) => { const d = get().draft; if (d) set({ draft: { ...d, ...p } }) },
  addExercise: (id) => {
    const d = get().draft
    if (!d || d.exercises.some((e) => e.id === id)) return
    const ex = EXERCISES.find((e) => e.id === id)!
    set({ draft: { ...d, exercises: [...d.exercises, { id, sets: ex.sets, reps: ex.reps, hold: ex.hold, freq: 'Once daily' }] } })
  },
  addCustomExercise: (c) => {
    const d = get().draft
    const name = c.name.trim().slice(0, 80)
    if (!d || !name) return
    const id = customExId(name)
    const cue = c.cue?.trim().slice(0, 200) || undefined
    const item = { id, name, cue, sets: c.sets, reps: c.reps, hold: c.hold, freq: 'Once daily' as const }
    set({ draft: { ...d, exercises: d.exercises.some((e) => e.id === id) ? d.exercises.map((e) => (e.id === id ? { ...e, ...item, freq: e.freq } : e)) : [...d.exercises, item] } })
    get().rememberFav('exercises', { name, cue, sets: c.sets, reps: c.reps, hold: c.hold })
  },
  updateExercise: (id, p) => { const d = get().draft; if (d) set({ draft: { ...d, exercises: d.exercises.map((e) => (e.id === id ? { ...e, ...p } : e)) } }) },
  removeExercise: (id) => { const d = get().draft; if (d) set({ draft: { ...d, exercises: d.exercises.filter((e) => e.id !== id) } }) },
  cycleFreq: (id) => {
    const order: Freq[] = ['Twice daily', 'Once daily', 'Alternate days']
    const d = get().draft
    if (d) set({ draft: { ...d, exercises: d.exercises.map((e) => (e.id === id ? { ...e, freq: order[(order.indexOf(e.freq) + 1) % 3] } : e)) } })
  },
  openCheckout: (o) => { if (o && get().blocked()) return; set({ checkoutOpen: o }) },
  patchPatient: (id, patch) => set({ patients: get().patients.map((x) => (x.id === id ? { ...x, ...patch } : x)) }),
  completeSession: (mode, sellPkgId, opts) => {
    const s = get()
    const d = s.draft
    if (!d) return
    const p = s.patients.find((x) => x.id === d.patientId)!
    const physio = s.clinic.type === 'physio'
    let pkg = p.pkg
    const items: { label: string; amount: number }[] = []
    if (physio) {
      if (sellPkgId) {
        const k = s.packages.find((x) => x.id === sellPkgId)!
        pkg = { pkgId: k.id, used: 0, total: k.sessions, boughtOn: TODAY, paid: k.price }
        items.push({ label: k.name + ' package', amount: k.price })
      }
      if (pkg && pkg.used < pkg.total) {
        pkg = { ...pkg, used: pkg.used + 1 }
        items.push({ label: `Session ${pkg.used} of ${pkg.total} (package)`, amount: 0 })
      } else items.push({ label: 'Physiotherapy session', amount: s.fee })
      d.modalities.filter((m) => EXTRA_CHARGES[m]).forEach((m) => items.push({ label: m, amount: EXTRA_CHARGES[m] }))
    }
    // Dental: each treatment sitting done today is billed; the consultation fee is optional then
    const today = physio ? [] : sittingsToday(p.tx, d.txDone)
    if (!physio && (opts?.consult ?? today.length === 0)) items.push({ label: 'Consultation', amount: s.fee })
    today.forEach((l) => items.push({ label: l.label, amount: l.amount }))
    const tx = today.length ? p.tx!.map((st) => (today.some((l) => l.stepId === st.id) ? { ...st, done: st.done + 1 } : st)) : p.tx
    const on = opts?.date ?? TODAY
    const total = opts?.pay === 'free' ? 0 : items.reduce((a, b) => a + b.amount, 0)
    const due = opts?.pay === 'due' && total > 0
    const inv: Invoice | null = opts?.pay === 'free' ? null : { id: s.mode === 'app' ? invoiceId() : 'INV-' + (1042 + s.invoices.length - 4), patientId: p.id, date: on, items, total, mode: total === 0 ? 'Package' : mode, status: due ? 'due' : 'paid' }
    const rec = {
      id: uid('s_'), date: on, no: p.sessions.length + 1, pain: d.pain ?? p.sessions[p.sessions.length - 1]?.pain ?? 5, rom: d.rom,
      modalities: physio ? d.modalities : [], exercises: physio ? d.exercises : [], ...(physio && d.investigations.length ? { investigations: d.investigations } : {}), note: d.note || (physio ? (d.rx?.length && d.pain == null ? 'Handwritten notes.' : 'Session completed.') : [d.complaints.join(', '), d.dx].filter(Boolean).join(' · ') || (d.rx?.length ? 'Handwritten prescription.' : 'Visit completed.')), by: s.user?.name ?? s.clinic.doctor,
      ...(d.rx?.length ? { rx: d.rx } : {}),
      ...(physio ? {} : { complaints: d.complaints, dx: d.dx, meds: d.meds, investigations: d.investigations, advice: d.advice, ...(d.obs ? { obs: d.obs } : {}), ...(d.vit && Object.values(d.vit).some((x) => x !== undefined) ? { vit: d.vit } : {}), ...(today.length ? { txDone: today.map((l) => ({ label: l.label, amount: l.amount })) } : {}) }),
    }
    set({
      patients: s.patients.map((x) => (x.id === p.id ? { ...x, pkg, sessions: [...x.sessions, rec].sort((a, b) => a.date.localeCompare(b.date) || a.no - b.no), current: physio ? d.exercises : x.current, region: physio ? d.region : x.region, ...(tx ? { tx } : {}), ...(due ? { balance: (x.balance ?? 0) + total } : {}) } : x)),
      appointments: s.appointments.map((a) => (a.id === d.apptId ? { ...a, status: 'done' } : a)),
      invoices: inv ? [inv, ...s.invoices] : s.invoices,
      draft: null, checkoutOpen: false,
    })
    bump(get, set)
    if (opts?.quiet) return
    if (d.followUp) {
      const a = s.appointments.find((x) => x.id === d.apptId)
      const date = new Date(Date.UTC(+TODAY.slice(0, 4), +TODAY.slice(5, 7) - 1, +TODAY.slice(8, 10) + d.followUp)).toISOString().slice(0, 10)
      get().book({ patientId: p.id, date, time: a?.time ?? '10:00', mins: a?.mins ?? 15, kind: physio ? 'Session' : 'Review' })
    }
    const prev = p.sessions[p.sessions.length - 1]
    set({ celebration: { patientId: p.id, name: p.name, used: pkg?.used, total: pkg?.total, painFrom: prev?.pain, painTo: rec.pain, romFrom: p.region === d.region ? prev?.rom : undefined, romTo: d.rom, romLabel: REGIONS[d.region].rom, paid: total, next: d.next, physio, invId: inv?.id } })
  },
  book: (a) => {
    const s = get()
    const id = uid('a_')
    set({ appointments: [...s.appointments, { ...a, id, status: 'booked', token: a.date === TODAY ? 'A-' + String(s.appointments.filter((x) => x.date === TODAY).length + 1).padStart(2, '0') : undefined }], bookOpen: null })
    bump(get, set)
    const p = s.patients.find((x) => x.id === a.patientId)
    get().toast(s.mode === 'app' ? `Booked ${p?.name ?? ''}` : `Booked ${p?.name ?? ''} · confirmation sent on WhatsApp`)
  },
  addPatient: (np) => {
    const id = uid('p_')
    const p: Patient = { ...np, id, goal: '', sessions: [], current: [], tags: ['New'], balance: 0 }
    set({ patients: [p, ...get().patients], newPatientOpen: false })
    bump(get, set)
    get().toast(`${np.name} added`)
    return id
  },
  addBill: (b) => {
    const s = get()
    const inv: Invoice = { ...b, id: s.mode === 'app' ? invoiceId() : 'INV-' + (1042 + s.invoices.length - 4), date: b.date ?? TODAY }
    if (s.blocked()) return inv
    set({
      invoices: [inv, ...s.invoices].sort((a, c) => c.date.localeCompare(a.date)),
      patients: inv.status === 'due' && inv.total > 0 ? s.patients.map((p) => (p.id === inv.patientId ? { ...p, balance: (p.balance ?? 0) + inv.total } : p)) : s.patients,
    })
    bump(get, set)
    return inv
  },
  collectDue: (invId, mode) => {
    if (get().blocked()) return
    set({ invoices: get().invoices.map((i) => (i.id === invId ? { ...i, status: 'paid', mode } : i)) })
    const inv = get().invoices.find((i) => i.id === invId)
    if (inv) set({ patients: get().patients.map((p) => (p.id === inv.patientId ? { ...p, balance: 0 } : p)) })
    bump(get, set)
    get().toast(get().mode === 'app' ? 'Payment recorded' : 'Payment recorded · receipt sent')
  },
}))

async function enterApp(fromServer: Me) {
  const set = useApp.setState
  let me = fromServer
  try { localStorage.setItem('sahaj.lastUser', me.user.id) } catch { /* ignore */ }
  if (me.user.mustChange) { set({ mode: 'password', user: me.user }); return }
  if (me.user.superadmin) { set({ mode: 'admin', user: me.user }); return }
  // Changes made here that have not reached the server yet are newer than the server's copy
  const pending = pendingFor(me.user.id)
  const pc = pending.find((j) => j.kind === 'clinic' && !j.del)
  if (pc && me.clinic) {
    const c = pc.data as { name?: string; data?: Record<string, unknown> }
    me = { ...me, clinic: { ...me.clinic, name: c.name ?? me.clinic.name, data: { ...(me.clinic.data as Record<string, unknown>), ...(c.data ?? {}) } } }
  }
  const d = (me.clinic?.data ?? {}) as Partial<{ doctor: string; city: string; phone: string; reg: string; quals: string; favs: Favs; prices: Record<string, number>; address: string; referrers: string[]; sheetLang: 'en' | 'hi'; reminders: { enabled: boolean; lang: 'en' | 'hi' }; ai: boolean; aiPlugins: State['aiPlugins']; packages: Pkg[]; fee: number; seeded: boolean; sigV: number; qrV: number; logoV: number; upi: string; qrOnSheet: boolean }>
  const data = withPending(await api<Parameters<typeof assemble>[0] & { file?: FileMeta[]; reminders?: ReminderRow[] }>('data'), pending)
  const a = assemble(data)
  // The clinic type is set by the Sahaj admin; anything unknown falls back to physiotherapy
  const type: ClinicTypeKey = me.clinic && me.clinic.type in CLINIC_TYPES ? (me.clinic.type as ClinicTypeKey) : 'physio'
  applyTheme(type)
  set({
    user: me.user,
    clinic: { type, onboarded: true, name: me.clinic?.name ?? 'My clinic', doctor: withDr(d.doctor ?? me.user.name), city: d.city ?? '', phone: d.phone ?? '', reg: d.reg ?? '', quals: d.quals ?? '', favs: d.favs ?? {}, prices: d.prices ?? {}, address: d.address ?? '', referrers: d.referrers ?? [], sheetLang: d.sheetLang ?? 'en', seeded: d.seeded ?? false, sigV: d.sigV, qrV: d.qrV, logoV: d.logoV, upi: d.upi ?? '', qrOnSheet: d.qrOnSheet ?? false, reminders: d.reminders ?? { enabled: false, lang: d.sheetLang ?? 'hi' } },
    lang: d.sheetLang ?? 'en',
    ai: d.ai ?? true,
    aiPlugins: d.aiPlugins ?? useApp.getState().aiPlugins,
    packages: d.packages?.length ? d.packages : PACKAGES,
    fee: d.fee ?? CLINIC_TYPES[type].fee,
    patients: a.patients, appointments: a.appointments, invoices: a.invoices,
    whatsapp: !!me.whatsapp,
    plan: me.plan ?? null,
    files: data.file ?? [], reminders: Object.fromEntries((data.reminders ?? []).map((r) => [r.appointment_id, r])),
    patientId: (a.patients.find((p) => p.id === 'sample_meena') ?? a.patients[0])?.id ?? null, draft: null, parked: [], offline: false,
  })
  startSync(me.user.id)
  const v = viewFromHash()
  set({ mode: 'app', view: v && v !== 'onboarding' && v !== 'session' ? v : 'today' })
  // First sign-in to an empty clinic: add sample patients. This runs after saving is switched on,
  // so they are stored like real records, and they can be removed in one tap.
  // Sample patients are physiotherapy cases, so only physio clinics get them.
  if (type === 'physio' && me.user.role === 'owner' && !d.seeded && data.patient.length === 0 && data.appointment.length === 0) {
    const s = useApp.getState()
    const sample = buildSample(s.clinic.doctor, s.clinic.referrers?.[0])
    set({ ...sample, patientId: sample.patients[0].id, clinic: { ...s.clinic, seeded: true } })
  }
}

function bump(get: () => State, set: (p: Partial<State>) => void) {
  if (get().offline) set({ pendingSync: get().pendingSync + 1 })
}

applyTheme(startClinic.type)
applyMode(readTheme())

export const exById = (id: string, x?: { name?: string; cue?: string }) => exInfo({ id, ...x })

/** What the signed-in person may do. Demo mode acts as the owner. */
export function useRole() {
  const role = useApp((s) => (s.mode === 'app' ? (s.user?.role as Role) ?? 'owner' : 'owner'))
  return { role, owner: role === 'owner', clinical: role === 'owner' || role === 'physio', desk: role === 'desk' }
}
