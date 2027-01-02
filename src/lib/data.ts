import type { Vitals } from './chronic'
import type { Chart, Dentition, TxStep } from './dental'
// Sample data for the front-end prototype. No backend yet: everything lives here and in the store.

export type ClinicTypeKey = 'physio' | 'general' | 'gynae' | 'dental' | 'paeds' | 'derm' | 'eye'

export interface ClinicType {
  key: ClinicTypeKey
  label: string
  short: string
  accent: string // "r g b"
  accentInk: string
  accent2: string
  inkDark: string
  blurb: string
  ready: boolean
  clinicName: string
  doctor: string
  initials: string
  quals: string
  visitWord: string // "session" or "visit"
  setup: string[]
  fee: number
  complaints: string[]
  dx: string[]
  meds: { name: string; pattern: string; days: number }[]
  advice: { en: string; hi: string }[]
  aiSuggest: string
  reasons: string[]
}

export const CLINIC_TYPES: Record<ClinicTypeKey, ClinicType> = {
  physio: {
    key: 'physio', label: 'Physiotherapy', short: 'Physio', accent: '13 148 116', accentInk: '4 108 84', accent2: '132 204 22', inkDark: '94 234 196',
    blurb: 'Body map, pain score, range of motion, exercise programmes and session packages.', ready: true,
    clinicName: 'Stride Physio Care', doctor: 'Dr. Neha Kapoor', initials: 'NK', quals: 'BPT, MPT (Orthopaedics)', visitWord: 'session',
    setup: ['Body map and 0–10 pain score in every session', 'Exercise library with sets, reps and how often', 'Session packages that count down by themselves', 'Home exercise sheet on WhatsApp, in Hindi or English'],
    fee: 600, complaints: [], dx: [], meds: [], advice: [], aiSuggest: '',
    reasons: ['Knee rehab', 'Low back pain', 'Neck pain', 'Ankle sprain', 'Frozen shoulder'],
  },
  general: {
    key: 'general', label: 'General practice', short: 'GP', accent: '37 99 235', accentInk: '29 78 216', accent2: '56 189 248', inkDark: '147 197 253',
    blurb: 'Consultations, vitals, prescriptions and follow-ups.', ready: false,
    clinicName: 'Mehta Family Clinic', doctor: 'Dr. Anil Mehta', initials: 'AM', quals: 'MBBS, MD (Medicine)', visitWord: 'visit',
    setup: ['Vitals, complaints and diagnosis on one screen', 'Your favourite medicines with dose shortcuts', 'Prescriptions in Hindi or English', 'Follow-up reminders on WhatsApp'],
    fee: 500, complaints: ['Fever', 'Body ache', 'Sore throat', 'Cough', 'Headache', 'Fatigue'], dx: ['Viral fever', 'Upper respiratory infection', 'Hypertension', 'Type 2 diabetes'],
    meds: [{ name: 'Paracetamol 650 mg', pattern: '1-1-1', days: 3 }, { name: 'Cetirizine 10 mg', pattern: '0-0-1', days: 5 }, { name: 'Pantoprazole 40 mg', pattern: '1-0-0', days: 5 }, { name: 'Amlodipine 5 mg', pattern: '1-0-0', days: 30 }],
    advice: [{ en: 'Plenty of fluids', hi: 'खूब पानी पिएँ' }, { en: 'Rest for 2 days', hi: '2 दिन आराम करें' }, { en: 'Come back if fever is above 102°F', hi: '102°F से ऊपर बुखार हो तो तुरंत आएँ' }],
    aiSuggest: 'From your past viral fever visits: add Cetirizine 10 mg at night for 5 days.',
    reasons: ['Fever, 3 days', 'BP follow-up', 'Cough, 5 days', 'Diabetes review', 'Headache'],
  },
  gynae: {
    key: 'gynae', label: 'Gynaecology & obstetrics', short: 'Gynae', accent: '147 51 234', accentInk: '107 33 168', accent2: '244 114 182', inkDark: '216 180 254',
    blurb: 'Pregnancy dating from the LMP, G P L A, BP and weight on every visit.', ready: false,
    clinicName: 'Aarna Women\u2019s Clinic', doctor: 'Dr. Meera Iyer', initials: 'MI', quals: 'MBBS, MS (Obs & Gynae)', visitWord: 'visit',
    setup: ['EDD and pregnancy weeks worked out from the LMP', 'G P L A, BP and weight on every visit', 'Antenatal tests by trimester', 'Prescriptions in Hindi or English on WhatsApp'],
    fee: 700, complaints: ['Routine antenatal check-up', 'Missed period', 'Irregular periods', 'Heavy bleeding', 'Painful periods', 'White discharge', 'Pelvic pain', 'Nausea and vomiting'],
    dx: ['Normal pregnancy', 'PCOS', 'Dysmenorrhoea', 'Menorrhagia', 'Vaginal infection', 'Anaemia in pregnancy', 'UTI'],
    meds: [{ name: 'Folic acid 5 mg', pattern: '1-0-0', days: 30 }, { name: 'Iron + folic acid', pattern: '0-1-0', days: 30 }, { name: 'Calcium 500 mg + vitamin D3', pattern: '0-0-1', days: 30 }, { name: 'Mefenamic acid 500 mg', pattern: 'SOS', days: 3 }],
    advice: [{ en: 'Take iron tablets after food', hi: 'आयरन की गोली खाने के बाद लें' }, { en: 'Drink 3 litres of water a day', hi: 'दिन में 3 लीटर पानी पिएँ' }, { en: 'Count baby movements every day', hi: 'रोज़ बच्चे की हलचल गिनें' }, { en: 'Come at once if there is bleeding or severe pain', hi: 'खून आए या तेज़ दर्द हो तो तुरंत आएँ' }],
    aiSuggest: 'From your past antenatal visits: Calcium 500 mg + vitamin D3 at night from the second trimester.',
    reasons: ['Antenatal visit, 24 weeks', 'Irregular periods', 'PCOS follow-up', 'Antenatal visit, 12 weeks', 'White discharge'],
  },
  dental: {
    key: 'dental', label: 'Dental', short: 'Dental', accent: '2 132 199', accentInk: '3 105 161', accent2: '45 212 191', inkDark: '125 211 252',
    blurb: 'Tooth chart, procedures and staged treatment plans.', ready: false,
    clinicName: 'Smile Dental Studio', doctor: 'Dr. Rahul Desai', initials: 'RD', quals: 'BDS, MDS', visitWord: 'visit',
    setup: ['Tooth chart with procedures per tooth', 'Treatment plans with stage-wise billing', 'Aftercare instructions in Hindi or English', 'Recall reminders every 6 months'],
    fee: 800, complaints: ['Toothache', 'Sensitivity', 'Bleeding gums', 'Swelling', 'Broken tooth'], dx: ['Dental caries', 'Pulpitis', 'Gingivitis', 'Periapical abscess'],
    meds: [{ name: 'Amoxicillin 500 mg', pattern: '1-1-1', days: 5 }, { name: 'Ibuprofen 400 mg', pattern: 'SOS', days: 3 }, { name: 'Chlorhexidine mouthwash', pattern: '1-0-1', days: 7 }],
    advice: [{ en: 'Soft food for 24 hours', hi: '24 घंटे नरम खाना खाएँ' }, { en: 'No hot drinks today', hi: 'आज गरम पेय न लें' }, { en: 'Brush twice a day', hi: 'दिन में दो बार ब्रश करें' }],
    aiSuggest: 'From your past pulpitis visits: Ibuprofen 400 mg when needed for 3 days.',
    reasons: ['Toothache', 'Scaling', 'Root canal, sitting 2', 'Braces review', 'Check-up'],
  },
  paeds: {
    key: 'paeds', label: 'Paediatrics', short: 'Paeds', accent: '234 88 12', accentInk: '194 65 12', accent2: '250 204 21', inkDark: '253 186 116',
    blurb: 'Growth charts, vaccinations and doses worked out from weight.', ready: false,
    clinicName: 'Little Steps Child Clinic', doctor: 'Dr. Sana Khan', initials: 'SK', quals: 'MBBS, MD (Paediatrics)', visitWord: 'visit',
    setup: ['Growth chart from every visit', 'Vaccination schedule with reminders to parents', 'Syrup doses worked out from weight', 'Advice for parents in Hindi or English'],
    fee: 400, complaints: ['Fever', 'Cough', 'Runny nose', 'Loose motions', 'Poor appetite'], dx: ['Viral fever', 'Common cold', 'Acute gastroenteritis'],
    meds: [{ name: 'Paracetamol syrup 250 mg/5 ml', pattern: '1-1-1', days: 3 }, { name: 'ORS sachet', pattern: 'SOS', days: 3 }, { name: 'Zinc syrup 20 mg', pattern: '1-0-0', days: 14 }],
    advice: [{ en: 'Give plenty of fluids', hi: 'खूब पानी और तरल दें' }, { en: 'Sponge with lukewarm water if fever', hi: 'बुखार हो तो गुनगुने पानी से पोंछें' }, { en: 'Come back if the child is drowsy', hi: 'बच्चा सुस्त लगे तो तुरंत आएँ' }],
    aiSuggest: 'For 24 kg: Paracetamol syrup 7.5 ml three times a day for 3 days.',
    reasons: ['Fever, 2 days', 'Vaccination, 18 months', 'Cough and cold', 'Growth check', 'Loose motions'],
  },
  derm: {
    key: 'derm', label: 'Dermatology', short: 'Derm', accent: '219 39 119', accentInk: '157 23 77', accent2: '251 146 60', inkDark: '249 168 212',
    blurb: 'Lesion photos, procedures and skincare routines.', ready: false,
    clinicName: 'Clear Skin Clinic', doctor: 'Dr. Isha Rao', initials: 'IR', quals: 'MBBS, MD (Dermatology)', visitWord: 'visit',
    setup: ['Before and after photos on every visit', 'Procedure records and packages', 'Morning and night skincare routines', 'Follow-up reminders on WhatsApp'],
    fee: 700, complaints: ['Acne', 'Itching', 'Rash', 'Hair fall', 'Dark spots'], dx: ['Acne vulgaris', 'Tinea corporis', 'Melasma', 'Atopic dermatitis'],
    meds: [{ name: 'Adapalene 0.1% gel', pattern: '0-0-1', days: 30 }, { name: 'Ketoconazole 2% cream', pattern: '1-0-1', days: 14 }, { name: 'Cetirizine 10 mg', pattern: '0-0-1', days: 10 }],
    advice: [{ en: 'Sunscreen every morning', hi: 'रोज़ सुबह सनस्क्रीन लगाएँ' }, { en: 'Keep the area dry', hi: 'जगह को सूखा रखें' }, { en: 'Do not pick or squeeze', hi: 'दानों को न छेड़ें' }],
    aiSuggest: 'From your past acne visits: Adapalene 0.1% gel at night for 30 days.',
    reasons: ['Acne review', 'Fungal infection', 'Hair fall', 'Chemical peel, session 2', 'Eczema'],
  },
  eye: {
    key: 'eye', label: 'Eye care', short: 'Eye', accent: '124 58 237', accentInk: '91 33 182', accent2: '56 189 248', inkDark: '196 181 253',
    blurb: 'Vision, refraction and spectacle prescriptions.', ready: false,
    clinicName: 'ClearView Eye Clinic', doctor: 'Dr. Vikram Joshi', initials: 'VJ', quals: 'MBBS, MS (Ophthalmology)', visitWord: 'visit',
    setup: ['Vision and refraction for each eye', 'Spectacle prescription ready to print', 'Eye drop schedules in Hindi or English', 'Yearly check-up reminders'],
    fee: 500, complaints: ['Redness', 'Watering', 'Itching', 'Blurred vision', 'Eye pain'], dx: ['Conjunctivitis', 'Allergic conjunctivitis', 'Refractive error', 'Dry eye'],
    meds: [{ name: 'Moxifloxacin 0.5% eye drops', pattern: '1-1-1', days: 7 }, { name: 'Lubricating eye drops', pattern: '1-1-1', days: 30 }, { name: 'Olopatadine eye drops', pattern: '1-0-1', days: 14 }],
    advice: [{ en: 'Wash hands before touching eyes', hi: 'आँख छूने से पहले हाथ धोएँ' }, { en: 'Screen break every 20 minutes', hi: 'हर 20 मिनट में स्क्रीन से आराम दें' }, { en: 'No contact lenses for a week', hi: 'एक हफ़्ते लेंस न पहनें' }],
    aiSuggest: 'From your past conjunctivitis visits: Moxifloxacin drops three times a day for 7 days.',
    reasons: ['Red eye', 'Glasses check', 'Cataract review', 'Itchy eyes', 'Diabetic eye check'],
  },
}

