<script setup>
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import CommunityBar from '../components/community/CommunityBar.vue'
import ListCard from '../components/community/ListCard.vue'
import '../components/community/community.css'
import { usePublicLibrary } from '../stores/publicLibrary'
import { useSession } from '../stores/session'

const router = useRouter()
const session = useSession()
const library = usePublicLibrary()

const lists = ref([])
const loading = ref(true)
const error = ref('')

async function load() {
  if (!session.user) { loading.value = false; return }
  loading.value = true
  error.value = ''
  try {
    lists.value = await library.fetchLists({ mine: true, sort: 'new' })
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}
watch(() => session.user?.id, load, { immediate: true })

const open = (list) => router.push({ name: 'public-list', params: { listId: list.id } })
const edit = (list) => router.push({ name: 'publish-edit', params: { listId: list.id } })

async function remove(list) {
  if (!confirm(`Delete "${list.title}"? Teachers who already added it keep their copies.`)) return
  try {
    await library.deleteList(list.id)
    lists.value = lists.value.filter((l) => l.id !== list.id)
  } catch (e) {
    alert(e.message)
  }
}
</script>

<template>
  <div id="sec-my-lists" class="section active">
    <CommunityBar title="My public lists">
      <button v-if="session.user" class="btn btn-primary btn-sm" @click="router.push({ name: 'publish' })">&#10133; Publish a list</button>
    </CommunityBar>

    <div v-if="!session.checked" class="card"><p class="hint">Checking your account…</p></div>
    <div v-else-if="!session.user" class="card">
      <p class="add-form-title">&#128100; Sign in to see your lists</p>
      <p class="hint">Lists you publish for other teachers appear here.</p>
      <router-link class="btn btn-primary btn-sm" :to="{ name: 'login', query: { next: '/my-lists' } }">Sign in</router-link>
    </div>
    <div v-else-if="loading" class="card"><p class="hint">Loading your lists…</p></div>
    <div v-else-if="error" class="card"><p class="hint">&#9888;&#65039; {{ error }}</p></div>
    <div v-else-if="!lists.length" class="empty-state">
      <span class="empty-icon">&#127760;</span>
      You have not published any lists yet.<br />
      <button class="btn btn-primary btn-sm" style="margin-top:12px;" @click="router.push({ name: 'publish' })">&#10133; Publish your first list</button>
    </div>
    <div v-else class="class-grid">
      <ListCard v-for="list in lists" :key="list.id" :list="list" @click="open(list)">
        <div class="row" style="flex-wrap:wrap;gap:6px;">
          <button class="btn btn-sm" @click.stop="open(list)">Open</button>
          <button class="btn btn-sm" @click.stop="edit(list)">&#9999;&#65039; Edit</button>
          <button class="btn btn-danger btn-sm" @click.stop="remove(list)">&#128465;&#65039;</button>
        </div>
      </ListCard>
    </div>
  </div>
</template>
