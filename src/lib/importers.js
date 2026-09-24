import { generateId } from './util'

/*
  Vocabulary import / export helpers (legacy 5700-5857, 6305-6563,
  12731-12870). Everything here is pure: no stores, no DOM, so it is shared by
  the Library, Create Package, the multi-unit generator and the community
  library, and it is unit-tested in importers.test.js.
*/

/* ---------- Word shape ---------- */

// Accepts both the Kids field names (word/uzb) and the Teens/Adult AI prompt's
// names (english/uzbek). Returns a clean Word or null.
export function normalizeImportedWordItem(it) {
  if (!it || typeof it !== 'object') return null
  const wordVal = (it.word != null && String(it.word).trim()) ? it.word : it.english
  if (!wordVal || !String(wordVal).trim()) return null
  const uzbVal = (it.uzb != null && String(it.uzb).trim()) ? it.uzb : it.uzbek
  const out = {
    id: generateId(),
    word: String(wordVal).trim(),
    uzb: uzbVal ? String(uzbVal).trim() : '',
    emoji: it.emoji ? String(it.emoji).trim() : '💬',
    examples: Array.isArray(it.examples) ? it.examples.map((e) => String(e).trim()).filter(Boolean) : [],
  }
  // Optional Teens/Adult enrichment — kept only when present, so old simple
  // vocabulary keeps working unchanged and missing fields are simply hidden.
  if (it.examples && !Array.isArray(it.examples) && typeof it.examples === 'object') {
    const lv = it.examples
    const ex = {}
    if (lv.easy) ex.easy = String(lv.easy).trim()
    if (lv.normal) ex.normal = String(lv.normal).trim()
    if (lv.hard) ex.hard = String(lv.hard).trim()
    if (Object.keys(ex).length) out.examples = ex
  }
  if (it.pronunciation) out.pronunciation = String(it.pronunciation).trim()
  if (it.partOfSpeech) out.partOfSpeech = String(it.partOfSpeech).trim()
  if (it.level) out.level = String(it.level).trim()
  if (Array.isArray(it.collocations)) {
    const c = it.collocations.map((s) => String(s).trim()).filter(Boolean)
    if (c.length) out.collocations = c
  }
  if (Array.isArray(it.synonyms)) {
    const sy = it.synonyms.map((x) => String(x).trim()).filter(Boolean)
    if (sy.length) out.synonyms = sy
  } else if (it.synonym) {
    const sy = [String(it.synonym).trim()].filter(Boolean)
    if (sy.length) out.synonyms = sy
  }
  return out
}

// Teens/Adult enhanced fields (legacy 6862-6884).
export function getLeveledExamples(w) {
  const src = (w && w.examples && !Array.isArray(w.examples) && typeof w.examples === 'object') ? w.examples
    : (w && w.examplesLeveled && typeof w.examplesLeveled === 'object') ? w.examplesLeveled
      : null
  if (!src) return null
  const easy = (src.easy || '').toString().trim()
  const normal = (src.normal || '').toString().trim()
  const hard = (src.hard || '').toString().trim()
  if (!easy && !normal && !hard) return null
  return { easy, normal, hard }
}
export const getCollocations = (w) => (w && Array.isArray(w.collocations) ? w.collocations.map((s) => String(s).trim()).filter(Boolean) : [])
export const getSynonyms = (w) => (w && Array.isArray(w.synonyms) ? w.synonyms.map((s) => String(s).trim()).filter(Boolean) : [])
export function hasEnhancedData(w) {
  return !!(w && (w.pronunciation || w.partOfSpeech || w.level || getCollocations(w).length || getSynonyms(w).length || getLeveledExamples(w)))
}

