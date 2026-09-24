import { describe, expect, it } from 'vitest'
import {
  buildProgressBars, colorMapFor, computeClassInsights, computeGroupEntries, computeGroupStats,
  computeStreak, filterGroupEntries, filterResultsByDays, groupResultsByStudent, pctTier,
  quickSendRangeFor, rangeForCustom, rangeForDay, rangePreset, reporterRangeFor, sortGroupEntries,
} from './progress'

const DAY = 24 * 60 * 60 * 1000
const NOW = new Date(2026, 8, 24, 15, 30) // Thu 24 Sep 2026, 15:30 local
const at = (dayOffset, hour = 10) => new Date(2026, 8, 24 + dayOffset, hour).getTime()

// Minimal stand-in for the workspace store.
function fakeWs({ roster = [], results = [], words = 0 } = {}) {
  return {
    doc: { perClass: { c1: { roster: roster.map((name) => ({ name })) } } },
    resultsFor: () => results,
    quizWordsForClass: () => new Array(words).fill({}),
  }
}
const result = (name, score, total, date, words = []) => ({ name, score, total, date, words })

describe('pctTier', () => {
  it('uses the 80 / 50 thresholds', () => {
    expect(pctTier(null)).toBe('none')
    expect(pctTier(80)).toBe('high')
    expect(pctTier(79)).toBe('med')
    expect(pctTier(50)).toBe('med')
    expect(pctTier(49)).toBe('low')
  })
})

describe('range helpers', () => {
  it('today covers the local calendar day', () => {
    const r = rangePreset('today', NOW)
    expect(r.startTs).toBe(new Date(2026, 8, 24).getTime())
    expect(r.endTs - r.startTs).toBe(DAY)
    expect(r.slug).toBe('today')
  })
  it('yesterday ends where today starts', () => {
    expect(rangePreset('yesterday', NOW).endTs).toBe(rangePreset('today', NOW).startTs)
  })
  it('last7 is 7 whole days including today', () => {
    const r = rangePreset('last7', NOW)
    expect(r.startTs).toBe(new Date(2026, 8, 18).getTime())
    expect(r.endTs).toBe(new Date(2026, 8, 25).getTime())
  })
  it('month starts on the 1st', () => {
    expect(rangePreset('month', NOW).startTs).toBe(new Date(2026, 8, 1).getTime())
  })
  it('all / unknown is unbounded', () => {
    expect(rangePreset('all')).toMatchObject({ startTs: 0, endTs: Infinity, slug: 'all-time' })
    expect(rangePreset('nope').label).toBe('All time')
  })
  it('custom range is inclusive of the last day', () => {
    const r = rangeForCustom('2026-09-01', '2026-09-03')
    expect(r.startTs).toBe(new Date(2026, 8, 1).getTime())
    expect(r.endTs).toBe(new Date(2026, 8, 4).getTime())
    expect(r.slug).toBe('2026-09-01_to_2026-09-03')
    expect(rangeForDay('2026-09-02').endTs - rangeForDay('2026-09-02').startTs).toBe(DAY)
  })
  it('last session is the most recent quiz day', () => {
    const r = quickSendRangeFor('lastsession', [{ date: at(-3, 9) }, { date: at(-2, 23) }, {}], NOW)
    expect(r.startTs).toBe(new Date(2026, 8, 22).getTime())
    expect(r.slug).toBe('last-session')
    expect(quickSendRangeFor('lastsession', [], NOW).slug).toBe('today')
    expect(quickSendRangeFor('year', [], NOW).startTs).toBe(new Date(2026, 0, 1).getTime())
  })
  it('reporter ranges', () => {
    expect(reporterRangeFor('last7', {}, NOW).slug).toBe('last-7-days')
    expect(reporterRangeFor('whatever', {}, NOW).slug).toBe('today')
    expect(reporterRangeFor('custom', { from: '2026-09-01' })).toBeNull()
    expect(reporterRangeFor('custom', { from: '2026-09-01', to: '2026-09-02' }).slug).toBe('2026-09-01_to_2026-09-02')
  })
  it('filters by N days, today, and undated only under all time', () => {
    const list = [{ date: at(0) }, { date: at(-1) }, { date: at(-5) }, {}]
    expect(filterResultsByDays(list, 'all', NOW.getTime())).toHaveLength(4)
    expect(filterResultsByDays(list, 0, NOW.getTime())).toHaveLength(1)
    expect(filterResultsByDays(list, 2, NOW.getTime())).toHaveLength(2)
  })
})

