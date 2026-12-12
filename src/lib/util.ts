import { CLINIC_TYPES, PATIENTS, type ClinicTypeKey, type Patient } from './data'

/** For preview templates, swap the physio condition for one that fits the chosen speciality. */
export function reasonFor(p: Patient, type: ClinicTypeKey) {
  if (type === 'physio') return p.condition
  const ct = CLINIC_TYPES[type]
  const i = Math.max(0, PATIENTS.findIndex((x) => x.id === p.id))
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
export function openWhatsApp(phone: string, text: string) {
  let d = phone.replace(/\D/g, '')
  if (d.length === 10) d = '91' + d
  window.open(`https://wa.me/${d}?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
}
