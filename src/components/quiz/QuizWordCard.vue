<script setup>
import { computed } from 'vue'
import { speakText } from '../../lib/speech'
import { getCollocations, getLegacyExamples, getLeveledExamples, getSynonyms, kidsExamples } from '../../lib/quiz'

/*
  The word on screen. Kids: the familiar card with hints hidden until the
  teacher picks one (legacy kidsQuizHintHtml). Teens/Adult: the richer
  "Word Asked" card with tap-to-reveal facets (legacy adultWordAskedHtml).
  The timer is passed in through the default slot.
*/
const props = defineProps({
  word: { type: Object, required: true },
  index: { type: Number, required: true },
  total: { type: Number, required: true },
  dir: { type: String, default: 'en2uz' },
  adult: { type: Boolean, default: false },
  badge: { type: Object, default: null }, // { cls, label }
  facets: { type: Object, default: () => ({}) }, // { meaning: true, easy: true, ... }
})
const emit = defineEmits(['toggle'])

const LEVELS = ['easy', 'normal', 'hard']
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)

const uz2en = computed(() => props.dir === 'uz2en')
const w = computed(() => props.word)
const front = computed(() => (uz2en.value ? (w.value.uzb || w.value.word) : w.value.word))
const meaningLabel = computed(() => (uz2en.value ? '💡 English word / emoji' : '💡 Meaning / emoji'))

// Kids: levelled examples, or the first three plain ones.
const kidsEx = computed(() => kidsExamples(w.value))
// Adult: levelled examples, else plain "Examples" list.
const lev = computed(() => getLeveledExamples(w.value))
const legacyEx = computed(() => (lev.value ? [] : getLegacyExamples(w.value)))
const cols = computed(() => getCollocations(w.value))
const syns = computed(() => getSynonyms(w.value))
const examples = computed(() => (props.adult ? (lev.value || {}) : kidsEx.value))

const toggle = (key) => emit('toggle', key)
</script>