export const TYPE_ORDER: ClinicTypeKey[] = ['physio', 'general', 'gynae', 'dental', 'paeds', 'derm', 'eye']

// ---------- Physiotherapy ----------

export type Region = 'Neck' | 'Shoulder' | 'Lower back' | 'Hip' | 'Knee' | 'Ankle'

export interface RegionInfo { label: Region; rom: string; normal: number; hi: string }
export const REGIONS: Record<Region, RegionInfo> = {
  Neck: { label: 'Neck', rom: 'Cervical rotation', normal: 80, hi: 'गर्दन' },
  Shoulder: { label: 'Shoulder', rom: 'Shoulder abduction', normal: 180, hi: 'कंधा' },
  'Lower back': { label: 'Lower back', rom: 'Lumbar flexion', normal: 60, hi: 'कमर' },
  Hip: { label: 'Hip', rom: 'Hip flexion', normal: 120, hi: 'कूल्हा' },
  Knee: { label: 'Knee', rom: 'Knee flexion', normal: 135, hi: 'घुटना' },
  Ankle: { label: 'Ankle', rom: 'Ankle dorsiflexion', normal: 20, hi: 'टखना' },
}

export interface Exercise { id: string; name: string; hi: string; region: Region; cue: string; cueHi: string; sets: number; reps: number; hold?: number; level: 1 | 2 | 3 }
export const EXERCISES: Exercise[] = [
  { id: 'quad-sets', name: 'Quad sets', hi: 'क्वाड सेट', region: 'Knee', cue: 'Press the back of the knee into a towel, hold, relax.', cueHi: 'घुटने के नीचे तौलिया रखकर दबाएँ, रोकें, ढीला छोड़ें।', sets: 2, reps: 10, hold: 5, level: 1 },
  { id: 'slr', name: 'Straight leg raise', hi: 'सीधा पैर उठाना', region: 'Knee', cue: 'Tighten the thigh, lift the straight leg to the height of the other knee.', cueHi: 'जाँघ कसें, सीधा पैर दूसरे घुटने की ऊँचाई तक उठाएँ।', sets: 2, reps: 10, level: 1 },
  { id: 'heel-slides', name: 'Heel slides', hi: 'एड़ी खिसकाना', region: 'Knee', cue: 'Slide the heel towards you, bending the knee as far as it is comfortable.', cueHi: 'एड़ी को अपनी ओर खिसकाएँ, घुटना जितना आराम से मुड़े।', sets: 2, reps: 15, level: 1 },
  { id: 'mini-squats', name: 'Mini squats', hi: 'छोटे स्क्वाट', region: 'Knee', cue: 'Hold a counter, bend both knees a little, keep the knees over the toes.', cueHi: 'काउंटर पकड़कर दोनों घुटने थोड़ा मोड़ें, घुटने पंजों के ऊपर रहें।', sets: 2, reps: 10, level: 2 },
  { id: 'step-ups', name: 'Step-ups', hi: 'स्टेप-अप', region: 'Knee', cue: 'Step up onto a low step with the operated leg, then step down slowly.', cueHi: 'ऑपरेशन वाले पैर से नीची सीढ़ी पर चढ़ें, धीरे उतरें।', sets: 2, reps: 10, level: 2 },
  { id: 'wall-sit', name: 'Wall sit', hi: 'दीवार के सहारे बैठना', region: 'Knee', cue: 'Back against the wall, slide down to a comfortable bend and hold.', cueHi: 'पीठ दीवार से लगाकर आराम तक नीचे जाएँ और रोकें।', sets: 3, reps: 5, hold: 20, level: 3 },
  { id: 'pelvic-tilt', name: 'Pelvic tilts', hi: 'पेल्विक टिल्ट', region: 'Lower back', cue: 'Lie with knees bent, flatten the lower back into the floor, hold.', cueHi: 'घुटने मोड़कर लेटें, कमर ज़मीन से सटाएँ, रोकें।', sets: 2, reps: 10, hold: 5, level: 1 },
  { id: 'bridging', name: 'Bridging', hi: 'ब्रिजिंग', region: 'Lower back', cue: 'Lift the hips until the body is straight from shoulders to knees.', cueHi: 'कूल्हे उठाएँ ताकि कंधे से घुटने तक शरीर सीधा हो।', sets: 2, reps: 10, hold: 3, level: 1 },
  { id: 'cat-camel', name: 'Cat-camel', hi: 'कैट-कैमल', region: 'Lower back', cue: 'On hands and knees, round the back up, then let it sag gently.', cueHi: 'हाथ-घुटनों पर, पीठ ऊपर गोल करें, फिर धीरे नीचे करें।', sets: 2, reps: 10, level: 1 },
  { id: 'bird-dog', name: 'Bird dog', hi: 'बर्ड डॉग', region: 'Lower back', cue: 'Reach one arm and the opposite leg out, keep the back still.', cueHi: 'एक हाथ और उल्टा पैर सीधा करें, पीठ स्थिर रखें।', sets: 2, reps: 8, hold: 5, level: 2 },
  { id: 'chin-tucks', name: 'Chin tucks', hi: 'ठुड्डी अंदर करना', region: 'Neck', cue: 'Pull the chin straight back, making a double chin, hold.', cueHi: 'ठुड्डी सीधे पीछे खींचें, रोकें।', sets: 2, reps: 10, hold: 5, level: 1 },
  { id: 'neck-iso', name: 'Neck isometrics', hi: 'गर्दन आइसोमेट्रिक', region: 'Neck', cue: 'Press the head into your hand without moving it, each direction.', cueHi: 'सिर को हाथ से दबाएँ पर हिलाएँ नहीं, हर दिशा में।', sets: 1, reps: 5, hold: 5, level: 1 },
  { id: 'trap-stretch', name: 'Upper trap stretch', hi: 'ट्रैप स्ट्रेच', region: 'Neck', cue: 'Tilt the ear towards the shoulder until a gentle stretch, hold.', cueHi: 'कान को कंधे की ओर झुकाएँ, हल्का खिंचाव, रोकें।', sets: 1, reps: 3, hold: 20, level: 1 },
  { id: 'pendulum', name: 'Pendulum', hi: 'पेंडुलम', region: 'Shoulder', cue: 'Lean on a table, let the arm hang and swing in small circles.', cueHi: 'मेज़ पर झुककर हाथ लटकाएँ, छोटे गोले बनाएँ।', sets: 2, reps: 10, level: 1 },
  { id: 'finger-climb', name: 'Wall finger climb', hi: 'दीवार पर उँगली चढ़ाना', region: 'Shoulder', cue: 'Walk the fingers up the wall as high as is comfortable.', cueHi: 'उँगलियों से दीवार पर जितना आराम से हो ऊपर चढ़ें।', sets: 2, reps: 10, level: 1 },
  { id: 'band-er', name: 'Band external rotation', hi: 'बैंड रोटेशन', region: 'Shoulder', cue: 'Elbow at your side, rotate the forearm outwards against the band.', cueHi: 'कोहनी बगल में, बैंड के विरुद्ध हाथ बाहर घुमाएँ।', sets: 2, reps: 12, level: 2 },
  { id: 'clamshells', name: 'Clamshells', hi: 'क्लैमशेल', region: 'Hip', cue: 'Lie on your side, knees bent, open the top knee like a shell.', cueHi: 'करवट लेटें, घुटने मोड़ें, ऊपर का घुटना खोलें।', sets: 2, reps: 12, level: 1 },
  { id: 'side-abd', name: 'Side-lying hip abduction', hi: 'करवट में पैर उठाना', region: 'Hip', cue: 'Lie on your side, lift the top leg straight up and lower slowly.', cueHi: 'करवट लेटकर ऊपर का पैर सीधा उठाएँ, धीरे नीचे लाएँ।', sets: 2, reps: 10, level: 1 },
  { id: 'ankle-pumps', name: 'Ankle pumps', hi: 'टखना पंप', region: 'Ankle', cue: 'Point the foot down, then pull it up towards you.', cueHi: 'पंजा नीचे करें, फिर अपनी ओर खींचें।', sets: 2, reps: 20, level: 1 },
  { id: 'calf-raises', name: 'Calf raises', hi: 'एड़ी उठाना', region: 'Ankle', cue: 'Hold a support, rise onto your toes, lower slowly.', cueHi: 'सहारा पकड़कर पंजों पर उठें, धीरे नीचे आएँ।', sets: 2, reps: 15, level: 2 },
  { id: 'balance', name: 'Single-leg balance', hi: 'एक पैर पर संतुलन', region: 'Ankle', cue: 'Stand on one leg near a support, hold steady.', cueHi: 'सहारे के पास एक पैर पर खड़े रहें।', sets: 3, reps: 1, hold: 30, level: 2 },
]

