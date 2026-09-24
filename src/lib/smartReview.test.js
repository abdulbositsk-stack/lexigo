import { describe, expect, it } from 'vitest'
import { pickWordsForStudent, pushRecentClassWords, recentClassWordIds, reviewPools, reviewQuota } from './smartReview'

const mk = (n, prefix = 'w') => Array.from({ length: n }, (_, i) => ({ id: prefix + i, word: prefix + i }))
const ids = (list) => list.map((w) => w.id).sort()

describe('recent class words log', () => {
  it('returns [] for missing data', () => {
    expect(recentClassWordIds(undefined)).toEqual([])
    expect(recentClassWordIds({ recentWords: 'x' })).toEqual([])
  })

  it('moves repeated ids to the end and caps at max(count, total - count)', () => {
    const data = { recentWords: ['a', 'b', 'c'] }
    pushRecentClassWords(data, ['b', 'd'], 10, 2)
    expect(data.recentWords).toEqual(['a', 'c', 'b', 'd'])
    pushRecentClassWords(data, ['e', 'f'], 7, 2) // cap 5
    expect(data.recentWords).toEqual(['c', 'b', 'd', 'e', 'f'])
  })

  it('keeps at least one quiz worth when the list is small', () => {
    const data = { recentWords: [] }
    pushRecentClassWords(data, ['a', 'b', 'c'], 4, 3) // cap max(3, 1) = 3
    expect(data.recentWords).toEqual(['a', 'b', 'c'])
  })
})

describe('pools and quota', () => {
  it('splits fresh / weak / known and sorts known oldest first', () => {
    const words = mk(4)
    const hist = { w1: { lastResult: false }, w2: { lastResult: true, lastSeen: 5 }, w3: { lastResult: true, lastSeen: 1 } }
    const { fresh, weak, known } = reviewPools(words, hist)
    expect(ids(fresh)).toEqual(['w0'])
    expect(ids(weak)).toEqual(['w1'])
    expect(known.map((w) => w.id)).toEqual(['w3', 'w2'])
  })

  it('limits review to ~20% while fresh words suffice', () => {
    expect(reviewQuota(10, 8, 5)).toBe(1)
    expect(reviewQuota(10, 8, 10)).toBe(2)
    expect(reviewQuota(10, 0, 5)).toBe(0)
    expect(reviewQuota(3, 8, 5)).toBe(8) // not enough fresh: all weak allowed
  })
})

describe('pickWordsForStudent', () => {
  it('random pick when smart review is off', () => {
    const got = pickWordsForStudent({ words: mk(10), count: 4, smartReview: false })
    expect(got).toHaveLength(4)
    expect(new Set(ids(got)).size).toBe(4)
  })

  it('takes exactly one weak word plus fresh ones when fresh is plentiful', () => {
    const words = [...mk(10, 'f'), ...mk(5, 'k'), ...mk(5, 'x')]
    const hist = {}
    for (const w of mk(5, 'k')) hist[w.id] = { lastResult: true, correctStreak: 3 }
    for (const w of mk(5, 'x')) hist[w.id] = { lastResult: false }
    for (let t = 0; t < 20; t++) {
      const got = pickWordsForStudent({ words, count: 5, history: { ann: hist }, studentName: ' Ann ' })
      expect(got.filter((w) => w.id.startsWith('x'))).toHaveLength(1)
      expect(got.filter((w) => w.id.startsWith('f'))).toHaveLength(4)
    }
  })

  it('avoids words recently used in class and repeats the oldest first', () => {
    const words = mk(6)
    const recentIds = ['w0', 'w1', 'w2', 'w3'] // w0 oldest
    for (let t = 0; t < 20; t++) {
      const got = pickWordsForStudent({ words, count: 3, recentIds })
      expect(ids(got)).toEqual(['w0', 'w4', 'w5'])
    }
  })

  it('falls back to known words as a last resort', () => {
    const words = mk(3)
    const hist = { w0: { lastResult: true }, w1: { lastResult: true }, w2: { lastResult: true } }
    const got = pickWordsForStudent({ words, count: 5, history: { bob: hist }, studentName: 'Bob' })
    expect(ids(got)).toEqual(['w0', 'w1', 'w2'])
  })
})
