// Progress / statistics helpers (legacy "ANALYTICS LIBRARY", 9933-10300 and
// the #panel-progress chart code 4344-4737). Everything here is pure: it
// reads the workspace store `ws` (only `ws.resultsFor`, `ws.battlesFor`,
// `ws.doc.perClass` and `ws.quizWordsForClass`) and never mutates it.
import { createApp, nextTick } from 'vue'
import { studentKey } from './util'

const DAY = 24 * 60 * 60 * 1000

export const CHART_COLORS = ['#2f6fed', '#e0453f', '#28a058', '#e0a83f', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316', '#64748b', '#7c3aed']

export const GP_ACCENTS = [
  'linear-gradient(90deg,#2651c8,#6ea8ff)',
  'linear-gradient(90deg,#e0793f,#ffab5c)',
  'linear-gradient(90deg,#1e8a4c,#4fce89)',
  'linear-gradient(90deg,#8b5cf6,#c4a8ff)',
  'linear-gradient(90deg,#c73630,#ff8f8a)',
  'linear-gradient(90deg,#0e8f9e,#5cd6e6)',
]

// 'high' (80%+), 'med' (50-79%), 'low' (<50%), 'none' (not attempted).
export function pctTier(pct) {
  if (pct === null || pct === undefined) return 'none'
  if (pct >= 80) return 'high'
  if (pct >= 50) return 'med'
  return 'low'
}

export const resultPct = (r) => (r.total ? (r.score / r.total) * 100 : 0)

/* ---------- Date ranges: { startTs, endTs (exclusive), label, slug } ---------- */

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

export function rangePreset(name, now = new Date()) {
  const todayStart = startOfDay(now)
  switch (name) {
    case 'today':
      return { startTs: todayStart, endTs: todayStart + DAY, label: 'Today', slug: 'today' }
    case 'yesterday':
      return { startTs: todayStart - DAY, endTs: todayStart, label: 'Yesterday', slug: 'yesterday' }
    case 'last7':
      return { startTs: todayStart - 6 * DAY, endTs: todayStart + DAY, label: 'Last 7 days', slug: 'last-7-days' }
    case 'month': {
      const m = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
      return { startTs: m, endTs: todayStart + DAY, label: now.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }), slug: 'monthly' }
    }
    case 'all':
    default:
      return { startTs: 0, endTs: Infinity, label: 'All time', slug: 'all-time' }
  }
}

function parseDateInput(str) {
  const [y, m, d] = String(str).split('-').map(Number)
  return new Date(y, m - 1, d).getTime()
}

// A specific calendar day (from an <input type=date> value "YYYY-MM-DD").
export function rangeForDay(dateStr) {
  const start = parseDateInput(dateStr)
  return { startTs: start, endTs: start + DAY, label: new Date(start).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }), slug: dateStr }
}

// A custom inclusive day range from two <input type=date> values.
export function rangeForCustom(fromStr, toStr) {
  const start = parseDateInput(fromStr)
  const end = parseDateInput(toStr) + DAY
  const label = new Date(start).toLocaleDateString() + ' – ' + new Date(end - 1).toLocaleDateString()
  return { startTs: start, endTs: end, label, slug: fromStr + '_to_' + toStr }
}

// Report ranges. "Last session" = the most recent day anyone was quizzed.
export function quickSendRangeFor(mode, results = [], now = new Date()) {
  if (mode === 'lastsession') {
    const dated = results.filter((s) => s.date).map((s) => s.date)
    if (!dated.length) return rangePreset('today', now)
    const last = new Date(Math.max(...dated))
    const start = startOfDay(last)
    return { startTs: start, endTs: start + DAY, label: 'Last session (' + last.toLocaleDateString() + ')', slug: 'last-session' }
  }
  if (mode === 'year') {
    const start = new Date(now.getFullYear(), 0, 1).getTime()
    return { startTs: start, endTs: now.getTime() + 1, label: String(now.getFullYear()), slug: 'yearly' }
  }
  return rangePreset(mode, now)
}

// Range used by the reporter card: today / last7 / month / custom {from, to}.
export function reporterRangeFor(mode, custom = {}, now = new Date()) {
  if (mode === 'custom') {
    if (!custom.from || !custom.to) return null
    return rangeForCustom(custom.from, custom.to)
  }
  if (mode === 'last7' || mode === 'month') return quickSendRangeFor(mode, [], now)
  return quickSendRangeFor('today', [], now)
}

export const inRange = (r, range) => !!r.date && r.date >= range.startTs && r.date < range.endTs

export function resultsInRange(ws, classId, range) {
  return ws.resultsFor(classId).filter((r) => inRange(r, range))
}

/* ---------- Class progress panel ranges ('all' | 0 = today | N days) ---------- */

