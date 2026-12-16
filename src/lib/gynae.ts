// Gynaecology & obstetrics: antenatal schedule, baby size by week, tips, vital-sign alerts and cycle maths.
// Dates are YYYY-MM-DD strings. Day counts are days since the LMP (gestational age).
import type { Obs, SessionRecord } from './data'

const dayMs = 864e5
export const toUtc = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))
export const addDays = (iso: string, n: number) => new Date(toUtc(iso) + n * dayMs).toISOString().slice(0, 10)
export const daysBetween = (a: string, b: string) => Math.round((toUtc(b) - toUtc(a)) / dayMs)
export const isIso = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
export const fmtShort = (iso: string, lang: 'en' | 'hi' = 'en') =>
  new Date(iso + 'T12:00:00Z').toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })

// ---------- Antenatal schedule ----------
export type AncKind = 'visit' | 'scan' | 'test' | 'injection'
export interface AncItem { id: string; kind: AncKind; label: string; hi: string; from: number; to: number; note: string; noteHi: string }
/** Weeks are completed weeks of pregnancy: an item is due from `from` weeks 0 days to `to` weeks 6 days. */
export const ANC: AncItem[] = [
  { id: 'booking', kind: 'visit', label: 'First visit & booking tests', hi: 'पहली जाँच और बुकिंग टेस्ट', from: 6, to: 12, note: 'CBC, blood group, TSH, sugar, urine, HIV, HBsAg, VDRL', noteHi: 'खून, ब्लड ग्रुप, थायरॉइड, शुगर, पेशाब की जाँच' },
  { id: 'dating', kind: 'scan', label: 'Dating scan', hi: 'डेटिंग स्कैन', from: 7, to: 10, note: 'Confirms the heartbeat and the due date', noteHi: 'धड़कन और डिलीवरी की तारीख़ पक्की होती है' },
  { id: 'nt', kind: 'scan', label: 'NT scan + double marker', hi: 'NT स्कैन + डबल मार्कर', from: 11, to: 13, note: 'Screening for chromosomal problems', noteHi: 'बच्चे की शुरुआती जाँच' },
  { id: 'td1', kind: 'injection', label: 'Td injection, 1st dose', hi: 'टीडी इंजेक्शन, पहली खुराक', from: 13, to: 20, note: 'Protects mother and baby from tetanus', noteHi: 'माँ और बच्चे को टिटनेस से बचाता है' },
  { id: 'anomaly', kind: 'scan', label: 'Anomaly scan (level 2)', hi: 'एनॉमली स्कैन (लेवल 2)', from: 18, to: 21, note: 'Detailed check of the baby’s organs', noteHi: 'बच्चे के सभी अंगों की पूरी जाँच' },
  { id: 'td2', kind: 'injection', label: 'Td injection, 2nd dose', hi: 'टीडी इंजेक्शन, दूसरी खुराक', from: 17, to: 24, note: '4 weeks after the first dose', noteHi: 'पहली खुराक के 4 हफ़्ते बाद' },
  { id: 'ogtt', kind: 'test', label: 'Sugar test (OGTT 75 g)', hi: 'शुगर टेस्ट (OGTT 75 g)', from: 24, to: 28, note: 'Checks for pregnancy diabetes', noteHi: 'प्रेगनेंसी वाली शुगर की जाँच' },
  { id: 'cbc2', kind: 'test', label: 'Repeat CBC & urine', hi: 'दोबारा खून और पेशाब जाँच', from: 28, to: 32, note: 'Looks for anaemia and infection', noteHi: 'ख़ून की कमी और इन्फ़ेक्शन की जाँच' },
  { id: 'growth', kind: 'scan', label: 'Growth scan & Doppler', hi: 'ग्रोथ स्कैन और डॉप्लर', from: 32, to: 34, note: 'Baby’s growth, water and blood flow', noteHi: 'बच्चे का बढ़ना, पानी और ख़ून का बहाव' },
  { id: 'weekly', kind: 'visit', label: 'Weekly check-ups begin', hi: 'हर हफ़्ते जाँच शुरू', from: 36, to: 40, note: 'BP, baby’s position and heartbeat each week', noteHi: 'हर हफ़्ते BP, बच्चे की पोज़िशन और धड़कन' },
]
export const ANC_KIND_LABEL: Record<AncKind, string> = { visit: 'Visit', scan: 'Scan', test: 'Test', injection: 'Injection' }

