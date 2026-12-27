// The patient's Smile plan, opened from the WhatsApp link: their teeth, each step explained, cost and progress.
import { Check, MessageCircle, Phone, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { MouthChart } from '../components/ToothChart'
import { Ring, Segmented } from '../components/ui'
import { rupees } from '../lib/data'
import { CONDS, PROC_HI, planTotals, procOf, stepValueDone, toothName, type Chart, type CondKey, type Dentition, type TxStep } from '../lib/dental'
import { applyMode, applyTheme } from '../lib/store'
import { whatsappUrl } from '../lib/util'
import { LinkLogo } from '../components/ClinicImages'

export interface SmileData { kind: 'smile'; first: string; clinic: string; phone: string; doctor: string; lang: 'en' | 'hi'; dentition: Dentition; teeth: Chart; steps: TxStep[]; files: string[]; updatedAt: string }

const T = {
  en: { hello: 'Hello', title: 'Your smile plan', from: 'from', teeth: 'Your teeth', teethSub: 'Glowing teeth are the ones we will treat', steps: 'Your treatment, step by step', visits: (d: number, n: number) => `${d} of ${n} visit${n > 1 ? 's' : ''} done`, done: 'Done', cost: 'Cost', total: 'Total', paidSoFar: 'Done so far', left: 'Remaining', pay: 'You pay visit by visit, as each step is done.', xrays: 'Your X-rays', call: 'Call the clinic', chat: 'WhatsApp the clinic', progress: 'done', tooth: 'Tooth', full: 'Whole mouth', updated: 'Updated', loading: 'Opening your smile plan…' },
  hi: { hello: 'नमस्ते', title: 'आपका स्माइल प्लान', from: 'की ओर से', teeth: 'आपके दाँत', teethSub: 'चमकते दाँतों का इलाज होना है', steps: 'आपका इलाज, स्टेप बाय स्टेप', visits: (d: number, n: number) => `${n} में से ${d} विज़िट पूरी`, done: 'पूरा', cost: 'ख़र्च', total: 'कुल', paidSoFar: 'अब तक का काम', left: 'बाक़ी', pay: 'हर स्टेप होने पर, विज़िट के हिसाब से भुगतान होता है।', xrays: 'आपके एक्स-रे', call: 'क्लिनिक को फ़ोन करें', chat: 'क्लिनिक को WhatsApp करें', progress: 'पूरा', tooth: 'दाँत', full: 'पूरा मुँह', updated: 'अपडेट', loading: 'आपका स्माइल प्लान खुल रहा है…' },
}

export function SmilePlan({ plan, token }: { plan: SmileData; token: string }) {
  const [lang, setLang] = useState<'en' | 'hi'>(plan.lang === 'hi' ? 'hi' : 'en')
  const [zoom, setZoom] = useState<string | null>(null)
  useEffect(() => { applyTheme('dental'); applyMode('light'); document.title = `${plan.clinic} · smile plan` }, [plan.clinic])
  const t = T[lang]
  const tot = planTotals(plan.steps)
  const pct = tot.sittings ? tot.sittingsDone / tot.sittings : 0
  const order = [...new Set(plan.steps.filter((s) => s.done < s.sittings && s.tooth).map((s) => s.tooth!))]
  const present = [...new Set(Object.values(plan.teeth).map((x) => x.c).filter(Boolean))] as CondKey[]
  const tel = plan.phone.replace(/[^\d+]/g, '')

  return (
    <div className="min-h-full bg-bg">
      <header className="grad text-white px-5 pt-7 pb-16 relative overflow-hidden">
        <svg className="absolute -right-16 -top-20 w-[300px] opacity-[.14]" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="1.2" aria-hidden="true"><path d="M8 3C5 3 3.5 5.5 4.5 9c.8 2.8 1 6 2 10 .6 2 2.5 2 2.8-.2L10 14h4l.7 4.8c.3 2.2 2.2 2.2 2.8.2 1-4 1.2-7.2 2-10C20.5 5.5 19 3 16 3c-1.6 0-2.6.8-4 .8S9.6 3 8 3z" /></svg>
        <div className="relative max-w-[640px] mx-auto">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0"><LinkLogo token={token} /><div className="text-[13px] font-semibold opacity-90 truncate">{plan.clinic}</div></div>
            <div className="[&_*]:!text-[12.5px]"><Segmented value={lang} onChange={setLang} options={[{ value: 'hi', label: 'हिंदी' }, { value: 'en', label: 'English' }]} /></div>
          </div>
          <div className="mt-6 flex items-center gap-5">
            <div className="flex-1">
              <div className="text-[15px] opacity-90">{t.hello} {plan.first},</div>
              <h1 className="text-[32px] font-bold tracking-[-0.03em] leading-tight">{t.title}</h1>
              <div className="text-[13px] opacity-85 mt-1">{lang === 'hi' ? `${plan.doctor} ${t.from}` : `${t.from} ${plan.doctor}`}</div>
            </div>
            <Ring value={pct} size={92} stroke={9} track="rgba(255,255,255,.25)"><div className="text-center leading-tight"><div className="text-[22px] font-bold">{Math.round(pct * 100)}%</div><div className="text-[11px] opacity-90">{t.progress}</div></div></Ring>
          </div>
        </div>
      </header>

      <main className="max-w-[640px] mx-auto px-4 -mt-10 pb-16 flex flex-col gap-4 relative">
        <section className="rounded-[24px] bg-surface shadow-card border border-line p-4">
          <h2 className="text-[17px] font-semibold">{t.teeth}</h2>
          <p className="text-[13px] text-ink-3 mb-2">{t.teethSub}</p>
          <MouthChart chart={plan.teeth} dentition={plan.dentition} planned={order} glowOrder={order} label={t.teeth} />
          {present.length > 0 && <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-ink-3">{present.map((k) => <span key={k} className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ background: CONDS[k].color }} />{CONDS[k].label}</span>)}</div>}
        </section>

        <section className="rounded-[24px] bg-surface shadow-card border border-line p-4">
          <h2 className="text-[17px] font-semibold mb-3">{t.steps}</h2>
          <ol className="flex flex-col">
            {plan.steps.map((s, i) => {
              const finished = s.done >= s.sittings, proc = procOf(s.proc)
              return (
                <motion.li key={i} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.08 }} className="flex gap-3.5 pb-5 last:pb-0 relative">
                  {i < plan.steps.length - 1 && <span className="absolute left-[17px] top-10 bottom-1 w-0.5 bg-line" aria-hidden="true" />}
                  <span className={`w-9 h-9 rounded-full flex-none flex items-center justify-center text-[14px] font-bold ${finished ? 'grad text-white' : 'bg-accent/10 text-accent-ink'}`}>{finished ? <Check size={17} /> : i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <h3 className="text-[16px] font-semibold">{lang === 'hi' ? PROC_HI[s.proc] ?? s.label : s.label}</h3>
                      <span className="num text-[14px] font-semibold">{rupees(s.price)}</span>
                    </div>
                    <div className="text-[12.5px] text-accent-ink font-medium mt-0.5">{s.tooth ? `${t.tooth} ${s.tooth} · ${toothName(s.tooth, lang)}` : t.full}</div>
                    {proc && <p className="text-[13.5px] text-ink-2 mt-1.5">{proc.explain[lang]}</p>}
                    <div className="flex items-center gap-2 mt-2">
                      <span className="inline-flex gap-1">{Array.from({ length: Math.min(s.sittings, 18) }, (_, k) => <span key={k} className={`w-2.5 h-2.5 rounded-full ${k < s.done ? 'bg-accent' : 'bg-ink/15'}`} />)}</span>
                      <span className="text-[12.5px] text-ink-3">{finished ? t.done : t.visits(s.done, s.sittings)}</span>
                    </div>
                  </div>
                </motion.li>
              )
            })}
          </ol>
        </section>

        <section className="rounded-[24px] bg-surface shadow-card border border-line p-4">
          <h2 className="text-[17px] font-semibold mb-3">{t.cost}</h2>
          <div className="grid grid-cols-3 gap-2 text-center">
            {[[t.total, tot.total], [t.paidSoFar, plan.steps.reduce((a, s) => a + stepValueDone(s), 0)], [t.left, tot.left]].map(([l, v]) => (
              <div key={l as string} className="rounded-[16px] bg-ink/[.04] py-3"><div className="text-[12px] text-ink-3">{l}</div><div className="text-[18px] font-bold num">{rupees(v as number)}</div></div>
            ))}
          </div>
          <p className="text-[12.5px] text-ink-3 mt-2.5">{t.pay}</p>
        </section>

        {plan.files.length > 0 && (
          <section className="rounded-[24px] bg-surface shadow-card border border-line p-4">
            <h2 className="text-[17px] font-semibold mb-3">{t.xrays}</h2>
            <div className="grid grid-cols-2 gap-2">{plan.files.map((f) => (
              <button key={f} type="button" onClick={() => setZoom(f)} className="rounded-[14px] overflow-hidden bg-black aspect-[4/3]"><img src={`/api/p/${token}/files/${f}`} alt={t.xrays} className="w-full h-full object-contain" loading="lazy" /></button>
            ))}</div>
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

      {createPortal(<AnimatePresence>{zoom && (
        <motion.div className="fixed inset-0 z-[70] bg-black/90 flex items-center justify-center p-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setZoom(null)}>
          <img src={`/api/p/${token}/files/${zoom}`} alt={t.xrays} className="max-w-full max-h-full rounded-lg" />
          <button type="button" aria-label="Close" className="absolute right-4 top-4 w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center"><X size={20} /></button>
        </motion.div>
      )}</AnimatePresence>, document.body)}
    </div>
  )
}
