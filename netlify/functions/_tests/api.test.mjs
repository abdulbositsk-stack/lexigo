import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

let dir, auth, workspace, lists

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'lexigo-api-'))
  process.env.LEXIGO_DEV_STORE_DIR = dir
  process.env.LEXIGO_SESSION_SECRET = 'test-secret-that-is-long-enough'
  auth = (await import('../auth.mjs')).default
  workspace = (await import('../workspace.mjs')).default
  lists = (await import('../lists.mjs')).default
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const BASE = 'http://localhost'

function request(handler, path, { method = 'GET', body, cookie } = {}) {
  const headers = {}
  if (body !== undefined) headers['content-type'] = 'application/json'
  if (cookie) headers.cookie = cookie
  return handler(new Request(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), {})
}

const cookieOf = (res) => res.headers.get('set-cookie').split(';')[0]

async function signUp(username, displayName = username) {
  const res = await request(auth, '/api/auth/register', { method: 'POST', body: { username, password: 'password123', displayName } })
  expect(res.status).toBe(201)
  return cookieOf(res)
}

const sampleList = (title = 'Animals at the zoo') => ({
  title,
  description: 'Zoo animals for Kids',
  mode: 'kids',
  level: 'Kids 1',
  units: [
    { name: 'Unit 1', words: [{ word: 'giraffe', uzb: 'jirafa', emoji: '🦒', examples: { easy: 'A tall giraffe.' } }] },
    { name: 'Unit 2', words: [{ word: 'zebra', uzb: 'zebra', emoji: '🦓', examples: ['A zebra runs.'] }] },
  ],
})

describe('auth', () => {
  it('register → me → logout → login', async () => {
    const res = await request(auth, '/api/auth/register', { method: 'POST', body: { username: 'Teacher_1', password: 'password123', displayName: 'Ms Ann' } })
    expect(res.status).toBe(201)
    const setCookie = res.headers.get('set-cookie')
    expect(setCookie).toMatch(/lexigo_session=.+HttpOnly; SameSite=Lax/)
    expect(setCookie).not.toMatch(/Secure/) // http://localhost
    const { user } = await res.json()
    expect(user).toEqual({ id: expect.any(String), username: 'teacher_1', displayName: 'Ms Ann' })
    expect(user.passwordHash).toBeUndefined()

    const cookie = cookieOf(res)
    const me = await (await request(auth, '/api/auth/me', { cookie })).json()
    expect(me.user.username).toBe('teacher_1')
    expect(await (await request(auth, '/api/auth/me')).json()).toEqual({ user: null })
    expect(await (await request(auth, '/api/auth/me', { cookie: cookie + 'x' })).json()).toEqual({ user: null })

    const out = await request(auth, '/api/auth/logout', { method: 'POST', cookie })
    expect(out.headers.get('set-cookie')).toMatch(/Max-Age=0/)

    const dup = await request(auth, '/api/auth/register', { method: 'POST', body: { username: 'TEACHER_1', password: 'password123' } })
    expect(dup.status).toBe(409)

    const bad = await request(auth, '/api/auth/login', { method: 'POST', body: { username: 'teacher_1', password: 'nope-nope' } })
    expect(bad.status).toBe(401)
    expect((await bad.json()).error).toBe('Wrong username or password.')
    const good = await request(auth, '/api/auth/login', { method: 'POST', body: { username: 'Teacher_1', password: 'password123' } })
    expect(good.status).toBe(200)
    expect((await good.json()).user.id).toBe(user.id)
  })

  it('validates input and changes password', async () => {
    expect((await request(auth, '/api/auth/register', { method: 'POST', body: { username: 'ab', password: 'password123' } })).status).toBe(400)
    expect((await request(auth, '/api/auth/register', { method: 'POST', body: { username: 'abc', password: 'short' } })).status).toBe(400)
    const cookie = await signUp('changer')
    const wrong = await request(auth, '/api/auth/me', { method: 'PATCH', cookie, body: { currentPassword: 'bad', newPassword: 'newpassword1' } })
    expect(wrong.status).toBe(403)
    const ok = await request(auth, '/api/auth/me', { method: 'PATCH', cookie, body: { displayName: 'Mr Change', currentPassword: 'password123', newPassword: 'newpassword1' } })
    expect((await ok.json()).user.displayName).toBe('Mr Change')
    const login = await request(auth, '/api/auth/login', { method: 'POST', body: { username: 'changer', password: 'newpassword1' } })
    expect(login.status).toBe(200)
  })

  it('fails clearly without a session secret', async () => {
    const saved = process.env.LEXIGO_SESSION_SECRET
    process.env.LEXIGO_SESSION_SECRET = ''
    const res = await request(auth, '/api/auth/register', { method: 'POST', body: { username: 'nosecret', password: 'password123' } })
    process.env.LEXIGO_SESSION_SECRET = saved
    expect(res.status).toBe(503)
  })
})

