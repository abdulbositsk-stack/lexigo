import { describe, expect, it } from 'vitest'
import { mergeDocuments } from './mergeWorkspace'

const doc = (over = {}) => ({ classes: [], groupTypes: [], units: [], perClass: {}, settings: {}, examplesCache: {}, deleted: {}, updatedAt: 1, ...over })

describe('mergeDocuments', () => {
  it('unions records from both sides by id', () => {
    const server = doc({ classes: [{ id: 'a', name: 'A' }] })
    const local = doc({ classes: [{ id: 'b', name: 'B' }] })
    expect(mergeDocuments(server, local).classes.map((c) => c.id).sort()).toEqual(['a', 'b'])
  })

  it('prefers the newer document for the same record', () => {
    const server = doc({ updatedAt: 5, units: [{ id: 'u', name: 'server' }] })
    const local = doc({ updatedAt: 9, units: [{ id: 'u', name: 'local' }] })
    expect(mergeDocuments(server, local).units[0].name).toBe('local')
    expect(mergeDocuments({ ...server, updatedAt: 10 }, local).units[0].name).toBe('server')
  })

  it('never resurrects deleted records', () => {
    const server = doc({ units: [{ id: 'u', name: 'x' }] })
    const local = doc({ deleted: { u: 3 } })
    const merged = mergeDocuments(server, local)
    expect(merged.units).toEqual([])
    expect(merged.deleted.u).toBe(3)
  })

  it('keeps quiz results saved on either device', () => {
    const r1 = { name: 'Ali', date: 1, score: 3, total: 5 }
    const r2 = { name: 'Vali', date: 2, score: 5, total: 5 }
    const server = doc({ classes: [{ id: 'c' }], perClass: { c: { results: [r1], roster: [{ name: 'Ali' }] } } })
    const local = doc({ classes: [{ id: 'c' }], perClass: { c: { results: [r1, r2], roster: [{ name: 'ali ' }, { name: 'Vali' }] } } })
    const merged = mergeDocuments(server, local).perClass.c
    expect(merged.results).toEqual([r1, r2])
    expect(merged.roster.map((s) => s.name)).toEqual(['Ali', 'Vali'])
  })

  it('handles a missing side', () => {
    const local = doc()
    expect(mergeDocuments(null, local)).toBe(local)
  })
})
