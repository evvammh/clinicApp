// Dental: tooth chart (FDI numbering), conditions, procedures and treatment plans.

export type Dentition = 'adult' | 'child'
export type CondKey = 'caries' | 'filled' | 'rct' | 'crown' | 'missing' | 'extract' | 'implant'
export type Surface = 'M' | 'O' | 'D' | 'B' | 'L'
export interface ToothState { c?: CondKey; s?: Surface[] }
export type Chart = Record<string, ToothState>

/** One step of a treatment plan. price is for the whole procedure; it is billed sitting by sitting. */
export interface TxStep { id: string; proc: string; label: string; tooth?: string; price: number; sittings: number; done: number }

// FDI rows as the dentist looks at the patient: patient's right on the left of the chart.
export const ROWS: Record<Dentition, { upper: string[]; lower: string[] }> = {
  adult: { upper: ['18', '17', '16', '15', '14', '13', '12', '11', '21', '22', '23', '24', '25', '26', '27', '28'], lower: ['48', '47', '46', '45', '44', '43', '42', '41', '31', '32', '33', '34', '35', '36', '37', '38'] },
  child: { upper: ['55', '54', '53', '52', '51', '61', '62', '63', '64', '65'], lower: ['85', '84', '83', '82', '81', '71', '72', '73', '74', '75'] },
}

export type ToothKind = 'incisor' | 'canine' | 'premolar' | 'molar'
export function kindOf(fdi: string): ToothKind {
  const q = +fdi[0], n = +fdi[1]
  if (q >= 5) return n <= 2 ? 'incisor' : n === 3 ? 'canine' : 'molar'
  return n <= 2 ? 'incisor' : n === 3 ? 'canine' : n <= 5 ? 'premolar' : 'molar'
}
const ADULT_NAMES = ['', 'central incisor', 'lateral incisor', 'canine', 'first premolar', 'second premolar', 'first molar', 'second molar', 'wisdom tooth']
const CHILD_NAMES = ['', 'central incisor', 'lateral incisor', 'canine', 'first molar', 'second molar']
const QUAD = ['', 'upper right', 'upper left', 'lower left', 'lower right', 'upper right', 'upper left', 'lower left', 'lower right']
const QUAD_HI = ['', 'ऊपर दाएँ', 'ऊपर बाएँ', 'नीचे बाएँ', 'नीचे दाएँ', 'ऊपर दाएँ', 'ऊपर बाएँ', 'नीचे बाएँ', 'नीचे दाएँ']
export function toothName(fdi: string, lang: 'en' | 'hi' = 'en') {
  const q = +fdi[0], n = +fdi[1]
  if (lang === 'hi') return `${QUAD_HI[q]} का ${q >= 5 ? 'दूध का दाँत' : n >= 6 ? 'दाढ़' : 'दाँत'}`
  return `${QUAD[q]} ${q >= 5 ? 'milk ' : ''}${(q >= 5 ? CHILD_NAMES : ADULT_NAMES)[n]}`
}
export const isUpper = (fdi: string) => [1, 2, 5, 6].includes(+fdi[0])
/** The surface towards the midline (mesial) is on the right for the patient's right side. */
export const mesialRight = (fdi: string) => [1, 4, 5, 8].includes(+fdi[0])

export const CONDS: Record<CondKey, { label: string; color: string; surfaces?: boolean }> = {
  caries: { label: 'Decay', color: '#ef4444', surfaces: true },
  filled: { label: 'Filled', color: '#3b82f6', surfaces: true },
  rct: { label: 'Root canal done', color: '#8b5cf6' },
  crown: { label: 'Crown', color: '#f59e0b' },
  missing: { label: 'Missing', color: '#94a3b8' },
  extract: { label: 'To extract', color: '#dc2626' },
  implant: { label: 'Implant', color: '#14b8a6' },
}
export const COND_ORDER: CondKey[] = ['caries', 'filled', 'rct', 'crown', 'missing', 'extract', 'implant']
export const SURFACES: { k: Surface; label: string }[] = [{ k: 'O', label: 'Biting (O)' }, { k: 'M', label: 'Front side (M)' }, { k: 'D', label: 'Back side (D)' }, { k: 'B', label: 'Cheek side (B)' }, { k: 'L', label: 'Tongue side (L)' }]

