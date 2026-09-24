<script setup>
// One group's ranked results, class insights, PDF, clear/reset and
// History & Rewind (legacy #sec-group-progress, 2498-2591 + 10208-10556).
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useWorkspace } from '../stores/workspace'
import {
  computeClassInsights, computeGroupEntries, computeGroupStats, exportElementToPdf,
  filterGroupEntries, rangePreset, renderOffscreen, safeFileName, sortGroupEntries,
} from '../lib/progress'
import {
  archivesFor, clearClassHistory, deleteArchive, formatArchiveDate,
  resetAllGroupResults, restoreArchive,
} from '../lib/results'
import GroupBars from '../components/progress/GroupBars.vue'
import GroupReportPdf from '../components/progress/GroupReportPdf.vue'

const props = defineProps({ classId: { type: String, required: true } })

const route = useRoute()
const router = useRouter()
const workspace = useWorkspace()

const cls = computed(() => workspace.classById(props.classId))
const fromClass = computed(() => route.query.from === 'class')

const search = ref('')
const sortMode = ref('score') // 'score' | 'alpha' | 'date'
const tierFilter = ref('all') // 'all' | 'high' | 'med' | 'low'
const insightsRange = ref('all')
const historyOpen = ref(false)
const viewingArchiveId = ref(null)

watch(() => props.classId, () => {
  search.value = ''
  sortMode.value = 'score'
  tierFilter.value = 'all'
  insightsRange.value = 'all'
  historyOpen.value = false
  viewingArchiveId.value = null
})

function goBack() {
  if (fromClass.value && cls.value) router.push({ name: 'class-progress', params: { id: props.classId } })
  else router.push({ name: 'all-progress' })
}

const SORTS = [
  { value: 'score', label: 'Score' },
  { value: 'alpha', label: 'A–Z' },
  { value: 'date', label: 'Completion date' },
]
const TIERS = [
  { value: 'all', label: 'All', cls: '' },
  { value: 'high', label: '🟢 High (80%+)', cls: 'tier-high' },
  { value: 'med', label: '🟡 Medium (50–79%)', cls: 'tier-med' },
  { value: 'low', label: '🔴 Low (<50%)', cls: 'tier-low' },
]
const INSIGHT_RANGES = [
  { value: 'today', label: 'Today' },
  { value: 'last7', label: 'Weekly' },
  { value: 'month', label: 'Monthly' },
  { value: 'all', label: 'All time' },
]

const stats = computed(() => computeGroupStats(workspace, props.classId))
// Rank number always reflects score order.
const ranked = computed(() => sortGroupEntries(stats.value.entries, 'score'))
const displayed = computed(() => sortGroupEntries(filterGroupEntries(stats.value.entries, tierFilter.value, search.value), sortMode.value))

const insights = computed(() => computeClassInsights(workspace, props.classId, rangePreset(insightsRange.value)))
const fmtAvg = (v) => (v === null ? '—' : v + '%')

function openStudent(name) {
  router.push({ name: 'student-progress', params: { classId: props.classId, name } })
}

async function downloadPdf() {
  if (!cls.value) return
  const s = stats.value
  if (!s.entries.length) { alert('No students in this group yet.'); return }
  const view = await renderOffscreen(GroupReportPdf, { className: cls.value.name, stats: s })
  try {
    await exportElementToPdf(view.el, 'lexigo-progress-' + safeFileName(cls.value.name) + '-' + new Date().toISOString().slice(0, 10) + '.pdf')
  } catch {
    alert('Could not create the PDF. Check your connection and try again.')
  } finally {
    view.destroy()
  }
}

/* ---------- History & Rewind ---------- */
const archives = computed(() => archivesFor(props.classId).map((a) => {
  const row = {
    id: a.id,
    date: formatArchiveDate(a.archivedAt),
    count: a.results.length,
    studentCount: new Set(a.results.map((r) => r.name)).size,
    preview: null,
  }
  if (viewingArchiveId.value === a.id) {
    row.preview = computeGroupEntries(workspace, props.classId, a.results).filter((e) => e.attempted).sort((x, y) => y.pct - x.pct)
  }
  return row
}))

function viewArchive(id) {
  viewingArchiveId.value = viewingArchiveId.value === id ? null : id
}
</script>

