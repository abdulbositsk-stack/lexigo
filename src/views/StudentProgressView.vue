<script setup>
// Per-student deep dive (legacy #sec-student-progress, 2594-2639 + 10360-10440).
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useWorkspace } from '../stores/workspace'
import { computeStudentInsights, formatDuration, rangeForCustom, rangePreset } from '../lib/progress'
import { clearStudentHistory } from '../lib/results'
import ProgressBarChart from '../components/progress/ProgressBarChart.vue'

const props = defineProps({
  classId: { type: String, required: true },
  name: { type: String, required: true },
})

const router = useRouter()
const workspace = useWorkspace()

const RANGES = [
  { value: 'today', label: 'Daily' },
  { value: 'last7', label: 'Weekly' },
  { value: 'month', label: 'Monthly' },
  { value: 'all', label: 'All time' },
  { value: 'custom', label: 'Custom…' },
]

const rangeMode = ref('all')
const customFrom = ref('')
const customTo = ref('')

watch(() => [props.classId, props.name], () => {
  rangeMode.value = 'all'
  customFrom.value = ''
  customTo.value = ''
})

const range = computed(() => {
  if (rangeMode.value === 'custom') {
    return customFrom.value && customTo.value ? rangeForCustom(customFrom.value, customTo.value) : rangePreset('all')
  }
  return rangePreset(rangeMode.value)
})

const s = computed(() => computeStudentInsights(workspace, props.classId, props.name, range.value))

function backToGroup() {
  router.push({ name: 'group-progress', params: { classId: props.classId } })
}
</script>

<template>
  <div id="sec-student-progress" class="section active">
    <div class="class-bar">
      <button class="btn btn-sm" @click="backToGroup">&#8592; Back to group</button>
      <span id="studentProgressName" class="class-bar-name">{{ name }}</span>
    </div>

    <div class="card" style="margin-bottom:14px;">
      <div class="gp-toolbar">
        <div id="studentRangeChips" class="gp-sort-group">
          <button v-for="r in RANGES" :key="r.value" class="gp-chip" :class="{ 'btn-primary': rangeMode === r.value }" @click="rangeMode = r.value">{{ r.label }}</button>
        </div>
      </div>
      <div v-show="rangeMode === 'custom'" id="studentCustomRangeRow" class="row" style="display:flex;">
        <input id="studentCustomFrom" v-model="customFrom" type="date" style="flex:1;" />
        <span class="hint">to</span>
        <input id="studentCustomTo" v-model="customTo" type="date" style="flex:1;" />
      </div>
      <p id="studentRangeLabel" class="hint" style="margin-top:6px;">Showing: {{ range.label }}</p>
      <div style="text-align:center;margin-top:10px;">
        <button class="btn btn-danger btn-sm" @click="clearStudentHistory(classId, name)">&#128465; Clear this student's history</button>
      </div>
    </div>

    <div class="card" style="margin-bottom:14px;">
      <div id="studentStatsGrid" class="gp-summary-grid">
        <div class="gp-summary-card"><div class="gp-summary-num">{{ s.quizzesCompleted }}</div><div class="gp-summary-label">Quizzes completed</div></div>
        <div class="gp-summary-card"><div class="gp-summary-num">{{ s.vocabLearned }}</div><div class="gp-summary-label">Vocabulary practiced</div></div>
        <div class="gp-summary-card"><div class="gp-summary-num">{{ s.avgScore }}%</div><div class="gp-summary-label">Average score</div></div>
        <div class="gp-summary-card"><div class="gp-summary-num">{{ s.streak }}</div><div class="gp-summary-label">Current streak (days)</div></div>
        <div class="gp-summary-card"><div class="gp-summary-num">{{ s.smartCards }}</div><div class="gp-summary-label">Smart Cards (80%+)</div></div>
        <div class="gp-summary-card"><div class="gp-summary-num">{{ s.warningCards }}</div><div class="gp-summary-label">Warning Cards (&lt;50%)</div></div>
        <div class="gp-summary-card"><div class="gp-summary-num">{{ formatDuration(s.timeSpentMs) }}</div><div class="gp-summary-label">Time spent learning</div></div>
        <div class="gp-summary-card"><div class="gp-summary-num">{{ s.completionPct }}%</div><div class="gp-summary-label">Completion</div></div>
      </div>
    </div>

    <div class="card" style="margin-bottom:14px;">
      <p class="add-form-title">&#128200; Progress over time</p>
      <div id="studentProgressChart"><ProgressBarChart :data="s.resultsInRange" svg-id="studentProgressChartSvg" /></div>
    </div>

    <div class="card" style="margin-bottom:14px;">
      <p class="add-form-title">&#9989; Recently learned vocabulary</p>
      <div id="studentRecentVocab">
        <div v-if="s.recentVocab.length" class="tg-chip-row"><span v-for="w in s.recentVocab" :key="w" class="tg-chip tg-chip-good">{{ w }}</span></div>
        <p v-else class="hint">No vocabulary learned yet in this range.</p>
      </div>
    </div>

    <div class="card" style="margin-bottom:14px;">
      <p class="add-form-title">&#9888;&#65039; Most difficult vocabulary</p>
      <div id="studentDifficultVocab">
        <div v-if="s.difficultVocab.length" class="tg-chip-row"><span v-for="w in s.difficultVocab" :key="w.word" class="tg-chip tg-chip-warn">{{ w.word }} ({{ w.misses }}&#10007;)</span></div>
        <p v-else class="hint">No missed words in this range. 🎉</p>
      </div>
    </div>
  </div>
</template>
