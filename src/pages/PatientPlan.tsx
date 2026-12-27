import clsx from 'clsx'
import { AlertTriangle, Check, Phone, Play, RotateCcw } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ExerciseFigure } from '../components/Figure'
import { Ring, Segmented, soft } from '../components/ui'
import { exInfo, FREQ_HI, type Freq } from '../lib/data'
import { NEXT_HI } from '../lib/plan'
import { applyMode, applyTheme } from '../lib/store'
import { SmilePlan, type SmileData } from './SmilePlan'
import { BabyJourney, type BabyData } from './BabyJourney'
import { MyHealth, type HealthData } from './MyHealth'
import { LinkLogo } from '../components/ClinicImages'

interface Plan { first: string; clinic: string; phone: string; doctor: string; next: string; lang: 'en' | 'hi'; exercises: { id: string; sets: number; reps: number; hold?: number; freq: Freq; name?: string; cue?: string }[]; updatedAt: string }

const T = {
  en: { hello: 'Hello', sub: 'Your home exercises', today: 'done today', next: 'Next session', stop: 'Stop and call the clinic if pain goes above 5 out of 10.', call: 'Call the clinic', hold: 'Hold', start: 'Start', done: 'Done', markDone: 'Mark done', again: 'Again', sets: 'sets', reps: 'reps', allDone: 'All done for today. Well done!', from: 'From', loading: 'Opening your exercises…' },
  hi: { hello: 'नमस्ते', sub: 'आपके घर के व्यायाम', today: 'आज पूरे हुए', next: 'अगला सेशन', stop: 'दर्द 5/10 से ज़्यादा हो तो व्यायाम रोकें और क्लिनिक को फ़ोन करें।', call: 'क्लिनिक को फ़ोन करें', hold: 'रोकें', start: 'शुरू', done: 'हो गया', markDone: 'पूरा हुआ', again: 'फिर से', sets: 'सेट', reps: 'बार', allDone: 'आज के सारे व्यायाम पूरे! शाबाश!', from: 'की ओर से', loading: 'आपके व्यायाम खुल रहे हैं…' },
}