<template>
  <div id="sec-group-progress" class="section active">
    <div class="class-bar">
      <button id="gpBackBtn" class="btn btn-sm" @click="goBack">&#8592; {{ fromClass ? 'Back to group' : 'All groups' }}</button>
      <span id="groupProgressName" class="class-bar-name">{{ cls ? cls.name : 'Group' }}</span>
    </div>

    <template v-if="cls">
      <div id="groupProgressSummary" class="gp-summary-grid">
        <div class="gp-summary-card"><div class="gp-summary-num">{{ stats.total }}</div><div class="gp-summary-label">Total students</div></div>
        <div class="gp-summary-card"><div class="gp-summary-num">{{ stats.avgScore }}%</div><div class="gp-summary-label">Group average</div></div>
        <div class="gp-summary-card"><div class="gp-summary-num">{{ stats.highest }}%</div><div class="gp-summary-label">Highest score</div></div>
        <div class="gp-summary-card"><div class="gp-summary-num">{{ stats.lowest }}%</div><div class="gp-summary-label">Lowest score</div></div>
        <div class="gp-summary-card"><div class="gp-summary-num">{{ stats.completionPct }}%</div><div class="gp-summary-label">Completion</div></div>
      </div>

      <div class="card" style="margin-bottom:14px;">
        <div class="gp-toolbar">
          <input id="groupProgressSearch" v-model="search" type="text" class="gp-search" placeholder="&#128269; Search student name..." />
        </div>
        <div class="gp-toolbar">
          <div class="gp-sort-group">
            <span class="hint" style="margin:0 4px 0 0;">Sort:</span>
            <button v-for="s in SORTS" :key="s.value" class="gp-chip" :class="{ active: sortMode === s.value }" @click="sortMode = s.value">{{ s.label }}</button>
          </div>
        </div>
        <div class="gp-toolbar">
          <div class="gp-filter-group">
            <span class="hint" style="margin:0 4px 0 0;">Filter:</span>
            <button v-for="t in TIERS" :key="t.value" class="gp-chip" :class="[t.cls, { active: tierFilter === t.value }]" @click="tierFilter = t.value">{{ t.label }}</button>
          </div>
        </div>
        <div class="gp-legend">
          <span><i style="background:linear-gradient(90deg,#2fb865,#1e8a4c);"></i>High 80%+</span>
          <span><i style="background:linear-gradient(90deg,#f0bb4e,#e0a83f);"></i>Medium 50&#8211;79%</span>
          <span><i style="background:linear-gradient(90deg,#e0716a,#c73630);"></i>Low &lt;50%</span>
          <span><i style="background:#d8dee8;"></i>Not attempted</span>
        </div>
      </div>

      <div class="card">
        <div id="groupProgressChart">
          <div v-if="!stats.entries.length" class="empty-state"><span class="empty-icon">🏆</span>No students in this group yet.</div>
          <div v-else-if="!displayed.length" class="empty-state"><span class="empty-icon">🔍</span>No students match this search/filter.</div>
          <GroupBars v-else :ranked="ranked" :entries="displayed" @open="openStudent" />
        </div>
      </div>

      <!-- CLASS INSIGHTS: averages, completion, top / needs-practice, hardest & easiest words -->
      <div class="card" style="margin-top:14px;">
        <p class="add-form-title">&#128202; Class Insights</p>
        <div class="gp-toolbar">
          <div id="insightsRangeChips" class="gp-sort-group">
            <button v-for="r in INSIGHT_RANGES" :key="r.value" class="gp-chip" :class="{ 'btn-primary': insightsRange === r.value }" @click="insightsRange = r.value">{{ r.label }}</button>
          </div>
        </div>
        <div id="classInsightsAverages" class="gp-summary-grid">
          <div class="gp-summary-card"><div class="gp-summary-num">{{ fmtAvg(insights.dailyAvg) }}</div><div class="gp-summary-label">Daily average</div></div>
          <div class="gp-summary-card"><div class="gp-summary-num">{{ fmtAvg(insights.weeklyAvg) }}</div><div class="gp-summary-label">Weekly average</div></div>
          <div class="gp-summary-card"><div class="gp-summary-num">{{ fmtAvg(insights.monthlyAvg) }}</div><div class="gp-summary-label">Monthly average</div></div>
          <div class="gp-summary-card"><div class="gp-summary-num">{{ insights.completionRate }}%</div><div class="gp-summary-label">Completion rate</div></div>
          <div class="gp-summary-card"><div class="gp-summary-num">{{ insights.totalVocabPracticed }}</div><div class="gp-summary-label">Words practiced</div></div>
        </div>
        <div id="classInsightsBody">
          <div v-if="!insights.inRangeCount" class="empty-state" style="margin-top:10px;"><span class="empty-icon">📊</span>No quiz results for this range yet.</div>
          <template v-else>
            <div class="tg-report-section" style="margin-top:12px;">
              <div class="gp-report-section-title">🏆 Top students</div>
              <div v-if="insights.topStudents.length" class="tg-chip-row"><span v-for="s in insights.topStudents" :key="s.name" class="tg-chip tg-chip-good">{{ s.name }} &mdash; {{ s.avg }}%</span></div>
              <p v-else class="hint">No data yet.</p>
            </div>
            <div class="tg-report-section">
              <div class="gp-report-section-title">📌 Needs additional practice</div>
              <div v-if="insights.needsPractice.length" class="tg-chip-row"><span v-for="s in insights.needsPractice" :key="s.name" class="tg-chip tg-chip-warn">{{ s.name }} &mdash; {{ s.avg }}%</span></div>
              <p v-else class="hint">Nobody below 60% &mdash; nice work! 🎉</p>
            </div>
            <div class="tg-report-section">
              <div class="gp-report-section-title">😖 Most difficult words</div>
              <div v-if="insights.mostDifficult.length" class="tg-chip-row"><span v-for="w in insights.mostDifficult" :key="w.word" class="tg-chip tg-chip-warn">{{ w.word }} ({{ w.wrong }}&#10007;)</span></div>
              <p v-else class="hint">No missed words in this range. 🎉</p>
            </div>
            <div class="tg-report-section">
              <div class="gp-report-section-title">✅ Most correctly answered words</div>
              <div v-if="insights.mostCorrect.length" class="tg-chip-row"><span v-for="w in insights.mostCorrect" :key="w.word" class="tg-chip tg-chip-good">{{ w.word }} ({{ w.correct }}&#10003;)</span></div>
              <p v-else class="hint">No data yet.</p>
            </div>
          </template>
        </div>
      </div>

      <div style="margin-top:14px;text-align:center;">
        <button class="btn btn-primary" @click="downloadPdf">&#128196; Download Report (PDF)</button>
        <button class="btn btn-danger" @click="clearClassHistory(classId)">&#128465; Clear class history</button>
      </div>
      <p class="hint" style="text-align:center;margin:6px 0 0;">Clear class history saves a snapshot first (recoverable below in History &amp; Rewind).</p>

      <!-- RESET ALL: permanent wipe of this group's results/progress, no snapshot kept.
           Vocabulary, roster, Units and group settings are never touched. -->
      <div class="card" style="margin-top:14px;border:1px solid rgba(224,54,48,0.35);">
        <p class="add-form-title" style="color:#c73630;">&#9888;&#65039; Danger zone</p>
        <p class="hint" style="margin-bottom:10px;">
          <strong>Reset All</strong> permanently deletes every result, score history and
          battle record for this group. Unlike "Clear class history" above, this
          does <strong>not</strong> create a recoverable snapshot — it cannot be undone.
          Students, vocabulary, Units and group settings are not affected.
        </p>
        <div style="text-align:center;">
          <button class="btn btn-danger" style="background:#c73630;border-color:#c73630;" @click="resetAllGroupResults(classId)">&#9762;&#65039; Reset All</button>
        </div>
      </div>

      <!-- HISTORY & REWIND: "Clear" archives here first; view or bring back anytime. -->
      <div class="card" style="margin-top:14px;">
        <button id="historyToggleBtn" class="import-toggle" style="width:100%;" @click="historyOpen = !historyOpen">&#8987; History &amp; Rewind<template v-if="historyOpen"> &#9650;</template></button>
        <div id="historyPanelBody" class="import-body" :class="{ open: historyOpen }">
          <p class="hint" style="margin:10px 0;">Every time you clear history, a snapshot is saved here. View any snapshot, or rewind to bring it back as the live data (today's data gets snapshotted first, so it's never lost).</p>
          <div id="historyList">
            <p v-if="!archives.length" class="hint">No saved snapshots yet. Snapshots are created automatically whenever you clear history.</p>
            <div v-for="a in archives" :key="a.id" class="history-row">
              <div class="history-row-main">
                <div class="history-row-date">{{ a.date }}</div>
                <div class="hint">{{ a.count }} quiz result{{ a.count !== 1 ? 's' : '' }} · {{ a.studentCount }} student{{ a.studentCount !== 1 ? 's' : '' }}</div>
              </div>
              <div class="history-row-actions">
                <button class="btn btn-sm" @click="viewArchive(a.id)">&#128065; {{ a.preview ? 'Viewing' : 'View' }}</button>
                <button class="btn btn-sm" @click="restoreArchive(classId, a.id)">&#9100; Rewind here</button>
                <button class="btn btn-sm btn-danger" @click="deleteArchive(classId, a.id)">&#128465;</button>
              </div>
              <div v-if="a.preview" class="history-preview">
                <GroupBars v-if="a.preview.length" :ranked="a.preview" :entries="a.preview" :clickable="false" />
                <p v-else class="hint">No attempts in this snapshot.</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="card" style="margin-top:14px;">
        <p class="hint" style="margin:0;">&#128228; To share a daily report, open the group and use <strong>Share Report</strong>. Telegram opens for the teacher to choose the correct group and send the prepared report.</p>
      </div>
    </template>
    <div v-else class="empty-state"><span class="empty-icon">🔍</span>This group could not be found.</div>
  </div>
</template>
