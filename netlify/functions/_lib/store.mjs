import { getStore as getBlobStore } from '@netlify/blobs'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'

/*
  getStore(name): Netlify Blobs in production; a small file-backed store with
  the same calls when LEXIGO_DEV_STORE_DIR is set (vite dev server, tests).

    get(key, { type: 'json' })                  -> value | null
    getWithMetadata(key, { type: 'json' })      -> { data, etag } | null
    setJSON(key, value, { onlyIfMatch?, onlyIfNew? }) -> { modified, etag }
    set(key, string)                            -> { modified, etag }
    delete(key)
*/
export function getStore(name) {
  const dir = process.env.LEXIGO_DEV_STORE_DIR
  if (dir) return fileStore(resolve(dir, name))
  return getBlobStore({ name, consistency: 'strong' })
}

const etagOf = (text) => '"' + createHash('sha1').update(text).digest('hex') + '"'

// Sync fs calls on purpose: check-and-write can't interleave inside one process.
function fileStore(root) {
  function pathFor(key) {
    const parts = String(key).split('/').filter(Boolean).map(encodeURIComponent)
    if (!parts.length) throw new Error('Invalid blob key')
    const file = resolve(root, ...parts)
    if (!file.startsWith(root + sep)) throw new Error('Invalid blob key')
    return file
  }

  function readText(key) {
    const file = pathFor(key)
    return existsSync(file) ? readFileSync(file, 'utf8') : null
  }

  function parse(text, type) {
    if (type === 'json') return JSON.parse(text)
    return text
  }

  function write(key, text, options = {}) {
    const file = pathFor(key)
    const current = existsSync(file) ? readFileSync(file, 'utf8') : null
    if (options.onlyIfNew && current !== null) return { modified: false }
    if (options.onlyIfMatch && (current === null || etagOf(current) !== options.onlyIfMatch)) return { modified: false }
    mkdirSync(dirname(file), { recursive: true })
    const temp = join(dirname(file), '.tmp-' + randomBytes(6).toString('hex'))
    writeFileSync(temp, text)
    renameSync(temp, file)
    return { modified: true, etag: etagOf(text) }
  }

  return {
    async get(key, { type } = {}) {
      const text = readText(key)
      return text === null ? null : parse(text, type)
    },
    async getWithMetadata(key, { type } = {}) {
      const text = readText(key)
      return text === null ? null : { data: parse(text, type), etag: etagOf(text), metadata: {} }
    },
    async set(key, value, options) {
      return write(key, String(value), options)
    },
    async setJSON(key, value, options) {
      return write(key, JSON.stringify(value), options)
    },
    async delete(key) {
      rmSync(pathFor(key), { force: true })
    },
  }
}