export function progressRangeLabel(days) {
  if (days === 'all') return 'All time'
  if (days === 0) return 'Today'
  if (days === 7) return 'Last 7 days (weekly)'
  if (days === 30) return 'Last 30 days (monthly)'
  if (days === 365) return 'Last 365 days (yearly)'
  return 'Last ' + days + ' day' + (days === 1 ? '' : 's')
}

export function progressRangeSlug(days) {
  if (days === 'all') return 'all-time'
  if (days === 0) return 'daily'
  if (days === 7) return 'weekly'
  if (days === 30) return 'monthly'
  if (days === 365) return 'yearly'
  return 'last-' + days + 'd'
}

export function filterResultsByDays(results, days, now = Date.now()) {
  return results.filter((s) => {
    if (!s.date) return days === 'all' // entries with no timestamp only show under "All time"
    if (days === 'all') return true
    if (days === 0) {
      const d = new Date(s.date)
      const n = new Date(now)
      return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate()
    }
    return now - s.date <= days * DAY
  })
}

/* ---------- Per-student grouping + stats ---------- */

// { key: { name, points: [{date, pct}] } } — only dated results, time-ordered.
export function groupResultsByStudent(data) {
  const groups = {}
  data.filter((s) => s.date).forEach((s) => {
    const key = studentKey(s.name)
    if (!groups[key]) groups[key] = { name: s.name || 'Unknown', points: [] }
    groups[key].points.push({ date: s.date, pct: Math.round(resultPct(s)) })
  })
  Object.values(groups).forEach((g) => g.points.sort((a, b) => a.date - b.date))
  return groups
}

// Key -> chart colour, shared by the chart, legend and leaderboard.
export function colorMapFor(groups) {
  const map = {}
  Object.keys(groups).forEach((key, idx) => { map[key] = CHART_COLORS[idx % CHART_COLORS.length] })
  return map
}

export function progressStats(data) {
  if (!data.length) return null
  return {
    total: data.length,
    students: new Set(data.map((s) => studentKey(s.name))).size,
    avgPct: Math.round(data.reduce((a, s) => a + resultPct(s), 0) / data.length),
    perfect: data.filter((s) => s.score === s.total).length,
  }
}

// Every student ranked by average score (highest first).
export function rankLeaderboard(groups) {
  return Object.keys(groups).map((key) => {
    const pts = groups[key].points
    const avg = Math.round(pts.reduce((a, p) => a + p.pct, 0) / pts.length)
    return { key, name: groups[key].name, avg, count: pts.length }
  }).sort((a, b) => b.avg - a.avg || a.name.localeCompare(b.name))
}

// Flat, time-ordered bars. Once there are more than 50 they are averaged into
// one bar per student per calendar day so the trend stays readable.
export function buildProgressBars(groups, colorMap, hidden = new Set()) {
  let bars = []
  Object.keys(groups).forEach((key) => {
    if (hidden.has(key)) return
    groups[key].points.forEach((p) => bars.push({ date: p.date, pct: p.pct, name: groups[key].name, color: colorMap[key] }))
  })
  bars.sort((a, b) => a.date - b.date)
  let aggregated = false
  if (bars.length > 50) {
    aggregated = true
    const byDay = {}
    bars.forEach((b) => {
      const d = new Date(b.date)
      const dayKey = d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate() + '|' + b.name
      if (!byDay[dayKey]) byDay[dayKey] = { date: startOfDay(d), name: b.name, color: b.color, sum: 0, n: 0 }
      byDay[dayKey].sum += b.pct
      byDay[dayKey].n++
    })
    bars = Object.values(byDay).map((x) => ({ date: x.date, pct: Math.round(x.sum / x.n), name: x.name, color: x.color }))
    bars.sort((a, b) => a.date - b.date)
  }
  return { bars, aggregated }
}

/* ---------- Group (class) ranking ---------- */

const rosterOf = (ws, classId) => ws.doc.perClass[classId]?.roster || []

// One entry per roster student (average %, attempts, last date), plus anyone
// with results who is no longer on the roster. The third argument is either
// a results array (e.g. an archived snapshot) or a date range.
export function computeGroupEntries(ws, classId, resultsOrRange) {
  let results
  if (Array.isArray(resultsOrRange)) results = resultsOrRange
  else {
    results = ws.resultsFor(classId)
    if (resultsOrRange && resultsOrRange.startTs !== undefined) results = results.filter((r) => inRange(r, resultsOrRange))
  }
  const grouped = groupResultsByStudent(results)
  const seen = new Set()
  const summarize = (name, g) => ({
    name,
    pct: Math.round(g.points.reduce((a, p) => a + p.pct, 0) / g.points.length),
    attempts: g.points.length,
    lastDate: Math.max(...g.points.map((p) => p.date)),
    attempted: true,
  })
  const entries = rosterOf(ws, classId).map((s) => {
    const key = studentKey(s.name)
    seen.add(key)
    const g = grouped[key]
    if (g && g.points.length) return summarize(s.name, g)
    return { name: s.name, pct: null, attempts: 0, lastDate: 0, attempted: false }
  })
  Object.keys(grouped).forEach((key) => {
    if (!seen.has(key)) entries.push(summarize(grouped[key].name, grouped[key]))
  })
  return entries
}

