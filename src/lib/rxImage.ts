// A phone photo of a handwritten prescription, made to look scanned: find the paper, straighten it,
// make the paper white and the ink crisp. Everything runs in the browser; nothing leaves the
// device until the doctor taps Save.

export type Pt = { x: number; y: number }
export type Quad = [Pt, Pt, Pt, Pt] // top-left, top-right, bottom-right, bottom-left

const MAX_SRC = 2400 // longest side kept from the camera photo
const OUT_LONG = 1600 // longest side of the saved page

/** Reads a picked or captured photo into a canvas, turned the right way up and at most 2400 px. */
export async function photoToCanvas(file: Blob): Promise<HTMLCanvasElement> {
  let bmp: ImageBitmap | HTMLImageElement
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    const url = URL.createObjectURL(file)
    try {
      bmp = await new Promise<HTMLImageElement>((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error('Could not read that photo. Try again, or use a JPG or PNG.')); i.src = url })
    } finally { setTimeout(() => URL.revokeObjectURL(url), 1000) }
  }
  const w0 = 'naturalWidth' in bmp ? bmp.naturalWidth : bmp.width
  const h0 = 'naturalHeight' in bmp ? bmp.naturalHeight : bmp.height
  const k = Math.min(1, MAX_SRC / Math.max(w0, h0))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k))
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  if ('close' in bmp) bmp.close()
  return c
}

export function rotate90(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = src.height; c.height = src.width
  const g = c.getContext('2d')!; g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(src, 0, 0)
  return c
}

/** Best guess of where the paper is: the largest bright, low-colour patch, and its four corners. */
export function findPaper(src: HTMLCanvasElement): Quad {
  const W = src.width, H = src.height
  const k = 320 / Math.max(W, H)
  const w = Math.max(8, Math.round(W * k)), h = Math.max(8, Math.round(H * k))
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(src, 0, 0, w, h)
  const px = g.getImageData(0, 0, w, h).data
  const n = w * h
  const score = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    const r = px[i * 4], gg = px[i * 4 + 1], b = px[i * 4 + 2]
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b)
    // Paper: bright and nearly grey. Wood, cloth and skin are darker or more coloured.
    score[i] = Math.max(0, Math.min(255, mx - (mx - mn) * 1.2))
  }
  // Otsu threshold on the score
  const hist = new Array(256).fill(0); for (let i = 0; i < n; i++) hist[score[i]]++
  let sum = 0; for (let v = 0; v < 256; v++) sum += v * hist[v]
  let sumB = 0, wB = 0, best = 0, t = 160
  for (let v = 0; v < 256; v++) {
    wB += hist[v]; if (!wB) continue
    const wF = n - wB; if (!wF) break
    sumB += v * hist[v]
    const mB = sumB / wB, mF = (sum - sumB) / wF, between = wB * wF * (mB - mF) ** 2
    if (between > best) { best = between; t = v }
  }
  const mask = new Uint8Array(n); for (let i = 0; i < n; i++) mask[i] = score[i] > t ? 1 : 0
  // Largest connected bright patch
  const label = new Int32Array(n).fill(-1); const stack = new Int32Array(n)
  let bestId = -1, bestSize = 0
  for (let i = 0; i < n; i++) {
    if (!mask[i] || label[i] >= 0) continue
    let sp = 0, size = 0; stack[sp++] = i; label[i] = i
    while (sp) {
      const j = stack[--sp]; size++
      const x = j % w, y = (j / w) | 0
      if (x > 0 && mask[j - 1] && label[j - 1] < 0) { label[j - 1] = i; stack[sp++] = j - 1 }
      if (x < w - 1 && mask[j + 1] && label[j + 1] < 0) { label[j + 1] = i; stack[sp++] = j + 1 }
      if (y > 0 && mask[j - w] && label[j - w] < 0) { label[j - w] = i; stack[sp++] = j - w }
      if (y < h - 1 && mask[j + w] && label[j + w] < 0) { label[j + w] = i; stack[sp++] = j + w }
    }
    if (size > bestSize) { bestSize = size; bestId = i }
  }
  const inset = (f: number): Quad => [{ x: W * f, y: H * f }, { x: W * (1 - f), y: H * f }, { x: W * (1 - f), y: H * (1 - f) }, { x: W * f, y: H * (1 - f) }]
  // Too small to be the page, or the page fills the whole photo: start from a gentle inset instead
  if (bestId < 0 || bestSize < n * 0.12 || bestSize > n * 0.97) return inset(0.03)
  let tl = 0, tr = 0, br = 0, bl = 0
  let vTl = Infinity, vTr = -Infinity, vBr = -Infinity, vBl = Infinity
  for (let i = 0; i < n; i++) {
    if (label[i] !== bestId) continue
    const x = i % w, y = (i / w) | 0
    if (x + y < vTl) { vTl = x + y; tl = i }
    if (x - y > vTr) { vTr = x - y; tr = i }
    if (x + y > vBr) { vBr = x + y; br = i }
    if (x - y < vBl) { vBl = x - y; bl = i }
  }
  const P = (i: number): Pt => ({ x: Math.min(W, Math.max(0, ((i % w) + 0.5) / k)), y: Math.min(H, Math.max(0, (((i / w) | 0) + 0.5) / k)) })
  const q: Quad = [P(tl), P(tr), P(br), P(bl)]
  // A sliver, not a page: fall back
  const area = Math.abs(polyArea(q))
  return area < W * H * 0.1 ? inset(0.03) : q
}

function polyArea(q: Quad) {
  let a = 0
  for (let i = 0; i < 4; i++) { const p = q[i], r = q[(i + 1) % 4]; a += p.x * r.y - r.x * p.y }
  return a / 2
}
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)

