import { shuffleArray, studentKey } from './util'

/* Word Battle (legacy 8695–9290), pure logic.
   After every student has had their turn, whoever scored full marks today can
   be put head-to-head. Every fighter gets their own DISTINCT words, drawn from
   words the class has not just used. Ranking is by correct answers, then by
   fastest total time. Battle results are stored separately from normal quiz
   results so they never distort a student's daily average. */

export const BATTLE_MAX_FIGHTERS = 10
export const BATTLE_WORD_OPTIONS = [3, 5, 7, 10, 15, 20]
export const BATTLE_SECOND_OPTIONS = [5, 10, 15, 20, 30, 45]
export const BATTLE_RESULTS_CAP = 200

// Only 3/5/7 are remembered as the default words-per-fighter.
export function savedBattleWordCount(value) {
  const n = parseInt(value, 10)
  return n === 3 || n === 5 || n === 7 ? n : 3
}

export function clampCustomWordCount(value) {
  return Math.max(1, Math.min(50, parseInt(value, 10) || 1))
}

export function isSameLocalDay(ts, ref = new Date()) {
  const d = new Date(ts)
  return d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth() && d.getDate() === ref.getDate()
}

// Today's best attempt per student, so a score filter can be applied to it.
export function todaysBattleScores(results, ref = new Date()) {
  const best = new Map()
  for (const r of results || []) {
    if (!r.date || !isSameLocalDay(r.date, ref)) continue
    if (!(r.total > 0)) continue
    const k = studentKey(r.name)
    const prev = best.get(k)
    if (!prev || r.score > prev.score) best.set(k, { name: r.name, score: r.score, total: r.total })
  }
  return [...best.values()]
}

// The distinct scores available today, highest first — these become the
// selectable buttons ("5/5", "4/5", ...) in the arena setup.
export function todaysScoreBuckets(results, ref = new Date()) {
  const map = new Map()
  for (const e of todaysBattleScores(results, ref)) {
    const key = e.score + '/' + e.total
    if (!map.has(key)) map.set(key, { key, score: e.score, total: e.total, names: [] })
    map.get(key).names.push(e.name)
  }
  return [...map.values()].sort((a, b) => (b.score / b.total) - (a.score / a.total) || b.total - a.total)
}

// Everyone who scored full marks today and is not absent.
export function todaysBattleFinalists(results, isAbsent = () => false, ref = new Date()) {
  return todaysBattleScores(results, ref).filter((e) => e.score === e.total).map((e) => e.name).filter((n) => !isAbsent(n))
}

export function battleAlreadyRunToday(battles, ref = new Date()) {
  return (battles || []).some((b) => b.date && isSameLocalDay(b.date, ref))
}

const hasName = (names, n) => names.some((x) => studentKey(x) === studentKey(n))

// Adds names (no duplicates, never above the fighter cap). Returns a new list.
export function addFighters(names, more, max = BATTLE_MAX_FIGHTERS) {
  const out = [...names]
  for (const n of more) {
    if (out.length >= max) break
    if (!hasName(out, n)) out.push(n)
  }
  return out
}

export const bucketIsOn = (names, bucket) => bucket.names.every((n) => hasName(names, n))

// Tapping an already-added score group removes it, so the buttons toggle.
export function toggleScoreBucket(names, bucket, max = BATTLE_MAX_FIGHTERS) {
  if (bucketIsOn(names, bucket)) return names.filter((x) => !hasName(bucket.names, x))
  return addFighters(names, bucket.names, max)
}

// Fresh words first (not in the class's recent list), then the rest.
export function pickBattleWords(words, recentIds, n, shuffle = shuffleArray) {
  const recent = new Set(recentIds || [])
  const fresh = words.filter((w) => !recent.has(w.id))
  const rest = words.filter((w) => recent.has(w.id))
  return shuffle(fresh).concat(shuffle(rest)).slice(0, Math.min(n, words.length))
}

// One DISTINCT set per fighter: no word is asked twice in the same battle, so
// nobody can pick up an answer from watching the fighter before them.
// Returns null when the class does not have enough words.
export function pickBattleWordSets(words, recentIds, fighters, wordsEach, shuffle = shuffleArray) {
  const need = fighters * wordsEach
  const pool = pickBattleWords(words, recentIds, need, shuffle)
  if (pool.length < need) return null
  const sets = []
  for (let i = 0; i < fighters; i++) sets.push(pool.slice(i * wordsEach, (i + 1) * wordsEach))
  return sets
}

// Most correct wins; a tie is settled by the faster total time, then name.
export function rankBattleRows(rows) {
  const t = (ms) => (ms == null ? Infinity : ms)
  return [...rows].sort((a, b) => (b.score - a.score) || (t(a.ms) - t(b.ms)) || a.name.localeCompare(b.name))
}

// Only a dead heat on BOTH score and time counts as joint champions.
export function battleChampions(ranked) {
  const top = ranked[0]
  if (!top) return []
  return ranked.filter((r) => r.score === top.score && r.ms === top.ms).map((r) => r.name)
}

// The record saved to classData.battles.
export function buildBattleEntry({ rows, sets, wordsEach, seconds, sourceMode, date = Date.now() }) {
  const ranked = rankBattleRows(rows)
  const usedWords = sets.flat()
  return {
    date,
    wordCount: wordsEach,
    seconds,
    words: usedWords.map((w) => w.word),
    champions: battleChampions(ranked),
    rows: ranked.map((r) => ({ name: r.name, score: r.score, total: r.total, ms: r.ms, words: r.words })),
    sourceMode,
  }
}

export function fmtBattleTime(ms) {
  if (ms == null) return '—'
  const s = ms / 1000
  return s < 60 ? s.toFixed(1) + 's' : Math.floor(s / 60) + 'm ' + Math.round(s % 60) + 's'
}

// Subtitle of the hub's battle banner.
export function battleBannerSub({ finalistCount, everyoneDone, ranToday }) {
  if (finalistCount < 2) return 'Ready for the classroom challenge?'
  if (ranToday) return 'A battle has already been played today — you can run another.'
  return everyoneDone
    ? 'Everyone has had a turn. ' + finalistCount + ' students got full marks.'
    : finalistCount + ' students have full marks so far.'
}
