import { studentKey } from './util'

// Pure quiz helpers (legacy startQuiz / renderQuiz / markWord / save).

// Per-word direction. "mixed" is a 50/50 coin flip; UZ→EN needs a Uzbek meaning.
export function quizDirectionsFor(words, direction, random = Math.random) {
  return words.map((w) => (direction === 'mixed'
    ? ((w.uzb && random() < 0.5) ? 'uz2en' : 'en2uz')
    : ((direction === 'uz2en' && w.uzb) ? 'uz2en' : 'en2uz')))
}

// What the class was shown for a word (English normally; Uzbek in UZ→EN).
export function quizPromptText(w, dir) {
  return dir === 'uz2en' ? (w.uzb || w.word) : w.word
}

// Where would "Next" go? A not-yet-marked word after the current one, or any
// other unmarked word. -1 when there is nowhere left to go.
export function findNextSkipTarget(marks, current) {
  const after = marks.findIndex((m, idx) => m === null && idx > current)
  if (after !== -1) return after
  return marks.findIndex((m, idx) => m === null && idx !== current)
}

// After marking word i: the next unmarked word after it, else any unmarked one.
export function nextAfterMark(marks, i, current) {
  const next = marks.findIndex((m, idx) => m === null && idx > i)
  if (next !== -1) return next
  const any = marks.findIndex((m) => m === null)
  return any !== -1 ? any : current
}

// 🌱 New / 🎯 Review / ⭐ Mastered badge for a word's history entry.
export function reviewBadgeFor(hist) {
  if (!hist) return { cls: 'review-new', label: '🌱 New' }
  if (hist.lastResult === false) return { cls: 'review-weak', label: '🎯 Review' }
  if ((hist.correctStreak || 0) >= 3) return { cls: 'review-mastered', label: '⭐ Mastered' }
  return null
}

export function buildQuizResult({ name, sourceMode, words, marks, startedAt, now = Date.now() }) {
  return {
    name,
    sourceMode,
    words: words.map((w, i) => ({ word: w.word, pass: marks[i] })),
    score: marks.filter(Boolean).length,
    total: words.length,
    date: now,
    durationMs: startedAt ? Math.max(0, now - startedAt) : null,
  }
}

// Per-word learning history (smart review), mutating `history` in place.
export function applyHistory(history, name, words, marks, now = Date.now()) {
  const key = studentKey(name)
  if (!history[key]) history[key] = {}
  words.forEach((w, i) => {
    const pass = marks[i]
    const prev = history[key][w.id] || { correctStreak: 0, totalSeen: 0 }
    history[key][w.id] = {
      correctStreak: pass ? (prev.correctStreak || 0) + 1 : 0,
      lastResult: pass,
      totalSeen: (prev.totalSeen || 0) + 1,
      lastSeen: now,
    }
  })
  return history
}

/* ---- Word data accessors (Teens/Adult enhanced fields; all optional) ---- */
export function getLeveledExamples(w) {
  const src = (w && w.examples && !Array.isArray(w.examples) && typeof w.examples === 'object') ? w.examples
    : (w && w.examplesLeveled && typeof w.examplesLeveled === 'object') ? w.examplesLeveled
      : null
  if (!src) return null
  const easy = (src.easy || '').toString().trim()
  const normal = (src.normal || '').toString().trim()
  const hard = (src.hard || '').toString().trim()
  if (!easy && !normal && !hard) return null
  return { easy, normal, hard }
}
export const getLegacyExamples = (w) => ((w && Array.isArray(w.examples)) ? w.examples.filter(Boolean) : [])
export const getCollocations = (w) => ((w && Array.isArray(w.collocations)) ? w.collocations.map((s) => String(s).trim()).filter(Boolean) : [])
export const getSynonyms = (w) => ((w && Array.isArray(w.synonyms)) ? w.synonyms.map((s) => String(s).trim()).filter(Boolean) : [])

// Kids hints: levelled examples, or the first three plain examples as easy/normal/hard.
export function kidsExamples(w) {
  const legacy = getLegacyExamples(w)
  return getLeveledExamples(w) || { easy: legacy[0] || '', normal: legacy[1] || '', hard: legacy[2] || '' }
}

// Best-effort first-name gender guess (common Uzbek + English names) so the
// "next student" card can show a friendly girl/boy emoji.
const FEMALE_FIRST_NAMES = new Set([
  'malika', 'dilnoza', 'zilola', 'gulnora', 'shahnoza', 'nodira', 'madina', 'sevinch', 'sevara', 'nilufar',
  'feruza', 'ziyoda', 'munisa', 'kamola', 'zarina', 'diyora', 'umida', 'gulbahor', 'shirin', 'mohira',
  'sabina', 'aziza', 'nigora', 'yulduz', 'anora', 'iroda', 'lola', 'zebo', 'rayhona', 'mehriniso', 'sarvinoz',
  'gulnoza', 'shakhnoza', 'dildora', 'laylo', 'mahliyo', 'xurshida', 'robiya', 'oydin', 'sadoqat', 'nozima',
  'amelia', 'emma', 'olivia', 'ava', 'sophia', 'isabella', 'mia', 'charlotte', 'harper', 'evelyn', 'abigail',
  'emily', 'elizabeth', 'sofia', 'ella', 'madison', 'scarlett', 'victoria', 'aria', 'grace', 'chloe', 'camila',
  'penelope', 'layla', 'riley', 'zoey', 'nora', 'lily', 'eleanor', 'hannah', 'lillian', 'addison', 'aubrey',
  'ellie', 'stella', 'natalie', 'zoe', 'leah', 'hazel', 'violet', 'aurora', 'savannah', 'audrey', 'brooklyn', 'bella', 'claire',
])
const MALE_FIRST_NAMES = new Set([
  'sardor', 'sherzod', 'jasur', 'aziz', 'botir', 'dilshod', 'farrux', 'bekzod', 'rustam', 'shohruh', 'islom',
  'otabek', 'javohir', 'ulugbek', 'akmal', 'anvar', 'bobur', 'davron', 'ergash', 'fayzullo', 'habib', 'ibrohim',
  'jamshid', 'komil', 'murod', 'nodirbek', 'odil', 'pulat', 'qodir', 'rasul', 'sanjar', 'temur', 'umid', 'xurshid',
  'yusuf', 'zafar', 'shokhrukh', 'asadbek', 'jahongir', 'bekzod', 'shahzod', 'elyor', 'sherali', 'abbos',
  'liam', 'noah', 'oliver', 'elijah', 'james', 'william', 'benjamin', 'lucas', 'henry', 'alexander', 'mason',
  'michael', 'ethan', 'daniel', 'jacob', 'logan', 'jackson', 'levi', 'sebastian', 'mateo', 'jack', 'owen',
  'theodore', 'aiden', 'samuel', 'joseph', 'john', 'david', 'wyatt', 'matthew', 'luke', 'asher', 'carter', 'julian',
  'grayson', 'leo', 'jayden', 'gabriel', 'isaac', 'lincoln', 'anthony', 'hudson', 'dylan', 'ezra', 'thomas',
  'charles', 'christopher', 'jaxon', 'maverick', 'josiah', 'isaiah', 'andrew', 'elias', 'joshua', 'nathan',
  'caleb', 'ryan', 'adrian', 'miles', 'eli', 'nolan', 'christian', 'aaron',
])

export function guessGenderEmoji(name) {
  const key = ((name || '').trim().split(/\s+/)[0] || '').toLowerCase()
  if (FEMALE_FIRST_NAMES.has(key)) return '👧'
  if (MALE_FIRST_NAMES.has(key)) return '👦'
  return '🧑'
}
