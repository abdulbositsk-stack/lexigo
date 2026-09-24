<script setup>
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useSession } from '../../stores/session'
import { useWorkspace } from '../../stores/workspace'
import { getCollocations, getLeveledExamples, getSynonyms } from '../../lib/quiz'

// Read-only list of the words this class quizzes from (its selected
// library units). Teens/Adult mode adds meta chips and a details toggle.
const props = defineProps({ classId: { type: String, required: true } })
const emit = defineEmits(['back', 'pick-units'])

const router = useRouter()
const session = useSession()
const workspace = useWorkspace()

const search = ref('')
const expanded = reactive(new Set())

const cls = computed(() => workspace.classById(props.classId))
const hasLibraryVocab = computed(() => !!(cls.value?.groupTypeId && workspace.groupTypeUsableInMode(cls.value.groupTypeId)))
const allWords = computed(() => workspace.quizWordsForClass(props.classId))
const filtered = computed(() => {
  const q = search.value.toLowerCase()
  return allWords.value.filter((w) => String(w.word || '').toLowerCase().includes(q) || String(w.uzb || '').toLowerCase().includes(q))
})

const hasEnhancedData = (w) => !!(w && (w.pronunciation || w.partOfSpeech || w.level || getCollocations(w).length || getSynonyms(w).length || getLeveledExamples(w)))
const canExpand = (w) => session.isAdult && hasEnhancedData(w)

function toggleDetails(id) {
  if (expanded.has(id)) expanded.delete(id)
  else expanded.add(id)
}
</script>

<template>
  <div id="panel-words">
    <div class="subview-bar">
      <button class="btn btn-sm" @click="emit('back')">&#8592; Back to group</button>
      <span class="class-bar-name">&#128218; Word list</span>
    </div>
    <div v-if="hasLibraryVocab" id="libraryVocabHint" class="card">
      <p class="hint" style="margin-bottom:8px;">&#128218; This class's vocabulary comes from its Group Type's units. Add, edit or import words in the Library.</p>
      <button class="btn btn-sm" @click="router.push({ name: 'library' })">&#128218; Open Vocabulary Library</button>
    </div>
    <div v-else class="card">
      <p class="hint" style="margin-bottom:8px;">&#128218; This class has no group type yet. Choose a group type and tick its units to give the class words to quiz.</p>
      <button class="btn btn-sm btn-primary" @click="emit('pick-units')">&#128218; Select units</button>
    </div>
    <div class="search-bar">
      <input id="wordSearch" v-model="search" type="text" placeholder="&#128269; Search words..." />
      <span id="wordCountLabel" class="word-count">{{ allWords.length }} words</span>
    </div>
    <div id="word-list-container">
      <div v-if="!allWords.length" class="empty-state"><span class="empty-icon">📚</span>No words in the selected units yet.</div>
      <div v-else-if="!filtered.length" class="empty-state">No words match your search.</div>
      <template v-else>
      <template v-for="(w, i) in filtered" :key="(w.id || '') + '_' + i">
        <div class="wli">
          <span class="wli-emoji">{{ w.emoji }}</span>
          <span class="wli-word">{{ w.word }}<template v-if="session.isAdult">
            <span v-if="w.pronunciation" class="wli-meta">{{ w.pronunciation }}</span>
            <span v-if="w.partOfSpeech" class="wli-meta">{{ w.partOfSpeech }}</span>
            <span v-if="w.level" class="wli-meta wli-meta-level">{{ w.level }}</span>
          </template></span>
          <span class="wli-uzb">{{ w.uzb }}</span>
          <div v-if="canExpand(w)" class="wli-actions">
            <button
              class="btn btn-icon wli-details-btn" :title="expanded.has(w.id) ? 'Hide details' : 'Show details'"
              @click.stop="toggleDetails(w.id)"
            >{{ expanded.has(w.id) ? '▲' : '▼' }}</button>
          </div>
        </div>
        <div v-if="canExpand(w) && expanded.has(w.id)" class="wli-details">
          <div v-if="getCollocations(w).length" class="wli-d-row"><span class="wli-d-label">Collocations</span><span>{{ getCollocations(w).join(' · ') }}</span></div>
          <div v-if="getSynonyms(w).length" class="wli-d-row"><span class="wli-d-label">Synonyms</span><span>{{ getSynonyms(w).join(' · ') }}</span></div>
          <template v-if="getLeveledExamples(w)">
            <div v-if="getLeveledExamples(w).easy" class="wli-d-row"><span class="wli-d-label">Easy</span><span>{{ getLeveledExamples(w).easy }}</span></div>
            <div v-if="getLeveledExamples(w).normal" class="wli-d-row"><span class="wli-d-label">Normal</span><span>{{ getLeveledExamples(w).normal }}</span></div>
            <div v-if="getLeveledExamples(w).hard" class="wli-d-row"><span class="wli-d-label">Hard</span><span>{{ getLeveledExamples(w).hard }}</span></div>
          </template>
        </div>
      </template>
      </template>
    </div>
  </div>
</template>
