import clsx from 'clsx'
import { CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button, Segmented } from '../components/ui'
import { TODAY, addDays, iso, parseIso, today, type Appointment } from '../lib/data'
import { useApp } from '../lib/store'

const START = 9, END = 20 // clinic hours shown
const ROW = 28 // px per 30 minutes

function mondayOf(d: Date) { const x = new Date(d); const k = (x.getDay() + 6) % 7; x.setDate(x.getDate() - k); return x }

export function Calendar() {
  const { appointments, patients, setBook, go } = useApp()
  const [mode, setMode] = useState<'day' | 'week'>(() => (window.innerWidth < 900 ? 'day' : 'week'))
  const [anchor, setAnchor] = useState(today)
  useEffect(() => { const f = () => { if (window.innerWidth < 900) setMode('day') }; window.addEventListener('resize', f); return () => window.removeEventListener('resize', f) }, [])

  const days = mode === 'week' ? Array.from({ length: 7 }, (_, i) => addDays(mondayOf(anchor), i)) : [anchor]
  const hours = Array.from({ length: END - START }, (_, i) => START + i)
  const shift = (n: number) => setAnchor(addDays(anchor, mode === 'week' ? n * 7 : n))
  const pat = (id: string) => patients.find((p) => p.id === id)
  const title = mode === 'week'
    ? `${days[0].toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${days[6].toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`
    : anchor.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes()
  const nowTop = ((nowMin - START * 60) / 30) * ROW

  const count = appointments.filter((a) => days.some((d) => iso(d) === a.date) && a.status !== 'no-show').length

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto"><h1 className="text-[34px] sm:text-[42px] font-bold tracking-[-0.045em] leading-none pt-2">Calendar</h1><p className="text-[13.5px] text-ink-3">{count} appointments {mode === 'week' ? 'this week' : 'on this day'}</p></div>
        <Segmented value={mode} onChange={setMode} options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }]} />
        <Button variant="primary" onClick={() => setBook({ date: iso(anchor) < TODAY ? TODAY : iso(anchor) })}><CalendarPlus size={17} />Book</Button>
      </div>
      <div className="flex items-center gap-2">
        <Button size="sm" onClick={() => setAnchor(today)}>Today</Button>
        <button type="button" aria-label="Previous" onClick={() => shift(-1)} className="w-9 h-9 rounded-lg hover:bg-ink/5 flex items-center justify-center"><ChevronLeft size={18} /></button>
        <button type="button" aria-label="Next" onClick={() => shift(1)} className="w-9 h-9 rounded-lg hover:bg-ink/5 flex items-center justify-center"><ChevronRight size={18} /></button>
        <span className="text-[15px] font-semibold">{title}</span>
      </div>

      <div className="bg-surface border border-line rounded-[24px] shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <div className={clsx(mode === 'week' ? 'min-w-[820px]' : '')}>
            <div className="grid border-b border-line sticky top-0 bg-surface z-10" style={{ gridTemplateColumns: `56px repeat(${days.length}, minmax(0,1fr))` }}>
              <div />
              {days.map((d) => {
                const isToday = iso(d) === TODAY
                return (
                  <button key={iso(d)} type="button" onClick={() => { setAnchor(d); setMode('day') }} className="py-2.5 text-center border-l border-line hover:bg-ink/[.03]">
                    <div className={clsx('text-[11.5px] font-semibold uppercase', isToday ? 'text-accent-ink' : 'text-ink-3')}>{d.toLocaleDateString('en-IN', { weekday: 'short' })}</div>
                    <div className={clsx('num text-[18px] font-semibold mx-auto w-9 h-9 rounded-full flex items-center justify-center', isToday && 'grad text-white shadow-glow')}>{d.getDate()}</div>
                  </button>
                )
              })}
            </div>
            <div className="grid relative" style={{ gridTemplateColumns: `56px repeat(${days.length}, minmax(0,1fr))` }}>
              <div className="relative">
                {hours.map((h, i) => <div key={h} className="absolute right-2 text-[11px] text-ink-3 num leading-none" style={{ top: i * ROW * 2 + (i === 0 ? 3 : -5) }}>{h > 12 ? h - 12 : h}{h >= 12 ? ' pm' : ' am'}</div>)}
              </div>
              {days.map((d) => {
                const ds = iso(d)
                const list = appointments.filter((a) => a.date === ds)
                const isToday = ds === TODAY
                return (
                  <div key={ds} className="relative border-l border-line" style={{ height: hours.length * ROW * 2 }}>
                    {hours.flatMap((h) => [0, 30].map((m) => {
                      const t = `${String(h).padStart(2, '0')}:${m ? '30' : '00'}`
                      const past = ds < TODAY
                      const lunch = h === 13 || h === 14 || h === 15
                      return (
                        <button key={t} type="button" disabled={past || lunch} aria-label={`Book ${parseIso(ds).toLocaleDateString('en-IN', { weekday: 'long' })} ${t}`}
                          onClick={() => setBook({ date: ds, time: t })}
                          className={clsx('block w-full border-t', m ? 'border-line/60 border-dashed' : 'border-line', lunch ? 'bg-[repeating-linear-gradient(135deg,rgb(var(--ink)/.05)_0_5px,transparent_5px_10px)] cursor-default' : 'hover:bg-accent/[.05]', past && 'cursor-default')}
                          style={{ height: ROW }} />
                      )
                    }))}
                    {list.map((a) => <Block key={a.id} a={a} name={pat(a.patientId)?.name ?? ''} wide={mode === 'day'} onOpen={() => go('patient', a.patientId)} />)}
                    {isToday && nowTop > 0 && nowTop < hours.length * ROW * 2 && (
                      <div className="absolute left-0 right-0 z-[5] pointer-events-none" style={{ top: nowTop }}><div className="h-0.5 bg-bad-dot" /><div className="w-2.5 h-2.5 rounded-full bg-bad-dot -mt-[6px] -ml-[5px]" /></div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
      <p className="text-[12.5px] text-ink-3">Tap an empty slot to book. Striped hours are the clinic's lunch break, set in Settings.</p>
    </div>
  )
}

function Block({ a, name, wide, onOpen }: { a: Appointment; name: string; wide: boolean; onOpen: () => void }) {
  const [h, m] = a.time.split(':').map(Number)
  const top = (((h - START) * 60 + m) / 30) * ROW
  const height = (a.mins / 30) * ROW - 3
  const tone = a.status === 'done' ? 'bg-ink/[.05] border-ink/10 text-ink-3' : a.status === 'no-show' ? 'bg-bad-bg border-bad-dot/30 text-bad-ink line-through' : a.status === 'arrived' || a.status === 'in-session' ? 'grad text-white border-transparent shadow-glow' : 'bg-accent/10 border-accent/30 text-accent-ink'
  return (
    <button type="button" onClick={onOpen} className={clsx('absolute left-1 right-1 rounded-[10px] border px-2 py-1 transition-transform hover:scale-[1.02] hover:z-10 text-left overflow-hidden z-[4]', tone)} style={{ top: top + 1, height }}>
      <div className="text-[12px] font-semibold truncate leading-tight">{name}</div>
      <div className="text-[11px] opacity-80 truncate">{a.time}{wide ? ` · ${a.kind} · ${a.room}` : ''}</div>
    </button>
  )
}
