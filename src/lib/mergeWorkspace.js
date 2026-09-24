// Merge two workspace documents (server copy + this device's copy).
// Records are matched by id; the newer document wins when both have the same
// record, deletions (tombstones) always win, and append-only logs such as
// quiz results are unioned so no session is ever lost.

function unionById(a = [], b = [], deleted, preferB) {
  const out = new Map()
  for (const item of a) if (item && !deleted[item.id]) out.set(item.id, item)
  for (const item of b) {
    if (!item || deleted[item.id]) continue
    if (!out.has(item.id) || preferB) out.set(item.id, item)
  }
  return [...out.values()]
}

function unionBy(a = [], b = [], keyOf) {
  const out = new Map()
  for (const item of [...a, ...b]) {
    const key = keyOf(item)
    if (!out.has(key)) out.set(key, item)
  }
  return [...out.values()]
}

const resultKey = (r) => `${r.name}|${r.date}|${r.score}/${r.total}`
const battleKey = (b) => `${b.date}|${(b.rows || []).length}`

function mergeClassData(a = {}, b = {}, preferB) {
  const newer = preferB ? { ...a, ...b } : { ...b, ...a }
  return {
    ...newer,
    results: unionBy(a.results, b.results, resultKey).sort((x, y) => (x.date || 0) - (y.date || 0)),
    battles: unionBy(a.battles, b.battles, battleKey).sort((x, y) => (x.date || 0) - (y.date || 0)).slice(-200),
    archive: unionBy(a.archive, b.archive, (x) => x.id),
    roster: unionBy(a.roster, b.roster, (x) => String(x.name || '').trim().toLowerCase()),
  }
}

export function mergeDocuments(server, local) {
  if (!server) return local
  if (!local) return server
  const deleted = { ...(server.deleted || {}), ...(local.deleted || {}) }
  const preferLocal = (local.updatedAt || 0) >= (server.updatedAt || 0)
  const base = preferLocal ? { ...server, ...local } : { ...local, ...server }

  const classes = unionById(server.classes, local.classes, deleted, preferLocal)
  const perClass = {}
  for (const cls of classes) {
    const s = server.perClass?.[cls.id]
    const l = local.perClass?.[cls.id]
    perClass[cls.id] = s && l ? mergeClassData(s, l, preferLocal) : (l || s)
  }

  return {
    ...base,
    classes,
    groupTypes: unionById(server.groupTypes, local.groupTypes, deleted, preferLocal),
    units: unionById(server.units, local.units, deleted, preferLocal),
    perClass,
    examplesCache: { ...(server.examplesCache || {}), ...(local.examplesCache || {}) },
    deleted,
    updatedAt: Math.max(server.updatedAt || 0, local.updatedAt || 0),
  }
}
