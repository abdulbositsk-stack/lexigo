<script setup>
// Time-ordered score bars, one per quiz (legacy renderProgressChart, 640x180).
import { computed, ref } from 'vue'
import { buildProgressBars, colorMapFor, groupResultsByStudent } from '../../lib/progress'

const props = defineProps({
  data: { type: Array, required: true },
  hidden: { type: Set, default: () => new Set() },
  svgId: { type: String, default: 'progressChartSvg' },
})

const W = 640
const H = 180
const padL = 34
const padR = 14
const padT = 12
const padB = 40
const plotW = W - padL - padR
const plotH = H - padT - padB
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const yFor = (p) => padT + plotH - (p / 100) * plotH

const grid = [0, 25, 50, 75, 100].map((g) => ({ g, y: yFor(g) }))

const built = computed(() => {
  const groups = groupResultsByStudent(props.data)
  return buildProgressBars(groups, colorMapFor(groups), props.hidden)
})

const bars = computed(() => {
  const { bars: list, aggregated } = built.value
  const n = list.length
  const slot = plotW / n
  const barW = Math.max(4, Math.min(28, slot * 0.6))
  // Skip labels once bars get crowded so they stay readable.
  const labelEvery = n > 16 ? Math.ceil(n / 16) : 1
  return list.map((b, i) => {
    const cx = padL + slot * i + slot / 2
    const y = yFor(b.pct)
    const d = new Date(b.date)
    const mm = d.getMinutes()
    const timeLabel = aggregated
      ? MONTHS[d.getMonth()] + ' ' + d.getDate() // one bar = one day's average
      : DAYS[d.getDay()] + ' ' + d.getHours() + ':' + (mm < 10 ? '0' : '') + mm
    return {
      x: cx - barW / 2, y, w: barW, h: padT + plotH - y, cx, color: b.color,
      title: b.name + ' — ' + timeLabel + ' — ' + b.pct + '%' + (aggregated ? ' (day average)' : ''),
      label: i % labelEvery === 0 ? timeLabel : null,
    }
  })
})

const svg = ref(null)
defineExpose({ svg })
</script>

<template>
  <div v-if="!bars.length" class="empty-state"><span class="empty-icon">&#128200;</span>No quiz results yet for this range.</div>
  <template v-else>
    <p v-if="built.aggregated" class="hint" style="margin-bottom:6px;">Showing one bar per student per day (averaged) so the chart stays readable over this range.</p>
    <svg :id="svgId" ref="svg" :viewBox="`0 0 ${W} ${H}`" :width="W" :height="H" xmlns="http://www.w3.org/2000/svg" style="width:100%;max-width:520px;height:auto;display:block;margin:0 auto;background:#ffffff;">
      <template v-for="l in grid" :key="'g' + l.g">
        <line :x1="padL" :y1="l.y" :x2="W - padR" :y2="l.y" stroke="rgba(13,27,62,0.08)" stroke-width="1" />
        <text :x="padL - 8" :y="l.y + 4" font-size="10" fill="#7d879c" text-anchor="end">{{ l.g }}%</text>
      </template>
      <template v-for="(b, i) in bars" :key="i">
        <rect :x="b.x" :y="b.y" :width="b.w" :height="b.h" :fill="b.color" rx="2"><title>{{ b.title }}</title></rect>
        <text v-if="b.label" :x="b.cx" :y="H - padB + 14" font-size="9" fill="#7d879c" text-anchor="middle" :transform="`rotate(45 ${b.cx} ${H - padB + 14})`">{{ b.label }}</text>
      </template>
    </svg>
  </template>
</template>
