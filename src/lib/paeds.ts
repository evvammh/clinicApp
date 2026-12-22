// Paediatrics: age from date of birth, growth against the WHO Child Growth Standards (0-5 years),
// the IAP-ACVIP 2023 immunisation schedule, and medicine doses by weight.
import { WHO, type LMS } from './who'

const dayMs = 864e5
const utc = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))
export const isIso = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
export const ageDays = (dob: string, on: string) => Math.round((utc(on) - utc(dob)) / dayMs)
export const addDays = (iso: string, n: number) => new Date(utc(iso) + n * dayMs).toISOString().slice(0, 10)
const MONTH = 30.4375
const localIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
/** Compact age for headers and lists: "12 d", "9 mo", "2 y 3 mo", or the typed age in years when there is no date of birth. */
export function ageShort(p: { age: number; dob?: string }, on = localIso()) {
  if (!isIso(p.dob)) return String(p.age)
  const days = ageDays(p.dob, on)
  if (days < 0) return String(p.age)
  if (days < 31) return `${days} d`
  const months = Math.floor(days / MONTH)
  if (months < 24) return `${months} mo`
  const y = Math.floor(months / 12), m = months % 12
  return y >= 6 || !m ? `${y} y` : `${y} y ${m} mo`
}
/** "3 days", "7 weeks", "5 months 12 days", "2 years 3 months" */
export function ageText(days: number) {
  if (days < 0) return 'not born yet'
  if (days < 14) return `${days} day${days === 1 ? '' : 's'}`
  if (days < 91) return `${Math.floor(days / 7)} weeks`
  const months = Math.floor(days / MONTH)
  if (months < 24) { const d = Math.round(days - months * MONTH); return `${months} months${d ? ` ${d} day${d === 1 ? '' : 's'}` : ''}` }
  const y = Math.floor(months / 12), m = months % 12
  return `${y} year${y > 1 ? 's' : ''}${m ? ` ${m} month${m > 1 ? 's' : ''}` : ''}`
}

// ---------- Growth (WHO 2006 standards, birth to 60 months) ----------
export type Indicator = 'wfa' | 'lhfa' | 'hcfa'
export const IND: Record<Indicator, { label: string; unit: string; short: string }> = {
  wfa: { label: 'Weight for age', unit: 'kg', short: 'Weight' },
  lhfa: { label: 'Length / height for age', unit: 'cm', short: 'Height' },
  hcfa: { label: 'Head circumference for age', unit: 'cm', short: 'Head' },
}
const sexKey = (sex: string) => (/^f/i.test(sex) ? 'g' : 'b')
/** L, M, S at an age in days, interpolated between monthly values. Null past 5 years. */
function lmsAt(ind: Indicator, sex: string, days: number): LMS | null {
  const t = WHO[ind][sexKey(sex)]
  const m = days / MONTH
  if (m < 0 || m > 60) return null
  const i = Math.min(59, Math.floor(m)), f = m - i
  const a = t[i], b = t[i + 1]
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]
}
/** The value at a z-score: M(1 + L·S·z)^(1/L). */
export const valueAt = ([L, M, S]: LMS, z: number) => (L === 0 ? M * Math.exp(S * z) : M * Math.pow(1 + L * S * z, 1 / L))
/** Standard normal cumulative distribution. */
export function phi(z: number) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z))
  const d = 0.3989423 * Math.exp((-z * z) / 2)
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))))
  return z > 0 ? 1 - p : p
}
export interface Growth { z: number; pct: number; label: string; tone: 'good' | 'warn' | 'bad' }
/** The child's z-score and percentile for one measurement, with what it means. */
export function growthOf(ind: Indicator, sex: string, days: number, value: number | undefined): Growth | null {
  if (!value) return null
  const lms = lmsAt(ind, sex, days)
  if (!lms) return null
  const [L, M, S] = lms
  let z = L === 0 ? Math.log(value / M) / S : (Math.pow(value / M, L) - 1) / (L * S)
  // WHO's adjustment beyond ±3 SD for weight-for-age (the distribution is skewed there)
  if (ind === 'wfa' && Math.abs(z) > 3) {
    const sd3 = valueAt(lms, 3 * Math.sign(z)), sd2 = valueAt(lms, 2 * Math.sign(z))
    z = Math.sign(z) * (3 + Math.abs((value - sd3) / (sd3 - sd2)))
  }
  const pct = Math.round(phi(z) * 1000) / 10
  const low = { wfa: ['Underweight', 'Severely underweight'], lhfa: ['Stunted', 'Severely stunted'], hcfa: ['Small head size', 'Very small head size'] }[ind]
  const label = z < -3 ? low[1] : z < -2 ? low[0] : ind === 'hcfa' && z > 2 ? 'Large head size' : ind === 'wfa' && z > 2 ? 'Above the normal range' : ind === 'lhfa' && z > 3 ? 'Very tall for age' : 'Normal'
  const tone = z < -3 ? 'bad' : label === 'Normal' ? 'good' : 'warn'
  return { z: Math.round(z * 100) / 100, pct, label, tone }
}
/** Percentile lines for the chart, month by month: 3rd, 15th, 50th, 85th and 97th. */
export const CENTILES = [{ p: 3, z: -1.881 }, { p: 15, z: -1.036 }, { p: 50, z: 0 }, { p: 85, z: 1.036 }, { p: 97, z: 1.881 }]
export function curve(ind: Indicator, sex: string, z: number, toMonth = 60) {
  const t = WHO[ind][sexKey(sex)]
  return t.slice(0, toMonth + 1).map((lms, m) => ({ m, v: valueAt(lms, z) }))
}
export const pctText = (p: number) => (p < 0.1 ? 'below 0.1st' : p > 99.9 ? 'above 99.9th' : `${p < 10 ? p.toFixed(1) : Math.round(p)}${ordinal(p < 10 ? Math.round(p * 10) / 10 : Math.round(p))} percentile`)
function ordinal(n: number) { const k = Math.round(n) % 100; return k >= 11 && k <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][Math.round(n) % 10] ?? 'th' }