<template>
  <!-- ===== Teens/Adult "Word Asked" card ===== -->
  <div v-if="adult" class="word-card awa-card">
    <div class="awa-top">
      <span class="awa-label">{{ uz2en ? 'Meaning asked · UZ → EN' : 'Word asked' }}</span>
      <span class="word-num awa-num">{{ index + 1 }} / {{ total }}</span>
    </div>
    <span v-if="badge" class="review-badge" :class="badge.cls">{{ badge.label }}</span>
    <div class="word-front-row awa-head-row">
      <span class="word-front awa-word">{{ front }}</span>
      <button v-if="!uz2en" class="btn-speak" title="Pronounce" @click="speakText(w.word)">🔊</button>
    </div>
    <div v-if="!uz2en && w.pronunciation" class="awa-phon">{{ w.pronunciation }}</div>
    <div v-if="w.partOfSpeech || w.level" class="awa-chip-row">
      <span v-if="w.partOfSpeech" class="awa-chip">{{ w.partOfSpeech }}</span>
      <span v-if="w.level" class="awa-chip awa-chip-level">{{ w.level }}</span>
    </div>
    <slot />
    <div class="awa-facets">
      <button class="awa-facet-btn" :class="{ on: facets.meaning }" @click="toggle('meaning')">{{ meaningLabel }}</button>
      <template v-for="level in LEVELS" :key="level">
        <button v-if="examples[level]" class="awa-facet-btn" :class="['fb-' + level, { on: facets[level] }]" @click="toggle(level)">{{ cap(level) }}</button>
      </template>
      <button v-if="legacyEx.length" class="awa-facet-btn" :class="{ on: facets.examples }" @click="toggle('examples')">📝 Examples</button>
      <button v-if="cols.length" class="awa-facet-btn" :class="{ on: facets.collocations }" @click="toggle('collocations')">🔗 Collocations</button>
      <button v-if="syns.length" class="awa-facet-btn" :class="{ on: facets.synonym }" @click="toggle('synonym')">🔁 Synonym</button>
    </div>
    <div
      v-if="facets.meaning || LEVELS.some((l) => facets[l] && examples[l]) || (facets.examples && legacyEx.length) || (facets.collocations && cols.length) || (facets.synonym && syns.length)"
      class="awa-panels"
    >
      <div v-if="facets.meaning" class="awa-block">
        <div class="awa-block-label">{{ uz2en ? 'English word' : 'Meaning' }}</div>
        <div class="awa-meaning">
          <span v-if="w.emoji" class="awa-meaning-emoji">{{ w.emoji }}</span>
          <template v-if="uz2en">
            {{ w.word }}
            <button class="btn-speak" title="Pronounce" @click="speakText(w.word)">🔊</button>
            <span v-if="w.pronunciation" class="awa-phon" style="display:inline;">{{ w.pronunciation }}</span>
          </template>
          <template v-else>{{ w.uzb || '—' }}</template>
        </div>
      </div>
      <template v-for="level in LEVELS" :key="level">
        <div v-if="facets[level] && examples[level]" class="awa-block">
          <div class="awa-block-label">{{ cap(level) }} example</div>
          <div class="awa-ex">
            <span class="example-level-tag" :class="'tag-' + level">{{ cap(level) }}</span>
            <div class="awa-ex-text">{{ examples[level] }}</div>
          </div>
        </div>
      </template>
      <div v-if="facets.examples && legacyEx.length" class="awa-block">
        <div class="awa-block-label">Examples</div>
        <div v-for="(s, n) in legacyEx" :key="n" class="awa-ex"><div class="awa-ex-text">{{ s }}</div></div>
      </div>
      <div v-if="facets.collocations && cols.length" class="awa-block">
        <div class="awa-block-label">Collocations</div>
        <div class="awa-collocations"><span v-for="c in cols" :key="c" class="awa-col">{{ c }}</span></div>
      </div>
      <div v-if="facets.synonym && syns.length" class="awa-block">
        <div class="awa-block-label">Synonym</div>
        <div class="awa-synonyms"><span class="awa-syn-word">{{ syns.join(' · ') }}</span></div>
      </div>
    </div>
  </div>

  <!-- ===== Kids card with hidden hints ===== -->
  <div v-else class="word-card">
    <div class="word-num">
      Word {{ index + 1 }} of {{ total }}<template v-if="uz2en"> · <span class="dir-tag">UZ → EN</span></template>
    </div>
    <span v-if="badge" class="review-badge" :class="badge.cls">{{ badge.label }}</span>
    <div class="word-front-row">
      <span class="word-front">{{ front }}</span>
      <button v-if="!uz2en" class="btn-speak" title="Pronounce" @click="speakText(w.word)">🔊</button>
    </div>
    <slot />
    <div class="awa-facets" style="margin-top:12px;">
      <button class="awa-facet-btn" :class="{ on: facets.meaning }" @click="toggle('meaning')">{{ meaningLabel }}</button>
      <template v-for="level in LEVELS" :key="level">
        <button v-if="kidsEx[level]" class="awa-facet-btn" :class="['fb-' + level, { on: facets[level] }]" @click="toggle(level)">{{ cap(level) }}</button>
      </template>
    </div>
    <div v-if="facets.meaning || LEVELS.some((l) => facets[l] && kidsEx[l])" class="awa-panels">
      <div v-if="facets.meaning" class="awa-block">
        <div class="awa-block-label">{{ uz2en ? 'English word' : 'Meaning' }}</div>
        <div class="awa-meaning">
          <span v-if="w.emoji" class="awa-meaning-emoji">{{ w.emoji }}</span>{{ uz2en ? w.word : (w.uzb || '—') }}
          <button v-if="uz2en" class="btn-speak" title="Pronounce" @click="speakText(w.word)">🔊</button>
        </div>
      </div>
      <template v-for="level in LEVELS" :key="level">
        <div v-if="facets[level] && kidsEx[level]" class="awa-block">
          <div class="awa-block-label">{{ cap(level) }} example</div>
          <div class="awa-ex">
            <span class="example-level-tag" :class="'tag-' + level">{{ level }}</span>
            <div class="awa-ex-text">{{ kidsEx[level] }}</div>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>
