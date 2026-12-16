// Exercise plan: the WhatsApp message and the personal link.
import { api } from './api'
import { exInfo, FREQ_HI, type Patient, type PrescribedExercise } from './data'
import { useApp } from './store'
import { whatsappUrl } from './util'

export const NEXT_HI: Record<string, string> = { Tomorrow: 'कल', 'In 2 days': '2 दिन बाद', 'In 3 days': '3 दिन बाद', 'Next week': 'अगले हफ़्ते' }

/** The home programme as a WhatsApp message. */
export function planText(name: string, clinic: string, phone: string, exercises: { id: string; sets: number; reps: number; hold?: number; freq: string; name?: string; cue?: string }[], next: string, lang: 'en' | 'hi', link?: string, tests: string[] = []) {
  const hi = lang === 'hi'
  const lines = exercises.map((x, i) => {
    const e = exInfo(x)
    const freq = hi ? FREQ_HI[x.freq as keyof typeof FREQ_HI] : x.freq.toLowerCase()
    const hold = x.hold ? (hi ? `, ${x.hold} सेकंड रोकें` : `, hold ${x.hold}s`) : ''
    return `${i + 1}. *${hi ? e.hi : e.name}*: ${x.sets} × ${x.reps}${hold}, ${freq}${(hi ? e.cueHi : e.cue) ? `\n   ${hi ? e.cueHi : e.cue}` : ''}`
  })
  const testLines = tests.length ? (hi ? `\n\n*ये जाँचें करवाएँ:*\n${tests.map((t) => `• ${t}`).join('\n')}` : `\n\n*Tests to get done:*\n${tests.map((t) => `• ${t}`).join('\n')}`) : ''
  const linkLine = link ? (hi ? `\n\n▶ व्यायाम चलते हुए चित्रों के साथ देखें:\n${link}` : `\n\n▶ Watch your exercises (animated):\n${link}`) : ''
  return hi
    ? `नमस्ते ${name.split(' ')[0]}, ${clinic} से आपके घर के व्यायाम:\n\n${lines.join('\n')}${testLines}\n\nअगला सेशन: ${NEXT_HI[next] ?? next}\nदर्द 5/10 से ज़्यादा हो तो व्यायाम रोकें और ${phone} पर फ़ोन करें।${linkLine}`
    : `Hello ${name.split(' ')[0]}, your home exercises from ${clinic}:\n\n${lines.join('\n')}${testLines}\n\nNext session: ${next.toLowerCase()}\nStop and call ${phone} if pain goes above 5/10.${linkLine}`
}

/**
 * Saves the patient's plan behind their personal link and opens WhatsApp with the message.
 * The window is opened straight away (inside the tap) so the browser does not block it.
 */
export async function sendPlan(p: Patient, exercises: PrescribedExercise[], next: string, tests: string[] = []) {
  const s = useApp.getState()
  const w = window.open('', '_blank')
  let link: string | undefined
  if (s.mode === 'app') {
    try {
      const r = await api<{ token: string }>('share', { method: 'POST', body: { patientId: p.id, plan: { first: p.name.split(' ')[0], clinic: s.clinic.name, phone: s.clinic.phone, doctor: s.clinic.doctor, next, lang: s.lang, exercises } } })
      link = `${location.origin}/?plan=${r.token}`
    } catch { /* offline: send the text without the link */ }
  }
  const url = whatsappUrl(p.phone, planText(p.name, s.clinic.name, s.clinic.phone, exercises, next, s.lang, link, tests))
  if (w) w.location.href = url
  else window.open(url, '_blank', 'noopener')
}