export const MODALITIES = ['IFT', 'TENS', 'Ultrasound', 'Hot pack', 'Cryotherapy', 'Manual therapy', 'Kinesio taping', 'Dry needling', 'Traction']
export const EXTRA_CHARGES: Record<string, number> = { 'Kinesio taping': 200, 'Dry needling': 400 }

/** A library exercise by id, or one the doctor typed (id starts with "cx_", with its own name and instructions). */
export interface PrescribedExercise { id: string; sets: number; reps: number; hold?: number; freq: Freq; name?: string; cue?: string }
export interface CustomExercise { name: string; cue?: string; sets: number; reps: number; hold?: number }
export const customExId = (name: string) => 'cx_' + (name.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 36) || 'exercise')
/** Name and instructions for any prescribed exercise, library or typed. */
export function exInfo(x: { id: string; name?: string; cue?: string }): Exercise & { custom?: boolean } {
  const e = EXERCISES.find((k) => k.id === x.id)
  if (e) return e
  const name = x.name || 'Exercise'
  return { id: x.id, name, hi: name, region: 'Knee', cue: x.cue ?? '', cueHi: x.cue ?? '', sets: 2, reps: 10, level: 1, custom: true }
}
export type Freq = 'Twice daily' | 'Once daily' | 'Alternate days'
export const FREQS: Freq[] = ['Twice daily', 'Once daily', 'Alternate days']
export const FREQ_HI: Record<Freq, string> = { 'Twice daily': 'दिन में दो बार', 'Once daily': 'दिन में एक बार', 'Alternate days': 'एक दिन छोड़कर' }