export type AncStatus = 'done' | 'due' | 'overdue' | 'upcoming'
export function ancStatus(item: AncItem, gaDays: number, done: Record<string, string> | undefined): AncStatus {
  if (done?.[item.id]) return 'done'
  if (gaDays < item.from * 7) return 'upcoming'
  if (gaDays <= item.to * 7 + 6) return 'due'
  return 'overdue'
}
/** The date range an item falls in for this pregnancy. */
export const ancWindow = (item: AncItem, lmp: string) => ({ from: addDays(lmp, item.from * 7), to: addDays(lmp, item.to * 7 + 6) })
/** What the patient should do next: anything due now, else the next upcoming item. */
export function nextAnc(gaDays: number, done: Record<string, string> | undefined) {
  const open = ANC.filter((i) => !done?.[i.id])
  return open.find((i) => ancStatus(i, gaDays, done) === 'due') ?? open.find((i) => ancStatus(i, gaDays, done) === 'upcoming') ?? null
}

// ---------- Baby size by week ----------
const SIZES: [number, string, string, string][] = [
  [4, 'a poppy seed', 'खसखस का दाना', '🌱'], [5, 'a sesame seed', 'तिल का दाना', '🌱'], [6, 'a lentil', 'मसूर का दाना', '🫘'],
  [7, 'a blueberry', 'ब्लूबेरी', '🫐'], [8, 'a kidney bean', 'राजमा का दाना', '🫘'], [9, 'a cherry', 'चेरी', '🍒'],
  [10, 'a strawberry', 'स्ट्रॉबेरी', '🍓'], [11, 'a lime', 'छोटा नींबू', '🍋'], [12, 'a plum', 'आलूबुखारा', '🍑'],
  [13, 'a peach', 'आड़ू', '🍑'], [14, 'a lemon', 'बड़ा नींबू', '🍋'], [15, 'an apple', 'सेब', '🍎'],
  [16, 'an avocado', 'एवोकाडो', '🥑'], [17, 'an orange', 'संतरा', '🍊'], [18, 'a bell pepper', 'शिमला मिर्च', '🫑'],
  [19, 'a mango', 'आम', '🥭'], [20, 'a banana', 'केला', '🍌'], [21, 'a carrot', 'गाजर', '🥕'],
  [22, 'a corn cob', 'भुट्टा', '🌽'], [23, 'a sweet lime', 'मौसमी', '🍊'], [24, 'a papaya', 'पपीता', '🍈'],
  [25, 'a cauliflower', 'फूलगोभी', '🥦'], [26, 'a cabbage', 'पत्तागोभी', '🥬'], [27, 'a brinjal', 'बैंगन', '🍆'],
  [28, 'a coconut', 'नारियल', '🥥'], [29, 'a bottle gourd', 'लौकी', '🥒'], [30, 'a pineapple', 'अनानास', '🍍'],
  [31, 'a big cabbage', 'बड़ी पत्तागोभी', '🥬'], [32, 'a small pumpkin', 'छोटा कद्दू', '🎃'], [33, 'a muskmelon', 'ख़रबूज़ा', '🍈'],
  [34, 'a big coconut', 'बड़ा नारियल', '🥥'], [35, 'a big papaya', 'बड़ा पपीता', '🍈'], [36, 'a big pineapple', 'बड़ा अनानास', '🍍'],
  [37, 'a jackfruit', 'कटहल', '🍈'], [38, 'a pumpkin', 'कद्दू', '🎃'], [39, 'a watermelon', 'तरबूज़', '🍉'], [40, 'a big watermelon', 'बड़ा तरबूज़', '🍉'],
]
export function babySize(weeks: number) {
  if (weeks < 4) return null
  const row = SIZES[Math.min(weeks, 40) - 4]
  return { en: row[1], hi: row[2], emoji: row[3] }
}

