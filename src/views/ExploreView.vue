<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import CommunityBar from '../components/community/CommunityBar.vue'
import ListCard from '../components/community/ListCard.vue'
import '../components/community/community.css'
import { usePublicLibrary } from '../stores/publicLibrary'
import { useSession } from '../stores/session'

const router = useRouter()
const session = useSession()
const library = usePublicLibrary()

const tab = ref('official')
const mode = ref(session.sourceMode)
const sort = ref('popular')
const query = ref('')
const lists = ref([])
const loading = ref(false)
const error = ref('')
let controller = null
let timer = null

const tabs = computed(() => [
  { id: 'official', label: '🏦 Official' },
  { id: 'community', label: '🌍 Community' },
  ...(session.user ? [{ id: 'mine', label: '👤 Mine' }] : []),
])

const shown = computed(() => {
  if (tab.value === 'official') return lists.value.filter((l) => l.official)
  if (tab.value === 'community') return lists.value.filter((l) => !l.official)
  return lists.value
})

async function load() {
  controller?.abort()
  controller = new AbortController()
  loading.value = true
  error.value = ''
  try {
    lists.value = await library.fetchLists({
      q: query.value.trim(),
      mode: mode.value,
      sort: sort.value,
      mine: tab.value === 'mine',
      signal: controller.signal,
    })
    loading.value = false
  } catch (e) {
    if (e.name === 'AbortError') return
    error.value = e.message
    lists.value = []
    loading.value = false
  }
}

watch([tab, mode, sort], load, { immediate: true })
watch(query, () => {
  clearTimeout(timer)
  timer = setTimeout(load, 250)
})
// Signing out while on "Mine" falls back to the official lists.
watch(() => session.user, (user) => { if (!user && tab.value === 'mine') tab.value = 'official' })
onBeforeUnmount(() => { clearTimeout(timer); controller?.abort() })

function publish() {
  if (session.user) router.push({ name: 'publish' })
  else router.push({ name: 'login', query: { next: '/publish' } })
}

const emptyText = computed(() => {
  if (query.value.trim()) return 'No matching vocabulary list found.'
  if (tab.value === 'official' && mode.value === 'adult') return 'Teenagers & Adults vocabulary packs will be added here. They never mix with Kids materials.'
  if (tab.value === 'mine') return 'You have not published any lists yet.'
  if (tab.value === 'community') return 'No teacher has shared a list here yet — be the first!'
  return 'No lists here yet.'
})
</script>

<template>
  <div id="sec-explore" class="section active">
    <CommunityBar title="Explore word lists" />

    <div class="card community-form">
      <p class="add-form-title">&#127974; Ready-made vocabulary</p>
      <p class="hint">Browse the official LexiGo packs and lists shared by other teachers. <strong>Add to My Library</strong> makes an editable copy for you.</p>
      <div class="community-toolbar" style="margin-bottom:10px;">
        <div class="quick-tabs">
          <button v-for="t in tabs" :key="t.id" class="quick-tab" :class="{ active: tab === t.id }" @click="tab = t.id">{{ t.label }}</button>
        </div>
        <span style="flex:1;"></span>
        <button class="btn btn-primary btn-sm" @click="publish">&#10133; Publish a list</button>
      </div>
      <div class="search-bar" style="margin:0;">
        <input v-model="query" type="text" placeholder="&#128269; Search a word, title, or teacher..." />
      </div>
      <div class="community-toolbar" style="margin-top:10px;">
        <select v-model="mode" aria-label="Learner group">
          <option value="kids">🧒 Kids</option>
          <option value="adult">🧑‍🏫 Teens &amp; Adults</option>
          <option value="">All learners</option>
        </select>
        <select v-model="sort" aria-label="Sort">
          <option value="popular">Most imported</option>
          <option value="new">Newest</option>
        </select>
        <router-link v-if="session.user" class="btn btn-sm" :to="{ name: 'my-lists' }">&#128100; My lists</router-link>
      </div>
    </div>

    <div v-if="loading && !lists.length" class="card"><p class="hint">Loading lists…</p></div>
    <div v-else-if="error" class="card"><p class="hint">&#9888;&#65039; {{ error }}</p></div>
    <div v-else-if="!shown.length" class="card"><p class="hint">{{ emptyText }}</p></div>
    <div v-else class="class-grid">
      <ListCard v-for="list in shown" :key="list.id" :list="list" @click="router.push({ name: 'public-list', params: { listId: list.id } })" />
    </div>
  </div>
</template>
