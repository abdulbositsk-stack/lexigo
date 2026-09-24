<script setup>
import { computed, ref } from 'vue'
import { useWorkspace } from '../../stores/workspace'
import { CHART_COLORS, groupResultsByStudent } from '../../lib/progress'

// Today's session block: class stat cards + a ranked leaderboard for a
// chosen period, with trend arrows against the period right before it.
const props = defineProps({ classId: { type: String, required: true } })

const workspace = useWorkspace()

const RESULTS_RANGES = [
  { v: 0, label: 'Today' },
  { v: 7, label: 'Weekly' },
  { v: 30, label: 'Monthly' },
  { v: 365, label: 'Yearly' },
  { v: 'all', label: 'All time' },
]
const MEDALS = ['🥇', '🥈', '🥉']

const range = ref(0) // default to today — the lesson just finished
const customDays = ref('')
const customInput = ref(null)

const students = computed(() => workspace.resultsFor(props.classId))

const stats = computed(() => {
  const list = students.value
  const total = list.length
  const avgScore = list.reduce((a, s) => a + s.score, 0) / total
  const avgTotal = list.reduce((a, s) => a + s.total, 0) / total
  return {
    total,
    avgPct: Math.round(avgScore / avgTotal * 100),
    perfect: list.filter((s) => s.score === s.total).length,
  }
})

function rangeLabel(r) {
  if (r === 'all') return 'All time'
  if (r === 0) return 'Today'
  if (r === 7) return 'Last 7 days'
  if (r === 30) return 'Last 30 days'
  if (r === 365) return 'Last 365 days'
  return 'Last ' + r + ' day' + (r === 1 ? '' : 's')
}

// Window [start, end) in ms; `back = 1` is the equally long window before it.
function rangeWindow(r, back) {
  const now = new Date()
  if (r === 'all') return { start: -Infinity, end: Infinity }
  if (r === 0) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back)
    return { start: d.getTime(), end: d.getTime() + 86400000 }
  }
  const span = r * 86400000
  const end = Date.now() - back * span
  return { start: end - span, end }
}

function resultsInWindow(r, back) {
  if (r === 'all') return back ? [] : students.value.slice()
  const w = rangeWindow(r, back)
  return students.value.filter((s) => s.date && s.date >= w.start && s.date < w.end)
}

function avgPctOf(list) {
  if (!list.length) return null
  return Math.round(list.reduce((a, s) => a + (s.score / s.total * 100), 0) / list.length)
}

const data = computed(() => resultsInWindow(range.value, 0))
const prev = computed(() => resultsInWindow(range.value, 1))
const rangeAvg = computed(() => avgPctOf(data.value))

const summary = computed(() => {
  const list = data.value
  if (!list.length) return null
  const avg = avgPctOf(list)
  const prevAvg = avgPctOf(prev.value)
  let delta = null
  if (prevAvg !== null && range.value !== 'all') {
    const d = avg - prevAvg
    delta = {
      cls: d > 0 ? 'up' : (d < 0 ? 'down' : 'flat'),
      text: (d > 0 ? '▲' : (d < 0 ? '▼' : '—')) + ' ' + (d > 0 ? '+' : '') + d
        + '% vs previous ' + (range.value === 0 ? 'day' : range.value + ' days'),
    }
  }
  return {
    count: list.length,
    students: new Set(list.map((s) => (s.name || '').trim().toLowerCase())).size,
    avg,
    perfect: list.filter((s) => s.score === s.total).length,
    delta,
  }
})

const ranked = computed(() => {
  const groups = groupResultsByStudent(data.value)
  const prevGroups = groupResultsByStudent(prev.value)
  const mean = (pts) => Math.round(pts.reduce((a, p) => a + p.pct, 0) / pts.length)
  return Object.keys(groups).map((key, idx) => {
    const pts = groups[key].points
    const avg = mean(pts)
    const pg = prevGroups[key]
    const trend = pg && pg.points.length ? avg - mean(pg.points) : null
    return {
      key,
      name: groups[key].name,
      color: CHART_COLORS[idx % CHART_COLORS.length],
      avg,
      count: pts.length,
      last: pts.length ? pts[pts.length - 1].pct : null,
      trend,
    }
  }).sort((a, b) => b.avg - a.avg || a.name.localeCompare(b.name))
})

function setRange(r) {
  range.value = r
  customDays.value = RESULTS_RANGES.some((x) => String(x.v) === String(r)) ? '' : r
}

function applyCustomRange() {
  const n = parseInt(customDays.value, 10)
  if (!n || n < 1) { customInput.value?.focus(); return }
  setRange(n)
}

// Legacy clearAll(): wipes this mode's live results (the other mode's stay).
function clearAll() {
  if (!confirm('Clear all student results?')) return
  const record = workspace.classData(props.classId)
  record.results = record.results.filter((r) => !workspace.visibleInMode(r))
}