// ---------- Tips ----------
export const TRIMESTER_TIPS: Record<1 | 2 | 3, { en: string[]; hi: string[] }> = {
  1: {
    en: ['Take folic acid every day as prescribed.', 'Small, frequent meals help with nausea.', 'No alcohol, smoking, or medicines the doctor has not prescribed.', 'Rest when you feel tired; it is normal now.'],
    hi: ['डॉक्टर के बताए अनुसार रोज़ फ़ोलिक एसिड लें।', 'जी मिचलाए तो थोड़ा-थोड़ा, बार-बार खाएँ।', 'शराब, धूम्रपान और बिना डॉक्टर की सलाह की दवा न लें।', 'थकान हो तो आराम करें, यह अभी सामान्य है।'],
  },
  2: {
    en: ['Take iron and calcium tablets as prescribed, at different times of day.', 'Drink plenty of water and eat green vegetables, dal and fruit.', 'You will start feeling the baby move around 18 to 22 weeks.', 'A gentle walk every day is good for you.'],
    hi: ['आयरन और कैल्शियम की गोली डॉक्टर के बताए अनुसार, अलग-अलग समय पर लें।', 'ख़ूब पानी पिएँ, हरी सब्ज़ी, दाल और फल खाएँ।', '18 से 22 हफ़्ते के बीच बच्चे की हलचल महसूस होने लगेगी।', 'रोज़ थोड़ा टहलना अच्छा है।'],
  },
  3: {
    en: ['Count the baby’s kicks every day; call us if they become fewer.', 'Sleep on your left side.', 'Keep your hospital bag and reports ready.', 'Keep taking iron and calcium until the doctor says to stop.'],
    hi: ['रोज़ बच्चे की हलचल गिनें; कम लगे तो हमें फ़ोन करें।', 'बाईं करवट सोएँ।', 'अस्पताल का बैग और रिपोर्ट तैयार रखें।', 'डॉक्टर के कहने तक आयरन और कैल्शियम लेते रहें।'],
  },
}
export const DANGER_SIGNS = {
  en: ['Bleeding or leaking water', 'Severe headache, blurred vision, or swelling of the face and hands', 'Baby moving less than usual', 'Severe pain in the tummy, fever, or fits'],
  hi: ['ख़ून आना या पानी जाना', 'तेज़ सिरदर्द, धुंधला दिखना, या चेहरे-हाथों पर सूजन', 'बच्चे की हलचल कम होना', 'पेट में तेज़ दर्द, बुख़ार या दौरा'],
}