export interface SessionRecord {
  id: string
  date: string // yyyy-mm-dd
  no: number
  pain: number
  rom: number
  modalities: string[]
  exercises: PrescribedExercise[]
  note: string
  by: string
  /** Visits in non-physio clinics (general visit screen) */
  complaints?: string[]
  dx?: string
  meds?: Med[]
  investigations?: string[]
  advice?: string[]
  /** Gynaecology & obstetrics */
  obs?: Obs
  /** Family doctor: readings taken at this visit */
  vit?: Vitals
  /** Dental: treatment sittings done in this visit */
  txDone?: { label: string; amount: number }[]
  /** Photos of the prescription written by hand (file ids) */
  rx?: string[]
}

/** Gynae and antenatal details for one visit. Dates are YYYY-MM-DD. */
export interface Obs { pregnant: boolean; lmp?: string; g?: number; p?: number; l?: number; a?: number; bpSys?: number; bpDia?: number; weight?: number; hb?: number; cycle?: 'Regular' | 'Irregular' }

const dayMs = 864e5
const toUtc = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))
/** Pregnancy dating from the LMP (Naegele's rule: EDD is LMP + 280 days). Null if the LMP is not plausible. */
export function pregnancyFrom(lmp: string | undefined, on: string) {
  if (!lmp || !/^\d{4}-\d{2}-\d{2}$/.test(lmp)) return null
  const ga = Math.round((toUtc(on) - toUtc(lmp)) / dayMs)
  if (ga < 0 || ga > 308) return null
  const edd = new Date(toUtc(lmp) + 280 * dayMs).toISOString().slice(0, 10)
  const weeks = Math.floor(ga / 7)
  return { edd, weeks, days: ga % 7, trimester: weeks < 14 ? 1 : weeks < 28 ? 2 : 3 }
}
const short = (iso: string) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
/** One line for prescriptions and history, e.g. "LMP 2 Jun 2026 · EDD 9 Mar 2027 · 27w 3d · G2 P1 L1 A0 · BP 120/80 · Wt 62 kg". */
export function obsLine(o: Obs | undefined, on: string) {
  if (!o) return ''
  const parts: string[] = []
  const preg = o.pregnant ? pregnancyFrom(o.lmp, on) : null
  if (o.lmp) parts.push(`LMP ${short(o.lmp)}`)
  if (preg) parts.push(`EDD ${short(preg.edd)}`, `${preg.weeks}w ${preg.days}d`)
  else if (o.cycle) parts.push(`${o.cycle} cycles`)
  if ([o.g, o.p, o.l, o.a].some((v) => v !== undefined)) parts.push(`G${o.g ?? 0} P${o.p ?? 0} L${o.l ?? 0} A${o.a ?? 0}`)
  if (o.bpSys && o.bpDia) parts.push(`BP ${o.bpSys}/${o.bpDia}`)
  if (o.weight) parts.push(`Wt ${o.weight} kg`)
  if (o.hb) parts.push(`Hb ${o.hb} g/dL`)
  return parts.join(' · ')
}

