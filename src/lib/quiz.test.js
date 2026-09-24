import { describe, expect, it } from 'vitest'
import { applyHistory, buildQuizResult, findNextSkipTarget, guessGenderEmoji, kidsExamples, nextAfterMark, quizDirectionsFor, reviewBadgeFor } from './quiz'

describe('quiz helpers', () => {
  it('directions fall back to en2uz without uzb', () => {
    const words = [{ word: 'a', uzb: 'x' }, { word: 'b' }]
    expect(quizDirectionsFor(words, 'uz2en')).toEqual(['uz2en', 'en2uz'])
    expect(quizDirectionsFor(words, 'en2uz')).toEqual(['en2uz', 'en2uz'])
    expect(quizDirectionsFor(words, 'mixed', () => 0.1)).toEqual(['uz2en', 'en2uz'])
    expect(quizDirectionsFor(words, 'mixed', () => 0.9)).toEqual(['en2uz', 'en2uz'])
  })

  it('skip target and auto-advance', () => {
    expect(findNextSkipTarget([null, null, true], 0)).toBe(1)
    expect(findNextSkipTarget([null, true, true], 2)).toBe(0)
    expect(findNextSkipTarget([null, true, true], 0)).toBe(-1)
    expect(nextAfterMark([true, null, null], 0, 0)).toBe(1)
    expect(nextAfterMark([null, true, true], 2, 2)).toBe(0)
    expect(nextAfterMark([true, true], 1, 1)).toBe(1)
  })

  it('review badges', () => {
    expect(reviewBadgeFor(undefined).cls).toBe('review-new')
    expect(reviewBadgeFor({ lastResult: false }).cls).toBe('review-weak')
    expect(reviewBadgeFor({ lastResult: true, correctStreak: 3 }).cls).toBe('review-mastered')
    expect(reviewBadgeFor({ lastResult: true, correctStreak: 1 })).toBeNull()
  })

  it('result + history', () => {
    const words = [{ id: 'a', word: 'apple' }, { id: 'b', word: 'bee' }]
    const r = buildQuizResult({ name: 'Ann', sourceMode: 'kids', words, marks: [true, false], startedAt: 1000, now: 4000 })
    expect(r).toEqual({ name: 'Ann', sourceMode: 'kids', words: [{ word: 'apple', pass: true }, { word: 'bee', pass: false }], score: 1, total: 2, date: 4000, durationMs: 3000 })
    const h = { ann: { a: { correctStreak: 2, totalSeen: 4, lastResult: true } } }
    applyHistory(h, ' ANN', words, [true, false], 9)
    expect(h.ann.a).toEqual({ correctStreak: 3, lastResult: true, totalSeen: 5, lastSeen: 9 })
    expect(h.ann.b).toEqual({ correctStreak: 0, lastResult: false, totalSeen: 1, lastSeen: 9 })
  })

  it('kids examples and gender emoji', () => {
    expect(kidsExamples({ examples: ['x', 'y'] })).toEqual({ easy: 'x', normal: 'y', hard: '' })
    expect(kidsExamples({ examples: { easy: 'e', hard: 'h' } })).toEqual({ easy: 'e', normal: '', hard: 'h' })
    expect(guessGenderEmoji('Malika K')).toBe('👧')
    expect(guessGenderEmoji('sardor')).toBe('👦')
    expect(guessGenderEmoji('Zed')).toBe('🧑')
  })
})
