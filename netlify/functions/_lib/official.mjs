import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/*
  The ready-made Word Bank packs (public/word-bank/*.json) served as official
  public lists. netlify.toml ships them with the function (included_files);
  in dev/tests they are read straight from the repo.
*/
function wordBankDir() {
  const candidates = [resolve(process.cwd(), 'public/word-bank')]
  try {
    const here = dirname(fileURLToPath(import.meta.url))
    candidates.push(resolve(here, '../../../public/word-bank'), resolve(here, '../../public/word-bank'), resolve(here, 'public/word-bank'))
  } catch { /* import.meta.url unavailable in some bundles */ }
  return candidates.find((dir) => existsSync(dir))
}

export const OFFICIAL_CREATED_AT = '2026-01-01T00:00:00.000Z'

function titleFor(base, data) {
  const m = base.match(/^(.*?)-lessons-(\d+)-(\d+)$/)
  const level = data.level || 'Word Bank'
  return m ? `${level} · Lessons ${m[2]}–${m[3]}` : level
}

let cache = null

// -> [{ id, title, description, mode, level, author, ownerId, official, units, unitCount, wordCount, createdAt, updatedAt }]
export function officialLists() {
  if (cache) return cache
  const dir = wordBankDir()
  if (!dir) return (cache = [])
  const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  cache = files.map((file) => {
    const base = file.replace(/\.json$/, '')
    const data = JSON.parse(readFileSync(resolve(dir, file), 'utf8'))
    const units = (data.units || []).map((u) => ({ name: u.name, words: u.words || [] }))
    const source = String(data.source || '').replace(/\.pdf$/i, '')
    return {
      id: `official-${base}`,
      title: titleFor(base, data),
      description: source ? `Ready-made vocabulary from ${source}.` : `Ready-made ${data.level || ''} vocabulary with examples and synonyms.`.replace('  ', ' '),
      mode: data.mode === 'adult' ? 'adult' : 'kids',
      level: data.level || '',
      author: 'LexiGo',
      ownerId: null,
      official: true,
      units,
      unitCount: units.length,
      wordCount: units.reduce((n, u) => n + u.words.length, 0),
      createdAt: OFFICIAL_CREATED_AT,
      updatedAt: OFFICIAL_CREATED_AT,
    }
  })
  return cache
}
