// Sample patients for a new clinic, so the first sign-in shows the app working.
// Every id starts with "sample_" and every patient carries the "Sample" tag,
// so they can be removed in one go without touching real records.

import { APPOINTMENTS, INVOICES, PATIENTS, type Appointment, type Invoice, type Patient } from './data'

export const SAMPLE = 'sample_'
export const isSample = (id: string) => id.startsWith(SAMPLE)

export function buildSample(doctor: string, referrer?: string) {
  const pid = (id: string) => SAMPLE + id
  const patients: Patient[] = PATIENTS.map((p, i) => ({
    ...p,
    id: pid(p.id),
    // not a real number (Indian mobiles start 6-9), so WhatsApp never reaches a stranger
    phone: `+91 00000 0000${i + 1}`,
    referredBy: p.referredBy && referrer ? referrer : p.referredBy,
    tags: ['Sample', ...p.tags.filter((t) => t !== 'Sample')],
    consentAt: new Date().toISOString(),
    sessions: p.sessions.map((s) => ({ ...s, id: SAMPLE + p.id + '_' + s.id, by: doctor })),
  }))
  const appointments: Appointment[] = APPOINTMENTS.map((a) => ({ ...a, id: SAMPLE + a.id, patientId: pid(a.patientId) }))
  const invoices: Invoice[] = INVOICES.map((i) => ({ ...i, id: i.id.replace('INV-', 'INV-S'), patientId: pid(i.patientId) }))
  return { patients, appointments, invoices }
}
