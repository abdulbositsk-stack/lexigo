import { describe, expect, it } from 'vitest'
import {
  addFighters, battleAlreadyRunToday, battleBannerSub, battleChampions, buildBattleEntry, fmtBattleTime,
  pickBattleWords, pickBattleWordSets, rankBattleRows, savedBattleWordCount, todaysBattleFinalists,
  todaysScoreBuckets, toggleScoreBucket,
} from './battle'

const identity = (a) => [...a]
const now = new Date(2026, 8, 24, 12)
const today = now.getTime()
const yesterday = new Date(2026, 8, 23, 12).getTime()
const words = Array.from({ length: 10 }, (_, i) => ({ id: 'w' + i, word: 'word' + i }))

describe('ranking and champions', () => {
  it('ranks by score desc, then time asc, then name', () => {
    const ranked = rankBattleRows([
      { name: 'Cara', score: 2, ms: 5000 },
      { name: 'Bob', score: 3, ms: 9000 },
      { name: 'Ann', score: 3, ms: 4000 },
      { name: 'Dan', score: 3, ms: 4000 },
      { name: 'Eve', score: 3, ms: null },
    ])
    expect(ranked.map((r) => r.name)).toEqual(['Ann', 'Dan', 'Bob', 'Eve', 'Cara'])
  })

  it('does not mutate the input', () => {
    const rows = [{ name: 'B', score: 1, ms: 1 }, { name: 'A', score: 2, ms: 1 }]
    rankBattleRows(rows)
    expect(rows[0].name).toBe('B')
  })

  it('only an exact tie on score AND time gives joint champions', () => {
    expect(battleChampions(rankBattleRows([
      { name: 'A', score: 3, ms: 4000 }, { name: 'B', score: 3, ms: 4001 },
    ]))).toEqual(['A'])
    expect(battleChampions(rankBattleRows([
      { name: 'B', score: 3, ms: 4000 }, { name: 'A', score: 3, ms: 4000 }, { name: 'C', score: 2, ms: 1 },
    ]))).toEqual(['A', 'B'])
    expect(battleChampions([])).toEqual([])
  })

  it('builds the saved entry', () => {
    const sets = [[words[0], words[1]], [words[2], words[3]]]
    const entry = buildBattleEntry({
      rows: [
        { name: 'A', score: 1, total: 2, ms: 3000, words: ['word0', 'word1'] },
        { name: 'B', score: 2, total: 2, ms: 5000, words: ['word2', 'word3'] },
      ],
      sets, wordsEach: 2, seconds: 10, sourceMode: 'kids', date: 42,
    })
    expect(entry).toMatchObject({ date: 42, wordCount: 2, seconds: 10, champions: ['B'], sourceMode: 'kids' })
    expect(entry.words).toEqual(['word0', 'word1', 'word2', 'word3'])
    expect(entry.rows.map((r) => r.name)).toEqual(['B', 'A'])
  })

  it('formats times', () => {
    expect(fmtBattleTime(null)).toBe('—')
    expect(fmtBattleTime(4321)).toBe('4.3s')
    expect(fmtBattleTime(125000)).toBe('2m 5s')
  })
})

describe('finalists and score buckets', () => {
  const results = [
    { name: 'Ann', score: 3, total: 5, date: today },
    { name: 'Ann', score: 5, total: 5, date: today },
    { name: 'Bob', score: 5, total: 5, date: today },
    { name: 'Cara', score: 5, total: 5, date: yesterday },
    { name: 'Dan', score: 4, total: 5, date: today },
    { name: 'Eve', score: 5, total: 5, date: today },
    { name: 'Zero', score: 0, total: 0, date: today },
  ]

  it('finalists are today\'s full marks (best attempt), minus absentees', () => {
    expect(todaysBattleFinalists(results, (n) => n === 'Eve', now)).toEqual(['Ann', 'Bob'])
  })

  it('buckets distinct scores, highest first', () => {
    const buckets = todaysScoreBuckets(results, now)
    expect(buckets.map((b) => b.key)).toEqual(['5/5', '4/5'])
    expect(buckets[0].names).toEqual(['Ann', 'Bob', 'Eve'])
  })

  it('score buckets toggle and respect the fighter cap', () => {
    const bucket = { key: '5/5', names: ['Ann', 'Bob'] }
    const on = toggleScoreBucket(['Dan'], bucket)
    expect(on).toEqual(['Dan', 'Ann', 'Bob'])
    expect(toggleScoreBucket(on, bucket)).toEqual(['Dan'])
    expect(toggleScoreBucket(['X', 'Y'], bucket, 3)).toEqual(['X', 'Y', 'Ann'])
    expect(addFighters(['ann'], ['Ann', 'Bob'])).toEqual(['ann', 'Bob'])
  })

  it('knows when a battle already ran today', () => {
    expect(battleAlreadyRunToday([{ date: yesterday }], now)).toBe(false)
    expect(battleAlreadyRunToday([{ date: yesterday }, { date: today }], now)).toBe(true)
  })

  it('banner subtitle', () => {
    expect(battleBannerSub({ finalistCount: 1 })).toBe('Ready for the classroom challenge?')
    expect(battleBannerSub({ finalistCount: 3, everyoneDone: true })).toBe('Everyone has had a turn. 3 students got full marks.')
    expect(battleBannerSub({ finalistCount: 2 })).toBe('2 students have full marks so far.')
  })

  it('only remembers 3/5/7 as the default word count', () => {
    expect(savedBattleWordCount(5)).toBe(5)
    expect(savedBattleWordCount(10)).toBe(3)
    expect(savedBattleWordCount(undefined)).toBe(3)
  })
})

describe('word-set picking', () => {
  it('prefers words the class has not used recently', () => {
    const picked = pickBattleWords(words, ['w0', 'w1', 'w2'], 8, identity)
    expect(picked.map((w) => w.id)).toEqual(['w3', 'w4', 'w5', 'w6', 'w7', 'w8', 'w9', 'w0'])
  })

  it('deals distinct sets per fighter', () => {
    const sets = pickBattleWordSets(words, [], 3, 3)
    expect(sets).toHaveLength(3)
    const ids = sets.flat().map((w) => w.id)
    expect(ids).toHaveLength(9)
    expect(new Set(ids).size).toBe(9)
  })

  it('returns null when there are not enough words', () => {
    expect(pickBattleWordSets(words, [], 4, 3)).toBeNull()
    expect(pickBattleWordSets(words, ['w1'], 2, 5)).not.toBeNull()
  })
})