// ---------- Vital-sign trends and alerts ----------
export interface VitalPoint { date: string; sys?: number; dia?: number; weight?: number; hb?: number }
export function vitalsSeries(sessions: SessionRecord[], current?: { date: string; obs?: Obs }): VitalPoint[] {
  const pts = sessions.filter((x) => x.obs).map((x) => ({ date: x.date, sys: x.obs!.bpSys, dia: x.obs!.bpDia, weight: x.obs!.weight, hb: x.obs!.hb }))
  if (current?.obs) pts.push({ date: current.date, sys: current.obs.bpSys, dia: current.obs.bpDia, weight: current.obs.weight, hb: current.obs.hb })
  return pts.filter((p) => p.sys || p.weight || p.hb).sort((a, b) => a.date.localeCompare(b.date))
}
export interface Alert { tone: 'bad' | 'warn'; title: string; detail: string }
/** Red flags from the latest readings and the change since the last visit. */
export function vitalAlerts(series: VitalPoint[], pregnant: boolean): Alert[] {
  const out: Alert[] = []
  const lastWith = (k: keyof VitalPoint) => [...series].reverse().find((p) => p[k] !== undefined)
  const bp = lastWith('sys')
  if (bp?.sys && bp.dia) {
    if (bp.sys >= 160 || bp.dia >= 110) out.push({ tone: 'bad', title: `Severe high BP ${bp.sys}/${bp.dia}`, detail: pregnant ? 'Needs urgent review for severe pre-eclampsia.' : 'Needs urgent review.' })
    else if (bp.sys >= 140 || bp.dia >= 90) out.push({ tone: 'bad', title: `High BP ${bp.sys}/${bp.dia}`, detail: pregnant ? 'Check urine protein for pre-eclampsia and repeat BP.' : 'Repeat the reading and review.' })
    const bps = series.filter((p) => p.sys)
    if (bps.length >= 3 && bps.slice(-3).every((p, i, a) => i === 0 || (p.sys! > a[i - 1].sys!)) && bp.sys < 140) out.push({ tone: 'warn', title: 'BP rising for 3 visits', detail: `${bps.slice(-3).map((p) => `${p.sys}/${p.dia}`).join(' → ')}` })
  }
  const hb = lastWith('hb')
  if (hb?.hb !== undefined) {
    if (hb.hb < 7) out.push({ tone: 'bad', title: `Severe anaemia, Hb ${hb.hb}`, detail: 'Hb below 7 g/dL needs urgent treatment.' })
    else if (hb.hb < (pregnant ? 11 : 12)) out.push({ tone: 'warn', title: `Anaemia, Hb ${hb.hb}`, detail: `Below ${pregnant ? 11 : 12} g/dL. Review iron and diet.` })
  }
  const ws = series.filter((p) => p.weight)
  if (pregnant && ws.length >= 2) {
    const [a, b] = ws.slice(-2)
    const days = daysBetween(a.date, b.date)
    const perWeek = days > 0 ? ((b.weight! - a.weight!) / days) * 7 : 0
    if (days >= 5 && perWeek > 1) out.push({ tone: 'warn', title: `Sudden weight gain, ${(b.weight! - a.weight!).toFixed(1)} kg in ${days} days`, detail: 'Check for swelling and BP (pre-eclampsia).' })
    if (days >= 14 && b.weight! < a.weight!) out.push({ tone: 'warn', title: `Weight down ${(a.weight! - b.weight!).toFixed(1)} kg`, detail: 'Losing weight in pregnancy: review diet, vomiting and growth.' })
  }
  return out
}

// ---------- Menstrual cycle ----------
export interface CycleStats { lengths: number[]; avg: number; min: number; max: number; next: string; ovulation: string; fertileFrom: string; fertileTo: string; irregular: boolean; lateBy: number }
/** From logged period start dates. Needs at least one date; uses 28 days until two are logged. */
export function cycleStats(starts: string[], today: string): CycleStats | null {
  const s = [...new Set(starts.filter(isIso))].sort()
  if (!s.length) return null
  const lengths = s.slice(1).map((d, i) => daysBetween(s[i], d)).filter((n) => n >= 10 && n <= 90)
  const avg = lengths.length ? Math.round(lengths.reduce((a, b) => a + b, 0) / lengths.length) : 28
  const min = lengths.length ? Math.min(...lengths) : avg
  const max = lengths.length ? Math.max(...lengths) : avg
  const next = addDays(s[s.length - 1], avg)
  const ovulation = addDays(next, -14)
  return {
    lengths, avg, min, max, next, ovulation, fertileFrom: addDays(ovulation, -5), fertileTo: addDays(ovulation, 1),
    irregular: lengths.length >= 2 && (max - min > 7 || avg < 21 || avg > 35),
    lateBy: Math.max(0, daysBetween(next, today)),
  }
}
