// Saves changes to the server in the background.
// Watches the store; any patient, appointment, bill or new session record that changes is
// queued (and kept in this browser until sent), then sent in order. If the network drops,
// the queue waits and retries, so the clinic keeps working offline.

import { api, ApiError } from './api'
import type { Appointment, Invoice, Patient, SessionRecord } from './data'
import { useApp } from './store'

type Kind = 'patient' | 'session' | 'appointment' | 'invoice' | 'clinic'
interface Job { key: string; kind: Kind; id: string; data: unknown; del?: boolean }

let queue: Job[] = []
let running = false
let storeKey = ''
let unsub: (() => void) | null = null
let retry: ReturnType<typeof setTimeout> | null = null
let quiet = false // set while adding records that came from the server, so they are not sent back
let joinTimer: ReturnType<typeof setInterval> | null = null
let joinSince = ''

function persist() {
  try { localStorage.setItem(storeKey, JSON.stringify(queue)) } catch { /* storage full or blocked: still in memory */ }
}

function enqueue(kind: Kind, id: string, data: unknown) {
  const key = kind + ':' + id
  queue = queue.filter((j) => j.key !== key) // only the newest version matters
  queue.push({ key, kind, id, data })
  persist()
  report()
  void flush()
}

// Clinic settings are saved 0.7 s after the last keystroke. Until then they count as unsaved, and
// leaving the page writes them to the outbox at once, so a quick reload or tab close never loses them.
let clinicTimer: ReturnType<typeof setTimeout> | null = null
function saveClinicNow() {
  if (clinicTimer) { clearTimeout(clinicTimer); clinicTimer = null }
  const c = useApp.getState()
  enqueue('clinic', 'clinic', { name: c.clinic.name || 'My clinic', data: { doctor: c.clinic.doctor, city: c.clinic.city, phone: c.clinic.phone, reg: c.clinic.reg, quals: c.clinic.quals, favs: c.clinic.favs, prices: c.clinic.prices, address: c.clinic.address, referrers: c.clinic.referrers, sheetLang: c.clinic.sheetLang, seeded: c.clinic.seeded, sigV: c.clinic.sigV, qrV: c.clinic.qrV, logoV: c.clinic.logoV, upi: c.clinic.upi, qrOnSheet: c.clinic.qrOnSheet, reminders: c.clinic.reminders, ai: c.ai, aiPlugins: c.aiPlugins, packages: c.packages, fee: c.fee } })
}
function onLeave() { if (clinicTimer) saveClinicNow() }
let hiddenAt = 0
/** Leaving the screen saves; coming back after 10 minutes or more tells the server the app was opened */
function onHidden() {
  if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); onLeave(); return }
  if (hiddenAt && Date.now() - hiddenAt >= 10 * 60e3 && navigator.onLine) void api('seen', { method: 'POST' }).catch(() => {})
  if (hiddenAt) void pullJoins()
  hiddenAt = 0
}

function report() {
  const s = useApp.getState()
  const n = queue.length + (clinicTimer ? 1 : 0)
  const state = n === 0 ? 'synced' : navigator.onLine ? 'saving' : 'offline'
  if (s.sync.state !== state || s.sync.queued !== n) useApp.setState({ sync: { state, queued: n } })
}

async function flush() {
  if (running || queue.length === 0) return
  running = true
  try {
    while (queue.length) {
      const j = queue[0]
      if (j.del) await api(`records/${j.kind}/${encodeURIComponent(j.id)}`, { method: 'DELETE' })
      else if (j.kind === 'clinic') await api('clinic', { method: 'PUT', body: j.data })
      else await api(`records/${j.kind}/${encodeURIComponent(j.id)}`, { method: 'PUT', body: { data: j.data } })
      queue.shift()
      persist()
      report()
    }
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      useApp.getState().toast('Your sign-in expired. Please sign in again; unsaved changes are kept.', 'info')
      useApp.setState({ mode: 'login' })
    } else if (e instanceof ApiError && e.status === 402) {
      // Plan ended: keep every change on this device; it uploads once the plan is renewed
      const st = useApp.getState()
      if (st.plan?.state !== 'readonly') {
        useApp.setState({ plan: { ...(st.plan ?? { validUntil: null, daysLeft: null, graceEnds: null, trial: false }), state: 'readonly' } })
        st.toast('Your plan has ended. Changes are kept on this device until it is renewed.', 'info')
      }
      useApp.setState({ sync: { state: 'saving', queued: queue.length } })
      if (retry) clearTimeout(retry)
      retry = setTimeout(() => void flush(), 60_000)
      return
    } else if (e instanceof ApiError && e.status >= 400 && e.status < 500) {
      // a bad record would block the queue forever: drop it and tell the user
      console.error('dropped change', queue[0], e)
      queue.shift(); persist()
      useApp.getState().toast('One change could not be saved. Please check it and try again.', 'info')
    }
    useApp.setState({ sync: { state: navigator.onLine ? 'saving' : 'offline', queued: queue.length } })
    if (retry) clearTimeout(retry)
    retry = setTimeout(() => void flush(), 8000)
  } finally {
    running = false
  }
}

/**
 * Changes made on this device that the server has not received yet (kept across a reload or a closed tab).
 * Loading the clinic lays these over the server's copy, so a quick reload never shows the older version.
 */