describe('workspace', () => {
  it('requires sign-in, saves revisions and rejects stale ones', async () => {
    expect((await request(workspace, '/api/workspace')).status).toBe(401)
    const cookie = await signUp('syncer')
    expect(await (await request(workspace, '/api/workspace', { cookie })).json()).toEqual({ doc: null, rev: 0 })

    const doc = { classes: [], units: [], groupTypes: [], settings: {} }
    const first = await request(workspace, '/api/workspace', { method: 'PUT', cookie, body: { rev: 0, doc } })
    expect(await first.json()).toMatchObject({ rev: 1 })
    const second = await request(workspace, '/api/workspace', { method: 'PUT', cookie, body: { rev: 1, doc: { ...doc, classes: [{ id: 'a', name: 'A' }] } } })
    expect((await second.json()).rev).toBe(2)

    const stale = await request(workspace, '/api/workspace', { method: 'PUT', cookie, body: { rev: 1, doc } })
    expect(stale.status).toBe(409)
    expect((await stale.json()).rev).toBe(2)

    const bad = await request(workspace, '/api/workspace', { method: 'PUT', cookie, body: { rev: 2, doc: { classes: [] } } })
    expect(bad.status).toBe(400)

    const saved = await (await request(workspace, '/api/workspace', { cookie })).json()
    expect(saved.rev).toBe(2)
    expect(saved.doc.classes).toHaveLength(1)
  })
})

describe('lists', () => {
  it('lists the six official Word Bank packs', async () => {
    const { lists: all } = await (await request(lists, '/api/lists')).json()
    const official = all.filter((l) => l.official)
    expect(official).toHaveLength(6)
    const kids2 = official.find((l) => l.id === 'official-kids-2-lessons-1-192')
    expect(kids2).toMatchObject({ title: 'Kids 2 · Lessons 1–192', mode: 'kids', level: 'Kids 2', author: 'LexiGo', unitCount: 192 })
    expect(kids2.units).toBeUndefined()
    expect(kids2.sample.length).toBeGreaterThan(0)
    expect(official.map((l) => l.title)).toContain('Kids 1 · Lessons 1–36')

    const full = await (await request(lists, '/api/lists/official-kids-1-lessons-1-36')).json()
    expect(full.list.units).toHaveLength(36)
    expect((await request(lists, '/api/lists?mode=adult')).status).toBe(200)
    expect((await (await request(lists, '/api/lists?mode=adult')).json()).lists.filter((l) => l.official)).toHaveLength(0)
  })

  it('creates, searches, protects and deletes community lists', async () => {
    const owner = await signUp('owner', 'Ms Owner')
    const other = await signUp('other')

    expect((await request(lists, '/api/lists', { method: 'POST', body: sampleList() })).status).toBe(401)
    expect((await request(lists, '/api/lists', { method: 'POST', cookie: owner, body: { ...sampleList(), title: 'ab' } })).status).toBe(400)
    const noWord = sampleList()
    noWord.units[0].words.push({ uzb: 'x' })
    expect((await request(lists, '/api/lists', { method: 'POST', cookie: owner, body: noWord })).status).toBe(400)

    const created = await request(lists, '/api/lists', { method: 'POST', cookie: owner, body: sampleList() })
    expect(created.status).toBe(201)
    const { list } = await created.json()
    expect(list).toMatchObject({ author: 'Ms Owner', official: false, unitCount: 2, wordCount: 2, imports: 0 })

    const search = async (q) => (await (await request(lists, '/api/lists?q=' + encodeURIComponent(q))).json()).lists.map((l) => l.id)
    expect(await search('giraffe')).toContain(list.id)
    expect(await search('ms owner')).toContain(list.id)
    expect(await search('ZOO')).toContain(list.id)
    expect(await search('crocodile')).not.toContain(list.id)

    const hijack = await request(lists, `/api/lists/${list.id}`, { method: 'PUT', cookie: other, body: sampleList('Stolen list') })
    expect(hijack.status).toBe(403)
    expect((await request(lists, `/api/lists/${list.id}`, { method: 'DELETE', cookie: other })).status).toBe(403)
    expect((await request(lists, '/api/lists/official-kids-2-lessons-1-192', { method: 'PUT', cookie: owner, body: sampleList() })).status).toBe(403)

    const updated = await request(lists, `/api/lists/${list.id}`, { method: 'PUT', cookie: owner, body: sampleList('Zoo animals v2') })
    expect((await updated.json()).list.title).toBe('Zoo animals v2')

    const mine = await (await request(lists, '/api/lists?mine=1', { cookie: owner })).json()
    expect(mine.lists.map((l) => l.title)).toEqual(['Zoo animals v2'])
    expect((await (await request(lists, '/api/lists?mine=1', { cookie: other })).json()).lists).toEqual([])

    expect((await request(lists, `/api/lists/${list.id}`, { method: 'DELETE', cookie: owner })).status).toBe(200)
    expect((await request(lists, `/api/lists/${list.id}`)).status).toBe(404)
    expect(await search('giraffe')).not.toContain(list.id)
  })

  it('counts imports for community and official lists', async () => {
    const owner = await signUp('importer')
    const { list } = await (await request(lists, '/api/lists', { method: 'POST', cookie: owner, body: sampleList('Popular list') })).json()
    await request(lists, `/api/lists/${list.id}/import`, { method: 'POST' })
    const res = await request(lists, `/api/lists/${list.id}/import`, { method: 'POST' })
    expect((await res.json()).imports).toBe(2)
    expect((await (await request(lists, `/api/lists/${list.id}`)).json()).list.imports).toBe(2)

    await request(lists, '/api/lists/official-kids-1-lessons-37-72/import', { method: 'POST' })
    const { lists: all } = await (await request(lists, '/api/lists?sort=popular')).json()
    expect(all.find((l) => l.id === list.id).imports).toBe(2)
    expect(all.find((l) => l.id === 'official-kids-1-lessons-37-72').imports).toBe(1)
    expect(all[0].id).toBe(list.id)
    expect((await request(lists, '/api/lists/nope123/import', { method: 'POST' })).status).toBe(404)
  })
})
