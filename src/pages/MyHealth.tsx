// The patient's My Health page, opened from WhatsApp: today's medicines by time of day (tick as
// taken, kept on their phone), BP and sugar readings, tests due and the next visit.
import { CalendarClock, MessageCircle, Phone, TestTube } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Timetable } from '../components/Chronic'
import { TrendChart } from '../components/Gynae'
import { Segmented } from '../components/ui'
import type { Med } from '../lib/data'
import { applyMode, applyTheme } from '../lib/store'
import { whatsappUrl } from '../lib/util'
import { LinkLogo } from '../components/ClinicImages'

interface Reading { date: string; bpSys?: number; bpDia?: number; fbs?: number; ppbs?: number; hba1c?: number; weight?: number }
export interface HealthData { kind: 'health'; first: string; clinic: string; phone: string; doctor: string; lang: 'en' | 'hi'; start: string; meds: Med[]; conditions: string[]; readings: Reading[]; due: string[]; next: { date: string; time: string } | null; updatedAt: string }

const T = {
  en: { hello: 'Hello', title: 'Your medicines and health', from: 'from', today: "Today's medicines", tick: 'Tap a dose when you take it', done: 'All of today\u2019s doses taken', finished: 'Course finished', day: (n: number, of: number) => `Day ${n} of ${of}`, readings: 'Your readings', tests: 'Tests due', testsSub: 'Bring the reports to your next visit', next: 'Next visit', call: 'Call the clinic', chat: 'WhatsApp the clinic', updated: 'Updated', none: 'No medicines to take today' },
  hi: { hello: 'नमस्ते', title: 'आपकी दवाइयाँ और सेहत', from: 'की ओर से', today: 'आज की दवाइयाँ', tick: 'दवा लेने के बाद उस पर टैप करें', done: 'आज की सारी दवाइयाँ ले लीं', finished: 'कोर्स पूरा', day: (n: number, of: number) => `${of} में से दिन ${n}`, readings: 'आपकी रीडिंग', tests: 'करवाने वाली जाँचें', testsSub: 'रिपोर्ट अगली बार साथ लाएँ', next: 'अगली विज़िट', call: 'क्लिनिक को फ़ोन करें', chat: 'क्लिनिक को WhatsApp करें', updated: 'अपडेट', none: 'आज कोई दवा नहीं' },
}
const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const daysFrom = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5)

