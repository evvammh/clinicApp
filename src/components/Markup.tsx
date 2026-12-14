// Draw on an X-ray or photo: circle, arrow, pen and labels. Saving makes a new marked-up copy; the original is kept.
import clsx from 'clsx'
import { ArrowUpRight, Circle, Loader2, Pencil, Save, Type, Undo2, X } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { useApp } from '../lib/store'
import { Button, Input } from './ui'

type Tool = 'circle' | 'arrow' | 'pen' | 'text'
type Pt = [number, number] // 0..1 of the image
type Mark = { tool: Tool; color: string; pts: Pt[]; text?: string }
const COLORS = ['#ef4444', '#facc15', '#22d3ee', '#ffffff']
const QUICK = ['Decay', 'Infection', 'Bone loss', 'Fracture', 'Root canal']

/** Draws marks onto a 2D context sized w × h (the image's own pixels, or the on-screen size). */
function paint(ctx: CanvasRenderingContext2D, marks: Mark[], w: number, h: number) {
  const lw = Math.max(3, Math.min(w, h) * 0.008)
  for (const m of marks) {
    ctx.strokeStyle = m.color; ctx.fillStyle = m.color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = lw * 1.2
    const P = m.pts.map(([x, y]) => [x * w, y * h] as const)
    if (m.tool === 'pen' && P.length > 1) { ctx.beginPath(); ctx.moveTo(...P[0]); P.slice(1).forEach((p) => ctx.lineTo(...p)); ctx.stroke() }
    if (m.tool === 'circle' && P.length > 1) {
      const [[a, b], [c, d]] = [P[0], P[P.length - 1]]
      ctx.beginPath(); ctx.ellipse((a + c) / 2, (b + d) / 2, Math.max(4, Math.abs(c - a) / 2), Math.max(4, Math.abs(d - b) / 2), 0, 0, Math.PI * 2); ctx.stroke()
    }
    if (m.tool === 'arrow' && P.length > 1) {
      const [[a, b], [c, d]] = [P[0], P[P.length - 1]], ang = Math.atan2(d - b, c - a), head = lw * 5
      ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(c, d); ctx.lineTo(c - head * Math.cos(ang - 0.45), d - head * Math.sin(ang - 0.45)); ctx.lineTo(c - head * Math.cos(ang + 0.45), d - head * Math.sin(ang + 0.45)); ctx.closePath(); ctx.fill()
    }
    if (m.tool === 'text' && m.text) {
      const fs = Math.max(16, Math.min(w, h) * 0.045)
      ctx.font = `700 ${fs}px Geist, system-ui, sans-serif`; ctx.textBaseline = 'middle'
      const tw = ctx.measureText(m.text).width, [x, y] = P[0], pad = fs * 0.35
      ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(0,0,0,.6)'
      ctx.beginPath(); ctx.roundRect(x - pad, y - fs * 0.65, tw + pad * 2, fs * 1.3, fs * 0.3); ctx.fill()
      ctx.fillStyle = m.color; ctx.fillText(m.text, x, y)
    }
  }
}

