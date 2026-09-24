import { randomBytes } from 'node:crypto'
import { allowMethods, fail, handle, json, pathParts, readJson } from './_lib/http.mjs'
import { officialLists } from './_lib/official.mjs'
import { currentUser, requireUser } from './_lib/session.mjs'
import { getStore } from './_lib/store.mjs'

const STORE = 'lexigo-lists'
const INDEX_KEY = 'lists/index.json'
const OFFICIAL_IMPORTS_KEY = 'official-imports.json'
const MAX_BYTES = 2 * 1024 * 1024
const SAMPLE_SIZE = 12

const listKey = (id) => `lists/${id}.json`
const store = () => getStore(STORE)

/* ---------- Validation ---------- */
function text(value, max) {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string' && typeof value !== 'number') return ''
  return String(value).replace(/\s+/g, ' ').trim().slice(0, max)
}

function textList(value, maxItems, maxLen) {
  const items = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,;]/) : []
  return items.map((v) => text(v, maxLen)).filter(Boolean).slice(0, maxItems)
}

function cleanExamples(value) {
  if (Array.isArray(value)) return value.map((v) => text(v, 300)).filter(Boolean).slice(0, 6)
  if (value && typeof value === 'object') {
    const out = {}
    for (const level of ['easy', 'normal', 'hard']) {
      const v = text(value[level], 300)
      if (v) out[level] = v
    }
    return out
  }
  const single = text(value, 300)
  return single ? [single] : []
}

function cleanWord(input, unitName) {
  const word = text(input?.word, 120)
  if (!word) fail(400, `Every word needs an English word (unit "${unitName}").`)
  const out = { word, uzb: text(input.uzb, 200), emoji: text(input.emoji, 16) || '💬', examples: cleanExamples(input.examples) }
  const pronunciation = text(input.pronunciation, 80)
  const partOfSpeech = text(input.partOfSpeech, 40)
  const level = text(input.level, 20)
  const collocations = textList(input.collocations, 10, 120)
  const synonyms = textList(input.synonyms, 10, 80)
  if (pronunciation) out.pronunciation = pronunciation
  if (partOfSpeech) out.partOfSpeech = partOfSpeech
  if (level) out.level = level
  if (collocations.length) out.collocations = collocations
  if (synonyms.length) out.synonyms = synonyms
  return out
}

function cleanPayload(body) {
  const title = text(body.title, 80)
  if (title.length < 3) fail(400, 'Title must be 3–80 characters.')
  if (typeof body.description === 'string' && body.description.trim().length > 500) fail(400, 'Description can be at most 500 characters.')
  const description = String(body.description || '').trim().slice(0, 500)
  const units = Array.isArray(body.units) ? body.units : []
  if (units.length < 1 || units.length > 200) fail(400, 'A list needs between 1 and 200 units.')
  let total = 0
  const cleanUnits = units.map((unit, i) => {
    const name = text(unit?.name, 80) || `Unit ${i + 1}`
    const words = Array.isArray(unit?.words) ? unit.words : []
    total += words.length
    if (total > 5000) fail(400, 'A list can have at most 5000 words.')
    return { name, words: words.map((w) => cleanWord(w, name)) }
  })
  if (total < 1) fail(400, 'A list needs at least one word.')
  return {
    title,
    description,
    mode: body.mode === 'adult' ? 'adult' : 'kids',
    level: text(body.level, 40),
    units: cleanUnits,
    unitCount: cleanUnits.length,
    wordCount: total,
  }
}

/* ---------- Summaries + index ---------- */
function summary(list) {
  const { units, ...rest } = list
  const sample = (units || []).flatMap((u) => u.words).slice(0, SAMPLE_SIZE).map((w) => ({ word: w.word, uzb: w.uzb || '', emoji: w.emoji || '' }))
  return { ...rest, sample }
}

// Read-modify-write the index with optimistic concurrency.
async function updateIndex(mutate) {
  const s = store()
  for (let attempt = 0; attempt < 8; attempt++) {
    const current = await s.getWithMetadata(INDEX_KEY, { type: 'json' })
    const lists = Array.isArray(current?.data?.lists) ? current.data.lists : []
    const next = mutate(lists)
    const saved = await s.setJSON(INDEX_KEY, { lists: next, updatedAt: new Date().toISOString() }, current ? { onlyIfMatch: current.etag } : { onlyIfNew: true })
    if (saved.modified) return
    await new Promise((r) => setTimeout(r, 20 + Math.random() * 60))
  }
  throw new Error('Could not update the list index.')
}

async function communitySummaries() {
  const index = await store().get(INDEX_KEY, { type: 'json' })
  return Array.isArray(index?.lists) ? index.lists : []
}

async function officialImports() {
  return (await store().get(OFFICIAL_IMPORTS_KEY, { type: 'json' })) || {}
}

async function officialSummaries() {
  const imports = await officialImports()
  return officialLists().map((list) => ({ ...summary(list), imports: imports[list.id] || 0 }))
}

// Official lists are searchable by every word; community lists by their sample.
function matches(item, q) {
  if (!q) return true
  const fields = [item.title, item.description, item.author, item.level, ...(item.sample || []).flatMap((w) => [w.word, w.uzb])]
  if (item.official) {
    const full = officialLists().find((l) => l.id === item.id)
    for (const u of full?.units || []) fields.push(u.name, ...u.words.flatMap((w) => [w.word, w.uzb]))
  }
  return fields.some((f) => String(f || '').toLowerCase().includes(q))
}

