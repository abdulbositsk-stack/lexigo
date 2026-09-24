<script setup>
// Students ranked by average score for the range (legacy renderProgressLeaderboard).
import { computed } from 'vue'
import { colorMapFor, groupResultsByStudent, rankLeaderboard } from '../../lib/progress'

const props = defineProps({
  data: { type: Array, required: true },
  boxed: { type: Boolean, default: false },
})

const MEDALS = ['🥇', '🥈', '🥉']
const ranked = computed(() => {
  const groups = groupResultsByStudent(props.data)
  const colors = colorMapFor(groups)
  return rankLeaderboard(groups).map((r) => ({ ...r, color: colors[r.key] }))
})
</script>

<template>
  <div :class="{ 'lb-grid': boxed }">
    <div v-if="!ranked.length" class="empty-state"><span class="empty-icon">&#127942;</span>No quiz results yet for this range.</div>
    <template v-for="(r, i) in ranked" :key="r.key">
      <div v-if="boxed" class="lb-box">
        <div class="lb-row">
          <div class="lb-row-top">
            <span v-if="i < 3" class="lb-medal">{{ MEDALS[i] }}</span>
            <span v-else class="lb-rank">{{ i + 1 }}</span>
            <span class="lb-name">{{ r.name }}</span>
            <span class="lb-value">{{ r.avg }}%</span>
          </div>
          <div class="lb-bar-track"><div class="lb-bar-fill" :style="{ width: r.avg + '%', background: r.color }"></div></div>
          <div class="lb-count">{{ r.count }} quiz{{ r.count !== 1 ? 'zes' : '' }}</div>
        </div>
      </div>
      <template v-else>
        <div class="lb-row">
          <div class="lb-row-top">
            <span v-if="i < 3" class="lb-medal">{{ MEDALS[i] }}</span>
            <span v-else class="lb-rank">{{ i + 1 }}</span>
            <span class="lb-name">{{ r.name }}</span>
            <span class="lb-value">{{ r.avg }}%</span>
          </div>
          <div class="lb-bar-track"><div class="lb-bar-fill" :style="{ width: r.avg + '%', background: r.color }"></div></div>
          <div class="lb-count">{{ r.count }} quiz{{ r.count !== 1 ? 'zes' : '' }}</div>
        </div>
      </template>
    </template>
  </div>
</template>
