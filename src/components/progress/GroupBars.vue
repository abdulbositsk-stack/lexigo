<script setup>
// Colour-coded horizontal ranking (legacy buildGroupBarsHTML) — same markup
// on screen, in history previews and in the PDF report.
import { formatEntryDate, pctTier } from '../../lib/progress'

const props = defineProps({
  ranked: { type: Array, required: true },
  entries: { type: Array, required: true },
  clickable: { type: Boolean, default: true },
})
const emit = defineEmits(['open'])

const MEDALS = ['🥇', '🥈', '🥉']
const rankOf = (e) => props.ranked.indexOf(e) + 1
const metaText = (e) => (e.attempted
  ? e.attempts + ' quiz' + (e.attempts !== 1 ? 'zes' : '') + ' · last ' + formatEntryDate(e.lastDate)
  : 'Not attempted yet')
</script>

<template>
  <div
    v-for="e in entries"
    :key="e.name"
    class="gp-bar-row"
    :style="clickable ? 'cursor:pointer;' : undefined"
    :title="clickable ? 'Tap for full progress' : undefined"
    @click="clickable && emit('open', e.name)"
  >
    <span v-if="e.pct !== null && rankOf(e) <= 3" class="gp-bar-medal">{{ MEDALS[rankOf(e) - 1] }}</span>
    <span v-else class="gp-bar-rank">{{ rankOf(e) }}</span>
    <div class="gp-bar-main">
      <div class="gp-bar-top">
        <span class="gp-bar-name">{{ e.name }}</span>
        <span class="gp-bar-pct" :class="'gp-pct-' + pctTier(e.pct)">{{ e.pct === null ? '—' : e.pct + '%' }}</span>
      </div>
      <div class="gp-bar-track"><div class="gp-bar-fill" :class="'gp-tier-' + pctTier(e.pct)" :style="{ width: (e.pct === null ? 100 : e.pct) + '%' }"></div></div>
      <div class="gp-bar-meta">{{ metaText(e) }}</div>
    </div>
  </div>
</template>
