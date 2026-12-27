// The mother's Baby journey page, opened from the WhatsApp link. It works out today's week on her
// phone, so it moves forward every day without the clinic sending it again.
import { AlertTriangle, Check, MessageCircle, Phone } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Ring, Segmented } from '../components/ui'
import { ANC, DANGER_SIGNS, TRIMESTER_TIPS, addDays, ancStatus, ancWindow, babySize, daysBetween, fmtShort, nextAnc } from '../lib/gynae'
import { applyMode, applyTheme } from '../lib/store'
import { whatsappUrl } from '../lib/util'
import { LinkLogo } from '../components/ClinicImages'

export interface BabyData { kind: 'baby'; first: string; clinic: string; phone: string; doctor: string; lang: 'en' | 'hi'; lmp: string; done: Record<string, string>; updatedAt: string }

const T = {
  en: {
    hello: 'Hello', title: 'Your pregnancy journey', from: 'from', weeks: (w: number, d: number) => `${w} weeks ${d} days`, size: 'Your baby is about the size of', tri: (n: number) => `${['1st', '2nd', '3rd'][n - 1]} trimester`,
    toGo: (n: number) => `${n} days to go`, due: 'Due date', next: 'Your next check-up', window: 'Best time', nowDue: 'Due now', overdue: 'Please book this soon', journey: 'Your check-ups', done: 'Done',
    tips: 'For this trimester', call: 'Call the clinic', chat: 'WhatsApp the clinic', danger: 'Call us at once if you have', updated: 'Updated', allDone: 'All check-ups done. Your baby is coming soon!', born: 'Your due date has passed. Please stay in touch with the clinic.',
  },
  hi: {
    hello: 'नमस्ते', title: 'आपकी प्रेगनेंसी जर्नी', from: 'की ओर से', weeks: (w: number, d: number) => `${w} हफ़्ते ${d} दिन`, size: 'आपका बच्चा लगभग इतना बड़ा है:', tri: (n: number) => `${['पहली', 'दूसरी', 'तीसरी'][n - 1]} तिमाही`,
    toGo: (n: number) => `${n} दिन बाक़ी`, due: 'डिलीवरी की तारीख़', next: 'आपकी अगली जाँच', window: 'सही समय', nowDue: 'अभी करानी है', overdue: 'कृपया जल्दी बुक करें', journey: 'आपकी जाँचें', done: 'पूरी',
    tips: 'इस तिमाही के लिए', call: 'क्लिनिक को फ़ोन करें', chat: 'क्लिनिक को WhatsApp करें', danger: 'इनमें से कुछ भी हो तो तुरंत फ़ोन करें', updated: 'अपडेट', allDone: 'सारी जाँचें पूरी। बच्चा जल्द आने वाला है!', born: 'डिलीवरी की तारीख़ निकल चुकी है। कृपया क्लिनिक से संपर्क में रहें।',
  },
}
const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

