import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { fail } from './http.mjs'
import { getStore } from './store.mjs'

const scryptAsync = promisify(scrypt)
export const COOKIE = 'lexigo_session'
const MAX_AGE = 30 * 24 * 60 * 60 // seconds
export const USERS_STORE = 'lexigo-users'

/* ---------- Passwords (scrypt) ---------- */
export async function hashPassword(password) {
  const salt = randomBytes(16)
  const key = await scryptAsync(String(password), salt, 64)
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`
}

export async function verifyPassword(password, stored) {
  const [scheme, saltB64, keyB64] = String(stored || '').split('$')
  if (scheme !== 'scrypt' || !saltB64 || !keyB64) return false
  const expected = Buffer.from(keyB64, 'base64')
  const actual = await scryptAsync(String(password), Buffer.from(saltB64, 'base64'), expected.length)
  return timingSafeEqual(expected, actual)
}

/* ---------- Stateless session tokens ---------- */
function secret() {
  const value = process.env.LEXIGO_SESSION_SECRET || ''
  if (value.length < 16) fail(503, 'Accounts are not configured yet. Add LEXIGO_SESSION_SECRET in Netlify environment variables.')
  return value
}

const sign = (data) => createHmac('sha256', secret()).update(data).digest('base64url')

// payload: { uid, un (username, to locate the record), exp }
export function createToken(user) {
  const payload = Buffer.from(JSON.stringify({ uid: user.id, un: user.username, exp: Date.now() + MAX_AGE * 1000 })).toString('base64url')
  return payload + '.' + sign(payload)
}

export function readToken(token) {
  const [payload, signature] = String(token || '').split('.')
  if (!payload || !signature) return null
  const expected = Buffer.from(sign(payload))
  const given = Buffer.from(signature)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    return data && typeof data.uid === 'string' && data.exp > Date.now() ? data : null
  } catch {
    return null
  }
}

/* ---------- Cookies ---------- */
function isLocalHttp(req) {
  const url = new URL(req.url)
  return url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
}

function cookie(req, value, maxAge) {
  return `${COOKIE}=${value}; Max-Age=${maxAge}; Path=/; HttpOnly; SameSite=Lax` + (isLocalHttp(req) ? '' : '; Secure')
}

export const sessionCookie = (req, user) => cookie(req, createToken(user), MAX_AGE)
export const clearCookie = (req) => cookie(req, '', 0)

export function readCookie(req, name = COOKIE) {
  for (const part of (req.headers.get('cookie') || '').split(';')) {
    const at = part.indexOf('=')
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim()
  }
  return ''
}

/* ---------- Users ---------- */
export const userKey = (username) => `users/${username}.json`
export const publicUser = (u) => ({ id: u.id, username: u.username, displayName: u.displayName || u.username })

export async function currentUser(req) {
  const session = readToken(readCookie(req))
  if (!session) return null
  const username = String(session.un || '')
  if (!/^[a-z0-9_]{3,24}$/.test(username)) return null
  const user = await getStore(USERS_STORE).get(userKey(username), { type: 'json' })
  return user && user.id === session.uid ? user : null
}

export async function requireUser(req) {
  secret() // fail clearly when accounts aren't configured
  const user = await currentUser(req)
  if (!user) fail(401, 'Please sign in first.')
  return user
}
