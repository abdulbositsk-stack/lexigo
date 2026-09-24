<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import CommunityBar from '../components/community/CommunityBar.vue'
import WordPreview from '../components/community/WordPreview.vue'
import '../components/community/community.css'
import { usePublicLibrary } from '../stores/publicLibrary'
import { useSession } from '../stores/session'

const props = defineProps({ listId: { type: String, required: true } })
const router = useRouter()
const session = useSession()
const library = usePublicLibrary()

const list = ref(null)
const error = ref('')
const query = ref('')
const selected = ref(null) // unit index
const busy = ref(false)
const preview = ref(null)

watch(() => props.listId, async (id) => {
  list.value = null
  error.value = ''
  selected.value = null
  try {
    list.value = await library.getList(id, { fresh: true })
  } catch (e) {
    error.value = e.status === 404 ? 'This list does not exist any more.' : e.message
  }
}, { immediate: true })

const isOwner = computed(() => !!(list.value && session.user && list.value.ownerId === session.user.id))
const modeLabel = computed(() => (list.value?.mode === 'adult' ? 'Teens & Adults' : 'Kids'))
const created = computed(() => (list.value && !list.value.official ? new Date(list.value.createdAt).toLocaleDateString() : ''))

const units = computed(() => {
  const q = query.value.trim().toLowerCase()
  return (list.value?.units || []).map((unit, index) => ({ unit, index })).filter(({ unit }) => {
    if (!q) return true
    const haystack = [unit.name].concat((unit.words || []).flatMap((w) => [w.word, w.uzb])).join(' ').toLowerCase()
    return haystack.includes(q)
  })
})
const selectedUnit = computed(() => (selected.value === null ? null : list.value?.units[selected.value]))

async function select(index) {
  selected.value = index
  await nextTick()
  preview.value?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
}

async function addToLibrary(unitIndex = null) {
  if (!list.value || busy.value) return
  busy.value = true
  try {
    const { added, skipped } = await library.importToLibrary(list.value, { unitIndex })
    if (!added) {
      alert(unitIndex === null ? 'All units of this list are already in your Library.' : 'This vocabulary unit is already in your Library.')
      return
    }
    list.value = { ...list.value, imports: (list.value.imports || 0) + 1 }
    const what = unitIndex === null ? `${added} ${added === 1 ? 'unit' : 'units'}` : `"${list.value.units[unitIndex].name}"`
    alert(`✓ ${what} added to "${list.value.title}" in your Vocabulary Library.`
      + (skipped ? `\n${skipped} already there were skipped.` : '')
      + '\nYou can now edit it or select it for a group.')
  } finally {
    busy.value = false
  }
}

async function remove() {
  if (!confirm(`Delete "${list.value.title}"? Teachers who already added it keep their copies.`)) return
  try {
    await library.deleteList(list.value.id)
    router.replace({ name: 'my-lists' })
  } catch (e) {
    alert(e.message)
  }
}
</script>

<template>
  <div id="sec-public-list" class="section active">
    <CommunityBar :title="list ? list.title : 'Word list'">
      <button class="btn btn-sm" @click="router.push({ name: 'explore' })">&#127760; Explore</button>
    </CommunityBar>

    <div v-if="error" class="card"><p class="hint">&#9888;&#65039; {{ error }}</p></div>
    <div v-else-if="!list" class="card"><p class="hint">Loading list…</p></div>
    <template v-else>
      <div class="card">
        <div class="row" style="align-items:flex-start;gap:10px;flex-wrap:wrap;">
          <div style="flex:1;min-width:200px;">
            <p class="add-form-title" style="margin:0 0 4px;">{{ list.official ? '🏦' : '📚' }} {{ list.title }}</p>
            <p class="hint" style="margin:0;">
              by <strong>{{ list.author }}</strong>
              <span v-if="list.official" class="community-badge official">Official</span>
              · {{ modeLabel }}<template v-if="list.level"> · {{ list.level }}</template>
              <template v-if="created"> · {{ created }}</template>
            </p>
          </div>
          <div class="row" style="flex-wrap:wrap;">
            <button v-if="isOwner" class="btn btn-sm" @click="router.push({ name: 'publish-edit', params: { listId: list.id } })">&#9999;&#65039; Edit</button>
            <button v-if="isOwner" class="btn btn-danger btn-sm" @click="remove">&#128465;&#65039; Delete</button>
          </div>
        </div>
        <p v-if="list.description" class="hint" style="margin:10px 0 0;white-space:pre-line;">{{ list.description }}</p>
        <div class="community-stats" style="margin:10px 0 12px;">
          <span>📦 {{ list.unitCount }} {{ list.unitCount === 1 ? 'unit' : 'units' }}</span>
          <span>🔤 {{ list.wordCount }} words</span>
          <span>⬇️ added {{ list.imports || 0 }} times</span>
        </div>
        <button class="btn btn-primary" :disabled="busy" @click="addToLibrary()">&#10133; Add whole list to my Library</button>
        <p class="hint" style="margin:8px 0 0;">Units are copied into a Library group called <strong>{{ list.title }}</strong> ({{ session.isAdult ? 'Teens & Adults' : 'Kids' }} mode). Units you already have are skipped.</p>
        <div class="search-bar" style="margin:12px 0 0;">
          <input v-model="query" type="text" placeholder="&#128269; Search a word, lesson, or topic..." />
        </div>
      </div>

      <div v-if="!units.length" class="card"><p class="hint">No matching vocabulary unit found.</p></div>
      <div v-else class="class-grid">
        <div v-for="{ unit, index } in units" :key="index" class="class-card" :style="selected === index ? 'border-color:var(--blue-border);' : ''" @click="select(index)">
          <div class="class-card-actions">
            <button class="btn btn-icon" title="Add this unit to my Library" :disabled="busy" @click.stop="addToLibrary(index)">&#10133;</button>
          </div>
          <div class="class-card-icon">&#127974;</div>
          <div class="class-card-body">
            <div class="class-card-name">{{ unit.name }}</div>
            <div class="class-card-meta">{{ list.level || list.title }} · {{ unit.words.length }} words</div>
          </div>
        </div>
      </div>

      <div ref="preview">
        <div v-if="selectedUnit" class="card" style="margin-top:14px;">
          <div class="row" style="align-items:center;gap:8px;flex-wrap:wrap;">
            <div>
              <p class="add-form-title" style="margin:0;">{{ selectedUnit.name }}</p>
              <p class="hint" style="margin:3px 0 0;">{{ list.level || list.title }} · {{ selectedUnit.words.length }} ready-to-use words</p>
            </div>
            <span style="flex:1;"></span>
            <button class="btn btn-primary btn-sm" :disabled="busy" @click="addToLibrary(selected)">&#10133; Add to My Library</button>
          </div>
          <WordPreview :words="selectedUnit.words" />
        </div>
      </div>
    </template>
  </div>
</template>