// Case-insensitive dedupe on the English word, first occurrence wins.
export function dedupeWords(words) {
  const seen = new Set()
  return words.filter((w) => {
    const k = w.word.toLowerCase()
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

// Words about to be stored in a unit: fresh ids and the required fields.
export function materializeWords(words, fallbackEmoji = '💬') {
  return words.map((w) => ({ ...w, id: w.id || generateId(), emoji: w.emoji || fallbackEmoji, uzb: w.uzb || '', examples: w.examples || [] }))
}

// A shareable copy of a word (no id). Enhanced fields travel along when present.
export function cleanWordForExport(w) {
  const x = { word: w.word, uzb: w.uzb || '', emoji: w.emoji || '💬', examples: w.examples || [] }
  for (const k of ['pronunciation', 'partOfSpeech', 'level', 'collocations', 'synonyms']) if (w[k] != null) x[k] = w[k]
  return x
}
export const cleanUnitForCopy = (unit) => ({ name: unit.name, words: (unit.words || []).map(cleanWordForExport) })

/* ---------- AI JSON rescue ---------- */

// Cleans formatting artifacts from JSON pasted from ChatGPT/Claude/etc.:
// code fences, prose before/after the brackets, smart quotes, trailing commas.
function cleanAiJsonBase(text) {
  let cleaned = String(text || '').trim()
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim()
  // Keep only from the first [ or { to the LAST matching ] or }.
  const firstBracket = cleaned.search(/[[{]/)
  if (firstBracket !== -1) {
    const openChar = cleaned[firstBracket]
    const closeChar = openChar === '[' ? ']' : '}'
    const lastBracket = cleaned.lastIndexOf(closeChar)
    if (lastBracket > firstBracket) cleaned = cleaned.slice(firstBracket, lastBracket + 1)
  }
  cleaned = cleaned.replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
  cleaned = cleaned.replace(/,(\s*[\]}])/g, '$1')
  return cleaned
}

// One level of visible escapes: \n, \r\n, \t, \" and \\.
function unescapeVisible(s) {
  return s.replace(/\\(r\\n|n|r|t|"|\\)/g, (m, c) => (c === 't' ? '\t' : c === '"' ? '"' : c === '\\' ? '\\' : '\n'))
}

// Also accepts AI replies pasted as a JSON *string* or with visible \n / \"
// escapes (legacy second-script fix). Well-formed JSON is returned untouched.
export function cleanAiJsonText(text) {
  const raw = String(text || '').trim()
  if (raw.startsWith('"')) {
    try {
      const inner = JSON.parse(raw)
      if (typeof inner === 'string' && /^\s*(```|[[{])/.test(inner)) return cleanAiJsonText(inner)
    } catch { /* not a JSON string literal */ }
  }
  const cleaned = cleanAiJsonBase(raw)
  const candidates = [cleaned]
  if (/\\(?:n|r|t|"|\\)/.test(cleaned)) {
    const once = unescapeVisible(cleaned)
    candidates.push(once, unescapeVisible(once))
  }
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate)
      if (typeof parsed === 'string' && /^[[{]/.test(parsed.trim())) return cleanAiJsonBase(parsed)
      return candidate
    } catch { /* try the next candidate */ }
  }
  return candidates[candidates.length - 1]
}

// Parse a JSON array out of an AI response, tolerating fences/prose.
export function parseAiJsonArray(text) {
  const cleaned = cleanAiJsonText(text)
  if (!/[[{]/.test(cleaned)) throw new Error('AI response was not valid JSON')
  let parsed
  try {
    parsed = JSON.parse(cleaned)
  } catch {
    throw new Error('Could not parse AI response as JSON')
  }
  if (!Array.isArray(parsed)) throw new Error('AI response JSON was not an array')
  return parsed
}

// JSON.parse as-is first (never alters good JSON), then the rescued version.
export function parseJsonLenient(text) {
  try { return JSON.parse(text) } catch { return JSON.parse(cleanAiJsonText(text)) }
}

// Dedupe AI {english, uzbek} items and drop empty ones (legacy 12745).
export function dedupeVocabItems(items) {
  const seen = new Set()
  const out = []
  for (const it of items || []) {
    if (!it || !it.english) continue
    const english = String(it.english).trim()
    if (!english) continue
    const key = english.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ ...it, english, uzbek: (it.uzbek || '').toString().trim() })
  }
  return out
}

export function toImportedWordItem(it) {
  const rich = normalizeImportedWordItem(it)
  const base = { id: generateId(), word: it.english, emoji: (rich && rich.emoji) || '💬', uzb: it.uzbek, examples: [] }
  // Carry any Teens/Adult enrichment the AI returned alongside english/uzbek.
  if (rich) {
    for (const k of ['pronunciation', 'partOfSpeech', 'level', 'collocations', 'synonyms']) if (rich[k] != null) base[k] = rich[k]
    if (rich.examples && (!Array.isArray(rich.examples) || rich.examples.length)) base.examples = rich.examples
  }
  return base
}

/* ---------- Word lists from JSON ---------- */

// ONE .json file -> clean word list. Accepts a plain array, {words:[...]} or
// {units:[...]} (words merged). Null when the text is not word JSON.
export function adultUnitWordsFromJsonText(text) {
  const t = String(text || '').trim()
  if (!t) return null
  let data
  try {
    data = (t.startsWith('[') || t.startsWith('```')) ? parseAiJsonArray(t) : parseJsonLenient(t)
  } catch { return null }
  if (data && !Array.isArray(data)) {
    if (Array.isArray(data.words)) data = data.words
    else if (Array.isArray(data.units)) data = data.units.flatMap((u) => (u && Array.isArray(u.words) ? u.words : []))
    else return null
  }
  return dedupeWords((Array.isArray(data) ? data : []).map(normalizeImportedWordItem).filter(Boolean))
}

// Multi-unit JSON: {"units":[{name, words}]} or a bare array of such objects
// -> [{name, words}] with normalized words, or null if not that shape.
export function parseMultiUnitJson(text) {
  let t = String(text || '').trim()
  if (!t) return null
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fence) t = fence[1].trim()
  let data
  try { data = parseJsonLenient(t) } catch { return null }
  let list = null
  if (Array.isArray(data)) {
    if (data.length && data.every((u) => u && typeof u === 'object' && Array.isArray(u.words))) list = data
  } else if (data && typeof data === 'object' && Array.isArray(data.units)) {
    list = data.units
  }
  if (!list) return null
  const out = []
  list.forEach((u, idx) => {
    if (!u || !Array.isArray(u.words)) return
    const words = dedupeWords(u.words.map(normalizeImportedWordItem).filter(Boolean))
    if (!words.length) return
    const name = String(u.name || u.unit || u.title || '').trim() || ('Unit ' + (idx + 1))
    out.push({ name, words })
  })
  return out.length ? out : null
}

// Strict LexiGo schema check used before saving/downloading AI JSON.
// Returns { ok, data, units } or { ok: false, error }.
export function validateLexigoJsonString(raw) {
  let data
  try {
    data = JSON.parse(cleanAiJsonText(raw))
  } catch (e) {
    return { ok: false, error: 'Malformed JSON: ' + e.message }
  }
  let unitList = null
  if (data && !Array.isArray(data) && Array.isArray(data.units)) unitList = data.units
  else if (Array.isArray(data)) {
    const words = data.map(normalizeImportedWordItem).filter(Boolean)
    if (!words.length) return { ok: false, error: 'The JSON array contains no valid vocabulary items.' }
    return { ok: true, data, units: [{ name: 'Imported unit', words }] }
  } else if (data && Array.isArray(data.words)) {
    unitList = [{ name: data.name || 'Imported unit', words: data.words }]
  }
  if (!unitList || !unitList.length) return { ok: false, error: 'Expected {"units":[...]} or a valid LexiGo word array.' }
  const normalized = []
  for (let i = 0; i < unitList.length; i++) {
    const u = unitList[i] || {}
    const name = String(u.name || '').trim()
    if (!name) return { ok: false, error: 'Unit ' + (i + 1) + ' has no name.' }
    if (!Array.isArray(u.words) || !u.words.length) return { ok: false, error: 'Unit "' + name + '" has no words.' }
    const words = u.words.map(normalizeImportedWordItem).filter(Boolean)
    if (!words.length) return { ok: false, error: 'Unit "' + name + '" contains no valid LexiGo words.' }
    normalized.push({ name, words })
  }
  return { ok: true, data, units: normalized }
}

/* ---------- Plain-text parsers ---------- */

// Pipes -> commas, drop "(pronunciation)", first " - " / ":" / "=" -> comma.
function splitVocabLine(line) {
  if (line.includes('|')) {
    line = line.replace(/^\|/, '').replace(/\|$/, '')
    const pipeParts = line.split('|').map((p) => p.trim()).filter(Boolean)
    if (pipeParts.length >= 1) line = pipeParts.join(', ')
  }
  line = line.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim()
  if (!line.includes(',')) line = line.replace(/\s+[-–—:=]\s+/, ', ')
  return line.split(',').map((p) => p.trim()).filter(Boolean)
}

// Best-effort local parser used when there is no API key / the AI failed
// (legacy parseImportText + pkgLocalParse). "word, emoji, uzb, ex1; ex2".
export function localParseVocab(raw) {
  const lines = String(raw || '').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
  const out = []
  for (const line of lines) {
    const parts = splitVocabLine(line)
    if (parts.length < 1) continue
    const word = parts[0].replace(/^\d+[.)\s]+/, '').trim()
    if (!word || word.length > 60) continue // headers / garbage
    let emoji = '💬'
    let uzb = ''
    let examples = []
    if (parts.length === 2) {
      uzb = parts[1]
    } else if (parts.length >= 3) {
      const maybeEmoji = parts[1]
      // eslint-disable-next-line no-control-regex
      const looksLikeEmoji = maybeEmoji.length <= 4 || (/[^\x00-\x7F]/.test(maybeEmoji) && maybeEmoji.length <= 8)
      if (looksLikeEmoji) {
        emoji = maybeEmoji || '💬'
        uzb = parts[2] || ''
        if (parts.length >= 4) examples = parts.slice(3).join(',').split(';').map((e) => e.trim()).filter(Boolean)
      } else {
        uzb = parts[1] || ''
        examples = parts.slice(2).join(',').split(';').map((e) => e.trim()).filter(Boolean)
      }
    }
    out.push({ id: generateId(), word, emoji, uzb, examples })
  }
  return dedupeWords(out)
}

// Pasted text -> words. JSON is imported directly (all fields survive);
// text that looks like JSON but is broken returns an error instead of being
// mangled by the plain-text parser.
export function parseImportText(raw) {
  const t = String(raw || '').trim()
  if (t.startsWith('[') || t.startsWith('{') || t.startsWith('```')) {
    try {
      const items = parseAiJsonArray(t).map(normalizeImportedWordItem).filter(Boolean)
      if (items.length) return { words: items, error: '' }
    } catch {
      return { words: [], error: "⚠️ That looks like JSON but isn't valid. Check for stray text before/after the [ ] brackets." }
    }
  }
  return { words: localParseVocab(t), error: '' }
}

// Plain text of one uploaded file -> words (legacy pkgWordsFromPlainText):
// English = first part, Uzbek = last part.
export function wordsFromPlainText(rawText) {
  const lines = String(rawText || '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
  const out = []
  const seen = new Set()
  for (const line of lines) {
    const parts = splitVocabLine(line)
    if (!parts.length) continue
    const english = parts[0].replace(/^[\d.)\-\s]+/, '').trim()
    const uzbek = (parts[parts.length - 1] || '').trim()
    if (!english || english.length > 100) continue
    const k = english.toLowerCase()
    if (seen.has(k)) continue
    seen.add(k)
    out.push(normalizeImportedWordItem({ word: english, uzb: parts.length > 1 ? uzbek : '', emoji: '💬', examples: [] }))
  }
  return out.filter(Boolean)
}

/* ---------- Files & names ---------- */

export function fileKey(file) {
  return [file.name, file.size, file.lastModified || 0].join('::').toLowerCase()
}

// "Unit_3-Food.json" -> "Unit 3-Food"
export function unitNameFromFileName(fileName) {
  const base = String(fileName || '').replace(/\.json$/i, '').replace(/[_]+/g, ' ').trim()
  return base || 'Imported unit'
}

// "folder/Unit_5.pdf" -> "Unit 5"
export function mgBaseName(fileName) {
  return String(fileName || '').split('/').pop().replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim() || 'Imported unit'
}

// Preview split of pasted multi-unit text: a line is a unit title when it
// starts with ##/Unit/Lesson/Mavzu/Dars/Bo'lim. -> [{name, count}]
export function mgSplitPasted(text) {
  const lines = String(text || '').split(/\r?\n/)
  const isTitle = (l) => /^\s*(#{1,3}\s*|unit\b|lesson\b|mavzu\b|dars\b|bo'?lim\b)/i.test(l.trim()) && l.trim().length > 0
  if (!lines.some(isTitle)) {
    const count = lines.filter((l) => l.trim()).length
    return count ? [{ name: 'Pasted list', count }] : []
  }
  const secs = []
  let cur = null
  for (const l of lines) {
    if (isTitle(l)) {
      cur = { name: l.trim().replace(/^#{1,3}\s*/, ''), count: 0 }
      secs.push(cur)
    } else if (l.trim()) {
      if (!cur) {
        cur = { name: 'List 1', count: 0 }
        secs.unshift(cur)
      }
      cur.count++
    }
  }
  return secs.filter((s) => s.count > 0)
}

// ONE json file -> [{name, words}] (a file may hold several units), or null.
export function unitsFromJsonFileText(fileName, text) {
  const multi = parseMultiUnitJson(text)
  if (multi && multi.length) return multi.map((u) => ({ name: multi.length > 1 ? u.name : (u.name || unitNameFromFileName(fileName)), words: u.words }))
  const words = adultUnitWordsFromJsonText(text)
  if (!words || !words.length) return null
  return [{ name: unitNameFromFileName(fileName), words }]
}

// ANY text file (json, txt, csv, pdf text...) -> [{name, words}]; throws when
// nothing usable is found (legacy multi-file branch of pkgHandleFiles).
export function unitsFromAnyFileText(fileName, rawText) {
  let fileUnits = parseMultiUnitJson(rawText)
  if (fileUnits && fileUnits.length) return fileUnits
  let words = adultUnitWordsFromJsonText(rawText)
  if (!words || !words.length) words = wordsFromPlainText(rawText)
  if (!words.length) throw new Error('No usable vocabulary found')
  return [{ name: unitNameFromFileName(fileName), words }]
}

/* ---------- Sharing units between teachers ---------- */

export function unitExportPayload(unit) {
  return {
    app: 'LexiGo',
    type: 'unit',
    exportedAt: new Date().toISOString(),
    name: unit.name,
    words: (unit.words || []).map(cleanWordForExport),
  }
}

export function unitBundlePayload(groupTypeName, units) {
  return {
    app: 'LexiGo',
    type: 'unit-bundle',
    exportedAt: new Date().toISOString(),
    groupTypeName: groupTypeName || '',
    units: units.map((u) => ({ name: u.name, words: (u.words || []).map(cleanWordForExport) })),
  }
}

// A shared file (single unit, bundle, or bare word array) -> [{name, words}]
// with normalized words, or null when it is not a LexiGo vocabulary file.
export function unitsFromShareFile(parsed) {
  if (!parsed || typeof parsed !== 'object') return null
  let list
  if (Array.isArray(parsed.units)) list = parsed.units
  else if (Array.isArray(parsed.words)) list = [parsed]
  else if (Array.isArray(parsed)) list = [{ name: 'Imported unit', words: parsed }]
  else return null
  return list.map((u) => ({
    name: String((u && u.name) || 'Imported unit').trim() || 'Imported unit',
    words: (u && Array.isArray(u.words) ? u.words : []).map(normalizeImportedWordItem).filter(Boolean),
  }))
}

// "Unit 1" -> "Unit 1 (2)" when the name is already taken (case-insensitive).
export function uniqueUnitName(name, existingNames) {
  const taken = new Set([...existingNames].map((n) => String(n).trim().toLowerCase()))
  if (!taken.has(name.toLowerCase())) return name
  let n = 2
  while (taken.has((name + ' (' + n + ')').toLowerCase())) n++
  return name + ' (' + n + ')'
}

/*
  Creates units in a group type through the workspace store (passed in so this
  module stays store-free). `list` = [{name, words}].
  Options: dedupeNames (add " (2)" when the name exists), fallbackEmoji.
  Returns the created unit records.
*/
export function addUnitsToGroup(workspace, groupTypeId, list, { dedupeNames = false, fallbackEmoji = '💬' } = {}) {
  const names = workspace.doc.units.filter((u) => u.groupTypeId === groupTypeId).map((u) => u.name)
  return list.map((u) => {
    const name = dedupeNames ? uniqueUnitName(u.name, names) : u.name
    names.push(name)
    return workspace.addUnit(groupTypeId, name, materializeWords(u.words, fallbackEmoji))
  })
}

// Adds words from pasted/uploaded JSON to an existing unit, skipping words it
// already has. Returns { ok, added, skipped, message } (legacy
// importWordsJsonIntoUnit). Mutates unit.words.
export function importWordsJsonIntoUnit(unit, jsonText) {
  let parsed
  try {
    parsed = parseJsonLenient(jsonText)
  } catch {
    return { ok: false, added: 0, skipped: 0, message: '⚠️ That is not valid JSON. Check for stray text before/after the [ ] brackets.' }
  }
  // A plain word array, a unit file ({name, words}) or a bundle ({units}: first unit).
  if (!Array.isArray(parsed)) {
    if (parsed && Array.isArray(parsed.words)) parsed = parsed.words
    else if (parsed && Array.isArray(parsed.units) && parsed.units[0] && Array.isArray(parsed.units[0].words)) parsed = parsed.units[0].words
    else return { ok: false, added: 0, skipped: 0, message: '⚠️ Expected a JSON array of words, or a unit file exported from LexiGo.' }
  }
  const existingKeys = new Set(unit.words.map((w) => w.word.trim().toLowerCase()))
  let added = 0
  let skipped = 0
  for (const it of parsed) {
    const norm = normalizeImportedWordItem(it)
    if (!norm) { skipped++; continue }
    const key = norm.word.toLowerCase()
    if (existingKeys.has(key)) { skipped++; continue }
    existingKeys.add(key)
    unit.words.push(norm)
    added++
  }
  const message = '✅ Added ' + added + ' word' + (added !== 1 ? 's' : '') + (skipped ? (', skipped ' + skipped + ' (duplicate or invalid)') : '') + '.'
  return { ok: true, added, skipped, message }
}
