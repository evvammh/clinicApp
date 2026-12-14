import { FileText, ImagePlus, Loader2, PenLine, Trash2, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useApp, useRole, type FileMeta } from '../lib/store'
import { Button, Card, Empty, Modal } from './ui'
import { Markup } from './Markup'

/** Make phone photos smaller before upload: longest side 2000px, JPEG. PDFs pass through. */
async function prepare(file: File): Promise<{ blob: Blob; type: string; name: string }> {
  if (!file.type.startsWith('image/') || file.type === 'image/heic') return { blob: file, type: file.type || 'application/octet-stream', name: file.name }
  try {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height))
    if (scale === 1 && file.size < 1.5e6) return { blob: file, type: file.type, name: file.name }
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale)
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.85))
    return { blob, type: 'image/jpeg', name: file.name.replace(/\.[^.]+$/, '') + '.jpg' }
  } catch { return { blob: file, type: file.type, name: file.name } }
}

const kb = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`)

export function PatientFiles({ patientId, patientName }: { patientId: string; patientName: string }) {
  const { files, addFile, removeFile, toast, mode, offline } = useApp()
  const { desk } = useRole()
  const mine = files.filter((f) => f.patientId === patientId)
  const [busy, setBusy] = useState(0)
  const [drag, setDrag] = useState(false)
  const [view, setView] = useState<FileMeta | null>(null)
  const [del, setDel] = useState<FileMeta | null>(null)
  const [mark, setMark] = useState<FileMeta | null>(null)
  const input = useRef<HTMLInputElement>(null)

  const upload = async (list: FileList | File[]) => {
    if (useApp.getState().blocked()) return
    if (mode !== 'app') { toast(`${list.length} file${list.length > 1 ? 's' : ''} added to ${patientName.split(' ')[0]}'s record`); return }
    if (offline || !navigator.onLine) { toast('Files need an internet connection. Try again when you are online.', 'info'); return }
    for (const f of Array.from(list)) {
      setBusy((n) => n + 1)
      try {
        const { blob, type, name } = await prepare(f)
        const res = await fetch(`/api/files?patientId=${encodeURIComponent(patientId)}&name=${encodeURIComponent(name)}`, { method: 'POST', headers: { 'X-Sahaj': '1', 'Content-Type': type }, body: blob, credentials: 'same-origin' })
        const j = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(j.error ?? 'Upload failed')
        addFile(j as FileMeta)
      } catch (e) { toast(e instanceof Error ? e.message : 'Upload failed', 'info') }
      setBusy((n) => n - 1)
    }
  }

  const remove = async (f: FileMeta) => {
    setDel(null)
    try {
      const res = await fetch(`/api/files/${f.id}`, { method: 'DELETE', headers: { 'X-Sahaj': '1' }, credentials: 'same-origin' })
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'Could not delete')
      removeFile(f.id); toast('File deleted')
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not delete', 'info') }
  }

  return (
    <Card>
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files.length) void upload(e.dataTransfer.files) }}
        className={`flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-[18px] p-8 text-center transition-colors ${drag ? 'border-accent bg-accent/[.05]' : 'border-line-2'}`}>
        {busy ? <Loader2 size={26} className="text-accent animate-spin" /> : <ImagePlus size={26} className="text-accent" />}
        <span className="font-semibold">{busy ? `Uploading ${busy} file${busy > 1 ? 's' : ''}…` : 'Add X-ray, MRI report or photo'}</span>
        <span className="text-[13px] text-ink-3">Drop files here, or take a photo with your phone. JPG, PNG or PDF, up to 10 MB.</span>
        <div className="flex gap-2 mt-2">
          <Button size="sm" variant="primary" onClick={() => input.current?.click()}>Choose files</Button>
        </div>
        <input ref={input} type="file" multiple accept="image/*,application/pdf" className="sr-only" onChange={(e) => { if (e.target.files?.length) void upload(e.target.files); e.target.value = '' }} />
      </div>

      {mine.length === 0 ? (
        mode === 'app' && <div className="mt-2"><Empty icon={<FileText size={22} />} title="No files yet" sub="Reports the patient brings, X-rays and progress photos go here." /></div>
      ) : (
        <ul className="mt-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          <AnimatePresence initial={false}>
            {mine.map((f) => (
              <motion.li key={f.id} layout initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="group relative rounded-[16px] border border-line overflow-hidden bg-surface-2">
                <button type="button" onClick={() => f.type === 'application/pdf' ? window.open(`/api/files/${f.id}`, '_blank', 'noopener') : setView(f)} className="block w-full text-left">
                  <div className="aspect-[4/3] bg-ink/[.04] flex items-center justify-center overflow-hidden">
                    {f.type.startsWith('image/') && f.type !== 'image/heic'
                      ? <img src={`/api/files/${f.id}`} alt={f.name} loading="lazy" className="w-full h-full object-cover" />
                      : <FileText size={34} className="text-ink-3" />}
                  </div>
                  <div className="p-2.5"><div className="text-[12.5px] font-semibold truncate">{f.name}</div><div className="text-[11.5px] text-ink-3">{new Date(f.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} · {kb(f.size)}</div></div>
                </button>
                {!desk && <button type="button" aria-label={`Delete ${f.name}`} onClick={() => setDel(f)} className="absolute right-2 top-2 w-8 h-8 rounded-full bg-surface/90 shadow-card text-ink-3 hover:text-bad-ink flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100"><Trash2 size={15} /></button>}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      {createPortal(<AnimatePresence>
        {view && (
          <motion.div className="fixed inset-0 z-[70] bg-black/85 flex items-center justify-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setView(null)}>
            <img src={`/api/files/${view.id}`} alt={view.name} className="max-w-full max-h-full rounded-lg" />
            <div className="absolute right-4 top-4 flex gap-2">
              {!desk && mode === 'app' && <button type="button" onClick={(e) => { e.stopPropagation(); setMark(view); setView(null) }} className="h-11 px-4 rounded-full bg-white text-black font-semibold text-[14px] flex items-center gap-2"><PenLine size={17} />Mark up</button>}
              <button type="button" aria-label="Close" className="w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center"><X size={20} /></button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>, document.body)}
      {mark && <Markup src={`/api/files/${mark.id}`} name={mark.name} onClose={() => setMark(null)} onSave={async (f) => { await upload([f]); toast('Marked copy saved; the original is kept') }} />}
      <Modal open={!!del} onClose={() => setDel(null)} title="Delete this file?" footer={<><Button onClick={() => setDel(null)}>Keep</Button><Button variant="danger" onClick={() => del && void remove(del)}>Delete</Button></>}>
        <p className="text-[14px] text-ink-2">{del?.name} will be removed from {patientName}'s record. This can't be undone.</p>
      </Modal>
    </Card>
  )
}
