// Small JSON helpers shared by the LexiGo functions.

export const PRIVATE = { 'cache-control': 'no-store' }

export function json(status, body, headers = {}) {
  const out = new Headers({ 'content-type': 'application/json; charset=utf-8', ...PRIVATE })
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === 'set-cookie') [value].flat().forEach((v) => out.append('set-cookie', v))
    else out.set(key, value)
  }
  return new Response(JSON.stringify(body), { status, headers: out })
}

export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message)
    this.status = status
    this.extra = extra
  }
}

export const fail = (status, message, extra) => { throw new HttpError(status, message, extra) }

// Reads a JSON body, refusing anything larger than `limit` bytes.
export async function readJson(req, limit = 64 * 1024) {
  const declared = Number(req.headers.get('content-length'))
  if (declared > limit) fail(413, 'That is too much data to send at once.')
  const text = await req.text()
  if (Buffer.byteLength(text) > limit) fail(413, 'That is too much data to send at once.')
  if (!text) return {}
  try {
    return JSON.parse(text)
  } catch {
    fail(400, 'Invalid JSON body.')
  }
}

export function allowMethods(req, methods) {
  if (!methods.includes(req.method)) fail(405, 'Method not allowed.')
}

// Wraps a handler so thrown HttpErrors become JSON responses.
export function handle(fn) {
  return async (req, context) => {
    try {
      return await fn(req, context || {})
    } catch (error) {
      if (error instanceof HttpError) return json(error.status, { error: error.message, ...error.extra })
      console.error(error)
      return json(500, { error: 'Server error. Please try again.' })
    }
  }
}

// The last path segments after `prefix`, e.g. '/api/lists/abc/import' -> ['abc', 'import'].
export function pathParts(req, prefix) {
  const path = new URL(req.url).pathname.replace(/\/+$/, '')
  if (!path.startsWith(prefix)) return []
  return path.slice(prefix.length).split('/').filter(Boolean).map(decodeURIComponent)
}