/** A medicine line on a prescription. `note` is how to take it, e.g. "After food". */
export interface Med { name: string; pattern: string; days: number; note?: string }
export const MED_PATTERNS = ['1-0-1', '1-1-1', '1-0-0', '0-0-1', '0-1-0', '1-1-1-1', 'SOS', 'Once a week']
export const MED_NOTES = ['After food', 'Before food', 'Empty stomach', 'At bedtime', 'Apply locally', 'In both eyes']

/** Common investigations for each clinic type; doctors can add their own, which are remembered. */
export const TESTS: Record<ClinicTypeKey, string[]> = {
  physio: ['X-ray', 'MRI', 'CT scan', 'Ultrasound', 'Nerve conduction study', 'EMG', 'CBC', 'ESR', 'CRP', 'Vitamin D', 'Vitamin B12', 'Uric acid', 'RA factor', 'HLA-B27', 'Bone density (DEXA)'],
  general: ['CBC', 'Blood sugar (fasting)', 'Blood sugar (PP)', 'HbA1c', 'Lipid profile', 'Thyroid profile (TSH)', 'LFT', 'KFT', 'Urine routine', 'Chest X-ray', 'ECG'],
  gynae: ['CBC', 'Blood group & Rh', 'TSH', 'Urine routine', 'Blood sugar (fasting)', 'OGTT (75 g)', 'HIV, HBsAg, VDRL', 'NT scan', 'Anomaly scan', 'Growth scan', 'Pelvic ultrasound', 'Pap smear'],
  dental: ['IOPA X-ray', 'OPG', 'CBCT', 'Blood sugar (random)', 'CBC', 'BT / CT'],
  paeds: ['CBC', 'CRP', 'Urine routine', 'Stool routine', 'Dengue NS1', 'Widal', 'Chest X-ray'],
  derm: ['KOH mount', 'CBC', 'Thyroid profile (TSH)', 'Blood sugar (fasting)', 'Vitamin D', 'Patch test', 'Skin biopsy'],
  eye: ['Refraction', 'IOP', 'Fundus examination', 'OCT', 'Visual field', 'Blood sugar (fasting)'],
}

