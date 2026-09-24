<script setup>
import { reactive, watch } from 'vue'

// Legacy selectWordBankUnit / showWordBankWordInfo word rows.
const props = defineProps({ words: { type: Array, required: true } })
const info = reactive({})
watch(() => props.words, () => { for (const key of Object.keys(info)) delete info[key] })

const LEVELS = ['easy', 'normal', 'hard']
const label = (s) => s.charAt(0).toUpperCase() + s.slice(1)

function examplesOf(word) {
  return word.examples && !Array.isArray(word.examples) ? word.examples : { easy: (word.examples || [])[0] }
}

function show(index, kind) {
  const word = props.words[index]
  if (kind === 'synonyms') info[index] = { label: 'Synonyms', text: (word.synonyms || []).slice(0, 2).join(' · ') }
  else info[index] = { label: label(kind), text: examplesOf(word)[kind] || '' }
}
</script>

<template>
  <div class="word-list" style="margin-top:12px;">
    <div v-for="(word, index) in words" :key="index" class="wli community-word" style="align-items:flex-start;">
      <span class="wli-emoji">{{ word.emoji || '💬' }}</span>
      <div class="wli-word">
        <div><strong>{{ word.word }}</strong> <span class="hint" style="margin:0;">— {{ word.uzb }}</span></div>
        <template v-if="LEVELS.some((l) => examplesOf(word)[l]) || word.synonyms?.length">
          <div class="community-word-actions">
            <button v-for="level in LEVELS.filter((l) => examplesOf(word)[l])" :key="level" class="btn btn-sm" @click="show(index, level)">{{ label(level) }}</button>
            <button v-if="word.synonyms?.length" class="btn btn-sm" @click="show(index, 'synonyms')">Synonyms</button>
          </div>
          <div v-if="info[index]" class="community-word-info"><strong>{{ info[index].label }}:</strong> {{ info[index].text }}</div>
        </template>
      </div>
    </div>
  </div>
</template>