describe('computeGroupStats', () => {
  it('ranks roster students and counts completion', () => {
    const ws = fakeWs({
      roster: ['Ali', 'Bobur', 'Zara'],
      results: [
        result('Ali', 4, 5, at(0)), result('ali ', 5, 5, at(-1)),
        result('Bobur', 2, 5, at(0)),
        result('Guest', 1, 2, at(0)), // not on the roster, still counted
      ],
    })
    const stats = computeGroupStats(ws, 'c1')
    expect(stats.total).toBe(4)
    expect(stats.completed).toBe(3)
    expect(stats.completionPct).toBe(75)
    expect(stats.avgScore).toBe(Math.round((90 + 40 + 50) / 3))
    expect(stats.highest).toBe(90)
    expect(stats.lowest).toBe(40)
    const ali = stats.entries.find((e) => e.name === 'Ali')
    expect(ali).toMatchObject({ pct: 90, attempts: 2, attempted: true, lastDate: at(0) })
    expect(stats.entries.find((e) => e.name === 'Zara')).toMatchObject({ pct: null, attempted: false })
  })
  it('is all zeros for an empty class', () => {
    expect(computeGroupStats(fakeWs(), 'c1')).toMatchObject({ total: 0, avgScore: 0, completionPct: 0, highest: 0 })
  })
  it('accepts a results override or a range', () => {
    const ws = fakeWs({ roster: ['Ali'], results: [result('Ali', 1, 2, at(-3)), result('Ali', 2, 2, at(0))] })
    expect(computeGroupEntries(ws, 'c1', [result('Ali', 0, 2, at(0))])[0].pct).toBe(0)
    expect(computeGroupEntries(ws, 'c1', rangePreset('today', NOW))[0].pct).toBe(100)
  })
  it('sorts and filters entries', () => {
    const entries = [
      { name: 'b', pct: 60, lastDate: 2 }, { name: 'a', pct: null, lastDate: 0 }, { name: 'c', pct: 90, lastDate: 1 },
    ]
    expect(sortGroupEntries(entries, 'score').map((e) => e.name)).toEqual(['c', 'b', 'a'])
    expect(sortGroupEntries(entries, 'alpha').map((e) => e.name)).toEqual(['a', 'b', 'c'])
    expect(sortGroupEntries(entries, 'date').map((e) => e.name)).toEqual(['b', 'c', 'a'])
    expect(filterGroupEntries(entries, 'med', '').map((e) => e.name)).toEqual(['b'])
    expect(filterGroupEntries(entries, 'all', ' C ').map((e) => e.name)).toEqual(['c'])
  })
})

describe('chart + insights', () => {
  it('aggregates to one bar per student per day past 50 bars', () => {
    const results = []
    for (let i = 0; i < 60; i++) results.push(result('Ali', i % 2 ? 1 : 0, 1, at(-(i % 3), 8) + i * 1000))
    const groups = groupResultsByStudent(results)
    const { bars, aggregated } = buildProgressBars(groups, colorMapFor(groups))
    expect(aggregated).toBe(true)
    expect(bars).toHaveLength(3)
    const few = buildProgressBars(groups, colorMapFor(groups), new Set(['ali']))
    expect(few.bars).toHaveLength(0)
  })
  it('counts the current day streak', () => {
    expect(computeStreak([{ date: at(0) }, { date: at(-1) }, { date: at(-3) }], NOW)).toBe(2)
    expect(computeStreak([{ date: at(-1) }], NOW)).toBe(0)
  })
  it('class insights: averages, completion, hardest words', () => {
    const w = (word, pass) => ({ word, pass })
    const ws = fakeWs({
      roster: ['Ali', 'Bobur'],
      results: [
        result('Ali', 1, 2, at(0), [w('cat', true), w('dog', false)]),
        result('Ali', 2, 2, at(-10), [w('cat', true), w('dog', true)]),
      ],
    })
    const ins = computeClassInsights(ws, 'c1', rangePreset('today', NOW), NOW)
    expect(ins.dailyAvg).toBe(50)
    expect(ins.completionRate).toBe(50)
    expect(ins.needsPractice.map((s) => s.name)).toEqual(['Ali'])
    expect(ins.mostDifficult.map((x) => x.word)).toEqual(['dog'])
    expect(ins.totalVocabPracticed).toBe(2)
    expect(computeClassInsights(ws, 'c1', rangePreset('all'), NOW).inRangeCount).toBe(2)
  })
})