function todayKey() { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` }

export function PatientPlan({ token }: { token: string }) {
  const [plan, setPlan] = useState<Plan | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [lang, setLang] = useState<'en' | 'hi'>('en')
  const store = `sahaj.plan.${token}.${todayKey()}`
  const [done, setDone] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(store) ?? '[]') } catch { return [] } })

  useEffect(() => {
    applyTheme('physio'); applyMode('light')
    document.title = 'Your exercises'
    fetch(`/api/p/${encodeURIComponent(token)}`).then(async (r) => {
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? 'This link could not be opened.')
      setPlan(j); setLang(j.lang === 'hi' ? 'hi' : 'en')
      if (j.kind !== 'smile') document.title = `${j.clinic} · exercises`
    }).catch((e) => setErr(e.message))
  }, [token])

  const toggle = (id: string) => {
    const next = done.includes(id) ? done.filter((x) => x !== id) : [...done, id]
    setDone(next)
    try { localStorage.setItem(store, JSON.stringify(next)) } catch { /* private mode */ }
    if (!done.includes(id)) navigator.vibrate?.(30)
  }

  const t = T[lang]
  if (plan && (plan as unknown as { kind?: string }).kind === 'smile') return <SmilePlan plan={plan as unknown as SmileData} token={token} />
  if (plan && (plan as unknown as { kind?: string }).kind === 'baby') return <BabyJourney plan={plan as unknown as BabyData} token={token} />
  if (plan && (plan as unknown as { kind?: string }).kind === 'health') return <MyHealth plan={plan as unknown as HealthData} token={token} />
  if (err) return <div className="min-h-full flex items-center justify-center p-8 text-center"><div><AlertTriangle className="mx-auto text-warn-ink" /><p className="mt-3 text-[16px]">{err}</p></div></div>
  if (!plan) return <div className="min-h-full flex items-center justify-center text-ink-3">{T.en.loading}</div>
  const count = plan.exercises.filter((x) => done.includes(x.id)).length
  const all = count === plan.exercises.length && count > 0
  const tel = plan.phone.replace(/[^\d+]/g, '')

  return (
    <div className="min-h-full bg-bg">
      <header className="grad text-white px-5 pt-7 pb-16 relative overflow-hidden">
        <svg className="absolute -right-20 -top-16 w-[300px] opacity-[.14]" viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="90" fill="none" stroke="white" strokeWidth="16" /><circle cx="100" cy="100" r="54" fill="none" stroke="white" strokeWidth="9" /></svg>
        <div className="relative max-w-[560px] mx-auto">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0"><LinkLogo token={token} /><div className="text-[13px] font-semibold opacity-90 truncate">{plan.clinic}</div></div>
            <div className="[&_*]:!text-[12.5px]"><Segmented value={lang} onChange={setLang} options={[{ value: 'hi', label: 'हिंदी' }, { value: 'en', label: 'English' }]} /></div>
          </div>
          <h1 className="text-[34px] font-bold tracking-[-0.04em] leading-tight mt-5">{t.hello}, {plan.first}</h1>
          <p className="text-[16px] opacity-90 mt-1">{t.sub}{plan.doctor ? ` · ${lang === 'hi' ? `${plan.doctor} ${t.from}` : `${t.from} ${plan.doctor}`}` : ''}</p>
        </div>
      </header>

      <main className="max-w-[560px] mx-auto px-4 -mt-10 pb-12 relative flex flex-col gap-4">
        <div className="bg-surface rounded-[24px] shadow-pop border border-line p-4 flex items-center gap-4">
          <Ring value={plan.exercises.length ? count / plan.exercises.length : 0} size={60} stroke={6}><span className="text-[15px] font-bold num">{count}/{plan.exercises.length}</span></Ring>
          <div className="flex-1">
            <div className="text-[15px] font-semibold">{all ? t.allDone : `${count} ${t.today}`}</div>
            {plan.next && <div className="text-[13px] text-ink-3 mt-0.5">{t.next}: {lang === 'hi' ? NEXT_HI[plan.next] ?? plan.next : plan.next}</div>}
          </div>
        </div>

        {plan.exercises.map((x, i) => {
          const e = exInfo(x)
          const isDone = done.includes(x.id)
          return (
            <motion.article key={x.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ ...soft, delay: i * 0.06 }}
              className={clsx('bg-surface rounded-[24px] border shadow-card overflow-hidden transition-colors', isDone ? 'border-accent' : 'border-line')}>
              <div className="relative bg-surface-2">
                <ExerciseFigure id={x.id} size={520} className="w-full h-auto max-h-[260px]" offset={i * 0.2} />
                <span className="absolute left-3 top-3 w-8 h-8 rounded-full bg-surface shadow-card flex items-center justify-center text-[14px] font-bold">{i + 1}</span>
              </div>
              <div className="p-4 flex flex-col gap-3">
                <div>
                  <h2 className="text-[20px] font-bold tracking-[-0.02em]">{lang === 'hi' ? e.hi : e.name}</h2>
                  <p className="text-[15px] text-ink-2 mt-1 leading-relaxed">{lang === 'hi' ? e.cueHi : e.cue}</p>
                </div>
                <div className="flex flex-wrap gap-2 text-[14px] font-semibold">
                  <span className="px-3 py-1.5 rounded-full bg-accent/[.1] text-accent-ink">{x.sets} {t.sets} × {x.reps} {t.reps}</span>
                  {x.hold ? <span className="px-3 py-1.5 rounded-full bg-ink/[.06]">{t.hold} {x.hold}s</span> : null}
                  <span className="px-3 py-1.5 rounded-full bg-ink/[.06]">{lang === 'hi' ? FREQ_HI[x.freq] ?? x.freq : x.freq}</span>
                </div>
                <div className="flex gap-2">
                  {x.hold ? <HoldTimer seconds={x.hold} labels={t} /> : null}
                  <button type="button" onClick={() => toggle(x.id)} aria-pressed={isDone}
                    className={clsx('flex-1 h-12 rounded-[14px] font-semibold text-[15px] inline-flex items-center justify-center gap-2 transition-colors', isDone ? 'grad text-white shadow-glow' : 'bg-ink/[.06] text-ink')}>
                    <Check size={18} />{isDone ? t.done : t.markDone}
                  </button>
                </div>
              </div>
            </motion.article>
          )
        })}

        <div className="rounded-[20px] bg-warn-bg text-warn-ink p-4 flex gap-3 text-[14.5px] font-medium"><AlertTriangle size={20} className="flex-none" />{t.stop}</div>
        {tel && <a href={`tel:${tel}`} className="h-14 rounded-[16px] bg-ink text-on font-semibold text-[16px] inline-flex items-center justify-center gap-2"><Phone size={18} />{t.call} · {plan.phone}</a>}
        <p className="text-center text-[12px] text-ink-4 mt-2">Sahaj · {plan.clinic}</p>
      </main>
    </div>
  )
}

function HoldTimer({ seconds, labels }: { seconds: number; labels: typeof T.en }) {
  const [left, setLeft] = useState<number | null>(null)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  useEffect(() => () => { if (timer.current) clearInterval(timer.current) }, [])
  const start = () => {
    if (timer.current) clearInterval(timer.current)
    const end = Date.now() + seconds * 1000
    setLeft(seconds)
    timer.current = setInterval(() => {
      const l = Math.max(0, Math.ceil((end - Date.now()) / 1000))
      setLeft(l)
      if (l === 0) { clearInterval(timer.current!); navigator.vibrate?.([80, 60, 80]) }
    }, 200)
  }
  const running = left !== null && left > 0
  const pct = useMemo(() => (left === null ? 0 : 1 - left / seconds), [left, seconds])
  return (
    <button type="button" onClick={start} className="h-12 px-4 rounded-[14px] bg-surface border border-line-2 font-semibold text-[15px] inline-flex items-center gap-2 min-w-[118px] justify-center">
      <AnimatePresence mode="wait" initial={false}>
        {running ? (
          <motion.span key="run" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="inline-flex items-center gap-2"><Ring value={pct} size={26} stroke={3.5} /><span className="num text-[18px]">{left}s</span></motion.span>
        ) : (
          <motion.span key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="inline-flex items-center gap-2">{left === 0 ? <RotateCcw size={16} /> : <Play size={16} />}{left === 0 ? labels.again : `${labels.hold} ${seconds}s`}</motion.span>
        )}
      </AnimatePresence>
    </button>
  )
}