// ---------- Vaccines: IAP-ACVIP recommended schedule (2023) ----------
export interface Vaccine { id: string; label: string; age: string; from: number; to: number; note?: string }
const W = 7, M = MONTH, Y = 365.25
const g = (age: string, from: number, to: number, items: [string, string, string?][]): Vaccine[] => items.map(([id, label, note]) => ({ id, label, age, from: Math.round(from), to: Math.round(to), note }))
export const VACCINES: Vaccine[] = [
  ...g('Birth', 0, 14, [['bcg', 'BCG'], ['opv0', 'OPV 0'], ['hepb1', 'Hep B 1', 'Within 24 hours of birth']]),
  ...g('6 weeks', 6 * W, 8 * W, [['dtp1', 'DTwP / DTaP 1'], ['ipv1', 'IPV 1'], ['hib1', 'Hib 1'], ['hepb2', 'Hep B 2'], ['rota1', 'Rotavirus 1'], ['pcv1', 'PCV 1']]),
  ...g('10 weeks', 10 * W, 12 * W, [['dtp2', 'DTwP / DTaP 2'], ['ipv2', 'IPV 2'], ['hib2', 'Hib 2'], ['hepb3', 'Hep B 3'], ['rota2', 'Rotavirus 2'], ['pcv2', 'PCV 2']]),
  ...g('14 weeks', 14 * W, 16 * W, [['dtp3', 'DTwP / DTaP 3'], ['ipv3', 'IPV 3'], ['hib3', 'Hib 3'], ['hepb4', 'Hep B 4'], ['rota3', 'Rotavirus 3'], ['pcv3', 'PCV 3']]),
  ...g('6 months', 6 * M, 7 * M, [['flu1', 'Influenza 1']]),
  ...g('7 months', 7 * M, 8 * M, [['flu2', 'Influenza 2', 'Then once a year until 5 years']]),
  ...g('6 to 9 months', 6 * M, 9 * M, [['tcv', 'Typhoid conjugate']]),
  ...g('9 months', 9 * M, 10 * M, [['mmr1', 'MMR 1']]),
  ...g('12 months', 12 * M, 13 * M, [['hepa1', 'Hep A 1']]),
  ...g('15 months', 15 * M, 16 * M, [['mmr2', 'MMR 2'], ['var1', 'Varicella 1'], ['pcvb', 'PCV booster']]),
  ...g('16 to 18 months', 16 * M, 18 * M, [['dtpb1', 'DTwP / DTaP booster 1'], ['hibb1', 'Hib booster'], ['ipvb1', 'IPV booster 1']]),
  ...g('18 to 19 months', 18 * M, 19 * M, [['hepa2', 'Hep A 2', 'Inactivated Hep A vaccine only'], ['var2', 'Varicella 2']]),
  ...g('4 to 6 years', 4 * Y, 6 * Y, [['dtpb2', 'DTwP / DTaP booster 2'], ['ipvb2', 'IPV booster 2'], ['mmr3', 'MMR 3']]),
  ...g('9 to 14 years', 9 * Y, 14 * Y, [['hpv1', 'HPV 1', '2 doses, 6 months apart'], ['hpv2', 'HPV 2']]),
  ...g('10 years', 10 * Y, 11 * Y, [['tdap', 'Tdap']]),
  ...g('16 to 18 years', 16 * Y, 18 * Y, [['td', 'Td']]),
]
// HPV 2 is due 6 months after HPV 1
export type VaxStatus = 'given' | 'due' | 'overdue' | 'upcoming'
export function vaxStatus(v: Vaccine, days: number, given: Record<string, string> | undefined, dob: string): VaxStatus {
  if (given?.[v.id]) return 'given'
  let from = v.from
  if (v.id === 'hpv2') { const h1 = given?.hpv1; if (!h1) return 'upcoming'; if (isIso(h1)) from = Math.max(from, ageDays(dob, h1) + Math.round(6 * M)) }
  if (days < from) return 'upcoming'
  return days <= v.to ? 'due' : 'overdue'
}
export const vaxWindow = (v: Vaccine, dob: string) => ({ from: addDays(dob, v.from), to: addDays(dob, v.to) })

