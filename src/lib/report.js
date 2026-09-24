// Group report for sharing (legacy computeTelegramReportForRange 12039 and
// the Uzbek captions 12156-12277). Pure: takes plain data, returns plain data.
import { aggregateWordStats, hardestWords, inRange, missedWordsForResult } from './progress'
import { studentKey } from './util'

export const TELEGRAM_QUOTES_UZ = [
  "Har bir kichik qadam katta muvaffaqiyat sari yo'l ochadi. 🌟",
  "Bilim — bu kelajakka qo'yilgan eng yaxshi sarmoya. 📘",
  "Bugungi mehnat — ertangi g'alaba! 💪",
  "Doimiy mashq mukammallikka olib boradi. 🎯",
  "Har bir yangi so'z — dunyoga ochilgan yangi eshik. 🚪✨",
  "Kichik yutuqlar katta orzularni yaqinlashtiradi. 🚀",
  "Bilim olish — eng qimmatli sovg'a, uni har kuni oching! 🎁",
]

export const pickTelegramQuote = (random = Math.random) => TELEGRAM_QUOTES_UZ[Math.floor(random() * TELEGRAM_QUOTES_UZ.length)]

export function fmtBattleTime(ms) {
  if (ms == null) return '—'
  const s = ms / 1000
  return s < 60 ? s.toFixed(1) + 's' : Math.floor(s / 60) + 'm ' + Math.round(s % 60) + 's'
}

// Every battle in the period, aggregated per fighter (battle progress, not
// only the latest match).
export function summarizeBattles(battlesInWindow) {
  if (!battlesInWindow.length) return null
  const by = {}
  battlesInWindow.forEach((b) => {
    const champs = new Set(b.champions || [])
    ;(b.rows || []).forEach((r) => {
      const key = studentKey(r.name)
      if (!by[key]) by[key] = { name: r.name, battles: 0, correct: 0, possible: 0, wins: 0, bestMs: null }
      const e = by[key]
      e.battles++
      e.correct += r.score
      e.possible += r.total
      if (champs.has(r.name)) e.wins++
      if (r.ms != null && (e.bestMs === null || r.ms < e.bestMs)) e.bestMs = r.ms
    })
  })
  const fighters = Object.values(by).map((e) => ({
    name: e.name, battles: e.battles, correct: e.correct, possible: e.possible,
    pct: e.possible ? Math.round((e.correct / e.possible) * 100) : 0,
    wins: e.wins, bestMs: e.bestMs,
  })).sort((a, b) => b.pct - a.pct || b.wins - a.wins || a.name.localeCompare(b.name))
  const latest = battlesInWindow[battlesInWindow.length - 1]
  return {
    count: battlesInWindow.length,
    fighters,
    average: fighters.length ? Math.round(fighters.reduce((a, f) => a + f.pct, 0) / fighters.length) : 0,
    latestChampions: latest.champions || [],
    latestTop: (latest.rows && latest.rows[0]) || null,
    latestDate: latest.date,
  }
}

/*
  Report for any date range: every student's score and missed words, who did
  not take part, the class's hardest words and battle progress.
  input: { className, unitName, roster: [{name}], results, battles, range, quote? }
*/
export function computeTelegramReport({ className = 'Class', unitName = '', roster = [], results = [], battles = [], range, quote }) {
  const rosterNames = roster.map((s) => s.name)
  const list = results.filter((r) => inRange(r, range))

  const byStudent = {}
  list.forEach((r) => {
    const key = studentKey(r.name)
    if (!byStudent[key]) byStudent[key] = { name: r.name, attempts: 0, correctSum: 0, totalSum: 0, missedSet: new Set(), lastDate: 0 }
    const e = byStudent[key]
    e.attempts++
    e.correctSum += r.score
    e.totalSum += r.total
    e.lastDate = Math.max(e.lastDate, r.date)
    missedWordsForResult(r).forEach((w) => e.missedSet.add(w))
  })
  const completedEntries = Object.values(byStudent).map((e) => ({
    name: e.name,
    attempts: e.attempts,
    correctSum: e.correctSum,
    totalSum: e.totalSum,
    pct: e.totalSum ? Math.round((e.correctSum / e.totalSum) * 100) : 0,
    missedWords: Array.from(e.missedSet),
  }))
  const completedKeys = new Set(completedEntries.map((e) => studentKey(e.name)))
  const missing = rosterNames.filter((n) => !completedKeys.has(studentKey(n)))
  const totalStudents = rosterNames.length || completedEntries.length

  const sorted = [...completedEntries].sort((a, b) => b.pct - a.pct || a.name.localeCompare(b.name))
  // Rank by distinct score: students on the same score share one place, and
  // when everyone scored the same there is no 1st/2nd/3rd at all.
  const distinctPcts = Array.from(new Set(sorted.map((e) => e.pct)))
  const podiumTiers = distinctPcts.slice(0, 3).map((pct, i) => ({ rank: i + 1, pct, names: sorted.filter((e) => e.pct === pct).map((e) => e.name) }))
  const n = completedEntries.length
  const battlesInWindow = battles.filter((b) => inRange(b, range))

  return {
    className,
    unitName,
    dateLabel: range.label,
    total: totalStudents,
    completed: completedEntries.map((e) => e.name),
    perStudent: sorted,
    missing,
    average: n ? Math.round(completedEntries.reduce((a, e) => a + e.pct, 0) / n) : 0,
    highest: n ? Math.max(...completedEntries.map((e) => e.pct)) : 0,
    lowest: n ? Math.min(...completedEntries.map((e) => e.pct)) : 0,
    smartCard: completedEntries.filter((e) => e.pct >= 80).map((e) => e.name),
    warningCard: completedEntries.filter((e) => e.pct < 50).map((e) => e.name),
    podiumTiers,
    noRanking: distinctPcts.length <= 1,
    battle: battlesInWindow.length ? battlesInWindow[battlesInWindow.length - 1] : null,
    battleSummary: summarizeBattles(battlesInWindow),
    overallDifficult: hardestWords(aggregateWordStats(list), 8),
    completionRate: totalStudents ? Math.round((n / totalStudents) * 100) : 0,
    quote: quote ?? pickTelegramQuote(),
  }
}

