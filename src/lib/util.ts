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
export function openWhatsApp(phone: string, text: string) {
  window.open(whatsappUrl(phone, text), '_blank', 'noopener')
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