/** Homography taking the unit square corners (0,0),(1,0),(1,1),(0,1) to the quad. */
function squareToQuad(q: Quad) {
  const [p0, p1, p2, p3] = q
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y
  let g = 0, h = 0
  const den = dx1 * dy2 - dx2 * dy1
  if (Math.abs(den) > 1e-9) { g = (dx3 * dy2 - dx2 * dy3) / den; h = (dx1 * dy3 - dx3 * dy1) / den }
  const a = p1.x - p0.x + g * p1.x, b = p3.x - p0.x + h * p3.x, c = p0.x
  const d = p1.y - p0.y + g * p1.y, e = p3.y - p0.y + h * p3.y, f = p0.y
  return { a, b, c, d, e, f, g, h }
}

/** Straightens the paper inside the quad into a flat page. */
export function flatten(src: HTMLCanvasElement, q: Quad): HTMLCanvasElement {
  const wTop = dist(q[0], q[1]), wBot = dist(q[3], q[2]), hL = dist(q[0], q[3]), hR = dist(q[1], q[2])
  let ow = Math.max(wTop, wBot), oh = Math.max(hL, hR)
  const k = OUT_LONG / Math.max(ow, oh); ow = Math.max(50, Math.round(ow * k)); oh = Math.max(50, Math.round(oh * k))
  const sw = src.width, sh = src.height
  const sd = src.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, sw, sh).data
  const out = document.createElement('canvas'); out.width = ow; out.height = oh
  const og = out.getContext('2d')!
  const od = og.createImageData(ow, oh); const o = od.data
  const H = squareToQuad(q)
  for (let v = 0; v < oh; v++) {
    const t = (v + 0.5) / oh
    for (let u = 0; u < ow; u++) {
      const s = (u + 0.5) / ow
      const z = H.g * s + H.h * t + 1
      let x = (H.a * s + H.b * t + H.c) / z - 0.5, y = (H.d * s + H.e * t + H.f) / z - 0.5
      if (x < 0) x = 0; else if (x > sw - 1.001) x = sw - 1.001
      if (y < 0) y = 0; else if (y > sh - 1.001) y = sh - 1.001
      const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0
      const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4
      const oi = (v * ow + u) * 4
      for (let ch = 0; ch < 3; ch++) {
        const top = sd[i00 + ch] + (sd[i10 + ch] - sd[i00 + ch]) * fx
        const bot = sd[i01 + ch] + (sd[i11 + ch] - sd[i01 + ch]) * fx
        o[oi + ch] = top + (bot - top) * fy
      }
      o[oi + 3] = 255
    }
  }
  og.putImageData(od, 0, 0)
  return out
}

/**
 * Makes the paper white and the writing crisp, keeping the ink's colour (blue stays blue).
 * Shadows and uneven light are evened out by dividing by an estimate of the bare paper.
 */
export function whiten(src: HTMLCanvasElement): HTMLCanvasElement {
  const w = src.width, h = src.height
  const d = src.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h)
  const px = d.data
  // Paper brightness on a coarse grid: the brightest values in each cell (ink is thin and dark)
  const cell = Math.max(12, Math.round(Math.max(w, h) / 48))
  const gw = Math.ceil(w / cell), gh = Math.ceil(h / cell)
  const grid = new Float32Array(gw * gh)
  const hist = new Uint32Array(256)
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    hist.fill(0); let cnt = 0
    for (let y = gy * cell; y < Math.min(h, (gy + 1) * cell); y += 2) for (let x = gx * cell; x < Math.min(w, (gx + 1) * cell); x += 2) {
      const i = (y * w + x) * 4; hist[Math.max(px[i], px[i + 1], px[i + 2])]++; cnt++
    }
    let acc = 0, v = 255; for (; v > 0; v--) { acc += hist[v]; if (acc >= cnt * 0.1) break }
    grid[gy * gw + gx] = Math.max(60, v)
  }
  // Smooth the grid twice (3x3 mean) so the estimate has no seams
  for (let pass = 0; pass < 2; pass++) {
    const copy = grid.slice()
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
      let s = 0, c = 0
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = gy + dy, xx = gx + dx; if (yy >= 0 && yy < gh && xx >= 0 && xx < gw) { s += copy[yy * gw + xx]; c++ } }
      grid[gy * gw + gx] = s / c
    }
  }
  const lo = 55, hi = 222, span = hi - lo
  for (let y = 0; y < h; y++) {
    const gyf = Math.min(gh - 1, Math.max(0, y / cell - 0.5)), gy0 = gyf | 0, gy1 = Math.min(gh - 1, gy0 + 1), fy = gyf - gy0
    for (let x = 0; x < w; x++) {
      const gxf = Math.min(gw - 1, Math.max(0, x / cell - 0.5)), gx0 = gxf | 0, gx1 = Math.min(gw - 1, gx0 + 1), fx = gxf - gx0
      const a = grid[gy0 * gw + gx0] + (grid[gy0 * gw + gx1] - grid[gy0 * gw + gx0]) * fx
      const b = grid[gy1 * gw + gx0] + (grid[gy1 * gw + gx1] - grid[gy1 * gw + gx0]) * fx
      const bg = a + (b - a) * fy
      const i = (y * w + x) * 4
      for (let ch = 0; ch < 3; ch++) {
        const v = (px[i + ch] / bg) * 255
        const l = ((v - lo) * 255) / span
        px[i + ch] = l <= 0 ? 0 : l >= 255 ? 255 : l
      }
    }
  }
  const out = document.createElement('canvas'); out.width = w; out.height = h
  out.getContext('2d')!.putImageData(d, 0, 0)
  return out
}

export const canvasToJpeg = (c: HTMLCanvasElement, q = 0.82) =>
  new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error('Could not prepare the photo.'))), 'image/jpeg', q))