export interface Pkg { id: string; name: string; sessions: number; price: number; validityDays: number }
export const PACKAGES: Pkg[] = [
  { id: 'pk10', name: '10-session rehab', sessions: 10, price: 5000, validityDays: 45 },
  { id: 'pk6', name: '6-session pain relief', sessions: 6, price: 3200, validityDays: 30 },
  { id: 'pk20', name: '20-session post-surgery', sessions: 20, price: 9000, validityDays: 75 },
]

export interface PatientPackage { pkgId: string; used: number; total: number; boughtOn: string; paid: number }

export interface Patient {
  id: string
  name: string
  age: number
  sex: 'M' | 'F'
  phone: string
  abha?: string
  region: Region
  condition: string
  referredBy?: string
  precaution?: string
  goal: string
  pkg?: PatientPackage
  sessions: SessionRecord[]
  current: PrescribedExercise[]
  tags: string[]
  balance: number
  consentAt?: string // when the patient agreed to their records being kept (DPDP)
  /** Dental: current tooth chart, treatment plan, and adult or child teeth */
  teeth?: Chart
  tx?: TxStep[]
  dentition?: Dentition
  /** Gynae: antenatal items done (id → date) and logged period start dates */
  anc?: Record<string, string>
  /** Family doctor: long-term conditions (Diabetes, High BP …) */
  conditions?: string[]
  /** Paediatrics: date of birth, and vaccines given (id → date) */
  dob?: string
  vax?: Record<string, string>
  periods?: string[]
}

// ---------- Dates ----------

export const today = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d })()
export function addDays(d: Date, n: number) { const x = new Date(d); x.setDate(x.getDate() + n); return x }
export function iso(d: Date) { const m = String(d.getMonth() + 1).padStart(2, '0'); const day = String(d.getDate()).padStart(2, '0'); return `${d.getFullYear()}-${m}-${day}` }
export function parseIso(s: string) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
export const TODAY = iso(today)
export function fmtDate(s: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) { return parseIso(s).toLocaleDateString('en-IN', opts) }
export function rupees(n: number) { return '₹' + n.toLocaleString('en-IN') }

function hist(region: Region, base: { pain: number[]; rom: number[] }, startDaysAgo: number, gap: number, ex: PrescribedExercise[], mods: string[], notes: string[]): SessionRecord[] {
  return base.pain.map((pain, i) => ({
    id: `s${startDaysAgo}-${i}`, date: iso(addDays(today, -startDaysAgo + i * gap)), no: i + 1, pain, rom: base.rom[i],
    modalities: mods, exercises: ex.slice(0, Math.min(ex.length, 2 + Math.floor(i / 2))), note: notes[i] ?? notes[notes.length - 1], by: 'Dr. Neha Kapoor',
  })).map((s) => ({ ...s, note: s.note.replace('{r}', region.toLowerCase()) }))
}

const kneeEx: PrescribedExercise[] = [
  { id: 'quad-sets', sets: 2, reps: 10, hold: 5, freq: 'Twice daily' },
  { id: 'slr', sets: 2, reps: 10, freq: 'Twice daily' },
  { id: 'heel-slides', sets: 2, reps: 15, freq: 'Once daily' },
]
const backEx: PrescribedExercise[] = [
  { id: 'pelvic-tilt', sets: 2, reps: 10, hold: 5, freq: 'Twice daily' },
  { id: 'cat-camel', sets: 2, reps: 10, freq: 'Once daily' },
  { id: 'bridging', sets: 2, reps: 10, hold: 3, freq: 'Once daily' },
]
const shoulderEx: PrescribedExercise[] = [
  { id: 'pendulum', sets: 2, reps: 10, freq: 'Twice daily' },
  { id: 'finger-climb', sets: 2, reps: 10, freq: 'Twice daily' },
]
const ankleEx: PrescribedExercise[] = [
  { id: 'ankle-pumps', sets: 2, reps: 20, freq: 'Twice daily' },
  { id: 'calf-raises', sets: 2, reps: 15, freq: 'Once daily' },
]