// ---------- Doses by weight ----------
export interface DosePreset { key: string; label: string; mgPerKg: number; mgPerMl: number; form: string; maxMg: number; every: string; note: string; minDays?: number }
/** Common starting points; the doctor checks and can change every number. */
export const DOSE_PRESETS: DosePreset[] = [
  { key: 'pcm-syr', label: 'Paracetamol syrup 250 mg/5 mL', mgPerKg: 15, mgPerMl: 50, form: 'syrup', maxMg: 1000, every: 'every 6 hours if needed', note: 'At most 4 doses in 24 hours' },
  { key: 'pcm-syr120', label: 'Paracetamol syrup 120 mg/5 mL', mgPerKg: 15, mgPerMl: 24, form: 'syrup', maxMg: 1000, every: 'every 6 hours if needed', note: 'At most 4 doses in 24 hours' },
  { key: 'pcm-drops', label: 'Paracetamol drops 100 mg/mL', mgPerKg: 15, mgPerMl: 100, form: 'drops', maxMg: 1000, every: 'every 6 hours if needed', note: 'At most 4 doses in 24 hours' },
  { key: 'ibu-syr', label: 'Ibuprofen syrup 100 mg/5 mL', mgPerKg: 10, mgPerMl: 20, form: 'syrup', maxMg: 400, every: 'every 6 to 8 hours if needed', note: 'Not under 3 months or 5 kg; after food', minDays: 91 },
  { key: 'custom', label: 'Other medicine', mgPerKg: 10, mgPerMl: 25, form: 'syrup', maxMg: 0, every: '', note: '' },
]
/** mg per dose (capped at the single-dose maximum) and mL, rounded to what can be measured. */
export function doseFor(weightKg: number, mgPerKg: number, mgPerMl: number, maxMg: number, form: string) {
  const raw = weightKg * mgPerKg
  const mg = maxMg > 0 ? Math.min(raw, maxMg) : raw
  const step = form === 'drops' ? 0.1 : 0.5
  const ml = Math.round(mg / mgPerMl / step) * step
  return { mg: Math.round(mg), ml: Math.round(ml * 10) / 10, capped: maxMg > 0 && raw > maxMg }
}