export function MyHealth({ plan, token }: { plan: HealthData; token: string }) {
  const [lang, setLang] = useState<'en' | 'hi'>(plan.lang === 'hi' ? 'hi' : 'en')
  useEffect(() => { applyTheme('general'); applyMode('light'); document.title = `${plan.clinic} · my health` }, [plan.clinic])
  const t = T[lang]
  const today = localToday()
  const day = Math.max(0, daysFrom(plan.start || today, today))
  const current = plan.meds.filter((m) => day < m.days)
  const finished = plan.meds.filter((m) => day >= m.days)
  // Doses ticked today, kept on this phone only
  const key = `sahaj.taken.${token}.${today}`
  const [taken, setTaken] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(key) ?? '[]') } catch { return [] } })
  const toggle = (k: string) => { const next = taken.includes(k) ? taken.filter((x) => x !== k) : [...taken, k]; setTaken(next); try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* private mode */ } }
  const doses = current.flatMap((m) => { const parts = m.pattern.split('-'); return parts.length >= 3 ? parts.map((x, i) => (Number(x) || x === '½' ? i : -1)).filter((i) => i >= 0) : [] }).length
  const allDone = doses > 0 && taken.length >= doses
  const tel = plan.phone.replace(/[^\d+]/g, '')
  const card = 'rounded-[24px] bg-surface shadow-card border border-line p-4'
  const r = plan.readings
  const bp = r.filter((x) => x.bpSys), sugar = r.filter((x) => x.fbs || x.ppbs), a1c = r.filter((x) => x.hba1c)

  return (
    <div className="min-h-full bg-bg">
      <header className="grad text-white px-5 pt-7 pb-14">
        <div className="max-w-[560px] mx-auto">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0"><LinkLogo token={token} /><div className="text-[13px] font-semibold opacity-90 truncate">{plan.clinic}</div></div>
            <div className="[&_*]:!text-[12.5px]"><Segmented value={lang} onChange={setLang} options={[{ value: 'hi', label: 'हिंदी' }, { value: 'en', label: 'English' }]} /></div>
          </div>
          <div className="mt-6 text-[15px] opacity-90">{t.hello} {plan.first},</div>
          <h1 className="text-[28px] font-bold tracking-[-0.03em] leading-tight">{t.title}</h1>
          <div className="text-[13px] opacity-85 mt-1">{lang === 'hi' ? `${plan.doctor} ${t.from}` : `${t.from} ${plan.doctor}`}{plan.conditions.length ? ` · ${plan.conditions.join(', ')}` : ''}</div>
        </div>
      </header>
      <main className="max-w-[560px] mx-auto px-4 -mt-8 pb-16 flex flex-col gap-4">
        <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className={card}>
          <div className="flex items-baseline justify-between gap-2 mb-1">
            <h2 className="text-[17px] font-semibold">{t.today}</h2>
            {current.length > 0 && <span className="text-[12.5px] text-ink-3">{t.day(day + 1, Math.max(...current.map((m) => m.days)))}</span>}
          </div>
          {current.length ? (
            <>
              <p className={`text-[13px] mb-3 ${allDone ? 'text-good-ink font-semibold' : 'text-ink-3'}`}>{allDone ? `✓ ${t.done}` : t.tick}</p>
              <Timetable meds={current} lang={lang} ticks={{ done: (k) => taken.includes(k), toggle }} />
            </>
          ) : <p className="text-[14px] text-ink-3 mt-1">{t.none}</p>}
          {finished.length > 0 && <p className="text-[12.5px] text-ink-3 mt-3">{t.finished}: {finished.map((m) => m.name).join(', ')}</p>}
        </motion.section>

        {plan.next && (
          <section className={`${card} flex items-center gap-3`}>
            <span className="w-11 h-11 rounded-[14px] bg-accent/10 text-accent-ink flex items-center justify-center"><CalendarClock size={20} /></span>
            <div><div className="text-[13px] text-ink-3">{t.next}</div><div className="text-[17px] font-semibold">{new Date(plan.next.date + 'T12:00:00Z').toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' })} · {plan.next.time}</div></div>
          </section>
        )}

        {plan.due.length > 0 && (
          <section className={card}>
            <h2 className="text-[17px] font-semibold flex items-center gap-2"><TestTube size={18} className="text-accent" />{t.tests}</h2>
            <p className="text-[13px] text-ink-3 mb-2">{t.testsSub}</p>
            <ul className="flex flex-col gap-1.5">{plan.due.map((x) => <li key={x} className="text-[14px] flex gap-2"><span className="mt-[8px] w-1.5 h-1.5 rounded-full bg-accent shrink-0" />{x}</li>)}</ul>
          </section>
        )}

        {(bp.length > 0 || sugar.length > 0 || a1c.length > 0) && (
          <section className={card}>
            <h2 className="text-[17px] font-semibold mb-3">{t.readings}</h2>
            <div className="flex flex-col gap-3">
              {bp.length > 0 && <TrendChart title={lang === 'hi' ? 'BP' : 'Blood pressure'} unit="mmHg" dates={bp.map((x) => x.date)} domain={[60, 150]} limits={[{ y: 140, label: '140' }, { y: 90, label: '90' }]}
                series={[{ key: 's', label: 'Sys', values: bp.map((x) => x.bpSys), over: 140 }, { key: 'd', label: 'Dia', values: bp.map((x) => x.bpDia), strong: false, over: 90 }]} />}
              {sugar.length > 0 && <TrendChart title={lang === 'hi' ? 'शुगर' : 'Blood sugar'} unit="mg/dL" dates={sugar.map((x) => x.date)} domain={[70, 200]} limits={[{ y: 126, label: '126' }]}
                series={[{ key: 'f', label: lang === 'hi' ? 'खाली पेट' : 'Fasting', values: sugar.map((x) => x.fbs), over: 126 }, { key: 'p', label: 'PP', values: sugar.map((x) => x.ppbs), strong: false, over: 200 }]} />}
              {a1c.length > 0 && <TrendChart title="HbA1c" unit="%" dates={a1c.map((x) => x.date)} domain={[5, 9]} limits={[{ y: 7, label: '7' }]} series={[{ key: 'a', label: 'HbA1c', values: a1c.map((x) => x.hba1c) }]} />}
            </div>
          </section>
        )}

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
