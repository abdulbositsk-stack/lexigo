import { describe, expect, it } from 'vitest'
import { rangePreset } from './progress'
import {
  TELEGRAM_QUOTES_UZ, buildTelegramCaption, buildTelegramCaptionShort, chunkTelegramText,
  computeTelegramReport, fmtBattleTime, reportFileStem,
} from './report'

const NOW = new Date(2026, 8, 24, 15, 0)
const today = (h) => new Date(2026, 8, 24, h).getTime()
const w = (word, pass) => ({ word, pass })
const range = rangePreset('today', NOW)

function sample(extra = {}) {
  return computeTelegramReport({
    className: 'Monday 8:30',
    unitName: 'Unit 1',
    roster: [{ name: 'Ali' }, { name: 'Bobur' }, { name: 'Zara' }],
    results: [
      { name: 'Ali', score: 4, total: 5, date: today(9), words: [w('cat', true), w('dog', false), w('dog', false)] },
      { name: 'Ali', score: 5, total: 5, date: today(10), words: [w('cat', true)] },
      { name: 'Bobur', score: 2, total: 5, date: today(9), words: [w('dog', false), w('sun', false)] },
      { name: 'Zara', score: 5, total: 5, date: today(9) - 2 * 86400000, words: [] }, // out of range
    ],
    battles: [
      { date: today(11), champions: ['Ali'], rows: [{ name: 'Ali', score: 3, total: 3, ms: 12300 }, { name: 'Bobur', score: 1, total: 3, ms: 20000 }] },
    ],
    range,
    quote: 'Q',
    ...extra,
  })
}

describe('computeTelegramReport', () => {
  it('summarises the range', () => {
    const r = sample()
    expect(r.dateLabel).toBe('Today')
    expect(r.total).toBe(3)
    expect(r.completed).toEqual(['Ali', 'Bobur'])
    expect(r.missing).toEqual(['Zara'])
    expect(r.perStudent[0]).toMatchObject({ name: 'Ali', attempts: 2, correctSum: 9, totalSum: 10, pct: 90, missedWords: ['dog'] })
    expect(r.average).toBe(65)
    expect(r.highest).toBe(90)
    expect(r.lowest).toBe(40)
    expect(r.smartCard).toEqual(['Ali'])
    expect(r.warningCard).toEqual(['Bobur'])
    expect(r.completionRate).toBe(67)
    expect(r.overallDifficult.map((x) => x.word)).toEqual(['dog', 'sun'])
    expect(r.podiumTiers[0]).toEqual({ rank: 1, pct: 90, names: ['Ali'] })
    expect(r.noRanking).toBe(false)
    expect(r.battleSummary).toMatchObject({ count: 1, latestChampions: ['Ali'] })
    expect(r.battleSummary.fighters[0]).toMatchObject({ name: 'Ali', wins: 1, pct: 100, bestMs: 12300 })
    expect(r.quote).toBe('Q')
  })
  it('shares a tier between equal scores', () => {
    const r = computeTelegramReport({
      roster: [],
      results: [{ name: 'A', score: 1, total: 1, date: today(9) }, { name: 'B', score: 1, total: 1, date: today(9) }],
      range,
    })
    expect(r.total).toBe(2)
    expect(r.noRanking).toBe(true)
    expect(r.podiumTiers).toEqual([{ rank: 1, pct: 100, names: ['A', 'B'] }])
    expect(TELEGRAM_QUOTES_UZ).toContain(r.quote)
    expect(r.battleSummary).toBeNull()
  })
})

describe('captions', () => {
  it('detailed caption lists every student and missed words', () => {
    const text = buildTelegramCaption(sample())
    expect(text).toContain("📘 Guruh: Monday 8:30")
    expect(text).toContain('✅ 9/10 (90%)')
    expect(text).toContain('✅ 2/5')
    expect(text).toContain("❌ Xato so'zlar: dog, sun")
    expect(text).toContain('❌ Topshirmaganlar: Zara')
    expect(text).toContain('   Ali: 3/3 (100%) 🏆×1, eng tez 12.3s')
    expect(text.endsWith('Smart Education 🦉')).toBe(true)
  })
  it('short caption stays compact', () => {
    const text = buildTelegramCaptionShort(sample())
    expect(text).toContain("🌟 Eng yaxshi natija (90%): Ali")
    expect(text).toContain("⚔️ Battle g'olibi: Ali — 3/3, 12.3s")
    expect(text).toContain('❌ Topshirmadi: 1')
  })
  it('formats battle times and file names', () => {
    expect(fmtBattleTime(null)).toBe('—')
    expect(fmtBattleTime(65000)).toBe('1m 5s')
    expect(reportFileStem(sample())).toBe('lexigo-monday-8-30-today')
  })
})

describe('chunkTelegramText', () => {
  it('keeps short text whole', () => {
    expect(chunkTelegramText('hello')).toEqual(['hello'])
  })
  it('splits on line boundaries under the limit', () => {
    const text = ['aaaa', 'bbbb', 'cccc'].join('\n')
    expect(chunkTelegramText(text, 9)).toEqual(['aaaa\nbbbb', 'cccc'])
  })
  it('truncates a single over-long line', () => {
    expect(chunkTelegramText('abcdefghij\nxy', 4)).toEqual(['abcd', 'xy'])
  })
  it('never exceeds the default limit', () => {
    const text = Array.from({ length: 500 }, (_, i) => 'Student ' + i + ' — ' + 'x'.repeat(20)).join('\n')
    const chunks = chunkTelegramText(text)
    expect(chunks.length).toBeGreaterThan(1)
    expect(chunks.every((c) => c.length <= 4000)).toBe(true)
    expect(chunks.join('\n')).toBe(text)
  })
})