export function BabyJourney({ plan, token }: { plan: BabyData; token: string }) {
  const [lang, setLang] = useState<'en' | 'hi'>(plan.lang === 'hi' ? 'hi' : 'en')
  useEffect(() => { applyTheme('gynae'); applyMode('light'); document.title = `${plan.clinic} · pregnancy journey` }, [plan.clinic])
  const t = T[lang]
  const ga = Math.max(0, daysBetween(plan.lmp, localToday()))
  const w = Math.floor(ga / 7), size = babySize(w)
  const tri = (w < 14 ? 1 : w < 28 ? 2 : 3) as 1 | 2 | 3
  const edd = addDays(plan.lmp, 280)
  const left = 280 - ga
  const next = nextAnc(ga, plan.done)
  const tel = plan.phone.replace(/[^\d+]/g, '')
  const card = 'rounded-[24px] bg-surface shadow-card border border-line p-4'

  return (
    <div className="min-h-full bg-bg">
      <header className="grad text-white px-5 pt-7 pb-16 relative overflow-hidden">
        <svg className="absolute -right-14 -top-16 w-[280px] opacity-[.14]" viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="86" fill="none" stroke="white" strokeWidth="14" /><circle cx="100" cy="100" r="40" fill="white" /></svg>
        <div className="relative max-w-[560px] mx-auto">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0"><LinkLogo token={token} /><div className="text-[13px] font-semibold opacity-90 truncate">{plan.clinic}</div></div>
            <div className="[&_*]:!text-[12.5px]"><Segmented value={lang} onChange={setLang} options={[{ value: 'hi', label: 'हिंदी' }, { value: 'en', label: 'English' }]} /></div>
          </div>
          <div className="mt-6 flex items-center gap-5">
            <div className="flex-1">
              <div className="text-[15px] opacity-90">{t.hello} {plan.first},</div>
              <h1 className="text-[30px] font-bold tracking-[-0.03em] leading-tight">{t.weeks(Math.min(w, 42), ga % 7)}</h1>
              <div className="text-[13px] opacity-85 mt-1">{t.tri(tri)} · {lang === 'hi' ? `${plan.doctor} ${t.from}` : `${t.from} ${plan.doctor}`}</div>
            </div>
            <Ring value={Math.min(1, ga / 280)} size={96} stroke={9} track="rgba(255,255,255,.25)"><div className="text-center leading-tight"><div className="text-[22px] font-bold">{Math.min(40, w)}</div><div className="text-[11px] opacity-90">/ 40</div></div></Ring>
          </div>
        </div>
      </header>

      <main className="max-w-[560px] mx-auto px-4 -mt-10 pb-16 flex flex-col gap-4 relative">
        {size && left >= 0 && (
          <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className={`${card} flex items-center gap-4`}>
            <motion.div initial={{ scale: 0.4, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14, delay: 0.15 }} className="w-20 h-20 rounded-full bg-accent/10 flex items-center justify-center text-[46px] shrink-0" aria-hidden="true">{size.emoji}</motion.div>
            <div>
              <div className="text-[13px] text-ink-3">{t.size}</div>
              <div className="text-[21px] font-bold tracking-[-0.02em] capitalize">{lang === 'hi' ? size.hi : size.en.replace(/^an? /, '')}</div>
              <div className="text-[13px] text-ink-2 mt-0.5">{t.toGo(left)} · {t.due} {fmtShort(edd, lang)}</div>
            </div>
          </motion.section>
        )}
        {left < 0 && <section className={card}><p className="text-[15px]">{t.born}</p></section>}

        {next ? (
          <section className={card}>
            <div className="text-[13px] text-ink-3">{t.next}</div>
            <h2 className="text-[19px] font-semibold mt-0.5">{lang === 'hi' ? next.hi : next.label}</h2>
            <p className="text-[13.5px] text-ink-2 mt-1">{lang === 'hi' ? next.noteHi : next.note}</p>
            <div className="mt-3 flex items-center justify-between gap-2 rounded-[14px] bg-accent/[.08] px-3.5 py-2.5 text-[13.5px]">
              <span>{t.window}: <b className="font-semibold">{fmtShort(ancWindow(next, plan.lmp).from, lang)} – {fmtShort(ancWindow(next, plan.lmp).to, lang)}</b></span>
              {ancStatus(next, ga, plan.done) !== 'upcoming' && <span className="text-[12px] font-semibold text-accent-ink">{t.nowDue}</span>}
            </div>
          </section>
        ) : left >= 0 && <section className={card}><p className="text-[15px] font-semibold">{t.allDone}</p></section>}

        <section className={card}>
          <h2 className="text-[17px] font-semibold mb-3">{t.journey}</h2>
          <ol className="flex flex-col">
            {ANC.map((i, k) => {
              const st = ancStatus(i, ga, plan.done)
              return (
                <motion.li key={i.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + k * 0.05 }} className="flex gap-3 pb-4 last:pb-0 relative">
                  {k < ANC.length - 1 && <span className="absolute left-[13px] top-8 bottom-0.5 w-0.5 bg-line" aria-hidden="true" />}
                  <span className={`w-7 h-7 rounded-full flex-none flex items-center justify-center text-[12px] font-bold ${st === 'done' ? 'grad text-white' : st === 'due' || st === 'overdue' ? 'bg-accent/15 text-accent-ink ring-2 ring-accent/50' : 'bg-ink/[.07] text-ink-3'}`}>{st === 'done' ? <Check size={14} /> : k + 1}</span>
                  <div className="min-w-0">
                    <div className={`text-[14.5px] font-semibold ${st === 'upcoming' ? 'text-ink-2' : ''}`}>{lang === 'hi' ? i.hi : i.label}</div>
                    <div className="text-[12.5px] text-ink-3">{st === 'done' ? `${t.done} · ${fmtShort(plan.done[i.id], lang)}` : `${fmtShort(ancWindow(i, plan.lmp).from, lang)} – ${fmtShort(ancWindow(i, plan.lmp).to, lang)}`}{st === 'overdue' ? ` · ${t.overdue}` : ''}</div>
                  </div>
                </motion.li>
              )
            })}
          </ol>
        </section>

        <section className={card}>
          <h2 className="text-[17px] font-semibold mb-2">{t.tips}</h2>
          <ul className="flex flex-col gap-2">{TRIMESTER_TIPS[tri][lang].map((x) => <li key={x} className="flex gap-2.5 text-[14px] text-ink-2"><span className="mt-[7px] w-1.5 h-1.5 rounded-full bg-accent shrink-0" />{x}</li>)}</ul>
        </section>

        <section className="rounded-[24px] bg-bad-bg text-bad-ink p-4">
          <h2 className="text-[15px] font-semibold flex items-center gap-2"><AlertTriangle size={17} />{t.danger}</h2>
          <ul className="mt-2 flex flex-col gap-1.5 text-[13.5px]">{DANGER_SIGNS[lang].map((x) => <li key={x}>• {x}</li>)}</ul>
        </section>

        {tel && (
          <div className="grid grid-cols-2 gap-2">
            <a href={`tel:${tel}`} className="h-12 rounded-[15px] bg-surface border border-line-2 font-semibold text-[14px] flex items-center justify-center gap-2"><Phone size={16} />{t.call}</a>
            <a href={whatsappUrl(plan.phone, '')} target="_blank" rel="noopener" className="h-12 rounded-[15px] grad text-white font-semibold text-[14px] flex items-center justify-center gap-2"><MessageCircle size={16} />{t.chat}</a>
          </div>
        )}
        <p className="text-center text-[12px] text-ink-4">{t.updated} {new Date(plan.updatedAt.replace(' ', 'T') + 'Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
      </main>
    </div>
  )
}
