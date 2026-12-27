// Print one sheet (exercise sheet or prescription) on its own.
// Hiding the rest of the app with visibility still leaves its space on paper, which printed
// two blank pages before the sheet. So the sheet is copied into its own container and
// everything else is left out of the printout (see .print-root in index.css).

// The sheet may still be appearing (the app switches to the paper view first), so wait for it
// for up to 3 seconds rather than printing the whole screen.
// `name` becomes the page title while printing, which is what "Save as PDF" offers as the file name.
export function printSheet(selector = '.print-area', name?: string, waited = 0) {
  const sheet = document.querySelector<HTMLElement>(selector)
  if (!sheet) {
    if (waited < 3000) { setTimeout(() => printSheet(selector, name, waited + 100), 100); return }
    window.print(); return
  }
  document.getElementById('print-root')?.remove()
  const root = document.createElement('div')
  root.id = 'print-root'
  const copy = sheet.cloneNode(true) as HTMLElement
  // The on-screen copy may be mid-animation; the paper copy should be still and fully visible
  copy.style.transform = 'none'
  copy.style.opacity = '1'
  copy.querySelectorAll<HTMLElement>('[style*="opacity"], [style*="transform"]').forEach((el) => { el.style.opacity = '1'; el.style.transform = 'none' })
  root.appendChild(copy)
  document.body.appendChild(root)
  document.documentElement.classList.add('printing')
  const title = document.title
  if (name) document.title = fileName(name)
  const done = () => { document.documentElement.classList.remove('printing'); root.remove(); document.title = title; window.removeEventListener('afterprint', done) }
  window.addEventListener('afterprint', done)
  // Give the browser a frame to lay out the copy before the print dialog takes its snapshot
  requestAnimationFrame(() => requestAnimationFrame(() => window.print()))
}

/** A name that is safe as a file name on Windows, Mac and phones. */
export function fileName(s: string) {
  return s.replace(/[\\/:*?"<>|#%&{}$!'@`=+]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)
}

/** "26 Dec 2026", as used in file names */
export const fileDate = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
