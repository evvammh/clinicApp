import { CLINIC_TYPES, PATIENTS, type ClinicTypeKey, type Patient } from './data'

/** For preview templates, swap the physio condition for one that fits the chosen speciality. */
export function reasonFor(p: Patient, type: ClinicTypeKey) {
  if (type === 'physio') return p.condition
  // Demo patients get a reason that fits the clinic type; real patients show what the clinic entered
  const i = PATIENTS.findIndex((x) => x.id === p.id)
  if (i < 0) return p.condition
  const ct = CLINIC_TYPES[type]
  return ct.reasons[i % ct.reasons.length]
}

export function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export function trend(a?: number, b?: number) {
  if (a == null || b == null) return 0
  return b - a
}

/** Open WhatsApp (app or web) with a message ready to send to this number. */
export function whatsappUrl(phone: string, text: string) {
  let d = phone.replace(/\D/g, '')
  if (d.length === 10) d = '91' + d
  // no valid Indian mobile (e.g. a sample patient): let WhatsApp ask who to send it to
  const valid = /^91[6-9]\d{9}$/.test(d)
  return `https://wa.me/${valid ? d : ''}?text=${encodeURIComponent(text)}`
}
// ---------- WhatsApp from the clinic's side ----------
// wa.me links show WhatsApp's own "open the app or the web?" page on a computer, and every send opened
// another tab. So on a computer Sahaj goes straight to WhatsApp Web (or the desktop app, if this computer
// is set to it) and reuses one WhatsApp tab; on a phone wa.me opens the app directly.

export type WaTarget = 'web' | 'app'
const WA_KEY = 'sahaj.whatsapp'
const WA_TAB = 'sahaj-whatsapp'
export function waTarget(): WaTarget { try { return localStorage.getItem(WA_KEY) === 'app' ? 'app' : 'web' } catch { return 'web' } }
export function setWaTarget(t: WaTarget) { try { localStorage.setItem(WA_KEY, t) } catch { /* private mode: stays web */ } }
/** A phone or tablet, where wa.me opens the WhatsApp app straight away. */
export function onPhone() {
  return typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) && typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
}
function waDigits(phone: string) {
  let d = phone.replace(/\D/g, '')
  if (d.length === 10) d = '91' + d
  return /^91[6-9]\d{9}$/.test(d) ? d : ''
}
/** The link the clinic opens to message a patient, for this device. */
export function clinicWhatsappUrl(phone: string, text: string) {
  if (onPhone()) return whatsappUrl(phone, text)
  const d = waDigits(phone)
  const q = `${d ? `phone=${d}&` : ''}text=${encodeURIComponent(text)}`
  return waTarget() === 'app' ? `whatsapp://send?${q}` : `https://web.whatsapp.com/send?${q}`
}
/**
 * Call straight from the click, before anything that waits (a link being made): browsers only let a click
 * open a tab. Returns the WhatsApp tab to fill in, or null when the desktop app will be used.
 */
export function waPending(): Window | null {
  if (!onPhone() && waTarget() === 'app') return null
  const w = window.open('', WA_TAB)
  if (w) { try { w.opener = null } catch { /* ignore */ } }
  return w
}
export function waSend(w: Window | null, phone: string, text: string) {
  const url = clinicWhatsappUrl(phone, text)
  if (url.startsWith('whatsapp:')) { window.location.href = url; return }
  if (w) { w.location.href = url; try { w.focus() } catch { /* ignore */ } }
  else window.open(url, WA_TAB)
}
/** Something failed before sending: close the tab only if it was opened blank for this. */
export function waCancel(w: Window | null) {
  try { if (w && (w.location.href === 'about:blank' || w.location.href === '')) w.close() } catch { /* a WhatsApp page we cannot read: leave it */ }
}
export function openWhatsApp(phone: string, text: string) {
  waSend(waPending(), phone, text)
}

/** Doctors are always addressed with Dr. in front of their name. */
export function withDr(name: string) {
  const n = name.trim()
  return /^dr\.?\s/i.test(n) ? n.replace(/^dr\.?\s*/i, 'Dr. ') : n ? `Dr. ${n}` : n
}

/** Qualifications and registration for printouts; only what the clinic has entered. */
export function credentials(quals?: string, reg?: string) {
  return [quals?.trim(), reg?.trim() ? `Reg. ${reg.trim()}` : ''].filter(Boolean).join(' · ')
}