export function computeGroupStats(ws, classId, resultsOrRange) {
  const entries = computeGroupEntries(ws, classId, resultsOrRange)
  const attempted = entries.filter((e) => e.attempted)
  const total = entries.length
  const completed = attempted.length
  return {
    entries,
    total,
    completed,
    completionPct: total ? Math.round((completed / total) * 100) : 0,
    avgScore: completed ? Math.round(attempted.reduce((a, e) => a + e.pct, 0) / completed) : 0,
    highest: completed ? Math.max(...attempted.map((e) => e.pct)) : 0,
    lowest: completed ? Math.min(...attempted.map((e) => e.pct)) : 0,
  }
}

export function sortGroupEntries(entries, mode) {
  const arr = [...entries]
  if (mode === 'alpha') arr.sort((a, b) => a.name.localeCompare(b.name))
  else if (mode === 'date') arr.sort((a, b) => (b.lastDate || 0) - (a.lastDate || 0) || a.name.localeCompare(b.name))
  else {
    arr.sort((a, b) => {
      if (a.pct === null && b.pct === null) return a.name.localeCompare(b.name)
      if (a.pct === null) return 1
      if (b.pct === null) return -1
      return b.pct - a.pct || a.name.localeCompare(b.name)
    })
  }
  return arr
}

export function filterGroupEntries(entries, tier, query) {
  let arr = entries
  if (tier !== 'all') arr = arr.filter((e) => pctTier(e.pct) === tier)
  const q = (query || '').trim().toLowerCase()
  if (q) arr = arr.filter((e) => e.name.toLowerCase().includes(q))
  return arr
}

export const formatEntryDate = (ts) => (ts ? new Date(ts).toLocaleDateString() : 'Not attempted')

/* ---------- Words ---------- */

// Words a student got wrong in one quiz result, in original order, deduped.
export function missedWordsForResult(result) {
  const seen = new Set()
  const out = []
  ;(result.words || []).forEach((w) => {
    if (w.pass === false && !seen.has(w.word)) { seen.add(w.word); out.push(w.word) }
  })
  return out
}

// Correct/wrong tallies per word across a set of results.
export function aggregateWordStats(results) {
  const stats = {}
  results.forEach((r) => (r.words || []).forEach((w) => {
    if (!stats[w.word]) stats[w.word] = { word: w.word, correct: 0, wrong: 0 }
    if (w.pass) stats[w.word].correct++
    else stats[w.word].wrong++
  }))
  return stats
}

export function hardestWords(wordStats, limit) {
  return Object.values(wordStats).filter((w) => w.wrong > 0)
    .sort((a, b) => b.wrong / (b.wrong + b.correct) - a.wrong / (a.wrong + a.correct) || b.wrong - a.wrong)
    .slice(0, limit)
}

export function easiestWords(wordStats, limit) {
  return Object.values(wordStats).filter((w) => w.correct > 0)
    .sort((a, b) => b.correct / (b.correct + b.wrong) - a.correct / (a.correct + a.wrong) || b.correct - a.correct)
    .slice(0, limit)
}

export function formatDuration(ms) {
  if (!ms || ms < 1000) return '—'
  const totalMin = Math.round(ms / 60000)
  if (totalMin < 60) return totalMin + ' min'
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  return h + 'h ' + (m ? m + 'm' : '')
}