export function pendingFor(userId: string): Job[] {
  try { return JSON.parse(localStorage.getItem('sahaj.outbox.' + userId) ?? '[]') as Job[] } catch { return [] }
}
export function withPending<D extends Record<string, unknown>>(data: D, jobs: Job[]): D {
  const out: Record<string, unknown> = { ...data }
  for (const j of jobs) {
    if (j.kind === 'clinic') continue
    const list = Array.isArray(out[j.kind]) ? [...(out[j.kind] as { id: string }[])] : []
    const i = list.findIndex((x) => x.id === j.id)
    if (j.del) { if (i >= 0) list.splice(i, 1) }
    else if (i >= 0) list[i] = j.data as { id: string }
    else list.push(j.data as { id: string })
    out[j.kind] = list
  }
  return out as D
}

const strip = (p: Patient) => { const { sessions: _s, ...rest } = p; void _s; return rest }

export function startSync(userId: string) {
  stopSync()
  storeKey = 'sahaj.outbox.' + userId
  try { queue = JSON.parse(localStorage.getItem(storeKey) ?? '[]') } catch { queue = [] }

  let prev = useApp.getState()
  unsub = useApp.subscribe((s) => {
    if (s.mode !== 'app' || quiet) { prev = s; return }
    if (s.patients !== prev.patients) diffPatients(prev.patients, s.patients)
    if (s.appointments !== prev.appointments) diff<Appointment>(prev.appointments, s.appointments, 'appointment')
    if (s.invoices !== prev.invoices) diff<Invoice>(prev.invoices, s.invoices, 'invoice')
    if (s.user?.role === 'owner' && (s.clinic !== prev.clinic || s.aiPlugins !== prev.aiPlugins || s.ai !== prev.ai || s.packages !== prev.packages || s.fee !== prev.fee)) {
      if (clinicTimer) clearTimeout(clinicTimer)
      clinicTimer = setTimeout(saveClinicNow, 700)
      prev = s
      report()
      return
    }
    prev = s
  })
  window.addEventListener('pagehide', onLeave)
  document.addEventListener('visibilitychange', onHidden)
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', report)
  report()
  void flush()
  // Patients who check in by QR: look every 15 seconds while the app is on screen
  const d = new Date(Date.now() - 5 * 60_000).toISOString()
  joinSince = d.slice(0, 10) + ' ' + d.slice(11, 19)
  joinTimer = setInterval(() => { if (document.visibilityState === 'visible') void pullJoins() }, 15_000)
}

/** Adds patients and visits saved by QR check-ins since the last look, and says who arrived */
export async function pullJoins() {
  if (!navigator.onLine || useApp.getState().mode !== 'app') return
  let r: { now: string; patient: Patient[]; appointment: Appointment[] }
  try { r = await api(`joins?since=${encodeURIComponent(joinSince)}`) } catch { return }
  joinSince = r.now
  if (!r.patient.length && !r.appointment.length) return
  const s = useApp.getState()
  const have = new Set(s.patients.map((p) => p.id))
  const added = r.patient.filter((p) => !have.has(p.id)).map((p) => ({ ...p, sessions: [], current: p.current ?? [], tags: p.tags ?? [], balance: p.balance ?? 0 }))
  const byId = new Map(s.appointments.map((a) => [a.id, a]))
  const arrived: Appointment[] = []
  for (const a of r.appointment) {
    const old = byId.get(a.id)
    if (old && (old.status !== 'booked' || a.status !== 'arrived')) continue // changed here since: keep this device's copy
    if (!old || old.status !== a.status) arrived.push(a)
    byId.set(a.id, a)
  }
  if (!added.length && !arrived.length) return
  quiet = true
  try {
    useApp.setState({ patients: added.length ? [...s.patients, ...added].sort((a, b) => a.name.localeCompare(b.name)) : s.patients, appointments: [...byId.values()] })
  } finally { quiet = false }
  const names = new Map([...s.patients, ...added].map((p) => [p.id, p.name]))
  for (const a of arrived) if (a.status === 'arrived') s.toast(`${names.get(a.patientId) ?? 'A patient'} checked in · token ${a.token ?? ''}`.trim(), 'good', 9000)
}

export function stopSync(clear = false) {
  if (joinTimer) { clearInterval(joinTimer); joinTimer = null }
  unsub?.(); unsub = null
  if (clinicTimer) { if (clear) { clearTimeout(clinicTimer); clinicTimer = null } else saveClinicNow() }
  window.removeEventListener('pagehide', onLeave)
  document.removeEventListener('visibilitychange', onHidden)
  window.removeEventListener('online', onOnline)
  window.removeEventListener('offline', report)
  if (clear && storeKey) { try { localStorage.removeItem(storeKey) } catch { /* ignore */ } queue = [] }
}

export function enqueueDelete(kind: Kind, id: string) {
  const key = kind + ':' + id
  queue = queue.filter((j) => j.key !== key)
  queue.push({ key, kind, id, data: null, del: true })
  persist(); report(); void flush()
}

export function pendingCount() { return queue.length }

function onOnline() { report(); void flush() }

function diff<T extends { id: string }>(a: T[], b: T[], kind: Kind) {
  const old = new Map(a.map((x) => [x.id, x]))
  for (const x of b) if (old.get(x.id) !== x) enqueue(kind, x.id, x)
}

function diffPatients(a: Patient[], b: Patient[]) {
  const old = new Map(a.map((x) => [x.id, x]))
  for (const p of b) {
    const o = old.get(p.id)
    if (o === p) continue
    const seen = new Set<SessionRecord>(o?.sessions ?? [])
    for (const r of p.sessions) if (!seen.has(r)) enqueue('session', r.id, { ...r, patientId: p.id })
    enqueue('patient', p.id, strip(p))
  }
}
