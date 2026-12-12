import { ExerciseFigure } from '../components/Figure'
import { EXERCISES } from '../lib/data'

/** Developer view (?figures): every exercise at its start and end pose. */
export function FigureSheet() {
  return (
    <div className="p-6 grid grid-cols-3 gap-4 bg-surface">
      {EXERCISES.map((e) => (
        <div key={e.id} className="border border-line rounded-xl p-2">
          <div className="text-[12px] font-semibold">{e.name} <span className="text-ink-3">({e.id})</span></div>
          <div className="flex"><ExerciseFigure id={e.id} frame="a" size={180} /><ExerciseFigure id={e.id} frame="b" size={180} /></div>
        </div>
      ))}
    </div>
  )
}