export function Markup({ src, name, onClose, onSave }: { src: string; name: string; onClose: () => void; onSave: (file: File) => Promise<void> }) {
  const toast = useApp((s) => s.toast)
  const img = useRef<HTMLImageElement>(null)
  const cv = useRef<HTMLCanvasElement>(null)
  const [marks, setMarks] = useState<Mark[]>([])
  const [draft, setDraft] = useState<Mark | null>(null)
  const [tool, setTool] = useState<Tool>('circle')
  const [color, setColor] = useState(COLORS[0])
  const [label, setLabel] = useState('Decay')
  const [busy, setBusy] = useState(false)
  const [, setTick] = useState(0)

  // Keep the overlay canvas the same size as the image on screen, and redraw
  useEffect(() => {
    const c = cv.current, i = img.current
    if (!c || !i || !i.clientWidth) return
    const dpr = window.devicePixelRatio || 1
    c.width = i.clientWidth * dpr; c.height = i.clientHeight * dpr
    const ctx = c.getContext('2d')!
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, c.width, c.height)
    paint(ctx, draft ? [...marks, draft] : marks, i.clientWidth, i.clientHeight)
  })
  useEffect(() => { const r = () => setTick((n) => n + 1); window.addEventListener('resize', r); return () => window.removeEventListener('resize', r) }, [])

  const at = (e: PointerEvent): Pt => { const r = cv.current!.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))] }
  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    if (tool === 'text') { if (label.trim()) setMarks([...marks, { tool, color, pts: [at(e)], text: label.trim().slice(0, 40) }]); return }
    setDraft({ tool, color, pts: [at(e)] })
  }
  const move = (e: PointerEvent<HTMLCanvasElement>) => { if (draft) setDraft({ ...draft, pts: draft.tool === 'pen' ? [...draft.pts, at(e)] : [draft.pts[0], at(e)] }) }
  const up = () => { if (draft && draft.pts.length > 1) setMarks([...marks, draft]); setDraft(null) }

  const save = async () => {
    const i = img.current!
    setBusy(true)
    try {
      const c = document.createElement('canvas')
      c.width = i.naturalWidth; c.height = i.naturalHeight
      const ctx = c.getContext('2d')!
      ctx.drawImage(i, 0, 0)
      paint(ctx, marks, c.width, c.height)
      const blob = await new Promise<Blob>((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error('Could not save'))), 'image/jpeg', 0.9))
      await onSave(new File([blob], `${name.replace(/\.[^.]+$/, '').replace(/ \(marked\)$/, '')} (marked).jpg`, { type: 'image/jpeg' }))
      onClose()
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not save', 'info'); setBusy(false) }
  }

  const tools: [Tool, string, typeof Circle][] = [['circle', 'Circle', Circle], ['arrow', 'Arrow', ArrowUpRight], ['pen', 'Pen', Pencil], ['text', 'Label', Type]]
  return createPortal(
    <div className="fixed inset-0 z-[75] bg-[#0b0f0e] flex flex-col" role="dialog" aria-label="Mark up image">
      <div className="flex flex-wrap items-center gap-2 p-3 text-white">
        <div className="flex gap-1 rounded-[14px] bg-white/10 p-1" role="toolbar" aria-label="Drawing tools">
          {tools.map(([k, l, I]) => <button key={k} type="button" aria-pressed={tool === k} onClick={() => setTool(k)} className={clsx('h-9 px-3 rounded-[10px] text-[13px] font-medium inline-flex items-center gap-1.5', tool === k ? 'bg-white text-black' : 'hover:bg-white/10')}><I size={15} />{l}</button>)}
        </div>
        <div className="flex gap-1.5" role="radiogroup" aria-label="Colour">
          {COLORS.map((c) => <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={`Colour ${c}`} onClick={() => setColor(c)} className={clsx('w-8 h-8 rounded-full border-2', color === c ? 'border-white scale-110' : 'border-white/30')} style={{ background: c }} />)}
        </div>
        {tool === 'text' && (
          <div className="flex flex-wrap items-center gap-1.5">
            <Input aria-label="Label text" value={label} onChange={(e) => setLabel(e.target.value)} className="!h-9 !w-[150px] !bg-white/10 !text-white !border-white/20" />
            {QUICK.map((q) => <button key={q} type="button" onClick={() => setLabel(q)} className={clsx('h-8 px-2.5 rounded-full text-[12px]', label === q ? 'bg-white text-black' : 'bg-white/10 hover:bg-white/20')}>{q}</button>)}
          </div>
        )}
        <div className="ml-auto flex gap-2">
          <Button size="sm" onClick={() => setMarks(marks.slice(0, -1))} disabled={!marks.length}><Undo2 size={15} />Undo</Button>
          <Button size="sm" variant="primary" onClick={() => void save()} disabled={!marks.length || busy}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}Save copy</Button>
          <button type="button" aria-label="Close" onClick={onClose} className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center"><X size={18} /></button>
        </div>
      </div>
      <div className="flex-1 min-h-0 flex items-center justify-center p-3">
        <div className="relative max-w-full max-h-full">
          <img ref={img} src={src} alt={name} onLoad={() => setTick((n) => n + 1)} className="block max-w-full max-h-[calc(100vh-110px)] select-none" draggable={false} />
          <canvas ref={cv} aria-label="Drawing area" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className="absolute inset-0 w-full h-full touch-none cursor-crosshair" />
        </div>
      </div>
      <p className="text-center text-white/60 text-[12.5px] pb-3">{tool === 'text' ? 'Tap the image to place the label.' : 'Drag on the image to draw.'} Saving keeps the original and adds a marked copy.</p>
    </div>,
    document.body,
  )
}
