<script setup>
import { computed } from 'vue'

const props = defineProps({ list: { type: Object, required: true } })
const sample = computed(() => (props.list.sample || []).slice(0, 8).map((w) => (w.emoji ? w.emoji + ' ' : '') + w.word).join(' · '))
</script>

<template>
  <div class="class-card">
    <div class="class-card-icon">{{ list.official ? '🏦' : list.mode === 'adult' ? '🧑‍🏫' : '📚' }}</div>
    <div class="class-card-body">
      <div class="class-card-name">{{ list.title }}</div>
      <div class="class-card-meta">
        by {{ list.author }}
        <span v-if="list.official" class="community-badge official">Official</span>
        <span v-if="list.level" class="community-badge">{{ list.level }}</span>
      </div>
    </div>
    <div v-if="sample" class="community-sample">{{ sample }}</div>
    <div class="community-stats">
      <span>📦 {{ list.unitCount }} {{ list.unitCount === 1 ? 'unit' : 'units' }}</span>
      <span>🔤 {{ list.wordCount }} words</span>
      <span>⬇️ {{ list.imports || 0 }}</span>
    </div>
    <slot />
  </div>
</template>
