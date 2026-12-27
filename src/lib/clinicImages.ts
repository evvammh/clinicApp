// The clinic's signature and payment QR: cleaned up in the browser, kept on the server beside
// the clinic (only a version number sits in the clinic settings), shown on printouts and at checkout.
export type ClinicImage = 'signature' | 'payqr' | 'logo'

const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error('Could not read that image.')); i.src = src })
const toBlob = (c: HTMLCanvasElement, type = 'image/png', q?: number) => new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error('Could not prepare the image.'))), type, q))
export const blobToDataUrl = (b: Blob) => new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(b) })

/**
 * A photo of a signature on paper, or a drawn one: paper turns transparent, ink turns a clean
 * dark blue, and the picture is cropped to the ink. Returns a PNG.
 */
export async function cleanSignature(src: string | HTMLCanvasElement): Promise<Blob> {
  let w: number, h: number
  const c = document.createElement('canvas')
  const g = c.getContext('2d', { willReadFrequently: true })!
  if (typeof src === 'string') {
    const img = await loadImage(src)
    const scale = Math.min(1, 1400 / img.naturalWidth)
    w = c.width = Math.round(img.naturalWidth * scale); h = c.height = Math.round(img.naturalHeight * scale)
    g.drawImage(img, 0, 0, w, h)
  } else {
    w = c.width = src.width; h = c.height = src.height
    g.drawImage(src, 0, 0)
  }
  const d = g.getImageData(0, 0, w, h)
  const px = d.data
  // Paper brightness: take a bright percentile, so shadows on a phone photo still count as paper
  const lum = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) {
    const a = px[i * 4 + 3]
    lum[i] = a < 10 ? 255 : Math.round(0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2])
  }
  const hist = new Array(256).fill(0); for (const v of lum) hist[v]++
  let acc = 0, paper = 255
  for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > w * h * 0.5) { paper = v; break } }
  const lo = Math.max(0, paper - 110), hi = Math.max(lo + 10, paper - 35)
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, v = lum[i]
    const alpha = v <= lo ? 255 : v >= hi ? 0 : Math.round((255 * (hi - v)) / (hi - lo))
    px[i * 4] = 18; px[i * 4 + 1] = 34; px[i * 4 + 2] = 86; px[i * 4 + 3] = alpha
    if (alpha > 60) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  }
  if (x1 < 0) throw new Error('No signature found in that image. Try a darker pen on plain white paper.')
  g.putImageData(d, 0, 0)
  const pad = 8
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad)
  // Crop, and keep it small: 600 px wide at most
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1, k = Math.min(1, 600 / cw)
  const out = document.createElement('canvas'); out.width = Math.round(cw * k); out.height = Math.round(ch * k)
  out.getContext('2d')!.drawImage(c, x0, y0, cw, ch, 0, 0, out.width, out.height)
  return toBlob(out)
}

/** A payment QR (screenshot or photo): resized to 700 px at most, kept sharp. */
export async function prepareQr(src: string): Promise<Blob> {
  const img = await loadImage(src)
  const k = Math.min(1, 700 / Math.max(img.naturalWidth, img.naturalHeight))
  const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k)
  const g = c.getContext('2d')!; g.imageSmoothingEnabled = k < 1; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height)
  const png = await toBlob(c)
  return png.size < 380_000 ? png : toBlob(c, 'image/jpeg', 0.9)
}

/** A logo (any shape): trimmed of empty edges, 600 px at most, transparency kept where it fits. */
export async function prepareLogo(src: string): Promise<Blob> {
  const img = await loadImage(src)
  const k0 = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight))
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k0)); c.height = Math.max(1, Math.round(img.naturalHeight * k0))
  const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(img, 0, 0, c.width, c.height)
  // Trim plain margins (transparent, or the same colour as the corner) so the logo sits tight on the page
  const d = g.getImageData(0, 0, c.width, c.height).data
  const [r0, g0, b0, a0] = [d[0], d[1], d[2], d[3]]
  const plain = (i: number) => (a0 < 20 ? d[i + 3] < 20 : Math.abs(d[i] - r0) + Math.abs(d[i + 1] - g0) + Math.abs(d[i + 2] - b0) < 30 && d[i + 3] > 200)
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (!plain((y * c.width + x) * 4)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  if (x1 < 0) { x0 = 0; y0 = 0; x1 = c.width - 1; y1 = c.height - 1 }
  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.04)
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(c.width - 1, x1 + pad); y1 = Math.min(c.height - 1, y1 + pad)
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1, k = Math.min(1, 600 / Math.max(cw, ch))
  const out = document.createElement('canvas'); out.width = Math.round(cw * k); out.height = Math.round(ch * k)
  out.getContext('2d')!.drawImage(c, x0, y0, cw, ch, 0, 0, out.width, out.height)
  const png = await toBlob(out)
  if (png.size < 380_000) return png
  const webp = await toBlob(out, 'image/webp', 0.9)
  return webp.type === 'image/webp' && webp.size < 380_000 ? webp : toBlob(out, 'image/jpeg', 0.88)
}

export async function saveClinicImage(kind: ClinicImage, blob: Blob): Promise<number> {
  const r = await fetch(`/api/clinic/image/${kind}`, { method: 'PUT', body: blob, headers: { 'Content-Type': blob.type, 'X-Sahaj': '1' }, credentials: 'same-origin' })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error ?? 'Could not save the image.')
  return j.v as number
}
export async function removeClinicImage(kind: ClinicImage) {
  const r = await fetch(`/api/clinic/image/${kind}`, { method: 'DELETE', headers: { 'X-Sahaj': '1' }, credentials: 'same-origin' })
  if (!r.ok) throw new Error('Could not remove the image.')
}
