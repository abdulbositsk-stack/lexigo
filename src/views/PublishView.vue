<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CommunityBar from '../components/community/CommunityBar.vue'
import '../components/community/community.css'
import { usePublicLibrary } from '../stores/publicLibrary'
import { useSession } from '../stores/session'
import { useWorkspace } from '../stores/workspace'

const props = defineProps({ listId: { type: String, default: '' } })
const route = useRoute()
const router = useRouter()
const session = useSession()
const workspace = useWorkspace()
const library = usePublicLibrary()

const LEVELS = ['Kids 1', 'Kids 2', 'Beginner', 'Elementary', 'Pre-Intermediate', 'Intermediate', 'Upper-Intermediate', 'Advanced']
const CURRENT = '__current__'
const WORD_FIELDS = ['word', 'uzb', 'emoji', 'examples', 'pronunciation', 'partOfSpeech', 'level', 'collocations', 'synonyms']

const editing = computed(() => !!props.listId)
const original = ref(null)
const loadError = ref('')
const form = reactive({ title: '', description: '', level: '' })
const source = ref('')
const picked = ref([]) // unit keys ticked
const error = ref('')
const saving = ref(false)
let titleFromGroup = ''

// Publishing needs an account: send guests to sign in first.
watch(() => [session.checked, session.user], () => {
  if (session.checked && !session.user) router.replace({ name: 'login', query: { next: route.fullPath } })
}, { immediate: true })

watch(() => [props.listId, session.user], async () => {
  if (!props.listId || !session.user) return
  loadError.value = ''
  try {
    const list = await library.getList(props.listId, { fresh: true })
    if (list.official || list.ownerId !== session.user.id) {
      loadError.value = 'Only the author can edit this list.'
      return
    }
    original.value = list
    Object.assign(form, { title: list.title, description: list.description || '', level: list.level || '' })
    source.value = CURRENT
  } catch (e) {
    loadError.value = e.message
  }
}, { immediate: true })

const groups = computed(() => workspace.visibleGroupTypes)

// Units offered for the chosen source: the list's own units or a Library group.
const sourceUnits = computed(() => {
  if (source.value === CURRENT) return (original.value?.units || []).map((u, i) => ({ key: 'c' + i, name: u.name, words: u.words }))
  if (!source.value) return []
  return workspace.unitsOfGroup(source.value).map((u) => ({ key: u.id, name: u.name, words: u.words || [] }))
})

watch(source, (id) => {
  picked.value = sourceUnits.value.map((u) => u.key)
  const group = workspace.groupTypeById(id)
  if (group && (!form.title.trim() || form.title === titleFromGroup)) {
    form.title = group.name
    titleFromGroup = group.name
  }
})

if (!editing.value && groups.value.length === 1) source.value = groups.value[0].id

function cleanWord(word) {
  const out = {}
  for (const key of WORD_FIELDS) if (word[key] !== undefined && word[key] !== null && word[key] !== '') out[key] = word[key]
  return out
}

const chosenUnits = computed(() => sourceUnits.value
  .filter((u) => picked.value.includes(u.key))
  .map((u) => ({ name: u.name, words: u.words.filter((w) => String(w.word || '').trim()).map(cleanWord) }))
  .filter((u) => u.words.length))
const wordTotal = computed(() => chosenUnits.value.reduce((n, u) => n + u.words.length, 0))

function toggleAll(on) {
  picked.value = on ? sourceUnits.value.map((u) => u.key) : []
}

