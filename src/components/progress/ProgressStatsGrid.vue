<script setup>
// Four stat cards for a set of results (legacy renderProgressStats).
import { computed } from 'vue'
import { progressStats } from '../../lib/progress'

const props = defineProps({ data: { type: Array, required: true } })
const stats = computed(() => progressStats(props.data))
</script>

<template>
  <template v-if="stats">
    <div class="stat-card"><div class="stat-num">{{ stats.total }}</div><div class="stat-label">quizzes taken</div></div>
    <div class="stat-card"><div class="stat-num">{{ stats.students }}</div><div class="stat-label">students</div></div>
    <div class="stat-card"><div class="stat-num">{{ stats.avgPct }}%</div><div class="stat-label">average score</div></div>
    <div class="stat-card"><div class="stat-num">{{ stats.perfect }}</div><div class="stat-label">perfect scores</div></div>
  </template>
</template>
