// Small helpers shared by every screen. Ported from the legacy single-file app.

export function generateId() {
  return 'w_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8)
}

export function todayStr(d = new Date()) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
}

// Identity of a student inside a class: trimmed, case-insensitive name.
export function studentKey(name) {
  return (name || '').trim().toLowerCase()
}

export function initials(name) {
  const s = (name == null ? '' : String(name)).trim()
  if (!s) return ''
  return s.split(' ').filter(Boolean).map((p) => p[0]).join('').toUpperCase().slice(0, 2)
}

export function shuffleArray(arr) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function pickRandom(arr, n) {
  return shuffleArray(arr).slice(0, n)
}

// "Unit 2" sorts before "Unit 10"; names without a number go last.
export function unitSortKey(name) {
  const m = String(name || '').match(/(\d+(?:\.\d+)?)/)
  return m ? parseFloat(m[1]) : Infinity
}

export function sortUnitsNaturally(list) {
  return [...list].sort((a, b) => {
    const ka = unitSortKey(a.name)
    const kb = unitSortKey(b.name)
    if (ka !== kb) return ka - kb
    return String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true, sensitivity: 'base' })
  })
}

// Units the teacher dragged into a custom order keep it (`order`); the rest
// fall back to natural sort. Fixes the legacy bug where drag order was lost.
export function sortUnits(list) {
  if (list.some((u) => typeof u.order === 'number')) {
    return [...list].sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || unitSortKey(a.name) - unitSortKey(b.name))
  }
  return sortUnitsNaturally(list)
}

export function slugForFilename(s) {
  return String(s || 'lexigo').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'lexigo'
}

export function downloadJsonFile(filename, data) {
  downloadBlob(filename, new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
}

export function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(file)
  })
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    let ok = false
    try { ok = document.execCommand('copy') } catch { ok = false }
    ta.remove()
    return ok
  }
}