async function submit() {
  error.value = ''
  const title = form.title.trim()
  if (title.length < 3 || title.length > 80) { error.value = 'Title must be 3–80 characters.'; return }
  if (form.description.trim().length > 500) { error.value = 'Description can be at most 500 characters.'; return }
  if (!chosenUnits.value.length) { error.value = 'Tick at least one unit that has words.'; return }
  if (chosenUnits.value.length > 200) { error.value = 'A list can have at most 200 units.'; return }
  if (wordTotal.value > 5000) { error.value = 'A list can have at most 5000 words.'; return }
  const payload = {
    title,
    description: form.description.trim(),
    level: form.level.trim(),
    mode: source.value === CURRENT && original.value ? original.value.mode : session.sourceMode,
    units: chosenUnits.value,
  }
  saving.value = true
  try {
    const list = editing.value ? await library.updateList(props.listId, payload) : await library.createList(payload)
    router.push({ name: 'public-list', params: { listId: list.id } })
  } catch (e) {
    error.value = e.message
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div id="sec-publish" class="section active">
    <CommunityBar :title="editing ? 'Edit public list' : 'Publish a list'" />

    <div v-if="!session.user" class="card"><p class="hint">Checking your account…</p></div>
    <div v-else-if="loadError" class="card"><p class="hint">&#9888;&#65039; {{ loadError }}</p></div>
    <div v-else-if="editing && !original" class="card"><p class="hint">Loading list…</p></div>
    <form v-else class="card community-form" @submit.prevent="submit">
      <p class="add-form-title">&#127760; {{ editing ? 'Update your shared list' : 'Share vocabulary with other teachers' }}</p>
      <p class="hint">Pick a group from your Vocabulary Library and tick the units to share. Other teachers get their own copy; your Library is not changed.</p>

      <label class="community-field">
        <span>Units from</span>
        <select v-model="source">
          <option value="" disabled>Choose a Library group…</option>
          <option v-if="editing" :value="CURRENT">This list's current units</option>
          <option v-for="g in groups" :key="g.id" :value="g.id">{{ g.name }}</option>
        </select>
      </label>
      <p v-if="!groups.length && !editing" class="hint">
        Your {{ session.isAdult ? 'Teens & Adults' : 'Kids' }} Library is empty.
        <router-link :to="{ name: 'library' }">Create units in the Library</router-link> first.
      </p>

      <div v-if="source" style="margin-bottom:12px;">
        <div class="row" style="margin-bottom:8px;flex-wrap:wrap;">
          <span class="hint" style="margin:0;flex:1;">{{ picked.length }} of {{ sourceUnits.length }} units · {{ wordTotal }} words</span>
          <button type="button" class="btn btn-sm" @click="toggleAll(true)">Select all</button>
          <button type="button" class="btn btn-sm" @click="toggleAll(false)">Clear</button>
        </div>
        <p v-if="!sourceUnits.length" class="hint">This group has no units yet.</p>
        <label v-for="u in sourceUnits" :key="u.key" class="wli community-unit-pick">
          <input v-model="picked" type="checkbox" :value="u.key" />
          <span class="wli-word">{{ u.name }}</span>
          <span class="wli-uzb" style="flex:0 0 auto;">{{ u.words.length }} words</span>
        </label>
      </div>

      <label class="community-field">
        <span>Title</span>
        <input v-model="form.title" type="text" maxlength="80" placeholder="e.g. Kids 1 — Animals and Food" />
      </label>
      <label class="community-field">
        <span>Description (optional)</span>
        <textarea v-model="form.description" maxlength="500" rows="3" placeholder="Who is it for? Which book or topic?"></textarea>
      </label>
      <label class="community-field">
        <span>Level (optional)</span>
        <input v-model="form.level" type="text" maxlength="40" list="publishLevels" placeholder="e.g. Kids 1, Elementary" />
        <datalist id="publishLevels"><option v-for="l in LEVELS" :key="l" :value="l" /></datalist>
      </label>
      <p class="hint">Learner group: <strong>{{ (source === CURRENT && original ? original.mode : session.sourceMode) === 'adult' ? 'Teens & Adults' : 'Kids' }}</strong> · Author: <strong>{{ session.user.displayName }}</strong></p>

      <p v-if="error" class="community-error">{{ error }}</p>
      <div class="row" style="flex-wrap:wrap;">
        <button type="submit" class="btn btn-primary" :disabled="saving">{{ saving ? 'Saving…' : editing ? '💾 Save changes' : '🌍 Publish' }}</button>
        <button type="button" class="btn" @click="router.back()">Cancel</button>
      </div>
    </form>
  </div>
</template>