export const PATIENTS: Patient[] = [
  {
    id: 'meena', name: 'Meena Iyer', age: 61, sex: 'F', phone: '+91 98450 21734', abha: '91-4421-7730-1185', region: 'Knee',
    condition: 'Right total knee replacement (3 Oct)', referredBy: 'Dr. S. Rao, Ortho', precaution: 'Knee replacement: no deep squats, no kneeling',
    goal: 'Climb stairs without support; knee flexion 120°', pkg: { pkgId: 'pk10', used: 3, total: 10, boughtOn: iso(addDays(today, -9)), paid: 5000 },
    sessions: hist('Knee', { pain: [7, 6, 6], rom: [70, 80, 80] }, 9, 3, kneeEx, ['IFT', 'Hot pack'], ['Swelling present. Started gentle range work.', 'Less swelling. Walking with stick.', 'Stairs still hard. Flexion stuck at 80°.']),
    current: kneeEx, tags: ['Post-op', 'Package'], balance: 0,
  },
  {
    id: 'rohit', name: 'Rohit Verma', age: 35, sex: 'M', phone: '+91 99001 54210', region: 'Lower back',
    condition: 'Mechanical low back pain, 3 weeks', precaution: undefined, goal: 'Sit through a work day without pain',
    pkg: { pkgId: 'pk6', used: 1, total: 6, boughtOn: iso(addDays(today, -3)), paid: 3200 },
    sessions: hist('Lower back', { pain: [6], rom: [35] }, 3, 3, backEx, ['TENS', 'Hot pack'], ['Desk job, pain worse after 2 hours of sitting.']),
    current: backEx.slice(0, 2), tags: ['Package', 'IT worker'], balance: 0,
  },
  {
    id: 'priya', name: 'Priya Nair', age: 28, sex: 'F', phone: '+91 97400 33811', abha: '91-2210-5541-0093', region: 'Neck',
    condition: 'Neck pain with tension headaches', precaution: 'Avoid neck manipulation', goal: 'Work at a laptop without headaches',
    sessions: [], current: [], tags: ['New'], balance: 0,
  },
  {
    id: 'arjun', name: 'Arjun Singh', age: 22, sex: 'M', phone: '+91 96320 88123', region: 'Ankle',
    condition: 'Grade 2 ankle sprain, football', goal: 'Back to football in 6 weeks',
    sessions: hist('Ankle', { pain: [5, 4], rom: [8, 11] }, 6, 3, ankleEx, ['Cryotherapy', 'Kinesio taping'], ['Swelling around outer ankle. Taped.', 'Walking normally. Balance poor.']),
    current: ankleEx, tags: ['Sports'], balance: 600,
  },
  {
    id: 'kavya', name: 'Kavya Reddy', age: 47, sex: 'F', phone: '+91 98860 11290', region: 'Shoulder',
    condition: 'Frozen shoulder, left, diabetic', precaution: 'Diabetic: check sugar before session', goal: 'Comb hair and reach the top shelf',
    pkg: { pkgId: 'pk20', used: 11, total: 20, boughtOn: iso(addDays(today, -34)), paid: 9000 },
    sessions: hist('Shoulder', { pain: [7, 7, 6, 6, 5, 5, 5, 4, 4, 4, 3], rom: [70, 75, 80, 85, 90, 95, 100, 105, 110, 112, 115] }, 33, 3, shoulderEx.concat([{ id: 'band-er', sets: 2, reps: 12, freq: 'Once daily' }]), ['Ultrasound', 'Manual therapy'], ['Very stiff. Pain at night.', 'Slight gain.', 'Sleeping better.', 'Steady progress.']),
    current: shoulderEx.concat([{ id: 'band-er', sets: 2, reps: 12, freq: 'Once daily' }]), tags: ['Package', 'Diabetic'], balance: 0,
  },
  {
    id: 'farhan', name: 'Farhan Ali', age: 29, sex: 'M', phone: '+91 90080 77452', region: 'Lower back',
    condition: 'Low back pain after lifting', goal: 'Lift at the gym again',
    sessions: hist('Lower back', { pain: [6, 4, 3, 2], rom: [30, 40, 48, 55] }, 12, 3, backEx.concat([{ id: 'bird-dog', sets: 2, reps: 8, hold: 5, freq: 'Once daily' }]), ['IFT', 'Manual therapy'], ['Acute pain, guarded movement.', 'Better. Started core work.', 'Much better.', 'Nearly pain free.']),
    current: backEx, tags: ['Gym'], balance: 0,
  },
  {
    id: 'suresh', name: 'Suresh Patil', age: 68, sex: 'M', phone: '+91 94480 60317', region: 'Hip',
    condition: 'Hip osteoarthritis, right', precaution: 'High BP: avoid breath holding', goal: 'Walk to the temple, 1 km',
    pkg: { pkgId: 'pk10', used: 6, total: 10, boughtOn: iso(addDays(today, -20)), paid: 5000 },
    sessions: hist('Hip', { pain: [6, 6, 5, 5, 4, 4], rom: [80, 84, 88, 90, 94, 96] }, 18, 3, [{ id: 'clamshells', sets: 2, reps: 12, freq: 'Once daily' }, { id: 'side-abd', sets: 2, reps: 10, freq: 'Once daily' }, { id: 'bridging', sets: 2, reps: 10, freq: 'Once daily' }], ['Hot pack', 'TENS'], ['Limping. Pain on long walks.', 'Same.', 'Walking a little better.']),
    current: [{ id: 'clamshells', sets: 2, reps: 12, freq: 'Once daily' }, { id: 'side-abd', sets: 2, reps: 10, freq: 'Once daily' }], tags: ['Package', 'Senior'], balance: 0,
  },
  {
    id: 'ananya', name: 'Ananya Gupta', age: 33, sex: 'F', phone: '+91 98110 45672', region: 'Knee',
    condition: 'Patellofemoral pain, runner', goal: 'Run 5 km pain free', sessions: hist('Knee', { pain: [5, 4, 3], rom: [130, 132, 135] }, 15, 4, kneeEx, ['Ultrasound'], ['Pain on stairs and squats.', 'Better with taping.', 'Started running intervals.']),
    current: kneeEx, tags: ['Sports'], balance: 0,
  },
]