function resetSmartReviewHistory() {
  if (!confirm('Reset smart review history for this class? Every word will count as "never seen" again for all students.')) return
  workspace.classData(props.classId).history = {}
  alert('Smart review history cleared for this class.')
}
</script>

<template>
  <div class="session-block">
    <div id="results-container">
      <div v-if="!students.length" class="empty-state"><span class="empty-icon">👥</span>No students yet. Enter a name above to begin.</div>
      <div v-else class="card" style="padding:14px 16px;">
        <div class="section-title" style="margin-bottom:10px;">&#128200; Students&#39; progress</div>
        <div id="resultsRangeRow" class="rr-range-row">
          <button
            v-for="r in RESULTS_RANGES" :key="r.v" class="btn btn-sm rr-btn"
            :class="{ 'btn-primary': String(r.v) === String(range) }" :data-range="r.v"
            @click="setRange(r.v)"
          >{{ r.label }}</button>
          <span class="rr-custom">
            <input id="resultsCustomDays" ref="customInput" v-model="customDays" type="number" min="1" max="3650" placeholder="e.g. 14" @keydown.enter="applyCustomRange" />
            <span class="hint" style="margin:0;">days</span>
            <button class="btn btn-sm" @click="applyCustomRange">Show</button>
          </span>
        </div>
        <div id="resultsRangeSummary">
          <div v-if="summary" class="rr-summary">
            <span class="rr-sum-item"><b>{{ summary.count }}</b> quiz{{ summary.count !== 1 ? 'zes' : '' }}</span>
            <span class="rr-sum-item"><b>{{ summary.students }}</b> student{{ summary.students !== 1 ? 's' : '' }}</span>
            <span class="rr-sum-item"><b>{{ summary.avg }}%</b> average</span>
            <span class="rr-sum-item"><b>{{ summary.perfect }}</b> perfect</span>
            <span v-if="summary.delta" class="rr-delta" :class="summary.delta.cls">{{ summary.delta.text }}</span>
          </div>
        </div>
        <div id="resultsBarChart">
          <div v-if="!ranked.length" class="empty-state">
            <span class="empty-icon">&#128200;</span>No quizzes in this period ({{ rangeLabel(range) }}). Try a wider range.
          </div>
          <template v-else>
            <div v-for="(r, i) in ranked" :key="r.key" class="lb-row">
              <div class="lb-row-top">
                <span v-if="i < 3" class="lb-medal">{{ MEDALS[i] }}</span>
                <span v-else class="lb-rank">{{ i + 1 }}</span>
                <span class="lb-name">{{ r.name }}</span>
                <span v-if="r.trend !== null && r.trend !== 0" class="rr-trend" :class="r.trend > 0 ? 'up' : 'down'">{{ r.trend > 0 ? '▲' : '▼' }} {{ Math.abs(r.trend) }}%</span>
                <span v-else-if="r.trend === 0" class="rr-trend flat">&#8212;</span>
                <span class="lb-value">{{ r.avg }}%</span>
              </div>
              <div class="lb-bar-track">
                <div class="lb-bar-fill" :style="{ width: Math.max(2, r.avg) + '%', background: r.color }"></div>
                <div v-if="rangeAvg !== null" class="lb-avg-line" :style="{ left: Math.max(0, Math.min(100, rangeAvg)) + '%' }"></div>
              </div>
              <div class="lb-count">{{ r.count }} quiz{{ r.count !== 1 ? 'zes' : '' }}<template v-if="r.last !== null"> &middot; latest {{ r.last }}%</template></div>
            </div>
            <p v-if="rangeAvg !== null" class="hint" style="margin:10px 0 0;text-align:center;">
              Vertical line = class average for {{ rangeLabel(range).toLowerCase() }} ({{ rangeAvg }}%)<template v-if="range !== 'all'"> &middot; arrows compare with the previous period</template>
            </p>
          </template>
        </div>
      </div>
    </div>
    <div v-if="students.length" id="results-stats">
      <div class="section-title">&#128202; Class results</div>
      <div id="statsGrid" class="stats-grid">
        <div class="stat-card"><div class="stat-num">{{ stats.total }}</div><div class="stat-label">students tested</div></div>
        <div class="stat-card"><div class="stat-num">{{ stats.avgPct }}%</div><div class="stat-label">average score</div></div>
        <div class="stat-card"><div class="stat-num">{{ stats.perfect }}</div><div class="stat-label">perfect scores</div></div>
      </div>
      <button class="btn btn-sm btn-del" @click="clearAll">&#128465; Clear class results</button>
      <button class="btn btn-sm" @click="resetSmartReviewHistory">&#128260; Reset difficult-words memory</button>
    </div>
  </div>
</template>
