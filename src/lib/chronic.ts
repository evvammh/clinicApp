// Family doctor: vital signs with flags, long-term conditions and the tests they need,
// and the patient's medicine timetable (morning / afternoon / evening / night).
import type { Med, SessionRecord } from './data'

/** One visit's readings. Temperature in °F, sugars in mg/dL, height in cm. */
export interface Vitals { bpSys?: number; bpDia?: number; pulse?: number; temp?: number; spo2?: number; fbs?: number; ppbs?: number; rbs?: number; hba1c?: number; weight?: number; height?: number; /** head circumference, cm (children) */ hc?: number }
export interface Flag { tone: 'bad' | 'warn'; text: string }

/** BMI with the cut-offs used for Indian adults (overweight from 23, obese from 25). */
export function bmiOf(weight?: number, heightCm?: number) {
  if (!weight || !heightCm || heightCm < 80) return null
  const v = Math.round((weight / (heightCm / 100) ** 2) * 10) / 10
  const band = v < 18.5 ? 'Underweight' : v < 23 ? 'Healthy' : v < 25 ? 'Overweight' : 'Obese'
  return { v, band, tone: band === 'Healthy' ? null : band === 'Obese' ? 'bad' as const : 'warn' as const }
}

/** Flags for one set of adult readings. `diabetic` changes what an HbA1c means. */
export function vitalFlags(v: Vitals | undefined, diabetic = false): Partial<Record<keyof Vitals | 'bp' | 'bmi', Flag>> {
  const f: Partial<Record<keyof Vitals | 'bp' | 'bmi', Flag>> = {}
  if (!v) return f
  if (v.bpSys && v.bpDia) {
    if (v.bpSys >= 180 || v.bpDia >= 120) f.bp = { tone: 'bad', text: 'Very high' }
    else if (v.bpSys >= 140 || v.bpDia >= 90) f.bp = { tone: 'bad', text: 'High' }
    else if (v.bpSys < 90) f.bp = { tone: 'warn', text: 'Low' }
  }
  if (v.pulse) { if (v.pulse > 100) f.pulse = { tone: 'warn', text: 'Fast' }; else if (v.pulse < 50) f.pulse = { tone: 'warn', text: 'Slow' } }
  if (v.temp) { if (v.temp >= 103) f.temp = { tone: 'bad', text: 'High fever' }; else if (v.temp >= 100.4) f.temp = { tone: 'warn', text: 'Fever' } }
  if (v.spo2) { if (v.spo2 < 90) f.spo2 = { tone: 'bad', text: 'Very low' }; else if (v.spo2 < 94) f.spo2 = { tone: 'warn', text: 'Low' } }
  const low = (x?: number) => x !== undefined && x < 70
  if (v.fbs) f.fbs = low(v.fbs) ? { tone: 'bad', text: 'Low sugar' } : v.fbs >= 126 ? { tone: 'warn', text: 'High' } : v.fbs >= 100 ? { tone: 'warn', text: 'Borderline' } : undefined
  if (v.ppbs) f.ppbs = low(v.ppbs) ? { tone: 'bad', text: 'Low sugar' } : v.ppbs >= 200 ? { tone: 'warn', text: 'High' } : v.ppbs >= 140 ? { tone: 'warn', text: 'Borderline' } : undefined
  if (v.rbs) f.rbs = low(v.rbs) ? { tone: 'bad', text: 'Low sugar' } : v.rbs >= 300 ? { tone: 'bad', text: 'Very high' } : v.rbs >= 200 ? { tone: 'warn', text: 'High' } : undefined
  if (v.hba1c) {
    if (diabetic) f.hba1c = v.hba1c >= 9 ? { tone: 'bad', text: 'Poor control' } : v.hba1c > 7 ? { tone: 'warn', text: 'Above 7% target' } : undefined
    else f.hba1c = v.hba1c >= 6.5 ? { tone: 'warn', text: 'Diabetes range' } : v.hba1c >= 5.7 ? { tone: 'warn', text: 'Prediabetes range' } : undefined
  }
  const b = bmiOf(v.weight, v.height)
  if (b?.tone) f.bmi = { tone: b.tone, text: b.band }
  for (const k of Object.keys(f) as (keyof typeof f)[]) if (!f[k]) delete f[k]
  return f
}

/** The last height recorded for a patient, so BMI works without measuring height each visit. */
export const lastHeight = (sessions: SessionRecord[]) => [...sessions].reverse().find((x) => x.vit?.height)?.vit?.height

