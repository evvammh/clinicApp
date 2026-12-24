// Patient files (X-rays, MRI reports, photos). Stored in Workers KV for the pilot;
// swap the three calls below for an R2 bucket when R2 is enabled on the account.
import { audit, json, readJson, type Env, type Session } from './util'

/** What the file is, e.g. "MRI · Lumbar spine". */
const cleanLabel = (v: unknown) => String(v ?? '').replace(/[^\p{L}\p{N} .,·&/()+'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 60)

const MAX = 10 * 1024 * 1024
const TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])

export async function uploadFile(req: Request, env: Env, s: Session, url: URL) {
  const patientId = (url.searchParams.get('patientId') ?? '').slice(0, 80)
  const name = (url.searchParams.get('name') ?? 'file').replace(/[^\p{L}\p{N} ._()-]/gu, '').slice(0, 120) || 'file'
  const type = (req.headers.get('Content-Type') ?? '').split(';')[0].trim()
  if (!patientId) return json({ error: 'Missing patient.' }, 400)
  if (!TYPES.has(type)) return json({ error: 'Upload a photo (JPG, PNG, WebP) or a PDF.' }, 415)
  const owns = await env.DB.prepare(`SELECT 1 FROM records WHERE clinic_id = ? AND kind = 'patient' AND id = ? AND deleted = 0`).bind(s.clinicId, patientId).first()
  if (!owns) return json({ error: 'Patient not found.' }, 404)
  const body = await req.arrayBuffer()
  if (body.byteLength === 0) return json({ error: 'The file is empty.' }, 400)
  if (body.byteLength > MAX) return json({ error: 'Files can be up to 10 MB.' }, 413)

  const id = 'f_' + crypto.randomUUID().replace(/-/g, '').slice(0, 16)
  await env.FILES.put(`${s.clinicId}/${id}`, body, { metadata: { type, name } })
  const label = cleanLabel(url.searchParams.get('label'))
  const meta = { id, patientId, name, type, size: body.byteLength, at: new Date().toISOString(), by: s.name, ...(label ? { label } : {}), ...(url.searchParams.get('rx') === '1' ? { rx: true } : {}) }
  await env.DB.prepare(`INSERT INTO records (clinic_id, kind, id, data, updated_by) VALUES (?, 'file', ?, ?, ?)`).bind(s.clinicId, id, JSON.stringify(meta), s.userId).run()
  await audit(env, s, 'upload', 'file', id)
  return json(meta)
}

export async function readFile(env: Env, s: Session, id: string) {
  const meta = await env.DB.prepare(`SELECT data FROM records WHERE clinic_id = ? AND kind = 'file' AND id = ? AND deleted = 0`).bind(s.clinicId, id).first<{ data: string }>()
  if (!meta) return json({ error: 'File not found.' }, 404)
  const m = JSON.parse(meta.data) as { type: string; name: string }
  const body = await env.FILES.get(`${s.clinicId}/${id}`, 'arrayBuffer')
  if (!body) return json({ error: 'File not found.' }, 404)
  await audit(env, s, 'view', 'file', id)
  return new Response(body, {
    headers: {
      'Content-Type': m.type,
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(m.name)}`,
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

export async function deleteFile(env: Env, s: Session, id: string) {
  if (s.role === 'desk') return json({ error: 'Only the clinic owner or a physiotherapist can delete files.' }, 403)
  await env.FILES.delete(`${s.clinicId}/${id}`)
  await env.DB.prepare(`UPDATE records SET deleted = 1, updated_at = datetime('now'), updated_by = ? WHERE clinic_id = ? AND kind = 'file' AND id = ?`).bind(s.userId, s.clinicId, id).run()
  await audit(env, s, 'delete', 'file', id)
  return json({ ok: true })
}

export async function labelFile(req: Request, env: Env, s: Session, id: string) {
  const row = await env.DB.prepare(`SELECT data FROM records WHERE clinic_id = ? AND kind = 'file' AND id = ? AND deleted = 0`).bind(s.clinicId, id).first<{ data: string }>()
  if (!row) return json({ error: 'File not found.' }, 404)
  const body = await readJson(req)
  const label = cleanLabel(body?.label)
  const meta = { ...JSON.parse(row.data) }
  if (label) meta.label = label
  else delete meta.label
  await env.DB.prepare(`UPDATE records SET data = ?, updated_at = datetime('now'), updated_by = ? WHERE clinic_id = ? AND kind = 'file' AND id = ?`).bind(JSON.stringify(meta), s.userId, s.clinicId, id).run()
  await audit(env, s, 'update', 'file', id)
  return json(meta)
}