// ---------- Appointments ----------

export type ApptStatus = 'booked' | 'arrived' | 'in-session' | 'done' | 'no-show'
export interface Appointment { id: string; patientId: string; date: string; time: string; mins: number; kind: 'Session' | 'Assessment' | 'Review'; status: ApptStatus; token?: string; room?: string; reminded?: string; /** when the session began, for the live timer on every device */ startedAt?: string; /** a visit left open on an earlier day and closed without recording it */ closed?: boolean; /** the patient checked in by scanning the clinic's QR code */ self?: boolean; /** what they wrote when checking in */ note?: string }

const slots: [number, string, string, Appointment['kind'], ApptStatus, number][] = [
  // dayOffset, time, patient, kind, status, mins
  [0, '09:00', 'farhan', 'Review', 'done', 30],
  [0, '09:30', 'kavya', 'Session', 'done', 45],
  [0, '10:30', 'meena', 'Session', 'arrived', 45],
  [0, '11:15', 'rohit', 'Session', 'arrived', 45],
  [0, '12:00', 'priya', 'Assessment', 'booked', 60],
  [0, '16:00', 'arjun', 'Session', 'booked', 45],
  [0, '17:00', 'suresh', 'Session', 'booked', 45],
  [1, '09:30', 'ananya', 'Session', 'booked', 45],
  [1, '10:30', 'kavya', 'Session', 'booked', 45],
  [1, '17:00', 'rohit', 'Session', 'booked', 45],
  [2, '10:00', 'meena', 'Session', 'booked', 45],
  [2, '11:00', 'suresh', 'Session', 'booked', 45],
  [2, '16:30', 'arjun', 'Session', 'booked', 45],
  [3, '10:30', 'kavya', 'Session', 'booked', 45],
  [4, '09:30', 'priya', 'Session', 'booked', 45],
  [4, '11:00', 'rohit', 'Session', 'booked', 45],
  [4, '17:30', 'ananya', 'Session', 'booked', 45],
  [-1, '10:00', 'suresh', 'Session', 'done', 45],
  [-1, '11:00', 'arjun', 'Session', 'done', 45],
  [-1, '17:00', 'kavya', 'Session', 'no-show', 45],
  [-2, '09:30', 'meena', 'Session', 'done', 45],
  [5, '10:00', 'meena', 'Session', 'booked', 45],
]

export const APPOINTMENTS: Appointment[] = slots.map(([off, time, pid, kind, status, mins], i) => ({
  id: 'a' + i, patientId: pid, date: iso(addDays(today, off)), time, mins, kind, status,
  token: off === 0 ? 'A-' + String(i + 1).padStart(2, '0') : undefined, room: ['Bay 1', 'Bay 2', 'Gym'][i % 3],
}))

export interface BillItem { label: string; amount: number; /** a made bill: how many days or sessions, at what rate */ qty?: number; rate?: number }
export interface Invoice {
  id: string; patientId: string; date: string; items: BillItem[]; total: number; mode: 'Cash' | 'UPI' | 'Card' | 'Package'; status: 'paid' | 'due'
  /** A bill made by hand for treatment given over a period (not from visits recorded in Sahaj) */
  period?: { from: string; to: string }
  /** ... or on these days */
  dates?: string[]
  note?: string
}
export const INVOICES: Invoice[] = [
  { id: 'INV-1041', patientId: 'farhan', date: TODAY, items: [{ label: 'Review consultation', amount: 400 }], total: 400, mode: 'UPI', status: 'paid' },
  { id: 'INV-1040', patientId: 'kavya', date: TODAY, items: [{ label: 'Session 11 of 20 (package)', amount: 0 }], total: 0, mode: 'Package', status: 'paid' },
  { id: 'INV-1039', patientId: 'rohit', date: iso(addDays(today, -3)), items: [{ label: '6-session pain relief package', amount: 3200 }], total: 3200, mode: 'UPI', status: 'paid' },
  { id: 'INV-1038', patientId: 'arjun', date: iso(addDays(today, -3)), items: [{ label: 'Session', amount: 600 }], total: 600, mode: 'Cash', status: 'due' },
]

export const STAFF = [
  { name: 'Dr. Neha Kapoor', role: 'Physiotherapist · Owner', initials: 'NK', on: true },
  { name: 'Dr. Karan Malhotra', role: 'Physiotherapist', initials: 'KM', on: true },
  { name: 'Pooja Shetty', role: 'Front desk', initials: 'PS', on: true },
]

export function uidLite() { return 'k' + Math.random().toString(36).slice(2, 10) }