// ---------- Long-term conditions and the tests they need ----------
export const CONDITIONS = ['Diabetes', 'High BP', 'Thyroid', 'High cholesterol', 'Heart disease', 'Kidney disease', 'Asthma / COPD'] as const
/** Common follow-up intervals in months; a starting point the doctor can ignore. */
const DUE: Record<string, [test: string, months: number][]> = {
  'Diabetes': [['HbA1c', 3], ['Lipid profile', 12], ['KFT', 12], ['Urine albumin (ACR)', 12], ['Eye check (fundus)', 12]],
  'High BP': [['KFT', 12], ['Lipid profile', 12], ['ECG', 12]],
  'Thyroid': [['Thyroid profile (TSH)', 6]],
  'High cholesterol': [['Lipid profile', 12]],
  'Heart disease': [['Lipid profile', 12], ['ECG', 12]],
  'Kidney disease': [['KFT', 3], ['Urine albumin (ACR)', 6]],
}
export interface DueTest { test: string; months: number; last?: string; why: string[] }
const monthsBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / (30.44 * 864e5)
/** Tests due for these conditions: never done, or last done longer ago than the interval. */
export function testsDue(conditions: string[] | undefined, sessions: SessionRecord[], today: string): DueTest[] {
  const want = new Map<string, DueTest>()
  for (const c of conditions ?? []) for (const [test, months] of DUE[c] ?? []) {
    const cur = want.get(test)
    if (cur) { cur.months = Math.min(cur.months, months); cur.why.push(c) } else want.set(test, { test, months, why: [c] })
  }
  const out: DueTest[] = []
  for (const t of want.values()) {
    const last = [...sessions].reverse().find((x) => x.investigations?.includes(t.test) || (t.test === 'HbA1c' && x.vit?.hba1c))?.date
    if (!last || monthsBetween(last, today) >= t.months - 0.25) out.push({ ...t, last })
  }
  return out.sort((a, b) => (a.last ?? '').localeCompare(b.last ?? ''))
}
export const agoText = (iso: string, today: string) => {
  const m = Math.floor(monthsBetween(iso, today))
  return m < 1 ? 'this month' : m === 1 ? '1 month ago' : m < 24 ? `${m} months ago` : `${Math.floor(m / 12)} years ago`
}

// ---------- Medicine timetable ----------
export type Slot = 'morning' | 'afternoon' | 'evening' | 'night'
export const SLOTS: { k: Slot; en: string; hi: string; icon: string }[] = [
  { k: 'morning', en: 'Morning', hi: 'सुबह', icon: '🌅' }, { k: 'afternoon', en: 'Afternoon', hi: 'दोपहर', icon: '☀️' },
  { k: 'evening', en: 'Evening', hi: 'शाम', icon: '🌇' }, { k: 'night', en: 'Night', hi: 'रात', icon: '🌙' },
]
const NOTE_HI: Record<string, string> = { 'After food': 'खाने के बाद', 'Before food': 'खाने से पहले', 'Empty stomach': 'खाली पेट', 'At bedtime': 'सोते समय', 'Apply locally': 'लगाने के लिए', 'In both eyes': 'दोनों आँखों में' }
export const noteText = (note: string | undefined, lang: 'en' | 'hi') => (note ? (lang === 'hi' ? NOTE_HI[note] ?? note : note) : '')
const amount = (t: string) => (t === '½' || t === '1/2' ? 0.5 : Number(t) || 0)
export interface TimetableRow { med: Med; doses: Partial<Record<Slot, number>>; other?: 'sos' | 'weekly' | 'text' }
/** "1-0-1" → morning 1, night 1. Four parts → morning, afternoon, evening, night. SOS and weekly stay as words. */
export function timetable(meds: Med[]): { rows: TimetableRow[]; slots: Slot[] } {
  const rows: TimetableRow[] = meds.map((m) => {
    const p = m.pattern.trim()
    if (/^sos$/i.test(p)) return { med: m, doses: {}, other: 'sos' }
    if (/week/i.test(p)) return { med: m, doses: {}, other: 'weekly' }
    const parts = p.split('-').map((x) => x.trim())
    if (parts.length === 3 && parts.every((x) => /^(\d+(\.\d+)?|½|1\/2)$/.test(x))) {
      const [a, b, c] = parts.map(amount)
      return { med: m, doses: { ...(a ? { morning: a } : {}), ...(b ? { afternoon: b } : {}), ...(c ? { night: c } : {}) } }
    }
    if (parts.length === 4 && parts.every((x) => /^(\d+(\.\d+)?|½|1\/2)$/.test(x))) {
      const [a, b, c, e] = parts.map(amount)
      return { med: m, doses: { ...(a ? { morning: a } : {}), ...(b ? { afternoon: b } : {}), ...(c ? { evening: c } : {}), ...(e ? { night: e } : {}) } }
    }
    return { med: m, doses: {}, other: 'text' }
  })
  const used = new Set(rows.flatMap((r) => Object.keys(r.doses) as Slot[]))
  // Always show morning and night; afternoon and evening only when a medicine needs them
  const slots = SLOTS.map((s) => s.k).filter((k) => k === 'morning' || k === 'night' || used.has(k))
  return { rows, slots }
}
export const doseText = (n: number) => (n === 0.5 ? '½' : String(n))
/** WhatsApp lines: what to take at each time of day. */
export function timetableText(meds: Med[], lang: 'en' | 'hi') {
  const { rows } = timetable(meds)
  const out: string[] = []
  for (const s of SLOTS) {
    const at = rows.filter((r) => r.doses[s.k])
    if (at.length) out.push(`${s.icon} *${lang === 'hi' ? s.hi : s.en}:* ${at.map((r) => `${r.med.name}${r.doses[s.k] !== 1 ? ` (${doseText(r.doses[s.k]!)})` : ''}${r.med.note ? `, ${noteText(r.med.note, lang)}` : ''}`).join('; ')}`)
  }
  const sos = rows.filter((r) => r.other === 'sos')
  if (sos.length) out.push(`${lang === 'hi' ? 'ज़रूरत पड़ने पर' : 'When needed'}: ${sos.map((r) => r.med.name).join(', ')}`)
  const wk = rows.filter((r) => r.other === 'weekly')
  if (wk.length) out.push(`${lang === 'hi' ? 'हफ़्ते में एक बार' : 'Once a week'}: ${wk.map((r) => r.med.name).join(', ')}`)
  return out
}