/* ---------- Handlers ---------- */
async function listLists(req) {
  const params = new URL(req.url).searchParams
  const q = (params.get('q') || '').trim().toLowerCase()
  const mode = params.get('mode')
  const level = (params.get('level') || '').trim().toLowerCase()
  const sort = params.get('sort') === 'new' ? 'new' : 'popular'
  let lists
  if (params.get('mine') === '1') {
    const user = await requireUser(req)
    lists = (await communitySummaries()).filter((l) => l.ownerId === user.id)
  } else {
    lists = [...(await officialSummaries()), ...(await communitySummaries())]
  }
  lists = lists.filter((l) => (mode === 'kids' || mode === 'adult' ? l.mode === mode : true)
    && (!level || String(l.level || '').toLowerCase() === level)
    && matches(l, q))
  lists.sort(sort === 'new'
    ? (a, b) => String(b.createdAt).localeCompare(String(a.createdAt))
    : (a, b) => (b.imports || 0) - (a.imports || 0) || String(b.updatedAt).localeCompare(String(a.updatedAt)))
  return json(200, { lists })
}

async function loadList(id) {
  if (id.startsWith('official-')) {
    const list = officialLists().find((l) => l.id === id)
    if (!list) return null
    return { ...list, imports: (await officialImports())[id] || 0 }
  }
  if (!/^[a-z0-9]{6,40}$/.test(id)) return null
  return store().get(listKey(id), { type: 'json' })
}

async function createList(req) {
  const user = await requireUser(req)
  const data = cleanPayload(await readJson(req, MAX_BYTES))
  const now = new Date().toISOString()
  const list = {
    id: randomBytes(8).toString('hex'),
    ...data,
    author: user.displayName || user.username,
    ownerId: user.id,
    official: false,
    imports: 0,
    createdAt: now,
    updatedAt: now,
  }
  await store().setJSON(listKey(list.id), list, { onlyIfNew: true })
  await updateIndex((lists) => [summary(list), ...lists.filter((l) => l.id !== list.id)])
  return json(201, { list })
}

async function ownedList(req, id) {
  const user = await requireUser(req)
  if (id.startsWith('official-')) fail(403, 'Official LexiGo lists cannot be changed.')
  const list = await loadList(id)
  if (!list) fail(404, 'That list does not exist.')
  if (list.ownerId !== user.id) fail(403, 'Only the author can change this list.')
  return { user, list }
}

async function updateList(req, id) {
  const { user, list } = await ownedList(req, id)
  const data = cleanPayload(await readJson(req, MAX_BYTES))
  const next = { ...list, ...data, author: user.displayName || user.username, updatedAt: new Date().toISOString() }
  await store().setJSON(listKey(id), next)
  await updateIndex((lists) => {
    const old = lists.find((l) => l.id === id)
    const item = { ...summary(next), imports: Math.max(old?.imports || 0, next.imports || 0) }
    return old ? lists.map((l) => (l.id === id ? item : l)) : [item, ...lists]
  })
  return json(200, { list: next })
}

async function deleteList(req, id) {
  await ownedList(req, id)
  await store().delete(listKey(id))
  await updateIndex((lists) => lists.filter((l) => l.id !== id))
  return json(200, { ok: true })
}

// Best-effort popularity counter; never blocks the teacher's import.
async function countImport(id) {
  const s = store()
  if (id.startsWith('official-')) {
    if (!officialLists().some((l) => l.id === id)) fail(404, 'That list does not exist.')
    for (let attempt = 0; attempt < 5; attempt++) {
      const current = await s.getWithMetadata(OFFICIAL_IMPORTS_KEY, { type: 'json' })
      const counts = { ...(current?.data || {}) }
      counts[id] = (counts[id] || 0) + 1
      const saved = await s.setJSON(OFFICIAL_IMPORTS_KEY, counts, current ? { onlyIfMatch: current.etag } : { onlyIfNew: true })
      if (saved.modified) return json(200, { imports: counts[id] })
    }
    return json(200, { imports: null })
  }
  if (!/^[a-z0-9]{6,40}$/.test(id)) fail(404, 'That list does not exist.')
  let imports = null
  for (let attempt = 0; attempt < 5; attempt++) {
    const current = await s.getWithMetadata(listKey(id), { type: 'json' })
    if (!current) fail(404, 'That list does not exist.')
    imports = (current.data.imports || 0) + 1
    const saved = await s.setJSON(listKey(id), { ...current.data, imports }, { onlyIfMatch: current.etag })
    if (saved.modified) break
    imports = null
  }
  if (imports !== null) {
    await updateIndex((lists) => lists.map((l) => (l.id === id ? { ...l, imports } : l))).catch(() => {})
  }
  return json(200, { imports })
}

export default handle(async (req) => {
  const [id, action, ...rest] = pathParts(req, '/api/lists')
  if (rest.length) return json(404, { error: 'Not found' })
  if (!id) {
    allowMethods(req, ['GET', 'POST'])
    return req.method === 'GET' ? listLists(req) : createList(req)
  }
  if (action === 'import') {
    allowMethods(req, ['POST'])
    return countImport(id)
  }
  if (action) return json(404, { error: 'Not found' })
  allowMethods(req, ['GET', 'PUT', 'DELETE'])
  if (req.method === 'PUT') return updateList(req, id)
  if (req.method === 'DELETE') return deleteList(req, id)
  const list = await loadList(id)
  if (!list) fail(404, 'That list does not exist.')
  return json(200, { list })
})

export const config = { path: ['/api/lists', '/api/lists/:id', '/api/lists/:id/import'] }
