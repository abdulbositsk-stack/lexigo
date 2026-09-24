import { randomUUID } from 'node:crypto'
import { allowMethods, fail, handle, json, pathParts, readJson } from './_lib/http.mjs'
import {
  USERS_STORE, clearCookie, currentUser, hashPassword, publicUser, requireUser,
  sessionCookie, userKey, verifyPassword,
} from './_lib/session.mjs'
import { getStore } from './_lib/store.mjs'

const WRONG = 'Wrong username or password.'
const pause = (ms) => new Promise((r) => setTimeout(r, ms))

function cleanUsername(value) {
  return String(value || '').trim().toLowerCase()
}

function cleanDisplayName(value, fallback) {
  const name = String(value ?? '').replace(/\s+/g, ' ').trim()
  if (name.length > 40) fail(400, 'Display name can be at most 40 characters.')
  return name || fallback
}

function checkPassword(password) {
  if (typeof password !== 'string' || password.length < 8) fail(400, 'Password must be at least 8 characters.')
  if (password.length > 200) fail(400, 'Password is too long.')
}

async function register(req) {
  const body = await readJson(req)
  const username = cleanUsername(body.username)
  if (!/^[a-z0-9_]{3,24}$/.test(username)) fail(400, 'Username must be 3–24 characters: letters, numbers or _.')
  checkPassword(body.password)
  const user = {
    id: randomUUID(),
    username,
    displayName: cleanDisplayName(body.displayName, username),
    passwordHash: await hashPassword(body.password),
    createdAt: new Date().toISOString(),
  }
  const saved = await getStore(USERS_STORE).setJSON(userKey(username), user, { onlyIfNew: true })
  if (!saved.modified) fail(409, 'That username is already taken.')
  return json(201, { user: publicUser(user) }, { 'set-cookie': sessionCookie(req, user) })
}

async function login(req) {
  const body = await readJson(req)
  const username = cleanUsername(body.username)
  const user = /^[a-z0-9_]{3,24}$/.test(username)
    ? await getStore(USERS_STORE).get(userKey(username), { type: 'json' })
    : null
  const ok = user ? await verifyPassword(body.password || '', user.passwordHash) : false
  await pause(150)
  if (!ok) fail(401, WRONG)
  return json(200, { user: publicUser(user) }, { 'set-cookie': sessionCookie(req, user) })
}

async function updateMe(req) {
  const user = await requireUser(req)
  const body = await readJson(req)
  const next = { ...user }
  if (body.displayName !== undefined) next.displayName = cleanDisplayName(body.displayName, user.username)
  if (body.newPassword !== undefined || body.password !== undefined) {
    const newPassword = body.newPassword ?? body.password
    if (!(await verifyPassword(body.currentPassword || '', user.passwordHash))) fail(403, 'Your current password is not correct.')
    checkPassword(newPassword)
    next.passwordHash = await hashPassword(newPassword)
  }
  next.updatedAt = new Date().toISOString()
  await getStore(USERS_STORE).setJSON(userKey(user.username), next)
  return json(200, { user: publicUser(next) })
}

export default handle(async (req) => {
  const [action] = pathParts(req, '/api/auth')
  switch (action) {
    case 'register':
      allowMethods(req, ['POST'])
      return register(req)
    case 'login':
      allowMethods(req, ['POST'])
      return login(req)
    case 'logout':
      allowMethods(req, ['POST'])
      return json(200, { ok: true }, { 'set-cookie': clearCookie(req) })
    case 'me': {
      allowMethods(req, ['GET', 'PATCH'])
      if (req.method === 'PATCH') return updateMe(req)
      const user = process.env.LEXIGO_SESSION_SECRET ? await currentUser(req) : null
      return json(200, { user: user ? publicUser(user) : null })
    }
    default:
      return json(404, { error: 'Not found' })
  }
})

export const config = { path: ['/api/auth/*'] }
