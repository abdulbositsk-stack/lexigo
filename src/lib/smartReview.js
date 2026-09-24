import { pickRandom, shuffleArray, studentKey } from './util'

/*
  Smart review (legacy 4011-4129): picks a student's quiz words from their
  per-class history, and keeps a per-CLASS log of recently asked words so
  every student in a lesson doesn't get the same handful of words.
*/

// Words asked recently in this class (any student), oldest first.
export function recentClassWordIds(classData) {
  const v = classData && classData.recentWords
  return Array.isArray(v) ? v : []
}

// Reserve `ids` in the class log. It holds everything except one quiz's worth
// of words, so at least `count` words stay outside the log and the next
// student can always be served entirely from words the class hasn't just had.
// `total` = size of the class word list, `count` = quiz word count.
export function pushRecentClassWords(classData, ids, total, count = ids.length) {
  if (!classData) return
  const cap = Math.max(count, (total || 0) - count)
  const merged = recentClassWordIds(classData).filter((id) => !ids.includes(id)).concat(ids)
  classData.recentWords = merged.slice(Math.max(0, merged.length - cap))
}

// Split a student's words into the three smart-review pools.
export function reviewPools(words, hist = {}) {
  // Never asked to THIS student.
  const fresh = words.filter((w) => !hist[w.id])
  // Asked before and got wrong — worth repeating.
  const weak = words.filter((w) => hist[w.id] && hist[w.id].lastResult === false)
  // Asked before and got right — repeat only rarely, oldest and least-seen first.
  const known = words
    .filter((w) => hist[w.id] && hist[w.id].lastResult !== false)
    .sort((a, b) => ((hist[a.id].lastSeen || 0) - (hist[b.id].lastSeen || 0))
      || ((hist[a.id].totalSeen || 0) - (hist[b.id].totalSeen || 0)))
  return { fresh, weak, known }
}

// While there is still plenty of new material, at most ~20% of the quiz
// revisits previously-missed words.
export function reviewQuota(freshCount, weakCount, n) {
  return freshCount >= n ? Math.min(weakCount, Math.max(1, Math.round(n * 0.2))) : weakCount
}

export function pickWordsForStudent({ words = [], count = 5, history = {}, studentName = '', recentIds = [], smartReview = true } = {}) {
  const n = Math.min(count, words.length)
  if (!smartReview) return pickRandom(words, n)

  const hist = history[studentKey(studentName)] || {}
  const recent = recentIds || []
  const isRecent = (id) => recent.includes(id)
  const { fresh, weak, known } = reviewPools(words, hist)

  // Within each pool, words not used recently in this class come first. The
  // most recently used words sink to the very bottom, so if a small word list
  // forces a repeat it is the oldest one that comes back. (The legacy sort
  // was inverted and put the NEWEST recent word first — fixed here.)
  const stage = (list) => {
    const s = shuffleArray(list)
    return s.filter((w) => !isRecent(w.id))
      .concat(s.filter((w) => isRecent(w.id)).sort((a, b) => recent.indexOf(a.id) - recent.indexOf(b.id)))
  }

  const chosen = []
  const seen = new Set()
  const add = (list, limit = Infinity) => {
    for (const w of list) {
      if (chosen.length >= n || limit <= 0) return
      if (seen.has(w.id)) continue
      seen.add(w.id)
      chosen.push(w)
      limit--
    }
  }

  const quota = reviewQuota(fresh.length, weak.length, n)
  if (quota > 0) add(stage(weak), quota)
  add(stage(fresh)) // new to this student, and not just used in class
  add(stage(weak)) // then anything missed before
  add(stage(known)) // finally, mastered words as a last resort

  return shuffleArray(chosen).slice(0, n)
}
