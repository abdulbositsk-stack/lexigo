<script setup>
import { computed, ref } from 'vue'
import { useSession } from '../../stores/session'
import { getCollocations, getLeveledExamples, getSynonyms, hasEnhancedData } from '../../lib/importers'

/*
  One row of a word list (legacy .wli). In Teens/Adult mode it shows the meta
  chips and a ▼ toggle for collocations / synonyms / levelled examples; in
  Kids mode it renders exactly like the legacy Kids list.
  Extra action buttons (edit, delete…) go in the default slot.
*/
const props = defineProps({
  word: { type: Object, required: true },
  // Show the adult details toggle (defaults to "in Teens/Adult mode").
  details: { type: Boolean, default: true },
})

const session = useSession()
const open = ref(false)
const adult = computed(() => session.isAdult)
const canToggle = computed(() => props.details && adult.value && hasEnhancedData(props.word))
const cols = computed(() => getCollocations(props.word))
const syns = computed(() => getSynonyms(props.word))
const lev = computed(() => getLeveledExamples(props.word))
</script>

<template>
  <div class="wli">
    <span class="wli-emoji">{{ word.emoji || '💬' }}</span>
    <span class="wli-word">{{ word.word }}<template v-if="adult"><span v-if="word.pronunciation" class="wli-meta">{{ word.pronunciation }}</span><span v-if="word.partOfSpeech" class="wli-meta">{{ word.partOfSpeech }}</span><span v-if="word.level" class="wli-meta wli-meta-level">{{ word.level }}</span></template></span>
    <span class="wli-uzb">{{ word.uzb || '' }}</span>
    <div class="wli-actions">
      <button v-if="canToggle" class="btn btn-icon wli-details-btn" :title="open ? 'Hide details' : 'Show details'" @click.stop="open = !open">{{ open ? '▲' : '▼' }}</button>
      <slot />
    </div>
  </div>
  <div v-if="canToggle && open" class="wli-details">
    <div v-if="cols.length" class="wli-d-row"><span class="wli-d-label">Collocations</span><span>{{ cols.join(' · ') }}</span></div>
    <div v-if="syns.length" class="wli-d-row"><span class="wli-d-label">Synonyms</span><span>{{ syns.join(' · ') }}</span></div>
    <template v-if="lev">
      <div v-if="lev.easy" class="wli-d-row"><span class="wli-d-label">Easy</span><span>{{ lev.easy }}</span></div>
      <div v-if="lev.normal" class="wli-d-row"><span class="wli-d-label">Normal</span><span>{{ lev.normal }}</span></div>
      <div v-if="lev.hard" class="wli-d-row"><span class="wli-d-label">Hard</span><span>{{ lev.hard }}</span></div>
    </template>
  </div>
</template>