// Current streak of consecutive calendar days (ending today) with a quiz.
export function computeStreak(resultsForStudent, now = new Date()) {
  const dayKey = (d) => d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate()
  const days = new Set(resultsForStudent.filter((r) => r.date).map((r) => dayKey(new Date(r.date))))
  let streak = 0
  const cursor = new Date(now)
  while (days.has(dayKey(cursor))) {
    streak++
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}

// Full stat bundle for one student within a class for a date range.
export function computeStudentInsights(ws, classId, studentName, range, now = new Date()) {
  const key = studentKey(studentName)
  const all = ws.resultsFor(classId).filter((r) => studentKey(r.name) === key)
  const list = all.filter((r) => inRange(r, range))
  const count = list.length

  const vocabSet = new Set()
  const lastCorrect = {} // word -> latest date answered correctly ("recently learned")
  const wrongCount = {}
  list.forEach((r) => (r.words || []).forEach((w) => {
    vocabSet.add(w.word)
    if (w.pass) { if (!lastCorrect[w.word] || r.date > lastCorrect[w.word]) lastCorrect[w.word] = r.date }
    else wrongCount[w.word] = (wrongCount[w.word] || 0) + 1
  }))
  const totalWordsAvailable = ws.quizWordsForClass(classId).length

  return {
    name: studentName,
    quizzesCompleted: count,
    vocabLearned: vocabSet.size,
    avgScore: count ? Math.round(list.reduce((a, r) => a + resultPct(r), 0) / count) : 0,
    streak: computeStreak(all, now),
    smartCards: list.filter((r) => resultPct(r) >= 80).length,
    warningCards: list.filter((r) => resultPct(r) < 50).length,
    timeSpentMs: list.reduce((a, r) => a + (r.durationMs || r.total * 10000), 0),
    completionPct: totalWordsAvailable ? Math.min(100, Math.round((vocabSet.size / totalWordsAvailable) * 100)) : 0,
    recentVocab: Object.keys(lastCorrect).sort((a, b) => lastCorrect[b] - lastCorrect[a]).slice(0, 12),
    difficultVocab: Object.keys(wrongCount).sort((a, b) => wrongCount[b] - wrongCount[a]).slice(0, 12).map((w) => ({ word: w, misses: wrongCount[w] })),
    resultsInRange: list,
  }
}

// Whole-class insights for a range, plus daily/weekly/monthly averages that
// are always computed regardless of the selected range.
export function computeClassInsights(ws, classId, range, now = new Date()) {
  const results = ws.resultsFor(classId)
  const list = results.filter((r) => inRange(r, range))
  const avgOf = (arr) => (arr.length ? Math.round(arr.reduce((a, r) => a + resultPct(r), 0) / arr.length) : null)
  const within = (name) => results.filter((r) => inRange(r, rangePreset(name, now)))

  const rosterNames = rosterOf(ws, classId).map((s) => s.name)
  const byStudent = groupResultsByStudent(list)
  const attemptedKeys = Object.keys(byStudent)
  const completionRate = rosterNames.length
    ? Math.round((attemptedKeys.filter((k) => rosterNames.some((n) => studentKey(n) === k)).length / rosterNames.length) * 100)
    : 0

  const ranked = attemptedKeys.map((k) => {
    const pts = byStudent[k].points
    return { name: byStudent[k].name, avg: Math.round(pts.reduce((a, p) => a + p.pct, 0) / pts.length), attempts: pts.length }
  }).sort((a, b) => b.avg - a.avg || a.name.localeCompare(b.name))

  const wordStats = aggregateWordStats(list)
  return {
    dailyAvg: avgOf(within('today')),
    weeklyAvg: avgOf(within('last7')),
    monthlyAvg: avgOf(within('month')),
    completionRate,
    topStudents: ranked.slice(0, 5),
    needsPractice: ranked.filter((r) => r.avg < 60).slice(-5).reverse(),
    mostDifficult: hardestWords(wordStats, 10),
    mostCorrect: easiestWords(wordStats, 10),
    totalVocabPracticed: Object.keys(wordStats).length,
    inRangeCount: list.length,
  }
}

// "Unit 3, Unit 4" — the class's selected units, for report headers.
export function classUnitLabel(ws, classId) {
  const cls = ws.classById(classId)
  if (!cls || !cls.groupTypeId) return ''
  const ids = ws.selectedUnitIds(classId, cls.groupTypeId)
  return ws.unitsOfGroup(cls.groupTypeId).filter((u) => ids.includes(u.id)).map((u) => u.name).join(', ')
}

/* ---------- PDF export (html2canvas + jsPDF, A4 portrait, paginated) ---------- */
export async function exportElementToPdf(el, filename) {
  const { default: html2canvas } = await import('html2canvas')
  const canvas = await html2canvas(el, { backgroundColor: '#ffffff', scale: 2 })
  const { jsPDF } = await import('jspdf')
  const pageWmm = 210
  const pageHmm = 297
  const imgHmm = (canvas.height * pageWmm) / canvas.width
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const imgData = canvas.toDataURL('image/png')
  let heightLeft = imgHmm
  pdf.addImage(imgData, 'PNG', 0, 0, pageWmm, imgHmm)
  heightLeft -= pageHmm
  while (heightLeft > 0) {
    pdf.addPage()
    pdf.addImage(imgData, 'PNG', 0, heightLeft - imgHmm, pageWmm, imgHmm)
    heightLeft -= pageHmm
  }
  pdf.save(filename)
}

export const safeFileName = (name) => String(name || 'class').replace(/[^a-z0-9]+/gi, '-').toLowerCase()

// Mounts a component off-screen (for html2canvas captures). Call the returned
// `destroy()` when done.
export async function renderOffscreen(component, props) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createApp(component, props)
  app.mount(host)
  await nextTick()
  return {
    el: host.firstElementChild,
    destroy() { app.unmount(); host.remove() },
  }
}
