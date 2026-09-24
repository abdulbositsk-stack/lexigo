<script setup>
// Legacy #panel-progress body after its first card (2957-2998, JS 4344-4737):
// whole-class trend over a chosen range — stats, leaderboard, bar chart,
// PNG/PDF export. The hub renders the sub-view bar and the sections card.
import { computed, ref, watch } from 'vue'
import { useWorkspace } from '../../stores/workspace'
import {
  CHART_COLORS, exportElementToPdf, filterResultsByDays, groupResultsByStudent,
  progressRangeLabel, progressRangeSlug, renderOffscreen, safeFileName,
} from '../../lib/progress'
import ProgressBarChart from './ProgressBarChart.vue'
import ProgressChartPdf from './ProgressChartPdf.vue'
import ProgressLeaderboard from './ProgressLeaderboard.vue'
import ProgressStatsGrid from './ProgressStatsGrid.vue'

const props = defineProps({ classId: { type: String, required: true } })

const workspace = useWorkspace()

const PRESETS = [
  { value: 0, label: 'Today' },
  { value: 2, label: 'Last 2 days' },
  { value: 3, label: 'Last 3 days' },
  { value: 4, label: 'Last 4 days' },
  { value: 7, label: 'Weekly' },
  { value: 30, label: 'Monthly' },
  { value: 365, label: 'Yearly' },
  { value: 'all', label: 'All time' },
]

const rangeDays = ref('all')
const customDays = ref('')
const customInput = ref(null)
const hidden = ref(new Set())
const chart = ref(null)

watch(() => props.classId, () => {
  rangeDays.value = 'all'
  customDays.value = ''
  hidden.value = new Set()
})

function setRange(r) {
  rangeDays.value = r
  // Reflect a non-preset custom value in the box.
  customDays.value = PRESETS.some((p) => p.value === r) ? '' : r
}

function applyCustom() {
  const n = parseInt(customDays.value, 10)
  if (!n || n < 1) { customInput.value?.focus(); return }
  setRange(n)
}

const data = computed(() => filterResultsByDays(workspace.resultsFor(props.classId), rangeDays.value))

const legend = computed(() => {
  const groups = groupResultsByStudent(data.value)
  return Object.keys(groups).map((key, idx) => ({ key, name: groups[key].name, color: CHART_COLORS[idx % CHART_COLORS.length] }))
})

function toggleStudentLine(key) {
  const next = new Set(hidden.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  hidden.value = next
}

// PNG of the chart at 3x, named for the active range.
function downloadChartPng() {
  const svg = chart.value?.svg
  if (!svg) { alert('No chart to download yet. Pick a range with at least one quiz result first.'); return }
  const svgData = new XMLSerializer().serializeToString(svg)
  const url = URL.createObjectURL(new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' }))
  const img = new Image()
  img.onload = () => {
    const scale = 3
    const w = img.naturalWidth || img.width || 640
    const h = img.naturalHeight || img.height || 180
    const canvas = document.createElement('canvas')
    canvas.width = w * scale
    canvas.height = h * scale
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    URL.revokeObjectURL(url)
    const a = document.createElement('a')
    a.download = 'lexigo-progress-' + progressRangeSlug(rangeDays.value) + '-' + new Date().toISOString().slice(0, 10) + '.png'
    a.href = canvas.toDataURL('image/png')
    document.body.appendChild(a)
    a.click()
    a.remove()
  }
  img.onerror = () => {
    URL.revokeObjectURL(url)
    alert('Could not export the chart image. Try again.')
  }
  img.src = url
}

async function downloadChartPdf() {
  if (!data.value.length) { alert('No quiz results yet for this range.'); return }
  const cls = workspace.classById(props.classId)
  const view = await renderOffscreen(ProgressChartPdf, {
    className: cls ? cls.name : 'Class',
    rangeLabel: progressRangeLabel(rangeDays.value),
    data: data.value,
  })
  try {
    await exportElementToPdf(view.el, 'lexigo-progress-' + safeFileName(cls ? cls.name : 'class') + '-' + progressRangeSlug(rangeDays.value) + '-' + new Date().toISOString().slice(0, 10) + '.pdf')
  } catch {
    alert('Could not create the PDF. Check your connection and try again.')
  } finally {
    view.destroy()
  }
}
</script>

<template>
  <div>
    <div class="card" style="margin-top:12px;">
      <p class="hint" style="margin-bottom:10px;">&#128200; See how the whole class is trending over time.</p>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button
          v-for="p in PRESETS"
          :key="p.value"
          class="btn btn-sm pr-btn"
          :class="{ 'btn-primary': rangeDays === p.value }"
          @click="setRange(p.value)"
        >{{ p.label }}</button>
      </div>
      <div style="display:flex;align-items:center;gap:8px;margin-top:10px;flex-wrap:wrap;">
        <label class="hint" style="margin:0;" for="progressCustomDays">Or any custom range — last</label>
        <input id="progressCustomDays" ref="customInput" v-model="customDays" type="number" min="1" max="3650" placeholder="N" style="width:64px;padding:6px 8px;border-radius:8px;border:1px solid var(--border2);" @keydown.enter="applyCustom" />
        <span class="hint" style="margin:0;">days</span>
        <button class="btn btn-sm" @click="applyCustom">Show</button>
      </div>
      <p id="progressRangeLabel" class="hint" style="margin:10px 0 0;font-weight:700;color:var(--text2);">Showing: {{ progressRangeLabel(rangeDays) }} ({{ data.length }} result{{ data.length !== 1 ? 's' : '' }})</p>
    </div>

    <div id="progressStatsGrid" class="stats-grid" style="margin-top:12px;"><ProgressStatsGrid :data="data" /></div>

    <div class="card" style="margin-top:12px;">
      <p class="hint" style="margin-bottom:10px;">&#127942; Class leaderboard — ranked by average score for this range.</p>
      <ProgressLeaderboard id="progressLeaderboard" :data="data" />
    </div>

    <div id="progressChartCard" class="card" style="margin-top:12px;">
      <p class="hint" style="margin-bottom:8px;">Tap a name below to show or hide their line on the chart.</p>
      <div id="progressChartWrap"><ProgressBarChart ref="chart" :data="data" :hidden="hidden" /></div>
      <div id="progressLegend" style="margin-top:8px;">
        <button
          v-for="l in legend"
          :key="l.key"
          class="legend-chip"
          :class="{ 'legend-off': hidden.has(l.key) }"
          :style="{ '--chip-color': l.color }"
          @click="toggleStudentLine(l.key)"
        ><span class="legend-dot"></span>{{ l.name }}</button>
      </div>
      <div id="progressChartDownloadRow" style="margin-top:10px;text-align:center;display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
        <button class="btn btn-sm btn-primary" @click="downloadChartPng">&#11015; Image (PNG)</button>
        <button class="btn btn-sm btn-primary" @click="downloadChartPdf">&#11015; PDF</button>
      </div>
    </div>
  </div>
</template>
