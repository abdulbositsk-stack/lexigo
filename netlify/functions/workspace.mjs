import { allowMethods, fail, handle, json, readJson } from './_lib/http.mjs'
import { requireUser } from './_lib/session.mjs'
import { getStore } from './_lib/store.mjs'

const STORE = 'lexigo-workspaces'
const MAX_BYTES = 8 * 1024 * 1024

function validDoc(doc) {
  return !!doc && typeof doc === 'object' && !Array.isArray(doc)
    && ['classes', 'units', 'groupTypes'].every((key) => Array.isArray(doc[key]))
}

export default handle(async (req) => {
  allowMethods(req, ['GET', 'PUT'])
  const user = await requireUser(req)
  const store = getStore(STORE)
  const key = `${user.id}.json`

  if (req.method === 'GET') {
    const saved = await store.get(key, { type: 'json' })
    return json(200, saved ? { doc: saved.doc, rev: saved.rev, updatedAt: saved.updatedAt } : { doc: null, rev: 0 })
  }

  const body = await readJson(req, MAX_BYTES)
  const rev = Number(body.rev)
  if (!Number.isInteger(rev) || rev < 0) fail(400, 'Missing workspace revision.')
  if (!validDoc(body.doc)) fail(400, 'That is not a valid LexiGo workspace.')

  const current = await store.getWithMetadata(key, { type: 'json' })
  const storedRev = current?.data?.rev || 0
  const stale = { error: 'Your data changed on another device. Merging…' }
  if (storedRev !== rev) return json(409, { ...stale, rev: storedRev })

  const record = { rev: rev + 1, doc: body.doc, updatedAt: new Date().toISOString() }
  const saved = await store.setJSON(key, record, current ? { onlyIfMatch: current.etag } : { onlyIfNew: true })
  if (!saved.modified) {
    const latest = await store.get(key, { type: 'json' })
    return json(409, { ...stale, rev: latest?.rev || 0 })
  }
  return json(200, { rev: record.rev, updatedAt: record.updatedAt })
})

export const config = { path: ['/api/workspace'] }