// Whoever scored highest, without awarding a "place".
function tgWinnersLine(report) {
  const t = (report.podiumTiers || [])[0]
  if (!t || !t.names.length) return null
  const shown = t.names.slice(0, 5).join(', ') + (t.names.length > 5 ? ' +' + (t.names.length - 5) : '')
  return `🌟 Eng yaxshi natija (${t.pct}%): ${shown}`
}

function tgBattleLine(report) {
  const bs = report.battleSummary
  if (!bs || !bs.latestTop) return null
  const who = bs.latestChampions.join(' & ')
  const many = bs.count > 1 ? ` (${bs.count} ta battle, o'rtacha ${bs.average}%)` : ''
  return bs.latestChampions.length > 1
    ? `⚔️ Battle g'olibi (teng): ${who} — ${bs.latestTop.score}/${bs.latestTop.total}${many}`
    : `⚔️ Battle g'olibi: ${who} — ${bs.latestTop.score}/${bs.latestTop.total}, ${fmtBattleTime(bs.latestTop.ms)}${many}`
}

function tgBattleDetailLines(report) {
  const bs = report.battleSummary
  if (!bs || !bs.fighters.length) return []
  const lines = [`⚔️ Battle natijalari${bs.count > 1 ? ` (${bs.count} ta battle)` : ''}:`]
  bs.fighters.forEach((f) => {
    const win = f.wins ? ` 🏆×${f.wins}` : ''
    const best = f.bestMs != null ? `, eng tez ${fmtBattleTime(f.bestMs)}` : ''
    lines.push(`   ${f.name}: ${f.correct}/${f.possible} (${f.pct}%)${win}${best}`)
  })
  lines.push('')
  return lines
}

// Short summary: fixed size no matter how many students (photo caption).
export function buildTelegramCaptionShort(report) {
  return [
    "📚 Lug'at mashqi hisoboti",
    `📅 Davr: ${report.dateLabel}`,
    `📘 Guruh: ${report.className}`,
    `👨‍🎓 Jami o'quvchilar: ${report.total}`,
    `✅ Topshirdi: ${report.completed.length}`,
    `❌ Topshirmadi: ${report.missing.length}`,
    `📊 Guruh o'rtacha natijasi: ${report.average}%`,
    `🏆 Eng yuqori natija: ${report.highest}%`,
    tgWinnersLine(report),
    tgBattleLine(report),
    `🟩 Smart Card olganlar: ${report.smartCard.length} nafar`,
    `🟥 Qo'shimcha mashq tavsiya etiladi: ${report.warningCard.length} nafar`,
    '',
    "Batafsil ma'lumot (har bir o'quvchi va xato so'zlar) quyidagi xabarda ⬇️",
  ].filter((l) => l !== null).join('\n')
}

// Full detailed text: every student's score and missed words.
export function buildTelegramCaption(report) {
  const lines = [
    "📚 Lug'at mashqi hisoboti — batafsil",
    `📅 Davr: ${report.dateLabel}`,
    `📘 Guruh: ${report.className}`,
    `📊 O'rtacha: ${report.average}%  ·  ✅ ${report.completed.length}/${report.total}`,
    '',
  ]
  report.perStudent.forEach((e) => {
    lines.push(`👨‍🎓 ${e.name}`)
    lines.push(`✅ ${studentScoreLabel(e)}`)
    if (e.missedWords.length) lines.push(`❌ Xato so'zlar: ${e.missedWords.join(', ')}`)
    else lines.push("Xato yo'q 🎉")
    lines.push('')
  })
  if (report.missing.length) {
    lines.push(`❌ Topshirmaganlar: ${report.missing.join(', ')}`)
    lines.push('')
  }
  lines.push(...tgBattleDetailLines(report))
  if (report.overallDifficult.length) {
    lines.push(`😖 Eng qiyin so'zlar: ${report.overallDifficult.map((w) => w.word).join(', ')}`)
    lines.push('')
  }
  lines.push('Smart Education 🦉')
  return lines.join('\n')
}

export const studentScoreLabel = (e) => (e.attempts === 1 ? `${e.correctSum}/${e.totalSum}` : `${e.correctSum}/${e.totalSum} (${e.pct}%)`)

// Telegram-safe chunks (default 4000 < 4096), split on line boundaries.
export function chunkTelegramText(text, maxLen = 4000) {
  if (text.length <= maxLen) return [text]
  const chunks = []
  let current = ''
  text.split('\n').forEach((line) => {
    const candidate = current ? current + '\n' + line : line
    if (candidate.length > maxLen) {
      if (current) chunks.push(current)
      current = line.length > maxLen ? line.slice(0, maxLen) : line
    } else {
      current = candidate
    }
  })
  if (current) chunks.push(current)
  return chunks
}

export function reportFileStem(report) {
  return ('lexigo-' + report.className + '-' + report.dateLabel)
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lexigo-report'
}