export interface Proc { key: string; label: string; price: number; sittings: number; perTooth: boolean; explain: { en: string; hi: string } }
/** Patient-facing names in Hindi. */
export const PROC_HI: Record<string, string> = { filling: 'फ़िलिंग', rct: 'रूट कैनाल ट्रीटमेंट', crown: 'कैप (मेटल-सिरेमिक)', zirconia: 'कैप (ज़िर्कोनिया)', extraction: 'दाँत निकालना', wisdom: 'अक्ल दाढ़ निकालना', implant: 'इम्प्लांट', scaling: 'स्केलिंग और पॉलिशिंग', whitening: 'दाँत सफ़ेद करना', braces: 'ब्रेसेस', denture: 'डेन्चर' }
/** Starting prices; every clinic sets its own in Settings, and each step's price can be changed. */
export const PROCS: Proc[] = [
  { key: 'filling', label: 'Filling', price: 1200, sittings: 1, perTooth: true, explain: { en: 'The decay is cleaned out and the hole is filled with a tooth-coloured material.', hi: 'सड़न साफ़ करके दाँत के रंग का मटीरियल भरा जाता है।' } },
  { key: 'rct', label: 'Root canal treatment', price: 4500, sittings: 3, perTooth: true, explain: { en: 'The infection inside the tooth is cleaned and sealed, so you keep your own tooth and the pain goes.', hi: 'दाँत के अंदर का इन्फ़ेक्शन साफ़ करके बंद किया जाता है, जिससे दर्द जाता है और अपना दाँत बचता है।' } },
  { key: 'crown', label: 'Crown (metal-ceramic)', price: 6000, sittings: 2, perTooth: true, explain: { en: 'A cap that covers and protects a weak or root-canal-treated tooth.', hi: 'कमज़ोर या रूट कैनाल वाले दाँत को बचाने के लिए उस पर कैप लगाई जाती है।' } },
  { key: 'zirconia', label: 'Crown (zirconia)', price: 12000, sittings: 2, perTooth: true, explain: { en: 'A strong, natural-looking cap with no metal.', hi: 'मज़बूत, असली जैसी दिखने वाली कैप, बिना मेटल के।' } },
  { key: 'extraction', label: 'Extraction', price: 1000, sittings: 1, perTooth: true, explain: { en: 'The tooth is gently removed after numbing the area.', hi: 'जगह सुन्न करके दाँत आराम से निकाला जाता है।' } },
  { key: 'wisdom', label: 'Wisdom tooth removal', price: 3500, sittings: 1, perTooth: true, explain: { en: 'A wisdom tooth that is stuck or causing pain is removed, sometimes with a small cut.', hi: 'फँसी हुई या दर्द देने वाली अक्ल दाढ़ निकाली जाती है।' } },
  { key: 'implant', label: 'Implant', price: 30000, sittings: 3, perTooth: true, explain: { en: 'A titanium root is placed where a tooth is missing, and a new tooth is fixed on it.', hi: 'गायब दाँत की जगह टाइटेनियम की जड़ लगाकर उस पर नया दाँत लगाया जाता है।' } },
  { key: 'scaling', label: 'Scaling & polishing', price: 1500, sittings: 1, perTooth: false, explain: { en: 'Deep cleaning to remove tartar and stains, for healthy gums.', hi: 'मसूड़ों की सेहत के लिए टार्टर और दाग़ की गहरी सफ़ाई।' } },
  { key: 'whitening', label: 'Teeth whitening', price: 8000, sittings: 1, perTooth: false, explain: { en: 'Your teeth are made several shades whiter in the clinic.', hi: 'क्लिनिक में दाँतों को कई शेड सफ़ेद किया जाता है।' } },
  { key: 'braces', label: 'Braces', price: 40000, sittings: 18, perTooth: false, explain: { en: 'Brackets and wires slowly move your teeth into line, with a check-up every month.', hi: 'ब्रेसेस से दाँत धीरे-धीरे सीधे होते हैं, हर महीने चेक-अप होता है।' } },
  { key: 'denture', label: 'Denture', price: 15000, sittings: 3, perTooth: false, explain: { en: 'A removable set of teeth made to fit your mouth.', hi: 'आपके मुँह के नाप से बना निकालने वाला दाँतों का सेट।' } },
]
export const procOf = (key: string) => PROCS.find((p) => p.key === key)
export const priceFor = (key: string, prices?: Record<string, number>) => prices?.[key] ?? procOf(key)?.price ?? 0

/** What one sitting costs: the price split evenly, with any rounding on the last sitting. */
export function sittingAmount(step: TxStep, sitting: number) {
  const each = Math.round(step.price / step.sittings)
  return sitting >= step.sittings ? step.price - each * (step.sittings - 1) : each
}
export const stepValueDone = (s: TxStep) => Array.from({ length: s.done }, (_, i) => sittingAmount(s, i + 1)).reduce((a, b) => a + b, 0)
export function planTotals(steps: TxStep[]) {
  const total = steps.reduce((a, s) => a + s.price, 0)
  const done = steps.reduce((a, s) => a + stepValueDone(s), 0)
  const sittings = steps.reduce((a, s) => a + s.sittings, 0)
  const sittingsDone = steps.reduce((a, s) => a + Math.min(s.done, s.sittings), 0)
  return { total, done, left: total - done, sittings, sittingsDone }
}
export const stepTitle = (s: TxStep) => (s.tooth ? `${s.label} · ${s.tooth}` : s.label)
export const defaultDentition = (age: number): Dentition => (age < 12 ? 'child' : 'adult')

/** Bill lines for the sittings done in this visit. */
export function sittingsToday(steps: TxStep[] | undefined, doneIds: string[] | undefined) {
  return (steps ?? []).filter((s) => doneIds?.includes(s.id) && s.done < s.sittings).map((s) => {
    const sitting = s.done + 1
    return { stepId: s.id, label: `${stepTitle(s)}${s.sittings > 1 ? ` (sitting ${sitting} of ${s.sittings})` : ''}`, amount: sittingAmount(s, sitting), sitting, of: s.sittings }
  })
}
